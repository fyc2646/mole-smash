import { Player } from './player.js';
import { contact, GRACE } from './hits.js';
import { DUCK } from './moves.js';
import { HOLES, KINGS, PIT_Z, OUT_Z } from './layout.js';
import { buildView } from './view.js';
import { buildSound } from './sound.js';
import { buildGuide } from './guide.js';
import { Setup, drawSight } from './setup.js';

const $ = id => document.getElementById(id), rand = (a = 1, b = 0) => b + Math.random() * (a - b), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), MPH = 2.237;
const WORK = 45, REST = 15, FINALE = 30;
// Each burst brings something new. The numbers for the kinds are chances per mole; threats: what comes at you, every `danger` seconds; first: what must turn up when.
const ROUNDS = [
  { every: 0.82, stay: 1.55, most: 2, gold: 0.08, helmet: 0, twin: 0.14, bunny: 0, tough: 0, danger: 14, threats: ['barrel'], first: [[8, 'twin'], [16, 'flyer'], [21, 'twin'], [34, 'flyer']] },
  { every: 0.7, stay: 1.35, most: 3, gold: 0.1, helmet: 0.16, twin: 0.1, bunny: 0.16, tough: 0, danger: 10, threats: ['hammer', 'barrel'], first: [[4, 'bunny'], [15, 'flyer'], [35, 'flyer']], big: 'BUNNIES!', small: 'Never hit them. Jump over barrels, duck under the hammer' },
  { every: 0.6, stay: 1.2, most: 3, gold: 0.12, helmet: 0.2, twin: 0.1, bunny: 0.14, tough: 0.08, danger: 10, threats: ['hammer', 'barrel'], first: [[4, 'tough'], [15, 'flyer'], [26, 'tough'], [35, 'flyer']], big: 'TOUGH MOLES!', small: 'It takes five quick punches to knock one out' }];
// The endless game: a level every 30 seconds, each quicker and the first ones with somebody new. From the tenth on it stays as fast as it is.
const LEVEL = 30, TOP = 10, NEW = { 2: 'twin', 3: 'helmet', 4: 'bunny', 5: 'tough' }, PATIENCE = 20;      // PATIENCE: seconds out of the picture until the game is over
const climb = n => { const k = (n - 1) / (TOP - 1), from = l => n >= l ? 1 : 0; return { every: 0.95 - 0.4 * k, stay: 1.7 - 0.6 * k, most: n < 4 ? 2 : 3, gold: 0.1, twin: 0.1 * from(2), helmet: 0.18 * from(3), bunny: 0.14 * from(4), tough: 0.08 * from(5), danger: 13 - 4 * k, threats: n < 3 ? ['barrel'] : ['hammer', 'barrel'] }; };
const HINTS = { twin: ['TWINS!', 'Hit both at once'], bunny: ['BUNNY!', 'Do not hit it'], tough: ['TOUGH ONE!', 'Punch, punch, punch'], helmet: ['HELMET!', 'Hit it hard'], gold: ['GOLD!', 'Quick, triple points'], flyer: ['LOOK UP!', 'Get under him and jump. Higher is better'] };
const WARN = 1.5, SWOOP = 0.62, PUNCHES = 5, TOGETHER = 0.8;      // seconds of warning, seconds the hammer takes across; hits for a tough mole; seconds between twins
const ROLL = 2.8, BETWEEN = 1.05;      // barrels: metres a second, seconds from one to the next

// ---------- Picture ----------
const view = await buildView(), { stage, hero } = view; hero.show(false);
let pixels = 3.2e6; const effort = [], resize = () => view.resize(pixels); addEventListener('resize', resize); resize();
/** Drawing and tracking share the chip. When a reading takes too long, draw fewer pixels: a missed punch is worse than a softer picture. */
let settle = 60;
function favourTracking(ms) {
  if (settle-- > 0) return; effort.push(ms); if (effort.length < 30) return;                  // the first seconds, and those after a change, say nothing
  const typical = effort.sort((a, b) => a - b)[15]; effort.length = 0; if (typical > 25 && pixels > 1.5e6) { pixels *= 0.8; settle = 20; resize(); }
}

// ---------- State ----------
const player = new Player(); let sound = null, mode = 'title', endless = false, now = 0, t = 0, shake = 0, slow = 0, game = null, moles = [], spawnAt = 0, lastSpots = [], king = null, threat = null, pair = null, wasUp = false, landedAt = -9, sayUntil = 0;
const store = { get speed() { return Number(localStorage.getItem('mole-speed') ?? 0); }, set speed(v) { localStorage.setItem('mole-speed', v.toFixed(2)); }, get usual() { return Number(localStorage.getItem('mole-usual') ?? 0); }, set usual(v) { localStorage.setItem('mole-usual', v.toFixed(2)); }, get jump() { return Number(localStorage.getItem('mole-jump') ?? 0); }, set jump(v) { localStorage.setItem('mole-jump', v); }, get longest() { return Number(localStorage.getItem('mole-longest') ?? 0); }, set longest(v) { localStorage.setItem('mole-longest', v.toFixed(1)); }, get level() { return Number(localStorage.getItem('mole-level') ?? 1); }, set level(v) { localStorage.setItem('mole-level', v); } };
const drawGuide = buildGuide(view), pool = {}; for (const [k, n] of [['plain', 5], ['helmet', 3], ['gold', 2], ['twin', 4], ['bunny', 3], ['tough', 2], ['flyer', 2], ['king', 1]]) pool[k] = Array.from({ length: n }, () => view.buildMole(k));
const newGame = () => ({ score: 0, streak: 0, longest: 0, hits: 0, escaped: 0, round: 0, power: [[], [], []], royal: 0, speeds: [], top: 0, bells: 0, hp: 1, beaten: false, level: endless ? 1 : store.level, step: 0, paused: false, lasted: 0, charge: 0, told: new Set(), due: [], dangerAt: 0, turns: 0, swings: 0, ducks: 0, highest: 0, caught: null, doubles: 0, smashes: 0, bunnies: 0, dizzy: 0, attacks: 0, order: Math.random() < 0.5 ? ['hammer', 'barrel'] : ['barrel', 'hammer'], kingAt: 0, spot: 0 });
/** Every king you beat makes the next game quicker. */
const pace = () => endless ? 1 : Math.max(0.62, 0.94 ** (game.level - 1)), rule = () => endless ? climb(game.level) : ROUNDS[game.round], tempo = () => endless ? 1 + 0.025 * (game.level - 1) : 1, time = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** The speed your hits are measured against: your third fastest, so that one freak reading cannot make every helmet unbreakable. In the endless game only of the last minute or so, because arms get tired. */
const third = () => game.speeds.slice(endless ? -60 : 0).toSorted((a, b) => b - a)[2] ?? 0, reference = () => Math.max(4, third(), store.usual * 0.9);

