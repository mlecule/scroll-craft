# Accessibility findings (Scroll Craft 0.4.0, closeout for 1.0.0-rc.1 below)

Target: WCAG 2.2 level AA for what Scroll Craft itself outputs and for its editing controls.

**This document does not claim WCAG conformance.** Automated tests find only part of the problems that exist, and
most of the success criteria that matter for animated, scroll-driven content (meaningful sequence, consistent
behaviour, understandable labels, how it feels with a screen reader) need a person. Section 2 lists what was done by
machine, section 3 what a person still has to do, and section 4 what the tests found and what was changed.

## 1. How a section is built to be accessible

| Concern | Behaviour |
|---|---|
| Real content | Every word and every number is real HTML text in the page source (`tests/wp-seo.test.mjs`). With JavaScript off, blocked, or failed, the section is ordinary content in normal flow: nothing is clipped, hidden or pinned. |
| Reduced motion | `prefers-reduced-motion` is read **live**. When it changes during a session the engine reacts without a reload (`tests/a11y.test.mjs`). Reduced motion removes movement, scaling and smoothing. Timing still decides *when* a piece shows. Scroll-controlled video is never fetched. |
| Pause / resume | Optional "Pause animations" button (scene setting `motionControl`). It is a real `<button>` with `aria-pressed`, reachable with Tab, toggled with Enter and Space. The choice is remembered for the session. |
| Alternatives to dragging | The timeline in both editors can be operated by keyboard: arrow keys on a selected handle, number boxes for start and end, move-up/move-down buttons, and a "Preview position" slider. Nothing requires a pointer gesture (WCAG 2.5.7). |
| Pictures | A visible picture layer needs a description (alt text) or must be marked decorative; the validator refuses a scene that has neither. A picture that is not finished stays a hidden placeholder. |
| Headings | Heading level is chosen by the author (default H2). A section never outputs an H1. The tests check heading order inside every layout. |
| Scroll traps | The engine registers no wheel or touch listener that can cancel scrolling. Keyboard paging moves through and past a pinned section. |
| Focus | Buttons and the pause control get a 3 px accent outline, with an extra contrast ring (`:focus-visible`). Focused controls are not covered by the pinned stage. |
| Forced colours | Under `forced-colors: active` the pause button, picture frames and numbers use system colours, the decorative overlay is removed, and the focus ring uses `Highlight`. Content stays visible (tested with axe in forced-colours mode); how it *looks* in Windows High Contrast themes has not been reviewed by a person. |
| Colour contrast | Every built-in preset palette is checked from its data: text on canvas at least 4.5:1, button label on accent at least 4.5:1, accent on canvas at least 3:1. |
| Theme interference | A theme's own `h2`/`p` colour can no longer override the section's text colour (see 4.1). |

## 2. What was checked automatically

`tests/a11y.test.mjs` runs **axe-core 4.14.1** (rule sets `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`, `best-practice`) against the
real PHP-rendered output, the real plugin CSS and the real engine, in Chromium:

- each of the 12 scene layouts at four points of its timeline, on desktop;
- one layout with pictures, a number and a button on a 390 px phone, with reduced motion, and with forced colours;
- three layouts with the engine blocked (the no-JavaScript markup);
- 320 px reflow (WCAG 1.4.10) for four layouts, no horizontal scrolling at any scroll position;
- keyboard: Tab order reaches the button and the pause control, visible focus indicator, focused control not scrolled out of view;
- PageDown reaches the end of a page that has a pinned section (no scroll trap);
- the pause button: names, `aria-pressed`, Enter and Space, and no element moving while paused;
- reduced motion changing during a session, in both directions.

Limits of what was automated, stated plainly:

- **Chromium only** (Edge here). Firefox and WebKit runs are wired in through `SCROLLCRAFT_BROWSER` and are described in `docs/COMPATIBILITY.md`.
- axe's colour-contrast rule is run only when every piece has finished fading in (end of the timeline). A piece that is half faded at a given scroll position is not a state a visitor can stay in. For the two sideways-panning layouts (gallery, horizontal) axe also measures panels that have panned out of view against the page behind them, so contrast for those is covered by the palette check rather than by axe.
- Forced-colours mode replaces every colour, so axe's contrast numbers are meaningless there and are switched off for that run.
- Rules that need a whole page (landmarks, page language, page title, a single H1) belong to the theme. They are switched off in the simulated host page.
- axe reports "incomplete" results for things it cannot decide. Those are **not** counted as passes.
- The block editor's controls (React) and the Elementor panel were **not** run through axe in this environment (they need a real editor session: `tests/wp/block-editor.mjs` and `editor-visual.mjs` against the lab, which was not run for this report).

## 3. What still needs a person (not done by tooling)

None of the following was verified by a human for this release. They are listed so nobody assumes they were:

1. **Screen readers** (NVDA with Firefox and Chrome, JAWS, VoiceOver on macOS and iOS, TalkBack): speech order, whether the kinetic word-by-word headings are announced once and not repeated, whether the live counter is announced sensibly, whether "Pause animations" announces its state.
2. **Switch access and voice control** (Dragon, Voice Control): the visible text of every control matches its accessible name (WCAG 2.5.3).
3. **Real-device zoom and text spacing** (WCAG 1.4.12, 200 % text-only zoom) on a phone and a tablet.
4. **Plain-language and cognitive review** of the editor text, especially the animation descriptions and the empty-state messages.
5. **Motion sensitivity**: whether the strongest effects (zoom, parallax depth, rotation) are comfortable. The defaults are gentle; the extremes are the author's choice. There is no content that flashes.
6. **The editors**: keyboard use of the timeline, the live preview toggle, and the Media Library picker in the block editor and in Elementor.

