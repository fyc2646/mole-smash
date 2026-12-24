// Test actor: animated people doing known movements in front of a pretend webcam, with every true joint position.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const JOINTS = ['LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot', 'Head'];
const MOVES = ['arm waves', 'swipes', 'straight punches', 'squats', 'side steps', 'twist and reach', 'high knees', 'lunges', 'still'];
const SECS = 3, wave = (t, hz) => Math.sin(2 * Math.PI * hz * t), mirror = d => [-d[0], d[1], d[2]];

/** Slow, flowing, whole-body movement with no pauses or jumps: tai chi pace, then a gentle dance. */
export function flow(t) {
  const q = t < 13 ? 0.22 * t : 0.22 * 13 + 0.5 * (t - 13), w = (f, p = 0) => Math.sin(2 * Math.PI * (f * q + p)), a = 0.1 + 0.75 * w(1), b = a + 0.45 * w(1, 0.1), c = -0.1 + 0.7 * w(1, 0.35), e = c + 0.5 * w(1, 0.45), d = 0.5 - 0.5 * Math.cos(2 * Math.PI * 0.5 * q);
  const ll = [[0.25 * d + 0.12, -Math.cos(0.6 * d), Math.sin(0.6 * d)], [0.04, -Math.cos(0.45 * d), -Math.sin(0.45 * d)]];
  return { move: t < 13 ? 'slow flow' : 'dance pace', u: t % 13, la: [[Math.cos(a), Math.sin(a), 0.35 + 0.3 * w(0.5)], [Math.cos(b), Math.sin(b), 0.5 + 0.3 * w(0.5, 0.2)]], ra: [[-Math.cos(c), Math.sin(c), 0.35 + 0.3 * w(0.5, 0.4)], [-Math.cos(e), Math.sin(e), 0.5 + 0.3 * w(0.5, 0.6)]], ll, rl: ll.map(mirror), x: 0.16 * w(0.5), z: 0, twist: 0.35 * w(0.5, 0.25), lean: 0.06 * w(0.5), bow: 0.12 * d, look: 0.4 * w(0.5, 0.1) };
}

/** Body directions at time t. Axes: +X = the person's left, +Y up, +Z towards the camera. */
export function pose(t) {
  const k = Math.floor(t / SECS) % MOVES.length, u = t % SECS, ease = Math.min(1, u / 0.4, (SECS - u) / 0.4), w = f => wave(u, f) * ease;
  const guard = [[0.35, -1, 0.35], [-0.3, 1, 0.55]], p = { move: MOVES[k], u, la: guard, ra: guard.map(mirror), ll: [[0.12, -1, 0], [0.02, -1, 0]], rl: [[-0.12, -1, 0], [-0.02, -1, 0]], x: 0, z: 0, twist: 0, lean: 0, bow: 0, look: 0 };
  if (k === 0) { const a = 0.95 * w(0.8), b = a + 0.55 * w(1.1); p.la = [[Math.cos(a), Math.sin(a), 0.15], [Math.cos(b), Math.sin(b), 0.2]]; p.ra = [[-Math.cos(a), -Math.sin(a), 0.15], [-Math.cos(b), -Math.sin(b), 0.2]]; }
  if (k === 1) { const a = 1.2 * w(1); p.la = [[Math.sin(a) * 0.8 + 0.35, 0.05, 0.8], [Math.sin(a) * 0.9 - 0.1, 0.15, 0.75]]; p.twist = -0.35 * w(1); }
  if (k === 2) { const a = Math.max(0, w(1.3)), b = Math.max(0, -w(1.3)), mix = (g, h, s) => g.map((v, i) => v.map((q, j) => q + (h[i][j] - q) * s)); p.la = mix(guard, [[-0.2, 0.05, 1], [-0.2, 0.1, 1]], a); p.ra = mix(guard.map(mirror), [[0.2, 0.05, 1], [0.2, 0.1, 1]], b); p.twist = 0.4 * (b - a); }
  if (k === 3) { const d = 0.5 - 0.5 * Math.cos(2 * Math.PI * u / 1.5), s = 0.95 * d; p.ll = [[0.3 * d + 0.12, -Math.cos(s), Math.sin(s)], [0.05, -Math.cos(s * 0.75), -Math.sin(s * 0.75)]]; p.rl = p.ll.map(mirror); p.bow = 0.35 * d; p.la = [[0.2, -0.5 + 0.4 * d, 0.7], [0, 0, 1]]; p.ra = p.la.map(mirror); }
  if (k === 4) { p.x = 0.4 * w(0.66); p.lean = 0.12 * w(0.66); }
  if (k === 5) { p.twist = 0.7 * w(0.66); p.la = [[0.6, 0.5 + 0.5 * w(0.66), 0.4], [0.2, 1, 0.3]]; p.ra = [[-0.6, 0.5 - 0.5 * w(0.66), 0.4], [-0.2, 1, 0.3]]; p.look = 0.5 * w(0.66); }
  if (k === 6) { const a = Math.max(0, w(1.3)), b = Math.max(0, -w(1.3)); p.ll = [[0.12, -Math.cos(1.5 * a), Math.sin(1.5 * a)], [0, -1, -0.25 * a]]; p.rl = [[-0.12, -Math.cos(1.5 * b), Math.sin(1.5 * b)], [0, -1, -0.25 * b]]; p.la = [[0.25, -1, 0.6 * b - 0.3], [0, 0.4 * b, 1]]; p.ra = [[-0.25, -1, 0.6 * a - 0.3], [0, 0.4 * a, 1]]; }
  if (k === 7) { const d = ease * (0.5 - 0.5 * Math.cos(2 * Math.PI * u / 3)); p.ll = [[0.9 * d + 0.1, -1, 0.35 * d], [0.05 + 0.05 * d, -1, -0.15 * d]]; p.rl = [[-0.9 * d - 0.1, -1, 0], [-0.75 * d, -1, 0]]; p.x = 0.2 * d; p.lean = 0.2 * d; }
  return p;
}

