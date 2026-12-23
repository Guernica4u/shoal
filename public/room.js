// Friends mode, the part shared by Shoal, the watch page and the relay: what a summary may contain, and how to join a room.
export const RELAY = 'https://shoal-relay.guernica4u.workers.dev'; // the relay everyone uses unless they give another one
export const PAGE = 'https://guernica4u.github.io/shoal/'; // where invite links open
export const KEEP = 45e3, MOST = 150, CODE = /^[a-z0-9]{20,40}$/;
export const DOING = { think: 'Thinking', read: 'Reading', search: 'Searching', edit: 'Editing', run: 'Running something', web: 'On the web', write: 'Writing a reply', delegate: 'Waiting on helpers', wait: 'Waiting for an answer' };
const TOOLS = ['claude', 'opencode'], ID = /^[a-f0-9]{16}$/;
export const word = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

// Nobody's data is trusted: only known fields in known shapes get through, on the relay and again on arrival.
export function clean(p) {
  const time = v => Number.isFinite(v) ? Math.min(Date.now(), Math.max(0, v)) : Date.now();
  return { name: word(p?.name, 24) || 'A friend', agents: (Array.isArray(p?.agents) ? p.agents : []).slice(0, MOST).filter(a => a && ID.test(a.id) && TOOLS.includes(a.tool)).map(a => ({
    id: a.id, parent: ID.test(a.parent) ? a.parent : '', tool: a.tool, project: word(a.project, 40), n: Number.isInteger(a.n) && a.n > 0 && a.n < 1e4 ? a.n : 1,
    up: a.up === true, act: a.up === true ? Object.hasOwn(DOING, a.act) ? a.act : 'think' : '', at: time(a.at), born: time(a.born) })) };
}
// Turns one person's summary into agents the board can draw.
export const unpack = ({ id: pid, name, agents }) => agents.map(a => {
  const id = v => `friend:${pid}:${v}`, act = a.act === 'wait' ? 'think' : a.act;
  return { id: id(a.id), friend: name, tool: a.tool, parent: a.parent ? id(a.parent) : null, title: a.parent ? `Helper ${a.n}` : `${name}'s session`, project: `${name}: ${a.project || 'No folder'}`, model: '', state: a.up ? 'work' : 'idle', act: a.up ? act : null, text: a.up ? a.act === 'wait' ? `Waiting for ${name}` : DOING[act] : '', after: '', since: 0, started: 0, failed: false, created: a.born, updated: a.at };
});

// An invite is <page>#<room code>, with ",<relay address>" after it when it is not the usual relay.
export function relayUrl(text) {
  let u; try { u = new URL(String(text).trim()); } catch { return null; }
  const here = ['localhost', '127.0.0.1'].includes(u.hostname);
  return u.protocol === 'https:' || here && u.protocol === 'http:' ? u.origin + u.pathname.replace(/\/+$/, '') : null;
}
export function readInvite(hash, usual = RELAY) {
  const at = hash.indexOf(','), room = at < 0 ? hash : hash.slice(0, at), relay = at < 0 ? usual : relayUrl(hash.slice(at + 1));
  return CODE.test(room) && relay ? { room, relay } : null;
}

// Stays in a room until told to leave, reconnecting by itself. role: 'share' or 'watch'.
export function join({ relay, room, role, key, change = () => {} }) {
  const people = new Map(); let ws, state = 'joining', watching = 0, tries = 0, left = false, heard = 0, asked = 0, sent = 0, last = '', again;
  const say = s => { state = s; change(); };
  function open() {
    const mine = ws = new WebSocket(relay.replace(/^http/, 'ws'), ['shoal', role, room]); heard = Date.now(); last = '';
    ws.onmessage = e => {
      if (mine !== ws || typeof e.data !== 'string' || e.data.length > 2e6) return; heard = Date.now(); if (e.data === 'pong') return;
      let m; try { m = JSON.parse(e.data); } catch { return; }
      const put = p => { if (ID.test(p?.id) && (people.has(p.id) || people.size < 12)) people.set(p.id, { id: p.id, ...clean(p), seen: Date.now() }); };
      if (Array.isArray(m.people)) { people.clear(); m.people.slice(0, 12).forEach(put); tries = 0; state = 'in'; }
      if (m.put) put(m.put); if (m.gone) people.delete(m.gone); if (m.on && people.has(m.on)) people.get(m.on).seen = Date.now();
      if (Number.isInteger(m.watching)) watching = m.watching; if (m.again) last = '';
      if (!m.on && !m.again) change();
    };
    ws.onerror = () => {};
    ws.onclose = e => { if (mine === ws) lost(e.code); };
  }
  function lost(code) {
    ws = null; if (left) return; clearTimeout(again);
    // 4001: the room is full. 4002: the same person joined from somewhere else.
    say(code === 4001 ? 'full' : code === 4002 ? 'moved' : 'down');
    again = setTimeout(open, code === 4001 || code === 4002 ? 60e3 : Math.min(30e3, 1e3 * 2 ** tries++) * (0.8 + Math.random() * 0.4));
  }
  const beat = setInterval(() => {
    const now = Date.now(); let old = false;
    for (const [id, p] of people) if (now - p.seen > KEEP) { people.delete(id); old = true; }
    if (old) change();
    if (!ws) return;
    if (now - heard > 50e3) { const w = ws; lost(0); return w.close(); }
    if (ws.readyState === 1 && now - asked > 20e3) { asked = now; ws.send('ping'); }
  }, 5e3);
  open();
  return {
    people: () => [...people.values()], get state() { return state; }, get watching() { return watching; },
    // Sends a summary when it changed, or a tiny "still here" when it did not.
    post(person) {
      const now = Date.now(); if (state !== 'in' || ws?.readyState !== 1 || now - sent < 3e3) return;
      const next = JSON.stringify({ key, ...person });
      if (next !== last) { last = next; sent = now; ws.send(next); } else if (now - sent > 8e3) { sent = now; ws.send('{}'); }
    },
    leave() { left = true; clearTimeout(again); clearInterval(beat); people.clear(); ws?.close(1000); },
  };
}
