// Turns 30 delayed, noisy body readings a second into smooth motion at any display rate, predicted to the present moment.
// Every bone is a vector from its parent joint. Four Kalman filters watch each one, each believing something different:
// it is holding still, flowing slowly, moving briskly, or moving suddenly. They are weighed by how well they explain the readings (an
// "interacting multiple model" filter), so slow motion is averaged hard and a punch is followed at once.
// Bone lengths are learned and then held, so limbs never stretch.

// Parent of each of the 70 MHR joints. -1: hangs on the pelvis (midpoint of the hips), which carries the body's place in space.
const P = new Int8Array(70).fill(-1);
const link = (parent, ...kids) => kids.forEach(k => { P[k] = parent; });
link(69, 0, 5, 6); link(0, 1, 2, 3, 4); link(5, 7, 67); link(6, 8, 68); link(7, 62, 63, 65); link(8, 41, 64, 66);
link(9, 11); link(10, 12); link(11, 13); link(12, 14); link(13, 15, 16, 17); link(14, 18, 19, 20);
for (const [wrist, tips] of [[41, [21, 25, 29, 33, 37]], [62, [42, 46, 50, 54, 58]]]) for (const t of tips) { link(wrist, t + 3); link(t + 3, t + 2); link(t + 2, t + 1); link(t + 1, t); }
export const PARENT = P;
const ORDER = [...Array(70).keys()].sort((a, b) => depth(a) - depth(b));
function depth(j) { let d = 0; while (P[j] >= 0) { j = P[j]; d++; } return d; }

// Random error of one reading, mm: sideways, up-down, depth. Measured on five webcam-quality clips; the camera at hand is
// compared with these as it runs.
const HISS = new Float64Array(213); const hiss = (joints, x, y, z) => joints.forEach(j => HISS.set([x / 1000, y / 1000, z / 1000], 3 * j));
hiss([...Array(70).keys()], 0.8, 0.9, 1.2); hiss([0], 5, 5, 4.5); hiss([1, 2, 3, 4], 4.5, 4.5, 3); hiss([5, 6, 67, 68], 2.5, 2.5, 6); hiss([7, 8, 63, 64, 65, 66], 4, 4, 12); hiss([62, 41], 4.5, 5, 10); hiss([69], 4, 4, 16);
hiss([9, 10], 1, 0.9, 2.7); hiss([11, 12], 4.5, 4.5, 15); hiss([13, 14], 5, 5, 16); hiss([15, 16, 17, 18, 19, 20], 5.5, 5, 3); hiss([24, 28, 32, 36, 40, 45, 49, 53, 57, 61], 2.2, 1.6, 3.7); hiss([70], 3.2, 3.8, 45);
const GAUGE = [0, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 24, 28, 32, 36, 40, 41, 45, 49, 53, 57, 61, 62, 69];      // bones used to judge the camera

export const TUNING = {                    // found by search on slow, brisk and fast movement of two test people, checked on a third
  drift: 0.00017,                       // holding still: may creep this far in a second, metres
  pace: [1.1, 3.5, 25],                  // changes of speed expected of a forearm-sized bone, m/s^2: flowing, brisk, sudden. Shorter bones scale down
  bodyPace: [0.18, 0.32, 20],             // the same for the body as a whole
  up: [0.007, 0.0067, 0.046],           // chance per reading of going from still to flowing, flowing to brisk, brisk to sudden
  down: [0.017, 0.00033, 0.039],            // and of calming down again: flowing to still, brisk to flowing, sudden to brisk
  jump: 0.0017,                         // chance of a still or flowing bone moving suddenly, straight away
  noise: 12,                           // how much noise to assume. The one dial between steady (higher) and quick (lower)
  caution: 0.47,                           // how clear a speed must be before it is used to predict
  coast: 1.1,                         // predicted motion dies away over this many seconds
  blend: 0.015,                         // corrections are eased in over this many seconds
};
const SURE = 0.0275;               // the network's uncertainty for a clearly visible joint
const N = 213, M = 4;

