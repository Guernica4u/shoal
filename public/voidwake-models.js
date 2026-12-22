// Every ship, rock and beast in Voidwake, modelled in code. Ships face +z. Units are roughly screen pixels at 1x.
import { TAU, seedOf } from './gl.js';
import { norm, cross, make, around } from './model.js';

export const M = { hull: 0, dark: 1, paint: 2, glow: 3, engine: 4, glass: 5, rock: 6, skin: 7, spots: 8, nav: 9 };

/* ---------- pieces ---------- */
// One flat face, turned to point away from c.
const face = (m, pts, c, mat, aux) => {
  const [a, b, d] = pts, n = cross(b.map((v, i) => v - a[i]), d.map((v, i) => v - a[i])); if (Math.hypot(...n) < 1e-7) return;
  let k = norm(n); const mid = [0, 1, 2].map(i => pts.reduce((s, p) => s + p[i], 0) / pts.length - c[i]);
  if (k[0] * mid[0] + k[1] * mid[1] + k[2] * mid[2] < 0) k = k.map(v => -v);
  for (let i = 1; i < pts.length - 1; i++) for (const p of [pts[0], pts[i], pts[i + 1]]) m.p(p, k, 0, 0, mat, aux ? aux(p) : undefined);
};
// A hull drawn through cross-sections: [z, half width, top, bottom, shoulder 0..1, sideways shift].
const hull = (m, secs, mat, aux) => {
  const ring = ([z, w, t, b, sh = 0.6, x = 0]) => { const h = (t + b) / 2, q = (t - b) * 0.17; return [[-w * sh, t], [w * sh, t], [w, h + q], [w, h - q], [w * sh, b], [-w * sh, b], [-w, h - q], [-w, h + q]].map(p => [p[0] + x, p[1], z]); };
  const mid = s => [s[5] || 0, (s[2] + s[3]) / 2, s[0]], rs = secs.map(ring);
  for (let i = 1; i < secs.length; i++) { const a = mid(secs[i - 1]), b = mid(secs[i]), c = a.map((v, k) => (v + b[k]) / 2); for (let j = 0; j < 8; j++) { const k = (j + 1) % 8; face(m, [rs[i - 1][j], rs[i - 1][k], rs[i][k], rs[i][j]], c, mat, aux); } }
  face(m, rs[0], [mid(secs[0])[0], mid(secs[0])[1], secs[0][0] + 1], mat, aux); face(m, rs.at(-1), [mid(secs.at(-1))[0], mid(secs.at(-1))[1], secs.at(-1)[0] - 1], mat, aux);
};
// A flat plate from an outline [[x, z], ...]; s mirrors it.
const plate = (m, pts, y, h, mat, s = 1) => {
  const P = pts.map(([x, z]) => [x * s, z]), c = [P.reduce((t, p) => t + p[0], 0) / P.length, y, P.reduce((t, p) => t + p[1], 0) / P.length], up = P.map(p => [p[0], y + h / 2, p[1]]), dn = P.map(p => [p[0], y - h / 2, p[1]]);
  face(m, up, c, mat); face(m, dn, c, mat); P.forEach((_, i) => { const j = (i + 1) % P.length; face(m, [dn[i], dn[j], up[j], up[i]], c, mat); });
};
const both = fn => { fn(-1); fn(1); };
const nozzle = (m, x, y, z, r) => m.at([x, y, z], [-TAU / 4], () => { m.lathe([[r * 0.8, -r], [r, r * 0.5], [r * 1.12, r * 0.9], [r * 0.86, r * 0.9], [r * 0.8, r * 0.3]], 12, M.dark); m.lathe([[r * 0.82, r * 0.35], [0, r * 0.35]], 12, M.engine); });
const greeble = (m, n, seed, x, y, z0, z1, big = 4) => { for (let i = 0; i < n; i++) { const r = q => seedOf(seed + i + q); m.at([(r('x') - 0.5) * 2 * x, y, z0 + r('z') * (z1 - z0)], [], () => m.box(1 + r('w') * big, 0.6 + r('h') * 1.8, 1 + r('d') * big * 1.6, r('m') > 0.6 ? M.dark : M.hull, 0.86)); } };
const lamp = (m, x, y, z, s = 1) => m.at([x, y, z], [], () => m.box(s, s, s, M.nav));
const band = (m, r, y, w, mat, h = 0.6) => m.lathe([[r - w / 2, y], [r - w / 2, y + h], [r + w / 2, y + h], [r + w / 2, y]], 48, mat);
const turret = (m, x, y, z, a, s = 1) => m.at([x, y, z], [0, a], () => { m.lathe([[2.6 * s, 0], [2.3 * s, 1.6 * s], [0, 2 * s]], 8, M.dark); both(q => m.rod([q * 0.8 * s, 1.2 * s, 1], [q * 0.8 * s, 1.5 * s, 7 * s], 0.45 * s, 0.35 * s, M.dark, 5)); });

