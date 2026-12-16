// Structural checks for the rc.3 first-time experience (welcome, template gallery, Scene Studio). SIMULATED: they read the source;
// the real behaviour is exercised in a WordPress admin by tests/wp/studio-flow.mjs. Neither is human usability testing.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { ROOT } from "./helpers.mjs";

const WP = path.join(ROOT, "wordpress", "scroll-craft-wp");
const read = (f) => fs.readFileSync(path.join(WP, f), "utf8");

for (const f of ["assets/studio.js", "assets/admin.js", "assets/admin.css", "assets/studio.css"]) {
  test(`${f} exists and is non-trivial`, () => assert.ok(read(f).length > 500));
}
for (const f of ["assets/studio.js", "assets/admin.js"]) {
  test(`${f} parses`, () => {
    const r = spawnSync(process.execPath, ["--check", path.join(WP, f)], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
  });
  test(`${f} is plain ES5 (no build step is used) and makes no network request of its own`, () => {
    const s = read(f).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    assert.doesNotMatch(s, /=>|\blet\s|\bconst\s|`/, "ES2015+ syntax");
    assert.doesNotMatch(s, /\bfetch\s*\(|XMLHttpRequest|https?:\/\/(?!www\.w3\.org|…)/, "external or direct network use");
  });
}
test("studio.css: visible focus, reduced motion and a small-screen layout", () => {
  const c = read("assets/studio.css");
  assert.match(c, /:focus(-visible)?\s*{[^}]*outline/);
  assert.match(c, /prefers-reduced-motion:\s*reduce/);
  assert.match(c, /@media[^{]*max-width:\s*(86\d|78\d|1100)px/);
});
test("the template card form is protected: nonce and capability, no direct write from a GET", () => {
  const p = read("includes/class-studio.php");
  const fn = p.slice(p.indexOf("function handle_create"));
  assert.match(fn.slice(0, 900), /check_admin_referer|wp_verify_nonce/);
  assert.match(fn.slice(0, 900), /current_user_can\(\s*'edit_posts'/);
  assert.match(p, /wp_nonce_field/);
});
test("studio REST route needs a logged-in editor and validates its input", () => {
  const p = read("includes/class-studio.php");
  const r = p.slice(p.indexOf("function routes"));
  assert.match(r.slice(0, 1200), /permission_callback/);
  assert.match(r.slice(0, 1600), /beginner|advanced/);
});
test("welcome offers the four starting choices the assignment names", () => {
  const w = read("includes/class-welcome.php");
  for (const t of ["Create your first animation", "Explore templates", "My scenes", "Learn Scroll Craft"]) assert.ok(w.includes(t), t);
});
test("the Learn page is in the product, not only in a repository document", () => {
  const p = read("includes/class-studio.php");
  assert.match(p, /function render_learn/);
  assert.ok((p.match(/<details/g) || []).length >= 1);
});
test("the first-run redirect never fires in WP-CLI, REST or cron (an exit there silently ended `wp plugin deactivate`)", () => {
  const p = read("includes/class-studio.php");
  const fn = p.slice(p.indexOf("function maybe_first_run_redirect"));
  assert.match(fn.slice(0, 900), /WP_CLI/);
  assert.match(fn.slice(0, 900), /REST_REQUEST/);
  assert.match(fn.slice(0, 900), /wp_doing_cron/);
});
