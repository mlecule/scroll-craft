// The visual timeline component (assets/timeline.js) in a real browser, on its own: pointer drags,
// keyboard alternatives, number fields, layer tools, playhead, overlap display and focus handling.
// It is the same file the Gutenberg block and the Elementor widget load.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { SKIP, launch, serve } from "./support/browser.mjs";
import { ROOT } from "./helpers.mjs";

const rd = (p) => fs.readFileSync(path.join(ROOT, "wordpress", "scroll-craft-wp", p), "utf8");
const PAGE = `<!doctype html><meta charset=utf-8><link rel=stylesheet href=/timeline.css><body style="margin:20px;width:900px"><div id=host></div>
<script src=/timeline.js></script>
<script>
window.log = []; window.seeks = [];
window.layers = [
  { type: "heading", name: "Headline", from: 0.1, to: 0.5 },
  { type: "text", name: "", label: "Intro text", from: 0.3, to: 0.7 },
  { type: "button", name: "Go", from: 0.8, to: null }
];
window.t = ScrollCraftTimeline.create(document.getElementById("host"), {
  layers: window.layers, span: 3,
  onChange: (c, f) => window.log.push({ ...c, final: f }),
  onSeek: (p) => window.seeks.push(p),
  onDevice: (d) => window.log.push({ kind: "device", d })
});
</script>`;

