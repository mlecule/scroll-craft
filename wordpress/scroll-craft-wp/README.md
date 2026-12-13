# Scroll Craft for WordPress (development build 0.3.0)

Native WordPress edition of Scroll Craft. One block, **Scroll Craft Section**, with visual controls. No code, no Claude, no AI credits, no outside services. It uses the same scroll engine as the HTML Edition (`packages/engine`), scoped so it cannot restyle your theme.

Requires WordPress 6.6+ and PHP 8.2+. Elementor is not required. With Elementor Free (3.5+ guard; tested on 3.28.4 and 4.4.3) there is also a native **Scroll Craft Section** widget. Elementor Pro and PRO Elements are not needed and not used.

## Install (development)

1. Build the ZIP: `npm ci && npm run wp:zip` (writes `dist/scroll-craft-wp-0.3.0.zip`). CI also uploads it as an artifact of the `WordPress edition` workflow.
2. WordPress admin, Plugins, Add New, Upload Plugin, choose the ZIP, Activate.
3. Do not install this on a production or client site yet. It is a development build.

## Use

1. Edit a page and add **Scroll Craft Section** (Design category).
2. In the sidebar: change the heading and text, add layers (heading, paragraph, button), pick how each appears and when, choose a background (colour, Media Library image, or scroll-controlled video with a poster), the scroll length and colours.
3. The editor shows a static preview with a position slider. The animation runs on the published page.

### The visual timeline (block editor and Elementor)

Both editors show the same **Timeline**: one row per text piece with a bar for when it is on screen.

- **Move or resize with the mouse:** drag a bar to slide it, drag either end to change when it appears and when it goes. Drag the playhead (or click a track) to preview a position.
- **Without a mouse:** select an end and use the arrow keys (1 %), Shift+arrows (5 %), PageUp/PageDown, Home/End; or use the **Appears at / Gone at** number boxes under the timeline. "Stays until the end" has its own switch.
- **Layers:** rename (just for you), show/hide (a hidden piece stays in the scene but visitors do not see it), move up/down, duplicate, delete. Pieces that are on screen together are outlined and summarised in words.
- **Device preview:** Desktop / Tablet / Mobile buttons show that device's scroll length; tablet and mobile can have their own.
- **Type on the canvas:** click a piece of text in the preview and type. Plain text only; Enter finishes a one-line piece, Escape cancels.
- **Reset:** every timing and the scroll length has a reset that returns it to the automatic value.
- In Elementor the playhead mounts the real animation on that one widget and scrolls the preview to the position; **Stop previewing** (or deselecting the widget) returns to the easy-to-edit view. Every change is one Elementor undo step.
- Not offered: easing curves (the scroll engine has none) and rich text.

### Presets, reuse, import and export

- **Start from a preset:** 11 original presets (fade-in, slide-in, parallax imagery, pinned storytelling, product showcase, image reveal, animated typography, scroll video, multi-layer story, hero banner, call to action). Applying one replaces the text and timing, keeps your pictures where the preset wants the same kind, and is one undo step. Save your own presets, duplicate, rename and delete them.
- **Reusable scenes:** save a section as a scene (shortcode `[scroll_craft id="N"]`) and load it in the block editor or Elementor.
- **Export / import:** JSON (validated, versioned, no private data, media listed not included) and a **standalone HTML page** that needs no WordPress. Under **Scroll Craft > Library** too. Details and limits: `docs/SCENE-EXCHANGE.md`.

### In Elementor (Free)

1. Open the page in Elementor, search the panel for **Scroll Craft** (group **Scroll Craft**) and drag **Scroll Craft Section** into a container.
2. **Your content:** add text pieces (heading, paragraph, button), choose how each appears, and the point in the scroll where it appears and (optionally) disappears.
3. **Scrolling:** scroll length in screens, separately for desktop, tablet and mobile. **Background:** solid colour, a Media Library picture, or a Media Library video (scrubbed by scrolling) with a cover image.
4. **Style:** colours, text position and alignment (per device), text block width, and typography for headings, paragraphs and buttons.
5. The editor shows the text laid out statically so editing stays easy. Use the **Timeline** section (above) to preview any position, or turn on **Scrolling → Play the animation in this editor** to scroll through the real thing. Visitors always see the animation.
6. **Presets, reuse and export** is its own section in the Content tab. Colour controls accept Elementor global colours.

