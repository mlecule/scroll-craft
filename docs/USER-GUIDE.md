# Scroll Craft user guide (1.0.0-rc.3)

**New here? Read `docs/GETTING-STARTED.md` first (about two minutes).** This guide is the full reference.

For people who build pages. No code needed. Statements marked **[tested]** are covered by automated tests or recorded manual checks named in `docs/COMPATIBILITY.md` and `docs/ACCESSIBILITY.md`; **[not verified]** means the project could not test it. Developers: see `docs/DEVELOPER-GUIDE.md`.

## 1. Install

Requirements: WordPress 6.6 or newer and PHP 8.2 or newer **[tested: WordPress 6.6.2, 6.8, 7.2; PHP 8.2, 8.3, 8.4]**. Elementor is optional.

1. Download `scroll-craft-wp-<version>.zip`. If you were given `SHA256SUMS`, check it first (`sha256sum -c SHA256SUMS`, or `certutil -hashfile <file> SHA256` on Windows and compare).
2. WordPress admin, **Plugins, Add New, Upload Plugin**, choose the ZIP, **Install Now**, **Activate**.
3. You land on **Scroll Craft, Start here**. It offers four choices (Create your first animation, Explore templates, My scenes, Learn Scroll Craft) and, folded away, a demo page and a self-check of your site. It is dismissible: nothing forces you through it, and you can reach it again from the menu.

Upgrading and going back: `docs/UPGRADE-AND-ROLLBACK.md`. Deactivating never deletes your pages or scenes.

## 2. Your first animation in two minutes

1. **Scroll Craft, Start here, Create your first animation** opens the **template gallery**: 33 templates in nine kinds (hero banners, scroll-controlled video, parallax images, animated typography, product showcases, image galleries, animated statistics, storytelling, blank). Search by word, filter by kind, press **Preview** to watch one move (desktop, tablet or mobile) and **Use this template** to start. Templates use colours and your own words; those that want a picture tell you so, and you add it from your Media Library.
2. The **Scene Studio** opens on your new scene (a draft; visitors cannot see it). In **Beginner** mode you change the words, background, colours, text position, movement and pace, with the real animation in the middle and Desktop, Tablet and Mobile buttons above it. Drafts save themselves; the top bar says so. **Undo** and **Redo** are in the bar (Ctrl or Cmd + Z, and Ctrl or Cmd + Y).
3. **Publish** makes it visible. **Use this scene** then shows how to put it on a page: shortcode (Copy button), Elementor widget, block editor, plus JSON and HTML downloads. A published scene is never autosaved: change it, then press **Save changes**.
4. **Advanced** (the switch in the top bar) shows the same scene with its list of pieces, the full-width timeline and every detailed setting. Switching never loses work.

Scenes made earlier, in the block editor, are unchanged; open them from **My scenes** (**Edit in Studio**, or **Edit in block editor** under the title).

## 3. In the block editor (Gutenberg)

- The block's sidebar has: the text pieces (heading, paragraph, button, picture, number), how and when each appears, background (colour, picture, or scroll-controlled video with a cover picture), scroll length, colours and alignment.
- **Timeline:** one row per piece. Drag a bar to move it, drag an end to change when it appears or leaves. Without a mouse: select an end and use the arrow keys (1%), Shift+arrows (5%), PageUp/PageDown, Home/End, or type into the *Appears at* and *Gone at* boxes. **[tested: lifecycle, keyboard and axe checks]**
- **Device preview:** Desktop, Tablet and Mobile buttons show that device's scroll length. Tablet and mobile can each have their own length.
- **Click the text** in the preview to type directly. Plain text only.
- **Presets** (Library panel): choose one, it replaces text and timing, keeps your pictures where the preset wants the same kind of picture, and is a single undo step.

## 4. In Elementor (Free)

1. Open the page with Elementor. Search the widget panel for **Scroll Craft** and drag **Scroll Craft Section** into a container.
2. **Content** tab: add text pieces, choose how and when each appears, pick a preset or save your own. **Scrolling**: length per device, and **Play the animation in this editor** for a real preview. **Style**: colours (Elementor global colours work), alignment, typography.
3. Elementor Pro is not needed. Tested with Elementor Free 3.28.4 and the current release, with external and internal CSS printing **[tested]**. See `docs/ELEMENTOR-COMPATIBILITY.md` for limits.

**Layout and Style (added in 1.0.0-rc.2):** *Text height* (top, middle, bottom, per device) and *Text side* per device; *Text size* (whole section) and per-piece size; *Statistics layout* (stack, row, grid) with prefix and suffix; *Split picture share*; *Picture shape* and *height*; typography per piece (font name, weight, size per device, line height, letter spacing, case). **Layer settings** show a short summary in the list (kind, text, ↳ marker, timing range). Turn on **More options for this piece** to reveal size, alignment, *Appear together with the previous piece*, and picture position and width. Everything beyond the defaults is optional; a section that uses none of it is unchanged. The **Preview the animation** button on the canvas turns the real animation on and off in the editor (remembered in this browser; Esc to stop); otherwise the editor shows a still view that matches the live layout.

