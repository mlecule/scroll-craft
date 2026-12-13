# Scroll Craft for WordPress: developer guide (0.3.0)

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
| `class-scene.php` | validation and normalisation (versions 1 and 2) |
| `class-renderer.php` | pure scene to markup; hidden layers skipped; `data-sc-span-*` |
| `class-scene-exchange.php` | the exchange envelope, strict parser, media list (pure) |
| `class-presets.php` | built-in presets, thumbnails, user presets (CPT `scroll_craft_preset`) |
| `class-library.php` | glue: create a draft scene, export, import, HTML export, media checks |
| `class-library-rest.php` | REST routes (`scroll-craft/v1`) |
| `class-admin.php` | Scroll Craft > Library page (admin-post, nonces) |
| `class-html-export.php`, `class-html-media.php` | standalone page (pure; assets and media passed in) |
| `class-elementor*.php` | widget, controls, timeline control, library control, settings <-> scene mapping (`from_settings`, `to_settings`) |

Editor assets: `assets/timeline.js` + `timeline.css` (one framework-free component used by Gutenberg and Elementor: `window.ScrollCraftTimeline.create(host, opts)`), `assets/elementor-editor.js` (panel views, `$e.run` commands for undo/redo, library), `assets/elementor.js` (preview side: scrubbing, canvas text editing), `blocks/section/index.js` (plain JS, no build step).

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
| `node tests/wp/editor-lifecycle.mjs` / `editor-visual.mjs` / `block-editor.mjs` | real Elementor and Gutenberg editors |
| `node tests/wp/widget-matrix.mjs` | front end across themes, viewports, reduced motion, no-JS |

Mutation checks: the security suite was run against seven deliberate breaks of the permission, ownership, media and draft protections; each is caught (and one initially survived, which added the MIME cases).
