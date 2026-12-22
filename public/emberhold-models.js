// Every building, figure, tree and beast in Emberhold, modelled in code. Units are roughly screen pixels at 1x.
import { TAU, seedOf } from './gl.js';
import { norm, cross, make, around } from './model.js';

export const M = { stone: 0, wood: 1, roof: 2, cloth: 3, metal: 4, skin: 5, bone: 6, window: 7, leaf: 8, rock: 9, dark: 10, orb: 11, robe: 12, hide: 13, wing: 14 };
/* ---------- pieces ---------- */
const crenels = (m, len, h, thick, axis) => { const n = Math.max(2, Math.round(len / 7)); for (let i = 0; i < n; i++) { const o = (i + 0.5) / n * len - len / 2; m.at(axis ? [0, h, o] : [o, h, 0], [], () => m.box(axis ? thick : len / n * 0.58, 4, axis ? len / n * 0.58 : thick, M.stone)); } };
const windowLit = (m, x, y, z, w = 2.2, h = 4.5, ry = 0) => m.at([x, y, z], [0, ry], () => m.box(w, h, 0.8, M.window));
const banner = (m, x, y, z, w, h) => { m.rod([x, y - h - 4, z], [x, y + 2, z], 0.6, 0.5, M.wood, 5); for (let i = 0; i < 5; i++) { const a = i / 5, b = (i + 1) / 5; m.sheet([x + a * w, y - h * (1 - a * 0.12), z], [x + b * w, y - h * (1 - b * 0.12), z], [x + b * w, y, z], [x + a * w, y, z], M.cloth, [30 + a, 30 + b, 30 + b, 30 + a]); } };
const brazier = (m, x, y, z) => m.at([x, y, z], [], () => { m.rod([0, 0, 0], [0, 6, 0], 0.7, 0.9, M.metal, 5); m.lathe([[1, 6], [2.8, 8.6], [2.2, 8.6], [0, 7.4]], 8, M.metal); });
const squareTower = (m, x, z, w, h) => m.at([x, 0, z], [], () => {
  m.box(w, h, w, M.stone, 0.93); m.box(w * 1.1, 3, w * 1.1, M.stone, 1, h); m.box(w * 0.8, 0.4, w * 0.8, M.dark, 1, h + 3);
  for (const s of [-1, 1]) { m.at([0, 0, s * w * 0.5], [], () => crenels(m, w * 1.1, h + 3, 2.4, 0)); m.at([s * w * 0.5, 0, 0], [], () => crenels(m, w * 1.1, h + 3, 2.4, 1)); }
  windowLit(m, 0, h * 0.55, w * 0.47); windowLit(m, w * 0.47, h * 0.55, 0, 2.2, 4.5, TAU / 4);
});
const roundTower = (m, x, z, r, h, cone) => m.at([x, 0, z], [], () => {
  m.lathe([[r * 1.16, 0], [r, 5], [r * 0.92, h - 5], [r * 1.18, h - 1], [r * 1.18, h + 2]], 14, M.stone);
  m.lathe([[r * 1.42, h + 1], [r * 0.95, h + cone * 0.3], [r * 0.42, h + cone * 0.68], [0, h + cone]], 14, M.roof);
  m.rod([0, h + cone - 1, 0], [0, h + cone + 5, 0], 0.4, 0.1, M.metal, 4);
  for (const [a, y] of [[0, 0.62], [0.9, 0.4], [-0.9, 0.7], [0.1, 0.3]]) windowLit(m, Math.sin(a) * r * 0.96, h * y, Math.cos(a) * r * 0.96, 1.8, 4, a);
});
const log = (m, x, z, h, r, lean) => m.at([x, 0, z], [Math.cos(lean[0]) * lean[1], 0, -Math.sin(lean[0]) * lean[1]], () => m.lathe([[r, 0], [r * 0.9, h * 0.8], [0, h]], 6, M.wood));
const skull = m => { m.ball(3.2, M.bone, 9, 0.95); m.at([0, -2.4, 1.6], [], () => m.box(3, 2.4, 2.6, M.bone)); for (const s of [-1, 1]) { m.at([s * 1.3, 0.1, 2.5], [], () => m.box(1.2, 1.3, 1, M.orb)); m.chain([[s * 2.6, 1.4, 0, 1], [s * 6, 3, 0, 0.8], [s * 7.5, 7, 1, 0.1]], M.bone, 6); } };
const dais = (m, r, h) => m.lathe([[r + 2.5, 0], [r + 2.5, h * 0.5], [r, h * 0.5], [r, h], [0, h]], 24, M.stone);

