#!/usr/bin/env bash
set -euo pipefail

# Run COLMAP SfM on extracted room frames with locked 1x camera intrinsics.
# Usage: ./run_colmap.sh [frames_dir] [workspace_dir]

FRAMES_DIR="${1:-./frames}"
WORK_DIR="${2:-./colmap_ws}"

if [[ ! -d "$FRAMES_DIR" ]]; then
  echo "Frames directory not found: $FRAMES_DIR"
  exit 1
fi

mkdir -p "$WORK_DIR/sparse"
DB_PATH="${WORK_DIR}/database.db"

colmap feature_extractor \
  --database_path "$DB_PATH" \
  --image_path "$FRAMES_DIR" \
  --ImageReader.single_camera 1 \
  --ImageReader.camera_model OPENCV

# Exhaustive matcher is reliable for ~400-480 frames in a single 13.25 x 30 ft room
# and ensures loop closure across Perimeter, Serpentine, and AMR-Height passes.
colmap exhaustive_matcher \
  --database_path "$DB_PATH"

colmap mapper \
  --database_path "$DB_PATH" \
  --image_path "$FRAMES_DIR" \
  --output_path "${WORK_DIR}/sparse"

echo "COLMAP reconstruction complete: ${WORK_DIR}/sparse/0"
echo "Train 3DGS (e.g., gsplat / nerfstudio splatfacto) and export point_cloud.ply."
