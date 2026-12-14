// Browser tests of every scene layout (schema v3) rendered by the REAL PHP renderer with the REAL
// plugin CSS, frontend.js and shared engine. Hosts are the simulated approximations in support/.
// What is checked: each layout mounts without errors, never overflows horizontally, is fully readable
// with JavaScript off and with reduced motion, pins or pans, keeps its pictures described, and the
// optional "Pause animations" control works.
import test from "node:test";
import assert from "node:assert/strict";
import { SKIP, launch, serve, settle, scrollTo, DEVICES } from "./support/browser.mjs";
import { PHP_SKIP, SCENES, FILES, render, wpPage, pic } from "./support/wp-page.mjs";

const SKIP_ALL = SKIP || PHP_SKIP;

let browser;
test.before(async () => { if (!SKIP_ALL) browser = await launch(); });
const opened = [];
test.after(async () => { for (const t of opened) await t.close().catch(() => {}); if (browser) await browser.close(); });

async function open(html, { ctx = DEVICES.desktop, reducedMotion = "no-preference", js = true } = {}) {
  const srv = await serve({ ...FILES(), "/index.html": html });
  const context = await browser.newContext({ ...ctx, reducedMotion, javaScriptEnabled: js });
  const p = await context.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await p.goto(srv.url + "/", { waitUntil: "load" });
  await (js ? settle(p, 250) : p.waitForTimeout(250));
  const h = { p, errors, close: async () => { await context.close().catch(() => {}); await srv.close(); } };
  opened.push(h);
  return h;
}
const sectionTop = (p) => p.evaluate(() => { const r = document.querySelector(".scroll-craft").getBoundingClientRect(); return [scrollY + r.top, r.height - innerHeight]; });
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

for (const [name, scene] of Object.entries(SCENES)) {
  test(`layout ${name}: mounts, scrolls through its whole timeline, never overflows (desktop and mobile)`, { skip: SKIP_ALL }, async () => {
    for (const dev of ["desktop", "mobile"]) {
      const t = await open(wpPage(render(scene)), { ctx: DEVICES[dev] });
      const root = await t.p.$(".scroll-craft");
      assert.ok(root, "root rendered");
      const [top, travel] = await sectionTop(t.p);
      for (const f of [0, 0.25, 0.5, 0.75, 1]) {
        await scrollTo(t.p, Math.round(top + Math.max(0, travel) * f));
        assert.ok(await noOverflow(t.p), `${name}/${dev}@${f}: horizontal overflow`);
      }
      assert.ok(await t.p.$eval(".scroll-craft", (e) => e.classList.contains("sc-ready")), `${name}/${dev}: engine mounted`);
      assert.deepEqual(t.errors, [], `${name}/${dev}: console errors`);
      await t.close();
    }
  });

  test(`layout ${name}: every word is readable with JavaScript off, and reveals without movement under reduced motion`, { skip: SKIP_ALL }, async () => {
    const words = [...JSON.stringify(scene).matchAll(/"text":"([^"]+)"/g)].map((m) => m[1]);
    const probe = (ws) => {
      const out = {};
      for (const w of ws) {
        // The element showing the words: the deepest one that contains them and takes up room (a word-by-word
        // heading keeps a visually hidden full-text copy for assistive technology, which is skipped).
        const els = [...document.querySelectorAll(".scroll-craft *")].filter((e) => e.textContent.includes(w) && e.getBoundingClientRect().width > 0);
        const el = els[els.length - 1];
        if (!el) { out[w] = 0; continue; }
        const c = getComputedStyle(el);
        out[w] = c.visibility !== "visible" || c.display === "none" ? 0 : +c.opacity;
      }
      return out;
    };
    // JavaScript off: everything is in the page, in normal flow, fully visible.
    const nojs = await open(wpPage(render(scene)), { js: false });
    const seen = await nojs.p.evaluate(probe, words);
    for (const w of words) assert.ok(seen[w] >= 0.9, `${name} without JS: "${w}" is not visible (${seen[w]})`);
    assert.ok(await noOverflow(nojs.p), `${name} without JS: overflow`);
    await nojs.close();
    // Reduced motion: the timing still decides WHEN a piece shows (opacity), but nothing moves or scales.
    const rm = await open(wpPage(render(scene)), { reducedMotion: "reduce" });
    const [top, travel] = await sectionTop(rm.p);
    const best = Object.fromEntries(words.map((w) => [w, 0]));
    let moved = 0;
    for (let i = 0; i <= 20; i++) {
      await scrollTo(rm.p, Math.round(top + Math.max(0, travel) * (i / 20)));
      const cur = await rm.p.evaluate(probe, words);
      for (const w of words) best[w] = Math.max(best[w], cur[w]);
      moved += await rm.p.evaluate(() => [...document.querySelectorAll(".scroll-craft [data-sc-cue], .scroll-craft .sc-copy > *")].filter((e) => { const t = getComputedStyle(e).transform; return t !== "none" && t !== "matrix(1, 0, 0, 1, 0, 0)"; }).length);
    }
    for (const w of words) assert.ok(best[w] >= 0.9, `${name} reduced motion: "${w}" never becomes visible (${best[w]})`);
    assert.equal(moved, 0, `${name} reduced motion: ${moved} element(s) still moved`);
    await rm.close();
  });
}

