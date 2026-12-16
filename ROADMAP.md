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
| ADR-10 | **Progressive enhancement is enforced in CSS, not hoped for in JS.** In scoped mode the hiding rules (`[data-sc-cue]`, `[data-sc-in]`, `[data-sc-stagger] > *`) apply only under `.sc-root.sc-ready`, and the engine adds `sc-ready` only after it has measured. Mount failures call a fail-safe that restores visibility. The classic CSS is untouched | Replaces the Phase 2 `@media (scripting: none)` rule, which did nothing for script-load or script-init failure and relied on a newer media feature. Verified with JS disabled, engine blocked, and engine throwing during init |
| ADR-11 | **Scenes are stored as a non-public custom post type** (`scroll_craft_scene`) whose content is one Scroll Craft Section block. The shortcode `[scroll_craft id]` renders that block through the same code path as the block | One editor (the block editor) for both entry points; revisions, export, permissions and trash come from core; no custom tables. Only published, non-password-protected scenes render for visitors |
| ADR-12 | **Validation happens at render time**, in one choke point, against the closed scene schema, in addition to the editor's light client-side warning. Invalid scenes render nothing for visitors and an error list for people who can edit. The renderer escapes again and re-checks colours | Content can reach the database without passing the editor (imports, `unfiltered_html` users, other plugins). Tested with hostile scenes inserted directly |
| ADR-13 | **Media is referenced only by Media Library attachment ID**; the renderer looks up and type-checks the attachment (images jpeg/png/gif/webp/avif, video mp4/webm). There are no media URLs in a scene | Removes URL injection and remote-media risk; a deleted attachment degrades to no media |
| ADR-14 | **The scenes REST controller requires `edit_posts` for every read.** Core's default controller lets anyone list the published posts of a non-public type that has `show_in_rest` | Found by the real-WordPress test, not by review; see Phase 3 results |
| ADR-15 | Block editor script is plain JavaScript with no build step; block `apiVersion` 3; the editor preview is static | No npm toolchain to ship or audit for the MVP; the visual timeline (Phase 4.4) is the point at which a build step may be justified |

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

### Phase 2: Shared engine foundation ✅ (closed out in the Phase 3 pass)

Prerequisite for everything WordPress. Still no WordPress code.

| # | Item |
|---|---|
| 2.1 | Verify the plugin-root assumption with a real install | ✅ Done with Claude Code 2.1.346 on Linux. Re-runnable: `npm run verify:install` |
| 2.2 | Canonical engine in `packages/engine/src`; `engine:build` / `engine:check`; generated copies in both editions; CI drift check; golden hash of the classic CSS | ✅ (the classic **CSS** is byte-identical to 0.3.1. The classic **JS** deliberately changed, see CHANGES-FROM-UPSTREAM; classic *behaviour* is A/B tested against the 0.3.1 file) |
| 2.3 | Scoped mode: generated `scrollcraft.scoped.css`, `mount(root, { scoped })`, `.sc-root` auto-detection, nothing written to `html`/`body`, no-JS fallback, selector audit | ✅ |
| 2.4 | Multi-instance: independent progress/drift/destroy, idempotent mount per root, `mountAll()`, cross-instance re-measure ("settle"). **Not done:** one shared rAF scheduler and one set of window listeners (each instance still has its own) | 🟡 |
| 2.5 | Lazy mounting: an instance only runs while its root is near the viewport | ⬜ deferred |
| 2.6 | Engine browser tests (see Phase 2 results) | 🟡 pin, flow, no-JS, script-load and init failure, keyboard covered. Pan is still not exercised in scoped hosts; video scrub is covered only at the fetch level (see Phase 3 limitations) |
| 2.7 | Scene schema v1 (`packages/scene-schema`): closed-world JSON schema, JS and PHP validators run against the same ~66 valid/invalid fixtures | ✅ |
| 2.8 | Accessibility foundations: reduced-motion verified, no-JS fallback, keyboard focus reaches cues inside pinned acts (fixed in the shared engine, see below), `diagnose()` | ✅ foundations only; full WCAG audit is Phase 5 |

Acceptance criteria
- Classic CSS is byte-identical to the pre-phase file and classic JS behaves identically to it on the A/B fixture; all Phase 1 tests still pass.
- Two scoped sections on one test page animate independently, and the host page's `html`/`body` computed styles are unchanged after mounting.
- Scoped CSS contains no selector that can match outside `.sc-root` (automated selector audit).
- A deliberately broken ancestor (`overflow: hidden`) is detected and reported.
- Scene schema rejects unknown attributes, out-of-range numbers and markup injection in fixtures.

#### Phase 2 results and known limitations

Executed locally (Linux, Chromium via Playwright, Node 22): static engine tests, 24 real-browser engine tests, guard/diag/isolation tests. See `docs/CHANGES-FROM-UPSTREAM.md` for the full list and the CI run for the cross-OS results.

- **Simulated hosts** (`tests/support/fixtures.mjs`) remain in the engine tests, but real WordPress, real themes and real Elementor Free are now also tested in CI (Phase 3 results). The simulated hosts matched reality for the cases tested: both predicted that a plain container pins and that `overflow: hidden` breaks it.
- **Chromium only.** No WebKit or Firefox runs. Safari-specific behaviour (iOS video scrub, `overflow: clip` support on old versions) is untested.
- **Video scrub path** (`data-sc-scrub`) is not covered by the A/B or host tests.
- **Worldflight** is unsupported in scoped mode (skipped with a console warning).
- **Reduced motion** is read once at load (unchanged from upstream); toggling the OS setting needs a reload.
- **No-JS fallback** is now structural (ADR-10): hiding only applies once the engine has mounted. Tested with JavaScript disabled, the script blocked, and the script throwing during initialisation.
- **Engine JS-load failure** in classic mode still leaves cues hidden (unchanged).
- **Shared scheduler and lazy mounting** (2.4 remainder, 2.5) are deferred, as agreed for this pass. Several instances each run their own rAF loop; fine for a handful of sections, wasteful for many. Revisit before advertising pages with many sections.
- **`allowed-tools` runtime matching** (e.g. that `Edit(scrollcraft/**)` and `${CLAUDE_SKILL_DIR}` rules match as intended in a live session) could not be verified without an interactive session. Rules fail safe: an unmatched rule means a prompt.
- **Keyboard fix is a behaviour change in the classic engine too.** Focusing a link inside a late cue of a pinned act used to leave focus on an invisible element (reproduced against upstream 0.3.1). The engine now scrolls to the cue's window. It only acts in a situation that was previously broken.

Node support: 20, 22 and 24 run everything. Node 18 (end of life) runs the non-browser scripts and tests; browser tests skip because the pinned Playwright needs Node 20+. macOS and Windows are covered in CI only.

#### Phase 2 closeout (done in the Phase 3 pass)

