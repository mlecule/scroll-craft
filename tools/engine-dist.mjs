#!/usr/bin/env node
// Builds the versioned, reproducible LOCAL engine package. Never published anywhere.
//   node tools/engine-dist.mjs [--out <dir>] [--repo <root>] [--verify <tgz>]
// Writes <out>/scroll-craft-engine-<version>.tgz and <out>/SHA256SUMS (default out: dist/engine).
//
// Reproducible by construction, with no dependency and no network:
//   * ustar entries sorted by name, mtime fixed (2026-01-01), uid/gid 0, empty uname/gname, mode 0644
//   * gzip written by hand (fixed header: mtime 0, OS = unix) around a raw DEFLATE stream, because
//     zlib's own gzip header carries a platform-dependent OS byte
//   * text files hashed and stored in their LF form, so a Windows autocrlf checkout gives the same bytes
// `npm pack` was tested (npm 11.19.1, Windows): repeated runs and changed file mtimes gave identical bytes
// (it pins mtime to 1985-10-26). It is still not used, because its output also depends on the npm version, its
// files-list handling and the platform zlib, none of which this repository controls, and it needs npm. This
// writer's output depends only on the engine files and on zlib's DEFLATE level 9 (same caveat as tools/zip-lib.mjs;
// the test compares two builds and CI should compare platforms).
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { crc32 } from "./zip-lib.mjs";
import { REPO, MANIFEST_NAME, enginePackage, versionProblems, buildManifest, manifestText, sha256 } from "../packages/engine/engine.mjs";
import { scopeCss, auditScopedCss } from "../packages/engine/scope-css.mjs";

const MTIME = Date.UTC(2026, 0, 1) / 1000;
const lf = (s) => s.replace(/\r\n/g, "\n");
const octal = (n, len) => n.toString(8).padStart(len - 1, "0") + "\0";

/** entries: [{ name, data: Buffer }] -> uncompressed ustar archive. */
export function writeTar(entries) {
  const sorted = [...entries].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const parts = [];
  for (const e of sorted) {
    const name = Buffer.from(e.name, "utf8");
    if (name.length > 100) throw new Error("tar name too long for plain ustar: " + e.name);
    const h = Buffer.alloc(512);
    name.copy(h, 0);
    h.write(octal(0o644, 8), 100, "ascii");
    h.write(octal(0, 8), 108, "ascii"); // uid
    h.write(octal(0, 8), 116, "ascii"); // gid
    h.write(octal(e.data.length, 12), 124, "ascii");
    h.write(octal(MTIME, 12), 136, "ascii");
    h.write("        ", 148, "ascii"); // checksum placeholder: eight spaces
    h.write("0", 156, "ascii");
    h.write("ustar\0", 257, "ascii");
    h.write("00", 263, "ascii");
    let sum = 0;
    for (const b of h) sum += b;
    h.write(sum.toString(8).padStart(6, "0") + "\0 ", 148, "ascii");
    parts.push(h, e.data, Buffer.alloc((512 - (e.data.length % 512)) % 512));
  }
  parts.push(Buffer.alloc(1024)); // end-of-archive
  return Buffer.concat(parts);
}

export function readTar(buf) {
  const out = [];
  let off = 0;
  while (off + 512 <= buf.length) {
    const h = buf.subarray(off, off + 512);
    if (h.every((b) => b === 0)) break;
    const name = h.subarray(0, 100).toString("utf8").replace(/\0.*$/s, "");
    const size = parseInt(h.subarray(124, 136).toString("ascii").replace(/\0.*$/s, "").trim() || "0", 8);
    const stored = parseInt(h.subarray(148, 156).toString("ascii").replace(/\0.*$/s, "").trim(), 8);
    const copy = Buffer.from(h); copy.write("        ", 148, "ascii");
    let sum = 0; for (const b of copy) sum += b;
    if (sum !== stored) throw new Error("bad tar header checksum for " + name);
    out.push({
      name, size,
      mtime: parseInt(h.subarray(136, 148).toString("ascii").replace(/\0.*$/s, "").trim(), 8),
      uid: parseInt(h.subarray(108, 116).toString("ascii").replace(/\0.*$/s, "").trim(), 8),
      gid: parseInt(h.subarray(116, 124).toString("ascii").replace(/\0.*$/s, "").trim(), 8),
      mode: parseInt(h.subarray(100, 108).toString("ascii").replace(/\0.*$/s, "").trim(), 8),
      data: buf.subarray(off + 512, off + 512 + size),
    });
    off += 512 + Math.ceil(size / 512) * 512;
  }
  return out;
}

