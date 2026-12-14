import test from "node:test";
import assert from "node:assert/strict";
import { record, unexplained, coreCause } from "./support/error-compare.mjs";
const el = (msg, file = "editor.js") => record("pageerror", msg, `Error: ${msg}\n    at f (http://x/wp-content/plugins/elementor/assets/js/${file}?ver=1:10:5)\n    at g (http://x/wp-content/plugins/elementor/assets/js/${file}?ver=1:20:1)`);
const sc = (msg) => record("pageerror", msg, `Error: ${msg}\n    at h (http://x/wp-content/plugins/scroll-craft-wp/assets/elementor.js?ver=0.3.0:5:9)`);
test("an identical baseline error is excused", () => assert.equal(unexplained([el("Cannot read x")], [el("Cannot read x")]).length, 0));
test("a similar but different message is NOT excused", () => assert.equal(unexplained([el("Cannot read x of undefined")], [el("Cannot read x")]).length, 1));
test("the same message from a different script is NOT excused", () => assert.equal(unexplained([el("boom", "other.js")], [el("boom")]).length, 1));
test("an error from Scroll Craft is never excused, even with the baseline's exact text", () => assert.equal(unexplained([sc("Cannot read x")], [el("Cannot read x")]).length, 1));
test("a baseline error excuses only one occurrence", () => assert.equal(unexplained([el("a"), el("a"), el("a")], [el("a")]).length, 2));
test("a Scroll Craft error that mimics a baseline message in its text is still reported", () => assert.equal(unexplained([record("console", "Cannot read x", "x\nhttp://x/wp-content/plugins/scroll-craft-wp/assets/timeline.js:1:1")], [record("console", "Cannot read x", "x\nhttp://x/elementor.js:1:1")]).length, 1));
test("stack traces are kept for diagnosis", () => assert.match(sc("m").raw, /scroll-craft-wp\/assets\/elementor\.js/));

const core = (msg = "Cannot read properties of undefined (reading 'hasClass')", file = "wp-includes/js/wp-auth-check.min.js", extra = "wp-admin/load-scripts.php") => record("pageerror", msg, `TypeError: ${msg}\n    at HTMLDocument.<anonymous> (http://x/${file}:1:1)\n    at v.handle (http://x/${extra}?c=0&ver=6.6.2:4:40035)`);
test("the known WordPress core error is attributed to core, with its cause named, and not blamed on the plugin", () => {
  assert.equal(unexplained([core()], []).length, 0);
  assert.match(coreCause(core()).name, /wp-auth-check/);
});
test("a similar message from another file is not covered by the core rule", () => {
  assert.equal(unexplained([core("Cannot read properties of undefined (reading 'hasClass')", "wp-content/plugins/other/x.js")], []).length, 1);
  assert.equal(unexplained([core("Cannot read properties of undefined (reading 'addClass')")], []).length, 1);
});
test("a core-looking error whose stack also touches Scroll Craft is never covered", () => {
  assert.equal(unexplained([core("Cannot read properties of undefined (reading 'hasClass')", "wp-includes/js/wp-auth-check.min.js", "wp-content/plugins/scroll-craft-wp/assets/timeline.js")], []).length, 1);
});