function say(big, small = '', secs = 1.2, below = mode === 'king' && !(threat && !threat.judged) || mode === 'work' && !!flyer()) { const [b, i] = $('say').children; b.textContent = big; i.textContent = small; $('say').style.top = below ? '62vh' : ''; sayUntil = now + secs; }
function pop(at, big, small, cls = '') { const [u, v] = view.project(at), d = Object.assign(document.createElement('div'), { className: `pop fat ${cls}` }); d.textContent = big; if (small) d.append(Object.assign(document.createElement('small'), { textContent: small })); d.style.left = `${clamp(u * 100, 8, 92)}%`; d.style.top = `${clamp(v * 100, 10, 88)}%`; $('hud').append(d); setTimeout(() => d.remove(), 750); }

// ---------- Moles ----------
let moleId = 0;
function raise(kind, [x, y], stay) { const m = pool[kind].find(m => !moles.includes(m)); if (!m) return null; Object.assign(m, { id: ++moleId, x, y, age: 0, stay, state: 'up', size: { king: 2.3, tough: 1.5 }[kind] ?? 1.25, hurt: 0, spared: 0, left: PUNCHES, sum: 0 }); m.stunned(false); m.g.visible = true; m.g.position.set(x, y, PIT_Z); m.g.rotation.set(0, 0, 0); m.g.scale.setScalar(m.size); moles.push(m); if (kind === 'flyer') sound?.whirr(); else if (kind !== 'king') sound?.pop(); return m; }
const alive = m => m.state === 'up' && m.age < m.stay, any = a => a[Math.floor(Math.random() * a.length)], flyer = () => moles.find(m => m.kind === 'flyer' && alive(m));
function hint(kind) { if (HINTS[kind] && !game.told.has(kind)) { game.told.add(kind); say(...HINTS[kind], kind === 'flyer' ? 2.4 : 1.8, kind === 'flyer' || undefined); } }
function spawn(wanted) {
  const r = rule(), stay = r.stay * pace() ** 0.7, open = HOLES.filter(h => !moles.some(m => m.x === h[0] && m.y === h[1])); let q = Math.random(), kind = wanted ?? 'plain'; if (!wanted) for (const k of ['gold', 'helmet', 'twin', 'bunny', 'tough']) if ((q -= r[k]) < 0) { kind = k; break; }
  if (kind === 'flyer') { if (flyer() || !raise('flyer', [any([-0.5, 0.5]), 2.42], 3.6 * pace() ** 0.5)) return false; hint(kind); return true; }
  if (kind === 'twin') { // two mirrored holes, joined by a rope
    const rows = [4, 6, 8, 10].filter(i => [i, i + 1].every(j => open.includes(HOLES[j]) && Math.abs(HOLES[j][0] - player.x * 1.1) > 0.36)); if (pair || !rows.length) { if (wanted) return false; kind = 'plain'; }
    else { const i = any(rows), a = raise('twin', HOLES[i], stay * 1.7), b = a && raise('twin', HOLES[i + 1], stay * 1.7); if (b) { pair = { a, b, hitAt: 0 }; hint('twin'); return true; } if (a) a.stay = 0; kind = 'plain'; }
  }
  if (kind === 'tough' && moles.some(m => m.kind === 'tough')) kind = 'plain';
  // Always somewhere you have to travel to, and never behind his back
  const level = y => y < 0.9 ? 0 : y < 1.7 ? 1 : 2, before = lastSpots.at(-1), free = open.filter(h => !lastSpots.includes(h) && Math.abs(h[0] - player.x * 1.1) > 0.36 && (kind !== 'tough' || [4, 5, 8, 9].includes(HOLES.indexOf(h)))), far = free.filter(h => !before || level(h[1]) !== level(before[1]) || h[0] * before[0] < 0), h = any(far.length ? far : free); if (!h) return false;
  if (!raise(kind, h, stay * ({ gold: 0.75, helmet: 1.25, bunny: 1.15 }[kind] ?? 1) + (kind === 'tough' ? 2.8 : 0))) return false; hint(kind); lastSpots.push(h); if (lastSpots.length > 3) lastSpots.shift(); return true;
}
function moveMoles(dt) {
  for (const m of moles) {
    m.age += dt; const g = m.g;
    if (m.state === 'up') {
      const flies = m.kind === 'flyer', inT = clamp(m.age / (flies ? 0.45 : 0.13), 0, 1), outT = clamp((m.age - m.stay) / (flies ? 0.28 : 0.16), 0, 1), ease = 1 + 2.2 * (inT - 1) ** 3 + 1.2 * (inT - 1) ** 2, out = PIT_Z + (OUT_Z + (m.kind === 'king' ? 0.1 : 0) - PIT_Z) * ease * (1 - outT * outT); g.position.set(m.x, m.y + Math.sin(now * 9 + m.x * 5) * 0.008, out);
      if (flies) { g.position.set(m.x + Math.sin(now * 2.3) * 0.05, m.y + Math.sin(now * 5) * 0.03 + 1.3 * (1 - ease + outT * outT), OUT_Z + 0.12); g.rotation.z = Math.sin(now * 2.3) * 0.1; }
      if (m.kind === 'king') g.rotation.z = now < game.dizzy ? Math.sin(now * 7) * 0.3 : 0; m.hurt *= Math.exp(-dt * 7); g.scale.set(m.size * (1 + m.hurt * 0.25), m.size * (1 - m.hurt * 0.3), m.size); const near = player.strikers.reduce((d, s) => s.p ? Math.min(d, Math.hypot(s.p[0] - m.x, s.p[1] - m.y)) : d, 9), fear = clamp(1.4 - near * 1.6, 0, 1);
      m.head.rotation.set(-0.08 + Math.sin(now * 7 + m.y) * 0.05, Math.sin(now * 5 + m.x) * 0.14, Math.sin(now * 8 + m.x * 3) * 0.07 + m.hurt * Math.sin(now * 50) * 0.3); m.eyes.forEach(e => e.scale.setScalar(1 + fear * 0.35)); m.paws.forEach((p, i) => { p.rotation.x = -0.3 - Math.max(0, Math.sin(now * 11 + i * 2)) * 0.5; });
      if (outT >= 1) g.visible = false; if (m.age > m.stay + GRACE) { m.state = 'gone'; if (mode === 'work' && !['king', 'bunny', 'flyer'].includes(m.kind)) { game.escaped++; if (game.streak > 3) sound?.escape(); game.streak = 0; } }
    } else if (m.state === 'fly') { m.v[1] -= 9 * dt; g.position.x += m.v[0] * dt; g.position.y += m.v[1] * dt; g.position.z += m.v[2] * dt; g.rotation.x += m.spin[0] * dt; g.rotation.y += m.spin[1] * dt; g.rotation.z += m.spin[2] * dt; if (g.position.y < -2 || m.age > 2.2) { g.visible = false; m.state = 'gone'; } }
  }
  moles = moles.filter(m => m.state !== 'gone');
}
function launch(m, v, f) { m.state = 'fly'; m.age = 0; m.g.visible = true; m.stunned(true); m.g.scale.setScalar(m.size * 0.7);   // smaller, so that it does not hide the next one
  const k = 0.5 + f * 1.3; m.v = [clamp(v[0], -6, 6) * 0.5 * k + rand(0.6, -0.6), Math.max(2.2, v[1] * 0.4 + 3) * k, rand(1.1, 0.3)]; m.spin = [rand(14, -14) * k, rand(6, -6), rand(14, -14) * k]; }

