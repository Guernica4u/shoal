// Shoal relay, for Cloudflare Workers: a meeting point for friends mode. Each room is one Durable Object that holds everyone's
// latest thin summary in memory, passes it to the others, and forgets it after 45 seconds of silence. Summaries are never stored,
// and it cannot reach anyone's computer. One open connection per person keeps it inside the free plan.
import { DurableObject } from 'cloudflare:workers';
import { CODE, KEEP, clean } from '../public/room.js';

const MOST = { share: 12, watch: 30 }, SIZE = 80e3;
const hash = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');

export default {
  async fetch(req, env) {
    if (req.headers.get('upgrade') !== 'websocket') return new Response('Shoal relay\n');
    // The room code travels in a header, not the address, so it does not end up in request logs.
    const [app, role, room] = (req.headers.get('sec-websocket-protocol') || '').split(',').map(s => s.trim());
    if (app !== 'shoal' || !Object.hasOwn(MOST, role) || !CODE.test(room)) return new Response('Bad request\n', { status: 400 });
    if (!(await env.JOINS.limit({ key: req.headers.get('cf-connecting-ip') || 'local' })).success) return new Response('Too many tries\n', { status: 429 });
    return env.ROOMS.get(env.ROOMS.idFromName(await hash(room))).fetch(req);
  },
};

export class Room extends DurableObject {
  people = new Map(); pace = new WeakMap();
  constructor(ctx, env) { super(ctx, env); ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); }

  fetch(req) {
    const role = req.headers.get('sec-websocket-protocol').split(',')[1].trim(), [mine, theirs] = Object.values(new WebSocketPair());
    const full = this.ctx.getWebSockets(role).length >= MOST[role];
    if (full) { theirs.accept(); theirs.close(4001, 'full'); }
    else {
      this.ctx.acceptWebSocket(theirs, [role]); theirs.serializeAttachment({ role });
      theirs.send(JSON.stringify({ people: [...this.people].map(([id, p]) => ({ id, name: p.name, agents: p.agents })) })); this.count();
    }
    return new Response(null, { status: 101, webSocket: mine, headers: { 'sec-websocket-protocol': 'shoal' } });
  }
  tell(m, not) { const s = JSON.stringify(m); for (const ws of this.ctx.getWebSockets()) if (ws !== not) try { ws.send(s); } catch {} }
  count(not) { this.tell({ watching: this.ctx.getWebSockets('watch').filter(w => w !== not).length }, not); }
  drop(id, not) { if (this.people.delete(id)) this.tell({ gone: id }, not); }

  async webSocketMessage(ws, text) {
    const me = ws.deserializeAttachment(), now = Date.now(), p = this.pace.get(ws) || { from: now, n: 0 };
    if (now - p.from > 10e3) { p.from = now; p.n = 0; } p.n++; this.pace.set(ws, p);
    // Watchers have nothing to say, and nobody needs more than a few messages in ten seconds.
    if (me.role !== 'share' || p.n > 12 || typeof text !== 'string' || text.length > SIZE) return ws.close(1008, 'no');
    for (const [id, x] of this.people) if (now - x.at > KEEP) this.drop(id);
    let m; try { m = JSON.parse(text); } catch { return ws.close(1008, 'no'); }
    if (!m?.agents) { // still here, nothing new
      const x = this.people.get(me.id); if (!x) return ws.send('{"again":true}');
      x.at = now; return this.tell({ on: me.id }, ws);
    }
    // Who you are is a hash of a secret only you have, so nobody can post as somebody else.
    if (typeof m.key !== 'string' || m.key.length < 32 || m.key.length > 80) return ws.close(1008, 'no');
    const id = (await hash(m.key)).slice(0, 16); if (me.id && me.id !== id) return ws.close(1008, 'no');
    if (!me.id) {
      ws.serializeAttachment({ role: me.role, id });
      for (const o of this.ctx.getWebSockets('share')) if (o !== ws && o.deserializeAttachment()?.id === id) { o.serializeAttachment({ role: 'share' }); o.close(4002, 'moved'); }
    }
    const person = { ...clean(m), at: now }; this.people.set(id, person);
    this.tell({ put: { id, name: person.name, agents: person.agents } }, ws);
  }
  webSocketClose(ws) { const me = ws.deserializeAttachment(); try { ws.close(); } catch {} if (me?.id) this.drop(me.id, ws); if (me?.role === 'watch') this.count(ws); }
  webSocketError(ws) { this.webSocketClose(ws); }
}
