#!/usr/bin/env node
/**
 * The canonical Scroll Craft engine and how it reaches both editions.
 *
 *   packages/engine/src/        the ONLY place the engine is edited
 *   packages/engine/package.json  the engine's version (@scroll-craft/engine, private, never published)
 *
 *   node packages/engine/engine.mjs build   write every generated copy and its engine-manifest.json
 *   node packages/engine/engine.mjs check   fail (exit 1) if any copy has drifted or versions disagree
 *
 * Why generated copies are committed instead of symlinked or fetched: a Claude
 * Code plugin install copies only plugins/nateherk-design (verified, see
 * docs/PLUGIN-INSTALL-VERIFICATION.md), and a WordPress plugin must be a
 * self-contained zip. Each edition therefore needs a physical copy. CI runs
 * `check`, so a copy can never silently differ from the source.
 *
 * Targets
 *   HTML edition   skill engine/scrollcraft.js + scrollcraft.css   (classic, byte-for-byte src)
 *   WordPress      assets/engine/scrollcraft.js (same file) + scrollcraft.scoped.css (generated)
 *   each of them   engine-manifest.json: version, apiVersion, sha256 and size of every file,
 *                  minimum supported scene schema. Deterministic: no timestamps, no commit id.
 *
 * Versioning rules are in docs/ENGINE-DISTRIBUTION.md. `check` also fails when the literal
 * `version:` on global.ScrollCraft in src/scrollcraft.js differs from package.json.
 *
 * Comparison ignores CR so a Windows checkout (autocrlf) does not look like drift. Hashes are
 * taken over the LF form of each file for the same reason (the WordPress ZIP builder also
 * normalises to LF, so the manifest still matches the files inside the ZIP).
 *
 * Every function takes an optional repository root so tests can run against a temp copy.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { scopeCss, auditScopedCss } from "./scope-css.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(HERE, "..", "..");

export const SKILL_ENGINE = "plugins/nateherk-design/skills/scroll-craft/engine";
export const WP_ENGINE = "wordpress/scroll-craft-wp/assets/engine";
export const MANIFEST_NAME = "engine-manifest.json";
export const MANIFEST_SCHEMA = 1;

const lf = (s) => s.replace(/\r\n/g, "\n");
const readIn = (repo, rel) => lf(fs.readFileSync(path.join(repo, rel), "utf8"));
export const sha256 = (s) => crypto.createHash("sha256").update(s).digest("hex");

const GENERATED_NOTE = (consumer) => `GENERATED FILES. DO NOT EDIT.

These files are copies produced from the canonical engine in packages/engine/src
by \`npm run engine:build\`. Edit the source there, rebuild, and commit the result.
CI fails if a copy differs from what the build would produce.
engine-manifest.json lists the engine version and the sha256 of every file here.

Consumer: ${consumer}
Licence: MIT, Copyright (c) 2026 Nate Herk (upstream scroll-craft). See the repository LICENSE.
`;

/** package.json of the engine package. */
export function enginePackage(repo = REPO) {
  return JSON.parse(readIn(repo, "packages/engine/package.json"));
}

