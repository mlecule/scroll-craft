# Release readiness report: Scroll Craft 1.0.0-rc.2

Date 2026-12-14/15. Branch `development`. **Release candidate: not merged, not released, not published, nothing deployed.** Supersedes `docs/RELEASE-READINESS-1.0.0-rc.1.md` (read that for the unchanged areas: security model, legal and owner decisions, support policy). Everything below was run on this workstation (Windows 11, Node 24, PHP 8.3.17, Edge/Chromium, Playwright Firefox and WebKit) or in GitHub Actions where stated.

## 1. Recommendation

rc.2 resolves all eleven findings of the product showcase. It is suitable for further release-candidate testing and for reuse on the owner's own sites **after** the owner decisions in rc.1 section 10 are made. It is not recommended for production before: macOS CI is confirmed (section 9), a person has checked the editor with a screen reader and a real phone (section 8), and the owner has approved the release.

| Component | Version | Status |
|---|---|---|
| Scroll Craft (WordPress) | 1.0.0-rc.2 | release candidate |
| Scroll Craft Engine | 1.1.0-rc.2 | release candidate (one CSS rule changed since rc.1) |
| HTML Edition | 0.4.0-rc.2 | carries the engine fix; otherwise unchanged |
| Scroll Craft AI | 0.5.0-rc.1 | unchanged; package byte-identical to rc.1 (checked by rebuilding from the rc.1 commit); external providers remain experimental, no live provider was activated, nothing was purchased |

## 2. The eleven showcase findings

| ID | Status | Evidence |
|---|---|---|
| SC-S1 centred text clipped at <=860 px | **Resolved** | Engine CSS rule; `tests/engine-copy-position.test.mjs` (26: left/centre/right x 320, 390, 820, 859, 860, 861, 1024, 1440 px; real text rectangles of a long headline, paragraph and button; desktop unchanged; a mutation self-check proves the old CSS is detected as clipped while document overflow is 0). Showcase: 0 clipped and 0 colliding text in 477 measurements (`showcase/tests/clip-check.mjs`). Firefox and WebKit pass the same tests. |
| SC-S2 editor preview accuracy and usability | **Resolved** | Still view built from the same renderer and CSS (`scroll-craft--frame`), visible **Preview the animation** button, preference remembered per browser, Esc to stop, no pinned trap while editing; screenshot `showcase/screenshots/rc2/editor-aurelio-static.jpg`; `editor-visual.mjs` 21/21. Drag, duplicate, delete, save, reopen, refresh and undo/redo are in `editor-lifecycle.mjs` 24/24. |
| SC-S3 text position and stat layout | **Resolved** | `design.vpos/vposTablet/vposMobile`, `alignTablet/alignMobile`, `stats` row or grid with columns; 18 position tests (3 alignments x 3 heights x 2 layouts x 5 devices, no clipping), per-device test, stats test with prefix and suffix. |
| SC-S4 split and gallery proportions | **Resolved** | `split` share 25 to 75 %, `ratio`, `mediaHeight`, `fit`; split 30/50/70 and gallery ratio tests, desktop and phone. |
| SC-S5 parallax placement | **Resolved** | per-picture `x`, `y`, `w` with safe clamping (`left: calc((100% - w%) * x / 100)`); corner placement stays inside the stage at three widths. |
| SC-S6 product collisions | **Resolved** | figure padding on wide screens, stacked on narrow; landscape, portrait and square pictures at five viewports, no collision. |
| SC-S7 sequence steps | **Resolved** | `together` groups pieces into one step with independent timing and styling; visible together, no overlap, own timing test. |
| SC-S8 portability | **Resolved for data; documented limits** | typography, layout, positions, colours, overlay, timing and media roles round-trip (PHP exchange tests, Elementor round trip, standalone HTML export test); a scene that wanted media is saved as colour plus `want` and import lists the media as required (also in the Elementor and block import dialogs now); font **names** are listed and never fetched; unsafe font names, font URLs and unknown keys are refused. A gap found while verifying (the `want` marker was lost on a second export) is fixed and tested. Not exportable: listed in `docs/SCENE-EXCHANGE.md`. |
| SC-S9 typography and simpler controls | **Resolved (basic); inheritance evaluated, not built** | type scale, per-piece size, stat prefix, layer summaries (kind, text, grouping, timing), per-piece options behind an advanced switch, responsive sizes in rem or vw per device, defaults unchanged. Cross-layer inheritance not built: the section-level scale and typography groups cover the common need. The visual timeline is untouched. |
| SC-S10 editor lifecycle failures | **Explained and fixed (test)** | Under Hello Elementor with Elementor 4.4.3 the drop was aimed at the editor's bottom promo bar, so no drop reached the canvas, and the duplicate and delete checks failed as a consequence. The widget was not at fault: with the drop aimed at a point where the preview is topmost, 24/24 pass. No assertion was weakened. |
| SC-S11 video guidance | **Resolved; mobile selection evaluated** | text beside the video control (Elementor and block editor), `docs/VIDEO-GUIDE.md`, `tools/optimise-scroll-video.sh`, measured seek times (section 6). Phone-specific media: evaluated and deferred, rationale in the guide. |

