# Release readiness report: Scroll Craft 1.0.0-rc.3 (the first-time experience)

Date: 2026-12-16 (work 2026-12-15 and 16). Branch `development`. **Not merged, not tagged, not published, not deployed.** Commit ids and CI results: section 11.

## 1. Recommendation

**Hold the stable release.** rc.3 closes the owner's release-blocking finding in code and in everything a machine can check, but the one gate that matters for this release, that a person who has never seen the product can use it unaided, **has not been run**. The central usability standard says to hold the stable release until novice acceptance has been reviewed, and nothing below replaces it. Next step for the owner: run `docs/NOVICE-ACCEPTANCE-TEST.md` with at least three real people on the rc.3 package. If they pass, the remaining decisions are the owner's list from the 1.0.0 report (name and slug, licences, release channel, PRO Elements).

What is solid: the engine, scene format, showcase and AI add-on are unchanged (packages byte-identical to the 1.0.0 candidate), every regression suite passes on the exact rc.3 ZIP, and upgrade from rc.2 and from the 1.0.0 candidate, deactivation and rollback were exercised with the real packages.

## 2. What was wrong, and what changed

Full audit with before screenshots: `docs/UX-AUDIT-1.0.0-rc.3.md` (13 findings; four blockers). In one line each: nobody was told where to start; "Add New Scene" opened a Gutenberg post editor (Status, Date, Publish first; title unreadable dark-on-black); templates were wireframes; there was no simple mode; and nothing said what to do after saving.

| Requirement in the brief | What rc.3 does | Where |
|---|---|---|
| First-time onboarding, four options, dismissible, nonintrusive | Start here with Create your first animation, Explore templates, My scenes, Learn Scroll Craft; redirect after first activation only (not on bulk activation, not for experienced users returning); extras folded away | `class-welcome.php`, `class-studio.php` |
| Visual template library, nine categories, preview before selecting | 33 templates, picture cards, search, filters, real-engine preview with device buttons and scroll slider, Escape and focus handling | `class-templates.php`, `admin.js` |
| Showcase review and asset rights | Structures kept as generic-text templates; **no photograph or video is bundled**, so redistribution rights are settled by construction; showcase untouched | `docs/TEMPLATES-AND-LICENCES.md` |
| Dedicated visual builder replacing the Gutenberg-first flow | Scene Studio: name, save status, device previews, layer list (Advanced), large preview, properties, full-width timeline (Advanced), play and scroll, undo and redo, help. Reuses the block editor's components; **one scene format** | `studio.js`, `blocks/section/index.js` |
| Beginner and Advanced over one model, nothing lost | Verified by test (headline kept, piece hidden then restored by Undo) | `studio-flow.mjs` |
| Guidance: labels, empty and loading states, validation, recovery, contrast | Plain labels; "Loading the preview…"; HTML-in-text warning; recovery screen for a scene that cannot open; unpublish asks first | `studio.js`, `studio.css` |
| Publishing and integration | Use this scene: shortcode with Copy, Elementor Free steps, block steps, JSON and standalone HTML | `studio.js` |
| Scene management | Picture, shortcode with Copy, Live or Draft, Edit in Studio | `class-studio.php` |
| In-product help | Learn page (five lessons, glossary, keyboard list) and a Help dialog in the Studio | `class-studio.php` |

Deviations from my own plan (`UX-AUDIT` section 3): five lessons rather than six; templates carry no media at all rather than "only redistributable media". Both are deliberate and disclosed.

## 3. Automated evidence (exact rc.3 ZIP, shared Plugin Lab)

Environment: WordPress 7.2, PHP 8.3.17, MySQL 8.4.0, Elementor 4.4.3, Hello Elementor, Wordfence 9.2.1 (inactive except where stated), Edge/Chromium via Playwright. Lab snapshot taken first and verified (`backups/12-pre-rc.3-regression-2026-12-16.sql`, 39 tables, completion trailer); resting state restored (Hello Elementor, Elementor and Scroll Craft active, Wordfence inactive).

