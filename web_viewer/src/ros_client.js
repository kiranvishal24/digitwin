import { quatToYaw } from './coord_utils.js';

/**
 * Lightweight rosbridge_websocket client for /scan and /tf,
 * with a built-in local simulation mode when the Jetson is offline.
 */
export class RosTelemetryClient {
  constructor({ onPose, onScan, onStatus }) {
    this.onPose = onPose;
    this.onScan = onScan;
    this.onStatus = onStatus;
    this.ws = null;
    this.simTimer = null;
    this.simT = 0;
  }

  connect(host) {
    this.stopSim();
    this.disconnect();
    const url = `ws://${host}:9090`;
    this.onStatus?.(false, `Connecting to ${url}…`);

    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.onStatus?.(true, `Connected to ${host}`);
      ws.send(JSON.stringify({ op: 'subscribe', topic: '/scan', type: 'sensor_msgs/LaserScan' }));
      ws.send(JSON.stringify({ op: 'subscribe', topic: '/tf', type: 'tf2_msgs/TFMessage' }));
    };

    ws.onmessage = (evt) => {
      const msg = JSON.parse(evt.data);
      if (msg.topic === '/scan' && msg.msg) {
        this.onScan?.(msg.msg);
      } else if (msg.topic === '/tf' && msg.msg?.transforms) {
        for (const tf of msg.msg.transforms) {
          if (tf.child_frame_id === 'base_link' || tf.child_frame_id === 'odom') {
            const t = tf.transform.translation;
            const r = tf.transform.rotation;
            this.onPose?.({ x: t.x, y: t.y, yaw: quatToYaw(r) });
          }
        }
      }
    };

    ws.onerror = () => this.onStatus?.(false, 'ROSbridge error');
    ws.onclose = () => this.onStatus?.(false, 'Disconnected');
  }

  disconnect() {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  startSim() {
    this.disconnect();
    this.stopSim();
    this.onStatus?.(false, 'Simulating AMR pose & LD-08 /scan');
    this.simTimer = setInterval(() => {
      this.simT += 0.1;
      const x = 1.8 * Math.sin(this.simT * 0.25);
      const y = 0.6 * Math.cos(this.simT * 0.18);
      const yaw = Math.sin(this.simT * 0.15) * 0.6;
      this.onPose?.({ x, y, yaw });

      // Generate synthetic 360-deg LD-08 scan against 4.04 x 9.14 m room walls
      const count = 180;
      const ranges = new Array(count);
      const angleMin = 0;
      const angleIncrement = (2 * Math.PI) / count;
      for (let i = 0; i < count; i++) {
        const a = yaw + angleMin + i * angleIncrement;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const tx = ca > 1e-4 ? (4.57 - x) / ca : ca < -1e-4 ? (-4.57 - x) / ca : 99;
        const ty = sa > 1e-4 ? (2.02 - y) / sa : sa < -1e-4 ? (-2.02 - y) / sa : 99;
        ranges[i] = Math.max(0.15, Math.min(tx, ty, 12.0));
      }
      this.onScan?.({ angle_min: angleMin, angle_increment: angleIncrement, ranges });
    }, 100);
  }

  stopSim() {
    if (this.simTimer) {
      clearInterval(this.simTimer);
      this.simTimer = null;
    }
  }
}
