// You, in the game: runs the body tracker and turns its camera-space joints into a body standing on the stage.
// Stage axes: x to the right, y up from the floor, z towards the viewer. You are seen from behind, facing the wall at -z, so your left is
// the left of the screen.
import { BodyFilter } from '../filter.js';
import { Moves, Leap, crouch, aloft } from './moves.js';

const clock = () => (performance.timeOrigin + performance.now()) / 1000, LEAD = 0.042;        // draw this far ahead: camera and display delay
const STRIKERS = [{ name: 'left hand', at: [53, 57], root: 5 }, { name: 'right hand', at: [32, 36], root: 6 }, { name: 'left foot', at: [15, 13], root: 9 }, { name: 'right foot', at: [18, 14], root: 10 }];
const SIDE_GAIN = 1.5, HEIGHT = 1.75;

const mid = (a, b, k = 0.5) => a.map((v, i) => v + (b[i] - v) * k), sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
/** Turns a vector the way that brings `up` upright: the shortest turn from it to (0, 1, 0). */
const upright = (up, [x, y, z]) => { const a = -up[2], b = up[0], k = 1 / (1 + up[1]), cx = -b * y, cy = b * x - a * z, cz = a * y; return [x + cx - b * cy * k, y + cy + (b * cx - a * cz) * k, z + cz + a * cy * k]; };

export class Player {
  constructor() {
    this.filter = new BodyFilter(); this.up = [0, 1, 0]; this.ground = null; this.middle = null; this.scale = 1; this.seenAt = -1e9; this.readings = 0;
    this.joints = null; this.strikers = STRIKERS.map(s => ({ ...s, p: null, was: null, v: [0, 0, 0], speed: 0, path: [] })); this.onReading = null; this.last = null; this.moves = new Moves(); this.slam = 0; this.kept = null; this.shown = null; this.sink = this.pin = 0; this.leap = new Leap(); this.ease = 0;
  }
  /** Seconds since the camera last saw the player's face; somebody who squats close to a laptop drops below its picture. */
  get away() { return clock() - this.seenAt; }
  get here() { return this.away < 0.5; }
  /** Off the floor, or last seen shooting up out of the picture. */
  get air() { const m = this.moves; return this.away < 1 && (m.flying || this.away > 0.12 && m.t - m.quickAt < 0.1); }

  /** Pushing off the floor: on the way up fast, but maybe not off it yet. */
  get push() { const m = this.moves; return this.away < 0.3 && m.t - m.quickAt < 0.05 && m.rise > -0.25; }

