#!/usr/bin/env bash
set -euo pipefail

# Lock USB UVC webcam (/dev/video0) to 640x360 with manual exposure, focus, and WB.
# Usage: ./lock_webcam.sh [/dev/video0] [exposure_abs] [wb_temp]

DEV="${1:-/dev/video0}"
EXPOSURE="${2:-150}"
WB_TEMP="${3:-4500}"

if [[ ! -e "$DEV" ]]; then
  echo "Video device not found: $DEV"
  exit 1
fi

v4l2-ctl -d "$DEV" --set-fmt-video=width=640,height=360,pixelformat=MJPG
v4l2-ctl -d "$DEV" --set-parm=30

# Disable auto-exposure (1 = manual mode on most UVC webcams) and set fixed exposure
v4l2-ctl -d "$DEV" --set-ctrl=auto_exposure=1 || true
v4l2-ctl -d "$DEV" --set-ctrl="exposure_time_absolute=${EXPOSURE}" || true

# Disable autofocus and white balance auto if supported by the webcam
v4l2-ctl -d "$DEV" --set-ctrl=focus_automatic_continuous=0 || true
v4l2-ctl -d "$DEV" --set-ctrl=white_balance_automatic=0 || true
v4l2-ctl -d "$DEV" --set-ctrl="white_balance_temperature=${WB_TEMP}" || true

echo "Locked ${DEV} at 640x360 (exposure=${EXPOSURE}, wb_temp=${WB_TEMP}K)."
