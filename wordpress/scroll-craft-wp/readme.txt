=== Scroll Craft ===
Contributors: mlecule
Tags: scroll, animation, block, parallax, video
Requires at least: 6.6
Tested up to: 7.2
Requires PHP: 8.2
Stable tag: 1.0.0-rc.4
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Scroll-driven animated sections for WordPress. A block with visual controls. No code, no AI, no external services.

== Description ==

Scroll Craft makes the text and pictures on your pages move as people scroll. Pick a template, change the words in the Scene Studio, see it move, publish it, and put it on any page. No animation skills needed.

A **scene** is one scroll animation. Start from Scroll Craft > Start here: choose a template (hero banners, scroll-controlled video, parallax images, animated typography, product showcases, image galleries, animated statistics, storytelling, or blank), preview it, and press Use this template. The Studio opens in **Beginner** mode (words, picture, colours, movement, pace); switch to **Advanced** for the layer list, the full-width timeline and every detailed setting. The same scene also works as a Gutenberg block, an Elementor Free widget and a shortcode.

* No code, no account, no AI credits, nothing sent to any outside service.
* Text is real, selectable, accessible HTML. If JavaScript is off or fails, visitors simply read the content.
* Respects the visitor's "reduce motion" setting.
* Use several sections on one page; they are fully independent.
* Reuse a section anywhere with a shortcode.
* Elementor Free: a native **Scroll Craft Section** widget with beginner-friendly controls (no Elementor Pro needed).

This is a development build (0.2.x). See the project repository for the roadmap.

== Installation ==

1. Plugins, Add New, Upload Plugin, choose the ZIP, Activate. You land on Scroll Craft > Start here.
2. Choose **Create your first animation**, pick a template, change the words, press **Publish**.
3. Press **Use this scene** for the shortcode and the steps for Elementor and the block editor.

== Usage ==

**Elementor.** Search the widget panel for "Scroll Craft" and drag **Scroll Craft Section** into a container. Add your text pieces, pick a background (colour, picture or video from the Media Library) and the scroll length. The editor shows the text laid out so editing stays easy; switch on "Play the animation in this editor" to preview the real thing.

**Shortcode.** Scroll Craft > Templates creates a reusable scene, and the Studio's Use this scene shows its shortcode. Insert it anywhere with `[scroll_craft id="123"]` (the Scenes list shows each shortcode). Only published scenes show to visitors.

**If the animation does not pin:** some themes and page builders clip scrolling on a parent element. Editors who view the page see a short notice naming the element. Set that element's overflow to "visible".

== Privacy ==

The plugin makes no outbound requests and stores no visitor data.

== Uninstall ==

Deleting the plugin removes only its own option. Your pages and saved scenes are kept. To also delete saved scenes, add `define( 'SCROLL_CRAFT_WP_DELETE_DATA', true );` to wp-config.php before deleting the plugin.

== Changelog ==

= 1.0.0-rc.4 =
* Release candidate 4: final usability corrections. Every template preview now plays (the three that failed showed black or blank because they had no pictures); templates that use pictures or video come with original sample media you can replace (see docs/DEMO-ASSETS.md); the gallery shows real still pictures of each template. New free placement: the blank scene and any scene can now be switched to free placement, where you drag, resize and turn every piece in the preview, set exact values in a Layout and position panel, and give tablet and phone their own layout. Scene format version 5 (free layout); older scenes open unchanged. The animation engine is unchanged. Elementor's own widget does not hold free placement: use the shortcode in an Elementor Shortcode widget.

= 1.0.0-rc.3 =
* Release candidate 3: the first-time experience. New Start here page with four choices, a visual template gallery (33 templates in nine categories, with a preview before you choose), the Scene Studio (Beginner and Advanced editing of the same scene, device previews, undo and redo, autosaving drafts, a plain Publish step and a Use this scene panel), a Learn page, and a clearer scene list. The animation engine and the scene format are unchanged; scenes made with any earlier version open as before. Includes the 1.0.0 candidate fix: if a browser cannot play a scroll-controlled video, the cover picture now stays visible instead of a black stage (engine 1.1.0). See docs/RELEASE-NOTES-1.0.0.md.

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
