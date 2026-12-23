// The castle, the giants and their overseer, modelled in code. Giants are about 100 units tall and face +z.
import { TAU, seedOf } from './gl.js';
import { norm, make, around } from './model.js';
import { M } from './emberhold-models.js';

/* ---------- the castle: nine sections of huge blocks ---------- */
// One block with worn edges. uv carries its own shade of stone (900 and up tells the shader so).
const block = (m, w, h, d, mat, aux, b = 1.3) => {
  const x = w / 2, z = d / 2, uv = 910 + seedOf(aux + ',' + w + ',' + m.m[9] + ',' + m.m[11] + ',' + m.m[10]) * 80, q = (a, b2, c, e, n) => m.quad(a, b2, c, e, n, mat, [[uv, 1], [uv, 1], [uv, 1], [uv, 1]], [aux, aux, aux, aux]);
  const B = [[-x, 0, z], [x, 0, z], [x, 0, -z], [-x, 0, -z]], U = B.map(p => [p[0], h - b, p[2]]), T = B.map(p => [p[0] * (1 - b / x), h, p[2] * (1 - b / z)]), N = [[0, 0, 1], [1, 0, 0], [0, 0, -1], [-1, 0, 0]];
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; q(B[i], B[j], U[j], U[i], N[i]); q(U[i], U[j], T[j], T[i], norm([N[i][0], 1, N[i][2]])); } q(T[0], T[1], T[2], T[3], [0, 1, 0]);
};
// Everything goes on a list first; the order on it is the order it gets built in.
class Section {
  jobs = []; scaff = [];
  add(y, fn) { this.jobs.push([y, fn]); }
  ring(x, z, r, y, h, n, th, turn = 0, mat = M.stone) { for (let i = 0; i < n; i++) { const a = (i + turn) / n * TAU; this.add(y, (m, aux) => m.at([x + Math.sin(a) * (r - th / 2), y, z + Math.cos(a) * (r - th / 2)], [0, a], () => block(m, TAU * r / n * 0.97, h, th, mat, aux))); } }
  wall(x0, z0, x1, z1, y, h, th, size, shift = 0) { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / size)), a = Math.atan2(-(z1 - z0), x1 - x0); for (let i = 0; i < n; i++) { const u = (i + 0.5 + shift * (i && i < n - 1 ? 0.2 : 0)) / n; this.add(y, (m, aux) => m.at([x0 + (x1 - x0) * u, y, z0 + (z1 - z0) * u], [0, a], () => block(m, L / n * 0.97, h, th, M.stone, aux))); } }
  square(x, z, w, d, y0, y1, c, th, size) { for (let y = y0, i = 0; y < y1 - 1; y += c, i++) { const a = w / 2 - th / 2, b = d / 2 - th / 2, s = i % 2; this.wall(x - a, z + b, x + a, z + b, y, c * 0.98, th, size, s); this.wall(x + a, z + b, x + a, z - b, y, c * 0.98, th, size, s); this.wall(x + a, z - b, x - a, z - b, y, c * 0.98, th, size, s); this.wall(x - a, z - b, x - a, z + b, y, c * 0.98, th, size, s); } }
  teeth(x, z, w, d, y) { for (const [n, L, ry] of [[Math.round(w / 15), w, 0], [Math.round(d / 15), d, 1]]) for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const o = (i + 0.5) / n * L - L / 2, p = ry ? [x + s * (w / 2 - 3), z + o] : [x + o, z + s * (d / 2 - 3)]; this.add(y + 0.1, (m, aux) => m.at([p[0], y, p[1]], [], () => block(m, ry ? 6 : L / n * 0.58, 9, ry ? L / n * 0.58 : 6, M.stone, aux, 1))); } }
  tower(x, z, r, h, cone, c = 17) { for (let y = 0, i = 0; y < h - 1; y += c, i++) this.ring(x, z, y ? r : r * 1.1, y, c * 0.98, 10, 13, i % 2 * 0.5); this.ring(x, z, r * 1.2, h, 9, 12, 16); this.floor(x, z, r * 1.05, h + 7); this.around(x, z, r * 1.17, h + 9, 10); if (cone) this.cone(x, z, r * 1.02, h + 9, cone); }
  around(x, z, r, y, n) { around(n, r - 4, ([a, , b], t) => this.add(y, (m, aux) => m.at([x + a, y, z + b], [0, t], () => block(m, 11, 9, 6, M.stone, aux, 1)))); }
  floor(x, z, r, y) { this.add(y - 0.2, (m, aux) => m.limb(aux, () => m.at([x, y, z], [], () => m.lathe([[r, 0], [0, 0]], 16, M.dark)))); }
  cone(x, z, r, y, h) { for (let i = 0; i < 4; i++) { const u = i / 4, v = (i + 1) / 4, R = q => r * (1 - q) ** 0.86; this.add(y + i * 0.1, (m, aux) => m.limb(aux, () => m.at([x, y + h * u, z], [], () => m.lathe([[R(u) * 1.03, 0], [R(v), h / 4]], 14, M.roof)))); } this.flag(x, y + h, z); }
  flag(x, y, z, w = 26) { this.add(y + 5, (m, aux) => m.limb(aux, () => { m.rod([x, y - 3, z], [x, y + 25, z], 1.1, 0.7, M.wood, 5); for (let i = 0; i < 4; i++) { const a = i / 4 * w, b = (i + 1) / 4 * w; m.sheet([x + a, y + 9 + a * 0.08, z], [x + b, y + 9 + b * 0.08, z], [x + b, y + 24 - b * 0.1, z], [x + a, y + 24 - a * 0.1, z], M.cloth, [aux, aux, aux, aux]); } })); }
  window(x, y, z, w = 5, h = 13, ry = 0) { this.add(y + 14, (m, aux) => m.limb(aux, () => m.at([x, y, z], [0, ry], () => { m.box(w, h, 1.4, M.window); m.at([0, -2.4, 0.4], [], () => m.box(w + 5, 2.6, 3, M.stone)); m.at([0, h, 0.4], [], () => m.box(w + 5, 3, 3, M.stone)); }))); }
  gable(x, z, w, d, y, h) { const n = 6; for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const z0 = z - d / 2 + d * i / n, z1 = z0 + d / n + 0.4; this.add(y + 0.5 + i * 0.01, (m, aux) => m.sheet(...(s > 0 ? [[x + w / 2 + 4, y - 3, z1], [x + w / 2 + 4, y - 3, z0], [x, y + h, z0], [x, y + h, z1]] : [[x - w / 2 - 4, y - 3, z0], [x - w / 2 - 4, y - 3, z1], [x, y + h, z1], [x, y + h, z0]]), M.roof, [aux, aux, aux, aux])); } for (const s of [-1, 1]) this.add(y + 0.4, (m, aux) => m.sheet([x - w / 2, y, z + s * d / 2], [x + w / 2, y, z + s * d / 2], [x, y + h - 1, z + s * d / 2], [x, y + h - 1, z + s * d / 2], M.stone, [aux, aux, aux, aux])); }
  // Timber scaffolding, gone once the section is finished. Negative aux: how high up it is.
  timber(x, z, w, d, h) { this.scaff.push(m => { const nx = Math.max(2, Math.round(w / 38)), nz = Math.max(2, Math.round(d / 38)), lifts = Math.ceil(h / 34), P = []; for (let i = 0; i <= nx; i++) for (const s of [-1, 1]) P.push([x - w / 2 + w * i / nx, z + s * d / 2]); for (let i = 1; i < nz; i++) for (const s of [-1, 1]) P.push([x + s * w / 2, z - d / 2 + d * i / nz]);
    for (let l = 0; l < lifts; l++) { const y = l * 34, a = -(y + 1) / h; m.limb(a, () => { for (const [px, pz] of P) m.rod([px, y, pz], [px, y + 37, pz], 1.5, 1.4, M.wood, 5); for (const s of [-1, 1]) { m.rod([x - w / 2 - 4, y + 31, z + s * d / 2], [x + w / 2 + 4, y + 31, z + s * d / 2], 1.2, 1.2, M.wood, 5); m.rod([x + s * w / 2, y + 31, z - d / 2 - 4], [x + s * w / 2, y + 31, z + d / 2 + 4], 1.2, 1.2, M.wood, 5); m.at([x, y + 32, z + s * (d / 2 - 3)], [], () => m.box(w, 1.4, 6, M.wood)); } m.rod([x - w / 2, y, z + d / 2], [x - w / 2 + w / nx, y + 34, z + d / 2], 1, 1, M.wood, 4); }); } }); }
  mesh(foot) {
    this.jobs.sort((a, b) => a[0] - b[0]); const n = this.jobs.length; this.count = n;
    return make(m => { this.jobs.forEach(([, fn], i) => fn(m, (i + 1) / n)); for (const s of this.scaff) s(m); foot?.(m); });
  }
}
const trench = (m, x, z, w, d) => m.at([x, 0, z], [], () => m.box(w, 2.4, d, M.dark));
const pit = (m, x, z, r) => m.at([x, 0, z], [], () => m.lathe([[r, 0], [r, 2.4], [0, 2.4]], 18, M.dark));
const build = (o, fn, foot) => { const s = new Section(); fn(s); return { ...o, mesh: s.mesh(foot), blocks: s.count }; };

