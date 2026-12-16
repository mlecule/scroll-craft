// REAL WordPress integration tests. They need the disposable wp-env environment (Docker) that CI
// starts (.github/workflows/wordpress.yml). Without SCROLLCRAFT_WP_URL they SKIP with a stated reason;
// with SCROLLCRAFT_REQUIRE_WP=1 a missing environment is a FAILURE, never a skip.
// Everything below talks to a real WordPress over HTTP and WP-CLI, and uses real Chromium.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { launch, SKIP as BROWSER_SKIP, settle, scrollTo, DEVICES, CHROME } from "../support/browser.mjs";
import { ROOT } from "../helpers.mjs";

const URL_BASE = (process.env.SCROLLCRAFT_WP_URL || "").replace(/\/$/, "");
const REQUIRED = process.env.SCROLLCRAFT_REQUIRE_WP === "1";
const SKIP = URL_BASE ? BROWSER_SKIP : "no WordPress environment (set SCROLLCRAFT_WP_URL; this suite runs in CI via wordpress.yml)";
if (REQUIRED && !URL_BASE) throw new Error("SCROLLCRAFT_REQUIRE_WP=1 but SCROLLCRAFT_WP_URL is not set");
const WPDIR = path.join(ROOT, "wordpress");
const WPENV = path.join(WPDIR, "node_modules", "@wordpress", "env", "bin", "wp-env");
const FINDINGS = {}; // written to wp-findings.json for the report

/** Run WP-CLI inside the wp-env "cli" container. Args are passed as an array: no shell quoting. */
function wp(args, { env = {}, allowFail = false } = {}) {
  // Run wp-env's own entry script with this Node binary instead of "npx": npx is npx.cmd on Windows,
  // which Node refuses to spawn without a shell (and a shell would mangle WP-CLI's quoted arguments).
  const r = spawnSync(process.execPath, [WPENV, "run", "cli", "wp", ...args], { cwd: WPDIR, encoding: "utf8", env: { ...process.env, ...env }, timeout: 240000 });
  if (!allowFail) assert.equal(r.status, 0, `wp ${args.join(" ")} failed:\n${r.stdout}\n${r.stderr}`);
  return { out: r.stdout, err: r.stderr, status: r.status };
}
const seedJson = (o) => JSON.parse(/SEED_JSON:(.*)/.exec(o)[1]);
const BAD_PHP = /(?:Fatal error|Parse error|Warning|Notice|Deprecated)<\/b>:|(?:^|\n)(?:PHP )?(?:Fatal error|Parse error|Warning|Notice|Deprecated):/;

let browser, ids, zipName, versions;
const opened = [];
async function http(p, opts = {}) { const r = await fetch(URL_BASE + p, { redirect: "follow", ...opts }); return { status: r.status, text: await r.text(), headers: r.headers }; }
async function newPage(ctx = DEVICES.desktop, o = {}) {
  const context = await browser.newContext({ ...ctx, ...o });
  const p = await context.newPage();
  const errors = [], requests = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  p.on("request", (r) => requests.push(r.url()));
  const h = { p, errors, requests, context, close: () => context.close().catch(() => {}) };
  opened.push(h);
  return h;
}

test.before(async () => {
  if (SKIP) return;
  browser = await launch();
  const pluginVersion = /^\s*\*\s*Version:\s*(\S+)/m.exec(fs.readFileSync(path.join(WPDIR, "scroll-craft-wp/scroll-craft-wp.php"), "utf8"))[1];
  zipName = `scroll-craft-wp-${pluginVersion}.zip`;
  if (!fs.existsSync(path.join(ROOT, "dist", zipName))) zipName = undefined;
  assert.ok(zipName, "build the ZIP first: npm run wp:zip");
  versions = {
    wordpress: wp(["core", "version"]).out.trim(),
    php: wp(["eval", "echo PHP_VERSION;"]).out.trim(),
    elementor: wp(["plugin", "get", "elementor", "--field=version"], { allowFail: true }).out.trim(),
    pluginCheck: wp(["plugin", "get", "plugin-check", "--field=version"], { allowFail: true }).out.trim(),
    themes: wp(["theme", "list", "--fields=name,version", "--format=csv"]).out.trim(),
  };
  FINDINGS.versions = versions;
  wp(["plugin", "deactivate", "elementor"], { allowFail: true });
  wp(["plugin", "uninstall", "scroll-craft-wp", "--deactivate"], { allowFail: true });
});
test.after(async () => {
  for (const h of opened) await h.close();
  if (browser) await browser.close();
  if (!SKIP) fs.writeFileSync(path.join(ROOT, "dist", "wp-findings.json"), JSON.stringify(FINDINGS, null, 2));
});

test("environment is what CI claims (versions recorded)", { skip: SKIP }, () => {
  console.log("# versions " + JSON.stringify(versions));
  assert.match(versions.wordpress, /^\d+\.\d+/);
  assert.match(versions.php, /^8\.[2-9]/, "PHP must be >= 8.2");
  if (process.env.SCROLLCRAFT_EXPECT_WP) assert.ok(versions.wordpress.startsWith(process.env.SCROLLCRAFT_EXPECT_WP), `expected WordPress ${process.env.SCROLLCRAFT_EXPECT_WP}, got ${versions.wordpress}`);
});

test("clean install and activation from the built ZIP", { skip: SKIP }, () => {
  wp(["theme", "activate", "twentytwentyfour"]);
  const inst = wp(["plugin", "install", `wp-content/sc/dist/${zipName}`, "--activate", "--force"]);
  assert.doesNotMatch(inst.out + inst.err, BAD_PHP, "PHP diagnostics during install");
  assert.equal(wp(["plugin", "is-active", "scroll-craft-wp"], { allowFail: true }).status, 0, "plugin must be active");
  assert.equal(wp(["option", "get", "scroll_craft_wp_version"]).out.trim(), JSON.parse(fs.readFileSync(path.join(ROOT, "wordpress/scroll-craft-wp/blocks/section/block.json"), "utf8")).version);
  assert.match(wp(["eval", "echo WP_Block_Type_Registry::get_instance()->is_registered('scroll-craft/section') ? 'yes' : 'no';"]).out, /yes/, "block registered");
  assert.match(wp(["eval", "echo post_type_exists('scroll_craft_scene') ? 'yes' : 'no';"]).out, /yes/, "scene post type registered");
  assert.match(wp(["eval", "echo shortcode_exists('scroll_craft') ? 'yes' : 'no';"]).out, /yes/, "shortcode registered");
  const seed = wp(["eval-file", "wp-content/sc/seed/seed.php", "--user=admin"]);
  assert.doesNotMatch(seed.out.replace(/SEED_JSON:.*/, "") + seed.err, BAD_PHP);
  ids = seedJson(seed.out);
  FINDINGS.seeded = Object.keys(ids);
});

