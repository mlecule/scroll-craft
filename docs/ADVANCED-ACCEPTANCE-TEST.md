# Advanced-user acceptance test (for the owner, or an experienced designer)

**Status: not yet done. Prepared for rc.4. Nothing in the automated reports replaces it.** The novice test (`NOVICE-ACCEPTANCE-TEST.md`) asks whether a first-time person can find the way. This one asks the opposite question: *does an experienced designer lose anything?* The product promise is "easy to learn, powerful to use"; the second half is only proved by someone who knows what they want to build.

## Setup (5 minutes)

1. A throwaway copy of the site (the shared Plugin Lab). Install the rc.4 ZIP (checksums in `docs/RELEASE-READINESS-1.0.0-rc.4.md`).
2. Elementor (free) active. Sample pictures of your own in the Media Library (any three).
3. A desktop browser (Chromium family, Firefox or Safari) and a phone or the browser's device mode.

## The task: build and ship one scene from the blank canvas

Do these in order and note, for each, **done**, **done with difficulty** (say why) or **could not** (say what was missing). Do not read the documentation first; open the Help (?) button only when you would in real life.

| # | Task | What "done" looks like |
|---|---|---|
| 1 | Start from **Blank scene** (Templates, Blank, Use this template). Switch to **Advanced**. | The Studio opens with a layer list on the left, a preview in the middle, **Layout and position** on the right and a timeline under it. |
| 2 | Select the starter headline **by clicking it in the preview**. | A box with side handles and a round turn handle appears; the layer list, the right panel and the timeline all show the same piece selected. |
| 3 | **Drag** it to the upper left, **resize** it with the side handle, **turn** it a few degrees with the round handle. Hold Alt while dragging to turn snapping off. | It follows the pointer, snaps to edges, the centre and other pieces (pink guide lines), and the numbers on the right match. |
| 4 | **Delete the starter pieces you do not want.** Add a picture, a button and a number. | Every starter piece can be deleted (the scene always keeps at least one piece, so add the new one first). |
| 5 | Give the number a different **colour**, the heading a different **size** and **text alignment**, and set an **anchor** (for example bottom right). Change the **opacity** of the picture. | Each change is visible at once and stored with the piece. |
| 6 | Use **Stacking order** to put the picture behind the headline. | The headline is in front. |
| 7 | Switch the preview to **Tablet**, then **Mobile**. Move and resize pieces. Change the headline's **anchor to top centre** on mobile only. | The yellow banner says you are editing that layout only; the desktop layout is unchanged when you go back; **Reset this piece** and **Reset the whole Mobile layout** put it back to following the desktop. |
| 8 | Choose **Preview animation**, scrub with the playhead in the timeline and press Play. Change when each piece appears by dragging its bar. | There is **one** position control (the timeline playhead) and its percentage matches the preview. Pieces animate as scheduled. |
| 9 | **Undo** and **Redo** the whole session with Ctrl+Z / Ctrl+Y (Cmd on a Mac). | One drag is one or two history steps, not dozens. |
| 10 | **Use the keyboard only**: Tab to a piece in the preview, arrow keys (Shift = 5%), Alt+left/right arrow to resize, [ and ] to turn. | Same result as the mouse; a clear focus ring is visible. |
| 11 | Close the tab mid-edit, reopen the Studio from **My scenes**. | Your work is there (drafts save themselves). Press **Beginner** and back: nothing placed is lost, Beginner says where each piece sits. |
| 12 | **Publish**, then use the shortcode in an **Elementor Shortcode widget** on a page (the Use this scene panel shows the steps). View the live page on desktop and on a phone. | The page matches what you saw in the Studio at both sizes. |
| 13 | **Export** the scene (Import and export), then **import** it again. | An identical copy appears; it asks for its pictures through the usual replace step. |
| 14 | Open one of the **templates** (for example Hero banner), switch to Advanced, press **Place pieces freely** on a piece, and rearrange it. | The ready-made layout converts to free placement, Undo returns to the original layout, and nothing is locked. |
| 15 | Anything you wanted to do and could not. | Write it down: this list is the gap analysis for the next version. |

## Record

| Date | Person (role, tools they normally use) | Tasks done / with difficulty / could not | What was slower or harder than in their usual tool | What was missing | Would they use it for client work? | Decision |
|---|---|---|---|---|---|---|
| | | | | | | |

## Known limits to expect (not failures)

- The Scroll Craft Section **widget in Elementor** cannot hold free placement (its controls have no place for it); use the shortcode.
- Free placement is percentages of the screen, not pixels, and rotation uses the anchor point. There is no multi-select, grouping, snapping to a grid or pixel rulers yet.
- Fonts are chosen by name (scene-level heading and body fonts); there is no per-piece font family. Per-piece colour, size, alignment and opacity are supported.
