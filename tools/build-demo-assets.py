#!/usr/bin/env python3
"""Builds the demonstration media shipped inside the WordPress plugin (assets/demo) from the repository's own CC0 showcase photos.

  python tools/build-demo-assets.py

Needs: Pillow (WebP) and an ffmpeg binary (pip install pillow imageio-ffmpeg is enough). Reads showcase/assets/photos and
showcase/assets/CREDITS.md (provenance), writes assets/demo/*.webp, the one scrub video, and assets/demo/manifest.json, which is
the asset provenance and licensing manifest the plugin and docs/DEMO-ASSETS.md read. Deterministic: same inputs, same files.
"""
import json, os, re, subprocess, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PHOTOS = os.path.join(ROOT, "showcase", "assets", "photos")
CREDITS = os.path.join(ROOT, "showcase", "assets", "CREDITS.md")
OUT = os.path.join(ROOT, "wordpress", "scroll-craft-wp", "assets", "demo")

# slug -> (source file stem, max width, quality, plain-language alt text, short title)
IMAGES = {
    "ridge-sunrise":   ("adv-ridge",     1600, 70, "A hiker on a green mountain ridge at sunrise", "Ridge at sunrise"),
    "garage-night":    ("auto-garage",   1600, 68, "A sports coupe in a dark showroom garage", "Showroom at night"),
    "resort-sunset":   ("hotel-sunset",  1600, 68, "Palm trees silhouetted against a pink sunset reflected in water", "Resort sunset"),
    "lake-peyto":      ("adv-peyto",     1600, 70, "A turquoise glacial lake below snowy peaks at sunrise", "Glacial lake"),
    "infinity-sea":    ("hotel-infinity",1600, 70, "An infinity pool above green hills and the sea", "Infinity pool"),
    "headphones-dark": ("tech-black",    1600, 66, "Black over-ear headphones on a dark background", "Headphones, dark"),
    "headphones-tan":  ("tech-brown",    1600, 68, "Tan and brown headphones resting on a speaker", "Headphones, warm"),
    "tower-sky":       ("arch-tower",    1400, 70, "A tall ribbed tower seen from below against the sky", "Tower from below"),
    "peaks-cloud":     ("adv-icy",       1200, 70, "Rocky mountain peaks under moving clouds", "Peaks and cloud"),
    "snow-trail":      ("adv-snow",      1200, 70, "A hiker on a snowy mountain trail", "Snow trail"),
    "dolomites-mist":  ("adv-dolomites", 1200, 70, "Misty limestone peaks in soft light", "Misty peaks"),
    "room-airy":       ("int-airy",       1000, 70, "A sunlit room with an armchair beside tall windows", "Airy room"),
    "room-minimal":    ("int-minimal",    1000, 70, "A bright minimal living and dining space", "Minimal interior"),
    "room-meeting":    ("int-meeting",    1000, 70, "A relaxed lounge with orange armchairs and a plant", "Lounge"),
    "room-hanover":    ("int-hanover",    1000, 70, "A warm wood-panelled room with a yellow chair", "Wood-panelled room"),
    "room-sofa":       ("int-sofa",       1200, 70, "A calm living room with a grey sofa and coffee table", "Living room"),
    "ceiling-ribs":    ("arch-ceiling",   1200, 70, "White ribbed ceiling architecture, symmetrical", "White ceiling"),
    "headphones-lee":  ("tech-lee",       1200, 70, "Silver headphones with brown ear cups", "Headphones, studio"),
    "concrete-wall":   ("arch-concrete",  1000, 70, "A raw concrete wall against a blue sky", "Concrete wall"),
    "glass-angles":    ("arch-angles",    1000, 70, "A blue glass tower with a diamond pattern", "Glass angles"),
    "white-sail":      ("arch-sky",       1000, 70, "A white modern structure cutting into a blue sky", "White structure"),
    "sunrise-hiker":   ("adv-sunrise",    1600, 68, "A hiker's silhouette against a glowing sunrise", "Sunrise hiker"),
    "orange-ranges":   ("adv-sunset",     1600, 68, "Orange mountain ranges layered in evening haze", "Evening ranges"),
}
VIDEO = {"slug": "summit-ascent", "frames": ["adv-ridge", "adv-summit", "adv-peyto"], "alt": "A slow camera move across three mountain landscapes", "title": "Summit ascent (scroll video)"}

