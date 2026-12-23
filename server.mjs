// Shoal: watches local coding agents and streams what they are doing to the page.
// Everything is opened read-only and served to this computer only. Talking back to them is in control.mjs.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { claudeSource } from './sources/claude.mjs';
import { opencodeSource } from './sources/opencode.mjs';
import { remoteSources } from './sources/remote.mjs';
import { controls, reasons } from './control.mjs';
import { friends } from './friends.mjs';
import { history } from './history.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
let PORT = Number(process.env.PORT) || 4790;
const HOME = process.env.USERPROFILE || process.env.HOME;
const APPDATA = process.env.APPDATA || path.join(HOME, 'AppData', 'Roaming');

const CLAUDE = process.env.CLAUDE_CONFIG_DIR || path.join(HOME, '.claude'), OPENCODE = path.join(HOME, '.local', 'share', 'opencode', 'opencode.db');
const remotes = remoteSources(path.join(HERE, 'remotes.json'), HOME), sources = [claudeSource(CLAUDE), opencodeSource('opencode', OPENCODE), ...remotes];
const owner = id => sources.find(s => id.startsWith(s.prefix || s.tool + ':'));
const past = history({ claude: CLAUDE, opencode: OPENCODE });

const withRemotes = p => p.ready ? { ...p, rows: p.rows.concat(remotes.flatMap(r => r.rows())) } : p;

let agents = [];
const control = controls({
  home: HOME, appdata: APPDATA, file: path.join(HERE, 'strikes.json'),
  find: id => agents.find(a => a.id === id), job: id => owner(id)?.job?.(id),
});
const pals = friends(path.join(HERE, 'friends.json'));

// Several agents failing within seconds of each other is one thing going wrong, not agents finishing.
function outage(list) {
  let best = [], run = [];
  for (const a of list.filter(a => a.failedAt && Date.now() - a.failedAt < 6 * 3600e3).sort((a, b) => a.failedAt - b.failedAt)) { if (run.length && a.failedAt - run.at(-1).failedAt > 10e3) run = []; run.push(a); if (run.length >= best.length) best = run; }
  if (best.length < 3) return null;
  const said = new Map(); for (const a of best) if (a.why) said.set(a.why, (said.get(a.why) || 0) + 1);
  return { n: best.length, at: best[0].failedAt, secs: Math.max(1, Math.round((best.at(-1).failedAt - best[0].failedAt) / 1000)), why: [...said].sort((a, b) => b[1] - a[1])[0]?.[0] || '', id: best[0].id };
}
let snapshot = '{"agents":[],"sources":[]}';
const clients = new Set();

// A parent that is quiet while its helpers work is waiting on them, not asleep.
function markParents(agents) {
  const byId = new Map(agents.map(a => [a.id, a]));
  const busyKids = new Map();
  for (const a of agents) {
    if (a.state === 'idle') continue;
    const seen = new Set([a.id]);
    for (let p = byId.get(a.parent), first = true; p && !seen.has(p.id); p = byId.get(p.parent), first = false) {
      seen.add(p.id);
      busyKids.set(p.id, (busyKids.get(p.id) || 0) + (first ? 1 : 0));
    }
  }
  for (const [id, n] of busyKids) {
    const p = byId.get(id);
    // A parent that has gone quiet while its helpers work is waiting on them, whatever its last step was.
    const quiet = /^(write|think)$/.test(p.act) && Date.now() - p.since > 45e3;
    if (p.state !== 'idle' && !quiet) continue;
    p.state = 'work';
    p.act = 'delegate';
    p.since = 0;
    p.text = n === 1 ? 'Waiting on 1 helper' : `Waiting on ${n || 'its'} helpers`;
  }
  return agents;
}

// Every step any agent takes, newest last. Drives the feed, the pulses along the wires and the activity chart.
const WINDOW = 10 * 60e3;
let feed = [], seen = new Map();
async function readFeed() {
  // The first pass fetches the whole window; after that a short overlap catches late arrivals.
  const from = Date.now() - (seen.size ? 60e3 : WINDOW);
  const all = (await Promise.all(sources.map(s => s.events(from).catch(() => [])))).flat();
  const fresh = all.filter(e => !seen.has(e.key)).sort((a, b) => a.t - b.t).map(({ key, raw, ...e }) => (seen.set(key, e.t), e));
  const old = Date.now() - WINDOW;
  feed = feed.filter(e => e.t > old).concat(fresh);
  for (const [k, t] of seen) if (t < old) seen.delete(k);
  if (fresh.length) for (const res of clients) res.write(`event: feed\ndata: ${JSON.stringify(fresh)}\n\n`);
}

async function tick() {
  const results = await Promise.all(sources.map(async s => {
    try { return { tool: s.tool, place: s.place, ok: s.ok ?? true, agents: await s.list() }; }
    catch (e) { return { tool: s.tool, place: s.place, ok: false, error: e.message, agents: [] }; }
  }));
  agents = control.mark(markParents(results.flatMap(r => r.agents)));
  const next = JSON.stringify({
    agents: agents.concat(pals.agents()), reasons, outage: outage(agents), friends: pals.state(),
    sources: results.map(({ tool, place, ok, error }) => ({ tool, place, ok, error })),
  });
  if (next !== snapshot) {
    snapshot = next;
    for (const res of clients) res.write(`data: ${snapshot}\n\n`);
  }
  await readFeed();
  pals.sync(agents);
}