export class BodyFilter {
  constructor(tuning = {}) { this.k = { ...TUNING, ...tuning }; this.reset(); }
  reset() {
    const z = () => new Float64Array(N), m = () => Array.from({ length: M }, z);
    Object.assign(this, { t: null, seen: 0, rough: 1, x: z(), v: z(), X: m(), V: m(), A: m(), B: m(), C: m(), odds: Array.from({ length: 71 }, () => [0.3, 0.4, 0.2, 0.1]), size: new Float64Array(70), z: z(), z1: z(), z2: z(), was: null, gap: z(), gapAt: 0 });
  }

  /** joints: 70 x [x, y, z] around the body centre; place: body position in camera space; sigma: 70 uncertainties; t: capture time, seconds. */
  update(joints, place, sigma, t) {
    const { k, z, X, V, A, B, C } = this, first = this.t === null, dt = first ? 0 : Math.min(0.2, Math.max(0.004, t - this.t)); this.t = t; this.seen++;
    this.z2.set(this.z1); this.z1.set(z);
    for (let a = 0; a < 3; a++) { const hip = (joints[27 + a] + joints[30 + a]) / 2; for (let j = 0; j < 70; j++) z[3 * j + a] = joints[3 * j + a] - (P[j] < 0 ? hip : joints[3 * P[j] + a]); z[210 + a] = place[a] + hip; }
    for (let j = 0; j < 70; j++) { const L = Math.hypot(z[3 * j], z[3 * j + 1], z[3 * j + 2]); this.size[j] += (L - this.size[j]) * (first ? 1 : Math.max(1 / this.seen, 0.01) * Math.min(1, (SURE / sigma[j]) ** 2)); }
    if (first) { for (let m = 0; m < M; m++) { X[m].set(z); for (let i = 0; i < N; i++) { A[m][i] = HISS[i] ** 2; C[m][i] = m ? 0.3 : 0; } } this.x.set(z); return; }
    // How noisy is this camera? Compare how far readings stray from a straight line with what is usual; the median bone is rarely the one moving.
    if (this.seen > 2) { const r = GAUGE.map(j => { let s = 0; for (let i = 3 * j; i < 3 * j + 3; i++) s += ((z[i] - 2 * this.z1[i] + this.z2[i]) / HISS[i]) ** 2; return s / 18; }).sort((p, q) => p - q)[GAUGE.length >> 1] / 0.79; this.rough += (Math.min(16, Math.max(0.04, r)) - this.rough) * (this.seen < 20 ? 0.2 : 0.03); }

    for (let j = 0; j <= 70; j++) {
      const body = j === 70, scale = body ? 1 : Math.min(1.2, Math.max(0.08, this.size[j] / 0.27)), q = [0, ...(body ? k.bodyPace : k.pace)].map(v => v * scale), odds = this.odds[j];
      const { up, down, jump } = k, T = [[1 - up[0] - jump, up[0], 0, jump], [down[0], 1 - down[0] - up[1] - jump, up[1], jump], [0, down[1], 1 - down[1] - up[2], up[2]], [0, 0, down[2], 1 - down[2]]], doubt = body ? 1 : Math.max(1, sigma[j] / (SURE * 1.05)) ** 5, next = [0, 0, 0, 0], fit = [0, 0, 0, 0], mix = [[], [], [], []];
      for (let n = 0; n < M; n++) { for (let m = 0; m < M; m++) next[n] += T[m][n] * odds[m]; for (let m = 0; m < M; m++) mix[n][m] = T[m][n] * odds[m] / next[n]; }
      for (let i = 3 * j; i < 3 * j + 3; i++) {
        const R = HISS[i] ** 2 * k.noise * this.rough * doubt, old = [0, 1, 2, 3].map(m => [X[m][i], V[m][i], A[m][i], B[m][i], C[m][i]]);
        for (let n = 0; n < M; n++) {
          let x = 0, v = 0, a = 0, b = 0, c = 0; for (let m = 0; m < M; m++) { x += mix[n][m] * old[m][0]; v += mix[n][m] * old[m][1]; }
          for (let m = 0; m < M; m++) { const w = mix[n][m], dx = old[m][0] - x, dv = old[m][1] - v; a += w * (old[m][2] + dx * dx); b += w * (old[m][3] + dx * dv); c += w * (old[m][4] + dv * dv); }
          if (n === 0) { v = b = c = 0; a += k.drift ** 2 * dt * scale; }
          else { x += v * dt; a += 2 * dt * b + dt * dt * c + q[n] ** 2 * dt ** 4 / 4; b += dt * c + q[n] ** 2 * dt ** 3 / 2; c += q[n] ** 2 * dt * dt; }
          const S = a + R, d = z[i] - x, g = a / S, h = b / S; fit[n] -= 0.5 * (d * d / S + Math.log(S));
          X[n][i] = x + g * d; V[n][i] = v + h * d; A[n][i] = (1 - g) * a; B[n][i] = (1 - g) * b; C[n][i] = c - h * b;
        }
      }
      const top = Math.max(...fit); let sum = 0; for (let n = 0; n < M; n++) sum += odds[n] = next[n] * Math.exp(Math.max(-60, fit[n] - top)); for (let n = 0; n < M; n++) odds[n] = Math.max(1e-6, odds[n] / sum);
      let speed = 0, vague = 1e-9;
      for (let i = 3 * j; i < 3 * j + 3; i++) { let p = 0, u = 0; for (let n = 0; n < M; n++) { p += odds[n] * X[n][i]; u += odds[n] * V[n][i]; } this.x[i] = p; this.v[i] = u; vague += odds.reduce((q, o, n) => q + o * (C[n][i] + (V[n][i] - u) ** 2), 0); speed += u * u; }
      // Predict ahead only as far as the speed can be trusted: fully in a quick swing, hardly at all when the speed is mostly noise
      const trust = speed / (speed + k.caution * vague); for (let i = 3 * j; i < 3 * j + 3; i++) this.v[i] *= trust;
    }
  }

