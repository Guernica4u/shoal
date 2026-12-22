// Builds 3D models in code: boxes, spun outlines, rods and sheets, as one flat list of triangles.
import { TAU } from './gl.js';

export const norm = v => { const m = Math.hypot(...v) || 1; return v.map(x => x / m); };
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const ID = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
const mul = (a, b) => { const o = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]; for (let r = 0; r < 3; r++) o[9 + r] = a[r * 3] * b[9] + a[r * 3 + 1] * b[10] + a[r * 3 + 2] * b[11] + a[9 + r]; return o; };

class Model {
  v = []; m = ID; mat = 0; aux = 0;
  // Everything drawn inside fn is moved and turned (radians, x then z then y).
  at([x, y, z], [rx = 0, ry = 0, rz = 0], fn) {
    const [a, b, c, s, t, u] = [Math.cos(rx), Math.cos(ry), Math.cos(rz), Math.sin(rx), Math.sin(ry), Math.sin(rz)];
    const X = [1, 0, 0, 0, a, -s, 0, s, a, 0, 0, 0], Y = [b, 0, t, 0, 1, 0, -t, 0, b, x, y, z], Z = [c, -u, 0, u, c, 0, 0, 0, 1, 0, 0, 0];
    const old = this.m; this.m = mul(old, mul(Y, mul(Z, X))); fn(); this.m = old; return this;
  }
  limb(aux, fn) { const old = this.aux; this.aux = aux; fn(); this.aux = old; return this; }
  p(p, n, u, v, mat, aux = this.aux) {
    const m = this.m;
    this.v.push(m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[9], m[3] * p[0] + m[4] * p[1] + m[5] * p[2] + m[10], m[6] * p[0] + m[7] * p[1] + m[8] * p[2] + m[11],
      m[0] * n[0] + m[1] * n[1] + m[2] * n[2], m[3] * n[0] + m[4] * n[1] + m[5] * n[2], m[6] * n[0] + m[7] * n[1] + m[8] * n[2], u, v, mat, aux);
  }
  quad(a, b, c, d, n, mat, uv = [[0, 0], [1, 0], [1, 1], [0, 1]], aux) {
    [[a, 0], [b, 1], [c, 2], [a, 0], [c, 2], [d, 3]].forEach(([q, i]) => this.p(q, Array.isArray(n[0]) ? n[i] : n, uv[i][0], uv[i][1], mat, aux && aux[i]));
  }
  box(w, h, d, mat, taper = 1, y = 0) {
    const x = w / 2, z = d / 2, X = x * taper, Z = z * taper, t = y + h;
    const b = [[-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]], u = [[-X, t, Z], [X, t, Z], [X, t, -Z], [-X, t, -Z]];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, l = i % 2 ? d : w; this.quad(b[i], b[j], u[j], u[i], [[0, 0, 1], [1, 0, 0], [0, 0, -1], [-1, 0, 0]][i], mat, [[0, y], [l, y], [l, t], [0, t]]); }
    this.quad(u[0], u[1], u[2], u[3], [0, 1, 0], mat, [[0, 0], [w, 0], [w, d], [0, d]]);
    return this;
  }
  // Spins an outline [[radius, height], ...] around the upright axis.
  lathe(prof, seg, mat, { arc = [0, TAU], flat = false, smooth = false } = {}) {
    const ns = prof.slice(1).map((q, i) => norm([q[1] - prof[i][1], prof[i][0] - q[0]])), R = Math.max(...prof.map(q => q[0]));
    const vn = (i, j) => { if (!smooth) return ns[j]; const a = ns[Math.max(0, i - 1)], b = ns[Math.min(ns.length - 1, i)]; return norm([a[0] + b[0], a[1] + b[1]]); };
    for (let s = 0; s < seg; s++) {
      const a0 = arc[0] + (arc[1] - arc[0]) * s / seg, a1 = arc[0] + (arc[1] - arc[0]) * (s + 1) / seg, mid = (a0 + a1) / 2;
      const P = (a, [r, y]) => [Math.sin(a) * r, y, Math.cos(a) * r], N = (a, [r, y]) => { const w = flat ? mid : a; return [Math.sin(w) * r, y, Math.cos(w) * r]; };
      for (let j = 0; j < ns.length; j++) {
        const p = prof[j], q = prof[j + 1], n0 = vn(j, j), n1 = vn(j + 1, j), level = Math.abs(ns[j][1]) > 0.9, v0 = level ? p[0] : p[1], v1 = level ? q[0] : q[1];
        this.quad(P(a0, p), P(a1, p), P(a1, q), P(a0, q), [N(a0, n0), N(a1, n0), N(a1, n1), N(a0, n1)], mat, [[a0 * R, v0], [a1 * R, v0], [a1 * R, v1], [a0 * R, v1]]);
      }
    }
    return this;
  }
  ball(r, mat, seg = 10, squash = 1) { const n = Math.ceil(seg / 2); return this.lathe(Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI; return [Math.sin(a) * r, -Math.cos(a) * r * squash]; }), seg, mat, { smooth: true }); }
  rod(a, b, r0, r1, mat, seg = 7) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d), y = norm(d), x = norm(cross(y, Math.abs(y[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), z = cross(x, y);
    const old = this.m; this.m = mul(old, [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2], ...a]);
    this.lathe([[0, 0], [r0, 0], [r1, L], ...(r1 > 0.05 ? [[0, L]] : [])], seg, mat); this.m = old; return this;
  }
  chain(pts, mat, seg = 7) { for (let i = 1; i < pts.length; i++) this.rod(pts[i - 1].slice(0, 3), pts[i].slice(0, 3), pts[i - 1][3], pts[i][3], mat, seg); return this; }
  // A thin two-sided surface; aux per corner lets the shader wave or flap it.
  sheet(a, b, c, d, mat, aux) {
    const n = norm(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - a[0], d[1] - a[1], d[2] - a[2]])), e = n.map(x => x * 0.12), o = q => q.map((x, i) => x - e[i]);
    const uv = [[0, 0], [8, 0], [8, 14], [0, 14]];
    this.quad(a, b, c, d, n, mat, uv, aux); this.quad(o(a), o(b), o(c), o(d), n.map(x => -x), mat, uv, aux); return this;
  }
  done() { return new Float32Array(this.v); }
}
export const make = fn => { const m = new Model(); fn(m); return m.done(); };
export const around = (n, r, fn, from = 0) => { for (let i = 0; i < n; i++) { const a = from + i / n * TAU; fn([Math.sin(a) * r, 0, Math.cos(a) * r], a, i); } };
