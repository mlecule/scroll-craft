#!/usr/bin/env node
// Showcase inspector: opens a page, and for every Scroll Craft section screenshots meaningful animation progress positions.
// Also records horizontal overflow, console/page errors, failed requests, section sizes and whether each section pinned.
//   node showcase/tests/shoot.mjs <url> <outdir> [--vp desktop|tablet|mobile|all] [--at 0,0.25,0.5,0.75,1] [--sections 1,3] [--full]
import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module";
const require = createRequire(new URL("../../package.json", import.meta.url));
const { chromium } = require("playwright-core");
const args = process.argv.slice(2); const url = args[0]; const out = path.resolve(args[1] || "shots");
const opt = (n, d) => { const i = args.indexOf("--" + n); return i >= 0 ? args[i + 1] : d; };
const VPS = { desktop: { width: 1440, height: 900 }, tablet: { width: 820, height: 1180 }, mobile: { width: 390, height: 844 } };
const fmt = opt("fmt", "png"); const shot = (f) => (fmt === "jpg" ? { path: f.replace(/\.png$/, ".jpg"), type: "jpeg", quality: 72 } : { path: f });
const which = opt("vp", "desktop"); const vps = which === "all" ? Object.keys(VPS) : which.split(",");
const at = opt("at", "0,0.25,0.5,0.75,1").split(",").map(Number); const only = opt("sections", "") ? opt("sections").split(",").map(Number) : null;
const EXE = [process.env.SCROLLCRAFT_CHROME, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe"].find((p) => p && fs.existsSync(p));
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: EXE, headless: true });
const slug = (u) => new URL(u).pathname.replace(/\/|\?/g, "_").replace(/^_+|_+$/g, "") || "home";
const report = [];
for (const v of vps) {
  const ctx = await browser.newContext({ viewport: VPS[v], deviceScaleFactor: 1, hasTouch: v !== "desktop", isMobile: v === "mobile" });
  const p = await ctx.newPage(); const errs = []; const bad = [];
  p.on("console", (m) => { if (m.type() === "error") errs.push(m.text().slice(0, 200)); });
  p.on("pageerror", (e) => errs.push("pageerror: " + e.message.slice(0, 200)));
  p.on("requestfailed", (r) => bad.push(r.url().slice(0, 120) + " " + (r.failure()?.errorText || "")));
  p.on("response", (r) => { if (r.status() >= 400) bad.push(r.status() + " " + r.url().slice(0, 120)); });
  await p.goto(url, { waitUntil: "load", timeout: 90000 }); await p.waitForTimeout(2500);
  await p.evaluate(() => document.fonts && document.fonts.ready);
  const info = await p.evaluate(() => ({
    sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, h: document.documentElement.scrollHeight,
    secs: [...document.querySelectorAll("section.scroll-craft")].map((s) => { const act = s.querySelector("[data-sc-act]"); const r = (act || s).getBoundingClientRect(); return { id: s.id, cls: s.className.replace(/sc-root|scroll-craft |sc-ready|scroll-craft--media/g, "").trim(), top: Math.round(r.top + scrollY), h: Math.round(r.height), layers: s.querySelectorAll("[data-sc-cue],.scroll-craft__panel,figure").length }; }),
  }));
  const base = `${slug(url)}-${v}`;
  const rec = { url, viewport: v, overflowX: info.sw - info.cw, pageHeight: info.h, sections: [], errors: errs, failed: [...new Set(bad)] };
  if (args.includes("--full")) { await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); } scrollTo(0, 0); }); await p.screenshot({ path: `${out}/${base}-full.png`, fullPage: true }); }
  for (let i = 0; i < info.secs.length; i++) {
    if (only && !only.includes(i)) continue;
    const s = info.secs[i]; const vh = VPS[v].height; const travel = Math.max(1, s.h - vh);
    const pins = [];
    for (const q of at) {
      const y = Math.round(s.top + q * travel);
      // approach by scrolling in steps so lazy mounting and scroll listeners see real scrolling
      await p.evaluate((yy) => window.scrollTo(0, yy), Math.max(0, y - 400)); await p.waitForTimeout(250);
      await p.evaluate((yy) => window.scrollTo(0, yy), y); await p.waitForTimeout(900);
      const st = await p.evaluate((id) => { const e = document.getElementById(id); const stg = e && e.querySelector(".sc-stage"); const r = stg && stg.getBoundingClientRect(); return { top: r ? Math.round(r.top) : null, ready: e ? e.classList.contains("sc-ready") : false }; }, s.id);
      pins.push({ q, stageTop: st.top, ready: st.ready });
      await p.screenshot(shot(`${out}/${base}-s${i}-${String(Math.round(q * 100)).padStart(3, "0")}.png`));
    }
    rec.sections.push({ index: i, id: s.id, layout: s.cls, heightPx: s.h, screens: +(s.h / vh).toFixed(2), pins });
  }
  report.push(rec); await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/${slug(url)}-report.json`, JSON.stringify(report, null, 1));
for (const r of report) console.log(`${r.viewport}: overflowX=${r.overflowX} sections=${r.sections.length} errors=${r.errors.length} failed=${r.failed.length} height=${r.pageHeight}`, r.errors.slice(0, 3), r.failed.slice(0, 3));
