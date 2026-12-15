# Release readiness report: Scroll Craft 1.0.0-rc.1

Date of the evidence: 2026-12-14. Branch `development`. Nothing was merged to `main`, published, released, submitted to WordPress.org or deployed, and no client site was touched. **Release authorisation belongs to the owner.**

## 1. Recommendation per component

| Component | Version | Recommendation |
|---|---|---|
| Scroll Craft WordPress plugin | 1.0.0-rc.1 | **Ready for a limited, owner-supervised pilot** on sites the owner controls. Not recommended for a public 1.0.0 until the owner decisions in section 10 are made and a human accessibility and real-device pass is done. |
| Scroll Craft Engine | 1.1.0-rc.1 | **Ready** to ship with the plugin and HTML Edition (same file in both). |
| HTML Edition (Claude Code plugin) | 0.4.0-rc.1 | **Ready for the owner's own use**; unchanged apart from the engine and version. |
| Scroll Craft AI add-on | 0.5.0-rc.1 | **Keep optional and experimental.** Safeguards are tested and the blockers from the 0.4.0 review are closed, but nothing has ever been run against a real provider. Ship only with the "experimental" label, or run a supervised live test first with a throw-away key and a low provider-side spending limit. |

## 2. Functionality

Block, shortcode and Elementor widget share one scene format (versions 1 to 3, 12 layouts, presets, import/export, HTML export, visual timeline). New in this candidate: Start-here screen and demo page, clip gate (engine 1.1.0), preset quotas, narrow-panel timeline, translation templates, and the hardened optional AI add-on. Details: `docs/RELEASE-NOTES-1.0.0-rc.1.md`.

## 3. Security

Findings A1, A2, A3 and L1 from the 0.4.0 review are fixed and tested; no new high or medium finding; residual risks and owner decisions are in `docs/SECURITY-REVIEW-1.0.0-rc.1.md`. This is the developer's own review, not an independent audit. Dependency audits: 0 advisories (npm in four trees, composer). Mutation testing: 96 mutations, 93 killed, 0 survived, 2 equivalent (the full run found one regression, now fixed and re-killed; `docs/MUTATION-RESULTS-rc1.md`).

## 4. Performance

Benchmarks: same machine, same pages, equivalent configurations, engine 1.0.0 versus 1.1.0 (`docs/PERFORMANCE.md` section 10, `docs/perf/eq-*.md`). Deterministic results are separated from timings.

- Hero video requests at load: 1 before, **0** now (desktop and mobile). Desktop hero transfer at load: 232 KB before, 138 KB now.
- Deterministic invariants (request order, listener counts, leaks, bytes, layout shift): 56 checks, 0 violations. Relative to 1.0.0: 158 checks, 1 violation, a timing-class `idle-script` figure on the desktop hero page (0.668 ms/s against a 0.536 limit) caused by the clip gate opening three seconds after load; it is explained in section 10 and not hidden.
- Desktop many-layer busy time: 6.63 % (1.0.0) versus 6.62 % (1.1.0); the 0.3.0 figure was 4.0 %. The rise is style recalculation per frame (0.24 to 0.49 ms) traded against fewer animation callbacks per frame (8.3 to 1.0). Identical in 1.0.0 and 1.1.0; documented and accepted, **not fixed**.
- Mobile dropped frames, `media` case: 1.41 % to 0.94 %, spread above 290 %: noise-level, no conclusion drawn.
- Not done: mobile-specific video or image choice in the WordPress editions, editor responsiveness with very large scenes (the validator caps a scene at 12 pieces).

## 5. Compatibility

See `docs/COMPATIBILITY.md` (Phase 6 closeout). Run: WordPress 6.6.2, 6.8.13, latest; PHP 8.2, 8.3, 8.4 in CI and 8.5.13 locally; Elementor Free 3.28.4 and current (4.4.3); Autoptimize, WP Super Cache, Yoast SEO, Rank Math, All in One SEO; multisite; Elementor internal and external CSS; Chromium, Firefox and WebKit. **Not run:** real Safari, physical devices, screen readers, Elementor Pro and PRO Elements (not installed; owner approval required; nothing purchased).

## 6. Accessibility

WCAG 2.2 AA is the target. **No conformance claim is made.** Automated axe, keyboard, focus, reflow, reduced-motion and forced-colours evidence is in `docs/ACCESSIBILITY.md` section 5, including criteria that were **not** tested (1.4.12 text spacing, 2.5.8 target size) and the human work still open (screen readers, voice control, real-device zoom).

## 7. Tests

