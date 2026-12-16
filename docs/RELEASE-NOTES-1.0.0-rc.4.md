# Scroll Craft 1.0.0-rc.4: release notes (release candidate 4)

**Status:** release candidate on the `development` branch. Not merged, not published, not submitted anywhere. Do not use it on a production site. Supersedes rc.3.

| Component | Version | Change |
|---|---|---|
| Scroll Craft (WordPress) | 1.0.0-rc.4 | working template previews, sample media, free placement of pieces (scene format 5), a working media dialog in the Studio |
| Scroll Craft AI | 0.5.0-rc.1 | unchanged; still **experimental** and independently versioned |
| Scroll Craft Engine | 1.1.0 | engine code unchanged. Only its metadata file `engine-manifest.json` now says the scene schema range is 1 to 5 (it was 1 to 4), because the plugin validator accepts version 5. |
| HTML Edition (Claude Code plugin) | 0.4.0 | unchanged |

Product aim: **easy to learn, powerful to use, professional results without professional experience.** rc.4 keeps the approved interface (gallery, preview, Scene Studio, Beginner and Advanced) and fixes three things the owner found.

## 1. Every template preview works, and shows something worth looking at

- The "This template cannot be previewed right now" message on *Image reveal* came from the template itself: its only picture was an empty placeholder, so there was nothing to draw. Other picture templates were black or text only. Every one of the 33 templates now previews in Chromium (desktop, tablet, mobile), Firefox and WebKit builds. Matrix: `docs/TEMPLATE-PREVIEW-MATRIX-1.0.0-rc.4.md`.
- Scroll-video previews were blocked because the sandboxed preview frame has no origin of its own; the clip is now handed to it as a blob.
- Gallery cards show **real rendered stills** of each template with its sample media, lazy-loaded, one aspect ratio, and no video is loaded while browsing.

## 2. Sample media that is original or free to redistribute

- 23 optimised pictures (WebP) and one short original video, kept inside the plugin (`assets/demo/`), with a manifest and a licence table: `docs/DEMO-ASSETS.md`. All pictures are CC0 / public-domain dedications with their sources recorded; the video is an original montage made from three of them.
- Previews use the samples without touching the Media Library. **Use this template** copies only the samples that template needs into the Media Library, each tagged as a Scroll Craft sample ("Scroll Craft sample: ..." is shown where the picture is used), so a person can tell a sample from their own picture and **Replace** it.
- Scenes keep working through save, export (media ids are removed and the scene says it still needs a picture), import and upgrade.
- Package size: rc.3 236,178 bytes; rc.4 about 2.38 MB (the samples). Details in the release readiness report.

## 3. Free placement (scene format 5)

- A new **Edit layout** mode in Advanced: click a piece to select it; drag it; pull the side handles to resize; turn it with the round handle; guides and snapping (hold Alt to switch snapping off); arrow keys move 1% (Shift 5%), Alt+Left/Right change width, `[` and `]` turn.
- A **Layout and position** section: across, down, width, turn, anchor point (3 by 3), opacity, text size, alignment, colour and stacking order, with a banner that says which screen size you are editing and **Reset this piece** / **Reset this screen size**.
- Tablet and mobile layouts are independent and start by following desktop. Beginner mode shows a nine-spot "Where on the screen" picker for free scenes.
- **The blank scene is now a free canvas** with a headline and text you can move or delete. Any template can be turned into a free layout ("Place pieces freely"); nothing is lost either way.
- One scroll-position control (the timeline playhead) replaces the two controls that showed different percentages.
- Undo and Redo cover placement; a drag is one undo step.
- Scene format **5** is new and only used by free scenes. Scenes of formats 1 to 4 open unchanged.

## 4. A genuine blocker found while walking through the first-time workflow (fixed)

In the Studio the **Choose from Media Library** and **Replace** buttons never appeared (the block editor's media control has no library on a plain admin page). People could not put their own picture into a scene from the Studio. Fixed and tested.

## What did not change

The animation engine (1.1.0) and its tests, the shortcode, the block, the Elementor widget, import and export, the AI add-on, the showcase.

## Upgrading

Upload the rc.4 ZIP over rc.3 (Plugins, Add New, Upload, Replace current with uploaded). Scenes, pages and settings are kept. Going back to rc.3: scenes of formats 1 to 4 open in rc.3; **scenes made with free placement (format 5) are not understood by rc.3 or earlier** and would need to be re-created. Details: `docs/UPGRADE-AND-ROLLBACK.md`.

## Known limits

- **No human usability test has been done.** The developer and automated walkthroughs (`tests/wp/rc4-workflows.mjs`) are reported as such. The stable release is held until `docs/NOVICE-ACCEPTANCE-TEST.md` has been run with real people, and the owner should run `docs/ADVANCED-ACCEPTANCE-TEST.md` for the designer workflow.
- **The Elementor Scroll Craft Section widget cannot hold a free layout.** A free scene is placed in Elementor with the Shortcode widget (the Use this scene dialog says so); the widget's "Load scene" refuses a free scene with guidance instead of dropping the placement.
- Free layout is percent-of-stage placement, not a full design tool: no grouping, no rotation of a whole group, no multi-select drag, no snapping to other pieces' edges beyond the guides, no custom fonts upload.
- A few templates (layered parallax; narrow text over busy pictures) are still plainer than the showcase sites.
- Brave, real Safari, real phones, real touch scrolling and screen readers were not tested.
- Full list: `docs/RELEASE-READINESS-1.0.0-rc.4.md`.