async function loop() {
  try { await tick(); } catch (e) { console.error(e); }
  setTimeout(loop, 1000);
}

const JS = 'text/javascript', FILES = {
  '/': ['themes.html', 'text/html'], ...Object.fromEntries(['shoal', 'emberhold', 'voidwake', 'titanforge', 'minimal'].map(n => ['/' + n, ['index.html', 'text/html']])),
  '/style.css': ['style.css', 'text/css'],
  ...Object.fromEntries(['app', 'gl', 'themes', 'picker', 'place', 'pond', 'shaders', 'model', 'emberhold', 'emberhold-models', 'voidwake', 'voidwake-models', 'titanforge', 'titanforge-models', 'minimal', 'stats', 'talk', 'share', 'room', 'watch'].map(n => [`/${n}.js`, [`${n}.js`, JS]])),
};

// Reads a small JSON body, or null if it is not one.
const body = req => new Promise(ok => { let s = ''; req.setEncoding('utf8'); req.on('data', d => { s += d; if (s.length > 20e3) { req.destroy(); ok(null); } }); req.on('end', () => { try { ok(JSON.parse(s)); } catch { ok(null); } }); req.on('error', () => ok(null)); });

const server = http.createServer(async (req, res) => {
  // Only answer to this machine's own names, so no website can read this through a DNS trick.
  if (![`localhost:${PORT}`, `127.0.0.1:${PORT}`].includes(req.headers.host)) return res.writeHead(403).end();
  const url = new URL(req.url, `http://localhost:${PORT}`);
  if (url.pathname === '/api/stream') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
    res.write(`data: ${snapshot}\n\nevent: feed\ndata: ${JSON.stringify(feed)}\n\n`);
    clients.add(res);
    return req.on('close', () => clients.delete(res));
  }
  if (url.pathname === '/api/agent') {
    const id = url.searchParams.get('id') || '';
    let detail = null;
    try { detail = await owner(id)?.detail(id); }
    catch (e) { console.error(e); }
    res.writeHead(detail ? 200 : 404, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    return res.end(JSON.stringify(detail || {}));
  }
  if (url.pathname === '/api/act' || url.pathname === '/api/friends') {
    // This one can command agents, so it only listens to Shoal's own page: another website's request carries that site's name here.
    const own = [`http://localhost:${PORT}`, `http://127.0.0.1:${PORT}`].includes(req.headers.origin) && [undefined, 'same-origin'].includes(req.headers['sec-fetch-site']);
    if (req.method !== 'POST' || !own || req.headers['content-type'] !== 'application/json') return res.writeHead(403).end();
    const ask = await body(req); let out, code = 200;
    try { if (!ask || typeof ask !== 'object') throw new Error('Bad request'); if (url.pathname === '/api/friends') { out = await pals.set(ask); out.friends = pals.state(); } else out = await control.act(ask); } catch (e) { code = 400; out = { error: e.message }; }
    res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    return res.end(JSON.stringify(out));
  }
  if (url.pathname === '/api/history') { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(JSON.stringify(withRemotes(past()))); }
  if (url.pathname === '/dials') return res.writeHead(302, { location: '/minimal' }).end();
  if (/^\/(nightshift|wildwood)$/.test(url.pathname)) return res.writeHead(302, { location: '/' }).end(); // old bookmarks
  if (url.pathname === '/api/hello') return res.end('shoal');
  const file = FILES[url.pathname];
  if (!file) return res.writeHead(404).end();
  res.writeHead(200, {
    'content-type': `${file[1]}; charset=utf-8`,
    'cache-control': 'no-store',
    'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'",
  });
  res.end(await readFile(path.join(HERE, 'public', file[0])));
});

function openWindow() {
  if (!process.argv.includes('--open')) return;
  const url = `http://localhost:${PORT}`;
  // Edge or Chrome can show it as a clean window with no tabs. Otherwise use the default browser.
  const roots = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean);
  const app = ['Microsoft/Edge/Application/msedge.exe', 'Google/Chrome/Application/chrome.exe']
    .flatMap(exe => roots.map(r => path.join(r, exe))).find(existsSync);
  const [cmd, args] = app ? [app, [`--app=${url}`]] : ['cmd', ['/c', 'start', '', url]];
  if (process.env.SHOAL_DRY) return console.log('Would open:', cmd, args.join(' '));
  spawn(cmd, args, { detached: true, stdio: 'ignore' }).on('error', () => console.log(`Open ${url} in your browser.`)).unref();
}

// If the port is taken, either Shoal is already open there or some other program has it.
let tries = 0;
server.on('error', async e => {
  if (e.code !== 'EADDRINUSE' || ++tries > 10) throw e;
  const hello = await fetch(`http://127.0.0.1:${PORT}/api/hello`, { signal: AbortSignal.timeout(1500) }).then(r => r.text()).catch(() => '');
  if (hello === 'shoal') {
    console.log(`Shoal is already running at http://localhost:${PORT}`);
    openWindow();
    return setTimeout(() => process.exit(0), 500);
  }
  server.listen(++PORT, '127.0.0.1');
});
server.on('listening', () => {
  console.log(`Shoal is running at http://localhost:${PORT}`);
  loop();
  openWindow();
});
server.listen(PORT, '127.0.0.1');
