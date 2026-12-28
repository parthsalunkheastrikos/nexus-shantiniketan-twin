#!/usr/bin/env bash
# Compress raw level GLBs (short path, no spaces) into app/public/models and refresh manifest.json.
# usage: bash blender/pack.sh UG FF ...
set -e
RAW=/c/dev/tmp/nexus-raw
OUT="$(cd "$(dirname "$0")/.." && pwd)/app/public/models"
G="npx -y @gltf-transform/cli"
cd "$RAW"
for k in "$@"; do
  f=$k; [[ $k == kit ]] || f=level_$k
  $G dedup "$f.glb" t1.glb >/dev/null
  $G webp t1.glb t2.glb --quality 80 >/dev/null
  $G meshopt t2.glb t3.glb --level medium --quantize-position 16 --quantize-normal 10 --quantize-texcoord 16 >/dev/null
  cp t3.glb "$OUT/$f.glb"
  echo "$f $(stat -c %s "$f.glb") -> $(stat -c %s t3.glb)"
done
rm -f t1.glb t2.glb t3.glb
python "$OUT/../../../blender/make_manifest.py" "$(cygpath -w "$RAW")" "$(cygpath -w "$OUT")"
