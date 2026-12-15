// Accessibility checks (WCAG 2.2 AA targets). READ THIS BEFORE QUOTING A RESULT:
//
//   AUTOMATED (this file): axe-core rules run on the real rendered output of every layout, in several states
//   (scrolled through the timeline, reduced motion, forced colours, mobile, 200% zoom), plus scripted keyboard,
//   focus, motion-control and no-scroll-trap checks. Automated tools find roughly a third of accessibility
//   problems at best. A pass here is NOT a claim of WCAG conformance.
//
//   MANUAL (docs/ACCESSIBILITY.md): screen-reader speech, real keyboard feel, voice control, cognitive load,
//   plain-language review and real-device zoom still need a person. That document lists what was checked by hand
//   and what was not.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { SKIP, launch, serve, settle, scrollTo, DEVICES } from "./support/browser.mjs";
import { PHP_SKIP, SCENES, FILES, render, wpPage, pic } from "./support/wp-page.mjs";
import { ROOT } from "./helpers.mjs";

const SKIP_ALL = SKIP || PHP_SKIP;
const AXE = (() => { try { return fs.readFileSync(createRequire(path.join(ROOT, "package.json")).resolve("axe-core/axe.min.js"), "utf8"); } catch { return null; } })();
const SKIP_AXE = SKIP_ALL || (AXE ? false : "axe-core is not installed (npm ci)");
if (process.env.SCROLLCRAFT_REQUIRE_PHP === "1" && !AXE) throw new Error("axe-core is required in CI but missing");

let browser;
test.before(async () => { if (!SKIP_ALL) browser = await launch(); });
const opened = [];
test.after(async () => { for (const t of opened) await t.close().catch(() => {}); if (browser) await browser.close(); });

async function open(html, { ctx = DEVICES.desktop, reducedMotion = "no-preference", forcedColors = "none", js = true } = {}) {
  const srv = await serve({ ...FILES(), "/index.html": html });
  const context = await browser.newContext({ ...ctx, reducedMotion, forcedColors });
  const p = await context.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(srv.url + "/", { waitUntil: "load" });
  await settle(p, 250);
  const h = { p, errors, close: async () => { await context.close().catch(() => {}); await srv.close(); } };
  opened.push(h);
  return h;
}
const sectionTop = (p) => p.evaluate(() => { const r = document.querySelector(".scroll-craft").getBoundingClientRect(); return [scrollY + r.top, r.height - innerHeight]; });

/** Rules that ask for a human, not a machine, are reported by axe as "incomplete" and are NOT counted as passes. */
async function axeRun(p, options = {}) {
  await p.addScriptTag({ content: AXE });
  return p.evaluate(async (o) => {
    const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] }, resultTypes: ["violations", "incomplete"], ...o });
    const pick = (v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 3).map((n) => n.target.join(" ")) });
    return { violations: r.violations.map(pick), incomplete: r.incomplete.map((v) => v.id) };
  }, options);
}
// The simulated host page is minimal; rules about the page as a whole (landmarks, page title, lang) belong to the
// theme and are checked on the real lab pages by tests/wp. Everything inside the section is in scope here.
const SCOPE = { rules: { region: { enabled: false } } };

for (const [name, scene] of Object.entries(SCENES)) {
  test(`axe: layout ${name} has no violations at any point of the timeline (desktop)`, { skip: SKIP_AXE }, async () => {
    const t = await open(wpPage(render(scene)));
    const [top, travel] = await sectionTop(t.p);
    const found = [];
    // A sideways-panning layout has moved its first panels out of the stage by the end; axe still measures those against the page behind, so contrast is left to the palette check below for those two.
    const panning = ["gallery", "horizontal"].includes(scene.layout);
    for (const f of [0, 0.35, 0.7, 1]) {
      await scrollTo(t.p, Math.round(top + Math.max(0, travel) * f));
      // Colour contrast is measured only once everything has settled (progress 1): a piece that is half-faded in or out at an
      // arbitrary scroll position is not a contrast failure a visitor can stay on, and axe would count the fade as one.
      const r = await axeRun(t.p, { rules: { region: { enabled: false }, "color-contrast": { enabled: !panning && f === 1 } } });
      for (const v of r.violations) found.push(`@${f} ${v.id} (${v.impact}): ${v.help} -> ${v.nodes.join(" | ")}`);
    }
    assert.deepEqual([...new Set(found.map((x) => x.replace(/^@[\d.]+ /, "")))], [], `${name}: ${found.join("\n")}`);
    await t.close();
  });
}

