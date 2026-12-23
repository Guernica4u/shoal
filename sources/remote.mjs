// OpenCode agents on another computer, over one long ssh connection. Watch only: nothing is ever sent to them.
// Which computers: remotes.json next to server.mjs, for example
//   [{ "name": "Chromebook", "host": "me@192.168.1.20", "key": "~/.ssh/id_ed25519" }]
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { betterTitle, brief, clip, describe, projectName, sayStep, thinking } from './describe.mjs';

const HOUR = 3600e3, STALE = 45 * 60e3, KEEP = 200, QUIET = 25e3, INPUTS = ['path', 'filePath', 'command', 'description', 'pattern', 'query', 'url', 'id', 'code'];

export function remoteSources(file, home) {
  let list = []; try { list = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') console.error(`Could not read ${path.basename(file)}: ${e.message}`); }
  return (Array.isArray(list) ? list : []).filter(r => r?.name && /^[\w.@:-]+$/.test(r.host) && !r.host.startsWith('-')).map(r => remoteSource(r, home));
}

function remoteSource({ name, host, key }, home) {
  const prefix = `remote-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}:`, script = readFileSync(new URL('./remote.py', import.meta.url));
  let sessions = new Map(), steps = new Map(), counts = new Map(), counted = new Set(), skew = 0, ok = false, tries = 0, heard = 0, child = null;

  function take(m) {
    if (m.error) return console.error(`${name}: ${m.error}`);
    // Its clock may differ from ours, so its times are shifted to match.
    if (m.now) { const off = Date.now() - m.now; if (Math.abs(off - skew) > 2000) skew = Math.abs(off) > 2000 ? off : 0; }
    for (const p of m.parts || []) {
      const input = Object.fromEntries(INPUTS.filter(f => p['i_' + f] != null).map(f => [f, p['i_' + f]])), t = p.t + skew;
      const step = p.y === 'tool' ? { ...describe(p.name || '', input), failed: p.st === 'error' } : p.y === 'text' && p.txt?.trim() ? sayStep(p.txt) : null;
      let mine = steps.get(p.s); if (!mine) steps.set(p.s, mine = new Map());
      mine.set(p.k, { key: prefix + p.k, t, type: p.y, status: p.st, txt: p.txt, step });
      if (step && p.st !== 'pending' && !counted.has(p.k)) { counted.add(p.k); const k = `${Math.floor(t / HOUR)}|${p.s}|${step.act}`; counts.set(k, (counts.get(k) || 0) + 1); }
      while (mine.size > KEEP) mine.delete(mine.keys().next().value);
    }
    if (m.sessions) { sessions = new Map(m.sessions.map(s => [s.id, { ...sessions.get(s.id), ...s }])); ok = true; tries = 0; }
  }

  function connect() {
    const args = ['-T', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=8', '-o', 'ServerAliveInterval=8', '-o', 'ServerAliveCountMax=2', ...(key ? ['-i', key.replace(/^~(?=[\\/])/, home)] : []), host, 'python3 -u -'];
    const c = child = spawn('ssh', args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }); let rest = '', gone = false; heard = Date.now();
    // The other side starts from scratch, so this side does too.
    let fresh = true;
    c.stdout.setEncoding('utf8'); c.stderr.resume(); c.stdin.on('error', () => {});
    c.stdout.on('data', d => {
      heard = Date.now(); if (fresh) { steps.clear(); counts.clear(); counted.clear(); fresh = false; }
      const lines = (rest + d).split('\n'); rest = lines.pop(); if (rest.length > 32e6) return c.kill();
      for (const l of lines) try { take(JSON.parse(l)); } catch (e) { console.error(`${name}: ${e.message}`); }
    });
    const end = () => { if (gone) return; gone = true; ok = false; setTimeout(connect, Math.min(60e3, 5e3 * 2 ** tries++)).unref(); };
    c.on('error', end); c.on('close', end); c.stdin.end(script);
  }
  connect();
  // It reports every few seconds even when nothing changes, so silence means it is gone.
  setInterval(() => { if (Date.now() - heard > QUIET) { ok = false; child?.kill(); } }, 5e3).unref();
  process.on('exit', () => child?.kill());

  function now(s) {
    const mine = [...(steps.get(s.id)?.values() || [])], p = mine.at(-1), current = p && s.msg && p.key.startsWith(prefix + s.msg + '.');
    if (current && p.type === 'tool' && (p.status === 'running' || p.status === 'pending')) return { ...p.step, since: p.t };
    if (current && p.type === 'text') return { act: 'write', text: 'Writing a reply', since: p.t };
    return { ...thinking(mine.findLast(x => x.type === 'tool')?.step), since: s.msgAt ? s.msgAt + skew : 0 };
  }
  return {
    tool: 'opencode', prefix, place: name, get ok() { return ok; },
    async list() {
      if (!ok) return []; // out of reach: the page says so instead of showing old news
      return [...sessions.values()].map(s => {
        const updated = s.updated + skew, busy = s.busy && s.busy > (s.idle || 0) && Date.now() - updated < STALE, n = busy ? now(s) : null, failed = !busy && s.outcome === 'failed', dir = projectName(s.dir);
        let model = ''; try { model = JSON.parse(s.model).id; } catch {}
        return {
          id: prefix + s.id, tool: 'opencode', place: name, parent: s.parent ? prefix + s.parent : null,
          title: s.parent ? clip(s.title || 'Helper') : betterTitle(s.title, '', dir), project: dir === 'No folder' ? name : `${dir} (${name})`, model,
          state: !busy ? 'idle' : n.act === 'wait' ? 'wait' : 'work', act: n?.act || null, text: n?.text || '', after: n?.after || '', since: n?.since || 0, started: busy ? s.busy + skew : 0,
          failed, ...(failed && Date.now() - s.idle - skew < 24 * HOUR && { failedAt: s.idle + skew, why: clip(s.error || '', 200) }),
          created: s.created + skew, updated: busy ? Math.floor(updated / 60e3) * 60e3 : updated,
        };
      });
    },
    async events(since) {
      const out = [];
      if (ok) for (const [sid, mine] of steps) if (sessions.has(sid)) for (const p of mine.values()) if (p.step && p.t > since && p.status !== 'pending') out.push({ id: prefix + sid, key: p.key, t: p.t, ...p.step });
      return out;
    },
    async detail(id) {
      const s = sessions.get(id.slice(prefix.length)); if (!s) return null;
      const mine = [...(steps.get(s.id)?.values() || [])].reverse();
      return { error: clip(s.error, 240), steps: mine.filter(p => p.step).slice(0, 16).map(p => ({ t: p.t, ...p.step })), said: clip(mine.find(p => p.type === 'text' && p.txt?.trim())?.txt, 500), asked: s.parent ? brief(s.asked) : clip(s.asked, 700) };
    },
    rows: () => ok ? [...counts].map(([k, n]) => { const [h, sid, act] = k.split('|'); return [+h, prefix + sid, act, n]; }) : [],
  };
}
