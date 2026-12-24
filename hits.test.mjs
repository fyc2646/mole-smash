// node hits.test.mjs: the hits a player would swear by must count, and a hand that is only held up must not.
import assert from 'node:assert'; import { contact } from './hits.js';
const EYE = 4.15, Z = -0.42, mole = (x, y, kind = 'plain') => ({ x, y, z: Z, kind });
/** Moves a hand through points at 30 readings a second and returns the first hit. shoulder: where the right shoulder is at each reading. */
function play(points, m, { sigma = 0.028, shoulder = () => [0.19, 1.44, 0] } = {}) {
  const s = { p: null, path: [], sigma }; let i = 0;
  for (const p of points) { const arm = p.map((v, a) => v - shoulder(i)[a]), before = s.arm ?? arm; i++; s.was = s.p ?? p; s.p = p; s.arm = arm; s.v = p.map((v, a) => (v - s.was[a]) * 30); s.speed = Math.hypot(...s.v); s.path.push({ p: s.was, v: s.v, speed: s.speed, arm: before, armTo: arm, dt: 1 / 30 }); if (s.path.length > 6) s.path.shift(); const c = contact(s, m, EYE); if (c) return c; }
  return null;
}
const line = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a.map((v, k) => v + (b[k] - v) * i / n)), guard = [0.2, 1.4, -0.2];
assert(play(line(guard, [0.58, 0.64, Z], 4), mole(0.58, 0.64)), 'a plain hit');
const k = (EYE - 0) / (EYE - Z), cover = [0.58 * k, 2.15 + (0.64 - 2.15) * k, 0]; assert(play(line(guard, cover, 4), mole(0.58, 0.64)), 'a glove that covers the mole on screen, though nearer the viewer');
assert(play([...line(guard, [0.4, 0.98, -0.4], 4), [0.4, 0.98, -0.4]], mole(0.58, 0.64)), 'a swing that ends right beside it');
assert(play(line(guard, [0.58, 0.64, Z], 4), mole(0.58, 0.64)).speed > 5, 'full speed credited');
assert(!play(line(guard, [-0.58, 0.64, Z], 4), mole(0.58, 0.64)), 'the other side does not count');
assert(!play(Array.from({ length: 60 }, (_, i) => [0.58 + 0.02 * (i % 2), 0.7, Z]), mole(0.58, 0.64)), 'a trembling hand in front of it does not count');
assert(!play(line(guard, [0.58, 0.64, Z], 4), mole(0.58, 0.64), { sigma: 0.07 }), 'a hand the camera cannot see does not count');
const step = i => 0.07 * i; assert(!play(Array.from({ length: 9 }, (_, i) => [0.2 + step(i), 1.3, -0.2]), mole(0.56, 1.14), { shoulder: i => [0.19 + step(i), 1.44, 0] }), 'a resting hand carried past by a side step does not count');
assert(!play(line([0.25, 0.86, 0], [0.35, 1.3, -0.25], 9), mole(0.56, 1.14)), 'raising the hands into guard does not count');
assert(!play(line([0.3, 1.35, -0.25], [0.28, 0.86, 0], 9), mole(0.58, 0.64)), 'dropping the hands does not count');
assert(play(line([0.3, 1.12, -0.1], [0.44, 0.76, -0.12], 3), mole(0.58, 0.64)), 'but punching down to a lower inner hole does, although the arm points almost straight down');
assert(!play(line([0.24, 1.3, -0.1], [0.24, 0.8, -0.05], 4), mole(0.58, 0.64)), 'a hand dropped beside it does not'); 
assert(play(line(guard, [0.05, 2.0, -0.2], 4), { x: 0, y: 2.3, z: Z, kind: 'king' }), 'reaching up to the king counts');
console.log('ok');
