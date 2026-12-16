# Upgrade and rollback

Tested with `tests/wp/upgrade-matrix.mjs` (disposable wp-env, the exact ZIPs; 30 checks, run in CI on every pushed commit) and by hand in the shared lab for 0.4.0 to 1.0.0-rc.1.

## Before you upgrade

1. Take a database backup (any backup plugin or your host's tool). Scroll Craft stores scenes and presets as ordinary posts, so a normal database backup covers everything.
2. Check the file you downloaded: `sha256sum -c SHA256SUMS` (Windows: `certutil -hashfile <zip> SHA256`) against `release-manifest.json` / `SHA256SUMS` published with the release.

## Upgrade

Plugins, Add New, Upload Plugin, choose the new ZIP. WordPress offers "Replace current with uploaded". Settings, scenes, presets, shortcodes, blocks and Elementor widgets are kept. There are no database migrations in the core plugin.

| From | To 1.0.0-rc.1 | Tested content |
|---|---|---|
| 0.1.0, 0.1.1 | works | block page, saved scene, shortcode (scene format 1) |
| 0.2.0 | works | the same plus an Elementor widget |
| 0.3.0 | works | scene format 2 (names, hidden pieces, per-device lengths) plus Elementor widget |
| 0.4.0 | works | scene format 3 (layouts, stat layer) plus Elementor widget |

Each row was also checked after deactivating and reactivating, after rolling back to the old ZIP, and after upgrading again. Result: 30 of 30 steps passed (WordPress latest and 6.6.2, PHP 8.2 to 8.4 in CI; locally WordPress latest, PHP 8.3).

The add-on creates its two tables (`scroll_craft_ai_ledger`, `scroll_craft_ai_audit`) the first time it needs them, so upgrading it from 0.4.0 needs no manual step. Pending authorisations from 0.4.0 are not carried over (they expired within minutes anyway).

## Upgrading to 1.0.0-rc.3

Upload the rc.3 ZIP over rc.2 or over the unpublished 1.0.0 candidate (Plugins, Add New, Upload Plugin, Replace current with uploaded). Scenes, pages and settings are kept; tested in the lab with the real packages (`docs/RELEASE-READINESS-1.0.0-rc.3.md` section 7). WordPress sorts `1.0.0-rc.3` below `1.0.0`, so it may call a replacement of the 1.0.0 candidate a downgrade; it still works. What changes for people: **Add new scene** opens the template gallery, scenes open in the new Studio (the block editor is still offered under each title), and a first activation shows Start here.

## Roll back

Upload the older ZIP over the newer one, the same way. What to know:

- **Scenes made with newer features cannot be opened by older plugins.** Format 3 features (layouts other than the default, picture and number pieces, per-piece easing and effects) are refused by 0.3.0 and earlier, which show editors an error and show visitors nothing for that section. Scenes that use only older features open everywhere. If you may need to roll back, avoid the new features until you are sure.
- The AI add-on's tables remain after a rollback of the add-on; 0.4.0 does not use them and ignores them. They are removed when the add-on is deleted from the Plugins screen.
- Rolling the core back below 0.3.0 while the AI add-on is active makes the add-on switch itself off and show a notice (it needs core 0.3.0 or newer). Nothing else is affected.

## Uninstall

Deleting Scroll Craft removes only its own option and keeps your pages and saved scenes. To also delete saved scenes and presets, add `define( 'SCROLL_CRAFT_WP_DELETE_DATA', true );` to `wp-config.php` first. Deleting the AI add-on removes its settings, capabilities, transients and its two tables (verified on the shared lab and in wp-env).

## If an update is corrupted

A ZIP that does not match its published SHA-256 must not be installed. Neither plugin contains an update mechanism, so nothing downloads or replaces code on its own. `docs/DISTRIBUTION.md` describes what a future update channel would need.
