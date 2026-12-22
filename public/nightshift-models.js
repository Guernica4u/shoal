// Every building in Nightshift, modelled in code. Units are roughly screen pixels at 1x.
import { TAU } from './gl.js';
import { make, around } from './model.js';

export const M = { wall: 0, glass: 1, plain: 2, neon: 3, metal: 4 };

/* ---------- pieces ---------- */
// A thin line of neon running round the edge of a roof.
const trim = (m, w, d, y, t = 1.1) => m.at([0, y, 0], [], () => {
  for (const s of [-1, 1]) { m.at([0, 0, s * d / 2], [], () => m.box(w + t, t, t, M.neon)); m.at([s * w / 2, 0, 0], [], () => m.box(t, t, d + t, M.neon)); }
});
const block = (m, w, h, d, y, mat, lit = true) => { m.box(w, h, d, mat, 1, y); if (lit) trim(m, w, d, y + h); };
const vents = (m, y, ...list) => { for (const [x, z, w, h, d] of list) m.at([x, y, z], [], () => m.box(w, h, d, M.plain)); };
const mast = (m, x, z, y, h, r = 0.7) => { m.rod([x, y, z], [x, y + h, z], r, r * 0.4, M.metal, 5); m.at([x, y + h, z], [], () => m.ball(1.5, M.neon, 6)); };
const hexagon = { flat: true };

/* ---------- towers: one per working session ---------- */
const holds = [
  m => { // Claude Code: a stepped spire
    block(m, 66, 9, 58, 0, M.plain); block(m, 44, 52, 38, 9, M.wall); block(m, 31, 34, 27, 61, M.wall); block(m, 18, 22, 16, 95, M.glass);
    for (const s of [-1, 1]) { m.at([s * 22, 9, 19], [], () => m.box(1.2, 52, 1.2, M.neon)); m.at([s * 15.5, 61, 13.5], [], () => m.box(1, 34, 1, M.neon)); }
    vents(m, 9, [-27, 20, 7, 4, 9], [27, -12, 7, 5, 12]); mast(m, 0, 0, 117, 26, 1);
  },
  m => { // OpenCode: twin slabs joined by bridges
    block(m, 66, 9, 54, 0, M.plain);
    m.at([-15, 0, 0], [], () => { block(m, 20, 106, 36, 9, M.glass); vents(m, 115, [0, -8, 9, 4, 10]); mast(m, 0, 9, 115, 15); });
    m.at([15, 0, 0], [], () => { block(m, 20, 82, 36, 9, M.glass); vents(m, 91, [0, 6, 10, 4, 10]); });
    for (const y of [36, 62]) m.at([0, y, 4], [], () => { m.box(12, 5, 11, M.plain); m.at([0, 1.6, 5.6], [], () => m.box(12, 1.6, 0.8, M.neon)); });
  },
  m => { // Spare: a six-sided keep with a crown
    m.lathe([[38, 0], [38, 9], [0, 9]], 6, M.plain, hexagon); m.lathe([[38.6, 8], [38.6, 9.4], [36.8, 9.4]], 6, M.neon, hexagon);
    m.lathe([[25, 9], [20, 58], [24, 92], [0, 92]], 6, M.wall, hexagon); m.lathe([[25, 91], [25, 92.6], [23, 92.6]], 6, M.neon, hexagon); m.lathe([[21, 57], [21, 58.6], [20, 58.6]], 6, M.neon, hexagon);
    m.lathe([[13, 92], [10, 106], [0, 106]], 6, M.glass, hexagon);
    around(6, 23, ([x, , z], a) => m.at([x, 90, z], [-0.1, a, 0], () => { m.box(3, 18, 3, M.metal, 0.2); m.at([0, 3, 1.8], [], () => m.box(0.9, 12, 0.7, M.neon, 0.4)); }), TAU / 12);
    mast(m, 0, 0, 106, 18, 1);
  },
];

/* ---------- smaller buildings: one per working helper ---------- */
const posts = [
  m => { block(m, 36, 5, 32, 0, M.plain); block(m, 24, 32, 21, 5, M.wall); block(m, 14, 18, 13, 37, M.glass); mast(m, 0, 0, 55, 10); },
  m => { block(m, 36, 5, 30, 0, M.plain); m.at([-7, 0, 0], [], () => block(m, 11, 50, 20, 5, M.glass)); m.at([8, 0, 0], [], () => block(m, 11, 36, 20, 5, M.glass)); m.at([0, 24, 2], [], () => m.box(8, 3, 7, M.neon)); },
  m => { m.lathe([[21, 0], [21, 5], [0, 5]], 6, M.plain, hexagon); m.lathe([[21.5, 4.4], [21.5, 5.6], [20, 5.6]], 6, M.neon, hexagon); m.lathe([[14, 5], [11, 30], [14, 48], [0, 48]], 6, M.wall, hexagon); m.lathe([[14.8, 47], [14.8, 48.6], [13, 48.6]], 6, M.neon, hexagon); mast(m, 0, 0, 48, 10); },
];

/* ---------- finished: the lights are off ---------- */
const keeps = [
  m => { m.box(26, 20, 23, M.wall); block(m, 16, 12, 14, 20, M.wall); vents(m, 20, [-9, 7, 5, 3, 5]); },
  m => { m.at([-7, 0, 0], [], () => block(m, 10, 32, 20, 0, M.glass)); m.at([7, 0, 0], [], () => block(m, 10, 22, 20, 0, M.glass)); },
  m => { m.lathe([[15, 0], [12, 16], [14, 30], [0, 30]], 6, M.wall, hexagon); m.lathe([[14.6, 29], [14.6, 30.4], [13, 30.4]], 6, M.neon, hexagon); },
];
const tents = [m => block(m, 11, 11, 10, 0, M.wall), m => { m.box(11, 7, 9, M.glass); m.at([-3, 0, 0], [], () => block(m, 5, 14, 9, 0, M.glass)); }, m => { m.lathe([[6.4, 0], [6, 11], [0, 11]], 6, M.wall, hexagon); m.lathe([[6.6, 10.4], [6.6, 11.4], [5.6, 11.4]], 6, M.neon, hexagon); }];

/* ---------- the rest of the city ---------- */
const fill = [
  m => { m.box(32, 17, 30, M.wall); vents(m, 17, [-8, -6, 9, 4, 8], [7, 8, 6, 3, 6]); },
  m => { m.box(33, 9, 32, M.plain); m.at([-3, 0, -3], [], () => m.box(20, 26, 20, M.wall, 1, 9)); vents(m, 35, [-3, -3, 8, 3, 7]); },
  m => { m.at([-9, 0, 0], [], () => m.box(14, 25, 30, M.wall)); m.at([8, 0, -7], [], () => m.box(16, 14, 16, M.wall)); vents(m, 25, [-9, 6, 6, 3, 8]); },
  m => { m.box(31, 11, 14, M.wall); m.at([0, 0, -9], [], () => m.box(31, 20, 12, M.wall)); vents(m, 11, [8, 1, 7, 3, 5]); },
  m => { m.box(24, 30, 24, M.glass); vents(m, 30, [3, -3, 10, 4, 9]); m.rod([-7, 30, 6], [-7, 41, 6], 0.5, 0.2, M.metal, 4); },
];

export const models = {};
for (const [name, list] of Object.entries({ hold: holds, post: posts, keep: keeps, tent: tents, fill })) list.forEach((fn, i) => { models[name + i] = make(fn); });