/* ---------- strongholds: one per working session ---------- */
const holds = [
  m => { // The wizards' sanctum
    dais(m, 25, 3);
    m.lathe([[63, 0], [61, 14], [61, 17], [56, 17], [56, 0]], 7, M.stone, { arc: [TAU / 16, TAU * 15 / 16], flat: true });
    for (let i = 1; i < 8; i++) if (i % 2) roundTower(m, Math.sin(i * TAU / 8) * 59, Math.cos(i * TAU / 8) * 59, 7.5, i === 3 || i === 5 ? 38 : 28, 22);
    roundTower(m, 0, -50, 13, 56, 36); roundTower(m, -17, -45, 6, 38, 18); roundTower(m, 16, -47, 5, 46, 16);
    around(6, 33, ([x, , z], a) => m.at([x, 0, z], [0.08, a, 0.05], () => { m.box(5, 13, 3, M.stone, 0.7); m.at([0, 4.5, 1.5], [], () => m.box(1.1, 5, 0.6, M.orb)); }), TAU / 12);
    banner(m, -28, 32, 58, 9, 17); banner(m, 20, 32, 58, 9, 17);
  },
  m => { // The knights' castle
    dais(m, 25, 3);
    for (const s of [-1, 1]) {
      m.at([s * 52, 0, 0], [], () => { m.box(7, 18, 100, M.stone); m.at([s * 2.6, 0, 0], [], () => crenels(m, 88, 18, 2.2, 1)); });
      m.at([s * 32, 0, 52], [], () => { m.box(36, 18, 7, M.stone); m.at([0, 0, 2.6], [], () => crenels(m, 34, 18, 2.2, 0)); });
      squareTower(m, s * 52, 52, 18, 30); squareTower(m, s * 52, -52, 18, 34); squareTower(m, s * 13, 54, 11, 25);
    }
    m.at([0, 0, -52], [], () => { m.box(100, 18, 7, M.stone); crenels(m, 88, 18, 2.2, 0); });
    m.at([0, 13, 54], [], () => m.box(16, 9, 8, M.stone)); m.at([0, 0, 53], [], () => m.box(14, 13, 3, M.dark));
    for (let i = -2; i < 3; i++) m.rod([i * 2.8, 0, 56], [i * 2.8, 13, 56], 0.45, 0.45, M.metal, 4);
    m.at([0, 0, -42], [], () => {
      m.box(46, 44, 26, M.stone, 0.96); m.at([0, 0, 12.6], [], () => crenels(m, 44, 44, 2.4, 0)); m.at([0, 0, -12.6], [], () => crenels(m, 44, 44, 2.4, 0));
      m.lathe([[19, 44], [13, 52], [0, 60]], 4, M.roof, { flat: true });
      for (const x of [-15, -5, 5, 15]) for (const y of [14, 28]) windowLit(m, x, y, 13 - y * 0.012, 2.6, 6);
    });
    squareTower(m, -24, -40, 11, 54); squareTower(m, 24, -40, 11, 54);
    banner(m, -24, 78, -40, 13, 11); banner(m, 24, 78, -40, 13, 11);
  },
  m => { // The orcs' warcamp
    dais(m, 23, 2);
    const n = 40; for (let i = 2; i < n - 1; i++) { const a = i / n * TAU, r = seedOf('log' + i); log(m, Math.sin(a) * 58, Math.cos(a) * 58, 19 + r * 9, 3.4, [a, 0.1 + r * 0.12]); if (i % 3 === 0) m.rod([Math.sin(a) * 59, 6, Math.cos(a) * 59], [Math.sin(a) * 74, 15, Math.cos(a) * 74], 1.5, 0.1, M.wood, 5); }
    for (const s of [-1, 1]) {
      m.chain([[s * 15, 0, 60, 4.5], [s * 21, 16, 62, 3.8], [s * 17, 30, 62, 2.6], [s * 7, 39, 61, 0.2]], M.bone, 9);
      m.at([s * 44, 0, -30], [], () => {
        for (const [x, z] of [[-6, -6], [6, -6], [6, 6], [-6, 6]]) m.rod([x * 1.3, 0, z * 1.3], [x, 34, z], 1.4, 1.2, M.wood, 5);
        m.box(17, 2, 17, M.wood, 1, 30); m.lathe([[14, 40], [6, 47], [0, 57]], 6, M.hide, { flat: true }); windowLit(m, 0, 33, 6, 7, 4);
        m.at([0, 27, 10], [], () => skull(m));
      });
    }
    m.at([0, 0, -42], [], () => {
      m.lathe([[27, 0], [22, 13], [9, 36], [3, 46]], 9, M.hide, { flat: true }); around(5, 1, (_, a) => m.rod([Math.sin(a) * 6, 34, Math.cos(a) * 6], [-Math.sin(a) * 8, 60, -Math.cos(a) * 8], 1, 0.4, M.wood, 5));
      m.at([0, 0, 21], [-0.3], () => m.box(11, 17, 3, M.window, 0.5)); m.at([0, 26, 17], [], () => skull(m));
    });
    for (const s of [-1, 1]) banner(m, s * 31 - 4, 40, 44, 12, 19);
    around(9, 7, ([x, , z]) => m.at([x - 36, 0, z + 2], [], () => m.ball(2.4, M.rock, 6)));
    for (let i = 0; i < 5; i++) m.rod([-36 + Math.sin(i * 1.3) * 6, 0, 2 + Math.cos(i * 1.3) * 6], [-36, 7, 2], 1.1, 0.8, M.wood, 5);
  },
].map(f => make(m => { f(m); for (const s of [-1, 1]) { brazier(m, s * 31, 0, 27); brazier(m, s * 15, 0, 72); } }));