Details, tested versions and limits: `docs/ELEMENTOR-COMPATIBILITY.md`.

### Reusable scenes and the shortcode

**Scroll Craft > Add new scene** creates a scene: an ordinary non-public post containing one Scroll Craft Section. Insert it anywhere (classic themes, widgets, page builders) with `[scroll_craft id="123"]`; the scene list shows each shortcode. Only **published**, non-password-protected scenes render for visitors. Editors who view a page with a bad id or an unpublished scene see a short notice; visitors see nothing.

## Behaviour you can rely on

- **Content first.** The text is real HTML rendered by PHP. With JavaScript off, blocked, or failing, visitors get a normal readable section (no pinned stage, nothing hidden).
- **Reduced motion.** The scrub video is never downloaded and the poster stays.
- **Assets load only on pages that contain a section**, once, deferred, in the footer, versioned by file hash. No CDN, no inline user script.
- **Several sections per page** are independent (unique ids, per-section mounting).
- **Diagnostics.** If a parent element (theme or page-builder setting such as Elementor "Overflow: Hidden") clips scrolling, pinning cannot work. Users who can edit see a dismissable notice naming the element. Visitors never do.
- **No outbound requests, no AI, no paid dependency.** Nothing is sent anywhere.
- **Safe by construction.** Scenes are validated against a closed schema (`packages/scene-schema`) at render time: unknown keys, out-of-range numbers, markup in text, unsafe links and non-Media-Library media are rejected. An invalid scene shows editors an error list and visitors nothing. Output is escaped again at the point of printing.
- **Uninstall keeps your content.** Deleting the plugin removes only its own option. To also delete saved scenes add `define( 'SCROLL_CRAFT_WP_DELETE_DATA', true );` to `wp-config.php` first.

## Layout

```
scroll-craft-wp.php        main file: headers, PHP/WP version gate, activation/deactivation
includes/class-scene.php   scene validation (mirror of packages/scene-schema/validate.mjs)
includes/class-renderer.php  scene -> markup (pure, unit-tested without WordPress)
includes/class-block.php   dynamic block + render callback
includes/class-scenes.php  scene post type, shortcode, admin column
includes/class-assets.php  register/enqueue once, conditional loading
includes/class-elementor*.php  Elementor widget: integration, controls/render, settings <-> scene mapping, timeline and library panel controls
includes/class-scene-exchange.php, class-presets.php, class-library*.php, class-admin.php, class-html-export.php  presets, import/export, REST API, Library page, HTML bridge
assets/timeline.js, elementor-editor.js  the visual timeline and the Elementor panel (editor only)
includes/class-media.php   Media Library lookups (images jpeg/png/gif/webp/avif, video mp4/webm)
blocks/section/            block.json + editor script (plain JS, no build step)
assets/                    frontend.js, elementor.js, plugin CSS, assets/engine/* (GENERATED, do not edit)
tests/php/                 dependency-free PHP unit tests (php tests/php/run.php)
```

`assets/engine/` is generated from `packages/engine/src` by `npm run engine:build`. CI fails if it drifts.

## Tests

`php tests/php/run.php` (unit, simulated WordPress functions), `npm test` (includes real-browser tests of the renderer output), and the real-WordPress suite in CI (`.github/workflows/wordpress.yml`, `tests/wp/`). See `ROADMAP.md` for exactly what has and has not been verified.

## Known limitations

See ROADMAP.md (Phase 3 and 4B results). In short: no easing curves (the engine has none), plain text only, worldflight mode is not available in scoped mode, Chromium (Edge) is the only browser tested, Elementor Pro / PRO Elements are untested, and the editor preview is static unless you scrub or play it.

## Licence

Plugin code: GPL-2.0-or-later. The bundled engine in `assets/engine/` is MIT, copyright Nate Herk (upstream) with this fork's changes; its licence ships next to it (`LICENSE-ENGINE-MIT.txt`).