async function withPage(fn) {
  const site = await serve({ "/index.html": PAGE, "/timeline.js": rd("assets/timeline.js"), "/timeline.css": rd("assets/timeline.css"), "/favicon.ico": "" });
  const b = await launch();
  try {
    const page = await b.newPage({ viewport: { width: 1100, height: 900 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    await page.goto(site.url);
    await fn(page);
    assert.deepEqual(errors, [], "no console or page errors");
  } finally { await b.close(); await site.close(); }
}
const last = (page, kind) => page.evaluate((k) => [...window.log].reverse().find((c) => c.kind === k && c.final), kind);
const handle = (i, which) => `.sct__row[data-index="${i}"] [data-handle="${which}"]`;
async function drag(page, selector, dxPx) {
  const box = await page.locator(selector).boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  // Keep the pointer inside the viewport: Firefox does not deliver mouse moves that end outside it (Chromium does), and
  // "drag past the end" only needs the pointer beyond the track, which the page edge still is.
  const vw = page.viewportSize().width - 1;
  const end = Math.min(x + dxPx, vw);
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(Math.min(x + dxPx / 2, vw), y, { steps: 3 }); await page.mouse.move(end, y, { steps: 3 }); await page.mouse.up();
}
const trackWidth = (page) => page.locator(".sct__row[data-index=\"0\"] .sct__track").evaluate((n) => n.getBoundingClientRect().width);

test("renders one row per layer with named, valued, keyboard-reachable handles", { skip: SKIP }, () => withPage(async (page) => {
  assert.equal(await page.locator(".sct__row").count(), 3);
  assert.equal(await page.locator(".sct__row .sct__name").nth(1).textContent(), "Intro text", "an unnamed piece shows its label");
  const h = page.locator(handle(0, "from"));
  assert.equal(await h.getAttribute("role"), "slider");
  assert.equal(await h.getAttribute("aria-valuenow"), "10");
  assert.equal(await h.getAttribute("tabindex"), "0");
  assert.match(await h.getAttribute("aria-label"), /Appears at: Headline/);
  assert.equal(await page.locator(handle(2, "to")).getAttribute("aria-valuetext"), "Stays until the end", "an open end says so");
}));

test("dragging the start handle changes when a piece appears, in whole percents, reporting live then final", { skip: SKIP }, () => withPage(async (page) => {
  const w = await trackWidth(page);
  await drag(page, handle(0, "from"), w * 0.1);
  const c = await last(page, "timing");
  assert.equal(c.index, 0); assert.equal(c.from, 0.2); assert.equal(c.to, 0.5);
  const live = await page.evaluate(() => window.log.filter((x) => x.kind === "timing" && !x.final).length);
  assert.ok(live >= 1, "live updates while dragging");
  assert.equal(await page.evaluate(() => window.log.filter((x) => x.kind === "timing" && x.final).length), 1, "exactly one final change per drag (one undo step)");
  assert.ok((await page.evaluate(() => window.seeks)).length >= 1, "dragging moves the playhead so the preview follows");
}));

test("a start handle cannot cross its own end and an end cannot pass the start", { skip: SKIP }, () => withPage(async (page) => {
  const w = await trackWidth(page);
  await drag(page, handle(0, "from"), w * 0.9);
  let c = await last(page, "timing");
  assert.ok(c.from <= 0.48 + 1e-9 && c.to === 0.5, `start stops 2% before the end (got ${c.from})`);
  await drag(page, handle(1, "to"), -w * 0.9);
  c = await last(page, "timing");
  assert.ok(c.index === 1 && c.to >= c.from + 0.02 - 1e-9, `end stops 2% after the start (got ${c.from}-${c.to})`);
}));

test("dragging the bar moves both ends and keeps its length; dragging past the end opens it", { skip: SKIP }, () => withPage(async (page) => {
  const w = await trackWidth(page);
  await drag(page, ".sct__row[data-index=\"1\"] .sct__piece", w * 0.1);
  let c = await last(page, "timing");
  assert.ok(Math.abs(c.from - 0.4) < 1e-9 && Math.abs(c.to - 0.8) < 1e-9, `moved by 10% (got ${c.from}-${c.to})`);
  await drag(page, handle(0, "to"), w * 0.9);
  c = await last(page, "timing");
  assert.equal(c.to, null, "an end dragged to 100% means it stays until the end");
  assert.equal(await page.locator(handle(0, "to")).getAttribute("aria-valuetext"), "Stays until the end");
}));

test("keyboard: arrows move 1%, Shift 5%, Home/End jump, focus stays on the handle", { skip: SKIP }, () => withPage(async (page) => {
  const h = page.locator(handle(0, "from"));
  await h.focus();
  await page.keyboard.press("ArrowRight");
  assert.equal((await last(page, "timing")).from, 0.11);
  await page.keyboard.press("Shift+ArrowRight");
  assert.equal((await last(page, "timing")).from, 0.16);
  await page.keyboard.press("ArrowLeft");
  assert.equal((await last(page, "timing")).from, 0.15);
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute("data-handle") + document.activeElement.closest(".sct__row").dataset.index), "from0", "focus is kept after the re-render");
  await page.keyboard.press("Home");
  assert.equal((await last(page, "timing")).from, 0);
  await page.keyboard.press("End");
  assert.ok((await last(page, "timing")).from <= 0.48 + 1e-9, "End stops before the end handle");
  const e = page.locator(handle(1, "to"));
  await e.focus();
  await page.keyboard.press("End");
  assert.equal((await last(page, "timing")).to, null, "End on an end handle means stays until the end");
}));

test("number fields are a complete alternative to dragging, including the 'stays until the end' option", { skip: SKIP }, () => withPage(async (page) => {
  await page.locator(".sct__row[data-index=\"1\"] .sct__name").click();
  const from = page.getByLabel("Appears at (%)");
  const to = page.getByLabel("Gone at (%)");
  assert.equal(await from.inputValue(), "30");
  await from.fill("40"); await from.press("Tab");
  let c = await last(page, "timing");
  assert.equal(c.index, 1); assert.equal(c.from, 0.4);
  await to.fill("35"); await to.press("Tab");
  c = await last(page, "timing");
  assert.ok(c.to >= c.from + 0.02 - 1e-9, "an end before the start is corrected, not accepted");
  await page.getByLabel("Stays until the end").check();
  assert.equal((await last(page, "timing")).to, null);
  assert.equal(await to.isDisabled(), true);
  await page.getByLabel("Name", { exact: true }).fill("Opening line"); await page.keyboard.press("Tab");
  assert.deepEqual(await last(page, "name"), { kind: "name", index: 1, name: "Opening line", final: true });
}));

test("tools: hide, reorder, duplicate, delete each report one clear change; edge moves are disabled", { skip: SKIP }, () => withPage(async (page) => {
  const row = (i) => page.locator(`.sct__row[data-index="${i}"]`);
  await row(1).locator('[data-act="visible"]').click();
  assert.deepEqual(await last(page, "hidden"), { kind: "hidden", index: 1, hidden: true, final: true });
  await row(1).locator('[data-act="up"]').click();
  assert.deepEqual(await last(page, "move"), { kind: "move", index: 1, to: 0, final: true });
  await row(1).locator('[data-act="down"]').click();
  assert.deepEqual(await last(page, "move"), { kind: "move", index: 1, to: 2, final: true });
  await row(2).locator('[data-act="duplicate"]').click();
  assert.deepEqual(await last(page, "duplicate"), { kind: "duplicate", index: 2, final: true });
  await row(0).locator('[data-act="delete"]').click();
  assert.deepEqual(await last(page, "delete"), { kind: "delete", index: 0, final: true });
  assert.equal(await row(0).locator('[data-act="up"]').isDisabled(), true, "the first piece cannot move earlier");
  assert.equal(await row(2).locator('[data-act="down"]').isDisabled(), true, "the last piece cannot move later");
  for (const act of ["visible", "up", "down", "duplicate", "delete"]) assert.ok(await row(1).locator(`[data-act="${act}"]`).getAttribute("aria-label"), `${act} has an accessible name`);
}));

test("the host can feed back new data: the view updates and keyboard focus survives", { skip: SKIP }, () => withPage(async (page) => {
  await page.locator(handle(2, "from")).focus();
  await page.evaluate(() => window.t.update({ layers: [...window.layers, { type: "text", name: "Extra", from: 0.2, to: 0.4 }] }));
  assert.equal(await page.locator(".sct__row").count(), 4);
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute("data-handle")), "from");
  await page.evaluate(() => window.t.update({ layers: window.layers.slice(0, 1) }));
  assert.equal(await page.locator(".sct__row").count(), 1);
  await page.evaluate(() => window.t.update({ layers: [] }));
  assert.match(await page.locator(".sct__empty").textContent(), /No text pieces yet/, "a helpful empty state");
}));

