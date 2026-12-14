#!/usr/bin/env node
// Software bill of materials and third-party licence inventory from the committed lockfiles.
//
//   node tools/sbom.mjs [--out docs/legal] [--check]
//
// Writes docs/legal/sbom.cdx.json (CycloneDX 1.5) and docs/legal/THIRD-PARTY-LICENSES.md. Deterministic: no timestamps, sorted.
// --check regenerates in memory and fails when the committed files differ (CI keeps the inventory honest).
// SHIPPED components are listed explicitly (what is inside the four release packages); everything from a lockfile is a
// DEVELOPMENT dependency that is never included in any package (the package builders and tests/wp-zip.test.mjs enforce that).
// This is an engineering inventory from package metadata, not legal advice and not a licence audit of every file.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const outDir = path.resolve(ROOT, args.includes("--out") ? args[args.indexOf("--out") + 1] : "docs/legal");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const readJson = (p) => JSON.parse(read(p));

const LOCKS = [
  { id: "root", file: "package-lock.json", note: "test tooling (playwright-core, axe-core)" },
  { id: "html-build-template", file: "plugins/nateherk-design/skills/scroll-craft/templates/build/package-lock.json", note: "HTML Edition build template (installed by the user's own `npm ci`; its lockfile ships in the HTML package)" },
  { id: "wordpress-tooling", file: "wordpress/package-lock.json", note: "@wordpress/env (disposable test environments)" },
  { id: "lighthouse-ci", file: "tools/perf-lhci/package-lock.json", note: "@lhci/cli (performance CI)" },
];

