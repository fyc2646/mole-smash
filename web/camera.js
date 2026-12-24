// The body tracker of the browser version, in a worker. It speaks like body-tracker/camera.js, but needs no program beside the page and no graphics chip:
// RTMPose finds 26 points of the body in the flat picture, on plain processor cores, and shape() makes a body in space of them.
import * as ort from './ort/ort.wasm.min.mjs';

const clock = () => performance.timeOrigin + performance.now(), W0 = 192, H0 = 256, LINE = 33;      // the picture the model wants; milliseconds from one camera picture to the next
const cut = new OffscreenCanvas(W0, H0), pen = cut.getContext('2d', { willReadFrequently: true, alpha: false }), delays = [];
let net = null, tiny = null, costs = [], waiting = null, busy = false, offset = null;

// ---------- The model: small when this computer is quick enough for it, else tiny ----------
async function load(name, from, to) {
  const r = await fetch(new URL(`./models/${name}.onnx`, import.meta.url)); if (!r.ok) throw new Error('Part of the game is missing. Reload the page.'); const all = +r.headers.get('content-length') || 0, parts = []; let got = 0;
  for (const read = r.body.getReader(); ;) { const { done, value } = await read.read(); if (done) break; parts.push(value); got += value.length; if (all) postMessage({ waiting: true, part: from + (to - from) * Math.min(1, got / all) }); }
  return ort.InferenceSession.create(new Uint8Array(await new Blob(parts).arrayBuffer()), { executionProviders: ['wasm'] });
}
const pixels = new Float32Array(3 * W0 * H0), think = on => on.run({ input: new ort.Tensor('float32', pixels, [1, 3, H0, W0]) });
async function speed(on) { const a = []; for (let i = 0; i < 12; i++) { const t = performance.now(); await think(on); a.push(performance.now() - t); } return Math.min(...a); }      // the best of a dozen: whatever else the computer is doing just now does not count
async function start() {
  postMessage({ waiting: true, part: 0 }); ort.env.wasm.wasmPaths = new URL('./ort/', import.meta.url).href; ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, Math.max(1, navigator.hardwareConcurrency >> 1)) : 1;
  net = tiny = await load('tiny', 0.05, 0.45);
  if (await speed(tiny) < LINE * 0.36) { const small = await load('small', 0.45, 1); if (await speed(small) < LINE * 0.66) net = small; }      // room for drawing the game is left over
  postMessage({ open: true }); go();
}
/** Too slow after all, with the game running: from then on the tiny one. */
function watch(ms) { costs.push(ms); if (costs.length < 60) return; const typical = costs.sort((a, b) => a - b)[30]; costs = []; if (typical > LINE * 0.9) net = tiny; }

