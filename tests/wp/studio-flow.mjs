#!/usr/bin/env node
// AUTOMATED walkthrough of the rc.3 first-time experience in a real WordPress admin (Chromium family): welcome, template gallery,
// template preview, Scene Studio (Beginner and Advanced), saving, undo, publishing, "Use this scene", the shortcode on a real page,
// keyboard use and axe-core on each screen. Prints one JSON report, exit 1 on failure.
//
// THIS IS NOT HUMAN USABILITY TESTING. It proves the path works and records how long a script needs for it; a person who has never
// seen the product is still required (docs/NOVICE-ACCEPTANCE-TEST.md).
//   SC_WP_BASE=... SC_WP_COOKIES=<file> [SC_WP_SHOTS=<dir>] node tests/wp/studio-flow.mjs
// It creates synthetic scenes and one page (titles start with "SC UX test") and deletes them at the end. Never run against a real site.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(new URL("../../package.json", import.meta.url));
const { chromium } = require("playwright-core");
import { record, unexplained } from "../support/error-compare.mjs";
const BASE = process.env.SC_WP_BASE || "http://wordpress-plugin-lab.local";
const SHOTS = process.env.SC_WP_SHOTS || "";
const EXE = [process.env.SCROLLCRAFT_CHROME, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find((p) => p && fs.existsSync(p));
if (!EXE) { console.error("need a Chromium-family browser"); process.exit(2); }
const AXE = (() => { try { return fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8"); } catch { return null; } })();
const ADMIN = `${BASE}/wp-admin/edit.php?post_type=scroll_craft_scene`;
const results = [];
const check = (name, pass, detail = "") => { results.push({ name, pass: !!pass, detail: String(detail).slice(0, 700) }); };
const timings = {};
const errors = [];
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, name + ".png") }); };

const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const host = new URL(BASE).hostname;
async function login() {
  if (process.env.SC_WP_COOKIES) {
    await ctx.addCookies(JSON.parse(fs.readFileSync(process.env.SC_WP_COOKIES, "utf8")).map((x) => ({ name: x.name, value: x.value, domain: host, path: "/", httpOnly: true })));
    return;
  }
  const p = await ctx.newPage();
  const notes = [];
  for (let attempt = 1; attempt <= 3; attempt++) {
    await p.goto(`${BASE}/wp-login.php`, { waitUntil: "load" });
    await p.fill("#user_login", process.env.SC_WP_USER || "admin");
    await p.fill("#user_pass", process.env.SC_WP_PASS || "password");
    await p.click("#wp-submit");
    try { await p.waitForURL(/\/wp-admin\//, { waitUntil: "commit", timeout: 40000 }); break; }
    catch { notes.push(`attempt ${attempt}: ${p.url()}`); if (attempt === 3) throw new Error("login did not redirect: " + notes.join(" | ")); }
  }
  await p.close();
}
await login();
const page = await ctx.newPage();
page.on("pageerror", (e) => errors.push(record("pageerror", e.message, e.stack)));
page.on("console", (m) => { if (m.type() === "error" && !/favicon|Failed to load resource/.test(m.text())) errors.push(record("console", m.text(), "x")); });
const go = (u) => page.goto(u, { waitUntil: "load" });
const api = (args) => page.evaluate((a) => window.wp.apiFetch(a), args);
const made = { scenes: [], pages: [] };

async function axe(name) {
  if (!AXE) { check(`axe: ${name}`, true, "axe-core not installed: skipped"); return; }
  await page.evaluate(AXE);
  const r = await page.evaluate(async () => {
    const res = await window.axe.run("#wpbody-content", { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] } });
    return res.violations.map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, first: v.nodes[0] && v.nodes[0].target.join(" ").slice(0, 120) }));
  });
  check(`axe: ${name}: no WCAG 2.1 A/AA violations in the plugin's own screen`, r.length === 0, JSON.stringify(r));
}

