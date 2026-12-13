# Elementor compatibility (Scroll Craft 0.2.0)

The "Scroll Craft Section" widget uses only Elementor Free's public widget and control APIs. It does not need, detect or depend on Elementor Pro or PRO Elements.

## How it is built

- `Elementor` (`includes/class-elementor.php`): registers the **Scroll Craft** panel category, the widget, and the handler script, only when Elementor is loaded and at least 3.5.0 (the version that introduced `elementor/widgets/register`). Elementor fires `elementor/loaded` as its own file loads, which is before this plugin's file (plugins load alphabetically), so the integration calls itself directly when that action has already run. Missing that is silent: the widget simply never appears.
- `Elementor_Widget` (`includes/class-elementor-widget.php`): controls and server rendering. There is no JavaScript template; the editor preview is the real PHP output, so it cannot differ from the published page.
- `Elementor_Scene` (`includes/class-elementor-scene.php`): pure function from widget settings to a scene. The result goes through `Scene::validate()` and `Renderer::render()`, the same schema, validator and renderer as the block and shortcode, and the same canonical engine. Problems become plain-language notes for the editor, never a broken page.
- `assets/elementor.js`: the Elementor handler. `assets/frontend.js`: shared start-up (also exposes `ScrollCraftWP.api`).

## Editor behaviour

| Topic | Behaviour |
|---|---|
| Preview | Static, fully laid-out text by default, so a pinned section never traps scrolling while editing. "Scrolling → Play the animation in this editor" switches the real animation on for that widget only. Visitors always get the animation. |
| Refresh / re-render | Elementor replaces the widget DOM on every setting change. Before mounting, the handler destroys engine instances whose section is no longer in the page (`pruneDetached`), and the engine's own `mount` is idempotent per section. Verified: six consecutive re-renders leave exactly one instance; after two editor reloads there is exactly one per animated section. |
| Duplicate / delete | Each rendered widget gets `id="scroll-craft-el-<elementor id>"` (unique; a repeated render of the same id in one request is suffixed). Deleting a widget leaves no orphan instance. |
| Diagnostics | If a container or the theme clips scrolling (`overflow` hidden/auto/scroll on an ancestor), the editor sees a note inside the section that names the right fix: Elementor container, legacy section/column, or "theme or custom CSS". Re-checked (debounced) after layout changes; dismissible. Visitors never see it. |
| Responsive | Scroll length is set per desktop, tablet and mobile (empty tablet/mobile inherit). Text alignment, text block width and typography are Elementor responsive controls. The front end uses the breakpoints Elementor reports and re-mounts if the window crosses one. |
| Assets | `get_script_depends()` / `get_style_depends()` plus `Assets::enqueue()`: a page without the widget loads nothing from the plugin; a page with several loads each file once. |

## Tested

| Environment | Elementor | Notes |
|---|---|---|
| Shared lab (Windows, LocalWP, WP 7.2, PHP 8.3.17, Edge) | **4.4.3** (Atomic editor era) | Real editor: panel, search, drag from the panel, typing in the panel, duplicate, delete, save, reopen, refresh, responsive mode, container diagnostics. Front end on 5 themes x 3 viewports. |
| wp-env (CI), WP 6.6.2 / PHP 8.2 and WP latest / PHP 8.3 | **3.28.4** | Local wp-env run (Docker, WP 7.2 / PHP 8.3.37, Edge): the full real-WordPress suite, 34 of 34, which includes the real editor lifecycle (25 checks) and the front-end matrix on Hello Elementor and Twenty Twenty-One (Elementor widget) plus Twenty Twenty-Four and Hello (shortcode in containers). The same suite runs in CI on both WordPress versions; CI results are recorded in the roadmap after the push. |

Lessons from running the editor test on 3.28.4: the drag target must be computed in page coordinates and kept inside the viewport (a drop below the fold silently does nothing), and the test must reseed the page before each run because an aborted run leaves draft changes in the document.

Not tested: Elementor older than 3.28.4 (the code is guarded at 3.5.0 for API availability only), versions between 3.28.4 and 4.4.3, Elementor Pro, PRO Elements, Elementor Cloud, any Elementor experiment toggled away from its default (for example "Element Caching" or "Optimized Markup": the widget output carries no per-request state other than the unique id, but this was not run).

## Differences between versions that matter

- **Elementor 4.x** adds the Atomic editor and shows "Atomic Elements" first in the panel; classic widgets such as this one still appear under their own category, which sits last in the panel list (Elementor offers no public API to choose the position). Searching "scroll" finds it immediately. 4.x also adds an "Edit with AI" affordance to text controls; this widget turns it off (`ai => active: false`) because the product promises no AI.
- **Container and legacy layouts.** Flexbox containers (`.e-con`) and legacy sections/columns are both diagnosed. Elementor 4.4.3 ships containers by default; legacy sections were not exercised in the editor.
- **Breakpoint keys.** Elementor reports breakpoints as `tablet` / `mobile`; some versions prefix `viewport_`. Both are accepted.
- **Global colours.** The scene format needs a plain `#rrggbb`, so the colour controls do not offer Elementor's global colour variables.

## Known limitations

- A container or theme element with `overflow` hidden/auto/scroll breaks pinning (CSS `position: sticky`). The plugin explains it; it does not override ancestors it does not own.
- Text is edited in the panel, not inline on the canvas.
- The animation can be previewed in the editor only per widget via the switch; with it off, tablet/mobile scroll length is visible only on the published page or Elementor's "Preview".
- The panel category cannot be pinned to the top.

## Regression checks (tests that prove they can fail)

- Hello Elementor: with `.scroll-craft.alignfull{overflow-x:clip;overflow-y:visible}` removed from the plugin CSS, the wp-env test "Hello Elementor: block-editor sections pin" fails with "the section must not be a scroll container". With the rule, it passes.
- Engine leaks in the editor: with `pruneDetached()` disabled in `assets/elementor.js`, the lifecycle run fails three checks (six re-renders leave 6 instances of which 5 are detached; duplicate and delete counts are wrong). With it, all pass.
