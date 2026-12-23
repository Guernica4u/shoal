// Dials: Minimal with more to read. Every agent is a small ten-minute clock. Each real step leaves a mark on its
// rim where the hand was, the icon in the middle is what it is doing, and a busier wire is a thicker one.
import { TAU, seedOf } from './gl.js';

const COLOR = ['#d95926', '#199e70', '#9085e9'];
const AMBER = '#ffc53d', BACK = '#101216', FACE = '#191c22', LOOP = 600e3, SLOT = 10e3, GAP = 46;

// Drawn in a box from -10 to 10.
const icon = d => new Path2D(d);
const ICONS = {
  read: icon('M-6-8H3L7-4V8H-6ZM-2-2H3M-2 2H3'), search: icon('M4-2A6 6 0 1 1-8-2A6 6 0 1 1 4-2ZM2.500 2.500L8 8'),
  edit: icon('M-7 7L-6 2L4-8L8-4L-2 6ZM1-5L5-1'), run: icon('M-8-6L-2 0L-8 6M1 6H8'),
  web: icon('M8 0A8 8 0 1 1-8 0A8 8 0 1 1 8 0ZM-8 0H8M0-8C5-3 5 3 0 8C-5 3-5-3 0-8'), write: icon('M-8-7H8V4H-1L-5 8V4H-8Z'),
  delegate: icon('M-8 0H-3M-3 0C1 0 0-6 4-6H8M-3 0C1 0 0 6 4 6H8'), think: icon('M-6-.5V.5M0-.5V.5M6-.5V.5'), wait: icon('M0-8V2M0 6.500V7.500'),
};