/* ---------- outposts: one per working helper ---------- */
const posts = [
  m => { dais(m, 21, 6); around(7, 27, ([x, , z], a, i) => { if (Math.abs(a - Math.PI) > 2.6) return; m.at([x, 0, z], [0.1, a, seedOf('s' + i) * 0.2 - 0.1], () => { m.box(6, 17 + seedOf('h' + i) * 9, 3.6, M.stone, 0.66); m.at([0, 6, 1.6], [], () => m.box(1.2, 7, 0.7, M.orb)); }); }, 0); },
  m => { m.box(36, 11, 36, M.stone, 0.94); m.box(38, 2, 38, M.stone, 1, 11); m.box(31, 0.5, 31, M.dark, 1, 13); for (const s of [-1, 1]) { m.at([s * 17.8, 0, 0], [], () => crenels(m, 38, 13, 2.4, 1)); m.at([0, 0, -17.8], [], () => crenels(m, 38, 13, 2.4, 0)); squareTower(m, s * 17, -17, 9, 25); } for (let i = 0; i < 4; i++) m.at([0, 0, 28 - i * 3], [], () => m.box(13, 3 + i * 3, 3, M.stone)); banner(m, 17, 46, -17, 11, 9); },
  m => { around(12, 18, ([x, , z], a) => m.rod([x * 1.12, 0, z * 1.12], [x, 10, z], 1.6, 1.5, M.wood, 5)); m.lathe([[21, 7], [21, 10], [0, 10]], 12, M.wood, { flat: true }); around(10, 21, ([x, , z], a) => { if (Math.abs(a) < 0.5 || a > 5.8) return; m.rod([x, 4, z], [x * 1.5, 17, z * 1.5], 1.5, 0.1, M.wood, 5); }); m.rod([0, 0, -21], [0, 40, -23], 1.3, 0.9, M.wood, 6); m.at([0, 40, -21], [], () => skull(m)); banner(m, 13, 34, -16, 10, 14); },
].map(f => make(m => { f(m); for (const s of [-1, 1]) brazier(m, s * 25, 0, 23); }));
export const POST_LIFT = [6, 10, 13.5], HOLD_LIFT = [3, 2, 3];

