# Troubleshooting

The **Scroll Craft, Start here** page runs a self-check (versions, engine file, Elementor, caching plugins) and explains each result. This page covers what it cannot see.

| Symptom | Likely cause | What to do |
|---|---|---|
| The section shows its text but does not animate or pin | A parent element (theme or page-builder setting) hides overflow, which stops pinning. Editors who view the page see a notice naming the element. | Set that element's overflow to **visible** (in Elementor: container, Advanced, Overflow). |
| It animates in the editor preview but not on the live page after you published | A caching or optimising plugin is serving an old copy, or is combining or delaying scripts. | Clear the plugin's cache. If it still fails, exclude the page from script combining/delaying (Autoptimize, WP Rocket, LiteSpeed and similar). The self-check names the ones it detects. |
| Nothing at all where the section should be | The scene is unpublished, password protected, or the shortcode id is wrong. Visitors never see an error. | Editors see a short notice on the page. Publish the scene; check `[scroll_craft id="N"]`. |
| "Invalid scene" list shown to editors | A saved scene fails validation (for example a link that is not http, https, mailto or tel). | Fix the named field. The message gives the path and the rule. |
| Scroll video does not move | Video is not seekable (long keyframe interval), is not MP4/WebM, or the visitor has reduced motion, Save-Data or a slow connection on (by design, the cover picture stays). | Re-encode with dense keyframes (see the user guide); test over a normal connection and without reduced-motion. |
| Video is sluggish on phones | The file is too large for the phone. | Use a smaller, lower-resolution video; WordPress does not offer a separate phone video yet. |
| Import says the file is not valid | The file is not a Scroll Craft export, is over 100 KB, or contains markup or unsafe links. | The error lists each problem. Nothing was changed. |
| "Too many presets" | The per-user limit (40) or per-site limit (200) is reached. | Delete presets you no longer use. |
| Elementor widget missing | Elementor is not active, or is older than 3.5. | Activate or update Elementor Free. |
| AI add-on says the ledger is unavailable | Its database tables could not be created (database user lacks CREATE) or the database is down. Requests are refused on purpose (fail closed). | Fix database permissions; the add-on creates its tables itself on first use. |
| AI add-on: "authorisation mismatch" or "already used" | A preview approval can be used once, by the same user, for the same text, within a few minutes. | Preview again, then press Send. |
| Page loads slowly | Large background images or videos. | Resize and compress media before uploading. |

## Collecting information for a bug report

Include: Scroll Craft version, WordPress and PHP versions, theme name, active caching plugins, whether Elementor is used, the browser, and a short description. Do **not** post your AI provider key, and do not paste exported scene files that contain private text.

## The scroll-controlled video is choppy (rc.2)

A video that is scrubbed by scrolling needs a keyframe every few frames. Re-encode it with `sh tools/optimise-scroll-video.sh clip.mov` (or the ffmpeg command in `docs/VIDEO-GUIDE.md`: `-g 8`, no audio, about 1280 px wide) and set a cover picture. Measured: a normal encode seeks in about 34 ms, a keyframe every 8 frames in about 4 ms, at nearly the same file size.

## Centred text is cut off on a phone (rc.1 only)

Fixed in 1.0.0-rc.2 and in 1.0.0 (engine 1.1.0). On rc.1 use the **Left** text position for tablets and phones.
