// Did a fist (or foot) hit this mole, and how fast? What you see decides: covering the mole on screen counts, whatever the depth.
// Metres: a glove this close hits at once; one that ends its swing (slows right down) this near hits too
const REACH = { king: [0.45, 0.65], other: [0.3, 0.44] }; export const CAMERA_Y = 2.15;
// Metres a second. A hit needs the arm itself to be thrown this fast (measured from the shoulder), and the hand to reach 7 mph; idling stays below
const SWING = 2.2, SLOWEST = 3.1;
export const GRACE = 0.3;      // seconds a mole can still be hit after it starts to duck, because the camera sees you late

/** Where a point on the stage appears, seen from the player's camera, on the plane at depth z. */
const seen = (p, z, eye) => { const k = (eye - z) / (eye - p[2]); return [p[0] * k, CAMERA_Y + (p[1] - CAMERA_Y) * k]; };
/** Closest a move from a to b comes to (x, y). */
function gap(a, b, x, y) { const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, k = l2 ? Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)) : 0; return Math.hypot(x - a[0] - k * dx, y - a[1] - k * dy); }

/** The fastest moment of the swing towards the mole in the last fifth of a second, metres per second. Winding up does not count. */
function swing(path, at) {
  return path.reduce((best, q) => { const d = at.map((v, a) => v - q.p[a]), flat = d[0] * q.v[0] + d[1] * q.v[1] > 0.5 * Math.hypot(d[0], d[1]) * q.speed, deep = d[0] * q.v[0] + d[1] * q.v[1] + d[2] * q.v[2] > 0.5 * Math.hypot(...d) * q.speed; return flat || deep ? Math.max(best, q.speed) : best; }, 0);
}

/** How fast the arm itself was thrown towards the mole, kept up for about a tenth of a second. Swaying, stepping and one shaky reading do not add up to a swing.
 *  An arm that folds up is being pulled back, not thrown, so it has to be nearly twice as fast. */
export function thrown(path, at, { fold = 0.97, handicap = 0.55 } = {}) {
  let best = 0;
  for (let i = 0; i < path.length; i++) for (let j = i, time = 0; j < path.length; j++) {
    if ((time += path[j].dt) < 0.09 && path[j].dt < 0.05) continue; const from = path[i].arm, to = path[j].armTo, go = to.map((v, a) => v - from[a]), far = Math.hypot(...go), idle = Math.hypot(...to) < fold * Math.hypot(...from), d = at.map((v, a) => v - path[i].p[a]);
    const flat = go[0] * d[0] + go[1] * d[1] > 0.5 * far * Math.hypot(d[0], d[1]), deep = go[0] * d[0] + go[1] * d[1] + go[2] * d[2] > 0.5 * far * Math.hypot(...d); if (flat || deep) best = Math.max(best, far / time * (idle ? handicap : 1)); break;
  }
  return best;
}

/** s: { p, was, path, speed, sigma, glove, gloveWas }; m: { x, y, z, kind }. Returns { gap, speed }, or null when it is not a hit. */
export function contact(s, m, eye, { reach: [touch, near] = REACH[m.kind] ?? REACH.other, doubt = 0.06, ease = 0.4, throwing = SWING, slowest = SLOWEST, hang = 0.85, ...arm } = {}) {
  if (!s.p || s.sigma > doubt) return null;
  let g = Math.min(gap(s.was, s.p, m.x, m.y), gap(seen(s.was, m.z, eye), seen(s.p, m.z, eye), m.x, m.y)); if (s.glove) g = Math.min(g, gap(seen(s.gloveWas ?? s.glove, m.z, eye), seen(s.glove, m.z, eye), m.x, m.y));
  // A hand that slows down close by has landed there. Not so when the arm points down: hands that are only dropped come to rest near the lower inner holes, so there it has to get to the mole
  const slowing = s.speed < ease * Math.max(...s.path.map(q => q.speed)), hangs = s.arm && -s.arm[1] > hang * Math.hypot(...s.arm); if (g > (slowing && !hangs ? near : touch)) return null;
  const at = [m.x, m.y, m.z], speed = swing(s.path, at); return speed > slowest && thrown(s.path, at, arm) > throwing ? { gap: g, speed } : null;
}
