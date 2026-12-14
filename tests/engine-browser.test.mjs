// Real-browser tests of the engine (Chromium only). WordPress and Elementor are
// SIMULATED with hand-written structural approximations; see support/fixtures.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { SKIP, BROWSER, launch, serve, settle, scrollTo, DEVICES } from "./support/browser.mjs";
import { ENGINE, engineFiles, section, page, HOST_KINDS, PINS_OK, PINS_BROKEN } from "./support/fixtures.mjs";

let browser;
test.before(async () => { if (!SKIP) browser = await launch(); });
test.after(async () => { if (browser) await browser.close(); });

async function open(files, route, ctx = DEVICES.desktop, { reducedMotion, js = true } = {}) {
  const srv = await serve({ ...files, "/index.html": route });
  const context = await browser.newContext({ ...ctx, reducedMotion: reducedMotion || "no-preference", javaScriptEnabled: js });
  const p = await context.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await p.goto(srv.url + "/", { waitUntil: "load" });
  if (js) await settle(p, 200); else await p.waitForTimeout(200);
  return { p, errors, srv, close: async () => { await context.close(); await srv.close(); } };
}

// ---------------------------------------------------------------- A/B classic
const CLASSIC_PAGE = (kind) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><link rel="stylesheet" href="/scrollcraft.css">
<style>*{transition:none!important}</style></head><body>
<section data-sc-act="pin" data-sc-span="3" data-sc-drift="#10243a" id="a1"><div class="sc-stage"><div class="sc-copy sc-copy--lead">
 <h1 class="sc-display" data-sc-cue="0.05" data-sc-kinetic id="h">Scroll driven headline</h1>
 <p data-sc-cue="0.2" id="p">copy</p><div data-sc-reveal="up" data-sc-cue="0.3" id="rev">reveal</div>
 <div data-sc-parallax="-0.3" id="par">parallax</div><span data-sc-count="1200" data-sc-cue="0.4" id="cnt">0</span></div></div></section>
