// Engine 1.x runtime behaviour in a real browser: shared scheduler, consolidated
// listeners, suspension, lazy mounting, self-cleanup, live reduced motion, easing,
// effects and the seek API. Chromium-family (or SCROLLCRAFT_BROWSER, see support/browser.mjs).
import test from "node:test";
import assert from "node:assert/strict";
import { SKIP, launch, serve, settle, scrollTo, DEVICES } from "./support/browser.mjs";
import { engineFiles, section, page } from "./support/fixtures.mjs";

let browser;
test.before(async () => { if (!SKIP) browser = await launch(); });
const opened = new Set();
test.after(async () => { for (const t of opened) await t.close().catch(() => {}); if (browser) await browser.close(); });

async function open(html, { files = {}, ctx = DEVICES.desktop, reducedMotion = "no-preference", init = "", wait = 200 } = {}) {
  const srv = await serve({ ...engineFiles("scoped"), ...files, "/index.html": html });
  const context = await browser.newContext({ ...ctx, reducedMotion });
  if (init) await context.addInitScript(init);
  const p = await context.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await p.goto(srv.url + "/", { waitUntil: "load" });
  await settle(p, wait);
  const handle = { p, errors, srv, close: async () => { opened.delete(handle); await context.close(); await srv.close(); } };
  opened.add(handle);
  return handle;
}
const many = (n) => Array.from({ length: n }, (_, i) => section("s" + (i + 1))).join("\n");

// ------------------------------------------------------------------ scheduler
test("shared runtime: 12 instances hold a constant, small number of window listeners", { skip: SKIP }, async () => {
  const COUNT = `window.__adds = {}; const o = window.addEventListener.bind(window);
    window.addEventListener = function (t, f, op) { window.__adds[t] = (window.__adds[t] || 0) + 1; return o(t, f, op); };`;
  const t = await open(page("block-theme", many(12)), { init: COUNT });
  const r = await t.p.evaluate(() => ({ adds: window.__adds, instances: ScrollCraft.instances.length, stats: ScrollCraft.stats() }));
  assert.equal(r.instances, 12);
  const total = Object.entries(r.adds).filter(([k]) => ["scroll", "resize", "focusin", "touchstart", "touchend", "pointerdown", "click", "pointermove"].includes(k))
    .reduce((n, [, v]) => n + v, 0);
  // Before 1.0 this was 9 per instance (108). One real listener per type now.
  assert.ok(total <= 8, "engine added " + total + " window listeners for 12 instances: " + JSON.stringify(r.adds));
  assert.ok(r.stats.listenerTypes <= 3, "types held: " + r.stats.listenerTypes);
  assert.deepEqual(t.errors, []);
  await t.close();
});

test("shared runtime: the frame loop sleeps when nothing is happening", { skip: SKIP }, async () => {
  const t = await open(page("block-theme", many(6)));
  const a = await t.p.evaluate(() => ScrollCraft.stats().frames);
  await t.p.waitForTimeout(700);
  const b = await t.p.evaluate(() => ScrollCraft.stats());
  assert.ok(b.frames - a <= 1, "idle page ran " + (b.frames - a) + " scheduler frames in 700ms");
  assert.equal(b.scheduled, false);
  // ...and wakes for a scroll, then sleeps again.
  await scrollTo(t.p, 1200);
  const c = await t.p.evaluate(() => ScrollCraft.stats().frames);
  assert.ok(c > b.frames, "scroll must wake the loop");
  await t.p.waitForTimeout(500);
  const d = await t.p.evaluate(() => ScrollCraft.stats().frames);
  await t.p.waitForTimeout(500);
  assert.ok((await t.p.evaluate(() => ScrollCraft.stats().frames)) - d <= 1, "loop did not go back to sleep");
  await t.close();
});

