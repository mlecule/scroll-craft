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

## Outstanding issues

1. **Scroll Craft does not pin under Hello Elementor on block-editor pages (real compatibility bug in 0.1.0).** Hello Elementor ships `.alignfull{overflow-x:hidden;width:100vw}`. The Scroll Craft block carries `alignfull`, so `.scroll-craft` computes `overflow: hidden auto`, becomes a scroll container, and `position: sticky` stops working: at scrollY 1000 the stage is at top -270 instead of 0. Confirmed by diagnosis: adding `.scroll-craft{overflow:visible!important}` fixes it (stage top 0). Likely fix: a higher-specificity `.scroll-craft.alignfull{overflow:visible}` in `scroll-craft-wp.css`, plus a test using Hello Elementor. Elementor-shortcode pages are unaffected. Not fixed here because 0.1.0 was the version under test.
2. **Elementor container with Overflow: Hidden breaks pinning** (stage top -900 desktop / -844 mobile) in every theme. This is the documented known limitation; the demo page exists to keep it visible.
3. **Hello Elementor + Elementor pages: `scrollWidth` exceeds the viewport** by 10px (full-width, Canvas) and 150px (boxed) on desktop. Not visible to users because Hello sets `body{overflow-x:clip}`, but it means the full-bleed sizing is wider than the viewport inside boxed containers. Low priority.
4. **PRO Elements not installed.** It is not distributed through wordpress.org, so the standard's security/license vetting has to happen first (source, signature, license, owner approval). Needs an owner decision.
5. **Windows tooling gaps (not plugin defects).** `tools/build-wp-zip.mjs` needs a `zip` CLI, absent on Windows (the ZIP here was built with an equivalent Python script using the same file filter and fixed timestamps). Because the checkout uses `core.autocrlf=true`, the Windows-built ZIP contains CRLF files and will not be byte-identical to the CI ZIP; validate the release ZIP from CI. `tests/wp/wp.test.mjs` calls `spawnSync("npx")`, which fails on Windows without a shim. `tests/wp/seed/probe-requirements.php` had a regex that required LF line endings; fixed to accept CRLF.
6. **Nothing here proves** minimum-version support (WP 6.6 / PHP 8.2), upgrade or uninstall behaviour beyond what the wp-env suite covers, real-editor Gutenberg use by a human, Safari or Firefox, or real devices. Browser coverage was Microsoft Edge (Chromium) only.
7. Wordfence activation leaves its database tables behind after deactivation; baseline 01 predates that.
