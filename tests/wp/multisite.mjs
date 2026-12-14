#!/usr/bin/env node
// Multisite check in a DISPOSABLE wp-env site. It CONVERTS the site to a network (irreversible): run `wp-env destroy` afterwards.
//   node tests/wp/multisite.mjs --i-know-this-converts-the-site
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
if (!process.argv.includes("--i-know-this-converts-the-site")) { console.error("refusing: this converts the wp-env site to a network"); process.exit(2); }
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const WPDIR = path.join(ROOT, "wordpress");
const WPENV = path.join(WPDIR, "node_modules", "@wordpress", "env", "bin", "wp-env");
const ver = (f) => /Version:\s*(\S+)/.exec(fs.readFileSync(path.join(WPDIR, f), "utf8"))[1];
const CORE = `wp-content/sc/dist/scroll-craft-wp-${ver("scroll-craft-wp/scroll-craft-wp.php")}.zip`;
const AI = `wp-content/sc/dist/scroll-craft-ai-${ver("scroll-craft-ai/scroll-craft-ai.php")}.zip`;
const wp = (a) => { const r = spawnSync(process.execPath, [WPENV, "run", "cli", "wp", ...a], { cwd: WPDIR, encoding: "utf8", timeout: 300000 }); return { status: r.status, out: ((r.stdout || "") + (r.stderr || "")).trim() }; };
const ev = (code, url) => { const r = wp([...(url ? ["--url=" + url] : []), "eval", `echo "\\x3c\\x3c"; ${code} echo "\\x3e\\x3e";`]); const m = /<<([\s\S]*?)>>/.exec(r.out); return m ? m[1].trim() : "ERR:" + r.out.slice(-200); };
const rows = []; let failed = 0;
const rec = (n, ok, d = "") => { if (!ok) failed++; rows.push([n, ok, d]); };
const BAD = /(?:Fatal error|Parse error|Warning|Notice|Deprecated)<\/b>:/;

for (const p of ["scroll-craft-ai", "scroll-craft-wp"]) { wp(["plugin", "deactivate", p]); wp(["plugin", "uninstall", p]); }
let r = wp(["core", "multisite-convert", "--title=Closeout network"]);
rec("convert to a network", r.status === 0 || /already/.test(r.out), r.out.slice(-120));
r = wp(["site", "create", "--slug=second", "--title=Second site", "--porcelain"]);
const second = (r.out.split("\n").map((l) => l.trim()).filter((l) => /^\d+$/.test(l)).pop()) || "";
rec("second site exists (created now, or by an earlier run of this script)", /^\d+$/.test(second) || /already exists/.test(r.out), r.out.slice(-120));
const U1 = "http://localhost:8888", U2 = "http://localhost:8888/second";
r = wp(["plugin", "install", CORE, "--force"]); rec("core installed on the network", r.status === 0, r.out.slice(-120));
r = wp(["plugin", "activate", "scroll-craft-wp", "--network"]); rec("core network-activated", r.status === 0, r.out.slice(-160));
rec("post types exist on both sites", ev("echo post_type_exists('scroll_craft_scene') ? 'y':'n';", U1) === "y" && ev("echo post_type_exists('scroll_craft_scene') ? 'y':'n';", U2) === "y");
const scene = { version: 1, span: 3, layers: [{ type: "heading", text: "Network headline", level: 2, effect: "rise", from: 0.05 }, { type: "text", text: "Network body", effect: "rise", from: 0.3 }] };
const content = '<!-- wp:scroll-craft/section ' + JSON.stringify({ scene }) + ' /-->';
fs.writeFileSync(path.join(ROOT, "dist", "ms-content.txt"), content);
const mk = (url) => Number(ev("echo wp_insert_post(array('post_type'=>'page','post_status'=>'publish','post_title'=>'MS page','post_content'=>file_get_contents('/var/www/html/wp-content/sc/dist/ms-content.txt')));", url));
const a = mk(U1), b = mk(U2);
const fetchText = async (u) => { for (let i = 0; i < 4; i++) { try { const x = await fetch(u, { redirect: "follow" }); return { s: x.status, t: await x.text() }; } catch { await new Promise((s) => setTimeout(s, 1500)); } } return { s: 0, t: "" }; };
wp(["rewrite", "flush"]); wp(["--url=" + U2, "rewrite", "flush"]);
for (const [n, u, id] of [["main site", U1, a], ["second site", U2, b]]) {
  const x = await fetchText(`${u}/?p=${id}`);
  rec(`block page renders on the ${n}`, x.s === 200 && x.t.includes("Network body") && /scroll-craft/.test(x.t) && !BAD.test(x.t), `HTTP ${x.s}`);
}
r = wp(["plugin", "install", AI, "--force"]); rec("add-on installed", r.status === 0);
r = wp(["--url=" + U2, "plugin", "activate", "scroll-craft-ai"]); rec("add-on activated on the second site only", r.status === 0, r.out.slice(-160));
rec("add-on inert on the main site (not active there)", ev("echo is_plugin_active('scroll-craft-ai/scroll-craft-ai.php') ? 'active':'inactive';", U1) === "inactive");
rec("add-on settings are per site (none yet on either)", ev("echo get_option('scroll_craft_ai_settings','none') === 'none' ? 'y':'n';", U2) === "y");
// exercise the ledger on the second site so its tables exist, then check they are that site's own
const t = ev("$l = \\ScrollCraftAI\\Ledger::backend(); $l->put_once('closeout', 'x', time() + 60); echo get_class($l) . ' ready=' . ($l->ready() ? 1 : 0);", U2);
rec("ledger backend loads on the second site", /Db_Ledger/.test(t), t);
const tabs2 = ev("global $wpdb; echo implode(',', $wpdb->get_col(\"SHOW TABLES LIKE '%scroll_craft_ai%'\"));", U2);
rec("add-on tables use the second site's prefix", /wp_\d+_scroll_craft_ai/.test(tabs2), tabs2);
const tabs1 = ev("global $wpdb; echo implode(',', $wpdb->get_col(\"SHOW TABLES LIKE '%scroll_craft_ai%'\"));", U1);
rec("the main site has no add-on tables", !/wp_scroll_craft_ai/.test(tabs1) || tabs1 === "", tabs1);
wp(["--url=" + U2, "plugin", "deactivate", "scroll-craft-ai"]);
r = wp(["plugin", "deactivate", "scroll-craft-wp", "--network"]); rec("network deactivate", r.status === 0);
r = wp(["plugin", "activate", "scroll-craft-wp", "--network"]); rec("network reactivate", r.status === 0);
const again = await fetchText(`${U2}/?p=${b}`); rec("second-site page still renders after reactivation", again.s === 200 && again.t.includes("Network body"), `HTTP ${again.s}`);
console.log("| check | result | detail |\n|---|---|---|");
for (const [n, ok, d] of rows) console.log(`| ${n} | ${ok ? "pass" : "**FAIL**"} | ${d} |`);
console.log(`\n${rows.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
