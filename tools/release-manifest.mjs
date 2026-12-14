#!/usr/bin/env node
// Release manifest and checksum tool. Local files only: it never uploads, signs, publishes or contacts a server.
//
//   node tools/release-manifest.mjs build  [--dist dist] [--out dist/release]   write release-manifest.json + SHA256SUMS
//   node tools/release-manifest.mjs verify [--dir dist/release]                 re-hash every file named by the manifest
//
// The manifest is deterministic (no timestamps, no host names): the same packages and the same commit give the same bytes,
// so two people can build independently and compare. It lists, for each package, its file name, byte size, SHA-256, version
// and what it needs (PHP, WordPress, scene schema). `verify` fails on a missing file, a size or hash mismatch, an
// unlisted file in the directory, or a manifest whose own checksum line in SHA256SUMS does not match. Signing is a separate,
// human-controlled step (docs/DISTRIBUTION.md): sign SHA256SUMS (or the manifest) with a key the owner controls.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const cmd = args[0];
const flag = (n, d) => { const i = args.indexOf("--" + n); return i > 0 ? args[i + 1] : d; };
const sha = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
const readJson = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const header = (file, key) => new RegExp(`^\\s*\\*\\s*${key}:\\s*(.+)$`, "m").exec(fs.readFileSync(file, "utf8"))?.[1].trim();

export function describePackages(dist) {
  const wp = path.join(ROOT, "wordpress", "scroll-craft-wp", "scroll-craft-wp.php");
  const ai = path.join(ROOT, "wordpress", "scroll-craft-ai", "scroll-craft-ai.php");
  const eng = readJson(path.join(ROOT, "packages", "engine", "package.json"));
  const html = readJson(path.join(ROOT, "plugins", "nateherk-design", ".claude-plugin", "plugin.json"));
  const schema = fs.readFileSync(path.join(ROOT, "packages", "scene-schema", "validate.mjs"), "utf8");
  const maxSchema = /SCENE_VERSION\s*=\s*(\d+)/.exec(schema)?.[1] ?? null;
  const defs = [
    { id: "scroll-craft-wp", kind: "wordpress-plugin", name: "Scroll Craft", version: header(wp, "Version"), file: (v) => `scroll-craft-wp-${v}.zip`, requires: { php: header(wp, "Requires PHP"), wordpress: header(wp, "Requires at least") }, license: header(wp, "License") },
    { id: "scroll-craft-ai", kind: "wordpress-plugin", name: "Scroll Craft AI (optional add-on)", version: header(ai, "Version"), file: (v) => `scroll-craft-ai-${v}.zip`, requires: { php: header(ai, "Requires PHP"), wordpress: header(ai, "Requires at least"), plugin: "scroll-craft-wp" }, license: header(ai, "License") },
    { id: "scroll-craft-engine", kind: "javascript-engine", name: "Scroll Craft Engine", version: eng.version, file: (v) => `engine/scroll-craft-engine-${v}.tgz`, requires: {}, license: eng.license },
    { id: "scroll-craft-html", kind: "claude-code-plugin", name: "Scroll Craft HTML Edition", version: html.version, file: (v) => `scroll-craft-html-${v}.zip`, requires: { node: ">=20" }, license: html.license },
  ];
  return { defs, maxSchema };
}

function build() {
  const dist = path.resolve(flag("dist", path.join(ROOT, "dist")));
  const out = path.resolve(flag("out", path.join(dist, "release")));
  const { defs, maxSchema } = describePackages(dist);
  const commit = spawnSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).stdout.trim() || null;
  const packages = [];
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  for (const d of defs) {
    const name = d.file(d.version);
    const src = path.join(dist, name);
    if (!fs.existsSync(src)) throw new Error(`missing package ${name}: build it first`);
    const buf = fs.readFileSync(src);
    const base = path.basename(name);
    fs.copyFileSync(src, path.join(out, base));
    packages.push({ id: d.id, name: d.name, kind: d.kind, version: d.version, file: base, bytes: buf.length, sha256: sha(buf), requires: d.requires, license: d.license });
  }
  const manifest = { format: "scroll-craft-release", formatVersion: 1, source: { repository: "mlecule/scroll-craft", commit }, sceneSchemaMax: maxSchema ? Number(maxSchema) : null, packages };
  const mtext = JSON.stringify(manifest, null, 2) + "\n";
  fs.writeFileSync(path.join(out, "release-manifest.json"), mtext);
  const sums = [...packages.map((p) => `${p.sha256}  ${p.file}`), `${sha(Buffer.from(mtext))}  release-manifest.json`].join("\n") + "\n";
  fs.writeFileSync(path.join(out, "SHA256SUMS"), sums);
  console.log(`wrote ${path.relative(process.cwd(), out)}: ${packages.length} packages`);
  for (const p of packages) console.log(`  ${p.sha256}  ${p.file}  (${p.bytes} bytes, ${p.id} ${p.version})`);
  return 0;
}

export function verifyDir(dir) {
  const problems = [];
  const mp = path.join(dir, "release-manifest.json");
  const sp = path.join(dir, "SHA256SUMS");
  if (!fs.existsSync(mp) || !fs.existsSync(sp)) return ["release-manifest.json or SHA256SUMS is missing"];
  const mbuf = fs.readFileSync(mp);
  let m;
  try { m = JSON.parse(mbuf.toString("utf8")); } catch { return ["release-manifest.json is not valid JSON"]; }
  if (m.format !== "scroll-craft-release" || m.formatVersion !== 1) problems.push("unknown manifest format");
  const sums = new Map(fs.readFileSync(sp, "utf8").split("\n").filter(Boolean).map((l) => { const x = /^([0-9a-f]{64})  (.+)$/.exec(l); return x ? [x[2], x[1]] : [l, null]; }));
  if (sums.get("release-manifest.json") !== sha(mbuf)) problems.push("release-manifest.json does not match its line in SHA256SUMS");
  const listed = new Set(["release-manifest.json", "SHA256SUMS"]);
  for (const p of m.packages || []) {
    if (!/^[A-Za-z0-9._-]+$/.test(p.file || "")) { problems.push("unsafe file name in manifest: " + p.file); continue; }
    listed.add(p.file);
    const f = path.join(dir, p.file);
    if (!fs.existsSync(f)) { problems.push(`missing ${p.file}`); continue; }
    const buf = fs.readFileSync(f);
    if (buf.length !== p.bytes) problems.push(`${p.file}: size ${buf.length} differs from manifest ${p.bytes}`);
    if (sha(buf) !== p.sha256) problems.push(`${p.file}: SHA-256 differs from the manifest`);
    if (sums.get(p.file) !== p.sha256) problems.push(`${p.file}: SHA256SUMS disagrees with the manifest`);
  }
  for (const f of fs.readdirSync(dir)) if (!listed.has(f) && !/\.(sig|asc|minisig|pem|bundle)$/.test(f)) problems.push(`unlisted file ${f}`);
  return problems;
}

if (path.resolve(process.argv[1] || "") === fileURLToPath(import.meta.url)) {
  if (cmd === "build") process.exit(build());
  else if (cmd === "verify") {
    const dir = path.resolve(flag("dir", path.join(ROOT, "dist", "release")));
    const p = verifyDir(dir);
    if (p.length) { console.error("VERIFY FAILED\n" + p.map((x) => "  - " + x).join("\n")); process.exit(1); }
    console.log(`verified ${dir}: manifest, checksums and every listed file match`);
  } else { console.error("usage: release-manifest.mjs build|verify [--dist d] [--out d] [--dir d]"); process.exit(2); }
}
