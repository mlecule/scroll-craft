# Release readiness report: Scroll Craft 1.0.0-rc.4 (final usability corrections)

Date: 2026-12-16. Branch `development`. **Not merged, not tagged, not published, not deployed.** Commit ids and CI results: section 11.

## 1. Recommendation

**Hold the stable release.** rc.4 fixes the three deficiencies the owner found, in code and in everything a machine can check. The gate that matters is unchanged: **no human has used the product unaided.** The developer and scripted walkthroughs in this report (Workflow A and Workflow B, section 5) are evidence that the paths work end to end; they are **not** novice or designer acceptance and are not reported as such. Next steps for the owner: run `docs/NOVICE-ACCEPTANCE-TEST.md` with at least three real people and `docs/ADVANCED-ACCEPTANCE-TEST.md` yourself, both on the rc.4 package.

## 2. The three deficiencies

| Deficiency | Root cause | What rc.4 does | Evidence |
|---|---|---|---|
| Some template previews failed (Picture Reveal: "cannot be previewed right now") | The template's only picture was an empty placeholder, so the preview scene had nothing to draw; other media templates were black or text only. Scroll-video previews also failed because the sandboxed frame has no origin and the engine could not fetch the clip. | Every media template has original or CC0 sample media in the preview; the video bytes are handed to the frame as a blob; gallery stills are real renders | `docs/TEMPLATE-PREVIEW-MATRIX-1.0.0-rc.4.md`: 33 of 33 in Chromium desktop, tablet and mobile, Firefox and WebKit builds |
| Templates had no realistic demo images or video | They shipped no media by design (rc.3) | 23 WebP pictures and one original video inside the plugin, manifest and licence table, replaceable, labelled as samples | `docs/DEMO-ASSETS.md`, `assets/demo/manifest.json` |
| No obvious way to freely position elements (blank scene, Advanced) | Layouts were a fixed set of presets; per-piece x, y, width, rotation did not exist; the timeline's playhead and the Studio's scroll slider were two unlinked controls | Scene format 5 ("free layout"), Edit layout mode, Layout and position panel, per-device overrides, one scroll control | `docs/ADVANCED-EDITOR-CAPABILITIES-1.0.0-rc.4.md` (audit, 15-step matrix) |

A fourth finding came out of Workflow A and was a **genuine pre-existing blocker**: in the Studio, Choose from Media Library and Replace never appeared, so nobody could put their own picture into a scene there. Fixed (the Studio now supplies the media dialog and the upload permission itself) and tested.

## 3. Automated evidence (exact rc.4 ZIP, shared Plugin Lab)

Environment: WordPress 7.2, PHP 8.3.17, MySQL 8.4.0, Elementor 4.4.3, Hello Elementor, Wordfence 9.2.1 (inactive), Edge (Chromium) via Playwright; Firefox and WebKit Playwright builds for the preview matrix. The lab was snapshotted first and verified (`backups/13-pre-rc.4-regression-2026-12-16.sql`, 39 tables, completion trailer, sha256 `f8309767…`); the rc.4 ZIP (`93319bbf…`) was installed with `wp plugin install --force` and the suites below ran on it. Resting state restored afterwards (Hello Elementor active, Elementor and Scroll Craft active, Wordfence inactive); every fixture I created was removed.

