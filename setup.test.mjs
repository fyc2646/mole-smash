// node setup.test.mjs
import assert from 'node:assert'; import { Setup, place, fault } from './setup.js';
/** A reading of somebody Z metres away; high: how far the camera is tilted, as the height of the neck in the picture (0 top, 1 bottom); x: 0..1 across; arms: how far each hand is out from its shoulder, metres. */
function reading(Z, high = 0.37, x = 0.5, { t = 0, arms = 0.05, focal = 955 } = {}) { const W = 1280, H = 720, m = focal / Z, r = { t, W, H, focal, flat: new Float32Array(140), joints: new Float32Array(210), place: [0, 0, Z], sigma: new Float32Array(70).fill(0.03) }, set = (j, a, b) => { r.flat[2 * j] = x * W + a * m; r.flat[2 * j + 1] = high * H + b * m; }; set(69, 0, 0); set(5, 0.18, 0.02); set(6, -0.18, 0.02); set(62, 0.18 + arms, 0.02); set(41, -0.18 - arms, 0.02); return r; }
/** Keeps a reading before the camera for some seconds. */
function play(steps) { const s = new Setup(), log = []; let t = 0; for (const [secs, make, every = 1 / 30] of steps) for (const end = t + secs; t < end; t += every) { const r = make?.({ t: t * 1000 }); s.update(r ? { ...r, t: t * 1000 } : null, every); if (log.at(-1) !== s.hint) log.push(s.hint); } return { s, log }; }
const at = (Z, high = 0.37, x = 0.5) => o => reading(Z, high, x, o), wide = (Z, high = 0.37, x = 0.5) => o => reading(Z, high, x, { ...o, arms: 0.55 });
// the place of the best recorded game is good, and so are the usual two to three metres
for (const [Z, high] of [[1.74, 0.41], [2.1, 0.37], [2.6, 0.34], [3.2, 0.33]]) assert.deepEqual(play([[2, at(Z, high)], [1, wide(Z, high)]]).log, ['hold', 'arms', 'done'], `${Z} m`);
for (const [what, Z, high, x] of [['back', 1.2, 0.4, 0.5], ['back', 1.5, 0.45, 0.5], ['closer', 4.4, 0.35, 0.5], ['up', 2.2, 0.2, 0.5], ['down', 2.2, 0.68, 0.5], ['left', 2.2, 0.37, 0.2], ['right', 2.2, 0.37, 0.8]]) { const { s, log } = play([[3, at(Z, high, x)]]); assert.equal(s.hint, what, `${Z} m, neck at ${high}, ${x} across`); assert.equal(s.step, 'place'); }
assert.deepEqual(play([[1, null], [1, at(1.1)], [0.5, at(1.4)], [3, at(2)], [1, wide(2)]]).log, ['none', 'back', 'hold', 'arms', 'done'], 'walking back from the laptop');
assert.deepEqual(play([[8, at(1.55, 0.36)], [3, at(1.55, 0.36)], [1, wide(1.55, 0.36)]]).log, ['back', 'arms', 'fair'], 'a small room will do after a while'); assert.equal(play([[30, at(1.1)]]).s.step, 'place', 'but not a place where the hips are never seen');
assert.equal(play([[2, at(2)], [12, at(2)]]).s.hint, 'done', 'nobody is made to open their arms'); assert.equal(play([[2, at(2)], [2, at(1)]]).s.step, 'place', 'walking off starts over');
{ const edge = 955 / (720 / 1.23); assert(play([[3, o => reading(edge * (1 + 0.012 * Math.sin(o.t / 90)), 0.39, 0.5, o)]]).log.filter(h => h === 'back').length < 2, 'swaying at the limit does not make it flicker'); }
assert(play([[4, at(2), 1 / 15]]).s.dark(12) && !play([[4, at(2)]]).s.dark(12) && !play([[4, at(2), 1 / 15]]).s.dark(60), 'a slow camera means darkness, a slow computer does not');
console.log('ok');
