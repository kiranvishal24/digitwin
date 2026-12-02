/**
 * Metric coordinate utilities between ROS 2 /map (X forward, Y left, Z up)
 * and PlayCanvas (X right, Y up, -Z forward), at 1.0 unit = 1.0 m.
 */

export const ROOM_WIDTH_M = 4.0386;  // 13.25 ft
export const ROOM_LENGTH_M = 9.1440; // 30.00 ft

/** Convert ROS 2 (x, y, z) meters to PlayCanvas [x, y, z] meters. */
export function rosToPlayCanvas(xRos, yRos, zRos = 0) {
  return [-yRos, zRos, -xRos];
}

/** Convert PlayCanvas (x, y, z) meters to ROS 2 [x, y, z] meters. */
export function playCanvasToRos(xPc, yPc, zPc) {
  return [-zPc, -xPc, yPc];
}

/** Convert ROS yaw (radians, CCW from +X) to PlayCanvas Y-rotation (degrees). */
export function rosYawToPlayCanvasDeg(yawRad) {
  return (yawRad * 180) / Math.PI;
}

/** Extract 2D yaw (radians) from a ROS geometry_msgs/Quaternion. */
export function quatToYaw(q) {
  const sinyCosp = 2 * (q.w * q.z + q.x * q.y);
  const cosyCosp = 1 - 2 * (q.y * q.y + q.z * q.z);
  return Math.atan2(sinyCosp, cosyCosp);
}
