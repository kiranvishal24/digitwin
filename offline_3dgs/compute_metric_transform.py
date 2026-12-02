#!/usr/bin/env python3
"""
Compute metric scale (1.0 unit = 1.0 m) and rigid alignment from COLMAP coordinates
to the Digital Twin room frame (and ROS 2 /map) using measured floor/wall markers.

Usage:
  python3 compute_metric_transform.py --config calibration_points.json
"""

import argparse
import json
import math
from pathlib import Path
from typing import List, Tuple

import numpy as np


ROOM_WIDTH_M = 4.0386   # 13.25 ft
ROOM_LENGTH_M = 9.1440  # 30.00 ft


def kabsch_similarity(
    src: np.ndarray, dst: np.ndarray
) -> Tuple[float, np.ndarray, np.ndarray]:
    """Solve dst ≈ scale * (R @ src) + t using Umeyama's method."""
    if src.shape != dst.shape or src.shape[0] < 3:
        raise ValueError("Need at least 3 corresponding 3D points with matching shape.")

    src_mean = src.mean(axis=0)
    dst_mean = dst.mean(axis=0)
    src_c = src - src_mean
    dst_c = dst - dst_mean

    src_var = np.mean(np.sum(src_c ** 2, axis=1))
    cov = (dst_c.T @ src_c) / src.shape[0]
    u, d, vt = np.linalg.svd(cov)

    s_mat = np.eye(3)
    if np.linalg.det(u) * np.linalg.det(vt) < 0:
        s_mat[2, 2] = -1.0

    r = u @ s_mat @ vt
    scale = float(np.trace(np.diag(d) @ s_mat) / src_var)
    t = dst_mean - scale * (r @ src_mean)
    return scale, r, t


def rotation_matrix_to_euler_xyz_deg(r: np.ndarray) -> List[float]:
    """Convert 3x3 rotation matrix to XYZ Euler angles in degrees."""
    sy = math.sqrt(r[0, 0] ** 2 + r[1, 0] ** 2)
    singular = sy < 1e-6
    if not singular:
        x = math.atan2(r[2, 1], r[2, 2])
        y = math.atan2(-r[2, 0], sy)
        z = math.atan2(r[1, 0], r[0, 0])
    else:
        x = math.atan2(-r[1, 2], r[1, 1])
        y = math.atan2(-r[2, 0], sy)
        z = 0.0
    return [math.degrees(x), math.degrees(y), math.degrees(z)]


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Compute metric scale and rigid alignment for 3DGS -> PlayCanvas/ROS."
    )
    parser.add_argument(
        "--config",
        type=Path,
        required=True,
        help="JSON file with colmap_points and metric_points_ros ([[x,y,z], ...]).",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=Path("metric_transform.json"),
        help="Output transform JSON path.",
    )
    args = parser.parse_args()

    data = json.loads(args.config.read_text(encoding="utf-8"))
    src = np.asarray(data["colmap_points"], dtype=np.float64)
    dst = np.asarray(data["metric_points_ros"], dtype=np.float64)

    scale, r, t = kabsch_similarity(src, dst)
    aligned = (scale * (r @ src.T)).T + t
    rmse_m = float(np.sqrt(np.mean(np.sum((aligned - dst) ** 2, axis=1))))
    euler_deg = rotation_matrix_to_euler_xyz_deg(r)

    result = {
        "room_dimensions_m": {"width": ROOM_WIDTH_M, "length": ROOM_LENGTH_M},
        "scale_to_meters": scale,
        "rotation_matrix": r.tolist(),
        "euler_xyz_deg": euler_deg,
        "translation_m": t.tolist(),
        "alignment_rmse_m": rmse_m,
    }
    args.out.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(f"Saved metric transform to {args.out} (RMSE: {rmse_m:.4f} m, scale: {scale:.6f})")
    print(
        "splat-transform flags:",
        f"-s {scale:.6f}",
        f"-r {euler_deg[0]:.3f},{euler_deg[1]:.3f},{euler_deg[2]:.3f}",
        f"-t {t[0]:.4f},{t[1]:.4f},{t[2]:.4f}",
    )


if __name__ == "__main__":
    main()
