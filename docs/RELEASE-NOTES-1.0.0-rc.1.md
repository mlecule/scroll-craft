# Scroll Craft 1.0.0-rc.1: release notes (release candidate)

**Status:** release candidate on the `development` branch. Not merged, not published, not submitted anywhere. Do not use it on a production site. Versioning rules: `docs/VERSIONING.md`.

| Component | Version | What it is |
|---|---|---|
| Scroll Craft (WordPress) | 1.0.0-rc.1 | the plugin: block, shortcode, Elementor widget, library, import/export |
| Scroll Craft AI | 0.5.0-rc.1 | optional separate plugin; off by default; **external providers experimental** |
| Scroll Craft Engine | 1.1.0-rc.1 | the animation script shared by the plugin and the HTML Edition |
| HTML Edition (Claude Code plugin) | 0.4.0-rc.1 | builds standalone scroll-animated pages |

## What is new since 0.4.0

- **Start here** screen with a plain-language self-check and a button that creates a draft demo page from original presets.
- **Faster first paint with a background video.** The engine no longer fetches a section's video while the page loads. The first scroll, or a few seconds after load, releases it. The benchmark shows zero video requests at load in 1.1.0 (one in 1.0.0), and about 94 KB less transferred on the desktop hero page.
- **Safer optional AI add-on.** Durable single-use authorisations, rate limits and spending cap; budget reserved before a request; pinned connections; a usage view. Details: `docs/AI-ADDON.md`, `docs/SECURITY-REVIEW-1.0.0-rc.1.md`.
- **Preset limits** per person and per site.
- **Narrow-panel timeline.** The timeline stacks rows in the block editor's sidebar and narrow Elementor panels.
- **Translation template** (`.pot`) for both plugins.
- **Documentation:** user guide, troubleshooting, upgrade and rollback, distribution options, versioning, support policy proposal, legal review, security review, compatibility, accessibility, performance.
- **Release tooling:** release manifest with SHA-256 sums and tamper check, SBOM and licence inventory, historic-release ZIP builder, upgrade and rollback matrix, quality-gate workflow (lint, audit, accessibility, performance, Lighthouse, mutation, reproducible packages).

## What was tested (and what was not)

Numbers and evidence are in `docs/RELEASE-READINESS-1.0.0-rc.1.md`. In short: simulated-WordPress PHP suites, Node and browser suites (Chromium, Firefox, WebKit), real WordPress on disposable wp-env (WordPress 6.6.2, 6.8.13, latest; PHP 8.2, 8.3, 8.4; Elementor Free 3.28.4 and current), the shared WordPress Plugin Lab for visual checks, an upgrade and rollback matrix from 0.1.0 to 0.4.0, and mutation testing of the protections.

**Not tested:** any live AI provider; real Safari or iOS; physical phones and tablets; screen readers (NVDA, JAWS, VoiceOver, TalkBack) and voice control; PRO Elements and Elementor Pro (deliberately not installed); PHP 8.5; a real multisite network unless the compatibility document says otherwise. **No WCAG conformance claim is made**: automated checks found no violations in the tested states, and a human review is still open.

## Known limitations

- Mobile-specific background video or image selection is not available in the WordPress editions (the HTML Edition has `data-sc-src-mobile`). Reduced-data and Save-Data visitors already skip video.
- The desktop "large scene" case costs more style recalculation per frame than 0.3.0; the engine 1.0.0 and 1.1.0 behaviour is identical there (see `docs/PERFORMANCE.md`).
- The editor's responsiveness with very large scenes (hundreds of pieces) was not measured. Scenes are capped at 12 pieces by the validator.
- Rolling back below 0.4.0 cannot open scenes that use 0.4.0-only features (`docs/UPGRADE-AND-ROLLBACK.md`).
- The plugin slug `scroll-craft-wp` is not acceptable to WordPress.org; a rename and migration is planned but not done (`docs/LEGAL-REVIEW.md`).

## Upgrade

`docs/UPGRADE-AND-ROLLBACK.md`. Check the SHA-256 in `release-manifest.json` before installing.
