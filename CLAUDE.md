# Scroll Craft: development instructions

## Testing standard (centralized)

Follow the shared **WordPress Plugin Lab** standard, maintained in
`mlecule/Website-Development-Roadmap` at `standards/wordpress-plugin-lab.md`
(also read the linked `wordpress.md`, `quality-assurance.md` and `security.md`).
Fetch the latest version at the start of each session, e.g.
`gh api repos/mlecule/Website-Development-Roadmap/contents/standards/wordpress-plugin-lab.md --jq .content | base64 -d`.

Also read, at session startup, the central **plugin usability standard** (`standards/plugin-usability.md`) and **plugin release checklist** (`standards/plugin-release-checklist.md`) in the same repository. For Scroll Craft the usability standard says to hold the stable release until novice-workflow acceptance has been reviewed; developer or automated walkthroughs must be reported as such, never as human usability validation. The release evidence for each version is in `docs/RELEASE-READINESS-<version>.md`.

Key rules (the standard is authoritative if this summary differs):

- Use the one shared LocalWP site **WordPress Plugin Lab** (`wp-plugin-lab.local`). Discover and validate it (URL, path, DB) and reuse it. Do **not** create a Scroll Craft-specific WordPress install, and never reset or replace the shared lab without approval.
- The plugin's Git repo is the source of truth; the lab holds a ZIP or documented link/copy only.
- Snapshot before destructive tests; use synthetic data only; keep fixtures idempotent and preserve other projects' fixtures; restore lab state after testing.
- Clean-install, minimum-version, upgrade/uninstall and destructive tests belong in disposable `wp-env`/Docker/CI, not the shared lab. Validate the exact release ZIP in a clean environment.
- Report tests passed/failed/skipped, versions, blockers and rollback steps. Releases, merges and deployments still require approval.

## Local lab record (this workstation, no secrets)

The lab exists: **WordPress Plugin Lab** at `http://wordpress-plugin-lab.local` (note: not `wp-plugin-lab.local`), path `~/Local Sites/wordpress-plugin-lab`, WordPress 7.2, PHP 8.3.17, MySQL 8.4.0. Resting state (since the showcase, 2026-12-14): theme **Hello Elementor** active with the Plugin Lab showcase site (front page, menus, six Scroll Craft concept pages; see `showcase/README.md`); Elementor and Scroll Craft active; Wordfence installed but inactive. Before 2026-12-14 the resting theme was `ipsum`; tests that switch themes must restore Hello Elementor afterwards. The regression fixtures are unchanged and simply not in the navigation. Backups are in `~/Local Sites/wordpress-plugin-lab/backups/`.

Full record (versions, backups, tooling workarounds, fixtures, test results, open issues): `docs/WORDPRESS-PLUGIN-LAB.md`. Demo fixtures: `tests/wp/seed/seed-lab-demo.php`. Destructive, clean-install and minimum-version tests run in disposable `wp-env` (see `.github/workflows/wordpress.yml`), never in the shared lab. Do not touch the other LocalWP sites (AuthorSuite Testing, client sites).

## First-time experience (1.0.0-rc.3)

The plugin must be usable by a first-time WordPress user with no animation knowledge and no documentation. Do not regress it: **Start here** (four choices) and the **template gallery** are the front door, the **Scene Studio** (`assets/studio.js`, `includes/class-studio.php`, `includes/class-templates.php`) is where scenes are made, and the Gutenberg block remains a secondary path. The Studio reuses the block editor's parts through `window.ScrollCraftParts` (`blocks/section/index.js`); there is one scene format. Templates ship **no media** (`docs/TEMPLATES-AND-LICENCES.md`). Automated walkthroughs (`node tests/wp/studio-flow.mjs`, needs the lab and auth cookies) are never reported as human usability validation: that needs `docs/NOVICE-ACCEPTANCE-TEST.md` run with real people, and the stable release is held until it has. Evidence: `docs/RELEASE-READINESS-1.0.0-rc.3.md`, audit `docs/UX-AUDIT-1.0.0-rc.3.md`, screenshots `docs/ux/`.

## Phase 4B test commands (Scroll Craft 0.3.0)

Against the shared lab (after snapshotting, with auth cookies made by WP-CLI, never a typed password): `node tests/wp/editor-lifecycle.mjs`, `editor-visual.mjs` (Elementor editor), `block-editor.mjs` (Gutenberg), `widget-matrix.mjs` (front end, five themes), and `wp eval-file tests/wp/seed/test-library-security.php` (synthetic users, deletes everything it makes). Seed scripts delete pages tagged `_sc_widget_demo` / `_sc_lab_demo`, so do not tag your own test pages with those. The same suites run in CI (`tests/wp/wp.test.mjs`). Elementor global colours are not resolved by `get_settings_for_display()`; use `Elementor_Scene::resolve_global_colors()`. Details: `docs/DEVELOPER-GUIDE.md`, `docs/SCENE-EXCHANGE.md`.

## RC4 additions (1.0.0-rc.4)

- **Free layout (scene format 5, `layout:"free"`)**: per-piece `x,y,w,rot,anchor,opacity,color` and per-device `tablet`/`mobile` overrides, edited in the Studio's **Edit layout** mode and **Layout and position** panel (`assets/studio.js` `FreeStage`, `LayoutPanel`). Validators: `includes/class-scene.php` and `packages/scene-schema/validate.mjs` must agree (fixtures in `packages/scene-schema/fixtures`). The Elementor Section widget cannot hold a free layout (the REST route refuses with guidance); use the Shortcode widget. `Scene::strip_media` must never lower a scene's version.
- **Sample media** (`assets/demo/`, `includes/class-demo-assets.php`, licences in `docs/DEMO-ASSETS.md`): previews use reserved sentinel ids (nothing written); **Use this template** imports only that template's files, tagged `_sc_demo_asset`. Gallery stills are `assets/demo/thumbs/<id>.webp` (regenerate with `tools/build-template-thumbs.mjs` + `tools/pick-template-thumbs.py`).
- The Studio supplies its own media dialog (`editor.MediaUpload` filter, `ScrollCraftStudio.canUpload`); do not go back to `MediaUploadCheck` there.
- New test commands (lab, auth cookies from WP-CLI): `tests/wp/template-previews.mjs` (all 33 previews; `SC_BROWSER`, `SC_DEVICE`), `studio-free-layout.mjs`, `rc4-workflows.mjs` (Workflow A and B), `rc4-screens.mjs` + `seed/seed-rc4-acceptance.php` (fixtures tagged `_sc_rc4_fixture`; `cleanup` argument). Evidence: `docs/RELEASE-READINESS-1.0.0-rc.4.md`, `docs/TEMPLATE-PREVIEW-MATRIX-1.0.0-rc.4.md`, `docs/ADVANCED-EDITOR-CAPABILITIES-1.0.0-rc.4.md`, screenshots `docs/ux/rc4/`. Acceptance: `docs/NOVICE-ACCEPTANCE-TEST.md` and `docs/ADVANCED-ACCEPTANCE-TEST.md` (still **not run with people**; scripted walkthroughs are never human validation).
- When running `npm test` put PHP on PATH (`SCROLLCRAFT_REQUIRE_PHP=1`) or 120 PHP-dependent tests skip silently.
