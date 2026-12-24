// Before the first game: is the player where the camera sees them well? Says what to change, one thing at a time, and when it is good.
// All lengths in metres at the player. above, below: how much the camera sees above and below the neck; side: to the nearer edge of the picture.
const GOOD = { above: 0.46, below: 0.72, tall: 1.22, far: 2.75, side: 0.75 }, FAIR = { above: 0.34, below: 0.6, tall: 1.05, far: 3.4, side: 0.6 };      // from recorded games: 0.54 and 0.78 gave 95% hits
const SAY = {
  none: ['Step into view', 'The camera cannot see you yet'], back: ['Step back', 'until the frame turns green'], closer: ['Come closer', 'until the frame turns green'],
  up: ['Tilt the camera up', 'Your head needs more room. On a laptop, tip the screen back'], down: ['Tilt the camera down', 'It should see your legs. On a laptop, tip the screen forward'],
  left: ['Step to your left', 'towards the middle'], right: ['Step to your right', 'towards the middle'], hold: ['Good spot!', 'Stay there'], arms: ['Open your arms wide', 'Both at once, as far as you can'], done: ['Perfect!', 'Remember this spot'], fair: ['Good enough!', 'A bit more distance would be even better'],
};
/** r: the newest reading, see camera.js. The first thing to change within these limits, or null. */
export function place(r) { const m = (r.focal ?? 1.05 * Math.hypot(r.W, r.H)) / (r.place[2] + r.joints[209]), x = r.flat[138], y = r.flat[139]; return { m, above: y / m, below: (r.H - y) / m, tall: r.H / m, left: x / m, right: (r.W - x) / m }; }
export function fault(p, limits, slack = 0) {
  const { above, below, tall, far, side } = limits, k = 1 - slack, high = p.above < above * k, low = p.below < below * k;
  if (p.tall < tall * k || high && low) return 'back'; if (p.tall > far / k) return 'closer';
  if (p.left < side * k) return 'left'; if (p.right < side * k) return 'right';      // the camera's left is the player's right, so somebody at its left edge has to go to their own left
  if (high) return p.below > below + above - p.above + 0.1 ? 'up' : 'back'; if (low) return p.above > above + below - p.below + 0.1 ? 'down' : 'back'; return null;      // tilting helps only when there is room to spare on the other side
}
/** Both arms stretched out sideways, as far as arms go. */
export function open(r, m) { return [[5, 62, 1], [6, 41, -1]].every(([s, w, side]) => r.sigma[w] < 0.06 && side * (r.flat[2 * w] - r.flat[2 * s]) > 0.4 * m && Math.abs(r.flat[2 * w + 1] - r.flat[2 * s + 1]) < 0.35 * m); }

export class Setup {
  constructor() { this.step = 'place'; this.hint = 'none'; this.held = this.fair = this.wait = this.part = 0; this.gap = 1 / 30; this.at = null; this.p = null; }
  /** r: the newest reading, null when nobody is seen; dt: seconds since the last call. Returns 'good' when the place is found, 'done' when all is well, else null. */
  update(r, dt) {
    if (r && this.at !== null && r.t > this.at) this.gap += (Math.min(0.2, (r.t - this.at) / 1000) - this.gap) * 0.05; if (r) this.at = r.t;
    if (!r) { this.hint = 'none'; this.p = null; this.held = 0; this.wait = 0; return null; }
    const now = place(r), k = 1 - Math.exp(-dt / 0.25); if (!this.p) this.p = now; else for (const a in now) this.p[a] += (now[a] - this.p[a]) * k;      // steps and sways do not make the hint flicker
    if (this.step === 'place') {
      const wrong = fault(this.p, GOOD, this.hint === 'hold' ? 0.05 : 0); this.held = wrong ? 0 : this.held + dt; this.fair = wrong && fault(this.p, FAIR) ? 0 : this.fair + dt; this.part = Math.min(1, this.held / 1.2); this.hint = wrong ?? 'hold';
      if (this.held > 1.2 || this.fair > 9) { this.wasFair = !!wrong; this.step = 'arms'; this.hint = 'arms'; this.held = this.wait = this.part = 0; return 'good'; }      // a small room is no reason not to play
    } else if (this.step === 'arms') {
      if (fault(this.p, FAIR, 0.08)) { this.step = 'place'; this.fair = this.held = 0; return null; }
      this.held = open(r, this.p.m) ? this.held + dt : Math.max(0, this.held - dt); this.wait += dt; this.part = Math.min(1, this.held / 0.4); if (this.held > 0.4 || this.wait > 10) { this.step = 'done'; this.hint = this.wasFair ? 'fair' : 'done'; this.part = 1; return 'done'; }
    }
    return null;
  }
  /** The camera takes its time although the tracker does not: it is dark. */
  dark(model) { return this.gap > 0.047 && model < 700 * this.gap; }
  get words() { return SAY[this.hint]; }
}

