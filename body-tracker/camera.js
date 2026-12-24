// Worker: takes camera frames the moment they arrive, cuts the two crops the model wants around the person, and collects the answers.
// It always works on the newest frame; the person's box comes from the previous answer, so no separate detector is needed.
const S = 288, SCALES = [0.9, 0.7], TIGHT = 1 / 0.866, BODY = [...Array(21).keys(), 41, 62, ...Array.from({ length: 7 }, (_, i) => 63 + i)];
const cut = new OffscreenCanvas(2 * S, S), pen = cut.getContext('2d', { willReadFrequently: true, alpha: false }); pen.imageSmoothingQuality = 'low';
const msg = new ArrayBuffer(72 + 2 * S * S * 3), head = new Float32Array(msg, 0, 18), rgb = new Uint8Array(msg, 72), CORE = [5, 6, 7, 8, 9, 10];
// Nobody tracked yet: look at the whole picture, then at parts of it, for people who are far away or off to one side (x, y, w, h)
const SEARCH = [[0, 0, 1, 1], [0.25, 0.2, 0.5, 0.8], [0, 0.2, 0.5, 0.8], [0.5, 0.2, 0.5, 0.8], [0.32, 0.45, 0.36, 0.5]];
const delays = []; let look = 0, shaky = 0;
let ws, waiting = null, busy = false, box = null, sure = 0, n = 0, focal = null, offset = null, sent = null;
const clock = () => performance.timeOrigin + performance.now();

onmessage = async ({ data }) => {
  if (data.focal !== undefined) focal = data.focal;
  if (data.socket) connect(data.socket, data.patience ?? 0);
  if (data.frame) take(data.frame, data.at);
  if (data.frames) { const r = data.frames.getReader(); for (;;) { const { value, done } = await r.read(); if (done) break; take(value); } }
};

/** patience: how many more times to try, half a second apart, when the tracker is not there yet. */
function connect(url, patience) {
  let open = false; ws = new WebSocket(url); ws.binaryType = 'arraybuffer'; ws.onmessage = answer; ws.onopen = () => { open = true; postMessage({ open }); };
  ws.onclose = () => { if (open || !patience) return postMessage({ closed: true }); postMessage({ waiting: true }); setTimeout(connect, 500, url, patience - 1); };
}

function take(frame, at) {
  // Capture time: the camera's own timestamps are steady; a typical fast arrival over the last few seconds ties them to our clock
  let t = at; if (t === undefined) { const stamp = frame.timestamp / 1000, d = clock() - stamp; if (offset === null || Math.abs(d - offset) > 500) { offset = d; delays.length = 0; }
    delays.push(d); if (delays.length > 90) delays.shift(); offset += ([...delays].sort((p, q) => p - q)[Math.floor(delays.length * 0.15)] - offset) * (delays.length < 30 ? 0.3 : 0.05); t = stamp + offset; }
  waiting?.frame.close(); waiting = { frame, t }; if (!busy) go();
}

function go() {
  if (!waiting || ws?.readyState !== 1) return; const { frame, t } = waiting; waiting = null; busy = true; const start = clock();
  const W = frame.displayWidth ?? frame.width, H = frame.displayHeight ?? frame.height, f = focal ?? 1.05 * Math.hypot(W, H), r = SEARCH[look % SEARCH.length], b = box ?? [r[0] * W, r[1] * H, (r[0] + r[2]) * W, (r[1] + r[3]) * H];
  const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, size = Math.max(b[2] - b[0], b[3] - b[1]) * TIGHT;
  head[0] = ++n % 1e6; head[1] = f; head[2] = W; head[3] = H; pen.fillStyle = '#000'; pen.fillRect(0, 0, 2 * S, S);
  SCALES.forEach((k, i) => {
    const s = size * k, side = s * 1.2, x = Math.floor(cx - side / 2), y = Math.floor(cy - side / 2), w = Math.ceil(cx + side / 2) - x, h = Math.ceil(cy + side / 2) - y;
    head.set([Math.atan((cx - W / 2) / f), Math.atan((cy - H / 2) / f), s / f], 4 + 3 * i); head.set([x, y, w, h], 10 + 4 * i);
    const x0 = Math.max(0, x), y0 = Math.max(0, y), x1 = Math.min(W, x + w), y1 = Math.min(H, y + h), u = S / w, v = S / h;
    if (x1 > x0 && y1 > y0) pen.drawImage(frame, x0, y0, x1 - x0, y1 - y0, i * S + (x0 - x) * u, (y0 - y) * v, (x1 - x0) * u, (y1 - y0) * v);
  });
  frame.close(); const px = pen.getImageData(0, 0, 2 * S, S).data;
  for (let i = 0; i < 2; i++) for (let r = 0, o = i * S * S * 3; r < S; r++) for (let q = 4 * (r * 2 * S + i * S), e = q + 4 * S; q < e; q += 4) { rgb[o++] = px[q]; rgb[o++] = px[q + 1]; rgb[o++] = px[q + 2]; }
  sent = { t, start, W, H }; ws.send(msg);
}

function answer({ data }) {
  const a = new Float32Array(data), sigma = a.slice(2, 72), flat = a.slice(72, 212), { t, start, W, H } = sent, now = clock();
  const unsure = CORE.map(j => sigma[j]).sort((p, q) => p - q)[2], clear = unsure < 0.042;      // an empty room reads about 0.067, a person 0.028
  shaky = clear ? 0 : shaky + 1; sure = clear || (sure > 2 && shaky < 9 && unsure < 0.09) ? sure + 1 : 0;           // ride out motion blur; let go after a third of a second
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const j of BODY) { const x = flat[2 * j], y = flat[2 * j + 1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const qx = (x1 - x0) * 0.65 / TIGHT, qy = (y1 - y0) * 0.65 / TIGHT, mx = (x0 + x1) / 2, my = (y0 + y1) / 2, next = [Math.max(0, mx - qx), Math.max(0, my - qy), Math.min(W, mx + qx), Math.min(H, my + qy)];
  box = sure && next[2] - next[0] > 40 && next[3] - next[1] > 60 ? next : null; look = box ? 0 : look + 1;
  postMessage({ found: sure > 2, t, sigma, flat, joints: a.slice(212, 422), place: a.slice(422, 425), W, H, cost: { crop: 0, model: a[1], total: now - start, age: now - t } });
  busy = false; go();
}
