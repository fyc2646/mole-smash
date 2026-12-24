// Testing without a person (?fake): a rendered human watches the moles and hits them, seen through a pretend webcam and the real tracker.
// #effort=0.6 plays lazily, #react=0.35 reacts slowly, #react=99 only stands on guard, #react=99&idle lets the arms hang.
// #react=99&fidget idles restlessly: swaying, bobbing, dropping and raising the hands. None of it is a swing.
// #dip=0.75 ducks only a little. #bend=0.3 hardly bends the knees for low moles and reaches down instead.
// #leap=0.2 is how high it jumps, in metres; it is up to 0.1 s early or late.
// #stand is clumsy: never ducks or jumps, hits bunnies, takes twins one at a time.
// #mix varies speed and style: sideways slaps, reaching hits and punches straight at the camera, aimed by eye at what is on the screen, not always in good time.
import { makeActor } from '../bench/actor.js';

const q = new URLSearchParams(location.hash.slice(1)), num = (k, d) => Number(q.get(k) ?? d), effort = num('effort', 1), react = num('react', 0.24);
const a = await makeActor('https://cdn.jsdelivr.net/gh/mrdoob/three.js@r170/examples/models/gltf/readyplayer.me.glb', { distance: num('distance', 3.1), height: num('height', 1), pitch: num('pitch', 3) });
const unit = d => { const l = Math.hypot(...d); return d.map(v => v / l); }, GUARD = [[0.4, -1, 0.3], [-0.15, 1, 0.55]], DOWN = [[0.12, -1, 0], [0.04, -1, 0.15]], flip = d => [-d[0], d[1], d[2]];
const now = { x: 0, squat: 0, twist: 0, arms: [GUARD.map(d => [...d]), GUARD.map(flip)] }; let leapAt = -9; const BEND = num('bend', 1), LEAP = num('leap', 0.2), UP = Math.sqrt(2 * LEAP / 9.81), can = !q.has('stand') && !q.has('fidget') && react < 9; let plan = null, slam = null, last = 0, side = 0; const pick = a => a[Math.floor(Math.random() * a.length)];
/** The actor's left is their +x, which is the left (-x) of the stage. Arm 0 is the left one. */
a.drive = time => {
  const dt = Math.min(0.06, Math.max(0.001, time - last)); last = time; const busy = ['ready', 'work', 'king'].includes(ms.mode) && ms.player.readings > 60;
  const h = ms.hammer, duck = h && !h.judged && ms.WARN + ms.SWOOP / 2 - h.t < 0.5 && !q.has('stand'), full = busy && !h && ms.game?.charge >= 1;
  if (duck) plan = slam = null; if (full && !slam) { slam = { t: time }; plan = null; } if (slam && time > slam.t + 0.95) slam = null;
  // Jumping: dip for 0.3 s, take off, land softly. Barrels are met near the top of the jump, give or take
  const barrel = can && ms.threat?.barrels.find(b => !b.judged), prey = can && busy && !ms.threat && ms.moles.find(m => m.kind === 'flyer' && m.state === 'up' && m.age > 0.8 && m.age < m.stay), left = barrel ? ms.threat.side * (barrel.x - ms.player.x) / ms.ROLL : 9, sinceUp = time - leapAt;
  if (barrel && left < UP + (barrel.off ??= 0.2 * Math.random() - 0.1) + 0.3 && !barrel.gone) { barrel.gone = true; leapAt = time + 0.3; } else if (prey && Math.abs(now.x * 1.5 + prey.x + (prey.off ?? 9)) < 0.1 && sinceUp > 1) leapAt = time + 0.3;
  const dip = sinceUp < 0 || sinceUp > 2 * UP && sinceUp < 2 * UP + 0.12, aloft = sinceUp >= 0 && sinceUp <= 2 * UP; if (barrel && left < 0.8 || prey || dip || aloft) plan = slam = null;
  if (plan && (plan.mole.state !== 'up' || plan.mole.id !== plan.id || time > plan.end)) plan = null;
  if (!plan && !duck && !slam && busy && !dip && !aloft && !prey && !(barrel && left < 0.8)) {
    const c = ms.moles.filter(m => m.kind !== 'flyer' && (m.kind !== 'bunny' || q.has('stand')) && m.state === 'up' && m.age > (m.wait ??= q.has('mix') ? pick([0.3, 0.5, 0.8]) : react) && m.stay - m.age > 0.1).sort((p, r) => (p.stay - p.age) - (r.stay - r.age))[0];
    if (c) {
      const flurry = ['king', 'tough'].includes(c.kind), both = c.kind === 'twin' && ms.pair && !ms.pair.hitAt && !q.has('stand'); side = flurry ? 1 - side : c.x < 0 ? 0 : 1; const e = q.has('mix') ? pick([0.5, 0.75, 1]) : effort, forward = q.has('mix') ? pick([0, 0.42, 1.2]) : num('forward', 0.42), z = { 0: 0, 0.42: -0.3, 1.2: -0.5 }[forward] ?? -0.3, k = q.has('mix') ? (4.15 - z) / 4.57 : 1, off = () => q.has('mix') ? 0.08 * (Math.random() + Math.random() + Math.random() - 1.5) * 2 : 0, aim = m => [m.x * k + off(), 2.15 + (m.y - 2.15) * k + off()];
      plan = { mole: c, id: c.id, arm: side, e, forward, go: time + 0.13 / e, end: time + (flurry ? 0.36 : 0.39 + 0.13 / e), aims: both ? [aim(ms.pair.a), aim(ms.pair.b)] : side ? [null, aim(c)] : [aim(c), null] }; plan.aim = plan.aims[side];
    }
  }
  const goal = { x: now.x * 0.98, squat: 0, twist: 0, arms: [GUARD, GUARD.map(flip)] };
  if (q.has('idle') || ms.mode === 'ready' && ms.player.readings <= 60) goal.arms = [DOWN, DOWN.map(flip)];
  if (ms.mode === 'setup') { const wide = [[1, 0.03, 0.05], [1, 0.03, 0.05]]; goal.arms = ms.setup?.hint === 'arms' ? [wide, wide.map(flip)] : [DOWN, DOWN.map(flip)]; }
  if (['rest', 'count', 'end'].includes(ms.mode) && !plan) { goal.x = 0; goal.arms = [DOWN, DOWN.map(flip)]; }
  if (duck) goal.squat = num('dip', 1.45); if (dip) goal.squat = 0.75;
  if (prey) goal.x = -(prey.x + (prey.off ??= 0.3 * Math.random() - 0.15)) / 1.5;
  if (slam) { const u = time - slam.t, pose = u < 0.45 ? [[0.3, 1, 0.15], [0.05, 1, 0.1]] : [[0.25, -1, 0.45], [0.05, -1, 0.4]]; goal.arms = [pose, pose.map(flip)]; goal.squat = u < 0.45 ? 0 : 0.6; }
  if (plan) {
    const single = !(plan.aims[0] && plan.aims[1]);
    plan.aims.forEach((aim, arm) => {
      if (!aim) return; const m = { x: -aim[0], y: aim[1] }, s = arm ? -1 : 1, low = m.y < 0.9, reach = Math.abs(m.x) - 0.6; if (single) { goal.x = plan.mole.kind === 'king' && !plan.mole.x ? 0 : Math.sign(m.x) * Math.max(0, reach) / 1.5 + s * 0.02; goal.twist = -s * 0.25; } else goal.x = 0; goal.squat = low ? BEND : 0;
      const shoulder = [goal.x * 1.5 + s * 0.17, 1.44 - (low ? 0.36 * BEND : 0), 0], to = unit([m.x - shoulder[0], m.y - shoulder[1], plan.forward]);
      goal.arms[arm] = time < plan.go ? [unit([s * 0.5, -0.4, -0.5]), unit([s * 0.1, 1, 0.5])] : [to, to];
    });
  }
  if (q.has('fidget') && ms.mode !== 'ready') {      // idling as people do: swaying, bobbing on the knees, hands circling in guard, dropped for a while and raised again
    const w = (f, p = 0) => Math.sin(2 * Math.PI * (f * time + p)), u = time % 4, s = v => { v = Math.min(1, Math.max(0, v)); return v * v * (3 - 2 * v); }, down = s((u - 2) / 0.6) - s((u - 3.2) / 0.6), bend = 1.07 - 2.5 * down;
    const arm = k => [GUARD[0].map((v, c) => v + (DOWN[0][c] - v) * down), [-0.13 * (1 - down) + 0.04, Math.sin(bend), Math.cos(bend)]].map(d => d.map((v, c) => v + 0.14 * w(1.1, k + c * 0.3) * (1 - down))), l = arm(0), r = arm(0.5).map(flip), d = 0.18 + 0.18 * w(0.9), b = 0.95 * d, ll = [[0.3 * d + 0.12, -Math.cos(b), Math.sin(b)], [0.05, -Math.cos(b * 0.75), -Math.sin(b * 0.75)]];
    return { move: 'fidget', u: 0, la: l, ra: r, ll, rl: ll.map(flip), x: 0.2 * w(0.45) + 0.06 * w(0.9), z: 0, twist: 0.25 * w(0.5), lean: 0.06 * w(0.45), bow: 0.3 * d, look: 0 };
  }
  const slowK = 1 - Math.exp(-dt * 9), armK = 1 - Math.exp(-dt * (plan && time >= plan.go || slam ? 21 : 13) * (plan?.e ?? effort)); now.x += (goal.x - now.x) * slowK; now.squat += (goal.squat - now.squat) * (aloft ? 1 - Math.exp(-dt * 25) : slowK * 1.15); now.twist += (goal.twist - now.twist) * slowK;
  const push = 0.13; if (sinceUp > -push && sinceUp <= 0) now.squat = Math.min(now.squat, 0.75 * (1 - ((sinceUp + push) / push) ** 2));      // the legs straighten faster and faster until they leave the floor
  now.arms = now.arms.map((arm, i) => arm.map((d, j) => d.map((v, c) => v + (goal.arms[i][j][c] - v) * armK)));
  const d = Math.min(1.5, now.squat), b = 0.95 * d, ll = [[0.3 * d + 0.12, -Math.cos(b), Math.sin(b)], [0.05, -Math.cos(b * 0.75), -Math.sin(b * 0.75)]];
  return { move: ms.mode, u: 0, la: now.arms[0], ra: now.arms[1], ll, rl: ll.map(flip), x: now.x, z: 0, twist: now.twist, lean: 0, bow: 0.3 * d, look: 0, rise: ms.rose = aloft ? 9.81 * sinceUp * (2 * UP - sinceUp) / 2 : 0 };
};
// A real webcam holds its shutter open: #blur=0.7 smears each frame over that share of 1/30 s, as in a room lit by lamps
const t0 = performance.now(), blur = num('blur', 0), sheet = () => Object.assign(document.createElement('canvas'), { width: 1280, height: 720 }), smear = sheet(), pen = smear.getContext('2d'), N = blur ? 6 : 1, late = Array.from({ length: num('lag', 0) + 1 }, sheet), out = sheet(), outPen = out.getContext('2d'); let tick = 0;   // #lag=2: the camera delivers two frames late
setInterval(() => {
  const t = (performance.now() - t0) / 1000; for (let i = 0; i < N; i++) { a.show(t - blur / 30 * (1 - (i + 1) / N)); pen.globalAlpha = 1 / (i + 1); pen.drawImage(a.canvas, 0, 0); }
  late[tick % late.length].getContext('2d').drawImage(smear, 0, 0); outPen.drawImage(late[++tick % late.length], 0, 0); if (ms.gone) outPen.fillRect(0, 0, 1280, 720);      // ms.gone = true: the player walks away
}, 1000 / 30);
MediaDevices.prototype.getUserMedia = async () => out.captureStream();      // on the prototype: Safari's engine may forget changes to navigator.mediaDevices itself
