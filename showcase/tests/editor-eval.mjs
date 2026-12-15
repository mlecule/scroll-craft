#!/usr/bin/env node
// Opens a showcase page in the real Elementor editor and photographs: the editor with the page, a selected Scroll Craft widget with its
// timeline, the layers list, and the in-editor animation preview. Reports editor console errors. Does NOT save anything.
//   SC_WP_COOKIES=<file> node showcase/tests/editor-eval.mjs <post id> <outdir> [section index]
import fs from "node:fs"; import { createRequire } from "node:module";
const require = createRequire(new URL("../../package.json", import.meta.url)); const { chromium } = require("playwright-core");
const BASE = process.env.SC_WP_BASE || "http://wordpress-plugin-lab.local"; const [POST, OUT, IDX = "0"] = process.argv.slice(2);
fs.mkdirSync(OUT, { recursive: true });
const EXE = ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe"].find((p) => fs.existsSync(p));
const b = await chromium.launch({ executablePath: EXE }); const ctx = await b.newContext({ viewport: { width: 1600, height: 950 } });
const host = new URL(BASE).hostname;
await ctx.addCookies(JSON.parse(fs.readFileSync(process.env.SC_WP_COOKIES, "utf8")).map((x) => ({ name: x.name, value: x.value, domain: host, path: "/", httpOnly: true })));
const p = await ctx.newPage(); const errs = [];
p.on("pageerror", (e) => errs.push("pageerror: " + e.message.slice(0, 200))); p.on("console", (m) => { if (m.type() === "error" && !/favicon|Failed to load resource/.test(m.text())) errs.push("console: " + m.text().slice(0, 200)); });
const t0 = Date.now();
await p.goto(`${BASE}/wp-admin/post.php?post=${POST}&action=elementor`, { waitUntil: "domcontentloaded" });
await p.waitForFunction(() => window.elementor?.documents?.getCurrent?.() && document.querySelector("#elementor-preview-iframe")?.contentWindow?.document?.querySelector(".elementor-widget-scroll-craft-section .sc-root"), null, { timeout: 120000 });
const loadMs = Date.now() - t0; await p.waitForTimeout(2500);
for (let i = 0; i < 3; i++) { const o = p.locator("#e-announcements-root .announcements-screen-overlay").first(); if (!(await o.isVisible().catch(() => false))) break; await p.keyboard.press("Escape"); await p.waitForTimeout(400); }
await p.screenshot({ path: `${OUT}/editor-0-loaded.png` });
const ids = await p.evaluate(() => { const o = []; const walk = (c) => (c.children || []).forEach((ch) => { if (ch.model.get("widgetType") === "scroll-craft-section") o.push(ch.id); walk(ch); }); walk(elementor.getPreviewContainer()); return o; });
console.log("scroll craft widgets in editor:", ids.length, "load ms:", loadMs);
const id = ids[+IDX];
await p.evaluate((i) => $e.run("document/elements/select", { container: elementor.getContainer(i) }), id); await p.waitForTimeout(1500);
await p.screenshot({ path: `${OUT}/editor-1-selected.png` });
// Open the Timeline section of the panel.
const sec = p.locator(".elementor-control-section_timeline").first();
if (await sec.count()) { await sec.click().catch(() => {}); await p.waitForTimeout(1500); await p.screenshot({ path: `${OUT}/editor-2-timeline.png` }); }
const lay = p.locator(".elementor-control-section_content").first();
if (await lay.count()) { await lay.click().catch(() => {}); await p.waitForTimeout(1200); await p.screenshot({ path: `${OUT}/editor-3-content.png` }); }
// Turn on the in-editor animation and scroll the preview.
await p.evaluate((i) => { const c = elementor.getContainer(i); $e.run("document/elements/settings", { container: c, settings: { editor_animation: "yes" } }); }, id); await p.waitForTimeout(2000);
const frame = p.frameLocator("#elementor-preview-iframe");
const info = await p.evaluate((i) => { const el = document.querySelector("#elementor-preview-iframe").contentDocument.querySelector(`.elementor-element-${i} .sc-root`); const r = el.getBoundingClientRect(); const w = document.querySelector("#elementor-preview-iframe").contentWindow; return { top: r.top + w.scrollY, h: r.height, vh: w.innerHeight }; }, id);
for (const q of [0.15, 0.5, 0.9]) {
  await p.evaluate(([y]) => document.querySelector("#elementor-preview-iframe").contentWindow.scrollTo(0, y), [Math.round(info.top + q * Math.max(1, info.h - info.vh))]); await p.waitForTimeout(1600);
  await p.screenshot({ path: `${OUT}/editor-4-play-${Math.round(q * 100)}.png` });
}
console.log("editor errors:", errs.length, errs.slice(0, 5));
await b.close();
