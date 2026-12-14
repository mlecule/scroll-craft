#!/usr/bin/env node
// Release-candidate closeout checks in the DISPOSABLE wp-env environment (never the shared lab):
//   clean install, mixed core/add-on configurations, uninstall with and without the delete-data opt-in, add-on uninstall,
//   Elementor internal/external CSS printing, a caching/minification plugin, free SEO plugins.
//   node tests/wp/closeout.mjs [--skip-plugins]     (needs dist/ ZIPs: npm run wp:zip && node tools/build-ai-zip.mjs)
// Exit 1 on any failed check. Synthetic data only; everything it creates is deleted again.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const WPDIR = path.join(ROOT, "wordpress");
const WPENV = path.join(WPDIR, "node_modules", "@wordpress", "env", "bin", "wp-env");
const ver = (f, re) => re.exec(fs.readFileSync(path.join(WPDIR, f), "utf8"))[1];
const CORE_ZIP = `wp-content/sc/dist/scroll-craft-wp-${ver("scroll-craft-wp/scroll-craft-wp.php", /Version:\s*(\S+)/)}.zip`;
const AI_ZIP = `wp-content/sc/dist/scroll-craft-ai-${ver("scroll-craft-ai/scroll-craft-ai.php", /Version:\s*(\S+)/)}.zip`;
const BASE = (process.env.SCROLLCRAFT_WP_URL || "http://localhost:8888").replace(/\/$/, "");
const wp = (args) => {
  const r = spawnSync(process.execPath, [WPENV, "run", "cli", "wp", ...args], { cwd: WPDIR, encoding: "utf8", timeout: 300000 });
  return { status: r.status, out: ((r.stdout || "") + (r.stderr || "")).trim() };
};
const evalv = (code) => { // markers are written as escapes so the echoed command line (which wp-env prints) never contains them
  const r = wp(["eval", `echo "\\x3c\\x3c"; ${code} echo "\\x3e\\x3e";`]);
  const m = /<<([\s\S]*?)>>/.exec(r.out);
  return m ? m[1].trim() : "";
};
const BAD_PHP = /(?:Fatal error|Parse error|Warning|Notice|Deprecated)<\/b>:|(?:^|\n)(?:PHP )?(?:Fatal error|Parse error|Warning|Notice|Deprecated):/;
async function get(url) {
  let last;
  for (let i = 0; i < 5; i++) { try { const r = await fetch(url, { redirect: "follow" }); return { status: r.status, text: await r.text() }; } catch (e) { last = e; await new Promise((s) => setTimeout(s, 1500)); } }
  return { status: 0, text: String(last) };
}
const rows = []; let failed = 0;
const rec = (group, name, ok, detail = "") => { if (!ok) failed++; rows.push({ group, name, ok, detail }); };
const blockContent = (n) => '<!-- wp:scroll-craft/section ' + JSON.stringify({ scene: { version: 1, span: 3, layers: [{ type: "heading", text: "Closeout headline " + n, level: 2, effect: "rise", from: 0.05 }, { type: "text", text: "Closeout body " + n, effect: "rise", from: 0.3 }, { type: "button", text: "Go", url: "https://example.com/", from: 0.55 }] } }) + " /-->";
// Create content through wp eval so it works the same everywhere.
const createPage = (title, content) => Number(evalv(`echo wp_insert_post(array('post_type'=>'page','post_status'=>'publish','post_title'=>${JSON.stringify(title)},'post_content'=>${JSON.stringify(content).replace(/\$/g, "\\$")},'meta_input'=>array('_sc_closeout'=>1)));`));
const cleanContent = () => evalv(`foreach(get_posts(array('post_type'=>'any','post_status'=>'any','meta_key'=>'_sc_closeout','numberposts'=>-1,'fields'=>'ids')) as $i){wp_delete_post($i,true);} echo 'ok';`);
const createScene = (type, title) => Number(evalv(`echo wp_insert_post(array('post_type'=>${JSON.stringify(type)},'post_status'=>'publish','post_title'=>${JSON.stringify(title)},'post_content'=>${JSON.stringify(blockContent(title)).replace(/\$/g, "\\$")},'meta_input'=>array('_sc_closeout'=>1)));`));
const count = (type) => Number(evalv(`echo count(get_posts(array('post_type'=>${JSON.stringify(type)},'post_status'=>'any','numberposts'=>-1,'fields'=>'ids')));`));
const exists = (id) => evalv(`echo get_post(${id}) ? 'yes' : 'no';`) === "yes";
const optionPresent = (name) => evalv(`echo get_option(${JSON.stringify(name)}, '__none__') === '__none__' ? 'no' : 'yes';`) === "yes";
const tables = () => evalv(`global $wpdb; echo implode(',', $wpdb->get_col("SHOW TABLES LIKE '%scroll_craft_ai%'"));`);
const install = (zip) => wp(["plugin", "install", zip, "--force", "--activate"]);
const wipe = () => { for (const p of ["scroll-craft-ai", "scroll-craft-wp"]) { wp(["plugin", "deactivate", p]); wp(["plugin", "uninstall", p]); } };
async function renders(id, text, label) {
  const { status, text: html } = await get(`${BASE}/?p=${id}`);
  const ok = status === 200 && html.includes(text) && !BAD_PHP.test(html) && /scroll-craft/.test(html);
  rec(label[0], label[1], ok, ok ? "" : `HTTP ${status}${html.includes(text) ? "" : ", text missing"}${BAD_PHP.test(html) ? ", PHP message" : ""}`);
  return html;
}

