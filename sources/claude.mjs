// Claude Code: live status from ~/.claude/sessions, activity from the transcript files.
// Transcripts can be huge, so only the tail is read, then only what gets appended.
import { open, readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { betterTitle, brief, clip, describe, projectName, sayStep, thinking } from './describe.mjs';

const TAIL = 384 * 1024, MAX_TAIL = 6 * 1024 * 1024, PLAN_TAIL = 16 * 1024 * 1024;
const SUB_STALE = 20 * 60e3; // a sub-agent silent this long is no longer running
const RESCAN = 5000;

const textOf = c => typeof c === 'string' ? c : Array.isArray(c) ? c.filter(b => b.type === 'text').map(b => b.text).join('\n') : '';

async function readRange(file, from, to) {
  const fh = await open(file, 'r');
  try {
    const buf = Buffer.alloc(to - from);
    const { bytesRead } = await fh.read(buf, 0, buf.length, from);
    return buf.subarray(0, bytesRead);
  } finally { await fh.close(); }
}

class Transcript {
  constructor(file) { this.file = file; this.offset = -1; this.reset(); }
  reset() {
    this.rest = Buffer.alloc(0);
    this.pending = new Map();
    this.steps = [];
    this.plan = null; // its own step list: 'pending', 'in_progress' or 'completed' for each step
    this.phase = 'think';
    this.title = this.prompt = this.said = this.model = this.cwd = this.home = '';
    this.last = this.created = 0;
    this.ended = false;
  }

  async update(size) {
    if (size === this.offset) return;
    if (this.offset < 0 || size < this.offset) {
      // First look: widen the tail until it holds some real activity.
      for (let span = TAIL; ; span *= 4) {
        const from = Math.max(0, size - span);
        this.reset();
        let buf = await readRange(this.file, from, size);
        if (from > 0) buf = buf.subarray(buf.indexOf(10) + 1);
        this.feed(buf);
        if (from === 0 || span >= MAX_TAIL || (this.last && (this.steps.length || this.said))) break;
      }
      await this.readHead(size);
      if (!this.plan && Date.now() - this.last < 864e5) await this.findPlan(size);
    } else {
      this.feed(await readRange(this.file, this.offset, size));
    }
    this.offset = size;
  }

  // The opening rows give the start time, and a name when the session never got a title.
  async readHead(size) {
    const head = (await readRange(this.file, 0, Math.min(size, 512 * 1024))).toString('utf8').split('\n');
    for (const line of head) {
      let o; try { o = JSON.parse(line); } catch { continue; }
      if (o.timestamp && !this.created) this.created = Date.parse(o.timestamp);
      if (o.cwd && !this.home) this.home = o.cwd;
      const ask = o.type === 'user' && !o.isMeta && !o.isCompactSummary && this.promptText(o);
      if (ask) { this.first = ask; break; }
    }
  }

  promptText(o) {
    const t = textOf(o.message?.content).replace(/<(system-reminder|command-[a-z]+|local-command-[a-z]+)>[\s\S]*?<\/\1>/g, '').trim();
    return t.startsWith('<') ? '' : t;
  }

  feed(chunk) {
    const buf = this.rest.length ? Buffer.concat([this.rest, chunk]) : chunk;
    let start = 0;
    for (let nl; (nl = buf.indexOf(10, start)) !== -1; start = nl + 1) this.row(buf.subarray(start, nl));
    this.rest = Buffer.from(buf.subarray(start));
  }

  row(bytes) {
    // Request logs are most of the file's weight and say nothing new, so skip them unparsed.
    if (bytes.subarray(0, 24).toString('latin1').startsWith('{"type":"api-request')) return;
    let o; try { o = JSON.parse(bytes.toString('utf8')); } catch { return; }
    if (o.type === 'custom-title' && o.customTitle) this.title = o.customTitle;
    else if (o.type === 'ai-title' && o.aiTitle && !this.title) this.title = o.aiTitle;
    if (o.type !== 'assistant' && o.type !== 'user') return;
    const t = Date.parse(o.timestamp) || this.last;
    this.last = Math.max(this.last, t);
    if (o.cwd) this.cwd = o.cwd;
    const content = o.message?.content;
    if (o.type === 'assistant') {
      if (o.message.model && !o.message.model.startsWith('<')) this.model = o.message.model;
      this.ended = o.message.stop_reason === 'end_turn' || o.message.stop_reason === 'stop_sequence';
      for (const b of Array.isArray(content) ? content : []) {
        if (b.type === 'tool_use') {
          const step = { key: b.id, t, ...describe(b.name, b.input) };
          this.pending.set(b.id, step);
          if (/(update_plan|TodoWrite)$/.test(b.name)) this.planned(b.input || {}, b.id);
          this.log(step);
        } else if (b.type === 'text' && b.text.trim()) { this.said = b.text; this.phase = 'write'; this.log({ key: `${o.uuid}s`, t, ...sayStep(b.text) }); }
        else if (b.type === 'thinking') this.phase = 'think';
      }
      return;
    }
    this.ended = false;
    this.phase = 'think';
    let results = 0;
    for (const b of Array.isArray(content) ? content : []) {
      if (b.type !== 'tool_result') continue;
      results++;
      const step = this.pending.get(b.tool_use_id);
      if (step && b.is_error) step.failed = true;
      this.pending.delete(b.tool_use_id);
    }
    if (results || o.isMeta) return;
    const ask = this.promptText(o);
    this.pending.clear(); // a new message means nothing older is still running
    if (ask.startsWith('[Request interrupted')) this.ended = true;
    else if (ask && !o.isCompactSummary) this.prompt = ask;
  }

  // The step list arrives whole, and is then ticked off by number or one step at a time.
  planned({ items, todos, advance, done, start }, id) {
    if (id === this.ticked) return; this.ticked = id; // the same call is often written down twice
    const list = items || todos;
    if (Array.isArray(list)) return void (this.plan = list.map(x => x?.status));
    const p = this.plan; if (!p) return;
    const now = p.indexOf('in_progress');
    if (advance) { if (now >= 0) p[now] = 'completed'; const next = p.indexOf('pending'); if (next >= 0) p[next] = 'in_progress'; }
    for (const n of Array.isArray(done) ? done : []) if (p[n - 1]) p[n - 1] = 'completed';
    if (p[start - 1]) p[start - 1] = 'in_progress';
  }
  // In a long session the list can be far above the part that was read. Looked for once.
  async findPlan(size) {
    const buf = await readRange(this.file, Math.max(0, size - PLAN_TAIL), size); this.ticked = '';
    for (const word of ['update_plan"', 'TodoWrite"']) for (let at = -1; (at = buf.indexOf(word, at + 1)) !== -1;) {
      const end = buf.indexOf(10, at), to = end < 0 ? buf.length : end; let o;
      try { o = JSON.parse(buf.toString('utf8', buf.lastIndexOf(10, at) + 1, to)); } catch {}
      if (o?.type === 'assistant' && Array.isArray(o.message?.content)) for (const b of o.message.content) if (b.type === 'tool_use' && /(update_plan|TodoWrite)$/.test(b.name)) this.planned(b.input || {}, b.id);
      at = to;
    }
  }
  // [steps done, steps in all]. The last step is never ticked off: it counts as done once the turn has ended.
  progress(idle) {
    const p = this.plan; if (!p?.length) return null;
    const done = p.filter(x => x === 'completed').length;
    if (idle && this.ended && done === p.length - 1 && p.at(-1) === 'in_progress') return [p.length, p.length];
    return idle && !done ? null : [done, p.length]; // finished without ever ticking anything off: the list says nothing
  }

  log(step) { this.steps.push(step); if (this.steps.length > 80) this.steps.shift(); }

  now() {
    const running = [...this.pending.values()].pop();
    if (running) return { act: running.act, text: running.text, since: running.t };
    if (this.phase === 'write') return { act: 'write', text: 'Working out its next step', since: this.last };
    return { ...thinking(this.steps.findLast(s => s.act !== 'say')), since: this.last };
  }
}

const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const ls = dir => readdir(dir, { withFileTypes: true }).catch(() => []);

export function claudeSource(root) {
  const agents = new Map(); // id -> { log, parent, metaFile, meta, size, mtime }
  let scanned = 0;

  async function scan() {
    const found = [];
    await Promise.all((await ls(path.join(root, 'projects'))).filter(d => d.isDirectory()).map(async proj => {
      const dir = path.join(root, 'projects', proj.name);
      await Promise.all((await ls(dir)).map(async e => {
        if (e.isFile() && e.name.endsWith('.jsonl')) found.push([`claude:${e.name.slice(0, -6)}`, path.join(dir, e.name), null]);
        if (!e.isDirectory()) return;
        const sub = path.join(dir, e.name, 'subagents');
        const folders = [sub, ...(await ls(path.join(sub, 'workflows'))).filter(w => w.isDirectory()).map(w => path.join(sub, 'workflows', w.name))];
        for (const f of folders) for (const s of await ls(f))
          if (s.name.startsWith('agent-') && s.name.endsWith('.jsonl'))
            found.push([`claude:${e.name}/${s.name.slice(6, -6)}`, path.join(f, s.name), `claude:${e.name}`]);
      }));
    }));
    const ids = new Set(found.map(f => f[0]));
    for (const id of agents.keys()) if (!ids.has(id)) agents.delete(id);
    for (const [id, file, parent] of found) if (!agents.has(id)) agents.set(id, { log: new Transcript(file), parent, meta: null, mtime: 0 });
  }

  async function live() {
    const map = new Map();
    await Promise.all((await ls(path.join(root, 'sessions'))).filter(f => f.name.endsWith('.json')).map(async f => {
      try {
        const s = JSON.parse(await readFile(path.join(root, 'sessions', f.name), 'utf8'));
        if (alive(s.pid)) map.set(`claude:${s.sessionId}`, s);
      } catch {} // caught mid-write; the next pass reads it
    }));
    return map;
  }

  async function refresh(id, a) {
    const s = await stat(a.log.file).catch(() => null);
    if (!s) return;
    a.mtime = s.mtimeMs;
    await a.log.update(s.size);
    if (a.parent && !a.meta?.finished) {
      try { a.meta = JSON.parse(await readFile(a.log.file.replace(/\.jsonl$/, '.meta.json'), 'utf8')); } catch { a.meta ??= {}; }
    }
  }

  return {
    tool: 'claude',
    async list() {
      const full = Date.now() - scanned > RESCAN;
      if (full) { await scan(); scanned = Date.now(); }
      const running = await live();
      // Between full scans, only look at files that could be changing.
      const due = [...agents].filter(([id, a]) => full || running.get(a.parent || id)?.status !== undefined && Date.now() - a.mtime < SUB_STALE);
      for (let i = 0; i < due.length; i += 16) await Promise.all(due.slice(i, i + 16).map(([id, a]) => refresh(id, a)));

      const out = [];
      for (const [id, a] of agents) {
        const { log } = a, proc = running.get(a.parent || id);
        if (!log.last) continue; // opened but never used
        let state = 'idle', now = null;
        if (a.parent) {
          if (proc && !a.meta?.finished && !(log.ended && !log.pending.size) && Date.now() - a.mtime < SUB_STALE) { state = 'work'; now = log.now(); }
        } else if (proc?.status === 'waiting') {
          state = 'wait'; now = { act: 'wait', text: proc.waitingFor ? `Needs you: ${clip(proc.waitingFor, 60)}` : 'Needs your OK' };
        } else if (proc?.status === 'busy') { state = 'work'; now = log.now(); }
        if (now?.act === 'wait') state = 'wait';
        const nested = a.meta?.parentAgentId && `${a.parent}/${a.meta.parentAgentId}`;
        out.push({
          id, tool: 'claude', parent: nested && agents.has(nested) ? nested : a.parent,
          title: a.parent ? clip(a.meta?.description || log.first || 'Helper')
            : betterTitle([proc?.nameSource === 'user' && proc.name, log.title, proc?.name].find(n => n && n !== 'New session'), log.first, projectName(log.cwd)),
          project: projectName(log.home || log.cwd), model: log.model,
          plan: log.progress(state === 'idle'),
          state, act: now?.act || null, text: now?.text || '', after: now?.after || '', since: now?.since || 0,
          started: state === 'idle' ? 0 : a.parent ? log.created : proc?.promptedAt || log.created, failed: false,
          created: log.created || log.last,
          updated: state === 'idle' ? log.last : Math.floor(log.last / 60e3) * 60e3,
        });
      }
      return out;
    },
    async events(since) {
      const out = [];
      for (const [id, a] of agents) if (a.log.last > since) for (const s of a.log.steps) if (s.t > since) out.push({ id, ...s });
      return out;
    },
    async detail(id) {
      const a = agents.get(id);
      if (!a) return null;
      return { steps: a.log.steps.slice(-16).reverse(), said: clip(a.log.said, 500), asked: a.parent ? brief(a.log.first || a.log.prompt) : clip(a.log.prompt || a.log.first, 700) };
    },
  };
}
