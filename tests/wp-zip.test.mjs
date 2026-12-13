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
  for (const need of ["scroll-craft-wp.php", "uninstall.php", "readme.txt", "blocks/section/block.json", "blocks/section/index.js", "assets/engine/scrollcraft.js", "assets/engine/scrollcraft.scoped.css", "assets/engine/LICENSE-ENGINE-MIT.txt", "assets/frontend.js"]) assert.ok(files.includes(need), "missing " + need);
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
    assert.ok(!/wp_remote_|curl_init|file_get_contents\(\s*['"]http|\beval\s*\(|new Function|XMLHttpRequest|fetch\(/.test(src), "unexpected network/eval use in " + f);
  }
});
