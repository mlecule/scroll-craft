# Scroll Craft roadmap

Maintained fork of [nateherkai/scroll-craft](https://github.com/nateherkai/scroll-craft)
(MIT, © 2026 Nate Herk). Baseline: upstream `75d81f7` (v0.3.1).
Branch policy: all work lands on `development`. Nothing merges to `main` or ships
without an explicit decision by the maintainer.

This file is the plan. [docs/CHANGES-FROM-UPSTREAM.md](docs/CHANGES-FROM-UPSTREAM.md)
is the ledger of what has actually changed.

## 1. Goal: two editions, one repository, one engine

| | **HTML Edition** | **WordPress Edition** |
|---|---|---|
| What it is | The existing Claude Code plugin and skill that designs and builds standalone scroll-driven pages | A native, independently installable WordPress plugin with Gutenberg blocks and Elementor widgets |
| Who authors | Claude (or another coding agent) writing real HTML | A person, in the block editor or Elementor, with visual controls. No AI required |
| Output | Static HTML, CSS, JS, media | Server-rendered markup inside a WordPress page, enqueued assets |
| Distribution | `/plugin marketplace add` from this repo (path frozen) | A zip built by CI from `wordpress/`; later possibly WordPress.org or commercial |
| AI | Central to the workflow | Optional add-on, never required, never on by default |
| Shared | The animation engine (`scrollcraft.js` and `scrollcraft.css`) and the scene vocabulary (`data-sc-*`) | same |

Principles that apply to both editions:

1. The engine is the mechanism. It stays DOM-agnostic: it reads `data-sc-*` attributes from real markup and never builds a page from a config object (upstream's central design rule).
2. Existing HTML Edition behaviour, file paths and the Claude plugin install path do not change without a migration note.
3. Secure by default: least privilege, no unsolicited network calls, no secrets in the repo, every external input validated.
4. Accessible by default: reduced motion is a first-class path, never an afterthought.
5. Every phase has acceptance criteria and automated tests. A phase is done when its criteria pass in CI, not when the code exists.
6. **Beginner-first WordPress Edition.** The long-term objective is that someone with no coding skill, no Claude account and no AI credits can build a professional scroll animation using visual controls alone (presets, a visual timeline, sensible defaults, clear diagnostics when a theme gets in the way). Features that need code or AI are additions on top of that, never prerequisites.
7. **Decided targets.** WordPress 6.6+ and PHP 8.2+ initially. Elementor Free and PRO Elements supported without requiring Elementor Pro. All AI functionality optional. *Scroll Craft* is the working name; final commercial branding is decided later and must not be baked into code identifiers more than necessary.

## 2. Architecture evaluation

### 2.1 What the current repository imposes

| Fact | Consequence |
|---|---|
| `marketplace.json` points at `./plugins/nateherk-design`. A Claude Code plugin install copies that directory, and a plugin cannot rely on files outside its own root | The engine **must exist physically inside** `plugins/nateherk-design/skills/scroll-craft/engine/`. A shared folder at the repo root alone cannot serve the Claude plugin. *(Verified in Phase 2 by a real install, see `docs/PLUGIN-INSTALL-VERIFICATION.md`.)* |
| SKILL.md, references and every existing build refer to `engine/scrollcraft.js` and `scrollcraft.css` by name | File names, locations and the public API (`ScrollCraft.mount`) are frozen for the HTML Edition |
| `scrollcraft.css` styles `html`, `body`, `*`, `img/video/canvas/svg` and sets `:root` tokens globally; `data-sc-drift` writes the page background | Unusable as is inside a WordPress theme. A scoped build is a hard requirement of the WordPress Edition |
| Pinned acts use `position: sticky` and `overflow: clip` | Any theme or Elementor ancestor with `overflow: hidden/auto/scroll` silently breaks pinning (verified in Phase 2 tests; `overflow: clip` is fine). A `transform` on an ancestor does **not** break sticky, but it does break `position: fixed` descendants (grain, progress bar). Needs detection and documentation, not just CSS |
| `mount(root)` already scopes querySelectors to a root, registers in `ScrollCraft.instances` and has an idempotent `destroy()` (0.3.1) | Multiple independent sections per page are largely feasible already. Needs proof (tests) and shared-scheduler work, not a rewrite |
| Engine is one 62 KB hand-written IIFE with zero dependencies | Do not introduce a bundler or framework for the engine. A small Node build script is enough |

### 2.2 Options for sharing the engine

| Option | How | Verdict |
|---|---|---|
| A. Engine stays in the skill folder; WordPress build copies from there | No move at all | Works, but the WordPress Edition then depends on the Claude plugin tree, and engine changes need the skill's release cadence |
| **B. Canonical source in `packages/engine/`; build step emits generated copies into both consumers; CI fails on drift** | One source of truth, both editions self-contained, no symlinks | **Chosen.** Cost: generated files are committed (required by constraint 1) |
| C. Symlinks | Cheapest to write | Rejected. Break on Windows without privileges, and are dereferenced or dropped by plugin install and zip packaging |
| D. Published npm package or CDN-hosted engine | Cleanest long term | Deferred to Phase 5 (centralised engine). Needs a release process and offline behaviour decisions first |

### 2.3 Target layout

```
.claude-plugin/marketplace.json              unchanged
plugins/nateherk-design/                     HTML Edition. Path frozen
  skills/scroll-craft/engine/                GENERATED copy of the "classic" build (byte-identical to today's)
packages/engine/                             canonical engine source, build script, engine tests
  src/  scope-css.mjs  engine.mjs
packages/scene-schema/                       versioned JSON schema for a section ("scene") + validators
wordpress/scroll-craft-wp/                   WordPress Edition (working slug; final brand TBD)
  scroll-craft-wp.php  readme.txt  uninstall.php
  includes/  blocks/  elementor/  admin/  languages/
  assets/engine/                             GENERATED copy of the "scoped" build
tests/                                       repo-wide policy, security and smoke tests (exists today)
docs/  .github/workflows/
```

Two release artifacts come from one repo: the Claude plugin (served by git from
`plugins/nateherk-design`) and `scroll-craft-wp-<version>.zip` (built and attached
to a GitHub Release by CI, containing only `wordpress/scroll-craft-wp/`).

### 2.4 Architecture decision records

| ID | Decision | Why |
|---|---|---|
| ADR-1 | One repository, two editions, independent release artifacts | Shared engine and scene vocabulary; one issue tracker; avoids drift between forks |
| ADR-2 | `packages/engine` is the source of truth; consumers get generated copies; CI runs `engine:sync --check` | Satisfies the plugin-root constraint without duplication by hand |
| ADR-3 | The engine stays DOM-agnostic. The WordPress renderer is PHP and emits real markup with `data-sc-*` | Preserves the design rule that made the skill work; keeps pages server-rendered, indexable and cacheable |
| ADR-4 | A versioned **scene schema** (JSON) is the contract between editor UIs, PHP renderer, import/export and optional AI | One validated shape means Gutenberg, Elementor and AI cannot drift, and untrusted input has one choke point |
| ADR-5 | The WordPress core plugin contains **no AI code and makes no outbound requests**. AI lives in a separate optional add-on | Required for commercial and WordPress.org suitability, privacy, and the "no Claude needed" requirement |
| ADR-6 | Elementor integration uses only the Elementor **core** widget and control APIs. No dependency on Pro-only features (Motion Effects, Custom Attributes/CSS, Theme Builder, Loop) | Same widget must work on Elementor Free, PRO Elements and Elementor Pro |
| ADR-7 | Scoped styles: every selector prefixed by `.sc-root`, tokens on `.sc-root`, no rules on `html`, `body`, `*`; page-background drift becomes root-background drift in scoped mode; `overflow: clip`, never `hidden`, so sticky keeps working | Theme isolation without Shadow DOM, which would break theme typography, forms and accessibility tooling |
| ADR-8 | Structural moves are byte-identical and golden-tested: the generated `classic` engine must equal today's files until a change is deliberately approved | Protects existing builds and the Claude install |
| ADR-9 | Licensing: keep MIT for engine and skill with upstream attribution. WordPress Edition code is GPL-2.0-or-later compatible. Legal review before any commercial release | MIT is GPL-compatible; WordPress.org requires GPL-compatible code. Not legal advice |

### 2.5 Elementor and PRO Elements: what is known

- Third-party widgets register through Elementor's core `Widget_Base` and work on the free plugin. Elementor Free's own listing shows Custom CSS and Motion Effects as **Pro** features, so we must not depend on them.
- PRO Elements describes itself as a community-maintained derivative of Elementor Pro that enables its GPL features without activation. It is a separate project with its own release cadence and licence position, so it is a **test target**, not a dependency, and we make no support promise beyond tested versions.
- Elementor Pro's 2026 releases mention an "Atomic Editor". Whether legacy `Widget_Base` widgets and our editor preview behave identically under the atomic editor must be tested before Phase 4 is considered done. This is an open risk.
- Elementor wraps content in its own containers. Pinned sections need those ancestors to avoid `overflow: hidden/auto` and `transform`. The widget ships a runtime check that reports the first offending ancestor in the editor.

## 3. Phases

Status legend: ✅ done on `development` · 🟡 in progress · ⬜ not started.

### Phase 1: Security and foundation (both editions) 🟡

Scope is deliberately limited to hardening and tooling. No behaviour of the skill's design workflow changes.

| # | Item | Status |
|---|---|---|
| 1.1 | Narrow pre-approved tools: no bare `Bash`; only the skill's own scripts via `${CLAUDE_SKILL_DIR}`; `kie.mjs` (spend) always prompts. Phase 2: bare `Write`/`Edit` replaced by `Edit(scrollcraft/**)`. `Read`, `Glob`, `Grep` remain pre-approved and unscoped (read-only; see limitations) | ✅ |
| 1.2 | Dev server: extension allowlist, dotfile/secret/manifest denylist, symlink containment, loopback Host check, GET/HEAD only, applies in `--lan` too | ✅ |
| 1.3 | Validate external URLs: https-only, host allowlist for downloads, redirect re-validation, size cap, timeout, media-extension only; verification browser refuses non-local targets without `--allow-remote` | ✅ |
| 1.4 | Content safety on by default (`nsfw_checker: true`); opt-out is explicit and warns | ✅ |
| 1.5 | AI generation entirely optional: `SCROLLCRAFT_DISABLE_GENERATION=1` kill switch, lazy key loading, `--dry-run`, SKILL.md says so | ✅ |
| 1.6 | Pinned, reproducible installs: exact versions, committed lockfiles, `npm ci`, pinned template for build folders | ✅ |
| 1.7 | Automated tests (`node --test`, no extra dependencies) and GitHub Actions (SHA-pinned, read-only token). Phase 2 matrix: Ubuntu Node 18/20/22/24, Windows Node 22, macOS Node 22 | ✅ (macOS and Node 24 results come from CI only) |
| 1.8 | MIT licence and attribution preserved, enforced by a test | ✅ |
| 1.9 | Document every change from upstream | ✅ |
| 1.10a | `shoot.mjs` and `worldflight-assert.mjs` block every off-origin request (also service workers and WebSockets) unless approved with `--allow-origin`; blocked requests are listed in `report.json` | ✅ |
| 1.10b | `device-diag.html` hardened: CSP, no `innerHTML`, no-referrer, refuses cross-origin clips | ✅ |
| 1.10c | Confirm kie.ai result-CDN hostnames against real responses and tighten the allowlist | ⬜ (needs a real kie.ai account; not done) |
| 1.11 | Node support documented and enforced: verification needs Node 20+, non-browser scripts run on 18+; `doctor.mjs` checks it | ✅ |

Acceptance criteria
- `npm test` passes on Ubuntu (Node 18, 20, 22) and Windows (Node 22) in CI.
- A request for `/.env`, `/.git/config`, `/package.json`, `*.pem`, a symlink leaving the root, or any path-traversal variant never returns 200, with and without `--lan`.
- With no key and no network, `kie.mjs ... --dry-run` succeeds and `SCROLLCRAFT_DISABLE_GENERATION=1` makes every generation command exit 2.
- No test, script or doc hard-codes `nsfw_checker: false`.
- LICENSE is byte-identical to upstream (hash test).
- `git diff 75d81f7 -- engine/` is empty: the engine is untouched in this phase.

Testing requirements: unit tests for URL and path policy; subprocess tests for CLIs; a real-browser smoke test of `shoot.mjs` against a page built on the real engine; repo-policy tests (permissions, pins, secrets scan, manifests).

### Phase 2: Shared engine foundation 🟡

Prerequisite for everything WordPress. Still no WordPress code.

| # | Item |
|---|---|
| 2.1 | Verify the plugin-root assumption with a real install | ✅ Done with Claude Code 2.1.346 on Linux. Re-runnable: `npm run verify:install` |
| 2.2 | Canonical engine in `packages/engine/src`; `engine:build` / `engine:check`; generated copies in both editions; CI drift check; golden hash of the classic CSS | ✅ (the classic **CSS** is byte-identical to 0.3.1. The classic **JS** deliberately changed, see CHANGES-FROM-UPSTREAM; classic *behaviour* is A/B tested against the 0.3.1 file) |
| 2.3 | Scoped mode: generated `scrollcraft.scoped.css`, `mount(root, { scoped })`, `.sc-root` auto-detection, nothing written to `html`/`body`, no-JS fallback, selector audit | ✅ |
| 2.4 | Multi-instance: independent progress/drift/destroy, idempotent mount per root, `mountAll()`, cross-instance re-measure ("settle"). **Not done:** one shared rAF scheduler and one set of window listeners (each instance still has its own) | 🟡 |
| 2.5 | Lazy mounting: an instance only runs while its root is near the viewport | ⬜ deferred |
| 2.6 | Engine browser tests (see Phase 2 results) | 🟡 pin and flow covered; video scrub and pan are not exercised in scoped hosts |
| 2.7 | Scene schema v1 (`packages/scene-schema`) | ⬜ not part of this pass |
| 2.8 | Accessibility foundations: reduced-motion verified, no-JS fallback, keyboard focus reaches cues inside pinned acts (fixed in the shared engine, see below), `diagnose()` | ✅ foundations only; full WCAG audit is Phase 5 |

Acceptance criteria
- Classic CSS is byte-identical to the pre-phase file and classic JS behaves identically to it on the A/B fixture; all Phase 1 tests still pass.
- Two scoped sections on one test page animate independently, and the host page's `html`/`body` computed styles are unchanged after mounting.
- Scoped CSS contains no selector that can match outside `.sc-root` (automated selector audit).
- A deliberately broken ancestor (`overflow: hidden`) is detected and reported.
- Scene schema rejects unknown attributes, out-of-range numbers and markup injection in fixtures.

#### Phase 2 results and known limitations

Executed locally (Linux, Chromium via Playwright, Node 22): static engine tests, 24 real-browser engine tests, guard/diag/isolation tests. See `docs/CHANGES-FROM-UPSTREAM.md` for the full list and the CI run for the cross-OS results.

- **Simulated hosts only.** WordPress block theme, classic theme and Elementor (Free flex container, legacy section, boxed/full) are hand-written approximations in `tests/support/fixtures.mjs`. No real WordPress, theme or Elementor was installed or run. A real-host test with `wp-env` is a Phase 3 gate.
- **Chromium only.** No WebKit or Firefox runs. Safari-specific behaviour (iOS video scrub, `overflow: clip` support on old versions) is untested.
- **Video scrub path** (`data-sc-scrub`) is not covered by the A/B or host tests.
- **Worldflight** is unsupported in scoped mode (skipped with a console warning).
- **Reduced motion** is read once at load (unchanged from upstream); toggling the OS setting needs a reload.
- **No-JS fallback** relies on `@media (scripting: none)`. It is tested in Chromium; older browsers that lack the media feature keep cues hidden when scripts fail. A server-side fallback is a Phase 3 item.
- **Engine JS-load failure** in classic mode still leaves cues hidden (unchanged).
- **Shared scheduler and lazy mounting** (2.4 remainder, 2.5) are deferred. Several instances each run their own rAF loop; fine for a handful of sections, wasteful for many.
- **`allowed-tools` runtime matching** (e.g. that `Edit(scrollcraft/**)` and `${CLAUDE_SKILL_DIR}` rules match as intended in a live session) could not be verified without an interactive session. Rules fail safe: an unmatched rule means a prompt.
- **Keyboard fix is a behaviour change in the classic engine too.** Focusing a link inside a late cue of a pinned act used to leave focus on an invisible element (reproduced against upstream 0.3.1). The engine now scrolls to the cue's window. It only acts in a situation that was previously broken.

Node support: 20, 22 and 24 run everything. Node 18 (end of life) runs the non-browser scripts and tests; browser tests skip because the pinned Playwright needs Node 20+. macOS and Windows are covered in CI only.

### Phase 3: WordPress Edition MVP ⬜ (do not start before Phase 2 passes)

| # | Item |
|---|---|
| 3.1 | Plugin skeleton: header, text domain, minimum WordPress and PHP versions, activation checks, `uninstall.php` that removes only its own data |
| 3.2 | Asset loading: register scripts and styles once, enqueue only on pages that contain a section, `defer` strategy, versioned by file hash, no CDN, no inline user-controlled script |
| 3.3 | Renderer: scene → markup in PHP, strict sanitising on save and escaping on output, uses real headings and paragraphs from inner content |
| 3.4 | Gutenberg dynamic block (`block.json`, apiVersion 3) with InnerBlocks for content and Inspector controls; works in classic and block themes; editor preview shows a static frame with a progress slider |
| 3.5 | Shortcode `[scroll_craft id="…"]` and PHP function for classic themes and page builders without block support |
| 3.6 | Multiple independent sections per page, with unique IDs and per-section mounting |
| 3.7 | Reduced-motion and no-JS fallbacks rendered server-side (posters and static layout) |
| 3.8 | Quality gates in CI: PHPCS (WordPress standards), PHPStan, PHPUnit, WordPress Plugin Check, Playwright on `wp-env` |

Acceptance criteria
- Installs and activates from a zip on a clean WordPress (current and previous major) with no notices, warnings or console errors.
- Plugin Check reports no errors; PHPCS clean; no unescaped output (audited by test).
- A page with three sections loads one copy of the engine and each section behaves independently.
- With JavaScript disabled and with reduced motion, content is complete and readable.
- A user without `unfiltered_html` cannot cause script injection via any field (tested with hostile fixtures).
- Deactivating leaves no front-end output; uninstalling removes plugin options and content it created.

### Phase 4: Elementor and visual controls ⬜

| # | Item |
|---|---|
| 4.1 | Elementor widget using core APIs only: content controls, per-section style and motion controls, editor re-init through `frontend/element_ready` hooks |
| 4.2 | Compatibility matrix and tests: Elementor Free (current and previous), PRO Elements (current), Elementor Pro (current, licensed manual run). Includes the atomic-editor question in 2.5 |
| 4.3 | Ancestor diagnostic surfaced in the Elementor editor and block editor, with the one-click fix instructions per page builder |
| 4.4 | Visual timeline control: scrub a section's progress in the editor, adjust cue windows and spans by dragging, writes the scene schema |
| 4.5 | Presets and import/export of scenes as JSON (validated by the schema) |
| 4.6 | Optional bridge: export a WordPress scene as a standalone HTML Edition page |

Acceptance criteria
- Same scene renders equivalently from Gutenberg, Elementor Free, PRO Elements and shortcode.
- Widget works with Elementor's CSS print method set to both external file and internal embedding.
- No code path calls a Pro-only API (static check plus running on Free).
- Editing in the Elementor editor never leaves a pinned section stuck or double-mounted.

### Phase 5: Quality, optional AI and expansion ⬜

| # | Item |
|---|---|
| 5.1 | Accessibility audit to WCAG 2.2 AA (axe in CI plus manual keyboard and screen reader passes), pause control for motion, focus management on pinned sections |
| 5.2 | Performance budgets: no layout shift, video lazy-loaded with poster, `prefers-reduced-data`, mobile-specific clips, Lighthouse CI thresholds |
| 5.3 | SEO: content always in server-rendered HTML, no text baked into media, structured heading order, works with major SEO plugins and caching/minification plugins |
| 5.4 | Additional layouts for both editions (galleries, split stage, typographic poster, cutlist) driven by the scene schema |
| 5.5 | **Optional AI add-on** (separate plugin): exposes scene operations as WordPress Abilities/MCP tools if available, so Claude or any MCP client can create and edit scenes; same validation as human input |
| 5.6 | **Image provider abstraction** (kie.ai, others, or none): same safety rails as Phase 1 (host allowlist, content-safety on, size cap, kill switch); keys only via constants or environment, never stored in plain options |
| 5.7 | Centralised engine distribution (npm and a versioned file shipped by the plugin), with a documented update path so fixes reach all sites |

Acceptance criteria
- Zero axe violations on the reference pages; reduced-motion path covered by tests.
- Lighthouse performance and accessibility thresholds met on a mid-range mobile profile.
- Core plugin passes every test with the AI add-on absent, and makes zero outbound requests (network-blocked test).
- Provider calls without a key, with generation disabled, or to a non-allowlisted host fail closed.

### Phase 6: Distribution and commercial readiness ⬜

- Legal review: licence composition (MIT engine inside a GPL-compatible plugin), third-party inventory, trademark use ("for Elementor" naming rules, upstream name and branding), privacy statement.
- Packaging: reproducible zip from CI, signed release, update mechanism choice (WordPress.org, self-hosted updater, or a commerce platform).
- Support policy and compatibility statement per tested version.

Acceptance criteria: a clean-room install from the released zip passes the full Phase 3 and 4 test suites; legal sign-off recorded; SBOM published.

## 4. Dependencies

| Item | Needed by | Notes |
|---|---|---|
| Node 20+ (18 for non-browser scripts only) | tests and scripts | CI covers 18, 20, 22, 24 |
| `playwright-core` 1.66.0 (exact) | verification harness, browser tests | Pinned in root and build template |
| Chrome, Chromium or Edge | harness, smoke and browser tests | Present on GitHub runners |
| Full ffmpeg | HTML Edition encoding and contact sheets | Not needed for tests |
| PHP 8.2+ and WordPress 6.6+ (decided; enforced by plugin headers, an activation check and CI on exactly those versions) | Phases 3 to 6 | Not changed without an ADR |
| `@wordpress/env`, PHPCS, PHPStan, PHPUnit | Phase 3 CI | Pin exact versions when introduced |
| Elementor Free, PRO Elements, Elementor Pro licence | Phase 4 | Pro cannot be redistributed in CI; manual licensed run |
| kie.ai account | optional, HTML Edition and AI add-on | Never required |

## 5. Risks and open questions

1. ~~Plugin-root assumption~~ proven in Phase 2 (`docs/PLUGIN-INSTALL-VERIFICATION.md`). Re-run `npm run verify:install` after any change to the marketplace layout or Claude Code upgrade.
2. **Elementor atomic editor** may change how legacy widgets preview. Test early in Phase 4.
3. **PRO Elements** is community-maintained and its licence position is not ours to judge. Treat as best-effort compatibility.
4. **kie.ai result hostnames** are not part of a documented contract. The default download allowlist (`kie.ai`, `redpandaai.co`, `aiquickdraw.com`) is extendable with `SCROLLCRAFT_DOWNLOAD_HOSTS` and should be confirmed against real responses.
5. **Upstream drift.** Add `upstream` as a remote and merge on a schedule. Hotspots: `serve.mjs`, `kie.mjs`, `SKILL.md` frontmatter, `.gitignore`.
6. **Windows-only history.** Upstream was only run on Windows. CI covers Ubuntu, Windows and macOS (macOS and Node 24 are verified by CI only).
7. **Branding and trademark** for any commercial release (Phase 6).
8. **Page-length and media weight** for nonprofit and mobile audiences. Budgets in 5.2.

## 6. Working agreements

- Branches: `development` is integration. Feature branches optional. `main` only by explicit maintainer decision.
- Every change updates `docs/CHANGES-FROM-UPSTREAM.md`.
- No dependency is added without an exact pin, a lockfile entry and a note in section 4.
- Security-relevant behaviour is covered by a test before it is changed.