## 5. Presets, scenes and the shortcode

- **Presets:** 21 original built-in presets (11 stage-style and 10 layout-style). Save your own, duplicate, rename, delete. Limits: 40 presets per user and 200 per site, so one account cannot fill the library.
- **Scenes:** **Scroll Craft, Templates** (the old *Add new scene* now leads there) creates a reusable scene and opens it in the Studio. **My scenes** lists them with a picture, the shortcode and a Copy button, and says Live or Draft. Insert a scene anywhere with `[scroll_craft id="123"]`. Only published scenes show to visitors. **Learn** (in the menu) has five short lessons and a glossary of the words Scroll Craft uses.

## 6. Responsive behaviour

- Every section has a scroll length for Desktop and optional ones for Tablet and Mobile. Layouts are designed to read on a 390 px wide phone **[tested at 390 px and desktop widths]**.
- A different video or picture for phones is **not offered in WordPress** in this release **[not implemented; evaluated for rc.2, see `docs/VIDEO-GUIDE.md`]**. The engine understands `data-sc-src-mobile` for HTML Edition pages. For WordPress, keep scroll-controlled videos short and small.
- Visitors on Save-Data, 2G-class connections or with "reduced data" never download the scroll video; the cover picture stays **[tested in engine tests]**. The scroll video is fetched only after the visitor first scrolls (or 3 seconds after the page has loaded), so it never competes with the cover picture while the page loads (engine 1.1).

## 7. Pictures and video

- Use Media Library files only. Pictures: JPEG, PNG, GIF, WebP, AVIF. Video: MP4 or WebM. SVG is not accepted as media.
- Give every meaningful picture a description (alt text) or mark it decorative.
- **Video tips:** a scroll-controlled video is scrubbed, not played, so it needs very frequent keyframes or it feels sluggish. The HTML Edition's `encode.sh` helper uses a keyframe every 8 frames (desktop, 1080p) or 4 frames (phone variant, 720p), strips audio, and warns that dense keyframes cost file size. With ffmpeg you can do the same: `-g 8 -an -movflags +faststart`. Keep the file as small as looks acceptable and always set a cover picture. In rc.2 the video field says this too. Measured: `-g 8` seeks in 4.4 ms against 33.7 ms for a normal encode at about the same file size. One command does it on your own computer: `sh tools/optimise-scroll-video.sh clip.mov`. Full guide: `docs/VIDEO-GUIDE.md`. *(The WordPress plugin does not re-encode or check your video.)*

## 8. Import and export

**Scroll Craft, Import and export** (the former Library page; also **Use this scene** in the Studio and the editor panels): export a scene as JSON, import a JSON file as a **new draft** (nothing is overwritten), or export a **standalone HTML page** that needs no WordPress. Exports contain no IDs, site address, user data or secrets; they list the pictures and videos you need to re-pick. Details: `docs/SCENE-EXCHANGE.md`.

## 9. HTML Edition and Claude Code

A separate package, `scroll-craft-html-<version>.zip`, is a Claude Code plugin for building standalone scroll-driven sites by describing them. It needs Node 20+. It is independent of WordPress. It is not needed for the WordPress plugin.

## 10. Optional AI add-on

Install **Scroll Craft AI** only if you want AI-assisted drafting. Nothing works until an administrator turns it on, and nothing is ever sent without a preview and a click on Send. Setup, privacy and the spending safeguards: `docs/AI-ADDON.md`. The built-in sample provider never leaves your server. **Connecting a real provider is experimental**: the project could not run live provider requests (no billable requests were made), so only a local mock provider and TLS test server were exercised.

## 11. Accessibility

Text is real HTML. If scripts fail the page is still readable. Reduced motion is honoured live. A **Pause animations** button is available. Automated checks (axe, keyboard, forced colours) pass on the tested layouts. This is **not** a claim of WCAG conformance; see `docs/ACCESSIBILITY.md` for exactly what was and was not checked (no screen-reader testing was done).

## 12. Troubleshooting

See `docs/TROUBLESHOOTING.md`.

## 13. FAQ

**Does it phone home?** No. The core plugin makes no outbound requests and has no telemetry or licence check.
**Do I need Elementor?** No. **Elementor Pro?** No.
**Is my content safe if I remove the plugin?** Pages stay; blocks and shortcodes simply no longer render. Saved scenes are kept unless you opt in to deleting them (`define( 'SCROLL_CRAFT_WP_DELETE_DATA', true );`).
**Will old scenes keep working?** Yes. Scene formats 1, 2 and 3 are all read **[tested with shared fixtures and the upgrade matrix]**.
**Can I use it on multisite?** Network-activating the core plugin is supported by WordPress; see `docs/COMPATIBILITY.md` for what was tested.
**Is it translated?** Strings are translation-ready (`languages/scroll-craft-wp.pot`). No translations are shipped yet.