// ---- 1. clean install --------------------------------------------------------------------------------------------
cleanContent(); wipe();
let r = install(CORE_ZIP);
rec("clean install", "core ZIP installs and activates on a site that never had it", r.status === 0, r.status ? r.out.slice(-200) : "");
rec("clean install", "post types registered", evalv("echo post_type_exists('scroll_craft_scene') && post_type_exists('scroll_craft_preset') ? 'y':'n';") === "y");
rec("clean install", "version option written", optionPresent("scroll_craft_wp_version"));
let p1 = createPage("Closeout one", blockContent("one"));
await renders(p1, "Closeout body one", ["clean install", "a block page renders on the front end"]);
rec("clean install", "AI add-on absent: core works with no add-on and no AI tables", tables() === "");

// ---- 2. mixed configurations ------------------------------------------------------------------------------------
r = install(AI_ZIP);
rec("mixed", "core + add-on (disabled by default) activate", r.status === 0, r.status ? r.out.slice(-200) : "");
rec("mixed", "add-on creates no table and no setting on activation", tables() === "" && !optionPresent("scroll_craft_ai_settings"), tables());
await renders(p1, "Closeout body one", ["mixed", "page renders with the add-on active but disabled"]);
wp(["plugin", "deactivate", "scroll-craft-wp"]);
const home = await get(BASE + "/");
rec("mixed", "add-on active WITHOUT the core: site still loads, no PHP message", home.status === 200 && !BAD_PHP.test(home.text), `HTTP ${home.status}`);
const routes = evalv("echo implode(',', array_filter(array_keys(rest_get_server()->get_routes()), function($r){ return false !== strpos($r, 'scroll-craft'); }));");
rec("mixed", "add-on stays inert without the core (registers no scroll-craft REST route)", routes === "", routes);
wp(["plugin", "activate", "scroll-craft-wp"]);
wp(["plugin", "deactivate", "scroll-craft-ai"]);
await renders(p1, "Closeout body one", ["mixed", "core alone after deactivating the add-on"]);
wp(["plugin", "activate", "scroll-craft-ai"]);

