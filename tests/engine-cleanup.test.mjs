// Engine teardown and reduced motion, measured by instrumenting the browser APIs the engine uses.
// Added because mutation testing (docs/MUTATION-TESTING.md) showed removing any part of destroy()'s cleanup
// (listeners, frame loop, observers, blob URLs, the in-flight clip fetch) went unnoticed by every other test.
// Runs on every browser the helper supports (SCROLLCRAFT_BROWSER).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { SKIP, launch, serve, settle, DEVICES } from "./support/browser.mjs";
import { engineFiles, section, page } from "./support/fixtures.mjs";
import { ROOT } from "./helpers.mjs";

const CLIP = fs.readFileSync(path.join(ROOT, "tests", "fixtures", "media", "scrub-fixture.mp4"));
let browser;
test.before(async () => { if (!SKIP) browser = await launch(); });
test.after(async () => { if (browser) await browser.close(); });
// A failed assertion must not leave a page open (an open page makes browser.close() hang on some engines).
const opened = [];
test.afterEach(async () => { for (const c of opened.splice(0)) await c().catch(() => {}); });

// Records what the page's code does through the APIs that need explicit cleanup.
const PROBE = `(() => {
  const P = window.__probe = { listeners: [], pendingRaf: new Map(), observers: [], created: [], revoked: [] };
  const key = (t, type, fn, o) => ({ t, type, fn, cap: typeof o === "boolean" ? o : !!(o && o.capture), once: !!(o && typeof o === "object" && o.once) });
  const add = EventTarget.prototype.addEventListener, rem = EventTarget.prototype.removeEventListener;
  EventTarget.prototype.addEventListener = function (type, fn, o) {
    if ((this === window || this === document) && fn) { const k = key(this, type, fn, o); if (!k.once) P.listeners.push(k); }
    return add.call(this, type, fn, o);
  };
  EventTarget.prototype.removeEventListener = function (type, fn, o) {
    if (this === window || this === document) {
      const k = key(this, type, fn, o);
      const i = P.listeners.findIndex((x) => x.t === k.t && x.type === k.type && x.fn === k.fn && x.cap === k.cap);
      if (i >= 0) P.listeners.splice(i, 1);
    }
    return rem.call(this, type, fn, o);
  };
  const raf = window.requestAnimationFrame.bind(window), caf = window.cancelAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => { const id = raf((t) => { P.pendingRaf.delete(id); cb(t); }); P.pendingRaf.set(id, true); return id; };
  window.cancelAnimationFrame = (id) => { P.pendingRaf.delete(id); return caf(id); };
  for (const name of ["IntersectionObserver", "ResizeObserver", "MutationObserver"]) {
    const Native = window[name]; if (!Native) continue;
    window[name] = class extends Native {
      constructor(...a) { super(...a); this.__live = true; P.observers.push(this); }
      disconnect() { this.__live = false; return super.disconnect(); }
    };
  }
  const create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL);
  URL.createObjectURL = (b) => { const u = create(b); P.created.push(u); return u; };
  URL.revokeObjectURL = (u) => { P.revoked.push(u); return revoke(u); };
})();`;

async function open(markup, { reducedMotion = "no-preference", route } = {}) {
  const files = { ...engineFiles("scoped"), "/clip-v1.mp4": CLIP };
  const srv = await serve({ ...files, "/index.html": page("block-theme", markup, { engine: "scoped", mount: "" }) });
  const context = await browser.newContext({ ...DEVICES.desktop, reducedMotion });
  await context.addInitScript(PROBE);
  if (route) await context.route("**/clip-*.mp4", route);
  const p = await context.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(srv.url + "/", { waitUntil: "load" });
  await settle(p, 100);
  const close = async () => { await context.close(); await srv.close(); };
  opened.push(close);
  return { p, errors, close };
}

const snapshot = (p) => p.evaluate(() => ({
  listeners: window.__probe.listeners.length,
  rafs: window.__probe.pendingRaf.size,
  liveObservers: window.__probe.observers.filter((o) => o.__live).length,
  created: window.__probe.created.length, revoked: window.__probe.revoked.length,
}));

test("destroy() removes every window/document listener, frame callback and observer the instance created", { skip: SKIP }, async () => {
  const t = await open(section("v1"));
  const before = await snapshot(t.p);
  await t.p.evaluate(() => { window.__api = ScrollCraft.mount(document.getElementById("v1")); });
  await settle(t.p, 200);
  const during = await snapshot(t.p);
  assert.ok(during.listeners > before.listeners, "sanity: mounting registers listeners");
  assert.ok(during.liveObservers > before.liveObservers, "sanity: mounting creates observers");
  await t.p.evaluate(() => window.__api.destroy());
  const after = await snapshot(t.p);
  assert.equal(after.listeners, before.listeners, "window/document listeners left behind after destroy()");
  assert.equal(after.rafs, 0, "a frame callback is still pending after destroy()");
  assert.equal(after.liveObservers, before.liveObservers, "an observer was not disconnected by destroy()");
  // and nothing wakes up later
  await t.p.waitForTimeout(250);
  assert.equal((await snapshot(t.p)).rafs, 0, "the frame loop restarted after destroy()");
  assert.deepEqual(t.errors, []);
  await t.close();
});

