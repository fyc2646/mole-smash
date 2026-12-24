// Synthesised fairground: an oom-pah stomp for the bursts, a breather for the rests, and the noises of moles being hit.
const hz = n => 440 * 2 ** ((n - 69) / 12), BPM = 152, S16 = 60 / BPM / 4;
export function buildSound() {
  const ctx = new AudioContext(), bus = ctx.createDynamicsCompressor(), vol = ctx.createGain(), out = ctx.createWaveShaper(), music = ctx.createGain(), fx = ctx.createGain(), hall = ctx.createConvolver(), wet = ctx.createGain();
  bus.threshold.value = -16; bus.ratio.value = 6; vol.gain.value = 0.46; out.curve = Float32Array.from({ length: 1024 }, (_, i) => Math.tanh((i / 511.5 - 1) * 1.5)); bus.connect(vol).connect(out).connect(ctx.destination); music.gain.value = 0.42; music.connect(bus); fx.connect(bus);
  { const b = ctx.createBuffer(2, ctx.sampleRate * 1.1, ctx.sampleRate); for (const c of [0, 1]) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3; } hall.buffer = b; wet.gain.value = 0.22; hall.connect(wet).connect(bus); }
  const hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); { const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const env = (t, peak, decay, attack = 0.003) => { const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay); return g; };
  const osc = (type, f, t, d, to, det = 0) => { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d); o.detune.value = det; o.start(t); o.stop(t + d + 0.05); return o; };
  const noise = (t, d, type, f, to, q = 0.8) => { const n = ctx.createBufferSource(), l = ctx.createBiquadFilter(); n.buffer = hiss; l.type = type; l.Q.value = q; l.frequency.setValueAtTime(f, t); if (to) l.frequency.exponentialRampToValueAtTime(to, t + d); n.connect(l); n.start(t, Math.random()); n.stop(t + d + 0.05); return l; };
  const tuba = (t, n, d) => { const l = ctx.createBiquadFilter(), g = env(t, 0.5, d, 0.012); l.type = 'lowpass'; l.frequency.setValueAtTime(700, t); l.frequency.exponentialRampToValueAtTime(180, t + d); osc('sawtooth', hz(n), t, d).connect(l); osc('sine', hz(n), t, d).connect(l); l.connect(g).connect(music); };
  const stab = (t, notes, d, v) => { const l = ctx.createBiquadFilter(), g = env(t, v, d, 0.01); l.type = 'lowpass'; l.frequency.setValueAtTime(2600, t); l.frequency.exponentialRampToValueAtTime(700, t + d); for (const n of notes) for (const c of [-8, 8]) osc('sawtooth', hz(n), t, d, 0, c).connect(l); l.connect(g); g.connect(music); g.connect(hall); };
  const pipe = (t, n, d, v) => { const g = env(t, v, d, 0.012); osc('square', hz(n), t, d, 0, 4).connect(g); osc('triangle', hz(n + 12), t, d).connect(g); g.connect(music); g.connect(hall); };
  const kick = (t, v) => osc('sine', 150, t, 0.14, 44).connect(env(t, v, 0.2)).connect(music), snare = (t, v) => { noise(t, 0.15, 'bandpass', 1900, 1100).connect(env(t, v, 0.13)).connect(music); osc('triangle', 210, t, 0.08, 150).connect(env(t, v * 0.5, 0.08)).connect(music); }, hat = (t, v) => noise(t, 0.04, 'highpass', 8000).connect(env(t, v, 0.04)).connect(music);
  // Four bars: Am, Am, F, E. Bass on the beat, chords off it, a fairground tune on top.
  const ROOT = [45, 45, 41, 40], CHORD = [[57, 60, 64], [57, 60, 64], [57, 60, 65], [56, 59, 64]], TUNE = { 0: 76, 2: 75, 4: 76, 6: 72, 8: 69, 12: 72, 14: 74, 16: 76, 18: 75, 20: 76, 22: 81, 24: 79, 28: 76, 32: 77, 34: 76, 36: 74, 38: 72, 40: 69, 44: 72, 48: 71, 50: 74, 52: 77, 54: 76, 56: 74, 58: 72, 60: 71, 62: 68 };
  let zero = 0, step = 0, beat = S16, timer = 0, mode = 'off', heat = 0;
  const play = (i, t) => { const s = i % 16, bar = Math.floor(i / 16) % 4;
    if (mode === 'rest') { if (s % 8 === 0) tuba(t, ROOT[bar] - 12, 0.5); if (s === 4 || s === 12) hat(t, 0.08); return; }
    if (s % 4 === 0) { tuba(t, ROOT[bar] - (s % 8 ? 5 : 12) + (s % 8 ? 0 : 0), S16 * 3); kick(t, 0.8); } if (s % 4 === 2) { stab(t, CHORD[bar], 0.12, 0.09); hat(t, 0.13); } if (s % 8 === 4) snare(t, 0.4); if (heat > 0 && s % 2) hat(t, 0.06); if (heat > 1 && s >= 14) snare(t, 0.22);
    const n = TUNE[i % 64]; if (n) pipe(t, n + (heat > 1 ? 12 : 0), S16 * 1.7, 0.075); };
  return {
    ctx, out,
    /** h: 0 to 2, how much is going on; k: how much quicker than usual. */
    song(m, h = 0, k = 1) { mode = m; heat = h; beat = S16 / k; clearInterval(timer); if (m === 'off') return; zero = ctx.currentTime + 0.05; step = 0; timer = setInterval(() => { while (zero + step * beat < ctx.currentTime + 0.18) { const t = zero + step * beat; if (t > ctx.currentTime - 0.02) play(step, t); step++; } }, 40); },
    /** Goes on with the same tune, quicker. */
    faster(h, k) { heat = h; zero += step * (beat - S16 / k); beat = S16 / k; },
    pop() { const t = ctx.currentTime; osc('sine', 320 + Math.random() * 90, t, 0.09, 820).connect(env(t, 0.16, 0.1)).connect(fx); },
    escape() { const t = ctx.currentTime; for (const [k, f] of [[0, 620], [0.09, 540], [0.18, 460]]) osc('square', f, t + k, 0.06, f * 0.9).connect(env(t + k, 0.045, 0.07)).connect(fx); },
    whack(p) { const t = ctx.currentTime, v = 0.45 + 0.6 * Math.min(1.1, p); osc('sine', 190, t, 0.2 + p * 0.15, 38).connect(env(t, v, 0.22 + p * 0.2)).connect(fx); noise(t, 0.14, 'lowpass', 2200 + p * 4200, 260).connect(env(t, v * 0.8, 0.1 + p * 0.1)).connect(fx); const b = env(t + 0.03, 0.17, 0.32); osc('triangle', 260, t + 0.03, 0.3, 980 + p * 500).connect(b); b.connect(fx); b.connect(hall); if (p > 0.8) { noise(t, 0.6, 'lowpass', 900, 90).connect(env(t, 0.6, 0.6)).connect(fx); } },
    clang() { const t = ctx.currentTime; for (const f of [523, 1187, 1913, 2741]) { const g = env(t, 0.12, 0.4); osc('square', f, t, 0.4).connect(g); g.connect(fx); g.connect(hall); } },
    bell() { const t = ctx.currentTime; for (const [f, v, d] of [[1320, 0.32, 1.5], [2640, 0.16, 1.1], [3563, 0.1, 0.7], [660, 0.12, 1.2]]) { const g = env(t, v, d); osc('sine', f, t, d).connect(g); g.connect(fx); g.connect(hall); } },
    beep(last) { const t = ctx.currentTime; osc('square', last ? 988 : 494, t, last ? 0.4 : 0.12).connect(env(t, 0.13, last ? 0.45 : 0.14)).connect(fx); },
    /** Falling notes: get down. Rising notes: jump. */
    warn(up) { const t = ctx.currentTime; for (let i = 0; i < 4; i++) { const f = up ? 440 * 1.26 ** i : 880 / 1.26 ** i; osc('square', f, t + i * 0.16, 0.13, f * (up ? 1.12 : 0.89)).connect(env(t + i * 0.16, 0.1, 0.14)).connect(fx); } },
    rumble(secs) { const t = ctx.currentTime, g = ctx.createGain(), n = noise(t, secs, 'lowpass', 170, 260, 2), o = osc('sine', 9, t, secs), a = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.75, t + secs * 0.45); g.gain.linearRampToValueAtTime(0.0001, t + secs); a.gain.value = 0.25; o.connect(a).connect(g.gain); n.connect(g).connect(fx); },
    hop() { const t = ctx.currentTime; osc('sine', 260, t, 0.24, 760).connect(env(t, 0.22, 0.26, 0.02)).connect(fx); },
    thud(p) { const t = ctx.currentTime; osc('sine', 110, t, 0.16, 40).connect(env(t, 0.35 + p * 0.5, 0.2)).connect(fx); noise(t, 0.12, 'lowpass', 900, 200).connect(env(t, 0.2 + p * 0.3, 0.12)).connect(fx); },
    whirr() { const t = ctx.currentTime, g = env(t, 0.13, 1.1, 0.12), l = ctx.createBiquadFilter(), a = ctx.createGain(); l.type = 'lowpass'; l.frequency.value = 1500; a.gain.value = 60; osc('sine', 24, t, 1.2).connect(a); const o = osc('sawtooth', 210, t, 1.2, 330); a.connect(o.frequency); o.connect(l).connect(g).connect(fx); },
    whoosh() { const t = ctx.currentTime, g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.7, t + 0.24); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6); noise(t, 0.6, 'bandpass', 300, 1500, 1.2).connect(g).connect(fx); },
    bonk() { const t = ctx.currentTime; osc('sine', 320, t, 0.25, 90).connect(env(t, 0.7, 0.28)).connect(fx); for (const [k, f] of [[0.12, 520], [0.26, 440], [0.4, 330]]) osc('triangle', f, t + k, 0.16, f * 0.8).connect(env(t + k, 0.16, 0.18)).connect(fx); },
    sad() { const t = ctx.currentTime; for (const [k, n] of [[0, 72], [0.18, 71], [0.36, 70], [0.54, 69]]) osc('triangle', hz(n), t + k, k > 0.5 ? 0.5 : 0.16, k > 0.5 ? hz(n - 1) : 0).connect(env(t + k, 0.18, k > 0.5 ? 0.55 : 0.18)).connect(fx); },
    ready() { const t = ctx.currentTime; [69, 73, 76, 81].forEach((n, i) => { const g = env(t + i * 0.07, 0.13, 0.3); osc('square', hz(n), t + i * 0.07, 0.3).connect(g); g.connect(fx); g.connect(hall); }); },
    double() { const t = ctx.currentTime; [[76, 0], [81, 0.08], [85, 0.16]].forEach(([n, d]) => { const g = env(t + d, 0.14, 0.35); osc('triangle', hz(n), t + d, 0.35).connect(g); g.connect(fx); g.connect(hall); }); },
    boom() { const t = ctx.currentTime; osc('sine', 120, t, 0.9, 26).connect(env(t, 1.1, 0.95)).connect(fx); noise(t, 1.1, 'lowpass', 3500, 70).connect(env(t, 0.9, 1)).connect(fx); const g = env(t, 0.5, 0.7); noise(t, 0.7, 'bandpass', 700, 150).connect(g); g.connect(hall); },
    fanfare() { const t = ctx.currentTime + 0.05; [[69, 0], [69, 0.15], [69, 0.3], [76, 0.45], [74, 0.75], [81, 1]].forEach(([n, d]) => stab(t + d, [n, n - 5, n - 12], d > 0.9 ? 1.3 : 0.25, 0.22)); },
  };
}
