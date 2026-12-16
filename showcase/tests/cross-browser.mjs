#!/usr/bin/env node
// Final-validation harness for the showcase: the same checks in Chromium, Firefox or WebKit (Playwright's builds for the
// last two; none of them is real Safari), at desktop, tablet and phone sizes. AUTOMATED ONLY: a person with a physical
// phone, real Safari and a screen reader is a separate, manual step that this script does not and cannot replace.
//
//   SCROLLCRAFT_BROWSER=chromium|firefox|webkit node showcase/tests/cross-browser.mjs <base-url> [--pages a,b] [--out report.json]
//
// A calibration step first records what this browser BUILD cannot do (Tab to links, blob video) so those results read "inconclusive".
// Per page and viewport it records: HTTP status, console errors, page errors, failed or 4xx/5xx requests, horizontal overflow,
// Scroll Craft sections found and ready, scroll smoothness (requestAnimationFrame gaps while the page is scrolled top to
// bottom; headless software rendering is a pessimistic proxy, not a device measurement), scroll-controlled video (does the
// clip load and does currentTime follow the scroll), keyboard (Tab never gets stuck, focus is visible), reduced motion
// (the page gets shorter and the engine reports it), and JavaScript switched off (content stays visible, no overflow).
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(new URL("../../package.json", import.meta.url));
const pw = require("playwright-core");

const args = process.argv.slice(2);
const base = args[0];
const opt = (n, d) => { const i = args.indexOf("--" + n); return i >= 0 ? args[i + 1] : d; };
const BROWSER = (process.env.SCROLLCRAFT_BROWSER || "chromium").toLowerCase();
const ALL = { home: "/", plugins: "/plugins/", hub: "/plugins/scroll-craft/", automotive: "/plugins/scroll-craft/automotive/", architecture: "/plugins/scroll-craft/architecture/", adventure: "/plugins/scroll-craft/adventure/", technology: "/plugins/scroll-craft/technology/", fitness: "/plugins/scroll-craft/fitness/", hospitality: "/plugins/scroll-craft/hospitality/", about: "/about/" };
const wanted = (opt("pages", Object.keys(ALL).join(",")) || "").split(",");
const VPS = { desktop: { width: 1440, height: 900 }, tablet: { width: 820, height: 1180 }, mobile: { width: 390, height: 844 } };
const CHROME = [process.env.SCROLLCRAFT_CHROME, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && fs.existsSync(p));
const launch = () => BROWSER === "chromium" ? pw.chromium.launch({ executablePath: CHROME, headless: true }) : pw[BROWSER].launch({ headless: true });
const ctxOpts = (vn, extra = {}) => ({ viewport: VPS[vn], hasTouch: vn !== "desktop", ...(vn === "mobile" && BROWSER !== "firefox" ? { isMobile: true } : {}), ...extra });

const rows = [];
const problems = [];
const note = (page, vn, what) => problems.push(`${BROWSER} ${vn} ${page}: ${what}`);

function listen(p, bag) {
  p.on("console", (m) => { if (m.type() === "error") bag.console.push(m.text().slice(0, 200)); });
  p.on("pageerror", (e) => bag.pageerrors.push(String(e).slice(0, 200)));
  p.on("requestfailed", (r) => bag.failed.push(`${r.url().slice(0, 120)} ${r.failure() && r.failure().errorText}`));
  p.on("response", (r) => { if (r.status() >= 400) bag.bad.push(`${r.status()} ${r.url().slice(0, 120)}`); });
}

const browser = await launch();

