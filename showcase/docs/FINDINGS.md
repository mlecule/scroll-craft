# Scroll Craft 1.0.0-rc.1: showcase evaluation

Evaluated 2026-12-14 in the shared WordPress Plugin Lab (WordPress 7.2, PHP 8.3.17, Hello Elementor 3.5.2, Elementor Free 4.4.3) by building ten pages and 53 Scroll Craft sections **only with the plugin's native controls** (no custom JavaScript, GSAP, Slider Revolution or other library; no plugin code was modified). Browser: Microsoft Edge (Chromium) driven by Playwright. Not tested: Firefox, Safari, real touch devices, screen readers, Elementor Pro / PRO Elements.

Evidence: `showcase/screenshots/`, URLs: [`DEMO-URLS.md`](DEMO-URLS.md), how it was built: [`../README.md`](../README.md).

## Summary

| Area | Verdict |
|---|---|
| Animation quality and smoothness | **Strong.** Scrubbed motion is steady on desktop; word-by-word headlines, wipes, iris reveals, counting statistics, parallax depth and scroll-controlled video all look professional. |
| Visual timeline usability | **Good.** Draggable bars, a playhead and a live preview make timing easy to understand. |
| Ease of configuration | **Good for the basics, laborious for polish** (many controls per layer; typography and text width are Elementor settings outside the scene). |
| Responsive behaviour | **Good with one significant defect (D1).** No horizontal overflow on any page at 820 and 390 px, but the *Centre* text position is broken at 860 px and below. |
| Media handling | **Good, with an encoding requirement for video** (see Video below). |
| Editor preview accuracy | **Weak by default.** The static preview differs strongly from the front end until *Play the animation in this editor* is switched on. |
| Layout flexibility | **Moderate.** Eleven layouts cover common commercial patterns; the text position is limited to the bottom edge and some layouts are rigid (D2 to D6). |
| Beginner reproducibility | **Yes for single sections, no for whole pages without guidance.** A beginner can reproduce any one demo from the settings tables; the surrounding page design needs ordinary Elementor skill. |

## Measured results

| Check | Result |
|---|---|
| Pages and viewports | 10 pages x desktop 1440, tablet 820, mobile 390 |
| Console errors, page errors, failed requests | **0** in every run |
| Horizontal overflow | **0** at every viewport |
| Regression front-end matrix (`tests/wp/widget-matrix.mjs`, Hello Elementor) | **41 of 41** passed |
| Elementor editor lifecycle (`editor-lifecycle.mjs`, on throwaway copies of fixture pages, never the fixtures) | **27 of 27 on theme `ipsum`; 24 of 27 on Hello Elementor with the showcase configuration.** The 3 failures are the drag-onto-page step and the two steps that depend on it (duplicate and delete counts). Not yet attributed: could be the test's drop-target aiming against the Hello header and showcase kit, or an editor issue. Open item for the plugin team; the front end is unaffected |
| Library security suite (`test-library-security.php`) | **65 of 65** passed |
| Elementor editor | Opened the Aurelio page (8 widgets) in about 2.3 s with 0 console errors |
| Video scrub test (Chromium, 120 back-and-forth seeks) | all-keyframe clip: **mean 2.9 ms**, p95 3.4 ms per seek; normally encoded clip: **mean 30.9 ms**, p95 54.2 ms (about ten times slower), the files being 4.4 MB and 2.3 MB |

## What works well

- **Native controls are enough for convincing pages.** Six full concept pages with 7 to 9 independent sections each were built with settings alone: heroes, pinned storytelling (nine beats on one screen), a four-stage sequence with a different entrance and easing per stage, iris and wipe reveals, parallax, horizontal galleries, counting statistics, split screens, giant type and call-to-action scenes.
- **Many animations per page are independent** and do not interfere; page height is large but predictable (each section declares how many screens it lasts).
- **Per-layer timing** (appear and disappear as a percentage of the scroll) plus entrance style, direction, depth, scale, rotation and easing give real choreography without code.
- **Scene exchange** works as designed: 53 scenes validated and exported by the plugin's own exporter; media is listed by role and file name, never by ID.
- **Accessibility and performance:** the stage pins with plain sticky positioning and the pages loaded without errors; reduced-motion and no-JavaScript behaviour are covered by the plugin's own regression suite (41/41).

## Defects

Each has evidence in `showcase/screenshots/`. The plugin was not modified; these are for the plugin backlog.

### D1 (high): "Centre" text position is shifted off-screen at 860 px and below

On tablet and mobile, any layer group set to text position **Centre** renders half a block-width too far to the left; headlines and button labels are clipped at the screen edge (at 390 px the copy block was measured at x = -148 with a width of 335 px).

Cause (read from `assets/engine/scrollcraft.scoped.css`): `.sc-copy--center` centres with `left:50%; translate:-50% -50%`. The `@media (max-width: 860px)` rule `.sc-copy { inset-inline: var(--sc-gutter); max-width: none }` replaces the horizontal anchor with both edges but does not reset `translate`, so the block is pulled left by half its width.

Evidence: `screenshots/defects/D1-centre-position-*.jpg` (built with `SC_SHOWCASE_CENTER=1`).

Showcase mitigation (native setting only): the showcase uses text position **Left** for heroes and calls to action, which renders correctly at every width. Desktop pages that would look better centred therefore stay left-aligned.

### D2 (medium): text position is only left, centre or right, always at the bottom edge

