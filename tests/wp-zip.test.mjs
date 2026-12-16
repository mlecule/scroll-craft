// Builds the installable ZIP and inspects it. REAL (builds an actual archive); does not install it in WordPress
// (that happens in CI: tests/wp/).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { ROOT, tmp } from "./helpers.mjs";
import { readZip } from "../tools/zip-lib.mjs";

// The builder and this reader are pure Node: no zip/unzip CLI, so this runs on Windows, Linux and macOS.
const skip = false;
const sha = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");

test("WordPress ZIP: identical bytes from an LF checkout and a CRLF checkout (Windows autocrlf), and --store is deterministic", () => {
  const src = path.join(ROOT, "wordpress", "scroll-craft-wp");
  const crlf = tmp("zip-crlf-");
  const copy = (from, to) => {
    for (const e of fs.readdirSync(from, { withFileTypes: true })) {
      const f = path.join(from, e.name), t = path.join(to, e.name);
      if (e.isDirectory()) { fs.mkdirSync(t, { recursive: true }); copy(f, t); continue; }
      const buf = fs.readFileSync(f);
      // What git does on a Windows checkout with core.autocrlf=true: text files get CRLF.
      fs.writeFileSync(t, /\.(php|js|css|json|txt|md)$/i.test(e.name) ? Buffer.from(buf.toString("utf8").replace(/\r?\n/g, "\r\n")) : buf);
    }
  };
  copy(src, crlf);
  const run = (args) => { const r = spawnSync("node", [path.join(ROOT, "tools", "build-wp-zip.mjs"), ...args], { encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); };
  const outA = tmp("zip-a-"), outB = tmp("zip-b-"), outC = tmp("zip-c-"), outD = tmp("zip-d-");
  run(["--src", src, "--out", outA]);
  run(["--src", crlf, "--out", outB]);
  const name = fs.readdirSync(outA)[0];
  assert.equal(sha(path.join(outB, name)), sha(path.join(outA, name)), "a CRLF checkout must produce the same archive");
  run(["--src", src, "--out", outC, "--store"]);
  run(["--src", crlf, "--out", outD, "--store"]);
  assert.equal(sha(path.join(outD, name)), sha(path.join(outC, name)), "--store must be deterministic too");
  assert.ok(fs.statSync(path.join(outC, name)).size > fs.statSync(path.join(outA, name)).size, "--store is uncompressed");
  const stored = readZip(fs.readFileSync(path.join(outC, name)));
  const packed = readZip(fs.readFileSync(path.join(outA, name)));
  assert.deepEqual(stored.map((e) => [e.name, e.data.toString("hex")]), packed.map((e) => [e.name, e.data.toString("hex")]), "same files and bytes either way");
});

test("WordPress ZIP: contents, versions, licences, no dev files, reproducible", { skip }, () => {
  const build = () => { const r = spawnSync("node", [path.join(ROOT, "tools", "build-wp-zip.mjs")], { encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); };
  build();
  const main = fs.readFileSync(path.join(ROOT, "wordpress/scroll-craft-wp/scroll-craft-wp.php"), "utf8");
  const version = /Version:\s*(\S+)/.exec(main)[1];
  const zip = path.join(ROOT, "dist", `scroll-craft-wp-${version}.zip`);
  assert.ok(fs.existsSync(zip));
  const first = sha(zip);
  build();
  assert.equal(sha(zip), first, "build must be reproducible");
  // Extract with the in-repo reader (verifies CRC and sizes, rejects unsafe names).
  const dir = tmp("zipcheck");
  const entries = readZip(fs.readFileSync(zip));
  for (const e of entries) { const dst = path.join(dir, e.name); fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.writeFileSync(dst, e.data); }
  const top = fs.readdirSync(dir);
  assert.deepEqual(top, ["scroll-craft-wp"], "exactly one top folder named like the slug");
  const root = path.join(dir, "scroll-craft-wp");
  const files = entries.map((e) => e.name.replace(/^scroll-craft-wp\//, ""));
  // Normalised line endings: no CR in any shipped text file, whatever the checkout's autocrlf setting.
  for (const e of entries.filter((x) => /\.(php|js|css|json|txt)$/.test(x.name))) assert.ok(!e.data.includes(13), "CRLF in " + e.name);
  // Entries are sorted (reproducible across machines).
  assert.deepEqual(entries.map((e) => e.name), [...entries.map((e) => e.name)].sort());
  for (const need of ["scroll-craft-wp.php", "uninstall.php", "readme.txt", "blocks/section/block.json", "blocks/section/index.js", "assets/engine/scrollcraft.js", "assets/engine/scrollcraft.scoped.css", "assets/engine/LICENSE-ENGINE-MIT.txt", "assets/frontend.js", "assets/timeline.js", "assets/timeline.css", "assets/elementor-editor.js", "assets/elementor-editor.css", "includes/class-library.php", "includes/class-presets.php", "includes/class-scene-exchange.php", "includes/class-html-export.php"]) assert.ok(files.includes(need), "missing " + need);
  for (const f of files) assert.ok(!/^(tests|vendor|node_modules)\//.test(f) && !/(^|\/)\./.test(f) && !/phpcs|phpstan|composer\./.test(f), "dev file shipped: " + f);
  // Versions agree everywhere.
  assert.equal(JSON.parse(fs.readFileSync(path.join(root, "blocks/section/block.json"), "utf8")).version, version);
  assert.match(fs.readFileSync(path.join(root, "readme.txt"), "utf8"), new RegExp(`Stable tag: ${version.replace(/\./g, "\\.")}`));
  assert.match(main, new RegExp(`define\\( 'SCROLL_CRAFT_WP_VERSION', '${version.replace(/\./g, "\\.")}' \\)`));
  // Engine in the ZIP is byte-identical to the canonical build; MIT notice with upstream attribution travels with it.
  assert.equal(sha(path.join(root, "assets/engine/scrollcraft.js")), sha(path.join(ROOT, "plugins/nateherk-design/skills/scroll-craft/engine/scrollcraft.js")));
  assert.match(fs.readFileSync(path.join(root, "assets/engine/LICENSE-ENGINE-MIT.txt"), "utf8"), /Nate Herk/);
  // Headers.
  for (const h of ["Requires at least: 6.6", "Requires PHP:      8.2", "License:           GPL-2.0-or-later", "Text Domain:       scroll-craft-wp"]) assert.ok(main.includes(h), "header " + h);
  // Every PHP file refuses direct access.
  for (const f of files.filter((x) => x.endsWith(".php") && x !== "blocks/section/index.asset.php")) {
    assert.match(fs.readFileSync(path.join(root, f), "utf8"), /defined\( 'ABSPATH' \)|WP_UNINSTALL_PLUGIN|if \( ! defined\( 'ABSPATH' \) \)/, f + " lacks an ABSPATH guard");
  }
  // No outbound requests, no eval, no remote URLs loaded by the shipped runtime code.
  for (const f of files.filter((x) => /\.(php|js)$/.test(x) && !x.startsWith("assets/engine/"))) {
    const src = fs.readFileSync(path.join(root, f), "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
    // The one exception: the Elementor editor panel calls this site's own REST API (same origin, cookie + nonce). The test
    // pins it to exactly one fetch whose URL starts with the localised REST base, so it cannot grow into a remote call.
    const fetches = src.match(/fetch\(/g) || [];
    if (f === "assets/elementor-editor.js") {
      assert.equal(fetches.length, 1, "elementor-editor.js may contain exactly one fetch()");
      assert.match(src, /fetch\(\s*cfg\.rest \+ path/, "the editor fetch must target the localised REST base only");
    } else if (f === "assets/preview.js") {
      // RC4: the preview hands a scroll video's bytes to its sandboxed frame. One fetch, of an address already in the scene's markup, same origin, credentials same-origin.
      assert.equal(fetches.length, 1, "preview.js may contain exactly one fetch()");
      assert.match(src, /fetch\(\s*u,\s*\{\s*credentials:\s*'same-origin'\s*\}\s*\)/, "the preview fetch must be same-origin only");
    } else {
      assert.equal(fetches.length, 0, "unexpected fetch in " + f);
    }
    assert.ok(!/wp_remote_|curl_init|file_get_contents\(\s*['"]http|\beval\s*\(|new Function|XMLHttpRequest/.test(src), "unexpected network/eval use in " + f);
  }
});

test("rc.2 release hygiene: no showcase asset, dev script, test, auth-cookie helper, media file or secret is in any production ZIP", () => {
  const out = tmp("zip-hygiene-");
  const run = (script, args) => spawnSync("node", [path.join(ROOT, "tools", script), ...args], { encoding: "utf8" });
  const r = run("build-wp-zip.mjs", ["--out", out]);
  assert.equal(r.status, 0, r.stderr);
  const names = readZip(fs.readFileSync(path.join(out, fs.readdirSync(out)[0]))).map((e) => e.name);
  assert.ok(names.length > 20, "the ZIP is not empty");
  const BAD = /(^|\/)(showcase|tests?|tools|docs|node_modules|vendor|\.git[^/]*|\.github)(\/|$)|auth-?cookie|cookies?\.json|make-auth|\.(mp4|mov|webm|sql|log|env|pem|key)$|(^|\/)\.env/i;
  // The one shipped media file is the original sample clip (assets/demo/, listed in docs/DEMO-ASSETS.md and assets/demo/manifest.json).
  const bad = names.filter((n) => BAD.test(n) && !/^scroll-craft-wp\/assets\/demo\/[a-z0-9-]+\.mp4$/.test(n));
  assert.deepEqual(bad, [], "dev or sensitive files must never ship");
  // The helper itself must stay a local-only script: it refuses to run outside a WordPress environment of type "local".
  const helper = fs.readFileSync(path.join(ROOT, "showcase", "tools", "make-auth-cookies.php"), "utf8");
  assert.match(helper, /'local'\s*!==\s*wp_get_environment_type\(\)/, "the auth-cookie helper only runs on a local environment");
  assert.match(helper, /defined\(\s*'ABSPATH'\s*\)/, "the helper cannot run when loaded directly");
});

// MIT requires the copyright and permission notice to travel with copies of the upstream code. The HTML Edition ZIP (and a
// `claude plugin install`, which copies only plugins/nateherk-design) used to omit it although docs/LEGAL-REVIEW.md said it shipped.
test("the HTML Edition ZIP and the plugin folder carry the upstream MIT notice, identical to the repository LICENSE", () => {
  const norm = (b) => b.toString("utf8").replace(/\r\n/g, "\n");
  const repoLicence = norm(fs.readFileSync(path.join(ROOT, "LICENSE")));
  assert.equal(norm(fs.readFileSync(path.join(ROOT, "plugins", "nateherk-design", "LICENSE.txt"))), repoLicence, "plugin folder licence differs from the repository LICENSE");
  const out = tmp("zip-html-licence-");
  const r = spawnSync("node", [path.join(ROOT, "tools", "build-html-zip.mjs"), "--out", out], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const entries = readZip(fs.readFileSync(path.join(out, fs.readdirSync(out)[0])));
  const lic = entries.find((e) => e.name === "scroll-craft-html/LICENSE.txt");
  assert.ok(lic, "scroll-craft-html/LICENSE.txt is missing from the HTML Edition ZIP");
  assert.equal(norm(lic.data), repoLicence);
  assert.match(norm(lic.data), /Copyright \(c\) 2026 Nate Herk/);
});
