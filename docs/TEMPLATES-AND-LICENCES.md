# Templates: contents and licensing

> **Changed in 1.0.0-rc.4:** templates that need pictures or video now come with sample media. The "No bundled media" section below describes the rc.3 decision and is kept for history; the current rules, provenance and licence table are in [`DEMO-ASSETS.md`](DEMO-ASSETS.md). A template's own scene JSON still contains no media: sample pictures are attached when a template is previewed or used.

## What ships

Scroll Craft 1.0.0-rc.3 lists 33 templates in nine categories (hero banners, scroll-controlled video, parallax images, animated typography, product showcases, image galleries, animated statistics, storytelling, blank). 21 are the existing built-in presets, filed under the new categories. 12 are new and use generic words only ("Your big promise goes here", "Customers served"). A template is only a scene: the same JSON that the block, the Elementor widget and the shortcode use. There is no second format.

## No bundled media (decision, rc.3, superseded in rc.4)

**No template contains a photograph, a video, a font file or any other third-party asset.** A template that needs a picture says so in plain words ("You will add: Choose a hero photo") and starts on a colour background; the Studio's "Next step" box then asks for it from the user's own Media Library. This settles redistribution rights by construction and keeps the plugin ZIP small.

`tests/php/test-templates.php` enforces it: every template is checked for web addresses, image or video file names and media attributes.

## The 53-section showcase

The showcase sections were reviewed as candidates. Their *structures* (for example pinned story chapters, a count-up row, a reveal) are already represented by built-in presets and by the new templates, rewritten with generic text. Their **photographs and videos were not copied**. `showcase/assets/CREDITS.md` records 60 photographs as CC0 via Wikimedia Commons (originally Unsplash) and 3 videos "for demonstration content only"; they stay in the showcase, where they are, and are not part of any WordPress or HTML Edition package. The showcase itself is unchanged.

## Fonts

Templates name no font that must be downloaded. A scene may name a font family the site already has; Scroll Craft never downloads fonts.

## For contributors

A new template must: validate, carry no media, use real placeholder words (never "lorem" or "Layer 1"), have a category, and say what the user adds. Add it to `Templates::extra()`; the test suite will tell you if it is dropped or invalid.