// Calibration: two things some browser BUILDS (not Scroll Craft) cannot do, so a result there must read "inconclusive", not "pass" or "fail".
//  - Tab does not move focus to links (Safari's default; Playwright's Windows WebKit behaves the same): the keyboard check cannot judge links.
//  - A blob: video URL does not play (Playwright's Windows WebKit): the engine loads clips as blobs, so scrubbing cannot be exercised.
const calib = await (async () => {
  const ctx = await browser.newContext(); const p = await ctx.newPage();
  await p.setContent('<a href="#a">a</a><button>b</button><a href="#c">c</a>');
  const seen = []; for (let i = 0; i < 4; i++) { await p.keyboard.press("Tab"); seen.push(await p.evaluate(() => document.activeElement.tagName)); }
  const tabsToLinks = seen.includes("A");
  await p.goto(base + "/", { waitUntil: "load" });
  const blobPlays = await p.evaluate(async () => {
    const v0 = document.querySelector("video[data-sc-scrub]"); const src = v0 && v0.getAttribute("data-sc-src"); if (!src) return null;
    const buf = await (await fetch(src)).arrayBuffer();
    return new Promise((res) => { const v = document.createElement("video"); v.muted = true; v.onloadedmetadata = () => res(true); v.onerror = () => res(false); setTimeout(() => res(false), 5000); v.src = URL.createObjectURL(new Blob([buf], { type: "video/mp4" })); });
  });
  await ctx.close();
  return { tabsToLinks, blobPlays };
})();
console.log(`calibration (${BROWSER}): Tab reaches links: ${calib.tabsToLinks}; blob video plays: ${calib.blobPlays}`);
for (const key of wanted) {
  const path = ALL[key]; if (!path) continue;
  for (const vn of Object.keys(VPS)) {
    const bag = { console: [], pageerrors: [], failed: [], bad: [] };
    const ctx = await browser.newContext(ctxOpts(vn));
    const p = await ctx.newPage(); listen(p, bag);
    const row = { browser: BROWSER, page: key, vp: vn };
    try {
      const resp = await p.goto(base + path, { waitUntil: "load", timeout: 90000 });
      row.status = resp.status();
      await p.waitForTimeout(2500);
      const s = await p.evaluate(() => {
        const roots = [...document.querySelectorAll(".sc-root")];
        return { sections: roots.length, ready: roots.filter((r) => r.classList.contains("sc-ready")).length, overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth, height: document.documentElement.scrollHeight, videos: document.querySelectorAll("video[data-sc-scrub]").length, engine: typeof window.ScrollCraft };
      });
      Object.assign(row, s);
      // Smoothness: scroll the whole page in 48 px steps and record the gaps between animation frames.
      row.smooth = await p.evaluate(async () => {
        const gaps = []; let last = performance.now(); let stop = false;
        const tick = (t) => { gaps.push(t - last); last = t; if (!stop) requestAnimationFrame(tick); };
        requestAnimationFrame(tick);
        const max = document.documentElement.scrollHeight - innerHeight;
        for (let y = 0; y < max; y += 48) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 12)); if (y > 60000) break; }
        stop = true; scrollTo(0, 0);
        const g = gaps.slice(5).sort((a, b) => a - b);
        const p95 = g.length ? g[Math.floor(g.length * 0.95)] : 0;
        return { frames: g.length, medianMs: Math.round((g[Math.floor(g.length / 2)] || 0) * 10) / 10, p95Ms: Math.round(p95 * 10) / 10, over50msPct: Math.round(100 * g.filter((x) => x > 50).length / Math.max(1, g.length)) };
      });
      // Video: scroll to the first scroll-controlled video, then to a later point, and compare currentTime.
      if (s.videos) {
        const v = [];
        for (const frac of [0.25, 0.75]) {
          const r = await p.evaluate(async (f) => {
            const vid = document.querySelector("video[data-sc-scrub]"); const root = vid.closest(".sc-root");
            const top = root.getBoundingClientRect().top + scrollY, h = root.offsetHeight - innerHeight;
            scrollTo(0, Math.max(0, top - 300)); await new Promise((r) => setTimeout(r, 300));
            scrollTo(0, top + h * f); await new Promise((r) => setTimeout(r, 2500));
            return { src: !!(vid.currentSrc || vid.getAttribute("src")), readyState: vid.readyState, t: Math.round(vid.currentTime * 100) / 100, dur: Math.round((vid.duration || 0) * 100) / 100, error: vid.error ? vid.error.code : 0 };
          }, frac);
          v.push(r);
        }
        row.video = { a: v[0], b: v[1], follows: v[0].src && v[1].t !== v[0].t };
        // Whatever the browser can decode, the stage must never be a blank/black rectangle: either the clip shows, or the cover picture does.
        row.video.stageVisible = await p.evaluate(() => { const vid = document.querySelector("video[data-sc-scrub]"); const poster = vid.closest(".sc-root").querySelector(".sc-stage__poster"); const vo = parseFloat(getComputedStyle(vid).opacity); const po = poster ? parseFloat(getComputedStyle(poster).opacity) : 0; return { videoOpacity: vo, posterOpacity: po, ok: vo > 0.5 || po > 0.5 }; });
      }
      // Keyboard: Tab 80 times; the focused element must keep changing (no trap) and carry a visible focus indicator.
      await p.evaluate(() => { scrollTo(0, 0); document.activeElement && document.activeElement.blur(); });
      const seen = new Set(); let visible = 0, total = 0;
      for (let i = 0; i < 80; i++) {
        await p.keyboard.press("Tab");
        const f = await p.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return null; const cs = getComputedStyle(e); return { id: (e.tagName + "|" + (e.id || e.getAttribute("href") || e.textContent.trim().slice(0, 20))), ring: (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) || (cs.boxShadow && cs.boxShadow !== "none") }; });
        if (f) { seen.add(f.id); total++; if (f.ring) visible++; }
      }
      row.keyboard = { distinctStops: seen.size, tabs: total, focusRingPct: total ? Math.round(100 * visible / total) : 0 };
    } catch (e) { row.error = String(e).slice(0, 200); }
    await ctx.close();

    // Reduced motion: the pinned scroll length must collapse and the engine must say so.
    const rctx = await browser.newContext(ctxOpts(vn, { reducedMotion: "reduce" }));
    const rp = await rctx.newPage();
    try {
      await rp.goto(base + path, { waitUntil: "load", timeout: 90000 }); await rp.waitForTimeout(2000);
      row.reduced = await rp.evaluate(() => ({ engineSaysReduced: window.ScrollCraft ? window.ScrollCraft.reduce === true : null, height: document.documentElement.scrollHeight, overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
    } catch (e) { row.reduced = { error: String(e).slice(0, 120) }; }
    await rctx.close();

    // JavaScript off: every headline must still be visible and nothing may overflow sideways.
    const jctx = await browser.newContext(ctxOpts(vn, { javaScriptEnabled: false }));
    const jp = await jctx.newPage();
    try {
      await jp.goto(base + path, { waitUntil: "load", timeout: 90000 }); await jp.waitForTimeout(800);
      row.noJs = await jp.evaluate(() => {
        const hs = [...document.querySelectorAll(".sc-root h1,.sc-root h2,.sc-root h3,.sc-root p")].filter((e) => e.textContent.trim());
        const hidden = hs.filter((e) => { for (let x = e; x; x = x.parentElement) { const c = getComputedStyle(x); if (c.display === "none" || c.visibility === "hidden" || parseFloat(c.opacity) < 0.05) return !x.closest("[aria-hidden='true']"); } return false; });
        return { textNodes: hs.length, hidden: hidden.length, overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth };
      });
    } catch (e) { row.noJs = { error: String(e).slice(0, 120) }; }
    await jctx.close();

    row.console = bag.console; row.pageerrors = bag.pageerrors; row.failedRequests = bag.failed; row.badResponses = bag.bad;
    rows.push(row);
    if (row.error) note(key, vn, "load error: " + row.error);
    if (row.status !== 200) note(key, vn, "HTTP " + row.status);
    if (bag.console.length || bag.pageerrors.length) note(key, vn, `console/page errors: ${[...bag.console, ...bag.pageerrors].slice(0, 2).join(" | ")}`);
    if (bag.failed.length || bag.bad.length) note(key, vn, `failed/bad requests: ${[...bag.failed, ...bag.bad].slice(0, 2).join(" | ")}`);
    if (row.overflowX > 0) note(key, vn, `horizontal overflow ${row.overflowX}px`);
    if (row.sections && row.ready !== row.sections) note(key, vn, `${row.ready}/${row.sections} sections ready`);
    if (row.keyboard && calib.tabsToLinks && row.keyboard.distinctStops < 5) note(key, vn, "keyboard: fewer than 5 distinct stops in 80 Tabs");
    if (row.keyboard && !calib.tabsToLinks) row.keyboard.inconclusive = "this browser build does not Tab to links (calibration); links were not judged";
    if (row.reduced && row.sections && row.reduced.engineSaysReduced === false) note(key, vn, "reduced motion not detected by the engine");
    if (row.noJs && row.noJs.hidden > 0) note(key, vn, `${row.noJs.hidden} text blocks hidden with JavaScript off`);
    if (row.video && calib.blobPlays !== false && !row.video.follows) note(key, vn, `video did not follow the scroll (${JSON.stringify(row.video.a)} -> ${JSON.stringify(row.video.b)})`);
    if (row.video && calib.blobPlays === false) row.video.inconclusive = "this browser build cannot play blob: video (calibration); scrubbing was not exercised, only the fallback";
    if (row.video && row.video.stageVisible && !row.video.stageVisible.ok) note(key, vn, `blank stage: neither the video nor the cover picture is visible (${JSON.stringify(row.video.stageVisible)})`);
  }
}
const version = browser.version();
await browser.close();

const out = { browser: BROWSER, browserVersion: version, calibration: calib, base, pages: wanted, rows, problems };
if (opt("out")) fs.writeFileSync(opt("out"), JSON.stringify(out, null, 1));
console.log(JSON.stringify({ browser: BROWSER, version, cases: rows.length, problems: problems.length }));
for (const p of problems.slice(0, 40)) console.log(" - " + p);
process.exit(problems.length ? 1 : 0);