// ---------- Hitting ----------
// The last game in numbers: where hands, feet, drawn gloves and moles were at every camera reading. Shows afterwards why a hit was missed.
const diary = [], r3 = v => Math.round(v * 1000) / 1000;
player.onReading = () => {
  favourTracking(player.last.cost.model);
  player.strikers.forEach((s, i) => { const f = i < 2 && hero.fist(i); if (f) { s.gloveWas = s.glove; s.glove = f; } });
  const up = moles.filter(m => m.state === 'up' && m.age > 0.07 && m.kind !== 'flyer');
  if (diary.length > 9000) diary.splice(0, 3000);      // five minutes are plenty
  if (game && ['work', 'king'].includes(mode)) diary.push({ t: r3(now), c: r3(player.readAt % 1e5), s: player.strikers.map(s => [...(s.p ?? [0, 0, 0]), s.sigma].map(r3)), g: player.strikers.slice(0, 2).map(s => s.glove?.map(r3)), a: player.strikers.map(s => s.arm?.map(r3)), m: up.map(m => [m.id, m.x, m.y, m.kind, r3(m.age), r3(m.stay)]), eye: r3(eyeZ), up: [r3(player.moves.rise), +player.air, r3(player.moves.low)] });
  if (!game || !['ready', 'work', 'king'].includes(mode)) return;
  if (threat?.kind === 'hammer') threat.low = Math.max(threat.low, threat.t > WARN + SWOOP / 2 - 0.12 ? player.moves.low : 0);
  if (wasUp && !player.moves.flying) landed(player.moves.leap); wasUp = player.moves.flying;
  if (player.slam && game.charge >= 1 && mode !== 'ready') smash(player.slam);
  for (const s of player.strikers) {
    let best = null, bunny = null; for (const m of up) { if (m.state !== 'up' || now < m.spared) continue; const at = { x: m.x, y: m.y, z: OUT_Z, kind: m.kind }; if (m.kind === 'bunny') { if (contact(s, at, eyeZ, { reach: [0.2, 0.25] })) bunny = m; continue; }
      const c = contact(s, at, eyeZ, player.last.swing); if (c && !(c.gap >= best?.gap)) best = { ...c, m }; }
    if (best) { land(s, best.m, best.speed); s.path.length = 0; } else if (bunny) { ouch(bunny); s.path.length = 0; }      // a mole within reach always comes before a bunny
  }
};
/** The flying mole hovers just out of reach: get under him and jump, and your head knocks him away. Hands do not count, because up there the camera cannot see them.
 *  What it is worth is known when you land: the height counts. */