test("suspension: an instance far off screen ignores scroll and wakes correctly on return", { skip: SKIP }, async () => {
  const t = await open(page("block-theme", many(8)));
  const state = () => t.p.evaluate(() => ScrollCraft.instances.map((i) => i.isSuspended()));
  let s = await state();
  assert.equal(s[0], false, "first section is near the viewport");
  assert.equal(s[7], true, "last section is far away and asleep");
  const last = () => t.p.evaluate(() => { const e = document.getElementById("s8-h"); return { o: getComputedStyle(e).opacity, sc: ScrollCraft.instances[7].root.id }; });
  assert.equal((await last()).o, "0");
  const total = await t.p.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  await scrollTo(t.p, total);
  s = await state();
  assert.equal(s[0], true, "first section is now asleep");
  assert.equal(s[7], false, "last section woke");
  await scrollTo(t.p, await t.p.evaluate(() => { const r = document.getElementById("s8-act").getBoundingClientRect(); return scrollY + r.top + r.height * 0.3; }));
  assert.ok(+(await last()).o > 0.5, "woken instance renders the headline at its scroll position");
  // Back to the top: nothing left stuck visible in a suspended instance.
  await scrollTo(t.p, 0);
  assert.equal((await last()).o, "0", "cues parked when it went back to sleep");
  assert.deepEqual(t.errors, []);
  await t.close();
});

test("lazy mounting: nothing mounts until near, no layout shift when it does", { skip: SKIP }, async () => {
  const t = await open(page("block-theme", many(6), { mount: "window.__h = ScrollCraft.mountAll(document, { lazy: true });" }));
  const r0 = await t.p.evaluate(() => ({ inst: ScrollCraft.instances.length, pending: ScrollCraft.pending.length, h: document.documentElement.scrollHeight }));
  assert.ok(r0.pending >= 3, "far sections are still pending: " + JSON.stringify(r0));
  assert.ok(r0.inst < 6);
  // The reserved page height is the same as the fully mounted page height.
  await t.p.evaluate(() => ScrollCraft.pending.slice().forEach((h) => h.mountNow()));
  await settle(t.p, 300);
  const r1 = await t.p.evaluate(() => ({ inst: ScrollCraft.instances.length, pending: ScrollCraft.pending.length, h: document.documentElement.scrollHeight }));
  assert.equal(r1.inst, 6); assert.equal(r1.pending, 0);
  assert.equal(r1.h, r0.h, "mounting changed the page height (layout shift)");
  assert.deepEqual(t.errors, []);
  await t.close();
});

test("lazy mounting: scrolling mounts sections as they approach; destroy() before mount cancels it", { skip: SKIP }, async () => {
  const t = await open(page("block-theme", many(6), { mount: "window.__h = ScrollCraft.mountAll(document, { lazy: true });" }));
  const total = await t.p.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  const before = await t.p.evaluate(() => ScrollCraft.instances.length);
  await scrollTo(t.p, Math.round(total * 0.5)); await t.p.waitForTimeout(250);
  assert.ok((await t.p.evaluate(() => ScrollCraft.instances.length)) > before, "scrolling mounted more");
  // cancel one that is still pending
  const r = await t.p.evaluate(() => { const h = ScrollCraft.pending[ScrollCraft.pending.length - 1]; const id = h.root.id; h.destroy(); return { id, pending: ScrollCraft.pending.length, has: !!h.root.__scApi }; });
  assert.equal(r.has, false);
  await scrollTo(t.p, total); await t.p.waitForTimeout(250);
  assert.equal(await t.p.evaluate((id) => !!document.getElementById(id).__scApi, r.id), false, "cancelled section never mounted");
  await t.close();
});

test("cleanup: removing a section from the page destroys its instance by itself", { skip: SKIP }, async () => {
  const t = await open(page("block-theme", many(3)));
  assert.equal(await t.p.evaluate(() => ScrollCraft.instances.length), 3);
  await t.p.evaluate(() => document.getElementById("s2").remove());
  await t.p.evaluate(() => window.scrollBy(0, 5));
  await t.p.waitForTimeout(400);
  const r = await t.p.evaluate(() => ({ n: ScrollCraft.instances.length, ids: ScrollCraft.instances.map((i) => i.root.id) }));
  assert.deepEqual(r.ids, ["s1", "s3"], "detached instance was not cleaned up: " + JSON.stringify(r));
  // prune() handles the case where nobody scrolled.
  await t.p.evaluate(() => document.getElementById("s3").remove());
  const pruned = await t.p.evaluate(() => ScrollCraft.prune());
  assert.ok(pruned <= 1, "at most the one removed instance is pruned");
  assert.deepEqual(await t.p.evaluate(() => ScrollCraft.instances.map((i) => i.root.id)), ["s1"], "s3 is gone whether the engine or prune() cleaned it");
  await t.p.evaluate(() => document.getElementById("s1").remove());
  await t.p.waitForTimeout(150);
  await t.p.evaluate(() => ScrollCraft.prune());
  const e = await t.p.evaluate(() => ScrollCraft.stats());
  assert.equal(e.jobs, 0); assert.equal(e.listenerTypes, 0, "every window listener released");
  await t.close();
});

