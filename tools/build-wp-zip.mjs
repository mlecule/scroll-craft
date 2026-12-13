#!/usr/bin/env node
// Builds dist/scroll-craft-wp-<version>.zip: the installable WordPress plugin (dev builds).
// Deterministic: fixed timestamps, sorted entries. Needs the `zip` CLI. Excludes tests and dev files.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "wordpress", "scroll-craft-wp");
const main = fs.readFileSync(path.join(SRC, "scroll-craft-wp.php"), "utf8");
const version = /^\s*\*\s*Version:\s*(\S+)/m.exec(main)?.[1];
if (!version) throw new Error("cannot read plugin version");
const EXCLUDE = [/^tests(\/|$)/, /^vendor(\/|$)/, /^node_modules(\/|$)/, /^\./, /^composer\.(json|lock)$/, /^phpcs\.xml/, /^phpstan/, /\.map$/, /^README\.md$/];
const walk = (d, rel = "") => fs.readdirSync(path.join(d, rel), { withFileTypes: true }).flatMap((e) => {
  const r = path.posix.join(rel, e.name);
  return e.isDirectory() ? walk(d, r) : [r];
});
const files = walk(SRC).filter((f) => !EXCLUDE.some((x) => x.test(f))).sort();
const stage = fs.mkdtempSync(path.join(fs.realpathSync(process.env.TMPDIR || "/tmp"), "scwp-"));
const top = path.join(stage, "scroll-craft-wp");
for (const f of files) {
  const dst = path.join(top, f);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(path.join(SRC, f), dst);
  fs.utimesSync(dst, new Date("2026-01-01T00:00:00Z"), new Date("2026-01-01T00:00:00Z"));
}
fs.mkdirSync(path.join(ROOT, "dist"), { recursive: true });
const out = path.join(ROOT, "dist", `scroll-craft-wp-${version}.zip`);
fs.rmSync(out, { force: true });
const r = spawnSync("zip", ["-X", "-q", "-r", out, "scroll-craft-wp"], { cwd: stage, encoding: "utf8" });
fs.rmSync(stage, { recursive: true, force: true });
if (r.status !== 0) throw new Error("zip failed: " + (r.stderr || r.error));
console.log(`built ${path.relative(ROOT, out)} (${files.length} files, ${fs.statSync(out).size} bytes)`);
