#!/usr/bin/env node
// Builds dist/scroll-craft-wp-<version>.zip: the installable WordPress plugin (dev builds).
// Pure Node: no zip CLI, identical on Windows, Linux and macOS. Reproducible: sorted entries,
// fixed timestamps and permissions, and line endings normalised to LF for text files, so a
// checkout with core.autocrlf=true produces the same bytes as one without. Excludes tests and dev files.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { writeZip } from "./zip-lib.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "wordpress", "scroll-craft-wp");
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
fs.mkdirSync(path.join(ROOT, "dist"), { recursive: true });
const out = path.join(ROOT, "dist", `scroll-craft-wp-${version}.zip`);
const zip = writeZip(entries);
fs.writeFileSync(out, zip);
const sha = crypto.createHash("sha256").update(zip).digest("hex");
console.log(`built ${path.relative(ROOT, out)} (${files.length} files, ${zip.length} bytes, sha256 ${sha})`);
