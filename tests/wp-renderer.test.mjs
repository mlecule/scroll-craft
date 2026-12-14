// Browser tests of the REAL output of the WordPress plugin's PHP renderer (run through the
// PHP CLI with a Media Library stub), the REAL plugin CSS and frontend.js, and the REAL
// shared engine. WordPress itself and the host themes are NOT involved here: hosts are the
// simulated approximations from support/fixtures.mjs. Real WordPress runs in CI (tests/wp/).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { SKIP, launch, serve, settle, scrollTo, DEVICES } from "./support/browser.mjs";
import { ENGINE, page } from "./support/fixtures.mjs";
import { ROOT } from "./helpers.mjs";

const PLUGIN = path.join(ROOT, "wordpress", "scroll-craft-wp");
const MEDIA = path.join(ROOT, "tests", "fixtures", "media");
const php = spawnSync("php", ["-v"]);
const PHP_SKIP = php.status === 0 ? false : "php CLI not installed";
const SKIP_ALL = SKIP || PHP_SKIP;
if (process.env.SCROLLCRAFT_REQUIRE_PHP === "1" && PHP_SKIP) throw new Error("php is required in CI but missing");

const SCENE = (extra = {}) => ({ version: 1, title: "Test", span: 3, layers: [
  { type: "heading", text: "Hello scroll", effect: "kinetic" }, { type: "text", text: "Body copy" },
  { type: "button", text: "Go", url: "#end" }], ...extra });
const VIDEO_SCENE = SCENE({ background: { type: "video", video: 3, poster: 2, overlay: 0.4 } });

function render(scene, count = 1) {
  const r = spawnSync("php", [path.join(PLUGIN, "tests", "php", "render-fixture.php"), String(count)], { input: JSON.stringify(scene), encoding: "utf8" });
  assert.equal(r.status, 0, "render failed: " + r.stderr);
  return r.stdout;
}
const rd = (p) => fs.readFileSync(path.join(PLUGIN, p), "utf8");
const FILES = () => ({
  "/scrollcraft.js": ENGINE.scoped.js, "/scrollcraft.css": ENGINE.scoped.css,
  "/scroll-craft-wp.css": rd("assets/scroll-craft-wp.css"), "/frontend.js": rd("assets/frontend.js"),
  "/media/poster.jpg": fs.readFileSync(path.join(MEDIA, "poster.jpg")), "/media/background.jpg": fs.readFileSync(path.join(MEDIA, "background.jpg")),
  "/media/scrub-fixture.mp4": fs.readFileSync(path.join(MEDIA, "scrub-fixture.mp4")),
});
/** A page as the plugin would produce it: plugin CSS in <head>, deferred scripts at the end. */
function wpPage(kind, inner, { engineJs = true, diagnostics = false } = {}) {
  const cfg = `<script>window.ScrollCraftWP=${JSON.stringify({ diagnostics, i18n: { stickyBlocked: "Pinned section blocked by %s", dismiss: "Dismiss" } })}</script>`;
  return page(kind, inner + '<span id="end"></span>', { engine: "none" })
    .replace("</head>", `<link rel="stylesheet" href="/scrollcraft.css"><link rel="stylesheet" href="/scroll-craft-wp.css"></head>`)
    .replace("</body>", `${cfg}${engineJs ? '<script src="/scrollcraft.js" defer></script>' : '<script src="/missing-engine.js" defer></script>'}<script src="/frontend.js" defer></script></body>`);
}

let browser;
test.before(async () => { if (!SKIP_ALL) browser = await launch(); });
const opened = [];
test.after(async () => { for (const t of opened) await t.close().catch(() => {}); if (browser) await browser.close(); });

async function open(html, { ctx = DEVICES.desktop, reducedMotion = "no-preference", js = true, files = FILES() } = {}) {
  const srv = await serve({ ...files, "/index.html": html });
  const context = await browser.newContext({ ...ctx, reducedMotion, javaScriptEnabled: js });
  const p = await context.newPage();
  const errors = [], requests = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  p.on("request", (r) => requests.push(new URL(r.url()).pathname));
  await p.goto(srv.url + "/", { waitUntil: "load" });
  if (js) await settle(p, 250); else await p.waitForTimeout(250);
  const handle = { p, errors, requests, close: async () => { await context.close().catch(() => {}); await srv.close(); } };
  opened.push(handle);
  return handle;
}
const actTop = (p, id) => p.evaluate((i) => { const a = document.querySelector(`#${i} [data-sc-act="pin"]`); const r = a.getBoundingClientRect(); return [scrollY + r.top, r.height - innerHeight]; }, id);
const stageTop = (p, id) => p.evaluate((i) => Math.round(document.querySelector(`#${i} .sc-stage`).getBoundingClientRect().top), id);