/** The literals the source declares on global.ScrollCraft, or null when absent. */
export function sourceDeclared(repo = REPO) {
  const js = readIn(repo, "packages/engine/src/scrollcraft.js");
  const v = /\bversion:\s*(['"])(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\1/.exec(js);
  const a = /\bapiVersion:\s*(\d+)\b/.exec(js);
  return { version: v ? v[2] : null, apiVersion: a ? Number(a[1]) : null };
}

/** Problems with version metadata (empty = consistent). */
export function versionProblems(repo = REPO) {
  const problems = [];
  const pkg = enginePackage(repo);
  const decl = sourceDeclared(repo);
  if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(pkg.version || "")) problems.push(`packages/engine/package.json version "${pkg.version}" is not semver`);
  if (decl.version === null) problems.push("packages/engine/src/scrollcraft.js declares no literal `version: 'x.y.z'` on global.ScrollCraft");
  else if (decl.version !== pkg.version) problems.push(`engine version mismatch: src/scrollcraft.js says ${decl.version}, packages/engine/package.json says ${pkg.version}`);
  if (decl.apiVersion === null) problems.push("packages/engine/src/scrollcraft.js declares no literal `apiVersion: N` on global.ScrollCraft");
  if (pkg.private !== true) problems.push("packages/engine/package.json must stay \"private\": true (it is never published to a registry)");
  const s = pkg.scrollCraft && pkg.scrollCraft.sceneSchema;
  if (!s || !Number.isInteger(s.min) || !Number.isInteger(s.max) || s.min > s.max) problems.push("packages/engine/package.json needs scrollCraft.sceneSchema {min, max}");
  return problems;
}

/**
 * The manifest for a set of files ({ relativeName: string }). Pure and deterministic:
 * entries sorted by name, no dates, no commit ids, stable key order.
 */
export function buildManifest(edition, files, repo = REPO) {
  const pkg = enginePackage(repo);
  const decl = sourceDeclared(repo);
  return {
    manifestSchema: MANIFEST_SCHEMA,
    name: pkg.name,
    version: pkg.version,
    apiVersion: decl.apiVersion,
    edition,
    sceneSchema: { min: pkg.scrollCraft.sceneSchema.min, max: pkg.scrollCraft.sceneSchema.max },
    files: Object.keys(files).sort().map((name) => ({
      path: name,
      bytes: Buffer.byteLength(files[name], "utf8"),
      sha256: sha256(files[name]),
    })),
  };
}
export const manifestText = (m) => JSON.stringify(m, null, 2) + "\n";

/** Every generated file: repo-relative path -> contents. */
export function expectedOutputs(repo = REPO) {
  const js = readIn(repo, "packages/engine/src/scrollcraft.js");
  const css = readIn(repo, "packages/engine/src/scrollcraft.css");
  const scoped = scopeCss(css);
  const violations = auditScopedCss(scoped);
  if (violations.length) throw new Error("scoped CSS failed the containment audit:\n  " + violations.join("\n  "));
  const html = {
    "scrollcraft.js": js,
    "scrollcraft.css": css,
    "GENERATED.txt": GENERATED_NOTE("HTML edition (Claude Code plugin skill)"),
  };
  const wp = {
    "scrollcraft.js": js,
    "scrollcraft.scoped.css": scoped,
    "GENERATED.txt": GENERATED_NOTE("WordPress edition (assets/engine)"),
    // MIT requires the notice to travel with copies of the engine.
    "LICENSE-ENGINE-MIT.txt": readIn(repo, "LICENSE"),
  };
  const out = {};
  for (const [dir, edition, files] of [[SKILL_ENGINE, "html", html], [WP_ENGINE, "wordpress", wp]]) {
    for (const [n, body] of Object.entries(files)) out[`${dir}/${n}`] = body;
    out[`${dir}/${MANIFEST_NAME}`] = manifestText(buildManifest(edition, files, repo));
  }
  return out;
}

export function check(repo = REPO) {
  const problems = versionProblems(repo);
  if (problems.length) return problems; // outputs cannot be computed reliably with inconsistent metadata
  for (const [rel, want] of Object.entries(expectedOutputs(repo))) {
    const file = path.join(repo, rel);
    if (!fs.existsSync(file)) { problems.push(`missing: ${rel}`); continue; }
    if (lf(fs.readFileSync(file, "utf8")) !== want) problems.push(`drifted: ${rel}`);
  }
  return problems;
}

export function build(repo = REPO) {
  const problems = versionProblems(repo);
  if (problems.length) throw new Error("engine metadata is inconsistent:\n  " + problems.join("\n  "));
  const written = [];
  for (const [rel, body] of Object.entries(expectedOutputs(repo))) {
    const file = path.join(repo, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (!fs.existsSync(file) || lf(fs.readFileSync(file, "utf8")) !== body) {
      fs.writeFileSync(file, body);
      written.push(rel);
    }
  }
  return written;
}

// Compare real paths: when the script is reached through a symlink (macOS /var -> /private/var, for one) a plain
// comparison is false, the CLI would do nothing and "check" would exit 0 without checking anything.
const isMain = (() => {
  try { return !!process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)); }
  catch { return false; }
})();
if (isMain) {
  const cmd = process.argv[2];
  if (cmd === "build") {
    try {
      const w = build();
      console.log(w.length ? "wrote:\n  " + w.join("\n  ") : "engine copies already up to date");
    } catch (e) { console.error(e.message); process.exit(1); }
  } else if (cmd === "check") {
    const p = check();
    if (p.length) {
      console.error("ENGINE CHECK FAILED:\n  " + p.join("\n  ") +
        "\nFix: edit packages/engine/src (and bump packages/engine/package.json together with the version literal), then run `npm run engine:build` and commit the result.");
      process.exit(1);
    }
    console.log("engine copies match the canonical source; version consistent");
  } else {
    console.error("usage: engine.mjs build | check");
    process.exit(2);
  }
}
