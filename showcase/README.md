# Scroll Craft product showcase (Plugin Lab)

A professional demonstration site inside the shared **WordPress Plugin Lab** (LocalWP, `http://wordpress-plugin-lab.local`). It shows what Scroll Craft 1.0.0-rc.1 can do on realistic commercial pages, and it doubles as a product-evaluation harness: every animation is a **native setting of the Scroll Craft Elementor widget**. There is no custom JavaScript, no GSAP, no Slider Revolution and no other animation library. The only custom CSS on the site styles the Hello Elementor header and footer (WordPress Additional CSS).

Findings, defects and the evaluation are in [`docs/FINDINGS.md`](docs/FINDINGS.md). All URLs are in [`docs/DEMO-URLS.md`](docs/DEMO-URLS.md).

## Stack

Hello Elementor 3.5.2 (active theme) + Elementor Free 4.4.3 + Scroll Craft 1.0.0-rc.1. Nothing else is needed. Wordfence stays installed and inactive. PRO Elements is not installed.

## Site structure

```
Plugin Lab (front page)               /
├── Plugins                           /plugins/                      index of all plugins; room for more
│   └── Scroll Craft (hub)            /plugins/scroll-craft/
│       ├── Aurelio: Automotive       /plugins/scroll-craft/automotive/
│       ├── Atelier Nord: Architecture/plugins/scroll-craft/architecture/
│       ├── Northbound: Adventure     /plugins/scroll-craft/adventure/
│       ├── Halden Audio: Technology  /plugins/scroll-craft/technology/
│       ├── Tempo: Fitness            /plugins/scroll-craft/fitness/
│       └── Casa Lumina: Hospitality  /plugins/scroll-craft/hospitality/
└── About the lab                     /about/
```

Navigation is the menu **Plugin Lab navigation** (header location) and **Plugin Lab footer** (footer location). The regression fixtures (`Scroll Craft Demo: ...` and `Scroll Craft Widget: ...` pages, tagged `_sc_lab_demo` / `_sc_widget_demo`) are untouched, still published, still reachable by `?page_id=` (which the automated tests use), and simply are not in any menu.

**Adding another plugin's showcase:** create a page under *Plugins* (for example `WP Author Studio`), make its concept pages children of it, add them to the *Plugin Lab navigation* menu under a new parent item, and add a card on the home page and the Plugins page. Tag the pages with their own meta key (this showcase uses `_sc_showcase`) so a seed script can rebuild only its own pages. The "Coming to the lab" cards on the home and Plugins pages are placeholders, not built showcases.

## The six concepts (fictional brands)

| Concept | Page | Sections | Scroll Craft features shown |
|---|---|---|---|
| Aurelio: luxury automotive | `automotive/` | 8 | cinematic hero (word-by-word headline), scroll-controlled video, animated statistics, split screen with wipe reveal, horizontal detail gallery, one-at-a-time sequence, giant type, animated CTA |
| Atelier Nord: architecture and interiors | `architecture/` | 8 | hero, five-layer parallax with mixed reveals, split screen, horizontal project journey, full-bleed iris reveal, statistics, statement sequence, CTA (light, editorial palette) |
| Northbound: outdoor adventure | `adventure/` | 8 | scroll-controlled video hero, pinned nine-day storytelling (eight timed beats on one screen), landscape parallax, statistics, expedition gallery, giant type, split, CTA |
| Halden Audio: premium technology | `technology/` | 9 | hero, product showcase, giant type on a light panel, three-mode sequence, split with iris reveal, full-bleed wipe, statistics, colourway gallery, CTA |
| Tempo: fitness and lifestyle | `fitness/` | 7 | hero, stacked giant words, a four-stage sequence with a different entrance and easing per stage, statistics, programme gallery, split, CTA |
| Casa Lumina: hospitality | `hospitality/` | 8 | scroll-controlled video hero, iris reveal, pool parallax, split, three-part day sequence, statistics, gallery, CTA |

Plus the home page (video hero, statistics, CTA), the Plugins page and the Scroll Craft hub (hero, CTA, an "where to see each effect" index). 53 Scroll Craft sections in total. Between sections the pages use ordinary Elementor widgets (heading, text, image, containers) for the brand statement and card grids, so the pages read as websites and not as animation reels.

## Folder layout