def credits():
    rows = {}
    for line in open(CREDITS, encoding="utf-8"):
        m = re.match(r"\|\s*([\w-]+)\.jpg\s*\|([^|]*)\|([^|]*)\|([^|]*)\|\s*(\S+)\s*\|", line)
        if m:
            rows[m.group(1)] = {"original_title": m.group(2).strip(), "author": m.group(3).strip(), "license": m.group(4).strip(), "source": m.group(5).strip()}
    return rows

def main():
    os.makedirs(OUT, exist_ok=True)
    cred = credits()
    manifest = {"note": "Demonstration media. Every file is CC0 / public domain (see each source) or an original derivative of CC0 photographs made by tools/build-demo-assets.py. Brands and people are not identified. Replace freely.", "assets": {}}
    for slug, (src, width, q, alt, title) in IMAGES.items():
        im = Image.open(os.path.join(PHOTOS, src + ".jpg")).convert("RGB")
        if im.width > width:
            im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
        f = slug + ".webp"
        im.save(os.path.join(OUT, f), "WEBP", quality=q, method=6)
        c = cred[src]
        manifest["assets"][slug] = {"file": f, "kind": "image", "width": im.width, "height": im.height, "bytes": os.path.getsize(os.path.join(OUT, f)), "title": title, "alt": alt, "derived_from": src + ".jpg", **c}
    # the scrub video: slow zoom plus cross-dissolve over three CC0 photographs; every frame is a keyframe so scrolling can seek it
    import imageio_ffmpeg
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    ins = []
    for s in VIDEO["frames"]:
        ins += ["-i", os.path.join(PHOTOS, s + ".jpg")]
    flt = ("[0:v]scale=1600:-2,zoompan=z='1+0.30*on/44':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=45:s=640x360:fps=15,setsar=1[a];"
           "[1:v]scale=1600:-2,zoompan=z='1.30-0.30*on/44':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=45:s=640x360:fps=15,setsar=1[b];"
           "[2:v]scale=1600:-2,zoompan=z='1+0.30*on/44':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=45:s=640x360:fps=15,setsar=1[c];"
           "[a][b]xfade=transition=fade:duration=1:offset=2[ab];[ab][c]xfade=transition=fade:duration=1:offset=4[v]")
    vf = os.path.join(OUT, VIDEO["slug"] + ".mp4")
    subprocess.run([ff, "-loglevel", "error", "-y"] + ins + ["-filter_complex", flt, "-map", "[v]", "-c:v", "libx264", "-g", "1", "-crf", "31", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", vf], check=True)
    poster = os.path.join(OUT, VIDEO["slug"] + "-poster.webp")
    subprocess.run([ff, "-loglevel", "error", "-y", "-i", vf, "-frames:v", "1", os.path.join(OUT, "_p.png")], check=True)
    Image.open(os.path.join(OUT, "_p.png")).convert("RGB").save(poster, "WEBP", quality=70, method=6)
    os.remove(os.path.join(OUT, "_p.png"))
    srcs = [cred[s] for s in VIDEO["frames"]]
    manifest["assets"][VIDEO["slug"]] = {"file": VIDEO["slug"] + ".mp4", "kind": "video", "bytes": os.path.getsize(vf), "title": VIDEO["title"], "alt": VIDEO["alt"], "derived_from": [s + ".jpg" for s in VIDEO["frames"]], "license": "CC0 (derivative work of CC0 photographs)", "author": "; ".join(sorted({c["author"] for c in srcs})), "source": "; ".join(c["source"] for c in srcs), "poster": VIDEO["slug"] + "-poster"}
    manifest["assets"][VIDEO["slug"] + "-poster"] = {"file": VIDEO["slug"] + "-poster.webp", "kind": "image", "bytes": os.path.getsize(poster), "title": "Summit ascent (cover picture)", "alt": VIDEO["alt"], "derived_from": VIDEO["slug"] + ".mp4", "license": "CC0 (derivative work of CC0 photographs)", "author": manifest["assets"][VIDEO["slug"]]["author"], "source": manifest["assets"][VIDEO["slug"]]["source"]}
    manifest["total_bytes"] = sum(a["bytes"] for a in manifest["assets"].values())
    with open(os.path.join(OUT, "manifest.json"), "w", encoding="utf-8", newline="\n") as fh:
        json.dump(manifest, fh, indent=1, ensure_ascii=False)
        fh.write("\n")
    print("assets:", len(manifest["assets"]), "total bytes:", manifest["total_bytes"])

if __name__ == "__main__":
    sys.exit(main())
