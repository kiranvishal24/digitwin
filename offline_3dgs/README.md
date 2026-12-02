# Offline 3DGS Scene Build (`13.25 x 30 ft` / `4.04 x 9.14 m` Room)

## 1. Extract Frames
```bash
chmod +x extract_frames.sh run_colmap.sh build_sog.sh
./extract_frames.sh /path/to/room_capture.mp4 ./frames
```
Review `./frames` and delete any motion-blurred turn frames (target ~400–480 sharp frames).

## 2. Run COLMAP SfM
```bash
./run_colmap.sh ./frames ./colmap_ws
```

## 3. Train 3DGS
Train on your desktop/cloud GPU (e.g. `gsplat` or Nerfstudio `splatfacto`) using `./colmap_ws` and export `point_cloud.ply`.

## 4. Compute Metric Scale & ROS `/map` Alignment
Create `calibration_points.json` with at least 3 corresponding 3D points (floor scale markers / wall stickers) in COLMAP coordinates and measured ROS `/map` metric coordinates (`1.0 unit = 1.0 m`), then run:
```bash
python3 compute_metric_transform.py --config calibration_points.json
```

## 5. Export Chunked `.sog` (`--lod-chunk-extent 6`)
```bash
./build_sog.sh /path/to/point_cloud.ply ../web_viewer/public/scene <scale> <rx,ry,rz> <tx,ty,tz>
```
This writes `../web_viewer/public/scene/lod-meta.json` and the `.sog` chunks directly where `web_viewer` serves them.