| Item | Result |
|---|---|
| Redirect handling in `request-guard.mjs` | **A real bypass was confirmed**: Playwright's `route.continue()` does not re-route redirect hops, so an approved origin could redirect to an unapproved one and the second hop was fetched. The guard now follows redirects itself, hop by hop (max 10), requires every hop to be approved, and fails closed on a malformed or missing `Location`. Regression tests use two local servers. |
| Scoped-CSS containment audit | A selector starting with `.sc-root` is not automatically contained (`.sc-root + p`, `:is(.sc-root, body) p`). `selectorEscapes()` rejects sibling combinators after the root, non-root prefixes, `html`/`body`/`:root` mentions and sibling combinators inside `:is/:where/:not`. Negative tests cover each. |
| Browser tests silently skipping in CI | `SCROLLCRAFT_REQUIRE_BROWSER=1` turns a missing browser into a failure on every CI job except the documented Node 18 exception. `SCROLLCRAFT_REQUIRE_PHP=1` does the same for PHP on Ubuntu. |
| Versioned scene schema | `packages/scene-schema` v1 (see 2.7). |
| PHP minimum discrepancy | Section 4 said "PHP 7.4+ (target to confirm)". Corrected to **PHP 8.2+**, enforced by the plugin header, an activation check and CI on exactly PHP 8.2. |
| Progressive enhancement | ADR-10. |
| Backward compatibility with HTML Edition | The classic CSS is still byte-identical to 0.3.1 (golden hash), the A/B test against the 0.3.1 file still passes, and the installed-plugin verification is unchanged. The classic JS gained the fail-safe and the keyboard-focus fix; both only act in situations that were previously broken. |
| Deferred, as allowed | Shared scheduler, lazy mounting, extra browser coverage (WebKit, Firefox), optional AI provider verification (kie.ai hostnames, 1.10c). |

### Phase 3: WordPress Edition MVP ✅ implemented on `development`; see results and limitations below

Source: `wordpress/scroll-craft-wp/` (version 0.1.1, development build). Not merged to `main`, not released, not deployed.

| # | Item | Status |
|---|---|---|
| 3.1 | Plugin skeleton: header (WP 6.6+, PHP 8.2+, GPL-2.0-or-later, text domain), version gate that stays parseable on old PHP, activation check, non-destructive deactivation, `uninstall.php` that removes only its own option (saved scenes only with an explicit `SCROLL_CRAFT_WP_DELETE_DATA` constant) | ✅ |
| 3.2 | Assets registered once, enqueued only on pages that contain a section (early for blocks and shortcodes in post content, at render time otherwise), `defer`, footer, hash-versioned, no CDN, no inline user script | ✅ verified in real WordPress |
| 3.3 | Renderer: validated scene → markup in PHP with real `<h2>`–`<h4>`, `<p>`, `<a>`; escaped at output | ✅ (from the scene, not from inner content; see decision below) |
| 3.4 | Dynamic block `scroll-craft/section` (apiVersion 3), Inspector controls, Media Library pickers, static editor preview with a position slider. Works in a block theme and a classic theme | ✅ (**deviation:** a validated `scene` attribute instead of InnerBlocks, so arbitrary blocks cannot enter a section and there is one validation choke point. Revisit for Phase 4) |
| 3.5 | Shortcode `[scroll_craft id]` backed by scene posts, with a shortcode column in the scene list | ✅ (a PHP function for themes is not provided; `do_shortcode()` works) |
| 3.6 | Several independent sections per page, unique ids, per-section mounting | ✅ verified in real themes |
| 3.7 | Reduced-motion and no-JS fallbacks | ✅ (reduced motion: the engine never fetches the clip and the poster stays; no-JS: server-rendered static layout) |
| 3.8 | Quality gates in CI: PHPCS (WordPress standards + PHP 8.2 compatibility), PHPStan (level 6), WordPress Plugin Check, Playwright on `wp-env` | ✅ except **PHPUnit**: the PHP tests use a dependency-free runner (`tests/php/run.php`) instead, to avoid a Composer dependency for the unit layer; revisit if mocking needs grow |

Acceptance criteria and where each stands

| Criterion | Result |
|---|---|
| Installs and activates from a ZIP on a clean WordPress (current and previous major) with no notices, warnings or console errors | ✅ real WordPress 6.6.2 and 7.2 in CI; PHP diagnostics are checked on every request the tests make |
| Plugin Check reports no errors; PHPCS clean | ✅ with two documented, intentional ignores (slug contains "wp"; `Tested up to` moves with each WordPress release). PHPCS clean after one auto-fix pass. PHPStan clean |
| No unescaped output (audited by test) | ✅ for the renderer (hostile scenes rendered directly, bypassing validation, plus hostile scenes stored in the database). PHPCS escaping sniffs pass. Not a formal audit of every code path |
| Three sections load one copy of the engine and behave independently | ✅ real themes |
| JS disabled and reduced motion leave content complete and readable | ✅ |
| A user without `unfiltered_html` cannot cause script injection via any field | ✅ fixtures cover markup in text, `javascript:` links, unknown keys, style injection through colours, non-attachment media ids; scene validation runs at render, so even `unfiltered_html` users and direct database writes cannot inject |
| Deactivating leaves no front-end output; uninstalling removes plugin options and content it created | ✅ deactivation. **Uninstall removes only the plugin's option by default.** Scenes and pages are kept unless the owner opts in, which is a deliberate deviation from the original wording ("content it created") to avoid data loss |

#### Phase 3 results (what was run, and where)

Every claim below is tied to an executed run on commit `7ec6cab` or its parent. "Simulated" means WordPress functions or the host theme were stubbed or hand-written; "real" means an actual WordPress, theme, plugin and browser.

| Layer | What | Result |
|---|---|---|
| Static, real | PHPCS 3.13.6 + WPCS 3.4.1 + PHPCompatibilityWP 2.1.7 (testVersion 8.2-); PHPStan 2.1.17 level 6 with `php-stubs/wordpress-stubs` 6.8.1 | clean. PHPStan caught a real bug (a misnamed core method override) |
| Real WordPress, PHP, Plugin Check | `wp-env`: **WP 6.6.2 + PHP 8.2.36** (minimum) and **WP 7.2 + PHP 8.3.37** (latest stable at run time). Themes Twenty Twenty-Four 1.3 (block) and Twenty Twenty-One 2.4 (classic); Elementor Free 3.28.4; Plugin Check 2.2.0 | 26 of 26 tests pass on each, 0 skipped. Plugin Check: no findings except the two documented ignores |
| Real WordPress suite coverage | clean install and activation from the built ZIP; deactivate/reactivate; non-destructive uninstall; requirements check; assets absent on pages without a section and loaded exactly once with three sections; deferred, hash-versioned scripts; shortcode with published, draft, missing and wrong-type ids; five hostile scenes stored directly in the database; REST permissions for anonymous, subscriber, contributor, editor; both themes: three independent sections pinned, theme styles outside the section unchanged, desktop/tablet/mobile viewports; JS disabled and engine blocked; reduced motion; Media Library image and video attachments; the real Gutenberg editor (insert, edit through the Inspector, publish, front end shows the edit, no console errors); Elementor Free containers | ✅ |
| Unit, simulated | `tests/php/run.php`: 179 assertions (scene validator against the shared fixtures, renderer, escaping, block defaults). Run on PHP 8.3.6 locally and inside the CI containers on PHP 8.2.36 and 8.3.37 | ✅ |
| Browser, real renderer output in simulated hosts | `tests/wp-renderer.test.mjs`: the real PHP renderer, plugin CSS, `frontend.js` and engine in Chromium: three independent sections, desktop/tablet/mobile, JS disabled, engine fails to load, reduced motion, keyboard, theme isolation, diagnostics notice for editors only. Mutation-checked: disabling the no-JS CSS and the editor-only gate each make the tests fail | ✅ |
| Packaging | `tests/wp-zip.test.mjs`: reproducible ZIP, single top folder, no dev files, versions agree in four places, engine byte-identical to the canonical build, MIT notice with upstream attribution shipped, ABSPATH guards, no network or `eval` in shipped runtime code | ✅ |
| Main CI (`CI` workflow) | Ubuntu Node 18, 20, 22, 24; Windows Node 22; macOS Node 22 | all green. Counts (pass/fail/skip): Ubuntu 22 and 20: 185/0/26; Windows: 184/0/27; macOS: 173/0/38; Node 18: 137/0/74 (browser tests skip by design). The 26 skips on Ubuntu are the real-WordPress suite, which runs only in the `WordPress edition` workflow |

