#!/usr/bin/env node
// Where does the time go? A CDP CPU profile (Profiler domain, 100 us sampling) of one case in one phase,
// printed as self time by function. Not part of the benchmark numbers: sampling changes timing.
//
//   node tests/perf/profile.mjs --case n50 --phase idle|scroll [--profile desktop|mobile] [--engine dir | --engine-baseline] [--ms 3000]
import { launch, serve } from "../support/browser.mjs";
import { CASES, PROFILES, CURRENT_ENGINE_DIR, BASELINE_ENGINE_DIR, loadEngine, siteFiles } from "./lib.mjs";
import path from "node:path";

const a = process.argv.slice(2);
const opt = (n, d) => { const i = a.indexOf("--" + n); return i < 0 ? d : (a[i + 1] && !a[i + 1].startsWith("--") ? a[i + 1] : true); };
const cn = String(opt("case", "n50")), phase = String(opt("phase", "idle")), pn = String(opt("profile", "desktop")), ms = +opt("ms", 3000);
if (!CASES[cn] || !PROFILES[pn]) { console.error("unknown case or profile"); process.exit(2); }
const engine = loadEngine(opt("engine-baseline") ? BASELINE_ENGINE_DIR : opt("engine") ? path.resolve(String(opt("engine"))) : CURRENT_ENGINE_DIR);
const browser = await launch();
const srv = await serve(siteFiles(cn, engine, { scrollVh: 8 }));
const ctx = await browser.newContext(PROFILES[pn].context);
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
if (PROFILES[pn].cpuThrottle > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: PROFILES[pn].cpuThrottle });
await page.goto(srv.url + "/", { waitUntil: "load" });
await page.waitForTimeout(600);
await cdp.send("Profiler.enable"); await cdp.send("Profiler.setSamplingInterval", { interval: 100 });
await cdp.send("Profiler.start");
if (phase === "scroll") {
  await page.evaluate(() => new Promise((res) => { let y = 0; const f = () => { y += 32; scrollTo({ top: y, behavior: "instant" }); y < 7000 ? requestAnimationFrame(f) : res(); }; f(); }));
} else await page.waitForTimeout(ms);
const { profile } = await cdp.send("Profiler.stop");
const dt = profile.timeDeltas, self = new Map(), byId = new Map(profile.nodes.map((n) => [n.id, n]));
let total = 0, idle = 0;
profile.samples.forEach((id, i) => {
  const n = byId.get(id), d = (dt[i] || 0) / 1000;
  total += d;
  if (n.callFrame.functionName === "(idle)") { idle += d; return; }
  const k = `${n.callFrame.functionName || "(anonymous)"} ${path.basename(n.callFrame.url || "")}:${n.callFrame.lineNumber + 1}`;
  self.set(k, (self.get(k) || 0) + d);
});
const busy = total - idle;
console.log(`case ${cn} ${pn} ${phase}: ${total.toFixed(0)} ms sampled, ${busy.toFixed(1)} ms not idle (${((busy / total) * 100).toFixed(2)}%)\n`);
for (const [k, v] of [...self.entries()].sort((x, y) => y[1] - x[1]).slice(0, 14)) console.log(`${v.toFixed(2).padStart(8)} ms  ${((v / busy) * 100).toFixed(0).padStart(3)}%  ${k}`);
await ctx.close(); await srv.close(); await browser.close();