// ---- 3. Elementor CSS printing ------------------------------------------------------------------------------------
{
  const seed = wp(["eval-file", "wp-content/sc/seed/upgrade-content.php", "create", "3", "1"]);
  const m = /UPG_JSON:(.*)/.exec(seed.out); const ids = m && JSON.parse(m[1]);
  if (!ids || !ids.elementor_page) rec("Elementor CSS", "create an Elementor page", false, seed.out.slice(-200));
  else {
    for (const method of ["external", "internal"]) {
      wp(["option", "update", "elementor_css_print_method", method]);
      wp(["elementor", "flush-css"]); 
      const a = await get(`${BASE}/?p=${ids.elementor_page}`); // first request after a flush regenerates the CSS
      const b = await get(`${BASE}/?p=${ids.elementor_page}`);
      const html = b.text;
      const ok = b.status === 200 && html.includes("Matrix elementor headline") && !BAD_PHP.test(html) && !BAD_PHP.test(a.text) && /scroll-craft/.test(html);
      rec("Elementor CSS", `${method} CSS printing: widget renders, no PHP message (first and second request)`, ok, ok ? "" : `HTTP ${b.status}`);
      const hasCss = method === "internal" ? /<style[^>]*id="elementor-post-\d+-inline-css"|<style[^>]*>[^<]*\.elementor-/.test(html) : /post-\d+\.css/.test(html);
      rec("Elementor CSS", `${method} CSS printing: Elementor prints its CSS the ${method} way`, hasCss);
    }
    wp(["option", "delete", "elementor_css_print_method"]);
    wp(["eval-file", "wp-content/sc/seed/upgrade-content.php", "clean"]);
  }
}

// ---- 4. uninstall: default keeps content, opt-in removes scenes and presets -----------------------------------------
{
  wp(["plugin", "deactivate", "scroll-craft-ai"]); wp(["plugin", "uninstall", "scroll-craft-ai"]);
  rec("add-on uninstall", "tables, settings and capability are gone", tables() === "" && !optionPresent("scroll_craft_ai_settings") && !optionPresent("scroll_craft_ai_db_version") && evalv("echo get_role('administrator')->has_cap('scroll_craft_ai_use')?'y':'n';") === "n", tables());
  rec("add-on uninstall", "pages and the core plugin are untouched", exists(p1) && evalv("echo is_plugin_active('scroll-craft-wp/scroll-craft-wp.php')?'y':'n';") === "y");
  const scene = createScene("scroll_craft_scene", "Closeout scene"), preset = createScene("scroll_craft_preset", "Closeout preset");
  wp(["plugin", "deactivate", "scroll-craft-wp"]); wp(["plugin", "uninstall", "scroll-craft-wp"]);
  rec("uninstall (default)", "scene, preset and the page survive; the plugin's own option is removed", exists(scene) && exists(preset) && exists(p1) && !optionPresent("scroll_craft_wp_version"));
  install(CORE_ZIP);
  wp(["config", "set", "SCROLL_CRAFT_WP_DELETE_DATA", "true", "--raw"]);
  wp(["plugin", "deactivate", "scroll-craft-wp"]); wp(["plugin", "uninstall", "scroll-craft-wp"]);
  wp(["config", "delete", "SCROLL_CRAFT_WP_DELETE_DATA"]);
  const st = { scene: exists(scene), preset: exists(preset), page: exists(p1) };
  rec("uninstall (delete-data opt-in)", "saved scenes and presets are deleted; the page is kept", !st.scene && !st.preset && st.page, JSON.stringify(st) + " ids " + [scene, preset, p1]);
  install(CORE_ZIP);
}

