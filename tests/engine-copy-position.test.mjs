// SC-S1 regression: copy blocks must never be clipped by the viewport, at any alignment, on either side of the
// 860px breakpoint. This measures the real rectangles of every text line and button (Range.getClientRects), not
// document overflow: the original defect produced NO horizontal overflow (the block was pulled off the LEFT edge,
// which a scrollbar never reports) so an overflow check passes while the headline is cut off.
import test from "node:test";
import assert from "node:assert/strict";
import { SKIP, launch, serve, settle, scrollTo } from "./support/browser.mjs";
import { ENGINE } from "./support/fixtures.mjs";

let browser;
test.before(async () => { if (!SKIP) browser = await launch(); });
test.after(async () => { if (browser) await browser.close(); });

const WIDTHS = [320, 390, 820, 859, 860, 861, 1024, 1440];
const ALIGNS = [["lead", "left"], ["center", "center"], ["trail", "right"]];
const LONG = "Extraordinarily considered craftsmanship for uncompromising adventurers everywhere";
const PARA = "A long paragraph of supporting copy that has to wrap across several lines on a narrow screen without any line leaving the visible area. ".repeat(2);

const PAGE = (kind, cls) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" href="data:,"><link rel="stylesheet" href="/scrollcraft.css"><style>*{transition:none!important}</style></head><body style="margin:0">
<div class="sc-root" id="root"><section data-sc-act="pin" data-sc-span="2"><div class="sc-stage">
<div class="sc-copy sc-copy--${kind}" id="copy">
<h2 class="sc-display sc-display--md" data-sc-cue="0.0" id="h">${LONG}</h2>
<p class="sc-body" data-sc-cue="0.0" id="p">${PARA}</p>
<p data-sc-cue="0.0"><a class="scroll-craft__button" id="btn" href="#x" style="display:inline-block;padding:.75em 1.5em;border-radius:99px;background:#d8ff3e;color:#000">A reasonably long button label that must stay visible</a></p>
</div></div></section></div>
<script src="/scrollcraft.js"></script><script>ScrollCraft.mountAll();</script></body></html>`;

/** Every rectangle that holds visible text or a button, and the block itself. */
const measure = (p) => p.evaluate(() => {
  const vw = document.documentElement.clientWidth, out = { vw, rects: [], blockCentre: null, scrollW: document.documentElement.scrollWidth };
  const copy = document.getElementById("copy"); const b = copy.getBoundingClientRect();
  out.block = { left: b.left, right: b.right }; out.blockCentre = (b.left + b.right) / 2;
  for (const id of ["h", "p", "btn"]) {
    const r = document.createRange(); r.selectNodeContents(document.getElementById(id));
    for (const q of r.getClientRects()) if (q.width > 0.5) out.rects.push({ id, left: q.left, right: q.right });
  }
  const textAlign = getComputedStyle(document.getElementById("h")).textAlign;
  out.textAlign = textAlign;
  return out;
});

async function run(css, kind, width) {
  const srv = await serve({ "/index.html": PAGE(kind), "/scrollcraft.css": css, "/scrollcraft.js": ENGINE.scoped.js });
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage(); const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(srv.url + "/", { waitUntil: "load" }); await settle(p, 200);
  await scrollTo(p, 300); // cues at 0.0 are fully in by here
  const m = await measure(p);
  await ctx.close(); await srv.close();
  assert.deepEqual(errors, []);
  return m;
}
const clipped = (m) => m.rects.filter((r) => r.left < -0.5 || r.right > m.vw + 0.5);

for (const [kind, label] of ALIGNS) for (const w of WIDTHS) {
  test(`SC-S1: ${label} copy is not clipped at ${w}px`, { skip: SKIP }, async () => {
    const m = await run(ENGINE.scoped.css, kind, w);
    assert.ok(m.rects.length >= 5, "the fixture must produce text rectangles to measure");
    assert.deepEqual(clipped(m), [], `text leaves the ${w}px viewport (${label})`);
    assert.ok(m.block.left >= -0.5 && m.block.right <= m.vw + 0.5, `block ${JSON.stringify(m.block)} outside ${m.vw}`);
    if (kind === "center") {
      assert.ok(Math.abs(m.blockCentre - m.vw / 2) < 2, `centred block is centred (${m.blockCentre} vs ${m.vw / 2})`);
      assert.equal(m.textAlign, "center");
    }
  });
}

test("SC-S1: the test really detects the defect (mutation: the old stylesheet is clipped on mobile)", { skip: SKIP }, async () => {
  const fixed = "  .sc-copy--center { translate: 0 -50%; }";
  assert.ok(ENGINE.scoped.css.replace(/\s+/g, " ").includes(":where(.sc-root) .sc-copy--center { translate: 0 -50%; }"), "fix present in the shipped scoped CSS");
  const old = ENGINE.scoped.css.replace(/:where\(\.sc-root\) \.sc-copy--center \{ translate: 0 -50%; \}/, "");
  assert.notEqual(old, ENGINE.scoped.css, "mutation applied");
  const m = await run(old, "center", 390);
  assert.ok(clipped(m).length > 0, "old CSS must be reported as clipped; otherwise this test proves nothing");
  assert.equal(m.scrollW, m.vw, "and document overflow is zero, which is why overflow checks missed it");
});

test("SC-S1: desktop centre position is unchanged (translate -50% -50%, left 50%)", { skip: SKIP }, async () => {
  const srv = await serve({ "/index.html": PAGE("center"), "/scrollcraft.css": ENGINE.scoped.css, "/scrollcraft.js": ENGINE.scoped.js });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage();
  await p.goto(srv.url + "/", { waitUntil: "load" }); await settle(p, 200);
  const s = await p.evaluate(() => { const c = getComputedStyle(document.getElementById("copy")); return { left: c.left, translate: c.translate }; });
  await ctx.close(); await srv.close();
  assert.equal(s.left, "720px");
  assert.equal(s.translate, "-50% -50%", "desktop keeps both halves of the translate");
});