test("create / destroy cycles leave nothing behind (no listeners, no jobs, no instances)", { skip: SKIP }, async () => {
  const t = await open(page("block-theme", many(2), { mount: "" }));
  const r = await t.p.evaluate(async () => {
    for (let i = 0; i < 20; i++) { const a = ScrollCraft.mountAll(); a.forEach((x) => x.destroy()); }
    return ScrollCraft.stats();
  });
  assert.equal(r.jobs, 0); assert.equal(r.listenerTypes, 0);
  assert.equal(await t.p.evaluate(() => ScrollCraft.instances.length), 0);
  await t.close();
});

// -------------------------------------------------------- easing and effects
const EASE_PAGE = `<div class="sc-root" id="e1"><section data-sc-act="pin" data-sc-span="3" id="e1-act"><div class="sc-stage"><div class="sc-copy sc-copy--lead">
  <p data-sc-cue="0.2 0.8" id="c-smooth">smooth</p>
  <p data-sc-cue="0.2 0.8" data-sc-ease="linear" id="c-linear">linear</p>
  <p data-sc-cue="0.2 0.8" data-sc-ease="in" id="c-in">in</p>
  <p data-sc-cue="0.2 0.8" data-sc-ease="out" id="c-out">out</p>
  <p data-sc-cue="0.2 0.8" data-sc-ease="expo" id="c-expo">expo</p>
  <p data-sc-cue="0.2 0.8" data-sc-ease="nonsense" id="c-bad">bad ease name falls back to smooth</p>
  <p data-sc-cue="0.2 0.8" data-sc-ease="back" id="c-back">back</p>
  <p data-sc-cue="0.2 0.8" data-sc-fx="fade" id="f-fade">fade</p>
  <p data-sc-cue="0.2 0.8" data-sc-fx="scale" id="f-scale">scale</p>
  <p data-sc-cue="0.2 0.8" data-sc-fx="zoom" id="f-zoom">zoom</p>
  <p data-sc-cue="0.2 0.8" data-sc-fx="slide-left" id="f-left">left</p>
  <p data-sc-cue="0.2 0.8" data-sc-fx="slide-right" id="f-right">right</p>
  <p data-sc-cue="0.2 0.8" data-sc-fx="wobble" id="f-bad">unknown effect falls back to rise</p>
  <div data-sc-scale="1 2" data-sc-rotate="0 90" data-sc-ease="linear" id="m1">motion</div>
  <div data-sc-reveal="up" data-sc-reveal-at="0 1" data-sc-ease="linear" id="r1">reveal</div>
  <span data-sc-count="0 100" data-sc-count-at="0 1" data-sc-ease="linear" id="k1">0</span>
</div></div></section></div>`;

const val = (p, id) => p.evaluate((i) => { const e = document.getElementById(i); const c = getComputedStyle(e); return { o: +(+c.opacity).toFixed(3), t: e.style.transform, cp: e.style.clipPath, txt: e.textContent }; }, id);
const seek = async (p, x) => { await p.evaluate((v) => document.getElementById("e1").__scApi.seek(v), x); await settle(p, 60); };