/* ---------- capital ships: one per working session ---------- */
const capitals = [
  m => { // Sunlance: a long spear through a burning ring
    hull(m, [[-70, 7, 6, -5], [-58, 11, 9, -7], [-36, 13, 11, -8], [-14, 9, 8, -6], [8, 10, 8, -6], [34, 6.5, 5, -4], [80, 0.7, 0.6, -0.6]], M.hull);
    hull(m, [[-52, 5, 14, 8, 0.7], [-44, 6, 19, 8, 0.6], [-30, 5, 18, 8, 0.6], [-20, 2, 10, 8]], M.hull); m.at([0, 15.5, -30.5], [0.35], () => m.box(8, 1.6, 2, M.glass));
    m.lathe([[33, -3], [38, -1.6], [38, 1.6], [33, 3], [30, 1.2], [30, -1.2], [33, -3]], 56, M.hull); band(m, 35.4, 2.2, 1.5, M.glow); m.lathe([[29.6, -0.8], [29.6, 0.8]], 48, M.glow);
    around(12, 35, ([x, , z], a) => m.at([x, 0, z], [0, a], () => m.box(4.4, 5.4, 9, M.dark, 0.8, -2.7)));
    around(4, 1, (_, a) => m.rod([Math.sin(a) * 9, 0, Math.cos(a) * 9], [Math.sin(a) * 31, 0, Math.cos(a) * 31], 1.7, 1.2, M.dark, 6), TAU / 8);
    both(s => {
      plate(m, [[9, -30], [46, -58], [58, -84], [49, -82], [36, -68], [9, -56]], 0, 2.6, M.hull, s); plate(m, [[22, -42], [47, -61], [56, -81], [50, -80], [40, -66], [22, -52]], 0.6, 2.8, M.paint, s);
      plate(m, [[7, 30], [17, 14], [19, 26], [6, 52]], 0, 1.8, M.paint, s); m.rod([s * 57, 0, -84], [s * 57, 0, -56], 0.9, 0.3, M.dark, 6); lamp(m, s * 57.5, 1.4, -80, 1.6);
      turret(m, s * 7, 8, -4, s * 0.5); turret(m, s * 7, 7, 14, s * 0.4, 0.8); nozzle(m, s * 9.5, 0, -68, 3.8);
    });
    nozzle(m, 0, 0.5, -70, 5); greeble(m, 26, 'sun', 7, 9.2, -58, -18, 3.4); m.rod([0, 4, 20], [0, 1.6, 66], 0.9, 0.3, M.glow, 5);
  },
  m => { // Carrier: a slab of a ship with a lit flight deck down its spine
    hull(m, [[-64, 23, 6, -9, 0.86], [-50, 28, 8, -10, 0.86], [22, 26, 8, -9, 0.86], [52, 19, 5, -6, 0.84], [72, 12, 2, -3, 0.8]], M.hull);
    m.at([-6, 7.6, -2], [], () => m.box(17, 1.2, 104, M.dark)); for (let i = 0; i < 13; i++) both(s => m.at([-6 + s * 7.2, 8.8, -48 + i * 7.6], [], () => m.box(1.1, 0.5, 2.8, M.glow)));
    for (let i = 0; i < 6; i++) m.at([-6, 8.75, -40 + i * 14], [], () => m.box(1, 0.3, 6, M.paint));
    m.at([-6, 3.4, 60], [0.12], () => m.box(13, 2.6, 2, M.glow));
    m.at([15, 8, -26], [], () => { m.box(11, 9, 26, M.hull, 0.86); m.at([0, 9, 2], [], () => { m.box(9, 7, 13, M.hull, 0.82); m.at([0, 3.2, 6], [-0.1], () => m.box(8, 1.7, 1.4, M.glass)); }); m.rod([0, 15, -3], [0, 29, -4], 0.7, 0.2, M.dark, 5); m.at([0, 21, -3.4], [], () => m.box(8, 0.8, 1.4, M.dark)); lamp(m, 0, 29, -4, 1.4); });
    both(s => {
      hull(m, [[-60, 5, 5, -5, 0.7, s * 40], [-48, 8, 7, -7, 0.7, s * 40], [6, 8, 7, -7, 0.7, s * 40], [26, 4, 3, -3, 0.6, s * 40]], M.hull);
      for (const z of [-44, -20, 2]) m.at([s * 31, -2, z], [], () => m.box(10, 5, 8, M.dark)); m.at([s * 40, 6.6, -22], [], () => m.box(5, 0.9, 40, M.paint));
      turret(m, s * 40, 7, 10, s * 0.3, 1.1); turret(m, s * 21, 8, 34, s * 0.35); nozzle(m, s * 40, 0, -60, 4.6); nozzle(m, s * 8, -1, -64, 5.2); nozzle(m, s * 19, -1, -64, 3.6); lamp(m, s * 47.6, 1, -10, 1.6); lamp(m, s * 11, 2, 69, 1.4);
    });
    greeble(m, 22, 'car', 3.4, 7.8, -54, 40, 4); m.at([20, 0, 0], [], () => greeble(m, 16, 'cb', 3.6, 7.6, -8, 34, 3)); m.at([-21, 0, 0], [], () => greeble(m, 18, 'cc', 3, 7.6, -48, 28, 3));
  },
  m => { // Thornship: black blades curling round a caged star
    m.at([0, 1, 0], [], () => m.ball(9.5, M.glow, 18)); band(m, 15, -1, 3.4, M.hull, 3.2); band(m, 15, 2.3, 0.9, M.glow, 0.3); m.at([0, 1, 0], [0, 0, TAU / 4 - 0.35], () => band(m, 12.4, -0.9, 1.6, M.hull, 1.8));
    hull(m, [[-78, 0.4, 1, 0], [-58, 6, 5, -4], [-34, 11, 9, -7], [-14, 6, 5, -4]], M.hull); hull(m, [[-52, 1.4, 10, 5], [-36, 3.4, 16, 8, 0.4], [-22, 1, 9, 6]], M.paint); m.at([0, 13, -31], [0.5], () => m.box(3.6, 1.2, 3, M.glass));
    both(s => {
      const blade = [[-56, 2, 2, -1, 0.5, s * 15], [-42, 7, 5, -4, 0.5, s * 25], [-20, 9.5, 7, -5, 0.45, s * 35], [6, 8.5, 6, -5, 0.45, s * 38], [30, 6.5, 5, -4, 0.45, s * 33], [54, 4, 3, -2, 0.45, s * 22], [76, 0.4, 0.6, -0.2, 0.5, s * 7]];
      hull(m, blade, M.hull); m.chain(blade.slice(1).map(b => [b[5] - s * b[1] * 0.96, 1, b[0], b[0] > 60 ? 0.3 : 1]), M.glow, 6); m.chain(blade.slice(1, 6).map(b => [b[5] + s * b[1] * 0.1, b[2] + 0.2, b[0], 1.2]), M.paint, 5);
      hull(m, [[-46, 4, 3, -3, 0.5, s * 13], [-34, 5, 5, -4, 0.5, s * 22], [-22, 3, 3, -3, 0.5, s * 30]], M.dark);
      for (const [x, z, l] of [[40, -22, 26], [45, -4, 22], [43, 16, 17]]) plate(m, [[x, z + 7], [x + l * 0.62, z - l], [x - 2, z - 6]], 0, 1.8, M.hull, s);
      nozzle(m, s * 25, 0, -46, 4.4); lamp(m, s * 56, 1.4, -46, 1.5); turret(m, s * 34, 6, 18, s * 0.2, 0.9); m.rod([s * 11, 0, 8], [s * 30, 0, 14], 1.4, 1, M.dark, 6); m.rod([s * 12, 0, -7], [s * 28, 0, -12], 1.8, 1.2, M.dark, 6);
    });
    nozzle(m, 0, 0, -60, 4);
  },
].map(make);

