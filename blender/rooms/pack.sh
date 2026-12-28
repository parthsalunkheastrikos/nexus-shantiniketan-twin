#!/usr/bin/env bash
# Compress raw room GLBs (short path, no spaces) into app/public/models.
# usage: bash blender/rooms/pack.sh            every room_*.glb in the raw folder
#        bash blender/rooms/pack.sh room_FOX
set -e
RAW=/c/dev/tmp/nexus-rooms
OUT="$(cd "$(dirname "$0")/../.." && pwd)/app/public/models"
G="npx -y @gltf-transform/cli"
cd "$RAW"
names=("$@")
[[ $# -gt 0 ]] || for f in room_*.glb; do names+=("${f%.glb}"); done
for f in "${names[@]}"; do
  $G dedup "$f.glb" t1.glb >/dev/null
  $G webp t1.glb t2.glb --quality 80 >/dev/null
  $G meshopt t2.glb t3.glb --level medium --quantize-position 16 --quantize-normal 10 --quantize-texcoord 16 >/dev/null
  cp t3.glb "$OUT/$f.glb"
  echo "$f $(stat -c %s "$f.glb") -> $(stat -c %s t3.glb)"
done
rm -f t1.glb t2.glb t3.glb
