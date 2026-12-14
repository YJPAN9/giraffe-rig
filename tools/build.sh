#!/bin/sh
# Baut Modell, Rig und Vorschaubilder neu.
#   1. Sculta:  source/giraffe.sculta  -> models/giraffe.glb + images/giraffe.png
#   2. BoneDry: source/giraffe_rig.bd  -> models/giraffe_rigged.glb + images/giraffe_rig.png
#   3. Node:    Gelenke aus der .bd    -> models/giraffe_rig.json (fuer die Website)
set -eu
ROOT=$(cd "$(dirname "$0")/.." && pwd)
SCULTA=${SCULTA:-$(command -v sculta || echo "$HOME/.local/bin/sculta")}
BONEDRY=${BONEDRY:-$(command -v bonedry || echo "$HOME/.local/bin/bonedry")}

cd "$ROOT"
"$SCULTA" eval --strict --scene \
  --out models/giraffe.glb --render images/giraffe.png --size 768 \
  source/giraffe.sculta

# BoneDry loest load("../models/...") relativ zur .bd-Datei auf
cd "$ROOT/source"
"$BONEDRY" eval --strict giraffe_rig.bd \
  --out ../models/giraffe_rigged.glb --out ../images/giraffe_rig.png > /dev/null

cd "$ROOT"
node tools/extract-rig.mjs source/giraffe_rig.bd models/giraffe_rig.json
echo "fertig."