  /** onWait is called while the tracker is still warming up (the Mac app starts it in the background; a web page has to load it first, and says which part, 0 to 1, it has). */
  async start(video, onWait) {
    if (!navigator.mediaDevices) throw new Error('This browser shares the camera only with secure pages (https).');
    const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60 }, facingMode: 'user' } });
    try {
      video.srcObject = stream; await video.play(); const track = stream.getVideoTracks()[0], worker = new Worker('../camera.js', { type: 'module' });
      await new Promise((ok, no) => { worker.onmessage = ({ data }) => { if (data.open) ok(); else if (data.waiting) onWait?.(data.part); else if (data.closed) no(new Error(data.why ?? 'The body tracker is not running. Start server.py, then reload.')); }; worker.onerror = e => no(new Error(e.message)); worker.postMessage({ socket: window.APP?.tracker ?? `ws://${location.host}/track`, patience: window.APP ? 240 : 0 }); });
      worker.onmessage = ({ data }) => { if (data.found !== undefined) this.read(data); };
      if (window.MediaStreamTrackProcessor) { const { readable } = new MediaStreamTrackProcessor({ track, maxBufferSize: 1 }); worker.postMessage({ frames: readable }, [readable]); }
      else { const next = async (t, m) => { video.requestVideoFrameCallback(next); const frame = await createImageBitmap(video); worker.postMessage({ frame, at: performance.timeOrigin + (m.captureTime ?? t) }, [frame]); }; video.requestVideoFrameCallback(next); }
    } catch (e) { stream.getTracks().forEach(t => t.stop()); throw e; }
  }

  read(r) {
    const face = r.flat ? r.flat[1] : 0, throat = r.flat ? r.flat[2 * 69 + 1] : 0, inside = throat > 0.02 * r.H && face < 0.985 * r.H;      // below the picture the rest is guesswork; a jump may take the head out at the top
    if (!r.found || !inside) { if (this.away > 0.6) { this.filter.reset(); this.joints = null; } return; }
    if (this.away > 0.25) { this.filter.reset(); for (const s of this.strikers) { s.p = s.arm = null; s.path = []; } }      // back again: no swing across the gap, and no pull from where he was
    this.last = r; this.seenAt = clock(); this.readings++; this.filter.update(r.joints, r.place, r.sigma, r.t / 1000); this.level(r);
    // Strikes are judged on the raw readings: they arrive before the smoothed figure gets there, and keep the full speed
    const o = new Float64Array(210); for (let i = 0; i < 210; i++) o[i] = r.joints[i] + r.place[i % 3];
    const q = this.toStage(o), dt = this.readAt ? Math.min(0.2, r.t / 1000 - this.readAt) : 0; this.readAt = r.t / 1000;
    // path: the last fifth of a second. p, v: the hand on the stage; arm, armTo: the hand as seen from its shoulder, which swaying and stepping do not move
    for (const s of this.strikers) {
      const p = [0, 1, 2].map(a => s.at.reduce((v, j) => v + q[3 * j + a], 0) / s.at.length); s.was = s.p ?? p; s.p = p; const arm = p.map((v, a) => v - q[3 * s.root + a]), before = s.arm ?? arm; s.arm = arm; s.sigma = r.sigma[s.at[0]];
      if (dt > 0.01) { s.v = p.map((v, a) => (v - s.was[a]) / dt); s.speed = Math.hypot(...s.v); s.path.push({ t: r.t / 1000, p: s.was, v: s.v, speed: s.speed, arm: before, armTo: arm, dt }); while (s.path[0].t < r.t / 1000 - 0.2) s.path.shift(); }
    }
    this.slam = this.moves.read(r.t / 1000, q[1], this.strikers[0].p[1], this.strikers[1].p[1], this.neck(r));
    this.onReading?.(dt);
  }

  /** Height of the neck, from its place in the picture alone. How far away it is wobbles from reading to reading, so only the slow average of that sets the scale. */
  neck(r) { const metres = (r.place[2] + r.joints[3 * 69 + 2]) / (r.focal ?? 1.05 * Math.hypot(r.W, r.H)); this.perPixel = this.readings < 30 ? metres : this.perPixel + (metres - this.perPixel) * 0.02; return (r.H / 2 - r.flat[2 * 69 + 1]) * this.perPixel * this.scale; }

  /** Learns which way is up, where the floor is and how tall the player is, from the moments they stand straight. */
  level(r) {
    if ((this.moves.low > 0.08 || this.moves.rise > 0.06) && this.readings > 30) return;         // not while squatting or jumping: the floor stays where it is
    const o = this.filter.measured(), p = j => [o[3 * j], -o[3 * j + 1], -o[3 * j + 2]], feet = Math.max(r.sigma[13], r.sigma[14]) < 0.03, low = feet ? mid(p(13), p(14)) : mid(p(9), p(10)), lean = unit(sub(p(69), low));
    const straight = dot(unit(sub(p(9), p(11))), unit(sub(p(11), p(13)))) > 0.95, first = this.ground === null; this.up = unit(mid(this.up, lean, first ? 1 : straight && lean[1] > 0.85 ? 0.02 : 0));
    const under = Math.min(...[13, 14, 15, 17, 18, 20].map(j => dot(p(j), this.up))) - 0.03; this.ground = first ? under : this.ground + (under - this.ground) * (under < this.ground && feet ? 0.08 : 0.006);
    const b = this.filter.size, tall = b[13] + b[11] + (b[14] + b[12] - b[13] - b[11]) / 2 + b[69] + b[0] + 0.24; this.scale += (HEIGHT / tall - this.scale) * (this.readings < 30 ? 0.2 : 0.01);
  }
  /** Forget where the player stood; the next pose becomes the middle of the stage. */
  recentre() { this.middle = null; }

  toStage(o) { // camera space (y down, z away) -> stage, keeping only sideways and vertical travel
    const out = new Float64Array(210), up = this.up, hip = upright(up, [(o[27] + o[30]) / 2, -(o[28] + o[31]) / 2, -(o[29] + o[32]) / 2]), g = this.ground, s = this.scale; this.middle ??= hip[0];
    const shift = (this.middle - hip[0]) * SIDE_GAIN * s; this.x = shift;
    for (let j = 0; j < 210; j += 3) { const v = upright(up, [o[j], -o[j + 1], -o[j + 2]]); out[j] = shift - (v[0] - hip[0]) * s; out[j + 1] = (v[1] - g) * s; out[j + 2] = (hip[2] - v[2]) * s; }
    return out;
  }
  /** The body for a picture drawn at `stamp` (animation frame time). dip: 'hammer' or 'jump' when one is coming, so bent knees are drawn deeper than they are; near: a barrel is so close that he starts with your push, not when you are off the floor; under: one is still rolling underneath.
   *  When the camera loses the player he stays on the stage, crouching if they went down, and eases back when they return. */
  pose(stamp, dip = '', near = false, under = false) {
    const ducking = dip === 'hammer';
    const dt = Math.min(0.05, Math.max(0, (stamp - (this.drawnAt ?? stamp)) / 1000)); this.drawnAt = stamp; if (!this.last || this.away > 6) { this.shown = this.kept = null; return this.joints = null; }
    const live = this.away < 0.14 || !this.kept, low = this.moves.low, base = live ? this.toStage(this.filter.at(Math.min((performance.timeOrigin + stamp) / 1000 + LEAD, this.last.t / 1000 + 0.15))) : this.kept; if (live && low < 0.08 && !this.air) this.kept = base;
    const deep = live ? (ducking ? Math.max(0, Math.min(0.34, low * 1.4, 0.6 - low)) : dip && !this.air ? Math.max(0, Math.min(0.2, low * 0.9)) : 0) : ducking || low > 0.1 && this.away < 2.5 ? 0.5 : 0; this.sink += (deep - this.sink) * (1 - Math.exp(-dt / 0.07));
    // off the floor the leap alone says how high the feet are: your own height, which reaches the screen late and shaky, is taken out
    const leap = this.leap, feet = Math.max(0, Math.min(base[40], base[43]) - 0.1); leap.step(dt, this.air || near && this.push, this.moves.flying ? this.moves.peak : 0, under); this.pin += ((leap.u >= 0 || this.air ? 1 : 0) - this.pin) * (1 - Math.exp(-dt / 0.07));
    const out = aloft(crouch(base, Math.max(this.sink, leap.squash)), leap.y - feet * this.pin, leap.tuck, 0.09 * Math.abs(leap.pace));
    if (this.shown && live !== this.wasLive) { this.jump = this.shown.map((v, i) => v - out[i]); this.ease = 1; } this.wasLive = live;
    this.ease *= Math.exp(-dt / 0.12); if (this.ease > 0.005) for (let i = 0; i < 210; i++) out[i] += this.jump[i] * this.ease; return this.joints = this.shown = out;
  }
}
