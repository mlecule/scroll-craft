# Demonstration URLs

Base: `http://wordpress-plugin-lab.local` (LocalWP, Hello Elementor + Elementor Free + Scroll Craft 1.0.0-rc.1). The lab must be running in LocalWP. Pages are addressed by slug; the IDs are those of the evidence run of 2026-12-14 and change when the seed is re-run.

## Showcase (in the navigation)

| Page | URL | Page ID | Scroll Craft sections |
|---|---|---|---|
| Plugin Lab (front page) | `/` | 740 | 3 |
| Plugins (index) | `/plugins/` | 741 | 0 (native Elementor only) |
| Scroll Craft (hub) | `/plugins/scroll-craft/` | 742 | 2 |
| Aurelio: luxury automotive | `/plugins/scroll-craft/automotive/` | 744 | 8 |
| Atelier Nord: architecture and interiors | `/plugins/scroll-craft/architecture/` | 745 | 8 |
| Northbound: outdoor adventure | `/plugins/scroll-craft/adventure/` | 746 | 8 |
| Halden Audio: premium technology | `/plugins/scroll-craft/technology/` | 747 | 9 |
| Tempo: fitness and lifestyle | `/plugins/scroll-craft/fitness/` | 748 | 7 |
| Casa Lumina: high-end hospitality | `/plugins/scroll-craft/hospitality/` | 749 | 8 |
| About the lab | `/about/` | 743 | 0 |

## Where to look for each requested capability

| Requested | Best place |
|---|---|
| Cinematic animated hero banners | Aurelio section 1, Atelier Nord 1, Halden 1, Tempo 1, home 1 |
| Scroll-controlled video | Aurelio section 2; Northbound section 1; Casa Lumina section 1; home section 1 |
| Layered parallax imagery | Atelier Nord section 2; Northbound section 3; Casa Lumina section 3 |
| Horizontal scrolling galleries | Aurelio 5, Northbound 5, Halden 8, Tempo 5, Casa Lumina 7; horizontal journey: Atelier Nord 4 |
| Animated typography | word-by-word, wipe and rise headlines throughout; giant type: Aurelio 7, Northbound 6, Halden 3, Tempo 2 |
| Pinned storytelling | Northbound section 2 (nine days on one pinned screen); Tempo section 3 (four stages) |
| Product showcases | Halden section 2 |
| Animated statistics | Aurelio 3, Atelier Nord 6, Northbound 4, Halden 7, Tempo 4, Casa Lumina 6, home 2 |
| Split-screen layouts | Aurelio 4, Atelier Nord 3, Northbound 7, Halden 5, Tempo 6, Casa Lumina 4 |
| Image and video reveals | iris: Atelier Nord 5, Casa Lumina 2; wipes: Aurelio 4, Halden 5 and 6, Tempo 6 |
| Multi-stage animation sequences | Tempo 3 (different entrance and easing per stage); one-at-a-time sequences: Aurelio 6, Atelier Nord 7, Halden 4, Casa Lumina 5 |
| Animated calls to action | the last section of every concept page |
| Many independent animations on one page | every concept page (7 to 9 sections each) |

Section numbers count Scroll Craft sections from the top of the page (the ordinary Elementor bands between them are not counted).

## Regression fixtures (not in the navigation, unchanged)

Reachable only by `?page_id=`, as the automated suites use them. `Scroll Craft Demo: ...` pages 429 to 443 (tag `_sc_lab_demo`) and `Scroll Craft Widget: ...` pages 562 to 571 (tag `_sc_widget_demo`). They are published and unchanged. Three draft pages titled `Scroll Craft demo (draft)` (525 to 527) are leftovers of the release-screenshot run and were not touched.

## Evidence

Screenshots: `showcase/screenshots/` (contact sheets per page and viewport, and `defects/`). The full evidence set (every section at 10, 50 and 90 percent of its scroll, desktop 1440, tablet 820, mobile 390) is kept outside Git in `~/Local Sites/wordpress-plugin-lab/showcase-evidence/`.
