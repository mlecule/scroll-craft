#!/usr/bin/env node
// Builds dist/scroll-craft-ai-<version>.zip: the installable OPTIONAL AI add-on (a separate plugin from Scroll Craft).
//   node tools/build-ai-zip.mjs [--store] [--src <plugin dir>] [--out <dir>]
// Same approach as tools/build-wp-zip.mjs (pure Node, no zip CLI, reproducible: sorted entries, fixed timestamps and
// permissions, LF line endings for text files) and the same ZIP writer (tools/zip-lib.mjs). Contains only the add-on: tests,
// dev configuration and the repository README are excluded. dist/ is git-ignored; never commit its output.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { writeZip } from "./zip-lib.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const flag = (n) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : undefined; };
const SRC = path.resolve(flag("src") || path.join(ROOT, "wordpress", "scroll-craft-ai"));
const OUT_DIR = path.resolve(flag("out") || path.join(ROOT, "dist"));
const SLUG = "scroll-craft-ai";
const main = fs.readFileSync(path.join(SRC, `${SLUG}.php`), "utf8");
const version = /^\s*\*\s*Version:\s*(\S+)/m.exec(main)?.[1];
if (!version) throw new Error("cannot read plugin version");
const EXCLUDE = [/^tests(\/|$)/, /^vendor(\/|$)/, /^node_modules(\/|$)/, /^\./, /^composer\.(json|lock)$/, /^phpcs\.xml/, /^phpstan/, /\.map$/, /^README\.md$/];
const TEXT = /\.(php|js|css|json|txt|md|html|svg|pot|po)$/i;
const walk = (d, rel = "") => fs.readdirSync(path.join(d, rel), { withFileTypes: true }).flatMap((e) => {
  const r = path.posix.join(rel, e.name);
  return e.isDirectory() ? walk(d, r) : [r];
});
const files = walk(SRC).filter((f) => !EXCLUDE.some((x) => x.test(f))).sort();
const entries = files.map((f) => {
  let data = fs.readFileSync(path.join(SRC, f));
  if (TEXT.test(f)) data = Buffer.from(data.toString("utf8").replace(/\r\n?/g, "\n"), "utf8");
  return { name: `${SLUG}/` + f, data };
});
fs.mkdirSync(OUT_DIR, { recursive: true });
const out = path.join(OUT_DIR, `${SLUG}-${version}.zip`);
const zip = writeZip(entries, { store: process.argv.includes("--store") });
fs.writeFileSync(out, zip);
const sha = crypto.createHash("sha256").update(zip).digest("hex");
console.log(`built ${path.relative(process.cwd(), out)} (${files.length} files, ${zip.length} bytes, sha256 ${sha})`);
