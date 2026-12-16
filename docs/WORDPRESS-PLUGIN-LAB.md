# WordPress Plugin Lab: local record and Scroll Craft results

Standard: `standards/wordpress-plugin-lab.md` in `mlecule/Website-Development-Roadmap`. No secrets are recorded here.
Recorded 2026-12-13 on workstation "Aaron" (Windows 11, LocalWP 10.2.0).

## Lab location and identity

| Item | Value |
|---|---|
| LocalWP site | WordPress Plugin Lab (id `sg63P0i50`) |
| URL | `http://wordpress-plugin-lab.local` (the standard says `wp-plugin-lab.local`; the site was created with this name, so treat this as the actual domain) |
| Path | `C:\Users\haxxo\Local Sites\wordpress-plugin-lab` (`app\public` is the web root) |
| Database | MySQL 8.4.0, database `local` (Local default credentials; Local-managed) |
| Stack | nginx 1.26.1, PHP 8.3.17, Mailpit 1.24.1 |
| WordPress | 7.2 (DB revision 64486), pretty permalinks `/%postname%/` |
| Other sites in LocalWP (untouched) | Open Minds Psychiatric Services, delores-barocco, AuthorSuite Testing |

## Installed versions

| Type | Item | Version | State |
|---|---|---|---|
| Theme | Hello Elementor | 3.5.2 | inactive |
| Theme | Twenty Twenty-Five (block) | 1.6 | inactive |
| Theme | Twenty Twenty-Four (block) | 1.7 | inactive |
| Theme | Twenty Twenty-One (classic) | 2.9 | inactive |
| Theme | Twenty Twenty-Three | 1.8 | inactive |
| Theme | ipsum (Local default) | 1.0 | **active** (resting state) |
| Plugin | Elementor Free | 4.4.3 | active |
| Plugin | Wordfence | 9.2.1 | inactive (activated only for the combination test) |
| Plugin | Scroll Craft (`scroll-craft-wp`) | 0.1.0 | active |
| Plugin | PRO Elements | not installed | blocked on security/license vetting (see below) |

Scroll Craft was installed from `dist/scroll-craft-wp-0.1.0.zip` (built from branch `development`, sha256 `3bca8096...289f3f` for the ZIP built on this Windows machine). The repository is the source of truth; the lab copy is disposable.

## Backups (outside the repo, never committed)