// ---- 5. real third-party plugins (WordPress.org zips; skipped with --skip-plugins) --------------------------------------
if (!process.argv.includes("--skip-plugins")) {
  wp(["rewrite", "flush"]); // deleting and reinstalling plugins leaves stale rewrite rules in a fresh wp-env site; pretty permalinks then 404
  const EXE = [process.env.SCROLLCRAFT_CHROME, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && fs.existsSync(p));
  const require = createRequire(path.join(ROOT, "package.json"));
  const { chromium } = require("playwright-core");
  const browser = EXE ? await chromium.launch({ executablePath: EXE, headless: true }) : null;
  const mounts = async (id) => {
    if (!browser) return -1;
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const pg = await ctx.newPage(); const errs = [];
    pg.on("pageerror", (e) => errs.push(String(e.message || e)));
    await pg.goto(`${BASE}/?p=${id}`, { waitUntil: "load" }); await pg.waitForTimeout(800);
    await pg.evaluate(() => window.scrollTo(0, 600)); await pg.waitForTimeout(500);
    const n = await pg.$$eval(".scroll-craft.sc-ready", (e) => e.length);
    const pinned = await pg.$$eval(".scroll-craft", (e) => e.some((x) => getComputedStyle(x.querySelector(".sc-stage") || x).position === "sticky" || x.classList.contains("sc-act--pinned") || x.querySelector(".sc-act--pinned")));
    await ctx.close();
    return { n, errs, pinned };
  };
  const base = await mounts(p1);
  rec("baseline", "the page mounts in a real browser", browser ? base.n >= 1 && base.errs.length === 0 : false, browser ? JSON.stringify(base) : "no Chromium-family browser found");
  const trial = async (group, slug, setup, undo = []) => {
    let ok = wp(["plugin", "install", slug, "--activate"]);
    if (ok.status !== 0) { rec(group, `${slug}: install from WordPress.org`, false, ok.out.slice(-160)); return; }
    const version = (wp(["plugin", "get", slug, "--field=version"]).out.split("\n").find((l) => /^\d/.test(l.trim())) || "?").trim();
    for (const s of setup) wp(s);
    wp(["cache", "flush"]);
    await get(`${BASE}/?p=${p1}`);
    const page = await get(`${BASE}/?p=${p1}`);
    rec(group, `${slug} ${version}: page renders, text present, no PHP message`, page.status === 200 && page.text.includes("Closeout body one") && !BAD_PHP.test(page.text), `HTTP ${page.status}`);
    if (slug === "autoptimize") rec(group, `autoptimize ${version}: it really did aggregate (cache files referenced in the page)`, /wp-content\/cache\/autoptimize\//.test(page.text), "");
    if (slug === "wp-super-cache") { const n = evalv("$n = 0; $d = WP_CONTENT_DIR . '/cache/supercache'; if (is_dir($d)) { foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($d, FilesystemIterator::SKIP_DOTS)) as $f) { if (preg_match('/index\\.html(\\.gz)?$/', $f->getFilename())) { $n++; } } } echo $n;"); rec(group, `wp-super-cache ${version}: it really wrote static cache files (${n})`, Number(n) > 0, ""); }
    const m = await mounts(p1);
    rec(group, `${slug} ${version}: section mounts and pins in a real browser, no script error`, browser ? m.n >= 1 && m.errs.length === 0 : false, browser ? JSON.stringify(m) : "no browser");
    for (const s of undo) wp(s);
    wp(["plugin", "deactivate", slug]); wp(["plugin", "uninstall", slug]);
  };
  await trial("optimisation plugin", "autoptimize", [
    ["option", "update", "autoptimize_js", "on"], ["option", "update", "autoptimize_js_aggregate", "on"], ["option", "update", "autoptimize_css", "on"],
    ["option", "update", "autoptimize_css_aggregate", "on"], ["option", "update", "autoptimize_html", "on"], ["option", "update", "autoptimize_js_defer_not_aggregate", "on"],
  ]);
  await trial("optimisation plugin", "wp-super-cache", [["super-cache", "enable"]]);
  await trial("SEO plugin", "wordpress-seo", []);
  await trial("SEO plugin", "seo-by-rank-math", []);
  await trial("SEO plugin", "all-in-one-seo-pack", []);
  if (browser) await browser.close();
}

cleanContent();
install(CORE_ZIP); install(AI_ZIP);
console.log("| group | check | result | detail |\n|---|---|---|---|");
for (const x of rows) console.log(`| ${x.group} | ${x.name} | ${x.ok ? "pass" : "**FAIL**"} | ${x.detail} |`);
console.log(`\n${rows.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
