#!/usr/bin/env node
// Front-end matrix for the Elementor widget pages (seed-elementor-widget.php) in a running WordPress.
//   SC_WP_BASE=http://wordpress-plugin-lab.local SC_WP_IDS='{"defaults":86,...}' node tests/wp/widget-matrix.mjs
// The caller activates the theme under test; the theme label is only recorded (SC_WP_THEME).
// Per page and viewport it records: HTTP status, console/page errors, sections found, sections mounted,
// pinned at mid-scroll, horizontal overflow. Extra checks: independence of several widgets, per-device scroll
// length, reduced motion, JavaScript disabled, conditional assets. Prints one JSON report; exit 1 on any failure.
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(new URL("../../package.json", import.meta.url));
const { chromium } = require("playwright-core");

const BASE = process.env.SC_WP_BASE || "http://wordpress-plugin-lab.local";
const IDS = JSON.parse(process.env.SC_WP_IDS || "{}");
const THEME = process.env.SC_WP_THEME || "unknown";
const PLAIN = process.env.SC_WP_PLAIN_ID; // optional: a page with no Scroll Craft content
const EXE = [process.env.SCROLLCRAFT_CHROME, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && fs.existsSync(p));
if (!EXE || !IDS.defaults) { console.error("need a Chromium-family browser and SC_WP_IDS"); process.exit(2); }
const VIEWPORTS = { desktop: { width: 1440, height: 900 }, tablet: { width: 820, height: 1180 }, mobile: { width: 390, height: 844 } };
// Pages that must pin everywhere. 'overflow' is the documented limitation; 'badlink' has nothing to pin besides one heading.
const MUST_PIN = ["defaults", "boxed", "canvas", "fullwidth", "multiple", "responsive", "image", "video", "badlink"].filter((k) => IDS[k]);
const rows = [];
const fails = [];
const record = (page, vp, data, bad) => { rows.push({ page, vp, ...data }); if (bad) fails.push(`${page}/${vp}: ${bad}`); };
const browser = await chromium.launch({ executablePath: EXE, headless: true });
const settle = (p, ms = 500) => p.waitForTimeout(ms);
const scrollTo = async (p, y) => { await p.evaluate((v) => window.scrollTo(0, v), y); await p.waitForTimeout(450); };

