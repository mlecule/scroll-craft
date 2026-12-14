#!/usr/bin/env node
// Builds dist/scroll-craft-html-<version>.zip: the HTML Edition / Claude Code plugin (plugins/nateherk-design) as a
// standalone, reproducible archive. Same writer and rules as tools/build-wp-zip.mjs (sorted entries, fixed timestamps and
// permissions, LF line endings for text files).
//   node tools/build-html-zip.mjs [--store] [--out <dir>]
// The archive root is "scroll-craft-html/" and contains the plugin exactly as `claude plugin install` would copy it
// (skills, scripts, templates, engine, .claude-plugin/plugin.json). node_modules, build output and tests are excluded.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { writeZip } from "./zip-lib.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const flag = (n) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : undefined; };
const SRC = path.join(ROOT, "plugins", "nateherk-design");
const OUT_DIR = path.resolve(flag("out") || path.join(ROOT, "dist"));
const meta = JSON.parse(fs.readFileSync(path.join(SRC, ".claude-plugin", "plugin.json"), "utf8"));
const version = meta.version;
if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version)) throw new Error("plugin.json version is not semver: " + version);
const EXCLUDE = [/(^|\/)node_modules(\/|$)/, /(^|\/)\.artifacts(\/|$)/, /(^|\/)dist(\/|$)/, /(^|\/)\.git/, /\.map$/];
const TEXT = /\.(mjs|js|cjs|css|json|md|html|svg|txt|yml|yaml|sh)$/i;
const walk = (d, rel = "") => fs.readdirSync(path.join(d, rel), { withFileTypes: true }).flatMap((e) => {
  const r = path.posix.join(rel, e.name);
  return e.isDirectory() ? walk(d, r) : [r];
});
const files = walk(SRC).filter((f) => !EXCLUDE.some((x) => x.test(f))).sort();
const entries = files.map((f) => {
  let data = fs.readFileSync(path.join(SRC, f));
  if (TEXT.test(f)) data = Buffer.from(data.toString("utf8").replace(/\r\n?/g, "\n"), "utf8");
  return { name: "scroll-craft-html/" + f, data };
});
fs.mkdirSync(OUT_DIR, { recursive: true });
const out = path.join(OUT_DIR, `scroll-craft-html-${version}.zip`);
const zip = writeZip(entries, { store: process.argv.includes("--store") });
fs.writeFileSync(out, zip);
const sha = crypto.createHash("sha256").update(zip).digest("hex");
console.log(`built ${path.relative(process.cwd(), out)} (${files.length} files, ${zip.length} bytes, sha256 ${sha})`);
