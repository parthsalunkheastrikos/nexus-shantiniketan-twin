#!/usr/bin/env bash
# photo | render | 50% overlay at the solved cameras. Local review only: contains reference photos, never publish.
# usage: bash blender/compare.sh <round> int05 int08 ...
cd "$(dirname "$0")/.."
r=$1; shift
mkdir -p blender/previews/interior
for k in "$@"; do
  f=$(ls refs/interior/${k}_* refs/interior2/${k}_* 2>/dev/null | head -1)
  v=blender/previews/view_$k.jpg
  s=$(magick identify -format '%wx%h' "$v")
  a="+append"; [[ ${s%x*} -gt ${s#*x} ]] && a="-append"
  magick "$f" -resize "$s!" "$v" \( "$f" -resize "$s!" "$v" -compose blend -define compose:args=50 -composite \) $a -quality 88 "blender/previews/interior/${k}_r$r.jpg"
done
