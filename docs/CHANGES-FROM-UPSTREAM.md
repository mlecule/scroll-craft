# Changes from upstream

Fork of [nateherkai/scroll-craft](https://github.com/nateherkai/scroll-craft).
Baseline: upstream commit `75d81f7` ("Security and Windows fixes, engine teardown (0.3.1)").
Original licence (MIT, © 2026 Nate Herk) and attribution are unchanged; `LICENSE` is
byte-identical to upstream and a test enforces it.

The plugin version in `plugin.json` and `marketplace.json` is intentionally still
`0.3.1`, so existing installs and update checks are not disturbed. The root
`package.json` (development tooling only, not shipped) is `0.3.1-fork.1`.

## Phase 1: security and foundation

(Phase 1 left `engine/` untouched; Phase 2 below changes it.) The design workflow in SKILL.md is unchanged apart
from the items marked below.

### Permissions: `SKILL.md` frontmatter
- **Was:** `allowed-tools: Bash, Read, Write, Edit, Glob, Grep, AskUserQuestion`. Bare `Bash` pre-approves every shell command while the skill is active.
- **Now:** Read, Write, Edit, Glob, Grep, AskUserQuestion, plus `Bash(...)` rules scoped to the skill's own scripts through `${CLAUDE_SKILL_DIR}`: doctor, workspace, serve, shoot, worldflight-assert, encode. `kie.mjs` is deliberately absent, so any generation (which spends money) asks every time.
- **Effect:** other commands (`npm`, `ffmpeg`, `curl`, `git`, ...) now prompt as they would outside the skill. Note that `allowed-tools` only grants and never restricts, so users can still tighten further in their own permission settings.
- Rule syntax follows the Claude Code skills documentation. If a rule fails to match in some version, the failure mode is an extra prompt, not extra access.

### Development server: `scripts/serve.mjs`
Rewritten around a testable `resolveRequest()`; CLI flags unchanged.
- Only extensions in an allowlist are served (web files, media, fonts); everything else is `403`. Previously unknown types were served as `application/octet-stream`.
- Refused in every mode including `--lan`: any path segment starting with `.` (except `.well-known`), `node_modules`, names that look like secrets or manifests (`secret*`, `credential*`, `password*`, `id_rsa`, `*.pem`, `*.key`, `package.json`, lockfiles, ...), and symlinks that resolve outside the root (the resolved name is re-checked, so a link cannot launder a dotfile).
- GET and HEAD only; `X-Content-Type-Options: nosniff`.
- Without `--lan`, the `Host` header must be a loopback name (defeats DNS rebinding from web pages in your browser).
- Behaviour change to be aware of: a build that relies on a served file type outside the allowlist will get `403`. Extend `TYPES` in `serve.mjs` if you hit one.

### URL validation: `scripts/lib/safe-url.mjs`, `scripts/lib/safe-download.mjs` (new)
- Generated-asset downloads: https only, host must match an allowlist (`kie.ai`, `redpandaai.co`, `aiquickdraw.com`; extend with `SCROLLCRAFT_DOWNLOAD_HOSTS`), no IP literals, no local or single-label names, no embedded credentials, no custom ports; redirects followed manually and **every hop re-validated** (max 3); size cap (600 MB, `SCROLLCRAFT_MAX_DOWNLOAD_MB`); 10 minute timeout; only media extensions are written; written via a temp file and renamed.
- Reference-image URLs passed to `kie.mjs` must be valid public https URLs; anything URL-shaped but unsafe is rejected rather than treated as a local path.
- `shoot.mjs` and `worldflight-assert.mjs` open pages in a real browser that runs the page's JavaScript. They now refuse any `--url` that is not localhost unless `--allow-remote` is passed.
- All API calls from `kie.mjs` now have a 60 second timeout.

### Content safety and optional generation: `scripts/kie.mjs`, `SKILL.md`
- **Was:** `nsfw_checker: false` hard-coded. **Now:** `true` by default. Opt out explicitly with `--no-nsfw-check` or `SCROLLCRAFT_NSFW_CHECK=0`; a warning is printed.
- `SCROLLCRAFT_DISABLE_GENERATION=1` makes `still` and `shot` exit with status 2.
- `--dry-run` prints the exact request without reading a key, uploading files or touching the network.
- The API key is read lazily. Before, the script failed at import time without a key, even for usage text.
- SKILL.md Step 3 now says generation is optional, requires the user's approval to spend, should start with `--dry-run`, and must keep the safety check on.

### Reproducible installs
- New root `package.json` and `package-lock.json` (development tooling only): `playwright-core` pinned to exactly `1.66.0`.
- New `templates/build/package.json` and lockfile for build folders. Docs and error messages now say `cp <skill>/templates/build/package*.json . && npm ci --ignore-scripts` instead of an unpinned `npm i playwright-core`.
- `.gitignore`: lockfiles are no longer ignored; `.env.*` and `*.pem` are ignored (`.env.example` stays tracked).
- The shipped skill still has **no runtime dependencies**.
- Side effect worth knowing: the pinned `playwright-core` 1.66.0 requires **Node 20+**, so the verification harness no longer runs on Node 18. Other scripts still support Node 18, and the browser tests skip there.

### Tests and CI
- `tests/` uses Node's built-in test runner (no test dependencies): server policy, URL policy, downloads (with a fake fetch), CLI behaviour, workspace resolution, a real-browser smoke test of the verification harness, and repository policy checks (licence hash, permissions, pinned dependencies, SHA-pinned actions, secret scan, engine free of network and dynamic-code calls).
- `.github/workflows/ci.yml`: read-only token, actions pinned to commit SHAs, Ubuntu (Node 18, 20, 22; 24 and macOS added in Phase 2) and Windows (Node 22), `npm ci --ignore-scripts`, `npm test`.
- `.github/dependabot.yml` keeps actions and npm pins current.

### Documentation
- `ROADMAP.md`: phased plan for the HTML and WordPress editions.
- This file. README gained a fork notice.

## Phase 2: shared engine foundation

### Engine (read this before upgrading builds)
- The engine now has one canonical source, `packages/engine/src/`. `npm run engine:build` writes the copies that ship: `plugins/nateherk-design/skills/scroll-craft/engine/` (HTML Edition, unchanged path and file names) and `wordpress/scroll-craft-wp/assets/engine/` (assets only; there is no WordPress PHP yet). `npm run engine:check` fails CI if a copy has drifted. Edit only `packages/engine/src/`.
- **`engine/scrollcraft.css` is byte-identical to upstream 0.3.1** (golden SHA-256 test).
- **`engine/scrollcraft.js` changed.** Classic mode (`ScrollCraft.mount(document.body)` and any non-`.sc-root` call) behaves identically: an automated A/B test drives the upstream 0.3.1 file and the new file through 13 scroll positions on a page with pinned/flow/pan acts, cues, kinetic type, reveal, parallax, count, drift and stagger, and compares the resulting styles. Not covered by that test: the video scrub path.
- New, all opt-in: `mount(el, { scoped })` and auto-detection of the `.sc-root` class (writes `--sc-canvas`, `--sc-seg` and `sc-ready` on the root, never on `<html>`, no `data-sc-lerp` read from `<html>`); `ScrollCraft.mountAll()`; `ScrollCraft.diagnose(root)`; idempotent mount per scoped root; a one-frame cross-instance re-measure when more than one instance exists; worldflight skipped with a warning in scoped mode.
- **One behaviour change that also applies to classic mode:** keyboard focus on a link inside a late cue of a pinned act now scrolls to that cue's window. Before, focus stayed on an invisible element (reproduced against the 0.3.1 file). Only triggers when the focused cue is still hidden after the old `scrollIntoView`.
- `scrollcraft.scoped.css` is generated from the classic CSS by `packages/engine/scope-css.mjs` (every selector under zero-specificity `:where(.sc-root)`, tokens on `.sc-root`, `html` rules dropped, `overflow: clip` kept, `position: relative; isolation: isolate` on the root, grain contained to the section, `@media (scripting: none)` fallback that shows content). The generator refuses constructs it does not understand and an audit test proves nothing can match outside `.sc-root`.

### Phase 1 leftovers closed
- **Off-origin blocking:** `shoot.mjs` and `worldflight-assert.mjs` now route every browser request through `scripts/lib/request-guard.mjs`. Anything outside the page's origin is aborted (also WebSockets; service workers are disabled) unless `--allow-origin <origin>` (repeatable, bare origins only) approves it. Blocked requests are printed and recorded in `report.json`. Tested with a second local server acting as "the internet".
- **`device-diag.html`:** CSP (`default-src 'none'`, own-origin media/connect only), `no-referrer`, DOM construction instead of `innerHTML`, refuses clips from another origin.
- **Pre-approved permissions:** bare `Write` and `Edit` in `SKILL.md` replaced by `Edit(scrollcraft/**)` (Claude Code maps Write rules to Edit). `Read`, `Glob`, `Grep` are still pre-approved and unscoped; they are read-only but can read any file Claude Code can reach.
- **Node:** `doctor.mjs` reports whether Node 20+ is present for verification; the build template's `engines` is `>=20`; README Requirements and CI updated. CI matrix: Ubuntu 18/20/22/24, Windows 22, macOS 22.
- `.gitattributes` forces LF on engine files so byte comparisons are stable across platforms.

### Verification and tests
- `docs/PLUGIN-INSTALL-VERIFICATION.md` and `npm run verify:install` (real `claude plugin install` into a throwaway config dir).
- `tests/engine.test.mjs` (drift, golden CSS, scoper, audit), `tests/engine-browser.test.mjs` (A/B compatibility, theme isolation with a negative control, eight simulated WordPress/Elementor hosts, multi-instance, desktop/tablet/mobile, reduced motion, no-JS, keyboard), `tests/guard.test.mjs` (request guard, device-diag, installed-copy isolation), plus an updated permissions test.
- New files: `packages/engine/**`, `wordpress/scroll-craft-wp/assets/engine/**` (generated), `tests/fixtures/engine-0.3.1/` (untouched upstream baseline used by the A/B test), `tests/support/**`, `tools/verify-plugin-install.mjs`.

## Phase 2 closeout and Phase 3: WordPress Edition MVP

### HTML Edition: what changes for existing users
- **No change to the install path** (`plugins/nateherk-design`) or to the classic engine behaviour. `engine/scrollcraft.css` is still byte-identical to upstream 0.3.1. Existing builds keep working; the A/B test against the 0.3.1 file still passes.
- `scripts/lib/request-guard.mjs`: **redirects are now followed hop by hop and every hop must be approved.** Before, an approved origin could redirect the browser to an unapproved one (Playwright does not re-route redirect hops). Regression tests use two local servers.
- `scripts/lib/safe-download.mjs`: the temporary file is now opened synchronously. This fixes a rare leftover `.part` file (a flaky test on Node 20), not a change in behaviour.
- `engine/scrollcraft.js` (classic and scoped): a failed mount now restores visibility instead of leaving content hidden.

### Engine and scoped CSS
- Scoped mode hides content only after the engine has mounted (`.sc-root.sc-ready`). This replaces the `@media (scripting: none)` fallback from Phase 2 and also covers script-load and init failures. Classic CSS is unchanged.
- `scope-css.mjs` audit rejects sibling combinators and non-root prefixes; negative tests were added.
- `engine.mjs` also copies the MIT licence into the WordPress assets (`LICENSE-ENGINE-MIT.txt`).

### New: scene schema v1 (`packages/scene-schema/`)
Closed-world JSON schema with a JavaScript and a PHP validator, run against the same valid/invalid fixtures (unknown keys, ranges, unsupported features, markup in text, hostile URLs).

### New: WordPress plugin `wordpress/scroll-craft-wp/` (v0.1.0, development build)
Gutenberg dynamic block `scroll-craft/section`, `[scroll_craft id]` shortcode backed by a non-public scene post type, server-side renderer, Media Library integration, conditional asset loading, accessible server-rendered markup, reduced-motion and no-JS behaviour, editor-only diagnostics, restricted REST access to scenes, non-destructive deactivation and uninstall. GPL-2.0-or-later plugin code; the engine keeps its MIT licence and upstream attribution (shipped in the ZIP). No outbound requests, no AI dependency, no paid dependency. Requires WordPress 6.6+ and PHP 8.2+. See `wordpress/scroll-craft-wp/README.md`.

### WordPress plugin 0.1.1 (Phase 3 closeout)
Fixes pinning under Hello Elementor and sideways overflow in Elementor containers (scoped CSS, see ROADMAP), editor usability fixes (empty-layer warning, layer names, field hints, settings pointer). New pure-Node ZIP builder and reader (`tools/zip-lib.mjs`), Windows fix for the WordPress test runner, Hello Elementor regression tests, CI hang diagnostics.

### WordPress plugin 0.2.0 (Phase 4A: native Elementor widget)
New **Scroll Craft Section** widget for Elementor Free (`includes/class-elementor*.php`, `assets/elementor.js`): beginner-friendly controls, Media Library image and video backgrounds, per-device scroll length and alignment, typography, editor diagnostics, static-by-default editor preview with an opt-in live animation. Same scene schema, validator, renderer and engine as the block. `frontend.js` now exposes a small API and per-device scroll length. The ZIP builder gained `--store`, `--src`, `--out`; CI now proves the ZIP is byte-identical on every platform (`docs/PACKAGING.md`). PRO Elements evaluated and not installed (`docs/PRO-ELEMENTS-EVALUATION.md`). Details: `docs/ELEMENTOR-COMPATIBILITY.md`.

### WordPress plugin 0.3.0 (Phase 4B: visual builder, presets, import/export, HTML bridge)
Scene schema **version 2** (layer names, hidden layers, per-device scroll length; version 1 still valid and normalised). A framework-free **visual timeline** shared by the block editor and the Elementor panel (drag, keyboard and number-box alternatives, overlap display, device preview, undo/redo in Elementor), **canvas text editing**, **11 built-in presets** and user presets, **import/export** of validated, versioned scene files, a **standalone HTML export**, a REST API (`scroll-craft/v1`), a Scroll Craft > Library admin page, Elementor global colours, and Elementor controls for the timeline and library. The engine, the classic skill and the standalone HTML Edition are untouched (golden hashes unchanged). Details: `docs/SCENE-EXCHANGE.md`, `docs/DEVELOPER-GUIDE.md`.

### WordPress plugin 0.4.0 and engine 1.0.0 (Phase 5)
Canonical engine 1.0.0 (`packages/engine`): shared scheduler and listener hub, lazy mounting, off-screen suspension, detach cleanup, live reduced-motion, `seek`/`refresh` API, per-element easing and effects. The classic engine CSS and default behaviour stay identical to upstream 0.3.1 (pinned by tests). Scene schema **version 3** (layouts, picture and number layers, easing, effects, inline marks) with a minimal-version save for rollback. Block editor live preview in a sandboxed frame. 10 new presets. Accessibility fixes (theme heading colour override, preset contrast, focus indicator). New optional plugin `wordpress/scroll-craft-ai/`. New tooling: engine tarball (`tools/engine-dist.mjs`), mutation runner (`tools/mutation`), performance harness (`tests/perf`, `tools/perf-*.mjs`, `lighthouserc.cjs`), cross-browser CI job. New dependencies: `axe-core` 4.14.1, `@lhci/cli` 0.17.0 (separate lockfile). `wordpress/composer.lock` is now tracked.

### Release candidate: core 1.0.0-rc.1, AI add-on 0.5.0-rc.1, engine 1.1.0-rc.1, HTML Edition 0.4.0-rc.1 (Phase 6)
- **Engine 1.1.0:** clip gate (a section's video is not fetched while the page loads; first scroll or a few seconds after load releases it). Same API, same data attributes.
- **WordPress plugin:** "Start here" admin screen (`includes/class-welcome.php`) with a self-check and a draft demo page; per-user and per-site preset limits; timeline rows stack in narrow containers; `.pot` template and Domain Path; no database or schema changes (scene formats 1 to 3 unchanged).
- **AI add-on:** durable atomic ledger (two tables) for tokens, limits, spend and audit; pinned-connection transport; usage view; uninstall drops the tables; core-version check without early translation calls.
- **Tooling and CI:** `tools/release-manifest.mjs`, `tools/sbom.mjs`, `tools/build-historic-zips.mjs`, `tests/wp/upgrade-matrix.mjs`, `tests/wp/closeout.mjs`, `tests/wp/screenshots.mjs`, `tests/versions.test.mjs`, `.github/workflows/quality.yml` (lint, audit, accessibility, performance, Lighthouse, mutation, reproducible packages); mutation set extended to the AI add-on and the clip gate (96 mutations).
- **Docs:** `USER-GUIDE`, `TROUBLESHOOTING`, `UPGRADE-AND-ROLLBACK`, `DISTRIBUTION`, `VERSIONING`, `SUPPORT-POLICY`, `LEGAL-REVIEW`, `SECURITY-REVIEW-1.0.0-rc.1`, `RELEASE-CHECKLIST`, `RELEASE-NOTES-1.0.0-rc.1`, `RELEASE-READINESS-1.0.0-rc.1`, `legal/` (SBOM and licence inventory).
- Upstream MIT notice and the original author's attribution are untouched (`docs/LEGAL-REVIEW.md`).

### New tests, tools and workflows
- Tests added in 0.3.0: `timeline.test.mjs`, `wp-html-export.test.mjs`, `error-compare.test.mjs`, `tests/wp/seed/test-library-security.php`, `tests/wp/editor-visual.mjs`, `tests/wp/block-editor.mjs`, PHP exchange/preset/export tests.
- Tests: `wp-renderer.test.mjs`, `php.test.mjs`, `wp-zip.test.mjs`, `browser-required.test.mjs`, `scene-schema.test.mjs`, `tests/wp/wp.test.mjs` (26 tests against real WordPress, run only in CI), PHP runner `tests/php/`, media fixtures `tests/fixtures/media/` (synthetic, generated with ffmpeg).
- Tools: `tools/build-wp-zip.mjs` (`npm run wp:zip`), `tools/wp-env-config.mjs`.
- Workflows: `ci.yml` (now requires browser and PHP where expected) and new `wordpress.yml` (PHPCS, PHPStan, wp-env on WordPress 6.6.2/PHP 8.2 and latest/PHP 8.3, Elementor Free, Plugin Check). Actions are SHA-pinned.
- Dev tooling pins: `@wordpress/env` 12.3.0 (needs Node 22.13+), PHPCS 3.13.6, WPCS 3.4.1, PHPStan 2.1.17 (older PHPCS/WPCS releases are blocked by Composer security advisories).

## rc.2 (2026-12-14): showcase findings

- **Engine CSS (the only change to upstream's classic stylesheet):** inside `@media (max-width: 860px)` one rule, `.sc-copy--center { translate: 0 -50%; }`, so centred copy no longer keeps its horizontal half-width shift while the same media query sets both inline edges. Everything else in the stylesheet is byte-identical to upstream 0.3.1; `tests/engine.test.mjs` checks both facts (the rule is present, and the stylesheet without it hashes to upstream's) and `tests/engine-copy-position.test.mjs` proves the bug is detected by real text rectangles. Engine version `1.1.0-rc.2`, HTML Edition `0.4.0-rc.2`.
- **WordPress plugin only (not in the HTML Edition or the engine):** scene format 4 (design, typography, background intent, grouping, placement, stat prefix), the renderer and plugin stylesheet rules for it, the Elementor controls, block-editor panels, exchange fidelity, the Elementor still view and preview button, video guidance. These add no animation engine and no library; they are CSS classes and custom properties written only when a scene sets an option.
- **Tooling:** `tools/optimise-scroll-video.sh`, `showcase/tools/measure-video-seek.mjs`, `showcase/tests/clip-check.mjs`; WCAG text-spacing, target-size and reflow tests; ZIP hygiene test.

## 1.0.0 (2026-12-15): final validation

- **Engine JavaScript (a change to upstream's classic engine, shared by both editions):** when the browser cannot decode a scroll-controlled clip, the video's `error` is handled: the clip is marked failed, its blob URL released, and the reveal timer no longer shows the dead `<video>` over the cover picture. Upstream's classic engine has the same code path; the fix is generated into the HTML Edition copy too (`npm run engine:build`).
- **Added file:** `plugins/nateherk-design/LICENSE.txt`, the upstream MIT notice, so the HTML Edition package carries it (earlier packages did not).
- Version strings only otherwise (1.0.0, engine 1.1.0, HTML Edition 0.4.0).

## Staying in sync with upstream

```bash
git remote add upstream https://github.com/nateherkai/scroll-craft.git
git fetch upstream
git merge upstream/main     # on a feature branch, then run: npm test
```
Expected conflict hotspots: `serve.mjs`, `kie.mjs`, `SKILL.md` frontmatter, `.gitignore`, the `npm i playwright-core` lines.

## 1.0.0-rc.3 (2026-12-16): the first-time experience

WordPress plugin only; **nothing changed in the engine, the scene format, the HTML Edition or upstream's files.** Added: `includes/class-studio.php` (Start here routing, Templates and Learn pages, Studio page, scene list columns, prefs route), `includes/class-templates.php` (nine categories, 12 new generic-text templates, the 21 built-in presets re-filed, SVG cards), `assets/studio.js`, `assets/studio.css`, `assets/admin.js`, `assets/admin.css`; the block editor script was split into reusable parts (`window.ScrollCraftParts`) without changing the block's saved format; the welcome page was rewritten; the activation notice and first-run redirect were added. Tests: `tests/wp/studio-flow.mjs`, `tests/studio-ux.test.mjs`, `tests/php/test-templates.php`. Bundled third-party assets: none added.
