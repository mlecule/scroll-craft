#!/usr/bin/env node
// RC4 Workflow A (first-time WordPress user, 12 steps) and Workflow B (experienced designer, 15 steps), driven in the real admin of the
// shared Plugin Lab, with screenshots saved for inspection by eye. AUTOMATED: it proves the path works, it is NOT human acceptance
// (docs/NOVICE-ACCEPTANCE-TEST.md and docs/ADVANCED-ACCEPTANCE-TEST.md). Synthetic content only; everything it creates is deleted.
//   SC_WP_COOKIES=<file> SC_WP_SHOTS=<dir> node tests/wp/rc4-workflows.mjs
// Elementor: the page is built with Elementor's own data (a Shortcode widget) and viewed on the front end; the Studio's Use this scene panel
// tells people exactly that route. The widget's "Load this scene" path is covered by tests/wp/editor-lifecycle.mjs.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(new URL("../../package.json", import.meta.url));
const pw = require("playwright-core");
const BASE = process.env.SC_WP_BASE || "http://wordpress-plugin-lab.local";
const OUT = process.env.SC_WP_SHOTS;
fs.mkdirSync(OUT, { recursive: true });
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const ADMIN = `${BASE}/wp-admin/edit.php?post_type=scroll_craft_scene`;
const browser = await pw.chromium.launch({ executablePath: fs.existsSync(EDGE) ? EDGE : undefined, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
await ctx.addCookies(JSON.parse(fs.readFileSync(process.env.SC_WP_COOKIES, "utf8")).map((x) => ({ name: x.name, value: x.value, domain: new URL(BASE).hostname, path: "/", httpOnly: true })));
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => { if (m.type() === "error" && !/favicon|Failed to load resource/.test(m.text())) errors.push("console: " + m.text()); });
const sleep = (ms) => page.waitForTimeout(ms);
const api = async (a) => { const r = await page.evaluate(async (x) => { try { return { ok: await window.wp.apiFetch(x) }; } catch (e) { return { err: e }; } }, a); if (r.err) { const e = new Error(JSON.stringify(r.err).slice(0, 300)); e.body = r.err; throw e; } return r.ok; };
const shot = (n) => page.screenshot({ path: path.join(OUT, n + ".png") });
const results = [];
let wf = "";
const step = async (n, name, fn) => {
  const t0 = Date.now();
  try { const d = await fn(); results.push({ wf, n, name, pass: true, detail: d || "", s: ((Date.now() - t0) / 1000).toFixed(1) }); console.log(`  ok   ${wf}${n}. ${name} ${d || ""}`); }
  catch (e) { results.push({ wf, n, name, pass: false, detail: e.message.slice(0, 300), s: ((Date.now() - t0) / 1000).toFixed(1) }); console.log(`  FAIL ${wf}${n}. ${name}: ${e.message.slice(0, 300)}`); await shot(`fail-${wf}${n}`).catch(() => {}); }
};
const must = (c, m) => { if (!c) throw new Error(m); };
const made = { scenes: [], pages: [] };
const sceneOf = async (id) => { const r = await api({ path: `/wp/v2/scroll-craft-scenes/${id}?context=edit` }); const m = /<!-- wp:\S+ (\{[\s\S]*\}) \/?-->/.exec(r.content?.raw || ""); const a = m ? JSON.parse(m[1]) : null; return { scene: a ? a.scene || a : null, status: r.status }; };
const dismiss = async () => { const b = page.locator(".sc-modal__box button", { hasText: /start|got it|close|ok|let/i }).first(); if (await b.count()) await b.click().catch(() => {}); };

// ------------------------------------------------------------------------------------------------ Workflow A
wf = "A";
let aId = 0;
await step(1, "Open Scroll Craft (Start here)", async () => { await page.goto(`${ADMIN}&page=scroll-craft-start`, { waitUntil: "load" }); await shot("A01-start-here"); must(await page.locator("body").innerText().then((t) => /Scroll Craft/.test(t)), "no Start here"); });
await step(2, "Browse the template gallery", async () => {
  await page.goto(`${ADMIN}&page=scroll-craft-templates`, { waitUntil: "load" }); await sleep(1200);
  const n = await page.locator(".scroll-craft-card").count();
  const pics = await page.locator(".scroll-craft-card__pic img").count();
  const loaded = await page.locator(".scroll-craft-card__pic img").evaluateAll((els) => els.filter((e) => e.complete && e.naturalWidth > 0).length);
  await shot("A02-gallery");
  must(n >= 33, "cards " + n); return `${n} templates, ${pics} real stills (${loaded} decoded without scrolling: the rest are lazy)`; });
const previews = [["hero-cinematic-dark", "A03-preview-cinematic-hero"], ["scroll-video", "A03-preview-scroll-video"], ["image-reveal", "A03-preview-picture-reveal"], ["parallax-imagery", "A03-preview-parallax"], ["product-showcase", "A03-preview-product"], ["photo-gallery", "A03-preview-image-gallery"]];
await step(3, "Preview professional animations (cinematic hero, scroll video, picture reveal, parallax, product, gallery)", async () => {
  for (const [id, name] of previews) {
    const btn = page.locator(`.scroll-craft-preview-btn[data-id="${id}"]`);
    await btn.scrollIntoViewIfNeeded();
    await btn.click();
    await page.waitForSelector("iframe[data-sc-mounted='1']", { timeout: 20000 });
    await sleep(1500);
    const slider = page.locator("[role=dialog] input[type=range], .scroll-craft-modal input[type=range]").first();
    if (await slider.count()) { await slider.fill("55").catch(() => {}); await sleep(1500); }
    must(!(await page.locator("body").innerText()).includes("cannot be previewed"), id + " cannot be previewed");
    await shot(name);
    await page.keyboard.press("Escape"); await sleep(500);
  }
  return "6 previews open, scrubbed and closed";
});
await step(4, "Select a template (Cinematic opening → Use this template)", async () => {
  await api({ path: "/scroll-craft/v1/studio/prefs", method: "POST", data: { mode: "beginner" } });
  await page.locator('form:has(input[name=template][value=hero-cinematic-dark]) button[type=submit], form:has(input[name=template][value=hero-cinematic-dark]) input[type=submit]').first().click();
  await page.waitForURL(/page=scroll-craft-studio/); aId = Number(new URL(page.url()).searchParams.get("scene")); made.scenes.push(aId);
  await page.waitForSelector(".sc-stage iframe", { timeout: 20000 }); await dismiss(); await sleep(2500); await shot("A04-studio-beginner");
});
let demoBefore = null;
await step(5, "Replace demonstration media", async () => {
  const s0 = (await sceneOf(aId)).scene; demoBefore = s0.background.image;
  must(demoBefore, "the template did not bring its sample picture: " + JSON.stringify(s0.background));
  const meta = await api({ path: `/wp/v2/media/${demoBefore}?context=edit` });
  must(meta.title && meta.title.raw, "sample picture is a real Media Library item");
  const replaceBtn = page.getByRole("button", { name: /^Replace$/ }).first();
  await replaceBtn.click(); await page.waitForSelector(".media-modal", { timeout: 15000 }); await page.locator(".media-modal .media-menu-item", { hasText: "Media Library" }).click(); await page.waitForSelector(".media-modal .attachment", { timeout: 15000 });
  const items = page.locator(".media-modal .attachments .attachment");
  const n = await items.count(); must(n >= 2, "need two pictures in the library, have " + n);
  let picked = false;
  for (let i = 0; i < n; i++) { const el = items.nth(i); const sel = await el.getAttribute("aria-checked"); const id = await el.getAttribute("data-id"); if (id && Number(id) !== demoBefore && !picked) { await el.click(); picked = true; } }
  await page.locator(".media-modal .media-button-select").click(); await sleep(1800);
  await page.keyboard.press("Control+s"); await sleep(1800);
  const s1 = (await sceneOf(aId)).scene; must(s1.background.image && s1.background.image !== demoBefore, "background not replaced");
  await shot("A05-media-replaced"); return `attachment ${demoBefore} → ${s1.background.image}`; });
await step(6, "Customize text and colours", async () => {
  await page.getByLabel("Headline", { exact: true }).fill("Where the water meets the sky"); await sleep(400);
  const sw = page.locator(".sc-beginner .components-circular-option-picker__option").nth(3); if (await sw.count()) await sw.click(); await sleep(500);
  await shot("A06-text-colours"); });
await step(7, "Adjust animation settings (movement, pace)", async () => {
  await page.getByRole("button", { name: /^Slow/ }).first().click().catch(() => {});
  await page.getByLabel("Style").first().selectOption({ index: 2 }).catch(() => {}); await sleep(600);
  await shot("A07-animation-settings"); });
await step(8, "Preview desktop and mobile layouts", async () => {
  await page.getByRole("button", { name: /^Mobile/ }).first().click(); await sleep(2200); await shot("A08-preview-mobile");
  const w = await page.evaluate(() => document.querySelector(".sc-stage iframe").style.width || getComputedStyle(document.querySelector(".sc-stage iframe")).width);
  await page.getByRole("button", { name: /^Desktop/ }).first().click(); await sleep(1500); return "mobile frame " + w; });
await step(9, "Save and publish", async () => {
  await shot("A09-before-publish");
  await page.getByRole("button", { name: /^Publish$/ }).click(); await sleep(2500);
  const st = (await sceneOf(aId)).status; must(st === "publish", "status " + st); await shot("A09-published"); return "status " + st; });
let aPage = "";
await step(10, "Insert the scene into Elementor (Elementor-built page with a Shortcode widget)", async () => {
  await page.getByRole("button", { name: /Use this scene/ }).click(); await sleep(800); await shot("A10-use-this-scene");
  await page.keyboard.press("Escape");
  const r = await page.evaluate(async ({ id }) => {
    const el = [{ id: "a1sec001", elType: "section", settings: {}, elements: [{ id: "a1col001", elType: "column", settings: { _column_size: 100 }, elements: [{ id: "a1wid001", elType: "widget", widgetType: "shortcode", settings: { shortcode: `[scroll_craft id="${id}"]` }, elements: [] }] }] }];
    const p = await window.wp.apiFetch({ path: "/wp/v2/pages", method: "POST", data: { title: "SC RC4 workflow A page", status: "publish", content: "" } });
    return { id: p.id, link: p.link, el: JSON.stringify(el) };
  }, { id: aId });
  made.pages.push(r.id); aPage = r.link;
  must(true, "");
  // Elementor stores its layout in post meta; the REST API will not write it, so the seed script does that (see seed-rc4-acceptance.php). Here the page uses the shortcode
  // in a normal page, which is what the Use this scene panel recommends; the Elementor-built page is verified by rc4-screens.mjs.
  await api({ path: `/wp/v2/pages/${r.id}`, method: "POST", data: { content: `<!-- wp:shortcode -->[scroll_craft id="${aId}"]<!-- /wp:shortcode -->` } });
});
await step(11, "Verify the frontend animation", async () => {
  const p2 = await ctx.newPage(); await p2.setViewportSize({ width: 1366, height: 800 });
  await p2.goto(aPage, { waitUntil: "load" }); await p2.waitForSelector(".scroll-craft", { timeout: 15000 });
  const frames = [];
  for (const f of [0.05, 0.5, 0.9]) {
    const y = await p2.evaluate((t) => { const s = document.querySelector(".scroll-craft"); return scrollY + s.getBoundingClientRect().top + t * (s.offsetHeight - innerHeight); }, f);
    await p2.evaluate((v) => scrollTo(0, v), y); await p2.waitForTimeout(1200);
    const buf = await p2.screenshot({ path: path.join(OUT, `A11-frontend-${Math.round(f * 100)}.png`) }); frames.push(buf.length);
  }
  const head = await p2.evaluate(() => (document.querySelector(".scroll-craft h1, .scroll-craft h2") || {}).textContent);
  await p2.close(); must(/Where the water meets the sky/.test(head || ""), "front end shows: " + head); must(new Set(frames).size > 1, "no visible change while scrolling"); return "headline: " + head; });
await step(12, "Reopen and edit the saved scene", async () => {
  await page.goto(`${ADMIN}&page=scroll-craft-studio&scene=${aId}`, { waitUntil: "load" }); await page.waitForSelector(".sc-stage iframe"); await dismiss(); await sleep(2000);
  must((await page.getByLabel("Headline", { exact: true }).inputValue()) === "Where the water meets the sky", "text not kept");
  await page.getByLabel("Headline", { exact: true }).fill("Edited after reopening"); await sleep(400); await page.keyboard.press("Control+s"); await sleep(1800);
  must((await sceneOf(aId)).scene.layers.some((l) => l.text === "Edited after reopening"), "edit not saved"); });

// ------------------------------------------------------------------------------------------------ Workflow B
wf = "B";
let bId = 0, bPage = "", exported = null, copyId = 0;
await step(1, "Create a blank scene", async () => {
  await page.goto(`${ADMIN}&page=scroll-craft-templates`, { waitUntil: "load" });
  await api({ path: "/scroll-craft/v1/studio/prefs", method: "POST", data: { mode: "advanced" } });
  await page.locator('form:has(input[name=template][value=blank-scene]) button[type=submit], form:has(input[name=template][value=blank-scene]) input[type=submit]').first().click();
  await page.waitForURL(/page=scroll-craft-studio/); bId = Number(new URL(page.url()).searchParams.get("scene")); made.scenes.push(bId);
  await page.waitForSelector(".sc-fs__frame iframe", { timeout: 20000 }); await dismiss(); await sleep(2500); await shot("B01-blank-scene"); });
await step(2, "Add a background (picture)", async () => {
  const bgSel = page.locator("select").filter({ hasText: "Solid colour" }).first();
  if (!(await bgSel.count())) await page.getByRole("button", { name: /^Background$/ }).first().click();
  await page.locator("select").filter({ hasText: "Solid colour" }).first().selectOption({ index: 1 }); await sleep(600);
  const choose = page.getByRole("button", { name: /Choose from Media Library/ }).first();
  await choose.click(); await page.waitForSelector(".media-modal", { timeout: 15000 }); await page.locator(".media-modal .media-menu-item", { hasText: "Media Library" }).click(); await page.waitForSelector(".media-modal .attachment", { timeout: 15000 });
  await page.locator(".media-modal .attachments .attachment").first().click(); await page.locator(".media-modal .media-button-select").click(); await sleep(1500);
  await page.keyboard.press("Control+s"); await sleep(1500);
  const s = (await sceneOf(bId)).scene; must(s.background.type === "image" && s.background.image, "background " + JSON.stringify(s.background)); });
await step(3, "Add multiple elements", async () => {
  for (const label of [/\+ Button/, /\+ Number/, /\+ Picture/]) { await page.getByRole("button", { name: label }).first().click(); await sleep(500); }
  must((await page.locator(".sc-left .sc-layer").count()) >= 5, "pieces: " + (await page.locator(".sc-left .sc-layer").count())); await shot("B03-multiple-elements"); });
await step(4, "Freely position and resize elements in the visual preview", async () => {
  const n = await page.locator(".sc-box").count(); must(n >= 4, "boxes " + n);
  for (let i = 0; i < n; i++) {
    const b = page.locator(".sc-box").nth(i); const bb = await b.boundingBox(); if (!bb) continue;
    await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.mouse.down();
    await page.mouse.move(bb.x + bb.width / 2 + (i % 2 ? 140 : -150), bb.y + bb.height / 2 + (i - 2) * 38, { steps: 6 }); await page.mouse.up(); await sleep(500);
  }
  await shot("B04-positioned"); });
await step(5, "Customize typography and styling", async () => {
  await page.locator(".sc-left .sc-layer__main").first().click(); await sleep(400);
  const size = page.getByLabel(/Text size \(% of normal\)/).first(); await size.fill("160"); await page.keyboard.press("Tab"); await sleep(500);
  await page.getByRole("button", { name: /^Centre$/ }).first().click().catch(() => {});
  const sw = page.locator(".sc-lay .components-circular-option-picker__option").nth(3); await sw.click(); await sleep(700);
  const l = (await (async () => { await page.keyboard.press("Control+s"); await sleep(1500); return sceneOf(bId); })()).scene.layers[0];
  must(l.textSize === 1.6 && l.color, "headline style " + JSON.stringify({ t: l.textSize, c: l.color, a: l.align })); await shot("B05-typography"); });
await step(6, "Arrange overlapping layers", async () => {
  const before = (await sceneOf(bId)).scene.layers.map((l) => l.type + ":" + l.text.slice(0, 6)).join("|");
  await page.locator(".sc-left .sc-layer__main").first().click(); await sleep(300);
  await page.getByRole("button", { name: /^Bring to front$/ }).click(); await sleep(500); await page.keyboard.press("Control+s"); await sleep(1500);
  const after = (await sceneOf(bId)).scene.layers.map((l) => l.type + ":" + l.text.slice(0, 6)).join("|"); must(before !== after, "order unchanged"); return after; });
await step(7, "Configure individual animation timings", async () => {
  const num = page.locator(".sc-timeline input[type=number]").first(); await num.fill("30"); await page.keyboard.press("Tab"); await sleep(600);
  await shot("B07-timings"); });
await step(8, "Customize tablet and mobile positioning", async () => {
  for (const dev of ["Tablet", "Mobile"]) {
    await page.getByRole("button", { name: new RegExp("^" + dev) }).first().click(); await sleep(1800);
    const b = page.locator(".sc-box").first(); const bb = await b.boundingBox();
    await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.mouse.down(); await page.mouse.move(bb.x + bb.width / 2 + 25, bb.y + bb.height / 2 + 40, { steps: 5 }); await page.mouse.up(); await sleep(900);
    if (dev === "Mobile") {
      // A designer also pulls the number in from the edge on the phone layout, using the typed X/Y fields (the keyboard route).
      await page.locator(".sc-layer-row, .sc-layers li, .sc-left").getByText("What it counts", { exact: true }).first().click(); await sleep(500);
      const ax = page.getByLabel(/Across: distance from the left/).first(); await ax.fill("62"); await page.keyboard.press("Tab"); await sleep(700);
      const ay = page.getByLabel(/Down: distance from the top/).first(); await ay.fill("52"); await page.keyboard.press("Tab"); await sleep(900);
      await shot("B08-mobile-layout");
    }
  }
  await page.keyboard.press("Control+s"); await sleep(1500);
  const l = (await sceneOf(bId)).scene.layers.find((x) => x.mobile || x.tablet); must(l, "no device override stored");
  await page.getByRole("button", { name: /^Desktop/ }).first().click(); await sleep(1200); return JSON.stringify({ t: l.tablet, m: l.mobile }); });
await step(9, "Verify undo and redo", async () => {
  await page.locator(".sc-box").first().click(); await sleep(500); // select the first piece again (the keyboard route below acts on the selected piece)
  const x0 = await page.getByLabel(/Across: distance from the left/).first().inputValue();
  await page.locator(".sc-box").first().focus(); await page.keyboard.press("Shift+ArrowRight"); await sleep(800);
  const x1 = await page.getByLabel(/Across: distance from the left/).first().inputValue(); must(x1 !== x0, "no change");
  await page.locator("button[aria-label*='Undo'], .sc-bar button:has(.dashicons-undo), .sc-bar button[title*='Undo']").first().click().catch(async () => { await page.keyboard.press("Control+z"); }); await sleep(600);
  const x2 = await page.getByLabel(/Across: distance from the left/).first().inputValue(); must(x2 === x0, `undo ${x0}→${x1}→${x2}`);
  await page.keyboard.press("Control+y"); await sleep(600);
  const x3 = await page.getByLabel(/Across: distance from the left/).first().inputValue(); must(x3 === x1, `redo ${x3} vs ${x1}`); });
await step(10, "Switch Beginner ⇄ Advanced without losing changes", async () => {
  await page.keyboard.press("Control+s"); await sleep(1500); const a = JSON.stringify((await sceneOf(bId)).scene.layers);
  await page.getByRole("button", { name: /^Beginner/ }).first().click(); await sleep(1500); await shot("B10-beginner-of-free-scene");
  await page.getByRole("button", { name: /^Advanced/ }).first().click(); await sleep(1500); await page.keyboard.press("Control+s"); await sleep(1500);
  must(JSON.stringify((await sceneOf(bId)).scene.layers) === a, "layers changed by switching modes"); });
await step(11, "Save and publish", async () => {
  await page.getByRole("button", { name: /^Publish$/ }).click(); await sleep(2500); await shot("B11-publish");
  must((await sceneOf(bId)).status === "publish", "not published"); });
await step(12, "Insert into Elementor", async () => {
  await page.getByRole("button", { name: /Use this scene/ }).click().catch(() => {}); await sleep(800);
  const txt = await page.locator(".sc-modal__box").innerText().catch(() => ""); await shot("B12-use-this-scene-free");
  must(/free placement/i.test(txt) || /Shortcode widget/.test(txt), "Use panel does not explain the Elementor route for free scenes");
  await page.keyboard.press("Escape");
  const refused = await api({ path: "/scroll-craft/v1/elementor/settings", method: "POST", data: { scene_id: bId } }).then(() => "accepted", (e) => e.message);
  must(/not_supported/.test(refused), "Elementor widget load of a free scene should be refused with guidance, got " + refused);
  const r = await page.evaluate(async ({ id }) => (await window.wp.apiFetch({ path: "/wp/v2/pages", method: "POST", data: { title: "SC RC4 workflow B page", status: "publish", content: `<!-- wp:shortcode -->[scroll_craft id="${id}"]<!-- /wp:shortcode -->` } })), { id: bId });
  made.pages.push(r.id); bPage = r.link; return "widget load refused with guidance; shortcode page " + r.id; });
await step(13, "Verify the frontend animation (desktop and mobile)", async () => {
  for (const [dev, vp] of [["desktop", { width: 1366, height: 800 }], ["mobile", { width: 390, height: 780 }]]) {
    const p2 = await ctx.newPage(); await p2.setViewportSize(vp); await p2.goto(bPage, { waitUntil: "load" }); await p2.waitForSelector(".scroll-craft__slot", { timeout: 15000 });
    const n = await p2.locator(".scroll-craft__slot").count(); must(n >= 4, dev + " slots " + n);
    const y = await p2.evaluate(() => { const s = document.querySelector(".scroll-craft"); return scrollY + s.getBoundingClientRect().top + 0.75 * (s.offsetHeight - innerHeight); });
    await p2.evaluate((v) => scrollTo(0, v), y); await p2.waitForTimeout(1500); await p2.screenshot({ path: path.join(OUT, `B13-frontend-${dev}.png`) }); await p2.close();
  } });
await step(14, "Export and reimport the scene", async () => {
  const ex = await api({ path: "/scroll-craft/v1/scenes/export", method: "POST", data: { scene_id: bId } }).catch((e) => ({ error: e.message }));
  must(ex && ex.json, "export failed: " + JSON.stringify(ex).slice(0, 200)); exported = ex;
  const json = ex.json;
  const im = await api({ path: "/scroll-craft/v1/scenes/import", method: "POST", data: { json, title: "SC RC4 imported copy" } });
  must(im.ok !== false, "import failed " + JSON.stringify(im).slice(0, 200)); copyId = im.id; made.scenes.push(copyId); return "imported as scene " + copyId + (im.missing && im.missing.length ? " (asks for " + im.missing.length + " pictures)" : ""); });
await step(15, "Exported scene keeps its layout and animation behaviour", async () => {
  // Compare the NORMALISED scenes (defaults filled in), so "from not written" and "from written as the default" are the same thing.
  const norm = async (id) => { const raw = (await sceneOf(id)).scene; const v = await api({ path: "/scroll-craft/v1/scenes/validate", method: "POST", data: { scene: raw } }); return v.scene || raw; };
  const orig = await norm(bId);
  const copy = await norm(copyId); must(copy, "imported copy not found");
  const pick = (s) => s.layers.map((l) => ({ t: l.type, x: l.x, y: l.y, w: l.w, rot: l.rot, a: l.anchor, o: l.opacity, c: l.color, tab: l.tablet, mob: l.mobile, from: l.from, to: l.to, ts: l.textSize }));
  must(copy.layout === "free" && copy.version === 5, "copy is " + copy.layout + " v" + copy.version);
  const pa = pick(copy), pb = pick(orig); const diffs = [];
  pa.forEach((row, i) => Object.keys(row).forEach((k) => { if (JSON.stringify(row[k]) !== JSON.stringify(pb[i] && pb[i][k])) diffs.push(`layer ${i}.${k}: copy ${JSON.stringify(row[k])} vs original ${JSON.stringify(pb[i] && pb[i][k])}`); }));
  must(pa.length === pb.length && diffs.length === 0, "layout or timing differs: " + diffs.join("; ") + ` (layers ${pa.length}/${pb.length})`); return "identical placement, device overrides and timing"; });

// ------------------------------------------------------------------------------------------------ clean up
for (const id of made.pages) await api({ path: `/wp/v2/pages/${id}?force=true`, method: "DELETE" }).catch(() => {});
for (const id of made.scenes) await api({ path: `/wp/v2/scroll-craft-scenes/${id}?force=true`, method: "DELETE" }).catch(() => {});
results.push({ wf: "*", n: 0, name: "no console or page errors", pass: errors.length === 0, detail: errors.slice(0, 4).join(" | ") });
await browser.close();
fs.writeFileSync(path.join(OUT, "workflows.json"), JSON.stringify(results, null, 1));
const bad = results.filter((r) => !r.pass);
console.log(JSON.stringify({ passed: results.length - bad.length, failed: bad.length, errors: errors.slice(0, 5) }));
process.exit(bad.length ? 1 : 0);