```
showcase/
  README.md                this file
  docs/                    FINDINGS.md (evaluation, defects), DEMO-URLS.md
  assets/
    photos/                60 photographs, 1920 px, CC0 / public domain (see CREDITS.md)
    videos/                3 original scroll-scrub clips + posters (all-keyframe H.264, 960x540, 15 fps, ~5 MB each).
                           The .mp4 files are NOT committed (the repository ignores *.mp4); rebuild them with
                           tools/make-videos.sh (ffmpeg through Docker). The posters are committed.
    CREDITS.md             title, author, licence and source page for every photo
  seed/                    reproducible setup (WP-CLI eval-file scripts)
    lib.php                helpers: media import, Elementor page data, Scroll Craft widget settings
    media.php              media keys and alt texts
    pages-*.php            one file per page group (lab, auto, arch, adventure, tech, fitness, hotel)
    seed-showcase.php      imports media, builds and publishes every page (idempotent)
    site-setup.php         front page, menus, Elementor kit, footer text, header/footer CSS
    export-scenes.php      writes every section as a Scroll Craft scene exchange file
  scenes/                  53 scene exchange files (.json) made by the plugin's own exporter
  screenshots/             curated contact sheets and defect evidence
  tests/                   shoot.mjs (progress-position screenshots + overflow/console checks), run-all.sh,
                           editor-eval.mjs (Elementor editor), snapy.mjs, montage.mjs
  tools/                   fetch-photos.mjs, make-videos.sh (ffmpeg via Docker), make-auth-cookies.php,
                           candidates.mjs / sheet.mjs / find-commons.mjs (how the photos were chosen)
```

## Rebuilding the showcase from scratch (Windows + LocalWP)

Prerequisites: the lab running, Hello Elementor, Elementor and Scroll Craft active, WP-CLI as described in `docs/WORDPRESS-PLUGIN-LAB.md` (Local's PHP and `wp-cli.phar`).

```
# 0. Snapshot the lab first (database dump + wp-content), as the lab standard requires.
# 1. Activate the theme and build everything
wp theme activate hello-elementor
SC_SHOWCASE_ASSETS=<repo>/showcase/assets wp eval-file showcase/seed/seed-showcase.php
wp eval-file showcase/seed/site-setup.php
wp rewrite flush
wp elementor flush-css
# 2. Optional: refresh the scene exports
SC_SHOWCASE_SCENES=<repo>/showcase/scenes wp eval-file showcase/seed/export-scenes.php
```

`SC_SHOWCASE_ONLY=auto,arch` rebuilds only some pages. Since rc.2 the heroes and calls to action use the centred text position they were designed with (defect D1 is fixed); `SC_SHOWCASE_LEFT=1` rebuilds them with the rc.1 bottom-left workaround for comparison.

Regenerating assets: the photos are committed. `tools/refetch-photos.mjs` re-downloads them from the sources listed in `assets/CREDITS.md`. The three videos are not committed; create them with

```
docker run --rm -v "<repo>/showcase:/s" --entrypoint sh linuxserver/ffmpeg -c 'mkdir -p /w && cp -r /s/assets/photos /w/ && sh /s/tools/make-videos.sh && mkdir -p /s/assets/videos && cp /w/videos/* /s/assets/videos/'
```

`candidates.mjs`, `sheet.mjs` and `find-commons.mjs` are the research helpers used to choose the photographs (search Commons, render a contact sheet).

## Verifying

```
node showcase/tests/shoot.mjs <url> <outdir> --vp all --at 0.1,0.5,0.9 --fmt jpg   # one page
bash showcase/tests/run-all.sh <outdir>                                           # every showcase page
SC_WP_COOKIES=<cookies.json> node showcase/tests/editor-eval.mjs <page id> <outdir> [section index]   # Elementor editor
```

`shoot.mjs` records, per page and viewport, horizontal overflow, console and page errors, failed requests, each section's length in screens, whether the stage pinned at each position, and a screenshot at every requested animation progress. Authentication for the editor test uses one-hour cookies generated by WP-CLI (`tools/make-auth-cookies.php`) for the existing administrator: no password is typed and no account is created. Keep the cookie file outside the repository and delete it afterwards.

## Reproducing one section by hand (beginner recipe)

Every section is one **Scroll Craft Section** widget dropped into a full-width Elementor container.

1. **Arrangement** (Layout panel): pick hero, split, gallery, horizontal, sequence, giant type, parallax, product, reveal or call to action.
2. **Your content**: add pieces (heading, paragraph, button, picture, counting number). For each set *Appears at* and *Disappears at* in percent of the scroll, or drag the bars in the **Timeline** panel.
3. **Background**: colour, picture, or an MP4 (see FINDINGS on how to encode it so it scrubs smoothly) plus a cover image.
4. **Scrolling**: how many screens the section lasts, optionally different for tablet and mobile.
5. **Style**: three colours, three typography groups (headings, paragraphs, buttons), text position and width.

Each section's exact settings are in `showcase/seed/pages-*.php` and, as plugin exchange files, in `showcase/scenes/` (import through *Scroll Craft > Library > Import*; then choose your own pictures for the media it lists).