/* ---------- strike craft: one per working helper ---------- */
const crafts = [
  m => { hull(m, [[-15, 3, 2.4, -2], [-8, 4.4, 4, -2.8], [2, 3.4, 3.2, -2.2], [21, 0.3, 0.3, -0.3]], M.hull); hull(m, [[-5, 1.4, 4.6, 2], [0, 2, 5.4, 2, 0.5], [7, 0.7, 2.8, 2]], M.glass); both(s => { plate(m, [[3, 2], [15, -11], [18, -21], [13, -18], [3, -12]], 0, 1.3, M.hull, s); plate(m, [[8, -5.5], [15, -12.5], [17.4, -20], [13.6, -17.6], [8, -13]], 0.4, 1.4, M.paint, s); m.rod([s * 17, 0, -18], [s * 17, 0, -4], 0.5, 0.25, M.dark, 5); lamp(m, s * 17.6, 0.8, -19, 0.9); nozzle(m, s * 3, 0.4, -14, 1.7); }); m.rod([0, 2.4, 6], [0, 0.9, 17], 0.45, 0.2, M.glow, 4); },
  m => { hull(m, [[-13, 5, 3.4, -3, 0.8], [-6, 6.4, 4.6, -3.6, 0.8], [8, 5.4, 4, -3, 0.8], [17, 3, 1.6, -1.6, 0.7]], M.hull); m.at([0, 3.4, 9], [0.32], () => m.box(5.4, 1.4, 4, M.glass)); m.at([0, 4.4, -4], [], () => m.box(5, 1.6, 9, M.dark, 0.8)); both(s => { hull(m, [[-17, 2.4, 2.4, -2.4, 0.7, s * 11.5], [-9, 3.4, 3.2, -3, 0.7, s * 11.5], [8, 3, 2.6, -2.4, 0.7, s * 11.5], [14, 1.3, 1, -1, 0.7, s * 11.5]], M.hull); m.at([s * 11.5, 3, -5], [], () => m.box(3, 0.6, 10, M.paint)); m.at([s * 7.6, -1, -3], [], () => m.box(5, 2.4, 6, M.dark)); m.rod([s * 11.5, 0, 12], [s * 11.5, 0, 20], 0.6, 0.45, M.dark, 5); nozzle(m, s * 11.5, 0, -16.5, 2.3); nozzle(m, s * 2.8, 0, -13, 1.7); lamp(m, s * 14.8, 0.6, -4, 0.9); }); m.at([0, 4.9, -9], [], () => m.box(4, 0.5, 1, M.glow)); },
  m => { m.at([0, 0.8, 0], [], () => m.ball(3.2, M.glow, 12)); hull(m, [[-21, 0.3, 0.5, 0], [-12, 3, 2.4, -2], [-4, 3.6, 3.4, -2.4], [0, 2, 2, -1.4]], M.hull); both(s => { const b = [[-13, 1.6, 1.4, -1, 0.5, s * 6], [-6, 3, 2.4, -1.8, 0.5, s * 11], [3, 2.8, 2.2, -1.6, 0.5, s * 12.4], [12, 1.8, 1.4, -1, 0.5, s * 9.4], [22, 0.2, 0.3, 0, 0.5, s * 3.4]]; hull(m, b, M.hull); m.chain(b.map(q => [q[5] - s * q[1] * 0.96, 0.4, q[0], q[0] > 20 ? 0.12 : 0.4]), M.glow, 5); plate(m, [[13, 2], [22, -15], [11, -7]], 0, 1, M.paint, s); m.rod([s * 3, 0, -2], [s * 10, 0, -2], 0.8, 0.6, M.dark, 5); nozzle(m, s * 7, 0, -12, 1.8); lamp(m, s * 21, 0.8, -13.5, 0.9); }); },
].map(make);

