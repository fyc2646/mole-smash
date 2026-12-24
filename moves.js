// Moves of the whole body, read from a few heights: ducking, jumping, and raising both hands to slam them down.
export const DUCK = 0.17;           // metres the head has to drop: a dip of the knees, small enough to stay in a laptop camera's view
/** The same pose crouched d metres deeper: feet stay, knees go forward, everything else sinks. joints: 70 x [x, y, z] on the stage; the figure faces -z. */
export function crouch(o, d) {
  const hips = (o[28] + o[31]) / 2, k = Math.max(0, Math.min(d, hips - 0.42)), out = Float64Array.from(o);
  for (let j = 0; j < 70; j++) { if (j >= 13 && j <= 20) continue; const knee = j === 11 || j === 12; out[3 * j + 1] -= knee ? k * 0.4 : k; if (knee) out[3 * j + 2] -= k * 0.5; } return out;
}
/** The same pose y metres off the floor. tuck 0..1: knees out and heels up; stretch: how much head and trunk run ahead of the legs. */
export function aloft(o, y, tuck, stretch = 0) {
  const out = Float64Array.from(o), middle = (o[27] + o[30]) / 2;
  for (let j = 0; j < 70; j++) { const knee = j === 11 || j === 12, foot = j >= 13 && j <= 20, side = Math.sign(o[3 * j] - middle); out[3 * j + 1] += y + (knee ? 0.12 * tuck : foot ? 0.26 * tuck : stretch); if (knee) { out[3 * j] += side * 0.1 * tuck; out[3 * j + 2] -= 0.18 * tuck; } } return out;
}
const RISE = 0.18, FALL = 0.27, LAND = 0.3;      // seconds up, seconds down, seconds to recover from landing
/** The jump of the cat. Yours starts it, and the higher you jump the higher he does, but he always goes well over a barrel (0.46 m). */
export class Leap {
  constructor() { this.y = this.pace = 0; this.top = 1; this.u = -1; this.was = false; this.since = 9; this.start = this.touch = false; }
  /** air: you are off the floor; peak: how high you got so far; hold: something is still rolling underneath him. Sets y, pace (1 at take-off, -1 on landing), and for one step start and touch, when he leaves the floor and lands. */
  step(dt, air, peak = 0, hold = false) {
    const goal = Math.min(0.95, 0.55 + 0.8 * peak); this.touch = false; this.since += dt; this.start = air && !this.was && (this.u < 0 || this.u > RISE + 0.12);
    if (this.start) { this.top = goal; this.u = RISE * (1 - Math.sqrt(1 - Math.min(1, this.y / goal))); }
    this.was = air; if (this.u < 0) return; if (this.u < RISE + 0.05) this.top += Math.max(0, goal - this.top) * (1 - Math.exp(-dt / 0.04));
    this.u += dt; if (hold && this.u > RISE + 0.05) this.u = Math.max(RISE + 0.05, this.u - dt); const w = this.u - RISE, k = w / (w < 0 ? RISE : FALL); this.y = this.top * (1 - k * k); this.pace = -k;
    if (k >= 1) { this.u = -1; this.y = this.pace = 0; this.since = 0; this.touch = true; }
  }
  get tuck() { const k = Math.min(1, this.y / 0.5); return k * k * (3 - 2 * k); }
  /** Metres he sinks into his knees after landing. */
  get squash() { return this.since < LAND ? 0.24 * Math.sin(Math.PI * (this.since / LAND) ** 0.6) : 0; }
}
// A jump lifts the body this far above standing, and quicker than going on tiptoe does. Metres, metres a second
const LIFT = 0.075, TAKEOFF = 1;
export class Moves {
  constructor() { this.tall = this.rest = null; this.t = 0; this.low = 0; this.held = 0; this.upAt = -9; this.raised = false; this.trail = []; this.path = []; this.quickAt = -9; this.rise = 0; this.flying = false; this.peak = 0; this.leftAt = -9; }
  /** t in seconds; heights in metres; body: the neck, measured from wherever. Sets low (how far the head has dropped), raised, rise (body above standing height) and flying;
   *  leap is the height of a jump at the reading that ends it, else 0. Returns the speed of a slam at the moment it lands, else 0. */
  read(t, nose, left, right, body = nose) {
    const dt = Math.min(0.2, Math.max(0, t - this.t)), rate = this.flying ? 0 : (this.since ??= t) > t - 2 ? 4 : 0.7; this.t = t; this.tall ??= nose; this.rest ??= body;      // standing height: quick to rise at first, slow to forget, and a jump is not standing
    this.tall += (nose - this.tall) * (1 - Math.exp(-dt * (nose > this.tall ? rate : 0.05))); this.low = this.tall - nose; if (t - this.since < 2) this.rest += (body - this.rest) * (1 - Math.exp(-dt * 4)); else if (!this.flying) this.rest += Math.max(-0.02 * dt, Math.min(0.06 * dt, body - this.rest));      // creeps towards the height he has three quarters of the time or more: a squat or a jump barely moves it
    this.rise = body - this.rest;
    this.path.push([t, body]); while (this.path.length > 2 && this.path[0][0] < t - 0.13) this.path.shift(); const [t0, y0] = this.path[0]; if (t - t0 > 0.05 && (body - y0) / (t - t0) > TAKEOFF) this.quickAt = t; this.leap = 0;
    if (!this.flying && this.rise > LIFT && t - this.quickAt < 0.2) { this.flying = true; this.peak = 0; this.leftAt = t; }
    if (this.flying) { this.peak = Math.max(this.peak, this.rise); if (this.rise < 0.04) { this.flying = false; this.leap = this.peak; } else if (t - this.leftAt > 1.1) this.flying = false; }      // nobody stays up that long: the camera moved, or he stood taller
    this.raised = Math.min(left, right) > nose + 0.02; this.held = this.raised ? this.held + dt : 0; if (this.held > 0.08) this.upAt = t;
    const hands = (left + right) / 2; this.trail.push([t, hands]); while (this.trail[0][0] < t - 0.35) this.trail.shift();
    if (t - this.upAt > 0.8 || this.raised || Math.max(left, right) > this.tall - 0.45) return 0;
    let speed = 0; for (let i = 2; i < this.trail.length; i++) speed = Math.max(speed, (this.trail[i - 2][1] - this.trail[i][1]) / (this.trail[i][0] - this.trail[i - 2][0])); this.upAt = -9; return speed > 2 ? speed : 0;
  }
}
