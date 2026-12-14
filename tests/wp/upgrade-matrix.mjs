#!/usr/bin/env node
// Upgrade / rollback / deactivate matrix against the EXACT release ZIPs, in the disposable wp-env environment (never the shared lab).
//   node tests/wp/upgrade-matrix.mjs [--current dist/scroll-craft-wp-<ver>.zip] [--historic dist/historic]
// For each earlier release: install it, create synthetic content with that release's scene format (block, saved scene, shortcode,
// Elementor widget where that release has one), upgrade to the current ZIP, check the content still renders and the plugin is
// healthy, deactivate and reactivate, roll back to the old ZIP over the new one, check again, and restore the current ZIP.
// Exit code 1 on any problem. Prints a table.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const WPDIR = path.join(ROOT, "wordpress");
const WPENV = path.join(WPDIR, "node_modules", "@wordpress", "env", "bin", "wp-env");
const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const wpver = /Version:\s*(\S+)/.exec(fs.readFileSync(path.join(WPDIR, "scroll-craft-wp", "scroll-craft-wp.php"), "utf8"))[1];
const CURRENT = path.resolve(arg("current", path.join(ROOT, "dist", `scroll-craft-wp-${wpver}.zip`)));
const HIST = path.resolve(arg("historic", path.join(ROOT, "dist", "historic")));
const MATRIX = [
  { v: "0.1.0", schema: 1, elementor: 0 },
  { v: "0.1.1", schema: 1, elementor: 0 },
  { v: "0.2.0", schema: 1, elementor: 1 },
  { v: "0.3.0", schema: 2, elementor: 1 },
  { v: "0.4.0", schema: 3, elementor: 1 },
];
const inC = (p) => "wp-content/sc/dist/" + path.relative(path.join(ROOT, "dist"), p).split(path.sep).join("/");
function wp(args) {
  const r = spawnSync(process.execPath, [WPENV, "run", "cli", "wp", ...args], { cwd: WPDIR, encoding: "utf8", timeout: 300000 });
  return { status: r.status, out: (r.stdout || "") + (r.stderr || "") };
}
const json = (s) => { const m = /UPG_JSON:(.*)/.exec(s); return m ? JSON.parse(m[1]) : null; };
const seed = (a) => wp(["eval-file", "wp-content/sc/seed/upgrade-content.php", ...a]);
const install = (zip) => wp(["plugin", "install", inC(zip), "--force", "--activate"]);
const BASE = (process.env.SCROLLCRAFT_WP_URL || "http://localhost:8888").replace(/\/$/, "");
const BAD_PHP = /(?:Fatal error|Parse error|Warning|Notice|Deprecated)<\/b>:|(?:^|\n)(?:PHP )?(?:Fatal error|Parse error|Warning|Notice|Deprecated):/;
async function page(id) {
  // A freshly replaced plugin can make the first request after an install reset the connection; retry a few times, but a persistent failure is a failure.
  let last;
  for (let i = 0; i < 5; i++) {
    try { const r = await fetch(`${BASE}/?p=${id}`, { redirect: "follow" }); return { status: r.status, text: await r.text() }; } catch (e) { last = e; await new Promise((res) => setTimeout(res, 1500)); }
  }
  return { status: 0, text: String(last && (last.cause || last)) };
}
// Content is checked on the real front end (HTTP); the plugin and post state are checked through WP-CLI.
async function check(ids) {
  const r = seed(["check", JSON.stringify(ids)]);
  const j = json(r.out) || { ok: false, problems: ["no result: " + r.out.slice(-300)] };
  const problems = [...(j.problems || [])];
  const want = [["block_page", `Matrix headline v${ids.schema}`], ["block_page", "Matrix body copy"], ["code_page", `Matrix headline v${ids.schema}`], ["code_page", "Matrix body copy"]];
  if (ids.elementor_page) want.push(["elementor_page", "Matrix elementor headline"], ["elementor_page", "Matrix elementor body"]);
  const cache = {};
  for (const [k, text] of want) {
    cache[k] ??= await page(ids[k]);
    const { status, text: html } = cache[k];
    if (status !== 200) problems.push(`${k}: HTTP ${status}`);
    else {
      if (!html.includes(text)) problems.push(`${k}: "${text}" missing`);
      if (BAD_PHP.test(html)) problems.push(`${k}: PHP message in the page`);
      if (!/data-sc-|sc-act|sc-scope|scroll-craft/.test(html)) problems.push(`${k}: no Scroll Craft markup`);
    }
  }
  return { ok: problems.length === 0, problems: [...new Set(problems)], version: j.version };
}

if (!fs.existsSync(CURRENT)) { console.error("missing " + CURRENT + " (run npm run wp:zip)"); process.exit(1); }
for (const m of MATRIX) if (!fs.existsSync(path.join(HIST, `scroll-craft-wp-${m.v}.zip`))) { console.error("missing historic zip " + m.v + " (run node tools/build-historic-zips.mjs)"); process.exit(1); }

const rows = [];
let failed = 0;
const record = (v, step, res) => { const ok = res.ok !== false && !(res.problems || []).length; if (!ok) failed++; rows.push({ from: v, step, ok, detail: ok ? "" : (res.problems || [res.out || "failed"]).join("; ").slice(0, 300) }); return ok; };

for (const m of MATRIX) {
  const zip = path.join(HIST, `scroll-craft-wp-${m.v}.zip`);
  seed(["clean"]);
  wp(["plugin", "deactivate", "scroll-craft-wp"]);
  wp(["plugin", "delete", "scroll-craft-wp"]);
  let r = install(zip);
  if (!record(m.v, `install ${m.v}`, { ok: r.status === 0, out: r.out })) continue;
  const created = seed(["create", String(m.schema), String(m.elementor)]);
  const ids = json(created.out);
  if (!ids) { record(m.v, "create content", { ok: false, out: created.out.slice(-300) }); continue; }
  record(m.v, `old version renders its own content`, await check(ids));
  r = install(CURRENT);
  const upgraded = await check(ids);
  record(m.v, `upgrade to ${wpver}`, r.status === 0 ? upgraded : { ok: false, out: r.out });
  wp(["plugin", "deactivate", "scroll-craft-wp"]);
  const mid = wp(["eval", "echo post_type_exists('scroll_craft_scene')?'type-still-registered':'type-gone';"]);
  r = wp(["plugin", "activate", "scroll-craft-wp"]);
  record(m.v, "deactivate then reactivate", r.status === 0 ? await check(ids) : { ok: false, out: r.out });
  r = install(zip);
  record(m.v, `roll back to ${m.v}`, r.status === 0 ? await check(ids) : { ok: false, out: r.out });
  r = install(CURRENT);
  record(m.v, `forward again to ${wpver}`, r.status === 0 ? await check(ids) : { ok: false, out: r.out });
  seed(["clean"]);
}
install(CURRENT);
console.log("| from | step | result | detail |\n|---|---|---|---|");
for (const r of rows) console.log(`| ${r.from} | ${r.step} | ${r.ok ? "pass" : "**FAIL**"} | ${r.detail} |`);
console.log(`\n${rows.length - failed} passed, ${failed} failed (current ${wpver})`);
process.exit(failed ? 1 : 0);
