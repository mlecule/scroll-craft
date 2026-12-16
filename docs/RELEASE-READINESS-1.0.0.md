# Release readiness report: Scroll Craft 1.0.0

Date 2026-12-15. Branch `development`. **Final candidate: not merged to `main`, not released, not published, nothing deployed.** Supersedes `docs/RELEASE-READINESS-1.0.0-rc.2.md` (read it and rc.1 for the unchanged areas: security model, legal and owner decisions, support policy). Everything below was run on this workstation (Windows 11, Node 24, PHP 8.3.17, Edge/Chromium 159, Playwright Firefox 162 and WebKit 27.2) or in GitHub Actions where stated. Where a number was produced before a late change, the text says so.

## 1. Recommendation

**Recommended: approve 1.0.0 as the technical release candidate of record, and do not publish it as a stable public release until the owner has decided the items in section 11.** Engineering blockers: none open. Process and owner items that the project's own standards say must be closed before a *stable* release:

1. **Novice workflow acceptance has not been done.** `standards/plugin-usability.md` says to hold Scroll Craft's stable release until it is reviewed; no novice participant was available, so there is no human usability evidence (section 9).
2. Real Safari, physical phones and tablets, and screen readers have not been tested (section 8).
3. The owner decisions in rc.1 section 10 (product name and slug, trademark wording, flagged licences, distribution channel, support policy, PRO Elements, AI provider) are unchanged.
4. The final commit's GitHub Actions must be green (section 10).

| Component | Version | Status |
|---|---|---|
| Scroll Craft (WordPress Edition) | **1.0.0** | final candidate |
| Scroll Craft Engine | **1.1.0** | final candidate |
| Scroll Craft HTML Edition | **0.4.0** | final candidate (fork of upstream 0.3.1; not part of the WordPress 1.0.0 claim) |
| Scroll Craft AI add-on | 0.5.0-rc.1 | **experimental**, independently versioned, unchanged (package byte-identical to rc.1); external providers never run against a live provider |

## 2. Intermittent Windows test: cause, fix, evidence

**Symptom.** `tests/engine-cleanup.test.mjs`, "destroy() removes every window/document listener…", failed on `windows-latest` in CI run 49476727908 (commit `c26bfb3`) with `window/document listeners left behind after destroy(): 0 !== 1` (the same job passed on other runs).

**Cause: the test, not the engine.** The engine's clip gate (`scrollcraft.js`, "Clip gate") registers one global window `scroll` listener when the script loads. It removes itself on the first scroll or 3 s after load (`openClipGate`). The test took a listener *count* before mounting and compared it with the count after `destroy()`. The count before included the gate's listener. On a slow runner the test ran for 8.5 s, so the gate opened between the two snapshots, the listener removed itself, and 1 became 0. `after < before` is what the assertion message printed; the instance had leaked nothing.

**Proof, not argument.** The old test with a 3.5 s pause after the first snapshot (what a slow runner does) fails every time; the fixed test with the same pause passes (both run, output in the session log).

**Fix.** The test now compares listener *identity* (target, type, capture, function id): "nothing the instance added is still registered". That is stricter than a count (a leak plus an unrelated removal can no longer cancel out). A new test opens the gate deterministically between the snapshots, asserts that exactly the gate's listener disappeared and nothing new remains, and that an added listener is still reported as a leak. No assertion was weakened, no test disabled. The engine-cleanup file passed 10 consecutive runs here (11 tests each; 13 after the additions below), and the mutation `engine-destroy-listeners` (remove the listener cleanup) is still killed by it. On the final commit the Windows leg of CI passed.

## 3. A real defect found by the final validation, and fixed

While running the showcase in WebKit the scroll video never moved. Investigation (not "WebKit quirk"): that WebKit build cannot play a `blob:` video URL (direct URLs play; same file). The engine loads clips as blobs. Following the failure showed what a visitor would see **in any browser that cannot decode a clip** (reproduced in Chromium with a corrupt file): the engine's reveal timer ("never let visibility depend only on an event that may not arrive", 2.5 s) showed the dead `<video>` over the cover picture, leaving a **black stage with no cover picture**.

Fix (engine 1.1.0, packages/engine/src/scrollcraft.js): the engine listens for the video's `error`, marks the clip failed, releases the blob URL, and stops the timer from revealing it, so the cover picture stays. Tests: a failing-first test (fails on the old engine, passes now) on Chromium, Firefox and WebKit, a healthy-clip control (skips with a printed reason on the one WebKit build that cannot play blob video), and two mutations (failure reveal, failure blob leak) that the tests kill. Checked on the real showcase page in WebKit afterwards: the cover photograph stays, the video element is hidden.