test("the requirements check reports an unsupported PHP version (activation refuses below PHP 8.2 / WP 6.6)", { skip: SKIP }, () => {
  const r = wp(["eval-file", "wp-content/sc/seed/probe-requirements.php"]);
  assert.match(r.out, /PROBE:Scroll Craft needs PHP 99\.0 or newer/);
});

test("page WITHOUT a section loads none of the plugin's assets", { skip: SKIP }, async () => {
  const r = await http("/?page_id=" + ids.plain);
  assert.equal(r.status, 200);
  assert.doesNotMatch(r.text, /scroll-craft-wp|scrollcraft\.js|scrollcraft\.scoped\.css/);
  assert.doesNotMatch(r.text, BAD_PHP);
});

test("block renders; assets load exactly once even with three sections; markup is semantic", { skip: SKIP }, async () => {
  for (const [page, n] of [[ids.one, 1], [ids.three, 3]]) {
    const r = await http("/?page_id=" + page);
    assert.equal(r.status, 200);
    assert.doesNotMatch(r.text, BAD_PHP);
    assert.equal((r.text.match(/class="[^"]*\bscroll-craft\b[^"]*"/g) || []).length, n, "section count");
    for (const asset of [/scrollcraft\.js\?/g, /scrollcraft\.scoped\.css\?/g, /scroll-craft-wp\.css\?/g, /assets\/frontend\.js\?/g]) {
      assert.equal((r.text.match(asset) || []).length, 1, `${asset} must appear once on a page with ${n} sections`);
    }
    assert.match(r.text, /<h2 class="sc-display sc-display--md"/);
    const idsInPage = [...r.text.matchAll(/<section[^>]*\bid="(scroll-craft-\d+)"/g)].map((m) => m[1]);
    assert.equal(new Set(idsInPage).size, n, "unique ids");
  }
});

test("scripts are deferred, in the footer, and carry content-hash versions", { skip: SKIP }, async () => {
  const r = await http("/?page_id=" + ids.one);
  const tag = /<script[^>]*scrollcraft\.js[^>]*>/.exec(r.text)[0];
  assert.match(tag, /defer/);
  assert.match(r.text, /scrollcraft\.js\?ver=\d+\.\d+\.\d+(?:-[0-9A-Za-z.]+)?-[0-9a-f]{8}/);
  assert.ok(r.text.indexOf("scrollcraft.js") > r.text.indexOf("</main>") || r.text.indexOf("scrollcraft.js") > r.text.length / 2, "script is in the footer");
});

test("shortcode renders a published scene; draft, missing and wrong-type ids render nothing to visitors", { skip: SKIP }, async () => {
  const ok = await http("/?page_id=" + ids.shortcode);
  assert.match(ok.text, /Shortcoded headline/);
  assert.equal((ok.text.match(/class="[^"]*\bscroll-craft\b/g) || []).length, 1);
  const bad = await http("/?page_id=" + ids.shortcode_draft);
  assert.doesNotMatch(bad.text, /Hidden headline|scroll-craft__error|no scene with id|not published/, "visitors see no hint of drafts or errors");
  assert.doesNotMatch(bad.text, /class="[^"]*\bscroll-craft\b/);
  // Scenes are not public pages.
  const direct = await http("/?post_type=scroll_craft_scene&p=" + ids.scene);
  assert.notEqual(direct.status, 200);
  assert.doesNotMatch(direct.text, /Shortcoded headline/);
});

test("hostile scenes stored directly in the database never reach visitors", { skip: SKIP }, async () => {
  for (const [kind, id] of Object.entries(ids.evil)) {
    const r = await http("/?page_id=" + id);
    assert.equal(r.status, 200, kind);
    assert.doesNotMatch(r.text, BAD_PHP, kind);
    assert.doesNotMatch(r.text, /<script>window\.__pwn|onerror=|javascript:window|evil\.example/, `${kind}: payload leaked`);
    if (kind === "media") {
      // Valid scene whose media id is not a Media Library attachment: renders as a plain section, never a broken or foreign image.
      assert.match(r.text, /class="[^"]*\bscroll-craft\b/, "media: section still renders");
      assert.doesNotMatch(r.text, /sc-stage__poster|<video/, "media: nothing is rendered for a non-attachment id");
    } else {
      assert.doesNotMatch(r.text, /class="[^"]*\bscroll-craft\b/, `${kind}: an invalid scene must not render for visitors`);
    }
  }
  // Guard against a vacuous test: the stored content must really be the hostile scene (not WordPress-mangled JSON that falls back to the default scene).
  const stored = wp(["post", "get", String(ids.evil.markup), "--field=post_content"]).out;
  assert.match(stored, /<script>window\.__pwn=1<\\?\/script>/, "the hostile payload must actually be stored (JSON escapes the slash)");
  const h = await newPage();
  for (const id of Object.values(ids.evil)) { await h.p.goto(`${URL_BASE}/?page_id=${id}`); assert.equal(await h.p.evaluate(() => window.__pwn), undefined); }
});

