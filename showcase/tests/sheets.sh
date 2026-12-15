#!/bin/bash
# Contact sheets from an evidence run: bash showcase/tests/sheets.sh <evidence dir> <out dir>
EV=${1:?evidence dir}; OUT=${2:?out dir}; mkdir -p "$OUT"; HERE="$(cd "$(dirname "$0")" && pwd)"; OUT="$(mkdir -p "$OUT" && cd "$OUT" && pwd)"; M="node $HERE/montage.mjs"
cd "$EV" || exit 1
for slug in $(ls *-desktop-s0-010.jpg | sed 's/-desktop-s0-010.jpg//'); do
  short=$(echo "$slug" | sed 's/^plugins_scroll-craft_//; s/^plugins_scroll-craft$/scroll-craft-hub/; s/^plugins$/plugins/')
  # desktop: three progress positions per section (10 %, 50 %, 90 %), one row per section
  $M "$OUT/$short-desktop.jpg" 3 440 $(ls $slug-desktop-s*-0*.jpg | sort -V)
  # tablet and mobile: the 50 % position of every section
  t=$(ls $slug-tablet-s*-050.jpg 2>/dev/null | sort -V); [ -n "$t" ] && $M "$OUT/$short-tablet.jpg" 6 220 $t
  m=$(ls $slug-mobile-s*-050.jpg 2>/dev/null | sort -V); [ -n "$m" ] && $M "$OUT/$short-mobile.jpg" 8 165 $m
done
