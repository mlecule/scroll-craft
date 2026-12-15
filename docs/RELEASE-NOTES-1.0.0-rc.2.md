# Scroll Craft 1.0.0-rc.2: release notes (release candidate 2)

**Status:** release candidate on the `development` branch. Not merged, not published, not submitted anywhere. Do not use it on a production site. Versioning rules: `docs/VERSIONING.md`. Supersedes `docs/RELEASE-NOTES-1.0.0-rc.1.md`.

| Component | Version | Change from rc.1 |
|---|---|---|
| Scroll Craft (WordPress) | 1.0.0-rc.2 | scene format 4, new layout and typography controls, Elementor still view and preview button, video guidance |
| Scroll Craft AI | 0.5.0-rc.1 | unchanged (no code change; package byte-identical to rc.1) |
| Scroll Craft Engine | 1.1.0-rc.2 | one CSS rule: centred text at 860 px and narrower |
| HTML Edition (Claude Code plugin) | 0.4.0-rc.2 | carries the engine fix |

rc.2 exists because the Plugin Lab showcase (six concept sites, 53 sections, `showcase/`) found eleven things worth fixing before 1.0.0 (`showcase/docs/FINDINGS.md`, IDs SC-S1 to SC-S11). All eleven are addressed; the per-finding status and evidence are in `docs/RELEASE-READINESS-1.0.0-rc.2.md`.

## What is new

- **Fix (SC-S1):** "Centre" text no longer sits half off the screen on tablets and phones. It was a missing `translate` reset in the engine's narrow-screen rule. Desktop is byte-for-byte unchanged. A regression test measures the real text rectangles (not just page overflow) for left, centre and right text at 320 to 1440 px, and proves it would have caught the bug.
- **Text position:** top, middle or bottom, and left, centre or right, **per device** (Elementor responsive controls; block editor panel).
- **Text width and size:** a width control, a whole-section text scale, and per-piece size and alignment (behind an "advanced" switch in Elementor so the default panel stays simple).
- **Statistics:** stack, row or grid (1 to 4 columns, wraps on small screens), with a prefix such as "$" or "~" as well as the suffix.
- **Split share, picture shape and height:** the picture's share of a split screen, a shape (1:1, 4:3, 3:2, 16:9, 21:9, 3:4, 2:3) and a height for Split, Gallery, Horizontal, Reveal and Product pictures.
- **Parallax:** per-picture position and width, kept inside the stage.
- **Product layout:** landscape, portrait and square pictures no longer collide with the feature text, including on phones.
- **Sequence:** several pieces can share one step (a heading and its paragraph) and keep their own timing and movement.
- **Typography:** font name, weight, size per device (rem or vw), line height, letter spacing and case, per heading and body. Font names only: fonts are never downloaded.
- **Elementor editor:** the canvas shows a still view that matches the live layout (position, picture, overlay, typography), and a visible **Preview the animation** button turns the real animation on and off, remembered in your browser; Esc stops it. Pinned animations never trap scrolling while editing. The layer list shows a summary (kind, text, grouping, timing range).
- **Portable scenes (scene format 4):** exports keep typography, layout, positions, colours, overlay and timing; a scene that wanted a picture or video the exporting site did not have is saved as its colour **with a marker**, so importing asks you to choose the media instead of silently dropping the intent; import lists the font names used. Details and what cannot be exported: `docs/SCENE-EXCHANGE.md`.
- **Video:** guidance beside the video field; `docs/VIDEO-GUIDE.md` with measured results (a keyframe every 8 frames seeks 7.7 times faster than a normal encode at +7 % file size) and a local one-command optimiser (`tools/optimise-scroll-video.sh`; no service, no upload).
- **Showcase:** the six concepts use the centred positions they were designed with and the new controls; before and after captures are in `showcase/screenshots/`.

Everything new is optional. A section that uses none of it renders exactly as in rc.1, and a scene is saved as the lowest format version that can express it, so older plugin versions still open scenes that do not use the new features.

## Known limitations (rc.2)

- A different video or picture for phones is **evaluated and not built** (needs another scene version; one well-encoded file is enough: `docs/VIDEO-GUIDE.md`).
- Elementor global typography and breakpoint-specific text widths in % or vw cannot be exported exactly (noted on export; `docs/SCENE-EXCHANGE.md`).
- Everything listed under "Not tested" in `docs/RELEASE-READINESS-1.0.0-rc.2.md` (real Safari and iOS, physical devices, screen readers, live AI provider, PRO Elements).
- The Gutenberg block editor was run end to end in a real editor (18 checks, including setting and clearing the new text height and seeing the scene change format and roll back). Only that one new control was driven there; the other new panels (typography, statistics, split, per-piece options) are covered by the validator, renderer and browser suites, not by a screen-by-screen editor pass.