async function open(vpName, extra = {}) {
  const ctx = await browser.newContext({ viewport: VIEWPORTS[vpName], isMobile: vpName !== "desktop", hasTouch: vpName !== "desktop", ...extra });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("console", (m) => { if (m.type() === "error" && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  return { ctx, p, errors };
}

for (const [vp] of Object.entries(VIEWPORTS)) {
  for (const key of [...MUST_PIN, "overflow"].filter((k) => IDS[k])) {
    const { ctx, p, errors } = await open(vp);
    const res = await p.goto(`${BASE}/?page_id=${IDS[key]}`, { waitUntil: "load" });
    await settle(p, 600);
    const info = await p.evaluate(() => {
      const roots = [...document.querySelectorAll(".sc-root")];
      return {
        found: roots.length,
        ready: roots.filter((r) => r.classList.contains("sc-ready")).length,
        overflowX: document.documentElement.scrollWidth - innerWidth,
        php: /(?:Fatal error|Parse error|Warning|Notice|Deprecated)<\/b>:/.test(document.body.innerHTML),
        liveNotice: !!document.querySelector(".scroll-craft__notice"),
      };
    });
    let pinned = [];
    for (let i = 0; i < info.found; i++) {
      const geo = await p.evaluate((n) => { const r = document.querySelectorAll("[data-sc-act=pin]")[n].getBoundingClientRect(); return [scrollY + r.top, r.height - innerHeight]; }, i);
      await scrollTo(p, Math.round(geo[0] + geo[1] * 0.5));
      pinned.push(Math.abs(await p.evaluate((n) => Math.round(document.querySelectorAll(".sc-stage")[n].getBoundingClientRect().top), i)) <= 2);
    }
    let bad = "";
    if (res.status() !== 200) bad = `HTTP ${res.status()}`;
    else if (info.php) bad = "PHP diagnostics in the page";
    else if (errors.length) bad = "console/page errors: " + errors.slice(0, 2).join(" | ");
    else if (info.found < 1) bad = "no section rendered";
    else if (info.overflowX > 0) bad = `horizontal overflow ${info.overflowX}px`;
    else if (key !== "overflow" && info.ready !== info.found) bad = `only ${info.ready}/${info.found} mounted`;
    else if (key !== "overflow" && !pinned.every(Boolean)) bad = `not pinned: ${pinned}`;
    else if (key === "overflow" && pinned.some(Boolean)) bad = "overflow:hidden container was expected to block pinning";
    record(key, vp, { status: res.status(), found: info.found, ready: info.ready, pinned: pinned.join("/"), overflowX: info.overflowX }, bad);
    await ctx.close();
  }
}

// Independence: while inside widget 1, widgets 2 and 3 have not started.
if (IDS.multiple) {
  const { ctx, p } = await open("desktop");
  await p.goto(`${BASE}/?page_id=${IDS.multiple}`, { waitUntil: "load" });
  await settle(p, 600);
  const geo = await p.evaluate(() => [...document.querySelectorAll("[data-sc-act=pin]")].map((e) => { const r = e.getBoundingClientRect(); return [scrollY + r.top, r.height - innerHeight]; }));
  await scrollTo(p, Math.round(geo[0][0] + geo[0][1] * 0.6));
  const op = await p.$$eval(".sc-root .sc-body", (els) => els.map((e) => +getComputedStyle(e).opacity));
  const colours = await p.$$eval(".sc-root", (els) => els.map((e) => getComputedStyle(e).getPropertyValue("--sc-canvas").trim()));
  record("multiple-independence", "desktop", { opacity: op.map((x) => x.toFixed(2)).join("/"), canvases: colours.join(",") }, op.length === 3 && op[0] > 0.9 && op[1] < 0.1 && op[2] < 0.1 && new Set(colours).size === 3 ? "" : `not independent: ${op} ${colours}`);
  await ctx.close();
}

// Per-device scroll length (responsive page: 5 / 3 / 1.5 screens).
if (IDS.responsive) {
  for (const [vp, want] of [["desktop", 5], ["tablet", 3], ["mobile", 1.5]]) {
    const { ctx, p } = await open(vp);
    await p.goto(`${BASE}/?page_id=${IDS.responsive}`, { waitUntil: "load" });
    await settle(p, 700);
    const got = await p.evaluate(() => { const e = document.querySelector("[data-sc-act=pin]"); return Math.round((e.getBoundingClientRect().height / innerHeight) * 100) / 100; });
    record("responsive-span", vp, { screens: got, want }, Math.abs(got - want) < 0.06 ? "" : `scroll length ${got} screens, wanted ${want}`);
    await ctx.close();
  }
  // Crossing a breakpoint after load re-mounts with the right length, without stacking instances.
  const { ctx, p } = await open("desktop");
  await p.goto(`${BASE}/?page_id=${IDS.responsive}`, { waitUntil: "load" });
  await settle(p, 600);
  await p.setViewportSize({ width: 390, height: 844 });
  await settle(p, 1200);
  const after = await p.evaluate(() => ({ screens: Math.round((document.querySelector("[data-sc-act=pin]").getBoundingClientRect().height / innerHeight) * 100) / 100, instances: ScrollCraft.instances.length }));
  record("responsive-resize", "desktop->mobile", after, Math.abs(after.screens - 1.5) < 0.06 && after.instances === 1 ? "" : `after resize: ${JSON.stringify(after)}`);
  await ctx.close();
}

// Reduced motion: every piece of text is readable at the end of the scroll. Only the section being scrolled is checked:
// later sections mount lazily (engine 1.0) and keep their pre-animation state until they come near the screen.
{
  const { ctx, p } = await open("desktop", { reducedMotion: "reduce" });
  await p.goto(`${BASE}/?page_id=${IDS.defaults}`, { waitUntil: "load" });
  await settle(p, 600);
  const geo = await p.evaluate(() => { const r = document.querySelector("[data-sc-act=pin]").getBoundingClientRect(); return [scrollY + r.top, r.height - innerHeight]; });
  await scrollTo(p, Math.round(geo[0] + geo[1] * 0.95));
  const vis = await p.evaluate(() => { const root = document.querySelector("[data-sc-act=pin]").closest(".sc-root"); return [...root.querySelectorAll("[data-sc-cue]")].map((e) => +getComputedStyle(e).opacity); });
  record("reduced-motion", "desktop", { opacity: vis.map((x) => x.toFixed(2)).join("/") }, vis.length >= 2 && vis.every((o) => o > 0.9) ? "" : `text not visible under reduced motion: ${vis}`);
  await ctx.close();
}

// JavaScript disabled: the content is ordinary, readable HTML and nothing is hidden.
{
  const { ctx, p } = await open("desktop", { javaScriptEnabled: false });
  await p.goto(`${BASE}/?page_id=${IDS.defaults}`, { waitUntil: "load" });
  const r = await p.evaluate(() => {
    const root = document.querySelector(".sc-root");
    const texts = [...root.querySelectorAll("[data-sc-cue]")].map((e) => { const c = getComputedStyle(e); const b = e.getBoundingClientRect(); return c.opacity === "1" && c.visibility === "visible" && b.height > 0; });
    return { texts, ready: root.classList.contains("sc-ready"), h: Math.round(root.getBoundingClientRect().height) };
  });
  record("javascript-disabled", "desktop", { visible: r.texts.join("/"), ready: r.ready, height: r.h }, r.texts.length >= 2 && r.texts.every(Boolean) && !r.ready && r.h < 1800 ? "" : `content not readable without JavaScript: ${JSON.stringify(r)}`);
  await ctx.close();
}

// The engine script is blocked (extension, CSP, network): same expectation.
{
  const { ctx, p } = await open("desktop");
  await p.route(/scrollcraft\.js/, (r) => r.abort());
  await p.goto(`${BASE}/?page_id=${IDS.defaults}`, { waitUntil: "load" });
  await settle(p, 500);
  const ok = await p.evaluate(() => [...document.querySelectorAll(".sc-root [data-sc-cue]")].every((e) => { const c = getComputedStyle(e); return c.opacity === "1" && e.getBoundingClientRect().height > 0; }));
  record("engine-blocked", "desktop", { readable: ok }, ok ? "" : "content hidden when the engine script is blocked");
  await ctx.close();
}

// Conditional assets: a page without the widget loads nothing from the plugin; a page with several loads each file once.
if (PLAIN) {
  const r = await fetch(`${BASE}/?page_id=${PLAIN}`).then((x) => x.text());
  record("assets-plain-page", "-", { clean: !/scroll-craft-wp|scrollcraft\.js|scrollcraft\.scoped\.css/.test(r) }, /scroll-craft-wp|scrollcraft\.js|scrollcraft\.scoped\.css/.test(r) ? "plugin assets loaded on a page without a section" : "");
}
{
  const html = await fetch(`${BASE}/?page_id=${IDS.multiple}`).then((x) => x.text());
  const count = (re) => (html.match(re) || []).length;
  const c = { engine: count(/assets\/engine\/scrollcraft\.js\?/g), css: count(/scroll-craft-wp\.css\?/g), front: count(/assets\/frontend\.js\?/g), handler: count(/assets\/elementor\.js\?/g) };
  record("assets-once", "-", c, Object.values(c).every((n) => n === 1) ? "" : `assets must load once on a page with 3 widgets: ${JSON.stringify(c)}`);
}

// A widget with an invalid button link must not break the page or print the link.
if (IDS.badlink) {
  const html = await fetch(`${BASE}/?page_id=${IDS.badlink}`).then((x) => x.text());
  record("bad-link", "-", { javascriptHref: /href="javascript:/i.test(html) }, /href="javascript:/i.test(html) ? "unsafe link reached the page" : "");
}

await browser.close();
console.log(JSON.stringify({ theme: THEME, base: BASE, checks: rows.length, failed: fails.length, fails, rows }, null, 1));
process.exit(fails.length ? 1 : 0);