<section class="sc-section" data-sc-act="flow" data-sc-drift="#3a1024" id="a2"><h2 data-sc-in id="in">flow</h2><ul data-sc-stagger id="st"><li>a</li><li>b</li><li>c</li></ul></section>
<section data-sc-act="pan" data-sc-span="2" id="a3"><div class="sc-stage"><div data-sc-pan class="sc-track" id="track"><div style="min-width:120vw;height:40vh">x</div></div></div></section>
<script src="/scrollcraft.js"></script><script>window.__api = ScrollCraft.mount(document.body, { lerp: 0 });</script></body></html>`;

const snapshot = (p) => p.evaluate(() => {
  const g = (id) => { const e = document.getElementById(id); const c = getComputedStyle(e);
    return { o: (+c.opacity).toFixed(3), t: c.transform, cp: c.clipPath, txt: e.textContent.trim() }; };
  return {
    ids: ["h", "p", "rev", "par", "cnt", "in", "st", "track"].map(g),
    stagger: [...document.querySelectorAll("#st li")].map((e) => (+getComputedStyle(e).opacity).toFixed(3)),
    canvas: getComputedStyle(document.documentElement).getPropertyValue("--sc-canvas").trim(),
    ready: document.documentElement.classList.contains("sc-ready"),
    p: [...document.querySelectorAll("[data-sc-act]")].map((e) => e.style.getPropertyValue("--sc-p")),
  };
});

test("backward compat: new engine behaves identically to upstream 0.3.1 on a classic page", { skip: SKIP }, async () => {
  const run = async (kind) => {
    const t = await open({ ...engineFiles(kind) }, CLASSIC_PAGE());
    const total = await t.p.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    const out = [];
    for (let i = 0; i <= 12; i++) { await scrollTo(t.p, Math.round((total * i) / 12)); out.push(await snapshot(t.p)); }
    const errors = t.errors; await t.close(); return { out, errors, total };
  };
  const a = await run("baseline"), b = await run("classic");
  assert.deepEqual(a.errors, []); assert.deepEqual(b.errors, []);
  assert.equal(a.total, b.total, "page height differs");
  assert.ok(a.total > 1500, "fixture should scroll");
  a.out.forEach((snap, i) => assert.deepEqual(b.out[i], snap, `snapshot ${i} differs`));
  // sanity: the fixture really animates (not comparing two blanks)
  assert.notDeepEqual(a.out[0].ids, a.out[6].ids);
  assert.ok(a.out[6].ready);
});

// ------------------------------------------------------------ scoped isolation
const PROBE_STYLE = `<style>body{margin:8px;color:#222;background:#fff;font:16px Georgia}h1{font-size:2.4rem;color:#123;margin:0}p{color:#333}a{color:#0a58ca}button{background:#222;color:#fff;border-radius:9999px}*,*::before,*::after{box-sizing:content-box}</style>`;
const probes = (p) => p.evaluate(() => {
  const props = ["fontSize", "fontFamily", "color", "backgroundColor", "margin", "padding", "boxSizing", "borderRadius", "lineHeight", "outline", "display", "position", "overflowX"];
  const pick = (el) => Object.fromEntries(props.map((k) => [k, getComputedStyle(el)[k]]));
  const q = (s) => pick(document.querySelector(s));
  return { html: q("html"), body: q("body"), h1: q("#probe-h1"), p: q("#probe-p"), a: q("#probe-a"), button: q("#probe-button"), img: q("#probe-img"),
    htmlClass: document.documentElement.className, canvasVar: getComputedStyle(document.documentElement).getPropertyValue("--sc-canvas") };
});

test("scoped mode does not change anything outside the section", { skip: SKIP }, async () => {
  const inner = section("s1", { drift: "#102030" });
  const without = await open({}, page("classic-theme", inner, { engine: "none" }));
  const baseline = await probes(without.p); await without.close();
  const withScoped = await open(engineFiles("scoped"), page("classic-theme", inner, { engine: "scoped" }));
  await scrollTo(withScoped.p, 900);
  const after = await probes(withScoped.p);
  assert.deepEqual(withScoped.errors, []);
  assert.deepEqual(after, baseline, "theme elements/html/body changed after loading scoped CSS+JS");
  assert.equal(after.htmlClass, "", "scoped mode must not add sc-ready to <html>");
  assert.equal(after.canvasVar, "", "scoped mode must not write --sc-canvas to <html>");
  const root = await withScoped.p.evaluate(() => { const r = document.getElementById("s1"); return { ready: r.classList.contains("sc-ready"), mounted: !!r.__scApi, scoped: r.__scApi.scoped }; });
  assert.deepEqual(root, { ready: true, mounted: true, scoped: true });
  await withScoped.close();
});

test("negative control: the CLASSIC stylesheet does restyle the theme (so the isolation test can fail)", { skip: SKIP }, async () => {
  const inner = section("s1");
  const html = page("classic-theme", inner, { engine: "classic", mount: "ScrollCraft.mount(document.getElementById('s1'), {scoped:false, lerp:0});" });
  const without = await open({}, page("classic-theme", inner, { engine: "none" }));
  const baseline = await probes(without.p); await without.close();
  const t = await open(engineFiles("classic"), html);
  const after = await probes(t.p);
  assert.notDeepEqual(after.body, baseline.body, "classic CSS should have changed <body>");
  assert.notDeepEqual(after.img, baseline.img, "classic CSS should have changed theme <img> (display:block)");
  await t.close();
});

// ------------------------------------------------------- simulated host pages
// With JavaScript disabled page.evaluate() is unavailable; Runtime.evaluate over CDP still runs (it is the debugger, not page script).
/**
 * Evaluate in a page whose JavaScript is switched off. That needs the Chrome DevTools Protocol, which only
 * Chromium has. On Firefox and WebKit the same claim is checked the closest way available: the page is loaded
 * with the stylesheet but WITHOUT the engine script (so no code runs that could add .sc-ready), and read with
 * a normal evaluate. What is proven is identical for the CSS (nothing is hidden until the engine marks the page
 * ready); what is not exercised there is the browser's own scripting-off switch.
 */
const noJsOpen = (files, markup, kind) => BROWSER === "chromium"
  ? open(files, markup, DEVICES.desktop, { js: false })
  : open(files, markup.replace(/<script[\s\S]*?<\/script>/g, ""), DEVICES.desktop);
const noJsEval = (p, expr) => (BROWSER === "chromium" ? cdpEval(p, expr) : p.evaluate(expr));
async function cdpEval(p, expr) {
  const c = await p.context().newCDPSession(p);
  const r = await c.send("Runtime.evaluate", { expression: expr, returnByValue: true });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
  return r.result.value;
}
const stageTop = (p, id) => p.evaluate((i) => Math.round(document.querySelector(`#${i} .sc-stage`).getBoundingClientRect().top), id);
const midSpan = (p, id) => p.evaluate((i) => { const a = document.getElementById(i + "-act"); const r = a.getBoundingClientRect();
  return Math.round(scrollY + r.top + (r.height - innerHeight) * 0.5); }, id);

for (const kind of HOST_KINDS) {
  test(`simulated host "${kind}": pinning ${PINS_OK.includes(kind) ? "works" : "breaks and diagnose() says why"}`, { skip: SKIP }, async () => {
    const t = await open(engineFiles("scoped"), page(kind, section("s1"), { engine: "scoped" }));
    const warns = [];
    const y = await midSpan(t.p, "s1");
    await scrollTo(t.p, y);
    const top = await stageTop(t.p, "s1");
    const issues = await t.p.evaluate(() => ScrollCraft.diagnose(document.getElementById("s1")).map((i) => i.code));
    const noOverflowX = await t.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    assert.equal(noOverflowX, true, "section caused horizontal page overflow");
    if (PINS_OK.includes(kind)) {
      assert.ok(Math.abs(top) <= 2, `stage should be pinned at top, got ${top}`);
      assert.deepEqual(issues, []);
      const p = await t.p.evaluate(() => +document.getElementById("s1-act").style.getPropertyValue("--sc-p") || +document.getElementById("s1").__scApi.acts[0].p);
      assert.ok(p > 0.3 && p < 0.7, `act progress should be mid-range, got ${p}`);
    } else {
      assert.ok(Math.abs(top) > 20, `pin should be broken in this host, stage top was ${top}`);
      assert.deepEqual(issues, ["sticky-ancestor-overflow"]);
    }
    assert.deepEqual(t.errors.filter((e) => !/sticky|ScrollCraft:/.test(e)), []);
    await t.close();
  });
}

test("scoped mount warns (once per problem) when a host breaks pinning", { skip: SKIP }, async () => {
  const srv = await serve({ ...engineFiles("scoped"), "/index.html": page("classic-overflow", section("s1"), { engine: "scoped" }) });
  const ctx = await browser.newContext(DEVICES.desktop); const p = await ctx.newPage();
  const warns = []; p.on("console", (m) => m.type() === "warning" && warns.push(m.text()));
  await p.goto(srv.url + "/"); await settle(p);
  assert.equal(warns.filter((w) => /cannot stick/.test(w)).length, 1);
  await ctx.close(); await srv.close();
});

// -------------------------------------------------------------- multi-instance
const TWO = (a = {}, b = {}) => section("one", a) + `<div style="height:40vh"></div>` + section("two", b);

test("two independent instances: separate progress, separate drift, shared page", { skip: SKIP }, async () => {
  const t = await open(engineFiles("scoped"), page("block-theme", TWO({ drift: "#102030" }, { drift: "#301020" }), { engine: "scoped" }));
  assert.equal(await t.p.evaluate(() => ScrollCraft.instances.length), 2);
  await scrollTo(t.p, await midSpan(t.p, "one"));
  const s1 = await t.p.evaluate(() => ({ one: ScrollCraft.instances[0].acts[0].p ?? null, two: ScrollCraft.instances[1].acts[0].p ?? null,
    oneTop: Math.round(document.querySelector("#one .sc-stage").getBoundingClientRect().top), twoTop: Math.round(document.querySelector("#two .sc-stage").getBoundingClientRect().top) }));
  assert.ok(Math.abs(s1.oneTop) <= 2, "first section pinned");
  assert.ok(s1.twoTop > 100, "second section not yet reached");
  await scrollTo(t.p, await midSpan(t.p, "two"));
  const s2 = await t.p.evaluate(() => ({ oneTop: Math.round(document.querySelector("#one .sc-stage").getBoundingClientRect().top), twoTop: Math.round(document.querySelector("#two .sc-stage").getBoundingClientRect().top),
    c1: document.getElementById("one").style.getPropertyValue("--sc-canvas"), c2: document.getElementById("two").style.getPropertyValue("--sc-canvas") }));
  assert.ok(Math.abs(s2.twoTop) <= 2, "second section pinned");
  assert.ok(s2.oneTop < -100, "first section scrolled away");
  assert.equal(await t.p.evaluate(() => document.documentElement.style.getPropertyValue("--sc-canvas")), "", "nothing written to <html>");
  assert.deepEqual(t.errors, []);
  await t.close();
});

test("mounting the same root twice returns the same instance; mountAll is idempotent", { skip: SKIP }, async () => {
  const t = await open(engineFiles("scoped"), page("block-theme", TWO(), { engine: "scoped" }));
  const r = await t.p.evaluate(() => {
    const el = document.getElementById("one"); const a = ScrollCraft.mount(el); const b = ScrollCraft.mount(el, { scoped: true });
    const again = ScrollCraft.mountAll();
    return { same: a === b, instances: ScrollCraft.instances.length, allReturned: again.length };
  });
  assert.deepEqual(r, { same: true, instances: 2, allReturned: 2 });
  await t.close();
});

test("destroying one instance leaves the other running; last scoped destroy leaves <html> untouched", { skip: SKIP }, async () => {
  const t = await open(engineFiles("scoped"), page("block-theme", TWO(), { engine: "scoped" }));
  await t.p.evaluate(() => ScrollCraft.instances[0].destroy());
  assert.equal(await t.p.evaluate(() => ({ n: ScrollCraft.instances.length, one: document.getElementById("one").classList.contains("sc-ready"), two: document.getElementById("two").classList.contains("sc-ready") })).then(JSON.stringify),
    JSON.stringify({ n: 1, one: false, two: true }));
  await scrollTo(t.p, await midSpan(t.p, "two"));
  assert.ok(Math.abs(await stageTop(t.p, "two")) <= 2, "surviving instance still pins");
  await t.p.evaluate(() => ScrollCraft.instances[0].destroy());
  assert.equal(await t.p.evaluate(() => ScrollCraft.instances.length), 0);
  assert.deepEqual(t.errors, []);
  await t.close();
});

test("late-mounted section: earlier instances re-measure so nothing is stale", { skip: SKIP }, async () => {
  const markup = `<div id="grow" style="height:0"></div>` + section("one") + section("two");
  const t = await open(engineFiles("scoped"), page("block-theme", markup, { engine: "scoped", mount: "ScrollCraft.mount(document.getElementById('one')); window.__later = () => ScrollCraft.mount(document.getElementById('two'));" }));
  // Grow the page ABOVE both sections after the first mounted, then mount the second. The first instance's
  // cached positions are now stale unless settle() re-measured it.
  await t.p.evaluate(() => { document.getElementById("grow").style.height = "500px"; window.__later(); });
  await settle(t.p, 250);
  const drift = await t.p.evaluate(() => ScrollCraft.instances.map((i) => { const a = i.acts[0]; const el = a.el || a.section; return Math.abs(Math.round(a.top - (scrollY + el.getBoundingClientRect().top))); }));
  assert.deepEqual(drift.map((d) => d <= 2), [true, true], "cached act tops disagree with the DOM: " + drift);
  await t.close();
});

// ------------------------------------------------------------- devices & a11y
for (const [name, dev] of Object.entries(DEVICES)) {
  test(`${name} viewport: scoped section pins, no horizontal overflow, no errors`, { skip: SKIP }, async () => {
    const t = await open(engineFiles("scoped"), page("elementor-boxed", section("s1"), { engine: "scoped" }), dev);
    const mobile = await t.p.evaluate(() => matchMedia("(pointer: coarse)").matches || innerWidth <= 860);
    assert.equal(mobile, name !== "desktop");
    for (const f of [0.1, 0.5, 0.9]) {
      const a = await t.p.evaluate(() => { const r = document.getElementById("s1-act").getBoundingClientRect(); return [scrollY + r.top, r.height - innerHeight]; });
      await scrollTo(t.p, Math.round(a[0] + a[1] * f));
      assert.ok(Math.abs(await stageTop(t.p, "s1")) <= 2, `${name} @${f}: stage not pinned`);
      assert.ok(await t.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${name} @${f}: horizontal overflow`);
    }
    assert.deepEqual(t.errors, []);
    await t.close();
  });
}

test("reduced motion: cues still fade in by scroll, but nothing moves", { skip: SKIP }, async () => {
  const t = await open(engineFiles("scoped"), page("block-theme", section("s1"), { engine: "scoped" }), DEVICES.desktop, { reducedMotion: "reduce" });
  assert.equal(await t.p.evaluate(() => ScrollCraft.reduce), true);
  const ids = ["s1-h", "s1-p", "s1-link", "s1-rev"];
  const max = Object.fromEntries(ids.map((i) => [i, 0])); const moved = [];
  const [top, span] = await t.p.evaluate(() => { const r = document.getElementById("s1-act").getBoundingClientRect(); return [scrollY + r.top, r.height - innerHeight]; });
  for (let i = 0; i <= 20; i++) {
    await scrollTo(t.p, Math.round(top + (span * i) / 20));
    const r = await t.p.evaluate((ids) => ids.map((id) => { const c = getComputedStyle(document.getElementById(id)); return { id, o: +c.opacity, tf: c.transform, cp: c.clipPath }; }), ids);
    r.forEach((x) => { max[x.id] = Math.max(max[x.id], x.o); if (x.tf !== "none" && x.tf !== "matrix(1, 0, 0, 1, 0, 0)") moved.push(`${x.id}:${x.tf}`); });
    assert.equal(r.find((x) => x.id === "s1-rev").cp, "none", "reveal must not be clipped");
    assert.equal(await t.p.evaluate(() => getComputedStyle(document.getElementById("s1-par")).transform), "none");
  }
  for (const id of ids) assert.ok(max[id] > 0.95, `${id} never became visible (max opacity ${max[id]})`);
  assert.deepEqual(moved, [], "no cue may translate under reduced motion");
  await t.close();
});

test("no JavaScript: all content is visible (scoped CSS hides nothing until the engine is ready)", { skip: SKIP }, async () => {
  const t = await noJsOpen(engineFiles("scoped"), page("block-theme", section("s1"), { engine: "scoped" }));
  const o = await noJsEval(t.p, `["s1-h","s1-p","s1-link","s1-rev","s1-in"].map((id) => +getComputedStyle(document.getElementById(id)).opacity)`);
  assert.deepEqual(o, [1, 1, 1, 1, 1]);
  await t.close();
});

test("script fails to LOAD (blocked / 404): content stays visible", { skip: SKIP }, async () => {
  const srv = await serve({ ...engineFiles("scoped"), "/index.html": page("block-theme", section("s1"), { engine: "scoped" }) });
  const ctx = await browser.newContext(DEVICES.desktop); const p = await ctx.newPage();
  await ctx.route("**/scrollcraft.js", (r) => r.abort());       // e.g. an ad blocker, a CDN outage, a firewall
  p.on("pageerror", () => {}); p.on("console", () => {});
  await p.goto(srv.url + "/"); await p.waitForTimeout(300);
  const o = await p.evaluate(() => ["s1-h", "s1-p", "s1-link", "s1-in"].map((id) => +getComputedStyle(document.getElementById(id)).opacity));
  assert.deepEqual(o, [1, 1, 1, 1]);
  await ctx.close(); await srv.close();
});

test("script fails during INITIALISATION: content stays visible", { skip: SKIP }, async () => {
  const marker = "initPointer();\n    Sched.add(job);";
  assert.ok(ENGINE.scoped.js.includes(marker), "engine layout changed: update this test's injection point");
  const broken = ENGINE.scoped.js.replace(marker, "throw new Error('simulated init failure');\n    Sched.add(job);");
  const srv = await serve({ "/scrollcraft.css": ENGINE.scoped.css, "/scrollcraft.js": broken, "/index.html": page("block-theme", section("s1"), { engine: "scoped" }) });
  const ctx = await browser.newContext(DEVICES.desktop); const p = await ctx.newPage();
  const errs = []; p.on("pageerror", (e) => errs.push(String(e))); p.on("console", (m) => m.type() === "error" && errs.push(m.text() + " " + m.args().length));
  await p.goto(srv.url + "/"); await p.waitForTimeout(300);
  assert.ok(errs.some((e) => /failed to mount/.test(e)), "mountAll should report the failed section: " + errs);
  assert.equal(await p.evaluate(() => document.getElementById("s1").classList.contains("sc-ready")), false);
  const o = await p.evaluate(() => ["s1-h", "s1-p", "s1-link", "s1-in"].map((id) => +getComputedStyle(document.getElementById(id)).opacity));
  assert.deepEqual(o, [1, 1, 1, 1]);
  await ctx.close(); await srv.close();
});

test("no flash: after mount the first painted frame already has cues at their scroll state", { skip: SKIP }, async () => {
  const t = await open(engineFiles("scoped"), page("block-theme", section("s1"), { engine: "scoped" }));
  // Scroll to a spot where the late link cue must still be hidden, then check inline style exists.
  await scrollTo(t.p, await t.p.evaluate(() => { const r = document.getElementById("s1-act").getBoundingClientRect(); return scrollY + r.top + 5; }));
  assert.ok(await t.p.evaluate(() => +getComputedStyle(document.getElementById("s1-link")).opacity) < 0.1, "late cue is hidden once ready");
  assert.ok(await t.p.evaluate(() => document.getElementById("s1-link").style.opacity !== ""), "engine wrote inline opacity");
  await t.close();
});

test("negative control: classic CSS, JS never runs: cues stay invisible (documented classic behaviour)", { skip: SKIP }, async () => {
  const t = await noJsOpen(engineFiles("classic"), page("block-theme", section("s1"), { engine: "classic", mount: "" }));
  const o = await noJsEval(t.p, `+getComputedStyle(document.getElementById("s1-h")).opacity`);
  assert.equal(o, 0);
  await t.close();
});

test("keyboard: focusing a link inside a not-yet-visible cue reveals it", { skip: SKIP }, async () => {
  const t = await open(engineFiles("scoped"), page("block-theme", section("s1"), { engine: "scoped" }));
  await scrollTo(t.p, await t.p.evaluate(() => { const r = document.getElementById("s1-act").getBoundingClientRect(); return scrollY + r.top + 5; }));
  const before = await t.p.evaluate(() => +getComputedStyle(document.getElementById("s1-link")).opacity);
  await t.p.focus("#s1-link");
  await t.p.waitForFunction(() => +getComputedStyle(document.getElementById("s1-link")).opacity > 0.9, null, { timeout: 3000 }).catch(() => {});
  const after = await t.p.evaluate(() => +getComputedStyle(document.getElementById("s1-link")).opacity);
  assert.ok(before < 0.5, "link cue should start hidden, was " + before);
  assert.ok(after > 0.9, "focus should reveal the cue, was " + after);
  await t.close();
});

test("worldflight in scoped mode is skipped with a warning (documented limitation)", { skip: SKIP }, async () => {
  const wf = `<div class="sc-root" id="w"><section data-sc-act="pin" data-sc-span="2" data-sc-mode="worldflight"><div class="sc-stage"><p>x</p></div></section></div>`;
  const srv = await serve({ ...engineFiles("scoped"), "/index.html": page("block-theme", wf, { engine: "scoped" }) });
  const ctx = await browser.newContext(DEVICES.desktop); const p = await ctx.newPage();
  const warns = []; const errs = []; p.on("console", (m) => m.type() === "warning" && warns.push(m.text())); p.on("pageerror", (e) => errs.push(String(e)));
  await p.goto(srv.url + "/"); await settle(p);
  assert.ok(warns.some((w) => /worldflight.*not supported in scoped mode/.test(w)));
  assert.deepEqual(errs, []);
  await ctx.close(); await srv.close();
});
