// Runs the dependency-free PHP tests of the optional AI add-on (SIMULATED: WordPress functions are stubbed; the core plugin's
// real scene validator, presets and exchange classes are loaded). Real-WordPress checks: tests/wp/seed/test-ai-addon.php.
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { ROOT } from "./helpers.mjs";

const have = spawnSync("php", ["-v"]).status === 0;
const REQUIRED = process.env.SCROLLCRAFT_REQUIRE_PHP === "1";
test("php present when required", () => { if (REQUIRED) assert.ok(have, "php is required here (SCROLLCRAFT_REQUIRE_PHP=1) but not installed"); });
test("AI add-on PHP unit tests pass (disabled by default, zero requests, SSRF, authorisation, limits, secrets, hostile output, abilities)", { skip: have ? false : "php CLI not installed" }, () => {
  const r = spawnSync("php", [path.join(ROOT, "wordpress", "scroll-craft-ai", "tests", "php", "run.php")], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /\d+ passed, 0 failed/);
  assert.doesNotMatch(r.stdout + r.stderr, /Warning:|Notice:|Deprecated:|Fatal error/, "no PHP warnings or notices");
});
test("the core plugin's own PHP tests still pass with the add-on present in the repository", { skip: have ? false : "php CLI not installed" }, () => {
  const r = spawnSync("php", [path.join(ROOT, "wordpress", "scroll-craft-wp", "tests", "php", "run.php")], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /\d+ passed, 0 failed/);
});