/* ---------- finished sessions and helpers: quiet, snowed-in ---------- */
const keeps = [
  m => { roundTower(m, 0, -4, 10, 22, 17); m.lathe([[21, 0], [20, 7], [17, 7], [17, 0]], 9, M.stone, { arc: [0.7, TAU - 0.7], flat: true }); },
  m => { squareTower(m, 0, -4, 19, 21); for (const s of [-1, 1]) m.at([s * 18, 0, 4], [], () => m.box(4, 8, 24, M.stone)); m.at([0, 0, -17], [], () => m.box(38, 8, 4, M.stone)); },
  m => { m.lathe([[17, 0], [13, 9], [5, 23], [2, 29]], 8, M.hide, { flat: true }); around(4, 1, (_, a) => m.rod([Math.sin(a) * 4, 22, Math.cos(a) * 4], [-Math.sin(a) * 5, 38, -Math.cos(a) * 5], 0.8, 0.3, M.wood, 4)); m.at([0, 0, 13], [-0.3], () => m.box(6, 9, 2, M.window, 0.5)); for (let i = 3; i < 15; i++) log(m, Math.sin(i / 18 * TAU) * 21, Math.cos(i / 18 * TAU) * 21, 10 + (i * 7 % 5), 1.9, [i / 18 * TAU, 0.12]); },
].map(make);
const tent = mat => m => { for (const s of [-1, 1]) m.sheet([s * 8, 0, 9], [s * 8, 0, -9], [0, 12, -8], [0, 12, 8], mat, [0, 0, 0, 0]); m.sheet([-8, 0, -9], [8, 0, -9], [0, 12, -8], [0, 12, -8], M.hide, [0, 0, 0, 0]); m.sheet([-5, 0, 8.6], [5, 0, 8.6], [0, 9, 7.8], [0, 9, 7.8], M.window, [0, 0, 0, 0]); m.rod([0, 0, 9], [0, 14, 8], 0.6, 0.5, M.wood, 4); m.sheet([0, 11.6, 8], [0, 11.6, -8], [0.8, 12.2, -8], [0.8, 12.2, 8], M.cloth, [0, 0, 0, 0]); };
const tents = [tent(M.robe), tent(M.cloth), m => { m.lathe([[10, 0], [7, 7], [1.5, 15]], 6, M.hide, { flat: true }); m.at([0, 0, 8], [-0.4], () => m.box(4, 6, 1.4, M.window, 0.5)); m.rod([1, 12, 0], [-3, 20, 0], 0.5, 0.2, M.bone, 4); }].map(make);

