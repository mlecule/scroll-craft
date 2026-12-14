// Shared by the browser tests that exercise the WordPress plugin's REAL PHP renderer, CSS and frontend.js with the
// shared engine, on a simulated block-theme page. (WordPress itself runs in tests/wp/ against wp-env or the lab.)
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { ENGINE, page } from "./fixtures.mjs";
import { ROOT } from "../helpers.mjs";

export const PLUGIN = path.join(ROOT, "wordpress", "scroll-craft-wp");
const MEDIA = path.join(ROOT, "tests", "fixtures", "media");
const php = spawnSync("php", ["-v"]);
export const PHP_SKIP = php.status === 0 ? false : "php CLI not installed";
if (process.env.SCROLLCRAFT_REQUIRE_PHP === "1" && PHP_SKIP) throw new Error("php is required in CI but missing");

export const pic = (id, alt, extra = {}) => ({ type: "image", image: id, alt, from: 0.05, effect: "rise", ...extra });

/** One scene per layout (plus the plain stage and one with the motion control), all valid and using fixture media 1 and 2. */
export const SCENES = {
  stage: { version: 2, span: 3, layers: [{ type: "heading", text: "Plain stage" }, { type: "text", text: "Body", from: 0.3 }] },
  hero: { version: 3, layout: "hero", span: 3, layers: [{ type: "heading", text: "Hero headline" }, { type: "text", text: "Support", from: 0.2 }, { type: "button", text: "Go", url: "#end", from: 0.4 }] },
  cta: { version: 3, layout: "cta", span: 3, layers: [{ type: "stat", text: "Meals served", value: 4800, suffix: "+", from: 0.0 }, { type: "button", text: "Give", url: "#end", from: 0.4 }] },
  split: { version: 3, layout: "split", span: 4, layers: [pic(1, "A wide dark photo", { effect: "reveal", direction: "left" }), { type: "heading", text: "Split story", from: 0.1 }] },
  gallery: { version: 3, layout: "gallery", span: 5, layers: [{ type: "heading", text: "Gallery", from: 0 }, pic(1, "First photo", { text: "One" }), pic(2, "Second photo", { text: "Two" }), pic(1, "Third photo", { text: "Three" })] },
  horizontal: { version: 3, layout: "horizontal", span: 5, layers: [{ type: "heading", text: "Journey", from: 0 }, { type: "stat", text: "Helped", value: 120, from: 0.2 }, { type: "text", text: "Every step", from: 0.5 }] },
  sequence: { version: 3, layout: "sequence", span: 5, layers: [{ type: "heading", text: "One", from: 0, to: 0.4 }, { type: "heading", text: "Two", from: 0.4, to: 0.8 }, { type: "heading", text: "Three", from: 0.8 }] },
  typographic: { version: 3, layout: "typographic", span: 4, layers: [{ type: "heading", text: "Make it loud", effect: "kinetic", from: 0 }, { type: "heading", text: "Make it clear", effect: "kinetic", from: 0.5 }] },
  parallax: { version: 3, layout: "parallax", span: 4, layers: [pic(1, "Back", { depth: -0.5 }), pic(2, "Front", { depth: 0.5, fx: "zoom" }), { type: "heading", text: "Depth", from: 0.1 }] },
  product: { version: 3, layout: "product", span: 4, layers: [pic(2, "A product", { scaleTo: 1.25, rotateTo: 6 }), { type: "heading", text: "Callout", level: 2, from: 0.2 }, { type: "stat", text: "Years", value: 10, from: 0.3 }] },
  reveal: { version: 3, layout: "reveal", span: 3, layers: [pic(1, "Revealed", { effect: "reveal", direction: "iris", text: "Caption" })] },
  motion: { version: 3, layout: "hero", motionControl: true, span: 3, layers: [{ type: "heading", text: "Pausable" }, { type: "button", text: "Next", url: "#end", from: 0.3 }] },
};

export function render(scene, count = 1) {
  const r = spawnSync("php", [path.join(PLUGIN, "tests", "php", "render-fixture.php"), String(count)], { input: JSON.stringify(scene), encoding: "utf8" });
  assert.equal(r.status, 0, "render failed: " + r.stderr);
  return r.stdout;
}
const rd = (p) => fs.readFileSync(path.join(PLUGIN, p), "utf8");
export const FILES = () => ({
  "/scrollcraft.js": ENGINE.scoped.js, "/scrollcraft.css": ENGINE.scoped.css,
  "/scroll-craft-wp.css": rd("assets/scroll-craft-wp.css"), "/frontend.js": rd("assets/frontend.js"),
  "/media/poster.jpg": fs.readFileSync(path.join(MEDIA, "poster.jpg")), "/media/background.jpg": fs.readFileSync(path.join(MEDIA, "background.jpg")),
});
/** A page as the plugin would produce it: plugin CSS in <head>, deferred scripts at the end. `lang` and a landmark are what a real theme provides. */
export function wpPage(inner, { kind = "block-theme" } = {}) {
  const cfg = `<script>window.ScrollCraftWP=${JSON.stringify({ diagnostics: false, i18n: { stickyBlocked: "blocked %s", dismiss: "Dismiss" } })}</script>`;
  return page(kind, inner + '<span id="end" tabindex="-1">The end</span>', { engine: "none" })
    .replace("</head>", `<link rel="stylesheet" href="/scrollcraft.css"><link rel="stylesheet" href="/scroll-craft-wp.css"></head>`)
    .replace("</body>", `${cfg}<script src="/scrollcraft.js" defer></script><script src="/frontend.js" defer></script></body>`);
}
