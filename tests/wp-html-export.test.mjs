// The standalone HTML export, run in a real browser with no WordPress: produced by the REAL exporter (PHP CLI) from
// the REAL shipped renderer, engine and CSS. Proves it opens by itself, animates on scroll, reads its media from the
// relative media/ folder, needs no network, and reports (never hides) what it could not carry over.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { SKIP, launch, serve, settle, scrollTo, DEVICES } from "./support/browser.mjs";
import { ROOT } from "./helpers.mjs";

const PLUGIN = path.join(ROOT, "wordpress", "scroll-craft-wp");
const MEDIA = path.join(ROOT, "tests", "fixtures", "media");
const php = spawnSync("php", ["-v"]);
const SKIP_ALL = SKIP || (php.status === 0 ? false : "php CLI not installed");
if (process.env.SCROLLCRAFT_REQUIRE_PHP === "1" && php.status !== 0) throw new Error("php is required in CI but missing");

function build(scene) {
  const r = spawnSync("php", [path.join(PLUGIN, "tests", "php", "export-fixture.php")], { input: JSON.stringify(scene), encoding: "utf8", maxBuffer: 1 << 26 });
  assert.equal(r.status, 0, "export failed: " + r.stderr);
  return JSON.parse(r.stdout);
}
const SCENE = {
  version: 2, title: "Export", span: 3, background: { type: "image", image: 1, overlay: 0.4 },
  layers: [{ type: "heading", text: "Exported heading", name: "Head" }, { type: "text", text: "Exported body", from: 0.4 },
    { type: "text", text: "Not for the page", hidden: true }],
};

