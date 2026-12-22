// Shoal relay: a tiny meeting point for friends mode. It holds each person's latest summary in memory for 45 seconds and
// hands it to everyone else with the same room code. It stores nothing on disk and cannot reach anyone's computer.
// Run it anywhere with Node: PORT=8080 node relay.mjs   Put it behind https if it is on the internet.
import http from 'node:http';
import { createHash } from 'node:crypto';

const KEEP = 45e3, PEOPLE = 12, ROOMS = 500, SIZE = 80e3, rooms = new Map();
const hash = s => createHash('sha256').update(s).digest('hex');
const sweep = () => { for (const [r, m] of rooms) { for (const [k, p] of m) if (Date.now() - p.at > KEEP) m.delete(k); if (!m.size) rooms.delete(r); } };
setInterval(sweep, 10e3).unref();

const server = http.createServer((req, res) => {
  const end = (code, body = {}) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };
  if (req.method !== 'POST' || !req.url.endsWith('/share')) return end(req.method === 'GET' ? 200 : 404, { relay: 'shoal' });
  let s = ''; req.setEncoding('utf8');
  req.on('data', d => { s += d; if (s.length > SIZE) { end(413); req.destroy(); } });
  req.on('end', () => {
    let q; try { q = JSON.parse(s); } catch { return end(400); }
    if (!q || typeof q.room !== 'string' || !/^[a-z0-9]{20,40}$/.test(q.room) || typeof q.key !== 'string' || q.key.length < 32 || q.key.length > 80) return end(400);
    // Rooms and people are filed under a hash, so neither the code nor anyone's key is ever sent back out.
    const r = hash(q.room), me = hash(q.key).slice(0, 16); let m = rooms.get(r);
    if (q.leave) { m?.delete(me); return end(200, { people: [] }); }
    if (typeof q.name !== 'string' || !Array.isArray(q.agents) || q.agents.length > 150) return end(400);
    sweep(); m = rooms.get(r);
    if (!m) { if (rooms.size >= ROOMS) return end(429); rooms.set(r, m = new Map()); }
    const was = m.get(me); if (!was && m.size >= PEOPLE || was && Date.now() - was.at < 1000) return end(429);
    m.set(me, { at: Date.now(), name: q.name.slice(0, 24), agents: q.agents });
    end(200, { people: [...m].filter(([k]) => k !== me).map(([id, p]) => ({ id, name: p.name, agents: p.agents })) });
  });
  req.on('error', () => {});
});
// Only this computer, unless you say otherwise with HOST=0.0.0.0
server.listen(Number(process.env.PORT) || 4791, process.env.HOST || '127.0.0.1', () => console.log(`Shoal relay on port ${server.address().port}`));