test("three independent sections on one page all mount, pin independently, and share no state", { skip: SKIP_ALL }, async () => {
  const t = await open(wpPage("block-theme", render(SCENE(), 3)));
  const ids = await t.p.$$eval(".scroll-craft", (els) => els.map((e) => e.id));
  assert.equal(ids.length, 3);
  assert.equal(new Set(ids).size, 3, "ids must be unique");
  // Sections mount lazily when they near the viewport (their pinned height is reserved up front), so
  // the first is ready at load and the rest are ready once the visitor gets near them.
  assert.ok(await t.p.$$eval(".scroll-craft.sc-ready", (e) => e.length) >= 1, "first section mounted at load");
  for (const id of ids) {
    await scrollTo(t.p, await t.p.evaluate((i) => Math.round(document.getElementById(i).getBoundingClientRect().top + scrollY), id));
    await t.p.waitForTimeout(200);
  }
  await scrollTo(t.p, 0);
  await t.p.waitForTimeout(250);
  assert.equal(await t.p.$$eval(".scroll-craft.sc-ready", (e) => e.length), 3, "all three mounted once scrolled near");
  // Scroll into section 2 only: section 2's headline is visible, section 3's is not.
  const [top, travel] = await actTop(t.p, ids[1]);
  await scrollTo(t.p, Math.round(top + travel * 0.6));
  assert.ok(Math.abs(await stageTop(t.p, ids[1])) <= 2, "section 2 pinned");
  const op = (id) => t.p.evaluate((i) => +getComputedStyle(document.querySelector(`#${i} .sc-body`)).opacity, id);
  assert.ok(await op(ids[1]) > 0.9, "section 2 body visible");
  assert.ok(await op(ids[2]) < 0.1, "section 3 body untouched");
  assert.deepEqual(t.errors, []);
  await t.close();
});

