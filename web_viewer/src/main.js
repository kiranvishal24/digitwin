import * as pc from 'playcanvas';
import {
  ROOM_LENGTH_M,
  ROOM_WIDTH_M,
  playCanvasToRos,
  rosToPlayCanvas,
  rosYawToPlayCanvasDeg,
} from './coord_utils.js';
import { RosTelemetryClient } from './ros_client.js';
import { WorkOrderStore } from './work_orders.js';

const SCENE_URL = new URLSearchParams(location.search).get('scene') ?? './scene/lod-meta.json';
const CAM_HEIGHT_M = 0.40;

const canvas = document.getElementById('canvas');
const sceneStatus = document.getElementById('scene-status');
const rosDot = document.getElementById('ros-dot');
const poseReadout = document.getElementById('pose-readout');
const webcamPip = document.getElementById('webcam-pip');
const pipStatus = document.getElementById('pip-status');
const jetsonHostInput = document.getElementById('jetson-host');
const btnConnect = document.getElementById('btn-connect');
const btnSim = document.getElementById('btn-sim');
const btnCamMode = document.getElementById('btn-cam-mode');
const btnExportWo = document.getElementById('btn-export-wo');

const device = await pc.createGraphicsDevice(canvas, {
  deviceTypes: [pc.DEVICETYPE_WEBGPU, pc.DEVICETYPE_WEBGL2],
  antialias: true,
  alpha: false,
  powerPreference: 'high-performance',
});

const opts = new pc.AppOptions();
opts.graphicsDevice = device;
opts.componentSystems = [
  pc.CameraComponentSystem,
  pc.LightComponentSystem,
  pc.RenderComponentSystem,
  pc.GSplatComponentSystem,
];
opts.resourceHandlers = [pc.GSplatHandler, pc.TextureHandler, pc.JsonHandler];
opts.mouse = new pc.Mouse(canvas);

const app = new pc.AppBase(canvas);
app.init(opts);
app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
app.setCanvasResolution(pc.RESOLUTION_AUTO);
app.start();

// Light for AMR proxy, LiDAR points, and 3D work-order pins
const light = new pc.Entity('sun');
light.addComponent('light', { type: 'directional', intensity: 1.2 });
light.setEulerAngles(45, 30, 0);
app.root.addChild(light);

// Camera
const camera = new pc.Entity('camera');
camera.addComponent('camera', {
  clearColor: new pc.Color(0.05, 0.07, 0.09),
  fov: 55,
  nearClip: 0.05,
  farClip: 100,
});
app.root.addChild(camera);

// Reference metric floor outline (4.04 x 9.14 m)
const floor = new pc.Entity('room-floor');
floor.addComponent('render', { type: 'box' });
floor.setLocalScale(ROOM_WIDTH_M, 0.02, ROOM_LENGTH_M);
floor.setPosition(0, -0.01, 0);
const floorMat = new pc.StandardMaterial();
floorMat.diffuse = new pc.Color(0.12, 0.15, 0.2);
floorMat.update();
floor.render.material = floorMat;
app.root.addChild(floor);

// AMR proxy entity
const amrEntity = new pc.Entity('amr');
amrEntity.addComponent('render', { type: 'box' });
amrEntity.setLocalScale(0.35, 0.25, 0.45);
amrEntity.setPosition(0, 0.125, 0);
const amrMat = new pc.StandardMaterial();
amrMat.diffuse = new pc.Color(0.2, 0.65, 1.0);
amrMat.emissive = new pc.Color(0.05, 0.2, 0.4);
amrMat.update();
amrEntity.render.material = amrMat;
app.root.addChild(amrEntity);

// Pool of 360 LiDAR floor-plane spheres
const lidarPool = [];
const lidarMat = new pc.StandardMaterial();
lidarMat.diffuse = new pc.Color(0.2, 1.0, 0.45);
lidarMat.emissive = new pc.Color(0.1, 0.8, 0.3);
lidarMat.update();

function ensureLidarPool(n) {
  while (lidarPool.length < n) {
    const p = new pc.Entity();
    p.addComponent('render', { type: 'sphere' });
    p.setLocalScale(0.05, 0.05, 0.05);
    p.render.material = lidarMat;
    p.enabled = false;
    app.root.addChild(p);
    lidarPool.push(p);
  }
}

// Load streamed .sog (lod-meta.json) if present
const asset = new pc.Asset('room-3dgs', 'gsplat', { url: SCENE_URL });
app.assets.add(asset);
asset.ready(() => {
  const splat = new pc.Entity('splat');
  splat.addComponent('gsplat', { asset, unified: true });
  app.root.addChild(splat);
  sceneStatus.textContent = '3DGS .sog scene loaded (1 unit = 1 m)';
});
asset.on('error', () => {
  sceneStatus.textContent = 'No .sog scene at ./scene/lod-meta.json — showing metric room grid';
});
app.assets.load(asset);

// Camera state: 'orbit' vs 'amr' (1st-person AMR webcam POV)
let camMode = 'orbit';
let orbitYaw = 35;
let orbitPitch = -30;
let orbitDist = 8.5;
let currentPose = { x: 0, y: 0, yaw: 0 };

