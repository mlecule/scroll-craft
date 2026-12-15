#!/bin/sh
# Original scroll-scrub clips made from the CC0 photos (zoom + cross-dissolve). Every frame is a keyframe (-g 1) so the page can scrub it.
# Run through Docker:  docker run --rm -v "<repo>/showcase/assets:/w" --entrypoint sh linuxserver/ffmpeg /w/../tools/make-videos.sh
set -e
cd /w
mk() { # out img1 img2 img3
  out=$1; shift
  for n in 1 2 3; do
    eval img=\$$n
  done
  ffmpeg -loglevel error -y \
   -i photos/$1.jpg -i photos/$2.jpg -i photos/$3.jpg \
   -filter_complex "\
[0:v]scale=2400:-2,zoompan=z='1+0.30*on/59':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=60:s=960x540:fps=15,setsar=1[a];\
[1:v]scale=2400:-2,zoompan=z='1.30-0.30*on/59':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=60:s=960x540:fps=15,setsar=1[b];\
[2:v]scale=2400:-2,zoompan=z='1+0.30*on/59':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=60:s=960x540:fps=15,setsar=1[c];\
[a][b]xfade=transition=fade:duration=1:offset=3[ab];[ab][c]xfade=transition=fade:duration=1:offset=6[v]" \
   -map "[v]" -c:v libx264 -g 1 -crf 24 -pix_fmt yuv420p -movflags +faststart -an videos/$out.mp4
}
mkdir -p videos
mk auto-dolly auto-hero auto-wheel auto-white
mk summit-ascent adv-ridge adv-summit adv-peyto
mk resort-drift hotel-infinity hotel-palms hotel-sunset
ffmpeg -loglevel error -y -i videos/auto-dolly.mp4 -frames:v 1 -q:v 4 videos/auto-dolly-poster.jpg
ffmpeg -loglevel error -y -i videos/summit-ascent.mp4 -frames:v 1 -q:v 4 videos/summit-ascent-poster.jpg
ffmpeg -loglevel error -y -i videos/resort-drift.mp4 -frames:v 1 -q:v 4 videos/resort-drift-poster.jpg
ls -la videos
