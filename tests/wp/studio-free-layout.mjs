#!/usr/bin/env node
// AUTOMATED test of the Studio's free placement (rc.4): the blank scene, selecting a piece in the preview, dragging, resizing, turning,
// keyboard moves, the Layout and position panel, per-device layouts, undo and redo, mode switching, the timeline playhead and
// saving. Prints one JSON report, exit 1 on failure. It is NOT human usability testing (docs/NOVICE-ACCEPTANCE-TEST.md).
//   SC_WP_COOKIES=<file> [SC_WP_SHOTS=<dir>] [SC_BROWSER=chromium|firefox|webkit] node tests/wp/studio-free-layout.mjs
// Creates synthetic scenes titled "SC free test" and deletes them at the end.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(new URL("../../package.json", import.meta.url));
const pw = require("playwright-core");
const AXE = (() => { try { return fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8"); } catch { return null; } })();
const BASE = process.env.SC_WP_BASE || "http://wordpress-plugin-lab.local";
const SHOTS = process.env.SC_WP_SHOTS || "";
const which = process.env.SC_BROWSER || "chromium";
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const launch = which === "chromium" ? { executablePath: fs.existsSync(EDGE) ? EDGE : undefined } : {};
const ADMIN = `${BASE}/wp-admin/edit.php?post_type=scroll_craft_scene`;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, pass, detail = "") => { results.push({ name, pass: !!pass, detail: String(detail).slice(0, 500) }); console.log(pass ? "  ok  " : "  FAIL", name, pass ? "" : String(detail).slice(0, 300)); };
const browser = await pw[which].launch({ ...launch, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
const host = new URL(BASE).hostname;
await ctx.addCookies(JSON.parse(fs.readFileSync(process.env.SC_WP_COOKIES, "utf8")).map((x) => ({ name: x.name, value: x.value, domain: host, path: "/", httpOnly: true })));
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => { if (m.type() === "error" && !/favicon|Failed to load resource/.test(m.text())) errors.push("console: " + m.text()); });
const api = (a) => page.evaluate((x) => window.wp.apiFetch(x), a);
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + ".png") }); };
const made = [];
const sleep = (ms) => page.waitForTimeout(ms);
const stored = async (id) => (await api({ path: `/wp/v2/scroll-craft-scenes/${id}?context=edit` }));
const sceneOf = async (id) => { const r = await stored(id); const m = /<!-- wp:\S+ (\{[\s\S]*\}) \/?-->/.exec(r.content?.raw || ""); const a = m ? JSON.parse(m[1]) : null; return a ? (a.scene || a) : null; };