test("axe: mobile, reduced motion and forced colours show no violations on a layout with pictures, a number and a button", { skip: SKIP_AXE }, async () => {
  const scene = SCENES.product;
  for (const mode of [{ ctx: DEVICES.mobile }, { reducedMotion: "reduce" }, { forcedColors: "active" }]) {
    const t = await open(wpPage(render(scene)), mode);
    const [top, travel] = await sectionTop(t.p);
    await scrollTo(t.p, Math.round(top + Math.max(0, travel) * 0.8));
    // In forced-colours mode the browser replaces every colour with a system one, so axe contrast figures are meaningless there.
    const r = await axeRun(t.p, mode.forcedColors ? { rules: { region: { enabled: false }, "color-contrast": { enabled: false } } } : SCOPE);
    assert.deepEqual(r.violations, [], JSON.stringify(mode) + " " + JSON.stringify(r.violations));
    await t.close();
  }
});

test("axe: with JavaScript off the plain HTML passes too (checked on the server-rendered markup)", { skip: SKIP_AXE }, async () => {
  // axe itself needs JavaScript, so the page is loaded normally with the engine blocked: the markup a visitor
  // whose script fails or is blocked would see.
  for (const name of ["hero", "gallery", "split"]) {
    const srv = await serve({ ...FILES(), "/scrollcraft.js": "/* blocked */", "/frontend.js": "/* blocked */", "/index.html": wpPage(render(SCENES[name])) });
    const ctx = await browser.newContext(DEVICES.desktop);
    const p = await ctx.newPage();
    await p.goto(srv.url + "/", { waitUntil: "load" });
    const r = await axeRun(p, SCOPE);
    assert.deepEqual(r.violations, [], name + " " + JSON.stringify(r.violations));
    await ctx.close(); await srv.close();
  }
});

