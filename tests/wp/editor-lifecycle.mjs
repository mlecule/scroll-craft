#!/usr/bin/env node
// Drives the REAL Elementor editor (Chromium family) through the widget's lifecycle and prints one JSON report.
//   SC_WP_BASE=http://wordpress-plugin-lab.local SC_WP_COOKIES=<file> SC_WP_POST=<page id> node tests/wp/editor-lifecycle.mjs
// Auth: either SC_WP_COOKIES (JSON [{name,value}] made with WP-CLI; no password is ever typed) or SC_WP_USER + SC_WP_PASS.
// SC_WP_POST is a page whose Elementor data holds one Scroll Craft widget in a container. It is MODIFIED and saved (the lab
// seed script recreates it). SC_WP_OVERFLOW_POST (optional) is a page with the widget inside an Overflow: Hidden container.
// Exit code 1 when any check fails. Elementor Free only.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(new URL("../../package.json", import.meta.url));
const { chromium } = require("playwright-core");
import { record, unexplained, coreCause } from "../support/error-compare.mjs";

const BASE = process.env.SC_WP_BASE || "http://wordpress-plugin-lab.local";
const POST = process.env.SC_WP_POST;
const OVERFLOW_POST = process.env.SC_WP_OVERFLOW_POST;
const EXE = [process.env.SCROLLCRAFT_CHROME, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && fs.existsSync(p));
if (!POST || !EXE) { console.error("need SC_WP_POST and a Chromium-family browser"); process.exit(2); }