/* ---------- the little guys ---------- */
const eyes = (m, y, z, gap) => { for (const s of [-1, 1]) m.at([s * gap, y, z], [], () => m.box(1, 0.7, 0.8, M.orb)); };
const figures = [
  m => { // Wizard: hooded in shadow under a bent hat, staff in one hand, open book in the other
    m.lathe([[11.5, 0], [9.6, 3], [7.4, 11], [5.6, 19], [6.6, 24], [3.4, 27.5]], 16, M.robe, { smooth: true }); m.lathe([[11.9, 0], [10.6, 2.4]], 16, M.cloth);
    m.lathe([[8.6, 19.5], [8, 23.5], [3.4, 28.4]], 14, M.cloth, { smooth: true }); m.lathe([[6.4, 15], [6.3, 16.8]], 14, M.metal);
    m.at([0, 30, 0.4], [], () => m.ball(3.5, M.skin)); m.chain([[0, 28.6, 2.6, 2.7], [0, 23.5, 5, 2], [0, 17, 6.4, 0.2]], M.bone, 7); eyes(m, 30.6, 3.4, 1.3);
    m.at([0, 0, -0.4], [], () => { m.lathe([[0, 31], [9.4, 31.2], [9, 32], [4.4, 33.2]], 18, M.robe); m.lathe([[4.7, 32.8], [4.4, 34.8]], 14, M.cloth); m.lathe([[4.4, 33.2], [2.7, 39.5], [1.5, 44]], 14, M.robe, { smooth: true }); m.chain([[0, 43.6, 0, 1.5], [1, 47, -1.8, 0.9], [3.2, 48.4, -3.6, 0.1]], M.robe); });
    m.limb(1, () => { m.chain([[6, 24, 0, 2.8], [9.5, 18.5, 3.5, 3], [11, 18.8, 8, 3.8]], M.robe, 9); m.at([11.4, 19, 9.4], [], () => m.ball(1.7, M.skin, 7)); m.rod([12, 1, 9], [12, 41, 10], 0.8, 0.9, M.wood); m.chain([[12, 40, 10, 0.9], [9.6, 43.5, 10, 0.7], [11, 47.5, 10, 0.2]], M.wood, 5); m.chain([[12, 40, 10, 0.9], [14.6, 43, 10, 0.7], [14, 47, 10, 0.2]], M.wood, 5); m.at([12.1, 44, 10], [], () => m.ball(2.3, M.orb)); });
    m.limb(2, () => { m.chain([[-6, 24, 0, 2.8], [-9.5, 18.5, 4, 3], [-8, 19, 8.5, 3.6]], M.robe, 9); m.at([-6.5, 20.6, 11], [-0.35, 0.25], () => { m.box(9, 1.2, 6.6, M.dark); m.box(8, 0.5, 5.8, M.window, 1, 1.2); }); });
    for (let i = 0; i < 4; i++) m.sheet([-7 - i * 0.7, 23 - i * 6, -4 - i * 1.4], [7 + i * 0.7, 23 - i * 6, -4 - i * 1.4], [7.7 + i * 0.7, 17 - i * 6, -5.4 - i * 1.4], [-7.7 - i * 0.7, 17 - i * 6, -5.4 - i * 1.4], M.cloth, [0, 0, 0, 0]);
  },
  m => { // Knight: full plate, tabard, kite shield and a long sword with a lit edge
    for (const s of [-1, 1]) { m.chain([[s * 3.2, 0.8, 0, 2.5], [s * 3.4, 8, 0.6, 2.3], [s * 2.8, 14, 0, 3.2]], M.metal, 9); m.at([s * 3.3, 0, 1.6], [], () => m.box(4, 2.6, 7, M.metal, 0.8)); m.at([s * 3.4, 8, 2], [], () => m.ball(1.8, M.metal, 7)); }
    m.lathe([[6.8, 5], [5, 13.5], [6.2, 20], [6.2, 24], [3, 27]], 14, M.cloth, { smooth: true }); m.lathe([[5.5, 13], [5.5, 14.8]], 14, M.dark); m.lathe([[6.6, 19], [6.7, 24], [3.4, 27.4]], 14, M.metal, { smooth: true });
    m.lathe([[3.6, 26.4], [4.4, 29], [4.3, 32.6], [2.8, 35.6], [0, 36.6]], 12, M.metal, { smooth: true }); m.at([0, 30.6, 3.7], [], () => { m.box(6, 1, 1.6, M.dark); m.box(0.8, 5, 1.8, M.metal, 1, -3.4); }); eyes(m, 30.8, 4.2, 1.3);
    m.chain([[0, 36, 0.6, 1], [0, 40.5, -1.6, 2.2], [0, 38, -7, 1.9], [0, 31, -9, 0.2]], M.cloth, 7);
    for (const s of [-1, 1]) m.at([s * 8, 24.4, 0], [], () => m.ball(3.2, M.metal, 10, 0.85));
    m.limb(1, () => { m.chain([[8, 24, 0, 2.3], [10.4, 17.5, 1.5, 2.2], [10.6, 17, 8, 1.9]], M.metal, 8); m.at([10.6, 17.2, 9], [], () => m.ball(2, M.metal, 7)); m.rod([10.6, 14, 8.2], [10.6, 20, 9.8], 0.8, 0.8, M.dark, 6); m.at([10.6, 20, 9.8], [0.26], () => { m.box(8, 1.2, 1.6, M.metal); m.box(2.6, 27, 0.8, M.metal, 0.5, 1); m.box(0.7, 24, 1.1, M.orb, 0.6, 2); }); });
    m.limb(2, () => { m.chain([[-8, 24, 0, 2.3], [-10.6, 18, 2, 2.2], [-9.5, 17, 6, 1.9]], M.metal, 8); m.at([-10, 7.5, 8.4], [0, -0.35], () => { m.lathe([[0.4, 0], [4.6, 7], [6.4, 14], [5.8, 19.5], [0, 20.5]], 4, M.metal, { arc: [-0.8, 0.8] }); m.at([0, 0, 0.7], [], () => m.lathe([[0.2, 1.6], [3.9, 7.6], [5.6, 14], [5, 18.4], [0, 19.2]], 4, M.cloth, { arc: [-0.8, 0.8] })); m.at([0, 11.5, 7], [], () => m.ball(1.6, M.metal, 7)); }); });
    for (let i = 0; i < 4; i++) m.sheet([-7 - i, 25 - i * 5.6, -3.4 - i * 1.7], [7 + i, 25 - i * 5.6, -3.4 - i * 1.7], [8 + i, 19.4 - i * 5.6, -5.1 - i * 1.7], [-8 - i, 19.4 - i * 5.6, -5.1 - i * 1.7], M.robe, [0, 0, 0, 0]);
  },
  m => { // Orc: hunched, horned, tusked, with a two-headed axe
    for (const s of [-1, 1]) { m.chain([[s * 5.4, 0.8, 1, 3.2], [s * 5.8, 6.5, 1.8, 3], [s * 4, 12.5, 0, 4.2]], M.skin, 9); m.at([s * 5.6, 0, 2.6], [], () => m.box(5.4, 3, 8.4, M.dark, 0.8)); m.lathe([[0, 0]], 1, M.dark); m.rod([s * 5.5, 2.5, 1.2], [s * 5.7, 5.4, 1.6], 3.6, 3.7, M.hide, 8); }
    m.at([0, 0, 0], [], () => m.lathe([[7.4, 10], [8.6, 14], [11.4, 21.5], [9.4, 26], [4, 28.5]], 14, M.skin, { smooth: true })); m.lathe([[8.6, 10.4], [8.8, 13.6]], 14, M.dark); m.at([0, 11.8, 8.4], [], () => m.ball(2, M.bone, 8));
    m.sheet([-4.4, 12, 8.8], [4.4, 12, 8.8], [3.6, 2.5, 9.6], [-3.6, 2.5, 9.6], M.cloth, [0, 0, 0, 0]); m.sheet([-6, 12, -8.4], [6, 12, -8.4], [5, 1.5, -9.6], [-5, 1.5, -9.6], M.hide, [0, 0, 0, 0]);
    m.rod([-10, 25, 2], [8, 13.6, 8.6], 1.3, 1.3, M.dark, 5);
    m.at([0, 29, 5], [], () => { m.ball(4.6, M.skin, 11, 0.95); m.at([0, -3.2, 1.8], [], () => m.box(6, 3.6, 5, M.skin, 0.8)); eyes(m, 0.6, 4.1, 1.7); for (const s of [-1, 1]) { m.rod([s * 2.2, -1.6, 4], [s * 2.8, 2.6, 5.2], 0.9, 0.1, M.bone, 6); m.chain([[s * 3.6, 2.6, -0.4, 1.7], [s * 8.4, 4.4, -0.4, 1.4], [s * 10.4, 9.6, 1.4, 0.1]], M.bone, 7); m.rod([s * 4, 0, -0.5], [s * 7.4, 1.6, -2], 1.2, 0.1, M.skin, 5); } m.lathe([[4.9, 1.6], [4.4, 3.6], [2.6, 5.2], [0, 6]], 10, M.metal); });
    for (const s of [-1, 1]) m.at([s * 11.6, 24.4, 0], [], () => { m.ball(5, M.metal, 10, 0.8); for (const [x, z] of [[0, 0], [2.4, 2], [2.4, -2]]) m.rod([s * x, 2, z], [s * (x * 1.6 + 1), 8, z * 1.5], 1.1, 0.05, M.bone, 5); });
    m.limb(1, () => { m.chain([[11.4, 23, 0, 3.6], [14.6, 15.5, 2.4, 3.3], [13.4, 14, 9, 2.9]], M.skin, 9); m.rod([14.2, 14.4, 5], [13.5, 14, 8.4], 3.7, 3.4, M.hide, 8); m.at([13.4, 14, 10.4], [], () => m.ball(3, M.skin, 8)); m.rod([13.4, 2, 9.4], [13.4, 41, 12.6], 1, 1, M.wood, 6); m.at([13.4, 34, 12], [0.08], () => { for (const s of [-1, 1]) { m.sheet([s * 0.8, -3, 0], [s * 9.6, -7.5, 0], [s * 11.6, 0, 0], [s * 0.8, 3, 0], M.metal, [0, 0, 0, 0]); m.sheet([s * 0.8, -3, 0], [s * 11.6, 0, 0], [s * 9.6, 7.5, 0], [s * 0.8, 3, 0], M.metal, [0, 0, 0, 0]); m.rod([s * 9.7, -7, 0], [s * 11.5, 0, 0], 0.5, 0.5, M.orb, 4); m.rod([s * 11.5, 0, 0], [s * 9.7, 7, 0], 0.5, 0.5, M.orb, 4); } }); });
    m.limb(2, () => { m.chain([[-11.4, 23, 0, 3.6], [-15, 16, 1.6, 3.3], [-13.6, 11, 6, 2.9]], M.skin, 9); m.rod([-14.6, 14.2, 3], [-13.8, 11.8, 5.4], 3.8, 3.4, M.hide, 8); m.at([-13.4, 9.6, 7], [], () => m.ball(3.1, M.skin, 8)); });
  },
].map(make);