const components = new Map();
const add = (c) => { const k = `${c.ecosystem}:${c.name}@${c.version}`; const o = components.get(k); if (o) { o.scopes = [...new Set([...o.scopes, ...c.scopes])].sort(); return; } components.set(k, c); };
for (const l of LOCKS) {
  const lock = readJson(l.file);
  for (const [p, v] of Object.entries(lock.packages || {})) {
    if (!p || !v.version) continue;
    const name = p.replace(/^.*node_modules\//, "");
    add({ ecosystem: "npm", name, version: v.version, license: v.license || "UNKNOWN", dev: l.id !== "html-build-template" ? true : !!v.dev, scopes: [l.id], integrity: v.integrity || null, optional: !!v.optional });
  }
}
const composer = readJson("wordpress/composer.lock");
for (const key of ["packages", "packages-dev"]) for (const p of composer[key] || []) add({ ecosystem: "composer", name: p.name, version: p.version.replace(/^v/, ""), license: (p.license || []).join(" OR ") || "UNKNOWN", dev: true, scopes: ["wordpress-tooling"], integrity: p.dist?.shasum || null, optional: false });

// What the packages actually contain (hand-maintained, verified by tests that inspect the archives).
const SHIPPED = [
  { name: "Scroll Craft (WordPress plugin code)", license: "GPL-2.0-or-later", owner: "Scroll Craft contributors", package: "scroll-craft-wp", note: "Original work of this repository's contributors, except where noted below." },
  { name: "Scroll Craft engine (scrollcraft.js, scrollcraft.css)", license: "MIT", owner: "Copyright (c) 2026 Nate Herk (upstream nateherkai/scroll-craft); modifications by Scroll Craft contributors", package: "scroll-craft-wp, scroll-craft-engine, scroll-craft-html", note: "MIT notice is shipped as assets/engine/LICENSE-ENGINE-MIT.txt and must stay with every copy. MIT is GPL-compatible, so it may be bundled in the GPL plugin." },
  { name: "Scroll Craft AI (add-on code)", license: "GPL-2.0-or-later", owner: "Scroll Craft contributors", package: "scroll-craft-ai", note: "No third-party code is bundled." },
  { name: "Scroll Craft HTML Edition / Claude Code plugin (skills, scripts, templates)", license: "MIT", owner: "Copyright (c) 2026 Nate Herk (upstream) and Scroll Craft contributors", package: "scroll-craft-html", note: "Fork of nateherkai/scroll-craft; LICENSE is byte-identical to upstream (tests enforce it)." },
  { name: "Original presets, thumbnails and demonstration scenes", license: "GPL-2.0-or-later (code and data of the plugin)", owner: "Scroll Craft contributors", package: "scroll-craft-wp", note: "Colour backgrounds and text only; no photographs, fonts or third-party artwork are bundled. Test media under tests/fixtures/media is synthetic and not shipped." },
];

const sorted = [...components.values()].sort((a, b) => (a.ecosystem + a.name + a.version).localeCompare(b.ecosystem + b.name + b.version));
const purl = (c) => c.ecosystem === "npm" ? `pkg:npm/${c.name.startsWith("@") ? "%40" + c.name.slice(1) : c.name}@${c.version}` : `pkg:composer/${c.name}@${c.version}`;
const bom = {
  bomFormat: "CycloneDX", specVersion: "1.5", version: 1,
  metadata: { component: { type: "application", name: "scroll-craft", version: readJson("package.json").version, licenses: [{ expression: "GPL-2.0-or-later AND MIT" }] }, properties: [{ name: "note", value: "Components below are development dependencies; none is included in a release package. Shipped first-party and upstream components are listed under metadata.properties scroll-craft:shipped." }, ...SHIPPED.map((s) => ({ name: "scroll-craft:shipped", value: `${s.name} | ${s.license} | ${s.owner} | ${s.package}` }))] },
  components: sorted.map((c) => ({ type: "library", name: c.name, version: c.version, purl: purl(c), scope: "excluded", licenses: [{ expression: c.license.replace(/\s+OR\s+/g, " OR ") }], ...(c.integrity ? { hashes: [{ alg: c.integrity.startsWith("sha512-") ? "SHA-512" : "SHA-1", content: c.integrity.replace(/^sha\d+-/, "") }] } : {}), properties: [{ name: "scroll-craft:scope", value: c.scopes.join(",") }, { name: "scroll-craft:dev", value: String(c.dev) }] })),
};
const bomText = JSON.stringify(bom, null, 1) + "\n";

// licence summary
const byLic = new Map();
for (const c of sorted) byLic.set(c.license, (byLic.get(c.license) || 0) + 1);
const PERMISSIVE = /^(MIT|ISC|BSD-[23]-Clause|Apache-2\.0|0BSD|BlueOak-1\.0\.0|CC0-1\.0|Unlicense|Python-2\.0|CC-BY-4\.0|MIT-0|WTFPL)( OR .*)?$/;
const flagged = sorted.filter((c) => !PERMISSIVE.test(c.license.replace(/[()]/g, "").trim()) || /UNKNOWN/.test(c.license));
const md = [
  "# Third-party licence inventory and SBOM summary",
  "",
  "Generated by `node tools/sbom.mjs` from the committed lockfiles (`npm run sbom`). Machine-readable: `docs/legal/sbom.cdx.json` (CycloneDX 1.5). **This is an engineering inventory from package metadata, not legal advice and not a licence audit.** Items needing professional review are listed at the end and in `docs/LEGAL-REVIEW.md`.",
  "",
  "## 1. What the release packages contain",
  "",
  "| Component | Licence | Owner / attribution | Package(s) | Note |",
  "|---|---|---|---|---|",
  ...SHIPPED.map((s) => `| ${s.name} | ${s.license} | ${s.owner} | ${s.package} | ${s.note} |`),
  "",
  "No npm or Composer dependency is bundled in the WordPress plugin ZIPs, the engine tarball or the HTML Edition archive (the HTML Edition ships a *lockfile* for the build template; the user's own `npm ci` installs from it). `tests/wp-zip.test.mjs`, `tests/ai-zip.test.mjs` and `tests/engine-dist.test.mjs` assert the archive contents.",
  "",
  "WordPress itself, Elementor, PHP and the visitor's browser are **not** bundled and **not** redistributed. Elementor is a trademark of its owner; Scroll Craft only integrates with the free plugin through its public extension API.",
  "",
  "## 2. Development dependencies (never shipped)",
  "",
  `${sorted.length} components from ${LOCKS.length} npm lockfiles and one Composer lockfile.`,
  "",
  "| Licence expression | Components |",
  "|---|---:|",
  ...[...byLic.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([l, n]) => `| ${l} | ${n} |`),
  "",
  "Lockfiles covered:",
  "",
  ...LOCKS.map((l) => `- \`${l.file}\`: ${l.note}`),
  "- `wordpress/composer.lock`: PHPCS, WordPress Coding Standards, PHPCompatibility, PHPStan (development only; GPL-licensed tools are used, not redistributed)",
  "",
  "## 3. Components whose licence is not plainly permissive, or is unknown",
  "",
  "These are development-time tools. None is linked into, copied into or distributed with a release package; review them only if a build or test environment itself is ever redistributed.",
  "",
  flagged.length ? "| Component | Version | Licence | Scope |\n|---|---|---|---|\n" + flagged.map((c) => `| ${c.name} | ${c.version} | ${c.license} | ${c.scopes.join(", ")} |`).join("\n") : "None.",
  "",
].join("\n");

const files = { "sbom.cdx.json": bomText, "THIRD-PARTY-LICENSES.md": md };
if (args.includes("--check")) {
  const bad = Object.entries(files).filter(([n, t]) => !fs.existsSync(path.join(outDir, n)) || fs.readFileSync(path.join(outDir, n), "utf8").replace(/\r\n/g, "\n") !== t);
  if (bad.length) { console.error("SBOM out of date: " + bad.map((b) => b[0]).join(", ") + " (run npm run sbom)"); process.exit(1); }
  console.log("SBOM files are up to date");
} else {
  fs.mkdirSync(outDir, { recursive: true });
  for (const [n, t] of Object.entries(files)) fs.writeFileSync(path.join(outDir, n), t);
  console.log(`wrote ${path.relative(ROOT, outDir)}: ${sorted.length} development components, ${flagged.length} flagged, sha256 ${crypto.createHash("sha256").update(bomText).digest("hex").slice(0, 16)}…`);
}