**Real findings that the real-WordPress run produced (none were visible in simulated tests):**
1. **The scenes REST API was readable by anonymous visitors.** Core lists the published posts of any `show_in_rest` post type even when `public` is false. Fixed with a controller that requires `edit_posts` (ADR-14). The first fix attempt overrode misspelled method names and did nothing; PHPStan flagged it and the real test confirmed the fix (anonymous now gets 401).
2. **`wp_insert_post()` needs slashed data.** Unslashed block JSON containing quotes is silently corrupted and the block falls back to its default scene, which made the first version of the hostile-content test vacuous. The test now asserts the hostile payload is actually stored.
3. Elementor Free 3.28.4, observed in the real DOM (shortcode widget): a **flex container (full or boxed)** and the **Canvas template** pin correctly; a container with **Overflow: Hidden** set does **not** pin (the content stays readable and editors see the diagnostic). Ancestors of the section in these layouts are `overflow: visible`, no transform, no containment.
4. Twenty Twenty-Four and Twenty Twenty-One: three sections pin and stay independent; no horizontal overflow at 1440, 820 and 390 px wide.
5. A pre-existing Phase 1 download test was flaky on Node 20 (a leftover `.part` file: `createWriteStream` opens its file asynchronously and could create it after the cleanup). Fixed by opening the descriptor synchronously.

#### Phase 3 closeout: Scroll Craft 0.1.1 (2026-12-13)

| Item | Result |
|---|---|
| Hello Elementor sticky bug (`.alignfull{overflow-x:hidden}` made the section a scroll container) | Fixed with `.scroll-craft.alignfull{overflow-x:clip;overflow-y:visible}`: scoped to the plugin's own root, no `!important`, no ancestor or theme setting overridden. An ancestor with Overflow: Hidden still breaks pinning (documented limitation, asserted by a test) |
| Horizontal overflow on Elementor pages (10 px full-width, 150 px boxed) | Cause: the shortcode renders the block with `alignfull`, and Hello sizes that 100vw with a negative margin, which is wrong inside an Elementor container. Fixed with `.elementor .scroll-craft.alignfull{width:100%;max-width:100%;margin-inline:0}`: the container decides the width. Measured 0 px overflow in the lab |
| Regression tests with the real Hello Elementor theme | Added to `tests/wp/wp.test.mjs` (theme pinned to 3.5.2 in `tools/wp-env-config.mjs`): block pages pin at three scroll positions, the theme rule is asserted present, the section is not a scroll container, an overflow:hidden ancestor is not overridden, and the Elementor layout test now runs under both Twenty Twenty-Four and Hello and asserts no horizontal overflow. **These run in CI (wp-env); the first CI result is recorded in the closeout report** |
| Gutenberg usability | Real-editor walkthrough; four defects fixed (empty-layer silent failure, anonymous layer names, no field hints, no pointer to the settings); remaining items listed in `docs/WORDPRESS-PLUGIN-LAB.md`. Inline text editing on the canvas is a Phase 4 candidate |
| PRO Elements | Vetted, **not installed**; unresolved provenance and supply-chain concerns, owner decision required (see lab record) |
| Tooling | ZIP builder is pure Node (`tools/zip-lib.mjs`): no `zip` CLI, same bytes on Windows and Linux, sorted entries, fixed timestamps, LF-normalised text; the ZIP test reads the archive with the same library so it now runs on Windows. `wp.test.mjs` runs wp-env through Node instead of `npx` (Windows). `.gitattributes` forces LF for plugin sources |
| Cancelled macOS CI job | The job ran to its 15 minute limit and was cancelled; its log had expired and could not be retrieved, so the cause is **not established**. The same code had passed on macOS one commit earlier, which points at a hang rather than a failure. CI now has a 12 minute step limit and, on Node 20+, a 240 s per-test limit, so a hang fails by test name |

#### Known limitations and unresolved items (Phase 3)

- **Manual tests not performed:** screen-reader pass (VoiceOver, NVDA), real iOS and Android devices, Safari and Firefox, visual review in the real editor beyond the automated insert/edit/publish check, a Gutenberg editor pass on the minimum WordPress version (the editor test runs in CI on both versions; no human looked at it), Elementor editor (the live Elementor editing UI was not driven; only front-end rendering of seeded Elementor pages), PRO Elements, Elementor Pro.
- **Video scrub is verified only at the contract level.** Playwright's Chromium has no H.264 decoder, so the clip is fetched (and not fetched under reduced motion) but frame-accurate scrubbing was not observed. A WebM fixture or a browser with codecs is needed.
- **Chromium only.** No WebKit or Firefox.
- **Elementor:** Free 3.28.4 only, through the shortcode. No native widget (Phase 4, not started). `Overflow: Hidden` on a container or section stops pinning; this is detected and explained to editors, not worked around.
- **No visual timeline, no presets, no import/export UI** (Phase 4). The editor preview is static.
- **A freshly inserted, untouched block renders its placeholder text** ("Your headline here") on the front end, as a default block does. Beginners must edit it before publishing.
- **Invalid or hand-corrupted block JSON falls back to the default scene** (WordPress behaviour), which shows the placeholder text.
- **PHPUnit is not used** (see 3.8). **Composer lock file is not committed** (tools pinned exactly in `composer.json`; the sandbox could not reach Packagist to generate one).
- **wp-env dev tooling has moderate `npm audit` findings** in its own transitive tooling (`glob`/`minimatch`/`rimraf`). It is never shipped and runs only against a disposable local environment.
- **Plugin slug contains "wp"** (`scroll-craft-wp`), which WordPress.org does not allow. Irrelevant for private distribution; rename before any directory submission (Phase 6). `Tested up to` is 7.2 and must be bumped at each WordPress release.
- **Local sandbox limits** (not a plugin issue): the development sandbox cannot reach `downloads.wordpress.org`, `api.wordpress.org`, Packagist or Docker registries, so all real-WordPress, PHPCS, PHPStan and Plugin Check runs happen in GitHub Actions. To run them locally, a machine needs Docker, PHP 8.2+, Composer and Node 22.13+ (required by `@wordpress/env` 12.3.0), and network access to those hosts.
- **Plugin Check version is pinned (2.2.0) but its rules follow current WordPress.org policy**; a future run can fail for a new rule without any code change.

