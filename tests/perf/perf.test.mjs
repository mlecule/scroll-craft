// Smoke test of the performance harness: a SHORT run, machine-independent invariants only.
// Timing thresholds live in tests/perf/budgets.json and are enforced by `node tools/perf-check.mjs`,
// never here (CI runners differ in speed). Skips with a reason when there is no browser or no PHP;
// SCROLLCRAFT_REQUIRE_BROWSER=1 / SCROLLCRAFT_REQUIRE_PHP=1 turn a missing one into a failure.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { SKIP } from "../support/browser.mjs";
import { ROOT } from "../helpers.mjs";
import { runBench, toMarkdown } from "./bench.mjs";
import { phpAvailable, CASES } from "./lib.mjs";

const PHP_SKIP = phpAvailable() ? false : "php CLI not installed";
if (process.env.SCROLLCRAFT_REQUIRE_PHP === "1" && PHP_SKIP) throw new Error("php is required in CI but missing");
const SKIP_ALL = SKIP || PHP_SKIP;

test("budgets.json is well formed", () => {
  const b = JSON.parse(fs.readFileSync(path.join(ROOT, "tests", "perf", "budgets.json"), "utf8"));
  assert.equal(b.schema, 1);
  const ids = new Set();
  for (const x of b.budgets) {
    assert.ok(!ids.has(x.id), "duplicate budget id " + x.id); ids.add(x.id);
    assert.ok(["max", "min", "eq"].includes(x.op), x.id);
    assert.ok(["case", "derived", "static"].includes(x.scope), x.id);
    assert.equal(typeof x.desktop, "number", x.id); assert.equal(typeof x.mobile, "number", x.id);
    assert.ok(x.why && x.why.length > 20, `${x.id} needs a justification`);
    if (Array.isArray(x.cases)) for (const c of x.cases) assert.ok(CASES[c], `${x.id}: unknown case ${c}`);
    if (!x.invariant) assert.ok(x.rel, `${x.id}: a timing budget needs a relative allowance (rel)`);
  }
});

test("smoke benchmark: output schema and machine-independent invariants", { skip: SKIP_ALL, timeout: 180000 }, async () => {
  const r = await runBench({ label: "smoke", profiles: ["desktop"], cases: ["control", "n5", "media-rm"], runs: 1, idleMs: 800, scrollVh: 3, leakCycles: 3, leakWarmup: 1 });
  // schema
  assert.equal(r.schema, 1);
  for (const k of ["label", "createdAt", "engine", "env", "params", "static", "profiles"]) assert.ok(k in r, "missing " + k);
  assert.match(r.engine.sha256.js, /^[0-9a-f]{12}$/);
  assert.ok(r.engine.git.commit);
  assert.ok(r.env.browser && r.env.cpu);
  assert.ok(r.static.engineGzipBytes > 1000);
  const d = r.profiles.desktop.cases;
  const med = (c, id) => d[c].metrics[id]?.median;
  for (const c of Object.keys(d)) for (const [id, s] of Object.entries(d[c].metrics)) assert.ok("median" in s && "runs" in s, `${c}.${id} summary shape`);
  // no errors, no layout shift
  for (const c of ["n5", "media-rm"]) {
    assert.equal(med(c, "errors.count"), 0, `${c}: page errors ${JSON.stringify(d[c].info.errors)}`);
    assert.equal(med(c, "load.cls"), 0, `${c}: CLS at load`);
    assert.equal(med(c, "scroll.cls"), 0, `${c}: CLS during scroll`);
  }
  // instance count and listener counts are reported (values depend on the engine, so only their presence and sanity)
  assert.equal(med("n5", "instances.roots"), 5);
  assert.ok(Number.isInteger(med("n5", "instances.atLoad")) && med("n5", "instances.atLoad") <= 5);
  assert.ok(Number.isInteger(med("n5", "listeners.windowScroll")) && med("n5", "listeners.windowScroll") >= 1, "scroll listener count reported");
  assert.ok(Number.isInteger(med("n5", "listeners.windowResize")));
  assert.ok(med("n5", "listeners.windowTotal") >= 1);
  assert.equal(med("control", "listeners.windowScroll"), 0);
  assert.ok(med("n5", "idle.rafPerSec") >= 0 && "idle.rafPerSec" in d.n5.metrics);
  assert.ok(med("n5", "scroll.frames") > 20, "the scripted scroll produced frames");
  assert.ok("leak.heapGrowthKB" in d.n5.metrics, "leak check ran");
  // reduced motion: the clip is never fetched
  assert.equal(med("media-rm", "media.videoRequests"), 0, "no video fetch under prefers-reduced-motion");
  assert.equal(med("media-rm", "media.videoAtLoad"), 0);
  // markdown renders and the checker runs on the result
  assert.match(toMarkdown(r), /Profile: desktop/);
  const tmp = path.join(os.tmpdir(), `sc-perf-smoke-${process.pid}.json`);
  fs.writeFileSync(tmp, JSON.stringify(r));
  try {
    const c = spawnSync(process.execPath, [path.join(ROOT, "tools", "perf-check.mjs"), tmp, "--warn-only"], { encoding: "utf8" });
    assert.equal(c.status, 0, c.stderr);
    assert.match(c.stdout, /checks, \d+ violations/);
    const rel = spawnSync(process.execPath, [path.join(ROOT, "tools", "perf-check.mjs"), tmp, "--relative-to", tmp, "--warn-only"], { encoding: "utf8" });
    assert.equal(rel.status, 0, rel.stdout + rel.stderr);
    // relative to itself, only the machine-independent invariants can fail (the baseline engine is allowed to violate some); no timing check may
    const failed = (rel.stdout.match(/^\| \*\*FAIL\*\* \| \w+ \| ([\w-]+) /gm) || []).map((l) => l.split("|")[3].trim());
    const invariant = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, "tests", "perf", "budgets.json"), "utf8")).budgets.filter((b) => b.invariant).map((b) => b.id));
    for (const id of failed) assert.ok(invariant.has(id), `${id} failed relative to itself but is not an invariant`);
  } finally { fs.rmSync(tmp, { force: true }); }
});