test("library: REST permissions, ownership, hostile imports, export privacy (in-process, synthetic users)", { skip: SKIP }, () => {
  const r = wp(["eval-file", "wp-content/sc/seed/test-library-security.php", "--user=admin"]);
  const m = /SECURITY:(.*)/.exec(r.out);
  assert.ok(m, "the security test must print its result: " + r.out.slice(-500) + r.err.slice(-500));
  const d = JSON.parse(m[1]);
  console.log(`# library-security ${d.passed}/${d.count} passed`);
  assert.equal(d.failed, 0, "failures: " + JSON.stringify(d.failures));
  assert.ok(d.count >= 50, "the suite must really run (got " + d.count + " checks)");
});

test("permissions: REST scene creation and publishing", { skip: SKIP }, async () => {
  const auth = (role) => "Basic " + Buffer.from(`${ids.users[role].login}:${ids.users[role].app_password}`).toString("base64");
  const body = (status) => JSON.stringify({ title: "REST scene", status, content: '<!-- wp:scroll-craft/section {"scene":{"version":1,"layers":[{"type":"text","text":"x"}]}} /-->' });
  const post = (role, status) => fetch(`${URL_BASE}/?rest_route=/wp/v2/scroll-craft-scenes`, { method: "POST", headers: { Authorization: auth(role), "Content-Type": "application/json" }, body: body(status) });
  assert.equal((await post("subscriber", "draft")).status, 403, "subscriber cannot create scenes");
  const anon = await fetch(`${URL_BASE}/?rest_route=/wp/v2/scroll-craft-scenes`, { method: "POST", headers: { "Content-Type": "application/json" }, body: body("draft") });
  assert.equal(anon.status, 401, "anonymous cannot create scenes");
  const draft = await post("contributor", "draft");
  assert.equal(draft.status, 201, "contributor may create a draft");
  assert.equal((await post("contributor", "publish")).status, 403, "contributor cannot publish");
  const pub = await post("editor", "publish");
  assert.equal(pub.status, 201, "editor can publish");
  const probe = wp(["eval-file", "wp-content/sc/seed/probe-rest.php"]);
  console.log("# rest-probe " + probe.out.replace(/\n/g, " "));
  // Scenes are not public: anonymous visitors get no scene from the REST API (an empty list or a refusal), never its content.
  const list = await fetch(`${URL_BASE}/?rest_route=/wp/v2/scroll-craft-scenes`);
  const listBody = await list.text();
  assert.ok([401, 403].includes(list.status) || (list.status === 200 && JSON.parse(listBody).length === 0), `anonymous listing must expose nothing, got ${list.status} ${listBody.slice(0, 200)}`);
  assert.doesNotMatch(listBody, /Shortcoded|Scene pub/);
  const single = await fetch(`${URL_BASE}/?rest_route=/wp/v2/scroll-craft-scenes/${ids.scene}`);
  assert.ok([401, 403, 404].includes(single.status), "anonymous single read must be refused, got " + single.status);
  // Unprivileged users cannot see draft scenes through the shortcode either.
  const draftPage = await http("/?page_id=" + ids.shortcode_draft);
  assert.doesNotMatch(draftPage.text, /Hidden headline/);
});

