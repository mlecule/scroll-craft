#!/usr/bin/env node
/**
 * The canonical Scroll Craft engine and how it reaches both editions.
 *
 *   packages/engine/src/        the ONLY place the engine is edited
 *
 *   node packages/engine/engine.mjs build   write every generated copy
 *   node packages/engine/engine.mjs check   fail (exit 1) if any copy has drifted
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
 *
 * Comparison ignores CR so a Windows checkout (autocrlf) does not look like drift.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scopeCss, auditScopedCss } from "./scope-css.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(HERE, "..", "..");

const SKILL_ENGINE = "plugins/nateherk-design/skills/scroll-craft/engine";
const WP_ENGINE = "wordpress/scroll-craft-wp/assets/engine";

const read = (rel) => fs.readFileSync(path.join(REPO, rel), "utf8").replace(/\r\n/g, "\n");

const GENERATED_NOTE = (consumer) => `GENERATED FILES. DO NOT EDIT.

These files are copies produced from the canonical engine in packages/engine/src
by \`npm run engine:build\`. Edit the source there, rebuild, and commit the result.
CI fails if a copy differs from what the build would produce.

Consumer: ${consumer}
Licence: MIT, Copyright (c) 2026 Nate Herk (upstream scroll-craft). See the repository LICENSE.
`;

/** Every generated file: repo-relative path -> contents. */
export function expectedOutputs() {
  const js = read("packages/engine/src/scrollcraft.js");
  const css = read("packages/engine/src/scrollcraft.css");
  const scoped = scopeCss(css);
  const violations = auditScopedCss(scoped);
  if (violations.length) throw new Error("scoped CSS failed the containment audit:\n  " + violations.join("\n  "));
  return {
    [`${SKILL_ENGINE}/scrollcraft.js`]: js,
    [`${SKILL_ENGINE}/scrollcraft.css`]: css,
    [`${SKILL_ENGINE}/GENERATED.txt`]: GENERATED_NOTE("HTML edition (Claude Code plugin skill)"),
    [`${WP_ENGINE}/scrollcraft.js`]: js,
    [`${WP_ENGINE}/scrollcraft.scoped.css`]: scoped,
    [`${WP_ENGINE}/GENERATED.txt`]: GENERATED_NOTE("WordPress edition (assets/engine)"),
    // MIT requires the notice to travel with copies of the engine.
    [`${WP_ENGINE}/LICENSE-ENGINE-MIT.txt`]: read("LICENSE"),
  };
}

export function check() {
  const problems = [];
  for (const [rel, want] of Object.entries(expectedOutputs())) {
    const file = path.join(REPO, rel);
    if (!fs.existsSync(file)) { problems.push(`missing: ${rel}`); continue; }
    if (fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n") !== want) problems.push(`drifted: ${rel}`);
  }
  return problems;
}

export function build() {
  const written = [];
  for (const [rel, body] of Object.entries(expectedOutputs())) {
    const file = path.join(REPO, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (!fs.existsSync(file) || fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n") !== body) {
      fs.writeFileSync(file, body);
      written.push(rel);
    }
  }
  return written;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const cmd = process.argv[2];
  if (cmd === "build") {
    const w = build();
    console.log(w.length ? "wrote:\n  " + w.join("\n  ") : "engine copies already up to date");
  } else if (cmd === "check") {
    const p = check();
    if (p.length) {
      console.error("ENGINE DRIFT. The generated copies do not match packages/engine/src:\n  " + p.join("\n  ") +
        "\nFix: edit packages/engine/src, then run `npm run engine:build` and commit the result.");
      process.exit(1);
    }
    console.log("engine copies match the canonical source");
  } else {
    console.error("usage: engine.mjs build | check");
    process.exit(2);
  }
}