`C:\Users\haxxo\Local Sites\wordpress-plugin-lab\backups\`

| File | Contents |
|---|---|
| `00-pristine-wp-core.sql` | fresh WordPress 7.2, no extra plugins (12 tables) |
| `01-baseline-themes-elementor-wordfence.sql` | baseline: themes + Elementor + Wordfence installed (13 tables) |
| `02-with-scroll-craft-and-demo-pages.sql` | baseline + Scroll Craft 0.1.0 + demo fixtures |

00 and 01 were verified by importing into a scratch database (imported cleanly, expected table counts) which was then dropped. Restore with `wp db import <file>`. Database dumps only; uploaded media files are not in these backups.

## Tooling on this machine

No `wp`, `php`, `composer` or `zip` on PATH. WP-CLI was run as Local's bundled `wp-cli.phar` with Local's PHP 8.3.17 and `--require` a one-line file defining `DB_HOST=127.0.0.1:10022` (Local's MySQL port; `wp-config.php` says `localhost`). `mysqldump` comes from `AppData\Roaming\Local\lightning-services\mysql-8.4.0+2\bin\win64\bin`. In Git Bash set `MSYS_NO_PATHCONV=1` or `/%postname%/`-style arguments get rewritten into Windows paths.

## Demo fixtures

`tests/wp/seed/seed-lab-demo.php` (idempotent; deletes only posts tagged `_sc_lab_demo`; creates no users and no hostile content):

```
SC_LAB_MEDIA=<repo>/tests/fixtures/media wp eval-file tests/wp/seed/seed-lab-demo.php
```

Pages (all titled `Scroll Craft Demo: ...`): Plain (control), Single scene, Three scenes, Effects, Shortcode (+ reusable `scroll_craft_scene`), Video background, Image background, and four Elementor pages (full-width container, boxed container, overflow:hidden container, Canvas template).

## Results

### Automated

| Suite | Environment | Result |
|---|---|---|
| `npm test` (Node, engine, browser, REST, repo checks) | local, Edge | 170 pass, 0 fail, 41 skipped (the 41 are the real-WP suite and PHP tests, which need an environment; both were then run below) |
| PHP unit tests `tests/php/run.php` | disposable wp-env, PHP 8.3.37, WP 7.2 | 179 pass, 0 fail |
| Real-WordPress suite `tests/wp/wp.test.mjs` | disposable wp-env, WP 7.2, PHP 8.3.37, Elementor 3.28.4, TT24 1.3, TT21 2.4 | 26 of 26 pass on the second run. One earlier run had a single `ECONNRESET` in the deactivate/reactivate test that did not recur |
| Plugin Check 2.2.0 | same wp-env | no findings (with the documented ignores) |
| Lab browser matrix (Edge, desktop 1440 and mobile 390) | shared lab, 5 themes x 11 pages x 2 viewports = 110 page loads | see below |

wp-env was destroyed afterwards. The destructive suite was deliberately not run against the shared lab.

### Lab browser matrix

Checked per page: HTTP 200, no PHP errors in output, no console or page errors, scenes mounted (`.sc-ready`), stage pinned at mid-scroll, no horizontal overflow.

- Twenty Twenty-Five, Twenty Twenty-Four, Twenty Twenty-One, ipsum: all pages pass, except the intentional `overflow:hidden` Elementor container (below).
- With Wordfence 9.2.1 active (ipsum and Twenty Twenty-Five): same results, no errors.
- **Hello Elementor 3.5.2: FAIL on every non-Elementor page** (see issue 1).

## Outstanding issues (as of 0.1.0; see the 2026-12-13 update below for status)

1. **Scroll Craft does not pin under Hello Elementor on block-editor pages (real compatibility bug in 0.1.0).** Hello Elementor ships `.alignfull{overflow-x:hidden;width:100vw}`. The Scroll Craft block carries `alignfull`, so `.scroll-craft` computes `overflow: hidden auto`, becomes a scroll container, and `position: sticky` stops working: at scrollY 1000 the stage is at top -270 instead of 0. Confirmed by diagnosis: adding `.scroll-craft{overflow:visible!important}` fixes it (stage top 0). Likely fix: a higher-specificity `.scroll-craft.alignfull{overflow:visible}` in `scroll-craft-wp.css`, plus a test using Hello Elementor. Elementor-shortcode pages are unaffected. Not fixed here because 0.1.0 was the version under test.
2. **Elementor container with Overflow: Hidden breaks pinning** (stage top -900 desktop / -844 mobile) in every theme. This is the documented known limitation; the demo page exists to keep it visible.
3. **Hello Elementor + Elementor pages: `scrollWidth` exceeds the viewport** by 10px (full-width, Canvas) and 150px (boxed) on desktop. Not visible to users because Hello sets `body{overflow-x:clip}`, but it means the full-bleed sizing is wider than the viewport inside boxed containers. Low priority.
4. **PRO Elements not installed.** It is not distributed through wordpress.org, so the standard's security/license vetting has to happen first (source, signature, license, owner approval). Needs an owner decision.
5. **Windows tooling gaps (not plugin defects).** `tools/build-wp-zip.mjs` needs a `zip` CLI, absent on Windows (the ZIP here was built with an equivalent Python script using the same file filter and fixed timestamps). Because the checkout uses `core.autocrlf=true`, the Windows-built ZIP contains CRLF files and will not be byte-identical to the CI ZIP; validate the release ZIP from CI. `tests/wp/wp.test.mjs` calls `spawnSync("npx")`, which fails on Windows without a shim. `tests/wp/seed/probe-requirements.php` had a regex that required LF line endings; fixed to accept CRLF.
6. **Nothing here proves** minimum-version support (WP 6.6 / PHP 8.2), upgrade or uninstall behaviour beyond what the wp-env suite covers, real-editor Gutenberg use by a human, Safari or Firefox, or real devices. Browser coverage was Microsoft Edge (Chromium) only.
7. Wordfence activation leaves its database tables behind after deactivation; baseline 01 predates that.

## Update 2026-12-13 (Phase 3 closeout, Scroll Craft 0.1.1)

### Full baseline backup (database, media and configuration)
`backups/03-full-baseline-2026-12-13-pre-0.1.1/` (outside Git): `database.sql` (full dump), `wp-content.zip` (plugins, themes, uploads incl. Elementor uploads), `wp-config.php` (Local-managed; salts and Local default DB credentials), `local-conf.zip` (Local server config), `SHA256SUMS.txt`, `RESTORE.md`. State captured: WP 7.2, Scroll Craft 0.1.0 active, theme ipsum active. Backups 00 to 02 remain database-only. Nothing here is committed.

### WP-CLI on this machine
Local's PHP needs `-n -d extension_dir=<php>/ext -d extension=mysqli,openssl,curl,mbstring,fileinfo` (the site has no ready php.ini) plus the `DB_HOST=127.0.0.1:10022` require file. A harmless "DB_HOST already defined" warning is printed.

### Scroll Craft 0.1.1 verified in the lab
Installed from `dist/scroll-craft-wp-0.1.1.zip` (built on Windows with the new pure-Node builder). Browser: Microsoft Edge only. Per theme: 11 demo pages x desktop 1440 and mobile 390 = 22 page loads, checking HTTP 200, no PHP diagnostics, no console errors, engine mounted, stage pinned at mid-scroll, no horizontal overflow, and (for the intentional overflow:hidden Elementor page) pinning broken as documented.
Themes covered: Hello Elementor 3.5.2, Twenty Twenty-Five (block), Twenty Twenty-Four (block), Twenty Twenty-One (classic), ipsum. See the task report for per-theme results. Issues 1 and 3 of the earlier list are fixed in 0.1.1 (stage top 0 under Hello Elementor on block pages; Elementor pages overflow 0 px, previously 10 and 150 px).

### PRO Elements: NOT installed (decision needed)
Vetting 2026-12-13 (read-only research, nothing downloaded): latest v4.4.2, repo github.com/proelements/proelements, site proelements.org, GPLv3 per the site, free, requires Elementor Free 4.2+, WordPress 6.8+, PHP 7.4+ (the lab's Elementor 4.4.3, WP 7.2 and PHP 8.3 meet these on paper). Unresolved concerns: maintainers are anonymous; the official source could not be confirmed from an independent second source; no published checksums or signatures (GitHub's digest only proves the file matches GitHub); no advisory records found, but that is absence of evidence and WPScan was not queryable; Wordfence reports an actively exploited critical flaw in Elementor Pro up to 4.2.1 and it was not established whether or when the fork fixed the equivalent code; the updater phones home to GitHub and was not audited; the fork's legal status as an Elementor Pro derivative is contestable. Per the instruction to install only when no unresolved concern remains, it was not installed. If the owner accepts the risk for this isolated lab: download only the GitHub release asset, check its sha256 against GitHub's digest, diff against the tagged source, disable auto-update, snapshot first, never on a client or production site.

### Gutenberg usability evaluation (real editor, Edge, WP 7.2)
Walked through: inserter search, insert, edit text, add layer, pick background image from the Media Library, save draft, view result.
Works: the block is found by searching "scroll"; defaults give a readable starting scene; the static preview follows edits; media selection, save and front end work with no console errors.
Defects found and fixed in 0.1.1: (1) clearing a layer's text silently made the whole section disappear on the front end with no hint in the editor; now a warning appears in the inspector and under the preview. (2) Layers were all called "Layer N"; now "Layer 1: Heading “Welcome…\u201d". (3) Text fields had no hints; added placeholders. (4) Nothing on the canvas said where to change things; added a line and an "Open block settings" button that reopens the sidebar.
Found, not fixed (outside Phase 3 scope or core behaviour): the media modal opens on the "Upload files" tab on first open in a fresh editor session (WordPress core media frame; the Media Library tab is one click away); text is edited only in the sidebar, not inline on the canvas (a Phase 4 candidate); starter text ("Your headline here", "New text") is real saved content that a user must replace; the preview is static, the animation is seen only on the published page or "View Preview"; no keyboard-only or screen-reader pass was done on the editor UI.
Method note: login used auth cookies generated by WP-CLI for the existing admin user, so no accounts were created. Synthetic test pages and auto-drafts created by the walkthrough were deleted.

## Update 2026-12-13 (Phase 4A, Scroll Craft 0.2.0)

### Snapshot before the work
`backups/04-pre-0.2.0-2026-12-13/` (outside Git): `database.sql` (verified by importing into a scratch database: 39 tables, then dropped), `wp-content.zip` (integrity-tested), `SHA256SUMS.txt`, `RESTORE.md`. State: Scroll Craft 0.1.1 files, theme `ipsum`, demo fixtures.

### What changed in the lab
- Scroll Craft updated to `dist/scroll-craft-wp-0.2.0.zip` (built on Windows).
- New fixtures (idempotent, tag `_sc_widget_demo`, other projects' fixtures untouched): `tests/wp/seed/seed-elementor-widget.php`, 11 pages titled `Scroll Craft Widget: ...` (defaults, boxed, Overflow Hidden, Canvas, Full Width template, three independent widgets, responsive lengths, image background, video background, invalid button link) plus 3 sideloaded media attachments from `tests/fixtures/media`.
  `SC_LAB_MEDIA=<repo>/tests/fixtures/media wp eval-file tests/wp/seed/seed-elementor-widget.php`
- Theme switched during testing; **resting state restored**: theme `ipsum`, Elementor and Scroll Craft active, Wordfence inactive. PRO Elements **not installed** (`docs/PRO-ELEMENTS-EVALUATION.md`).
- Login for the editor tests used auth cookies generated by WP-CLI for the existing administrator (valid one hour, kept outside the repository); no account was created and no password typed.
- Windows tooling for this session (not in the repository): `wp-cli.phar` from `C:\Program Files (x86)\Local\resources\extraResources\bin\wp-cli\`, Local's PHP 8.3.17 with `-n -d extension_dir=<php>/ext -d extension=mysqli ...` (one `-d extension=` per module), `DB_HOST=127.0.0.1:10022` through `--require`. Composer was run from a downloaded `composer.phar` with the same PHP to run PHPCS and PHPStan locally (`wordpress/vendor`, git-ignored).

### Results
See the Phase 4A section of `ROADMAP.md` for the full tables. Lab front-end matrix (`tests/wp/widget-matrix.mjs`): 41 checks per theme on Hello Elementor 3.5.2, Twenty Twenty-Five, Twenty Twenty-Four, Twenty Twenty-One and ipsum, each at desktop 1440, tablet 820 and mobile 390, 0 failures. Real Elementor 4.4.3 editor (`tests/wp/editor-lifecycle.mjs`): 24 of 24 checks. Browser: Microsoft Edge (Chromium) only.

## Phase 4B (Scroll Craft 0.3.0), 2026-12-13

### Snapshot before testing
`backups/05-pre-0.3.0-2026-12-13/` (outside Git): `database.sql` (full `mysqldump --single-transaction` of database `local`) and `scroll-craft-wp-0.2.0-plugin.tar` (the 0.2.0 plugin folder as it was in the lab). Rollback: `wp db import database.sql`, then replace `wp-content/plugins/scroll-craft-wp` with the tar's contents. Not verified by importing into a scratch database this time (the earlier 04 backup was).

### What changed in the lab
- Scroll Craft replaced by the 0.3.0 plugin folder extracted from `dist/scroll-craft-wp-0.3.0.zip` (the exact package; see ROADMAP Phase 4B for the SHA-256).
- Fixtures reseeded several times with the idempotent seed scripts (`seed-lab-demo.php`, `seed-elementor-widget.php`; they delete only their own tagged posts). Test-created content: one draft page "SC block editor test" and the scene saved by the block-editor test, removed at the end of the session (see below). The security suite creates four synthetic users (`sc_sec_*`) and deletes them and everything they created before it exits.
- Themes switched for the front-end matrix; **resting state restored**: theme `ipsum`, Elementor and Scroll Craft active, Wordfence inactive. PRO Elements **not installed**. Other LocalWP sites untouched.
- Login for browser tests: one-hour auth cookies generated by WP-CLI for the existing administrator, kept outside the repository; no account created, no password typed.

### Results (this workstation)
Lab front-end matrix (`widget-matrix.mjs`): 41 checks on each of Hello Elementor 3.5.2, Twenty Twenty-Five, Twenty Twenty-Four, Twenty Twenty-One and ipsum at 1440, 820 and 390 px: 0 failures. Real Elementor 4.4.3 editor: lifecycle and visual-editing suites, real block editor suite, real-WordPress library security suite (62 checks): see ROADMAP Phase 4B for the numbers and `docs/ELEMENTOR-COMPATIBILITY.md` for what each covers. Tools used: WP-CLI phar and Local's PHP 8.3.17 as before, plus a `php.ini` enabling mbstring/openssl/curl/fileinfo/zip for the CLI `php` that the Node tests call (kept in the session scratch folder, not in the repository).

## Phase 5 / Scroll Craft 0.4.0 test record (2026-12-13/14)

### Snapshot before testing
`backups/06-pre-0.4.0-2026-12-14/` (outside Git): `database.sql` (full `mysqldump --single-transaction` of database `local`, sha256 `4ab3ab3d…008f`), `scroll-craft-wp-0.3.0-plugin.tar` (the 0.3.0 plugin folder as it was), `SHA256SUMS.txt`, `RESTORE.md`. The dump was not re-imported into a scratch database. Rollback: `wp db import database.sql`, then replace `wp-content/plugins/scroll-craft-wp` with the tar contents.

### What was done in the shared lab
- The plugin folder was replaced with the contents of the release ZIP `dist/scroll-craft-wp-0.4.0.zip` (sha256 `600fdcaa…9177`); the lab now runs 0.4.0 (resting state otherwise unchanged: theme `ipsum`, Elementor and Scroll Craft active, Wordfence inactive). The AI add-on was NOT installed in the lab (it was tested in disposable wp-env).
- Fixtures: `seed-lab-demo.php` and `seed-elementor-widget.php` were re-run (idempotent; they replace only their own tagged pages, so the demo pages now have new IDs).
- Results: `test-library-security.php` 62/62; `block-editor.mjs` 15/15; `editor-visual.mjs` 21/21; `editor-lifecycle.mjs` 27/27; `widget-matrix.mjs` 40 checks on each of Hello Elementor, Twenty Twenty-Five, Twenty Twenty-Four, Twenty Twenty-One and ipsum: 0 failures after one test fix (below). The active theme was switched for the matrix and restored to `ipsum`.
- Test fixes found by this run (not product bugs): with lazy mounting, `widget-matrix.mjs` read the opacity of a later, not-yet-mounted section, and `wp.test.mjs` asserted that three sections were mounted at page load. Both now scroll first or look only at the section being scrolled.
- Auth: one-hour cookies generated by WP-CLI for the existing administrator; the cookie file was deleted afterwards. No account was created, no password typed.

### Disposable wp-env (Docker)
| Cell | PHP suite | `tests/wp/wp.test.mjs` | AI add-on (`test-ai-addon.php`) | Plugin Check |
|---|---|---|---|---|
| WordPress 6.6.2 (minimum) + PHP 8.2 | 783 passed, 0 failed | 37/37 | 51 passed, 1 skipped (no Abilities API before 6.9) | only the known `trademarked_term` warning for the slug (Phase 6) |
| WordPress 7.2 (latest at the time) + PHP 8.3 | 783 passed, 0 failed | 37/37 | 52/52 including the Abilities API | no findings |
The 6.8.13 + PHP 8.4 cell was not run locally (the agent only started it); CI runs it.
A test defect found in `test-ai-addon.php` (a direct SQL delete bypassed the in-request options cache, so the rate-limit step saw old counters) was fixed.

## Phase 6 / Scroll Craft 1.0.0-rc.1 test record (2026-12-14)

### Snapshot before testing
`backups/07-pre-1.0.0-rc.1-2026-12-14/` (outside Git): `database.sql` (full dump, about 1.8 MB), `scroll-craft-wp-0.4.0-plugin.tar`, `SHA256SUMS.txt`, `RESTORE.md`.

### What was done in the shared lab
- Core 1.0.0-rc.1 installed over 0.4.0 from the release ZIP; the optional add-on 0.5.0-rc.1 installed and activated for the tests.
- Fixtures reseeded with the idempotent scripts. Temporary pages created for the block-editor test and screenshots were deleted afterwards (the screenshot tool prints the demo page id it created through the Start-here button; the caller deletes it).
- Results: `test-library-security.php` 65/65; `editor-lifecycle.mjs` 27/27; `editor-visual.mjs` 21/21; `block-editor.mjs` 15/15; `widget-matrix.mjs` on theme `ipsum` 41 checks, 0 failed (the other four themes were not repeated in this pass). These were run twice: before and after the timeline CSS change for narrow panels; both passed.
- Release screenshots (`docs/screenshots/`, 12 files) taken from the lab by `tests/wp/screenshots.mjs`.

### Resting state restored
The add-on was deactivated and **uninstalled** (its two tables, option and capability removed; checked with a table query), leaving: theme `ipsum`, Elementor and Scroll Craft (1.0.0-rc.1) active, Wordfence installed but inactive. The lab keeps core 1.0.0-rc.1 (the previous resting state had 0.4.0): roll back with `backups/07-pre-1.0.0-rc.1-2026-12-14/RESTORE.md` if the owner prefers. PRO Elements not installed. Other LocalWP sites untouched.

## Plugin Lab showcase site (2026-12-14)

- Snapshot before the work: `backups/08-pre-showcase-2026-12-14/` (database dump, wp-content archive, SHA256SUMS, RESTORE.md). The dump was not test-imported.
- Resting state changed: theme **Hello Elementor** (was `ipsum`), front page "Plugin Lab", permalinks post-name, two menus, Elementor kit colours and fonts, Additional CSS for the Hello header/footer, 60 imported photos and 3 videos in the Media Library (tagged `_sc_showcase_asset`), 10 pages tagged `_sc_showcase`. Regression fixtures untouched.
- Build, URLs, findings: `showcase/README.md`, `showcase/docs/DEMO-URLS.md`, `showcase/docs/FINDINGS.md`. Evidence images outside Git: `showcase-evidence/2026-12-14/`.
- Results: 30 page/viewport runs, 0 console errors, 0 failed requests, 0 horizontal overflow; `widget-matrix.mjs` 41/41 and `test-library-security.php` 65/65 on Hello Elementor; `editor-lifecycle.mjs` 27/27 on `ipsum` but 24/27 on Hello Elementor with the showcase (drag step; unattributed, run on throwaway copies of fixture pages that were deleted afterwards). Editor-lifecycle tests that need a clean editor should activate `ipsum` and then restore Hello Elementor.
- Rollback: `wp db import database.sql`, extract the tar, `wp theme activate ipsum` (see RESTORE.md). Or just delete pages with meta `_sc_showcase` and activate `ipsum`.

## Update 2026-12-14 (Scroll Craft 1.0.0-rc.2)

- Snapshot first: `backups/09-pre-1.0.0-rc.2-2026-12-14/` (`db.sql` full dump with mysqldump, and the installed rc.1 plugin folder). Restore rehearsal of the earlier `08-pre-showcase-2026-12-14` backup: SHA-256 sums verified; `database.sql` imported into a scratch database (39 tables, theme `ipsum`, 22 published pages, 0 showcase pages, as expected for the pre-showcase state) and the scratch database dropped; the lab database was not touched. The tar was listed (1,074 entries), not extracted.
- Installed rc.2 by copying the plugin folders over the installed copy (no deletions). Showcase pages rebuilt in place by their own seed (only `_sc_showcase` pages); regression fixtures re-seeded (new IDs). Theme switched to Twenty Twenty-Four with Elementor deactivated for the block-editor run only; **resting state restored**: Hello Elementor, Elementor and Scroll Craft active, Wordfence inactive.
- Lab results on rc.2: `editor-lifecycle.mjs` 24/24 (was 24/27; the three failures were the test's drop point), `editor-visual.mjs` 21/21, `block-editor.mjs` 18/18, `widget-matrix.mjs` 41/41 (Hello Elementor), `test-library-security.php` 65/65.
- Tooling notes: login used auth cookies made by `showcase/tools/make-auth-cookies.php` (refuses to run unless the environment type is `local`; never packaged: `tests/wp-zip.test.mjs` asserts that no showcase, tools, tests or cookie file is in the ZIP). The seed scripts and WP-CLI wrapper used on this workstation are not in the repository.

## Update 2026-12-15 (Scroll Craft 1.0.0 final validation)

- Lab identity checked before any change (WordPress 7.2, Hello Elementor active, Elementor 4.4.3, Scroll Craft rc.2, Wordfence inactive; other LocalWP sites untouched). Snapshot `backups/10-post-upgrade-1.0.0-2026-12-15.sql` (mysqldump, 39 tables). The first export attempt failed because `mysqldump` is not on PATH and a later command ran regardless, so the first rc.2 to 1.0.0 upgrade happened a few seconds before the dump; the upgrade only replaces plugin files and `09-pre-1.0.0-rc.2-2026-12-14/` plus the rc.2 ZIP remained available. Lesson: gate the install on the export's exit status.
- Installed the final ZIP over rc.2 with `wp plugin install <zip> --force`; tested deactivate/reactivate and rollback to the rc.2 ZIP and forward again.
- Suites (final ZIP): lifecycle 27/27, visual 21/21 (and with Wordfence), block editor 18/18 (Twenty Twenty-Four, Elementor off), widget matrix 41/41 on five themes and with Wordfence, library security 65/65; showcase browser checks in Chromium, Firefox and WebKit.
- Tooling: WP-CLI through Local's PHP 8.3.17 (php.exe with `extension_dir` as a `C:/...` path; `/c/...` paths are not understood by native PHP in Git Bash). Cookies from `showcase/tools/make-auth-cookies.php` last one hour: regenerate them for long batches (one batch step failed at login on an expired cookie and was re-run). Seed scripts re-run (new fixture IDs). `editor-visual.mjs` must run on a fresh seed after `editor-lifecycle.mjs` (see `docs/DEVELOPER-GUIDE.md`).
- Temporary state changes and their restoration: themes switched through the five test themes and back to Hello Elementor; Elementor deactivated for the Gutenberg run and reactivated; Wordfence activated for the combination run and deactivated; the draft test page deleted. Resting state at the end of the session is recorded in the readiness report.
- PRO Elements: still not installed (`docs/PRO-ELEMENTS-EVALUATION.md`, re-check section).

## rc.4 session (2026-12-16)

- Snapshot first: `backups/13-pre-rc.4-regression-2026-12-16.sql` (`mysqldump --single-transaction`, 39 tables, completion trailer verified, sha256 starts `f8309767`). Gated on the dump's exit status.
- Installed the exact rc.4 ZIP (`49fded46...`) with `wp plugin install --force`; rehearsed rc.4 then rc.3 over it then rc.4 again (10 scenes kept, front page 200); suites in `docs/RELEASE-READINESS-1.0.0-rc.4.md` section 3 ran on it. Widget-matrix ran on five themes; resting state restored (Hello Elementor active, Elementor and Scroll Craft active, Wordfence inactive).
- Fixtures: RC4 fixtures are tagged `_sc_rc4_fixture` (`seed/seed-rc4-acceptance.php`, `cleanup` removes them). All fixtures and imported "Scroll Craft sample" attachments made during the session were deleted afterwards; older `T` and `Untitled scene` scenes from earlier suites were left alone.
- Tooling note: `npm test` needs PHP on PATH (Local's PHP with a small `php.ini` via `PHPRC` giving mbstring, openssl, curl, fileinfo, zip), otherwise PHP tests skip.