test("the playhead: a real range input, click-to-seek on a track, and setProgress from the host", { skip: SKIP }, () => withPage(async (page) => {
  const scrub = page.getByRole("slider", { name: "Position in the scroll" });
  await scrub.focus(); await page.keyboard.press("ArrowRight");
  assert.equal((await page.evaluate(() => window.seeks)).at(-1), 0.01);
  const box = await page.locator('.sct__row[data-index="2"] .sct__track').boundingBox();
  await page.mouse.click(box.x + box.width * 0.6, box.y + 4);
  assert.ok(Math.abs((await page.evaluate(() => window.seeks)).at(-1) - 0.6) < 0.01, "clicking empty track space seeks there");
  await page.evaluate(() => window.t.setProgress(0.25));
  assert.equal(await scrub.inputValue(), "25");
  const n = await page.evaluate(() => window.seeks.length);
  await page.evaluate(() => window.t.setProgress(0.5));
  assert.equal(await page.evaluate(() => window.seeks.length), n, "setProgress from the host does not echo back");
}));

test("overlap is shown and described; nothing is claimed when pieces do not overlap", { skip: SKIP }, () => withPage(async (page) => {
  assert.match(await page.locator(".sct__summary").textContent(), /overlap from 30% to 50% \(up to 2 at once\)/);
  assert.ok(await page.locator(".sct__density i").count() >= 1, "the density lane marks the overlap");
  assert.equal(await page.locator(".sct__piece.is-overlap").count(), 2, "exactly the overlapping bars are outlined");
  await page.evaluate(() => window.t.update({ layers: [{ type: "text", from: 0.1, to: 0.3 }, { type: "text", from: 0.4, to: 0.6 }] }));
  assert.equal(await page.locator(".sct__summary").textContent(), "Nothing overlaps.");
  assert.equal(await page.locator(".sct__piece.is-overlap").count(), 0);
  await page.evaluate(() => window.t.update({ layers: [{ type: "text", from: 0.1, to: 0.5 }, { type: "text", from: 0.2, to: 0.6, hidden: true }] }));
  assert.equal(await page.locator(".sct__summary").textContent(), "Nothing overlaps.", "a hidden piece does not count as overlapping");
}));

test("reset restores the automatic timing; scroll length and device controls report changes", { skip: SKIP }, () => withPage(async (page) => {
  await page.locator('.sct__row[data-index="2"] .sct__name').click();
  await page.locator('[data-act="reset"]').click();
  const c = await last(page, "timing");
  assert.equal(c.index, 2); assert.equal(c.from, 0.35); assert.equal(c.to, null, "index 2 resets to 0.05 + 2 x 0.15 and stays");
  assert.ok(await page.evaluate(() => window.log.some((x) => x.kind === "reset" && x.index === 2)));
  await page.getByLabel("Scroll length (screens)").fill("12"); await page.keyboard.press("Tab");
  assert.deepEqual(await last(page, "span"), { kind: "span", value: 8, final: true }, "clamped to the maximum");
  await page.getByRole("button", { name: "Mobile" }).click();
  assert.deepEqual(await page.evaluate(() => window.log.at(-1)), { kind: "device", d: "mobile" });
  assert.equal(await page.getByRole("button", { name: "Mobile" }).getAttribute("aria-pressed"), "true");
}));

test("works on a phone-sized screen without horizontal overflow, and destroy() cleans up", { skip: SKIP }, () => withPage(async (page) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.addStyleTag({ content: "body{width:auto!important}" });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "no horizontal overflow at 390px");
  await page.evaluate(() => window.t.destroy());
  assert.equal(await page.locator("#host").innerHTML(), "");
}));