// foot: [x, z, half width, half depth] on the ground. chief: where its session stands. sign: how far its sign is from there, in height.
export const sections = [
  build({ name: 'keep', foot: [0, -30, 60, 58], h: 200, chief: [0, 70], sign: [0, 24, 92] }, s => {
    s.square(0, -30, 108, 104, 0, 180, 18, 15, 27); s.floor(0, -30, 47, 178); s.teeth(0, -30, 112, 108, 180); for (const a of [-1, 1]) for (const b of [-1, 1]) { for (let y = 108; y < 205; y += 16) s.ring(a * 52, -30 + b * 50, 14, y, 15.6, 6, 9, y / 16 % 2 * 0.5); s.cone(a * 52, -30 + b * 50, 17, 204, 38); }
    for (const x of [-30, 0, 30]) for (const y of [104, 142]) s.window(x, y, 22.6, 6, 16); s.timber(0, -30, 128, 124, 180);
    for (const x of [-26, 26]) s.add(176, (m, aux) => m.sheet([x - 9, 58, 23.4], [x + 9, 58, 23.4], [x + 9, 98, 23.2], [x - 9, 98, 23.2], M.cloth, [aux, aux, aux, aux]));
  }, m => trench(m, 0, -30, 116, 112)),
  ...[1, -1].map(q => build({ name: q > 0 ? 'southeast tower' : 'southwest tower', foot: [q * 200, 150, 46, 46], h: 130, chief: [q * 138, 186], sign: [q * 214, 150, 64] }, s => { s.tower(q * 200, 150, 40, 119, 62); for (let y = 0, i = 0; y < 60; y += 15, i++) s.wall(q * 162, 156, q * 62, 162, y, 14.7, 15, 25, i % 2); s.window(q * 200, 62, 190.6); s.window(q * 200, 96, 190.6); s.timber(q * 200, 150, 100, 100, 119); }, m => { pit(m, q * 200, 150, 47); trench(m, q * 112, 159, 104, 20); })),
  build({ name: 'gatehouse', foot: [0, 164, 66, 30], h: 100, chief: [-34, 226], sign: [100, 214, 0] }, s => {
    for (const q of [-1, 1]) s.tower(q * 42, 168, 21, 85, 0, 17); for (let y = 51, i = 0; y < 85; y += 17, i++) { s.wall(-24, 180, 24, 180, y, 16.6, 13, 24, i % 2); s.wall(-24, 152, 24, 152, y, 16.6, 13, 24, i % 2); } s.floor(0, 166, 26, 83); s.teeth(0, 166, 50, 40, 85);
    s.add(52, (m, aux) => m.limb(aux, () => { for (let i = -3; i < 4; i++) m.rod([i * 6, 0, 176], [i * 6, 52, 176], 1.1, 1.1, M.metal, 4); for (let i = 0; i < 4; i++) m.rod([-21, 10 + i * 12, 176], [21, 10 + i * 12, 176], 1, 1, M.metal, 4); })); s.window(-42, 56, 189.4, 4, 12); s.window(42, 56, 189.4, 4, 12); s.flag(-42, 92, 168); s.flag(42, 92, 168); s.timber(0, 166, 134, 66, 85);
  }, m => trench(m, 0, 166, 128, 46)),
  ...[1, -1].map(q => build({ name: q > 0 ? 'northeast tower' : 'northwest tower', foot: [q * 200, -165, 46, 46], h: 170, chief: [q * 146, -128], sign: [q * 200, -165, 60] }, s => { s.tower(q * 200, -165, 40, 153, 70); for (let y = 0, i = 0; y < 60; y += 15, i++) s.wall(q * 162, -176, q * 34, -222, y, 14.7, 15, 25, i % 2); s.window(q * 200, 96, -124.4); s.window(q * 200, 128, -124.4); s.timber(q * 200, -165, 100, 100, 153); }, m => pit(m, q * 200, -165, 47))),
  build({ name: 'great hall', foot: [-196, 2, 38, 74], h: 100, chief: [-134, 60], sign: [-196, 40, 62] }, s => { s.square(-196, 2, 68, 140, 0, 60, 15, 13, 24); s.gable(-196, 2, 70, 142, 60, 42); for (const z of [-40, 0, 40]) s.window(-161, 26, z, 6, 20, TAU / 4); s.window(-196, 26, 72.8, 12, 24); s.timber(-196, 2, 88, 160, 60); }, m => trench(m, -196, 2, 76, 148)),
  build({ name: 'chapel', foot: [196, 2, 36, 74], h: 100, chief: [134, 60], sign: [196, 40, 62] }, s => { s.square(196, 14, 58, 116, 0, 60, 15, 13, 24); s.gable(196, 14, 60, 118, 60, 44); s.square(196, -56, 40, 40, 0, 120, 15, 12, 20); s.cone(196, -56, 27, 120, 74); for (const z of [-10, 20, 50]) s.window(166, 24, z, 5, 24, TAU / 4); s.window(196, 24, 72.8, 11, 28); s.timber(196, 6, 80, 150, 60); }, m => trench(m, 196, 2, 64, 146)),
  build({ name: 'bell tower', foot: [0, -226, 34, 34], h: 250, chief: [74, -186], sign: [0, -226, 262] }, s => { s.square(0, -226, 60, 60, 0, 204, 17, 14, 22); s.floor(0, -226, 27, 203); s.teeth(0, -226, 64, 64, 204); for (const a of [-1, 1]) for (const b of [-1, 1]) s.add(205, (m, aux) => m.at([a * 17, 204, -226 + b * 17], [], () => block(m, 9, 30, 9, M.stone, aux))); s.add(206, (m, aux) => m.limb(aux, () => m.at([0, 214, -226], [], () => m.lathe([[13, 0], [9, 5], [7, 14], [0, 18]], 12, M.metal)))); s.cone(0, -226, 32, 234, 44); s.window(0, 150, -195.4, 6, 18); s.window(0, 110, -195.4, 6, 18); s.timber(0, -226, 80, 80, 204); }, m => trench(m, 0, -226, 68, 68)),
];
// Footprints of the curtain walls, so nothing is put down inside them
export const WALLS = [[112, 159, 52, 12], [-112, 159, 52, 12], [98, -199, 70, 30], [-98, -199, 70, 30]];
// Every finished helper is a carved stone laid round the foot of its section.
{
  const all = [...sections.map(s => s.foot), ...WALLS], gap = ([x, z, w, d], px, pz) => Math.max(Math.abs(px - x) - w, Math.abs(pz - z) - d), spots = sections.map(() => []);
  for (let z = -300, row = 0; z < 292; z += 13, row++) for (let x = -290 + row % 2 * 7; x < 292; x += 14) {
    if (all.some(f => gap(f, x, z) < 7) || sections.some(s => Math.hypot(s.chief[0] - x, (s.chief[1] - z) * 1.1) < 25)) continue;
    let best = -1, near = 82; sections.forEach((s, i) => { const d = gap(s.foot, x, z) + (z < s.foot[1] - s.foot[3] ? 30 : 0); if (d < near) { near = d; best = i; } }); if (best >= 0) spots[best].push([x, z, near]);
  }
  sections.forEach((s, i) => { s.spots = spots[i].sort((a, b) => a[2] - b[2]); });
}

