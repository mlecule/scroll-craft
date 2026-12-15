// Canonical engine: drift, scoped-CSS containment, classic compatibility (static checks).
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ROOT, SKILL, read } from "./helpers.mjs";
import { check, expectedOutputs } from "../packages/engine/engine.mjs";
import { scopeCss, auditScopedCss, rewriteSelector, selectorEscapes } from "../packages/engine/scope-css.mjs";

const sha = (s) => crypto.createHash("sha256").update(s.replace(/\r\n/g, "\n")).digest("hex");

test("generated engine copies match the canonical source (no drift)", () => {
  assert.deepEqual(check(), []);
});

test("classic CSS equals upstream 0.3.1 except for the one documented SC-S1 fix (centred copy at <=860px)", () => {
  const css = read(SKILL, "engine", "scrollcraft.css").replace(/\r\n/g, "\n");
  const FIX = /  \/\* SC-S1:[\s\S]*?\*\/\n  \.sc-copy--center \{ translate: 0 -50%; \}\n/;
  assert.match(css, FIX, "the SC-S1 fix is present");
  const without = css.replace(FIX, "");
  assert.equal(sha(without), "e19eb3aa73b0944626ca56e6e427c76f44753481e04d60f4bac20e8cf1d7758a", "everything else is still byte-identical to upstream");
  assert.equal(without, read(ROOT, "tests", "fixtures", "engine-0.3.1", "scrollcraft.css").replace(/\r\n/g, "\n"));
});

test("both editions ship the same JS file", () => {
  const a = read(SKILL, "engine", "scrollcraft.js");
  const b = read(ROOT, "wordpress", "scroll-craft-wp", "assets", "engine", "scrollcraft.js");
  assert.equal(sha(a), sha(b));
});

test("drift check actually detects drift", () => {
  const f = path.join(SKILL, "engine", "scrollcraft.js");
  const orig = fs.readFileSync(f);
  // Other test files read this generated copy at the same time; on Windows a read in flight makes a write fail with EBUSY.
  const retry = (fn) => { for (let i = 0; ; i++) { try { return fn(); } catch (e) { if (i >= 40 || !/EBUSY|EPERM/.test(String(e.code))) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50); } } };
  try {
    retry(() => fs.appendFileSync(f, "\n// tampered\n"));
    const p = check();
    assert.equal(p.length, 1);
    assert.match(p[0], /drifted: .*scrollcraft\.js/);
  } finally { retry(() => fs.writeFileSync(f, orig)); }
  assert.deepEqual(check(), []);
});