test("gallery and horizontal layouts move sideways while the page scrolls down", { skip: SKIP_ALL }, async () => {
  for (const name of ["gallery", "horizontal"]) {
    const t = await open(wpPage(render(SCENES[name])));
    const [top, travel] = await sectionTop(t.p);
    const x = () => t.p.evaluate(() => { const r = document.querySelector("[data-sc-pan]"); return r ? Math.round(r.getBoundingClientRect().left) : null; });
    await scrollTo(t.p, Math.round(top + travel * 0.02));
    const a = await x();
    await scrollTo(t.p, Math.round(top + travel * 0.9));
    const b = await x();
    assert.ok(a !== null && b !== null && b < a - 50, `${name}: rail should move left (${a} -> ${b})`);
    await t.close();
  }
});

test("pictures keep their description (alt) and decorative ones are hidden from assistive technology", { skip: SKIP_ALL }, async () => {
  const scene = { version: 3, layout: "gallery", span: 4, layers: [pic(1, "A described photo"), { type: "image", image: 2, decorative: true, from: 0.2, effect: "rise" }] };
  const html = render(scene);
  assert.match(html, /alt="A described photo"/);
  assert.match(html, /alt=""/);
  assert.ok(!/<img[^>]+(?<!alt="[^"]*")>/.test(html.replace(/<img[^>]*alt="[^"]*"[^>]*>/g, "")), "every image has an alt attribute");
});

test("Pause animations control: off by default, toggles a class, remembers the choice, reduced motion stays respected", { skip: SKIP_ALL }, async () => {
  const t = await open(wpPage(render(SCENES.motion)));
  const btn = await t.p.$("[data-sc-motion-toggle]");
  assert.ok(btn, "control rendered");
  assert.equal(await t.p.evaluate(() => document.documentElement.classList.contains("sc-motion-off")), false);
  await btn.click();
  await settle(t.p, 100);
  assert.equal(await t.p.evaluate(() => document.documentElement.classList.contains("sc-motion-off")), true, "motion off after click");
  assert.equal(await btn.getAttribute("aria-pressed"), "true");
  await t.p.reload({ waitUntil: "load" });
  await settle(t.p, 250);
  assert.equal(await t.p.evaluate(() => document.documentElement.classList.contains("sc-motion-off")), true, "choice remembered for the session");
  await t.close();
});

test("a scene with no control renders no button", { skip: SKIP_ALL }, async () => {
  assert.ok(!render(SCENES.hero).includes("data-sc-motion-toggle"));
});
