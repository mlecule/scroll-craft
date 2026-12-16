# Demo assets (sample pictures and video for templates)

Scroll Craft 1.0.0-rc.4 ships **25 sample pictures and videos** so that templates that need media look finished in the gallery preview and in the Studio. They replace the rc.3 decision to ship no media at all, which left the picture and video templates black and unconvincing (see `docs/RELEASE-READINESS-1.0.0-rc.4.md`).

## Rules

- **Stored locally, optimised.** Everything is in `wordpress/scroll-craft-wp/assets/demo/` (WebP pictures at most 1600 px wide; one 640x360 all-intra MP4 so it scrubs smoothly). Nothing is fetched from the internet when a template is previewed or used. Total size: 1.86 MB, plus 33 gallery stills (165 KB) in `assets/demo/thumbs/`.
- **Not imported wholesale.** The Media Library is untouched until someone presses *Use this template*. Then only the files **that template needs** are imported (once each, reused by later scenes) and tagged with the post meta `_sc_demo_asset` so they can be told apart and found (**Media Library, search for the meta, or `wp post list --post_type=attachment --meta_key=_sc_demo_asset`**). A failed import leaves the normal empty placeholder and the Studio asks for a picture as before.
- **Distinguishable from the person's own content.** The template card says *"Comes with sample pictures. Replace them with your own whenever you like."* The Studio shows the pictures as ordinary pictures (they are ordinary Media Library items), and the title of each imported attachment names the original work.
- **Replaceable.** Every picture is a normal scene picture: choose another in the Studio (Beginner: *Replace picture*; Advanced: the piece's picture field). Replacing a background or a piece changes nothing else in the scene.
- **Survives save, export, import and upgrade.** A scene stores ordinary attachment ids. Export (JSON) keeps its existing media-role mechanism (pictures are never embedded and never carry a URL), so an exported scene asks the importing site for its own pictures, exactly as for any other scene. The preview-only placeholder ids (2000000000 and up) are **never saved**: they exist only while a template is being previewed and are replaced by real attachments when the template is used.
- **Plugin upgrades.** The assets are part of the plugin package. A later version may add or change sample pictures; scenes already made keep the attachments they imported, so nothing changes under them.

## Provenance and licence

All pictures are **CC0 (public domain dedication)**: originally published on Unsplash and re-published on Wikimedia Commons as CC0 (the repository's own `showcase/assets/CREDITS.md` records each source). They were resized and re-encoded to WebP by `tools/build-demo-assets.py`; no one's likeness, logo or trademark is in them that is not incidental. CC0 does not require attribution; the table keeps it anyway. The video is a montage of three of the same CC0 pictures, made by `tools/build-demo-assets.py` (a slow zoom through each), so it is original work derived from CC0 material and carries no third-party footage.

`assets/demo/manifest.json` is the machine-readable record (the plugin reads it); this table is generated from it.

| Slug | Kind | Dimensions | Size | Title | Author | Licence | Source |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `ridge-sunrise` | image | 1600x1067 | 184 KB | Ridge at sunrise | Kalen Emsley kalenemsley | CC0 | [source](https://commons.wikimedia.org/wiki/File:Mountain_hiking_sunset_follow_@kalenemsley_on_ig_(Unsplash).jpg) |
| `garage-night` | image | 1600x945 | 24 KB | Showroom at night | Peter Broomfield peterbroomfield | CC0 | [source](https://commons.wikimedia.org/wiki/File:Luxury_Vehicle_Resort_(Unsplash).jpg) |
| `resort-sunset` | image | 1600x1067 | 98 KB | Resort sunset | Recal Media recalmedia | CC0 | [source](https://commons.wikimedia.org/wiki/File:Negombo_Beach_resort_pool_(Unsplash).jpg) |
| `lake-peyto` | image | 1600x1280 | 105 KB | Glacial lake | adrian aows | CC0 | [source](https://commons.wikimedia.org/wiki/File:Sunrise_at_Peyto_Lake,_Alberta_(Unsplash).jpg) |
| `infinity-sea` | image | 1600x1064 | 147 KB | Infinity pool | Cosmic Timetraveler atw | CC0 | [source](https://commons.wikimedia.org/wiki/File:Round_infinity_pool_(Unsplash).jpg) |
| `headphones-dark` | image | 1600x1067 | 15 KB | Headphones, dark | Frank Septillion septillion | CC0 | [source](https://commons.wikimedia.org/wiki/File:Zhangjiakou,_China_(Unsplash).jpg) |
| `headphones-tan` | image | 1600x1067 | 49 KB | Headphones, warm | Alphacolor 13 duck58cth | CC0 | [source](https://commons.wikimedia.org/wiki/File:Headphones_on_a_loudspeaker_(Unsplash).jpg) |
| `tower-sky` | image | 1400x933 | 114 KB | Tower from below | Scott Webb scottwebb | CC0 | [source](https://commons.wikimedia.org/wiki/File:Toronto_city_hall_from_below_(Unsplash).jpg) |
| `peaks-cloud` | image | 1200x709 | 46 KB | Peaks and cloud | Roman Pohorecki romanp | CC0 | [source](https://commons.wikimedia.org/wiki/File:Icy_Mountains_(Unsplash_k7XWLQN-f9g).jpg) |
| `snow-trail` | image | 1200x775 | 84 KB | Snow trail | Dino Reichmuth dinoreichmuth | CC0 | [source](https://commons.wikimedia.org/wiki/File:Mountain_hiker_in_snow_(Unsplash).jpg) |
| `dolomites-mist` | image | 1200x800 | 20 KB | Misty peaks | Matt Sclarandis motornomad | CC0 | [source](https://commons.wikimedia.org/wiki/File:Hiking_in_the_tall_Dolomites_(Unsplash).jpg) |
| `room-airy` | image | 1000x668 | 35 KB | Airy room | Breather breather | CC0 | [source](https://commons.wikimedia.org/wiki/File:Breather_Montreal_interior_(Unsplash).jpg) |
| `room-minimal` | image | 1000x660 | 29 KB | Minimal interior | Breather breather | CC0 | [source](https://commons.wikimedia.org/wiki/File:Minimal_creative_interior_(Unsplash).jpg) |
| `room-meeting` | image | 1000x563 | 26 KB | Lounge | Dan Gold danielcgold | CC0 | [source](https://commons.wikimedia.org/wiki/File:Casual_Meeting_Room_(Unsplash).jpg) |
| `room-hanover` | image | 1000x667 | 52 KB | Wood-panelled room | Breather breather | CC0 | [source](https://commons.wikimedia.org/wiki/File:15A_Hanover_St_interior_(Unsplash).jpg) |
| `room-sofa` | image | 1200x801 | 19 KB | Living room | Breather breather | CC0 | [source](https://commons.wikimedia.org/wiki/File:Cozy_interior_with_a_sofa_(Unsplash).jpg) |
| `ceiling-ribs` | image | 1200x800 | 33 KB | White ceiling | Jeremy Yap jeremyyappy | CC0 | [source](https://commons.wikimedia.org/wiki/File:White_ceiling_architecture_(Unsplash).jpg) |
| `headphones-lee` | image | 1200x800 | 22 KB | Headphones, studio | Lee  Campbell leecampbell | CC0 | [source](https://commons.wikimedia.org/wiki/File:Lee_Campbell_2017-01-17_(Unsplash).jpg) |
| `concrete-wall` | image | 1000x667 | 30 KB | Concrete wall | Lance Anderson lanceanderson | CC0 | [source](https://commons.wikimedia.org/wiki/File:Concrete_architecture_(Unsplash).jpg) |
| `glass-angles` | image | 1000x667 | 48 KB | Glass angles | Scott Webb scottwebb | CC0 | [source](https://commons.wikimedia.org/wiki/File:Angles_in_Architecture_(Unsplash).jpg) |
| `white-sail` | image | 1000x647 | 7 KB | White structure | Max Rentmeester maxr | CC0 | [source](https://commons.wikimedia.org/wiki/File:White_architecture_next_to_sky_(Unsplash).jpg) |
| `sunrise-hiker` | image | 1600x1067 | 19 KB | Sunrise hiker | Aneta Ivanova anetaivanova | CC0 | [source](https://commons.wikimedia.org/wiki/File:Sunrise_hiking_views_(Unsplash).jpg) |
| `orange-ranges` | image | 1600x1071 | 36 KB | Evening ranges | Sergey Pesterev (sickle) | CC0 | [source](https://commons.wikimedia.org/wiki/File:Sunset_in_the_mountains_(Unsplash).jpg) |
| `summit-ascent` | video | x | 641 KB | Summit ascent (scroll video) | Kalen Emsley kalenemsley; Roger Steinbacher armaas; adrian aows | CC0 (derivative work of CC0 photographs) | [source](https://commons.wikimedia.org/wiki/File:Mountain_hiking_sunset_follow_@kalenemsley_on_ig_(Unsplash).jpg; https://commons.wikimedia.org/wiki/File:Hiking_in_the_mountains_in_Schilt_(Unsplash).jpg; https://commons.wikimedia.org/wiki/File:Sunrise_at_Peyto_Lake,_Alberta_(Unsplash).jpg) |
| `summit-ascent-poster` | image | x | 22 KB | Summit ascent (cover picture) | Kalen Emsley kalenemsley; Roger Steinbacher armaas; adrian aows | CC0 (derivative work of CC0 photographs) | [source](https://commons.wikimedia.org/wiki/File:Mountain_hiking_sunset_follow_@kalenemsley_on_ig_(Unsplash).jpg; https://commons.wikimedia.org/wiki/File:Hiking_in_the_mountains_in_Schilt_(Unsplash).jpg; https://commons.wikimedia.org/wiki/File:Sunrise_at_Peyto_Lake,_Alberta_(Unsplash).jpg) |

## Which template uses which

`Demo_Assets::PLAN` in `includes/class-demo-assets.php` maps template ids to asset slugs (background, video, or specific picture layers). The 33 gallery stills in `assets/demo/thumbs/<template-id>.webp` are real rendered frames of each template (480x270, made by `tools/build-template-thumbs.mjs` and `tools/pick-template-thumbs.py`), lazy-loaded in the gallery; no video loads while browsing.

## Package size

See `docs/RELEASE-READINESS-1.0.0-rc.4.md` (before and after).

## Adding or replacing a demo asset (contributors)

1. Only CC0, public domain or original work. Record title, author, licence and source URL in the build script and re-run it to refresh `manifest.json`.
2. Pictures: WebP, 1600 px wide at most, aim for under 200 KB. Video: MP4 H.264, 640x360, all-intra (`-g 1`) so scrubbing is smooth, under 1 MB, no audio.
3. Map it in `Demo_Assets::PLAN` and run `node tests/wp/template-previews.mjs` and `php tests/php/run.php`.