| Suite | Result |
|---|---|
| PHP unit tests (`tests/php/run.php`, includes new `test-templates.php`) | 1238 passed, 0 failed |
| Node suite (`node --test`, PHP required) | 518 tests: 478 passed, 0 failed, 40 skipped (38 need a WordPress site and are the lab suites below; 1 symlinks unavailable on Windows; 1 browser-required flag is CI-only) |
| PHPCS (WordPress standards) and PHPStan on the touched files and project | clean (line-ending notices on a Windows checkout are not present in CI, which is LF) |
| `tests/wp/studio-flow.mjs` (**new**; automated walkthrough, see section 5) | 49/49 |
| Elementor editor lifecycle | 27/27 |
| Elementor editor visual | 21/21, and 21/21 with Wordfence active |
| Block editor (Gutenberg; the block was refactored to share code with the Studio) | 18/18 |
| Widget matrix, front end | 41/41 on Hello Elementor, Twenty Twenty-Four, Twenty Twenty-Five, Twenty Twenty-One, `ipsum`, and Hello Elementor plus Wordfence |
| Library security (synthetic users; deletes what it makes) | 65/65 |
| Showcase reduced motion, Chromium / Firefox / WebKit builds | 0 problems on each (Chromium 159, Firefox 162, WebKit 27.2) |
| Showcase cross-browser (10 pages by 3 viewports each) | 30 cases and 0 problems on each of the three engines |

The new walkthrough covers: menu order and no "Add new scene"; the four choices; the gallery (nine categories, search, filter, preview dialog semantics, device buttons, Escape and focus return); create from a template; first-visit guidance; typing saves a draft; Undo and Redo; Movement and Pace stored in the one scene format; Mobile preview width; Advanced and back without loss; Publish; Use this scene content and Copy; a *published* scene does not autosave and shows "Unsaved changes" until Save changes; the shortcode on a real page renders the edited text with no page errors; scene list columns and a single shortcode; Learn; Unpublish asks and does nothing when declined; header keyboard order with visible focus rings; recovery for a broken scene and a missing scene; axe-core on six screens; 782 px layout; reduced motion. It deletes everything it creates.

## 4. Visual QA (shared lab, screenshots in `docs/ux/`)

I looked at each image after capture and fixed what I saw: a preview frame invisible against a dark page (added an edge); the Advanced layout letting the timeline push the preview off screen (preview height now depends on mode); the shortcode printed twice in the scene list (the old column and the new one); the picture-only template card with no text; link-in-text-block contrast in the list (underlined). Elementor is shown unchanged: its widget already had the scene picker, and Use this scene now tells people where it is.

| Screen | Before | After |
|---|---|---|
| Plugin menu | `before/menu.png` | `after/01-welcome.png` (menu: Start here, Templates, My scenes, Learn, Import and export) |
| Landing | `before/start.png` | `after/01-welcome.png` |
| Add new scene | `before/addnew.png` | `after/02-templates.png` |
| Template library | `before/library.png` | `after/02-templates.png`, preview: `after/03-template-preview.png` |
| Studio first visit | (none) | `after/04-studio-first-open.png` |
| Beginner editor, desktop and mobile preview | (none) | `after/05-studio-beginner.png`, `after/05b-studio-mobile-preview.png` |
| Advanced editor | (none) | `after/06-studio-advanced.png` |
| Publishing workflow | (none) | `after/07-use-this-scene.png` |
| Scene management | `before/menu.png` | `after/08-my-scenes.png` |
| Help | (none) | `after/09-learn.png` |
| Narrow admin (782 px) | (none) | `after/10-studio-782px.png` |
| Elementor integration | (existing) | `after/11-elementor-widget.png`, `after/12-elementor-reuse-scene.png` |

Honest notes from looking: the Elementor panel's own preset cards are still the old wireframes (outside this scope; the gallery is where templates are chosen); a very dark scene's mobile preview has little contrast between the device edge and the stage (edge added, still subtle); the Studio at 782 px stacks its panels and is usable but long.

## 5. Usability acceptance: what is and is not known

