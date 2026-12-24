// node web/camera.test.mjs: from flat points to a body, for poses whose measures are known
import assert from 'node:assert'; import { readFileSync } from 'node:fs'; import vm from 'node:vm';
const code = readFileSync(new URL('./camera.js', import.meta.url), 'utf8').replace(/^import .*$/m, 'const ort = {};').replace('export function', 'function').replace(/import\.meta\.url/g, "''") + '\nglobalThis.shape = shape;';
/** Somebody of 1.75 m, Z metres away, as the model would mark them in a 1280 x 720 picture. arms: where elbows and wrists are, from the shoulder: [out, down, towards the camera]. */
function person(Z, elbow, wrist, { rise = 0, seen = () => true } = {}) {
  const f = 0.65 * Math.hypot(1280, 720), at = (x, y, z = 0) => [640 + f * x / (Z - z), 330 + f * (y - rise) / (Z - z), 0.8], both = (out, y, z) => [at(out, y, z), at(-out, y, z)], p = Array(26); const put = (a, b, [l, r]) => { p[a] = l; p[b] = r; };
  p[0] = at(0, -0.2, 0.1); p[17] = at(0, -0.35); p[18] = at(0, -0.03); p[19] = at(0, 0.55); put(1, 2, both(0.03, -0.24, 0.08)); put(3, 4, both(0.07, -0.21)); put(5, 6, both(0.18, 0)); put(7, 8, both(0.18 + elbow[0], elbow[1], elbow[2])); put(9, 10, both(0.18 + wrist[0], wrist[1], wrist[2])); put(11, 12, both(0.13, 0.55)); put(13, 14, both(0.13, 0.95)); put(15, 16, both(0.13, 1.36)); put(20, 21, both(0.15, 1.42)); put(22, 23, both(0.2, 1.42)); put(24, 25, both(0.12, 1.42));
  return p.map(q => seen(q) ? q : [q[0], Math.min(q[1], 780), 0.1]);
}
/** One second in guard, then a second of the pose: how far each wrist is from its shoulder, sideways, down and towards the camera. */
function reach(Z, elbow, wrist, how) { const c = vm.createContext({ self: {}, performance, OffscreenCanvas: class { getContext() { return {}; } }, postMessage() {} }); vm.runInContext(code, c); let r; for (let i = 0; i < 60; i++) r = c.shape(i < 30 ? person(Z, [0.05, 0.27, 0.08], [0.02, 0.06, 0.2], how) : person(Z, elbow, wrist, how), 1280, 720, 1000 + i * 33); assert(r.found); return [[5, 62, 1], [6, 41, -1]].map(([s, w, side]) => [(r.joints[3 * w] - r.joints[3 * s]) * side, r.joints[3 * w + 1] - r.joints[3 * s + 1], r.joints[3 * s + 2] - r.joints[3 * w + 2]]); }
const p0 = person(2.2, [0, 0, 0], [0, 0, 0])[13][1], inside = q => q[1] < 720 && q[0] > 0 && q[0] < 1280;
for (const Z of [1.2, 1.6, 2.3, 3]) for (const how of [{}, { seen: inside }]) {
  for (const [out] of reach(Z, [0.29, 0], [0.545, 0], how)) assert(out > 0.46 && out < 0.6, `arms opened fully reach ${out.toFixed(2)} m of 0.54, ${Z} m away`);
  for (const [, y] of reach(Z, [0.02, -0.29], [0.02, -0.545], how)) assert(y < -0.44, `arms up reach ${y.toFixed(2)} m`);
  for (const [out, , deep] of reach(Z, [0.02, 0.05, 0.28], [0.02, 0, 0.53], how)) assert(out < 0.15 && deep > 0.2, `a punch at the camera goes ${deep.toFixed(2)} m forward`);
}
// somebody standing still, whose hips, knees or feet are just about seen in one picture and not in the next: the body must not jump
for (const [what, points] of [['hips barely found', [11, 12]], ['knees barely found', [13, 14]], ['feet barely found', [15, 16]], ['knees at the edge of the picture', null]]) {
  const c = vm.createContext({ self: {}, performance, OffscreenCanvas: class { getContext() { return {}; } }, postMessage() {} }); vm.runInContext(code, c); let was = null, most = 0;
  for (let i = 0; i < 200; i++) { const p = person(2.2, [0.05, 0.27, 0.08], [0.02, 0.06, 0.2]), odd = i % 3 === 0; if (points) for (const j of points) p[j][2] = odd ? 0.36 : 0.44; else for (const q of p) { q[1] += 720 - p0; if (q[1] > 720 + (odd ? 4 : -4)) q[2] = 0.15; } const r = c.shape(p, 1280, 720, 1000 + i * 33), at = Array.from(r.joints, (v, k) => v + r.place[k % 3]); if (i > 60) for (const j of [0, 5, 6, 9, 10, 11, 12, 13, 14, 41, 62]) most = Math.max(most, Math.hypot(at[3 * j] - was[3 * j], at[3 * j + 1] - was[3 * j + 1])); was = at; }
  assert(most < 0.03, `${what}: the body jumps ${(100 * most).toFixed(0)} cm`);
}
console.log('ok');