/** gzip with a fixed header: ID, deflate, no flags, mtime 0, XFL 2 (best), OS 3 (unix). */
export function gzipFixed(data) {
  const head = Buffer.from([0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 2, 3]);
  const trailer = Buffer.alloc(8);
  trailer.writeUInt32LE(crc32(data), 0);
  trailer.writeUInt32LE(data.length >>> 0, 4);
  return Buffer.concat([head, zlib.deflateRawSync(data, { level: 9 }), trailer]);
}

/** The package files, in the form they take inside the tarball (names without the package/ prefix). */
export function packageFiles(repo = REPO) {
  const problems = versionProblems(repo);
  if (problems.length) throw new Error("engine metadata is inconsistent:\n  " + problems.join("\n  "));
  const rd = (rel) => lf(fs.readFileSync(path.join(repo, rel), "utf8"));
  const css = rd("packages/engine/src/scrollcraft.css");
  const scoped = scopeCss(css);
  const violations = auditScopedCss(scoped);
  if (violations.length) throw new Error("scoped CSS failed the containment audit:\n  " + violations.join("\n  "));
  const files = {
    "src/scrollcraft.js": rd("packages/engine/src/scrollcraft.js"),
    "src/scrollcraft.css": css,
    "dist/scrollcraft.scoped.css": scoped,
    "package.json": rd("packages/engine/package.json"),
    "README.md": rd("packages/engine/README.md"),
    "LICENSE": rd("LICENSE"),
  };
  files[MANIFEST_NAME] = manifestText(buildManifest("package", Object.fromEntries(Object.entries(files).filter(([n]) => n !== "package.json")), repo));
  return files;
}

export function buildTarball(repo = REPO) {
  const pkg = enginePackage(repo);
  const files = packageFiles(repo);
  const tar = writeTar(Object.entries(files).map(([n, body]) => ({ name: "package/" + n, data: Buffer.from(body, "utf8") })));
  const buffer = gzipFixed(tar);
  return { name: `scroll-craft-engine-${pkg.version}.tgz`, buffer, sha256: sha256(buffer), files };
}

/** Checks a tarball: header integrity, manifest hashes against its own files. Returns problem strings. */
export function verifyTarball(buf) {
  const problems = [];
  let tar;
  try { tar = readTar(zlib.gunzipSync(buf)); } catch (e) { return ["cannot read tarball: " + e.message]; }
  const by = Object.fromEntries(tar.map((e) => [e.name.replace(/^package\//, ""), e.data]));
  if (!by[MANIFEST_NAME]) return ["no " + MANIFEST_NAME];
  const m = JSON.parse(by[MANIFEST_NAME].toString("utf8"));
  const pkg = JSON.parse((by["package.json"] || Buffer.from("{}")).toString("utf8"));
  if (m.version !== pkg.version) problems.push(`manifest version ${m.version} != package.json ${pkg.version}`);
  for (const f of m.files) {
    const d = by[f.path];
    if (!d) { problems.push("listed but missing: " + f.path); continue; }
    if (d.length !== f.bytes) problems.push("size mismatch: " + f.path);
    if (sha256(d) !== f.sha256) problems.push("sha256 mismatch: " + f.path);
  }
  for (const n of Object.keys(by)) if (n !== MANIFEST_NAME && n !== "package.json" && !m.files.some((f) => f.path === n)) problems.push("not in manifest: " + n);
  for (const e of tar) if (e.uid !== 0 || e.gid !== 0 || e.mtime !== MTIME) problems.push("non-canonical header: " + e.name);
  return problems;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const flag = (n) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : undefined; };
  if (flag("verify")) {
    const p = verifyTarball(fs.readFileSync(flag("verify")));
    if (p.length) { console.error("VERIFY FAILED:\n  " + p.join("\n  ")); process.exit(1); }
    console.log("tarball OK: manifest matches every file");
  } else {
    const repo = path.resolve(flag("repo") || REPO);
    const out = path.resolve(flag("out") || path.join(repo, "dist", "engine"));
    const t = buildTarball(repo);
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, t.name), t.buffer);
    fs.writeFileSync(path.join(out, "SHA256SUMS"), `${t.sha256}  ${t.name}\n`);
    console.log(`built ${path.relative(process.cwd(), path.join(out, t.name))} (${t.buffer.length} bytes, sha256 ${t.sha256})`);
  }
}