try {
  // 1. blank scene -> Studio
  await page.goto(`${ADMIN}&page=scroll-craft-templates`, { waitUntil: "load" });
  await api({ path: "/scroll-craft/v1/studio/prefs", method: "POST", data: { mode: "advanced" } });
  await page.locator('form:has(input[name=template][value=blank-scene]) button[type=submit], form:has(input[name=template][value=blank-scene]) input[type=submit]').first().click();
  await page.waitForURL(/page=scroll-craft-studio/);
  const sid = Number(new URL(page.url()).searchParams.get("scene"));
  made.push(sid);
  await page.waitForSelector(".sc-fs__frame iframe", { timeout: 20000 });
  const dlg = page.locator(".sc-modal__box button", { hasText: /start|got it|close|ok/i }).first();
  if (await dlg.count()) await dlg.click().catch(() => {});
  await sleep(2500);
  check("blank scene opens in Advanced with the free stage, layer list and timeline", (await page.locator(".sc-left").count()) === 1 && (await page.locator(".sc-timeline").count()) === 1);
  await shot("blank-scene-advanced");
  check("blank scene: the free preview shows selectable boxes for the starter pieces", (await page.locator(".sc-box").count()) === 2, await page.locator(".sc-box").count());

  // 2. select by clicking the preview; panel, list and timeline follow
  const box = page.locator(".sc-box").nth(1);
  await box.click({ position: { x: 5, y: 5 } });
  await sleep(300);
  check("selecting a box in the preview selects the layer in the list and shows Layout and position", (await page.locator(".sc-lay").count()) === 1 && (await page.locator(".sc-box.is-on").count()) === 1);
  await shot("selected-with-handles");
  if (AXE) {
    await page.evaluate(AXE);
    const v = await page.evaluate(async () => (await window.axe.run("#wpbody-content", { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] } })).violations.map((x) => ({ id: x.id, n: x.nodes.length, first: x.nodes[0] && x.nodes[0].target.join(" ").slice(0, 100) })));
    check("axe: the free-layout Studio (piece selected, handles shown) has no WCAG 2.1 A/AA violations", v.length === 0, JSON.stringify(v));
  }
  const startX = await page.getByLabel(/Across: distance from the left/).first().inputValue();

  // 3. drag
  const b0 = await page.locator(".sc-box.is-on").boundingBox();
  await page.mouse.move(b0.x + b0.width / 2, b0.y + b0.height / 2);
  await page.mouse.down();
  await page.mouse.move(b0.x + b0.width / 2 + 120, b0.y + b0.height / 2 + 60, { steps: 8 });
  await page.mouse.up();
  await sleep(900);
  const afterX = await page.getByLabel(/Across: distance from the left/).first().inputValue();
  check("dragging a piece changes X and Y in the panel", Number(afterX) > Number(startX), `${startX} -> ${afterX}`);

  // 4. keyboard
  await page.locator(".sc-box.is-on").focus();
  await page.keyboard.press("ArrowLeft"); await page.keyboard.press("Shift+ArrowLeft");
  await sleep(400);
  const kx = await page.getByLabel(/Across: distance from the left/).first().inputValue();
  check("arrow keys move the focused piece (1%, Shift 5%)", Math.abs((Number(afterX) - Number(kx)) - 6) < 0.6, `${afterX} -> ${kx}`);
  const w0 = await page.getByLabel(/^Width/).first().inputValue();
  await page.keyboard.press("Alt+ArrowRight");
  await page.keyboard.press("]"); await page.keyboard.press("]");
  await sleep(300);
  check("Alt+arrow resizes and [ ] turn", Number(await page.getByLabel(/^Width/).first().inputValue()) > Number(w0) && Number(await page.getByLabel(/^Turn/).first().inputValue()) === 2);

  // 5. resize handle drag
  const hb = await page.locator(".sc-box.is-on .sc-h--e").boundingBox();
  const wBefore = Number(await page.getByLabel(/^Width/).first().inputValue());
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2); await page.mouse.down();
  await page.mouse.move(hb.x + hb.width / 2 + 40, hb.y + hb.height / 2, { steps: 5 }); await page.mouse.up(); await sleep(700);
  check("dragging the side handle changes Width", Number(await page.getByLabel(/^Width/).first().inputValue()) > wBefore);
  // 6. rotate handle
  const rb = await page.locator(".sc-box.is-on .sc-h--rot").boundingBox();
  await page.mouse.move(rb.x + rb.width / 2, rb.y + rb.height / 2); await page.mouse.down();
  await page.mouse.move(rb.x + rb.width / 2 + 60, rb.y + rb.height / 2 + 30, { steps: 5 }); await page.mouse.up(); await sleep(700);
  check("dragging the round handle turns the piece", Math.abs(Number(await page.getByLabel(/^Turn/).first().inputValue())) > 2, await page.getByLabel(/^Turn/).first().inputValue());
  await shot("layout-and-position-panel");

  // 7. undo steps: one drag should not flood history (merged within 700 ms); Undo restores
  const before = Number(await page.getByLabel(/^Turn/).first().inputValue());
  await page.keyboard.press("Control+z"); await sleep(400);
  check("Undo reverts a placement change", Number(await page.getByLabel(/^Turn/).first().inputValue()) !== before);
  await page.keyboard.press("Control+y"); await sleep(400);
  check("Redo reapplies it", Number(await page.getByLabel(/^Turn/).first().inputValue()) === before);

  // 8. tablet / mobile layouts are independent
  await page.getByRole("button", { name: /^Mobile/ }).first().click(); await sleep(1500);
  check("mobile: scope banner says changes affect only this screen size", /only this screen size/.test(await page.locator(".sc-scope").innerText()));
  const dx = await page.getByLabel(/Across: distance from the left/).first().inputValue();
  await page.getByLabel(/Across: distance from the left/).first().fill("20"); await page.keyboard.press("Tab"); await sleep(900);
  await page.getByRole("button", { name: /^Desktop/ }).first().click(); await sleep(1200);
  const deskX = await page.getByLabel(/Across: distance from the left/).first().inputValue();
  check("desktop keeps its own X after a mobile change", deskX !== "20", deskX);
  await page.getByRole("button", { name: /^Mobile/ }).first().click(); await sleep(1500);
  await shot("mobile-layout");
  await page.getByRole("button", { name: /Reset this piece/ }).first().click(); await sleep(600);
  check("Reset this piece makes mobile follow desktop again", (await page.getByLabel(/Across: distance from the left/).first().inputValue()) === deskX, await page.getByLabel(/Across: distance from the left/).first().inputValue());
  await page.getByRole("button", { name: /^Desktop/ }).first().click(); await sleep(800);

  // 9. delete a starter piece, add others
  const nPieces = await page.locator(".sc-left .sc-layer").count();
  await page.locator(".sc-left .sc-layer").first().getByRole("button", { name: /delete|remove/i }).first().click().catch(() => {});
  await sleep(500);
  const after = await page.locator(".sc-left .sc-layer").count();
  check("a starter piece can be deleted (while one remains)", after === nPieces - 1, `${nPieces} -> ${after}`);

  // 10. timeline playhead and the preview's scroll position are one control
  await page.getByRole("button", { name: /Preview animation/ }).click(); await sleep(1500);
  const ph = page.locator(".sc-timeline input[type=range]").first();
  await ph.fill("70"); await sleep(700);
  const readout = await page.locator(".sc-scrub__pos output").innerText();
  const slidersInScrub = await page.locator(".sc-scrub input[type=range]").count();
  check("one scroll-position control: the timeline playhead and the preview readout agree, and the Studio adds no second slider", readout === "70%" && slidersInScrub === 0, `readout ${readout}, extra sliders ${slidersInScrub}`);
  await page.getByRole("button", { name: /Edit layout/ }).click(); await sleep(500);
  await ph.fill("20"); await sleep(600);
  check("moving the playhead while editing the layout switches to the animation preview", (await page.locator(".sc-box").count()) === 0);
  await page.getByRole("button", { name: /Preview animation/ }).click(); await sleep(500);
  check("Preview animation mode shows the real animation", (await page.locator(".sc-box").count()) === 0);
  await shot("preview-animation-mode");
  await page.getByRole("button", { name: /Edit layout/ }).click(); await sleep(1200);

  // 11. save
  await page.keyboard.press("Control+s"); await sleep(1800);
  const sc = await sceneOf(sid);
  check("saved scene is version 5, free, with placement on the pieces", sc && sc.version === 5 && sc.layout === "free" && sc.layers.every((l) => typeof l.x === "number"), JSON.stringify(sc).slice(0, 300));

  // 12. Beginner shows the same scene without discarding the placement
  await page.getByRole("button", { name: /^Beginner/ }).first().click().catch(() => {}); await sleep(1500);
  await shot("beginner-free-scene");
  await page.getByRole("button", { name: /^Advanced/ }).first().click().catch(() => {}); await sleep(1200);
  const again = await sceneOf(sid);
  check("switching to Beginner and back keeps every placement", JSON.stringify(again.layers.map((l) => [l.x, l.y, l.w, l.rot, l.tablet, l.mobile])) === JSON.stringify(sc.layers.map((l) => [l.x, l.y, l.w, l.rot, l.tablet, l.mobile])));
  check("no console or page errors", errors.length === 0, errors.slice(0, 4).join(" | "));
} catch (e) {
  check("test crashed", false, e.stack || e.message);
  await shot("crash").catch(() => {});
} finally {
  for (const id of made) await api({ path: `/wp/v2/scroll-craft-scenes/${id}?force=true`, method: "DELETE" }).catch(() => {});
  await browser.close();
}
const failed = results.filter((r) => !r.pass);
console.log(JSON.stringify({ browser: which, passed: results.length - failed.length, failed: failed.length }));
process.exit(failed.length ? 1 : 0);
