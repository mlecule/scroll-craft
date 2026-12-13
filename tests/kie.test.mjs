import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { SCRIPTS, tmp } from "./helpers.mjs";

const KIE = path.join(SCRIPTS, "kie.mjs");
// A clean environment: no key, no .env anywhere above the temp directory.
const cwd = tmp("sc-kie-");
const run = (args, env = {}) => {
  const e = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, HOME: cwd, USERPROFILE: cwd, ...env };
  return spawnSync(process.execPath, [KIE, ...args], { cwd, env: e, encoding: "utf8", timeout: 20000 });
};

test("dry run needs no key and no network, and the safety check is ON by default", () => {
  const r = run(["still", "a quiet street", "out/a.png", "--dry-run"]);
  assert.equal(r.status, 0, r.stderr);
  const j = JSON.parse(r.stdout);
  assert.equal(j.dryRun, true);
  assert.equal(j.input.nsfw_checker, true);
});

test("shot dry run never uploads local files", () => {
  const r = run(["shot", "slow push in", "head.png", "out/a.mp4", "--tail", "tail.png", "--dry-run"]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(JSON.parse(r.stdout).input.image_url, /would be uploaded/);
});

test("turning the safety check off is explicit and warns", () => {
  const flag = run(["still", "x", "o.png", "--dry-run", "--no-nsfw-check"]);
  assert.equal(JSON.parse(flag.stdout).input.nsfw_checker, false);
  assert.match(flag.stderr, /content-safety check is OFF/);
  const env = run(["still", "x", "o.png", "--dry-run"], { SCROLLCRAFT_NSFW_CHECK: "0" });
  assert.equal(JSON.parse(env.stdout).input.nsfw_checker, false);
});

test("generation can be hard-disabled", () => {
  for (const args of [["still", "x", "o.png"], ["shot", "x", "h.png", "o.mp4"], ["still", "x", "o.png", "--dry-run"]]) {
    const r = run(args, { SCROLLCRAFT_DISABLE_GENERATION: "1" });
    assert.equal(r.status, 2, args.join(" "));
    assert.match(r.stderr, /disabled/);
  }
});

test("a missing key fails cleanly only when a real call is attempted", () => {
  const r = run(["probe"]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /KIE_AI_API_KEY/);
});

test("non-https reference URLs are rejected, even in a dry run", () => {
  assert.notEqual(run(["still", "x", "o.png", "--ref", "http://example.com/a.png", "--dry-run"]).status, 0);
  assert.notEqual(run(["still", "x", "o.png", "--ref", "https://127.0.0.1/a.png", "--dry-run"]).status, 0);
  assert.equal(run(["still", "x", "o.png", "--ref", "https://example.com/a.png", "--dry-run"]).status, 0);
});
