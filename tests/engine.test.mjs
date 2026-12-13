// Canonical engine: drift, scoped-CSS containment, classic compatibility (static checks).
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ROOT, SKILL, read } from "./helpers.mjs";
import { check, expectedOutputs } from "../packages/engine/engine.mjs";
import { scopeCss, auditScopedCss, rewriteSelector } from "../packages/engine/scope-css.mjs";

const sha = (s) => crypto.createHash("sha256").update(s.replace(/\r\n/g, "\n")).digest("hex");

test("generated engine copies match the canonical source (no drift)", () => {
  assert.deepEqual(check(), []);
});

test("classic CSS is byte-identical to upstream 0.3.1", () => {
  const css = read(SKILL, "engine", "scrollcraft.css");
  assert.equal(sha(css), "e19eb3aa73b0944626ca56e6e427c76f44753481e04d60f4bac20e8cf1d7758a");
  assert.equal(css.replace(/\r\n/g, "\n"), read(ROOT, "tests", "fixtures", "engine-0.3.1", "scrollcraft.css").replace(/\r\n/g, "\n"));
});

test("both editions ship the same JS file", () => {
  const a = read(SKILL, "engine", "scrollcraft.js");
  const b = read(ROOT, "wordpress", "scroll-craft-wp", "assets", "engine", "scrollcraft.js");
  assert.equal(sha(a), sha(b));
});

test("drift check actually detects drift", () => {
  const f = path.join(SKILL, "engine", "scrollcraft.js");
  const orig = fs.readFileSync(f);
  try {
    fs.appendFileSync(f, "\n// tampered\n");
    const p = check();
    assert.equal(p.length, 1);
    assert.match(p[0], /drifted: .*scrollcraft\.js/);
  } finally { fs.writeFileSync(f, orig); }
  assert.deepEqual(check(), []);
});

test("scoped CSS passes the containment audit and mentions no html/body/:root", () => {
  const css = expectedOutputs()["wordpress/scroll-craft-wp/assets/engine/scrollcraft.scoped.css"];
  assert.deepEqual(auditScopedCss(css), []);
  assert.ok(!/(^|[\s,{}])(html|body|:root)\s*[{,]/m.test(css.replace(/\/\*[\s\S]*?\*\//g, "")));
});

test("scoped CSS keeps the classic rule count (nothing dropped but html rules)", () => {
  const classic = read(ROOT, "packages", "engine", "src", "scrollcraft.css");
  const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "");
  const count = (s) => (strip(s).match(/\{/g) || []).length;
  const scoped = scopeCss(classic);
  const htmlRules = (strip(classic).match(/(^|\})\s*html\s*\{/g) || []).length;
  // +1 for .sc-root extras, +1 grain, +1 @media, +3 inside it, +1 for ::selection split into one rule (same block)
  assert.ok(count(scoped) >= count(classic) - htmlRules, `scoped has fewer rules than expected (${count(scoped)} vs ${count(classic)})`);
});

test("selector rewriting", () => {
  assert.deepEqual(rewriteSelector(":root"), [".sc-root"]);
  assert.deepEqual(rewriteSelector("body"), [".sc-root"]);
  assert.deepEqual(rewriteSelector("html"), []);
  assert.deepEqual(rewriteSelector(".sc-ready [data-sc-cue]"), [":where(.sc-root.sc-ready) [data-sc-cue]"]);
  assert.deepEqual(rewriteSelector("[data-sc-cue]"), [":where(.sc-root) [data-sc-cue]"]);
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

test("scoped CSS contains the no-JS fallback", () => {
  const css = expectedOutputs()["wordpress/scroll-craft-wp/assets/engine/scrollcraft.scoped.css"];
  assert.match(css, /@media \(scripting: none\)/);
  assert.match(css, /overflow-x: clip/);
  // Inner masks (.sc-split word clipping, a horizontal scroller) legitimately use overflow:hidden.
  // What must never happen is the root, a stage or an act becoming a scroll container.
  const bad = [...css.matchAll(/([^{}]+)\{([^{}]*overflow(?:-x|-y)?:\s*hidden[^{}]*)\}/g)]
    .map((m) => m[1].trim()).filter((sel) => /(^|[\s,])(\.sc-root|\[data-sc-act[^\]]*\]|\.sc-stage|\.sc-act)\s*$/m.test(sel));
  assert.deepEqual(bad, [], "overflow:hidden on root/act/stage breaks position:sticky");
});