test("HTML export: a complete, self-contained page that animates with no WordPress and no network", { skip: SKIP_ALL }, async () => {
  const out = build(SCENE);
  assert.match(out.html, /^<!DOCTYPE html>/);
  assert.ok(!/<script[^>]+\ssrc=/i.test(out.html), "no external script");
  assert.ok(!/<link[^>]+rel=["']stylesheet/i.test(out.html), "no external stylesheet");
  assert.ok(!/(src|href)=["']https?:/i.test(out.html), "no remote resources");
  assert.ok(out.notes.some((n) => /hidden/i.test(n)), "the hidden piece is reported, not silently dropped: " + out.notes.join(" | "));
  assert.ok(!out.html.includes("Not for the page"), "hidden text is not in the page");
  assert.deepEqual(out.media.map((m) => m.filename), ["background.jpg"], "the media list names what to put next to the page");
  const site = await serve({ "/favicon.ico": "", "/index.html": out.html, "/media/background.jpg": fs.readFileSync(path.join(MEDIA, "background.jpg")) });
  const b = await launch();
  try {
    const page = await (await b.newContext({ viewport: DEVICES.desktop.viewport })).newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    const external = [];
    page.on("request", (r) => { const u = new URL(r.url()); if (u.origin !== site.url && !/^(data|blob):/.test(r.url())) external.push(r.url()); });
    await page.goto(site.url + "/index.html");
    await settle(page, 600);
    assert.equal(await page.locator(".sc-root.sc-ready").count(), 1, "the engine mounted on the exported page");
    const h = await page.evaluate(() => document.querySelector("h1,h2")?.textContent.trim());
    assert.equal(h, "Exported heading");
    const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    assert.ok(total > DEVICES.desktop.viewport.height, "a pinned stage makes the page scroll (" + total + "px)");
    await scrollTo(page, Math.round(total * 0.3));
    await settle(page, 400);
    const op1 = await page.evaluate(() => [...document.querySelectorAll("[data-sc-cue]")].map((e) => +getComputedStyle(e).opacity));
    await scrollTo(page, Math.round(total * 0.8));
    await settle(page, 400);
    const op2 = await page.evaluate(() => [...document.querySelectorAll("[data-sc-cue]")].map((e) => +getComputedStyle(e).opacity));
    assert.notDeepEqual(op1, op2, `the pieces animate with scroll (${op1} -> ${op2})`);
    const bg = await page.evaluate(() => { const i = document.querySelector("img[src*='background.jpg'], [style*='background.jpg']"); return i ? (i.naturalWidth ?? 1) : -1; });
    assert.ok(bg > 0, "the background image loaded from the relative media/ folder");
    assert.deepEqual(external, [], "no request left the page's own origin");
    assert.deepEqual(errors, [], "no console errors");
  } finally { await b.close(); await site.close(); }
});

test("HTML export: reduced motion shows everything readable, and a missing media file does not break the page", { skip: SKIP_ALL }, async () => {
  const out = build(SCENE);
  const site = await serve({ "/index.html": out.html }); // media/background.jpg deliberately absent
  const b = await launch();
  try {
    const ctx = await b.newContext({ viewport: DEVICES.desktop.viewport, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(site.url + "/index.html");
    await settle(page, 600);
    const text = await page.evaluate(() => document.body.innerText);
    assert.match(text, /Exported heading/);
    assert.match(text, /Exported body/);
    assert.deepEqual(errors, [], "no script errors even though the image is missing");
  } finally { await b.close(); await site.close(); }
});

test("HTML export: every note is honest about video and unsupported things", { skip: SKIP_ALL }, async () => {
  const out = build({ version: 2, span: 3, background: { type: "video", video: 3, poster: 2 }, layers: [{ type: "heading", text: "V", name: "n" }] });
  assert.ok(out.notes.some((n) => /file:/i.test(n) || /server/i.test(n)), "video over file:// is explained: " + out.notes.join(" | "));
  assert.deepEqual(out.media.map((m) => m.filename).sort(), ["poster.jpg", "scrub-fixture.mp4"]);
  const missing = build({ version: 2, span: 3, background: { type: "image", image: 999 }, layers: [{ type: "heading", text: "M" }] });
  assert.ok(missing.notes.some((n) => /missing|not found|could not/i.test(n)), "a missing image is reported: " + missing.notes.join(" | "));
});

// rc.2 (RepWard reuse): the exported standalone page must look like the WordPress page, including the version 4 design.
test("HTML export: a version 4 design (vertical position, typography, stats row, scale) renders identically in the standalone page, not clipped on a phone", { skip: SKIP_ALL }, async () => {
  const scene = { version: 4, span: 3, align: "center", background: { type: "image", image: 1, overlay: 0.4 },
    design: { vpos: "middle", scale: 0.9, stats: "row", heading: { font: "Georgia", weight: 800, size: 4, sizeMobile: 2.2, unit: "rem", transform: "uppercase" } },
    layers: [{ type: "heading", text: "Standalone headline that wraps", from: 0 }, { type: "stat", text: "Meals", value: 4800, prefix: "$", suffix: "+", from: 0 }, { type: "stat", text: "Homes", value: 12, from: 0 }, { type: "button", text: "Join the mission today", url: "#end", from: 0 }] };
  const out = build(scene);
  assert.ok(!/(src|href)=["']https?:/i.test(out.html) && !/@import|@font-face|fonts\.googleapis/i.test(out.html), "no font or resource is fetched or embedded");
  const site = await serve({ "/favicon.ico": "", "/index.html": out.html, "/media/background.jpg": fs.readFileSync(path.join(MEDIA, "background.jpg")) });
  const b = await launch();
  try {
    for (const [w, h] of [[1440, 900], [390, 844]]) {
      const ctx = await b.newContext({ viewport: { width: w, height: h } }); const page = await ctx.newPage(); const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(site.url + "/index.html"); await settle(page, 500);
      const top = await page.evaluate(() => scrollY + document.querySelector(".scroll-craft").getBoundingClientRect().top);
      await scrollTo(page, top + Math.round(h * 0.6));
      const m = await page.evaluate(() => {
        const q = (s) => document.querySelector(s); const c = q(".sc-copy").getBoundingClientRect(); const hs = getComputedStyle(q("h2,h1"));
        const rs = []; for (const e of document.querySelectorAll(".scroll-craft h2,.scroll-craft p,.scroll-craft a")) { const r = document.createRange(); r.selectNodeContents(e); for (const k of r.getClientRects()) if (k.width > 0.5) rs.push([k.left, k.right]); }
        const st = [...document.querySelectorAll(".scroll-craft__stat")].map((e) => e.getBoundingClientRect().top);
        return { mid: (c.top + c.bottom) / 2, fam: hs.fontFamily, wt: hs.fontWeight, tt: hs.textTransform, fs: parseFloat(hs.fontSize), rs, st, num: q(".scroll-craft__stat-number").textContent };
      });
      assert.ok(Math.abs(m.mid - h / 2) < h * 0.05, `${w}: vertically centred (${m.mid})`);
      assert.match(m.fam, /Georgia/); assert.equal(m.wt, "800"); assert.equal(m.tt, "uppercase");
      assert.ok(Math.abs(m.fs - (w === 390 ? 2.2 : 4) * 16 * 0.9) < 0.05, `${w}: font size ${m.fs}`);
      assert.deepEqual(m.rs.filter(([l, r]) => l < -0.5 || r > w + 0.5), [], `${w}: nothing clipped`);
      assert.equal(m.num, "$4,800+");
      if (w === 1440) assert.ok(Math.abs(m.st[0] - m.st[1]) < 3, "the two numbers share a row");
      assert.deepEqual(errors, []); await ctx.close();
    }
  } finally { await b.close(); await site.close(); }
});