/* ---------- finished sessions and helpers: dark, adrift ---------- */
const hulks = [
  m => { hull(m, [[-22, 3.4, 3, -2.6], [-14, 5.4, 5, -3.6], [2, 4.6, 4.4, -3], [28, 0.4, 0.4, -0.4]], M.hull); hull(m, [[-14, 2, 7.6, 4], [-8, 2.4, 8.4, 4, 0.5], [0, 0.8, 5, 4]], M.hull); m.at([0, 6.8, -5], [0.4], () => m.box(3, 0.9, 1, M.glass)); both(s => { plate(m, [[4, -2], [17, -14], [20, -27], [14, -23], [4, -16]], 0, 1.5, M.hull, s); plate(m, [[9, -8], [17, -15.5], [19, -25], [14.5, -22], [9, -16]], 0.4, 1.6, M.paint, s); lamp(m, s * 19, 1, -24, 1.1); }); nozzle(m, 0, 0, -21, 2.8); },
  m => { hull(m, [[-20, 8, 3.4, -3.6, 0.84], [-14, 9.6, 4.4, -4.4, 0.84], [12, 8.6, 4, -3.6, 0.84], [25, 4.4, 1.6, -1.6, 0.8]], M.hull); m.at([-2, 4, -1], [], () => m.box(5.5, 0.8, 32, M.dark)); m.at([5, 4, -8], [], () => { m.box(5, 4.6, 9, M.hull, 0.84); m.at([0, 2.6, 4.2], [], () => m.box(3.8, 1, 0.8, M.glass)); }); both(s => { hull(m, [[-18, 2.6, 2.4, -2.4, 0.7, s * 14], [4, 2.6, 2.4, -2.4, 0.7, s * 14], [11, 1.2, 1, -1, 0.7, s * 14]], M.hull); m.at([s * 11, -1, -8], [], () => m.box(5, 2, 7, M.dark)); m.at([s * 14, 2.3, -6], [], () => m.box(2, 0.5, 13, M.paint)); lamp(m, s * 16.4, 0.6, -10, 1.1); nozzle(m, s * 4, 0, -19.5, 2.4); }); },
  m => { m.at([0, 0.6, 0], [], () => m.ball(3.6, M.glow, 12)); band(m, 6, -0.6, 1.6, M.hull, 1.4); hull(m, [[-28, 0.3, 0.6, 0], [-18, 3, 2.4, -2], [-9, 4, 3.6, -3], [-4, 2, 2, -1.6]], M.hull); both(s => { hull(m, [[-20, 1.6, 1.4, -1, 0.5, s * 6], [-9, 3.6, 2.8, -2, 0.5, s * 13], [3, 3.4, 2.6, -2, 0.5, s * 14.5], [16, 2, 1.6, -1, 0.5, s * 10], [28, 0.2, 0.3, 0, 0.5, s * 2.8]], M.hull); plate(m, [[15, -2], [25, -19], [13, -10]], 0, 1.2, M.paint, s); m.rod([s * 5, 0, 0], [s * 12, 0, 1], 0.7, 0.6, M.dark, 5); lamp(m, s * 24, 0.8, -17, 1); }); },
].map(make);
const drones = [
  m => { hull(m, [[-6, 1.7, 1.6, -1.2], [-2, 2.4, 2.4, -1.6], [10, 0.2, 0.2, -0.2]], M.hull); both(s => plate(m, [[1.6, 0], [7, -5], [8, -10], [5.5, -8], [1.6, -5]], 0, 0.8, M.paint, s)); lamp(m, 0, 2.4, -2, 0.9); },
  m => { hull(m, [[-6, 2.6, 2, -2, 0.8], [4, 2.6, 2, -1.8, 0.8], [8, 1.4, 0.8, -0.8, 0.8]], M.hull); both(s => { m.at([s * 5, -1, -2], [], () => m.box(2.4, 2.2, 9, M.hull, 0.8)); m.at([s * 3.4, -0.5, -2], [], () => m.box(2, 1, 3, M.dark)); }); m.at([0, 2, -2], [], () => m.box(2, 0.4, 4, M.paint)); lamp(m, 0, 2.2, 2.5, 0.9); },
  m => { m.at([0, 0.4, 0], [], () => m.ball(1.5, M.glow, 8)); both(s => { hull(m, [[-8, 0.5, 0.5, 0, 0.5, s * 2], [-3, 1.5, 1.2, -0.8, 0.5, s * 4.6], [4, 1.1, 0.8, -0.5, 0.5, s * 3.8], [10, 0.1, 0.1, 0, 0.5, s * 1]], M.hull); plate(m, [[5.5, -1], [8.5, -8], [4.5, -4]], 0, 0.7, M.paint, s); }); lamp(m, 0, 1.4, -4.5, 0.8); },
].map(make);

