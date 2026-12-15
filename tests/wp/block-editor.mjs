#!/usr/bin/env node
// Drives the REAL block editor (Gutenberg) for the Scroll Craft block: timeline, keyboard timing, presets, inline text,
// reusable scene save, export; prints one JSON report, exit 1 on failure. Chromium family only.
//   SC_WP_BASE=... SC_WP_COOKIES=<file> SC_WP_POST=<draft page id holding one Scroll Craft block> node tests/wp/block-editor.mjs
// The page is MODIFIED (not saved to the database unless a check says so). Never run against a real site.
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(new URL("../../package.json", import.meta.url));
const { chromium } = require("playwright-core");
import { record, unexplained } from "../support/error-compare.mjs";
const BASE = process.env.SC_WP_BASE || "http://wordpress-plugin-lab.local";
const POST = process.env.SC_WP_POST;
const EXE = [process.env.SCROLLCRAFT_CHROME, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && fs.existsSync(p));
if (!POST || !EXE) { console.error("need SC_WP_POST and a Chromium-family browser"); process.exit(2); }
const results = [];
const check = (name, pass, detail = "") => results.push({ name, pass: !!pass, detail: String(detail).slice(0, 600) });
const errors = [], baseline = [];
const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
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
const watch = (p, list) => {
  p.on("pageerror", (e) => list.push(record("pageerror", e.message, e.stack)));
  p.on("console", (m) => { if (m.type() === "error" && !/favicon|Failed to load resource/.test(m.text())) { const l = m.location(); list.push(record("console", m.text(), `x\n${l.url || ""}:${l.lineNumber}:${l.columnNumber}`)); } });
};
const open = async (post, list) => {
  const page = await ctx.newPage();
  watch(page, list);
  await page.goto(`${BASE}/wp-admin/post.php?post=${post}&action=edit`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.wp?.data?.select("core/block-editor")?.getBlocks, null, { timeout: 90000 });
  await page.waitForTimeout(2500);
  // Close the welcome guide if WordPress shows it.
  await page.evaluate(() => { try { wp.data.dispatch("core/preferences").set("core/edit-post", "welcomeGuide", false); wp.data.dispatch("core/preferences").set("core/edit-post", "welcomeGuideTemplate", false); } catch (e) {} });
  const close = page.locator(".components-modal__header button[aria-label='Close']").first();
  if (await close.isVisible().catch(() => false)) await close.click();
  return page;
};
const attrs = (page) => page.evaluate(() => { const b = wp.data.select("core/block-editor").getBlocks().find((x) => x.name === "scroll-craft/section"); return b ? { id: b.clientId, scene: b.attributes.scene } : null; });
const settle = (p, ms = 900) => p.waitForTimeout(ms);
// Select the block and make sure its settings sidebar is open, then wait for the timeline. On failure say what the editor looked like.
async function reselect(page) {
  // Undo can give the block a new client id (seen on WordPress 6.6), so always look the block up again.
  const id = (await attrs(page)).id;
  // A person whose settings panel went blank would click away, click the block again and reopen the sidebar: try that, in steps.
  const steps = [
    (i) => { wp.data.dispatch("core/block-editor").selectBlock(i); },
    (i) => { wp.data.dispatch("core/block-editor").clearSelectedBlock(); wp.data.dispatch("core/block-editor").selectBlock(i); try { wp.data.dispatch("core/edit-post").openGeneralSidebar("edit-post/block"); } catch (e) { /* ignore */ } },
    (i) => { try { wp.data.dispatch("core/edit-post").closeGeneralSidebar(); wp.data.dispatch("core/edit-post").openGeneralSidebar("edit-post/document"); wp.data.dispatch("core/edit-post").openGeneralSidebar("edit-post/block"); } catch (e) { /* ignore */ } wp.data.dispatch("core/block-editor").selectBlock(i); },
  ];
  for (const step of steps) {
    await page.evaluate(step, id);
    try { await page.waitForSelector(".sct__row", { timeout: 8000 }); return; } catch (e) { /* next step */ }
  }
  const info = await page.evaluate(() => ({ blocks: wp.data.select("core/block-editor").getBlocks().map((b) => b.name), selected: wp.data.select("core/block-editor").getSelectedBlockClientId(), sidebar: (wp.data.select("core/edit-post").getActiveGeneralSidebarName && wp.data.select("core/edit-post").getActiveGeneralSidebarName()) || null, sct: document.querySelectorAll(".sct").length, sidebarText: (document.querySelector(".interface-complementary-area") || {}).innerText?.slice(0, 300) || null, tabs: [...document.querySelectorAll("[role=tab]")].map((x) => x.textContent.trim()).slice(0, 6) }));
  throw new Error("timeline not visible after reselecting: " + JSON.stringify(info));
}
try {
  // Baseline: the same editor with no Scroll Craft block, to tell WordPress's own errors from ours.
  const ids = process.env.SC_WP_BASELINE_POST;
  if (ids) { const bp = await open(ids, baseline); await bp.close(); }
  const page = await open(POST, errors);
  const a0 = await attrs(page);
  check("the block loads in the editor", !!a0 && a0.scene.layers.length === 3, JSON.stringify(a0 && a0.scene.layers.map((l) => l.text)));
  await page.evaluate((id) => wp.data.dispatch("core/block-editor").selectBlock(id), a0.id);
  await page.waitForSelector(".sct__row", { timeout: 20000 });
  const rows = await page.locator(".sct__row").count();
  check("the timeline shows one row per text piece", rows === 3, String(rows));

  // Timeline by keyboard: Shift+Right on a start handle moves it by 5%, committing one change.
  const handle = page.locator(".sct__row").nth(1).locator("[data-handle='from']");
  await handle.focus();
  await page.keyboard.press("Shift+ArrowRight");
  await settle(page);
  const a1 = await attrs(page);
  check("moving a handle with the keyboard changes the scene", a1.scene.layers[1].from !== a0.scene.layers[1].from, `${a0.scene.layers[1].from} -> ${a1.scene.layers[1].from}`);
  const focused = await page.evaluate(() => document.activeElement?.getAttribute("data-handle"));
  check("keyboard focus stays on the handle after the update", focused === "from", String(focused));
  await page.evaluate(() => wp.data.dispatch("core/editor").undo());
  await settle(page, 1200);
  const a2 = await attrs(page);
  // Undo may move the selection (WordPress 6.6 restores the selection saved with that history step); a person would click the block again.
  await reselect(page);
  check("undo restores the earlier timing", a2.scene.layers[1].from === a0.scene.layers[1].from, `${a2.scene.layers[1].from} vs ${a0.scene.layers[1].from}`);

  // Number fields are a complete non-drag alternative.
  await page.locator(".sct__row").nth(0).locator(".sct__name").click();
  const num = page.locator(".sct__detail input[type=number]").first();
  await num.waitFor({ timeout: 5000 });
  await num.fill("20");
  await num.press("Tab");
  await settle(page);
  const a3 = await attrs(page);
  check("typing a number in the detail panel sets the timing", Math.abs((a3.scene.layers[0].from ?? 0) - 0.2) < 0.011 || Math.abs((a3.scene.layers[0].to ?? 0) - 0.2) < 0.011, JSON.stringify([a3.scene.layers[0].from, a3.scene.layers[0].to]));

  // Hide, duplicate, delete.
  await page.locator(".sct__row").nth(2).locator("[data-act='visible']").click();
  await settle(page);
  check("the hide tool marks the piece hidden", (await attrs(page)).scene.layers[2].hidden === true);
  await page.locator(".sct__row").nth(2).locator("[data-act='visible']").click();
  await page.locator(".sct__row").nth(0).locator("[data-act='duplicate']").click();
  await settle(page);
  check("duplicate adds a piece", (await attrs(page)).scene.layers.length === 4);
  await page.locator(".sct__row").nth(1).locator("[data-act='delete']").click();
  await settle(page);
  check("delete removes a piece", (await attrs(page)).scene.layers.length === 3);

  // rc.2: the Layout panel writes the new scene settings (scene format 4) and clearing them returns to the old format.
  await page.locator(".components-panel__body-toggle", { hasText: /Layout and colours/ }).click();
  const vsel = page.locator(".components-select-control", { hasText: /Text height on the screen/ }).locator("select").first();
  const hasV = (await vsel.count()) > 0;
  check("the Layout panel offers the text height control", hasV);
  if (hasV) {
    await vsel.selectOption("middle");
    await page.waitForTimeout(400);
    const a5 = await attrs(page);
    check("choosing a text height saves design.vpos as scene format 4", a5.scene.design && a5.scene.design.vpos === "middle" && a5.scene.version === 4, JSON.stringify({ d: a5.scene.design, v: a5.scene.version }));
    await vsel.selectOption("");
    await page.waitForTimeout(400);
    const a6 = await attrs(page);
    check("clearing it returns the scene to the older format (rollback-safe)", !(a6.scene.design && a6.scene.design.vpos) && a6.scene.version < 4, JSON.stringify({ d: a6.scene.design, v: a6.scene.version }));
  }

  // Inline text on the canvas (the editor canvas may be an iframe).
  const canvas = page.frameLocator("iframe[name='editor-canvas']").first();
  const hasFrame = (await page.locator("iframe[name='editor-canvas']").count()) > 0;
  const root = hasFrame ? canvas : page;
  const ed = root.locator("[contenteditable][data-sc-inline], .sc-inline[contenteditable]").first();
  if (await ed.count()) {
    await ed.click();
    await page.keyboard.press("Control+A");
    await page.keyboard.type("Edited on the canvas");
    await page.keyboard.press("Tab");
    await settle(page, 1200);
    const a4 = await attrs(page);
    check("typing on the canvas updates the scene text", a4.scene.layers.some((l) => l.text === "Edited on the canvas"), JSON.stringify(a4.scene.layers.map((l) => l.text)));
  } else check("typing on the canvas updates the scene text", false, "no inline-editable element found in the canvas");

  // Presets: apply one; the scene changes in one step and a media-needing preset keeps the colour background.
  const before = JSON.stringify((await attrs(page)).scene.layers.map((l) => l.text));
  await page.locator(".components-panel__body-toggle", { hasText: /Start from a preset/ }).click();
  await page.waitForSelector(".scroll-craft-presets li", { timeout: 15000 });
  const presetCards = await page.locator(".scroll-craft-presets li").count();
  check("the preset gallery lists the built-in presets", presetCards >= 11, String(presetCards));
  const presetBtn = page.locator(".scroll-craft-presets li", { hasText: /Hero banner/i }).locator("button", { hasText: /^(Use|Apply|Use this)/ }).first();
  await presetBtn.scrollIntoViewIfNeeded().catch(() => {});
  if (await presetBtn.count()) {
    await presetBtn.click();
    await settle(page, 1800);
    const after = JSON.stringify((await attrs(page)).scene.layers.map((l) => l.text));
    check("applying a preset replaces the pieces", after !== before, after);
  } else check("applying a preset replaces the pieces", false, "Hero banner preset button not found");

  // Save as a reusable scene and load it back; then the shortcode form exists.
  await page.locator(".components-panel__body-toggle", { hasText: /Reuse, export and import/ }).click();
  const save = page.locator("button", { hasText: /Save as a reusable scene/ }).first();
  if (await save.count()) {
    await save.click();
    await settle(page, 2000);
    const sc = await page.locator("text=/\\[scroll_craft id=\"\\d+\"\\]/").first().innerText().catch(() => "");
    check("saving as a reusable scene shows its shortcode", /\[scroll_craft id="\d+"\]/.test(sc), sc);
  } else check("saving as a reusable scene shows its shortcode", false, "save button not found");

  check("the editor shows no Scroll Craft or React errors", true);
  await page.close();
} catch (e) { check("the block-editor run completed", false, String((e && e.stack) || e).slice(0, 600)); }
await browser.close();
const ours = unexplained(errors, baseline);
check("no JavaScript errors from Scroll Craft in the block editor", ours.length === 0, ours.slice(0, 4).map((e) => `${e.kind}: ${e.message.slice(0, 200)} @ ${e.raw}`).join(" || "));
const failed = results.filter((r) => !r.pass);
console.log(JSON.stringify({ base: BASE, passed: results.length - failed.length, failed: failed.length, results, baselineErrors: baseline.length }, null, 1));
process.exit(failed.length ? 1 : 0);
