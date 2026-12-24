import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { BodyFilter, TUNING } from './filter.js';
import { buildBody, BONES } from './body.js';

const $ = id => document.getElementById(id), clock = () => (performance.timeOrigin + performance.now()) / 1000;
const CAMERA_LAG = 0.03;      // a frame is already about this old when the browser first hears of it (exposure and transfer)
const VIDEO_LEAD = 0.02;      // over the live picture, match the picture's own delay instead of the present moment
const DISPLAY_LAG = 0.012;    // and a drawn picture needs this long to reach the screen

// ---------- Scene ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('stage'), antialias: true, alpha: true }); renderer.shadowMap.enabled = true; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene(), view = new THREE.PerspectiveCamera(40, 1, 0.05, 60), backdrop = new THREE.Color(0x2b2f36); scene.background = backdrop; scene.fog = new THREE.Fog(0x2b2f36, 6, 14);
scene.add(new THREE.HemisphereLight(0xdfe6f2, 0x4a4038, 1.5)); const key = new THREE.DirectionalLight(0xfff1df, 2.6); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 0.5, far: 9 }); key.shadow.normalBias = 0.02; scene.add(key, key.target);
const floor = new THREE.Group(); { const f = new THREE.Mesh(new THREE.CircleGeometry(12, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3b4049, roughness: 0.95 })); f.receiveShadow = true; const g = new THREE.GridHelper(12, 24, 0x5b626e, 0x4a505a); g.position.y = 0.002; floor.add(f, g); scene.add(floor); }
const body = buildBody(scene); body.group.visible = false;
const orbit = new OrbitControls(view, $('stage')); orbit.enableDamping = true; orbit.enablePan = false; orbit.minDistance = 0.8; orbit.maxDistance = 8;
let overlay = false, focal = 1500, size = [1280, 720], home = false;
function resize() { renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight, false); view.aspect = innerWidth / innerHeight; view.updateProjectionMatrix(); } addEventListener('resize', resize); resize();

// ---------- Tracking ----------
const filter = new BodyFilter(), stats = { n: 0, since: 0, late: 0, age: 0, frames: 0 }; let last = null, seenAt = -1e9, worker = null, up = new THREE.Vector3(0, 1, 0), ground = null, shown = null;
const diary = [];           // the last 20 seconds of readings: joint positions only, no pictures
function reading(r) {
  diary.push({ t: r.t, found: r.found, joints: Array.from(r.joints, v => +v.toFixed(5)), place: Array.from(r.place, v => +v.toFixed(5)), sigma: Array.from(r.sigma, v => +v.toFixed(4)), age: +r.cost.age.toFixed(1) }); if (diary.length > 600) diary.shift();
  stats.n++; stats.late += (r.cost.age - stats.late) * 0.1; size = [r.W, r.H];
  if (!r.found) { if (clock() - seenAt > 0.5) { filter.reset(); last = null; home = false; } return; }
  last = r; seenAt = clock(); filter.update(r.joints, r.place, r.sigma, r.t / 1000); level(r); drawDots(r);
}
/** Finds which way is up and where the floor is, from a person who is mostly upright. */
function level(r) {
  const o = filter.measured(), p = j => new THREE.Vector3(o[3 * j], -o[3 * j + 1], -o[3 * j + 2]), feet = Math.max(r.sigma[13], r.sigma[14]) < 0.03, low = feet ? p(13).lerp(p(14), 0.5) : p(9).lerp(p(10), 0.5), tall = p(69).sub(low), lean = tall.clone().normalize();
  const straight = p(9).sub(p(11)).normalize().dot(p(11).sub(p(13)).normalize()) > 0.95, k = ground === null ? 1 : straight && lean.y > 0.85 ? 0.02 : 0; up.lerp(lean, k).normalize();
  const under = Math.min(...[13, 14, 15, 17, 18, 20].map(j => p(j).dot(up))) - 0.03; ground = ground === null ? under : ground + (under - ground) * (under < ground ? 0.1 : 0.01);
}
function drawDots(r) {
  const c = $('dots'), g = c.getContext('2d'); if (c.width !== r.W / 2) { c.width = r.W / 2; c.height = r.H / 2; } g.clearRect(0, 0, c.width, c.height); g.lineWidth = 3; g.lineCap = 'round';
  for (const [a, b] of BONES) { const s = Math.max(r.sigma[a], r.sigma[b]); if (s > 0.045) continue; g.strokeStyle = [5, 7, 62, 9, 11, 13, 15].includes(b) && b !== 0 ? '#ff9152' : [6, 8, 41, 10, 12, 14, 18].includes(b) ? '#5db1ff' : '#f1eee8'; g.lineWidth = b > 20 && b < 62 && b !== 41 ? 1.5 : 3; g.beginPath(); g.moveTo(r.flat[2 * a] / 2, r.flat[2 * a + 1] / 2); g.lineTo(r.flat[2 * b] / 2, r.flat[2 * b + 1] / 2); g.stroke(); }
}

