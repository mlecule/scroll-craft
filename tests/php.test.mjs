// Runs the dependency-free PHP unit tests (SIMULATED: WordPress functions are stubbed).
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { ROOT } from "./helpers.mjs";

const have = spawnSync("php", ["-v"]).status === 0;
const REQUIRED = process.env.SCROLLCRAFT_REQUIRE_PHP === "1";
test("php present when required", () => { if (REQUIRED) assert.ok(have, "php is required here (SCROLLCRAFT_REQUIRE_PHP=1) but not installed"); });
test("PHP unit tests pass (scene validator parity with JS, renderer, escaping)", { skip: have ? false : "php CLI not installed" }, () => {
  const r = spawnSync("php", [path.join(ROOT, "wordpress", "scroll-craft-wp", "tests", "php", "run.php")], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /\d+ passed, 0 failed/);
});