Targets from the brief against what exists. **None of these is human evidence.**

| Target | Automated or developer evidence | Human evidence |
|---|---|---|
| Understand in 30 seconds | The landing page says what the plugin does in one sentence and offers four plain choices (checked by text in the walkthrough). Script time to load and read it: 0.4 s, which is meaningless as a human measure | **none** |
| First animation in 2 minutes | From activation: Create your first animation, Use this template, Got it, then typing: **4 clicks plus typing** (developer count). Script time from clicking a card to a live preview: 0.8 s | **none** |
| Customise a template in 5 minutes | Script edits the headline and the draft saves in 1.9 s; the developer wrote the labels and knows where everything is, so a developer minute is not a novice minute | **none** |
| Insert into Elementor in 1 minute | Use this scene lists the steps and the shortcode; the Elementor "Reuse a scene" picker with Load exists and was screenshotted; the shortcode path was proven on a real page (Elementor's Shortcode widget not driven in this run) | **none** |
| Custom animation in 10 minutes | Advanced mode, blank template and the Learn lessons exist; not timed | **none** |

Developer-only observations (the author's own opinion, not a user's): the Studio's first screen has one obvious thing to do; the words "scene", "piece" and "timeline" are explained in Learn but still appear in Advanced; "Next step" for picture templates depends on people reading a small box.

The owner's script, rules for the observer, pass criteria and a record sheet: `docs/NOVICE-ACCEPTANCE-TEST.md`. **Status: not done.**

## 6. Security, accessibility and compatibility

- **Security:** the "Use this template" form has a nonce and a capability check and redirects only to the plugin's own pages; the Studio saves only through core REST with `edit_posts` and validates the scene with the plugin's own validator first; the new prefs route validates its input; card pictures are drawn from validated scene data and passed through `wp_kses` with a fixed SVG allow-list; no new outbound request, dependency, or paid service. Existing security review conclusions are unaffected (engine, renderer, exchange, AI unchanged); library security suite 65/65. Not re-run: an external penetration test.
- **Accessibility:** axe-core WCAG 2.1 A and AA on Start here, the gallery, the Studio (Beginner, Advanced), My scenes and Learn: no violations. Dialogs have a role, a name, a focus trap and Escape; focus returns to the opener; controls are native or labelled; the status line is `aria-live`; visible focus rings; reduced motion respected in the preview and the CSS; layout holds at 782 px. **Not done:** real screen readers, high-zoom, forced-colours review of the new screens, machine checks of the two dialogs.
- **Compatibility:** `docs/COMPATIBILITY.md`, section "1.0.0-rc.3". Studio exercised in Chromium only.
- **PRO Elements:** not installed (provenance and security review pending owner approval).

## 7. Upgrade, rollback, clean install

Lab, real packages, after the verified snapshot (`R3` run, 2026-12-16 20:30):

| Step | Result |
|---|---|
| rc.2 installed, then rc.3 over it | version rc.3; showcase page 200 with 8 animated sections |
| 1.0.0 candidate installed, then rc.3 over it | version rc.3; showcase 200, 8 sections (WordPress calls this a downgrade because `1.0.0-rc.3` sorts before `1.0.0`; files replace cleanly) |
| Deactivate | site and showcase 200 |
| Reactivate | 8 sections again; **9 scenes kept** |
| Roll back to rc.2 | rc.2 active, showcase 200, 9 scenes still present |
| Forward again to rc.3 | active, showcase 200 |

Clean install, minimum versions (WordPress 6.6, PHP 8.2) and uninstall run in disposable wp-env in CI (`wordpress.yml`), not in the shared lab. Backward compatibility (two older lab scenes, one made by the 1.0.0 demo seed, opened in the Studio with no errors): scenes made by earlier versions open in the Studio and the block unchanged (scene format 4, no new version); Studio-made scenes are ordinary scenes. **Rollback steps:** install the previous ZIP over rc.3 (Plugins, Add New, Upload, Replace); scenes and pages are kept. Rolling back to a version older than rc.2 loses nothing but the Studio screens; scenes that use format 4 features are refused by 1.0.0-rc.1 and older (`docs/UPGRADE-AND-ROLLBACK.md`).

## 8. Packages (`dist/release/`, gitignored; `release-manifest.json`, `SHA256SUMS`)

| Package | Version | SHA-256 |
|---|---|---|
| scroll-craft-wp-1.0.0-rc.3.zip | 1.0.0-rc.3 | `41f55101ecedf3bf7a50396d4c99a08d1546200b6030a89a9d4876331a702a31` (236,178 bytes; two builds identical) |
| scroll-craft-ai-0.5.0-rc.1.zip | 0.5.0-rc.1, **experimental**, independently versioned | `988453ff4f61952bd16155165a2af73ae3ad7c69e36e4aef5d169bf01b53adde` (unchanged) |
| scroll-craft-engine-1.1.0.tgz | 1.1.0 | `aa50f15fde23b7b0a069d891bbc4ac6a947a0f037abebe28b5e31c78b767adb0` (unchanged) |
| scroll-craft-html-0.4.0.zip | 0.4.0 | `82288361291f921006bee73d589ac9c9c24c9cec006582ba2402ca39c4e5d8ee` (unchanged) |

`node tools/release-manifest.mjs verify` and `sha256sum -c` both pass. **Bytes tested, honestly.** The full lab regression in section 3 ran on the first rc.3 build (`5e12d702…`). CI then found a real defect (section 9a), fixed by one guard in `class-studio.php`; the final package above differs from the first only by that guard. On the final bytes I re-ran: the real-WordPress suite in a local disposable wp-env (WordPress latest, PHP 8.3, Elementor 3.28.4): 38/38; the lab install, activate, deactivate, reactivate sequence; and the Studio walkthrough 49/49. The editor, matrix and browser suites were not repeated on the final bytes because nothing they exercise changed.

## 9. Known limitations and what was not tested

1. **No human usability test.** The release gate.
2. Studio checked in Chromium (Edge) only; real Safari, iOS, Android and screen readers not tested.
3. PRO Elements and Elementor Pro not tested.
4. The Elementor widget's own preset cards remain wireframes; the Elementor path still copies a scene rather than linking to it (the shortcode links; the Studio says which is which).
5. Template "Preview" runs the real engine in a sandboxed frame; heavy templates on slow machines may take a moment (a loading line is shown).
6. A security plugin that blocks REST for logged-in users would block Studio saving; the Studio shows the error and offers the block editor.
7. Version ordering: `1.0.0-rc.3` sorts below `1.0.0`; irrelevant for new installs, noted for anyone who installed the local 1.0.0 candidate.

### 9a. A defect CI found in my first push (fixed)

The first push (`4147d89`) failed the "uninstall is non-destructive" test in all five real-WordPress CI cells. Cause: the first-run redirect I added ran `exit` from `admin_init`, which WP-CLI also fires; so the WP-CLI command right after activation (`wp plugin deactivate`) ended silently with success and the plugin stayed active, and the following `wp plugin uninstall` refused. Real impact beyond the test: scripted installs that activate and then deactivate would misbehave. I reproduced it in a local wp-env, fixed it (the redirect now only happens for a person in a browser: never in WP-CLI, REST or cron), added a regression test (`tests/studio-ux.test.mjs`), and re-ran. The local lab suites did not catch it because they never deactivate straight after a fresh activation, which is the lesson: CI's disposable environment is not redundant.

## 10. Changes outside the plugin

Documentation (`USER-GUIDE`, `GETTING-STARTED`, `PROJECT-INTEGRATION-GUIDE`, `COMPATIBILITY`, `VERSIONING`, `TEMPLATES-AND-LICENCES`, `NOVICE-ACCEPTANCE-TEST`, `RELEASE-NOTES-1.0.0-rc.3`, `UX-AUDIT-1.0.0-rc.3`), `CLAUDE.md`, `ROADMAP.md`, and the central roadmap repository (branch `plugin-lab-showcase` only; its `main` is not touched).

## 11. Commits and CI

COMMITS