test("per-layer easing: each curve gives its own value; no/unknown ease is the old smoothstep", { skip: SKIP }, async () => {
  const t = await open(page("block-theme", EASE_PAGE));
  // window 0.2..0.8, rIn 0.3 => fully in at 0.38. x = 0.25 of the ramp => p = 0.2 + 0.18*0.25 = 0.245
  await seek(t.p, 0.245);
  const x = 0.25;
  const want = { smooth: x * x * (3 - 2 * x), linear: x, in: x ** 3, out: 1 - (1 - x) ** 3, expo: 1 - 2 ** (-10 * x) };
  for (const [name, w] of Object.entries(want)) {
    const got = (await val(t.p, "c-" + name)).o;
    assert.ok(Math.abs(got - w) < 0.002, `${name}: got ${got}, want ${w.toFixed(3)}`);
  }
  assert.equal((await val(t.p, "c-bad")).o, (await val(t.p, "c-smooth")).o, "unknown ease name falls back to smooth");
  // back overshoots in translation, but opacity never exceeds 1
  await seek(t.p, 0.2 + 0.18 * 0.6);
  const b = await val(t.p, "c-back");
  assert.ok(b.o <= 1);
  assert.match(b.t, /translate3d\(0px, -/, "back easing overshoots upward: " + b.t);
  assert.deepEqual(t.errors, []);
  await t.close();
});

test("effects: fade, scale, zoom, slide-left, slide-right; unknown falls back to rise", { skip: SKIP }, async () => {
  const t = await open(page("block-theme", EASE_PAGE));
  await seek(t.p, 0.245);
  assert.equal((await val(t.p, "f-fade")).t, "none");
  assert.match((await val(t.p, "f-scale")).t, /^scale\(0\.9\d+\)$/);
  assert.match((await val(t.p, "f-zoom")).t, /^scale\(1\.\d+\)$/);
  assert.match((await val(t.p, "f-left")).t, /^translate3d\(-/);
  assert.match((await val(t.p, "f-right")).t, /^translate3d\([0-9]/);
  assert.match((await val(t.p, "f-bad")).t, /^translate3d\(0(px)?, [0-9.]+vh, 0(px)?\)$/);
  await seek(t.p, 0.5);   // inside the plateau: everything settled
  assert.match((await val(t.p, "f-scale")).t, /scale\(1\)/);
  assert.match((await val(t.p, "f-right")).t, /translate3d\(0vw, 0px?, 0/);
  await t.close();
});

test("scale / rotate motion, eased reveal and eased counter follow the act progress", { skip: SKIP }, async () => {
  const t = await open(page("block-theme", EASE_PAGE));
  await seek(t.p, 0.5);
  const m = await val(t.p, "m1");
  assert.match(m.t, /scale\(1\.5\) rotate\(45deg\)/, m.t);
  assert.equal((await val(t.p, "k1")).txt, "50");
  assert.match((await val(t.p, "r1")).cp, /inset\(0(px)? 0(px)? 50%/);   // linear half-way wipe
  await seek(t.p, 1);
  assert.match((await val(t.p, "m1")).t, /scale\(2\) rotate\(90deg\)/);
  assert.equal((await val(t.p, "k1")).txt, "100");
  await t.close();
});

test("seek(): positions the act with no scrolling, and seek(null) hands control back to scroll", { skip: SKIP }, async () => {
  const t = await open(page("block-theme", EASE_PAGE));
  const y0 = await t.p.evaluate(() => scrollY);
  await seek(t.p, 0.5);
  assert.equal(await t.p.evaluate(() => scrollY), y0, "seek must not scroll the page");
  assert.equal((await val(t.p, "c-linear")).o, 1);
  await seek(t.p, 0);
  assert.equal((await val(t.p, "c-linear")).o, 0);
  await t.p.evaluate(() => document.getElementById("e1").__scApi.seek(null));
  await settle(t.p, 60);
  // page is at scroll 0, far above the pinned act: cues are parked / at start
  assert.equal((await val(t.p, "c-linear")).o, 0);
  await t.close();
});

// ------------------------------------------------------------ reduced motion
test("reduced motion can change while the page is open (system setting, no reload)", { skip: SKIP }, async () => {
  const t = await open(page("block-theme", section("s1")));
  await scrollTo(t.p, await t.p.evaluate(() => { const r = document.getElementById("s1-act").getBoundingClientRect(); return scrollY + r.top + r.height * 0.2; }));
  const cueT = () => t.p.evaluate(() => ({ t: document.getElementById("s1-h").style.transform, par: document.getElementById("s1-par").style.transform, reduce: ScrollCraft.reduce }));
  let s = await cueT();
  assert.equal(s.reduce, false);
  assert.match(s.par, /translate3d/, "parallax moves with motion allowed: " + JSON.stringify(s));
  await t.p.emulateMedia({ reducedMotion: "reduce" });
  await settle(t.p, 150);
  s = await cueT();
  assert.equal(s.reduce, true, "engine follows the system setting live");
  assert.equal(s.t, "none", "cue stops moving");
  assert.equal(s.par, "", "parallax transform removed");
  // opacity still carries the reveal: the text must remain readable
  assert.ok(+(await t.p.evaluate(() => getComputedStyle(document.getElementById("s1-h")).opacity)) > 0);
  await t.p.emulateMedia({ reducedMotion: "no-preference" });
  await settle(t.p, 150);
  s = await cueT();
  assert.equal(s.reduce, false);
  assert.match(s.par, /translate3d/, "motion returns when the preference is cleared");
  assert.deepEqual(t.errors, []);
  await t.close();
});

test("setMotion('off') is the page-level pause: same effect as reduced motion, reversible, announced by an event", { skip: SKIP }, async () => {
  const t = await open(page("block-theme", section("s1")));
  await scrollTo(t.p, await t.p.evaluate(() => { const r = document.getElementById("s1-act").getBoundingClientRect(); return scrollY + r.top + r.height * 0.2; }));
  await t.p.evaluate(() => { window.__ev = []; document.addEventListener("sc:motion", (e) => window.__ev.push(e.detail.reduce)); });
  await t.p.evaluate(() => ScrollCraft.setMotion("off")); await settle(t.p, 100);
  assert.equal(await t.p.evaluate(() => document.getElementById("s1-par").style.transform), "");
  assert.equal(await t.p.evaluate(() => document.documentElement.classList.contains("sc-motion-off")), true);
  await t.p.evaluate(() => ScrollCraft.setMotion("auto")); await settle(t.p, 100);
  assert.match(await t.p.evaluate(() => document.getElementById("s1-par").style.transform), /translate3d/);
  assert.deepEqual(await t.p.evaluate(() => window.__ev), [true, false]);
  await t.close();
});

// ------------------------------------------------------------------- misc
test("refresh(): a changed data-sc-span is applied without re-mounting", { skip: SKIP }, async () => {
  const t = await open(page("block-theme", section("s1")));
  const h0 = await t.p.evaluate(() => document.getElementById("s1-act").getBoundingClientRect().height);
  await t.p.evaluate(() => { document.getElementById("s1-act").setAttribute("data-sc-span", "4"); document.getElementById("s1").__scApi.refresh(); });
  await settle(t.p, 100);
  const r = await t.p.evaluate(() => ({ h: document.getElementById("s1-act").getBoundingClientRect().height, vh: innerHeight, n: ScrollCraft.instances.length }));
  assert.ok(Math.abs(r.h - r.vh * 4) < 2 && r.h > h0, JSON.stringify({ h0, ...r }));
  assert.equal(r.n, 1);
  await t.close();
});

test("reduced data: a scrub clip is not fetched under Save-Data unless it opts in", { skip: SKIP }, async () => {
  const SAVE = `Object.defineProperty(navigator, 'connection', { value: { saveData: true, effectiveType: '4g' }, configurable: true });`;
  const clip = Buffer.from("not really a video");
  for (const [attr, expect] of [["", false], [' data-sc-load="always"', true]]) {
    const html = page("block-theme", section("s1", { withVideo: true }).replace("<video ", "<video" + attr + " "));
    const t = await open(html, { files: { "/clip-s1.mp4": clip }, init: SAVE });
    await scrollTo(t.p, await t.p.evaluate(() => { const r = document.getElementById("s1-act").getBoundingClientRect(); return scrollY + r.top + 10; }));
    await t.p.waitForTimeout(300);
    assert.equal(t.srv.hits.includes("/clip-s1.mp4"), expect, `save-data, attr=${JSON.stringify(attr)}: hits ${t.srv.hits}`);
    await t.close();
  }
});

test("the scrub clip IS fetched when the visitor has not asked to save data (control)", { skip: SKIP }, async () => {
  const t = await open(page("block-theme", section("s1", { withVideo: true })), { files: { "/clip-s1.mp4": Buffer.from("x") } });
  await scrollTo(t.p, await t.p.evaluate(() => { const r = document.getElementById("s1-act").getBoundingClientRect(); return scrollY + r.top + 10; }));
  await t.p.waitForTimeout(300);
  assert.ok(t.srv.hits.includes("/clip-s1.mp4"));
  await t.close();
});

test("engine identifies itself", { skip: SKIP }, async () => {
  const t = await open(page("block-theme", section("s1")));
  assert.deepEqual(await t.p.evaluate(() => [ScrollCraft.version, ScrollCraft.apiVersion]), ["1.1.0-rc.2", 1]);
  await t.close();
});