### Phase 4: Elementor and visual controls ✅ (4A and 4B implemented on `development`; not merged, not released)

| # | Item |
|---|---|
| 4.1 | Elementor widget using core APIs only: content controls, per-section style and motion controls, editor re-init through `frontend/element_ready` hooks |
| 4.2 | Compatibility matrix and tests: Elementor Free (current and previous), PRO Elements (current), Elementor Pro (current, licensed manual run). Includes the atomic-editor question in 2.5 |
| 4.3 | Ancestor diagnostic surfaced in the Elementor editor and block editor, with the one-click fix instructions per page builder |
| 4.4 | Visual timeline control: scrub a section's progress in the editor, adjust cue windows and spans by dragging, writes the scene schema. ✅ 0.3.0 (block editor and Elementor) |
| 4.5 | Presets and import/export of scenes as JSON (validated by the schema). ✅ 0.3.0 |
| 4.6 | Optional bridge: export a WordPress scene as a standalone HTML Edition page. ✅ 0.3.0 |

Acceptance criteria
- Same scene renders equivalently from Gutenberg, Elementor Free, PRO Elements and shortcode.
- Widget works with Elementor's CSS print method set to both external file and internal embedding.
- No code path calls a Pro-only API (static check plus running on Free).
- Editing in the Elementor editor never leaves a pinned section stuck or double-mounted.

### Phase 4A: native Elementor widget (Scroll Craft 0.2.0, 2026-12-13)

Source: `wordpress/scroll-craft-wp/` (version 0.2.0). Not merged to `main`, not released, not deployed. Detail: `docs/ELEMENTOR-COMPATIBILITY.md`, `docs/PRO-ELEMENTS-EVALUATION.md`, `docs/PACKAGING.md`, `docs/WORDPRESS-PLUGIN-LAB.md`.

| # | Item | Status |
|---|---|---|
| 4A.1 | Widget **Scroll Craft Section** on Elementor Free's public API only (`Widget_Base`, repeater, responsive controls, MEDIA control), own panel category "Scroll Craft", no Pro dependency (asserted by a test with Pro absent) | ✅ |
| 4A.2 | One pipeline: widget settings → `Elementor_Scene::from_settings()` (pure, unit-tested, 65 new assertions) → `Scene::validate()` → the same PHP renderer and engine as the block and shortcode | ✅ |
| 4A.3 | Beginner controls: layers (headline, paragraph, button) with plain effect names and "appears at / gone at" percentages, Media Library image or video background with optional poster, overlay, colours, text position, per-device alignment, width and scroll length, typography. No raw `data-sc-*`, JSON, code or AI terms anywhere in the panel | ✅ |
| 4A.4 | Editor lifecycle: static preview by default with an opt-in "Play the animation in this editor"; one engine instance per live section across re-renders, duplicate, delete and refresh (`pruneDetached`, `data-sc-manual`); the sticky stage never blocks panel or navigation | ✅ real editor, Elementor 4.4.3 (lab) and 3.28.4 (CI), 25 checks each |
| 4A.5 | Actionable diagnostics for a clipping container, legacy section or theme/custom CSS, shown to editors only and dismissible; front end stays silent | ✅ |
| 4A.6 | Per-device scroll length (`data-sc-span-*`, resize-driven remount); conditional assets; several independent widgets per page | ✅ |
| 4A.7 | PRO Elements evaluated, **not installed** (unresolved provenance and an unconfirmed fix for a reported upload flaw; see the evaluation and SC-07) | ⚠️ owner decision needed |
| 4A.8 | Reproducible ZIP across Windows and Linux (zlib 1.3.0 to 1.4): identical SHA-256 measured on Windows Node 24 and Linux Node 18, 20, 22, 24; `--store` fallback; CI job `zip-identical` fails on any mismatch | ✅ |

**Design decisions.** (1) The widget builds a validated scene and reuses the renderer, so there is one validation choke point (as for the block). (2) The editor preview is static by default because a 300 vh pinned stage makes editing hard; the real animation is one switch away and visitors always get it. (3) Engine instances are tracked per root and destroyed when the root leaves the DOM, which is what makes Elementor's re-render model safe. (4) Backgrounds come only from Media Library attachments (a bare URL is refused with a note), matching the block. (5) Text is edited in the panel, not inline on the canvas (deferred). (6) Elementor's `elementor/loaded` fires before this plugin's file loads in alphabetical order, so `Elementor::init()` handles both orders.

**Regression check on the Hello Elementor fix.** With the `.scroll-craft.alignfull{overflow-x:clip;overflow-y:visible}` rule removed (the 0.1.0 state), the wp-env test "Hello Elementor: block-editor sections pin" fails ("the section must not be a scroll container"); with it, it passes. The engine-leak test was mutation-checked too: with `pruneDetached` disabled the lifecycle run fails "six re-renders leave no stacked or orphaned engine instances" (6 instances, 5 detached), "after duplicating..." and "deleting removes ...".

**CI result on `46bef6c`** (read from the run logs): `CI` workflow green on all six jobs (Ubuntu Node 18/20/22/24, Windows Node 22, macOS Node 22) plus the new `zip-identical` job (every platform produced the same ZIP SHA-256). `WordPress edition` workflow green: PHPCS and PHPStan clean, real-WordPress suite 34 of 34 on WP 6.6.2 + PHP 8.2 and on WP latest + PHP 8.3 with Elementor Free 3.28.4, Plugin Check without findings beyond the two documented ignores. Getting there took four CI iterations, all in the new editor test, none in the plugin: the drop target was computed outside the viewport; Elementor's first-run announcement dialog covered the editor on a fresh user (the test now closes it, as a person would); `wp plugin is-active` was an unreliable exit-status check (replaced by reading the plugin list); and on WP 6.6.2 one run showed a `hasClass` JavaScript error in the editor whose origin was not established (no Scroll Craft file contains that call, and it did not occur locally on WP 7.2), so the test now compares editor errors against a plain page and reports Elementor's own errors separately instead of blaming or hiding them; the final run passed. If it recurs, check the stack recorded in the test output.

**Not done in 4A (since delivered in 4B unless listed).** Visual timeline (4.4), presets and import/export (4.5), HTML bridge (4.6), inline canvas editing (all 4B); still not done: Elementor Pro and PRO Elements runs, Firefox, Safari, real devices, screen readers, Elementor experiments (atomic editor features), Elementor versions other than 3.28.4 and 4.4.3.