const LINES = [[5, 7, 62], [6, 8, 41], [5, 6, 10, 9, 5], [9, 11, 13], [10, 12, 14]], NECK = 0.37, TALL = 1.7;      // the outline to stand in: the neck this far down, this many metres from top to bottom
/** Draws over the camera picture: an outline of somebody in a good place, and what the camera has found of the player. */
export function drawSight(sheet, r, good, arms = false) {
  const W = sheet.width = Math.round(sheet.clientWidth * Math.min(2, globalThis.devicePixelRatio ?? 1)), H = sheet.height = Math.round(sheet.clientHeight * Math.min(2, globalThis.devicePixelRatio ?? 1)), g = sheet.getContext('2d'), m = H / TALL, X = v => W / 2 + v * m, Y = v => NECK * H + v * m, colour = good ? '#8fd14f' : '#ffd84a'; if (!W) return;
  g.lineJoin = g.lineCap = 'round'; const twice = (wide, ink = wide * 0.5) => { g.strokeStyle = '#3a2723'; g.lineWidth = wide + ink; g.stroke(); g.strokeStyle = colour; g.lineWidth = wide; g.stroke(); };
  g.beginPath(); const half = [[0.05, -0.355], [0.11, -0.45], [0.14, -0.3], [0.155, -0.2], [0.13, -0.1], [0.07, -0.05], [0.2, 0], ...(arms ? [[0.78, -0.03], [0.78, 0.07], [0.21, 0.13]] : [[0.24, 0.1]]), [0.2, 0.5], [0.2, 1.6]]; half.forEach(([x, y], i) => i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))); half.toReversed().forEach(([x, y]) => g.lineTo(X(-x), Y(y))); g.closePath(); g.fillStyle = good ? '#8fd14f2e' : '#fff6e426'; g.fill(); g.setLineDash([0.05 * m, 0.045 * m]); g.strokeStyle = '#fff6e4'; g.lineWidth = 0.014 * m; g.stroke(); g.setLineDash([]);      // a cat, of course: with ears
  if (!r) return; const k = W / r.W, at = j => [r.flat[2 * j] * k, r.flat[2 * j + 1] * k], seen = j => r.sigma[j] < 0.06; for (const l of LINES) { g.beginPath(); let on = false; for (const j of l) { if (!seen(j)) { on = false; continue; } g[on ? 'lineTo' : 'moveTo'](...at(j)); on = true; } twice(0.02 * m); }
  if (seen(0)) { const [x, y] = at(0), s = (r.focal ?? 1.05 * Math.hypot(r.W, r.H)) / (r.place[2] + r.joints[209]) * k; g.beginPath(); g.arc(x, y, 0.12 * s, 0, 7); twice(0.02 * m); } for (const j of [62, 41]) if (seen(j)) { g.beginPath(); g.arc(...at(j), 0.035 * m, 0, 7); g.fillStyle = '#e2382f'; g.fill(); g.strokeStyle = '#3a2723'; g.lineWidth = 0.01 * m; g.stroke(); }
}