There is no vertical control. Stage, typographic and statistic scenes therefore keep their copy at the bottom with a large empty area above; statistics can only stack vertically at that position, never sit in a row. Designers wanting a centred headline in the middle of the screen have no native way to do it.

### D3 (medium): split and gallery layouts have fixed picture proportions

In the split layout the picture takes roughly a third of the screen and its size cannot be changed. Gallery pictures are modest in size with empty bands above and below; there is no control for picture height or aspect ratio.

### D4 (medium): parallax places pictures by fixed slots

Picture positions and sizes follow a five-slot pattern by picture index. The headline can overlap a picture, and at partial progress there are large empty areas. Layers cannot be placed freely.

### D5 (medium): product layout collides with landscape pictures

Feature text columns overlap a landscape picture (about 66svh high), worse when the picture is scaled. Also seen at 390 px on the Halden page (feature text over the headphone picture). The showcase uses a sequence instead of the product layout in the automotive page; the Halden page uses product with portrait-friendly settings.

### D6 (medium): sequence layout allows one piece per step

Layers in a sequence stack absolutely, so a heading plus a paragraph at the same step overlap. Each step must be one piece, and a step with a paragraph must be built with the paragraph as a separate later step.

### D7 (medium): exports are not a full design transfer

Scene files carry layout, layers and timing, but **not** Elementor typography (sizes, families) or text width, and a background type of image or video comes back as "colour" until the media is chosen again. A beginner importing a scene gets the animation but must restyle the type.

### D8 (medium): the static editor preview is not what visitors see

Without *Play the animation in this editor* the preview shows an unpinned layout: the hero headline sits on one very large line and is clipped, layers are not animated. With the toggle on, the preview matches the front end. The toggle is off by default, so a first-time user sees something that looks broken. (Related improvement: remember the choice per user.)

### D9 (low to medium): typography overrides replace the layout's responsive sizes

Setting a heading size in the typography group overrides the layout's built-in `clamp()` at every breakpoint. For a designer-controlled look the size must be set in `vw` and stepped by hand for tablet and mobile (the showcase does this with xl, lg, md and sm presets). There is no "scale relative to the layout" option.

### D10 (low): usability observations

- Per-layer controls are numerous (type, text, name, heading level, effect, direction, depth, scale, rotation, fade, ease, timing, link, hidden); the timeline makes timing easy but the other fields have no summary view.
- Stat layers accept a number and suffix but no prefix (currency symbols must go in the text).
- There is no vertical-position, per-layer alignment, per-layer size or free-placement control (see D2 to D4); layered compositions are limited to what the layout allows.

## Media handling

- **Photos:** import from the Media Library; pictures are rendered through `wp_get_attachment_image` (responsive `srcset`). 1920 px photographs at about 160 KB each kept pages light. Alt text is a per-layer field (set for all 60 photos).
- **Video:** scroll-controlled video is the most impressive and the most demanding feature. A normally encoded H.264 file seeks slowly because every seek must decode from the previous keyframe (mean 30.9 ms, p95 54 ms in the test above). Re-encoding with **every frame a keyframe** (`-g 1`, 960x540, 15 fps, about 10 s, about 5 MB) seeks in under 4 ms and scrubs smoothly in both directions. The three showcase videos were made this way (`tools/make-videos.sh`). The plugin's User Guide and Troubleshooting page already say to use dense keyframes (`-g 8`), but the editor's video field only says "Short MP4 or WebM clips work best", and the plugin neither re-encodes nor checks the file. **Recommendation:** put the keyframe advice next to the field. A beginner uploading a phone video will see choppy scrubbing and not know why. (`-g 1` is the extreme case measured here; the documented `-g 8` was not measured.)
- **Posters:** a poster image is shown before the video loads; always set one.

## Editor, tested in the real Elementor editor

- The panel is clearly organised: *Your content* (the pieces), *Layout*, *Timeline* (draggable bars), *Presets, reuse and export*, *Scrolling*, *Background*, *Style*.
- Dragging bars changes the appear and disappear values; keyboard and button alternatives exist.
- Preview accuracy: see D8.

## Could a beginner reproduce the demos?

For one section: yes. Pick a layout, add pieces, drag their bars, choose a background, set a scroll length. `showcase/scenes/` holds all 53 sections as importable files and `showcase/seed/pages-*.php` lists every setting. What a beginner cannot get from the plugin is the *page design around it* (brand statements, card grids, colour and type systems): that is ordinary Elementor work. Expect about 20 to 40 minutes per polished section the first time, then 5 to 10 minutes.

## Where native settings fell short (documented, not worked around)

1. Vertically centred text, and a row of statistics (D2).
2. Larger split-screen pictures and gallery pictures (D3).
3. Free placement of layered images (D4).
4. A headline and paragraph together at one sequence step (D6).
5. Centred copy on tablet and mobile (D1: worked around only by choosing Left).

## Recommendations (priority order)

1. Fix D1: reset `translate` at the mobile breakpoint (or use `left:50%` there). One-line CSS, high visible impact.
2. Turn on the editor animation preview by default, or make the static preview match the front end (D8).
3. Add a vertical position for text (D2) and a picture size control for split and gallery (D3).
4. Show the video keyframe guidance in the editor next to the video field (it is only in the docs now).
5. Include typography and text width in scene files (D7), or say plainly in the import dialog that styling is not included.