for (const theme of ["twentytwentyfour", "twentytwentyone"]) {
  const kind = theme === "twentytwentyfour" ? "block theme (Twenty Twenty-Four)" : "classic theme (Twenty Twenty-One)";
  test(`${kind}: three sections mount, pin, and stay independent in a REAL theme`, { skip: SKIP }, async () => {
    wp(["theme", "activate", theme]);
    const h = await newPage();
    await h.p.goto(`${URL_BASE}/?page_id=${ids.three}`, { waitUntil: "load" });
    await settle(h.p, 300);
    // Engine 1.0 mounts sections lazily, when they come near the screen: at load at least the first one is mounted, and
    // after scrolling to each one all three are.
    assert.ok(await h.p.$$eval(".scroll-craft.sc-ready", (e) => e.length) >= 1, "the first section must mount at load");
    const reserve = await h.p.$$eval(".scroll-craft", (els) => els.map((e) => e.getBoundingClientRect().top + scrollY));
    for (const y of reserve) await scrollTo(h.p, Math.round(y));
    await scrollTo(h.p, 0);
    assert.equal(await h.p.$$eval(".scroll-craft.sc-ready", (e) => e.length), 3, "all three must mount once scrolled to");
    const tops = await h.p.$$eval(".scroll-craft [data-sc-act=pin]", (els) => els.map((e) => { const r = e.getBoundingClientRect(); return [scrollY + r.top, r.height - innerHeight]; }));
    const results = [];
    for (let i = 0; i < 3; i++) {
      await scrollTo(h.p, Math.round(tops[i][0] + tops[i][1] * 0.5));
      const top = await h.p.evaluate((n) => Math.round(document.querySelectorAll(".scroll-craft .sc-stage")[n].getBoundingClientRect().top), i);
      results.push(top);
    }
    // Record the real ancestor chain: any overflow/transform/contain that could break sticky.
    const chain = await h.p.evaluate(() => { const out = []; let e = document.querySelector(".scroll-craft").parentElement; while (e && e !== document.documentElement) { const c = getComputedStyle(e); out.push({ el: e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + "." + [...e.classList].slice(0, 3).join("."), overflow: c.overflow, overflowX: c.overflowX, transform: c.transform, contain: c.contain, display: c.display, width: Math.round(e.getBoundingClientRect().width) }); e = e.parentElement; } return out; });
    const rootRect = await h.p.evaluate(() => { const r = document.querySelector(".scroll-craft").getBoundingClientRect(); return { width: Math.round(r.width), vw: innerWidth }; });
    FINDINGS[theme] = { pinnedTops: results, rootRect, ancestors: chain.filter((c) => c.overflow !== "visible" || c.transform !== "none" || c.contain !== "none") };
    assert.deepEqual(results.map((t) => Math.abs(t) <= 2), [true, true, true], `each section must pin in ${kind}: tops ${results} ancestors ${JSON.stringify(FINDINGS[theme].ancestors)}`);
    assert.ok(await h.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "no horizontal overflow");
    assert.deepEqual(h.errors.filter((e) => !/favicon/.test(e)), []);
    // Independence: while in section 1, sections 2 and 3 are untouched.
    await scrollTo(h.p, Math.round(tops[0][0] + tops[0][1] * 0.6));
    const bodies = await h.p.$$eval(".scroll-craft .sc-body", (els) => els.map((e) => +getComputedStyle(e).opacity));
    assert.ok(bodies[0] > 0.9 && bodies[1] < 0.1 && bodies[2] < 0.1, "independence: " + bodies);
    await h.close();
  });

  test(`${kind}: theme styles outside the section are unchanged by the plugin`, { skip: SKIP }, async () => {
    wp(["theme", "activate", theme]);
    const read = async (pid) => { const h = await newPage(); await h.p.goto(`${URL_BASE}/?page_id=${pid}`); const s = await h.p.evaluate(() => { const g = (q) => { const e = document.querySelector(q); if (!e) return null; const c = getComputedStyle(e); return [c.fontSize, c.color, c.fontFamily, c.lineHeight, c.margin].join("|"); }; return { p: g("main p, .entry-content p"), a: g("header a, .site-header a, a"), h: g("h1") }; }); await h.close(); return s; };
    const plain = await read(ids.plain);
    wp(["plugin", "deactivate", "scroll-craft-wp"]);
    const without = await read(ids.plain);
    wp(["plugin", "activate", "scroll-craft-wp"]);
    assert.deepEqual(plain, without);
  });

  for (const [name, dev] of Object.entries(DEVICES)) {
    test(`${kind}: ${name} viewport pins, no horizontal overflow, no errors`, { skip: SKIP }, async () => {
      wp(["theme", "activate", theme]);
      const h = await newPage(dev);
      await h.p.goto(`${URL_BASE}/?page_id=${ids.one}`, { waitUntil: "load" });
      await settle(h.p, 300);
      const [top, travel] = await h.p.evaluate(() => { const r = document.querySelector("[data-sc-act=pin]").getBoundingClientRect(); return [scrollY + r.top, r.height - innerHeight]; });
      for (const f of [0.1, 0.5, 0.9]) {
        await scrollTo(h.p, Math.round(top + travel * f));
        assert.ok(Math.abs(await h.p.evaluate(() => Math.round(document.querySelector(".sc-stage").getBoundingClientRect().top))) <= 2, `${name}@${f} pinned`);
        assert.ok(await h.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${name}@${f} overflow`);
      }
      assert.deepEqual(h.errors.filter((e) => !/favicon/.test(e)), []);
      await h.close();
    });
  }
}

test("progressive enhancement in real WordPress: JS disabled and engine blocked both leave content visible", { skip: SKIP }, async () => {
  wp(["theme", "activate", "twentytwentyfour"]);
  const off = await newPage(DEVICES.desktop, { javaScriptEnabled: false });
  await off.p.goto(`${URL_BASE}/?page_id=${ids.one}`);
  const vis = await off.p.$$eval(".sc-display, .sc-body, .scroll-craft__button", (els) => els.map((e) => { const c = getComputedStyle(e); const b = e.getBoundingClientRect(); return c.opacity === "1" && c.visibility === "visible" && b.height > 0 && b.width > 0; }));
  assert.deepEqual(vis, [true, true, true]);
  const blocked = await newPage();
  await blocked.p.route(/scrollcraft\.js/, (r) => r.abort());
  await blocked.p.goto(`${URL_BASE}/?page_id=${ids.one}`);
  await settle(blocked.p, 200);
  assert.equal(await blocked.p.$$eval(".scroll-craft.sc-ready", (e) => e.length), 0);
  assert.deepEqual(await blocked.p.$$eval(".sc-display, .sc-body", (els) => els.map((e) => getComputedStyle(e).opacity)), ["1", "1"]);
});

test("reduced motion in real WordPress", { skip: SKIP }, async () => {
  const h = await newPage(DEVICES.desktop, { reducedMotion: "reduce" });
  await h.p.goto(`${URL_BASE}/?page_id=${ids.one}`);
  await settle(h.p, 300);
  await scrollTo(h.p, 900);
  const moved = await h.p.$$eval(".sc-display, .sc-body", (els) => els.map((e) => getComputedStyle(e).transform).filter((t) => t !== "none" && t !== "matrix(1, 0, 0, 1, 0, 0)"));
  assert.deepEqual(moved, []);
});

test("Media Library: poster is rendered from a real attachment; video is fetched only when motion is allowed", { skip: SKIP }, async () => {
  assert.ok(ids.video, "seed must have created the video page (media sideload)");
  const html = (await http("/?page_id=" + ids.video)).text;
  assert.match(html, /class="sc-stage__poster"/);
  assert.match(html, /<video data-sc-scrub data-sc-src="[^"]+\/wp-content\/uploads\/[^"]+\.mp4"/);
  assert.match(html, /scroll-craft__overlay/);
  const motion = await newPage();
  await motion.p.goto(`${URL_BASE}/?page_id=${ids.video}`);
  await settle(motion.p, 300);
  const [top, travel] = await motion.p.evaluate(() => { const r = document.querySelector("[data-sc-act=pin]").getBoundingClientRect(); return [scrollY + r.top, r.height - innerHeight]; });
  await scrollTo(motion.p, Math.round(top + travel * 0.5));
  await motion.p.waitForTimeout(1000);
  assert.ok(motion.requests.some((u) => /scrub-fixture.*\.mp4/.test(u)), "clip fetched");
  const reduced = await newPage(DEVICES.desktop, { reducedMotion: "reduce" });
  await reduced.p.goto(`${URL_BASE}/?page_id=${ids.video}`);
  await scrollTo(reduced.p, 800);
  assert.ok(!reduced.requests.some((u) => /scrub-fixture.*\.mp4/.test(u)), "no clip under reduced motion");
});

// The login submit occasionally does nothing on a loaded CI runner (the page stays on wp-login.php with no error), and waiting for the
// whole dashboard to load can exceed the default timeout. Same approach as tests/wp/editor-lifecycle.mjs: up to three genuine form
// submits, waiting for the redirect to begin (not for the dashboard to finish), and the failure says what the login page showed.
async function loginAsAdmin(p) {
  const notes = [];
  for (let attempt = 1; attempt <= 3; attempt++) {
    await p.goto(`${URL_BASE}/wp-login.php`, { waitUntil: "load" });
    await p.fill("#user_login", "admin"); await p.fill("#user_pass", "password");
    await p.click("#wp-submit");
    try { await p.waitForURL(/\/wp-admin\//, { waitUntil: "commit", timeout: 40000 }); return; } catch (e) {
      const shown = await p.evaluate(() => ({ url: location.href, error: (document.querySelector("#login_error") || {}).textContent || "", title: document.title })).catch(() => ({}));
      notes.push(`attempt ${attempt}: ${JSON.stringify(shown)}`);
    }
  }
  throw new Error("login did not redirect: " + notes.join(" | "));
}

test("Gutenberg: the block can be inserted and edited in the real editor, and the edit appears on the front end", { skip: SKIP }, async () => {
  wp(["theme", "activate", "twentytwentyfour"]);
  const h = await newPage({ viewport: { width: 1500, height: 1000 } });
  await loginAsAdmin(h.p);
  await h.p.goto(`${URL_BASE}/wp-admin/post-new.php?post_type=page`);
  await h.p.waitForFunction(() => window.wp && wp.data && wp.data.select("core/block-editor") && wp.blocks.getBlockType("scroll-craft/section"), null, { timeout: 60000 });
  await h.p.evaluate(() => { try { wp.data.dispatch("core/preferences").set("core/edit-post", "welcomeGuide", false); wp.data.dispatch("core/preferences").set("core/edit-post", "fullscreenMode", false); } catch (e) {} });
  const clientId = await h.p.evaluate(() => { const b = wp.blocks.createBlock("scroll-craft/section"); wp.data.dispatch("core/block-editor").insertBlock(b); wp.data.dispatch("core/block-editor").selectBlock(b.clientId); try { wp.data.dispatch("core/edit-post").openGeneralSidebar("edit-post/block"); } catch (e) {} return b.clientId; });
  // apiVersion 3 blocks render inside the editor's canvas iframe (WordPress 6.6 always iframes them).
  const canvas = (await h.p.$('iframe[name="editor-canvas"]')) ? h.p.frameLocator('iframe[name="editor-canvas"]') : h.p;
  await canvas.locator(".scroll-craft-editor").waitFor({ timeout: 30000 });
  assert.match(await canvas.locator(".scroll-craft-editor").textContent(), /Your headline here/);
  // Edit through the real Inspector UI (main document, not the iframe).
  const field = h.p.getByLabel("Text", { exact: true }).first();
  await field.fill("Edited in the editor");
  assert.match(await canvas.locator(".scroll-craft-editor").textContent(), /Edited in the editor/, "static preview follows the inspector");
  assert.ok(clientId);
  // Usability (0.1.1): layers are named after their text; clearing a layer explains what will happen instead of silently hiding the section.
  assert.match(await h.p.locator(".scroll-craft-layer__bar").first().textContent(), /Layer 1: Heading .Edited in the editor/);
  await field.fill("");
  await h.p.locator(".components-notice", { hasText: "This layer is empty" }).waitFor({ timeout: 5000 });
  await canvas.locator(".scroll-craft-editor__warn").waitFor({ timeout: 5000 });
  await field.fill("Edited in the editor");
  assert.equal(await canvas.locator(".scroll-craft-editor__warn").count(), 0, "warning clears once the text is back");
  const blocks = await h.p.evaluate(() => wp.data.select("core/block-editor").getBlocks().map((b) => b.name));
  assert.deepEqual(blocks, ["scroll-craft/section"]);
  await h.p.evaluate(() => wp.data.dispatch("core/editor").editPost({ title: "SC editor page", status: "publish" }));
  await h.p.evaluate(() => wp.data.dispatch("core/editor").savePost());
  await h.p.waitForFunction(() => wp.data.select("core/editor").isCurrentPostPublished() && !wp.data.select("core/editor").isSavingPost(), null, { timeout: 30000 });
  const link = await h.p.evaluate(() => wp.data.select("core/editor").getPermalink());
  const front = await (await fetch(link)).text();
  assert.match(front, /Edited in the editor/);
  assert.deepEqual(h.errors.filter((e) => !/favicon|Failed to load resource.*(heartbeat|admin-ajax)/.test(e)), [], "no console errors in the editor");
  wp(["post", "list", "--post_type=page", "--title=SC editor page", "--format=ids"], { allowFail: true });
});

test("deactivate and reactivate: content survives, nothing fatal, section returns", { skip: SKIP }, async () => {
  const d = wp(["plugin", "deactivate", "scroll-craft-wp"]);
  assert.doesNotMatch(d.out + d.err, BAD_PHP);
  const off = await http("/?page_id=" + ids.one);
  assert.equal(off.status, 200);
  assert.doesNotMatch(off.text, BAD_PHP);
  assert.doesNotMatch(off.text, /class="[^"]*\bscroll-craft\b/);
  assert.equal(wp(["post", "get", String(ids.scene), "--field=post_status"]).out.trim(), "publish", "scene content is kept while deactivated");
  const a = wp(["plugin", "activate", "scroll-craft-wp"]);
  assert.doesNotMatch(a.out + a.err, BAD_PHP);
  const on = await http("/?page_id=" + ids.one);
  assert.match(on.text, /One headline/);
});

test("uninstall is non-destructive by default", { skip: SKIP }, () => {
  wp(["plugin", "deactivate", "scroll-craft-wp"]);
  wp(["plugin", "uninstall", "scroll-craft-wp"]);
  assert.equal(wp(["option", "get", "scroll_craft_wp_version"], { allowFail: true }).status, 1, "own option removed");
  assert.equal(wp(["post", "get", String(ids.scene), "--field=post_status"]).out.trim(), "publish", "scenes kept");
  assert.equal(wp(["post", "get", String(ids.one), "--field=post_status"]).out.trim(), "publish", "pages kept");
  wp(["plugin", "install", `wp-content/sc/dist/${zipName}`, "--activate", "--force"]);
});

for (const theme of ["twentytwentyfour", "hello-elementor"]) {
test(`Elementor Free: real container behaviour around a Scroll Craft shortcode (theme: ${theme})`, { skip: SKIP }, async () => {
  wp(["theme", "activate", theme]);
  assert.equal(wp(["plugin", "activate", "elementor"], { allowFail: true }).status, 0, "Elementor Free must activate");
  wp(["elementor", "flush-css"], { allowFail: true });
  const seed = wp(["eval-file", "wp-content/sc/seed/seed-elementor.php", "--user=admin"]);
  const eids = seedJson(seed.out);
  const report = {};
  // Warm-up: Elementor 3.28.4 on PHP 8.4 prints its own "Implicitly marking parameter ... as nullable" deprecations and renders
  // nothing on the first request of a brand-new site (seen as an empty page whose text is only those notices); later requests are
  // fine. That is Elementor's, not Scroll Craft's, so the first request is made and thrown away before anything is measured.
  for (const pid of Object.values(eids)) await http("/?page_id=" + pid).catch(() => {});
  for (const [name, pid] of Object.entries(eids)) {
    const h = await newPage();
    await h.p.goto(`${URL_BASE}/?page_id=${pid}`, { waitUntil: "load" });
    await settle(h.p, 400);
    const found = await h.p.$$eval(".scroll-craft", (e) => e.length);
    const mounted = await h.p.$$eval(".scroll-craft.sc-ready", (e) => e.length);
    const chain = await h.p.evaluate(() => { const out = []; let e = document.querySelector(".scroll-craft")?.parentElement; while (e && e !== document.documentElement) { const c = getComputedStyle(e); if (c.overflow !== "visible" || c.transform !== "none" || c.contain !== "none" || c.filter !== "none" || c.perspective !== "none" || c.display === "flex" || c.display === "grid") out.push({ el: e.tagName.toLowerCase() + "." + [...e.classList].slice(0, 4).join("."), overflow: c.overflow, display: c.display, transform: c.transform, contain: c.contain }); e = e.parentElement; } return out; });
    let pinned = null;
    if (mounted) {
      const [top, travel] = await h.p.evaluate(() => { const r = document.querySelector("[data-sc-act=pin]").getBoundingClientRect(); return [scrollY + r.top, r.height - innerHeight]; });
      await scrollTo(h.p, Math.round(top + travel * 0.5));
      pinned = Math.abs(await h.p.evaluate(() => Math.round(document.querySelector(".sc-stage").getBoundingClientRect().top))) <= 2;
    }
    const notice = await h.p.$(".scroll-craft__notice");
    // When nothing rendered, keep enough to tell why (it was once seen only on PHP 8.4 with an older Elementor).
    const diag = found ? undefined : await h.p.evaluate(() => ({ bodyClass: document.body.className.slice(0, 160), text: document.body.innerText.replace(/\s+/g, " ").slice(0, 240), url: location.href }));
    report[name] = { diag, found, mounted, pinned, notice: !!notice, chain, overflowX: await h.p.evaluate(() => document.documentElement.scrollWidth - innerWidth) };
    await h.close();
  }
  FINDINGS["elementor_" + theme] = { version: versions.elementor, layouts: report };
  console.log("# elementor " + JSON.stringify(report));
  for (const name of ["container_full", "container_boxed", "canvas"]) {
    assert.equal(report[name].found, 1, `${name}: section rendered inside Elementor ${JSON.stringify(report[name].diag)}`);
    assert.equal(report[name].mounted, 1, `${name}: engine mounted`);
    assert.equal(report[name].pinned, true, `${name}: must pin; ancestors ${JSON.stringify(report[name].chain)}`);
    // 0.1.1: the full-bleed sizing must not push the page sideways inside an Elementor container.
    assert.ok(report[name].overflowX <= 0, `${name}: horizontal overflow of ${report[name].overflowX}px under ${theme}`);
  }
  // A container with Overflow: Hidden is expected to break pinning; the content must still be there.
  assert.equal(report.container_overflow.found, 1);
  assert.equal(report.container_overflow.pinned, false, "overflow:hidden container is expected to block sticky (documented limitation)");
  wp(["plugin", "deactivate", "elementor"], { allowFail: true });
});
}

// Regression for 0.1.0: Hello Elementor styles .alignfull{overflow-x:hidden}, which made the section a scroll
// container and silently disabled position:sticky on every block-editor page. Uses the REAL Hello Elementor theme.
test("Hello Elementor: block-editor sections pin (regression: .alignfull overflow-x:hidden broke sticky)", { skip: SKIP }, async () => {
  assert.equal(wp(["theme", "activate", "hello-elementor"], { allowFail: true }).status, 0, "Hello Elementor must be installed (wp-env-config.mjs pins it)");
  assert.match(wp(["theme", "get", "hello-elementor", "--field=status"]).out, /active/);
  for (const [name, pid] of [["one", ids.one], ["three", ids.three]]) {
    const h = await newPage();
    await h.p.goto(`${URL_BASE}/?page_id=${pid}`, { waitUntil: "load" });
    await settle(h.p, 400);
    assert.ok((await h.p.$$eval(".scroll-craft.sc-ready", (e) => e.length)) >= 1, `${name}: mounted`);
    // The theme rule really is present (otherwise this test proves nothing).
    const theme = await h.p.evaluate(() => [...document.styleSheets].some((ss) => { try { return [...ss.cssRules].some((r) => /(^|,)\s*\.alignfull\b/.test(r.selectorText || "") && r.style.overflowX === "hidden"); } catch (e) { return false; } }));
    assert.ok(theme, "Hello Elementor's .alignfull{overflow-x:hidden} must be on the page for this regression to be meaningful");
    const sc = await h.p.evaluate(() => { const c = getComputedStyle(document.querySelector(".scroll-craft")); return [c.overflowX, c.overflowY]; });
    assert.deepEqual(sc, ["clip", "visible"], "the section must not be a scroll container");
    const [top, travel] = await h.p.evaluate(() => { const r = document.querySelector("[data-sc-act=pin]").getBoundingClientRect(); return [scrollY + r.top, r.height - innerHeight]; });
    for (const frac of [0.25, 0.5, 0.9]) {
      await scrollTo(h.p, Math.round(top + travel * frac));
      const stageTop = await h.p.evaluate(() => Math.round(document.querySelector(".sc-stage").getBoundingClientRect().top));
      assert.ok(Math.abs(stageTop) <= 2, `${name}: stage must stay pinned at ${frac} (top ${stageTop})`);
    }
    assert.ok((await h.p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, "no horizontal overflow");
    await h.close();
  }
  // The scope of the fix: an ancestor that deliberately uses overflow:hidden is NOT overridden (documented limitation).
  const h = await newPage();
  await h.p.goto(`${URL_BASE}/?page_id=${ids.one}`, { waitUntil: "load" });
  await settle(h.p, 400);
  await h.p.evaluate(() => { document.querySelector(".scroll-craft").parentElement.style.overflow = "hidden"; });
  const [top, travel] = await h.p.evaluate(() => { const r = document.querySelector("[data-sc-act=pin]").getBoundingClientRect(); return [scrollY + r.top, r.height - innerHeight]; });
  await scrollTo(h.p, Math.round(top + travel * 0.5));
  const broken = await h.p.evaluate(() => Math.round(document.querySelector(".sc-stage").getBoundingClientRect().top));
  assert.ok(Math.abs(broken) > 2, "an ancestor with overflow:hidden still blocks sticky; the plugin must not override it");
  await h.close();
});

// ---------------------------------------------------------------------------------------------------------------
// Native Elementor widget (0.2.0). Elementor Free only: nothing here installs or needs Elementor Pro / PRO Elements.
// The heavy lifting lives in two scripts that are also run by hand against the shared lab, so the same checks
// exist in both places: widget-matrix.mjs (front end) and editor-lifecycle.mjs (the real Elementor editor).
// ---------------------------------------------------------------------------------------------------------------
let widgetIds;
function runScript(script, env) {
  const r = spawnSync(process.execPath, [path.join(ROOT, "tests", "wp", script)], { encoding: "utf8", env: { ...process.env, SCROLLCRAFT_CHROME: CHROME || "", SC_WP_BASE: URL_BASE, ...env }, timeout: 900000 });
  return { status: r.status, out: r.stdout, err: r.stderr };
}
function seedWidgetPages() {
  assert.equal(wp(["plugin", "activate", "elementor"], { allowFail: true }).status, 0, "Elementor Free must activate");
  wp(["elementor", "flush-css"], { allowFail: true });
  const seed = wp(["eval-file", "wp-content/sc/seed/seed-elementor-widget.php", "--user=admin"]);
  // Diagnostics that come from another plugin's own files (Elementor 3.28 on PHP 8.4 prints "Implicitly marking parameter ... as
  // nullable" deprecations from its prefixed vendor code) are not Scroll Craft's; anything else still fails the test.
  const own = (seed.out.replace(/SEED_JSON:.*/, "") + seed.err).split("\n").filter((l) => !/\/wp-content\/plugins\/elementor\//.test(l)).join("\n");
  assert.doesNotMatch(own, BAD_PHP, "PHP diagnostics while seeding");
  widgetIds = seedJson(seed.out);
  return widgetIds;
}

test("Elementor widget: registered through Elementor Free's public API, in its own panel category", { skip: SKIP }, () => {
  seedWidgetPages();
  const r = wp(["eval", "$w = \\Elementor\\Plugin::$instance->widgets_manager->get_widget_types('scroll-craft-section'); echo $w ? get_class($w) . '|' . json_encode($w->get_categories()) . '|' . json_encode($w->get_script_depends()) : 'none';"]);
  assert.match(r.out, /ScrollCraftWP\\Elementor_Widget\|\["scroll-craft"\]\|\["scroll-craft-wp-elementor"\]/, r.out);
  // Read the plugin list directly rather than depending on an exit status.
  const installed = wp(["plugin", "list", "--field=name"]).out;
  assert.doesNotMatch(installed, /^(elementor-pro|pro-elements)$/m, "neither Elementor Pro nor PRO Elements may be installed or needed:\n" + installed);
});

for (const theme of ["twentytwentyfour", "hello-elementor", "twentytwentyone"]) {
  test(`Elementor widget on the front end (theme: ${theme}): pins in full-width, boxed, Canvas and Full Width layouts; independent; per-device length; reduced motion; no JS`, { skip: SKIP }, () => {
    wp(["theme", "activate", theme]);
    const ids2 = seedWidgetPages();
    const r = runScript("widget-matrix.mjs", { SC_WP_THEME: theme, SC_WP_IDS: JSON.stringify(ids2), SC_WP_PLAIN_ID: String(ids.plain) });
    let report = {};
    try { report = JSON.parse(r.out); } catch (e) { /* reported below */ }
    FINDINGS["elementor_widget_" + theme] = { elementor: versions.elementor, checks: report.checks, failed: report.failed, rows: report.rows };
    assert.equal(r.status, 0, `widget matrix failed in ${theme}:\n${(report.fails || []).join("\n")}\n${r.err}${report.fails ? "" : r.out}`);
    assert.ok(report.checks >= 40, "the matrix must actually have run its checks");
    wp(["plugin", "deactivate", "elementor"], { allowFail: true });
  });
}

test("Elementor widget in the real Elementor editor: panel, drag, edit, duplicate, delete, save, reopen, refresh, diagnostics", { skip: SKIP }, () => {
  wp(["theme", "activate", "hello-elementor"]);
  const ids2 = seedWidgetPages();
  const r = runScript("editor-lifecycle.mjs", { SC_WP_POST: String(ids2.defaults), SC_WP_OVERFLOW_POST: String(ids2.overflow), SC_WP_BASELINE_POST: String(ids.plain), SC_WP_USER: "admin", SC_WP_PASS: "password", SC_WP_SHOTS: path.join(ROOT, "tests", "wp", ".artifacts") });
  let report = {};
  try { report = JSON.parse(r.out); } catch (e) { /* reported below */ }
  FINDINGS.elementor_editor = { elementor: versions.elementor, passed: report.passed, failed: report.failed, results: report.results };
  const bad = (report.results || []).filter((x) => !x.pass).map((x) => `${x.name} :: ${x.detail}`);
  assert.equal(r.status, 0, `editor lifecycle failed on Elementor ${versions.elementor}:\n${bad.join("\n")}\n${r.err}${report.results ? "" : r.out}`);
  assert.ok(report.passed >= 20, "the lifecycle checks must actually have run");
  wp(["plugin", "deactivate", "elementor"], { allowFail: true });
});

test("Elementor visual editing in the real editor: timeline, undo/redo, presets, canvas text, real-engine preview and the way back", { skip: SKIP }, () => {
  wp(["theme", "activate", "hello-elementor"]);
  const ids2 = seedWidgetPages();
  const r = runScript("editor-visual.mjs", { SC_WP_POST: String(ids2.defaults), SC_WP_USER: "admin", SC_WP_PASS: "password" });
  let report = {};
  try { report = JSON.parse(r.out); } catch (e) { /* reported below */ }
  FINDINGS.elementor_visual = { elementor: versions.elementor, passed: report.passed, failed: report.failed };
  const bad = (report.results || []).filter((x) => !x.pass).map((x) => `${x.name} :: ${x.detail}`);
  assert.equal(r.status, 0, `visual editing failed on Elementor ${versions.elementor}:\n${bad.join("\n")}\n${r.err}${report.results ? "" : r.out}`);
  assert.ok(report.passed >= 18, "the visual-editing checks must actually have run");
  wp(["plugin", "deactivate", "elementor"], { allowFail: true });
});

test("Block editor: timeline, keyboard timing, presets, canvas text and reusable scenes", { skip: SKIP }, () => {
  wp(["theme", "activate", "twentytwentyfour"]);
  wp(["plugin", "deactivate", "elementor"], { allowFail: true });
  const content = '<!-- wp:scroll-craft/section {"scene":{"version":2,"title":"T","span":3,"background":{"type":"color","color":"#101820"},"layers":[{"type":"heading","text":"First line"},{"type":"text","text":"Second line","from":0.4},{"type":"text","text":"Third line","from":0.6}]}} /-->';
  const post = wp(["post", "create", "--post_type=page", "--post_status=draft", "--post_title=SC block editor test", "--post_content=" + content, "--porcelain", "--user=admin"]).out.trim();
  const r = runScript("block-editor.mjs", { SC_WP_POST: post, SC_WP_BASELINE_POST: String(ids.plain), SC_WP_USER: "admin", SC_WP_PASS: "password" });
  let report = {};
  try { report = JSON.parse(r.out); } catch (e) { /* reported below */ }
  const bad = (report.results || []).filter((x) => !x.pass).map((x) => `${x.name} :: ${x.detail}`);
  assert.equal(r.status, 0, `block editor failed:\n${bad.join("\n")}\n${r.err}${report.results ? "" : r.out}`);
  assert.ok(report.passed >= 14, "the block-editor checks must actually have run");
});

test("Existing Gutenberg block and shortcode still render alongside the widget code (no Elementor active)", { skip: SKIP }, async () => {
  wp(["theme", "activate", "twentytwentyfour"]);
  wp(["plugin", "deactivate", "elementor"], { allowFail: true });
  for (const [label, pid] of [["block", ids.one], ["three blocks", ids.three], ["shortcode", ids.shortcode]]) {
    const r = await http("/?page_id=" + pid);
    assert.equal(r.status, 200, label);
    assert.doesNotMatch(r.text, BAD_PHP, label);
    assert.match(r.text, /class="sc-root scroll-craft/, label + " renders");
    assert.doesNotMatch(r.text, /assets\/elementor\.js/, label + ": the Elementor handler must not load without the widget");
  }
  const h = await newPage();
  await h.p.goto(`${URL_BASE}/?page_id=${ids.three}`, { waitUntil: "load" });
  await settle(h.p, 400);
  // Sections mount lazily (engine 1.0): scroll to each, then all three must be mounted.
  for (const y of await h.p.$$eval(".scroll-craft", (els) => els.map((e) => e.getBoundingClientRect().top + scrollY))) await scrollTo(h.p, Math.round(y));
  assert.equal(await h.p.$$eval(".scroll-craft.sc-ready", (e) => e.length), 3, "all three blocks still mount (frontend.js mounts without Elementor)");
  assert.deepEqual(h.errors.filter((e) => !/favicon/.test(e)), []);
});

// Last on purpose: it deletes every saved scene and preset on this disposable site.
test("uninstall WITH the explicit opt-in removes saved scenes and saved presets, and still keeps pages", { skip: SKIP }, () => {
  const mk = wp(["eval", "echo wp_insert_post( array( 'post_type' => 'scroll_craft_preset', 'post_status' => 'publish', 'post_title' => 'uninstall probe preset', 'post_content' => '{}' ) );"]);
  const presetId = mk.out.trim().split(/\s+/).pop();
  assert.match(presetId, /^\d+$/, "a preset was created for the test");
  assert.equal(wp(["post", "get", presetId, "--field=post_type"]).out.trim(), "scroll_craft_preset");
  wp(["config", "set", "SCROLL_CRAFT_WP_DELETE_DATA", "true", "--raw"]);
  try {
    wp(["plugin", "deactivate", "scroll-craft-wp"]);
    wp(["plugin", "uninstall", "scroll-craft-wp"]);
    assert.equal(wp(["post", "get", String(ids.scene), "--field=post_status"], { allowFail: true }).status, 1, "saved scene removed");
    assert.equal(wp(["post", "get", presetId, "--field=post_status"], { allowFail: true }).status, 1, "saved preset removed");
    assert.equal(wp(["post", "get", String(ids.one), "--field=post_status"]).out.trim(), "publish", "pages are still kept");
  } finally {
    wp(["config", "delete", "SCROLL_CRAFT_WP_DELETE_DATA"], { allowFail: true });
  }
});
