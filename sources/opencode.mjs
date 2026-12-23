// OpenCode keeps everything in one database, which is only ever read here.
import { DatabaseSync } from 'node:sqlite';
import { existsSync } from 'node:fs';
import { betterTitle, brief, clip, describe, projectName, sayStep, thinking } from './describe.mjs';

const DAY = 864e5, STALE = 45 * 60e3; // still marked busy but silent this long: the app was closed mid-task
const field = f => `substr(json_extract(p.data,'$.state.input.${f}'),1,1500) as "${f}"`;
const PARTS = `select p.type, p.time_created t, p.message_id || '.' || p.ordinal key,
    json_extract(p.data,'$.name') name, json_extract(p.data,'$.state.status') status,
    substr(json_extract(p.data,'$.text'),1,600) txt,
    ${['path', 'filePath', 'command', 'description', 'pattern', 'query', 'url', 'id', 'code'].map(field).join(', ')}
  from session_part p where p.message_id = ? order by p.ordinal desc`;

export function opencodeSource(tool, file) {
  let db = null; const whys = new Map(); // why each failed one stopped, looked up once
  const open = () => (db ??= new DatabaseSync(file, { readOnly: true, timeout: 500 }));
  const guarded = fn => {
    if (!existsSync(file)) return null;
    try { return fn(open()); }
    catch (e) { try { db?.close(); } catch {} db = null; throw e; }
  };

  function current(db, id) {
    const msgs = db.prepare(`select id, time_created t from session_message where session_id=? and type='assistant' order by seq desc limit 3`).all(id);
    const p = msgs[0] && db.prepare(PARTS + ' limit 1').get(msgs[0].id);
    if (p?.type === 'tool' && (p.status === 'running' || p.status === 'pending')) return { ...describe(p.name, p), since: p.t };
    if (p?.type === 'text') return { act: 'write', text: 'Writing a reply', since: p.t };
    const q = db.prepare(PARTS); let last;
    for (const m of msgs) if ((last = q.all(m.id).find(x => x.type === 'tool'))) break;
    return { ...thinking(last && describe(last.name, last)), since: msgs[0]?.t || 0 };
  }
  function why(db, id, t) {
    const had = whys.get(id); if (had?.t === t) return had.text;
    const x = db.prepare(`select json_extract(data,'$.error.message') x from session_message where session_id=? and type='idle' order by seq desc limit 1`).get(id)?.x;
    const text = clip(x || '', 200); whys.set(id, { t, text }); return text;
  }
  const step = p => p.type === 'tool' ? { key: p.key, t: p.t, ...describe(p.name, p), failed: p.status === 'error' }
    : p.type === 'text' && p.txt?.trim() ? { key: p.key, t: p.t, ...sayStep(p.txt) } : null;

  // Messages from whoever runs the agents (the overseer, the lead, or a strike from you), told apart from ordinary ones by how they open.
  const told = m => {
    const x = (m.x || '').replace(/\s+/g, ' ').trim(), head = x.slice(0, 170); if (!/\boverseer\b|^from the lead\b|^strike \d/i.test(head)) return null;
    const job = /^new job\b/i.test(x), text = x.replace(/^(new job|message|news|update|extra clue|from the lead)\b[^:.]{0,70}[:.]\s*/i, '').replace(/^strike (\d).*?user\.\s*/i, 'Strike $1. ');
    return { key: m.id + '.told', t: m.t, act: 'told', hard: !job, text: clip(`Overseer: ${text}`, 110) };
  };

  return {
    tool,
    async list() {
      return guarded(db => db.prepare(
        `select id, parent_id, title, directory, model, time_created, time_updated, time_busy, time_idle, idle_outcome
         from session_v2 where time_archived is null`).all().map(s => {
        const busy = s.time_busy && s.time_busy > (s.time_idle || 0) && Date.now() - s.time_updated < STALE;
        const now = busy ? current(db, s.id) : null;
        let model = '';
        try { model = JSON.parse(s.model).id; } catch {}
        return {
          id: `${tool}:${s.id}`, tool, parent: s.parent_id ? `${tool}:${s.parent_id}` : null,
          title: s.parent_id ? clip(s.title || 'Helper') : betterTitle(s.title, '', projectName(s.directory)), project: projectName(s.directory), model,
          state: !busy ? 'idle' : now.act === 'wait' ? 'wait' : 'work',
          act: now?.act || null, text: now?.text || '', after: now?.after || '', since: now?.since || 0, started: busy ? s.time_busy : 0,
          failed: !busy && s.idle_outcome === 'failed',
          ...(!busy && s.idle_outcome === 'failed' && Date.now() - s.time_idle < DAY && { failedAt: s.time_idle, why: why(db, s.id, s.time_idle) }),
          created: s.time_created,
          // While busy this changes constantly; rounding keeps identical snapshots identical.
          updated: busy ? Math.floor(s.time_updated / 60e3) * 60e3 : s.time_updated,
        };
      })) || [];
    },
    async events(since) {
      return guarded(db => {
        const q = db.prepare(PARTS), out = [];
        // A message can keep gaining steps for a while after it starts, so look back a little further.
        for (const m of db.prepare(`select id, session_id s from session_message where time_created > ? and type='assistant'`).all(since - 10 * 60e3))
          for (const p of q.all(m.id)) if (p.t > since && p.status !== 'pending') { const e = step(p); if (e) out.push({ id: `${tool}:${m.s}`, ...e }); }
        for (const m of db.prepare(`select id, session_id s, time_created t, substr(json_extract(data,'$.text'),1,400) x from session_message where time_created > ? and type='user'`).all(since)) { const e = told(m); if (e) out.push({ id: `${tool}:${m.s}`, ...e }); }
        return out;
      }) || [];
    },
    // What a helper was made with, so a fresh one can take over its job.
    job(fullId) {
      const id = fullId.slice(tool.length + 1);
      return guarded(db => {
        const s = db.prepare('select parent_id parent, title, agent, model from session_v2 where id=?').get(id); if (!s) return null;
        let model = null; try { const m = JSON.parse(s.model); model = { id: m.id, providerID: m.providerID, ...(m.variant && { variant: m.variant }) }; } catch {}
        const first = db.prepare(`select json_extract(data,'$.text') x from session_message where session_id=? and type='user' order by seq limit 1`).get(id);
        return { parent: s.parent, title: s.title || 'Helper', agent: s.agent, model, job: first?.x || '' };
      });
    },
    async detail(fullId) {
      const id = fullId.slice(tool.length + 1);
      return guarded(db => {
        const msgs = db.prepare(`select id from session_message where session_id=? and type='assistant' order by seq desc limit 14`).all(id);
        const q = db.prepare(PARTS);
        const steps = [];
        let said = '';
        for (const m of msgs) for (const p of q.all(m.id)) {
          const e = step(p); if (e) steps.push(e);
          if (p.type === 'text' && p.txt?.trim() && !said) said = p.txt;
        }
        const helper = db.prepare('select parent_id p from session_v2 where id=?').get(id)?.p;
        const user = db.prepare(`select substr(json_extract(data,'$.text'),1,1000) x from session_message
          where session_id=? and type='user' order by seq desc limit 1`).get(id);
        const err = db.prepare(`select json_extract(data,'$.error.message') x from session_message
          where session_id=? and type='assistant' order by seq desc limit 1`).get(id);
        return { error: clip(err?.x || whys.get(id)?.text, 240), steps: steps.slice(0, 16), said: clip(said, 500), asked: helper ? brief(user?.x) : clip(user?.x, 700) };
      });
    },
  };
}
