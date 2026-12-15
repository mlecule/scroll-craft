#!/bin/sh
# Re-encode a video so it scrubs smoothly when Scroll Craft ties it to scrolling. Runs on YOUR computer; nothing is uploaded.
#   sh tools/optimise-scroll-video.sh input.mov [output.mp4] [width] [fps]
# Needs ffmpeg (https://ffmpeg.org). No ffmpeg installed? Use Docker instead (the folder holding the file is mounted read/write):
#   docker run --rm -v "$PWD:/w" -w /w --entrypoint sh linuxserver/ffmpeg tools/optimise-scroll-video.sh input.mov
# Why these settings are in docs/VIDEO-GUIDE.md: a keyframe every 8 frames made seeking about eight times faster than a normal
# encode (4.4 ms against 33.7 ms) for about the same file size (measured, see showcase/docs/FINDINGS.md).
set -e
in=$1; out=${2:-"${1%.*}-scroll.mp4"}; width=${3:-1280}; fps=${4:-24}
[ -n "$in" ] || { echo "usage: optimise-scroll-video.sh input [output.mp4] [width=1280] [fps=24]"; exit 2; }
command -v ffmpeg >/dev/null || { echo "ffmpeg not found (see the comment at the top for the Docker alternative)"; exit 1; }
ffmpeg -hide_banner -loglevel error -y -i "$in" \
  -vf "scale='min($width,iw)':-2,fps=$fps" \
  -c:v libx264 -preset slow -crf 25 -g 8 -keyint_min 8 -sc_threshold 0 -pix_fmt yuv420p \
  -an -movflags +faststart "$out"
poster="${out%.*}-poster.jpg"
ffmpeg -hide_banner -loglevel error -y -i "$out" -frames:v 1 -q:v 3 "$poster"
size=$(wc -c < "$out"); dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$out" 2>/dev/null || echo "?")
echo "video:  $out  ($((size / 1048576)) MB, ${dur}s)"
echo "poster: $poster  (upload this as the cover picture)"
[ "$size" -gt 15000000 ] && echo "Note: over 15 MB. Shorten the clip, lower the width (3rd argument) or the frame rate (4th)."
exit 0