function updateCamera() {
  if (camMode === 'amr') {
    const [px, py, pz] = rosToPlayCanvas(currentPose.x, currentPose.y, CAM_HEIGHT_M);
    camera.setPosition(px, py, pz);
    camera.setEulerAngles(0, rosYawToPlayCanvasDeg(currentPose.yaw), 0);
  } else {
    const radYaw = (orbitYaw * Math.PI) / 180;
    const radPitch = (orbitPitch * Math.PI) / 180;
    const cx = orbitDist * Math.cos(radPitch) * Math.sin(radYaw);
    const cy = -orbitDist * Math.sin(radPitch);
    const cz = orbitDist * Math.cos(radPitch) * Math.cos(radYaw);
    camera.setPosition(cx, Math.max(0.3, cy), cz);
    camera.lookAt(0, 0.4, 0);
  }
}

app.on('update', updateCamera);

// Orbit mouse & wheel controls + Shift+Click 3D marker placement
const workOrders = new WorkOrderStore(document.getElementById('wo-list'));
const pinMat = new pc.StandardMaterial();
pinMat.diffuse = new pc.Color(1.0, 0.35, 0.25);
pinMat.emissive = new pc.Color(0.6, 0.1, 0.05);
pinMat.update();

app.mouse.on(pc.EVENT_MOUSEMOVE, (e) => {
  if (camMode === 'orbit' && app.mouse.isPressed(pc.MOUSEBUTTON_LEFT)) {
    orbitYaw -= e.dx * 0.3;
    orbitPitch = Math.max(-85, Math.min(-5, orbitPitch - e.dy * 0.3));
  }
});

app.mouse.on(pc.EVENT_MOUSEWHEEL, (e) => {
  if (camMode === 'orbit') {
    orbitDist = Math.max(1.5, Math.min(20, orbitDist - e.wheelDelta * 0.6));
  }
});

canvas.addEventListener('click', (e) => {
  if (!e.shiftKey) return;
  const from = camera.camera.screenToWorld(e.clientX, e.clientY, camera.camera.nearClip);
  const to = camera.camera.screenToWorld(e.clientX, e.clientY, camera.camera.farClip);
  const dir = to.clone().sub(from).normalize();
  if (dir.y >= -1e-4) return;
  const t = -from.y / dir.y;
  const hit = from.clone().add(dir.scale(t));

  const pin = new pc.Entity('wo-pin');
  pin.addComponent('render', { type: 'sphere' });
  pin.setLocalScale(0.12, 0.12, 0.12);
  pin.setPosition(hit.x, 0.06, hit.z);
  pin.render.material = pinMat;
  app.root.addChild(pin);

  const note = prompt('Defect / inspection note:', 'Wall sticker / surface check') || 'Inspection marker';
  workOrders.add({
    worldRos: playCanvasToRos(hit.x, 0, hit.z),
    amrPose: currentPose,
    note,
  });
});

// ROSbridge + Simulation
const rosClient = new RosTelemetryClient({
  onPose: (pose) => {
    currentPose = pose;
    const [px, py, pz] = rosToPlayCanvas(pose.x, pose.y, 0.125);
    amrEntity.setPosition(px, py, pz);
    amrEntity.setEulerAngles(0, rosYawToPlayCanvasDeg(pose.yaw), 0);
    const deg = ((pose.yaw * 180) / Math.PI).toFixed(1);
    poseReadout.textContent = `AMR: (${pose.x.toFixed(2)}, ${pose.y.toFixed(2)}) m | ${deg}°`;
  },
  onScan: (scan) => {
    const ranges = scan.ranges || [];
    ensureLidarPool(ranges.length);
    for (let i = 0; i < lidarPool.length; i++) {
      const p = lidarPool[i];
      if (i >= ranges.length) {
        p.enabled = false;
        continue;
      }
      const r = ranges[i];
      if (!Number.isFinite(r) || r < 0.12 || r > 12.0) {
        p.enabled = false;
        continue;
      }
      const angle = currentPose.yaw + scan.angle_min + i * scan.angle_increment;
      const wx = currentPose.x + r * Math.cos(angle);
      const wy = currentPose.y + r * Math.sin(angle);
      const [px, , pz] = rosToPlayCanvas(wx, wy, 0);
      p.setPosition(px, 0.04, pz);
      p.enabled = true;
    }
  },
  onStatus: (connected, text) => {
    rosDot.classList.toggle('connected', connected);
    pipStatus.textContent = text;
  },
});

btnConnect.addEventListener('click', () => {
  const host = jetsonHostInput.value.trim();
  btnSim.classList.remove('active');
  rosClient.connect(host);
  webcamPip.src = `http://${host}:8080/stream?topic=/image_raw`;
});

btnSim.addEventListener('click', () => {
  btnSim.classList.add('active');
  webcamPip.removeAttribute('src');
  rosClient.startSim();
});

btnCamMode.addEventListener('click', () => {
  camMode = camMode === 'orbit' ? 'amr' : 'orbit';
  btnCamMode.textContent = camMode === 'orbit' ? 'Camera: Free Orbit' : 'Camera: 1st-Person AMR';
});

btnExportWo.addEventListener('click', () => workOrders.exportJson());

// Start in Sim Pose mode by default until user clicks Connect ROS
rosClient.startSim();