function headbutt() {
  const m = flyer(); if (!m || m.age < 0.4 || now < m.spared || player.leap.y < 0.4) return;      // his head is up there now
  if (Math.abs(player.x - m.x) > 0.42) { m.spared = now + 0.8; return pop([m.x, m.y - 0.5, OUT_Z + 0.2], 'Get under him!', '', 'weak'); }
  launch(m, [rand(3, -3), 4, 0], 1); sayUntil = Math.min(sayUntil, now + 0.1); stage.burst([m.x, m.y, OUT_Z + 0.2], 1.1, 0xff7ab8); stage.strike(1); sound?.whack(1); shake = Math.min(1, shake + 0.4); slow = 0.12; game.hits++; game.streak++; game.longest = Math.max(game.longest, game.streak); game.caught = { at: now, x: m.x, y: m.y }; fill(0.15); diary.push({ t: r3(now), flyer: m.id });
}
/** height: of the jump that just ended, in stage metres; 0 when it was not one after all. */
function landed(height) {
  if (!height) return; const cm = Math.round(100 * height / player.scale); landedAt = now; diary.push({ t: r3(now), jump: cm }); if (['work', 'king'].includes(mode)) game.highest = Math.max(game.highest, cm); if (game.caught) award(cm);
}
function award(cm) { const c = game.caught, points = Math.round(1.5 * cm * cm) * multiplier(); game.caught = null; game.score += points; sound?.double(); pop([c.x, c.y - 0.1, OUT_Z + 0.2], `${cm} CM!`, `+${points.toLocaleString('en-US')}`, 'big'); }
function ouch(m) { m.spared = Infinity; m.stay = m.age; m.hurt = 0.8; game.bunnies++; game.streak = 0; game.charge = Math.max(0, game.charge - 0.25); game.score = Math.max(0, game.score - 500); sound?.sad(); shake = Math.min(1, shake + 0.4); pop([m.x, m.y, OUT_Z + 0.2], 'OH NO!', 'Not the bunny  −500', 'bad'); diary.push({ t: r3(now), bunny: m.id }); }
function fill(k) { const before = game.charge; game.charge = Math.min(1, before + k); if (before < 1 && game.charge >= 1) { sound?.ready(); say('SMASH READY!', 'Both hands up, then slam them down', game.told.has('smash') ? 1.2 : 2.4); game.told.add('smash'); } }
/** Both hands slammed down with a full meter: everything that is out goes flying, except the bunnies. */
function smash(raw) {
  const speed = Math.min(raw, 16), out = moles.filter(m => m.state === 'up' && m.kind !== 'bunny' && m.kind !== 'king' && m.age < m.stay + GRACE), points = (500 + 250 * out.length + Math.round(speed * speed * 8)) * multiplier(); game.charge = 0; game.smashes++; game.score += points; game.streak += out.length; game.hits += out.length; pair = null;
  out.forEach(m => { stage.burst([m.x, m.y, OUT_Z + 0.2], 1); launch(m, [rand(3, -3), 3, 0], 1.1); }); stage.smash(player.x); stage.strike(1.1); sound?.boom(); shake = 1; slow = 0.16; pop([0, 1.35, 0], 'POWER SMASH!', `+${points.toLocaleString('en-US')}`, 'big'); if (king?.state === 'up' && mode === 'king') hurtKing(0.12, [0, 2, 0]);
}
function land(s, m, raw) {
  const speed = Math.min(raw, 16), f = speed / reference(), at = [m.x, m.y, OUT_Z + 0.2], mph = `${Math.round(speed * MPH)} mph`, big = f >= 0.9; m.spared = now + (m.kind === 'tough' ? 0.1 : 0.22);
  diary.push({ t: r3(now), hit: m.id, by: s.name, speed: r3(speed) });
  if (mode === 'ready') { launch(m, s.v, 0.6); stage.burst(at, 0.6); sound?.whack(0.6); return begin(); }
  if (m.kind === 'helmet' && f < 0.5) { sound?.clang(); stage.clang(at); pop(at, 'CLANG', 'Harder!', 'weak'); m.hurt = 0.35; m.spared = now + 0.3; return; }
  game.hits++; game.streak++; game.longest = Math.max(game.longest, game.streak); if (m.kind === 'king') game.royal++; else game.power[game.round].push(speed); game.top = Math.max(game.top, speed); game.speeds.push(speed); fill(0.03 + 0.04 * Math.min(1, f));
  const mult = multiplier(), points = Math.round(speed * speed * 5 * mult * (m.kind === 'gold' ? 3 : 1)); let word = big ? 'KABOOM!' : f > 0.68 ? 'POW!' : f > 0.45 ? 'SMACK!' : 'tap', extra = 0; m.sum += points;
  if (m.kind === 'tough' && --m.left > 0) { word = String(m.left); m.hurt = 0.7; }
  else if (m.kind === 'tough') { word = 'K.O.!'; extra = m.sum; fill(0.1); }
  if (m.kind === 'twin' && pair) { if (!pair.hitAt) { pair.hitAt = now; pair.sum = points; word = 'ONE…'; } else { extra = 2 * (pair.sum + points); word = 'DOUBLE!'; game.doubles++; pair = null; fill(0.1); sound?.double(); } }
  game.score += points + extra; const done = extra > 0;
  sound?.whack(f); stage.burst(at, done ? 1.1 : f, { gold: 0xffe27a, twin: 0xc79bff }[m.kind] ?? 0xffd257); stage.strike(f / 0.92); shake = Math.min(1, shake + 0.12 + f * 0.45); if (big || done) slow = 0.11;
  if (m.kind === 'tough' && m.left > 0) pop([at[0], at[1] + 0.36, at[2]], word, '', 'big'); else pop(m.kind === 'king' ? [at[0] + (game.royal % 2 ? 0.95 : -0.95) * (at[0] ? -Math.sign(at[0]) * (game.royal % 2 ? 1 : -1) : 1), at[1] - rand(0.3), at[2]] : at, word, `${mph}  +${(points + extra).toLocaleString('en-US')}`, big || done ? 'big' : f > 0.45 ? '' : 'weak');
  if (m.kind === 'king') { m.hurt = 0.4 + f * 0.6; hurtKing(0.012 + 0.028 * Math.min(1.2, f) ** 2, at, s.v); }
  else if (m.kind !== 'tough' || m.left <= 0) launch(m, s.v, done ? 1.1 : f);
}
/** The king is tougher at higher levels, and takes triple while he is dizzy. An ordinary punch, 0.6 of somebody's best, takes 2.2% of him: whoever keeps punching and dodges both attacks beats him with a few seconds to spare. */
function hurtKing(k, at, v = [0, 3, 0]) {
  game.hp -= k * (now < game.dizzy ? 3 : 1) / (1 + 0.25 * (game.level - 1)); if (game.hp > 0 || game.beaten) return;
  launch(king, v, 1.2); game.beaten = true; game.score += 5000; stage.burst(at, 1.3); stage.burst([0.3, 2.2, -0.2], 1.3, 0xff5d7a); sound?.bell(); say('KING DOWN!', '+5,000', 1.8); game.endAt = t + 1.9;
}
const multiplier = () => 1 + Math.min(2, Math.floor(game.streak / 6));
stage.onBell = () => { if (game && ['work', 'king'].includes(mode)) game.bells++; sound?.bell(); };

