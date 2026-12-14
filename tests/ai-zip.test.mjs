// Builds the optional AI add-on ZIP and inspects it. REAL (builds an actual archive); does not install it in WordPress.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { ROOT, tmp } from "./helpers.mjs";
import { readZip } from "../tools/zip-lib.mjs";

const sha = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
const SRC = path.join(ROOT, "wordpress", "scroll-craft-ai");
const build = (args = []) => { const r = spawnSync("node", [path.join(ROOT, "tools", "build-ai-zip.mjs"), ...args], { encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); return r.stdout; };

test("AI ZIP: reproducible, identical from an LF and a CRLF checkout, --store deterministic", () => {
  const outA = tmp("aizip-a-"), outB = tmp("aizip-b-"), outC = tmp("aizip-c-"), outD = tmp("aizip-d-");
  const crlf = tmp("aizip-crlf-");
  const copy = (from, to) => {
    for (const e of fs.readdirSync(from, { withFileTypes: true })) {
      const f = path.join(from, e.name), t = path.join(to, e.name);
      if (e.isDirectory()) { fs.mkdirSync(t, { recursive: true }); copy(f, t); continue; }
      const buf = fs.readFileSync(f);
      fs.writeFileSync(t, /\.(php|js|css|json|txt|md)$/i.test(e.name) ? Buffer.from(buf.toString("utf8").replace(/\r?\n/g, "\r\n")) : buf);
    }
  };
  copy(SRC, crlf);
  build(["--out", outA]);
  build(["--out", outB]); // second build of the same tree
  const name = fs.readdirSync(outA)[0];
  assert.equal(name, "scroll-craft-ai-0.5.0-rc.1.zip");
  assert.equal(sha(path.join(outB, name)), sha(path.join(outA, name)), "building twice must give identical bytes");
  build(["--src", crlf, "--out", outC]);
  assert.equal(sha(path.join(outC, name)), sha(path.join(outA, name)), "a CRLF checkout must give the same archive");
  build(["--src", SRC, "--out", outD, "--store"]);
  const stored = readZip(fs.readFileSync(path.join(outD, name)));
  const packed = readZip(fs.readFileSync(path.join(outA, name)));
  assert.deepEqual(stored.map((e) => [e.name, e.data.toString("hex")]), packed.map((e) => [e.name, e.data.toString("hex")]), "same files either way");
});

test("AI ZIP: contents are only the add-on; no tests or dev files; versions agree", () => {
  const out = tmp("aizip-");
  build(["--out", out]);
  const zip = path.join(out, "scroll-craft-ai-0.5.0-rc.1.zip");
  const entries = readZip(fs.readFileSync(zip));
  const names = entries.map((e) => e.name);
  assert.ok(names.every((n) => n.startsWith("scroll-craft-ai/")), "exactly one top folder named like the slug");
  for (const must of ["scroll-craft-ai/scroll-craft-ai.php", "scroll-craft-ai/readme.txt", "scroll-craft-ai/uninstall.php", "scroll-craft-ai/includes/load.php", "scroll-craft-ai/includes/class-service.php", "scroll-craft-ai/includes/class-wp-transport.php"]) assert.ok(names.includes(must), "missing " + must);
  for (const n of names) {
    assert.ok(!/(^|\/)(tests|vendor|node_modules|docs)(\/|$)/.test(n), "dev directory shipped: " + n);
    assert.ok(!/\/\.|phpcs|phpstan|composer\.|\.map$|\.md$|\.mjs$|\.log$|\.zip$/i.test(n), "dev file shipped: " + n);
    assert.ok(!/scroll-craft-wp\//.test(n), "the core plugin must not be bundled: " + n);
  }
  const text = (n) => entries.find((e) => e.name === n).data.toString("utf8");
  const main = text("scroll-craft-ai/scroll-craft-ai.php");
  assert.match(main, /Version:\s+0\.5\.0-rc\.1/); assert.match(main, /Text Domain:\s+scroll-craft-ai/); assert.match(main, /Requires PHP:\s+8\.2/); assert.match(main, /Requires at least:\s+6\.6/);
  assert.match(text("scroll-craft-ai/readme.txt"), /Stable tag: 0\.5\.0-rc\.1/);
  assert.match(main, /define\( 'SCROLL_CRAFT_AI_VERSION', '0\.5\.0-rc\.1' \)/);
  for (const e of entries) assert.ok(!e.data.toString("utf8").includes("\r"), "LF line endings only: " + e.name);
});

test("AI ZIP: no network code other than the one documented transport, no hard-coded services, no secrets", () => {
  const out = tmp("aizip-net-");
  build(["--out", out]);
  const entries = readZip(fs.readFileSync(path.join(out, "scroll-craft-ai-0.5.0-rc.1.zip")));
  const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  let transportCalls = 0;
  for (const e of entries) {
    if (!e.name.endsWith(".php")) continue;
    const code = strip(e.data.toString("utf8"));
    const NET = /\b(wp_remote_\w+|wp_safe_remote_\w+|curl_\w+|fsockopen|pfsockopen|stream_socket_client|file_get_contents|fopen|download_url|WP_Http|get_headers)\s*\(/g;
    const found = [...code.matchAll(NET)].map((m) => m[1]);
    const net = found[0] ? [null, found[0]] : null;
    if (e.name.endsWith("includes/class-wp-transport.php")) {
      // Exactly one request call. The only other calls allowed are curl_setopt (once, inside the http_api_curl hook, to pin the validated address) and the wp_remote_retrieve_* readers of the response.
      transportCalls += found.filter((f) => f === "wp_remote_request").length;
      const other = found.filter((f) => f !== "wp_remote_request" && f !== "curl_setopt" && !/^wp_remote_retrieve_(response_code|header|body)$/.test(f));
      assert.deepEqual(other, [], "the transport makes no network call other than wp_remote_request");
      assert.equal(found.filter((f) => f === "curl_setopt").length, 1, "curl_setopt is used once, to pin the address");
    }
    else assert.ok(!net, `${e.name} contains a network call: ${net && net[1]}`);
    assert.ok(!/https?:\/\/[a-z0-9.-]+\.[a-z]{2,}/i.test(code), `${e.name} has a hard-coded URL`);
    assert.ok(!/\b(eval|shell_exec|passthru|proc_open|unserialize)\s*\(/.test(code), `${e.name} uses a dangerous function`);
    assert.ok(!/sk-[A-Za-z0-9_-]{16,}/.test(e.data.toString("utf8")), `${e.name} contains something that looks like an API key`);
    assert.ok(!/(update_check|plugins_api|wp_schedule_event|wp_schedule_single_event)/.test(code), `${e.name} schedules or checks for updates`);
  }
  assert.equal(transportCalls, 1, "exactly one network call exists in the whole add-on");
});

test("the core plugin ZIP does not contain the add-on (it stays fully independent)", () => {
  const r = spawnSync("node", [path.join(ROOT, "tools", "build-wp-zip.mjs"), "--out", tmp("corezip-")], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const dir = /built (\S+)/.exec(r.stdout);
  assert.ok(dir);
  const zip = readZip(fs.readFileSync(path.resolve(dir[1])));
  assert.ok(zip.every((e) => !/scroll-craft-ai|ScrollCraftAI/i.test(e.name)), "no add-on file in the core zip");
  const core = zip.filter((e) => e.name.endsWith(".php")).map((e) => e.data.toString("utf8")).join("\n");
  assert.ok(!/ScrollCraftAI|scroll_craft_ai/.test(core), "the core plugin code does not reference the add-on");
});
