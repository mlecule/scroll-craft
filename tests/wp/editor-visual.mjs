#!/usr/bin/env node
// Drives the visual features in the REAL Elementor editor: timeline in the panel, undo/redo, presets, inline canvas text,
// real-engine preview and "Stop previewing". Prints one JSON report; exit 1 on any failure. Elementor Free only.
//   SC_WP_BASE=... SC_WP_COOKIES=<file> SC_WP_POST=<page id with one Scroll Craft widget> node tests/wp/editor-visual.mjs
// The page is MODIFIED (the seed script recreates it). Never run against a real site.
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(new URL("../../package.json", import.meta.url));
const { chromium } = require("playwright-core");
const BASE = process.env.SC_WP_BASE || "http://wordpress-plugin-lab.local";
const POST = process.env.SC_WP_POST;
const EXE = [process.env.SCROLLCRAFT_CHROME, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && fs.existsSync(p));
if (!POST || !EXE) { console.error("need SC_WP_POST and a Chromium-family browser"); process.exit(2); }
const results = [];
const check = (name, pass, detail = "") => results.push({ name, pass: !!pass, detail: String(detail).slice(0, 600) });
const errors = [];
const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 } });
const host = new URL(BASE).hostname;
async function login() {
  if (process.env.SC_WP_COOKIES) {
    await ctx.addCookies(JSON.parse(fs.readFileSync(process.env.SC_WP_COOKIES, "utf8")).map((x) => ({ name: x.name, value: x.value, domain: host, path: "/", httpOnly: true })));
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
const settle = (p, ms = 1200) => p.waitForTimeout(ms);
// Elementor commits a history item a moment after a change (it merges quick successive edits into one step), so a person
// cannot undo within that moment either. Wait it out, then undo or redo like the toolbar buttons do.
const history = async (p, dir) => { await p.waitForTimeout(2300); await p.evaluate((d) => $e.run("document/history/" + d), dir); await p.waitForTimeout(1200); };
const page = await ctx.newPage();
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message} @ ${String(e.stack || "").split("\n").slice(1, 3).join(" <- ")}`));
page.on("console", (m) => { if (m.type() === "error" && !/favicon|Failed to load resource/.test(m.text())) errors.push(`console: ${m.text().slice(0, 300)}`); });
const frame = () => page.frameLocator("#elementor-preview-iframe");
const wid = () => page.evaluate(() => elementor.getPreviewContainer().children[0].children.find((c) => c.model.get("widgetType") === "scroll-craft-section").id);
const layers = (id) => page.evaluate((i) => elementor.getContainer(i).settings.get("layers").models.map((m) => ({ a: m.get("appears_at"), d: m.get("disappears_at"), name: m.get("layer_name"), hidden: m.get("layer_hidden"), text: m.get("layer_text") })), id);
try {
  await page.goto(`${BASE}/wp-admin/post.php?post=${POST}&action=elementor`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.elementor?.documents?.getCurrent?.() && document.querySelector("#elementor-preview-iframe")?.contentWindow?.document?.querySelector(".elementor-widget-scroll-craft-section .sc-root"), null, { timeout: 90000 });
  await settle(page, 1500);
  for (let i = 0; i < 3; i++) { const o = page.locator("#e-announcements-root .announcements-screen-overlay").first(); if (!(await o.isVisible().catch(() => false))) break; const b = page.locator("#e-announcements-root button").first(); if (await b.isVisible().catch(() => false)) await b.click().catch(() => {}); else await page.keyboard.press("Escape"); await settle(page, 500); }
  const id = await wid();
  await page.evaluate((i) => $e.run("document/elements/select", { container: elementor.getContainer(i) }), id);
  await page.waitForSelector(".elementor-control-layers", { timeout: 15000 });

  // ---- Timeline section
  await page.locator("#elementor-panel .elementor-panel-navigation .elementor-tab-control-content").first().click().catch(() => {});
  await page.locator("#elementor-panel .elementor-control-section_timeline, #elementor-panel .elementor-panel-heading:has-text('Timeline')").first().click();
  await page.waitForSelector("#elementor-panel .sct .sct__row", { timeout: 15000 });
  const rows = await page.locator("#elementor-panel .sct__row").count();
  const n0 = (await layers(id)).length;
  check("the timeline shows one row per text piece", rows === n0 && n0 >= 2, `${rows} rows, ${n0} pieces`);

  // Keyboard: select the first start handle and move it; the widget's own setting must change, as ONE undo step.
  const before = await layers(id);
  const handle = page.locator("#elementor-panel .sct__row").first().locator("[data-handle='from']");
  await handle.focus();
  await page.keyboard.press("Shift+ArrowRight");
  await settle(page, 700);
  const after = await layers(id);
  check("moving a timeline handle changes the widget setting", String(after[0].a?.size) !== String(before[0].a?.size), JSON.stringify([before[0].a, after[0].a]));
  const histBefore = await page.evaluate(() => $e.components.get("document/history").manager?.getItems?.()?.length ?? null);
  await history(page, "undo");
  const undone = await layers(id);
  check("Elementor undo restores the previous timing", JSON.stringify(undone[0].a) === JSON.stringify(before[0].a), JSON.stringify([before[0].a, undone[0].a]));
  await history(page, "redo");
  const redone = await layers(id);
  check("Elementor redo re-applies it", JSON.stringify(redone[0].a) === JSON.stringify(after[0].a), JSON.stringify([after[0].a, redone[0].a]));

  // The list below and the timeline stay in step (edit through Elementor, the timeline follows).
  await page.evaluate((i) => $e.run("document/elements/settings", { container: elementor.getContainer(i).repeaters.layers.children[0], settings: { layer_name: "Opening line" } }), id);
  await settle(page, 1200);
  const nameShown = await page.locator("#elementor-panel .sct__row").first().innerText();
  check("an edit made in the list shows up in the timeline", /Opening line/.test(nameShown), nameShown);

  // Hide + duplicate + delete through the timeline tools.
  await page.locator("#elementor-panel .sct__row").first().locator("[data-act='visible']").first().click();
  await settle(page, 700);
  check("the hide tool hides the piece from the page", (await layers(id))[0].hidden === "yes", JSON.stringify((await layers(id))[0]));
  await history(page, "undo");
  await page.locator("#elementor-panel .sct__row").first().locator("[data-act='duplicate']").click();
  await settle(page, 900);
  check("the duplicate tool adds a piece", (await layers(id)).length === n0 + 1, String((await layers(id)).length));
  await history(page, "undo");
  check("undo removes the duplicate again", (await layers(id)).length === n0, String((await layers(id)).length));

  // ---- Real-engine preview from the playhead, and always a way out
  const seek = page.locator("#elementor-panel .sct input[type=range]").first();
  await seek.focus();
  await page.keyboard.press("ArrowRight");
  await settle(page, 2500);
  const scrub = await page.evaluate(() => { const w = document.querySelector("#elementor-preview-iframe").contentWindow; return { on: !!(w.ScrollCraftWP && w.ScrollCraftWP.scrub), inst: (w.ScrollCraft ? w.ScrollCraft.instances.length : 0), y: w.scrollY }; });
  check("scrubbing mounts the real engine on that widget and scrolls to the position", scrub.on && scrub.inst === 1 && scrub.y > 0, JSON.stringify(scrub));
  const stop = page.locator("#elementor-panel .sc-el-stop");
  check("a visible 'Stop previewing' control appears", await stop.isVisible());
  await stop.click();
  await settle(page, 2500);
  const stopped = await page.evaluate(() => { const w = document.querySelector("#elementor-preview-iframe").contentWindow; return { on: !!(w.ScrollCraftWP && w.ScrollCraftWP.scrub), inst: (w.ScrollCraft ? w.ScrollCraft.instances.length : 0), h: Math.round(w.document.querySelector(".sc-root").getBoundingClientRect().height), vh: w.innerHeight }; });
  check("stopping returns the widget to the static, easy-to-edit view", !stopped.on && stopped.inst === 0 && stopped.h < stopped.vh * 1.2, JSON.stringify(stopped));

  // ---- Inline editing on the canvas
  const h = frame().locator(".sc-root [data-sc-cue][contenteditable]").first();
  await h.waitFor({ state: "attached", timeout: 10000 });
  const ed0 = await layers(id);
  await h.click();
  await page.keyboard.press("Control+A");
  await page.keyboard.type("Typed on the canvas");
  await page.keyboard.press("Tab");
  await settle(page, 1500);
  const ed1 = await layers(id);
  check("typing on the canvas updates the widget's text", ed1.some((l) => l.text === "Typed on the canvas"), JSON.stringify(ed1.map((l) => l.text)));
  await history(page, "undo");
  check("undo reverts a canvas edit as one step", JSON.stringify((await layers(id)).map((l) => l.text)) === JSON.stringify(ed0.map((l) => l.text)), JSON.stringify((await layers(id)).map((l) => l.text)));
  await page.evaluate((i) => $e.run("document/elements/settings", { container: elementor.getContainer(i).repeaters.layers.children[0], settings: { layer_text: "Keep this <b>plain</b>" } }), id);
  await settle(page, 1200);
  const markup = await frame().locator(".sc-root [data-sc-cue]").first().innerHTML();
  check("markup in text never becomes HTML (it is removed or shown as text)", !/<b>/i.test(markup) && /Keep this/.test(markup) && (await layers(id))[0].text.includes("Keep this"), markup);

  // ---- Presets: apply replaces the content in one undoable step and keeps the section's own label
  await page.evaluate((i) => $e.run("document/elements/settings", { container: elementor.getContainer(i), settings: { section_label: "Mine" } }), id);
  await settle(page, 2500); // a separate action: Elementor merges edits made in quick succession into one history step
  await page.locator("#elementor-panel .elementor-panel-heading:has-text('Presets')").first().click();
  await page.waitForSelector("#elementor-panel .sc-el-preset", { timeout: 15000 });
  const presetCount = await page.locator("#elementor-panel .sc-el-preset").count();
  check("the preset gallery lists the built-in presets with previews", presetCount >= 11 && (await page.locator("#elementor-panel .sc-el-preset__thumb svg").count()) >= 11, String(presetCount));
  const textsBefore = (await layers(id)).map((l) => l.text).join("|");
  await page.locator("#elementor-panel .sc-el-preset[data-preset='hero-banner'] button.elementor-button-success").click();
  await settle(page, 2500);
  const textsApplied = (await layers(id)).map((l) => l.text).join("|");
  check("applying a preset replaces the pieces", textsApplied !== textsBefore && (await layers(id)).length >= 1, textsApplied);
  check("applying a preset keeps the section label", (await page.evaluate((i) => elementor.getContainer(i).settings.get("section_label"), id)) === "Mine");
  await history(page, "undo");
  check("one undo brings the earlier version back", (await layers(id)).map((l) => l.text).join("|") === textsBefore, (await layers(id)).map((l) => l.text).join("|"));

  // ---- Elementor global colours: a global chosen for a colour control reaches the scene as its current plain colour
  const gc = await page.evaluate(async (i) => {
    const c = elementor.getContainer(i);
    const all = await $e.data.get("globals/colors", {}, { refresh: true });
    const primary = all && all.data && all.data.primary ? { color: all.data.primary.value } : null;
    $e.run("document/elements/settings", { container: c, settings: { color_canvas: "", __globals__: { color_canvas: "globals/colors?id=primary" } } });
    await new Promise((r) => setTimeout(r, 3000));
    const root = document.querySelector("#elementor-preview-iframe").contentWindow.document.querySelector(".sc-root");
    return { want: primary && primary.color, got: getComputedStyle(root).getPropertyValue("--sc-canvas").trim() };
  }, id);
  check("a global colour is resolved to its current plain colour in the scene", !!gc.want && gc.got.toLowerCase() === String(gc.want).toLowerCase(), JSON.stringify(gc));

  // ---- Leaving the panel never leaves a pinned preview behind
  await page.evaluate(() => $e.run("document/elements/deselect-all"));
  await settle(page, 1500);
  const left = await page.evaluate(() => { const w = document.querySelector("#elementor-preview-iframe").contentWindow; return { on: !!(w.ScrollCraftWP && w.ScrollCraftWP.scrub), inst: (w.ScrollCraft ? w.ScrollCraft.instances.length : 0) }; });
  check("deselecting the widget leaves nothing running", !left.on && left.inst === 0, JSON.stringify(left));
  check("no JavaScript errors from Scroll Craft in the editor or preview", errors.filter((e) => /scroll-?craft|timeline|elementor-editor|elementor\.js/i.test(e)).length === 0, errors.filter((e) => /scroll-?craft|timeline|elementor-editor|elementor\.js/i.test(e)).join(" || "));
} catch (e) { check("the visual-editing run completed", false, String(e && e.stack || e).slice(0, 500)); }
await browser.close();
const failed = results.filter((r) => !r.pass).length;
console.log(JSON.stringify({ base: BASE, passed: results.length - failed, failed, results, otherErrors: errors }, null, 1));
process.exit(failed ? 1 : 0);