// ---------- Pictures ----------
onmessage = async ({ data }) => {
  if (data.socket) start().catch(e => postMessage({ closed: true, why: e.message }));
  if (data.frame) take(data.frame, data.at);
  if (data.frames) for (const r = data.frames.getReader(); ;) { const { value, done } = await r.read(); if (done) break; take(value); }
};
function take(frame, at) {
  // Capture time: the camera's own timestamps are steady; a typical fast arrival over the last few seconds ties them to our clock
  let t = at; if (t === undefined) { const stamp = frame.timestamp / 1000, d = clock() - stamp; if (offset === null || Math.abs(d - offset) > 500) { offset = d; delays.length = 0; }
    delays.push(d); if (delays.length > 90) delays.shift(); offset += ([...delays].sort((p, q) => p - q)[Math.floor(delays.length * 0.15)] - offset) * (delays.length < 30 ? 0.3 : 0.05); t = stamp + offset; }
  waiting?.frame.close(); waiting = { frame, t }; go();
}
async function go() {
  if (!waiting || !net || busy) return; const { frame, t } = waiting, begun = clock(), W = frame.displayWidth ?? frame.width, H = frame.displayHeight ?? frame.height; waiting = null; busy = true;
  const { points, ms } = await find(frame, W, H); frame.close(); watch(ms); postMessage({ ...shape(points, W, H, t), cost: { crop: 0, model: ms, total: clock() - begun, age: clock() - t } }); busy = false; go();
}
const TONE = [[123.675, 58.395], [116.28, 57.12], [103.53, 57.375]].map(([mean, spread]) => Float32Array.from({ length: 256 }, (_, v) => (v - mean) / spread)), N = W0 * H0;
// Nobody found yet: the whole picture, then its middle, left and right, and across its lower and upper edge, for a camera that is tilted badly
const SEARCH = [[0, 0, 1, 1], [0.25, 0.1, 0.75, 1], [0, 0.1, 0.5, 1], [0.5, 0.1, 1, 1], [0.25, 0.4, 0.75, 1.5], [0.25, -0.4, 0.75, 0.6]];
async function find(frame, W, H) {
  const s = SEARCH[look % SEARCH.length], b = box ?? [s[0] * W, s[1] * H, s[2] * W, s[3] * H], h = Math.max(b[3] - b[1], (b[2] - b[0]) * H0 / W0), k = H0 / h, x0 = (b[0] + b[2] - W0 / k) / 2, y0 = (b[1] + b[3] - h) / 2, x1 = Math.max(0, x0), y1 = Math.max(0, y0), w2 = Math.min(W, x0 + W0 / k) - x1, h2 = Math.min(H, y0 + h) - y1;
  pen.fillStyle = '#000'; pen.fillRect(0, 0, W0, H0); if (w2 > 0 && h2 > 0) pen.drawImage(frame, x1, y1, w2, h2, (x1 - x0) * k, (y1 - y0) * k, w2 * k, h2 * k); const px = pen.getImageData(0, 0, W0, H0).data; for (let i = 0, p = 0; i < N; i++, p += 4) for (let c = 0; c < 3; c++) pixels[i + c * N] = TONE[c][px[p + c]];
  const began = performance.now(), { simcc_x: { data: X }, simcc_y: { data: Y } } = await think(net), ms = performance.now() - began;
  // every point has a row of odds across and one down, two steps to a pixel: the peak, refined with its neighbours
  const peak = (a, o, n) => { let m = o; for (let i = o; i < o + n; i++) if (a[i] > a[m]) m = i; let sum = 0, at = 0; for (let i = Math.max(o, m - 4); i <= Math.min(o + n - 1, m + 4); i++) { const v = Math.max(0, a[i]) ** 2; sum += v; at += v * (i - o); } return [sum ? at / sum : m - o, a[m]]; };
  return { ms, points: Array.from({ length: 26 }, (_, j) => { const [x, p] = peak(X, j * 2 * W0, 2 * W0), [y, q] = peak(Y, j * 2 * H0, 2 * H0); return [x0 + x / 2 / k, y0 + y / 2 / k, Math.min(p, q)]; }) };
}

// ---------- From flat points to a body ----------
// Which of the 26 points is which of the game's 70 joints
const MAP = { 0: 0, 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8, 62: 9, 41: 10, 9: 11, 10: 12, 11: 13, 12: 14, 13: 15, 14: 16, 69: 18, 15: 20, 18: 21, 16: 22, 19: 23, 17: 24, 20: 25 };
const ARMS = [[5, 7, 62], [6, 8, 41]], LEGS = [[9, 11, 13, [15, 16, 17], 1], [10, 12, 14, [18, 19, 20], -1]], HANDS = [[8, 41, [21, 25, 29, 33, 37], 6, 64, 66, 68], [7, 62, [42, 46, 50, 54, 58], 5, 63, 65, 67]];
// Metres, for somebody of 1.75 m. The model marks hips low and on the outside, so its trunk is longer than a real one
const UPPER = 0.29, FORE = 0.255, ARM = UPPER + FORE, THIGH = 0.4, SHIN = 0.41, TRUNK = 0.5, SEEN_TRUNK = 0.55, SHOULDERS = 0.36;
const VIEW = 0.65, EYE = 0.45;      // laptop cameras see about 68 degrees across, and one on a table is about this far below the neck
const SWING = { slowest: 2.9, throwing: 1.9 };      // a flat picture shows only part of a punch's speed, so less of it is asked for (see hits.js), metres a second. Found by replaying recorded games
const GUESS = 0.85;      // how much smaller people are than their trunk and shoulders suggest, until their arms have told
let box = null, look = 0, sure = 0, lastT = 0, perMetre = null, wideness = SHOULDERS, size = GUESS, tilt = null, depth = {}, trust = {};