test("destroy() is idempotent: a second call does nothing and does not throw", { skip: SKIP }, async () => {
  const t = await open(section("v1", { withVideo: true }));
  await t.p.evaluate(() => { window.__api = ScrollCraft.mount(document.getElementById("v1")); });
  await t.p.waitForFunction(() => window.__probe.created.length > 0, null, { timeout: 8000 }).catch(() => {});
  await t.p.evaluate(() => window.__api.destroy());
  await t.p.waitForTimeout(500); // let any clip fetch that was in flight settle (slow when the machine is busy)
  const first = await snapshot(t.p);
  const r = await t.p.evaluate(() => { try { window.__api.destroy(); return "ok"; } catch (e) { return String(e); } });
  assert.equal(r, "ok");
  assert.deepEqual(await snapshot(t.p), first, "a second destroy() must not revoke, cancel or detach anything again");
  assert.equal(await t.p.evaluate(() => ScrollCraft.instances.length), 0, "destroyed instances leave ScrollCraft.instances");
  assert.equal(await t.p.evaluate(() => document.getElementById("v1").classList.contains("sc-ready")), false, "the scoped root is no longer marked ready");
  assert.deepEqual(t.errors, []);
  await t.close();
});

test("destroy() revokes the blob URL of a loaded clip", { skip: SKIP }, async () => {
  const t = await open(section("v1", { withVideo: true }));
  await t.p.evaluate(() => { window.__api = ScrollCraft.mount(document.getElementById("v1")); });
  await t.p.waitForFunction(() => window.__probe.created.length > 0, null, { timeout: 10000 });
  const urls = await t.p.evaluate(() => window.__probe.created.slice());
  await t.p.evaluate(() => window.__api.destroy());
  const revoked = await t.p.evaluate(() => window.__probe.revoked.slice());
  for (const u of urls) assert.ok(revoked.includes(u), `blob URL ${u} was not revoked by destroy()`);
  assert.equal(await t.p.evaluate(() => document.querySelector("#v1 video").hasAttribute("src")), false, "the video no longer holds the clip");
  await t.close();
});

test("a clip fetch that is still in flight when destroy() runs never attaches or leaks a blob URL", { skip: SKIP }, async () => {
  const t = await open(section("v1", { withVideo: true }), { route: async (route) => { await new Promise((r) => setTimeout(r, 600)); await route.continue(); } });
  // Engine 1.1.0 holds clip fetches until the first scroll (or 3 s after load), so open the gate first: the fetch must really be
  // in flight (the route delays it 600 ms) when destroy() runs, otherwise this test would pass without testing anything.
  await t.p.evaluate(() => { window.__api = ScrollCraft.mount(document.getElementById("v1")); window.dispatchEvent(new Event("scroll")); });
  await t.p.waitForTimeout(200);
  await t.p.evaluate(() => window.__api.destroy());
  await t.p.waitForTimeout(1200);
  const s = await snapshot(t.p);
  assert.equal(s.created, 0, "a blob URL was created after destroy()");
  assert.equal(await t.p.evaluate(() => document.querySelector("#v1 video").hasAttribute("src")), false);
  assert.deepEqual(t.errors, []);
  await t.close();
});

// Engine 1.1.0 clip gate: the hero video must not compete with the poster, which is the largest paint, for bandwidth at load.
async function gated(fn) {
  let hits = 0;
  const t = await open(section("v1", { withVideo: true }), { route: async (route) => { hits++; await route.continue(); } });
  await t.p.evaluate(() => { window.__api = ScrollCraft.mount(document.getElementById("v1")); });
  try { await fn(t, () => hits); } finally { await t.close(); }
}

test("clip gate: nothing is fetched at load; the first scroll releases the clip", { skip: SKIP }, async () => {
  await gated(async (t, hits) => {
    await t.p.waitForTimeout(900);
    assert.equal(hits(), 0, "the clip was requested before any scroll, while the page was still loading");
    await t.p.evaluate(() => window.dispatchEvent(new Event("scroll")));
    await t.p.waitForFunction(() => window.__probe.created.length > 0, null, { timeout: 1500 }).catch(() => {});
    assert.equal(hits(), 1, "a scroll did not release the clip");
  });
});

test("clip gate: with no scroll at all the clip is released a few seconds after load (the page is idle)", { skip: SKIP }, async () => {
  await gated(async (t, hits) => {
    await t.p.waitForTimeout(900);
    assert.equal(hits(), 0);
    await t.p.waitForFunction(() => window.__probe.created.length > 0, null, { timeout: 6000 }).catch(() => {});
    assert.equal(hits(), 1, "an idle page never released the clip");
  });
});

