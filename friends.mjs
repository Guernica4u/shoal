// Friends mode: share a thin summary of your agents with a room, and get your friends' summaries back. Off until you turn it on.
// What leaves this computer: your chosen name, project names, and for each agent which app it is, who it helps, and a one-word activity.
// Never titles, messages, prompts, file names, commands or code. Nothing that comes back can control anything here.
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { CODE, DOING, MOST, PAGE, RELAY, join, readInvite, relayUrl, unpack, word } from './public/room.js';

const DAY = 864e5, HOME = process.env.SHOAL_PAGE || PAGE, USUAL = process.env.SHOAL_RELAY || RELAY;

// Exactly what gets sent, and nothing else.
export function summary(agents, key) {
  const hide = id => createHash('sha256').update(key + id).digest('hex').slice(0, 16), nth = new Map(), count = new Map();
  for (const a of [...agents].sort((x, y) => x.created - y.created)) { const n = (count.get(a.parent) || 0) + 1; count.set(a.parent, n); nth.set(a.id, n); }
  const list = agents.filter(a => a.state !== 'idle' || Date.now() - a.updated < DAY).sort((a, b) => (b.state !== 'idle') - (a.state !== 'idle') || b.updated - a.updated).slice(0, MOST);
  const sent = new Set(list.map(a => a.id));
  return list.map(a => ({ id: hide(a.id), parent: sent.has(a.parent) ? hide(a.parent) : '', tool: a.tool, project: word(a.project, 40), n: nth.get(a.id), up: a.state !== 'idle', act: a.state === 'idle' ? '' : a.state === 'wait' ? 'wait' : DOING[a.act] ? a.act : 'think', at: Math.floor(a.updated / 60e3) * 60e3, born: Math.floor(a.created / 60e3) * 60e3 }));
}
const SAYS = { joining: 'Joining the room.', down: "Can't reach the relay. Trying again.", full: 'The room is full.', moved: 'You are sharing from another copy of Shoal.' };
export function friends(file) {
  let me = {}; try { me = JSON.parse(readFileSync(file, 'utf8')); } catch {}
  me.key ||= randomBytes(24).toString('hex');
  let room = null;
  const save = () => writeFileSync(file, JSON.stringify(me, null, 1));
  const enter = () => { room?.leave(); room = me.on && CODE.test(me.room) && relayUrl(me.relay) ? join({ relay: me.relay, room: me.room, role: 'share', key: me.key }) : null; };
  enter();
  return {
    sync(agents) { if (room?.state === 'in') room.post({ name: me.name, agents: summary(agents, me.key) }); },
    agents: () => room ? room.people().flatMap(unpack) : [],
    state: () => ({ on: !!room, name: me.name || '', ready: !!USUAL, invite: room ? `${HOME}#${me.room}${me.relay === RELAY ? '' : ',' + me.relay}` : '', error: SAYS[room?.state] || '', watching: room?.watching || 0,
      people: room ? room.people().map(p => ({ name: p.name, working: p.agents.filter(a => a.up).length })) : [] }),
    async set({ on, name, link }) {
      if (!on) { me.on = false; enter(); save(); return { note: 'Sharing is off' }; }
      name = word(name, 24); if (!name) throw new Error('Pick a name your friends will see.');
      link = String(link || '').trim(); const at = link.indexOf('#'); let to;
      if (at >= 0) { to = readInvite(link.slice(at + 1), USUAL); if (!to) throw new Error('That invite link looks cut off or wrong. Ask for it again.'); }
      else if (link && link.replace(/\/+$/, '') === HOME.replace(/\/+$/, '')) throw new Error('That link is missing its room code. Ask for it again.');
      else { const relay = link ? relayUrl(link) : USUAL; if (!relay) throw new Error(link ? 'That is not an invite link.' : 'Friends mode has no relay online yet.'); to = { relay, room: randomBytes(16).toString('hex') }; }
      Object.assign(me, { on: true, name, ...to }); save(); enter(); return { note: 'Sharing is on' };
    },
  };
}
