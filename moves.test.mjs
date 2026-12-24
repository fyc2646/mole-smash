// node moves.test.mjs
import assert from 'node:assert'; import { Moves, DUCK, crouch } from './moves.js';
/** path: [seconds, nose, left, right] corner points, played at 30 readings a second. Returns the slams and the deepest duck. */
function play(path) { const m = new Moves(), slams = []; let low = 0; for (let i = 1; i < path.length; i++) for (let t = path[i - 1][0]; t < path[i][0]; t += 1 / 30) { const k = (t - path[i - 1][0]) / (path[i][0] - path[i - 1][0]), [n, l, r] = [1, 2, 3].map(j => path[i - 1][j] + (path[i][j] - path[i - 1][j]) * k), s = m.read(t, n, l, r); low = Math.max(low, m.low); if (s) slams.push(s); } return { slams, low }; }
const stand = [0, 1.6, 1.4, 1.4];
let r = play([stand, [1, 1.6, 1.4, 1.4], [1.3, 1.6, 2.1, 2.1], [1.6, 1.6, 2.1, 2.1], [1.85, 1.45, 0.8, 0.8], [2.5, 1.6, 1.4, 1.4]]); assert.equal(r.slams.length, 1, 'both hands up, then slammed down'); assert(r.slams[0] > 3.5 && r.low < DUCK);
assert.equal(play([stand, [1, 1.6, 1.4, 1.4], [1.3, 1.6, 2.1, 2.1], [1.6, 1.6, 2.1, 2.1], [3, 1.6, 0.8, 0.8], [3.5, 1.6, 0.8, 0.8]]).slams.length, 0, 'lowering them slowly is not a slam');
assert.equal(play([stand, [1, 1.6, 1.4, 1.4], [1.2, 1.6, 2.1, 1.4], [1.4, 1.6, 0.9, 1.4], [1.7, 1.6, 1.4, 1.4]]).slams.length, 0, 'one hand is not a slam');
r = play([stand, [1, 1.6, 1.4, 1.4], [1.3, 1.25, 1.1, 1.1], [1.6, 1.6, 1.4, 1.4]]); assert(r.low > DUCK, 'a squat is a duck'); assert.equal(r.slams.length, 0);
assert(play([stand, [1, 1.6, 1.4, 1.4], [1.3, 1.5, 1.35, 1.35], [1.6, 1.6, 1.4, 1.4]]).low < DUCK, 'a nod is not');
{ const o = Float64Array.from({ length: 210 }, (_, i) => i % 3 === 1 ? 1 : 0), c = crouch(o, 0.4); assert(Math.abs(c[1] - 0.6) < 1e-9 && c[3 * 15 + 1] === 1 && Math.abs(c[28] - 0.6) < 1e-9, 'crouching lowers head and hips, not the feet'); assert(crouch(o, 5)[28] >= 0.42 - 1e-9, 'and stops above the floor'); }
/** Bodies in motion, 30 readings a second with a centimetre of shake: height(t) of nose and body above standing. */
function jumps(height, secs = 6, fps = 30) { const m = new Moves(), leaps = []; let seed = 1; const noise = () => ((seed = seed * 16807 % 2147483647) / 2147483647 - 0.5) * 0.02; for (let t = 0; t < secs; t += 1 / fps) { const h = height(t), n = noise(); m.read(t, 1.6 + h + n, 1.3, 1.3, 1.15 + h + n); if (m.leap) leaps.push(m.leap); } return { leaps, m }; }
const hop = (h, at) => t => { const v = Math.sqrt(2 * 9.81 * h), u = t - at, up = 2 * v / 9.81; return u < -0.45 || u > up + 0.35 ? 0 : u < 0 ? -0.22 * Math.sin(Math.PI * (u + 0.45) / 0.45) : u < up ? v * u - 4.905 * u * u : -0.15 * Math.sin(Math.PI * (u - up) / 0.35); };
for (const fps of [30, 15]) for (const h of [0.15, 0.25, 0.4]) { const { leaps, m } = jumps(t => hop(h, 3)(t) + hop(h, 4)(t), 6, fps); assert.equal(leaps.length, 2, `two jumps of ${h} m at ${fps} readings/s`); for (const l of leaps) assert(Math.abs(l - h) < 0.05, `${l} is not ${h}`); assert(m.low < DUCK && m.rise < 0.05, 'and afterwards he stands as tall as before'); }
const s01 = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }; assert.equal(jumps(t => 0.08 * (s01((t - 3) / 0.2) - s01((t - 4) / 0.2))).leaps.length, 0, 'tiptoes are not a jump');
assert.equal(jumps(t => -0.4 * (s01((t - 2) / 0.25) - s01((t - 3) / 0.25)) + 0.04 * (s01((t - 3.1) / 0.1) - s01((t - 3.3) / 0.2))).leaps.length, 0, 'getting up fast from a squat is not a jump');
assert.equal(jumps(t => -0.05 + 0.05 * Math.sin(t * 9)).leaps.length, 0, 'nor is bobbing');
console.log('ok');