## 3. Tests

| Suite | Result |
|---|---|
| `node --test` (whole repository, Windows, Chromium) | 501 tests: **461 pass, 0 fail, 40 skipped** (38 real-WordPress wp-env tests that run in CI's `wordpress.yml`, one that needs `SCROLLCRAFT_REQUIRE_BROWSER`, one that needs symlinks) |
| PHP suite `wordpress/scroll-craft-wp/tests/php/run.php` | **917 passed, 0 failed** (807 at the start of the session) |
| JS/PHP scene validator parity (`tests/scene-schema.test.mjs`, 4 valid and 18 invalid new fixtures) | 142 pass |
| PHPCS (WordPress standard) and PHPStan | **clean** (the Windows checkout's CRLF line endings trip the line-ending sniff locally; the repository is LF and CI is clean) |
| Lab (real WordPress 7.2, Elementor 4.4.3, Hello Elementor): `editor-lifecycle.mjs` | **24/24** |
| `editor-visual.mjs` | **21/21** |
| `block-editor.mjs` (Twenty Twenty-Four, Elementor off) | **18/18** (3 new: Layout panel text height saves format 4 and clearing it returns to the older format) |
| `widget-matrix.mjs` (Hello Elementor, 3 viewports) | **41 checks, 0 failed** (other four themes were not re-run in rc.2) |
| `test-library-security.php` | **65/65** |
| Real-WordPress CI (`wordpress.yml`, wp-env) | see section 9 |
| Showcase (10 pages x 3 viewports) | 0 console errors, 0 failed requests, 0 overflow; 477 clip/collision measurements, 0 findings |

## 4. Browsers

Chromium (Edge): everything above. **Firefox and WebKit (Playwright builds, not real Safari)**: engine position tests, engine browser tests, renderer, HTML export (68/68 each), and the new design, accessibility and position-centre tests (15/15 each). The showcase pages themselves were captured in Chromium only. CI additionally runs the cross-browser suite on Linux.

## 5. Accessibility (automated only)

New in rc.2 (`tests/a11y.test.mjs`): WCAG 1.4.12 text spacing (line height 1.5, paragraph spacing 2em, letter 0.12em, word 0.16em) on three version-4 layouts at 390 and 1440 px, WCAG 2.5.8 target size (every button and link at least 24 x 24 CSS px at 390 px), WCAG 1.4.10 reflow at 320 px with no clipped text, and a check that Tab leaves the section (no keyboard trap). All pass. The rc.1 axe, keyboard, zoom, contrast, pause and reduced-motion checks still pass. **Not done:** screen readers (NVDA, JAWS, VoiceOver, TalkBack), voice control, real devices, real Safari.

## 6. Video measurement

`showcase/tools/measure-video-seek.mjs`, Chromium, 120 scattered seeks, one 10 s 960x540 clip encoded four ways: every frame a keyframe 4.2 MB / 2.6 ms mean / 3.2 ms p95; every 4th 2.6 MB / 3.5 / 4.4; **every 8th 2.4 MB / 4.4 / 6.0**; normal encode 2.2 MB / 33.7 / 60.9. (The earlier showcase figure of 2.9 against 30.9 ms was a different clip and agrees.) The variants were re-encoded from one source, so sizes compare but are not absolute.

## 7. Performance

`docs/PERFORMANCE.md` section 11: 158 checks, 0 violations (absolute, relative to 1.1.0 and relative to 0.3.0). The two violations carried since 0.4.0 did not reproduce (desktop `large` busy 5.0 % against 6.6 %; mobile `media` dropped frames 0.0 %); both metrics are noisy, so this is "not distinguishable from baseline". The engine's JavaScript is unchanged, so the scheduler gains are intact.

## 8. Mutation, packaging, restoration

- **Mutation:** full re-run, 96 mutations: **94 killed, 0 survived, 2 equivalent, 0 errored** (`docs/MUTATION-RESULTS-rc2.md`). The rc.1 report said "93 killed" for 96 mutations, which summed to 95; it was an arithmetic slip (90 killed + 1 survivor + 2 equivalent = 93 in the first run, then 3 added and the survivor fixed = 94 killed). Corrected in rc.1's documents. No mutant yet targets the new version-4 validation (covered by fixtures and parity tests).
- **Packages** (`dist/release/`, local, not published; reproducible; `node tools/release-manifest.mjs verify` passes):

| File | Bytes | SHA-256 |
|---|---|---|
| `scroll-craft-wp-1.0.0-rc.2.zip` | 198424 | `a3d12fd8f45b99e0fec77e8146dfd654de15ace3c25d0d33c6f0047e9ea8b054` |
| `scroll-craft-ai-0.5.0-rc.1.zip` | 69147 | `988453ff4f61952bd16155165a2af73ae3ad7c69e36e4aef5d169bf01b53adde` |
| `scroll-craft-engine-1.1.0-rc.2.tgz` | 38508 | `9d7d39cfeac97573f52c76204c18e1317ca7fc62662c8139e129fe4cc2440771` |
| `scroll-craft-html-0.4.0-rc.2.zip` | 181963 | `e9484b428ad743fd3d92cbd700d9a95f07ddb66239531a84e5fe0e3fcdd9d3ed` |

- **Hygiene:** a test builds the production ZIP and asserts no showcase, tests, tools, docs, media, SQL, log, key or cookie file is inside, and that the auth-cookie helper refuses to run unless WordPress reports a `local` environment and is never reachable by direct load. The ZIP is built from the plugin folder only, so `showcase/` cannot enter it.
- **Backup restoration rehearsal (isolated):** the pre-showcase backup (`08-pre-showcase-2026-12-14`): checksums verified; `database.sql` imported into a scratch database (39 tables, theme `ipsum`, 22 published pages, 0 showcase pages); scratch database dropped; the lab database untouched. The tar archive was listed (1,074 entries), **not extracted**, so a full file-level restore was not rehearsed.
- **Not signed.** The `.zip` files are not code-signed.

## 9. Continuous integration

- Pushed: `4f0862a` and the commit after it. `Quality gates` passed (including release packages reproducible on Linux, Windows **and macOS**); `WordPress edition` (wp-env, real WordPress, the Elementor editor suite) passed after the editor login was made to retry; `CI` passed on Linux (Node 18, 20, 22, 24, Firefox, WebKit) and Windows (Node 22).
- **macOS legs of `CI`: capacity, then one real timeout, fixed.** For three commits the `test (macOS)` job never ran. GitHub's own annotation on each cancelled job reads "The job was not acquired by Runner of type hosted even after multiple attempts. Due to capacity constraints, jobs targeting macOS arm64 runners may experience longer queue times." (and `macos-14` is reported as "not supported"). The release-package job on `macos-latest` in Quality gates did run and pass. Switching the test leg to the Intel pool (`macos-15-intel`) gave the first real macOS run: 460 tests passed, 0 failed, and `tests/wp-design.test.mjs` hit the 240 s per-file timeout (it takes 120 s alone on this workstation; the shared Intel runner is slower), after which the hung browser stalled the step to its 22-minute limit. Fix: the 18-case vertical-position matrix is now its own file (`tests/wp-design-position.test.mjs`, 82 s here) and the rest of the design tests 39 s here, so each has its own budget. No assertion was changed or removed (18 + 11 = the original 29). Re-run on `8f0552c`: **`CI` success, including `test (node 22, macos-15-intel)` and "ZIP is byte-identical on every platform"** (Linux, Windows, macOS), plus Node 18, 20, 22, 24 on Linux, Windows Node 22, Firefox and WebKit (Playwright builds) on Linux. macOS is the Intel pool; the Apple-silicon (arm64) runners could not be obtained, so Apple-silicon macOS functional coverage in CI is unverified.
- **Final status, commit `8f0552c` on `development`:** `CI` success, `WordPress edition` (wp-env, real WordPress) success, `Quality gates` success (axe/keyboard/forced-colours/reflow, Lighthouse, mutation, audits, PHPCS/PHPStan, reproducible packages on three operating systems, performance invariants). Earlier runs in this session that failed or were cancelled are listed above with their causes (editor-login flake, one PHPCS alignment warning, macOS capacity, the 240 s file timeout); each was fixed and re-run, none was ignored.

## 10. Not tested / not claimed

Real Safari and iOS; physical phones and tablets; screen readers and voice control; a live AI provider; PRO Elements and Elementor Pro (not installed; owner approval needed); PHP 8.5; the other four lab themes after rc.2 (Twenty Twenty-Five, Twenty Twenty-Four, Twenty Twenty-One, ipsum: the matrix ran on Hello Elementor); clean-install, minimum-version and uninstall tests in disposable wp-env (CI's `wordpress.yml` covers them; they were not run locally); a full file-level restore.

## 11. Architectural decisions

- Everything new is **opt-in CSS classes and custom properties** written only when a scene sets an option; no second engine, no library, no change to the scheduler. An old scene renders byte-identically (tested).
- **Lowest-version saving:** a scene is stored as the lowest format version that can express it, so rolling back to rc.1 or 0.4.0 keeps scenes that do not use the new features.
- **Fonts are names, never downloads:** `^[A-Za-z0-9][A-Za-z0-9 ._-]{0,59}$`, rendered as a quoted family with a generic fallback. No external request, no `@font-face`.
- **Per-piece options behind a switch** in Elementor, so the default panel stays as simple as before.
- **Phone-specific video/picture not built:** needs another scene version for a benefit one well-encoded file already gives.

## 12. Owner decisions outstanding

Unchanged from rc.1 section 10 (product name and slug, trademark wording, legal review of flagged licences, distribution channel, support policy, PRO Elements, AI provider authorisation). In addition: whether to keep per-version CSS in `assets/scroll-craft-wp.css` or split it before 1.0.0 (it grew from 340 to 516 lines).
