# Scroll Craft for WordPress: developer guide (1.0.0)

## One pipeline

```
Gutenberg block attrs ─┐
Elementor settings ────┼─> Scene::validate() ─> Renderer::render() ─> engine (assets/engine)
[scroll_craft id] ─────┘          ^
Import / presets / REST ──────────┘   (Scene_Exchange::parse, Presets, Library)
```

`Scene` (PHP) mirrors `packages/scene-schema/validate.mjs`; both run the same fixtures. There is no second animation engine: the timeline, the Elementor preview and the HTML export all use the canonical engine. `Scene::to_input()` gives the compact, re-validatable form that is stored and exported.

## Classes (all in `includes/`)

| File | Role |
|---|---|
| `class-scene.php` | validation and normalisation (versions 1 to 3) |
| `class-renderer.php` | pure scene to markup; hidden layers skipped; `data-sc-span-*` |
| `class-scene-exchange.php` | the exchange envelope, strict parser, media list (pure) |
| `class-presets.php` | built-in presets, thumbnails, user presets (CPT `scroll_craft_preset`) |
| `class-library.php` | glue: create a draft scene, export, import, HTML export, media checks |
| `class-library-rest.php` | REST routes (`scroll-craft/v1`) |
| `class-admin.php` | Scroll Craft > Import and export page (admin-post, nonces) |
| `class-studio.php` | rc.3 first-time experience: menu order, first-run redirect, template gallery and Learn pages, the Scene Studio page (config for `assets/studio.js`), scene list columns, `/studio/prefs` |
| `class-templates.php` | Template gallery data: nine categories, the built-in presets re-filed, 12 extra templates (no media), SVG cards |
| `class-welcome.php` | Scroll Craft > Start here: pure-data self-check (`Welcome::checks()`) and a nonce-protected action that creates a draft demo page from built-in presets that need no media. It never references the AI add-on. |
| `class-html-export.php`, `class-html-media.php` | standalone page (pure; assets and media passed in) |
| `class-elementor*.php` | widget, controls, timeline control, library control, settings <-> scene mapping (`from_settings`, `to_settings`) |

Editor assets: `assets/timeline.js` + `timeline.css` (one framework-free component used by Gutenberg and Elementor: `window.ScrollCraftTimeline.create(host, opts)`), `assets/elementor-editor.js` (panel views, `$e.run` commands for undo/redo, library), `assets/elementor.js` (preview side: scrubbing, canvas text editing), `blocks/section/index.js` (plain JS, no build step).

## Public surface (what a developer may rely on)

Stable within 1.x (semantic versioning, `docs/VERSIONING.md`):

- **Shortcode** `[scroll_craft id="N"]`, **block** `scroll-craft/section` (attribute `scene`), **Elementor widget** `scroll-craft-section`, post types `scroll_craft_scene` and `scroll_craft_preset`.
- **Scene document** versions 1 to 3 (`packages/scene-schema`, `docs/SCENE-EXCHANGE.md`); newer versions are refused, older ones are read.
- **REST** `scroll-craft/v1`: `/scenes`, `/scenes/validate|preview|save|get|import|export|export-html`, `/presets` (list, create, `/<id>` update and delete, `/<id>/duplicate`). Cookie authentication needs `X-WP-Nonce`; Application Passwords work. Capability `edit_posts`, then `edit_post` per item. Preset limits: 40 per person (`too_many`), 200 per site (`site_full`).
- **Engine** `data-sc-*` attributes and `sc-*` classes (`docs/ENGINE-DISTRIBUTION.md`); `ScrollCraft.mount()`, `destroy()`, `seek()`, `refresh()`.
- **Optional AI add-on** (separate plugin): filter `scroll_craft_ai_providers` to register a provider object (`ScrollCraftAI\Provider`); a provider does its own network I/O and must apply its own egress rules. Abilities `scroll-craft/*` and REST `scroll-craft-ai/v1` need `scroll_craft_ai_use`. The core never calls the add-on and works without it.

Not stable: PHP class names and methods under `includes/` (internal), CSS class names other than `sc-*` listed in the engine contract, the exact markup of the editor panels.

## Elementor integration notes

- Public APIs only: `Widget_Base`, `Base_UI_Control`, `addControlView`, `$e.run('document/elements/settings' | 'document/repeater/*')`. Every edit goes through a command, so each is one undo step. Elementor merges edits made in quick succession into one history step; that is Elementor's behaviour.
- Elementor **replaces the global script and style registries** just before printing the editor, so handles registered earlier vanish. `Elementor::editor_scripts()` registers again before enqueuing.
- UI controls extend the plain base view, which does not fire `ready`; build in `onRender`.
- The preview never runs the engine unless asked (`Play the animation in this editor`, or scrubbing the playhead). Scrubbing mounts the canonical engine on that one widget and scrolls the preview frame; "Stop previewing", deselecting the widget and closing the panel all return to the static view.
- Global colours: the colour controls accept Elementor global colours. **`get_settings_for_display()` does not resolve them** (the reference stays in `__globals__`; an early draft of these notes assumed it did, and the editor test caught it). `Elementor_Scene::resolve_global_colors()` looks the reference up in the active kit's palette (`kits_manager->get_current_settings()`), accepts only plain `#rrggbb`, and ignores anything else, so the scene always holds a plain colour.

