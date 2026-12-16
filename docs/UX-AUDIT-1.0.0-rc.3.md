# User experience audit and plan, Scroll Craft 1.0.0-rc.3

Date 2026-12-15. Written **before** any rc.3 implementation, as the assignment requires. This is a developer review of the shipped 1.0.0 candidate by someone who knows the product, supported by screenshots of the real screens in the shared Plugin Lab (`docs/ux/before/`). It is **not** novice usability testing; that is still owed (`docs/NOVICE-ACCEPTANCE-TEST.md`, written in this phase).

Method: opened every screen a new administrator reaches from the **Scroll Craft** menu on a Plugin Lab site with Elementor, then followed the path "I installed this, make me an animation" without reading documentation. I looked at what is on screen, not at what the code can do.

## 1. What a first-time user sees today

Menu: **Scroll Craft → All scenes, Add new scene, Start here, Library.** Four items, in an order that puts the explanation third and the templates last.

| Screen (`docs/ux/before/`) | What is there | What a newcomer experiences |
|---|---|---|
| `addnew.png` ("Add new scene") | The WordPress block editor in a full-height dark canvas. The title field ("Add title") is **dark grey text on the black canvas and nearly invisible**. A placeholder headline "Your headline here" with a yellow outline, a tiny black caption, "Edit text" and "Live preview" buttons, a position slider. The sidebar has tabs "Scene" and "Block" and shows **Status: Draft, Date: Immediately** (post settings that mean nothing here). | No starting point. No templates. No mention of what a "scene" is. The things that make an animation (timeline, background, colours, layers) are not visible: they are behind the **Block** tab or the link "Open block settings". The main button says **Publish**, which for a scene that is not a web page does not say what will happen. |
| `library.png` ("Library") | Cards with abstract wireframe thumbnails (bars on a dark rectangle), a title, one sentence, "3 text pieces", **Use this preset** and **Duplicate**. | This is the real starting point, but it is the **last** menu item, has no categories or search, shows no real preview, and "Use this preset" then drops you into the block editor described above. "Duplicate" next to "Use" is ambiguous (duplicate what?). |
| `start.png` ("Start here") | A paragraph, "Your first section in four steps" (open a page, add the block, pick a preset, open the timeline…), a "Create a demo page (draft)" button, then a **self-check table** and a list of caveats. | Explains a different route (editing a *page*) from the one the menu leads to (scenes). Reads as developer documentation (CSS loading, overflow, caching). Nothing links to the first action. |
| `menu.png` ("All scenes") | A standard WordPress list: titles like "T — Draft", "Untitled scene — Draft", a Shortcode column, no preview, bulk actions, search. | A user cannot tell scenes apart (no picture), cannot tell what "Draft" costs them, and the shortcode is the only hint about how to *use* a scene. |

## 2. Findings

Severity: **B** blocks the core novice task (create an animation and put it on a page), **H** likely to make a novice give up or make a mistake, **M** friction.

| # | Sev | Finding | Evidence |
|---|---|---|---|
| U1 | **B** | **No obvious start.** The user's own words: it is "difficult to understand where to start or how to create an animation". "Add new scene" opens an empty editor instead of asking what to make. Templates live behind a separate menu item. | `addnew.png`, `library.png` |
| U2 | **B** | **Nothing happens on first activation.** No redirect, no admin notice, no onboarding; the user must discover the menu. | code: no activation hook |
| U3 | **B** | **The editor is a Gutenberg post editor wearing a costume.** Post-level controls (Status, Date, Publish) are first; scene controls are one tab away; the animation timeline is a small panel in the sidebar rather than the main work area. | `addnew.png` |
| U4 | **B** | **The scene title is unreadable** (dark on black) so users do not know they can or must name the scene. | `addnew.png` |
| U5 | H | No visual template library: thumbnails are wireframes, there are no categories, no "preview before you pick", no search. | `library.png` |
| U6 | H | Vocabulary a newcomer does not own: scene, section, layer, preset, span, scrubbed, poster, overlay, scroll length. | all screens, block panel labels |
| U7 | H | No simple/advanced split. Everything (layers, per-device offsets, typography, spans) is one long sidebar. Beginners see keyframe-level detail; experts must scroll through basics. | `blocks/section/index.js` panels |
| U8 | H | **No "what now?"** after saving. Nothing tells the user that a scene must be *published*, how to insert it in Elementor, as a block, or with a shortcode. | no such UI |
| U9 | H | Save state is WordPress's, not the product's: "Save draft" / "Publish" with no plain "All changes saved". | `addnew.png` |
| U10 | M | Scene list has no preview picture, unhelpful names, and no per-row "Use it" help. | `menu.png` |
| U11 | M | Start-here page mixes onboarding with a diagnostics table; the diagnostics are useful but should not be the first thing seen. | `start.png` |
| U12 | M | Elementor and block-editor integration exist and were tested, but the *scene* path to them (the shortcode) is the only discoverable bridge; the Elementor widget's own template picker is not mentioned anywhere outside the editor. | `docs/USER-GUIDE.md` |
| U13 | M | Help is a Markdown file in the repository, not in the product. | — |