| Suite | Result |
|---|---|
| PHP unit tests (`tests/php/run.php`; includes the new `test-free-layout.php` and the JS/PHP fixture parity) | 1296 passed, 0 failed |
| Node suite (`npm test`, PHP on PATH, `SCROLLCRAFT_REQUIRE_PHP=1`) | 526 tests: 485 passed, 40 skipped (the lab suites below, which need a WordPress site, and two environment skips as in rc.3), **1 failed in this run: `encode.sh parses`**, because I started the suite from PowerShell and the test hands bash a Windows-style path; it did not fail when the suite was run from Git Bash earlier in the day. It does not touch anything changed in this release. CI (Linux) is the authority. |
| Scene schema (`tests/scene-schema.test.mjs`) | 149 passed, 0 failed (new valid and invalid v5 fixtures; JS and PHP agree on every fixture) |
| ZIP tests (`tests/wp-zip.test.mjs`, `engine-dist.test.mjs`) | pass; the hygiene test now allows exactly one shipped media file pattern (`assets/demo/*.mp4`) and pins the preview's single same-origin `fetch` |
| `tests/wp/studio-flow.mjs` (Studio walkthrough, scripted) | 50/50 (the gallery check now expects real lazy-loaded stills and no broken image) |
| `tests/wp/studio-free-layout.mjs` (free layout, new) | 21/21: blank scene, selection sync, drag, keyboard, resize/rotate, undo/redo, mobile scope and independence, reset, delete starter piece, preview-animation mode, single playhead, save v5, Beginner/Advanced round trip, axe, no console errors |
| `tests/wp/rc4-workflows.mjs` (Workflow A 12 steps, Workflow B 15 steps, scripted) | 28/28 |
| `tests/wp/rc4-screens.mjs` (shortcode page and Elementor-built page, desktop and 390 px) | 9/9: six pieces drawn, none pushed off the stage, no console errors |
| Template previews (`tests/wp/template-previews.mjs`) | 33/33 in each of Chromium desktop, Chromium tablet, Chromium mobile, Firefox desktop, WebKit desktop |
| Elementor editor lifecycle | 27/27 |
| Elementor editor visual | 21/21 (on a fresh seed: my first run reused a page the lifecycle suite had already modified, which is a driver mistake, not a plugin failure; CI reseeds before each suite) |
| Block editor (Gutenberg) | 18/18 |
| Widget matrix, front end | 34/34 on each of Hello Elementor, Twenty Twenty-Four, Twenty Twenty-Five, Twenty Twenty-One and `ipsum` |
| Library security (synthetic users; deletes what it makes) | 65/65 |

Not re-run for rc.4 (nothing in their area changed; they were green on the rc.3 candidate and run in CI): showcase reduced-motion and cross-browser suites, the AI add-on suites, PHPCS and PHPStan (CI). The engine code, its tests and its performance suite are unchanged.

## 4. Visual QA

I opened every screenshot in `docs/ux/rc4/` (the 15 requested kinds are 01 to 17; the list below maps them). What I saw and fixed: bright sample photos made headline text hard to read in three previews (picture reveal, parallax, hero with actions), so each template now darkens its sample picture to a readable level (overlay 0.5 to 0.55) and its gallery still was re-rendered; the Layout and position panel was below the fold when a piece was selected, so selecting a piece now scrolls the properties column to the top; the mobile frontend of the Workflow B scene clipped a number at the edge, which was the script's own placement, so the script now moves it on mobile (the typed X/Y route) and the screenshot shows the result.

| Requested screenshot | File |
|---|---|
| Improved template gallery | `docs/ux/rc4/01-gallery.png` |
| Cinematic hero preview | `02-preview-cinematic-hero.png` |
| Scroll-video preview | `03-preview-scroll-video.png` |
| Picture Reveal preview | `04-preview-picture-reveal.png` |
| Parallax preview | `05-preview-parallax.png` |
| Product showcase preview | `06-preview-product-showcase.png` |
| Image gallery preview | `07-preview-image-gallery.png` |
| Beginner Studio | `08-studio-beginner.png` |
| Advanced Studio | `09-studio-advanced.png` |
| Selected element with positioning controls | `10-selected-element-positioning.png` |
| Layout and Position properties | `11-layout-and-position-properties.png` |
| Custom multi-element scene | `12-custom-multi-element-scene.png` |
| Desktop and mobile versions of it | `13-custom-scene-desktop.png`, `14-custom-scene-mobile.png`, editing the mobile layout: `18-mobile-layout-editing.png` |
| Publishing interface | `15-publishing.png` |
| Completed Elementor frontend | `16-elementor-frontend-desktop.png`, `17-elementor-frontend-mobile.png` |