## Tests

| Command | What |
|---|---|
| `php wordpress/scroll-craft-wp/tests/php/run.php` | unit tests, simulated WordPress (481 checks) |
| `npm test` | schema parity, ZIP, renderer in a browser, timeline component, HTML export, error comparison |
| `wp eval-file tests/wp/seed/test-library-security.php` | real-WordPress security suite with synthetic users (62 checks); also runs in CI |
| `node tests/wp/editor-lifecycle.mjs` / `editor-visual.mjs` / `block-editor.mjs` | real Elementor and Gutenberg editors. **Re-run the seed script between `editor-lifecycle.mjs` and `editor-visual.mjs`**: the lifecycle test adds a widget and saves the page, so `editor-visual.mjs` on the same page sees two widgets and fails three instance-count checks (seen on 2026-12-15; fresh seed: 21/21). Cookies for the browser scripts last one hour. |
| `node tests/wp/widget-matrix.mjs` | front end across themes, viewports, reduced motion, no-JS |

Mutation checks: the security suite was run against seven deliberate breaks of the permission, ownership, media and draft protections; each is caught (and one initially survived, which added the MIME cases).

## rc.2 notes: scene format 4

- **Where it lives:** `Scene` (PHP) and `packages/scene-schema/validate.mjs` (JS) accept version 4 and are held to identical behaviour by `packages/scene-schema/fixtures/` (4 valid and 18 invalid v4 fixtures) plus `scene.schema.json`. New root key `design`; typography keys on text pieces; `background.want`; layer keys `together`, `x`, `y`, `w`, `textSize`, `align`, stat `prefix`. `Scene::minimal_version()` saves the lowest version that can express a scene, so a scene that uses none of it stays version 3 or lower and older plugins keep opening it.

- **Version 5, the free layout (rc.4):** `layout: "free"` plus per-piece `rot`, `anchor`, `opacity`, `color` and `tablet` / `mobile` overrides (`x`, `y`, `w`, `rot`, `textSize`, `anchor`). PHP (`Scene::v5_layer`), JS (`validate.mjs`) and `scene.schema.json` agree on every fixture in `packages/scene-schema/fixtures/` (`v5-*`). The renderer (`Renderer::free_html`, `slot_attrs`) prints one `.scroll-craft__slot` per piece whose position, width, turn and anchor are CSS custom properties (`--sc-x`, `--sc-w`, `--sc-rot`, `--sc-ax`, per device `-t` and `-m`); only validated numbers and a six-digit hex colour reach the markup. CSS is in `assets/scroll-craft-wp.css` (free-layout block); the engine is untouched. The Studio's free stage (`FreeStage`, `LayoutPanel` in `assets/studio.js`) talks to the preview frame by postMessage (`edit`, `place`, `measure`; `assets/preview.js`, `preview-inner.js`) and mirrors the slot custom properties (`slotCss`) while a piece is dragged, so keep the two in step. Tests: `tests/php/test-free-layout.php`, `tests/wp/studio-free-layout.mjs`, `tests/wp/rc4-screens.mjs` (seed: `tests/wp/seed/seed-rc4-acceptance.php`).
- **Renderer:** `Renderer::design_attrs()` writes `scroll-craft--*` classes and custom properties (`--sc-copy-w`, `--sc-scale`, `--sc-split-a/b`, `--sc-ratio`, `--sc-media-h`, `--sc-stat-cols`, `--sc-h-*`, `--sc-b-*`) only for options a scene sets, re-checking every value against the validator's limits. Fonts are emitted as quoted family names with a generic fallback; no font is ever requested.
- **CSS:** one block at the end of `assets/scroll-craft-wp.css` (marked rc.2). Plugin CSS loads after the scoped engine CSS. Do not put layout rules in the engine for these options: the engine stays shared with the HTML Edition.
- **Elementor:** `Elementor_Scene::from_settings()/to_settings()` map the new controls (px converted to rem at a 1440 px reference, lh and letter spacing to em; global typography and unsafe fonts produce notes). Per-piece options are read only when the repeater row's **More options** switch is on. The editor still view is the `scroll-craft--frame` class set by `assets/elementor.js` when the animation is not playing; the preview choice is `localStorage['scroll-craft-editor-live']`.
- **Exchange:** `Scene_Exchange::parse()` returns `fonts` (names only) and synthesises a media requirement for `background.want`; `strip_media()` keeps `want` across repeated exports. The REST import response carries `missing` and `fonts`.
- **Tests to run when touching any of this:** `node --test tests/scene-schema.test.mjs tests/wp-design.test.mjs tests/wp-design-position.test.mjs tests/engine-copy-position.test.mjs tests/wp-layouts.test.mjs tests/wp-html-export.test.mjs tests/a11y.test.mjs`, `php wordpress/scroll-craft-wp/tests/php/run.php`, and the lab suites (`tests/wp/*.mjs`). `tests/wp-design.test.mjs` takes minutes; use `--test-name-pattern`.