What is good and stays: the real-engine live preview, the timeline with keyboard and number-box editing, 21 presets with an honest "You will add: a large landscape photo" note, strict validation with plain messages, scene import/export, undo/redo through the editor store, accessible controls (axe, keyboard and forced-colour tests), and the design of the showcase.

## 3. Plan (what rc.3 changes, and what it deliberately does not)

Constraints from the assignment, kept: engine, scene format v4, showcase, security, performance, accessibility, compatibility, the video fallback fix and the HTML licence file are **unchanged**. One scene model: a scene is still a `scroll_craft_scene` post whose content is one `scroll-craft/section` block, so every existing scene, the shortcode, the Elementor widget, the Gutenberg block, import/export and the HTML export keep working with no migration.

| # | Change | Resolves |
|---|---|---|
| P1 | **Welcome screen** becomes the first item and the landing page of the plugin (`Scroll Craft → Start here`), with four large choices: **Create your first animation**, **Explore templates**, **My scenes**, **Learn Scroll Craft**. One-time, dismissible activation notice and a first-visit redirect that never fires for experienced users (only when the plugin has no scenes and the notice was not dismissed; never during bulk activation or for non-admins). The page can always be reopened. | U1, U2, U11 |
| P2 | **Template gallery** ("Create a scene"): category tabs (Hero banners, Scroll video, Parallax pictures, Animated type, Product showcases, Galleries, Statistics, Storytelling, Blank), search, large preview cards using the **real engine rendering** of the template at a still position (generated through the existing preview REST route) and a **Preview** modal with an animated play-through and desktop/tablet/mobile toggle. Picking a template asks for a name and opens the studio. "Add new scene" opens this gallery, not an empty editor. | U1, U5 |
| P3 | **Template content** converted from the built-in presets and the showcase sections that are reusable, with **only assets that are redistributable** (colour backgrounds, text, and placeholders the user replaces); no showcase photograph or video is bundled in the plugin (the showcase photographs stay in the showcase; rights in `docs/LEGAL-REVIEW.md`). | U5, legal |
| P4 | **Scene Studio**: a dedicated full-screen workspace (`Scroll Craft → Studio`, opened from the gallery, the scene list and "Edit"): name and **All changes saved** status, undo/redo, device switch, large live preview, scroll-position scrubber and play, layer list, context-sensitive properties, full-width timeline, help drawer, **Publish** and **Use this scene** panel. Built from the existing editor components (timeline, layer editor, media picker, preview frame) exposed by the block script, so there is no second editor logic and no second format. | U3, U4, U9 |
| P5 | **Beginner and Advanced** modes over the same scene: Beginner shows content (headline, text, buttons, pictures), background, colours, text position, animation style and speed, with the timeline hidden and sequencing automatic; Advanced adds layer-level timing, the full timeline, per-device overrides and typography. Switching never changes data; the choice is remembered per user. | U7 |
| P6 | **Use this scene** panel after saving: copy the shortcode (button + confirmation), "In Elementor: add the Scroll Craft Section widget and choose this scene", "In the block editor: add the Scroll Craft Section block and choose this scene", export JSON/HTML. Plain statement that visitors see a scene only when it is **Published**, with a one-click publish. | U8, U12 |
| P7 | Scene list: preview thumbnails, status words ("Live on your site" / "Draft: visitors can't see it"), **Edit in Studio**, **Copy shortcode**. | U10 |
| P8 | In-product **help**: a Learn page and a help drawer in the studio (plain-language glossary, 6 short lessons, keyboard shortcuts), and plain labels throughout (headline, background, "how far the visitor scrolls"). | U6, U13 |
| P9 | Readable contrast for every new surface, visible focus, labelled controls, responsive admin (works at 782 px and below), `prefers-reduced-motion` honoured in the gallery and studio previews, no autoplay that cannot be stopped. | accessibility |

Not in scope: engine changes, new scene features, a new scene format, AI features, new paid services, changes to the showcase pages or to Elementor widget behaviour.

## 4. How success will be judged

* **Automated** (labelled as such): Playwright flows on a clean install in the shared lab and CI (welcome → template → studio → edit → save → publish → shortcode/Elementor/block insert), axe, keyboard-only run, responsive screenshots, the existing regression suites.
* **Developer walkthrough** (labelled as such): timed and step-counted by me against the proposed targets (30 s, 2 min, 5 min, 1 min, 10 min); the numbers are *my* times, and a developer who built the product is not a novice, so they are a floor, not evidence.
* **Human acceptance: not done.** `docs/NOVICE-ACCEPTANCE-TEST.md` is the script for the owner to run with someone who has never seen the plugin. The requirement is not waived.
