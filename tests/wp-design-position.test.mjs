// SC-S3 vertical position x alignment x layout matrix (18 cases, five widths each), in its own file so the matrix has its own
// time budget: together with the rest of the design tests it passed 240 s on the slow shared macOS Intel runner.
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

