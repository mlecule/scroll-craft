// The block editor's live preview: a sandboxed frame that runs the REAL engine on the REAL PHP-rendered
// markup and is scrubbed with seek(). WordPress itself is not involved (the REST route that supplies the markup
// is covered by the lab/CI suites); what is verified here is the frame: that it mounts, follows the playhead,
// re-renders, responds to device width, cannot reach the editor, and survives bad input.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { SKIP, launch, serve, settle } from "./support/browser.mjs";
import { ENGINE } from "./support/fixtures.mjs";
import { ROOT } from "./helpers.mjs";

const PLUGIN = path.join(ROOT, "wordpress", "scroll-craft-wp");
const php = spawnSync("php", ["-v"]);
const PHP_SKIP = php.status === 0 ? false : "php CLI not installed";
const SKIP_ALL = SKIP || PHP_SKIP;
if (process.env.SCROLLCRAFT_REQUIRE_PHP === "1" && PHP_SKIP) throw new Error("php is required in CI but missing");
const rd = (p) => fs.readFileSync(path.join(PLUGIN, p), "utf8");
const render = (scene) => {
  const r = spawnSync("php", [path.join(PLUGIN, "tests", "php", "render-fixture.php"), "1"], { input: JSON.stringify(scene), encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
};
const SCENE = { version: 3, layout: "hero", span: 3, layers: [{ type: "heading", text: "Live headline", from: 0.4 }, { type: "text", text: "Body copy", from: 0.7 }] };
const HOST = `<!doctype html><meta charset=utf-8><body><div id=host></div>
<script>window.ScrollCraftPreviewConfig={engineJs:"/e.js",engineCss:"/e.css",css:"/p.css",inner:"/inner.js"};</script>
<script src="/preview.js"></script></body>`;

let browser;
test.before(async () => { if (!SKIP_ALL) browser = await launch(); });
const opened = [];
test.after(async () => { for (const t of opened) await t.close().catch(() => {}); if (browser) await browser.close(); });

async function open() {
  const srv = await serve({
    "/index.html": HOST, "/e.js": ENGINE.scoped.js, "/e.css": ENGINE.scoped.css, "/p.css": rd("assets/scroll-craft-wp.css"),
    "/preview.js": rd("assets/preview.js"), "/inner.js": rd("assets/preview-inner.js"),
  });
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await p.goto(srv.url + "/");
  await p.evaluate(() => { window.__states = []; window.__pv = window.ScrollCraftPreview.create(document.getElementById("host"), { title: "t", width: "100%", height: 440, onState: (s) => window.__states.push(s) }); });
  const h = { p, errors, close: async () => { await ctx.close().catch(() => {}); await srv.close(); } };
  opened.push(h);
  return h;
}
const inner = (p) => p.frames().find((f) => f !== p.mainFrame());
const opacityOf = (f, sel) => f.evaluate((s) => +getComputedStyle(document.querySelector(s)).opacity, sel);
const until = async (fn, ms = 4000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await new Promise((r) => setTimeout(r, 60)); } return false; };

test("the frame is sandboxed: scripts run, but it cannot reach the editor page", { skip: SKIP_ALL }, async () => {
  const t = await open();
  assert.equal(await t.p.$eval("iframe", (f) => f.getAttribute("sandbox")), "allow-scripts");
  await t.p.evaluate((h) => window.__pv.render(h, 0.5), render(SCENE));
  assert.ok(await until(async () => (await t.p.evaluate(() => window.__states.length)) > 0), "frame reported its state");
  const f = inner(t.p);
  const reach = await f.evaluate(() => { try { return String(parent.document.title); } catch (e) { return "blocked"; } });
  assert.equal(reach, "blocked", "frame must not read the parent document");
  const cookie = await f.evaluate(() => { try { return typeof document.cookie; } catch (e) { return "blocked"; } });
  assert.equal(cookie, "blocked", "frame has an opaque origin: no cookies");
  assert.deepEqual(t.errors.filter((e) => !/sandbox|Blocked a frame|404/i.test(e)), []);
  await t.close();
});

test("the real engine mounts in the frame and follows the playhead (seek)", { skip: SKIP_ALL }, async () => {
  const t = await open();
  await t.p.evaluate((h) => window.__pv.render(h, 0), render(SCENE));
  assert.ok(await until(async () => (await t.p.evaluate(() => window.__states.some((s) => s.mounted)))), "engine mounted");
  const f = inner(t.p);
  assert.ok(await f.evaluate(() => document.querySelector(".scroll-craft").classList.contains("sc-ready")), "root is ready");
  await settle(t.p, 150);
  const at0 = await opacityOf(f, ".sc-display");
  await t.p.evaluate(() => window.__pv.seek(0.55)); await settle(t.p, 250);
  const at55 = await opacityOf(f, ".sc-display");
  await t.p.evaluate(() => window.__pv.seek(0.55)); await settle(t.p, 100);
  assert.ok(at0 < 0.1, "headline not yet visible at the start (" + at0 + ")");
  assert.ok(at55 > 0.9, "headline visible once the playhead passes its start (" + at55 + ")");
  const body0 = await opacityOf(f, ".sc-body");
  assert.ok(body0 < 0.1, "body, which appears at 70%, is still hidden at 55% (" + body0 + ")");
  await t.p.evaluate(() => window.__pv.seek(1)); await settle(t.p, 250);
  assert.ok(await opacityOf(f, ".sc-body") > 0.9, "body visible at the end");
  await t.p.evaluate(() => window.__pv.seek(0)); await settle(t.p, 250);
  assert.ok(await opacityOf(f, ".sc-display") < 0.1, "scrubbing back hides it again");
  await t.close();
});

test("re-rendering replaces the section and releases the old instance; an empty scene shows nothing and is reported", { skip: SKIP_ALL }, async () => {
  const t = await open();
  const html = render(SCENE);
  for (let i = 0; i < 4; i++) { await t.p.evaluate((h) => window.__pv.render(h, 0.5), html); await settle(t.p, 120); }
  assert.ok(await until(async () => inner(t.p) && (await inner(t.p).evaluate(() => ScrollCraft.instances.length)) === 1), "exactly one live instance after four renders");
  const f = inner(t.p);
  const stats = await f.evaluate(() => ScrollCraft.stats());
  assert.equal(stats.jobs, 1, "one engine job, not four");
  await t.p.evaluate(() => { window.__states.length = 0; window.__pv.render("", 0.5); });
  assert.ok(await until(async () => (await t.p.evaluate(() => window.__states.some((s) => s.mounted === false)))), "empty scene reported as not mounted");
  assert.equal(await f.evaluate(() => ScrollCraft.instances.length), 0, "old instance destroyed");
  assert.equal(await f.evaluate(() => document.querySelectorAll(".scroll-craft").length), 0);
  await t.close();
});

test("the frame width is the device width, so breakpoints behave exactly as on a phone", { skip: SKIP_ALL }, async () => {
  const t = await open();
  const scene = { version: 3, layout: "hero", span: 6, spans: { tablet: 4, mobile: 2 }, layers: [{ type: "heading", text: "H" }] };
  await t.p.evaluate(() => window.__pv.size("390px", 640));
  await t.p.evaluate((h) => window.__pv.render(h, 0.5), render(scene));
  assert.ok(await until(async () => (await t.p.evaluate(() => window.__states.some((s) => s.mounted)))));
  const f = inner(t.p);
  assert.equal(await f.evaluate(() => innerWidth), 390);
  assert.equal(await f.evaluate(() => document.querySelector("[data-sc-act]").getAttribute("data-sc-span")), "2", "mobile scroll length applied");
  await t.close();
});

test("messages from any window other than the editor are ignored", { skip: SKIP_ALL }, async () => {
  const t = await open();
  await t.p.evaluate((h) => window.__pv.render(h, 0.5), render(SCENE));
  assert.ok(await until(async () => (await t.p.evaluate(() => window.__states.some((s) => s.mounted)))));
  // A second, unrelated frame tries to replace the preview's content. Its messages do not come from the parent window.
  await t.p.evaluate(() => {
    const b = document.createElement("iframe");
    b.setAttribute("sandbox", "allow-scripts");
    b.srcdoc = '<script>try{parent.frames[0].postMessage({sc:"preview",type:"html",html:"<b id=hijacked>x</b>",p:0.1},"*")}catch(e){}<\/script>';
    document.body.appendChild(b);
  });
  await settle(t.p, 400);
  const f = inner(t.p);
  assert.equal(await f.evaluate(() => document.getElementById("hijacked") === null), true, "a foreign message must not change the preview");
  assert.ok(await f.evaluate(() => document.querySelector(".scroll-craft") !== null), "the section is still there");
  await t.close();
});
