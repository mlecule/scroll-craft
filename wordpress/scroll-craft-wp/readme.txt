=== Scroll Craft ===
Contributors: mlecule
Tags: scroll, animation, block, parallax, video
Requires at least: 6.6
Tested up to: 7.2
Requires PHP: 8.2
Stable tag: 1.0.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Scroll-driven animated sections for WordPress. A block with visual controls. No code, no AI, no external services.

== Description ==

Scroll Craft adds one block, **Scroll Craft Section**. Type your headline and text in the sidebar, pick an optional background image or scroll-controlled video from the Media Library, and the text fades and rises into place as visitors scroll.

* No code, no account, no AI credits, nothing sent to any outside service.
* Text is real, selectable, accessible HTML. If JavaScript is off or fails, visitors simply read the content.
* Respects the visitor's "reduce motion" setting.
* Use several sections on one page; they are fully independent.
* Reuse a section anywhere with a shortcode.
* Elementor Free: a native **Scroll Craft Section** widget with beginner-friendly controls (no Elementor Pro needed).

This is a development build (0.2.x). See the project repository for the roadmap.

== Installation ==

1. Plugins, Add New, Upload Plugin, choose the ZIP, Activate.
2. Edit a page, add the **Scroll Craft Section** block (Design category).
3. Change the text in the right-hand sidebar. Publish.

== Usage ==

**Elementor.** Search the widget panel for "Scroll Craft" and drag **Scroll Craft Section** into a container. Add your text pieces, pick a background (colour, picture or video from the Media Library) and the scroll length. The editor shows the text laid out so editing stays easy; switch on "Play the animation in this editor" to preview the real thing.

**Shortcode.** Scenes > Add new scene creates a reusable section. Insert it anywhere with `[scroll_craft id="123"]` (the Scenes list shows each shortcode). Only published scenes show to visitors.

**If the animation does not pin:** some themes and page builders clip scrolling on a parent element. Editors who view the page see a short notice naming the element. Set that element's overflow to "visible".

== Privacy ==

The plugin makes no outbound requests and stores no visitor data.

== Uninstall ==

Deleting the plugin removes only its own option. Your pages and saved scenes are kept. To also delete saved scenes, add `define( 'SCROLL_CRAFT_WP_DELETE_DATA', true );` to wp-config.php before deleting the plugin.

== Changelog ==

= 1.0.0 =
* First stable release. Same as 1.0.0-rc.2 plus one fix: if a browser cannot play a scroll-controlled video, the cover picture now stays visible instead of a black stage (engine 1.1.0). See docs/RELEASE-NOTES-1.0.0.md.

= 1.0.0-rc.2 =
* Release candidate 2: resolves the findings of the product showcase. See docs/RELEASE-NOTES-1.0.0-rc.2.md.
* Fix: "Centre" text is no longer pushed half off the screen on tablets and phones (engine 1.1.0-rc.2).
* New: scene format version 4 (older scenes open unchanged): text height (top, middle, bottom) per device, per-device side, text width, relative text size, statistics in rows or grids with prefix and suffix, split-screen share, picture shape and height, free parallax placement, several pieces in one sequence step, portable typography.
* New: scene files keep typography, layout and a "still needs a picture or video" marker; fonts are named, never downloaded.
* New: Elementor editor shows a still view that matches the live layout, with a visible button to preview the animation (remembered in your browser, Esc to stop).
* New: video guidance beside the video field and in the user guide, with local optimisation commands.

= 1.0.0-rc.1 =
* Release candidate: not for production sites. See docs/RELEASE-NOTES-1.0.0-rc.1.md.
* New: "Scroll Craft, Start here" screen with a plain-language self-check and a button that creates a draft demo page from original presets (no media needed, no add-on needed).
* New: animation engine 1.1.0. A section's background video is no longer fetched while the page is loading; it is released by the first scroll or a few seconds after load, so the poster image paints first. Reduced-motion, Save-Data and slow-connection behaviour unchanged.
* New: preset limits (40 saved presets per person, 200 per site) so one person cannot fill the library.
* New: translation template (languages/scroll-craft-wp.pot) and Domain Path header.
* Fix: the visual timeline stacks each row (name above bar) in narrow panels such as the block editor sidebar, so the bars are usable.
* Tested: upgrade from 0.1.0, 0.1.1, 0.2.0, 0.3.0 and 0.4.0, deactivate and reactivate, rollback to the older version, uninstall with and without the delete-data option (see docs/UPGRADE-AND-ROLLBACK.md).

= 0.4.0 =
* New: animation engine 1.0.0: one shared scheduler, sections mount only when near the screen, off-screen sections sleep, removed sections clean up, and a live reduced-motion change takes effect without a reload. Old scenes and classic HTML builds behave as before.
* New: scene format version 3 with 11 layouts (gallery, split screen, product showcase, animated typography, layered parallax, sequential story, horizontal scroll, image reveal, hero, call to action), picture and number layers, per-layer easing and effects, and optional **bold**/*italic* marks. Older plugin versions can still open scenes that do not use the new features.
* New: live preview in the block editor that runs the real engine in a sandboxed frame; plain-language descriptions of each animation.
* New: optional Pause animations button; accessibility tests with axe, keyboard and forced-colours checks (see docs/ACCESSIBILITY.md; this is not a compliance claim).
* New: 10 more original presets; exports and presets never contain attachment IDs.
* Fix: a theme heading colour can no longer make section text unreadable.
* Separate optional AI add-on (Scroll Craft AI) ships as its own plugin; core makes no AI requests.

= 0.3.0 =
* New: visual timeline in the block editor and in Elementor. Drag bars and ends, or use the keyboard and number boxes. Rename, hide, reorder, duplicate and delete pieces, see overlaps, preview Desktop / Tablet / Mobile.
* New: type directly on the canvas (plain text); Elementor edits are undoable one step at a time; the Elementor playhead previews the real animation and always has a way back to editing.
* New: 11 original presets plus your own (save, duplicate, rename, delete); reusable scenes shared by the block, the shortcode and Elementor.
* New: import and export scenes as validated, versioned JSON (no private data; media are listed, never embedded); export a standalone HTML page that needs no WordPress. Scroll Craft > Library.
* New: scene format version 2 (layer names, hidden layers, per-device scroll length). Version 1 scenes keep working unchanged.
* Security: new REST routes need edit permission and a nonce; imports are size limited, strictly validated, never publish or overwrite, and refuse executable file names.
* Elementor colour controls accept global colours.

= 0.2.0 =
* New: native Scroll Craft Section widget for Elementor Free: text pieces, timing, Media Library image/video backgrounds, colours, typography, per-device scroll length and alignment. Uses the same validated scene format, renderer and animation engine as the block.
* New: editor diagnostics name the Elementor container, section or theme setting that stops a section from pinning.
* Tooling: the installable ZIP is byte-identical on Windows, Linux and macOS (verified in CI).

= 0.1.1 =
* Fix: the animation did not pin under Hello Elementor (and any theme giving .alignfull overflow-x:hidden). Scoped CSS fix; no theme or Elementor setting is overridden.
* Fix: sideways page overflow when a section sits in an Elementor container.
* Editor: layers are named after their text, an empty layer now shows a clear warning, text fields have hints, and the canvas points to the block settings.

= 0.1.0 =
* First development build: block, shortcode scenes, shared scroll engine.