| Suite | Result |
|---|---|
| `npm test` (required PHP and browsers; Windows 11, Node 24) | 419 tests: 379 passed, 1 failed, 39 skipped. The one failure was an `EBUSY` file lock on Windows in a test that edits a generated file while other tests read it; it passes alone and was made to retry on `EBUSY`. The 39 skips are the tests that need a WordPress environment (38) and one that needs symlinks. (An earlier full run: 378 passed, 0 failed, 39 skipped.) |
| Core PHP unit tests (simulated WordPress, PHP 8.3) | 807 passed, 0 failed |
| AI add-on PHP unit tests | 537 passed, 0 failed (stable over 12 runs) |
| Real WordPress, AI add-on (`test-ai-addon.php`, `test-ai-ledger.php`, `test-ai-transport.php`) | 52/52 and 15/15 (parallel processes) on PHP 8.3 and on PHP 8.5; the local-TLS transport suite (`test-ai-transport.php`) runs in the CI matrix |
| Upgrade and rollback, exact historic ZIPs, wp-env | 30/30 (PHP 8.3 and PHP 8.5) |
| `closeout.mjs` (clean install, mixed, uninstall, Elementor CSS, caching and SEO plugins) | 32/32 (PHP 8.3); 19/19 without third-party plugins on PHP 8.5 |
| `multisite.mjs` | 17/17 |
| Shared lab | library security 65/65; editor lifecycle 27/27; editor visual 21/21; block editor 15/15; widget matrix (theme `ipsum`) 41 checks, 0 failed |
| Mutation | 96 mutations: 94 killed, 0 survived, 2 equivalent (corrected in rc.2) |
| Lint and static analysis | PHPCS and PHPStan clean for the core and, separately, the add-on; Plugin Check clean for both |

## 8. Continuous integration

Read from the GitHub job logs for commit `4ba3dd3` on `development` (the last commit that touched shipped code; later commits change documentation and one test helper only):

| Workflow | Result |
|---|---|
| WordPress edition | **all 6 jobs green**: PHPCS and PHPStan; WordPress 6.6.2 + PHP 8.2 + Elementor 3.28.4; 6.8.13 + PHP 8.4 + Elementor 3.28.4; latest + PHP 8.3 + Elementor 3.28.4; latest + PHP 8.3 + current Elementor; latest + **PHP 8.4 + current Elementor** (no warm-up hiding a first-render problem); each includes the upgrade and rollback matrix, Plugin Check for both plugins, and the AI add-on suites |
| Quality gates | green: AI add-on lint and static analysis, dependency audits and SBOM check, accessibility, **performance (same-runner base versus head, 34 minutes)**, Lighthouse, security mutation tests, reproducible packages on Ubuntu and Windows. **macOS package job: not run to completion on this commit** (see below). The full mutation run is weekly by design and was run locally instead (section 3). |
| CI | green: Node 18, 20, 22, 24 on Ubuntu, Node 22 on Windows, Firefox and WebKit on Ubuntu. **macOS jobs (Node 22 test, WebKit, byte-identical ZIP check) were cancelled by GitHub** ("job was not acquired by Runner of type hosted") on this commit and on two re-runs. |

The macOS cancellations are a GitHub-hosted-runner capacity problem, not a test result. macOS did pass on earlier commits of this candidate: Node 22 on macOS on `b677821` and the reproducible-package job on macOS on `3e6c755`. They have **not** been confirmed on the final commit, and the cross-platform byte-identity job depends on them, so it was skipped. Re-run them before release (`gh run rerun <id> --failed`).

Failures found and fixed on the way (not hidden): a pre-release version string broke an asset-version test; Elementor "latest" used a download name that installs nothing; phpcs findings in the AI add-on and the new Start-here screen; a test that no longer exercised anything after the clip gate (found by mutation testing); the editor tests' login step timing out on a busy runner on the 6.6.2 cell (now waits for the redirect, not the dashboard, and reports what the page shows on failure).

## 9. Packages (local, not published; `dist/release/`)

| File | Bytes | SHA-256 |
|---|---|---|
| `scroll-craft-wp-1.0.0-rc.1.zip` | 180411 | `092cdc630a7bfc49d36a67eb5f4ded2a4db50e09f79390c464ea0fee7623ab79` |
| `scroll-craft-ai-0.5.0-rc.1.zip` | 69147 | `988453ff4f61952bd16155165a2af73ae3ad7c69e36e4aef5d169bf01b53adde` |
| `scroll-craft-engine-1.1.0-rc.1.tgz` | 38333 | `d06b04eb172bc6c76fd7300e24d611f4bcb8d81aa10fa6e4895cfa1f67b6e267` |
| `scroll-craft-html-0.4.0-rc.1.zip` | 181575 | `1e35807b51562d22fa38dd6159babb6d13d7b3bb3ac6c376413854ca6b293a04` |

`release-manifest.json` and `SHA256SUMS` are generated next to them; `node tools/release-manifest.mjs verify` passes, and a one-byte change to a package makes it fail (tested). The packages are byte-identical on Linux, Windows and macOS in CI when that job runs. The manifest is not signed (owner to choose a key).

## 10. Owner decisions outstanding

Product name and WordPress.org-compliant slug (`scroll-craft-wp` is not acceptable there; rename and migration plan in `docs/LEGAL-REVIEW.md`, not executed); Elementor trademark wording; legal review of flagged licences (`docs/legal/THIRD-PARTY-LICENSES.md`); distribution channel, pricing and licence terms (`docs/DISTRIBUTION.md`); signing key and hosting; support policy; keeping external AI providers experimental or testing one live; PRO Elements (SC-07: not installed); permission to merge, tag and publish.

## 11. CI results and blockers

- **macOS CI jobs unconfirmed on the final commit** (runner capacity), see section 8. Not a code failure.
- **No live AI provider test.** External providers stay experimental.
- **No human accessibility, screen-reader, real-device or real-Safari testing.**
- **Mobile-specific video selection and large-scene editor responsiveness not done.**
- **Owner decisions** (section 10) block any public release; they are not engineering blockers.
- The packages are not signed.
