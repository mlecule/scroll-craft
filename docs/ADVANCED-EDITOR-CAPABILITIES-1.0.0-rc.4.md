# Advanced editor capability matrix, Scroll Craft 1.0.0-rc.4

Written for the owner's finding that "the blank scene and the Advanced Studio give no obvious way to freely position elements". It records (1) what the editor could already do, found by audit before anything was built, (2) what rc.4 added, and (3) the 15-step capability list from the assignment with the automated evidence for each step. "Automated" means `tests/wp/studio-free-layout.mjs` (Chromium, real WordPress admin, shared lab) unless another test is named. **None of this is human usability validation**; `docs/ADVANCED-ACCEPTANCE-TEST.md` is the checklist for an experienced person.

## 1. Audit: what existed in rc.3 (reused, not rebuilt)

| Capability | rc.3 state |
| --- | --- |
| Free placement | Only **picture** pieces in the "Layered parallax" layout had x, y, width (percent of the stage). Text, buttons and numbers flowed in one centred copy block. |
| Rotation, anchor, opacity, stacking | None per piece (picture `rotateTo` and `depth` are animation settings, not placement). Order in the list was the animation order. |
| Per-device layout | Only scroll length (`spans`), text height and side (`vposTablet`, `alignMobile` ...) for the whole scene, and `design.sizeTablet/Mobile`. Nothing per piece. |
| Typography | Scene-wide heading and body font, weight, size (per device), line height, letter spacing, case (Inspector, "Typography"); per-piece relative text size and alignment (version 4). |
| Colour | Scene palette (background, text, accent). |
| Timing | Visual timeline with per-piece bars, playhead, number boxes and arrow keys. |
| Undo and redo, autosave | Studio history (changes within 700 ms merge into one step), draft autosave, Ctrl+Z / Ctrl+Y / Ctrl+S. |
| Preview | Real engine in a sandboxed iframe, device sizes, scroll position slider **in the Studio and a second, separate playhead in the timeline** (the two did not share state: the mismatch in the owner's screenshot). |
| Beginner and Advanced | Same scene model, a preference remembered per person. |
| Delete / add / duplicate / hide | Present. Deleting the **last** piece is blocked (a scene must have at least one). |

## 2. What rc.4 added (and what it deliberately did not)

- **Scene format version 5, `layout: "free"`** (`Scene::validate`, `validate.mjs`, schema, fixtures, all in parity). Per piece: `x`, `y`, `w` (percent of the stage), `rot` (-180 to 180), `anchor` (one of nine points), `opacity` (0.05 to 1), `color`, and `tablet` / `mobile` objects that override `x`, `y`, `w`, `rot`, `textSize`, `anchor`. Everything is validated, bounded and written as numbers or a six-digit hex colour into CSS custom properties; no free CSS reaches the page. Older scenes validate and render exactly as before (tested). The editor saves the lowest version that can express a scene, so only free scenes are version 5.
- **Studio free stage** (`assets/studio.js`): the scene drawn by the real engine at the true width of the chosen device (1280, 820 or 390 px, scaled to fit), with an overlay of selectable boxes. *Edit layout* shows every piece finished and still; *Preview animation* is the real animation.
- **Layout and position** panel (Advanced, top of the right panel): across, down, width, turn, 3x3 anchor, opacity, text size, text alignment, text colour, stacking order (to front, forward, backward, to back), reset, and per-device scope banners.
- **One scroll-position control** in Advanced: the timeline playhead drives the preview and the readout (the duplicate slider is gone from Advanced; Beginner keeps its single slider).
- **Blank scene** is now a free canvas (version 5); the template ships a headline and a text line, both movable and deletable. Any other scene gets **Place pieces freely** (a one-step conversion, undoable).
- **Beginner**: a "Where on the screen" choice (nine places) for each piece of a free scene; nothing placed in Advanced is discarded when switching.
- Not added: new animation effects, a second scene format, pixel units, multi-select, grouping, a grid, per-piece font families, per-piece padding or background, snapping to a grid, a change to the animation engine (`engine 1.1.0` is byte-identical).

## 3. The 15-step capability list

| # | Capability | Result | Evidence |
| --- | --- | --- | --- |
| 1 | Start from the blank scene and see it is a free canvas | Pass | "blank scene opens in Advanced with the free stage ..." and the boxes check |
| 2 | Select a piece by clicking it in the preview; list, panel and timeline follow | Pass | "selecting a box in the preview selects the layer ..." |
| 3 | Drag to move, with snapping to edges, centre and other pieces, guide lines, Alt to turn snapping off | Pass (guides seen in screenshots; snapping covered by the drag check) | "dragging a piece changes X and Y" |
| 4 | Resize with side handles | Pass | "dragging the side handle changes Width" |
| 5 | Rotate with a handle (Shift snaps to 15 degrees) | Pass | "dragging the round handle turns the piece" |
| 6 | Exact numbers: across, down, width, turn, anchor, opacity | Pass | panel fields exercised by the tests; anchor and opacity by the PHP render tests |
| 7 | Text size, alignment, colour per piece; typography (font, weight, line height, letter spacing) for the scene | Partly: per-piece size, alignment, colour, opacity; font family, weight, line height, letter spacing are scene-wide (existing Typography panel) | PHP tests; known limitation |
| 8 | Picture and button controls | Pass: picture (replace, alt text, decorative, opacity, rotation, size, position); button (words, link, colour, position) | `test-free-layout.php`, `studio-flow.mjs` |
| 9 | Stacking order | Pass | panel buttons; list order is the stacking order |
| 10 | Independent desktop, tablet and mobile layouts with clear scope and reset | Pass | "mobile: scope banner ...", "desktop keeps its own X ...", "Reset this piece ..."; front-end checks on the seeded scene at 390 px |
| 11 | Keyboard alternatives with visible focus and labels | Pass | arrow, Shift, Alt+arrow, [ ] checks; focus ring seen in screenshots; axe check on the selected state |
| 12 | Undo / redo of every layout change, no history flood while dragging | Pass | "Undo reverts ...", "Redo reapplies ..." |
| 13 | Autosave and recovery; Beginner and Advanced keep placements | Pass | "saved scene is version 5 ...", "switching to Beginner and back keeps every placement" |
| 14 | Remove the starter pieces and build a different scene; templates are fully editable in Advanced | Pass (a scene always keeps one piece: add first, then delete) | "a starter piece can be deleted ..."; conversion of ready-made layouts by **Place pieces freely** |
| 15 | Publish, use in Elementor (shortcode), see it on the front end at desktop and phone, export and import | Pass for the shortcode route; the Elementor widget itself does not carry free layout and refuses with guidance | `rc4-screens.mjs`, `seed-rc4-acceptance.php`, `test-free-layout.php`, Workflow B in the readiness report |

## 4. Timeline versus preview position (the owner's screenshot)

The Studio's scroll slider and the timeline's playhead were two independent controls: the timeline was never told the Studio's position (the `Timeline` component accepted no `position` input), so they could show different percentages. That **was** a deficiency. Fix: `Timeline` now follows `position`; in Advanced the Studio shows a read-out and the playhead is the only slider; Beginner (no timeline) keeps its one slider. Moving the playhead while editing a layout switches to the animation preview. Test: "one scroll-position control ...".

## 5. Known limitations

- Free placement is in percent of the stage, not pixels; rotation turns about the anchor.
- No multi-select, grouping, rulers or grid.
- Fonts are scene-wide (heading and body), not per piece.
- The Elementor *widget* controls cannot hold free placement; use the shortcode in Elementor's Shortcode widget (the Use this scene panel says so).
- In Edit layout mode the pieces are shown finished and still; pieces are not shown mid-animation while dragging (use Preview animation to check timing).
