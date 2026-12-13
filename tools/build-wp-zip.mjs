#!/usr/bin/env node
// Builds dist/scroll-craft-wp-<version>.zip: the installable WordPress plugin (dev builds).
//   node tools/build-wp-zip.mjs [--store] [--src <plugin dir>] [--out <dir>]
// Pure Node: no zip CLI, identical on Windows, Linux and macOS. Reproducible: sorted entries,
// fixed timestamps and permissions, and line endings normalised to LF for text files, so a
// checkout with core.autocrlf=true produces the same bytes as one without. Excludes tests and dev files.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { writeZip } from "./zip-lib.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// --src <plugin dir> and --out <dir> exist so tests can build from a modified copy (for example one with CRLF
// line endings) and prove the archive does not depend on the checkout. Defaults are the repository's own.
const flag = (n) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : undefined; };
const SRC = path.resolve(flag("src") || path.join(ROOT, "wordpress", "scroll-craft-wp"));
const OUT_DIR = path.resolve(flag("out") || path.join(ROOT, "dist"));
const main = fs.readFileSync(path.join(SRC, "scroll-craft-wp.php"), "utf8");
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
  return { name: "scroll-craft-wp/" + f, data };
});
fs.mkdirSync(OUT_DIR, { recursive: true });
const out = path.join(OUT_DIR, `scroll-craft-wp-${version}.zip`);
// --store writes the entries uncompressed: bytes then cannot depend on the zlib build (documented fallback;
// compressed output has been identical across Node 18/20/22/24 and Windows/Linux, see docs/PACKAGING.md).
const zip = writeZip(entries, { store: process.argv.includes("--store") });
fs.writeFileSync(out, zip);
const sha = crypto.createHash("sha256").update(zip).digest("hex");
console.log(`built ${path.relative(process.cwd(), out)} (${files.length} files, ${zip.length} bytes, sha256 ${sha})`);