/* ---------- asteroids ---------- */
const rock = seed => make(m => {
  const n = 9, seg = 14, hit = Array.from({ length: 6 }, (_, i) => { const a = seedOf(seed + 'a' + i) * TAU, y = seedOf(seed + 'y' + i) * 2 - 1, r = Math.sqrt(1 - y * y); return [Math.sin(a) * r, y, Math.cos(a) * r, 0.3 + seedOf(seed + 'r' + i) * 0.4]; });
  const P = (i, s) => {
    const t = i / n * Math.PI, a = s % seg / seg * TAU, d = [Math.sin(t) * Math.sin(a), Math.cos(t), Math.sin(t) * Math.cos(a)], pole = i === 0 || i === n;
    let r = 1 + 0.16 * Math.sin(d[0] * 3.1 + seedOf(seed) * 9) + 0.13 * Math.sin(d[1] * 4 + d[2] * 3 + seedOf(seed + 'q') * 9) + (pole ? 0 : (seedOf(seed + ':' + i + ':' + s % seg) - 0.5) * 0.13);
    for (const h of hit) { const q = Math.hypot(d[0] - h[0], d[1] - h[1], d[2] - h[2]) / h[3]; if (q < 1) r -= (1 - q * q) * h[3] * 0.34; else if (q < 1.3) r += 0.03; }
    return [d[0] * r * 12.5, d[1] * r * 10, d[2] * r * 14.5];
  };
  for (let i = 0; i < n; i++) for (let s = 0; s < seg; s++) { const a = P(i, s), b = P(i, s + 1), c = P(i + 1, s + 1), d = P(i + 1, s); if (i) face(m, [a, b, c], [0, 0, 0], M.rock); if (i < n - 1) face(m, [a, c, d], [0, 0, 0], M.rock); }
});