const results = [];
const check = (name, pass, detail = "") => { results.push({ name, pass: !!pass, detail: String(detail) }); };
// Errors are captured with their FULL message and stack, never just a snippet. A baseline error excuses a later one only when
// the message is identical and the top stack frames come from the same scripts; a stack that touches a Scroll Craft file is
// never excused (see the comparison at the end). Stack traces stay in the report so a failure can be diagnosed.
const errors = [];
const rec = (list, kind, message, stack) => list.push(record(kind, message, stack));
const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 } });
const host = new URL(BASE).hostname;
async function login() {
  if (process.env.SC_WP_COOKIES) {
    const c = JSON.parse(fs.readFileSync(process.env.SC_WP_COOKIES, "utf8"));
    await ctx.addCookies(c.map((x) => ({ name: x.name, value: x.value, domain: host, path: "/", httpOnly: true })));
    return;
  }
  const p = await ctx.newPage();
  // The submit occasionally does nothing on a loaded CI runner (the page stays on wp-login.php with no error shown), so the
  // login is attempted up to three times, each a genuine form submit, and every failed attempt is reported by what the page shows.
  const notes = [];
  for (let attempt = 1; attempt <= 3; attempt++) {
    await p.goto(`${BASE}/wp-login.php`, { waitUntil: "load" });
    await p.fill("#user_login", process.env.SC_WP_USER || "admin");
    await p.fill("#user_pass", process.env.SC_WP_PASS || "password");
    // The redirect target (the dashboard) can be slow on a busy CI runner (update checks, news widgets), and what matters here is only
    // that the login succeeded: wait for the redirect to start and for the auth cookie, not for the whole dashboard to load.
    await p.click("#wp-submit");
    try {
      await p.waitForURL(/\/wp-admin\//, { waitUntil: "commit", timeout: 40000 });
      notes.length = 0;
      break;
    } catch (e) {
      // Say what the login page shows instead of only "timeout", so a CI failure can be diagnosed from the log.
      const shown = await p.evaluate(() => ({ url: location.href, error: (document.querySelector("#login_error") || {}).textContent || "", title: document.title })).catch(() => ({}));
      notes.push(`attempt ${attempt}: ${JSON.stringify(shown)}`);
      if (attempt === 3) throw new Error("login did not redirect: " + notes.join(" | "));
    }
  }
  const authed = (await ctx.cookies()).some((c) => /^wordpress_logged_in_/.test(c.name));
  if (!authed) throw new Error("login failed: no auth cookie after the redirect");
  await p.close();
}
await login();
if (process.env.SC_WP_THROTTLE) {
  // Emulate a slow CI runner: CPU slowdown factor for every page of this context.
  ctx.on("page", async (pg) => { const c = await ctx.newCDPSession(pg); await c.send("Emulation.setCPUThrottlingRate", { rate: Number(process.env.SC_WP_THROTTLE) }); });
}

// A user's first visit to the Elementor editor can show Elementor's own announcement dialog (an AI trial promotion) over the whole
// editor. It is not part of this plugin; a person would close it, so the test does too (and records that it appeared).
async function dismissElementorPromos(page) {
  for (let i = 0; i < 3; i++) {
    const overlay = page.locator("#e-announcements-root .announcements-screen-overlay").first();
    if (!(await overlay.isVisible().catch(() => false))) {
      await page.waitForTimeout(700);
      if (!(await overlay.isVisible().catch(() => false))) return;
    }
    promosDismissed++;
    // The dialog's close control is its only <button>; "Skip" is plain text. Fall back to Escape.
    const close = page.locator("#e-announcements-root button").first();
    if (await close.isVisible().catch(() => false)) await close.click({ timeout: 5000 }).catch(() => {});
    else await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
  }
}
let promosDismissed = 0;

async function openEditor(post) {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => rec(errors, "pageerror", e.message, e.stack));
  page.on("console", (m) => { if (m.type() === "error" && !/favicon|Failed to load resource/.test(m.text())) { const loc = m.location(); rec(errors, "console", m.text(), `x\n${loc.url || ""}:${loc.lineNumber}:${loc.columnNumber}`); } });
  await page.goto(`${BASE}/wp-admin/post.php?post=${post}&action=elementor`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.elementor?.documents?.getCurrent?.() && document.querySelector("#elementor-preview-iframe")?.contentWindow?.document?.querySelector(".elementor-widget-scroll-craft-section .sc-root"), null, { timeout: 90000 });
  await page.waitForTimeout(1200);
  await dismissElementorPromos(page);
  return page;
}
// State of the preview frame, read from inside it.
const state = (page) => page.evaluate(() => {
  const w = document.querySelector("#elementor-preview-iframe").contentWindow;
  const roots = [...w.document.querySelectorAll(".sc-root")];
  const inst = w.ScrollCraft ? w.ScrollCraft.instances : [];
  return {
    roots: roots.length,
    ready: roots.filter((r) => r.classList.contains("sc-ready")).length,
    instances: inst.length,
    liveInstances: inst.filter((i) => i.__root && i.__root.isConnected).length,
    detached: inst.filter((i) => i.__root && !i.__root.isConnected).length,
    ids: roots.map((r) => r.id),
    text: roots.map((r) => [...r.childNodes].filter((n) => !(n.classList && n.classList.contains("scroll-craft__editor-toggle"))).map((n) => n.textContent).join("").replace(/\s+/g, " ").trim().slice(0, 120)),
    height: roots[0] ? Math.round(roots[0].getBoundingClientRect().height) : 0,
    vh: w.innerHeight,
    notice: roots.map((r) => (r.querySelector(".scroll-craft__notice--live") || {}).textContent || ""),
  };
});
const widgets = (page) => page.evaluate(() => elementor.getPreviewContainer().children[0].children.filter((c) => c.model.get("widgetType") === "scroll-craft-section").map((c) => c.id));
const settle = (page, ms = 1500) => page.waitForTimeout(ms);