/* ---------- land ---------- */
// Firs: tiers of drooping boughs, each a small ridge that sheds snow to both sides.
const pine = (h, w, tiers, seed) => make(m => {
  m.rod([0, 0, 0], [0, h * 0.9, 0], w * 0.11, 0.2, M.wood, 5);
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1), y = h * (0.13 + t * 0.68), r = w * (1.04 - t * 0.80), n = 9 - Math.round(t * 3);
    for (let b = 0; b < n; b++) {
      const a = (b + (i % 2) * 0.5 + seedOf(seed + 'a' + i + b) * 0.35) / n * TAU, R = r * (0.78 + seedOf(seed + 'r' + i + b) * 0.36), g = TAU / n * 0.52;
      const P = (ang, q, yy) => [Math.sin(ang) * q, yy, Math.cos(ang) * q], top = [0, y + h * 0.17, 0], tip = P(a, R, y - h * 0.045), mid = P(a, R * 0.5, y + h * 0.075), l = P(a - g, R * 0.60, y - h * 0.035), q = P(a + g, R * 0.60, y - h * 0.035);
      for (const f of [[top, l, mid], [top, mid, q], [mid, l, tip], [mid, tip, q]]) { let k = norm(cross(f[1].map((v, c) => v - f[0][c]), f[2].map((v, c) => v - f[0][c]))); if (k[1] < 0) k = k.map(v => -v); for (const v of f) m.p(v, k, Math.hypot(v[0], v[2]) / w, v[1], M.leaf); }
    }
  }
});
const boulder = seed => make(m => { const n = 5, seg = 7, r = (i, s) => 0.72 + seedOf(seed + ':' + i + ':' + s % seg) * 0.5, P = (i, s) => { const a = s / seg * TAU, t = i / n, w = Math.cos(t * TAU / 4) * 17 * r(i, s); return [Math.sin(a) * w, Math.sin(t * TAU / 4) * 23 * (0.8 + r(i, s) * 0.3), Math.cos(a) * w * 0.8]; };
  for (let i = 0; i < n; i++) for (let s = 0; s < seg; s++) for (const t of [[P(i, s), P(i, s + 1), P(i + 1, s + 1)], [P(i, s), P(i + 1, s + 1), P(i + 1, s)]]) { let q = cross([t[1][0] - t[0][0], t[1][1] - t[0][1], t[1][2] - t[0][2]], [t[2][0] - t[0][0], t[2][1] - t[0][1], t[2][2] - t[0][2]]); if (Math.hypot(...q) < 1e-6) continue; q = norm(q); for (const p of t) m.p(p, q, p[0] + p[2], p[1], M.rock); } });

