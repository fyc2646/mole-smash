// node filter.test.mjs
import assert from 'node:assert/strict';
import { BodyFilter, PARENT } from './filter.js';

let seed = 1; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647 - 0.5, sure = new Float64Array(70).fill(0.027), WRIST = 186;
const body = a => { const j = new Float64Array(210); j.set([0.1, 0, 0], 27); j.set([-0.1, 0, 0], 30); j.set([0, -0.5, 0], 207); j.set([0.2, -0.5, 0], 15); j.set([0.2 + 0.28 * Math.cos(a), -0.5 + 0.28 * Math.sin(a), 0], 21); j.set([0.2 + 0.54 * Math.cos(a), -0.5 + 0.54 * Math.sin(a), 0], WRIST); return j; };
function play(angle, noise) { // 30 readings a second, 65 ms late, shown at 60 Hz
  const f = new BodyFilter(); let i = 0, err = 0, held = 0, n = 0; const seen = [];
  for (let t = 0; t < 6; t += 1 / 60) {
    while (i / 30 + 0.065 <= t) { f.update(body(angle(i / 30)).map(v => v + noise * 2 * rnd()), [0, 0, 2], sure, i / 30); i++; }
    if (t < 1) continue; const o = f.at(t), g = body(angle(t)), h = body(angle((i - 1) / 30)), d = (p, q) => Math.hypot(p[WRIST] - q[WRIST], p[WRIST + 1] - q[WRIST + 1]);
    err += d(o, g) ** 2; held += d(h, g) ** 2; n++; seen.push(Float64Array.from(o));
  }
  return { err: Math.sqrt(err / n), held: Math.sqrt(held / n), seen };
}
const swing = play(t => 1.1 * Math.sin(2 * Math.PI * 0.8 * t), 0.004), still = play(() => 0.4, 0.008), flow = play(t => 0.9 * Math.sin(2 * Math.PI * 0.12 * t), 0.012);
const shake = s => Math.sqrt(s.slice(4, -4).reduce((q, o, i) => q + [0, 1].reduce((r, a) => r + (o[WRIST + a] - (s[i][WRIST + a] + s[i + 8][WRIST + a]) / 2) ** 2, 0), 0) / (s.length - 8));
assert(shake(flow.seen) < 0.004, `slow movement is free of shake (${(1000 * shake(flow.seen)).toFixed(1)} mm from readings that are 7 mm rough)`);
assert(swing.err < 1.05 * swing.held, `a quick swing lags no more than the last reading does (${swing.err.toFixed(3)} vs ${swing.held.toFixed(3)} m)`);
assert(still.err < 0.007, `a still hand stays still (${(1000 * still.err).toFixed(1)} mm)`);
const len = o => Math.hypot(o[WRIST] - o[21], o[WRIST + 1] - o[22], o[WRIST + 2] - o[23]), all = swing.seen.map(len);
assert(Math.max(...all) - Math.min(...all) < 0.012, 'the forearm keeps its length');
assert(PARENT[62] === 7 && PARENT[7] === 5 && PARENT[41] === 8 && PARENT[69] === -1, 'the skeleton is wired correctly');
{ // looking at the measured body between pictures must not change what is drawn
  const a = new BodyFilter(), b = new BodyFilter(); let worst = 0;
  for (let i = 0; i < 60; i++) { const j = body(Math.sin(i / 10)); a.update(j, [0, 0, 2], sure, i / 30); b.update(j, [0, 0, 2], sure, i / 30); b.measured(); for (const q of [0.05, 0.067]) { const u = a.at(i / 30 + q), v = b.at(i / 30 + q); for (let n = 0; n < 210; n++) worst = Math.max(worst, Math.abs(u[n] - v[n])); } }
  assert.equal(worst, 0, 'measured() leaves the drawing alone');
}
console.log('ok');
