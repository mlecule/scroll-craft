#!/usr/bin/env python3
"""Chooses the most informative of the four frames per template (most edge detail: text and pictures, not an empty background)
and writes assets/demo/thumbs/<id>.webp at 480x270. python tools/pick-template-thumbs.py <frames-dir>"""
import os, sys
from PIL import Image, ImageFilter, ImageStat
src = sys.argv[1]
out = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "wordpress", "scroll-craft-wp", "assets", "demo", "thumbs")
os.makedirs(out, exist_ok=True)
best = {}
for f in sorted(os.listdir(src)):
    if not f.endswith(".png"):
        continue
    tid = f.split("__")[0]
    im = Image.open(os.path.join(src, f)).convert("RGB")
    score = ImageStat.Stat(im.convert("L").filter(ImageFilter.FIND_EDGES)).mean[0]
    if tid not in best or score > best[tid][0]:
        best[tid] = (score, im, f)
total = 0
for tid, (s, im, f) in best.items():
    im = im.resize((480, 270), Image.LANCZOS)
    p = os.path.join(out, tid + ".webp")
    im.save(p, "WEBP", quality=62, method=6)
    total += os.path.getsize(p)
    print(tid, f, round(s, 1), os.path.getsize(p))
print("thumbs", len(best), "bytes", total)
