#!/usr/bin/env bash
set -euo pipefail

# Extract ~400-480 frames at 2 FPS from the 3.5-4 min 1080p30 capture video.
# Usage: ./extract_frames.sh <input_video.mp4> [output_dir]

VIDEO_PATH="${1:-}"
OUT_DIR="${2:-./frames}"

if [[ -z "$VIDEO_PATH" || ! -f "$VIDEO_PATH" ]]; then
  echo "Usage: $0 <input_video.mp4> [output_dir]"
  exit 1
fi

mkdir -p "$OUT_DIR"
ffmpeg -hide_banner -loglevel warning -stats \
  -i "$VIDEO_PATH" \
  -vf "fps=2" \
  -q:v 2 \
  "${OUT_DIR}/frame_%04d.jpg"

COUNT=$(find "$OUT_DIR" -maxdepth 1 -name 'frame_*.jpg' | wc -l)
echo "Extracted ${COUNT} frames to ${OUT_DIR}."
echo "Next: inspect ${OUT_DIR} and delete any motion-blurred turn frames before running ./run_colmap.sh."