// ---------- What comes at you: a hammer to duck under, barrels to jump over ----------
function threaten(kind) {
  const n = kind === 'hammer' ? 0 : mode === 'king' ? 2 : game.round + 1, side = Math.random() < 0.5 ? 1 : -1, known = game.told.has(kind); game.told.add(kind); game.swings += n || 1;
  threat = { kind, t: 0, side, low: 0, judged: false, blown: false, barrels: Array.from({ length: n }, (_, i) => ({ due: WARN + SWOOP / 2 + i * BETWEEN, x: side * 9, y: 0, turn: 0, high: false, judged: false, called: false })) };
  if (kind === 'hammer') say('DUCK!', known ? '' : 'Bend your knees, a dip is enough', WARN); else say(['BARREL!', 'TWO BARRELS!', 'THREE BARRELS!'][n - 1], known ? '' : 'Jump when it reaches you', 1.15); sound?.warn(kind === 'barrel');
}
function dodged(word, points, at = 1.75) { game.ducks++; game.score += points *= multiplier(); fill(0.15); sound?.double(); pop([player.x, at, 0.2], word, `+${points.toLocaleString('en-US')}`); }
function bonked(word, why, cost, at) { game.streak = 0; game.charge = Math.max(0, game.charge - cost); sound?.bonk(); shake = 1; slow = 0.1; stage.burst([player.x, at, 0.2], 0.9); pop([player.x, 1.75, 0.2], word, why, 'bad'); }
/** Dodge what the king sends and he reels. */
function reel() { if (mode === 'king') { game.dizzy = now + 4.2; say('NOW!', 'He is dizzy: triple damage', 1.6); } }
function moveThreat(dt) {
  const h = threat; if (h) h.t += dt; stage.hammer(null); stage.barrels([]); stage.line(0); if (!h) return; const pulse = 0.55 + 0.4 * Math.sin(h.t * 16); if (h.kind === 'barrel') return moveBarrels(h, dt, pulse);
  const k = clamp((h.t - WARN) / SWOOP, 0, 1), back = clamp(h.t / 0.35, 0, 1), REST_AT = 0.95; if (k > 0 && !h.blown) { h.blown = true; sound?.whoosh(); }
  stage.hammer(h.side * (h.t < WARN ? REST_AT + 0.9 * (1 - back) + 0.12 * clamp((h.t - WARN + 0.3) / 0.3, 0, 1) + 0.02 * Math.sin(h.t * 40) * back : (REST_AT + 0.12) * Math.cos(Math.PI * k) - 0.5 * clamp((h.t - WARN - SWOOP) / 0.4, 0, 1))); stage.line(k < 0.6 ? pulse : 0);
  if (h.t > WARN + SWOOP / 2 - 0.15 && player.away > 0.15 && !player.air) h.low = 1;      // ducked right out of the picture
  if (!h.judged && h.t > WARN + SWOOP / 2 + 0.16) { h.judged = true; if (h.low > DUCK) { dodged('DUCKED!', 400); reel(); } else bonked('BONK!', 'Get lower next time', 0.3, 1.75); }      // judged a moment after it passes, because the camera sees you late
  if (h.t > WARN + SWOOP + 0.4) threat = null;
}
function moveBarrels(h, dt, pulse) {
  if (!h.blown && h.t > WARN - 0.75) { h.blown = true; sound?.rumble(1.9 + (h.barrels.length - 1) * BETWEEN); }
  h.barrels.forEach((b, i) => {
    if (b.vy !== undefined) { b.vy -= 9 * dt; b.y += b.vy * dt; b.x -= h.side * 1.2 * dt; b.turn += h.side * 9 * dt; return; }      // he ran into it: it bounces off
    b.x = h.side * ROLL * (b.due - h.t); b.turn = -b.x / 0.23; const left = h.side * (b.x - player.x) / ROLL; if (b.judged) return;      // left: seconds until it reaches him
    if (left < 0.75 && !b.called) { b.called = true; say('JUMP!', '', 0.5); } if (left < 0.24 && (player.air || player.leap.y > 0.3)) b.high = true;      // whoever sees the cat up there is right
    if (left < -0.16) { b.judged = true; const last = i === h.barrels.length - 1, all = h.barrels.every(b => b.high); if (b.high) dodged(last && all && i ? 'ALL CLEAR!' : 'JUMPED!', 300 * (i + 1), 2); else { b.vy = 3.6; bonked('CRASH!', now - landedAt < 0.8 ? 'A little later' : 'Jump when it gets close', 0.15, 0.4); } if (last) { h.judged = true; if (all) reel(); } }
  });
  stage.barrels(h.barrels.filter(b => Math.abs(b.x) < 4.5 && b.y > -1)); stage.line(h.judged ? 0 : pulse, true); if (h.t > h.barrels.at(-1).due + 1.5) threat = null;
}
/** The king comes up in a new place every few seconds. When he is hurt enough, or gets bored, he swings the hammer or rolls barrels. */
function moveKing() {
  if (game.beaten) return; const here = moles.includes(king);
  if (threat) { if (here && king.state === 'up' && !threat.judged) king.stay = Math.min(king.stay, king.age); game.kingAt = t + 0.1; if (!threat.judged) return; }
  if (game.attacks < 2 && t < FINALE - 4 && !threat && (game.hp < [0.7, 0.36][game.attacks] || t > [8, 17][game.attacks])) return threaten(game.order[game.attacks++]);
  if (!here && t > game.kingAt && t < FINALE - 0.5) { game.spot = now < game.dizzy ? 0 : (game.spot + 1 + Math.floor(rand(2))) % 3; king = raise('king', KINGS[game.spot], now < game.dizzy ? 4.1 : 3.1); if (king) { stage.burst([king.x, king.y, OUT_Z], 0.9, 0xff5d7a); game.kingAt = t + 9; } }
  else if (here && king.age > king.stay) game.kingAt = t;
}

