# Compatibility

What Scroll Craft is supported on, where each claim is tested, and what is **not** tested. "Tested" means a named command ran and passed; the evidence column says where. Anything not in a "tested" cell is untested.

## Support matrix

| Component | Supported | Tested in CI | Tested by hand / lab | Not tested |
|---|---|---|---|---|
| WordPress | 6.6 and newer (plugin header) | 6.6.2 (minimum), latest stable, 6.8.13 (`wordpress.yml`, wp-env) | Lab WP 7.2 | 6.7, 6.9 to 7.1 individually, multisite, any non-wp-env hosting stack |
| PHP | 8.2 and newer | 8.2, 8.3, 8.4 (wp-env containers); PHP unit and renderer suites on Ubuntu runners' PHP | Lab PHP 8.3.17; local PHP 8.3 | 8.5, PHP 8.1 and older (refused by the header) |
| Elementor Free (widget) | 3.5 and newer (API guard only) | 3.28.4 (`tests/wp`, real editor lifecycle) | Lab 4.4.3 (Atomic editor era) | Versions between, older than 3.28.4, Elementor Pro, PRO Elements (optional compatibility target: not installed, no purchase), Cloud |
| Gutenberg / block editor | Core editor of the WordPress versions above | `tests/wp/block-editor.mjs` in the wp-env matrix | Lab | Gutenberg plugin builds, Full Site Editing templates other than the five themes in `widget-matrix.mjs` |
| Themes | Any; sticky pinning needs no ancestor with `overflow` hidden/auto/scroll | Twenty Twenty-Four, Twenty Twenty-One, Hello Elementor (wp-env); simulated hosts in `engine-browser.test.mjs` | Lab theme `ipsum` | Other themes, builders other than Elementor |
| Browsers | Current Chrome/Edge, Firefox, Safari engines | Chromium family (Chrome/Edge on runners), Firefox and WebKit (Playwright builds), see below | Edge on Windows | Real Safari on macOS or iOS, Samsung Internet, older browsers, Playwright device emulation is not a device |
| Operating systems | Windows, Linux, macOS for the tooling | Node matrix: Ubuntu (Node 18, 20, 22, 24), Windows (22), macOS (22); WebKit on Ubuntu and macOS | Windows 11 | Real touch hardware, assistive-technology screen readers |
| Node (development tooling only) | 18+ (browser tests need 20+) | as above | Node 24 | Node 16 and older |

## Browser matrix in detail

Selected with `SCROLLCRAFT_BROWSER=chromium|firefox|webkit` (default `chromium`), implemented in `tests/support/browser.mjs`. `SCROLLCRAFT_REQUIRE_BROWSER=1` turns a missing browser into a failure; without it a missing browser skips with the reason printed. Firefox and WebKit come from `npx playwright-core install firefox webkit` (playwright-core 1.66.0, pinned).

Results from a local run on Windows 11 (Playwright Firefox build 1586 and WebKit 27.2), after the fixes described below:

| Suite | Chromium | Firefox | WebKit |
|---|---|---|---|
| `browser-required` | 1/1 | 1/1 | 1/1 |
| `engine-browser` | 27/27 | 27/27 | 27/27 |
| `engine-cleanup` (new) | 6/6 | 6/6 | 6/6 |
| `timeline` | 12/12 | 12/12 | 12/12 |
| `wp-renderer` | 11/11 | 11/11 | 11/11 |
| `wp-html-export` | 3/3 | 3/3 | 3/3 |
| `guard` | 11/11 | 11/11 | 11/11 |
| `mutation-guards` | 4 pass, 1 skip | 4 pass, 1 skip | 4 pass, 1 skip |

CI (`ci.yml`, job `cross-browser`) runs these on Firefox (Ubuntu), WebKit (Ubuntu) and WebKit (macOS). Those CI jobs had not run when this was written; only the local run above is evidence.

Differences found by running the suites on the other engines, none of which is an engine defect:

- **"No JavaScript" tests** (`engine-browser`, two tests) switch scripting off and read computed styles through the Chrome DevTools Protocol, which exists only in Chromium. On Firefox and WebKit the page is loaded with the stylesheet and without the engine script, and read normally. That proves the same CSS claim (nothing is hidden until the engine marks the page ready) but does not exercise the browser's own scripting-off switch. Documented in the test.
- **Timeline drag** (`timeline.test.mjs`): the helper moved the pointer outside the viewport. Firefox does not deliver such moves, so the "drag past the end" assertion failed there. The helper now keeps the pointer inside the viewport.
- **`isMobile`**: not implemented by Firefox in Playwright (throws). `DEVICES.tablet/mobile` drop that single flag on Firefox and keep viewport, touch and scale factor.
- **Failed assertions can hang Firefox's teardown**: a test that throws before closing its page left the Firefox process alive and the file hung for 12 minutes. CI sets `--test-timeout` so a hang fails by name; the passing suites close their contexts.

Explicit skips (reason printed in the test output):

| Test | Skipped on | Why |
|---|---|---|
| `mutation-guards`: service workers blocked in the guarded browser | Firefox, WebKit | `serviceWorkers: "block"` is asserted only on Chromium, where the verification harness (`shoot.mjs`) runs. |
| Anything needing PHP | macOS cross-browser job | macOS runners are not required to have PHP, as in the existing `test` job; Ubuntu runs them with `SCROLLCRAFT_REQUIRE_PHP=1`. |
| All browser suites | Node 18 | Playwright 1.66 needs Node 20+ (existing, documented in `ci.yml`). |

`smoke.test.mjs` and the scripts it drives (`shoot.mjs`, `doctor.mjs`) are the Claude plugin's own harness and run Chromium only by design.

## What is tested where

| Layer | CI | Local lab (WordPress Plugin Lab) | Manual |
|---|---|---|---|
| Engine behaviour, containment, teardown | `engine-browser`, `engine-cleanup` on three engines | | |
| PHP validator, renderer, exchange, authorization (simulated) | `php tests/php/run.php`, `tests/mutation-guards` | | |
| Real WordPress: install from ZIP, editors, library, REST, uninstall | `tests/wp` on wp-env (6.6.2/8.2, latest/8.3, 6.8.13/8.4) | shared lab, after snapshot | |
| Plugin Check (WordPress.org rules) | wp-env job | | |
| Static analysis | PHPCS, PHPStan (`wordpress.yml`), exact versions from `composer.lock` | | |
| Reproducible packages | ZIP and engine tarball byte-identical on six platform/Node cells | | |
| Clean install, minimum versions, upgrade, uninstall | wp-env (disposable) | never in the shared lab | |
| Real devices, real Safari/iOS, screen readers, third-party plugin interactions | | | **not covered** |
| Lighthouse, axe, performance budgets | placeholders marked in `ci.yml` and `wordpress.yml` | | requested separately |

## Versioned guarantees

- **Engine:** semantic versioning of the `data-sc-*` and CSS-class contract; same version means the same JS file in both editions (`docs/ENGINE-DISTRIBUTION.md`).
- **Scene documents:** versions 1 and 2 are read; the newest is written. Imports from a newer exchange version are refused with an update message rather than guessed.
- **Plugin:** a downgrade leaves scenes stored as ordinary blocks and posts; they are re-validated on render.
- **Not promised:** pixel-identical output across browsers, behaviour inside themes or builders that clip scrolling (the plugin diagnoses it), or any version outside the "Tested in CI" column.

## Phase 5 closeout notes (0.4.0)

