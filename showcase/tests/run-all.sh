#!/bin/bash
# Evidence run over every showcase page: node + Edge, three viewports, several animation positions, JPEG output.
#   bash showcase/tests/run-all.sh <outdir> [base-url] [positions]
OUT=${1:?outdir}; BASE=${2:-http://wordpress-plugin-lab.local}; AT=${3:-0.1,0.5,0.9}
for p in "" plugins/ plugins/scroll-craft/ about/ plugins/scroll-craft/automotive/ plugins/scroll-craft/architecture/ plugins/scroll-craft/adventure/ plugins/scroll-craft/technology/ plugins/scroll-craft/fitness/ plugins/scroll-craft/hospitality/; do
  node "$(dirname "$0")/shoot.mjs" "$BASE/$p" "$OUT" --vp all --at "$AT" --fmt jpg 2>&1 | sed "s|^|$p |"
done
