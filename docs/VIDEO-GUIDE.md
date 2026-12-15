# Scroll-controlled video: a practical guide (1.0.0-rc.2)

A scroll-controlled video is not played, it is **seeked**: every time the visitor scrolls, the browser jumps to a new moment of the file. How fast it can do that depends almost entirely on how the file was encoded.

## What we measured

One 10 s, 960x540 clip encoded four ways (Chromium, 120 scattered seeks, `showcase/tools/measure-video-seek.mjs`; the variants were re-encoded from the same source, so sizes are comparable, not absolute):

| Keyframe interval | File size | Mean seek | Slowest 5 % (p95) | Feels like |
|---|---|---|---|---|
| every frame (`-g 1`) | 4.2 MB | 2.6 ms | 3.2 ms | perfectly smooth, biggest file |
| every 4 frames (`-g 4`) | 2.6 MB | 3.5 ms | 4.4 ms | smooth |
| **every 8 frames (`-g 8`), recommended** | **2.4 MB** | **4.4 ms** | **6.0 ms** | smooth |
| normal video (about every 250 frames) | 2.2 MB | 33.7 ms | 60.9 ms | sluggish, stutters when scrolling back |

Dense keyframes cost very little size against a normal encode (+7 % at `-g 8`) and make seeking about **eight times faster**. Going to every frame is faster still but nearly doubles the file. Earlier showcase notes quoted 2.9 ms against 30.9 ms for the same comparison on other clips; the two runs agree.

## Checklist

1. **Keyframes:** one every 8 frames (`-g 8`). This is the single most important setting.
2. **Length:** 5 to 15 seconds. Scrolling stretches the clip over the section's scroll length, so a long clip is wasted and heavy.
3. **Size on screen:** 1280 px wide is plenty for a full-width background (960 px is fine with a dark overlay). Do not upload 4K.
4. **Frame rate:** 24 fps. Scrubbing is smooth because of the keyframes, not the frame rate.
5. **No audio** (it is never played). Strip it to save size.
6. **File size:** aim for under 6 MB; over 15 MB is a warning sign for visitors on mobile data.
7. **Format:** MP4 (H.264, `yuv420p`, `+faststart`) plays everywhere. WebM works in most browsers but seeking performance varies; if you use it, also keep an MP4.
8. **Cover picture (poster):** always set one. It paints first, is the whole experience for visitors who prefer reduced motion or have Save-Data on, and is what shows if scripts are blocked. The helper below writes one for you.
9. **Normal playback instead?** If the clip should simply play (a looping ambience, a product turning on its own), Scroll Craft is the wrong tool: use your page builder's own background video. Use scroll-controlled video when the visitor should control the pace.

## One command

With ffmpeg installed (no paid or online service involved, and nothing is uploaded):

```
sh tools/optimise-scroll-video.sh my-clip.mov            # writes my-clip-scroll.mp4 and my-clip-scroll-poster.jpg
sh tools/optimise-scroll-video.sh my-clip.mov out.mp4 960 24   # smaller: 960 px wide, 24 fps
```

The equivalent plain ffmpeg command:

```
ffmpeg -i input.mov -vf "scale='min(1280,iw)':-2,fps=24" -c:v libx264 -preset slow -crf 25 -g 8 -keyint_min 8 -sc_threshold 0 -pix_fmt yuv420p -an -movflags +faststart output.mp4
ffmpeg -i output.mp4 -frames:v 1 -q:v 3 poster.jpg
```

No ffmpeg? Use the same script through Docker (`docker run --rm -v "$PWD:/w" -w /w --entrypoint sh linuxserver/ffmpeg tools/optimise-scroll-video.sh input.mov`). Scroll Craft itself never runs ffmpeg or re-encodes anything on your server.

## Different media for phones: evaluated, not built in rc.2

The engine already supports a second source for small screens (`data-sc-src-mobile`, used by the HTML Edition's `encode.sh` phone variant: 720p, a keyframe every 4 frames). Adding it to WordPress would need a new scene field (a second media attachment), new upload controls in three editors, and an extra remap entry in the exchange format, that is a further scene-format version for a benefit that a single well-encoded file already delivers (2.4 MB at 960x540 is fine on a phone). **Decision:** not in rc.2. Use one small file; if a section really needs a heavier desktop clip, use the HTML Edition's two-file output. Revisit after real-world feedback.

## Why a scrubbed video can still look choppy

- It was not re-encoded (keyframes too far apart): re-encode with the command above.
- The clip is much longer than the scroll length, so each scroll step jumps many frames: shorten the clip or lengthen the section.
- The server does not support HTTP range requests, so the browser must download the whole file before seeking (rare; some small hosts or caches). Test the file's URL in a browser.
- The visitor has Save-Data, a slow connection or reduced motion: Scroll Craft deliberately shows the cover picture instead.