/* ---------- the leviathan ---------- */
// It swims by bending: aux is 20 + how far along the body a point sits (0 nose, 1 tail).
const whale = make(m => {
  const along = p => 20 + Math.max(0, Math.min(1, (150 - p[2]) / 330));
  // A smooth body: ellipses along a curve through [z, half width, half height].
  const key = [[156, 2, 2], [150, 15, 9], [136, 28, 17], [108, 40, 26], [70, 46, 31], [25, 42, 29], [-25, 31, 22], [-75, 18, 14], [-120, 9, 8], [-165, 4, 3]], N = 40, seg = 22;
  const size = u => { const x = u * (key.length - 1), i = Math.min(key.length - 2, Math.floor(x)), f = x - i, q = n => key[Math.max(0, Math.min(key.length - 1, i + n))]; return [0, 1, 2].map(k => { const [a, b, c, d] = [q(-1)[k], q(0)[k], q(1)[k], q(2)[k]]; return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))); }); };
  const pt = (i, s) => { const [z, w, h] = size(i / N), a = s / seg * TAU, x = Math.sin(a), y = Math.cos(a); return [x * w, y * h * (y > 0 ? 0.92 : 1.05), z]; };
  const nm = (i, s) => { const a = pt(Math.min(N, i + 1), s), b = pt(Math.max(0, i - 1), s), c = pt(i, s + 1), d = pt(i, s - 1), n = norm(cross(a.map((v, k) => v - b[k]), c.map((v, k) => v - d[k]))), p = pt(i, s); return n[0] * p[0] + n[1] * p[1] < 0 ? n.map(v => -v) : n; };
  for (let i = 0; i < N; i++) for (let s = 0; s < seg; s++) for (const [a, b] of [[i, s], [i, s + 1], [i + 1, s + 1], [i, s], [i + 1, s + 1], [i + 1, s]]) { const p = pt(a, b); m.p(p, nm(a, b), 0, 0, M.skin, along(p)); }
  both(s => {
    for (const w of [[[34, 84], [70, 62], [106, 28], [130, -8], [141, -40], [126, -31], [98, -8], [66, 16], [34, 40]], [[0, -146], [20, -148], [48, -164], [66, -184], [76, -208], [56, -194], [30, -184], [0, -172]], [[16, -68], [38, -84], [54, -106], [60, -128], [42, -112], [13, -94]]]) {
      const P = w.map(([x, z]) => [x * s, -4 - Math.abs(x) * 0.12, z]), c = [P[0][0], -1e3, P[0][2]]; face(m, P, c, M.skin, along); face(m, P.map(p => [p[0], p[1] - 1.5, p[2]]), [c[0], 1e3, c[2]], M.skin, along);
      for (let i = 0; i < 9; i++) { const u = i / 8, a = P[0], b = P[w.length > 6 ? 4 : 3], q = a.map((v, k) => v + (b[k] - v) * u); m.limb(along(q), () => m.at([q[0], q[1] + 0.8, q[2] - 4 - u * 4], [], () => m.ball(1.9 - u * 1.1, M.spots, 6))); }
    }
    for (let i = 0; i < 26; i++) { const z = 132 - i * 10.5, w = z > 60 ? 45 - (z - 60) * 0.24 : 45 - (60 - z) * 0.215, x = Math.max(2.5, w * 0.52); m.limb(along([0, 0, z]), () => m.at([s * x, Math.max(3, w * 0.63), z], [], () => m.ball(1 + seedOf('w' + i) * 1.5, M.spots, 6))); }
  });
  for (let i = 0; i < 12; i++) { const z = 60 - i * 17; m.limb(along([0, 0, z]), () => m.rod([0, 26 - i * 1.9, z], [0, 34 - i * 1.9, z - 13], 3, 0.1, M.skin, 5)); }
});

