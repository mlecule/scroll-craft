# Using Scroll Craft in a new website project (1.0.0-rc.3)

A reusable checklist for the next site, written for the first planned uses (RepWard and Mission Media Productions) but not specific to either. **Nothing here needs a change to the engine.** If a design seems to need one, first read section 9; the usual cause is a theme or builder setting, a media file or a scene setting.

Related documents: `docs/USER-GUIDE.md` (every control), `docs/VIDEO-GUIDE.md`, `docs/SCENE-EXCHANGE.md`, `docs/TROUBLESHOOTING.md`, `docs/PERFORMANCE.md`, `docs/UPGRADE-AND-ROLLBACK.md`, `docs/COMPATIBILITY.md`.

## 1. Choose the edition

| Situation | Use | Package |
|---|---|---|
| The site runs WordPress (Elementor, block editor or classic) | **WordPress Edition** | `scroll-craft-wp-1.0.0.zip` |
| A hand-built, static or non-WordPress page | **Engine** in your own HTML, or **HTML Edition** (Claude Code plugin that writes whole pages) | `scroll-craft-engine-1.1.0.tgz`, `scroll-craft-html-0.4.0.zip` |
| You want AI-assisted drafting (optional, experimental) | **Scroll Craft AI** add-on | `scroll-craft-ai-0.5.0-rc.1.zip` |

The WordPress plugin and the HTML pages run the same engine source, so a scene looks and behaves the same in both (`docs/ENGINE-DISTRIBUTION.md`). Do not edit the engine for a project; if you must change behaviour, change a scene setting or add CSS in your own theme.

## 2. WordPress and Elementor

1. **Verify, then install.** `sha256sum -c SHA256SUMS` in the folder with the ZIP (Windows: `certutil -hashfile <file> SHA256`). Plugins, Add New, Upload Plugin, Activate. Requirements: WordPress 6.6+, PHP 8.2+. Elementor Free is optional (3.5+; tested on 3.28.4 and 4.4.3). Elementor Pro and PRO Elements are not needed and have not been tested.
2. Open **Scroll Craft, Start here** (you land there after activation). Choose **Create your first animation** to pick a template and edit it in the **Scene Studio** (Beginner for words, colours, movement and pace; Advanced for the layer list, full-width timeline and every setting; same scene either way). For a client who has never used it, hand them `docs/GETTING-STARTED.md`. The page also holds a self-check (versions, engine file, caching plugins) and can create a draft demo page that needs no media.
3. **Elementor:** in the editor panel search **Scroll Craft**, drag **Scroll Craft Section** into a **full-width container** (boxed containers work, see section 9). Content tab: pieces and timing or a preset; Scrolling tab: length per device and **Play the animation in this editor**; Style tab: colours (Elementor global colours work), typography, text height and side per device.
4. **Block editor:** add **Scroll Craft Section** from the inserter. The sidebar mirrors the same settings.
5. **Reusable scenes:** make one in the Studio, press **Publish**, then **Use this scene** for the shortcode `[scroll_craft id="123"]` (Copy button), the Elementor steps and the block-editor steps. The shortcode always shows the latest published version; the Elementor widget and the block *copy* the scene into themselves. Only published scenes show to visitors. A published scene is never autosaved: press **Save changes**.
6. Always: give every meaningful picture alt text, set a **cover picture** for every video, and preview at desktop, tablet and phone before publishing.

## 3. Standalone HTML

The engine is one script and one stylesheet with no dependencies and no network code except fetching a page's own clips. Minimal page (this is the markup the engine tests use):

```html
<link rel="stylesheet" href="scrollcraft.css">
<div class="sc-root" id="hero">   <!-- .sc-root scopes the WordPress build; the classic build needs no wrapper -->
  <section data-sc-act="pin" data-sc-span="2">
    <div class="sc-stage">
      <video data-sc-scrub data-sc-src="media/clip.mp4" poster="media/cover.jpg" muted playsinline></video>
      <div class="sc-copy sc-copy--lead">
        <h2 class="sc-display sc-display--md" data-sc-cue="0.05">Headline</h2>
        <p class="sc-body" data-sc-cue="0.1">Readable text that is real HTML.</p>
      </div>
    </div>
  </section>
</div>
<script src="scrollcraft.js"></script>
<script>ScrollCraft.mountAll();</script>
```

- Take `scrollcraft.js` and `scrollcraft.css` from the same package (the engine tarball, the HTML Edition, or an exported page) and keep them together. `engine-manifest.json` lists the version and a SHA-256 for each file.
- Serve over HTTP(S). Video scrubbing is restricted on `file://`.
- Fastest route from a WordPress design: **Export HTML** in the block editor, the Elementor panel or Scroll Craft, Import and export. The export is one file plus a list of media to copy to `media/`.
- Verify the tarball: `node tools/engine-dist.mjs --verify scroll-craft-engine-1.1.0.tgz` from a checkout of the repository.

## 4. Moving scenes between editions

| From | To | How | What to expect |
|---|---|---|---|
| WordPress | WordPress (another site) | Library, **Export** (JSON), then **Import** on the other site | Imported as a new draft; nothing is overwritten. No IDs, URLs or user data are in the file. |
| WordPress / Elementor | Standalone HTML | **Export HTML** | One page built by the same renderer and engine; lists the media files to place next to it. |
| Standalone HTML (HTML Edition pages) | WordPress | Not supported: re-create the section in the editor | There is no HTML-to-scene import. Keep the WordPress scene as the source of truth if you need both. |