for (const [name, dev] of Object.entries(DEVICES)) {
  test(`${name}: renderer output pins in a block theme and never overflows horizontally`, { skip: SKIP_ALL }, async () => {
    const t = await open(wpPage("block-theme", render(SCENE())), { ctx: dev });
    const [top, travel] = await actTop(t.p, "scroll-craft-1");
    for (const f of [0.1, 0.5, 0.9]) {
      await scrollTo(t.p, Math.round(top + travel * f));
      assert.ok(Math.abs(await stageTop(t.p, "scroll-craft-1")) <= 2, `${name}@${f} not pinned`);
      assert.ok(await t.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${name}@${f} horizontal overflow`);
    }
    assert.deepEqual(t.errors, []);
    await t.close();
  });
}

test("progressive enhancement: JavaScript disabled leaves every word visible, unclipped, in normal flow", { skip: SKIP_ALL }, async () => {
  const t = await open(wpPage("block-theme", render(VIDEO_SCENE)), { js: false });
  const r = await t.p.evaluate(() => {
    const vis = (s) => { const e = document.querySelector(s); const c = getComputedStyle(e); const b = e.getBoundingClientRect(); return c.opacity === "1" && c.visibility === "visible" && b.width > 0 && b.height > 0; };
    const stage = getComputedStyle(document.querySelector(".sc-stage"));
    return { h: vis(".sc-display"), p: vis(".sc-body"), a: vis(".scroll-craft__button"), overflow: stage.overflow, pos: stage.position, height: document.querySelector(".sc-stage").offsetHeight, vh: innerHeight };
  });
  assert.ok(r.h && r.p && r.a, "heading, text and button must be visible: " + JSON.stringify(r));
  assert.equal(r.overflow, "visible");
  assert.ok(r.height < r.vh * 2, "stage must not be a stretched pinned height");
  // Text must not be painted over each other: copy items have distinct vertical positions.
  const ys = await t.p.$$eval(".sc-copy > *", (els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  assert.equal(new Set(ys).size, ys.length, "layers overlap in no-JS layout: " + ys);
  assert.equal(t.requests.includes("/media/scrub-fixture.mp4"), false, "video must not be fetched without JS");
  await t.close();
});

test("progressive enhancement: engine script fails to LOAD, content stays visible and nothing throws from our code", { skip: SKIP_ALL }, async () => {
  const t = await open(wpPage("block-theme", render(SCENE()), { engineJs: false }));
  assert.equal(await t.p.$$eval(".scroll-craft.sc-ready", (e) => e.length), 0);
  const op = await t.p.$$eval(".sc-display, .sc-body, .scroll-craft__button", (els) => els.map((e) => getComputedStyle(e).opacity));
  assert.deepEqual(op, ["1", "1", "1"]);
  assert.deepEqual(t.errors.filter((e) => !/Failed to load resource|404/.test(e)), [], "only the expected 404 may be logged");
  await t.close();
});

test("reduced motion: the scrub video is never downloaded and the poster stays", { skip: SKIP_ALL }, async () => {
  const t = await open(wpPage("block-theme", render(VIDEO_SCENE)), { reducedMotion: "reduce" });
  await scrollTo(t.p, 600);
  assert.equal(t.requests.includes("/media/scrub-fixture.mp4"), false, "no video request under reduced motion");
  assert.ok(t.requests.includes("/media/poster.jpg"), "poster is used");
  const poster = await t.p.evaluate(() => { const i = document.querySelector(".sc-stage__poster"); return { shown: getComputedStyle(i).display !== "none" && i.naturalWidth > 0 }; });
  assert.ok(poster.shown);
  assert.deepEqual(t.errors, []);
  await t.close();
});

test("scrub video: with motion allowed the clip is fetched once, from the local fixture", { skip: SKIP_ALL }, async () => {
  const t = await open(wpPage("block-theme", render(VIDEO_SCENE)));
  const [top, travel] = await actTop(t.p, "scroll-craft-1");
  await scrollTo(t.p, Math.round(top + travel * 0.5));
  await t.p.waitForTimeout(800);
  const n = t.requests.filter((r) => r === "/media/scrub-fixture.mp4").length;
  assert.ok(n >= 1, "video was never requested");
  assert.ok(n <= 2, "video requested too many times: " + n); // a blob fetch can issue a probe + body
  // NOTE: Playwright's Chromium has no H.264 decoder, so frame-accurate scrubbing is verified by the
  // manual test plan and the real-WordPress CI job using a WebM; here we assert the fetch contract.
  await t.close();
});

test("keyboard: Tab reaches the late button inside a not-yet-visible cue and reveals it", { skip: SKIP_ALL }, async () => {
  const t = await open(wpPage("block-theme", render(SCENE())));
  const [top] = await actTop(t.p, "scroll-craft-1");
  await scrollTo(t.p, Math.round(top + 5));
  const before = await t.p.evaluate(() => +getComputedStyle(document.querySelector(".scroll-craft__action")).opacity);
  await t.p.focus(".scroll-craft__button");
  await t.p.waitForFunction(() => +getComputedStyle(document.querySelector(".scroll-craft__action")).opacity > 0.9, null, { timeout: 3000 }).catch(() => {});
  const after = await t.p.evaluate(() => +getComputedStyle(document.querySelector(".scroll-craft__action")).opacity);
  assert.ok(before < 0.5, "button cue starts hidden: " + before);
  assert.ok(after > 0.9, "focus reveals it: " + after);
  await t.close();
});

test("the section does not restyle the surrounding theme", { skip: SKIP_ALL }, async () => {
  const read = (html) => open(html).then(async (t) => { const s = await t.p.evaluate(() => ["#probe-h1", "#probe-p", "#probe-a", "#probe-button"].map((q) => { const c = getComputedStyle(document.querySelector(q)); return [c.fontSize, c.color, c.margin, c.padding, c.borderRadius, c.fontFamily].join("|"); })); await t.close(); return s; });
  const without = await read(wpPage("block-theme", ""));
  const withSection = await read(wpPage("block-theme", render(SCENE(), 3)));
  assert.deepEqual(withSection, without);
});

test("diagnostics: editors are told when a theme container clips scrolling; visitors are not", { skip: SKIP_ALL }, async () => {
  const editor = await open(wpPage("classic-overflow", render(SCENE()), { diagnostics: true }));
  const msg = await editor.p.$eval(".scroll-craft__notice", (e) => ({ role: e.getAttribute("role"), text: e.textContent }));
  assert.equal(msg.role, "status");
  assert.match(msg.text, /Pinned section blocked by .*page/);
  await editor.p.click(".scroll-craft__notice button");
  assert.equal(await editor.p.$(".scroll-craft__notice"), null, "dismissable");
  await editor.close();
  const visitor = await open(wpPage("classic-overflow", render(SCENE()), { diagnostics: false }));
  assert.equal(await visitor.p.$(".scroll-craft__notice"), null, "visitors see nothing");
  // Content still readable even though pinning is impossible.
  assert.ok(await visitor.p.$eval(".sc-body", (e) => e.getBoundingClientRect().height > 0));
  await visitor.close();
  const ok = await open(wpPage("block-theme", render(SCENE()), { diagnostics: true }));
  assert.equal(await ok.p.$(".scroll-craft__notice"), null, "no notice when nothing is wrong");
  await ok.close();
});
