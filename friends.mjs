// Friends mode: share a thin summary of your agents with a room, and get your friends' summaries back. Off until you turn it on.
// What leaves this computer: your chosen name, project names, and for each agent which app it is, who it helps, and a one-word activity.
// Never titles, messages, prompts, file names, commands or code. Nothing that comes back can control anything here.
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const TOOLS = ['claude', 'opencode'];
const DOING = { think: 'Thinking', read: 'Reading', search: 'Searching', edit: 'Editing', run: 'Running something', web: 'On the web', write: 'Writing a reply', delegate: 'Waiting on helpers', wait: 'Waiting for an answer' };
const DAY = 864e5, MOST = 150;
const word = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

// Exactly what gets sent, and nothing else.
export function summary(agents, key) {
  const hide = id => createHash('sha256').update(key + id).digest('hex').slice(0, 16), nth = new Map(), count = new Map();
  for (const a of [...agents].sort((x, y) => x.created - y.created)) { const n = (count.get(a.parent) || 0) + 1; count.set(a.parent, n); nth.set(a.id, n); }
  const list = agents.filter(a => a.state !== 'idle' || Date.now() - a.updated < DAY).sort((a, b) => (b.state !== 'idle') - (a.state !== 'idle') || b.updated - a.updated).slice(0, MOST);
  const sent = new Set(list.map(a => a.id));
  return list.map(a => ({ id: hide(a.id), parent: sent.has(a.parent) ? hide(a.parent) : '', tool: a.tool, project: word(a.project, 40), n: nth.get(a.id), up: a.state !== 'idle', act: a.state === 'idle' ? '' : a.state === 'wait' ? 'wait' : DOING[a.act] ? a.act : 'think', at: Math.floor(a.updated / 60e3) * 60e3, born: Math.floor(a.created / 60e3) * 60e3 }));
}
// A friend's data is not trusted: only known fields in known shapes get through.
export function unpack(person) {
  const name = word(person?.name, 24) || 'A friend', pid = String(person?.id).replace(/[^a-f0-9]/g, '').slice(0, 16), id = v => /^[a-f0-9]{16}$/.test(v) ? `friend:${pid}:${v}` : null, now = Date.now(), time = v => Number.isFinite(v) ? Math.min(now, Math.max(0, v)) : now;
  return (Array.isArray(person?.agents) ? person.agents : []).slice(0, MOST).filter(a => a && id(a.id) && TOOLS.includes(a.tool)).map(a => {
    const parent = a.parent ? id(a.parent) : null, up = a.up === true, act = Object.hasOwn(DOING, a.act) ? a.act : 'think', n = Number.isInteger(a.n) && a.n > 0 && a.n < 1e4 ? a.n : 1;
    return { id: id(a.id), friend: name, tool: a.tool, parent, title: parent ? `Helper ${n}` : `${name}'s session`, project: `${name}: ${word(a.project, 40) || 'No folder'}`, model: '', state: up ? 'work' : 'idle', act: up ? (act === 'wait' ? 'think' : act) : null, text: up ? (act === 'wait' ? `Waiting for ${name}` : DOING[act]) : '', after: '', since: 0, started: 0, failed: false, created: time(a.born), updated: time(a.at) };
  });
}

export function friends(file) {
  let me = {}; try { me = JSON.parse(readFileSync(file, 'utf8')); } catch {}
  me.key ||= randomBytes(24).toString('hex');
  let people = [], error = '', last = 0, busy = false;
  const save = () => writeFileSync(file, JSON.stringify(me, null, 1));
  const post = async body => {
    const r = await fetch(me.relay + '/share', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(6000), redirect: 'error' });
    if (!r.ok) throw new Error(r.status === 429 ? 'The room is full or too busy.' : `The relay said no (${r.status}).`);
    const text = await r.text(); if (text.length > 1e6) throw new Error('The relay sent too much.');
    return JSON.parse(text);
  };
  return {
    // Runs with the board's own loop, but only talks to the relay every 4 seconds.
    async sync(agents) {
      if (!me.on || busy || Date.now() - last < 4000) return;
      busy = true; last = Date.now(); const room = me.room;
      try { const got = await post({ room, key: me.key, name: me.name, agents: summary(agents, me.key) }); if (me.on && me.room === room) { people = (Array.isArray(got.people) ? got.people : []).slice(0, 12); error = ''; } }
      catch (e) { error = /^The /.test(e.message) ? e.message : "Can't reach the relay. Trying again."; people = []; }
      busy = false;
    },
    agents: () => me.on ? people.flatMap(unpack) : [],
    state: () => ({ on: !!me.on, name: me.name || '', relay: me.relay || '', invite: me.on ? `${me.relay}#${me.room}` : '', error: me.on ? error : '', people: me.on ? people.map(p => ({ name: word(p?.name, 24) || 'A friend', working: unpack(p).filter(a => a.state !== 'idle').length })) : [] }),
    async set({ on, name, link }) {
      if (!on) { const was = me.on; me.on = false; people = []; save(); if (was) post({ room: me.room, key: me.key, leave: true }).catch(() => {}); return { note: 'Sharing is off' }; }
      name = word(name, 24); if (!name) throw new Error('Pick a name your friends will see.');
      let u; try { u = new URL(String(link).trim()); } catch { throw new Error('Paste an invite link, or the address of a relay.'); }
      const here = ['localhost', '127.0.0.1'].includes(u.hostname);
      if (u.protocol !== 'https:' && !(here && u.protocol === 'http:')) throw new Error('The link has to start with https.');
      const room = u.hash.slice(1); if (room && !/^[a-z0-9]{20,40}$/.test(room)) throw new Error('That invite link looks cut off.');
      Object.assign(me, { on: true, name, relay: u.origin + u.pathname.replace(/\/+$/, ''), room: room || randomBytes(16).toString('hex') });
      last = 0; people = []; error = ''; save(); return { note: 'Sharing is on' };
    },
  };
}