test("scoped CSS passes the containment audit and mentions no html/body/:root", () => {
  const css = expectedOutputs()["wordpress/scroll-craft-wp/assets/engine/scrollcraft.scoped.css"];
  assert.deepEqual(auditScopedCss(css), []);
  assert.ok(!/(^|[\s,{}])(html|body|:root)\s*[{,]/m.test(css.replace(/\/\*[\s\S]*?\*\//g, "")));
});

test("scoped CSS keeps every classic style rule except the three html{} rules", () => {
  const classic = read(ROOT, "packages", "engine", "src", "scrollcraft.css");
  const strip = (x) => x.replace(/\/\*[\s\S]*?\*\//g, "");
  const styleRules = (x) => [...strip(x).matchAll(/([^{}]+)\{/g)].filter((m) => !m[1].trim().startsWith("@")).length;
  const htmlOnly = [...strip(classic).matchAll(/([^{}]+)\{/g)].filter((m) => m[1].trim() === "html").length;
  assert.equal(htmlOnly, 3);
  // + 2 rules the scoper adds: .sc-root { position; isolation } and the contained grain.
  assert.equal(styleRules(scopeCss(classic)), styleRules(classic) - htmlOnly + 2);
});

test("selector rewriting", () => {
  assert.deepEqual(rewriteSelector(":root"), [".sc-root"]);
  assert.deepEqual(rewriteSelector("body"), [".sc-root"]);
  assert.deepEqual(rewriteSelector("html"), []);
  assert.deepEqual(rewriteSelector(".sc-ready [data-sc-cue]"), [":where(.sc-root.sc-ready) [data-sc-cue]"]);
  assert.deepEqual(rewriteSelector("[data-sc-cue]"), [":where(.sc-root.sc-ready) [data-sc-cue]"], "hiding rules are gated on .sc-ready");
  assert.deepEqual(rewriteSelector("[data-sc-parallax]"), [":where(.sc-root) [data-sc-parallax]"]);
  assert.deepEqual(rewriteSelector("*"), [":where(.sc-root, .sc-root *)"]);
  assert.throws(() => rewriteSelector("html.foo"), /explicit handling/);
  assert.throws(() => rewriteSelector("div body"), /explicit handling/);
});

test("scoper refuses at-rules it does not understand", () => {
  assert.throws(() => scopeCss("@keyframes x { from { opacity: 0 } }"), /unsupported at-rule/);
  assert.throws(() => scopeCss("@font-face { font-family: x }"), /unsupported at-rule/);
  assert.throws(() => scopeCss("@import url(x.css);"), /unsupported statement/);
});

test("audit catches uncontained rules", () => {
  assert.ok(auditScopedCss("h1 { color: red }").length > 0);
  assert.ok(auditScopedCss(":where(.sc-root) body { color: red }").length > 0);
  assert.deepEqual(auditScopedCss("@media (min-width: 1px) { :where(.sc-root) h1 { color: red } }"), []);
});

test("scoped CSS hides content only behind .sc-ready (progressive enhancement)", () => {
  const css = expectedOutputs()["wordpress/scroll-craft-wp/assets/engine/scrollcraft.scoped.css"];
  const strip = css.replace(/\/\*[\s\S]*?\*\//g, "");
  // Every rule that sets opacity:0 on cue / in / stagger content must be gated.
  for (const m of strip.matchAll(/([^{}]+)\{([^{}]*opacity:\s*0\s*[;}][^{}]*)\}/g)) {
    const sel = m[1].trim();
    if (/\[data-sc-(cue|in|stagger)\]|\[data-sc-stagger\] > \*/.test(sel)) {
      for (const one of sel.split(",")) assert.match(one.trim(), /^:where\(\.sc-root\.sc-ready\)/, `ungated hiding rule: ${one.trim()}`);
    }
  }
  assert.match(css, /overflow-x: clip/);
  // Inner masks (.sc-split word clipping, a horizontal scroller) legitimately use overflow:hidden.
  // What must never happen is the root, a stage or an act becoming a scroll container.
  const bad = [...css.matchAll(/([^{}]+)\{([^{}]*overflow(?:-x|-y)?:\s*hidden[^{}]*)\}/g)]
    .map((m) => m[1].trim()).filter((sel) => /(^|[\s,])(\.sc-root|\[data-sc-act[^\]]*\]|\.sc-stage|\.sc-act)\s*$/m.test(sel));
  assert.deepEqual(bad, [], "overflow:hidden on root/act/stage breaks position:sticky");
});

test("the CLASSIC stylesheet is untouched by gating (cues are still hidden unconditionally)", () => {
  assert.match(read(SKILL, "engine", "scrollcraft.css"), /^\[data-sc-cue\] \{ opacity: 0;/m);
});

test("audit: a selector starting with .sc-root can still escape it", () => {
  const escapes = [
    ".sc-root + p", ".sc-root ~ .x", ".sc-root+p", ".sc-root~p",
    ":where(.sc-root) + p", ":where(.sc-root) ~ p", ":where(.sc-root.sc-ready) + p",
    ":where(.sc-root, .sc-root *) + p", ":where(.sc-root, .sc-root *) ~ p",
    ":is(.sc-root, body) p", ":not(.x) p", "body .sc-root", "html .sc-root p", "p",
    ":where(.sc-root) :is(a, b + c)", ":where(.sc-root) :not(a ~ b)",
    ":where(.sc-root) html", ":where(.sc-root) :root",
  ];
  for (const sel of escapes) assert.ok(selectorEscapes(sel), `should be flagged: ${sel}`);
  const contained = [".sc-root", ".sc-root > a", ".sc-root.sc-ready", ":where(.sc-root) p", ":where(.sc-root) a + b", ":where(.sc-root) a ~ b",
    ":where(.sc-root, .sc-root *)::before", ":where(.sc-root.sc-ready) [data-sc-cue]", ":where(.sc-root) :is(a, b)"];
  for (const sel of contained) assert.equal(selectorEscapes(sel), null, `should be contained: ${sel}`);
  assert.ok(auditScopedCss(".sc-root + p { color: red }").length > 0);
  assert.ok(auditScopedCss("@media (min-width: 1px) { :where(.sc-root) ~ p { color: red } }").length > 0);
});
