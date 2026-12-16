# Scroll Craft 1.0.0-rc.3: release notes (release candidate 3)

**Status:** release candidate on the `development` branch. Not merged, not published, not submitted anywhere. Do not use it on a production site. Supersedes the unpublished 1.0.0 candidate (a local build that never left the project). Versioning rules: `docs/VERSIONING.md`.

| Component | Version | Change |
|---|---|---|
| Scroll Craft (WordPress) | 1.0.0-rc.3 | the first-time experience: Start here, template gallery, Scene Studio, Learn, clearer scene list |
| Scroll Craft AI | 0.5.0-rc.1 | unchanged; still **experimental** and independently versioned |
| Scroll Craft Engine | 1.1.0 | unchanged (byte-identical) |
| HTML Edition (Claude Code plugin) | 0.4.0 | unchanged |

**Why rc.3 exists.** The engine finished technical validation. The owner then found that **"Add New Scene" was hard to understand** and a first-time WordPress user could not get from installing the plugin to a moving animation. That was ruled release-blocking. rc.3 changes only what a person sees and does; the animation engine, the scene format and the showcase are untouched. The audit that drove it, with before screenshots, is `docs/UX-AUDIT-1.0.0-rc.3.md`.

## What a new user now gets

- **Start here** (you land on it after activating): a plain sentence about what the plugin does and four choices: **Create your first animation**, **Explore templates**, **My scenes**, **Learn Scroll Craft**. The demo page and the site self-check are folded away. Nothing is forced and you can return from the menu.
- **Template gallery** (Scroll Craft, Templates; also where the old *Add new scene* now leads): 33 templates in nine kinds (hero banners, scroll-controlled video, parallax images, animated typography, product showcases, image galleries, animated statistics, storytelling, blank), with a picture of each, search, kind filters and a **Preview** that plays the real animation on desktop, tablet and mobile before you choose. No template bundles a photograph or video (`docs/TEMPLATES-AND-LICENCES.md`).
- **Scene Studio**: a full-screen builder instead of the Gutenberg post editor. Name and save status at the top, a large live preview with Desktop, Tablet and Mobile, Play and a scroll slider, Undo and Redo, Help, **Publish** and **Use this scene**.
  - **Beginner**: words, background, colours, text position, movement (Rise, Fade, Grow, Slide, Wipe, Word by word) and pace (Slow, Medium, Quick), with a "Next step" box for pictures a template needs.
  - **Advanced**: the list of pieces, the full-width timeline and every detailed setting, reusing the block editor's components. Same scene either way; nothing is lost when you switch.
  - Drafts save themselves. A published scene never autosaves (visitors never see half-finished edits) and has **Save changes** and **Unpublish** (which asks first).
- **Use this scene**: after saving, the shortcode with a Copy button, the Elementor Free steps, the block-editor steps, and JSON and standalone-HTML downloads.
- **My scenes**: a picture, the shortcode with Copy, and a plain Live or Draft for every scene. **Edit in Studio** and **Edit in block editor** are both offered.
- **Learn**: five short lessons and a glossary, inside the plugin.
- Plain language throughout, empty and error states with a way forward, a recovery screen if a scene cannot open, keyboard operation, visible focus, reduced-motion handling and a layout that holds at 782 px.

## What did not change

The animation engine (1.1.0), scene format (4; no new version), the shortcode, the block, the Elementor widget, the REST API (one route added: `/studio/prefs`), saved scenes, import and export, the AI add-on, the showcase and the video-fallback fix from the 1.0.0 candidate. No new paid or external dependency, and still no outbound request.

## Upgrading

- Over rc.2 or over the unpublished 1.0.0 candidate: upload the rc.3 ZIP over the old plugin (Plugins, Add New, Upload, Replace current with uploaded). Scenes, pages and settings are kept. **Note:** WordPress orders `1.0.0-rc.3` *before* `1.0.0`, so upgrading from the 1.0.0 candidate is reported as a downgrade by tools that compare versions; the files replace cleanly (tested, `docs/RELEASE-READINESS-1.0.0-rc.3.md`). The final release will be a higher number than every rc.
- Going back: install the older ZIP the same way; scenes made with the Studio are ordinary scenes and open in the older plugin. Details: `docs/UPGRADE-AND-ROLLBACK.md`.
- One behaviour change to know about: **Scroll Craft, Add new scene** now opens the template gallery (it has a blank template). To get the old empty editor, use `post-new.php?post_type=scroll_craft_scene&sc_blank=1`.

## Known limits

- **No human usability test has been done.** Developer and automated walkthroughs are reported as such. The stable release is held until `docs/NOVICE-ACCEPTANCE-TEST.md` has been run with real people.
- Real Safari, real phones, and screen readers were not tested. The Studio was exercised in Chromium (Edge). The public pages were checked in Chromium, Firefox and WebKit builds as in 1.0.0.
- The Studio's preview shows the real animation but the page you publish into may clip scrolling (the existing overflow notice still applies).
- PRO Elements was not installed (provenance and security review pending owner approval).