try {
// ---- 1. Panel
let page = await openEditor(POST);
const cats = await page.evaluate(() => [...document.querySelectorAll("#elementor-panel-elements-categories .elementor-panel-category-title")].map((e) => e.textContent.trim().split("\n")[0]));
check("widget category 'Scroll Craft' is in the panel", cats.includes("Scroll Craft"), cats.join(" | "));
await page.fill("input[placeholder*='Search']", "scroll craft");
await settle(page, 600);
const found = await page.evaluate(() => [...document.querySelectorAll(".elementor-element .title")].map((e) => e.textContent.trim()));
check("widget is found by searching 'scroll craft'", found.includes("Scroll Craft Section"), found.join(","));

// ---- 2. Initial preview is usable, static, and not pinned
let s = await state(page);
check("preview shows the default content", /Tell your story/.test(s.text[0] || ""), s.text[0]);
check("editor preview is static by default (engine not running)", s.instances === 0 && s.ready === 0, JSON.stringify({ i: s.instances, r: s.ready }));
check("static preview is not a tall pinned stage (editing stays easy)", s.height < s.vh * 1.2, `${s.height}px vs viewport ${s.vh}px`);

// ---- 3. Real drag from the panel onto the page
const before = (await widgets(page)).length;
await page.fill("input[placeholder*='Search']", "scroll craft");
await settle(page, 400);
const item = page.locator(".elementor-element:has(.title:text-is('Scroll Craft Section'))").first();
const target = page.frameLocator("#elementor-preview-iframe").locator(".elementor-widget-scroll-craft-section").first();
// A real mouse drag, retried: Elementor's drag layer needs the pointer to dwell over the preview before a drop is accepted,
// and a loaded CI machine needs longer than a developer laptop. Every attempt is a genuine pointer drag, never an API call.
let w = await widgets(page);
let dragNote = "";
for (let attempt = 1; attempt <= 3 && w.length < before + 1; attempt++) {
  await target.scrollIntoViewIfNeeded();
  const ib = await item.boundingBox();
  const tb = await target.boundingBox(); // already in page coordinates (Playwright resolves frame offsets)
  // Aim at the lower part of the widget that is actually visible in the viewport, never below the fold.
  const vh = page.viewportSize().height;
  // SC-S10: Elementor 4 draws overlays over the canvas (a promotional bar along the bottom edge, the floating Structure panel).
  // A drop aimed at an overlay never reaches the preview, so pick the lowest point of the widget whose topmost element,
  // seen from the editor page itself, is the preview iframe. (The previous fixed offset of 40px from the window edge landed on that bar.)
  const aimX = tb.x + Math.min(tb.width / 2, 400);
  let aimY = Math.min(tb.y + tb.height - 24, vh - 40);
  for (let y = aimY; y > tb.y + 40; y -= 8) {
    const top = await page.evaluate(([x, yy]) => { const e = document.elementFromPoint(x, yy); return e ? e.id : ""; }, [aimX, y]);
    if (top === "elementor-preview-iframe") { aimY = y; break; }
  }
  const dwell = 400 * attempt;
  await page.mouse.move(ib.x + ib.width / 2, ib.y + ib.height / 2);
  await page.mouse.down();
  await page.mouse.move(ib.x + 100, ib.y + 40, { steps: 6 });
  await page.mouse.move(aimX, aimY - 10, { steps: 12 });
  await page.waitForTimeout(dwell);
  await page.mouse.move(aimX + 2, aimY, { steps: 4 });
  await page.waitForTimeout(dwell / 2);
  dragNote += ` [attempt ${attempt}: placeholder=${await page.evaluate(() => !!document.querySelector("#elementor-preview-iframe").contentWindow.document.querySelector(".elementor-widget-placeholder, .elementor-sortable-placeholder, .elementor-first-add"))}, at=${await page.evaluate(([x, y]) => { const f = document.querySelector("#elementor-preview-iframe"); const r = f.getBoundingClientRect(); const e = f.contentWindow.document.elementFromPoint(x - r.x, y - r.y); return e ? e.tagName + "." + String(e.className).slice(0, 50) : "none"; }, [aimX, aimY])}]`;
  await page.mouse.up();
  await settle(page, 2500);
  w = await widgets(page);
  if (w.length < before + 1) {
    const shotDir = process.env.SC_WP_SHOTS || os.tmpdir();
    fs.mkdirSync(shotDir, { recursive: true });
    await page.screenshot({ path: path.join(shotDir, `drag-attempt-${attempt}.png`) }).catch(() => {});
    dragNote += ` [item=${await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? e.tagName + "." + String(e.className).slice(0, 60) + " in " + String((e.closest("[id]") || {}).id) : "none"; }, [ib.x + ib.width / 2, ib.y + ib.height / 2])}, itemBox=${JSON.stringify(ib)}, targetBox=${JSON.stringify(tb)}, aim=${Math.round(aimX)},${Math.round(aimY)}]`;
  }
}
check("dragging the widget onto the page adds exactly one", w.length === before + 1, `${before} -> ${w.length}${dragNote}`);
s = await state(page);
check("the dragged widget has a usable preview with default text", s.roots === w.length && s.text.every((t) => /Tell your story/.test(t)), JSON.stringify(s.text));
check("every section has a unique id", new Set(s.ids).size === s.ids.length, s.ids.join(","));

// ---- 4. Editing a setting updates the preview
const first = w[0];
await page.evaluate((id) => { const c = elementor.getContainer(id); $e.run("document/elements/select", { container: c }); }, first);
await page.waitForSelector(".elementor-control-layers", { timeout: 15000 });
// Real panel interaction: open the first text piece and type into its field.
await page.locator("#elementor-panel .elementor-repeater-row-item-title").first().click();
const ta = page.locator("#elementor-panel textarea[data-setting='layer_text']").first();
await ta.waitFor({ state: "visible", timeout: 10000 });
await ta.fill("Typed in the panel");
await settle(page, 2500);
s = await state(page);
check("typing into the panel field updates the preview", s.text.some((t) => /Typed in the panel/.test(t)), JSON.stringify(s.text));

// ---- 5. Changing the background colour updates the preview
await page.evaluate((id) => $e.run("document/elements/settings", { container: elementor.getContainer(id), settings: { color_canvas: "#123456" } }), first);
await settle(page, 2000);
const canvas = await page.evaluate(() => getComputedStyle(document.querySelector("#elementor-preview-iframe").contentWindow.document.querySelector(".sc-root")).getPropertyValue("--sc-canvas").trim());
check("changing the background colour updates the preview", canvas === "#123456", canvas);

// ---- 6. Live animation toggle: exactly one engine instance per section, however often it re-renders
await page.evaluate((id) => $e.run("document/elements/settings", { container: elementor.getContainer(id), settings: { editor_animation: "yes" } }), first);
await settle(page, 2500);
s = await state(page);
check("with 'Play the animation' on, the engine runs on that widget only", s.ready === 1 && s.liveInstances === 1, JSON.stringify({ roots: s.roots, ready: s.ready, live: s.liveInstances }));
for (let i = 0; i < 6; i++) {
  await page.evaluate(([id, i2]) => $e.run("document/elements/settings", { container: elementor.getContainer(id), settings: { section_label: "Edit number " + i2 } }), [first, i]);
  await settle(page, 700);
}
await settle(page, 1500);
s = await state(page);
check("six re-renders leave no stacked or orphaned engine instances", s.instances === 1 && s.detached === 0, JSON.stringify({ instances: s.instances, detached: s.detached }));

// ---- 7. Duplicate and delete
await page.evaluate((id) => $e.run("document/elements/duplicate", { container: elementor.getContainer(id) }), first);
await settle(page, 2500);
w = await widgets(page);
s = await state(page);
check("duplicating adds one widget with its own unique id", w.length === before + 2 && new Set(s.ids).size === s.ids.length, `${w.length} widgets, ids ${s.ids.join(",")}`);
check("the duplicate keeps the content", s.text.filter((t) => /Typed in the panel/.test(t)).length >= 1);
check("after duplicating, instances match live live sections", s.instances === s.liveInstances && s.detached === 0, JSON.stringify({ i: s.instances, live: s.liveInstances, det: s.detached }));
await page.evaluate(() => { const kids = elementor.getPreviewContainer().children[0].children.filter((c) => c.model.get("widgetType") === "scroll-craft-section"); $e.run("document/elements/delete", { container: kids[kids.length - 1] }); });
await settle(page, 2000);
w = await widgets(page);
s = await state(page);
check("deleting removes the widget and its engine instance", w.length === before + 1 && s.detached === 0 && s.instances === s.liveInstances, JSON.stringify({ widgets: w.length, instances: s.instances, detached: s.detached }));

// ---- 8. Save, reload, reopen
await page.evaluate((id) => $e.run("document/elements/settings", { container: elementor.getContainer(id), settings: { editor_animation: "", section_label: "Saved label" } }), first);
await settle(page, 1200);
await page.evaluate(() => $e.run("document/save/update"));
await page.waitForFunction(() => !elementor.documents.getCurrent().editor.isChanged, null, { timeout: 30000 }).catch(() => {});
await settle(page, 2000);
const savedCount = (await widgets(page)).length;
await page.close();
page = await openEditor(POST);
w = await widgets(page);
s = await state(page);
check("after saving and reopening, the widgets are all still there", w.length === savedCount, `${savedCount} -> ${w.length}`);
const kept = await page.evaluate(() => elementor.getPreviewContainer().children[0].children.filter((c) => c.model.get("widgetType") === "scroll-craft-section").map((c) => ({ label: c.settings.get("section_label"), n: c.settings.get("layers").length, first: c.settings.get("layers").models[0].get("layer_text"), canvas: c.settings.get("color_canvas") })));
check("the configured scene is preserved (text, label, colour, number of pieces)", kept.some((k) => k.label === "Saved label" && k.canvas === "#123456" && k.n === 2 && k.first === "Typed in the panel"), JSON.stringify(kept));
// ---- 9. Refreshes do not duplicate engine instances
for (let i = 0; i < 2; i++) { await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForFunction(() => document.querySelector("#elementor-preview-iframe")?.contentWindow?.document?.querySelector(".sc-root"), null, { timeout: 90000 }); await settle(page, 1500); }
s = await state(page);
const liveRoots = await page.evaluate(() => document.querySelector("#elementor-preview-iframe").contentWindow.document.querySelectorAll(".sc-root[data-sc-live='yes']").length);
check("after two editor refreshes there is exactly one engine instance per live section", s.instances === liveRoots && s.detached === 0, JSON.stringify({ roots: s.roots, liveRoots, instances: s.instances }));

// ---- 10. Responsive: tablet/mobile scroll length is stored per device and printed for the front end
await page.evaluate((id) => $e.run("document/elements/settings", { container: elementor.getContainer(id), settings: { scroll_length: 4, scroll_length_tablet: 3, scroll_length_mobile: 2 } }), (await widgets(page))[0]);
await settle(page, 2000);
const attrs = await page.evaluate(() => { const r = document.querySelector("#elementor-preview-iframe").contentWindow.document.querySelector(".sc-root"); return ["data-sc-span-desktop", "data-sc-span-tablet", "data-sc-span-mobile"].map((a) => r.getAttribute(a)).join("/"); });
check("desktop/tablet/mobile scroll lengths reach the page", attrs === "4/3/2", attrs);
await page.evaluate(() => $e.run("panel/change-device-mode", { device: "mobile" }));
await settle(page, 1200);
const mobileUi = await page.evaluate(() => document.querySelector("#elementor-preview-iframe").contentWindow.innerWidth);
check("editor responsive preview switches the frame to mobile width", mobileUi <= 767, `${mobileUi}px`);
await page.evaluate(() => $e.run("panel/change-device-mode", { device: "desktop" }));
await page.close();

// ---- 11. Sticky diagnostics (container with Overflow: Hidden)
if (OVERFLOW_POST) {
  page = await openEditor(OVERFLOW_POST);
  await settle(page, 2500);
  s = await state(page);
  check("an Overflow: Hidden container produces an actionable editor note", /Overflow/.test(s.notice[0] || "") && /container/i.test(s.notice[0] || ""), s.notice[0]);
  await page.evaluate(() => { const top = elementor.getPreviewContainer().children[0]; $e.run("document/elements/settings", { container: top, settings: { overflow: "" } }); });
  await settle(page, 2500);
  s = await state(page);
  check("the note disappears once the container is fixed", (s.notice[0] || "") === "", s.notice[0]);
  // A clip that comes from the theme or custom CSS rather than an Elementor container is named as such.
  await page.evaluate(() => { const d = document.querySelector("#elementor-preview-iframe").contentWindow.document; const r = d.querySelector(".sc-root"); let e = r.parentElement; while (e && e !== d.body) { if (!/(^|\s)(e-con|elementor)/.test(e.className)) { e.style.overflow = "hidden"; break; } e = e.parentElement; } });
  await settle(page, 2000);
  s = await state(page);
  check("a theme or custom-CSS clip gets a note that names the theme", /theme or custom CSS/.test(s.notice[0] || ""), s.notice[0]);
  await page.close();
}

} catch (e) {
  // A crash must still produce a report (and a failing exit code), not a bare stack trace.
  check("the lifecycle ran to completion", false, String(e && e.message).split("\n")[0]);
}

