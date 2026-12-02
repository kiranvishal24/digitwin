#!/usr/bin/env python3
"""
Project a 2D webcam pixel (u, v) into 3D metric coordinates (x, y, z) in ROS /map
using camera intrinsics K, AMR pose (x, y, yaw), mounted height, and optional /scan ray.
"""

from dataclasses import dataclass
import math
from typing import Optional, Sequence, Tuple


@dataclass(frozen=True)
class CameraIntrinsics:
    fx: float
    fy: float
    cx: float
    cy: float


@dataclass(frozen=True)
class AmrPose2D:
    x: float
    y: float
    yaw: float  # radians in ROS /map


def pixel_to_world_ray(
    u: float,
    v: float,
    intrinsics: CameraIntrinsics,
    pose: AmrPose2D,
    cam_x_offset_m: float = 0.10,
    cam_height_m: float = 0.40,
) -> Tuple[Tuple[float, float, float], Tuple[float, float, float]]:
    """
    Compute ray origin and unit direction in ROS /map (X forward, Y left, Z up)
    assuming level camera mount (0 deg pitch/roll) facing along +X_base.
    """
    # Optical frame: +Z_opt forward, +X_opt right, +Y_opt down
    x_opt = (u - intrinsics.cx) / intrinsics.fx
    y_opt = (v - intrinsics.cy) / intrinsics.fy
    z_opt = 1.0

    # Convert optical frame -> base_link frame (+X forward, +Y left, +Z up)
    dx_base = z_opt
    dy_base = -x_opt
    dz_base = -y_opt

    norm = math.sqrt(dx_base ** 2 + dy_base ** 2 + dz_base ** 2)
    dx_base /= norm
    dy_base /= norm
    dz_base /= norm

    cos_y = math.cos(pose.yaw)
    sin_y = math.sin(pose.yaw)

    ox = pose.x + cam_x_offset_m * cos_y
    oy = pose.y + cam_x_offset_m * sin_y
    oz = cam_height_m

    dx = dx_base * cos_y - dy_base * sin_y
    dy = dx_base * sin_y + dy_base * cos_y
    dz = dz_base
    return (ox, oy, oz), (dx, dy, dz)


def project_pixel_to_3d(
    u: float,
    v: float,
    intrinsics: CameraIntrinsics,
    pose: AmrPose2D,
    cam_x_offset_m: float = 0.10,
    cam_height_m: float = 0.40,
    scan_ranges: Optional[Sequence[float]] = None,
    scan_angle_min: float = 0.0,
    scan_angle_increment: float = 0.0,
) -> Optional[Tuple[float, float, float]]:
    """
    Intersect the camera ray with either the nearest valid LiDAR range in that bearing
    or the floor plane (z = 0.0) when pointing downward.
    """
    origin, direction = pixel_to_world_ray(
        u, v, intrinsics, pose, cam_x_offset_m, cam_height_m
    )
    ox, oy, oz = origin
    dx, dy, dz = direction

    # Try LiDAR range intersection first if /scan data is provided
    if scan_ranges and scan_angle_increment > 0.0:
        bearing_world = math.atan2(dy, dx)
        bearing_base = math.atan2(
            math.sin(bearing_world - pose.yaw), math.cos(bearing_world - pose.yaw)
        )
        idx = int(round((bearing_base - scan_angle_min) / scan_angle_increment))
        if 0 <= idx < len(scan_ranges):
            r = scan_ranges[idx]
            if math.isfinite(r) and 0.12 <= r <= 12.0:
                horiz = math.hypot(dx, dy)
                if horiz > 1e-4:
                    t = r / horiz
                    return (ox + t * dx, oy + t * dy, max(0.0, oz + t * dz))

    # Fallback: intersect with floor plane z = 0
    if dz < -1e-4:
        t = -oz / dz
        return (ox + t * dx, oy + t * dy, 0.0)

    return None