  /** Body to draw at time t (seconds): 70 joints in camera space. Call once per picture, with t moving forward. */
  at(t, out = new Float64Array(210)) {
    const { x, v, k, gap } = this, reach = from => k.coast * (1 - Math.exp(-Math.min(0.3, Math.max(0, t - from)) / k.coast)), go = reach(this.t);
    if (this.was && this.was.t !== this.t) { // a new reading arrived: start from the path being drawn and ease over to the new one
      const w = this.was, g = reach(w.t), fade = Math.exp(-Math.max(0, t - this.gapAt) / k.blend); for (let i = 0; i < N; i++) gap[i] = w.x[i] + w.v[i] * g + gap[i] * fade - x[i] - v[i] * go; this.gapAt = t;
    }
    if (!this.was || this.was.t !== this.t) this.was = { t: this.t, x: Float64Array.from(x), v: Float64Array.from(v) };
    const f = Math.exp(-Math.max(0, t - this.gapAt) / k.blend), show = i => x[i] + v[i] * go + gap[i] * f;
    return this.build(show, out);
  }

  /** Body as last measured, without prediction. Does not disturb what is being drawn, unlike at(), which remembers each call as a picture. */
  measured() { return this.build(i => this.x[i], new Float64Array(210)); }

  build(show, out) {
    const root = [show(210), show(211), show(212)];
    for (const j of ORDER) { const a = show(3 * j), b = show(3 * j + 1), c = show(3 * j + 2), s = this.size[j] / (Math.hypot(a, b, c) || 1), p = P[j]; out[3 * j] = (p < 0 ? root[0] : out[3 * p]) + a * s; out[3 * j + 1] = (p < 0 ? root[1] : out[3 * p + 1]) + b * s; out[3 * j + 2] = (p < 0 ? root[2] : out[3 * p + 2]) + c * s; }
    return out;
  }
}
