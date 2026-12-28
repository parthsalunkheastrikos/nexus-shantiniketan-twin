#!/usr/bin/env bash
# One Blender at a time: this laptop has 15 GB RAM and a 6 GB GPU, and two builders share it.
# usage: bash blender/run.sh script.py [args...]
LOCK="$(dirname "$0")/.lock"
B="/c/Program Files/Blender Foundation/Blender 5.3/blender.exe"
for _ in $(seq 1 900); do
  if mkdir "$LOCK" 2>/dev/null; then
    trap 'rmdir "$LOCK"' EXIT
    script="$1"; shift
    "$B" -b --factory-startup -P "$script" -- "$@"
    exit $?
  fi
  sleep 2
done
echo "Blender lock still held after 30 minutes: $LOCK" >&2
exit 1