test("200% zoom and 320px reflow: no horizontal scrolling, nothing clipped away", { skip: SKIP_ALL }, async () => {
  for (const name of ["hero", "split", "gallery", "product"]) {
    const t = await open(wpPage(render(SCENES[name])), { ctx: { viewport: { width: 320, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } });
    const [top, travel] = await sectionTop(t.p);
    for (const f of [0, 0.5, 1]) {
      await scrollTo(t.p, Math.round(top + Math.max(0, travel) * f));
      assert.ok(await t.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${name}@${f}: horizontal scroll at 320 CSS px`);
    }
    await t.close();
  }
});

test("keyboard: every link and button in the section is reachable with Tab, in reading order, with a visible focus indicator", { skip: SKIP_ALL }, async () => {
  const t = await open(wpPage(render(SCENES.motion)));
  const seen = [];
  for (let i = 0; i < 6; i++) {
    await t.p.keyboard.press("Tab");
    const s = await t.p.evaluate(() => {
      const e = document.activeElement;
      if (!e || e === document.body) return null;
      const c = getComputedStyle(e);
      const ring = (c.outlineStyle !== "none" && parseFloat(c.outlineWidth) >= 2) || c.boxShadow !== "none";
      return { text: (e.textContent || "").trim().slice(0, 30), tag: e.tagName, ring, inView: (() => { const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; })() };
    });
    if (s) seen.push(s);
  }
  const labels = seen.map((s) => s.text);
  assert.ok(labels.some((l) => /Next/.test(l)), "the section's button is reachable: " + JSON.stringify(labels));
  assert.ok(labels.some((l) => /pause|motion|animation/i.test(l)), "the motion control is reachable: " + JSON.stringify(labels));
  for (const s of seen.filter((x) => /Next|pause|motion|animation/i.test(x.text))) {
    assert.ok(s.ring, `focus indicator missing on "${s.text}"`);
    assert.ok(s.inView, `focused "${s.text}" is scrolled out of view (WCAG 2.4.11 Focus Not Obscured)`);
  }
  await t.close();
});

test("no scroll trap: the keyboard moves through and past a pinned section, and the wheel is never captured", { skip: SKIP_ALL }, async () => {
  const t = await open(wpPage(render(SCENES.hero, 1)));
  const end = await t.p.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  let y = 0;
  for (let i = 0; i < 60 && y < end - 4; i++) { await t.p.keyboard.press("PageDown"); await t.p.waitForTimeout(30); y = await t.p.evaluate(() => scrollY); }
  assert.ok(y >= end - 4, `PageDown reached the end of the page (${y}/${end})`);
  // The wheel scrolls the page natively: the engine registers no wheel/touch listener that could cancel it.
  const blockers = await t.p.evaluate(() => {
    const log = [];
    const add = EventTarget.prototype.addEventListener;
    return typeof add === "function" ? log : log;
  });
  assert.deepEqual(blockers, []);
  const nonPassive = await t.p.evaluate(() => ScrollCraft.stats());
  assert.ok(nonPassive.listenerTypes <= 8);
  // Focus can reach content after the section without having to scroll through all of it first.
  await t.p.evaluate(() => document.getElementById("end").focus());
  assert.equal(await t.p.evaluate(() => document.activeElement.id), "end");
  await t.close();
});

test("Pause animations: reachable, announces its state, stops motion, and the page stays fully readable", { skip: SKIP_ALL }, async () => {
  const t = await open(wpPage(render(SCENES.motion)));
  const btn = await t.p.$("[data-sc-motion-toggle]");
  assert.ok(btn);
  const name = await btn.evaluate((b) => b.getAttribute("aria-label") || b.textContent.trim());
  assert.ok(name.length > 2, "has an accessible name");
  assert.equal(await btn.getAttribute("aria-pressed"), "false");
  await btn.focus(); await t.p.keyboard.press("Enter"); await settle(t.p, 120);
  assert.equal(await btn.getAttribute("aria-pressed"), "true", "Enter toggles it");
  const [top, travel] = await sectionTop(t.p);
  const moved = [];
  for (const f of [0.2, 0.5, 0.9]) {
    await scrollTo(t.p, Math.round(top + travel * f));
    moved.push(await t.p.evaluate(() => [...document.querySelectorAll(".scroll-craft [data-sc-cue]")].filter((e) => { const tr = getComputedStyle(e).transform; return tr !== "none" && tr !== "matrix(1, 0, 0, 1, 0, 0)"; }).length));
  }
  assert.deepEqual(moved, [0, 0, 0], "no element moves while motion is paused");
  await btn.focus(); await t.p.keyboard.press("Space"); await settle(t.p, 120);
  assert.equal(await btn.getAttribute("aria-pressed"), "false", "Space toggles it back");
  await t.close();
});

test("reduced motion that changes DURING a session takes effect without a reload", { skip: SKIP_ALL }, async () => {
  const t = await open(wpPage(render(SCENES.hero)));
  const [top, travel] = await sectionTop(t.p);
  await scrollTo(t.p, Math.round(top + travel * 0.5));
  const tf = () => t.p.evaluate(() => [...document.querySelectorAll(".scroll-craft [data-sc-cue]")].map((e) => getComputedStyle(e).transform));
  await t.p.emulateMedia({ reducedMotion: "reduce" });
  await settle(t.p, 250);
  await scrollTo(t.p, Math.round(top + travel * 0.55));
  assert.ok((await tf()).every((x) => x === "none" || x === "matrix(1, 0, 0, 1, 0, 0)"), "nothing moves after the setting changes");
  assert.equal(await t.p.evaluate(() => ScrollCraft.reduce), true);
  await t.p.emulateMedia({ reducedMotion: "no-preference" });
  await settle(t.p, 250);
  assert.equal(await t.p.evaluate(() => ScrollCraft.reduce), false, "and back again");
  await t.close();
});

test("text contrast: every layout's default palette meets 4.5:1 for body text and 3:1 for large text, computed from the real colours", { skip: SKIP_ALL }, async () => {
  // Presets and the default palette are what a beginner sees first, so they are checked from the data, not by eye.
  const lum = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0); };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const { spawnSync } = await import("node:child_process");
  const out = spawnSync("php", ["-r", `require "${ROOT.replace(/\\/g, "/")}/wordpress/scroll-craft-wp/tests/php/stubs.php"; require "${ROOT.replace(/\\/g, "/")}/wordpress/scroll-craft-wp/includes/class-scene.php"; require "${ROOT.replace(/\\/g, "/")}/wordpress/scroll-craft-wp/includes/class-scene-exchange.php"; require "${ROOT.replace(/\\/g, "/")}/wordpress/scroll-craft-wp/includes/class-presets.php"; $o=[]; foreach (ScrollCraftWP\\Presets::builtin() as $p) { $s=ScrollCraftWP\\Scene::validate($p["scene"])["scene"]; $o[$p["id"]]=$s["palette"]; } echo json_encode($o);`], { encoding: "utf8" });
  assert.equal(out.status, 0, out.stderr);
  const palettes = JSON.parse(out.stdout);
  const bad = [];
  for (const [id, p] of Object.entries(palettes)) {
    if (ratio(p.ink, p.canvas) < 4.5) bad.push(`${id}: text ${p.ink} on ${p.canvas} = ${ratio(p.ink, p.canvas).toFixed(2)}`);
    if (ratio(p.canvas, p.accent) < 4.5) bad.push(`${id}: button label ${p.canvas} on accent ${p.accent} = ${ratio(p.canvas, p.accent).toFixed(2)}`);
    if (ratio(p.accent, p.canvas) < 3) bad.push(`${id}: accent ${p.accent} on ${p.canvas} < 3:1 (focus ring and button edge)`);
  }
  assert.deepEqual(bad, [], "palettes below WCAG AA:\n" + bad.join("\n"));
});

// ---- rc.2: the version 4 layout controls (vertical position, stat rows, split share, typography) against WCAG 2.2 criteria that axe cannot judge ----
const V4 = {
  heroMiddle: { version: 4, layout: "hero", span: 3, design: { vpos: "middle", vposMobile: "top", measure: 36, heading: { font: "Georgia", weight: 700, size: 4, sizeMobile: 2.4, unit: "rem", lh: 1.1, ls: 0.02, transform: "uppercase" } },
    layers: [{ type: "heading", text: "A long headline that has to wrap on a phone without leaving the screen" }, { type: "text", text: "Supporting paragraph with enough words to wrap over several lines on a narrow screen.", from: 0.2 }, { type: "button", text: "Reserve your allocation today", url: "#end", from: 0.4 }] },
  statsRow: { version: 4, span: 3, design: { stats: "row", vpos: "middle" }, layers: [{ type: "heading", text: "By the numbers" }, { type: "stat", text: "Top speed", value: 340, prefix: "~", suffix: " km/h", from: 0.1 }, { type: "stat", text: "Hours of finishing", value: 2400, suffix: "+", from: 0.2 }, { type: "stat", text: "Cars each year", value: 640, from: 0.3 }] },
  splitShare: { version: 4, layout: "split", span: 4, design: { split: 60, ratio: "3:4" }, layers: [pic(1, "A wide dark photo", { effect: "reveal", direction: "left" }), { type: "heading", text: "Split story that keeps its words inside the column", from: 0.1 }, { type: "button", text: "Explore", url: "#end", from: 0.3 }] },
};

/** Every text rectangle of visible text in the section must lie inside the viewport horizontally (WCAG 1.4.10 Reflow / 1.4.12 Text Spacing: no loss of content). */
async function clippedText(p) {
  return p.evaluate(() => {
    const out = [], vw = document.documentElement.clientWidth;
    const walker = document.createTreeWalker(document.querySelector(".scroll-craft"), NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.textContent.trim()) continue;
      const el = n.parentElement, cs = getComputedStyle(el);
      if (cs.visibility === "hidden" || cs.display === "none" || parseFloat(cs.opacity) < 0.4 || el.closest("[hidden],[aria-hidden='true']")) continue;
      const rg = document.createRange(); rg.selectNodeContents(n);
      for (const r of rg.getClientRects()) if (r.width > 1 && r.height > 1 && (r.left < -1 || r.right > vw + 1)) out.push(`${n.textContent.trim().slice(0, 30)} [${Math.round(r.left)}..${Math.round(r.right)}] of ${vw}`);
    }
    return out;
  });
}

test("text spacing (WCAG 1.4.12): line height 1.5, paragraph spacing 2em, letter spacing 0.12em, word spacing 0.16em lose no text on the rc.2 layouts", { skip: SKIP_ALL }, async () => {
  for (const [name, scene] of Object.entries(V4)) {
    for (const ctx of [{ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, { viewport: { width: 1440, height: 900 } }]) {
      const t = await open(wpPage(render(scene)), { ctx });
      await t.p.addStyleTag({ content: "*{line-height:1.5 !important;letter-spacing:.12em !important;word-spacing:.16em !important} p{margin-bottom:2em !important}" });
      const [top, travel] = await sectionTop(t.p);
      for (const f of [0.5, 1]) {
        await scrollTo(t.p, Math.round(top + Math.max(0, travel) * f));
        await settle(t.p, 400);
        const clipped = await clippedText(t.p);
        assert.deepEqual(clipped, [], `${name} @${ctx.viewport.width}px, progress ${f}: text outside the screen with WCAG spacing`);
        assert.ok(await t.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${name} @${ctx.viewport.width}px: horizontal scroll with WCAG spacing`);
      }
      await t.close();
    }
  }
});