export async function makeActor(url, { distance = 2.4, height = 0.75, pitch = 14, width = 1280, high = 720, fov = 45, grain: rough = 0.07, smooth = 0 } = {}) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height: high }), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.shadowMap.enabled = true; const scene = new THREE.Scene(); scene.background = new THREE.Color(0x9a958c); scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7a6a, 2));
  const sun = new THREE.DirectionalLight(0xfff0dd, 2.2); sun.position.set(1.5, 3, 2.5); sun.castShadow = true; scene.add(sun);
  const slab = (w, h, d, x, y, z, c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 })); m.position.set(x, y, z); m.receiveShadow = true; scene.add(m); };
  slab(9, 0.1, 9, 0, -0.05, 0, 0x7a6350); slab(9, 5, 0.1, 0, 2.5, -1.7, 0xb9b2a6); slab(1.1, 1.9, 0.4, -1.7, 0.95, -1.4, 0x54443a); slab(0.9, 0.6, 0.05, 1.3, 1.6, -1.63, 0x3f5d70); slab(1.2, 0.5, 0.6, 1.5, 0.25, -1.2, 0x8b8f94);   // a plain room
  const cam = new THREE.PerspectiveCamera(fov, width / high, 0.1, 30); cam.position.set(0, height, distance); cam.rotation.x = pitch * Math.PI / 180; scene.add(cam);
  const { scene: body } = await new GLTFLoader().loadAsync(url); scene.add(body);
  const bone = {}; body.traverse(o => { o.frustumCulled = false; if (o.isMesh) o.castShadow = true; if (o.isBone) bone[o.name.replace(/^mixamorig:?/, '')] = o; });
  const rest = Object.fromEntries(Object.entries(bone).map(([k, b]) => [k, b.quaternion.clone()])), place = n => bone[n].getWorldPosition(new THREE.Vector3());
  body.updateMatrixWorld(true); if (place('LeftArm').x < place('RightArm').x) body.rotation.y = Math.PI;      // face the camera
  const turn = (name, q) => { body.updateMatrixWorld(true); const w = bone[name].getWorldQuaternion(new THREE.Quaternion()).premultiply(q); bone[name].quaternion.copy(bone[name].parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(w)); };
  const aim = (name, child, d) => { body.updateMatrixWorld(true); turn(name, new THREE.Quaternion().setFromUnitVectors(place(child).sub(place(name)).normalize(), new THREE.Vector3(...d).normalize())); };
  const about = (name, x, y, z) => turn(name, new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z)));
  body.updateMatrixWorld(true); const foot0 = Math.min(place('LeftFoot').y, place('RightFoot').y);
  const grain = (() => { const px = new Uint8Array(320 * 180 * 4).map(() => Math.random() * 255), t = new THREE.DataTexture(px, 320, 180); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; const m = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.8), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: rough, depthTest: false })); m.position.z = -0.5; m.renderOrder = 9; cam.add(m); return t; })();
  return {
    canvas, cam, drive: null,      // drive: a function that decides the pose instead of the built-in movements
    /** Pose, render, and return true joints in camera axes (x right, y down, z forward, metres) and pixels. */
    show(t, relaxed = false) {
      const p = this.drive?.(t) ?? (smooth ? flow(t % 26) : pose(t)); if (relaxed) { p.la = [[0.12, -1, 0], [0.04, -1, 0.15]]; p.ra = p.la.map(mirror); } for (const k in rest) bone[k].quaternion.copy(rest[k]); body.position.set(p.x, 0, p.z);
      about('Hips', 0, p.twist * 0.4, 0); about('Spine', p.bow, p.twist * 0.6, -p.lean); about('Head', 0, p.look, 0);
      aim('LeftUpLeg', 'LeftLeg', p.ll[0]); aim('LeftLeg', 'LeftFoot', p.ll[1]); aim('RightUpLeg', 'RightLeg', p.rl[0]); aim('RightLeg', 'RightFoot', p.rl[1]);
      aim('LeftArm', 'LeftForeArm', p.la[0]); aim('LeftForeArm', 'LeftHand', p.la[1]); aim('RightArm', 'RightForeArm', p.ra[0]); aim('RightForeArm', 'RightHand', p.ra[1]);
      body.updateMatrixWorld(true); body.position.y += (p.rise ?? 0) + foot0 - Math.min(place('LeftFoot').y, place('RightFoot').y); body.updateMatrixWorld(true);          // feet on the floor, or `rise` metres above it
      grain.offset.set(Math.random(), Math.random()); renderer.render(scene, cam);
      const j3 = JOINTS.map(n => { const v = place(n).applyMatrix4(cam.matrixWorldInverse); return [v.x, -v.y, -v.z]; }), f = high / 2 / Math.tan(fov * Math.PI / 360);
      return { t, move: p.move, u: p.u, j3, j2: j3.map(([x, y, z]) => [f * x / z + width / 2, f * y / z + high / 2]), f };
    },
  };
}
