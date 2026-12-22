// Simulates the fish and draws the pond. Knows nothing about agents beyond "awake", "kind" and "size".
import * as S from './shaders.js';
import { TAU, seedOf, context, program } from './gl.js';

// N joints are simulated; M points are drawn, on a smooth curve through them.
const N = 16, M = 46, STRIDE = 12, MAX = 700;
const GLOW = [[1, .45, .14], [.75, .85, .8], [.42, .38, 1]];

export class Pond {
  constructor(canvas) {
    const gl = this.gl = context(canvas);
    this.canvas = canvas; this.time = 40; this.cam = { x: 0, y: 0, z: 1 };
    this.fish = new Map(); this.ripples = new Float32Array(80); this.nextRipple = 0;
    const prog = (vs, fs) => program(gl, vs, fs);
    this.pr = { floor: prog(S.quadVS, S.floorFS), copy: prog(S.copyVS, S.copyFS), fish: prog(S.fishVS, S.fishFS), glow: prog(S.glowVS, S.glowFS), pad: prog(S.padVS, S.padFS), water: prog(S.quadVS, S.waterFS) };

    const vao = attribs => {
      const a = gl.createVertexArray(), b = gl.createBuffer(), stride = attribs.reduce((s, n) => s + n, 0) * 4;
      gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, b);
      attribs.reduce((off, n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride, off); return off + n * 4; }, 0);
      return { a, b };
    };
    this.empty = gl.createVertexArray();
    this.mesh = vao([2, 2, 2, 4, 2]); this.verts = new Float32Array(MAX * M * 2 * STRIDE);
    gl.bufferData(gl.ARRAY_BUFFER, this.verts.byteLength, gl.DYNAMIC_DRAW);
    const idx = new Uint16Array(MAX * (M - 1) * 6);
    for (let f = 0, k = 0; f < MAX; f++) for (let i = 0; i < M - 1; i++) { const v = (f * M + i) * 2; for (const o of [0, 1, 2, 1, 3, 2]) idx[k++] = v + o; }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    this.glows = vao([3, 4]);
    this.pads = vao([4, 2]); gl.vertexAttribDivisor(0, 1); gl.vertexAttribDivisor(1, 1);
    gl.bindVertexArray(null);
  }

  target(old, w, h) {
    const gl = this.gl;
    if (old) { gl.deleteTexture(old.t); gl.deleteFramebuffer(old.f); }
    const t = gl.createTexture(), f = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { t, f, w, h };
  }

  resize(W, H, dpr) {
    const gl = this.gl, w = Math.round(W * dpr), h = Math.round(H * dpr), k = this.W ? [W / this.W, H / this.H] : [1, 1];
    Object.assign(this, { W, H, dpr }); this.canvas.width = w; this.canvas.height = h;
    this.scene = this.target(this.scene, w, h); this.floor = this.target(this.floor, w, h);
    this.painted = '';
    for (const f of this.fish.values()) { f.x *= k[0]; f.y *= k[1]; this.lay(f); }
    // Pads crowd the corners and hang off the edges, leaving open water in the middle.
    this.padList = [];
    const r = i => seedOf('pad' + i), m = Math.min(W, H);
    for (let i = 0; i < 11; i++) {
      const corner = [[1, 1], [0, 1], [1, 0.62], [0, 0.3]][i % 4], R = m * (0.035 + r(i + 90) * 0.06);
      const sx = corner[0] ? 1 : -1, spread = m * 0.2 * Math.sqrt(r(i));
      const x = corner[0] * W - sx * spread * r(i + 30) * 0.9, y = corner[1] * H - (corner[1] === 1 ? spread * r(i + 60) : (r(i + 60) - 0.5) * m * 0.34);
      if (this.padList.every(p => Math.hypot(p[0] - x, p[1] - y) > (p[2] + R) * 0.93)) this.padList.push([x, y, R, r(i + 120) * TAU, r(i + 150)]);
    }
    // More of them drift out beyond the window, for when the view is pulled back.
    for (let i = 200; i < 290; i++) {
      const x = (r(i) * 3.4 - 1.2) * W, y = (r(i + 400) * 3.4 - 1.2) * H, R = m * (0.04 + r(i + 800) * 0.09);
      if ((x < -R * 1.4 || x > W + R * 1.4 || y < -R * 1.4 || y > H + R * 1.4) && this.padList.every(p => Math.hypot(p[0] - x, p[1] - y) > (p[2] + R) * 0.93)) this.padList.push([x, y, R, r(i + 1200) * TAU, r(i + 1600)]);
    }
  }

  // list: [{ id, kind, awake, hold, length, depth, path }] where path(t) gives the point to follow.
  set(list) {
    const seen = new Set();
    for (const s of list) {
      seen.add(s.id);
      let f = this.fish.get(s.id);
      if (!f) {
        const seed = seedOf(s.id), from = this.started && this.fish.get(s.parent);
        f = { seed, a: seed * 977 % TAU, beat: seed * 50, alpha: 0, v: [0, 0], len: s.length, depth: s.depth, spine: Array.from({ length: N }, () => [0, 0]) };
        const p = s.path?.(this.time);
        [f.x, f.y] = from ? [from.x, from.y] : p || [this.W * (0.05 + 0.9 * seedOf(s.id + 'x')), this.H * (0.1 + 0.86 * seedOf(s.id + 'y'))];
        if (p && !from) { const q = s.path(this.time + 0.2); f.a = Math.atan2(q[1] - p[1], q[0] - p[0]); }
        this.lay(f); this.fish.set(s.id, f);
      }
      Object.assign(f, { s, leaving: false });
    }
    for (const [id, f] of this.fish) if (!seen.has(id)) f.leaving = true;
    if (!this.started && list.length) {
      this.started = true;
      for (let i = 0; i < 90; i++) this.step(0.05); // open on a pond that is already alive
    }
  }
  lay(f) { f.spine.forEach((p, i) => { const d = i * f.len / (N - 1); p[0] = f.x - Math.cos(f.a) * d; p[1] = f.y - Math.sin(f.a) * d; }); }

  ripple(x, y, power = 1) { this.ripples.set([x, y, this.time, power], this.nextRipple * 4); this.nextRipple = (this.nextRipple + 1) % 20; }

  step(dt) {
    this.time += dt;
    const t = this.time, ease = r => 1 - Math.exp(-dt * r);
    for (const [id, f] of this.fish) {
      const { s } = f;
      f.alpha += ((f.leaving ? 0 : s.dim ? 0.12 : 1) - f.alpha) * ease(2.2);
      if (f.leaving && f.alpha < 0.02) { this.fish.delete(id); continue; }
      f.depth += (s.depth - f.depth) * ease(1.1); f.len += (s.length - f.len) * ease(1.5);
      let vx, vy;
      if (s.path) {
        const p = s.path(t), q = s.path(t + 0.1);
        vx = (q[0] - p[0]) * 10 + (p[0] - f.x) * 0.9; vy = (q[1] - p[1]) * 10 + (p[1] - f.y) * 0.9;
        const m = Math.hypot(vx, vy), top = 230; if (m > top) { vx *= top / m; vy *= top / m; }
      } else {
        // Resting: drift slowly, turning on a private rhythm and easing away from the edges.
        const k = f.seed * 90, sp = 7 + f.seed * 9;
        f.want = (f.want ?? f.a) + (Math.sin(t * 0.21 + k) + Math.sin(t * 0.13 + k * 2.3)) * 0.16 * dt;
        const mx = this.W * 0.05 + 20, my = this.H * 0.06 + 20;
        const px = f.x < mx ? 1 : f.x > this.W - mx ? -1 : 0, py = f.y < my + 30 ? 1 : f.y > this.H - my ? -1 : 0;
        if (px || py) { const to = Math.atan2(py || Math.sin(f.want) * 0.4, px || Math.cos(f.want) * 0.4); f.want += Math.atan2(Math.sin(to - f.want), Math.cos(to - f.want)) * ease(0.5); }
        vx = Math.cos(f.want) * sp; vy = Math.sin(f.want) * sp;
      }
      const g = ease(s.path ? 2.4 : 0.9);
      f.v[0] += (vx - f.v[0]) * g; f.v[1] += (vy - f.v[1]) * g;
      f.x += f.v[0] * dt; f.y += f.v[1] * dt;
      const speed = Math.hypot(f.v[0], f.v[1]);
      if (speed > 2.5) { const to = Math.atan2(f.v[1], f.v[0]), d = Math.atan2(Math.sin(to - f.a), Math.cos(to - f.a)), lim = Math.min(2.4, 0.35 + speed * 0.03) * dt; f.a += Math.max(-lim, Math.min(lim, d * ease(4))); }
      f.beat += dt * (1.5 + speed * 0.055 + (s.busy || 0));
      // The body trails the head like a rope, which is what makes the turns look right.
      const sp = f.spine, seg = f.len / (N - 1);
      sp[0][0] = f.x; sp[0][1] = f.y; sp[1][0] = f.x - Math.cos(f.a) * seg; sp[1][1] = f.y - Math.sin(f.a) * seg;
      for (let i = 2; i < N; i++) {
        const a = sp[i - 1], b = sp[i], c = sp[i - 2];
        let dx = b[0] - a[0], dy = b[1] - a[1];
        const stiff = 2.6 * (1 - i / N) ** 1.5 + 0.35; // rigid neck, loose tail
        dx += (a[0] - c[0]) * stiff; dy += (a[1] - c[1]) * stiff;
        const m = Math.hypot(dx, dy) || 1; b[0] = a[0] + dx / m * seg; b[1] = a[1] + dy / m * seg;
      }
    }
  }

  draw() {
    const { gl, pr, W, H, cam, verts } = this, t = this.time;
    const order = [...this.fish.values()].sort((a, b) => b.depth - a.depth || a.seed - b.seed).slice(-MAX);
    let o = 0; const glow = [];
    for (const f of order) {
      const L = f.len, sp = f.spine, half = L * 0.26, flap = Math.sin(f.beat * 0.6 + f.seed * 9);
      const pts = [];
      for (let k = 0; k < M; k++) {
        const u = k / (M - 1), q = u * (N - 1), i = Math.min(N - 2, Math.floor(q)), e = q - i, e2 = e * e, e3 = e2 * e;
        const p0 = sp[Math.max(0, i - 1)], p1 = sp[i], p2 = sp[i + 1], p3 = sp[Math.min(N - 1, i + 2)];
        const c0 = -e3 / 2 + e2 - e / 2, c1 = 1.5 * e3 - 2.5 * e2 + 1, c2 = -1.5 * e3 + 2 * e2 + e / 2, c3 = (e3 - e2) / 2;
        const dx = p2[0] - p1[0], dy = p2[1] - p1[1], m = Math.hypot(dx, dy) || 1, w = Math.sin(f.beat - u * 4.4) * L * (0.006 + 0.062 * u * u);
        pts.push([p0[0] * c0 + p1[0] * c1 + p2[0] * c2 + p3[0] * c3 - dy / m * w, p0[1] * c0 + p1[1] * c1 + p2[1] * c2 + p3[1] * c3 + dx / m * w]);
      }
      for (let i = 0; i < M; i++) {
        const a = pts[Math.max(0, i - 2)], b = pts[Math.min(M - 1, i + 2)], dx = b[0] - a[0], dy = b[1] - a[1], m = Math.hypot(dx, dy) || 1, tx = dx / m, ty = dy / m;
        for (const v of [-1, 1]) {
          verts[o] = pts[i][0] - ty * half * v; verts[o + 1] = pts[i][1] + tx * half * v; verts[o + 2] = i / (M - 1); verts[o + 3] = v;
          verts[o + 4] = tx; verts[o + 5] = ty; verts[o + 6] = f.s.kind; verts[o + 7] = f.seed; verts[o + 8] = f.depth; verts[o + 9] = f.alpha;
          verts[o + 10] = flap; verts[o + 11] = L / 150; o += STRIDE;
        }
      }
      const lit = (1 - Math.min(1, f.depth * 1.6)) * f.alpha;
      if (lit > 0.02) glow.push(pts[15][0], pts[15][1], L * 2.5, ...GLOW[f.s.kind], 0.17 * lit * (f.s.hot ? 2.4 : 1));
    }
    const count = order.length * (M - 1) * 6;
    const use = k => { const { p, u } = pr[k]; gl.useProgram(p); if (u.uView) gl.uniform2f(u.uView, W, H); if (u.uCam) gl.uniform3f(u.uCam, cam.x, cam.y, cam.z); return u; };
    const pads = shadow => {
      const u = use('pad'), d = new Float32Array(this.padList.flatMap(([x, y, R, a, s]) => [x + Math.sin(t * 0.11 + s * 40) * 5, y + Math.cos(t * 0.09 + s * 60) * 4, R, a + Math.sin(t * 0.07 + s * 20) * 0.07, s, 0]));
      gl.uniform1f(u.uShadow, shadow); gl.bindVertexArray(this.pads.a); gl.bindBuffer(gl.ARRAY_BUFFER, this.pads.b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.padList.length);
    };

    gl.viewport(0, 0, this.scene.w, this.scene.h); gl.activeTexture(gl.TEXTURE0);
    // The stones only need repainting when the view moves.
    const view = [cam.x.toFixed(2), cam.y.toFixed(2), cam.z.toFixed(4)].join();
    if (view !== this.painted) { this.painted = view; gl.bindFramebuffer(gl.FRAMEBUFFER, this.floor.f); gl.disable(gl.BLEND); use('floor'); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.f); gl.disable(gl.BLEND);
    use('copy'); gl.bindTexture(gl.TEXTURE_2D, this.floor.t); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    pads(1);
    use('glow'); gl.uniform1f(pr.glow.u.uDpr, this.dpr); gl.bindVertexArray(this.glows.a); gl.bindBuffer(gl.ARRAY_BUFFER, this.glows.b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(glow), gl.DYNAMIC_DRAW); gl.drawArrays(gl.POINTS, 0, glow.length / 7);
    const u = use('fish'); gl.bindVertexArray(this.mesh.a); gl.bindBuffer(gl.ARRAY_BUFFER, this.mesh.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, verts, 0, o);
    gl.uniform1f(u.uShadow, 1); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
    gl.uniform1f(u.uShadow, 0); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.BLEND);
    const w = use('water'); gl.uniform1f(w.uTime, t); gl.uniform4fv(w.uRip, this.ripples);
    gl.bindTexture(gl.TEXTURE_2D, this.scene.t); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.BLEND); pads(0);
  }

  // What the page needs to know to put text and rings around a fish.
  at(f) { return f.spine[5]; }
  reach(f) { const r = (Math.abs(Math.sin(f.a)) * 0.34 + 0.17) * f.len; return [r, r]; }
  ring(f) { return f.len * 0.7; }
  toScreen(x, y) { const c = this.cam; return [(x - c.x) * c.z, (y - c.y) * c.z]; }
  hit(sx, sy) {
    const c = this.cam, x = sx / c.z + c.x, y = sy / c.z + c.y;
    let best = null, dist = 1;
    for (const [id, f] of this.fish) {
      if (f.leaving) continue;
      const reach = Math.max(f.len * 0.16, 9 / c.z);
      for (let i = 0; i < N - 3; i += 2) { const d = Math.hypot(f.spine[i][0] - x, f.spine[i][1] - y) / reach + f.depth * 0.25; if (d < dist) { dist = d; best = id; } }
    }
    return best;
  }
}