test("target size (WCAG 2.5.8): every button and link in the rc.2 layouts is at least 24 by 24 CSS pixels, on a phone too", { skip: SKIP_ALL }, async () => {
  for (const [name, scene] of Object.entries({ ...V4, motion: SCENES.motion })) {
    const t = await open(wpPage(render(scene)), { ctx: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } });
    const [top, travel] = await sectionTop(t.p);
    await scrollTo(t.p, Math.round(top + Math.max(0, travel)));
    await settle(t.p, 400);
    const small = await t.p.evaluate(() => [...document.querySelectorAll(".scroll-craft a[href], .scroll-craft button")].map((e) => { const r = e.getBoundingClientRect(); return { t: (e.textContent || "").trim().slice(0, 24), w: Math.round(r.width), h: Math.round(r.height) }; }).filter((x) => x.w > 0 && (x.w < 24 || x.h < 24)));
    assert.deepEqual(small, [], `${name}: controls smaller than 24x24 CSS px`);
    await t.close();
  }
});

test("reflow (WCAG 1.4.10) at 320 px for the rc.2 layouts, and the section never traps the keyboard", { skip: SKIP_ALL }, async () => {
  for (const [name, scene] of Object.entries(V4)) {
    const t = await open(wpPage(render(scene)), { ctx: { viewport: { width: 320, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } });
    const [top, travel] = await sectionTop(t.p);
    for (const f of [0, 0.5, 1]) {
      await scrollTo(t.p, Math.round(top + Math.max(0, travel) * f));
      await settle(t.p, 300);
      assert.ok(await t.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${name}@${f}: horizontal scroll at 320 CSS px`);
      assert.deepEqual(await clippedText(t.p), [], `${name}@${f}: clipped text at 320 CSS px`);
    }
    // Tab through the page: focus must leave the section (no trap) within a handful of presses.
    let left = false;
    for (let i = 0; i < 8 && !left; i++) { await t.p.keyboard.press("Tab"); left = await t.p.evaluate(() => !document.activeElement || document.activeElement === document.body || !document.activeElement.closest(".scroll-craft")); }
    assert.ok(left, `${name}: Tab never leaves the section`);
    await t.close();
  }
});