async function start() {
  $('go').disabled = true; $('error').textContent = ''; let stream;
  try {
    $('go').textContent = 'Waiting for the camera…'; stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60 }, facingMode: 'user' } });
    for (const v of [$('video'), $('photo')]) { v.srcObject = stream; v.play(); }
    $('go').textContent = 'Connecting to the tracker…'; const track = stream.getVideoTracks()[0]; worker = new Worker('camera.js', { type: 'module' });
    await new Promise((ok, no) => { worker.onmessage = ({ data }) => { if (data.open) ok(); else if (data.closed) no(new Error('The tracker is not running. Start server.py, then reload.')); }; worker.onerror = e => no(new Error(e.message)); worker.postMessage({ socket: `ws://${location.host}/track` }); });
    worker.onmessage = ({ data }) => { if (data.closed) say('The tracker stopped. Restart server.py and reload.'); else reading(data); };
    if (window.MediaStreamTrackProcessor) { const { readable } = new MediaStreamTrackProcessor({ track, maxBufferSize: 1 }); worker.postMessage({ frames: readable }, [readable]); }     // frames straight from the camera
    else { const v = $('video'), next = async (t, m) => { v.requestVideoFrameCallback(next); const at = performance.timeOrigin + (m.captureTime ?? t), frame = await createImageBitmap(v); worker.postMessage({ frame, at }, [frame]); }; v.requestVideoFrameCallback(next); }
    $('start').hidden = true; $('numbers').hidden = $('inset').hidden = $('tools').hidden = false;
  } catch (e) { console.error(e); stream?.getTracks().forEach(t => t.stop()); $('error').textContent = { NotAllowedError: 'Camera access was blocked. Allow it from the camera icon in the address bar, then try again.', NotFoundError: 'No camera found. Plug one in, then try again.', NotReadableError: 'Another app is using the camera. Close it, then try again.' }[e.name] ?? e.message; $('go').disabled = false; $('go').textContent = 'Try again'; }
}
const say = text => { $('say').hidden = !text; $('say').textContent = text ?? ''; };

// ---------- Draw ----------
function frontView() { home = false; }
function draw(stamp) {
  const now = (performance.timeOrigin + stamp) / 1000 /* the screen's own steady tick; reading the clock here would add timing jitter */, here = last && now - seenAt < 0.4; stats.frames++; body.group.visible = !!here; if ($('start').hidden) say(here ? null : 'Step into view');
  if (here) {
    shown = filter.at(now + (overlay ? VIDEO_LEAD : CAMERA_LAG + DISPLAY_LAG)); body.update(shown);
    floor.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up); const hip = new THREE.Vector3((shown[27] + shown[30]) / 2, -(shown[28] + shown[31]) / 2, -(shown[29] + shown[32]) / 2), base = hip.clone().addScaledVector(up, ground - hip.dot(up));
    if (!home) { home = true; floor.position.copy(base); orbit.target.copy(hip); view.up.copy(up); const away = new THREE.Vector3(0, 0, 1).addScaledVector(up, -up.z).normalize(); view.position.copy(hip).addScaledVector(away, 3.1).addScaledVector(up, 0.35); }
    floor.position.addScaledVector(up, (ground - floor.position.dot(up)) * 0.1); key.position.copy(hip).addScaledVector(up, 3).add(new THREE.Vector3(1.4, 0, 2)); key.target.position.copy(hip);
  }
  if (overlay) { // draw through the real camera's eye, on top of the live picture
    const s = Math.min(innerWidth / size[0], innerHeight / size[1]); view.position.set(0, 0, 0); view.up.set(0, 1, 0); view.quaternion.identity(); view.fov = 2 * Math.atan(innerHeight / 2 / (focal * s)) * 57.29578; view.updateProjectionMatrix();
  } else orbit.update();
  renderer.render(scene, view);
}
function setOverlay(on) {
  overlay = on; document.body.classList.toggle('overlay', on); floor.visible = !on; scene.background = on ? null : backdrop; scene.fog.far = on ? 1000 : 14; orbit.enabled = !on; $('view').textContent = on ? 'Show in 3D (O)' : 'Show on camera (O)'; body.group.traverse(m => { if (m.material) { m.material.transparent = on; m.material.opacity = on ? 0.72 : 1; } });
  if (!on) { view.fov = 40; view.updateProjectionMatrix(); frontView(); }
}
renderer.setAnimationLoop(stamp => { focal = 1.05 * Math.hypot(...size); draw(stamp); });
setInterval(() => { $('rate').textContent = stats.n * 2; $('fps').textContent = stats.frames * 2; $('late').textContent = `${Math.round(stats.late)} ms`; stats.n = stats.frames = 0; }, 500);
async function save() { const ok = await fetch('/save', { method: 'POST', body: JSON.stringify(diary) }).then(r => r.ok, () => false); $('save').textContent = ok ? 'Saved' : 'Could not save'; setTimeout(() => { $('save').textContent = 'Save motion data (S)'; }, 2000); }
$('save').onclick = save; $('go').onclick = start; $('view').onclick = () => setOverlay(!overlay); $('reset').onclick = frontView; $('lead').oninput = e => { filter.k.noise = TUNING.noise * 5 ** (1 - e.target.value / 50); };     // from much steadier to much quicker
addEventListener('keydown', e => { if (e.repeat) return; if (e.key === 'o') setOverlay(!overlay); if (e.key === 'f') frontView(); if (e.key === 's' && last) save(); });

window.bt = { filter, stats, get last() { return last; }, get shown() { return shown; }, clock, setOverlay };
if (new URLSearchParams(location.search).has('fake')) { // a rendered person instead of the camera, for testing
  const { makeActor } = await import('./bench/actor.js'), q = new URLSearchParams(location.hash.slice(1)), who = q.get('who') ?? 'readyplayer.me', a = await makeActor(`https://cdn.jsdelivr.net/gh/mrdoob/three.js@r170/examples/models/gltf/${who}.glb`, Object.fromEntries(['distance', 'height', 'pitch', 'grain', 'smooth'].filter(k => q.has(k)).map(k => [k, Number(q.get(k))])));
  bt.truth = []; const t0 = performance.now(); setInterval(() => { const at = clock(), g = a.show((performance.now() - t0) / 1000 + Number(q.get('from') ?? 0)); bt.truth.push({ at, ...g }); }, 1000 / 30);
  navigator.mediaDevices.getUserMedia = async () => a.canvas.captureStream(); bt.actor = a;
}
bt.ready = true;
