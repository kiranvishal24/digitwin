# Industrial Digital Twin (`digitwin`)

3D Gaussian Splatting (`.sog`) Digital Twin for a `13.25 × 30 ft` (`4.04 × 9.14 m`) room driven by live 2D LiDAR (`/scan`) and USB webcam (`/image_raw`) feeds from an **NVIDIA Jetson Orin Nano 8GB** (ROS 2 Humble).

## Repository Layout
- `offline_3dgs/` — Frame extraction (`ffmpeg`), COLMAP SfM, metric scale/alignment (`1.0 unit = 1.0 m`), and chunked `.sog` export (`--lod-chunk-extent 6`).
- `jetson_ros2/` — Webcam lock (`640x360`), `slam_toolbox` config, ROS 2 launch (`ld08_driver`, `v4l2_camera`, `rosbridge_websocket`, `web_video_server`), and pixel-to-3D metric projector.
- `web_viewer/` — PlayCanvas WebGPU/WebGL2 Digital Twin viewer with 1st-person AMR vs. Free-Orbit camera modes, live webcam PiP, `/scan` floor overlay, 3D markers, and Phase 2-ready JSON work-order logging.
- `AMR-Sensor-Fusion-and-SLAM-Dashboard/` — Cloned edge sensor fusion & `ld08_driver` repository (`Prashy06/AMR-Sensor-Fusion-and-SLAM-Dashboard`).
- `references/splat-walk/` — Reference PlayCanvas `.sog` viewer (`willeastcott/splat-walk`, sample scene assets omitted).
