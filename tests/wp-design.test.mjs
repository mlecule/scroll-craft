// Scene version 4 layout controls, measured in a real browser on the REAL PHP renderer, plugin CSS and engine.
// Every assertion is about rectangles on screen (never about class names): vertical text position per device,
// statistics in rows and grids, split proportion, picture ratio and height, free parallax placement, grouped sequence
// steps, and "no picture under a callout" in the product layout for landscape and portrait media.
import test from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { SKIP, launch, serve, settle, scrollTo } from "./support/browser.mjs";
import { PHP_SKIP, FILES, render, wpPage } from "./support/wp-page.mjs";

const SKIP_ALL = SKIP || PHP_SKIP;
let browser;
test.before(async () => { if (!SKIP_ALL) browser = await launch(); });
test.after(async () => { if (browser) await browser.close(); });

// A solid-colour PNG of any size: lets the tests use true landscape and portrait pictures.
function png(w, h, rgb = [60, 90, 140]) {
  const crc = (b) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let x = 0xffffffff; for (const v of b) x = t[(x ^ v) & 255] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: w }, () => rgb).flat())]);
  const raw = Buffer.concat(Array.from({ length: h }, () => row));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
const LANDSCAPE = png(1600, 900), PORTRAIT = png(600, 900, [140, 90, 60]);

async function open(scene, { width = 1440, height = 900, media = {} } = {}) {
  const files = { ...FILES(), "/media/background.jpg": media.landscape || LANDSCAPE, "/media/poster.jpg": media.portrait || PORTRAIT };
  const srv = await serve({ ...files, "/index.html": wpPage(render(scene)).replace(/\.jpg/g, ".jpg") });
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  const p = await context.newPage(); const errors = [];
  p.on("pageerror", (e) => errors.push(String(e))); p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await p.goto(srv.url + "/", { waitUntil: "load" }); await settle(p, 300);
  return { p, errors, close: async () => { await context.close(); await srv.close(); } };
}
/** Scroll to a fraction of the pinned section. */
async function at(p, f) {
  const [top, travel] = await p.evaluate(() => { const r = document.querySelector(".scroll-craft").getBoundingClientRect(); return [scrollY + r.top, r.height - innerHeight]; });
  await scrollTo(p, Math.round(top + travel * f)); await settle(p, 200);
}
const rect = (p, sel, i = 0) => p.evaluate(([s, n]) => { const e = document.querySelectorAll(s)[n]; if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; }, [sel, i]);
const textRects = (p) => p.evaluate(() => { const out = []; for (const e of document.querySelectorAll(".scroll-craft h2, .scroll-craft p, .scroll-craft a")) { const r = document.createRange(); r.selectNodeContents(e); for (const q of r.getClientRects()) if (q.width > .5) out.push({ l: q.left, r: q.right, t: q.top, b: q.bottom }); } return out; });
const heading = { type: "heading", text: "A headline that is long enough to wrap on a phone", from: 0 };
const para = { type: "text", text: "Supporting copy that explains the idea in a sentence or two.", from: 0 };
const btn = { type: "button", text: "Get started now", url: "#end", from: 0 };

