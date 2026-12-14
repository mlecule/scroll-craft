#!/usr/bin/env node
// Replace cases of one benchmark result with freshly measured ones (same engine, same harness version):
//   node tools/perf-merge.mjs docs/perf/baseline.json docs/perf/rerun.json [--cases media,hero]
//   node tools/perf-merge.mjs docs/perf/baseline.json --recompute-listeners   # re-derive listeners.windowTotal from the stored per-type counts
// Used when a harness metric was fixed and only some cases need re-measuring. Records what was merged in params.mergedCases.
import fs from "node:fs";
import path from "node:path";
import { toMarkdown, ownWindowListeners } from "../tests/perf/bench.mjs";
import { summarize } from "../tests/perf/lib.mjs";

const [target, patch] = process.argv.slice(2).filter((a) => !a.startsWith("--") && a !== process.argv[process.argv.indexOf("--cases") + 1]);
const recompute = process.argv.includes("--recompute-listeners");
const ci = process.argv.indexOf("--cases");
const only = ci > 0 ? process.argv[ci + 1].split(",") : null;
if (recompute && target) {
  const t = JSON.parse(fs.readFileSync(target, "utf8")); let n = 0;
  for (const prof of Object.values(t.profiles)) for (const c of Object.values(prof.cases)) {
    const live = c.info?.liveListeners; if (!live || !c.metrics["listeners.windowTotal"]) continue;
    c.metrics["listeners.windowTotal"] = summarize(c.metrics["listeners.windowTotal"].runs.map(() => ownWindowListeners(live))); n++; // counts are deterministic: identical in every run
  }
  t.params.mergedCases = [...(t.params.mergedCases || []), { note: "listeners.windowTotal re-derived without Playwright's own window listeners (harness fix)", cases: n }];
  fs.writeFileSync(target, JSON.stringify(t, null, 2) + "\n"); fs.writeFileSync(target.replace(/\.json$/, ".md"), toMarkdown(t) + "\n");
  console.log(`recomputed windowTotal in ${n} cases`); process.exit(0);
}
if (!target || !patch) { console.error("usage: node tools/perf-merge.mjs <target.json> <patch.json> [--cases a,b]"); process.exit(2); }
const t = JSON.parse(fs.readFileSync(target, "utf8")), p = JSON.parse(fs.readFileSync(patch, "utf8"));
if (t.engine.sha256.js !== p.engine.sha256.js || t.engine.sha256.css !== p.engine.sha256.css) { console.error("refusing: the two results measured different engine files"); process.exit(1); }
const merged = [];
for (const [pn, prof] of Object.entries(p.profiles)) {
  if (!t.profiles[pn]) continue;
  for (const [cn, c] of Object.entries(prof.cases)) if (!only || only.includes(cn)) { t.profiles[pn].cases[cn] = c; merged.push(`${pn}/${cn}`); }
}
t.params.mergedCases = [...(t.params.mergedCases || []), { from: p.label, at: p.createdAt, cases: merged }];
fs.writeFileSync(target, JSON.stringify(t, null, 2) + "\n");
fs.writeFileSync(target.replace(/\.json$/, ".md"), toMarkdown(t) + "\n");
console.log(`merged ${merged.length} case results from ${p.label} into ${path.basename(target)}`);
