# Jetson Orin Nano 8GB — ROS 2 Humble Streaming Pipeline

This directory complements `../AMR-Sensor-Fusion-and-SLAM-Dashboard` by streaming live sensor data over Wi-Fi to the laptop/desktop browser hosting the 3DGS Digital Twin viewer (keeping the browser off the Jetson HDMI output to preserve GPU RAM).

## 1. Install ROS 2 Packages on Jetson
```bash
sudo apt update
sudo apt install -y \
  ros-humble-slam-toolbox \
  ros-humble-v4l2-camera \
  ros-humble-rosbridge-server \
  ros-humble-web-video-server \
  v4l-utils
```
Build `ld08_driver` from `../AMR-Sensor-Fusion-and-SLAM-Dashboard/src/ld08_driver` in your `ros2_ws`.

## 2. Lock Webcam Settings (`640x360`)
```bash
chmod +x lock_webcam.sh
./lock_webcam.sh /dev/video0 150 4500
```

## 3. Launch Telemetry & Video Streams
Pass your tape-measured floor-to-lens heights (in meters):
```bash
ros2 launch ./launch/digital_twin_stream.launch.py \
  lidar_height_m:=0.22 \
  camera_height_m:=0.40 \
  camera_x_offset_m:=0.10
```
- **WebSocket (ROSbridge):** `ws://<JETSON_IP>:9090` (`/scan`, `/tf`, `/map`, `/camera_info`)
- **Webcam MJPEG Stream:** `http://<JETSON_IP>:8080/stream?topic=/image_raw`