Portable: text, layout, positions, typography (font **names**), colours, overlay, timing and the role of each media slot. Not portable: media files (re-pick them; the import dialog lists them), font files (a font that is not installed falls back to a generic family; load fonts in the theme), Elementor-only styling (listed in `docs/SCENE-EXCHANGE.md`). Older scenes always open in newer plugins; a scene that uses format 4 features cannot be opened by a plugin older than 1.0.0.

## 5. Video

Short version of `docs/VIDEO-GUIDE.md`: MP4 (H.264, `yuv420p`), **a keyframe every 8 frames**, 5 to 15 seconds, about 1280 px wide, 24 fps, no audio, under 6 MB, always a cover picture. One command (ffmpeg, local, free):

```
sh tools/optimise-scroll-video.sh my-clip.mov      # my-clip-scroll.mp4 + my-clip-scroll-poster.jpg
```

A scrubbed clip with sparse keyframes feels choppy because the browser must decode from the previous keyframe on every seek (measured: 2.6 ms mean per seek at every frame a keyframe, 4.4 ms every 8th, 33.7 ms for a normal encode). Visitors who ask to save data, are on a slow connection or prefer reduced motion get the cover picture and never download the clip. If the clip should just play, use the page builder's normal background video instead.

## 6. Responsive design

- Check **desktop 1440, tablet 820 and phone 390 px** for every section; the editor's device buttons show each device's scroll length. Text positions (`top/middle/bottom`), side and size can differ per device.
- Pick type sizes in `rem` for text that should follow the visitor's font setting and `vw` for display type; test at 320 px as well (WCAG reflow).
- Keep headlines short enough for the phone; the engine never shrinks text on its own.
- Tablet and phone can have shorter scroll lengths (2 to 3 screens on a phone is plenty).
- There is no separate phone video in WordPress; keep one well-encoded file small enough for a phone.

## 7. Performance

- Largest paint is the cover picture: size it for the screen (about 1600 px wide for a full-bleed hero), compress it, and give it width and height.
- Videos are not fetched until the visitor scrolls (or 3 s after load), so they do not compete with the cover picture. Keep clips short anyway.
- Several sections on one page are fine (the showcase pages carry 7 to 9). Each costs layout work only while near the screen. Put the heaviest media in the sections furthest down the page.
- Caching and optimisation plugins that combine or **delay** scripts are the most common cause of "animates in the editor, not live": exclude the Scroll Craft scripts or the page, then clear the cache.
- Measured numbers and budgets: `docs/PERFORMANCE.md`.

## 8. Reusing the showcase scenes

`showcase/scenes/` holds 53 scene files (six concept sites). They are examples to **learn from and adapt**, not to ship as client content: the copy is fictional, the brands are invented, and the photographs and videos are not in the files.

1. Scroll Craft, Import and export, **Import**, choose a file. It arrives as a draft.
2. Replace every text, colour and picture with the project's own; set alt text.
3. Delete sections you do not need. Do not copy fictional claims or statistics.
4. Photograph and video credits for the showcase assets are in `showcase/assets/CREDITS.md`; do not reuse those files without checking their licences.

## 9. Troubleshooting common layout problems

| Symptom | Cause | Fix |
|---|---|---|
| Text shows but nothing pins or animates | A parent has `overflow: hidden/auto/scroll` (theme, container setting, wrapper plugin) | Set the named parent to overflow **visible** (Elementor: container, Advanced, Overflow). Editors see a notice naming it. |
| Section is narrower than the screen | Boxed container or a theme content width | Use a full-width container, or on a block theme set the block to **Full width**. |
| Headline or button cut off on a phone | Very long words, large fixed font sizes | Use a smaller size on mobile (per-device size), shorten the text. Check at 320 px. |
| Works in the editor, not live | Caching or script-delaying plugin | Clear cache, exclude the scripts (section 7). |
| Video does not move | Sparse keyframes, wrong format, or the visitor has reduced motion / save-data | Re-encode (section 5). Test without reduced motion. |
| Huge blank space after a section | Scroll length too high for that device | Lower the per-device scroll length. |
| Two pages behave differently | Different plugin or engine version | Compare `ScrollCraft.version` in the browser console and the **Start here** self-check. |

## 10. A repeatable rollout for a client site

1. Build and approve the design in a staging copy, never on the live site first.
2. Install the verified ZIP on staging; run **Start here**.
3. Build sections; encode video (section 5); check three sizes; try Tab through the page; try the operating-system **reduced motion** setting.
4. Test with the site's real theme, caching plugin and security plugin active.
5. Back up the live site, install the same ZIP, copy the pages, clear caches, check the live page at three sizes.
6. Rollback: install the previous ZIP (`docs/UPGRADE-AND-ROLLBACK.md`, which also lists what an older plugin cannot open). Deactivating keeps pages and saved scenes. Scenes saved with newer features show editors an error and visitors nothing for that section under an older plugin, so roll back only with the page-by-page check described there.

## 11. Before you tell a client it is accessible

Automated checks (axe, keyboard, reduced motion, text spacing, target size, reflow) pass on the tested layouts. Screen readers (NVDA, JAWS, VoiceOver, TalkBack), real phones and real Safari have **not** been tested by this project. For a client that needs conformance, test those yourself and read `docs/ACCESSIBILITY.md`.