## 4. Findings and what was done

### 4.1 Theme heading colours overrode the section's colours (fixed)
axe reported a colour-contrast failure of 1.21:1: a theme rule such as `h2 { color: #123 }` beat the colour the section inherits from its own canvas, giving dark text on the dark canvas. This is common in real themes. `assets/scroll-craft-wp.css` now sets the colour of section headings, paragraphs and numbers explicitly from the section's own palette. (The classic HTML engine CSS is intentionally unchanged: it is pinned byte-for-byte to upstream, and the HTML edition owns its page.)

### 4.2 A built-in preset had too little contrast (fixed)
"Animated typography" used `#e07a5f` on `#f4f1de` (2.6:1). Its accent is now `#b5402a` (4.95:1). The preset palettes are now checked by a test.

### 4.3 Heading order (author responsibility, now flagged by the test)
axe flagged an H3 callout that had no H2 before it in a test scene. The plugin lets the author pick the heading level, because only the author knows what surrounds the section. The editor labels the setting "Heading size for search engines", and the tests check that no layout built from the defaults skips a level.

### 4.4 Known limitations
- A section pins the page for its scroll length. People who scroll with a keyboard or switch reach the end, but a long pinned section means many key presses. Authors can shorten the length and can offer the pause control; reduced motion removes pinning's visual effect but not the page length.
- The number that counts up changes quickly on screen; the final value is in the markup. Whether a screen reader reads the start value, the end value or each step must be checked by hand (3.1).
- Alt text quality cannot be checked by a machine. The editor says what to write; the validator only checks that something is there.
- The sandboxed live preview inside the block editor is a separate frame. Its content is the real section, but the frame has no landmarks of its own; it carries a title, "Live preview of this section".

## 5. Phase 6 closeout (1.0.0-rc.1): target WCAG 2.2 AA, no conformance claim

**Target:** WCAG 2.2 level AA for the markup the plugin prints on the front end. **Claim:** none. Conformance needs a human evaluation of real pages in a real theme with assistive technology, and that has not been done. What follows is evidence, not a statement of conformance.

### 5.1 Criteria with automated or scripted evidence (Chromium; `tests/a11y.test.mjs`, run in the Quality gates workflow on every push)

| Criterion | How it was checked | Result |
|---|---|---|
| 1.1.1 Non-text content | axe `image-alt`; the validator refuses a picture without a description | no violation in tested states |
| 1.3.1 Info and relationships, 2.4.6 headings | axe heading and landmark rules (page-level rules off in the simulated host), real text in the HTML | no violation; heading level is the author's choice |
| 1.4.3 / 1.4.11 Contrast | axe colour-contrast at the end of each timeline; preset palettes checked by a test | no violation in tested states |
| 1.4.4 / 1.4.10 Resize, reflow | 320 px width, no horizontal scrolling at any scroll position, four layouts | pass |
| 1.4.12 Text spacing | not scripted | **not tested** |
| 2.1.1 Keyboard, 2.1.2 No keyboard trap | Tab order, PageDown to the end of a pinned section | pass |
| 2.2.2 Pause, stop, hide | optional Pause button: names, `aria-pressed`, Enter and Space, nothing moves while paused | pass |
| 2.3.1 Three flashes | no content flashes (design rule; not measured) | by design |
| 2.3.3 Animation from interactions (AAA, informative) | reduced motion honoured live in both directions | pass |
| 2.4.7 Focus visible, 2.4.11 Focus not obscured (2.2) | visible indicator; focused control stays in view while a section is pinned | pass for the plugin's own controls |
| 2.5.8 Target size (2.2) | not scripted; the pause control and buttons use theme or plugin padding, never measured | **not tested** |
| 4.1.2 Name, role, value | axe `button-name`, `aria-*` rules | no violation |
| Forced colours | scripted run, contrast rule off | renders, no clipped text observed |
| No-JavaScript content | engine blocked, three layouts | text and links present |

### 5.2 Workflows exercised in the real editors (WordPress Plugin Lab, Chromium)
Block editor: add the block, open the sidebar timeline, edit a piece, change the length, preview. Elementor editor: add the widget, edit pieces, the timeline panel, undo and redo, presets. These scripts (`block-editor.mjs`, `editor-visual.mjs`, `editor-lifecycle.mjs`) check behaviour and layout, **not** accessibility rules; the editors' controls were not run through axe.

### 5.3 Found and fixed in this pass
- In the block editor's 280 px sidebar the timeline's fixed 190 px name column left the bars a few pixels wide. Rows now stack (name above the bar) in narrow containers; release screenshots from the lab show the result (`docs/screenshots/block-editor-timeline.png`).

### 5.4 Not done (these block any conformance claim)
Screen readers (NVDA, JAWS, VoiceOver, TalkBack), voice control, switch access, real-device zoom, text spacing (1.4.12), cognitive and plain-language review, human review of the editors, and Firefox and WebKit axe runs (the engine behaviour suite runs on all three; the axe suite is Chromium only). The list in section 3 still stands.