export class Dials {
  constructor(canvas) {
    this.canvas = canvas; this.g = canvas.getContext('2d', { alpha: false });
    this.cam = { x: 0, y: 0, z: 1 }; this.fish = new Map(); this.marks = new Map(); this.time = 0; this.sparks = []; this.fps = 30;
  }
  resize(W, H, dpr) { this.W = W; this.H = H; this.dpr = dpr; this.canvas.width = W * dpr; this.canvas.height = H * dpr; }
  set(list) {
    const ids = new Set(list.map(s => s.id));
    for (const f of this.fish.values()) f.gone = !ids.has(f.s.id);
    for (const s of list) {
      let f = this.fish.get(s.id);
      if (!f) this.fish.set(s.id, f = { x: s.x, y: s.y, alpha: 0, seed: seedOf(s.id), r: 0, flash: 0 });
      f.s = s; f.to = s.up ? Math.max(s.parent ? 13 : 20, s.length * 0.18) : Math.max(2.5, s.length * 0.075); f.r ||= f.to;
    }
  }
  // Steps with their times, so the marks from before the page was opened are there too.
  log(items, first) {
    if (first) this.marks.clear(); // reconnecting sends the whole ten minutes again
    for (const { id, t } of items) { let m = this.marks.get(id); if (!m) this.marks.set(id, m = new Map()); const k = Math.floor(t / SLOT); m.set(k, (m.get(k) || 0) + 1); }
  }
  ripple() {}
  pulse(id, wait = 0) { if (this.sparks.length < 80) this.sparks.push({ id, u: -wait }); }
  step(dt) {
    this.time += dt;
    const e = 1 - Math.exp(-dt * 5), old = Math.ceil((Date.now() - LOOP) / SLOT) + 1;
    for (const [id, f] of this.fish) {
      f.x += (f.s.x - f.x) * e; f.y += (f.s.y - f.y) * e; f.r += (f.to - f.r) * e; f.flash *= 1 - e * 0.5;
      f.alpha += ((f.gone ? 0 : 1) - f.alpha) * e;
      if (f.gone && f.alpha < 0.02) this.fish.delete(id);
    }
    for (const [id, m] of this.marks) { for (const k of m.keys()) if (k < old) m.delete(k); else break; if (!m.size) this.marks.delete(id); }
    for (const s of this.sparks) { const was = s.u; s.u += dt / 0.9; if (was < 0 && s.u >= 0 || was === 0) { const f = this.fish.get(s.id); if (f) f.flash = 1; } }
    this.sparks = this.sparks.filter(s => s.u < 1 && this.fish.has(s.id));
  }
  recent(id) { let n = 0; for (const c of this.marks.get(id)?.values() || []) n += c; return n; }
  draw() {
    const { g, cam: c, dpr } = this, px = 1 / c.z, all = [...this.fish.values()], T = Date.now();
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = BACK; g.fillRect(0, 0, this.canvas.width, this.canvas.height);
    g.setTransform(c.z * dpr, 0, 0, c.z * dpr, -c.x * c.z * dpr, -c.y * c.z * dpr); g.lineCap = 'butt'; // round ends are far slower to draw
    const seen = f => f.alpha * (f.s.dim ? 0.25 : 1), ink = s => s.wait ? AMBER : COLOR[s.kind];
    const ring = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); };

    // Graph paper, so moving and zooming have something to move against.
    const gap = c.z < 0.7 ? GAP * 2 : GAP, x1 = c.x + this.W * px, y1 = c.y + this.H * px, d = 1.4 * px;
    g.fillStyle = '#272b33'; for (let x = Math.floor(c.x / gap) * gap; x < x1; x += gap) for (let y = Math.floor(c.y / gap) * gap; y < y1; y += gap) g.fillRect(x, y, d, d);

    // A session and its working helpers share a patch of ground. It is their outline, pushed outward with round corners.
    const kids = new Map();
    for (const f of all) { const p = this.fish.get(f.s.parent); if (p && f.s.up) kids.has(p) ? kids.get(p).push(f) : kids.set(p, [f]); }
    for (const [p, list] of kids) {
      if (this.fish.has(p.s.parent)) continue;
      const pts = [p, ...list].sort((a, b) => a.x - b.x || a.y - b.y), side = src => { const h = []; for (const q of src) { while (h.length > 1 && (h.at(-1).x - h.at(-2).x) * (q.y - h.at(-2).y) - (h.at(-1).y - h.at(-2).y) * (q.x - h.at(-2).x) <= 0) h.pop(); h.push(q); } return h.slice(0, -1); };
      const hull = [...side(pts), ...side([...pts].reverse())], fat = p.r + 16, n = hull.length;
      const out = (a, b) => Math.atan2(a.x - b.x, b.y - a.y); // the way out from the edge a to b
      g.beginPath(); hull.forEach((q, k) => { const a = out(hull[(k + n - 1) % n], q); let b = out(q, hull[(k + 1) % n]); while (b < a) b += TAU; g.arc(q.x, q.y, fat, a, b); }); g.closePath();
      g.fillStyle = g.strokeStyle = COLOR[p.s.kind]; g.lineWidth = px; g.globalAlpha = seen(p) * 0.05; g.fill(); g.globalAlpha = seen(p) * 0.17; g.stroke();
    }

    for (const f of all) {
      const p = this.fish.get(f.s.parent); if (!p) continue;
      const near = f.s.hot || p.s.hot, a = Math.min(seen(f), seen(p)); if (!f.s.up && f.s.length < 12 && !near) continue;
      g.strokeStyle = f.s.up ? ink(f.s) : '#fff'; g.globalAlpha = a * (f.s.up ? 0.5 : near ? 0.22 : 0.07);
      g.lineWidth = f.s.up ? 1 + Math.min(2.5, Math.sqrt(this.recent(f.s.id)) * 0.3) : px;
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(f.x, f.y); g.stroke();
    }
    // One dot runs home along the wire for every real step.
    for (const s of this.sparks) {
      const f = this.fish.get(s.id), p = this.fish.get(f.s.parent); if (s.u < 0 || !p) continue;
      const D = Math.hypot(p.x - f.x, p.y - f.y) || 1, a = (f.r + 5) / D, b = 1 - (p.r + 5) / D, u = a + (b - a) * s.u;
      g.fillStyle = '#f2f3f5'; g.globalAlpha = seen(f); ring(f.x + (p.x - f.x) * u, f.y + (p.y - f.y) * u, 3.2); g.fill();
    }

    for (const f of all) {
      const { s, x, y, r } = f, a = seen(f);
      if (!s.up) {
        const look = s.failed ? 'failed' : s.parent ? 'helper' : 'session', half = r + 2;
        g.globalAlpha = a * (s.hot ? 1 : 0.6); g.drawImage(this.rest(look, s.kind), x - half, y - half, half * 2, half * 2);
        continue;
      }
      const pic = this.face(f, T), now = T % LOOP / LOOP * TAU - TAU / 4, half = r * 1.35 + 1;
      g.globalAlpha = a; g.drawImage(pic, x - half, y - half, half * 2, half * 2);
      if (!s.wait) {
        g.strokeStyle = '#e8eaee'; g.lineWidth = Math.max(1.2, r * 0.055);
        g.beginPath(); g.moveTo(x + Math.cos(now) * r * 0.64, y + Math.sin(now) * r * 0.64); g.lineTo(x + Math.cos(now) * r, y + Math.sin(now) * r); g.stroke();
      }
      if (f.flash > 0.03) { g.globalAlpha = a * f.flash; g.strokeStyle = ink(s); g.lineWidth = 1.5; ring(x, y, r * 1.15); g.stroke(); }
    }
    g.globalAlpha = 1;
  }
  // Finished ones: a dot for a session, a ring for a helper, a cross for one that broke. One picture of each is shared.
  rest(look, kind) {
    const key = look + kind; this.pics ||= new Map(); if (this.pics.has(key)) return this.pics.get(key);
    const pic = document.createElement('canvas'), g = pic.getContext('2d'); pic.width = pic.height = 64; this.pics.set(key, pic);
    g.translate(32, 32); g.lineWidth = 8; g.lineCap = 'round'; g.fillStyle = BACK; g.beginPath(); g.arc(0, 0, 24, 0, TAU); g.fill();
    g.strokeStyle = g.fillStyle = look === 'failed' ? '#e2604a' : COLOR[kind]; g.beginPath();
    if (look === 'failed') { g.moveTo(-15, -15); g.lineTo(15, 15); g.moveTo(15, -15); g.lineTo(-15, 15); g.stroke(); } else { g.arc(0, 0, look === 'helper' ? 16 : 20, 0, TAU); look === 'helper' ? g.stroke() : g.fill(); }
    return pic;
  }
  // The face of one clock, kept as a picture and redrawn only when something on it changes.
  face(f, T) {
    const { s } = f, r = f.to, marks = this.marks.get(s.id), size = Math.ceil((r * 1.35 + 1) * 2 * 2 ** (Math.ceil(Math.log2(this.cam.z * this.dpr) * 2) / 2));
    const key = [size, r, s.act, s.wait, Math.floor(T / SLOT), this.recent(s.id)].join();
    if (f.key === key) return f.pic;
    f.key = key; f.pic ||= document.createElement('canvas'); f.pic.width = f.pic.height = size;
    const g = f.pic.getContext('2d'), k = size / (r * 1.35 + 1) / 2, rim = r * 0.8, w = TAU * SLOT / LOOP, ink = s.wait ? AMBER : COLOR[s.kind];
    const ring = R => { g.beginPath(); g.arc(0, 0, R, 0, TAU); };
    g.setTransform(k, 0, 0, k, size / 2, size / 2); g.fillStyle = FACE; ring(r * 1.15); g.fill();
    if (s.wait) { g.fillStyle = AMBER; ring(r); g.fill(); }
    else {
      g.strokeStyle = 'rgba(255,255,255,.1)'; g.lineWidth = 1; ring(rim); g.stroke();
      // Marks sit where the hand was when the step happened, and fade over the ten minutes it takes to come round.
      g.strokeStyle = ink;
      for (const [slot, n] of marks || []) {
        const at = slot * SLOT % LOOP / LOOP * TAU - TAU / 4, age = (T - slot * SLOT) / LOOP; if (age >= 1) continue;
        g.globalAlpha = 1 - Math.max(0, age) * 0.72; g.lineWidth = r * Math.min(0.34, 0.14 + n * 0.05); g.beginPath(); g.arc(0, 0, rim, at, at + w * 0.86); g.stroke();
      }
    }
    const u = r * (s.wait ? 0.055 : 0.04); g.globalAlpha = 1; g.scale(u, u); g.lineCap = g.lineJoin = 'round';
    g.lineWidth = s.act === 'think' ? 3.4 : 1.9; g.strokeStyle = s.wait ? '#1c1503' : '#d5d8de'; g.stroke(ICONS[s.wait ? 'wait' : s.act] || ICONS.think);
    return f.pic;
  }
  at(f) { return [f.x, f.y]; }
  reach(f) { const r = f.s.up ? f.r * 1.15 + 2 : f.r + 1; return [r, r]; }
  ring(f) { return f.r + 8; }
  toScreen(x, y) { const c = this.cam; return [(x - c.x) * c.z, (y - c.y) * c.z]; }
  hit(sx, sy) {
    let best = null, near = Infinity;
    for (const [id, f] of this.fish) {
      const [x, y] = this.toScreen(f.x, f.y), d = Math.hypot(x - sx, y - sy);
      if (!f.gone && d < Math.max(11, (f.r + 5) * this.cam.z) && d < near) { near = d; best = id; }
    }
    return best;
  }
}