/* ---------- scenery ---------- */
const barge = make(m => {
  hull(m, [[-17, 3.6, 3, -3, 0.7], [-10, 4, 3.6, -3, 0.7], [-8, 2, 2, -2], [13, 2, 1.6, -1.6], [15, 3, 2.6, -2, 0.7], [21, 1.4, 1, -1, 0.7]], M.hull); m.at([0, 2.4, 17], [0.3], () => m.box(2.6, 0.7, 1.6, M.glass));
  for (let i = 0; i < 4; i++) both(q => m.at([q * 3.9, 0, -5.4 + i * 5], [], () => m.box(4.2, 4.4, 4.2, (i * 3 + (q > 0)) % 4 === 1 ? M.paint : i % 2 ? M.dark : M.hull, 0.94, -2.2))); lamp(m, 0, 3.8, -13, 1); both(q => nozzle(m, q * 2, 0, -17, 1.6));
});

// Where the engines sit on each ship: [x, y, z, radius].
export const ENGINES = {
  hold: [[[0, 0.5, -76, 5], [-9.5, 0, -73, 3.8], [9.5, 0, -73, 3.8]], [[-8, -1, -70, 5.2], [8, -1, -70, 5.2], [-19, -1, -68, 3.6], [19, -1, -68, 3.6], [-40, 0, -65, 4.6], [40, 0, -65, 4.6]], [[-25, 0, -51, 4.4], [25, 0, -51, 4.4], [0, 0, -65, 4]]],
  post: [[[-3, 0.4, -16, 1.7], [3, 0.4, -16, 1.7]], [[-11.5, 0, -19, 2.3], [11.5, 0, -19, 2.3], [-2.8, 0, -15, 1.7], [2.8, 0, -15, 1.7]], [[-7, 0, -14, 1.8], [7, 0, -14, 1.8]]],
};
// Numbered by tool: 0 Claude Code, 1 OpenCode, 2 spare.
export const models = Object.fromEntries([...[['hold', capitals], ['post', crafts], ['keep', hulks], ['tent', drones]].flatMap(([n, l]) => l.map((v, i) => [n + i, v])), ['rock0', rock('ka')], ['rock1', rock('bo')], ['rock2', rock('ti')], ['whale', whale], ['barge', barge]]);