### Phase 4B: visual animation builder, presets, import/export (Scroll Craft 0.3.0, 2026-12-13)

Source: `wordpress/scroll-craft-wp/` (version 0.3.0) and `packages/scene-schema/` (schema version 2). Not merged to `main`, not released, not deployed. Detail: `docs/SCENE-EXCHANGE.md`, `docs/DEVELOPER-GUIDE.md`, `docs/ELEMENTOR-COMPATIBILITY.md`, `docs/PRO-ELEMENTS-EVALUATION.md`, `docs/WORDPRESS-PLUGIN-LAB.md`.

| # | Deliverable | Status |
|---|---|---|
| 4B.1 | **Scene schema v2**: layer `name`, `hidden`, per-device `spans`. Strict superset; v1 validates unchanged and normalises losslessly; v1 documents may not use the new keys; JS and PHP validators share 12 new fixtures | ✅ |
| 4B.2 | **Visual timeline** (one framework-free component, `assets/timeline.js`, used by the block editor and the Elementor panel): drag bars and start/end handles (whole percents, minimum gap), playhead (range input, click-to-seek), per-layer rows with hide, reorder, duplicate, delete, rename; overlap lane plus a plain-words summary; device buttons; scroll length; reset timing. **Non-drag alternatives**: arrow keys (1 %, Shift 5 %, PageUp/Down, Home/End), number boxes, switch for "stays until the end", live region announcements, focus survives updates, forced-colours and reduced-motion styles, no horizontal overflow at 390 px | ✅ 12 browser tests |
| 4B.3 | **Live preview** with the canonical engine only: Elementor playhead mounts the engine on that one widget and scrolls the preview frame; the block editor shows the cue-window preview (the engine has no seek API, so no second implementation was written). **Easing is not offered**: the engine has no per-layer easing and changing it would break the golden-hash guarantee | ✅ / limitation |
| 4B.4 | **Editing experience**: type on the canvas (plain text, paste sanitised, one undo step), selection linked between canvas, list and timeline, contextual panels, empty states, names and descriptions in plain words, per-setting reset, device-specific scroll length and preview, Elementor global colours (resolved from the kit; the editor test caught that Elementor does not resolve them for widgets), every Elementor edit is an undoable `$e.run` command | ✅ |
| 4B.5 | **Presets**: 11 original built-in presets (colour backgrounds plus a list of the media to add), thumbnails, apply / replace content / keep chosen media, user presets (save, rename, duplicate, delete; max 100; no attachment IDs), Library admin page | ✅ |
| 4B.6 | **Import / export**: versioned envelope `scroll-craft-scene` v1, 100 kB / depth 12 limits, closed-world validation, no executable names (`shell.php.png`), no SVG, media listed never embedded and never by ID or URL, imports always create a new draft and never publish or overwrite, failed imports write nothing, no private data in exports, permissions plus nonces on REST and admin-post | ✅ |
| 4B.7 | **HTML Edition bridge**: standalone HTML with the plugin's renderer, scoped stylesheet and engine inline; media as `media/<name>`; notes for everything not carried over (hidden layers, names, video over `file://`, missing media) in the UI and as a header comment | ✅ |
| 4B.8 | **Consistency**: Gutenberg block, shortcode and Elementor share validation, renderer, presets, REST and saved scenes; scenes made in one are loadable in the others; v1 content unchanged | ✅ |
| 4B.9 | **Security review of PRO Elements** from source: the reported upload bypass (`return` instead of `continue` in `validation()`) is closed by static reading in 4.4.2, with a second check at the move; provenance, updater and legal concerns unchanged. **Not installed, not activated, Elementor Pro not purchased** | ⚠️ owner decision still needed |
| 4B.10 | **Error-comparison test hardened** (`tests/support/error-compare.mjs`, 7 tests): full message plus stack frames, an error that touches a Scroll Craft file is never excused, each baseline error excuses one occurrence, stack traces kept | ✅ |

**Design decisions.** (1) One scene schema, one renderer, one engine: the timeline edits the scene, nothing animates by itself. (2) Schema v2 is additive and versioned so every 0.1.x and 0.2.0 page, saved scene and Elementor widget keeps working with no migration step. (3) UI controls in Elementor store nothing, so deactivating the plugin leaves ordinary settings behind. (4) Exports never carry media or IDs; the importer never fetches anything. (5) The timeline is one dependency-free file so both editors behave identically. (6) Honest limits over fake features: no easing, no rich text, no bundled media.

**Test results (this workstation: Windows 11, Edge/Chromium, PHP 8.3.17, Node 24, shared WordPress Plugin Lab WP 7.2, Elementor 4.4.3).**

| Suite | Result |
|---|---|
| PHP unit tests (`tests/php/run.php`) | 486 passed, 0 failed |
| `npm test` locally (schema parity, ZIP, renderer in a browser, timeline component 12, HTML export in a browser 3, error comparison 10) | 257 tests: 218 pass, 0 fail, 39 skipped (37 are the real-WordPress suite, which needs wp-env and runs in CI and in the local wp-env run below; 2 environment skips) |
| Full real-WordPress suite (`tests/wp/wp.test.mjs`) on a **fresh local wp-env, WordPress 6.6.2 + PHP 8.2** (Docker, Edge) | 37 of 37, plus Plugin Check with no findings |
| Real-WordPress library security suite (`tests/wp/seed/test-library-security.php`, synthetic users) | 62 of 62; **mutation-checked**: 7 deliberate breaks (permission callback, per-item capability x3, importer extension rule, MIME rule, draft status), 6 killed at first and the survivor (MIME) led to new cases that kill it |
| Real Elementor editor 4.4.3: lifecycle | 26 of 26 |
| Real Elementor editor 4.4.3: visual editing | 21 of 21 |
| Real block editor (WP 7.2): timeline, keyboard, undo, hide/duplicate/delete, canvas typing, presets, reusable scene | 15 of 15 |
| Front end across 5 themes x (1440, 820, 390) | 41 checks per theme, 0 failures |
| PHPCS (WPCS 3.4.1) and PHPStan level 6 | clean (the CRLF end-of-line sniff is excluded locally because this Windows checkout uses autocrlf; CI runs on LF) |

