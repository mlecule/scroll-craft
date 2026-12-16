# Branding, licensing and IP: engineering notes and items for legal review

**This is an engineering record, not legal advice.** Nothing here has been reviewed by a lawyer. The owner decides what to do with each item; none of the public-branding or WordPress.org items below has been actioned.

Machine-generated inventory: `docs/legal/THIRD-PARTY-LICENSES.md` and `docs/legal/sbom.cdx.json` (`npm run sbom`, checked in CI by `node tools/sbom.mjs --check`).

## 1. Upstream MIT obligations

Scroll Craft is a fork of `nateherkai/scroll-craft` (MIT, Copyright (c) 2026 Nate Herk), baseline upstream commit `75d81f7`.

| Obligation | Where it is met | Evidence |
|---|---|---|
| Keep the copyright and permission notice in "all copies or substantial portions" | Repo `LICENSE` is byte-identical to upstream. The engine copy shipped in the WordPress ZIP carries `assets/engine/LICENSE-ENGINE-MIT.txt`. The HTML Edition plugin ships the repo licence as `plugins/nateherk-design/LICENSE.txt` (**added in 1.0.0: the 0.4.0 release candidates and earlier HTML packages did not contain it, although this table said they did; found during the 1.0.0 packaging review**). | `tests/repo.test.mjs` pins the sha256 of `LICENSE`; `tests/wp-zip.test.mjs` asserts the engine notice is in the WordPress ZIP and the MIT notice in the HTML Edition ZIP |
| Attribution | README opening lines and `docs/CHANGES-FROM-UPSTREAM.md` name the upstream project and author | read by humans only |

Items for review:

1. The engine file (MIT) is distributed inside a plugin declared GPL-2.0-or-later. MIT is GPL-compatible and the MIT notice stays attached to the engine copy, but a lawyer should confirm that the plugin's header and readme state this clearly enough. Today the readme says "License: GPLv2 or later" and the engine licence file explains the MIT part.
2. The HTML Edition stays MIT. It contains upstream code with modifications; the modifications are by Scroll Craft contributors and are listed in `docs/CHANGES-FROM-UPSTREAM.md`. The `LICENSE` copyright line names only the upstream author (required, unchanged). Whether to add a second copyright line for the fork's contributors is the owner's decision (it would change the pinned hash on purpose).
3. Git history shows contributors under several identities (including a generic "dev" identity). Confirm that all contributors agree to the GPL/MIT terms used (a contributor agreement or a written statement from the owner is the usual way).

## 2. Third-party components

- **Shipped:** no third-party code, fonts, images or videos are bundled in any of the four packages. Presets use colours and text only. The shipped list is in `docs/legal/THIRD-PARTY-LICENSES.md` section 1 and is asserted by the archive-content tests.
- **Development only:** 466 npm and Composer packages appear in lockfiles (test tooling, wp-env, Lighthouse CI, PHPCS/PHPStan). None is distributed. The generated inventory flags the non-permissive ones (LGPL-3.0 PHPCompatibility rule sets, GPL-2.0 `@php-wasm/*` and WordPress Playground packages used by wp-env, MPL-2.0, two packages with no declared licence). Because they are not redistributed they do not constrain the plugin's licence; review only if a build environment image is ever published.
- **Not bundled but integrated:** WordPress (GPL-2.0-or-later), Elementor Free (GPL-3.0-or-later; used through its public widget API only), browsers and the Claude Code CLI (for the HTML Edition and the optional AI add-on's documentation).

## 3. Elementor trademark and naming

- "Elementor" is a trademark of its owner. The plugin names it only to say what it works with ("Elementor widget", "works with Elementor Free"), which is nominative use, but a lawyer should confirm the wording, especially in any marketing or store listing.
- The widget's category and internal name are `scroll-craft-section` and do not use "Elementor" as a brand element. The tests assert the widget works without Elementor Pro; Pro Elements was neither installed nor evaluated beyond the existing documentation-only note in `docs/PRO-ELEMENTS-EVALUATION.md`.
- Do not name the product "... for Elementor", "Elementor Scroll ...", and do not use Elementor's logo or colours.
- "Scroll Craft" itself: no trademark search has been done. Other products use "ScrollCraft"/"Scroll Craft" in other fields. **A clearance search is needed before any public launch or WordPress.org submission.**

## 4. WordPress.org slug and rename plan

Current slugs: `scroll-craft-wp` (core), `scroll-craft-ai` (add-on). Text domain `scroll-craft-wp`.

Findings from Plugin Check and the WordPress.org guidelines (as understood by the engineering team, to be confirmed against current guidelines at submission):

- A slug may not begin with a trademarked term of another owner; "wp" in a slug is discouraged (the directory team usually asks authors to drop it). `scroll-craft-wp` is likely to be questioned; `scroll-craft` alone may be free or may be taken, which only a submission or a directory search can show. Plugin Check's `trademarked_term` check does not flag either slug today.
- The plugin header author is "Scroll Craft contributors", and the readme `Contributors:` is `mlecule`. The directory requires a real wordpress.org username there.

If a rename is needed (for example to `scroll-craft`), these are the places that carry the slug, and what must be preserved for users:

| Item | Today | On rename |
|---|---|---|
| Plugin folder and main file | `scroll-craft-wp/scroll-craft-wp.php` | WordPress treats a new folder as a different plugin. Ship a one-release bridge: new plugin on activation copies nothing (data is not tied to the slug, see below) and asks the user to deactivate the old one. |
| Text domain | `scroll-craft-wp` | change all `__()` calls; regenerate the `.pot` |
| Post type, shortcode, block | `scroll_craft_scene`, `[scroll_craft]`, `scroll-craft/section` | **keep unchanged.** None contains the folder slug, so scenes, shortcodes and blocks in existing content keep working |
| Options | `scroll_craft_wp_version`, `scroll_craft_wp_*` | keep reading old names; migrate on first load |
| User presets (post type) and meta | `scroll_craft_preset`, `_sc_*` | keep |
| Constants | `SCROLL_CRAFT_WP_*` | keep for compatibility, add aliases |
| AI add-on option names / tables | `scroll_craft_ai_*` | keep |

A migration test plan (not yet implemented, because the owner has not chosen a slug): install 1.0.0 under the old slug with scenes, presets, a shortcode, a block and an Elementor widget; install the renamed build next to it; verify the content renders with only the new plugin active; verify no data is lost on deactivating and deleting the old plugin. Everything in the table marked "keep" is chosen precisely so that this test should pass without data migration.

## 5. AI add-on specific points

- Provider terms: users bring their own provider account and key. Scroll Craft has no provider relationship. Output ownership and acceptable-use terms are the provider's and the user's. The documentation says so.
- The add-on sends the scene brief, never visitor data. Privacy text is in `docs/AI-ADDON.md`; a lawyer should check it against the owner's privacy obligations (GDPR/CCPA wording) before any public launch.
- Spend estimates are estimates (`docs/AI-ADDON.md`). Do not present them as billing.

## 6. Items that need professional legal review (summary)

1. Dual licensing statement (GPL plugin containing an MIT engine; MIT HTML Edition).
2. Copyright line for fork contributors; contributor agreement.
3. Trademark clearance for "Scroll Craft"; nominative use of "Elementor"; slug choice.
4. Privacy-policy wording for the optional AI add-on and for any future telemetry (none exists).
5. Terms of sale, refund and support wording if a commercial channel is chosen (see `docs/DISTRIBUTION.md`).
6. Export-control or tax implications of a commercial channel (outside engineering scope).
