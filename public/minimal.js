// The plain world: dots and thin lines, no scenery. Big dots are sessions, small ones helpers, faint ones are done.
import { TAU, seedOf } from './gl.js';

const COLOR = ['#d95926', '#199e70', '#9085e9'], AMBER = '#ffc53d', BACK = '#111214';

export class Minimal {
  constructor(canvas) {
    this.canvas = canvas; this.g = canvas.getContext('2d', { alpha: false });
    this.cam = { x: 0, y: 0, z: 1 }; this.fish = new Map(); this.time = 0; this.sparks = []; this.fps = 30;
  }
  resize(W, H, dpr) { this.W = W; this.H = H; this.dpr = dpr; this.canvas.width = W * dpr; this.canvas.height = H * dpr; }
  set(list) {
    const ids = new Set(list.map(s => s.id));
    for (const f of this.fish.values()) f.gone = !ids.has(f.s.id);
    for (const s of list) {
      let f = this.fish.get(s.id);
      if (!f) this.fish.set(s.id, f = { x: s.x, y: s.y, alpha: 0, seed: seedOf(s.id) });
      f.s = s; f.r = Math.max(2.5, s.length * (s.up ? 0.085 : 0.075));
    }
  }
  ripple() {}
  pulse(id, wait = 0) { if (this.sparks.length < 80) this.sparks.push({ id, u: -wait }); }
  step(dt) {
    this.time += dt;
    const e = 1 - Math.exp(-dt * 5);
    for (const [id, f] of this.fish) {
      f.x += (f.s.x - f.x) * e; f.y += (f.s.y - f.y) * e;
      f.alpha += ((f.gone ? 0 : 1) - f.alpha) * e;
      if (f.gone && f.alpha < 0.02) this.fish.delete(id);
    }
    for (const s of this.sparks) s.u += dt / 0.9;
    this.sparks = this.sparks.filter(s => s.u < 1 && this.fish.has(s.id));
  }
  draw() {
    const { g, cam: c, dpr } = this, px = 1 / c.z;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = BACK; g.fillRect(0, 0, this.canvas.width, this.canvas.height);
    g.setTransform(c.z * dpr, 0, 0, c.z * dpr, -c.x * c.z * dpr, -c.y * c.z * dpr);
    const all = [...this.fish.values()], seen = f => f.alpha * (f.s.dim ? 0.25 : 1), ink = s => s.wait ? AMBER : COLOR[s.kind];
    const dot = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };

    for (const f of all) {
      const p = this.fish.get(f.s.parent); if (!p) continue;
      // Finished helpers only show their line once you pick them or their session.
      if (!f.s.up && !f.s.hot && !p.s.hot) continue;
      g.strokeStyle = f.s.up ? ink(f.s) : '#fff'; g.globalAlpha = Math.min(seen(f), seen(p)) * (f.s.up ? 0.6 : 0.12); g.lineWidth = (f.s.up ? 1.5 : 1) * px;
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(f.x, f.y); g.stroke();
    }
    // One small dot runs home along the line for every real step.
    for (const s of this.sparks) {
      const f = this.fish.get(s.id), p = this.fish.get(f.s.parent); if (s.u < 0 || !p) continue;
      g.fillStyle = '#f2f3f5'; g.globalAlpha = seen(f) * Math.sin(s.u * Math.PI); dot(f.x + (p.x - f.x) * s.u, f.y + (p.y - f.y) * s.u, 2.5 * px);
    }
    for (const f of all) {
      const { s, x, y, r } = f, a = seen(f);
      g.globalAlpha = a; g.fillStyle = BACK; dot(x, y, r + (s.up ? 6 : 1)); // lines stop short of the dot
      g.fillStyle = ink(s); g.globalAlpha = a * (s.up ? 1 : s.hot ? 0.9 : 0.42); dot(x, y, r);
      if (!s.up) continue;
      g.strokeStyle = ink(s); g.lineWidth = 1.5 * px;
      const from = this.time * (s.act === 'think' || s.act === 'delegate' ? 0.6 : 2) + f.seed * TAU;
      g.beginPath(); s.wait ? g.arc(x, y, r + 5, 0, TAU) : g.arc(x, y, r + 5, from, from + 1.6); g.stroke();
    }
    g.globalAlpha = 1;
  }
  at(f) { return [f.x, f.y]; }
  reach(f) { const r = f.r + (f.s.up ? 6 : 1); return [r, r]; }
  ring(f) { return f.r + 10; }
  toScreen(x, y) { const c = this.cam; return [(x - c.x) * c.z, (y - c.y) * c.z]; }
  hit(sx, sy) {
    let best = null, near = Infinity;
    for (const [id, f] of this.fish) {
      const [x, y] = this.toScreen(f.x, f.y), d = Math.hypot(x - sx, y - sy);
      if (!f.gone && d < Math.max(11, (f.r + 8) * this.cam.z) && d < near) { near = d; best = id; }
    }
    return best;
  }
}