**CI on the final head `47ba545`** (read from the job logs): `CI` workflow green on all six matrix jobs (Ubuntu Node 18/20/22/24, Windows Node 22, macOS Node 22) and the ZIP-identity job; `WordPress edition` workflow green: PHPCS and PHPStan level 6 clean, and on both **WP 6.6.2 + PHP 8.2** and **WP latest + PHP 8.3** (Elementor Free 3.28.4): 486 PHP assertions and 37 of 37 real-WordPress tests (library security suite, Elementor lifecycle and visual-editing suites, block-editor suite, five-theme front-end checks, clean install, uninstall), and Plugin Check clean apart from the two documented ignores. Getting there took three CI iterations that each found something real: PHPCS alignment, Plugin Check refusing `suppress_filters`, and the block-editor test on WordPress 6.6.2 (undo gives the block a new client id and WordPress's own `wp-auth-check` script throws a `hasClass` error on the Elementor page). The last two were reproduced locally on a fresh wp-env before the fix.

**Package.** `dist/scroll-craft-wp-0.3.0.zip`, 132,708 bytes, 40 files, SHA-256 `eafa06dd0289881fd77154c5d2fa3a371fecb2787410718c5124f5734a31e4ce` (built by `npm run wp:zip`; the `zip-identical` CI job proves Windows, Linux and macOS produce the same bytes). The archive holds only the plugin: no tests, no vendor, no dev files, no network calls (a test pins the one same-origin `fetch` in the Elementor editor panel).

**Found and fixed on the way (each by a failing test).** The timeline re-rendered a row under a drag (handle detached mid-drag); a `.php` file name was accepted by the importer; an exported name without an extension would not re-import; Elementor drops registered script handles before printing the editor; UI control views never received `ready`; Elementor does not resolve global colours; Elementor merges quick successive edits into one history step (tests now wait it out, as a person would).

**Not done / limitations.** Easing curves and rich text (by design, see 4B.3). Elementor Pro and PRO Elements untested. Firefox, Safari and WebKit not run (playwright-core ships no browsers; only Chromium/Edge is installed), no real touch devices, no screen readers: accessibility is verified by keyboard, focus, live-region and forced-colours tests in Chromium only. The Gutenberg preview does not run the engine. Video scrubbing was exercised with the H.264/MP4 and WebM fixtures in Chromium only. Elementor versions tested: 4.4.3 (lab) and 3.28.4 (CI). Plugin Check ran in CI and on the local wp-env.

### Phase 5: Quality, optional AI and expansion ✅ implemented on `development` as Scroll Craft 0.4.0 (not merged to main, not released)

Detail: `docs/PERFORMANCE.md`, `docs/ACCESSIBILITY.md`, `docs/ENGINE-DISTRIBUTION.md`, `docs/AI-ADDON.md`, `docs/SECURITY-REVIEW-0.4.0.md`, `docs/MUTATION-TESTING.md`, `docs/COMPATIBILITY.md`, `docs/SCENE-EXCHANGE.md`.

| # | Item | State |
|---|---|---|
| 5.1 | Accessibility | Automated axe suite (axe-core 4.14.1), keyboard, focus, pause, live reduced-motion, forced colours, 320 px reflow. **Manual screen-reader, voice and real-device checks are NOT done**; no WCAG conformance is claimed. |
| 5.2 | Performance | Baseline 0.3.0 taken before changes; engine 1.0.0 (shared scheduler, one listener per event type, lazy mounting, off-screen sleep). Budgets enforced by `npm run perf:check`; Lighthouse CI config in `lighthouserc.cjs`. Before/after numbers: `docs/PERFORMANCE.md`. |
| 5.3 | SEO and compatibility | Server-rendered real text, heading structure and no-JS tests (`tests/wp-seo.test.mjs`). Caching/minifier/SEO-plugin and Elementor CSS-method checks on real WordPress are listed in `docs/COMPATIBILITY.md` with what was and was not run. |
| 5.4 | Layouts | Scene schema v3: 11 layouts, picture and number layers, per-layer easing and effects, 10 new presets. |
| 5.5 | Optional AI add-on | Separate plugin `wordpress/scroll-craft-ai/`: disabled by default, no automatic requests, mock provider tests only, **no live provider call was ever made**. Run on disposable wp-env (WordPress 6.6.2 and 7.2, including the Abilities API); MCP Adapter exposure and the settings page in a browser not exercised. |
| 5.6 | Provider abstraction | Included in the add-on (bring your own provider; secrets via constants/environment). |
| 5.7 | Engine distribution | One canonical source, deterministic tarball and SHA256SUMS, drift checks, manifests in both editions. Local artifacts only; nothing published. |

CI evidence (read from the GitHub job logs): commit `e7355fa` on `development`, workflow "CI" all 10 jobs green (Node 18/20/22/24 on Ubuntu, Node 22 on Windows and macOS, Firefox and WebKit on Ubuntu, WebKit on macOS, ZIP byte-identical across platforms) and workflow "WordPress edition" all 4 jobs green (PHPCS and PHPStan; WordPress 6.6.2 + PHP 8.2, 6.8.13 + PHP 8.4, latest + PHP 8.3 with the real-WordPress suite and Plugin Check). The first push (`710d61a`) failed three jobs; the causes (a symlink bug in `engine.mjs`, a racy test, Elementor 3.28.4 on PHP 8.4 on a fresh site) are described in `docs/COMPATIBILITY.md`.
Local packages (0.4.0, `dist/`): `scroll-craft-wp-0.4.0.zip` sha256 `b6df9f5cd60b7fed5849cc33b33d120a7ec232cdb020ff4829c950f54fa6a538`; `scroll-craft-ai-0.4.0.zip` sha256 `84657cf5a5c6fee3485f0441d560ab13456bb1cf224a91a68b8914da982419aa`; `engine/scroll-craft-engine-1.0.0.tgz` sha256 `a33c3847123a2abd39cfc3c37ea2fcb35bc4787eedaa3999dc2526ba7eecae11`. Nothing was published.

Acceptance status
- Axe: zero violations on the tested layouts in Chromium; manual passes still open.
- Core works with the add-on absent and makes no outbound requests (tested).
- Mutation testing: see `docs/MUTATION-TESTING.md` for the current count.
- Open: real-WordPress suites (lab and wp-env), Firefox/WebKit in CI, Lighthouse on a mobile profile in CI, the low findings in `docs/SECURITY-REVIEW-0.4.0.md`.

### Phase 6: Release candidate and commercial readiness ✅ implemented on `development` as 1.0.0-rc.1 (not merged, not released, nothing published)

Versions: core `1.0.0-rc.1`, AI add-on `0.5.0-rc.1`, engine `1.1.0-rc.1`, HTML Edition `0.4.0-rc.1` (`docs/VERSIONING.md`). Full report: `docs/RELEASE-READINESS-1.0.0-rc.1.md`. Owner decisions still open: `docs/RELEASE-CHECKLIST.md` section C.

| # | Item | State |
|---|---|---|
| 6.1 | Security blockers (AI tokens, ledger, transport, preset limits) | Done and tested against real MySQL with parallel processes and a local TLS server. A1, A2, A3 and L1 of the 0.4.0 review are closed (`docs/SECURITY-REVIEW-1.0.0-rc.1.md`). No live provider was ever called: external providers stay **experimental**. |
| 6.2 | Performance closeout | Hero video no longer competes with the poster (engine 1.1.0 clip gate; zero video requests at load). Desktop many-layer busy time is unchanged from 1.0.0 and documented; mobile dropped-frame figure is noise-level. Mobile-specific video selection and large-scene editor responsiveness are **not done** (`docs/PERFORMANCE.md` section 10). |
| 6.3 | CI quality gates | `quality.yml`: AI lint, audits and SBOM check, accessibility, performance (same-runner base versus head), Lighthouse, mutation (push subset, weekly full), reproducible packages on three operating systems. |
| 6.4 | Compatibility | Matrix and results in `docs/COMPATIBILITY.md`: PHP 8.5 evaluated locally, current Elementor, CSS printing modes, caching and SEO plugins, multisite. PRO Elements not installed. |
| 6.5 | Beginner usability | Start-here screen, demo-page button, original presets, narrow-panel timeline fix; AI not required. |
| 6.6 | Accessibility | Automated evidence only, no conformance claim (`docs/ACCESSIBILITY.md` section 5). |
| 6.7 | Optional AI readiness | Verified without the add-on, disabled, and with the mock provider; upgrade, uninstall, mixed configurations, multisite. MCP Adapter with a real client not exercised. |
| 6.8 | Branding, licensing, IP | `docs/LEGAL-REVIEW.md`, `docs/legal/` (SBOM, licence inventory). Nothing submitted or renamed. |
| 6.9 | Distribution architecture | `docs/DISTRIBUTION.md`; manifest and checksum tool with tamper test. No update server, licensing service or telemetry. |
| 6.10 | Documentation | User guide, troubleshooting, upgrade and rollback, support policy proposal, release notes and checklist, `.pot` files, lab screenshots. |
| 6.11 | Release candidate validation | Exact-ZIP upgrade and rollback from 0.1.0, 0.1.1, 0.2.0, 0.3.0, 0.4.0 (30/30, also on PHP 8.5), clean install, uninstall, mixed configurations, multisite, lab suites. |

Local packages (`dist/release/`, gitignored): `scroll-craft-wp-1.0.0-rc.1.zip` sha256 `092cdc630a7bfc49d36a67eb5f4ded2a4db50e09f79390c464ea0fee7623ab79`; `scroll-craft-ai-0.5.0-rc.1.zip` `988453ff4f61952bd16155165a2af73ae3ad7c69e36e4aef5d169bf01b53adde`; `scroll-craft-engine-1.1.0-rc.1.tgz` `d06b04eb172bc6c76fd7300e24d611f4bcb8d81aa10fa6e4895cfa1f67b6e267`; `scroll-craft-html-0.4.0-rc.1.zip` `1e35807b51562d22fa38dd6159babb6d13d7b3bb3ac6c376413854ca6b293a04`. These change with any further edit of a shipped file; `node tools/release-manifest.mjs build` regenerates `release-manifest.json` and `SHA256SUMS`.

Acceptance not met (stated, not hidden): clean-room install passes on wp-env and CI but real-device, Safari, screen-reader and live-provider checks were not possible here; legal sign-off, naming, channel and pricing are owner decisions.

### Phase 8: 1.0.0-rc.3, the first-time experience (2026-12-15 and 16, `development`; not merged, not released)

Scroll Craft 1.0.0-rc.3 (engine 1.1.0, HTML Edition 0.4.0 and AI add-on 0.5.0-rc.1 unchanged and byte-identical). Scope was the owner's release-blocking finding that **"Add New Scene" was hard to understand** and that a first-time WordPress user could not reach a first animation unaided. No engine change, no new scene format, no unrelated feature. Evidence: `docs/RELEASE-READINESS-1.0.0-rc.3.md`; audit with before screenshots: `docs/UX-AUDIT-1.0.0-rc.3.md`; after screenshots: `docs/ux/after/`; notes: `docs/RELEASE-NOTES-1.0.0-rc.3.md`; owner's test: `docs/NOVICE-ACCEPTANCE-TEST.md`.

| Item | Outcome |
|---|---|
| Start here | Four choices (Create your first animation, Explore templates, My scenes, Learn Scroll Craft); the demo page and site check folded away; shown after activation; dismissible; reachable from the menu |
| Template gallery | 33 templates in nine kinds with pictures, search, filters and a real-animation preview (desktop, tablet, mobile) before choosing; **no bundled media** (`docs/TEMPLATES-AND-LICENCES.md`); "Add new scene" leads here |
| Scene Studio | Full-screen builder: Beginner and Advanced over one scene, device previews, undo and redo, autosaving drafts, explicit Publish and Save changes for live scenes, Use this scene (shortcode, Elementor, block editor, JSON, HTML) |
| Learn and scene list | Five lessons and a glossary in the product; picture, Copy shortcode and Live or Draft for every scene |
| Shared code | The Studio reuses the block editor's parts through `window.ScrollCraftParts`; one scene format, and the block, the widget and the shortcode are unchanged |
| Evidence | Automated only: PHP 1238 passed, Node 478 passed with 0 failed, lab suites all green (see the report); **developer walkthrough** timings recorded and labelled as such |
| Not done | **Human novice acceptance** (the release gate), real Safari, devices and screen readers, PRO Elements (not installed) |


### Phase 9: 1.0.0-rc.4, final usability corrections (2026-12-16, `development`; not merged, not released)

Scroll Craft 1.0.0-rc.4 (engine 1.1.0 code, HTML Edition 0.4.0 and AI add-on 0.5.0-rc.1 unchanged; the engine metadata now states scene schema 1 to 5). Scope: every one of the 33 template previews works (root cause: empty picture placeholders, plus a sandbox/CORS block on scroll video), original or CC0 sample media with a licence manifest, real gallery stills, and **free placement of pieces** (scene format 5: Edit layout mode, Layout and position panel, independent tablet and mobile layouts, one scroll control; the blank scene is a free canvas). Workflow A and B scripted walkthroughs found and fixed a real blocker (no media dialog in the Studio). **Still held for human acceptance** (`docs/NOVICE-ACCEPTANCE-TEST.md`, `docs/ADVANCED-ACCEPTANCE-TEST.md`). Evidence: `docs/RELEASE-READINESS-1.0.0-rc.4.md`; notes: `docs/RELEASE-NOTES-1.0.0-rc.4.md`.

### Phase 7: 1.0.0 final validation (2026-12-15, `development`; not merged, not released)

Scroll Craft 1.0.0, engine 1.1.0, HTML Edition 0.4.0 (AI add-on unchanged at 0.5.0-rc.1, experimental). Scope was closing release blockers, not features. Evidence: `docs/RELEASE-READINESS-1.0.0.md`; notes: `docs/RELEASE-NOTES-1.0.0.md`; reuse guide: `docs/PROJECT-INTEGRATION-GUIDE.md`.

| Item | Outcome |
|---|---|
| Intermittent Windows test (`engine-cleanup`, "listeners left behind: 0 !== 1") | **Test defect, engine correct.** The engine's clip-gate scroll listener removes itself after 3 s idle; a count-based assertion saw it vanish on slow runners. Now compares listener identity (stricter) plus a deterministic regression test; reproduced the failure on the old test with a forced delay; 10 repeated passes; mutation still killed |
| Engine defect found by Firefox/WebKit showcase run | **Fixed in 1.0.0.** A clip the browser cannot decode left a black stage (reveal timer showed the dead video over the cover picture). Engine now handles the video error, releases the blob and keeps the cover picture; tests on three engines, two mutations. Deviates from the "final changes nothing" rule (recorded in `docs/VERSIONING.md`) |
| Packaging review | HTML Edition ZIP lacked the upstream MIT notice (legal doc said it shipped); fixed with a test. Packages reproducible, checksums in the readiness report, no secrets or dev files |
| WordPress compatibility (shared lab, final ZIP) | lifecycle 27/27, visual 21/21, block editor 18/18, matrix 41/41 on five themes and with Wordfence, library security 65/65; upgrade, deactivate, rollback tested |
| PRO Elements | Re-checked (still v4.4.2); **not installed**; owner decision (provenance, update channel, licence status) pending |
| Not done | Novice usability acceptance (required by the central usability standard before a stable release), real Safari/devices/screen readers, live AI provider |

### Phase 6C: rc.2, resolving the showcase findings (2026-12-14, `development`; not merged, not released)

Scroll Craft 1.0.0-rc.2, engine 1.1.0-rc.2, HTML Edition 0.4.0-rc.2 (AI add-on unchanged at 0.5.0-rc.1). All eleven findings below were addressed in one pass; evidence per finding is in `docs/RELEASE-READINESS-1.0.0-rc.2.md`, user-facing summary in `docs/RELEASE-NOTES-1.0.0-rc.2.md`, showcase re-evaluation in `showcase/docs/FINDINGS.md` (second half).

| ID | Outcome |
|---|---|
| SC-S1 | **Resolved.** One CSS rule in the shared engine (`.sc-copy--center { translate: 0 -50% }` at 860 px and narrower); 26 browser tests on real text rectangles with a mutation self-check; 0 clipped text in 477 showcase measurements |
| SC-S2, SC-S10 | **Resolved.** Elementor still view that matches the live layout plus a visible, remembered **Preview the animation** button; the three failed lifecycle checks were the test aiming at Elementor 4's bottom promo bar, not a widget defect; lifecycle 24/24, visual 21/21 |
| SC-S3 to SC-S7 | **Resolved.** Scene format 4: text height per device, statistics row or grid, split share, picture shape and height, per-picture parallax placement, product collision prevention, several pieces per sequence step; no new engine or library; old scenes render identically |
| SC-S8 | **Resolved for the data, documented limits for Elementor-only styling.** Typography, layout, colours, overlay, timing and a missing-media marker survive export and import; import lists required media and font names; nothing is fetched. One gap found and fixed during the work: a scene still waiting for media lost the marker on a second export |
| SC-S9 | **Resolved (basic) / evaluated (inheritance).** Relative text scale, per-piece size, stat prefix, layer summaries, advanced switch. A cross-layer "inherit settings" feature was evaluated and not built: the section-level scale and typography groups already cover the common case |
| SC-S11 | **Resolved.** Guidance beside the field; `-g 8` measured (4.4 ms against 33.7 ms for a normal encode, +7 % size); local optimiser script; phone-specific media evaluated and deferred |

Release validation: full Node suite, PHP suite (917), PHPCS and PHPStan clean, lab suites (block editor 18/18, widget matrix 41/41, library security 65/65), full mutation re-run (96: 94 killed, 0 survived, 2 equivalent; the rc.1 arithmetic error is corrected), Firefox and WebKit (Playwright builds) on the position, renderer, export, design and accessibility suites, WCAG text-spacing, target-size and reflow tests, isolated backup-restore rehearsal, ZIP hygiene test. **Open:** macOS jobs in the CI workflow did not receive a runner on four attempts (see `docs/RELEASE-READINESS-1.0.0-rc.2.md` section 11). **Not tested:** real Safari or iOS, physical devices, screen readers, any live AI provider, PRO Elements.

### Phase 6B: product showcase and evaluation (2026-12-14, `development`; plugin code unchanged)

A ten-page showcase (six concept sites, 53 Scroll Craft sections, native controls only) lives in `showcase/` and runs in the shared lab (`showcase/README.md`, `showcase/docs/DEMO-URLS.md`). Verdict, measurements and evidence: `showcase/docs/FINDINGS.md`. Results: 0 console errors, 0 failed requests and 0 horizontal overflow across 10 pages x 3 viewports; widget matrix 41/41 and library security 65/65 on Hello Elementor; editor lifecycle 27/27 on `ipsum` but **24/27 on Hello Elementor with the showcase** (SC-S10 below). Not tested: Firefox, Safari, real devices, screen readers, Elementor Pro / PRO Elements.

Open defects found (none fixed: the plugin was deliberately not changed; IDs match `FINDINGS.md`):

| ID | Severity | Defect | Proposed action |
|---|---|---|---|
| SC-S1 (D1) | High | "Centre" text position is shifted half its width to the left at 860 px and below (`.sc-copy--center` keeps `translate:-50% -50%` while the mobile rule sets `inset-inline`); headlines and buttons are clipped on tablet and mobile | Reset `translate` (or use `left:50%`) in the `max-width:860px` rule; add a mobile regression test. Candidate for a fix before 1.0.0 |
| SC-S2 (D8) | Medium | Elementor static editor preview differs strongly from the front end until "Play the animation in this editor" is on | Default the preview on, or make the static preview faithful |
| SC-S3 (D2) | Medium | Text position is left, centre or right at the bottom edge only; no vertical position, no row of statistics | Add vertical position and a stat-row option |
| SC-S4 (D3) | Medium | Split and gallery pictures have fixed proportions and cannot be enlarged | Picture size or aspect control |
| SC-S5 (D4) | Medium | Parallax picture slots are fixed by index; headline can overlap pictures | Per-layer position or safer slots |
| SC-S6 (D5) | Medium | Product layout: feature text collides with landscape pictures, also at 390 px | Layout rules for landscape pictures |
| SC-S7 (D6) | Medium | Sequence allows one piece per step (heading and paragraph overlap) | Stack pieces that share a step |
| SC-S8 (D7) | Medium | Scene exports omit typography and text width and reset image or video backgrounds to colour | Include them, or say so in the import dialog |
| SC-S9 (D9, D10) | Low | Typography size overrides replace the layout's responsive sizes (hand-stepped `vw`); no stat prefix; many per-layer controls with no summary | Relative size option; prefix field |
| SC-S10 | Medium, unattributed | `editor-lifecycle.mjs` drag-onto-page step (and the duplicate and delete checks that follow) fail under Hello Elementor with the showcase site (24/27); 27/27 on `ipsum` | Diagnose: test drop aiming versus real editor issue |
| SC-S11 | Low | Video guidance (dense keyframes, `-g 8`) is only in the docs; the editor field says only "Short MP4 or WebM clips work best". Measured: all-keyframe seeks 2.9 ms mean versus 30.9 ms for a normal encode | Show the guidance beside the field |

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
| `axe-core` 4.14.1 (exact, root devDependency) | Phase 5 accessibility tests | Test only, never shipped |
| `@lhci/cli` 0.17.0 (exact, own lockfile in `tools/perf-lhci`) | Phase 5 Lighthouse CI | Test only; separate package so the root stays small |
| `composer.lock` for `wordpress/` | Phase 5 | Tracked; `composer audit --locked` in CI |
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
