#!/usr/bin/env bash
set -euo pipefail

# Compress a trained 3DGS .ply into a chunked .sog LOD dataset (lod-meta.json)
# tuned for the 13.25 x 30 ft (~4.04 x 9.14 m) room using --lod-chunk-extent 6.
#
# Usage: ./build_sog.sh <input.ply> [output_dir] [scale] [rot_xyz_deg] [trans_xyz]

INPUT_PLY="${1:-}"
OUT_DIR="${2:-../web_viewer/public/scene}"
SCALE="${3:-1.0}"
ROT="${4:-0,0,0}"
TRANS="${5:-0,0,0}"

if [[ -z "$INPUT_PLY" || ! -f "$INPUT_PLY" ]]; then
  echo "Usage: $0 <input.ply> [output_dir] [scale] [rot_xyz_deg] [trans_xyz]"
  exit 1
fi

mkdir -p "$OUT_DIR"

npx --yes @playcanvas/splat-transform "$INPUT_PLY" \
  -s "$SCALE" \
  -r "$ROT" \
  -t "$TRANS" \
  "${OUT_DIR}/lod-meta.json" \
  --lod-chunk-extent 6 \
  --lod-chunk-count 512 \
  --lod-chunk-min 8

echo "Chunked .sog scene written to ${OUT_DIR}/lod-meta.json"
