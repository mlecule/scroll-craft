// Version consistency across every file that carries a package version, and WordPress version ordering for release candidates.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { ROOT } from "./helpers.mjs";

const rd = (...p) => fs.readFileSync(path.join(ROOT, ...p), "utf8");
const hdr = (src, key) => new RegExp(`^\\s*\\*\\s*${key}:\\s*(\\S+)`, "m").exec(src)?.[1];
const SEMVER = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;

test("core plugin: header, constant, readme, block.json and asset file agree", () => {
  const php = rd("wordpress", "scroll-craft-wp", "scroll-craft-wp.php");
  const v = hdr(php, "Version");
  assert.match(v, SEMVER);
  assert.equal(new RegExp("'SCROLL_CRAFT_WP_VERSION',\\s*'([^']+)'").exec(php)[1], v);
  assert.equal(/^Stable tag:\s*(\S+)/m.exec(rd("wordpress", "scroll-craft-wp", "readme.txt"))[1], v);
  assert.equal(JSON.parse(rd("wordpress", "scroll-craft-wp", "blocks", "section", "block.json")).version, v);
  assert.match(rd("wordpress", "scroll-craft-wp", "blocks", "section", "index.asset.php"), new RegExp(`'version'\\s*=>\\s*'${v.replace(/[.]/g, "\\.")}'`));
});
test("AI add-on: header, constant and readme agree", () => {
  const php = rd("wordpress", "scroll-craft-ai", "scroll-craft-ai.php");
  const v = hdr(php, "Version");
  assert.match(v, SEMVER);
  assert.equal(new RegExp("'SCROLL_CRAFT_AI_VERSION',\\s*'([^']+)'").exec(php)[1], v);
  assert.equal(/^Stable tag:\s*(\S+)/m.exec(rd("wordpress", "scroll-craft-ai", "readme.txt"))[1], v);
});
test("HTML Edition: plugin.json and marketplace.json agree", () => {
  const p = JSON.parse(rd("plugins", "nateherk-design", ".claude-plugin", "plugin.json")).version;
  const m = JSON.parse(rd(".claude-plugin", "marketplace.json")).plugins.find((x) => /nateherk-design/.test(x.name)).version;
  assert.match(p, SEMVER);
  assert.equal(m, p);
});
test("engine: package.json and source agree", () => {
  const v = JSON.parse(rd("packages", "engine", "package.json")).version;
  assert.match(v, SEMVER);
  assert.match(rd("packages", "engine", "src", "scrollcraft.js"), new RegExp(`version:\\s*'${v.replace(/[.]/g, "\\.")}'`));
});

const have = spawnSync("php", ["-v"]).status === 0;
test("WordPress orders 0.4.0 < 1.0.0-rc.1 < 1.0.0 (an rc upgrades 0.4.0; the final release upgrades the rc)", { skip: have ? false : "php CLI not installed" }, () => {
  const r = spawnSync("php", ["-r", 'echo json_encode([version_compare("0.4.0","1.0.0-rc.1"),version_compare("1.0.0-rc.1","1.0.0-rc.2"),version_compare("1.0.0-rc.2","1.0.0"),version_compare("0.4.0","0.5.0-rc.1")]);'], { encoding: "utf8" });
  assert.deepEqual(JSON.parse(r.stdout), [-1, -1, -1, -1]);
});