const dragon = make(m => { // Faces +z. Wing corners carry how far out they are, so the tips beat hardest.
  m.chain([[0, 0, -78, 0.2], [0, 1, -58, 1.6], [0, 2, -38, 3.2], [0, 2, -20, 6], [0, 2, -4, 8.4], [0, 3, 10, 7], [0, 5, 22, 4.2], [0, 7, 34, 3.2], [0, 7, 42, 3.4], [0, 5.6, 53, 1.7]], M.dark, 9);
  for (let i = 0; i < 9; i++) m.rod([0, 6 + Math.min(4, i), -44 + i * 8], [0, 11 + Math.min(5, i * 1.3), -49 + i * 8], 1.4, 0.05, M.bone, 4);
  for (const s of [-1, 1]) {
    m.chain([[s * 2, 9, 40, 1.2], [s * 4, 12, 33, 0.9], [s * 4.4, 13, 26, 0.1]], M.bone, 5); m.at([s * 2.2, 8.6, 45], [], () => m.ball(0.9, M.orb, 5));
    m.sheet([0, 0, -78], [s * 7, 0, -72], [s * 2, 0, -64], [0, 0, -66], M.wing, [0, 0, 0, 0]);
    const root = [s * 6, 4, 10], back = [s * 6, 2, -16], el = [s * 30, 10, 18], wr = [s * 54, 9, 26], tips = [[s * 96, 2, 6], [s * 78, 2, -22], [s * 52, 2, -34], [s * 26, 2, -30]], w = p => 20 + Math.min(1, Math.abs(p[0]) / 96);
    const face = (a, b, c, d) => m.sheet(a, b, c, d, M.wing, [a, b, c, d].map(w));
    const seg = (a, b, r0, r1) => { const N = 4; for (let i = 0; i < N; i++) { const L = t => a.map((x, k) => x + (b[k] - x) * t), p = L(i / N), q = L((i + 1) / N); m.limb(w(L((i + 0.5) / N)), () => m.rod(p, q, r0 + (r1 - r0) * i / N, r0 + (r1 - r0) * (i + 1) / N, M.dark, 5)); } };
    const sag = (a, b) => [(a[0] + b[0]) / 2 * 0.94, 1, (a[2] + b[2]) / 2 + 7];
    face(root, el, tips[3], back); face(el, wr, tips[2], tips[3]); face(wr, tips[1], sag(tips[1], tips[2]), tips[2]); face(wr, tips[0], sag(tips[0], tips[1]), tips[1]);
    seg(root, el, 2.6, 2); seg(el, wr, 2, 1.5); for (const t of tips.slice(0, 3)) seg(wr, t, 1.1, 0.2); seg(el, tips[3], 1.1, 0.2);
  }
});

// Numbered by tool: 0 Claude Code (wizards), 1 OpenCode (orcs), 2 spare (knights).
export const models = {
  hold0: holds[0], hold1: holds[2], hold2: holds[1], post0: posts[0], post1: posts[2], post2: posts[1], keep0: keeps[0], keep1: keeps[2], keep2: keeps[1],
  tent0: tents[0], tent1: tents[2], tent2: tents[1], fig0: figures[0], fig1: figures[2], fig2: figures[1],
  pine0: pine(46, 16, 6, 'x'), pine1: pine(60, 16, 7, 'y'), pine2: pine(31, 13, 5, 'z'), rock0: boulder('a'), rock1: boulder('b'), dragon,
};
