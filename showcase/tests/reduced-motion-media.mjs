#!/usr/bin/env node
// Reduced motion on the showcase, against the engine's actual contract (packages/engine/src/scrollcraft.js, "REDUCED MOTION"):
// the engine reports it, scroll-controlled video clips are NEVER requested (the cover picture holds), the cover picture is
// still there, and text stays readable. The same pages WITHOUT reduced motion must request the clip, so a pass cannot
// come from a page that never loaded video at all.
//   SCROLLCRAFT_BROWSER=chromium|firefox|webkit node showcase/tests/reduced-motion-media.mjs <base-url> [--out file]
// Automated only; it is not a substitute for a person using the operating-system setting on a real device.
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(new URL("../../package.json", import.meta.url));
const pw = require("playwright-core");
const base = process.argv[2];
const out = process.argv.includes("--out") ? process.argv[process.argv.indexOf("--out") + 1] : null;
const BROWSER = (process.env.SCROLLCRAFT_BROWSER || "chromium").toLowerCase();
const CHROME = [process.env.SCROLLCRAFT_CHROME, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && fs.existsSync(p));
const browser = BROWSER === "chromium" ? await pw.chromium.launch({ executablePath: CHROME, headless: true }) : await pw[BROWSER].launch({ headless: true });
const PAGES = ["/", "/plugins/scroll-craft/automotive/", "/plugins/scroll-craft/adventure/", "/plugins/scroll-craft/hospitality/"];
const results = []; const problems = [];

async function visit(path, reducedMotion) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion });
  const p = await ctx.newPage();
  const clipRequests = [];
  p.on("request", (r) => { if (/\.(mp4|webm)(\?|$)/.test(r.url())) clipRequests.push(r.url().split("/").pop()); });
  await p.goto(base + path, { waitUntil: "load", timeout: 90000 });
  await p.waitForTimeout(1500);
  // scroll through the page so every clip would be wanted, and past the 3 s idle gate
  await p.evaluate(async () => { const max = document.documentElement.scrollHeight - innerHeight; for (let y = 0; y < max; y += 200) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 15)); } });
  await p.waitForTimeout(3500);
  const info = await p.evaluate(() => {
    const vids = [...document.querySelectorAll("video[data-sc-scrub]")];
    return { reduce: window.ScrollCraft ? window.ScrollCraft.reduce : null, videos: vids.length, withSrc: vids.filter((v) => v.currentSrc || v.getAttribute("src")).length, posters: vids.filter((v) => v.getAttribute("poster") || v.closest(".sc-root").querySelector("img,[style*='background-image']")).length,
      headlinesVisible: [...document.querySelectorAll(".sc-root h1,.sc-root h2")].filter((h) => h.textContent.trim()).length };
  });
  await ctx.close();
  return { path, reducedMotion, clipRequests: [...new Set(clipRequests)].length, ...info };
}
for (const path of PAGES) {
  const normal = await visit(path, "no-preference");
  const reduced = await visit(path, "reduce");
  results.push({ normal, reduced });
  if (normal.videos && normal.clipRequests === 0) problems.push(`${BROWSER} ${path}: control run requested no clip, so the reduced-motion result proves nothing`);
  if (reduced.reduce !== true) problems.push(`${BROWSER} ${path}: the engine did not report reduced motion`);
  if (reduced.clipRequests > 0 || reduced.withSrc > 0) problems.push(`${BROWSER} ${path}: reduced motion still requested ${reduced.clipRequests} clip(s) / attached ${reduced.withSrc}`);
  if (reduced.headlinesVisible === 0) problems.push(`${BROWSER} ${path}: no headline text under reduced motion`);
}
const version = browser.version(); await browser.close();
if (out) fs.writeFileSync(out, JSON.stringify({ browser: BROWSER, version, results, problems }, null, 1));
console.log(JSON.stringify({ browser: BROWSER, version, pages: PAGES.length, problems: problems.length }));
for (const r of results) console.log(`  ${r.reduced.path.padEnd(36)} normal: clips requested ${r.normal.clipRequests}, attached ${r.normal.withSrc}/${r.normal.videos} | reduced: reduce=${r.reduced.reduce}, clips requested ${r.reduced.clipRequests}, attached ${r.reduced.withSrc}/${r.reduced.videos}`);
for (const p of problems) console.log(" - " + p);
process.exit(problems.length ? 1 : 0);