// ------------------------------------------------------------------------------ vertical position (SC-S3)
const DEVICES = [["desktop", 1440, 900], ["laptop", 1024, 768], ["tablet", 820, 1180], ["tablet-edge", 861, 900], ["mobile", 390, 844]];
for (const align of ["left", "center", "right"]) for (const vpos of ["top", "middle", "bottom"]) for (const layout of ["stage", "hero"]) {
  test(`SC-S3: ${layout} copy, ${align}, ${vpos}: sits where asked and is never clipped (all widths)`, { skip: SKIP_ALL }, async () => {
    for (const [name, w, h] of DEVICES) {
      const t = await open({ version: 4, layout: layout === "stage" ? undefined : layout, align, span: 3, design: { vpos }, layers: [heading, para, btn] }, { width: w, height: h });
      await at(t.p, 0.5);
      const b = await rect(t.p, ".sc-copy");
      const mid = (b.t + b.b) / 2;
      if (vpos === "top") assert.ok(b.t < h * 0.28, `${name}: top block starts at ${b.t}px of ${h}`);
      if (vpos === "middle") assert.ok(Math.abs(mid - h / 2) < h * 0.04, `${name}: middle block centre ${mid} vs ${h / 2}`);
      if (vpos === "bottom") assert.ok(b.b > h * 0.7, `${name}: bottom block ends at ${b.b}px of ${h}`);
      const bad = (await textRects(t.p)).filter((q) => q.l < -0.5 || q.r > w + 0.5);
      assert.deepEqual(bad, [], `${name}: clipped text`);
      assert.equal(await t.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${name}: overflow`);
      assert.deepEqual(t.errors, []);
      await t.close();
    }
  });
}

test("SC-S3: vertical position and alignment can differ per device (desktop middle/centre, tablet top/left, mobile bottom/right)", { skip: SKIP_ALL }, async () => {
  const scene = { version: 4, align: "center", span: 3, design: { vpos: "middle", vposTablet: "top", vposMobile: "bottom", alignTablet: "left", alignMobile: "right" }, layers: [heading, para] };
  for (const [w, h, expectV, expectA] of [[1440, 900, "middle", "center"], [900, 1000, "top", "left"], [390, 844, "bottom", "right"]]) {
    const t = await open(scene, { width: w, height: h }); await at(t.p, 0.5);
    const b = await rect(t.p, ".sc-copy"); const ta = await t.p.evaluate(() => getComputedStyle(document.querySelector(".sc-copy h2")).textAlign);
    if (expectV === "middle") assert.ok(Math.abs((b.t + b.b) / 2 - h / 2) < h * 0.04, `${w}: middle`);
    if (expectV === "top") assert.ok(b.t < h * 0.28, `${w}: top`);
    if (expectV === "bottom") assert.ok(b.b > h * 0.7, `${w}: bottom`);
    assert.equal(ta, expectA, `${w}: text-align`);
    await t.close();
  }
});

test("SC-S3: a scene without the new options renders exactly as before (no placement classes, bottom-left on desktop)", { skip: SKIP_ALL }, async () => {
  const t = await open({ version: 2, span: 3, layers: [heading, para] }); await at(t.p, 0.5);
  const cls = await t.p.evaluate(() => document.querySelector(".scroll-craft").className);
  assert.ok(!/--(placed|v-|vt-|vm-|scaled|measure)/.test(cls), cls);
  const b = await rect(t.p, ".sc-copy"); assert.ok(b.b > 900 * 0.7 && b.l < 120);
  await t.close();
});

// ------------------------------------------------------------------------------ statistics (SC-S3)
const stats = [{ type: "stat", text: "Meals", value: 4800, from: 0, prefix: "$", suffix: "+" }, { type: "stat", text: "Families", value: 320, from: 0 }, { type: "stat", text: "Volunteers", value: 90, from: 0 }];
test("SC-S3/S9: statistics stack, sit in a row, or form a grid; prefix and suffix render around the number", { skip: SKIP_ALL }, async () => {
  const ys = async (design, w = 1440) => {
    const t = await open({ version: 4, span: 3, design, layers: [{ type: "heading", text: "Impact", from: 0 }, ...stats] }, { width: w });
    await at(t.p, 0.9);
    const r = await t.p.evaluate(() => [...document.querySelectorAll(".scroll-craft__stat")].map((e) => { const q = e.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right }; }));
    const txt = await t.p.evaluate(() => document.querySelector(".scroll-craft__stat-number").textContent);
    await t.close(); return { r, txt };
  };
  const stack = await ys({ vpos: "middle" });
  assert.ok(stack.r[1].t > stack.r[0].t + 30 && Math.abs(stack.r[1].l - stack.r[0].l) < 2, "stack: one below the other");
  assert.equal(stack.txt, "$4,800+");
  const row = await ys({ vpos: "middle", stats: "row" });
  assert.ok(Math.abs(row.r[0].t - row.r[1].t) < 3 && Math.abs(row.r[1].t - row.r[2].t) < 3, "row: same line");
  assert.ok(row.r[1].l > row.r[0].r - 1 && row.r[2].l > row.r[1].r - 1, "row: side by side, no overlap");
  const grid = await ys({ vpos: "middle", stats: "grid", statCols: 2 });
  assert.ok(Math.abs(grid.r[0].t - grid.r[1].t) < 3 && grid.r[2].t > grid.r[0].t + 30, "grid: two columns, third wraps");
  const phone = await ys({ vpos: "middle", stats: "row" }, 390);
  assert.ok(phone.r.every((q) => q.l >= -0.5 && q.r <= 390.5), "row on a phone wraps inside the screen");
});

// ------------------------------------------------------------------------------ split proportion, ratio, height (SC-S4)
test("SC-S4: split screen picture share follows design.split (30, 50, 70 percent)", { skip: SKIP_ALL }, async () => {
  const share = {};
  for (const sp of [30, 50, 70]) {
    const t = await open({ version: 4, layout: "split", span: 3, design: { split: sp }, layers: [{ type: "image", image: 1, alt: "A", from: 0 }, { type: "heading", text: "Split story", from: 0 }] });
    await at(t.p, 0.6);
    const f = await rect(t.p, ".scroll-craft__figures"), c = await rect(t.p, ".sc-copy");
    share[sp] = f.w / (f.w + c.w); await t.close();
  }
  assert.ok(share[30] < 0.36 && share[30] > 0.24, `30%: ${share[30]}`);
  assert.ok(Math.abs(share[50] - 0.5) < 0.04, `50%: ${share[50]}`);
  assert.ok(share[70] > 0.64 && share[70] < 0.76, `70%: ${share[70]}`);
});

test("SC-S4: gallery pictures take the requested aspect ratio and height, at desktop and phone width", { skip: SKIP_ALL }, async () => {
  for (const [w, h] of [[1440, 900], [390, 844]]) for (const [ratio, num] of [["16:9", 16 / 9], ["1:1", 1], ["3:4", 3 / 4]]) {
    const t = await open({ version: 4, layout: "gallery", span: 5, design: { ratio, mediaHeight: 60 }, layers: [{ type: "heading", text: "Gallery", from: 0 }, { type: "image", image: 1, alt: "A", from: 0 }, { type: "image", image: 2, alt: "B", from: 0 }] }, { width: w, height: h });
    await at(t.p, 0.3);
    const f = await rect(t.p, ".scroll-craft__frame");
    assert.ok(Math.abs(f.h - h * 0.6) < h * 0.02, `${w} ${ratio}: height ${f.h} vs ${h * 0.6}`);
    assert.ok(Math.abs(f.w / f.h - num) < 0.04, `${w} ${ratio}: ratio ${f.w / f.h} vs ${num}`);
    await t.close();
  }
});

// ------------------------------------------------------------------------------ parallax placement (SC-S5)
test("SC-S5: parallax pictures are placed by x, y and width and can never leave the stage", { skip: SKIP_ALL }, async () => {
  for (const [w, h] of [[1440, 900], [820, 1180], [390, 844]]) {
    const corners = [[0, 0], [100, 0], [0, 100], [100, 100], [50, 50]];
    const t = await open({ version: 4, layout: "parallax", span: 3, layers: [...corners.map(([x, y], i) => ({ type: "image", image: 1, alt: "P" + i, x, y, w: 30, from: 0 })), { type: "heading", text: "Depth", from: 0 }] }, { width: w, height: h });
    await at(t.p, 0.2);
    const stage = await rect(t.p, ".sc-stage");
    for (let i = 0; i < corners.length; i++) {
      const f = await rect(t.p, ".scroll-craft__figure", i);
      assert.ok(f.l >= stage.l - 1 && f.r <= stage.r + 1 && f.t >= stage.t - 1 && f.b <= stage.b + 1, `${w}: picture ${i} outside the stage ${JSON.stringify(f)} vs ${JSON.stringify(stage)}`);
      assert.ok(Math.abs(f.w / stage.w - 0.3) < 0.02, `${w}: width ${f.w / stage.w}`);
    }
    const [a, b, c, d] = [0, 1, 2, 3].map((i) => rect(t.p, ".scroll-craft__figure", i));
    const [fa, fb, fc, fd] = await Promise.all([a, b, c, d]);
    assert.ok(fa.l < fb.l && fa.t < fc.t && Math.abs(fd.r - stage.r) < 2 && Math.abs(fd.b - stage.b) < 2, `${w}: corners honoured`);
    await t.close();
  }
});

// ------------------------------------------------------------------------------ grouped sequence step (SC-S7)
test("SC-S7: pieces that share a step appear together without overlapping, each on its own timing", { skip: SKIP_ALL }, async () => {
  const scene = { version: 4, layout: "sequence", span: 5, layers: [
    { type: "heading", text: "Step one headline", from: 0, to: 0.5 },
    { type: "text", text: "Step one supporting paragraph", from: 0.08, to: 0.5, together: true, fx: "fade" },
    { type: "button", text: "Step one action", url: "#end", from: 0.2, to: 0.5, together: true },
    { type: "heading", text: "Step two headline", from: 0.5 },
  ] };
  for (const w of [1440, 390]) {
    const t = await open(scene, { width: w, height: w === 390 ? 844 : 900 });
    const op = () => t.p.evaluate(() => ["h2", ".sc-body", ".scroll-craft__action"].map((s) => { const e = document.querySelector(".scroll-craft__step " + s); return +getComputedStyle(e).opacity; }));
    await at(t.p, 0.02); const early = await op();
    await at(t.p, 0.3); const mid = await op();
    assert.ok(early[0] > early[1] || early[1] < 0.5, `${w}: the paragraph starts after the heading (${early})`);
    assert.ok(mid.every((o) => o > 0.85), `${w}: all three are visible together at 30% (${mid})`);
    const r = await t.p.evaluate(() => [...document.querySelectorAll(".scroll-craft__step > *")].map((e) => { const q = e.getBoundingClientRect(); return [q.top, q.bottom]; }));
    for (let i = 1; i < r.length; i++) assert.ok(r[i][0] >= r[i - 1][1] - 1, `${w}: piece ${i} overlaps the one above`);
    const bad = (await textRects(t.p)).filter((q) => q.l < -0.5 || q.r > w + 0.5); assert.deepEqual(bad, []);
    await at(t.p, 0.8);
    assert.equal(await t.p.evaluate(() => +getComputedStyle(document.querySelector(".scroll-craft__step h2")).opacity), 0, `${w}: step one is gone by 80%`);
    await t.close();
  }
});

// ------------------------------------------------------------------------------ product collisions (SC-S6)
const overlap = (a, b) => !(a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t);
for (const [label, media] of [["landscape", { portrait: LANDSCAPE }], ["portrait", { portrait: PORTRAIT }], ["square", { portrait: png(900, 900) }]]) {
  test(`SC-S6: product layout, ${label} picture, scaled: no callout sits on the picture (1440, 1100, 1024, 820, 390)`, { skip: SKIP_ALL }, async () => {
    for (const [w, h] of [[1440, 900], [1100, 800], [1024, 768], [820, 1180], [390, 844]]) {
      const t = await open({ version: 4, layout: "product", span: 4, layers: [{ type: "image", image: 2, alt: "Product", scaleTo: 1.15, from: 0 }, { type: "heading", text: "First callout", level: 3, from: 0 }, { type: "text", text: "Second callout with a sentence of detail.", from: 0 }, { type: "stat", text: "Years", value: 10, from: 0 }, { type: "text", text: "Fourth callout text here.", from: 0 }] }, { width: w, height: h, media });
      await at(t.p, 0.5);
      const img = await rect(t.p, ".scroll-craft__frame");
      const kids = await t.p.evaluate(() => [...document.querySelectorAll(".sc-copy > *")].map((e) => { const q = e.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom }; }));
      const hits = kids.map((k, i) => overlap(img, k) ? i : -1).filter((i) => i >= 0);
      assert.deepEqual(hits, [], `${label} ${w}x${h}: callouts ${hits} overlap the picture ${JSON.stringify(img)}`);
      assert.ok(img.l >= -1 && img.r <= w + 1 && img.t >= -1 && img.b <= h + 1, `${label} ${w}: picture inside the screen`);
      assert.deepEqual((await textRects(t.p)).filter((q) => q.l < -0.5 || q.r > w + 0.5), []);
      await t.close();
    }
  });
}

// ------------------------------------------------------------------------------ typography and scale (SC-S9)
test("SC-S9: relative scale and per-piece size multiply the layout size; responsive typography steps down by device", { skip: SKIP_ALL }, async () => {
  const size = async (design, w, layer = {}) => {
    const t = await open({ version: 4, layout: "hero", span: 3, design, layers: [{ type: "heading", text: "Headline", from: 0, ...layer }] }, { width: w, height: 900 });
    const v = await t.p.evaluate(() => parseFloat(getComputedStyle(document.querySelector("h2")).fontSize)); await t.close(); return v;
  };
  const base = await size({}, 1440), half = await size({ scale: 0.5 }, 1440), big = await size({ scale: 1 }, 1440, { textSize: 1.5 });
  assert.ok(Math.abs(half / base - 0.5) < 0.02, `scale 0.5: ${half}/${base}`);
  assert.ok(Math.abs(big / base - 1.5) < 0.02, `piece 1.5: ${big}/${base}`);
  const typo = { heading: { size: 5, sizeTablet: 3.5, sizeMobile: 2.25, unit: "rem", weight: 800, font: "Georgia", ls: -0.03, lh: 1.1, transform: "uppercase" } };
  assert.equal(await size({ ...typo }, 1440), 80); assert.equal(await size({ ...typo }, 900), 56); assert.equal(await size({ ...typo }, 390), 36);
  const t = await open({ version: 4, span: 3, design: typo, layers: [{ type: "heading", text: "Headline", from: 0 }] });
  const cs = await t.p.evaluate(() => { const c = getComputedStyle(document.querySelector("h2")); return [c.fontFamily, c.fontWeight, c.textTransform, c.lineHeight]; });
  assert.match(cs[0], /Georgia/); assert.equal(cs[1], "800"); assert.equal(cs[2], "uppercase"); assert.equal(cs[3], "88px");
  await t.close();
});