"Before" images from rc.3 are in `docs/ux/before/` and `docs/ux/after/`. Honest notes from looking: the layered-parallax template's text still overlaps its pictures; text-only templates are plain next to the showcase sites; a very large pink error banner appears (and pushes the layout) when a scene's background type is Picture with no picture chosen (pre-existing, not changed).

## 5. Workflows A and B: what was run, and what it is

Both were run as scripts (`tests/wp/rc4-workflows.mjs`) against the shared lab with real clicks, typing, drags and the real front end. **They are developer walkthroughs by someone who knows where everything is. They prove the paths can be completed; they say nothing about whether a person who has never seen the product can find them.**

- **Workflow A** (first-time user, 12 steps): all 12 pass. Step 5 (replace demo media) is the step that failed before the fix above. Step 10 (insert into Elementor) uses the Shortcode widget for a free scene and the Section widget's scene picker for others.
- **Workflow B** (experienced designer, 15 steps): all 15 pass, including free dragging in the preview, tablet and mobile placement, undo and redo, Beginner and Advanced without loss, publish, Elementor (shortcode route), front end at desktop and mobile, export and re-import with identical placement, device overrides and timing. Step 14 found and fixed a defect: exporting a free scene that had a background picture lowered its format version to 4, so it could not be imported again.

## 6. Human acceptance (required, not done)

- Novice: `docs/NOVICE-ACCEPTANCE-TEST.md`, updated for rc.4. Uncoached tasks; the observer records where the person started, whether they could preview and select, customise, publish, how long each took, errors or confusion, and every point where help was given, with pass criteria.
- Advanced user (the owner): `docs/ADVANCED-ACCEPTANCE-TEST.md`, new. Fifteen tasks that mirror Workflow B, with a record sheet and the question "what stopped you doing what you wanted".
- Status of both: **not run**.

## 7. Package size, before and after

| | rc.3 | rc.4 |
|---|---|---|
| WordPress plugin ZIP | 236,178 bytes (51 files) | 2,376,759 bytes (111 files) |
| Unzipped | 821,325 bytes | 3,016,940 bytes |
| Of which sample media | none | 2,121,472 bytes (23 WebP pictures, `summit-ascent.mp4` 656 KB with its cover, 33 gallery stills 159 KB, manifest) |

The increase is the sample media. It is stored once in the plugin; **nothing is imported into the Media Library until someone chooses a template that needs it, and then only that template's files.**

## 8. Packages (`dist/release/`, gitignored; `release-manifest.json`, `SHA256SUMS`)

| Package | Version | SHA-256 |
|---|---|---|
| scroll-craft-wp-1.0.0-rc.4.zip | 1.0.0-rc.4 | `93319bbf62e167767af1c2afaabbb4f99e4d3d0967e4bdf7f9a121685a99911c` (2,376,759 bytes; two builds identical) |
| scroll-craft-ai-0.5.0-rc.1.zip | 0.5.0-rc.1, **experimental** | `988453ff4f61952bd16155165a2af73ae3ad7c69e36e4aef5d169bf01b53adde` (unchanged) |
| scroll-craft-engine-1.1.0.tgz | 1.1.0 | `e6792d8f6fb9379d0197052da3608c9f5004c4694ba089dc888004578d08d02c` |
| scroll-craft-html-0.4.0.zip | 0.4.0 | `365b87fece72652c55ebb80fef64ded83202f25de096677b6fe8114502c28627` |

**The engine and HTML Edition hashes changed from rc.3 even though no engine code changed.** The engine package's metadata and its `engine-manifest.json` now state the scene schema range 1 to 5 (it said 1 to 4) because the plugin validator accepts format 5; a repository test compares the two and failed until they agreed. The engine source files, the engine version (1.1.0) and the HTML Edition version (0.4.0) are unchanged. `node tools/release-manifest.mjs verify` passes. **Bytes tested, honestly.** The full lab regression in section 3 ran on the first rc.4 build (`49fded46…`, 2,376,684 bytes). The first push then failed PHPCS and PHPStan (section 11), which I fixed with whitespace, a docblock alignment, one `phpcs:disable` and a PHPStan ignore for three `require_once` lines: the shipped ZIP changed by 75 bytes to `93319bbf…`. I rebuilt, reinstalled that ZIP in the lab and re-ran the PHP unit tests (1296/1296) and Workflows A and B (28/28); I did not repeat the rest of the lab suites on the final bytes.