export function shape(points, W, H, t) {
  const flat = new Float32Array(140), joints = new Float32Array(210), sigma = new Float32Array(70).fill(0.2), place = new Float32Array(3), f = VIEW * Math.hypot(W, H), dt = Math.min(0.2, (t - lastT) / 1000), F = {}; lastT = t; for (const j in MAP) F[j] = points[MAP[j]];
  const between = (a, b) => [(F[a][0] + F[b][0]) / 2, (F[a][1] + F[b][1]) / 2], apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), ease = secs => 1 - Math.exp(-dt / secs), neck = between(5, 6), found = Object.values(F).filter(p => p[2] > 0.3);
  sure = Math.min(F[5][2], F[6][2], Math.max(F[0][2], F[3][2], F[4][2])) > 0.4 ? sure + 1 : 0; box = null; if (sure && found.length > 8) { const x = found.map(p => p[0]), y = found.map(p => p[1]); box = [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; if (box[3] - box[1] < 60) box = null; look = 0; } else look++;

  // Pixels per metre: from the trunk when it is in the picture, else from the shoulders, whose width was learned while it was. Turning and bending only make them look smaller, so it sinks slowly
  // trust, 0 to 1: how far hips and legs are seen at all. It changes gradually: somebody whose hips or knees are right at the edge of the picture would be shaken about if they counted now and not the next moment
  const clamp = x => Math.min(1, Math.max(0, x)); for (const j of [9, 10, 11, 12, 13, 14]) { const seen = clamp((F[j][2] - 0.3) / 0.2) * clamp((H - F[j][1]) / (0.05 * H)); trust[j] = trust[j] === undefined || sure < 8 ? seen : trust[j] + (seen - trust[j]) * ease(0.4); }
  const hips = Math.min(trust[9], trust[10]), wide = apart(F[5], F[6]); if (hips > 0.9 && sure > 8) wideness += (Math.min(0.42, Math.max(wideness - 0.02 * dt, wide / perMetre)) - wideness) * ease(0.5);
  const across = wide / wideness, now = across + hips * Math.max(0, apart(neck, between(9, 10)) / (SEEN_TRUNK * Math.cos(tilt ?? 0)) - across); perMetre = perMetre === null || sure < 8 ? now : perMetre + (now - perMetre) * ease(now > perMetre ? 0.5 : 2.5 - 1.7 * hips);
  // The arms tell it best, because their points are the surest: stretched out sideways they are as long as arms are. Bent ones do not count, they hold the hands closer to the camera, where they look bigger; a straight one may do so by the root
  const long = Math.max(...ARMS.map(a => { const [s, e, w] = a.map(j => F[j]), l = apart(s, w); return Math.min(s[2], e[2], w[2]) > 0.45 && l > 0.96 * (apart(s, e) + apart(e, w)) ? l / perMetre / ARM : 0; })), told = Math.min(1.1, long * Math.sqrt(1 - Math.min(0.3, (ARM * perMetre * size / f) ** 2)));
  size += told > size ? (told - size) * ease(0.12) : (GUESS - size) * ease(90);
  const Z = f / (perMetre * size);
  // How far the camera looks up: the neck is EYE above it and Z away, so where it appears in the picture gives the angle. down: the way the body hangs, seen from the camera
  const up = Math.min(0.6, Math.max(-0.15, Math.atan(EYE / Z) - Math.atan((H / 2 - neck[1]) / f))); tilt = tilt === null || sure < 8 ? up : tilt + (up - tilt) * ease(4); const down = [0, Math.cos(tilt), -Math.sin(tilt)];
  // Where to look next: always wide enough for an arm thrown to either side and high enough for one thrown up, however little of the body is in the picture
  if (box) { const m = perMetre, half = Math.max(0.8 * m, 1.12 * Math.max(neck[0] - box[0], box[2] - neck[0])); box = [neck[0] - half, Math.min(box[1] - 0.12 * m, neck[1] - 0.6 * m), neck[0] + half, Math.max(box[3] + 0.12 * m, neck[1] + 0.8 * m)]; }

  const P = {}, ray = p => [(p[0] - W / 2) / f, (p[1] - H / 2) / f, 1], at = (p, z) => ray(p).map(v => v * z), top = at(neck, Z), doubt = {}; for (const j in F) { P[j] = at(F[j], Z); doubt[j] = 0.0275 + Math.max(0, 0.55 - F[j][2]) * 0.16; }
  // What the camera cannot see hangs straight down from what it can; in between, both have a say
  const HIDDEN = 0.0995, hang = (j, from, x, y, z, seen, share) => { const p = [P[from][0] + x, P[from][1] + y * down[1] - z * down[2], P[from][2] + y * down[2] + z * down[1]]; P[j] = p.map((v, i) => v + (seen[i] - v) * share); doubt[j] = HIDDEN + (doubt[j] - HIDDEN) * share; };
  { const seen = [9, 10].map(j => at(F[j], Z + SEEN_TRUNK * down[2])), c = [0, 1, 2].map(i => (seen[0][i] + seen[1][i]) / 2 - top[i]), k = Math.min(1, TRUNK / Math.hypot(...c)) - 1; [9, 10].forEach((j, n) => { P[j] = [...top]; hang(j, j, n ? -0.1 : 0.1, TRUNK, 0, seen[n].map((v, i) => v + c[i] * k), hips); }); }
  for (const [hip, knee, ankle, [big, small, heel], side] of LEGS) {
    const k = hips * trust[knee], a = k * trust[ankle]; hang(knee, hip, 0.03 * side, THIGH, -0.02, P[knee], k); hang(ankle, knee, 0, SHIN, 0.02, P[ankle], a);
    for (const [j, x, z] of [[big, 0, -0.15], [small, 0.05 * side, -0.15], [heel, 0, 0.05]]) hang(j, ankle, x, 0.07, z, P[j], a * clamp((F[j][2] - 0.3) / 0.2));
  }
  // An arm: where along the line of sight is the end of a bone of length L? Two places fit, level with its parent or closer to the camera. One that looks about as long as it is lies level; only one that looks clearly short points at the camera
  const reach = (j, from, L, share) => {
    const r = ray(F[j]), S = P[from], a = r[0] ** 2 + r[1] ** 2 + 1, near = (r[0] * S[0] + r[1] * S[1] + S[2]) / a, off = Math.sqrt(Math.max(0, L * L - (S[0] ** 2 + S[1] ** 2 + S[2] ** 2 - near * near * a)) / a), looks = Math.hypot(r[0] * S[2] - S[0], r[1] * S[2] - S[1]) / L, w = Math.min(1, Math.max(0, (0.95 - looks) / 0.25)), want = w * w * (3 - 2 * w) * share * (near - off - S[2]);
    depth[j] = depth[j] === undefined ? want : depth[j] + (want - depth[j]) * ease(0.045); P[j] = r.map(v => v * (S[2] + depth[j]));
  };
  for (const [s, e, w] of ARMS) {
    reach(e, s, UPPER, 0.6); if (F[w][2] > 0.35 || F[e][2] < 0.4) { reach(w, e, FORE, 1); continue; }
    const d = P[e].map((v, i) => v - P[s][i]), l = Math.hypot(...d) || 1; P[w] = P[e].map((v, i) => v + d[i] / l * FORE); doubt[w] = 0.0483;      // out of the picture: a punch is a straight arm
  }
  const set = (j, p, u) => { joints.set(p, 3 * j); flat[2 * j] = f * p[0] / p[2] + W / 2; flat[2 * j + 1] = f * p[1] / p[2] + H / 2; sigma[j] = u; }; for (const j in P) set(+j, P[j], doubt[j]);
  // the hand goes on where the forearm points; the game's other marks around elbow and shoulder sit on those
  for (const [e, w, tips, s, a, b, c] of HANDS) { const l = Math.hypot(...P[w].map((v, i) => v - P[e][i])) || 1, d = P[w].map((v, i) => (v - P[e][i]) / l), u = Math.max(doubt[w], doubt[e]); tips.forEach((tip, n) => [0.16, 0.14, 0.12, 0.09].forEach((m, o) => set(tip + o, P[w].map((v, i) => v + d[i] * m + (i ? 0 : (n - 2) * 0.008)), u))); set(a, P[e], doubt[e]); set(b, P[e], doubt[e]); set(c, P[s], doubt[s]); }
  place.set([0, 1, 2].map(i => (P[9][i] + P[10][i]) / 2)); for (let i = 0; i < 210; i++) joints[i] -= place[i % 3];
  return { found: sure > 2, t, sigma, flat, joints, place, W, H, focal: f, swing: SWING };
}