/* ---------- giants: separate limbs, put together and moved every frame ---------- */
export const BODY = { hip: 9, thigh: 20, shin: 23, shoulder: [20, 34], arm: 20, fore: 24, neck: [0, 43, 5] };
const eyes = (m, y, z, gap, s = 1) => { for (const q of [-1, 1]) m.at([q * gap, y, z], [], () => m.box(1.7 * s, 1.1 * s, 1.2, M.orb)); };
const loin = (m, w, y, l) => { m.sheet([-w, y, 12], [w, y, 12], [w * 0.8, y - l, 14], [-w * 0.8, y - l, 14], M.cloth, [1, 1, 1, 1]); m.sheet([-w * 1.2, y, -11], [w * 1.2, y, -11], [w, y - l * 1.1, -13], [-w, y - l * 1.1, -13], M.hide, [1, 1, 1, 1]); };
const giant = (kind, boss) => {
  const skin = M.skin, wrap = boss ? M.metal : M.hide, b = boss ? 1.12 : 1;
  return {
    torso: m => {
      m.lathe([[10, -5], [13.5, 0], [14.5 * b, 9], [14 * b, 17], [18.5 * b, 27], [18.5 * b, 34], [11, 42], [5, 46]], 14, skin, { smooth: true }); for (const s of [-1, 1]) { m.at([s * 7.6, 30, 9.5], [], () => m.ball(8.6 * b, skin, 10, 0.8)); m.at([s * 18.5, 36, 0], [], () => m.ball(8.8 * b, boss ? M.metal : skin, 10, 0.95)); }
      m.at([0, 9, 7], [], () => m.ball(11.5, skin, 10, 0.95)); m.at([0, 34, -8], [], () => m.ball(13.5 * b, boss ? M.hide : skin, 10, 0.8));
      m.lathe([[15.4, -3], [15.8, 3.5]], 14, M.dark); m.at([0, 0.5, 15.4], [], () => m.ball(4, boss ? M.metal : M.bone, 8)); loin(m, 7.5, -1, 22);
      if (!boss) { m.rod([-16, 38, 4], [13, 6, 12], 2, 2, M.dark, 6); if (kind) for (let i = 0; i < 4; i++) m.rod([0, 40 - i * 8, -17], [0, 44 - i * 8, -26 + i * 1.6], 2.4, 0.1, M.bone, 5); }
      else {
        m.lathe([[17.6, 14], [20.8, 26], [20.8, 34], [13, 41.5]], 14, M.metal, { smooth: true }); for (const s of [-1, 1]) for (const [x, y, z] of [[20, 44, 0], [24, 41, 5], [24, 41, -5]]) m.rod([s * x, y - 5, z], [s * (x * 1.24), y + 11, z * 1.5], 2.2, 0.05, M.bone, 6);
        around(7, 19, ([x, , z], a) => m.at([x, 41, z * 0.8 - 2], [0.5, a], () => m.ball(6.4, M.hide, 7, 0.7))); for (let i = 0; i < 4; i++) m.sheet([-17 - i * 2, 40 - i * 14, -14 - i * 3], [17 + i * 2, 40 - i * 14, -14 - i * 3], [19 + i * 2, 26 - i * 14, -17 - i * 3], [-19 - i * 2, 26 - i * 14, -17 - i * 3], M.cloth, [1, 1, 1, 1]);
      }
    },
    head: m => {
      m.at([0, 7, 1], [], () => m.ball(8.6, skin, 12, 1.05)); m.at([0, 0.5, 4], [], () => m.box(10.5, 6.5, 9, skin, 0.9)); m.at([0, 7.4, 8.4], [], () => m.box(11.5, 2.4, 3.6, skin, 0.86)); m.rod([0, 7.5, 9], [0, 3.6, 11.6], 1.4, 2, skin, 6); eyes(m, 6.2, 9.4, 3);
      for (const s of [-1, 1]) m.rod([s * 8, 6, 0], [s * 13, 9.5, -2.5], 2.4, 0.2, skin, 5);
      if (kind === 1) { for (const s of [-1, 1]) m.rod([s * 3.7, 1.4, 8.4], [s * 4.6, 8, 10.6], 1.5, 0.1, M.bone, 6); m.chain([[0, 14, -1, 3.4], [0, 18, -4, 2.8], [0, 15, -10, 1.8], [0, 6, -13, 0.3]], M.dark, 6); }
      else m.chain([[0, 1, 9, 4.4], [0, -6, 9.5, 3.8], [0, -14, 8, 0.4]], boss ? M.dark : M.hide, 7);
      if (boss) { m.lathe([[9.4, 9], [9.2, 12], [6.6, 16], [0, 18]], 12, M.metal, { smooth: true }); m.lathe([[10, 8], [10, 10.4]], 14, M.dark); for (const s of [-1, 1]) m.chain([[s * 8, 12, 0, 3.6], [s * 17, 15, 0, 3.2], [s * 24, 23, 2, 2.2], [s * 25, 33, 5, 0.1]], M.bone, 8); }
    },
    arm: m => { m.chain([[0, 2, 0, 7.2 * b], [0, -8, 1, 7.6 * b], [0, -20, 0, 5.6 * b]], skin, 9); },
    fore: m => { m.chain([[0, 0, 0, 5.6 * b], [0, -8, 0, 7 * b], [0, -20, 0, 5]], skin, 9); m.lathe([[5.6, -20], [7.6 * b, -8]], 10, wrap); m.at([0, -24, 0.5], [], () => m.ball(6.2 * b, skin, 9)); },
    thigh: m => { m.chain([[0, 2, 0, 9.5 * b], [0, -9, 1, 9.4 * b], [0, -20, 0.5, 6.8]], skin, 9); if (boss) m.lathe([[8.6, -17], [11, -3]], 10, M.metal); },
    shin: m => { m.at([0, 0, 1], [], () => m.ball(6.9, boss ? M.metal : skin, 8)); m.chain([[0, 0, 0, 6.8], [0, -8, -1.4, 7.6], [0, -20, 0, 5]], skin, 9); m.lathe([[6.6, -21], [8.4, -10]], 10, wrap); m.at([0, -23, 4], [], () => m.box(11.5, 6, 19, boss ? M.dark : M.hide, 0.84)); },
  };
};
export const limbs = {}; for (const [name, g] of [['g0', giant(0)], ['g1', giant(1)], ['b', giant(0, true)]]) for (const [k, f] of Object.entries(g)) limbs[name + k] = make(f);
Object.assign(limbs, {
  // Tools point along +z from the fist that holds them.
  maul: make(m => { m.rod([0, 0, -14], [0, 0, 34], 1.8, 2, M.wood, 7); m.at([0, -8, 38], [], () => m.box(13, 16, 22, M.rock, 0.94)); for (const z of [30, 45]) m.at([0, -9, z], [], () => m.box(14.5, 18, 2.6, M.metal)); }),
  club: make(m => {
    m.chain([[0, 0, -16, 2.6], [0, 0, 6, 3], [0, 0, 30, 6.4], [0, 0, 58, 10.5], [0, 0, 70, 10], [0, 0, 74, 5]], M.wood, 9); for (const z of [28, 46, 62]) { const r = z < 40 ? 7.4 : z < 50 ? 9.6 : 11.8; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, b = (i + 1) / 12 * TAU; m.rod([Math.sin(a) * r, Math.cos(a) * r, z], [Math.sin(b) * r, Math.cos(b) * r, z], 1.6, 1.6, M.metal, 5); } }
    for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) { const a = (i + j * 0.5) / 6 * TAU, r = 7.5 + j * 1.2, z = 38 + j * 9.5; m.rod([Math.sin(a) * r, Math.cos(a) * r, z], [Math.sin(a) * (r + 9), Math.cos(a) * (r + 9), z + 1.5], 2, 0.05, M.metal, 5); }
  }),
  rock: make(m => m.at([-0, -9, 0], [0.1, 0.4], () => block(m, 24, 18, 19, M.stone, 1, 2.4))),
});
export const props = {
  // The block a giant is working on, with the rough ones behind it
  yard: make(m => { m.at([0, 0, 38], [0, 0.12], () => block(m, 31, 19, 23, M.stone, 1, 2.4)); for (const [x, z, r, s] of [[-35, 2, 0.4, 1], [-31, -21, 1.2, 0.86], [33, -17, 2.2, 0.94]]) m.at([x, 0, z], [0, r], () => block(m, 22 * s, 15 * s, 18 * s, M.stone, 1, 2)); m.at([-34, 14.5, -6], [0, 0.9], () => block(m, 18, 13, 16, M.stone, 1, 2)); }),
  cobble: make(m => { m.at([0, 0, 0], [0, 0.3], () => block(m, 10.5, 3.4, 8.6, M.stone, 1, 1.2)); m.at([0, 3.3, 0], [0, 0.3], () => { m.box(4.6, 0.5, 1.3, M.orb); m.box(1.3, 0.5, 4, M.orb); }); }),
  // A finished session: its standard, planted in the snow
  standard: make(m => { m.rod([0, 0, 0], [0, 56, 0], 1.5, 1, M.wood, 6); m.rod([-12, 51, 0], [12, 51, 0], 0.9, 0.9, M.wood, 5); for (let i = 0; i < 4; i++) m.sheet([-11, 18 + i * 8, 0.8], [11, 18 + i * 8, 0.8], [11, 26.2 + i * 8, 0.8], [-11, 26.2 + i * 8, 0.8], M.cloth, [1, 1, 1, 1]); m.at([0, 30, 1.7], [], () => { m.box(9, 2.4, 0.8, M.orb, 1, 3); m.box(2.4, 11, 0.8, M.orb, 1, -2); }); m.at([0, 58, 0], [], () => m.ball(3, M.metal, 8)); around(4, 7, ([x, , z], a) => m.at([x, 0, z], [0, a], () => block(m, 9, 6, 7, M.stone, 1, 1.4)), 0.4); }),
};
