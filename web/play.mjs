// node web/play.mjs [seconds] [options after ?fake#] [slow] [endless]: lets the simulated player play one burst of the browser version in a Chrome of its own and prints how it went. endless: the endless game at its top speed instead.
// Needs web/build.sh once, and Chrome. `slow` keeps it on the Mac's economy cores, a stand-in for a weak laptop. Example: node web/play.mjs 30 "mix&distance=1.5&height=1.05&pitch=15"
import { spawn } from 'node:child_process'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
const [secs = '30', how = 'mix', ...more] = process.argv.slice(2), slow = more.includes('slow'), endless = more.includes('endless'), nap = ms => new Promise(r => setTimeout(r, ms)), dir = mkdtempSync(join(tmpdir(), 'mole-smash-')), port = 9300 + Math.floor(Math.random() * 600), page = 8900 + Math.floor(Math.random() * 90);
const chrome = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, '--window-size=1366,768', '--no-first-run', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', 'about:blank'], [cmd, ...args] = slow ? ['/usr/sbin/taskpolicy', '-b', ...chrome] : chrome;
const host = spawn('python3', [join(import.meta.dirname, 'serve.py'), String(page)], { stdio: 'ignore' }), browser = spawn(cmd, args, { stdio: 'ignore', detached: true });
/** Runs in the page. */
function burst(secs, endless) {
  document.getElementById(endless ? 'forever' : 'go').click(); const wait = setInterval(() => {
    if (ms.mode !== 'work') return; clearInterval(wait); if (endless) ms.t = 270.1; else { ms.game.round = 1; ms.enter('work'); } const from = ms.t; ms.game.told = new Set(['twin', 'bunny', 'helmet', 'gold', 'flyer', 'smash', 'hammer', 'barrel']); Object.assign(ms.game, { dangerAt: from + 3, turns: 1, due: [[7, 'flyer'], [17, 'flyer'], [27, 'flyer']] });
    const read = ms.player.readings, began = performance.now(), costs = []; let barrels = 0, over = 0, jumps = 0, leaps = 0, up = 0, pictures = 0;
    (function tick() {
      pictures++; const rise = ms.rose ?? 0; if (rise > 0 && !up) jumps++; up = rise > 0; if (ms.player.leap.start) leaps++; for (const b of ms.threat?.barrels ?? []) if (b.judged && !b.seen) { b.seen = true; barrels++; over += b.high; } if (ms.player.last) costs.push(ms.player.last.cost.model);
      if (ms.t < from + secs) return requestAnimationFrame(tick); const g = ms.game, took = (performance.now() - began) / 1000; window.RESULT = { ...endless && { level: g.level }, hits: g.hits, escaped: g.escaped, bunnies: g.bunnies, barrels: `${over}/${barrels}`, jumps, 'jumps of the cat': leaps, 'readings a second': Math.round((ms.player.readings - read) / took), 'ms a reading': Math.round(costs.sort((a, b) => a - b)[costs.length >> 1]), 'pictures a second': Math.round(pictures / took) };
    })();
  }, 50);
}
try {
  let tab; for (let i = 0; i < 80 && !tab; i++) { await nap(250); tab = await fetch(`http://127.0.0.1:${port}/json`).then(r => r.json()).then(all => all.find(t => t.type === 'page'), () => null); }
  const ws = new WebSocket(tab.webSocketDebuggerUrl), waiting = {}; await new Promise(r => { ws.onopen = r; }); let id = 0; ws.onmessage = ({ data }) => { const m = JSON.parse(data); waiting[m.id]?.(m); if (m.method === 'Runtime.exceptionThrown') console.log('error in the page:', m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text); };
  const send = (method, params = {}) => new Promise(r => { waiting[++id] = r; ws.send(JSON.stringify({ id, method, params })); }), run = async js => (await send('Runtime.evaluate', { expression: js, returnByValue: true, userGesture: true })).result?.result?.value;
  await send('Runtime.enable'); await send('Page.navigate', { url: `http://localhost:${page}/?fake#${how}` }); for (let i = 0; i < 100 && !await run('!!window.ms?.ready'); i++) await nap(200); await run(`(${burst})(${+secs}, ${endless})`);
  let result; for (const end = Date.now() + (+secs * 1.5 + 40) * 1000; Date.now() < end && !result; await nap(300)) result = await run('window.RESULT'); if (!result) throw new Error(`no result; the game is at: ${await run('window.ms?.mode + " " + (window.ms?.setup?.hint ?? "")')}`);
  console.log(`${Math.round(100 * result.hits / Math.max(1, result.hits + result.escaped))}% of the moles`, result);
} finally { host.kill(); try { process.kill(-browser.pid, 'SIGKILL'); } catch {} await nap(400); rmSync(dir, { recursive: true, force: true }); }
process.exit(0);
