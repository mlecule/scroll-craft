#!/usr/bin/env node
// For every Scroll Craft section of the given pages, at several animation positions and three viewports, measure the real
// rectangles of visible text (not just document overflow) and report (a) text outside the screen horizontally and
// (b) visible text of two different pieces overlapping each other. Prints a JSON summary; exit 1 when anything is found.
//   node showcase/tests/clip-check.mjs <base-url> <path> [<path>...] [--at 0.15,0.5,0.9] [--out report.json]
import fs from "node:fs"; import { createRequire } from "node:module";
const require = createRequire(new URL("../../package.json", import.meta.url));
const { chromium } = require("playwright-core");
const args = process.argv.slice(2); const base = args[0];
const opt = (n, d) => { const i = args.indexOf("--" + n); return i >= 0 ? args[i + 1] : d; };
const flagIdx = new Set(args.flatMap((a, i) => (a.startsWith("--") ? [i, i + 1] : [])));
const paths = args.slice(1).filter((_, i) => !flagIdx.has(i + 1));
const at = opt("at", "0.15,0.5,0.9").split(",").map(Number);
const VPS = { desktop: { width: 1440, height: 900 }, tablet: { width: 820, height: 1180 }, mobile: { width: 390, height: 844 } };
const EXE = [process.env.SCROLLCRAFT_CHROME, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && fs.existsSync(p));
const browser = await chromium.launch({ executablePath: EXE, headless: true });
const findings = []; let measured = 0;
for (const [vn, vp] of Object.entries(VPS)) {
  const ctx = await browser.newContext({ viewport: vp, isMobile: vn === "mobile", hasTouch: vn !== "desktop" });
  const p = await ctx.newPage();
  for (const path of paths) {
    await p.goto(base + path, { waitUntil: "load", timeout: 90000 }); await p.waitForTimeout(2000);
    const secs = await p.evaluate(() => [...document.querySelectorAll("section.scroll-craft")].map((s) => { const a = s.querySelector("[data-sc-act]") || s; const r = a.getBoundingClientRect(); return { id: s.id, top: r.top + scrollY, h: r.height }; }));
    for (let i = 0; i < secs.length; i++) for (const q of at) {
      const s = secs[i], y = Math.round(s.top + q * Math.max(1, s.h - vp.height));
      await p.evaluate((yy) => scrollTo(0, yy), Math.max(0, y - 400)); await p.waitForTimeout(150);
      await p.evaluate((yy) => scrollTo(0, yy), y); await p.waitForTimeout(800);
      const r = await p.evaluate((id) => {
        const root = document.getElementById(id), vw = document.documentElement.clientWidth, items = [];
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const t = n.textContent.trim(); if (!t) continue;
          const el = n.parentElement, cs = getComputedStyle(el); let op = 1;
          for (let e = el; e && e !== root.parentElement; e = e.parentElement) { const c = getComputedStyle(e); op *= parseFloat(c.opacity); if (c.display === "none" || c.visibility === "hidden") op = 0; }
          if (op < 0.5 || el.closest("[aria-hidden='true'],.scroll-craft__notice,.sc-sr")) continue;
          const cue = el.closest("[data-sc-cue],figure,.scroll-craft__step") || el;
          const panning = !!el.closest(".scroll-craft--layout-gallery,.scroll-craft--layout-horizontal"); // a sideways track is meant to travel through the screen
          const rg = document.createRange(); rg.selectNodeContents(n);
          for (const b of rg.getClientRects()) if (b.width > 2 && b.height > 4) {
            // A font's line box is taller than its ink (line-height under 1 makes neighbouring boxes overlap while the glyphs do not), so
            // overlap is judged on the middle 56 % of each box, a fair stand-in for the visible letters.
            const pad = (b.bottom - b.top) * 0.22;
            items.push({ t: t.slice(0, 28), panning, cue: [...document.querySelectorAll("*")].indexOf(cue), l: b.left, r: b.right, tp: b.top + pad, bt: b.bottom - pad });
          }
        }
        const clipped = items.filter((b) => !b.panning && (b.l < -1 || b.r > vw + 1)).map((b) => `${b.t} [${Math.round(b.l)}..${Math.round(b.r)}]`);
        const overlaps = [];
        for (let a = 0; a < items.length; a++) for (let b = a + 1; b < items.length; b++) {
          const A = items[a], B = items[b]; if (A.cue === B.cue || A.panning || B.panning) continue;
          const ox = Math.min(A.r, B.r) - Math.max(A.l, B.l), oy = Math.min(A.bt, B.bt) - Math.max(A.tp, B.tp);
          if (ox > 6 && oy > 3) overlaps.push(`"${A.t}" over "${B.t}"`);
        }
        return { clipped, overlaps: [...new Set(overlaps)].slice(0, 3), n: items.length };
      }, s.id);
      measured++;
      if (r.clipped.length || r.overlaps.length) findings.push({ vp: vn, path, section: i, at: q, ...r });
    }
  }
  await ctx.close();
}
await browser.close();
const out = { base, paths, positions: at, measurements: measured, findings };
if (opt("out")) fs.writeFileSync(opt("out"), JSON.stringify(out, null, 1));
console.log(JSON.stringify({ measurements: measured, findings: findings.length }), findings.slice(0, 12).map((f) => `${f.vp} ${f.path} s${f.section}@${f.at}: ${[...f.clipped, ...f.overlaps].join("; ")}`).join("\n"));
process.exit(findings.length ? 1 : 0);
