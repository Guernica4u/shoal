// Counts every step from the last 7 days, by hour, for the graphs in Stats. Runs beside the server in its own
// thread because the first count reads a lot; after that it only looks at what is new. Nothing is written to disk.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { DatabaseSync } from 'node:sqlite';
import { open, readdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe } from './sources/describe.mjs';

const HOUR = 3600e3, KEEP = 7 * 24 * HOUR, EVERY = 60e3, IDLE = 10 * 60e3;

/* ---------- the server's side ---------- */
export function history(where) {
  let latest = { ready: false, rows: [] }, worker = null, asked = 0;
  return () => {
    asked = Date.now();
    if (!worker) {
      worker = new Worker(fileURLToPath(import.meta.url), { workerData: where });
      worker.on('message', m => { if (m.rows) latest = m; worker?.postMessage(Date.now() - asked < IDLE); });
      worker.on('error', e => { console.error(e); });
      worker.on('exit', () => { worker = null; });
      worker.unref();
    }
    return latest;
  };
}

/* ---------- the counting thread ---------- */
if (!isMainThread && workerData?.claude) {
  const counts = new Map(); // "hour|agent|act" -> steps
  const add = (map, t, id, act) => { const k = `${Math.floor(t / HOUR)}|${id}|${act}`; map.set(k, (map.get(k) || 0) + 1); };

  const files = new Map(), seen = new Set(); // seen: a resumed session copies its old rows into a new file
  const ls = dir => readdir(dir, { withFileTypes: true }).catch(() => []);
  async function transcripts() {
    const out = [], root = path.join(workerData.claude, 'projects');
    for (const proj of await ls(root)) if (proj.isDirectory()) for (const e of await ls(path.join(root, proj.name))) {
      const at = path.join(root, proj.name, e.name);
      if (e.isFile() && e.name.endsWith('.jsonl')) out.push([`claude:${e.name.slice(0, -6)}`, at]);
      if (!e.isDirectory()) continue;
      const sub = path.join(at, 'subagents'), flows = (await ls(path.join(sub, 'workflows'))).filter(w => w.isDirectory()).map(w => path.join(sub, 'workflows', w.name));
      for (const dir of [sub, ...flows]) for (const s of await ls(dir)) if (s.name.startsWith('agent-') && s.name.endsWith('.jsonl')) out.push([`claude:${e.name}/${s.name.slice(6, -6)}`, path.join(dir, s.name)]);
    }
    return out;
  }
  function line(buf, id, from) {
    if (buf.length < 60 || buf.subarray(0, 24).toString('latin1').startsWith('{"type":"api-request') || !buf.includes('"type":"assistant"')) return;
    let o; try { o = JSON.parse(buf.toString('utf8')); } catch { return; }
    const t = Date.parse(o.timestamp);
    if (o.type !== 'assistant' || !(t > from) || !Array.isArray(o.message?.content)) return;
    for (const b of o.message.content) {
      const said = b.type === 'text' && b.text.trim(), key = said ? `${o.uuid}s` : b.id;
      if (!said && b.type !== 'tool_use' || seen.has(key)) continue;
      seen.add(key); add(counts, t, id, said ? 'say' : describe(b.name, b.input).act);
    }
  }
  async function claude(from) {
    const chunk = Buffer.allocUnsafe(4 << 20);
    for (const [id, file] of await transcripts()) {
      const s = await stat(file).catch(() => null), had = files.get(file) || 0;
      if (!s || s.mtimeMs < from || s.size <= had) continue;
      const fh = await open(file, 'r').catch(() => null); if (!fh) continue;
      try {
        let at = had, rest = Buffer.alloc(0);
        while (at < s.size) {
          const { bytesRead } = await fh.read(chunk, 0, Math.min(chunk.length, s.size - at), at); if (!bytesRead) break;
          at += bytesRead;
          const buf = Buffer.concat([rest, chunk.subarray(0, bytesRead)]); let start = 0;
          for (let nl; (nl = buf.indexOf(10, start)) !== -1; start = nl + 1) line(buf.subarray(start, nl), id, from);
          rest = buf.subarray(start);
        }
        files.set(file, at - rest.length); // a half-written last row is read again next time
      } finally { await fh.close(); }
    }
  }

  // A message can gain steps after it starts, so the last two hours are always counted afresh.
  let upTo = 0;
  const field = f => `substr(json_extract(p.data,'$.state.input.${f}'),1,1500) as "${f}"`;
  async function opencode(from) {
    if (!existsSync(workerData.opencode)) return;
    const db = new DatabaseSync(workerData.opencode, { readOnly: true, timeout: 2000 });
    try {
      const start = Math.floor(Math.max(from, upTo - 2 * HOUR) / HOUR) * HOUR, now = Date.now(), fresh = new Map();
      const msgs = db.prepare(`select id, session_id s from session_message where time_created >= ? and time_created < ? and type='assistant'`);
      const parts = db.prepare(`select p.type, p.time_created t, json_extract(p.data,'$.name') name, json_extract(p.data,'$.state.status') status, trim(substr(json_extract(p.data,'$.text'),1,40)) txt,
        ${['command', 'path', 'filePath'].map(field).join(', ')} from session_part p where p.message_id = ? and p.type in ('tool','text')`);
      for (let t = start - HOUR; t <= now; t += HOUR) {
        for (const m of msgs.all(t, t + HOUR)) for (const p of parts.all(m.id)) {
          if (p.t < start || p.status === 'pending' || p.type === 'text' && !p.txt) continue;
          add(fresh, p.t, `opencode:${m.s}`, p.type === 'text' ? 'say' : describe(p.name || '', p).act);
        }
        await new Promise(ok => setImmediate(ok));
      }
      for (const k of counts.keys()) if (k.includes('|opencode:') && +k.split('|')[0] * HOUR >= start) counts.delete(k);
      for (const [k, n] of fresh) counts.set(k, n);
      upTo = now;
    } finally { db.close(); }
  }

  let wanted = true; parentPort.on('message', on => { wanted = on; });
  for (;;) {
    const from = Date.now() - KEEP, bad = [];
    for (const [tool, job] of [['claude', claude], ['opencode', opencode]]) try { await job(from); } catch (e) { console.error(e); bad.push(tool); }
    for (const k of counts.keys()) if ((+k.split('|')[0] + 1) * HOUR < from) counts.delete(k);
    parentPort.postMessage({ ready: true, at: Date.now(), bad, rows: [...counts].map(([k, n]) => { const [h, id, act] = k.split('|'); return [+h, id, act, n]; }) });
    // Rest a minute between counts, and longer while nobody has Stats open.
    do { await new Promise(ok => setTimeout(ok, EVERY)); parentPort.postMessage({}); await new Promise(ok => setTimeout(ok, 50)); } while (!wanted);
  }
}