- **Elementor 3.28.4 on PHP 8.4.** Elementor Free 3.28.4 (the version the CI matrix installs) predates PHP 8.4 and prints "Implicitly marking parameter ... as nullable" deprecations from its own prefixed vendor code. On the first request of a brand-new PHP 8.4 site those notices replaced the whole page (an empty body whose text was only the notices); later requests were fine. This is Elementor's, not Scroll Craft's: the plugin's own PHP suite (783 checks) passes on PHP 8.4. The real-WordPress suite now makes one throw-away request per page before measuring and ignores diagnostics that come from Elementor's own files (anything from Scroll Craft's files still fails the test). Result on a fresh WordPress 6.8.13 + PHP 8.4 site: 38/38. Treat Elementor 3.28.x with PHP 8.4 as "works after the first request, with notices from Elementor"; newer Elementor releases were not tested in that cell.
- **What ran where (local, 2026-12-13/14):** WordPress 6.6.2 + PHP 8.2: 38/38; 6.8.13 + PHP 8.4: 38/38; WordPress 7.2 + PHP 8.3: 37/37 (before the uninstall test was added); the shared lab on five themes: 0 failures. GitHub Actions results are recorded in ROADMAP.md.
- **Symlinked checkouts.** `engine.mjs check` used to do nothing, and exit 0, when the script was reached through a symlink (macOS temp directories). It compares real paths now.

## Phase 6 closeout (1.0.0-rc.1)

Everything below was run on **disposable wp-env** sites on the development machine (Windows 11, Docker) on 2026-12-14, with the exact release ZIPs, unless it says "CI". Scripts: `tests/wp/closeout.mjs`, `tests/wp/multisite.mjs`, `tests/wp/upgrade-matrix.mjs`. The shared lab was used only for the visual and functional suites listed in `docs/WORDPRESS-PLUGIN-LAB.md`.

| Question | Environment | Result |
|---|---|---|
| Clean install, mixed configurations (core only; core + add-on; add-on without core; add-on disabled), uninstall with and without the delete-data opt-in, add-on uninstall | WordPress 7.2, PHP 8.3, Elementor 3.28.4 | 19 of 19 checks pass (32 of 32 with the plugin checks below) |
| Same checks | WordPress 7.2, **PHP 8.5.13**, **current Elementor 4.4.3** | 19 of 19 pass; upgrade and rollback matrix 30 of 30; add-on ledger test 15 of 15 and add-on suite 52 of 52. PHP 8.5 is therefore *evaluated*, not yet *supported*: the CI matrix does not include it. |
| Elementor CSS printing: external files and internal `<style>`, first and second request after a CSS flush | Elementor 3.28.4, PHP 8.3 | widget renders, no PHP message, Elementor prints its CSS the chosen way |
| Caching and minification: Autoptimize 3.1.18 (JS and CSS aggregation, HTML minify), WP Super Cache 3.1.7 | real browser, Chromium | page renders; the section mounts and pins; no script error. Autoptimize really aggregated (cache files referenced in the page) and WP Super Cache really wrote static files, so the check is not vacuous |
| Free SEO plugins: Yoast SEO 29.1, Rank Math 1.0.284, All in One SEO 5.0.6.2 | same | page renders; the section mounts and pins; no script error |
| Multisite (subdirectory network, WordPress 7.2, PHP 8.3) | main site and a second site | 17 of 17: network activation, block pages render on both sites, add-on active on one site only, its tables use that site's prefix, none on the other site, network deactivate and reactivate |
| Elementor current (4.4.3) on PHP 8.4 | CI "WP latest + PHP 8.4 + Elementor current" | passes in CI (run of 2026-12-14). Old Elementor on PHP 8.4 is **not** called compatible: 3.28.4 prints deprecation notices from its own code on the first request of a fresh site; the CI cell for it passes because the tests warm the site up first, which hides that. |
| Block and classic themes, Hello Elementor | CI (Twenty Twenty-Four, Twenty Twenty-One, Hello Elementor) | see CI; lab: theme `ipsum`, five themes in the earlier closeout |
| Firefox and WebKit | CI (Playwright builds) | engine behaviour suites pass on both; axe is Chromium only |

Versions of the third-party plugins are those WordPress.org served on the day (listed above); other versions are untested. Caching and SEO plugins were run with their default or the stated settings only; a site with page-cache plus CDN plus a "delay JavaScript until interaction" feature was **not** tested, and such features can delay the engine until a user interacts (the content is still readable, as the no-JavaScript markup is complete).

### Not available here, and therefore not tested
Real Safari on macOS or iOS, physical phones and tablets, Samsung Internet, assistive technology (NVDA, JAWS, VoiceOver, TalkBack), Elementor Pro and PRO Elements (not installed, nothing purchased; owner approval required), managed hosts with their own caching layers, WordPress 6.7 and 6.9 to 7.1 individually, PHP 8.5 in CI.

## rc.2 closeout (1.0.0-rc.2)

- Tested in rc.2: WordPress 7.2 on PHP 8.3.17 with Elementor 4.4.3 and Hello Elementor (shared lab: editor lifecycle 24/24, visual 21/21, widget matrix 41/41, library security 65/65), Twenty Twenty-Four with the block editor (18/18); Chromium (Edge) for everything, **Firefox and WebKit (Playwright builds, not Safari)** for the position, engine, renderer, export, design and accessibility suites. CI (GitHub Actions) covers wp-env on WordPress 6.6.2, 6.8.13 and latest, PHP 8.2 to 8.4, Elementor 3.28.4 and current.
- Not re-run in rc.2: the other four lab themes, wp-env minimum-version and uninstall tests locally (CI runs them), macOS functional jobs in CI (no runner was assigned on four attempts; the macOS release-package job in Quality gates passed).
- Scene format 4 is read by rc.2 only. Scenes saved by rc.2 that use none of the new features keep an older format version and open in 0.4.0 to 1.0.0-rc.1; a scene that uses them is refused by an older validator as an unsupported version rather than rendered wrongly (in rc.1 the "wrong version" fixture was version 4, so this is by construction; no older plugin build was installed to confirm it end to end).

## 1.0.0-rc.3 closeout (2026-12-16): the first-time experience

Evidence and numbers: `docs/RELEASE-READINESS-1.0.0-rc.3.md`.

| Item | rc.3 status |
|---|---|
| WordPress 7.2, PHP 8.3.17, Elementor 4.4.3, Hello Elementor (shared lab, the exact rc.3 ZIP) | tested: studio flow 49/49 (new), lifecycle 27/27, visual 21/21 (also with Wordfence), block editor 18/18, widget matrix 41/41, library security 65/65 |
| Twenty Twenty-Four, Twenty Twenty-Five, Twenty Twenty-One, `ipsum`; Wordfence 9.2.1 active | tested: widget matrix 41/41 on each |
| Scene Studio, template gallery, Start here, Learn, scene list | tested in **Chromium (Edge) only**: automated walkthrough with axe-core (no WCAG 2.1 A/AA violations on Start here, the gallery, the Studio in Beginner and Advanced, My scenes and Learn; the two dialogs were not machine-checked), keyboard focus order, 782 px layout without sideways scrolling, reduced motion |
| Studio in Firefox, WebKit, real Safari, iOS, physical devices, screen readers | **not tested** (the public pages and the showcase were re-run in Chromium, Firefox and WebKit builds) |
| Upgrade from rc.2 and from the unpublished 1.0.0 candidate; deactivate and reactivate; rollback to rc.2 and forward again | tested in the lab with the real packages; scenes kept; a clean install and the minimum versions run in CI (wp-env) |
| PRO Elements, Elementor Pro | **not installed, not tested**; owner decision pending |

Behaviour worth knowing: the Studio saves through the WordPress REST API, so it needs the same permission as editing a post (`edit_posts`). A security plugin that blocks the REST API for logged-in users would stop saving; the Studio then says so and offers the block editor. Version ordering: WordPress treats `1.0.0-rc.3` as older than `1.0.0`, so putting rc.3 over the unpublished 1.0.0 candidate is a "downgrade" for version-comparing tools; it works and was tested.

## 1.0.0 closeout (2026-12-15)

Evidence and numbers: `docs/RELEASE-READINESS-1.0.0.md` sections 4 to 6.

| Item | 1.0.0 status |
|---|---|
| WordPress 7.2, PHP 8.3.17, Elementor 4.4.3, Hello Elementor 3.5.2 (shared lab) | tested: lifecycle 27/27, visual 21/21 (also with Wordfence), widget matrix 41/41, library security 65/65 |
| Twenty Twenty-Four, Twenty Twenty-Five (block), Twenty Twenty-One (classic), `ipsum` | tested: widget matrix 41/41 on each (all four themes were re-run for 1.0.0, unlike rc.2) |
| Gutenberg (core editor, block theme, Elementor off) | tested: 18/18 |
| Wordfence 9.2.1 active (default settings) | tested: front end 41/41, Elementor editor 21/21; firewall not tuned or attacked |
| PRO Elements 4.4.2, Elementor Pro | **not installed, not tested**; owner decision pending (`docs/PRO-ELEMENTS-EVALUATION.md`) |
| Chromium, Firefox 162, WebKit 27.2 (Playwright builds) | showcase: 10 pages x 3 viewports each (`showcase/tests/cross-browser.mjs`), reduced motion (`showcase/tests/reduced-motion-media.mjs`), engine and renderer suites; see the readiness report for results and for what this WebKit build cannot do (blob video, Tab to links) |
| Real Safari, iOS, physical devices, screen readers | **not tested** |
| Upgrade rc.2 to 1.0.0, deactivate, reactivate, roll back to rc.2 (lab); clean install, minimum versions, uninstall (wp-env in CI) | tested |

Behaviour worth knowing, found in this pass: a clip the browser cannot decode now leaves the cover picture showing (engine 1.1.0, `tests/engine-cleanup.test.mjs`); before the fix the stage went black.
