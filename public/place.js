// Decides where everyone goes, and remembers it. Once an agent has a place it keeps it: newcomers take free
// space, a finished one leaves its seat empty, and nothing is laid out again just because something was clicked.
import { TAU } from './gl.js';

const awake = a => a.state !== 'idle';
const biggest = (a, b) => b.w * b.h - a.w * a.h;

export function planner(textWidth) {
  let homes = new Map(), clusters = new Map(), seats = new Map(), kept = null;

  // Everyone round a parent holds an angle (0..1), and a newcomer slips into the widest gap.
  const gaps = ring => { const u = [...ring.values()].sort((a, b) => a - b); return u.map((v, i) => [v, (i + 1 < u.length ? u[i + 1] : u[0] + 1) - v]); };
  function join(ring, ids) {
    const has = new Set(ids); for (const id of ring.keys()) if (!has.has(id)) ring.delete(id);
    const fresh = ids.filter(id => !ring.has(id));
    if (!ring.size) fresh.forEach((id, i) => ring.set(id, i / fresh.length));
    else for (const id of fresh) { const [at, gap] = gaps(ring).reduce((m, g) => g[1] > m[1] + 1e-9 ? g : m); ring.set(id, (at + gap / 2) % 1); }
  }
  function seat(f) {
    let s = seats.get(f.root.id); if (!s) seats.set(f.root.id, s = { up: new Map(), down: new Map(), lane: new Map(), most: 0, rows: [] });
    const up = f.kids.filter(awake).map(a => a.id), down = f.kids.filter(a => !awake(a)).map(a => a.id);
    join(s.up, up); join(s.down, down); s.most = Math.max(s.most, down.length);
    // How many the ring must have room for. If the gaps got too uneven, space everyone out again in the same order.
    const crowd = () => up.length ? Math.max(up.length, 0.8 / Math.min(...gaps(s.up).map(g => g[1]))) : 0;
    if (crowd() > Math.max(6.5, up.length * 1.5)) { const o = [...s.up].sort((a, b) => a[1] - b[1]), from = o[0][1]; o.forEach(([id], i) => s.up.set(id, (from + i / o.length) % 1)); }
    s.crowd = crowd();
    // Big groups spread over three rings instead of one huge one. Each helper keeps its ring, always a different one from its neighbours.
    for (const id of s.lane.keys()) if (!s.up.has(id)) s.lane.delete(id);
    const row = [...s.up].sort((a, b) => a[1] - b[1]).map(([id]) => id);
    row.forEach((id, i) => { if (!s.lane.has(id)) { const near = [row.at(i - 1), row[(i + 1) % row.length]].map(x => s.lane.get(x)); s.lane.set(id, [0, 1, 2].find(l => !near.includes(l))); } });
    s.rings = up.length > (s.rings ? 7 : 9);
    // The narrow layout stacks them in numbered rows instead.
    s.rows = up.length ? s.rows.map(id => up.includes(id) ? id : null) : [];
    for (const id of up) if (!s.rows.includes(id)) { const i = s.rows.indexOf(null); if (i < 0) s.rows.push(id); else s.rows[i] = id; }
    return s;
  }

  // Fits each resting session (with its finished helpers around it) into a tight cluster. Worked out at size 1.
  function cluster(name, fams) {
    const old = clusters.get(name) || new Map(), placed = [], free = p => placed.every(q => Math.hypot(q.x - p.x, q.y - p.y) > q.r + p.r);
    const size = f => { const n = f.kids.length, orbit = n ? Math.max(30, n * 4.2) : 0; return { f, orbit, r: n ? orbit + 15 : 25 }; }, rest = [];
    for (const f of fams) { const o = old.get(f.root.id), p = o && { ...size(f), x: o[0], y: o[1] }; if (p && free(p)) placed.push(p); else rest.push(f); }
    for (const f of rest.sort((a, b) => b.kids.length - a.kids.length)) {
      const p = size(f); let spot = null;
      for (let d = 0; !spot; d += 7) for (let j = 0; j < 14; j++) {
        const a = j / 14 * TAU + d, q = { ...p, x: Math.cos(a) * d * 1.45, y: Math.sin(a) * d * 0.85 };
        if (free(q)) { spot = q; break; }
        if (!d) break;
      }
      placed.push(spot);
    }
    clusters.set(name, new Map(placed.map(p => [p.f.root.id, [p.x, p.y]])));
    return { name, placed, x0: Math.min(...placed.map(p => p.x - p.r)), x1: Math.max(...placed.map(p => p.x + p.r)), y0: Math.min(...placed.map(p => p.y - p.r)), y1: Math.max(...placed.map(p => p.y + p.r)), label: textWidth(name) + 84 };
  }
  const restBlock = (c, k) => ({ key: 'rest:' + c.name, name: c.name, ox: -(c.x0 + c.x1) / 2 * k, oy: -(c.y0 + c.y1) / 2 * k + 12, w: Math.max((c.x1 - c.x0) * k, c.label) + 12, h: (c.y1 - c.y0) * k + 34, placed: c.placed.map(p => ({ f: p.f, x: p.x * k, y: p.y * k, orbit: p.orbit * k })) });

  function liveBlock({ f, s }, k, usable, tall) {
    // Text does not shrink with the ships and castles, so tags and names get fixed room on top of the scaled part.
    const n = s.rings ? s.crowd / 2.6 : s.crowd, rows = s.rows.length, key = 'live:' + f.root.id, ox = 0, oy = 0;
    const wide = s.rings ? 1.5 : 1, fit = (v, most) => Math.min(v, Math.max(60, most)); // never larger than the window
    const a = n ? fit(Math.max((120 * k + 142) * wide, n * (24 * k + 20)), (usable - (usable < 640 ? 80 : 190)) / 2) : 0, b = s.up.size > 2 ? fit(Math.max((110 * k + 66) * wide, n * (13 * k + 12)), (tall - 110 * k - 98) / 2) : 0;
    if (usable < 640 && f.kids.length && !s.rings) {
      // Narrow window: the parent on the left, its working helpers stacked on the right.
      const half = usable / 2 - 8, each = 74 + 22 * k, A = s.most ? half * 0.46 : 0;
      return { key, ox, oy, f, s, side: half * 0.5, spot: id => [half * 0.5, (s.rows.indexOf(id) - (rows - 1) / 2) * each], A, B: A * 0.8, w: half * 2, h: Math.max(100 * k + 100, rows * each + 26, A * 1.6 + 40) };
    }
    let A = 0, B = 0;
    if (s.most) {
      A = Math.max(a + 70 * k, 125 * k + 30); B = Math.max(b + 62 * k, 112 * k + 40);
      const rim = Math.max(1, s.most * 25 * k / (TAU * Math.sqrt((A * A + B * B) / 2)));
      A = fit(A * rim, (usable - 40 * k - 18) / 2); B = fit(B * rim, (tall - 40 * k - 32) / 2);
    }
    return { key, ox, oy, f, s, side: 0, spot: id => { const u = s.up.get(id) * TAU, r = s.rings ? [1, 0.75, 0.5][s.lane.get(id)] : 1; return [Math.cos(u) * a * r, Math.sin(u) * b * r]; }, A, B, w: Math.min(usable - 16, Math.max(220, 190 * k, n ? a * 2 + 172 : 0, A * 2 + 40 * k)), h: Math.max(196 * k + 96, b ? b * 2 + 110 * k + 96 : 0, B * 2 + 40 * k + 30) };
  }

  // stay: every block with a home goes back to it, or as near as it can (hold: at most this far). only: give up rather than go below this size.
  function pack(live, rest, { usable, H, top, keep }, { from = 1.25, small: from2, only = 0, stay = false, hold = 0, missing, crammed } = {}) {
    const floor = H - 12, mx = usable / 2, my = (top + floor) / 2, home = b => stay && homes.get(b.key);
    const put = (b, placed, tx, ty, step, force) => {
      const xs = Math.max(1, usable - 16 - b.w), ys = floor - top - b.h, h = home(b);
      if (!force && (usable - 16 < b.w || ys < 0)) return false;
      const over = (cx, cy) => { let hit = 0; for (const p of placed) hit += Math.max(0, (p.w + b.w) / 2 - Math.abs(p.x - cx)) * Math.max(0, (p.h + b.h) / 2 - Math.abs(p.y - cy)); return hit; };
      const done = (x, y) => { b.x = x; b.y = y; placed.push(b); return true; };
      if (h) {
        tx = Math.max(8 + b.w / 2, Math.min(8 + b.w / 2 + xs, h[0] - b.ox)); ty = Math.max(top + b.h / 2, Math.min(top + b.h / 2 + Math.max(0, ys), h[1] - b.oy));
        if (force || over(tx, ty) < 1) return done(tx, ty);
      }
      let best = null, score = 1e9;
      for (let y = 0; y <= Math.max(0, ys); y += step) for (let x = 0; x <= xs; x += step) {
        const cx = 8 + b.w / 2 + x, cy = top + b.h / 2 + y, s = Math.hypot((cx - tx) / usable, (cy - ty) / H);
        if (s >= score) continue;
        const hit = over(cx, cy);
        if (force ? s + hit < score : !hit) { score = force ? s + hit : s; best = [cx, cy]; }
      }
      return !!best && !(h && hold && !force && Math.hypot(best[0] - tx, best[1] - ty) > hold) && done(...best);
    };
    const order = (a, b) => !!home(b) - !!home(a) || biggest(a, b);
    // The middle looks best; packing towards an edge fits more.
    const aims = stay ? [[mx, my]] : [[mx, my - 30], [mx, top], [usable, top], [0, top]];
    const least = live.some(l => l.s.rings) ? 0.36 : 0.24;
    for (let k = from; k >= only; k *= 0.94) {
      const last = k < least, lb = live.map(l => liveBlock(l, k, usable, floor - top)).sort(order);
      let placed, forced = false;
      if (!aims.some(([x, y]) => { placed = [...keep]; return lb.every(b => put(b, placed, x, y, 14)); })) {
        // Working sessions are always shown, even if they touch.
        if (!last) continue;
        if (hold && !crammed) return null;
        forced = true; placed = [...keep]; for (const b of lb) put(b, placed, mx, my, 14, true);
      }
      // Resting ones make do with what is left, so the working ones stay big.
      for (let small = Math.min(from2 ?? 0.95, k); ; small *= 0.88) {
        const tight = small < (last ? 0.24 : Math.max(0.24, k * 0.5)), full = [...placed];
        const rb = rest.map(c => restBlock(c, small)).sort(order), out = rb.filter(b => !put(b, full, mx, my, 18));
        if (out.every(b => missing?.has(b.key)) || (tight && last && !hold)) return { k, small, lb, rb: rb.filter(b => !out.includes(b)), missing: new Set(out.map(b => b.key)), forced };
        if (tight) break;
      }
      if (last) break;
    }
    return null;
  }

  // live: working sessions, rest: [project, sessions]. anew: the visible set was changed on purpose. grow: nobody is looking, so things may spread out.
  return function plan(live, rest, area, { anew = false, grow = false } = {}) {
    const dims = [area.usable, area.H];
    if (kept && (dims[0] !== kept.dims[0] || dims[1] !== kept.dims[1])) { for (const h of homes.values()) { h[0] *= dims[0] / kept.dims[0]; h[1] *= dims[1] / kept.dims[1]; } anew = true; }
    if (anew) { for (const s of seats.values()) { s.down.clear(); s.most = 0; } clusters = new Map(); }
    const L = live.map(f => ({ f, s: seat(f) })), R = rest.map(([name, fams]) => cluster(name, fams));
    if (kept) {
      // A session that just woke or finished starts from where it was a moment ago.
      for (const { f } of L) if (!homes.has('live:' + f.root.id) && kept.at.has(f.root.id)) homes.set('live:' + f.root.id, [...kept.at.get(f.root.id)]);
      for (const c of R) if (!homes.has('rest:' + c.name)) { const p = c.placed.map(p => kept.at.get(p.f.root.id)).find(Boolean); if (p) homes.set('rest:' + c.name, [...p]); }
    }
    // Rather a little smaller than somewhere else.
    const same = kept && !anew && { from: kept.k, small: kept.small, stay: true, missing: kept.missing, crammed: kept.forced };
    let res = same && (pack(L, R, area, { ...same, only: kept.k * 0.72, hold: 45 }) || pack(L, R, area, { ...same, only: kept.k * 0.999 }));
    if (!res || grow) {
      const best = pack(L, R, area);
      if (!res || best.k > res.k * 1.3 || best.small > res.small * 1.5) res = kept && pack(L, R, area, { from: best.k, only: best.k * 0.72, stay: true }) || (res && res.k > best.k * 0.72 ? res : best);
    }
    const at = new Map();
    for (const b of res.lb) { homes.set(b.key, [b.x, b.y]); at.set(b.f.root.id, [b.x, b.y]); }
    for (const b of res.rb) { homes.set(b.key, [b.x + b.ox, b.y + b.oy]); for (const p of b.placed) at.set(p.f.root.id, [b.x + p.x + b.ox, b.y + p.y + b.oy]); }
    kept = { dims, k: res.k, small: res.small, missing: res.missing, forced: res.forced, at };
    return res;
  };
}