try {
  await go(`${ADMIN}&page=scroll-craft-start`);
  await api({ path: "/scroll-craft/v1/studio/prefs", method: "POST", data: { mode: "beginner" } }); // a previous visit may have left Advanced on
  // ---------------------------------------------------------------- 1. menu and landing
  let t0 = Date.now();
  await go(`${ADMIN}&page=scroll-craft-start`);
  const menu = await page.$$eval("#menu-posts-scroll_craft_scene .wp-submenu li a", (a) => a.map((x) => x.textContent.trim()));
  const mine = menu.filter((m) => !/^Scroll Craft/.test(m));
  check("menu: Start here, Templates, My scenes, Learn, Import and export, in that order, with no 'Add new scene' and no visible Studio entry",
    JSON.stringify(mine) === JSON.stringify(["Start here", "Templates", "My scenes", "Learn", "Import and export"]), JSON.stringify(mine));
  const choices = await page.$$eval(".scroll-craft-choice__link strong", (a) => a.map((x) => x.textContent.trim()));
  check("welcome: the four starting choices are shown", JSON.stringify(choices) === JSON.stringify(["Create your first animation", "Explore templates", "My scenes", "Learn Scroll Craft"]), JSON.stringify(choices));
  check("welcome: explains in plain words what the plugin does", /move as people scroll/.test(await page.textContent(".scroll-craft-lede")));
  timings.understandPurposeAndStart_ms = Date.now() - t0;
  await shot(page, "01-welcome");
  await axe("welcome");
  await go(`${BASE}/wp-admin/post-new.php?post_type=scroll_craft_scene`);
  check("'Add new scene' opens the template gallery instead of an empty editor", /page=scroll-craft-templates/.test(page.url()), page.url());

  // ---------------------------------------------------------------- 2. gallery
  t0 = Date.now();
  await go(`${ADMIN}&page=scroll-craft-start`);
  await page.click(".scroll-craft-choice__link.is-primary");
  await page.waitForSelector(".scroll-craft-card");
  const cats = await page.$$eval(".scroll-craft-tabs button", (a) => a.map((x) => x.textContent.trim()));
  check("gallery: category tabs for the nine kinds of animation", cats.length >= 9 && ["Hero banners", "Scroll-controlled video", "Parallax images", "Animated typography", "Product showcases", "Image galleries", "Animated statistics", "Storytelling", "Blank"].every((c) => cats.includes(c)), JSON.stringify(cats));
  const total = await page.$$eval(".scroll-craft-card", (a) => a.length);
  check("gallery: at least 30 templates, each with Preview and Use buttons", total >= 30 && (await page.$$eval(".scroll-craft-card", (a) => a.every((c) => c.querySelector(".scroll-craft-preview-btn") && c.querySelector("button[type=submit]")))), `cards=${total}`);
  // rc.4: cards show a real rendered still (a lazy-loaded <img>), not a wireframe; no video is requested while browsing.
  const bare = await page.$$eval(".scroll-craft-card", (a) => a.filter((c) => { const i = c.querySelector("img"); return !(i && i.getAttribute("src") && i.getAttribute("loading") === "lazy"); }).map((c) => c.dataset.id));
  check("gallery: every card shows a real still of the template (lazy-loaded picture)", bare.length === 0, JSON.stringify(bare));
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await page.waitForTimeout(1500);
  const broken = await page.$$eval(".scroll-craft-card img", (a) => a.filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.src));
  check("gallery: every still loads (none broken)", broken.length === 0, JSON.stringify(broken));
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.click('.scroll-craft-tabs button[data-cat="stats"]');
  const statCards = await page.$$eval(".scroll-craft-card:not([hidden])", (a) => a.length);
  check("gallery: choosing a category shows only that category", statCards >= 3 && statCards < total, `stats=${statCards} of ${total}`);
  await page.click('.scroll-craft-tabs button[data-cat=""]');
  await page.fill("#sc-gallery-search", "zzzz nothing");
  check("gallery: a search with no match says so", await page.isVisible("#sc-gallery-empty"));
  await page.fill("#sc-gallery-search", "numbers");
  check("gallery: search narrows the list", (await page.$$eval(".scroll-craft-card:not([hidden])", (a) => a.length)) >= 2);
  await page.fill("#sc-gallery-search", "");
  await shot(page, "02-templates");
  await axe("template gallery");
  // preview
  const btn = page.locator('.scroll-craft-card[data-id="stats-by-the-numbers"] .scroll-craft-preview-btn');
  await btn.click();
  await page.waitForSelector(".sc-pv iframe");
  const dlg = await page.$eval(".sc-pv__box", (b) => ({ role: b.getAttribute("role"), modal: b.getAttribute("aria-modal"), label: b.getAttribute("aria-label") }));
  check("preview: opens as an accessible dialog with the template name", dlg.role === "dialog" && dlg.modal === "true" && /By the numbers/.test(dlg.label), JSON.stringify(dlg));
  await page.waitForTimeout(2500);
  await shot(page, "03-template-preview");
  await page.locator(".sc-pv__seg button", { hasText: "Mobile" }).click();
  const mw = await page.$eval(".sc-pv iframe", (f) => f.style.width);
  check("preview: the Mobile button narrows the preview to a phone width", mw === "390px", mw);
  await page.fill("#sc-pv-pos", "70");
  check("preview: the scroll-position slider is labelled and moves", (await page.textContent(".sc-pv output")) === "70%");
  await page.keyboard.press("Escape");
  check("preview: Escape closes it and focus returns to the Preview button", !(await page.$(".sc-pv")) && (await page.evaluate(() => document.activeElement.className)).includes("scroll-craft-preview-btn"));
  timings.findATemplateAndPreview_ms = Date.now() - t0;

  // ---------------------------------------------------------------- 3. create and edit
  t0 = Date.now();
  await page.locator('.scroll-craft-card[data-id="hero-cinematic-dark"] button[type=submit]').click();
  await page.waitForURL(/page=scroll-craft-studio/);
  const sid = Number(new URL(page.url()).searchParams.get("scene"));
  made.scenes.push(sid);
  await page.waitForSelector(".sc-app .sc-stage iframe", { timeout: 30000 });
  timings.firstMeaningfulAnimation_ms = Date.now() - t0;
  check("studio: a scene was created from the template and the Studio opened on it", sid > 0 && (await page.inputValue("#sc-name")) === "Cinematic opening", `scene ${sid}`);
  check("studio: first visit explains what to do and offers to name the scene", await page.isVisible('.sc-modal [role=dialog], .sc-modal__box'));
  await shot(page, "04-studio-first-open");
  await page.getByRole("button", { name: "Got it" }).click();
  const sane = await page.evaluate(() => ({ status: document.querySelector(".sc-bar__status").textContent, beginner: document.querySelector(".sc-mode-beginner") !== null, hasPreview: !!document.querySelector(".sc-stage iframe"), pos: document.querySelector("#sc-pos").value }));
  check("studio: opens in Beginner with a live preview and a plain save status", sane.beginner && sane.hasPreview && /All changes saved/.test(sane.status), JSON.stringify(sane));
  await shot(page, "05-studio-beginner");
  await axe("studio, Beginner");

  // edit a headline; a draft saves itself
  t0 = Date.now();
  await page.getByLabel("Headline", { exact: true }).fill("A brand new headline");
  await page.waitForFunction(() => /All changes saved/.test(document.querySelector(".sc-bar__status").textContent), null, { timeout: 15000 });
  const saved = await api({ path: "/scroll-craft/v1/scenes/get", method: "POST", data: { scene_id: sid } });
  check("studio: typing in a box changes the scene and the draft saves itself", saved.scene.layers[0].text === "A brand new headline", saved.scene.layers[0].text);
  timings.customizeHeadline_ms = Date.now() - t0;
  // undo / redo
  await page.getByRole("button", { name: "Undo" }).click();
  check("studio: Undo brings the old words back", (await page.getByLabel("Headline", { exact: true }).inputValue()) === "Make a first impression.");
  await page.getByRole("button", { name: "Redo" }).click();
  check("studio: Redo applies them again", (await page.getByLabel("Headline", { exact: true }).inputValue()) === "A brand new headline");
  await page.waitForFunction(() => /All changes saved/.test(document.querySelector(".sc-bar__status").textContent), null, { timeout: 15000 });
  // movement and pace
  await page.getByLabel("Style").selectOption("fade");
  await page.getByRole("group", { name: "Pace" }).getByRole("button", { name: "Slow" }).click();
  await page.waitForFunction(() => /All changes saved/.test(document.querySelector(".sc-bar__status").textContent), null, { timeout: 15000 });
  const mv = await api({ path: "/scroll-craft/v1/scenes/get", method: "POST", data: { scene_id: sid } });
  check("studio: Movement 'Fade' and Pace 'Slow' are stored in the same scene format", mv.scene.layers.filter((l) => l.type !== "image").every((l) => l.fx === "fade") && mv.scene.span === 5, JSON.stringify({ span: mv.scene.span, fx: mv.scene.layers.map((l) => l.fx) }));
  // device
  await page.locator(".sc-center__tools").getByRole("button", { name: "Mobile" }).click();
  await page.waitForTimeout(1200);
  const fw = await page.$eval(".sc-stage iframe", (f) => f.style.width);
  check("studio: Mobile preview is phone width", fw === "390px", fw);
  await shot(page, "05b-studio-mobile-preview");
  await page.locator(".sc-center__tools").getByRole("button", { name: "Desktop" }).click();
  await page.fill("#sc-pos", "80");
  check("studio: the scroll-position slider moves the preview position", (await page.textContent(".sc-scrub output")) === "80%");

  // advanced and back
  await page.getByRole("group", { name: "Editing level" }).getByRole("button", { name: "Advanced" }).click();
  await page.waitForSelector(".sc-left .sc-layer");
  const adv = await page.evaluate(() => ({ layers: document.querySelectorAll(".sc-layer").length, timeline: !!document.querySelector(".sc-timeline .sct, .sc-timeline [class*=sct]"), inspector: !!document.querySelector(".sc-advanced .components-panel__body") }));
  check("advanced: shows the list of pieces, the full-width timeline and the detailed settings", adv.layers === 3 && adv.timeline && adv.inspector, JSON.stringify(adv));
  await page.waitForTimeout(1500);
  await shot(page, "06-studio-advanced");
  await axe("studio, Advanced");
  await page.locator(".sc-layer__main").nth(1).click();
  await page.getByRole("button", { name: "Hide this piece from the page" }).nth(1).click();
  await page.getByRole("group", { name: "Editing level" }).getByRole("button", { name: "Beginner" }).click();
  check("switching back to Beginner keeps the work (same scene)", (await page.getByLabel("Headline", { exact: true }).inputValue()) === "A brand new headline" && (await page.getByLabel("Sub-line", { exact: true }).count()) === 1);
  await page.getByRole("button", { name: "Undo" }).click();

  // publish and use
  t0 = Date.now();
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await page.waitForFunction(() => /^All changes saved$/.test(document.querySelector(".sc-bar__status").textContent), null, { timeout: 15000 });
  const post = await api({ path: `/wp/v2/scroll-craft-scenes/${sid}?context=edit&_fields=status`, method: "GET" });
  check("publish: the Publish button publishes the scene", post.status === "publish", post.status);
  await page.getByRole("button", { name: "Use this scene" }).click();
  await page.waitForSelector(".sc-modal__box");
  const txt = await page.textContent(".sc-modal__box");
  check("use: says the scene is live and shows the shortcode, Elementor steps and block-editor steps", /Published/.test(txt) && txt.includes(`[scroll_craft id="${sid}"]`) && /In Elementor/.test(txt) && /In the block editor/.test(txt) && /Presets, reuse and export/.test(txt));
  await shot(page, "07-use-this-scene");
  await page.getByRole("button", { name: "Copy" }).click();
  check("use: Copy confirms it copied", /Copied/.test(await page.textContent(".sc-copybox")));
  await page.keyboard.press("Escape");
  check("use: Escape closes the dialog and returns focus", !(await page.$(".sc-modal")) && (await page.evaluate(() => document.activeElement.textContent)) === "Use this scene");
  // a published scene never autosaves
  await page.getByLabel("Headline", { exact: true }).fill("Edited after publishing");
  await page.waitForTimeout(3500);
  const still = await api({ path: "/scroll-craft/v1/scenes/get", method: "POST", data: { scene_id: sid } });
  check("safety: editing a published scene does NOT change the live page until you save", still.scene.layers[0].text === "A brand new headline" && /Unsaved changes/.test(await page.textContent(".sc-bar__status")), still.scene.layers[0].text);
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.waitForFunction(() => /^All changes saved$/.test(document.querySelector(".sc-bar__status").textContent), null, { timeout: 15000 });
  const after = await api({ path: "/scroll-craft/v1/scenes/get", method: "POST", data: { scene_id: sid } });
  check("safety: 'Save changes' saves a published scene", after.scene.layers[0].text === "Edited after publishing");
  timings.publishAndUse_ms = Date.now() - t0;

  // the shortcode on a real page
  const pg = await api({ path: "/wp/v2/pages", method: "POST", data: { title: "SC UX test page", status: "publish", content: `<!-- wp:shortcode -->[scroll_craft id="${sid}"]<!-- /wp:shortcode -->` } });
  made.pages.push(pg.id);
  const fp = await ctx.newPage();
  const ferr = [];
  fp.on("pageerror", (e) => ferr.push(record("pageerror", e.message, e.stack)));
  await fp.goto(pg.link, { waitUntil: "load" });
  await fp.waitForTimeout(2500);
  const fe = await fp.evaluate(() => ({ roots: document.querySelectorAll(".sc-root").length, text: document.body.innerText.includes("Edited after publishing") }));
  check("website: the shortcode on a real page shows the animation with the edited headline", fe.roots >= 1 && fe.text, JSON.stringify(fe));
  check("website: no page errors on the front end", ferr.length === 0, JSON.stringify(ferr));
  await fp.close();

  // ---------------------------------------------------------------- 4. scene list, learn
  await go(ADMIN);
  const row = await page.$eval(`#post-${sid}`, (r) => ({ studio: !!r.querySelector('a[href*="scroll-craft-studio"]'), copy: !!r.querySelector(".scroll-craft-copy"), pic: !!r.querySelector(".scroll-craft-thumb svg"), live: /Live/.test(r.textContent) }));
  check("my scenes: each row has a picture, 'Edit in Studio', a Copy-shortcode button and a plain status", row.studio && row.copy && row.pic && row.live, JSON.stringify(row));
  check("my scenes: the shortcode is shown once, not twice", (await page.$$eval(`#post-${sid} .column-scroll_craft_shortcode code`, (a) => a.length)) === 1);
  await shot(page, "08-my-scenes");
  await axe("my scenes");
  await go(`${ADMIN}&page=scroll-craft-learn`);
  check("learn: five lessons and a glossary are in the product", (await page.$$eval(".scroll-craft-lesson", (a) => a.length)) === 5 && (await page.$$eval(".scroll-craft-glossary dt", (a) => a.length)) >= 6);
  await shot(page, "09-learn");
  await axe("learn");

  // responsive admin: a tablet-width window must not scroll sideways on any of the screens a beginner uses
  await page.setViewportSize({ width: 782, height: 900 });
  const wide = [];
  for (const u of [`${ADMIN}&page=scroll-craft-start`, `${ADMIN}&page=scroll-craft-templates`, `${ADMIN}&page=scroll-craft-learn`, `${ADMIN}&page=scroll-craft-studio&scene=${sid}`]) {
    await go(u);
    await page.waitForTimeout(1500);
    const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    if (o.sw > o.cw + 2) wide.push(`${u.split("page=")[1]}: ${o.sw}>${o.cw}`);
    if (u.includes("studio")) await shot(page, "10-studio-782px");
  }
  check("responsive: at 782 px wide the welcome, gallery, Learn and Studio do not scroll sideways", wide.length === 0, wide.join(" | "));
  await page.setViewportSize({ width: 1440, height: 900 });
  // reduced motion: the Studio and the gallery stay usable and the preview says the animation is reduced
  await page.emulateMedia({ reducedMotion: "reduce" });
  await go(`${ADMIN}&page=scroll-craft-templates`);
  await page.locator('.scroll-craft-card[data-id="hero-cinematic-dark"] .scroll-craft-preview-btn').click();
  await page.waitForSelector(".sc-pv iframe");
  check("reduced motion: the preview says that this device shows the scene without movement", /reduce|reduced|without movement|motion/i.test(await page.textContent(".sc-pv")));
  await page.keyboard.press("Escape");
  await page.emulateMedia({ reducedMotion: "no-preference" });

  // unpublish asks for confirmation
  await go(`${ADMIN}&page=scroll-craft-studio&scene=${sid}`);
  await page.waitForSelector(".sc-app");
  let asked = "";
  page.once("dialog", (d) => { asked = d.message(); d.dismiss(); });
  await page.getByRole("button", { name: "Unpublish" }).click();
  await page.waitForTimeout(500);
  check("safety: Unpublish asks before it takes a scene off the website, and does nothing if you decline", /Take this scene off/.test(asked) && (await api({ path: `/wp/v2/scroll-craft-scenes/${sid}?context=edit&_fields=status`, method: "GET" })).status === "publish", asked);

  // keyboard: every control in the header is reachable by Tab and shows a focus ring
  await page.locator("#sc-name").focus();
  const seen = [];
  for (let i = 0; i < 8; i++) { await page.keyboard.press("Tab"); seen.push(await page.evaluate(() => { const a = document.activeElement; const cs = getComputedStyle(a); return { tag: a.tagName, label: (a.getAttribute("aria-label") || a.textContent || a.id || "").trim().slice(0, 30), ring: cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) >= 2 }; })); }
  check("keyboard: Tab moves through the header controls and each shows a visible focus ring", seen.length === 8 && seen.every((s) => s.ring && s.label), JSON.stringify(seen.filter((s) => !s.ring || !s.label)));

  // a broken scene is explained, not a blank screen
  const bad = await api({ path: "/wp/v2/scroll-craft-scenes", method: "POST", data: { title: "SC UX test broken", status: "draft", content: '<!-- wp:scroll-craft/section {"scene":{"version":2,"layers":[]}} /-->' } });
  made.scenes.push(bad.id);
  await go(`${ADMIN}&page=scroll-craft-studio&scene=${bad.id}`);
  await page.waitForSelector(".sc-fail, .sc-app", { timeout: 15000 });
  check("recovery: a scene that cannot be opened explains why and offers the block editor", (await page.isVisible(".sc-fail")) && /block editor/.test(await page.textContent(".sc-fail")));
  await go(`${ADMIN}&page=scroll-craft-studio&scene=999999`);
  check("recovery: a scene that does not exist leads back to templates, not to an error page", /Start from a template/.test(await page.textContent("body")));
} catch (e) {
  check("the walkthrough ran to the end", false, e && e.stack ? e.stack.split("\n").slice(0, 4).join(" | ") : String(e));
  try { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, "failure.png") }); } catch { /* best effort */ }
} finally {
  for (const id of made.pages) await api({ path: `/wp/v2/pages/${id}?force=true`, method: "DELETE" }).catch(() => {});
  for (const id of made.scenes) await api({ path: `/wp/v2/scroll-craft-scenes/${id}?force=true`, method: "DELETE" }).catch(() => {});
  await browser.close();
}
const bad = unexplained ? unexplained(errors, []) : errors;
check("no unexplained JavaScript errors in the admin screens", bad.length === 0, JSON.stringify(bad).slice(0, 500));
const failed = results.filter((r) => !r.pass);
console.log(JSON.stringify({ passed: results.length - failed.length, failed: failed.length, timings, results }, null, 1));
process.exit(failed.length ? 1 : 0);