// ---------- Before the first game: finding a good place ----------
let setup = null, foundAt = 0;
function settleIn(dt) {
  const r = player.here && player.last || null, news = setup.step === 'done' ? null : setup.update(r, dt), cam = $('cam'); if (news === 'good') sound?.beep(); if (news === 'done') { sound?.double(); foundAt = t; }
  const [big, small] = setup.words, good = setup.step !== 'place' || setup.hint === 'hold'; say(big, setup.hint === 'done' && setup.dark(r?.cost.model ?? 0) ? 'More light would make it better still' : small, 0.3, false);
  cam.classList.toggle('good', good); cam.classList.toggle('lost', !r); $('fill').style.width = `${100 * setup.part}%`; drawSight($('sight'), r, good, setup.step === 'arms');
  if (setup.step === 'done' && t - foundAt > 1.8) enter('ready');
}
$('skip').onclick = () => enter('ready');

// ---------- Rounds ----------
/** Endless: every 30 seconds a level, and once at the top a word every minute. */
function climbOn() {
  const step = Math.floor(t / LEVEL), n = Math.min(TOP, step + 1); if (step === game.step) return; game.step = step; game.due = [...NEW[n] && n > game.level ? [[t + 1.5, NEW[n]]] : [], [t + 12, 'flyer'], ...n > 5 ? [[t + 24, 'flyer']] : []];
  if (n > game.level) { game.level = n; game.round = n < 5 ? 0 : n < 8 ? 1 : 2; sound?.double(); sound?.faster(game.round, tempo()); say(`LEVEL ${n}`, n === TOP ? 'Top speed! From here it stays like this' : 'A little faster', 1.5); } else if (step % 2 === 0) { sound?.double(); say(`${step / 2} MINUTES!`, 'Still going', 1.5); }
}
/** Endless: whoever steps out of the picture has a break, and whoever stays out has finished. */
function pausing() {
  const out = !threat && player.away > 1.5; if (out !== game.paused) { game.paused = out; sound?.song(out ? 'rest' : 'work', game.round, out ? 1 : tempo()); if (!out) say('GO!', '', 0.8); }
  if (out) { const left = Math.ceil(PATIENCE - player.away); say('BREAK', `Step back in to go on, or stay out to finish: ${left}`, 0.3, false); if (left <= 0) enter('end'); } return out;
}
$('stop').onclick = () => enter('end'); $('other').onclick = () => { endless = !endless; enter('ready'); };
function enter(next) {
  if (mode === 'work') game.lasted = t; mode = next; t = 0; $('stop').hidden = !(endless && next === 'work'); moles.forEach(m => { if (m.state === 'up') m.stay = Math.min(m.stay, m.age); });
  document.body.classList.toggle('setup', next === 'setup'); $('skip').hidden = next !== 'setup'; if (next === 'setup') { setup = new Setup(); $('title').hidden = true; sound?.song('rest'); }
  if (next === 'ready') { game = newGame(); king = null; $('title').hidden = $('end').hidden = true; $('hud').hidden = true; sound?.song('rest'); }
  if (next === 'count') { say('3', '', 0.95); sound?.beep(); }
  threat = pair = null; if (next === 'work') { spawnAt = 0; game.due = endless ? [[14, 'flyer']] : [...ROUNDS[game.round].first]; game.dangerAt = 10; game.turns = Math.floor(rand(2)); sound?.song('work', game.round); say(['GO!', 'FASTER!', 'EVERYTHING!'][game.round], '', 0.9); }
  if (next === 'rest') { sound?.song('rest'); const p = game.power[game.round], avg = p.reduce((a, b) => a + b, 0) / (p.length || 1); say('BREATHE', p.length ? `${p.length} hits, averaging ${Math.round(avg * MPH)} mph` : 'Shake it out', 4); }
  if (next === 'king') { king = raise('king', KINGS[0], 4); game.spot = 0; game.endAt = FINALE; game.kingAt = 9; say('MOLE KING!', 'Hit him wherever he comes up. Duck his hammer, jump his barrels', 2); sound?.bell(); }
  if (next === 'end') finish();
}
function begin() { diary.length = 0; enter('count'); $('hud').hidden = false; $('end').hidden = true; shown = 0; }
/** Each game has a board of its own. Adds a score to it and shows its four best, with the time each was set. Returns the best score before this one. */
function board(score) {
  const key = endless ? 'mole-scores-endless' : 'mole-scores', old = endless ? 0 : Number(localStorage.getItem('mole-best') ?? 0), list = JSON.parse(localStorage.getItem(key)) ?? (old ? [{ score: old }] : []), mine = { score, at: Date.now() }, top = (score ? [...list, mine] : list).sort((a, b) => b.score - a.score).slice(0, 4);      // mole-best: the one score kept before there was a board
  localStorage.setItem(key, JSON.stringify(top)); $('board').hidden = !top.length; $('board').firstElementChild.textContent = endless ? 'Top scores: endless' : 'Top scores: 3-minute burst';
  $('scores').replaceChildren(...top.map(s => { const row = document.createElement('li'), when = document.createElement('time'), day = new Date(s.at), year = day.getFullYear() === new Date().getFullYear() ? undefined : 'numeric'; row.className = s === mine ? 'mine' : ''; row.append(Object.assign(document.createElement('b'), { textContent: s.score.toLocaleString('en-US') }), when); when.textContent = s.at ? day.toLocaleString('en-US', { year, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'earlier'; return row; }));
  return list[0]?.score ?? 0;
}
function finish() {
  sound?.song('off'); sound?.fanfare(); $('hud').hidden = true; $('end').hidden = false; if (king && king.state === 'up') king.stay = 0;
  const all = game.power.flat(), mean = a => a.reduce((x, y) => x + y, 0) / (a.length || 1), kept = game.power[0].length && game.power[2].length ? Math.round(100 * mean(game.power[2]) / mean(game.power[0])) : null, best = board(game.score), record = game.score > best, faster = game.top > store.speed && store.speed > 0, longer = endless && game.lasted > store.longest && store.longest > 0;
  $('verdict').textContent = endless ? `You kept going for ${time(game.lasted)}` : game.beaten ? `The king is down! Next: level ${game.level + 1}` : game.level > 1 ? `The king got away on level ${game.level}` : 'The king got away'; $('total').textContent = game.score.toLocaleString('en-US');
  $('stats').innerHTML = [['hits', game.hits], ['fastest hit', `${Math.round(game.top * MPH)} mph`], ['highest jump', game.highest ? `${game.highest} cm` : 'none'], ['ducked and jumped', `${game.ducks}/${game.swings}`], ['bunnies hit', game.bunnies], endless ? ['level reached', game.level] : ['power kept to the end', kept ? `${kept}%` : 'n/a']].map(([k, v]) => `<div><dt>${k}</dt><dd class="fat">${v}</dd></div>`).join('');
  $('again').textContent = `${record && best ? 'New high score! ' : ''}${longer ? 'Your longest game ever. ' : ''}${faster ? 'Your fastest hit ever. ' : ''}${game.highest > store.jump && store.jump ? 'Your highest jump ever. ' : ''}Get your breath back, then hit the mole to go again.`; $('other').textContent = endless ? 'Switch to the 3-minute burst' : 'Switch to endless'; if (endless && game.lasted > store.longest) store.longest = game.lasted; if (game.top > store.speed) store.speed = game.top; if (game.highest > store.jump) store.jump = game.highest; store.usual = Math.max(third(), store.usual * 0.9); if (game.beaten) store.level = game.level + 1; $('keep').textContent = window.APP ? '' : 'Missed hits? Press S to save how you moved, as numbers without video, on this computer.';
}

function rules(dt) {
  if (endless && mode === 'work' && pausing()) return; t += dt;
  if (mode === 'title') { if ((spawnAt -= dt) < 0) { spawnAt = 0.7; const h = HOLES[Math.floor(rand(12))]; if (!moles.some(m => m.x === h[0] && m.y === h[1])) raise(rand() < 0.2 ? 'gold' : rand() < 0.35 ? 'helmet' : 'plain', h, rand(2.4, 1.2)); } return; }
  if (mode === 'setup') settleIn(dt);
  if (mode === 'ready' || mode === 'end' && t > 4) {
    if (!player.here) { if (mode === 'ready') say('Step into view', '', 0.3); } else if (mode === 'ready' && player.readings < 45) say('Stand tall', 'in the middle, arms down', 0.3);
    else { if (mode === 'ready' && !player.centred) { player.recentre(); player.centred = true; } if (!moles.length) raise('plain', HOLES[5], 1e9); if (mode === 'ready') say('Hit the mole', endless ? 'to start the endless game' : 'to start the 3-minute burst', 0.3); else if (moles[0]?.age > 0.3) { mode = 'ready'; game = newGame(); } }
  }
  if (mode === 'count') { const n = 3 - Math.floor(t / 0.8); if (n > 0 && $('say').firstElementChild.textContent !== String(n)) { say(String(n), '', 0.95); sound?.beep(); } if (t > 2.4) { sound?.beep(true); enter('work'); } }
  if (mode === 'work') { if (endless) climbOn(); const r = rule(), length = endless ? Infinity : WORK; if (t > game.dangerAt && t < length - 4 && !pair && !flyer()) { game.dangerAt = t + r.danger; threaten(r.threats[game.turns++ % r.threats.length]); } if (game.caught && now - game.caught.at > 0.8) award(Math.round(100 * player.moves.peak / player.scale));
    if (pair && (pair.hitAt ? now - pair.hitAt > TOGETHER : !alive(pair.a) || !alive(pair.b))) { for (const m of [pair.a, pair.b]) if (alive(m)) m.stay = m.age; pair = null; }      // too slow: the other one gets away
    if ((spawnAt -= dt) < 0 && t < length - 0.7 && !(threat && !threat.judged) && !(flyer()?.age < 1.8)) { if (game.due[0]?.[0] < t && spawn(game.due[0][1])) game.due.shift(); else if (moles.filter(alive).length < r.most) spawn(); spawnAt = r.every * pace(); } if (player.away > 1.5 && !threat) say('Come back!', 'The camera has lost you', 0.3); if (t > length) enter(game.round < 2 ? 'rest' : 'king'); }
  if (mode === 'rest') { const left = REST - t; if (t > 4 && left > 3.2) { const n = ROUNDS[game.round + 1]; say(left > 8.5 ? 'BREATHE' : n.big, left > 8.5 ? 'Shake out your arms, walk it off' : n.small, 0.3); } if (left < 3 && Math.ceil(left) !== game.beeped) { game.beeped = Math.ceil(left); say(String(game.beeped), 'Get ready', 0.95); sound?.beep(); } if (t > REST) { game.round++; game.beeped = 0; enter('work'); } }
  if (mode === 'king') { moveKing(); if (t > game.endAt) enter('end'); }
}

// ---------- Draw ----------
let eyeZ = 4.15, shown = 0, last = performance.now();
function frame(stamp) {
  const real = clamp((stamp - last) / 1000, 0.001, 0.05); last = stamp; slow = Math.max(0, slow - real); const dt = slow > 0 ? real * 0.22 : real; now += real;
  rules(real); if (game && mode === 'work') headbutt(); if (mode !== 'work' || !game.paused) moveMoles(dt); moveThreat(dt); const title = mode === 'title', rolls = threat?.kind === 'barrel' ? threat.barrels.map(b => ({ b, left: threat.side * (b.x - player.x) / ROLL })) : [], o = title ? null : player.pose(stamp, threat?.kind === 'hammer' ? 'hammer' : rolls.length || flyer() ? 'jump' : '', rolls.some(({ b, left }) => !b.judged && left < 0.4), rolls.some(({ b, left }) => b.high && left > -0.05));
  if (o && player.leap.start) { sound?.hop(); stage.land(player.x, 0); }
  if (o && player.leap.touch) { const k = Math.min(1, player.moves.peak / player.scale / 0.45); stage.land(player.x, k); sound?.thud(k); shake = Math.min(1, shake + 0.15 + 0.3 * k); }
  hero.show(title || !!o && mode !== 'setup');
  if (o) hero.update(o); else if (title) hero.greet(now); hero.glow(game?.charge >= 1 && !title && mode !== 'end' ? (player.moves.raised ? 1.6 : 0.45 + 0.3 * Math.sin(now * 9)) : 0); stage.rope(pair && alive(pair.a) && alive(pair.b) ? pair.a : null, pair?.b, now);
  stage.fever = game && mode === 'work' ? multiplier() - 1 : 0; stage.light(moles, dt); stage.update(dt, now);
  shake *= Math.exp(-real * 7); eyeZ += ((mode === 'king' ? 4.6 : 4.15) - eyeZ) * Math.min(1, real * 3);
  $('say').style.opacity = clamp((sayUntil - now) * 6, 0, 1);
  if (game && !$('hud').hidden) { shown += (game.score - shown) * Math.min(1, real * 14); $('score').textContent = Math.round(shown).toLocaleString('en-US'); const x = multiplier(); $('streak').textContent = game.streak > 2 ? `${game.streak} in a row${x > 1 ? `  ×${x}` : ''}` : ''; $('secs').textContent = endless ? time(mode === 'work' ? t : 0) : Math.max(0, Math.ceil(mode === 'work' ? WORK - t : mode === 'rest' ? REST - t : mode === 'king' ? FINALE - t : WORK)); $('round').textContent = endless ? `Level ${game.level}${game.level === TOP ? ' · top speed' : ''}` : mode === 'king' ? 'Mole King' : mode === 'rest' ? 'Rest' : `Burst ${game.round + 1} of 3${game.level > 1 ? ` · Level ${game.level}` : ''}`; $('power').querySelector('i').style.width = `${game.charge * 100}%`; $('power').classList.toggle('full', game.charge >= 1); $('king').hidden = mode !== 'king'; $('king').querySelector('i').style.width = `${Math.max(0, game.hp) * 100}%`; }
  view.render({ mode, now, shake, eyeZ }); drawGuide(); requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// The two start buttons: which one you press is which game you play
for (const [id, forever] of [['go', false], ['forever', true]]) $(id).onclick = async () => {
  const both = [$('go'), $('forever')], word = $(id).firstElementChild, name = word.textContent, note = $('title').querySelector('.small'); endless = forever; both.forEach(b => { b.disabled = true; }); $('error').textContent = ''; word.textContent = 'Starting…'; sound ??= buildSound(); sound.ctx.resume();
  try { await player.start($('video'), part => { word.textContent = 'Getting ready…'; note.textContent = part === undefined ? 'The first start takes about 20 seconds. After that it is quick.' : `Loading the body tracker, ${Math.round(100 * part)}%. Next time it is quicker.`; }); $('cam').hidden = false; moles.forEach(m => { m.stay = Math.min(m.stay, m.age); }); enter('setup'); }
  catch (e) { console.error(e); $('error').textContent = { NotAllowedError: window.APP ? 'The camera is off for Mole Smash. Turn it on in System Settings, Privacy & Security, Camera. Then try again.' : 'Camera access was blocked. Allow it from the camera icon in the address bar, then try again.', NotFoundError: 'No camera found. Plug one in, then try again.', NotReadableError: 'Another app is using the camera. Close it, then try again.' }[e.name] ?? e.message; both.forEach(b => { b.disabled = false; }); word.textContent = name; }
};
addEventListener('keydown', async e => { if (e.key === 's' && !window.APP && location.hostname === 'localhost' && mode === 'end' && !e.repeat && !e.metaKey) $('keep').textContent = await fetch('/save', { method: 'POST', body: JSON.stringify({ diary, scale: player.scale }) }).then(r => r.ok, () => false) ? 'Saved to body-tracker/motion.json.' : 'Could not save.'; });
window.ms = { get hammer() { return threat?.kind === 'hammer' ? threat : null; }, get threat() { return threat; }, threaten, spawn, ROLL, get pair() { return pair; }, WARN, SWOOP, player, get mode() { return mode; }, get setup() { return setup; }, get game() { return game; }, get moles() { return moles; }, get t() { return t; }, set t(v) { t = v; }, get endless() { return endless; }, get now() { return now; }, get sound() { return sound; }, stage, raise, HOLES, enter, diary, get pixels() { return pixels; }, hero, view };
if (new URLSearchParams(location.search).has('fake')) await import('./fake-player.js');
ms.ready = true;
