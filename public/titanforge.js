// Titanforge: giants raise one huge castle in Emberhold's snow. Every project is one section of it, built block by
// block as that project's steps or helpers really finish. Sessions are the giants inside the walls, working helpers
// have a yard outside and throw a stone for every real step. The Claude overseer stands at the gate, and each time
// it really tells an agent something, it walks over and says it with a club.
import { TAU, seedOf, program } from './gl.js';
import { Emberhold, S, C, HEAD, objFS, shadeFS, FIRE, RUNE, AMBER, ACT, ease } from './emberhold.js';
import { sections, WALLS, limbs, props, BODY } from './titanforge-models.js';

const FALL = 0.03, DUST = [0.30, 0.34, 0.42], RAGE = [1, 0.16, 0.05];
const VS = HEAD + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aM;
layout(location=3) in vec4 iA; layout(location=4) in vec4 iB; layout(location=5) in vec4 iC; layout(location=6) in vec4 iD;
uniform vec4 uSun[3]; uniform float uPass; uniform float uBuild;
out vec3 vW,vN,vL; out vec2 vUv; flat out vec4 vI; flat out vec4 vJ; flat out float vHot;
vec3 turn(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
void main(){vec3 p=aP,n=aN;bool gone=false;float t=uTime;
  if(uBuild>.5){float a=aM.w; // a castle section: iD.x is how far the blocks have come, iD.y how many there are to be
    if(a<0.)gone=iD.y>.9995||-a>iD.y+.24;
    else if(a>0.){gone=a>iD.y+.0002;float g=clamp((iD.x-a)/${FALL},0.,1.);if(g<=0.)gone=true;p.y+=(1.-g)*(1.-g)*80.;if(aM.z>2.5&&aM.z<3.5)p.z+=sin(t*3.1+aP.x*.22)*2.4;}}
  vL=aP;vUv=aM.xy;vI=vec4(aM.z,iC.xy,iC.w);vJ=vec4(iC.z,iA.w,0.,uBuild>.5?0.:1.);vHot=uBuild>.5?0.:iD.x;
  vW=turn(iB,p*iA.w)+iA.xyz;vN=turn(iB,n);
  if(gone){gl_Position=vec4(2,2,2,1);return;}
  if(uPass>.5){vec4 q=vec4(vW,1);gl_Position=vec4(dot(q,uSun[0]),dot(q,uSun[1]),dot(q,uSun[2]),1);}else gl_Position=project(vW);
}`;
// Emberhold's materials, with big blocks instead of small bricks and a little more light on faces turned this way.
const FS = objFS.replace('in vec3 vW,vN,vL;', 'in vec3 vW,vN,vL; flat in float vHot;')
  .replace('vec3 b=bricks(vUv,3.4);', 'vec3 b=vUv.x>900.?vec3(1.,fract(vUv.x*.61),0.):bricks(vUv,3.4);')
  .replace('else if(m==5){', 'else if(m==5&&vJ.w>.5){a=k==1?mix(vec3(.20,.31,.13),vec3(.34,.47,.21),rough):mix(vec3(.40,.27,.19),vec3(.58,.41,.30),rough);gloss=.3;}else if(m==5){')
  .replace('vec3 c=a*lightAt(vW,n);vec3 V=', 'if(m==0)a*=1.22;vec3 c=a*(lightAt(vW,n)+vec3(.095,.108,.145)*max(0.,dot(n,normalize(vec3(-.45,.45,.78))))+vec3(.23,.105,.036)*exp(-max(0.,vW.y)/70.)*max(0.,n.z*.6+.4)*(vJ.w>.5?.55:1.));c=mix(c,vec3(1.,.10,.03)*(dot(a,vec3(.6))+.12),vHot*.55);vec3 V=');

/* ---------- turning things in space ---------- */
const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qx = a => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)], qy = a => [0, Math.sin(a / 2), 0, Math.cos(a / 2)], qz = a => [0, 0, Math.sin(a / 2), Math.cos(a / 2)];
const turned = (q, v) => { const [x, y, z, w] = q, a = y * v[2] - z * v[1] + w * v[0], b = z * v[0] - x * v[2] + w * v[1], c = x * v[1] - y * v[0] + w * v[2]; return [v[0] + 2 * (y * c - z * b), v[1] + 2 * (z * a - x * c), v[2] + 2 * (x * b - y * a)]; };
const swing = (from, to, k) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;
const smooth = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); }, mix = (a, b, u) => a + (b - a) * u;

/* ---------- how giants move ---------- */
// lean, twist, head down, head turn | right arm: raise, out, bend | left arm | right leg: lift, bend | left leg | sink, fall, wrist
const stand = (o = {}) => [o.lean ?? 0.08, o.twist ?? 0, o.nod ?? 0.1, o.look ?? 0, ...(o.r || [0.25, 0.16, 0.35]), ...(o.l || [0.25, 0.16, 0.35]), ...(o.rl || [0.08, 0.16]), ...(o.ll || [0.08, 0.16]), o.sink ?? 0, o.fall ?? 0, o.wrist ?? 1.25];
const moves = {
  // Two hands on the maul: up slowly, down hard
  pound(b) { const u = b % 1, up = smooth(0, 0.55, u), hit = smooth(0.58, 0.68, u), r = mix(mix(0.75, 2.75, up), 0.72, hit), l = mix(mix(0.12, -0.16, up), 0.62, hit); return stand({ lean: l, nod: 0.25, twist: mix(0.1, -0.06, hit), r: [r, -0.12, 0.45 * (1 - hit) + 0.1], l: [r * 0.96, -0.3, 0.55 * (1 - hit) + 0.2], rl: [0.35 * hit, 0.5 * hit + 0.15], ll: [0.3, 0.45], wrist: mix(1.15, 1.35, hit) }); },
  // Down on its haunches, looking the block over
  look(b) { return stand({ lean: 0.62, nod: 0.35, look: Math.sin(b * 1.7) * 0.5, twist: Math.sin(b * 0.8) * 0.14, r: [0.95, -0.1, 0.5], l: [1.25 + Math.sin(b * 2.3) * 0.18, -0.15, 0.35], rl: [1.05, 1.75], ll: [0.75, 1.5], wrist: 0.9 }); },
  // Leaning on the maul, scratching its head
  think(b) { return stand({ lean: 0.12, nod: 0.3, look: Math.sin(b * 0.7) * 0.25, r: [0.55, 0.1, 0.5], l: [2.35, 0.35, 2.05 + Math.sin(b * 6) * 0.13], rl: [0.1, 0.2], ll: [0.02, 0.1], wrist: 2.45 }); },
  order(b) { const u = Math.sin(b * 1.1); return stand({ look: u * 0.6, twist: u * 0.3, r: [0.35, 0.15, 0.6], l: [1.25 + Math.sin(b * 3) * 0.12, 0.35 + u * 0.3, 0.12], wrist: 2.3 }); },
  wait(b) { const u = Math.sin(b * 7); return stand({ lean: -0.05, nod: -0.25, r: [2.7 + u * 0.22, 0.45, 0.2], l: [2.7 - u * 0.22, 0.45, 0.2], rl: [0.05, 0.1 + Math.max(0, u) * 0.2], ll: [0.05, 0.1 + Math.max(0, -u) * 0.2], wrist: 0.6 }); },
  walk(b, run = 0) { const u = Math.sin(b), v = Math.cos(b), s = 0.55 + run * 0.35; return stand({ lean: 0.16 + run * 0.22, twist: u * 0.16, r: [0.9 + run * 0.6 - u * 0.2, 0.1, 0.9], l: [0.2 + u * s, 0.14, 0.5 + run * 0.6], rl: [u * s, 0.25 + Math.max(0, v) * (0.8 + run * 0.4)], ll: [-u * s, 0.25 + Math.max(0, -v) * (0.8 + run * 0.4)], wrist: 0.35 }); },
  // Stoop, lift it overhead, and heave
  heave(u) { const a = smooth(0, 0.28, u) * (1 - smooth(0.28, 0.5, u)), up = smooth(0.28, 0.52, u), go = smooth(0.62, 0.72, u), end = smooth(0.8, 1, u), r = mix(mix(mix(0.4, 0.95, a), 2.95, up), 1.25, go) * (1 - end * 0.7); return stand({ lean: mix(mix(0.1 + a * 0.85, -0.22, up), 0.6, go) * (1 - end * 0.8), nod: -0.1, r: [r, -0.2, 0.25], l: [r, -0.2, 0.25], rl: [0.3 + a * 0.7, 0.4 + a * 1.1], ll: [-0.25 * go + a * 0.7, 0.25 + a * 1.1] }); },
  cower(b) { const s = Math.sin(b * 26) * 0.04; return stand({ lean: 0.6 + s, nod: 0.6, r: [2.45, 0.2, 1.95], l: [2.45, 0.2, 1.95], rl: [0.95, 1.6], ll: [0.8, 1.5], wrist: 2 }); },
  // Flat on its face, then up again
  floored(u) { const d = smooth(0, 0.12, u) * (1 - smooth(0.62, 0.92, u)); return stand({ lean: 0.2 + d * 0.1, nod: -0.2 * d, r: [0.3 + d * 1.9, 0.2 + d * 0.5, 0.4 + d * 0.5], l: [0.3 + d * 1.7, 0.2 + d * 0.6, 0.4 + d * 0.8], rl: [0.1 + d * 0.15, 0.2 + d * 0.3], ll: [0.1, 0.2 + d * 0.1], fall: d * 1.42, sink: d * 28, wrist: 2 }); },
  // The overseer: waiting with the club on its shoulder, and the swing
  guard(b) { const u = Math.sin(b * 0.9); return stand({ lean: 0.02 + u * 0.015, look: Math.sin(b * 0.37) * 0.75, nod: 0.12, r: [0.75, 0.3, 1.75], l: [0.35, 0.75, 1.5], rl: [0.04, 0.08], ll: [0.04, 0.08], wrist: 0.7 }); },
  club(u) { const up = smooth(0, 0.42, u), hit = smooth(0.5, 0.58, u), end = smooth(0.8, 1, u), r = mix(mix(0.8, 3.0, up), 0.95, hit); return stand({ lean: mix(mix(0.1, -0.34, up), 0.72, hit) * (1 - end * 0.7), nod: 0.2, twist: mix(-0.35 * up, 0.25, hit), r: [r, -0.05, mix(0.7, 0.08, hit)], l: [r * 0.92, -0.35, mix(0.8, 0.25, hit)], rl: [mix(-0.2, 0.7, hit), mix(0.3, 0.9, hit)], ll: [mix(0.5, -0.35, hit), 0.4], wrist: mix(1.0, 1.4, hit) }); },
  roar(u) { const s = Math.sin(u * 60) * 0.05; return stand({ lean: 0.28 + s, nod: -0.3, r: [0.5, 0.75, 0.9], l: [1.2 + s * 2, 0.8, 1.3], rl: [0.3, 0.5], ll: [0.2, 0.4], wrist: 0.6 }); },
};
const awake = a => a.state !== 'idle', say = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const BIG = { rig: 1.08, chief: 1.04, boss: 1.78 };

export class Titanforge extends Emberhold {
  constructor(canvas) {
    super(canvas); const gl = this.gl;
    Object.assign(this, { stones: [], puffs: [], bits: [], steps: new Map(), seats: new Map(), level: 0, orders: [], shout: null, charge: null, close: 3, shake: 0, sky: 330, castle: { x: 0, y: 0, q: 1 }, built: sections.map(() => ({ p: 0, lim: 0.3, on: 0, heat: 0, dim: 0, kind: 1 })) });
    this.boss = { x: 0, y: 0, turn: 0, pose: stand(), beat: 0, seed: 0.4, state: 'guard', since: 0, went: 0 };
    try { this.where = new Map(JSON.parse(localStorage.titanforge)); } catch { this.where = new Map(); }
    this.titan = { obj: program(gl, VS, FS), shade: program(gl, VS, shadeFS) }; this.parts = {};
    const attr = (i, n, stride, off, div) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, off * 4); gl.vertexAttribDivisor(i, div); };
    for (const [k, v] of [...Object.entries(limbs), ...Object.entries(props), ...sections.map((s, i) => ['section' + i, s.mesh])]) {
      const a = gl.createVertexArray(), m = gl.createBuffer(), b = gl.createBuffer(); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, m); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
      attr(0, 3, 10, 0, 0); attr(1, 3, 10, 3, 0); attr(2, 4, 10, 6, 0); gl.bindBuffer(gl.ARRAY_BUFFER, b); for (let i = 0; i < 4; i++) attr(3 + i, 4, 16, i * 4, 1); this.parts[k] = { a, b, n: v.length / 10 };
    }
    gl.bindVertexArray(null);
  }
  resize(W, H, dpr) { super.resize(W, H, dpr); if (!this.arranged) this.castle = { x: W / 2, y: H * 0.36, q: H * 0.44 / 526 }; }

  /* ---------- who goes where. The castle has a fixed plan, so this world does its own layout ---------- */
  // Real numbers only: a session's own step list if it keeps one, else how many of its helpers are finished.
  tally(roots, kids) {
    const sum = (list, unit) => list.length ? { done: list.reduce((s, x) => s + x[0], 0), all: list.reduce((s, x) => s + x[1], 0), unit } : null;
    const live = roots.filter(r => awake(r) || (kids.get(r.id) || []).some(awake)), use = live.length ? live : [...roots].sort((a, b) => b.updated - a.updated).slice(0, 1);
    return sum(use.map(r => r.plan).filter(Boolean), 'step') || sum(use.map(r => kids.get(r.id) || []).filter(l => l.length).map(l => [l.filter(a => !awake(a) && !a.failed).length, l.length]), 'helper');
  }
  arrange(families, all, { usable, W, H, top, anew }) {
    this.arranged = true;
    const slots = new Map(), areas = [], byId = new Map(all.map(a => [a.id, a])), kids = new Map();
    for (const a of all) if (a.parent) { let r = a; const seen = new Set(); while (byId.has(r.parent) && !seen.has(r.id)) { seen.add(r.id); r = byId.get(r.parent); } if (r !== a) kids.has(r.id) ? kids.get(r.id).push(a) : kids.set(r.id, [a]); }
    // The overseer is the Claude session named as one, the web ports' own first.
    const rank = a => (/web ports overseer/i.test(a.title) ? 1e15 : 0) + (a.updated || 0); this.bossId = all.filter(a => !a.parent && a.tool === 'claude' && !a.friend && /overseer/i.test(a.title || '')).reduce((m, a) => !m || rank(a) > rank(m) ? a : m, null)?.id;
    const narrow = usable < 760, tall = H - top, q = narrow ? Math.min(usable * 0.9 / 500, tall * 0.42 / 526) : Math.max(0.5, Math.min(1.45, (tall - 172) / 526, usable * 0.53 / 500));
    const mx = usable / 2, my = top + (narrow ? 14 : 26) + 336 * q; this.castle = { x: mx, y: my, q }; this.k = Math.max(0.55, q * 0.72);
    const at = (x, z, h = 0) => [mx + x * q, my + (z * S - h * C) * q];

    // Projects take sections, biggest first, and keep them, even after a restart.
    const byProject = new Map(); for (const f of families.values()) { const p = f.root.project; byProject.has(p) ? byProject.get(p).push(f) : byProject.set(p, [f]); }
    const isLive = f => awake(f.root) || f.kids.some(awake), size = l => l.reduce((n, f) => n + (isLive(f) ? 1000 : 0) + f.kids.length, 0), last = l => Math.max(...l.map(f => f.root.updated || 0));
    let order = [...byProject].sort((a, b) => size(b[1]) - size(a[1]) || last(b[1]) - last(a[1]));
    if (order.length > sections.length) order = [...order.slice(0, sections.length - 1), ['Other projects', order.slice(sections.length - 1).flatMap(o => o[1])]];
    const taken = new Set(), spot = new Map();
    for (const [p] of order) { const i = this.where.get(p); if (i != null && sections[i] && !taken.has(i)) { taken.add(i); spot.set(p, i); } }
    for (const [p] of order) if (!spot.has(p)) { const free = sections.map((_, i) => i).filter(i => !taken.has(i)), i = p === 'Other projects' ? free.reduce((m, i) => sections[i].spots.length > sections[m].spots.length ? i : m) : free[0]; taken.add(i); spot.set(p, i); this.where.set(p, i); }
    const book = JSON.stringify([...this.where].slice(-60)); if (book !== this.book) { this.book = book; try { localStorage.titanforge = book; } catch {} }
    for (const b of this.built) { b.on = 0; b.lim = 0; }

    const gate = narrow ? my + 236 * q + 58 : H - 36; this.gate = [mx, gate]; const helpers = [];
    for (const [project, fams] of order) {
      const i = spot.get(project), sec = sections[i], b = this.built[i], live = fams.some(isLive), t = this.tally(fams.map(f => f.root), kids), share = t ? t.done / t.all : live ? 0.3 : 0.5;
      b.on = live ? 1 : 0.4; b.lim = Math.floor(share * sec.blocks + 1e-6) / sec.blocks; b.kind = fams[0].root.tool === 'claude' ? 0 : 1;
      // The busiest session gets the best place and keeps it. Finished ones plant their standard, working ones stand clear of each other.
      const row = [...fams].sort((x, y) => isLive(y) - isLive(x) || (y.root.id === b.main) - (x.root.id === b.main) || y.kids.length - x.kids.length || (y.root.updated || 0) - (x.root.updated || 0)).filter(f => f.root.id !== this.bossId); b.main = row[0]?.root.id;
      const used = [], far = p => Math.min(...used.map(c => Math.hypot(c[0] - p[0], c[1] - p[1])));
      row.forEach((f, n) => { const p = n ? sec.spots.reduce((m, s) => far(s) > far(m) ? s : m, sec.spots[0]) : sec.chief; used.push(p); const [x, y] = at(p[0], p[1]); slots.set(f.root.id, { x, y, k: q, size: isLive(f) ? Math.max(0.55, q * 0.74) : q * (row.length > 8 ? 0.42 : 0.66), part: i, path: () => [x, y] }); });
      let holes = sec.spots.filter(s => used.slice(1).every(c => Math.hypot(c[0] - s[0], c[1] - s[1]) > 15)), h = 0; if (!holes.length) holes = sec.spots;
      for (const f of fams) {
        if (f.root.id === this.bossId) slots.set(f.root.id, { x: mx, y: gate, k: 1, size: narrow ? 0.62 : 0.98, part: i, boss: true, path: () => [mx, gate] });
        for (const a of [...f.kids].sort((x, y) => (x.created || 0) - (y.created || 0) || (x.id < y.id ? -1 : 1))) {
          if (awake(a)) { helpers.push([a, slots.get(f.root.id)]); continue; }
          const s = holes[h++ % holes.length], [x, y] = at(s[0], s[1]); slots.set(a.id, { k: q, size: q * 0.84, part: i, path: () => [x, y] });
        }
      }
      const [sx, sy] = at(...sec.sign);
      areas.push({ part: true, name: project, x: sx, y: sy, live, done: t && t.done / t.all, note: t ? t.unit === 'step' ? `${t.done} of ${say(t.all, 'step')}` : `${t.done} of ${say(t.all, 'helper')} done` : live ? 'No step list' : 'Resting' });
    }

    // Each working helper has a yard outside the walls, the free one nearest its section, and stays there.
    const solid = areas.map(a => [a.x - 72, a.y - 24, a.x + 72, a.y + 26]).concat([[mx - 110, gate - 100, mx + 110, narrow ? gate + 14 : H]]); if (W > 900) solid.push([0, H - 285, 356, H]); solid.push([usable - 160, H - 56, usable, H]);
    const edge = 252 * q + 8, grid = l => {
      const [cw, ch] = [[176, 146], [150, 126], [132, 110], [114, 94], [98, 80], [84, 66]][l], out = [], y0 = narrow ? gate + 30 : top, rows = Math.max(1, Math.floor((H - 10 - y0) / ch));
      const lane = (x0, x1) => { const n = Math.floor((x1 - x0) / cw * 1.05); for (let c = 0; c < n; c++) for (let r = 0; r < rows; r++) { const x = x0 + (c + 0.5) * (x1 - x0) / n, y = y0 + (r + 0.5) * (H - 10 - y0) / rows; if (solid.every(b => x + cw * 0.42 < b[0] || x - cw * 0.42 > b[2] || y + ch * 0.46 < b[1] || y - ch * 0.46 > b[3])) out.push([x, y + ch * 0.17]); } };
      if (narrow) lane(6, usable - 6); else { lane(6, mx - edge); lane(mx + edge, usable - 6); } return { out, k: Math.min(1.05, cw / 150) };
    };
    const key = [usable, H, narrow].join(); let l = key === this.gridKey && !anew ? this.level : 0, g = grid(l);
    while (g.out.length < helpers.length && l < 5) g = grid(++l);
    if (l !== this.level || key !== this.gridKey || anew) this.seats.clear(); this.level = l; this.gridKey = key;
    const here = new Set(helpers.map(h => h[0].id)); for (const id of this.seats.keys()) if (!here.has(id)) this.seats.delete(id);
    const used = new Set(this.seats.values());
    for (const [a, home] of helpers) {
      let n = this.seats.get(a.id);
      if (n == null) { let best = 1e9; g.out.forEach((c, i) => { const d = Math.hypot(c[0] - home.x, (c[1] - home.y) * 1.25); if (!used.has(i) && d < best) { best = d; n = i; } }); n ??= Math.floor(seedOf(a.id) * Math.max(1, g.out.length)); used.add(n); this.seats.set(a.id, n); }
      const [x, y] = g.out[n] || [mx, H - 60]; slots.set(a.id, { x, y, k: g.k, size: g.k, part: home.part, path: () => [x, y] });
    }
    return { slots, areas };
  }
  // On the Themes page nobody has called arrange: the small made-up crew gets fixed places round the castle.
  pose(list) {
    const { x, y, q } = this.castle, home = [0, 1, 2]; let chief = 0, rig = 0; this.k = 0.5; this.gate = [x + 26 * q, y + 330 * q]; this.demo = true;
    [0.72, 1, 0.55, 1, 0.8, 1, 1, 0.6, 1].forEach((v, i) => Object.assign(this.built[i], { lim: Math.floor(v * sections[i].blocks) / sections[i].blocks, on: 1, kind: i % 2 }));
    return list.map(s => {
      if (s.up && s.parent) { const n = rig++, side = n % 2 ? 1 : -1; return { ...s, kind: 1, x: x + side * (175 + n % 3 * 24) * q, y: y + (262 + (n >> 1) * 88) * q, size: q * 1.05, part: n % 3 }; }
      const i = s.up ? home[chief++ % 3] : 3 + (seedOf(s.id) * 5 | 0), c = sections[i].chief; return { ...s, x: x + c[0] * q, y: y + c[1] * S * q, size: q * 0.74, part: i };
    });
  }

  // list: [{ id, parent, kind, up, wait, act, x, y, length, size, part, boss, dim, hot, sorry }]
  set(list) {
    if (!this.arranged) list = this.pose(list);
    const seen = new Set();
    for (const s of list) {
      seen.add(s.id); const type = s.boss ? 'boss' : s.parent ? s.up ? 'rig' : 'cobble' : s.up ? 'chief' : 'standard', size = s.size || s.length / 92;
      let f = this.fish.get(s.id);
      if (!f) this.fish.set(s.id, f = { id: s.id, seed: seedOf(s.id), x: s.x, y: s.y, size, alpha: 0, grow: 0, heat: 0, dim: 0, mad: 0, flash: 0, work: 0, beat: seedOf(s.id) * 9, pose: stand(), throws: 0, type });
      if (f.type !== type) Object.assign(f, { type, grow: 0, x: s.x, y: s.y, size, road: null });
      f.s = s; f.leaving = false; f.ts = size;
    }
    for (const [id, f] of this.fish) if (!seen.has(id)) f.leaving = true;
    const sig = list.map(s => `${s.id}${s.x | 0},${s.y | 0}${s.up}`).join(); if (sig !== this.sig) { this.sig = sig; this.planted = ''; }
    const dim = list.some(s => s.dim); this.built.forEach((b, i) => { b.shut = dim && !list.some(s => s.part === i && !s.dim) ? 1 : 0; });
    if (!this.started && list.length) { this.started = true; const b = this.boss; [b.x, b.y] = this.gate; for (let i = 0; i < 40; i++) this.step(0.05); }
  }
  // Trees keep off the castle, the yards and the paths between them.
  keepClear(block) {
    const { x, y, q } = this.castle; block(x, y / S - 10 * q, 318 * q); block(x, (y + 240 * q) / S, 150 * q); if (this.gate) block(this.gate[0], this.gate[1] / S, 80 * q);
    for (const f of this.fish.values()) { if (f.type !== 'rig') continue; block(f.s.x, f.s.y / S - 10, 104 * f.ts); const p = this.fish.get(f.s.parent); if (p) { const c = this.curve({ x: p.s.x, y: p.s.y }, { x: f.s.x, y: f.s.y, seed: f.seed }); for (let i = 1; i < 14; i++) block(...c(i / 14), 24 * this.k); } }
  }

  /* ---------- what really happens ---------- */
  log(items, first) { if (first) this.steps.clear(); for (const { id, t, act } of items) { if (act === 'told') continue; let l = this.steps.get(id); if (!l) this.steps.set(id, l = []); l.push(t); if (l.length > 60) l.shift(); } }
  // A real step: a helper heaves a stone at its section, a session strikes a spark.
  pulse(id) { const f = this.fish.get(id); if (!f) return; f.flash = 1; if (f.type === 'rig') f.throws = Math.min(2, f.throws + 1); }
  // The overseer really wrote to this agent. hard: a correction, not just a new job.
  told(id, text, hard, now) {
    const old = this.orders.find(o => o.id === id); if (old) { old.text = text || old.text; old.hard ||= hard; return; }
    if (this.last?.id === id && this.time - this.last.at < 25 && /Strike \d/.test(text)) return; // the strike you just gave, coming back as a message
    const o = { id, text, hard, at: this.time }; now ? this.orders.unshift(o) : this.orders.push(o); if (this.orders.length > 14) this.orders.shift();
  }
  scold(id) { this.told(id, 'Strike!', true, true); }
  puff(x, y, z, r, n = 4, a = 0.5) { for (let i = 0; i < n && this.puffs.length < 90; i++) { const w = Math.random() * TAU; this.puffs.push({ x, y, z, vx: Math.cos(w) * r * 1.3, vz: Math.sin(w) * r * 1.3, r: r * (0.5 + Math.random() * 0.6), u: -i * 0.02, a, seed: Math.random() }); } }
  chips(x, y, z, n, v, size) { for (let i = 0; i < n && this.bits.length < 70; i++) { const a = Math.random() * TAU, s = v * (0.3 + Math.random() * 0.8); this.bits.push({ x, y, z, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: v * (0.8 + Math.random()), r: size * (0.5 + Math.random()), a, u: 0 }); } }

  overseer(dt) {
    const b = this.boss, t = this.time, me = this.fish.get(this.bossId), busy = this.orders.length > 2 ? 1.6 : 1; if (!this.gate) return;
    b.size = me?.ts || (this.demo ? this.castle.q * 1.15 : 0.98); b.beat += dt;
    const go = (x, y, v) => { const dx = x - b.x, dy = (y - b.y) / S, d = Math.hypot(dx, dy), k = Math.min(1, v * dt / (d || 1)); if (d < 3) return true; b.x += dx * k; b.y += (y - b.y) * k; b.went += Math.min(d, v * dt); b.face = Math.atan2(dx, dy); return d < 6; };
    const v = 250 * b.size * busy, walk = () => moves.walk(b.went / (15 * b.size), busy > 1 || this.job ? 1 : 0); let want;
    if (!this.job && this.orders.length && b.state === 'guard') { this.job = this.orders.shift(); b.via = null; }
    const j = this.job, f = j && this.fish.get(j.id), there = f && !f.leaving && /rig|chief/.test(f.type);
    if (b.state === 'club') {
      const u = (t - b.since) / (0.95 / busy ** 0.5); want = moves.club(Math.min(1, u)); if (f) b.face = Math.atan2(f.x - b.x, (f.y - b.y) / S);
      if (u > 0.55 && !j.hit) {
        j.hit = true; this.last = { id: j.id, at: t }; this.shake = j.hard ? 1 : 0.45;
        if (f) { const z = f.y / S; f.floored = t; f.deep = j.hard ? 1.9 : 1.2; f.rage = t + (j.hard ? 60 : 25); this.puff(f.x, 4, z, 24 * f.size, j.hard ? 12 : 7, 0.8); this.chips(f.x, 14, z, j.hard ? 13 : 6, 130 * f.size, 0.16 * f.size); this.waves.push({ x: f.x, z, color: [1, 0.55, 0.3], r: (j.hard ? 120 : 75) * f.size, u: 0 }); }
      }
      if (u >= 1) { if (j.hard && !j.again && f) { j.again = true; j.hit = false; b.since = t; } else { b.state = 'roar'; b.since = t; } }
    } else if (b.state === 'roar') { const u = (t - b.since) / (j?.hard ? 1.5 : 0.8) * busy; want = moves.roar(u); if (u >= 1) { b.state = 'guard'; this.job = null; if (this.orders.length) b.state = 'guard'; } }
    else if (j) {
      // Someone it woke up may take a moment to appear; someone who never does gets away with it.
      if (!there) { if (t - (j.seen ??= t) > 9) this.job = null; want = moves.guard(b.beat); }
      else {
        const side = Math.sign(this.castle.x - f.x) || 1, reach = 84 * b.size, tx = f.x + side * reach, ty = f.y + 24 * f.size, wide = 262 * this.castle.q, low = this.gate[1] - 6;
        // Round the castle, not through it.
        const inside = Math.abs(b.x - this.castle.x) < wide - 8 && f.type === 'rig' && Math.abs(tx - this.castle.x) >= wide - 60, across = (b.x - this.castle.x) * (tx - this.castle.x) < 0 && f.type === 'rig';
        if ((inside || across) && !b.via) b.via = across && !inside ? [[this.castle.x + Math.sign(b.x - this.castle.x) * wide, low], [this.castle.x - side * wide, low]] : [[this.castle.x - side * wide, low]]; b.via ??= [];
        const next = b.via[0] || [tx, ty], d = Math.hypot(tx - b.x, (ty - b.y) / S); if (d < 190 * b.size) f.fear = t + 0.5;
        if (go(...next, v)) { if (b.via.length) b.via.shift(); else { b.state = 'club'; b.since = t; } } want = walk();
        this.saying = { text: j.text, until: t + 5, hard: j.hard };
      }
    } else if (Math.hypot(b.x - this.gate[0], b.y - this.gate[1]) > 8) { const wide = 262 * this.castle.q, away = Math.abs(b.x - this.castle.x) > wide - 12 && b.y < this.gate[1] - 20; go(away ? b.x + (this.castle.x + Math.sign(b.x - this.castle.x) * wide - b.x) * 0.2 : this.gate[0], this.gate[1], v * 0.62); want = moves.walk(b.went / (15 * b.size)); }
    else { b.face = 0.12; want = moves.guard(b.beat); }
    b.angry = (b.angry || 0) + ((j ? 1 : 0) - (b.angry || 0)) * ease(dt, 3); b.turn = swing(b.turn, b.face || 0, ease(dt, 9)); b.pose = b.pose.map((x, i) => x + (want[i] - x) * ease(dt, b.state === 'club' ? 30 : 12));
    if (me) { me.x = b.x; me.y = b.y; }
    const s = this.saying; this.shout = s && t < s.until ? { x: b.x, y: b.y + (me?.s.up ? 104 : 74), text: s.text, hard: s.hard, a: Math.min(1, (s.until - t) * 2) } : null;
  }

  step(dt) {
    this.time += dt; const t = this.time, now = Date.now(), { x: mx, y: my, q } = this.castle; this.shake *= Math.exp(-dt * 7);
    this.built.forEach(b => { const to = b.lim + FALL; b.p += Math.sign(to - b.p) * Math.min(Math.abs(to - b.p), dt * (0.04 + Math.abs(to - b.p) * 0.7)); b.heat += (b.on - b.heat) * ease(dt, 2); b.dim += ((b.shut || 0) - b.dim) * ease(dt, 5); });
    if (this.demo && t > (this.nextDemo ??= t + 5)) { this.nextDemo = t + 9; const r = [...this.fish.values()].filter(f => f.type === 'rig'); if (r.length) this.told(r[Math.random() * r.length | 0].id, '', Math.random() > 0.5); }
    this.overseer(dt);
    for (const [id, f] of this.fish) {
      const s = f.s; f.alpha += ((f.leaving ? 0 : 1) - f.alpha) * ease(dt, 3); f.grow += ((f.leaving ? 0 : 1) - f.grow) * ease(dt, 3);
      if (f.leaving && f.grow < 0.03) { this.fish.delete(id); continue; }
      if (f.type !== 'boss') { f.x += (s.x - f.x) * ease(dt, 4); f.y += (s.y - f.y) * ease(dt, 4); } f.size += (f.ts - f.size) * ease(dt, 4);
      f.heat += ((s.up ? 1 : s.hot ? 0.8 : s.fresh ? 0.4 : 0.14) - f.heat) * ease(dt, 2); f.dim += ((s.dim ? 1 : 0) - f.dim) * ease(dt, 5); f.flash *= Math.exp(-dt * 2.4);
      f.mad += ((s.sorry && s.up || f.rage > t ? 1 : 0) - f.mad) * ease(dt, 1.5);
      if (f.type !== 'rig' && f.type !== 'chief') continue;
      // How fast it works is how many steps it really took in the last minute. A clubbing doubles the pace for a while.
      const l = this.steps.get(id); let n = 0; if (l) for (const x of l) if (now - x < 60e3) n++; f.work += (Math.min(1, n / 14) - f.work) * ease(dt, 1);
      const act = s.wait ? 4 : ACT[s.act] || 2, rig = f.type === 'rig', pace = (0.42 + f.work * 0.5) * (1 + f.mad * 1.1), was = f.beat; f.beat += dt * [0, pace, 0.8, 0.8, 1][act] * (act > 1 && f.mad ? 1.5 : 1);
      const out = Math.sign(mx - f.x) || 1; let face = rig ? out * 0.95 : 0.15 + (f.seed - 0.5) * 0.8, want, quick = 11; f.maul = true;
      if (f.floored && t - f.floored < f.deep) { want = moves.floored((t - f.floored) / f.deep); quick = 20; f.maul = false; f.heave = 0; }
      else if (f.fear > t || this.charge?.id === id) { want = moves.cower(t); f.heave = 0; }
      else if (f.heave || f.throws && rig && !s.wait) {
        if (!f.heave) { f.heave = t; f.throws--; f.let = false; } const u = (t - f.heave) / (1.15 / (1 + f.mad * 0.5)); want = moves.heave(Math.min(1, u)); f.maul = false; f.carry = u > 0.16 && !f.let; quick = 18; face = Math.atan2(mx + sections[s.part ?? 0].foot[0] * q - f.x, (my + sections[s.part ?? 0].foot[1] * S * q - f.y) / S);
        if (u > 0.67 && !f.let) { f.let = true; this.launch(f); } if (u >= 1) f.heave = 0;
      } else want = act === 4 ? moves.wait(t + f.seed * 9) : act === 1 ? moves.pound(f.beat) : act === 2 ? moves.look(f.beat + f.seed * 9) : rig ? moves.think(f.beat + f.seed * 9) : moves.order(f.beat + f.seed * 9);
      if (rig && act === 1 && f.maul && was % 1 < 0.66 && f.beat % 1 >= 0.66) { const [bx, bz] = this.block(f); this.chips(bx, 20 * f.size, bz, 2, 60 * f.size, 0.05 * f.size); }
      f.turn = f.turn == null ? face : swing(f.turn, face, ease(dt, 6)); const e = ease(dt, quick); f.pose = f.pose.map((x, i) => x + (want[i] - x) * e);
    }
    for (const o of this.stones) { o.u += dt / o.time; if (o.u >= 1) { this.puff(o.to[0], o.to[1], o.to[2], 13 * q, 5, 0.5); this.chips(...o.to, 4, 60 * q, 0.07 * q); } } this.stones = this.stones.filter(o => o.u < 1);
    for (const p of this.puffs) { p.u += dt / 1.1; if (p.u > 0) { const k = Math.exp(-p.u * 4); p.x += p.vx * dt * k; p.z += p.vz * dt * k; p.y += 9 * dt; } } this.puffs = this.puffs.filter(p => p.u < 1);
    for (const b of this.bits) { b.u += dt / 1.6; b.vy -= 420 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.y < 1) { b.y = 1; b.vy *= -0.3; b.vx *= 0.5; b.vz *= 0.5; } } this.bits = this.bits.filter(b => b.u < 1);
    for (const w of this.waves) w.u += dt / 1.1; this.waves = this.waves.filter(w => w.u < 1);
  }
  block(f) { const k = f.size * BIG.rig; return [f.x + Math.sin(f.turn || 0) * 38 * k, f.y / S + Math.cos(f.turn || 0) * 38 * k]; }
  // The stone goes to where that section is being built right now.
  launch(f) {
    const { x, y, q } = this.castle, i = f.s.part ?? 0, sec = sections[i], [cx, cz, w, d] = sec.foot, a = Math.random() * TAU, k = f.size * BIG.rig, h = Math.min(0.96, this.built[i].lim) * sec.h * q;
    this.stones.push({ from: [f.x, 112 * k, f.y / S], to: [x + (cx + Math.cos(a) * w * 0.55) * q, h + 4, y / S + (cz + Math.sin(a) * d * 0.55) * q], size: k, u: 0, time: 1.05, spin: Math.random() * 6 });
  }

  /* ---------- drawing ---------- */
  // Puts one giant together from its limbs. pos is where its feet are.
  body(put, who, x, z, size, turn, pose, look, tool, lift = 0) {
    const [lean, twist, nod, head, rr, ro, re, lr, lo, le, rt, rk, lt, lk, sink, fall, wrist] = pose, k = size, B = BODY, root = mul(qy(turn), qx(fall));
    const leg = (a, b) => B.thigh * Math.cos(a) + B.shin * Math.cos(a - b) + 3, high = Math.max(leg(rt, rk), leg(lt, lk)) - sink, hip = [x, (high + lift) * k, z];
    const from = (o, r, v) => { const w = turned(r, v); return [o[0] + w[0] * k, o[1] + w[1] * k, o[2] + w[2] * k]; }, part = (n, p, r) => put(who + n, p, k, r, look);
    const T = mul(root, mul(qy(twist), qx(lean))); part('torso', hip, T); part('head', from(hip, T, B.neck), mul(T, mul(qy(head), qx(nod - lean * 0.6)))); let fist;
    for (const [s, r, o, e] of [[1, rr, ro, re], [-1, lr, lo, le]]) { const a = from(hip, T, [B.shoulder[0] * s, B.shoulder[1], 0]), U = mul(T, mul(qz(o * s), qx(-r))), b = from(a, U, [0, -B.arm, 0]), F = mul(U, qx(-e)); part('arm', a, U); part('fore', b, F); const h = from(b, F, [0, -B.fore, 0]); if (s > 0) { fist = h; if (tool) put(tool, h, k, mul(F, qx(wrist)), look); } else fist = [fist, h]; }
    for (const [s, a, b] of [[1, rt, rk], [-1, lt, lk]]) { const h = from(hip, root, [B.hip * s, 0, 0]), U = mul(root, qx(-a)); part('thigh', h, U); part('shin', from(h, U, [0, -B.thigh, 0]), mul(U, qx(b))); }
    return fist;
  }
  actors(v) {
    const { lamp, trod, sprite, roads } = v, t = this.time, { x: mx, y: my, q } = this.castle, cz = my / S, near = Math.min(1, 1.6 / this.cam.z), inst = this.inst = {};
    const put = (m, p, k, r, look) => (inst[m] ??= []).push(p[0], p[1], p[2], k, r[0], r[1], r[2], r[3], look[0], look[1], look[2], look[3], look[4] || 0, look[5] || 0, 0, 0);
    const fire = (x, y, z, k, kind, on, seed, n = 7) => { const c = kind.length ? kind : FIRE[kind], f = 0.88 + 0.08 * Math.sin(t * 9 + seed * 50) + 0.05 * Math.sin(t * 23 + seed * 90); lamp(x, z, 104 * k, c, 0.62 * f * on); for (let j = 0; j < n; j++) sprite(x, y, z, 5 * k, c, on, 3, (seed * 31 + j / n) % 1 + 1); };

    trod(mx, cz + 6 * q, 300 * q, 0.62); trod(mx, cz + 200 * q, 150 * q, 0.9); trod(mx, cz + 70 * q, 130 * q, 0.9); if (this.gate) trod(this.gate[0], this.gate[1] / S, 95 * q, 0.95);
    sections.forEach((s, i) => { const b = this.built[i]; put('section' + i, [mx, 0, cz], q, [0, 0, 0, 1], [b.kind, i * 0.11, b.heat, b.dim, b.p, b.lim]); });
    [[-34, 214], [34, 214], [-62, 92], [62, 92], [-150, 100], [150, 100], [-120, -110], [120, -110]].forEach(([x, z], i) => fire(mx + x * q, 3, cz + z * q, q * 0.95, i < 2 ? RAGE : FIRE[0], 0.95, i * 0.13));

    for (const f of this.fish.values()) {
      const s = f.s, k = f.size * (0.35 + 0.65 * f.grow), x = f.x, z = f.y / S, kind = s.kind, on = (1 - f.dim * 0.85) * f.grow, p = this.fish.get(s.parent), look = [kind, f.seed, Math.min(1.3, f.heat + f.flash * 0.3), f.dim, f.mad * (0.45 + 0.2 * Math.sin(t * 6 + f.seed * 9))];
      if (p && p.type !== 'boss' && (f.type === 'rig' || s.hot)) { const r = this.road(p, f); if (r !== f.drawn) { f.drawn = r; v.changed = true; } roads.push(r.verts); }
      if (f.type === 'cobble') { put('cobble', [x, 0, z], k, qy(f.seed * 9), [...look.slice(0, 2), s.hot ? 1.3 : s.failed ? 0.05 : f.heat * 0.42 + f.flash, f.dim]); if (s.hot) lamp(x, z, 60 * k, RUNE[kind], 0.7); }
      else if (f.type === 'standard') { put('standard', [x, 0, z], k, qy((f.seed - 0.5) * 0.7), [kind, f.seed, f.heat * 0.7, f.dim]); if (f.heat > 0.3) lamp(x, z + 8 * k, 60 * k, FIRE[kind], f.heat * 0.4 * on); }
      else if (f.type !== 'boss') {
        const rig = f.type === 'rig', big = k * BIG[f.type]; trod(x, z, (rig ? 62 : 36) * k, 0.92); if (f.turn == null) continue;
        const fists = this.body(put, 'g' + (kind ? 1 : 0), x, z, big, f.turn, f.pose, look, f.maul && rig ? 'maul' : '');
        if (rig) {
          put('yard', [x, 0, z], big, qy(Math.sign(mx - x) * 0.95 || 0.95), [kind, f.seed, f.heat, f.dim]); fire(x - Math.sign(mx - x) * 44 * k, 2, z + 22 * k, k * 0.62, kind, on, f.seed, 5);
          if (f.carry && f.heave) put('rock', [(fists[0][0] + fists[1][0]) / 2, (fists[0][1] + fists[1][1]) / 2 + 9 * big, (fists[0][2] + fists[1][2]) / 2], big, qy(f.turn), [kind, f.seed, 1, f.dim]);
        } else { lamp(x, z + 12 * k, 74 * k, FIRE[kind], (0.45 + f.flash * 0.5) * on); }
        if (f.mad > 0.05) { lamp(x, z, 80 * k, RAGE, 0.55 * f.mad * on); for (let j = 0; j < 3; j++) sprite(x, 84 * big, z, 7 * k, [0.5, 0.53, 0.6], 0.42 * f.mad * on, 4, (f.seed + j / 3) % 1); }
        if (s.wait) { sprite(x, 10, z, 26 * k, AMBER, 0.75 * on, 2, 0, 240 * k); lamp(x, z, 150 * k, AMBER, 0.9 * (0.75 + 0.25 * Math.sin(t * 3.4)) * on); const u = (t / 1.7 + f.seed) % 1; sprite(x, 0, z, (40 + 46 * u) * k, AMBER, (1 - u) * on, 1); }
      }
    }
    if (this.gate) { const b = this.boss, me = this.fish.get(this.bossId), dim = me?.dim || 0; this.body(put, 'b', b.x, b.y / S, b.size * BIG.boss, b.turn, b.pose, [0, 0.31, 1.15, dim, (b.angry || 0) * (0.1 + 0.07 * Math.sin(t * 9))], 'club'); lamp(b.x, b.y / S + 18, 135 * b.size, this.job ? RAGE : FIRE[0], (0.6 + (b.angry || 0) * 0.3) * (1 - dim * 0.85)); }
    for (const o of this.stones) { const u = o.u, at = [mix(o.from[0], o.to[0], u), mix(o.from[1], o.to[1], u) + Math.sin(u * Math.PI) * 120 * o.size, mix(o.from[2], o.to[2], u)]; put('rock', at, o.size * 0.95, mul(qx(o.spin + u * 5), qy(u * 3)), [1, 0.5, 1, 0]); }
    for (const b of this.bits) put('rock', [b.x, b.y, b.z], b.r * (1 - b.u ** 4), qy(b.a + b.u * 9), [0, 0.3, 1, 0]);
    for (const p of this.puffs) if (p.u > 0) sprite(p.x, p.y + p.u * 12, p.z, p.r * (0.7 + p.u) * near, DUST, p.a * (1 - p.u) ** 1.6 * 0.62, 5);
    for (const w of this.waves) { const e = 1 - (1 - w.u) ** 2; sprite(w.x, 0, w.z, w.r * (0.2 + 0.8 * e), w.color, (1 - w.u) ** 1.5 * 0.5, 1); }
  }
  // The dragon rounds the castle, above its highest tower.
  flight(u) { const { x, y, q } = this.castle; return [x + Math.cos(u) * Math.max(this.W * 0.36, 300 * q), (y + 200 + Math.sin(2 * u) * 170 * q) / S]; }
  // Called by Emberhold's draw, once for the shadows and once for the picture.
  more(use, shadow) {
    const gl = this.gl, key = shadow ? 'castleShade' : 'castleObj'; this.pr[key] = this.titan[shadow ? 'shade' : 'obj']; const u = use(key); gl.uniform1f(u.uPass, shadow ? 1 : 0); if (!shadow) gl.uniform3fv(u.uRune, RUNE.flat());
    for (const built of [1, 0]) { gl.uniform1f(u.uBuild, built); for (const k in this.inst) if (k.startsWith('section') === !!built) { const m = this.parts[k], a = this.inst[k]; gl.bindVertexArray(m.a); if (shadow) { gl.bindBuffer(gl.ARRAY_BUFFER, m.b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.DYNAMIC_DRAW); } gl.drawArraysInstanced(gl.TRIANGLES, 0, m.n, a.length / 16); } }
  }
  draw() { const c = this.cam, s = this.shake * 7; if (s < 0.05) return super.draw(); this.cam = { x: c.x + Math.sin(this.time * 71) * s, y: c.y + Math.cos(this.time * 83) * s, z: c.z }; super.draw(); this.cam = c; }

  extent(f) { const k = f.size; return f.type === 'rig' || f.type === 'chief' ? [70 * k, 10 * k, 30 * k] : f.type === 'boss' ? [118 * k, 12 * k, 46 * k] : f.type === 'standard' ? [36 * k, 7 * k, 13 * k] : [5 * k, 5 * k, 6 * k]; }
  reach(f) { const e = this.extent(f); return [e[0], e[1]]; }
  ring(f) { return this.extent(f)[2] * 1.15 + 3; }
  hit(sx, sy) {
    const c = this.cam, x = sx / c.z + c.x, y = sy / c.z + c.y; let best = null, dist = 1;
    for (const [id, f] of this.fish) { if (f.leaving) continue; const [up, down, side] = this.extent(f), w = Math.max(side, 6 / c.z), h = Math.max((up + down) / 2, 6 / c.z), d = Math.hypot((x - f.x) / w, (y - f.y + (up - down) / 2) / h); if (d < dist) { dist = d; best = id; } }
    return best;
  }
}