## 9. Upgrade and rollback

Rehearsed in the lab with the real packages after the verified snapshot: rc.4 installed, **rc.3 ZIP installed over it (roll back)**, then the rc.4 ZIP over that again. Each step left the plugin active, the 10 scenes in place and the site front page returning 200; deactivate then reactivate on rc.4 also kept the 10 scenes with the front page 200. (Free-layout scenes were not part of this rehearsal because the lab's older scenes pre-date them.) **Rolling back is lossy for free-layout scenes:** formats 1 to 4 open in rc.3, format 5 does not. Snapshot before upgrading: `backups/13-pre-rc.4-regression-2026-12-16.sql`. Clean install, minimum-version (WordPress 6.6, PHP 8.2) and uninstall run in disposable wp-env in CI (`wordpress.yml`), not the shared lab, and are not claimed here until CI is green.

## 10. Known limitations and what was not tested

1. **No human usability or advanced-user acceptance.** The release gate.
2. **The Elementor Scroll Craft Section widget cannot hold a free layout.** A free scene goes into Elementor with the Shortcode widget; the widget refuses to load a free scene (with a message) rather than dropping its placement. Elementor widgets for free scenes would be a larger change to the widget's controls and was out of scope.
3. Free placement is in percent of the stage; no multi-select, grouping, rulers or grid; fonts are scene-wide. Pieces are shown finished and still in Edit layout and animate in Preview animation.
4. Templates: layered parallax overlaps text and pictures; text-only templates are plain.
5. Browsers: Chromium (Edge), Firefox and WebKit builds on Windows. **Brave not available, real Safari, real phones and touch, and screen readers were not tested.** Tablet and mobile preview sizes were run on Chromium only. Edge logs a `act "pin" will not pin` console warning in the preview frame (uninvestigated; the preview works).
6. Pictures are original or CC0 and recorded in `docs/DEMO-ASSETS.md`; each licence is recorded from the source page's stated terms and should be re-checked by the owner before any public release. The sample video is an original montage; it is 656 KB and short.
7. PHPCS, PHPStan, the clean-install and minimum-version cells: run in CI, not locally. PRO Elements and Elementor Pro: not installed or tested (owner approval pending).
8. `languages/scroll-craft-wp.pot` carries the new version but was not regenerated for new strings.

## 11. Commits and CI

Pushed to `development` (no force-push, nothing merged). First push `73cafb9`: the main CI matrix was green on Ubuntu (Node 18, 20, 22, 24), Windows and in both Firefox and WebKit browser jobs, **but the run was marked failed** because the macOS job was cancelled (the same unexplained macOS cancellation noted in the earlier history) and, in the WordPress workflow, **PHPCS and PHPStan failed on my new code** (4 doc-comment and alignment errors, a second class in one file, three `require_once` lines PHPStan cannot resolve). Both are fixed in the next commit; results of that run: **second push `7c4c2b6`: CI (all Node and OS cells including macOS), the WordPress workflow (PHPCS, PHPStan, WordPress 6.6.2 with PHP 8.2 through latest with PHP 8.4, Elementor 3.28.4 and current) and Quality gates (Lighthouse, accessibility regression, performance invariants, mutation tests, dependency audits, all four packages byte-identical on Linux, Windows and macOS) all green.**

Commits on `development` since rc.3 (`5362465`): `924905f` previews and sample media, `1b0df5a` free layout, `0d1be68`, `ad3d43e`, `d91c181`, `e7eb711`, `2f65ca1`, `73cafb9`, `7c4c2b6`. Central standards repository (`Website-Development-Roadmap`: ROADMAP, BACKLOG, `plugins/scroll-craft.md`) updated with this status. Early commits in this series lack the co-author trailer; history was not rewritten.
