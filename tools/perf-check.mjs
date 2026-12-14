#!/usr/bin/env node
// Check a benchmark result against the budgets, or against an earlier result.
//
//   node tools/perf-check.mjs docs/perf/after.json                          # absolute: every budget in tests/perf/budgets.json
//   node tools/perf-check.mjs docs/perf/after.json --relative-to docs/perf/baseline.json   # regression ratios (use this in CI)
//   ... --profile desktop   --report docs/perf/check.md   --warn-only
//
// Exit code 1 on any violation (0 with --warn-only). Absolute mode is for the same class of
// machine the budgets were written for; CI runners differ in speed, so CI should use --relative-to
// (plus the machine-independent invariants, which relative mode also enforces).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf("--" + n); return i < 0 ? undefined : (args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : true); };
const file = args.find((a) => !a.startsWith("--") && args[args.indexOf(a) - 1] !== "--relative-to" && args[args.indexOf(a) - 1] !== "--profile" && args[args.indexOf(a) - 1] !== "--budgets" && args[args.indexOf(a) - 1] !== "--report");
if (!file || flag("help")) { console.log("usage: node tools/perf-check.mjs <result.json> [--relative-to <baseline.json>] [--profile desktop|mobile] [--budgets file] [--report out.md] [--warn-only] [--invariants-only]"); process.exit(file ? 0 : 2); }

const load = (p) => JSON.parse(fs.readFileSync(path.resolve(p), "utf8"));
const result = load(file);
const base = flag("relative-to") ? load(String(flag("relative-to"))) : null;
const budgets = load(String(flag("budgets") || path.join(ROOT, "tests", "perf", "budgets.json"))).budgets;
const only = flag("profile") ? String(flag("profile")).split(",") : null;

function value(r, profile, b, caseName) {
  if (b.scope === "static") return r.static?.[b.metric] ?? null;
  const p = r.profiles?.[profile];
  if (!p) return undefined;
  if (b.scope === "derived") return p.derived?.[b.metric] ?? null;
  const m = p.cases?.[caseName]?.metrics?.[b.metric];
  return m === undefined ? undefined : m.median;
}
const casesOf = (r, profile, b) => b.scope !== "case" ? [null]
  : (b.cases === "*" ? Object.keys(r.profiles?.[profile]?.cases || {}).filter((c) => c !== "control") : b.cases);
const ok = (op, v, lim) => (op === "max" ? v <= lim : op === "min" ? v >= lim : v === lim);
const fmt = (v) => (v === null || v === undefined ? "n/a" : Number.isInteger(v) ? String(v) : v.toFixed(Math.abs(v) < 10 ? 3 : 1));

const rows = [];
for (const profile of Object.keys(result.profiles || {})) {
  if (only && !only.includes(profile)) continue;
  for (const b of budgets) {
    if (flag("invariants-only") && !b.invariant) continue; // deterministic checks only (counts, request order, bytes, CLS): safe as a hard gate on any machine
    if (base && !b.invariant && !b.rel) continue;
    for (const c of casesOf(result, profile, b)) {
      const v = value(result, profile, b, c);
      if (v === undefined || v === null) continue; // not measured in this run, or n/a (e.g. no video request happened)
      const row = { profile, id: b.id, case: c || "-", metric: b.metric, unit: b.unit || "", value: v };
      if (!base) {
        row.limit = `${b.op === "max" ? "<=" : b.op === "min" ? ">=" : "=="} ${b[profile === "desktop" ? "desktop" : "mobile"]}`;
        row.pass = ok(b.op, v, b[profile === "desktop" ? "desktop" : "mobile"]);
      } else {
        const before = value(base, profile, b, c);
        row.before = before;
        if (b.invariant) { // machine independent: absolute limit also in relative mode
          const lim = b[profile === "desktop" ? "desktop" : "mobile"];
          row.limit = `${b.op === "max" ? "<=" : b.op === "min" ? ">=" : "=="} ${lim} (invariant)`;
          row.pass = ok(b.op, v, lim);
        } else if (before === null || before === undefined) { row.limit = "no baseline"; row.pass = true; }
        else if (b.op === "max") { const lim = before * b.rel.ratio + b.rel.slack; row.limit = `<= ${fmt(lim)} (${b.rel.ratio}x + ${b.rel.slack})`; row.pass = v <= lim; }
        else { const lim = before / b.rel.ratio - b.rel.slack; row.limit = `>= ${fmt(lim)}`; row.pass = v >= lim; }
      }
      rows.push(row);
    }
  }
}

const bad = rows.filter((r) => !r.pass);
const lines = [`# Budget check: ${result.label}${base ? ` relative to ${base.label}` : " (absolute budgets)"}`, "",
  `Engine ${result.engine?.dir} js ${result.engine?.sha256?.js}, git ${result.engine?.git?.commit}. ${rows.length} checks, ${bad.length} violations.`, "",
  `| result | profile | budget | case | value | ${base ? "before | " : ""}limit |`, `|---|---|---|---|---:|${base ? "---:|" : ""}---|`];
for (const r of [...bad, ...rows.filter((x) => x.pass)]) lines.push(`| ${r.pass ? "pass" : "**FAIL**"} | ${r.profile} | ${r.id} | ${r.case} | ${fmt(r.value)} ${r.unit} | ${base ? fmt(r.before) + " | " : ""}${r.limit} |`);
const text = lines.join("\n");
console.log(text);
if (flag("report")) fs.writeFileSync(path.resolve(String(flag("report"))), text + "\n");
if (bad.length) console.error(`\n${bad.length} budget violation(s).`);
process.exit(bad.length && !flag("warn-only") ? 1 : 0);