test("prefers-reduced-motion: no clip is fetched, and the engine reports it", { skip: SKIP }, async () => {
  const t = await open(section("v1", { withVideo: true }), { reducedMotion: "reduce" });
  await t.p.evaluate(() => { window.__api = ScrollCraft.mount(document.getElementById("v1")); });
  await t.p.waitForTimeout(900);
  assert.equal((await snapshot(t.p)).created, 0, "reduced motion must not download and decode the scrub clip");
  await t.close();
  const u = await open(section("v1", { withVideo: true }), { reducedMotion: "no-preference" });
  await u.p.evaluate(() => { window.__api = ScrollCraft.mount(document.getElementById("v1")); });
  await u.p.waitForFunction(() => window.__probe.created.length > 0, null, { timeout: 10000 });
  await u.close();
});

test("pruneDetached() destroys exactly the instances whose section left the page, and nothing else", { skip: SKIP }, async () => {
  // The Elementor editor re-renders widgets constantly; without this every edit leaves a running instance behind.
  const frontend = fs.readFileSync(path.join(ROOT, "wordpress", "scroll-craft-wp", "assets", "frontend.js"));
  const files = { ...engineFiles("scoped"), "/frontend.js": frontend };
  const markup = section("one") + section("two");
  const html = page("block-theme", markup, { engine: "none" })
    .replace("</head>", `<link rel="stylesheet" href="/scrollcraft.css"></head>`)
    .replace("</body>", `<script src="/scrollcraft.js"></script><script src="/frontend.js"></script></body>`);
  const srv = await serve({ ...files, "/index.html": html });
  const context = await browser.newContext({ ...DEVICES.desktop });
  opened.push(async () => { await context.close(); await srv.close(); });
  const p = await context.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(srv.url + "/", { waitUntil: "load" });
  await settle(p, 150);
  // frontend.js mounts sections lazily (when they near the viewport); mount both now so the test is about cleanup, not scrolling.
  await p.evaluate(() => document.querySelectorAll(".sc-root").forEach((r) => ScrollCraftWP.api.mount(r)));
  assert.equal(await p.evaluate(() => ScrollCraft.instances.length), 2, "both sections are mounted");
  assert.equal(await p.evaluate(() => ScrollCraftWP.api.pruneDetached()), 0, "nothing is detached yet: nothing may be destroyed");
  assert.equal(await p.evaluate(() => ScrollCraft.instances.length), 2);
  const r = await p.evaluate(() => {
    const gone = ScrollCraft.instances.find((i) => i.__root.id === "one");
    document.getElementById("one").remove();
    const n = ScrollCraftWP.api.pruneDetached();
    return { n, goneDead: gone.dead, left: ScrollCraft.instances.map((i) => i.__root.id), again: ScrollCraftWP.api.pruneDetached() };
  });
  assert.deepEqual(r, { n: 1, goneDead: true, left: ["two"], again: 0 });
  assert.deepEqual(errors, []);
  await context.close(); await srv.close();
});

test("a stale second destroy() of a replaced instance does not disturb the instance that replaced it", { skip: SKIP }, async () => {
  // Frameworks (Elementor, React) can run a teardown hook late. destroy() must be a no-op the second time, or it would
  // strip .sc-ready from the root that has since been mounted again.
  const t = await open(section("v1"));
  const r = await t.p.evaluate(() => {
    const root = document.getElementById("v1");
    const first = ScrollCraft.mount(root);
    first.destroy();
    const second = ScrollCraft.mount(root);
    first.destroy();
    return { same: first === second, ready: root.classList.contains("sc-ready"), alive: !second.dead, instances: ScrollCraft.instances.length };
  });
  assert.deepEqual(r, { same: false, ready: true, alive: true, instances: 1 });
  await t.close();
});

test("destroy() removes the instance's scheduler job and prune() touches only detached sections", { skip: SKIP }, async () => {
  const t = await open(section("a") + section("b"));
  await t.p.evaluate(() => { window.__a = ScrollCraft.mount(document.getElementById("a")); window.__b = ScrollCraft.mount(document.getElementById("b")); });
  const before = await t.p.evaluate(() => ScrollCraft.stats().jobs);
  assert.equal(before, 2, "two mounted sections hold two scheduler jobs");
  assert.equal(await t.p.evaluate(() => ScrollCraft.prune()), 0, "prune() must not destroy sections that are still on the page");
  assert.equal(await t.p.evaluate(() => ScrollCraft.instances.length), 2);
  await t.p.evaluate(() => window.__a.destroy());
  assert.equal(await t.p.evaluate(() => ScrollCraft.stats().jobs), 1, "destroy() must remove its scheduler job");
  // Remove and prune in one synchronous step: the engine also destroys detached sections by itself on its next frame, and a
  // slow machine can let that frame run between two separate calls, leaving prune() nothing to do.
  assert.equal(await t.p.evaluate(() => { document.getElementById("b").remove(); return ScrollCraft.prune(); }), 1, "prune() destroys a section that left the page");
  assert.equal(await t.p.evaluate(() => ScrollCraft.stats().jobs), 0);
  assert.deepEqual(t.errors, []);
  await t.close();
});