// Errors thrown by Elementor or WordPress themselves (a given Elementor/WordPress pairing can have some) must not be blamed on this
// plugin, and must not be hidden either: open a plain page with no Scroll Craft widget in the same editor and compare.
const baseline = [];
if (process.env.SC_WP_BASELINE_POST) {
  const bp = await ctx.newPage();
  bp.on("pageerror", (e) => rec(baseline, "pageerror", e.message, e.stack));
  bp.on("console", (m) => { if (m.type() === "error" && !/favicon|Failed to load resource/.test(m.text())) { const loc = m.location(); rec(baseline, "console", m.text(), `x\n${loc.url || ""}:${loc.lineNumber}:${loc.columnNumber}`); } });
  await bp.goto(`${BASE}/wp-admin/post.php?post=${process.env.SC_WP_BASELINE_POST}&action=elementor`, { waitUntil: "domcontentloaded" });
  await bp.waitForFunction(() => window.elementor?.documents?.getCurrent?.(), null, { timeout: 90000 });
  await bp.waitForTimeout(2500);
  await dismissElementorPromos(bp);
  await bp.close();
}
const ours = unexplained(errors, baseline);
const show = (e) => `${e.kind}: ${e.message.slice(0, 300)} @ ${e.raw}`;
check("no JavaScript errors from Scroll Craft in the editor or preview", ours.length === 0, ours.slice(0, 5).map(show).join(" || "));
const attributed = errors.filter((e) => coreCause(e));
check("(info) errors attributed to WordPress core by exact message and an all-core stack (reported, not hidden)", true, attributed.length ? `${attributed.length}: ${[...new Set(attributed.map((e) => coreCause(e).name + " :: " + show(e)))].join(" || ")}` : "none");
check("(info) errors that Elementor itself raises with no Scroll Craft widget on the page", true, baseline.length ? `${baseline.length} on a plain page: ${[...new Set(baseline.map(show))].slice(0, 3).join(" || ")}` : "none");
await browser.close();
const failed = results.filter((r) => !r.pass);
console.log(JSON.stringify({ base: BASE, passed: results.length - failed.length, failed: failed.length, results }, null, 1));
process.exit(failed.length ? 1 : 0);