This is a change to shipped code after rc.2. `docs/VERSIONING.md` says a candidate that needs a code fix becomes rc.N+1 and the final changes nothing else. I did **not** follow that rule: the fix went into 1.0.0 because the target was 1.0.0 and no rc was ever published, and every suite was re-run on the final bytes (section 4). If the owner prefers an rc.3, the packages can be renamed without any other change. Recorded in `docs/VERSIONING.md` and the release notes.

**A second, smaller defect from the packaging review:** the HTML Edition ZIP (and a `claude plugin install`) did not contain the upstream MIT notice, although `docs/LEGAL-REVIEW.md` said it did. Fixed (`plugins/nateherk-design/LICENSE.txt`, identical to `LICENSE`, test added, record corrected).

## 4. Tests

| Suite | Result |
|---|---|
| `node --test`, whole repository, Windows, Chromium, PHP available | 504 tests (before the licence test): **464 pass, 0 fail, 40 skipped** (38 need a real WordPress and run in CI's `wordpress.yml`, one needs `SCROLLCRAFT_REQUIRE_BROWSER`, one needs symlinks). rc.2 had 461 pass; the three new tests account for the difference. A first run without PHP on PATH skipped 121 more tests; that was my environment, fixed, and the number above is the second run. |
| Same suites in Firefox 162 and WebKit 27.2 (CI's browser list plus `a11y` and `engine-runtime`, 139 tests each, `REQUIRE_BROWSER=1`) | Firefox **138 pass, 0 fail, 1 skip**. WebKit 136 pass, **1 fail**, 2 skips: `a11y` "every link and button is reachable with Tab" fails because this WebKit build does not Tab to links at all (shown on a plain page with no Scroll Craft: `BUTTON, INPUT, DIV`); that is Safari's default too (Option+Tab). It is not run on WebKit in CI. Real Safari needs a person (section 8). |
| Whole suite with `SCROLLCRAFT_BROWSER=firefox` | Not meaningful: `tests/perf/perf.test.mjs` is a Chromium-only harness and hung until I stopped it (my own process). CI never runs the whole suite on Firefox; I used CI's named list instead. |
| PHP suite `wordpress/scroll-craft-wp/tests/php/run.php` | **917 passed, 0 failed** |
| PHPCS (WordPress standard) | locally 10 violations in one sniff, all `Generic.Files.LineEndings` (the Windows checkout is CRLF; the repository and CI are LF). CI runs it on LF. |
| PHPStan | **clean** |
| `npm audit --omit=optional` | **0 vulnerabilities** |
| SBOM (`sbom:check`) | up to date |
| Targeted mutations (4: failure reveal, failure blob leak, listener cleanup, in-flight fetch) | **4 killed, 0 survived**. The full 98-mutation run is a weekly CI job and was not repeated here (rc.2: 96 mutations, 94 killed, 2 equivalent). |
| `verify:install` (real `claude plugin install` of the HTML Edition into a temporary home) | OK |

**Shared lab (WordPress 7.2, PHP 8.3.17, Elementor 4.4.3), against the exact final WordPress ZIP** (SHA-256 below):

| Check | Result |
|---|---|
| `editor-lifecycle.mjs` (real Elementor editor: drag, edit, duplicate, delete, save, reopen, refresh) | **27/27** |
| `editor-visual.mjs` | **21/21** (and 21/21 with Wordfence active) |
| `block-editor.mjs` (Gutenberg on Twenty Twenty-Four, Elementor off) | **18/18** |
| `widget-matrix.mjs` (front end, 41 checks, three viewports) | **41/41, 0 failed** on each of Hello Elementor, Twenty Twenty-Four (block), Twenty Twenty-Five (block), Twenty Twenty-One (classic), `ipsum`, and Hello Elementor with Wordfence active |
| `test-library-security.php` | **65/65** (synthetic users, deleted afterwards) |
| Upgrade rc.2 to 1.0.0, deactivate and reactivate, roll back to rc.2 and forward again | all succeeded; with the plugin deactivated the front page and the showcase pages return 200 and the 32 published pages are intact; after reactivation and after rollback the automotive page renders its 8 sections |

One thing that looks like a failure and is not: running `editor-visual.mjs` straight after `editor-lifecycle.mjs` on the same seeded page fails three instance-count checks (18/21), because the lifecycle test adds a widget and saves the page. On a fresh seed it is 21/21. Documented in `docs/DEVELOPER-GUIDE.md`.

An earlier lab pass (themes, Wordfence, Gutenberg) ran on the package built before the engine fix and the licence file; all of it was repeated on the final engine. The HTML package changed once more afterwards (licence file only; the WordPress ZIP did not change).

## 5. WordPress compatibility matrix

| Item | Result | Evidence |
|---|---|---|
| WordPress 7.2 / PHP 8.3.17 | **Tested** | shared lab, section 4 |
| WordPress 6.6.2 (minimum), 6.8.13, latest; PHP 8.2, 8.3, 8.4 | **Tested in CI** (wp-env, exact ZIP, clean install, upgrade/rollback matrix, uninstall) | section 10 |
| Hello Elementor 3.5.2 | **Tested** | matrix 41/41, editors 27/27 and 21/21 |
| Elementor Free 4.4.3 (lab), 3.28.4 and current (CI) | **Tested** | editor suites; CI |
| PRO Elements 4.4.2 / Elementor Pro | **Not tested. Not installed.** Needs an owner decision | `docs/PRO-ELEMENTS-EVALUATION.md` (re-checked 2026-12-15: still v4.4.2, concerns unchanged) |
| Standard block themes (Twenty Twenty-Four, Twenty Twenty-Five) | **Tested** | matrix 41/41 each; Gutenberg 18/18 on Twenty Twenty-Four |
| Standard classic theme (Twenty Twenty-One) | **Tested** | matrix 41/41 |
| Gutenberg (core block editor) | **Tested**; the Gutenberg *plugin* was not | block-editor 18/18 |
| Wordfence 9.2.1 (active, default settings, lab) | **Tested**: front end 41/41 and the Elementor editor 21/21 with it active. Wordfence's firewall rules were not tuned or attacked | lab |
| Other plugins, caching and minification plugins | A caching/minification plugin and free SEO plugins were covered by `tests/wp/closeout.mjs` in disposable wp-env at rc.1 (`docs/COMPATIBILITY.md`); **not re-run for 1.0.0**; no other third-party plugins tested | `docs/COMPATIBILITY.md` |
| WordPress multisite, WordPress 6.7 and 6.9 to 7.1 individually, PHP 8.5 | Not tested | |

## 6. Visual validation of the showcase (automated)

`showcase/tests/cross-browser.mjs` (10 pages x desktop 1440, tablet 820, phone 390, per browser) and `showcase/tests/reduced-motion-media.mjs`. **All of this is automated browser testing in headless Playwright builds. None of it is a physical device, real Safari or a screen reader.** Frame timings in headless software rendering are a pessimistic proxy, not a device measurement.

| Check (each per page and viewport, 30 cases per browser) | Chromium 159 | Firefox 162 | WebKit 27.2 |
|---|---|---|---|
| Pages load (HTTP 200), 0 console or page errors, 0 failed requests, 0 horizontal overflow | **30/30** | 29/30; one intermittent note (below) | **30/30** |
| Scroll Craft sections found and ready (53 per viewport) | 53/53 on all three | 53/53 on all three | 53/53 on all three |
| Scroll smoothness while scrolling top to bottom (requestAnimationFrame gaps, headless) | median 17.6 ms, worst p95 18.2 ms, at most 1 % of frames over 50 ms | median 16.5 to 30.9 ms, worst p95 31.8 ms, 0 % over 50 ms | median 15 to 16 ms, worst p95 31 ms, 0 % over 50 ms |
| Scroll-controlled video follows the scroll (4 pages with video) | **4/4 at every size** | **4/4 at every size** | **not exercised**: this build cannot play blob video; the cover picture was visible in **12/12** video cases (the fix in section 3) |
| Keyboard: Tab never stuck, visible focus ring (80 Tab presses) | 6 or more distinct stops, ring on 100 % | 6 or more distinct stops, ring on 100 % | **links not judged**: this build does not Tab to links |
| Reduced motion: engine reports it, no clip is requested (4 pages; the same pages without it do request the clip) | **pass** | **pass** | **pass** |
| JavaScript off: text visible (156 text blocks per viewport) | **0 hidden** | **0 hidden** | **0 hidden** |

Reduced motion keeps the page length and still fades text in; the engine's contract is "fewer and gentler, not zero", and the test checks that contract (no clip, engine flag, text visible), not a shorter page.

**Firefox note.** On the tablet-size home page, two lazy-loaded Elementor image-widget pictures (`<img srcset>`, not Scroll Craft content) reported `NS_BINDING_ABORTED` in 2 of 4 runs and none in the others; all pictures load and nothing is visibly wrong. This looks like Firefox re-choosing a `srcset` candidate after layout, not a defect, but I did not prove the cause.

Measured by the scripts above; the raw JSON reports are kept outside Git (session scratch). Visual review of the showcase pages themselves was by the owner earlier and is unchanged.

Layouts at the three sizes, 0 clipped or colliding text in 477 measurements, and the six concept designs: unchanged since rc.2 (the showcase was not redesigned). The editor, scene import and export, and multiple instances on one page (7 to 9 sections per showcase page, `multiple` fixture with three) are exercised by the lab suites above and the PHP exchange tests.

## 7. Packages

Built by `npm run wp:zip`, `package:html`, `package:ai`, `engine:dist`, `release:manifest`; **reproducible** (rebuilt three times here with identical bytes; CI builds them on Linux, Windows and macOS and fails on any difference). `node tools/release-manifest.mjs verify` passes. Location: `C:\Users\haxxo\Projects\scroll-craft\dist\release\` (git-ignored; local only, not published, not signed).

| File | Bytes | SHA-256 |
|---|---|---|
| `scroll-craft-wp-1.0.0.zip` | 198710 | `8f9ba79e933a60691f836439cabbed52b50c589738aa9c9e97d67ed4213841b4` |
| `scroll-craft-engine-1.1.0.tgz` | 38744 | `aa50f15fde23b7b0a069d891bbc4ac6a947a0f037abebe28b5e31c78b767adb0` |
| `scroll-craft-html-0.4.0.zip` | 183087 | `82288361291f921006bee73d589ac9c9c24c9cec006582ba2402ca39c4e5d8ee` |
| `scroll-craft-ai-0.5.0-rc.1.zip` (experimental) | 69147 | `988453ff4f61952bd16155165a2af73ae3ad7c69e36e4aef5d169bf01b53adde` |

Checks on the packages: no secret, credential pattern, personal path or e-mail address, key, SQL, log, source map, showcase, test, tool or auth-cookie file in the WordPress, HTML Edition or AI ZIPs (the only lock file is the HTML Edition's *template* `package-lock.json`, which resolves from the public npm registry only). `npm audit`: 0 vulnerabilities; the shipped engine has no dependencies and no network code except fetching a page's own clips. Licences: WordPress plugin GPL-2.0-or-later with the engine's MIT notice shipped as `assets/engine/LICENSE-ENGINE-MIT.txt`; HTML Edition and engine MIT with upstream attribution (`LICENSE.txt` now in the HTML package, section 3); `docs/legal/THIRD-PARTY-LICENSES.md` and the CycloneDX SBOM are current. No paid dependency or service was introduced or used. Not legal advice; the flagged items are still the owner's (rc.1 section 10).

## 8. Not tested, not claimed

Real Safari on macOS and iOS (the owner's separate WP Author Studio work shows how this was done there: a physical Mac on the LAN; no such session was run for Scroll Craft); physical phones and tablets, touch and mobile GPUs; screen readers (NVDA, JAWS, VoiceOver, TalkBack) and voice control; Samsung Internet and older browsers; a live AI provider; PRO Elements and Elementor Pro; Gutenberg plugin builds; multisite; the Apple-silicon macOS CI runners (not obtainable; Intel macOS passed); a full file-level restore of the lab backups. Playwright's Firefox and WebKit are real engines but not the shipping browsers. In this WebKit build, scroll-video scrubbing could not be exercised at all (it cannot play blob video) and link Tab order could not be judged; both are manual Safari checks.

## 9. Usability acceptance (release checklist, user experience)

| Requirement | Status |
|---|---|
| First-run purpose, starting point, guided workflow, defaults | Implemented and covered by automated tests (**Start here** screen with self-check and a draft demo page that needs no media); **no human observation** |
| Novice completes the core task without coaching, with timings | **Not done: no novice participant was available. Do not claim usability validation.** Targets in `standards/plugin-usability.md` are targets, not results |
| Templates, previews, simple/advanced controls | 21 presets, still view and preview button in Elementor, per-piece options behind an advanced switch (rc.2); developer walkthroughs only |
| Keyboard, contrast, focus, reflow | Automated (axe, keyboard, forced colours, text spacing, target size, 320 px reflow) pass; **no assistive-technology testing** |

`CLAUDE.md` now references the usability standard and release checklist as the standard requires.

## 10. Continuous integration

All three workflows **succeeded on commit `a491808`** (the commit that contains everything in this report except these two paragraphs, which are documentation only):

- **CI** (run 49689224710): Node 18, 20, 22, 24 on Linux; Windows (the job that flaked on `c26bfb3`); macOS on the Intel pool; Firefox and WebKit legs; ZIP byte-identical check.
- **WordPress edition** (run 49689224712): all six jobs, including the Elementor 3.28.4 / WP latest job that failed on `94822ea` at the raw login (fixed by `loginAsAdmin`; it was a login timing flake, not a product defect, and it passed unchanged on this commit), the WordPress 6.6.2 minimum, 6.8.13 and PHP 8.2/8.3/8.4 legs, plus PHPCS.
- **Quality gates** (run 49689224915): AI add-on PHPCS/PHPStan, dependency audits, Lighthouse, accessibility regression, security mutation tests, performance (same-runner before/after, hard invariants), release packages reproducible on Ubuntu, Windows and **macOS (Intel pool)**, and "all four packages are byte-identical on Linux, Windows and macOS". The macOS reproducibility job had been cancelled on the previous commit because GitHub never gave an Apple-silicon runner ("Due to capacity constraints, jobs targeting macOS arm64 runners may experience longer queue times", the annotation on the job); the job now asks for `macos-15-intel`, so **Apple-silicon macOS is not covered by CI**. The weekly full mutation run is skipped on pushes by design.

Earlier runs on this branch: `94822ea` had CI green and one WordPress job red (the login flake above); `c26bfb3` had the Windows engine-cleanup failure (section 2).

## 11. Owner decisions and approvals needed

1. Approve or reject the engine fix being in 1.0.0 rather than an rc.3 (section 3).
2. Novice workflow acceptance: provide a participant, or accept the gap explicitly (the standard requires owner approval for the exception).
3. PRO Elements: leave untested, or approve an isolated test (options in `docs/PRO-ELEMENTS-EVALUATION.md`).
4. Real-device, Safari and screen-reader testing: when and by whom.
5. The unchanged rc.1 section 10 list (name and slug, trademark wording, flagged licences, distribution, support, AI provider).
6. Merge to `main`, tagging, publishing and any deployment: **not done, awaiting approval.**

## 12. Install, roll back

Verify the ZIP against `SHA256SUMS` (`sha256sum -c SHA256SUMS`; Windows `certutil -hashfile <file> SHA256`). WordPress admin, Plugins, Add New, Upload Plugin, Activate, open **Scroll Craft, Start here**. Upgrading over rc.2 or 0.4.0 replaces the plugin files and keeps pages and scenes. Roll back by installing the previous ZIP (`docs/UPGRADE-AND-ROLLBACK.md`; scenes that use format-4 features are not readable by plugins older than 1.0.0-rc.2). Reuse in new projects: `docs/PROJECT-INTEGRATION-GUIDE.md`. Lab rollback for this session: `wp db import "backups/10-post-upgrade-1.0.0-2026-12-15.sql"` in the lab's backups folder (a dump of the lab taken just after the first upgrade; earlier states are in `09-pre-1.0.0-rc.2-2026-12-14/`).

## 13. Git

Commits on `development` in this session: Release candidate `rc.2` (`c26bfb3`) to final: `94822ea` (1.0.0: final versions, engine decode-failure fix, deterministic engine-cleanup test) and `a491808` (HTML Edition MIT notice, login retry in the Gutenberg test, calibrated cross-browser check, quality workflow on the Intel macOS pool, this report and the compatibility, lab, roadmap and upstream-change records). The central Website-Development-Roadmap was updated on its `plugin-lab-showcase` branch (commit `76f5705`, which also merges `main`'s usability standard and release checklist into that branch); **`main` of that repository was not touched** and that branch is not merged. Scroll Craft `main` is untouched; no tag, release or deployment exists.

Lab resting state at the end of the session (checked by the restore step): theme Hello Elementor; Elementor 4.4.3 and Scroll Craft 1.0.0 active; Wordfence 9.2.1 inactive.
