import { TAU, seedOf } from './gl.js';
import { themes } from './themes.js';
import { planner } from './place.js';
import { drawStats } from './stats.js';
import { talkBox, crosses, getMad } from './talk.js';
import { sharePanel } from './share.js';
import { watchRoom } from './watch.js';

// The address decides the world: /shoal, /emberhold
// On the watch page there is no Shoal behind it: friends' summaries come from a room, and the theme is remembered.
const WATCH = 'watch' in document.body.dataset;
const theme = themes.find(t => WATCH ? t.id === (localStorage.watchTheme || 'minimal') : location.pathname === '/' + t.id) || themes[0];
document.body.classList.add(theme.id);

const TOOLS = { claude: 'Claude Code', opencode: 'OpenCode' };
const KIND = { claude: 0, opencode: 1 };
const TINT = { claude: '#ffa866', opencode: '#e6ebdf' };
const AMBER = '#ffc53d', PLACE = '#9bd2ff'; // PLACE marks agents on another computer
const MIN = 60e3, FRESH = 10 * MIN, DAY = 1440 * MIN;
const BUSY = { run: 2.2, edit: 1.6, web: 1.2, search: 1.2, read: 0.6, write: 0.8, delegate: 0.2, think: 0 };
const COLOR = { claude: '#ff8a3c', opencode: '#e9efe4' };
for (const [tool, [text, line]] of Object.entries(theme.tint || {})) { TINT[tool] = text; COLOR[tool] = line; }
const $ = s => document.querySelector(s);
const ink = $('#ink'), g = ink.getContext('2d'), panel = $('#panel');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const FONT = getComputedStyle(document.documentElement).fontFamily;

let W = 0, H = 0, dpr = 1, pond = null;
let data = { agents: [], sources: [] }, connected = false;
let range = localStorage.range || 'today', spotlight = null;
let stats = !WATCH && localStorage.stats === 'on'; // plain numbers instead of the visuals
let hovered = null, selected = null, view = !stats && innerWidth > 1100 && localStorage.list !== 'off' ? 'list' : null; // null | 'list' | 'agent' | 'friends'
let shown = new Map(), slots = new Map(), areas = [], packedFor = '', scale = 1;
const tags = new Map(), sparks = [];
let feed = [];

/* ---------- small helpers ---------- */
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids.filter(k => k != null && k !== false));
  return n;
};
const ago = t => {
  const m = Math.floor((Date.now() - t) / MIN);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.floor(m / 60)} hr ago`;
  const d = Math.floor(m / 1440);
  return d === 1 ? 'yesterday' : `${d} days ago`;
};
const awake = a => a.state !== 'idle';
const resting = a => `${a.failed ? 'Broke' : 'Finished'} ${ago(a.updated)}${a.why ? `: ${a.why}` : ''}`;
const status = a => awake(a) ? a.text : resting(a);
const span = t => { const s = Math.max(0, Math.round((Date.now() - t) / 1000)); return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${Math.floor(s / 3600)}h ${Math.floor(s % 3600 / 60)}m`; };
const inRange = a => awake(a) || range === 'all' || Date.now() - a.updated < (range === 'now' ? FRESH : DAY);
// Working ones in the order they started, so rows hold still; finished ones by when they finished.
const order = (a, b) => (b.state === 'wait') - (a.state === 'wait') || awake(b) - awake(a) || (awake(a) ? a.created - b.created || (a.id < b.id ? -1 : 1) : b.updated - a.updated);
const kidsOf = id => data.agents.filter(a => a.parent === id).sort(order);

/* ---------- where everyone swims ---------- */
// Each working session gets open water: itself in the middle, working helpers circling it, finished
// helpers on an outer ring. Resting sessions gather by project. place.js finds room for it all.
const wide = () => W > 900;
const loop = (x, y, rx, ry, seed, secs) => t => { const u = t * TAU / secs + seed * TAU; return [x + Math.cos(u) * rx, y + Math.sin(u) * ry]; };

const plan = planner(text => { g.font = `600 14px ${FONT}`; return g.measureText(text).width; });
let room = 0, grouped = false, touched = 0; // room: the width the map is laid out for. Opening the panel never changes it.

function layout(anew) {
  shown = new Map(data.agents.filter(inRange).map(a => [a.id, a]));
  // Nobody floats around without their parent.
  const all = new Map(data.agents.map(a => [a.id, a]));
  for (const a of [...shown.values()]) for (let p = all.get(a.parent); p && !shown.has(p.id); p = all.get(p.parent)) shown.set(p.id, p);
  const rootOf = a => { const seen = new Set(); while (a.parent && shown.has(a.parent) && !seen.has(a.id)) { seen.add(a.id); a = shown.get(a.parent); } return a; };
  const families = new Map();
  for (const a of [...shown.values()].sort((a, b) => a.created - b.created || (a.id < b.id ? -1 : 1))) {
    const root = rootOf(a);
    if (!families.has(root.id)) families.set(root.id, { root, kids: [] });
    if (a !== root) families.get(root.id).kids.push(a);
  }
  if (pond?.arrange) {
    // A world with a fixed shape places everyone itself.
    const key = [W, H, room, range].join(); ({ slots, areas } = pond.arrange(families, data.agents, { usable: room, W, H, top: W > 820 ? 56 : 112, anew: key !== packedFor })); packedFor = key;
    return place();
  }
  const live = [...families.values()].filter(f => awake(f.root) || f.kids.some(awake)), byProject = new Map();
  for (const f of families.values()) if (!live.includes(f)) { const p = f.root.project; byProject.has(p) ? byProject.get(p).push(f) : byProject.set(p, [f]); }
  // With lots of projects, one-off sessions share a spot instead of each needing a name on the water.
  grouped = byProject.size > (grouped ? 6 : 10);
  if (grouped) {
    const other = [];
    for (const [p, list] of [...byProject]) if (list.length === 1 && list[0].kids.length < 3) { other.push(...list); byProject.delete(p); }
    if (other.length) byProject.set('Other projects', other);
  }
  const grow = !selected && Date.now() - touched > 20e3, sig = [W, H, room, grow, ...[...shown.values()].map(a => a.id + awake(a)).sort()].join('|');
  if (sig !== packedFor || anew) {
    packedFor = sig; slots = new Map(); areas = [];
    const top = W > 820 ? 62 : 118, { k, small, lb, rb } = plan(live, [...byProject], { usable: room, H, top, keep: wide() ? [{ x: 178, y: H - 145, w: 356, h: 290 }] : [] }, { anew, grow });
    scale = k;
    for (const b of lb) {
      const { root } = b.f, seed = seedOf(root.id), y = b.y + 10, x = b.x - b.side;
      if (root.project !== 'No folder') areas.push({ name: root.project, x: b.x, y: b.y - b.h / 2 + 4, live: true });
      slots.set(root.id, { x, y, k, path: loop(x, y, 24 * k, 13 * k, seed, 20) });
      // Working helpers hold their seat around the parent, so their tags stay readable.
      for (const id of b.s.up.keys()) { const [dx, dy] = b.spot(id), sd = seedOf(id); slots.set(id, { k, x: b.x + dx, y: y + dy, path: loop(b.x + dx, y + dy, 17 * k, 10 * k, sd, 15 + sd * 6) }); }
      for (const [id, at] of b.s.down) { const from = (at + seed) * TAU, w = seedOf(id) * TAU; slots.set(id, { k, path: t => { const u = from + t * TAU / 420, r = 1 + Math.sin(t * 0.5 + w) * 0.03; return [x + Math.cos(u) * b.A * r, y + Math.sin(u) * b.B * r]; } }); }
    }
    for (const b of rb) {
      areas.push({ name: b.name === 'No folder' ? 'Resting' : `${b.name}, resting`, x: b.x, y: b.y - b.h / 2 + 6 });
      for (const p of b.placed) {
        const x = b.x + p.x + b.ox, y = b.y + p.y + b.oy, seed = seedOf(p.f.root.id);
        slots.set(p.f.root.id, { k: small, x, y, path: loop(x, y, 8 * small, 5 * small, seed, 24 + seed * 14) });
        p.f.kids.forEach((kid, i) => slots.set(kid.id, { k: small, path: t => { const u = i / p.f.kids.length * TAU + seed * TAU + t * TAU / 300; return [x + Math.cos(u) * p.orbit, y + Math.sin(u) * p.orbit]; } }));
      }
    }
  }
  place();
}
function place() {
  // Anyone the window has no room for stays in the list only.
  if (pond) pond.room = room;
  pond?.set([...shown.values()].filter(a => slots.has(a.id)).map(a => {
    const up = awake(a), slot = slots.get(a.id), seed = seedOf(a.id), k = slot?.k || 0.5;
    const [x, y] = slot.x == null ? slot.path(0) : [slot.x, slot.y];
    return {
      x, y, up, size: slot.size, boss: slot.boss, part: slot.part, act: a.act, wait: a.state === 'wait', fresh: Date.now() - a.updated < FRESH,
      id: a.id, parent: a.parent, kind: KIND[a.tool], hot: a.id === selected, failed: a.failed, strikes: a.strikes || 0, sorry: Date.now() - (a.scolded || 0) < 90e3, busy: BUSY[a.act] || 0,
      path: slot ? (a.state === 'wait' && slot.x ? t => [slot.x + Math.cos(t * 0.3 + seed * 9) * 30 * k, slot.y + Math.sin(t * 0.3 + seed * 9) * 20 * k] : slot.path) : null,
      length: (up ? (a.parent ? 92 : 150) : a.parent ? 34 : 62) * Math.max(0.42, k),
      depth: up ? 0 : a.id === selected || spotlight === a.tool ? 0.2 : Date.now() - a.updated < FRESH ? 0.34 : 0.56,
      dim: spotlight && spotlight !== a.tool,
    };
  }));
}

/* ---------- drawing on top of the water ---------- */
const cache = new Map();
function wrap(text, font, width, max) {
  const key = font + width + '|' + max + text;
  if (cache.has(key)) return cache.get(key);
  if (cache.size > 1500) cache.clear();
  g.font = font;
  const wide = l => g.measureText(l).width, out = []; let cur = '';
  for (const word of text.split(' ')) { const next = cur ? cur + ' ' + word : word; if (!cur || wide(next) <= width) cur = next; else { out.push(cur); cur = word; } }
  out.push(cur);
  const kept = out.slice(0, max); if (out.length > max) kept[max - 1] = out.slice(max - 1).join(' ');
  const rows = kept.map(l => { while (wide(l) > width && l.length > 2) l = l.replace(/.…?$/, '') + '…'; return l; });
  const res = { rows, w: Math.max(...rows.map(wide)) };
  cache.set(key, res); return res;
}
let taken = []; // boxes already holding text this frame
const clear = b => taken.every(t => b[0] > t[2] || b[2] < t[0] || b[1] > t[3] || b[3] < t[1]);
const edge = () => W - (view && W > 820 ? 366 : 0);

// The name goes under the fish; what it is doing right now goes in a tag above it.
function label(a, f, strong, dt) {
  const z = pond.cam.z, big = !a.parent, up = awake(a), alarm = a.state === 'wait', tint = alarm ? AMBER : TINT[a.tool];
  const [mx, my] = pond.toScreen(...pond.at(f)), [over, under] = pond.reach(f).map(r => r * z + 8);
  let tag = tags.get(a.id); if (!tag) tags.set(a.id, tag = { x: mx, y: my, u: over, d: under, name: 0, chip: 0, z });
  const e = 1 - Math.exp(-dt * 5); tag.x += (mx - tag.x) * e; tag.y += (my - tag.y) * e; tag.u += (over - tag.u) * e; tag.d += (under - tag.d) * e;
  // Text floats gently after its owner, but sticks to it while the view itself is moving.
  if (moving || Math.hypot(mx - tag.x, my - tag.y) > 240) Object.assign(tag, { x: mx, y: my, u: over, d: under });
  if (mx < -160 || mx > W + 160 || my < -160 || my > H + 160) return null;
  g.textAlign = 'center'; g.textBaseline = 'top'; g.lineJoin = 'round';

  const bold = `600 ${big ? 15 : 13}px ${FONT}`, plain = `12.5px ${FONT}`, lh = big ? 18 : 16;
  const name = wrap(a.title, bold, Math.min(big ? 210 : 150, room / 2 - 16), 2), note = strong && !up ? resting(a) : '';
  g.font = plain;
  const nw = Math.max(name.w, note ? g.measureText(note).width : 0, a.place ? g.measureText(a.place).width : 0), nh = name.rows.length * lh + (a.place ? 16 : 0) + (note ? 16 : 0);
  const nx = home() ? Math.max(nw / 2 + 10, Math.min(room - nw / 2 - 10, tag.x)) : tag.x, ny = tag.y + tag.d;
  const nb = [nx - nw / 2 - 3, ny - 1, nx + nw / 2 + 3, ny + nh + 1], okName = strong || clear(nb);
  tag.name += ((okName ? 1 : 0) - tag.name) * e; if (okName) taken.push(nb);
  if (tag.name > 0.03) {
    g.globalAlpha = f.alpha * tag.name;
    if (strong) { g.fillStyle = 'rgba(4,14,14,.88)'; g.beginPath(); g.roundRect(nb[0] - 6, nb[1] - 4, nw + 18, nh + 9, 7); g.fill(); }
    let y = ny; g.font = bold; g.strokeStyle = 'rgba(2,10,10,.8)'; g.lineWidth = 4;
    for (const l of name.rows) { if (!strong) g.strokeText(l, nx, y); g.fillStyle = alarm ? AMBER : up || strong ? '#f5f8f3' : '#b4c2c4'; g.fillText(l, nx, y); y += lh; }
    if (a.strikes) { g.font = bold; const sx = nx + g.measureText(name.rows.at(-1)).width / 2 + 9; g.font = `700 13px ${FONT}`; g.textAlign = 'left'; g.strokeText('✕'.repeat(a.strikes), sx, y - lh); g.fillStyle = '#ff5a45'; g.fillText('✕'.repeat(a.strikes), sx, y - lh); g.textAlign = 'center'; }
    if (a.place) { g.font = plain; if (!strong) g.strokeText(a.place, nx, y); g.fillStyle = PLACE; g.fillText(a.place, nx, y); y += 16; }
    if (note) { g.font = plain; g.fillStyle = '#a9bbb2'; g.fillText(note, nx, y); }
  }
  if (!up) return null;

  // The tag is placed after every name, above the fish or, if something is there, under the name.
  return () => {
    const doing = wrap(a.text, plain, Math.min(strong ? 280 : big ? 230 : 178, room / 2 - 70), strong ? 2 : 1), clock = a.since && !alarm ? span(a.since) : '';
    g.font = plain;
    const cw = clock ? g.measureText(clock).width + 9 : 0, w = doing.w + cw + 18, h = doing.rows.length * 16 + 9;
    const cx = home() ? Math.max(w / 2 + 8, Math.min(room - w / 2 - 8, tag.x)) : tag.x, above = home() ? Math.max(50, tag.y - tag.u - h - 2) : tag.y - tag.u - h - 2, below = ny + nh + 5;
    const box = y => [cx - w / 2 - 2, y - 1, cx + w / 2 + 2, y + h + 1];
    if (!clear(box(tag.below ? below : above)) && clear(box(tag.below ? above : below))) tag.below = !tag.below;
    const cy = tag.below ? below : above, okChip = strong || alarm || clear(box(cy));
    tag.chip += ((okChip ? 1 : 0) - tag.chip) * e; if (okChip) taken.push(box(cy));
    if (tag.chip < 0.03) return;
    g.textBaseline = 'top'; g.globalAlpha = f.alpha * tag.chip;
    g.fillStyle = alarm ? AMBER : theme.chip || 'rgba(4,16,16,.9)'; g.beginPath(); g.roundRect(cx - w / 2, cy, w, h, 6); g.fill();
    if (!alarm) { g.globalAlpha *= 0.55; g.strokeStyle = tint; g.lineWidth = 1; g.stroke(); g.globalAlpha = f.alpha * tag.chip; }
    g.font = plain; g.textAlign = 'left'; g.fillStyle = alarm ? '#1c1503' : tint;
    doing.rows.forEach((l, i) => g.fillText(l, cx - w / 2 + 9, cy + 5 + i * 16));
    if (clock) { g.textAlign = 'right'; g.fillStyle = '#8fa79d'; g.fillText(clock, cx + w / 2 - 9, cy + 5); }
  };
}

// How far a project is: its name, a bar and the real count behind it.
function progress(s, z) {
  const [x, y] = pond.toScreen(s.x, s.y); if (x < -100 || x > W + 100 || y < -40 || y > H + 40) return;
  const { rows: [name], w } = wrap(s.name, `600 13px ${FONT}`, W > 820 ? 128 : 84, 1), pct = s.done == null ? '' : `${Math.floor(s.done * 100)}%`; g.font = `12px ${FONT}`;
  const small = W <= 820 || H < 640, note = small ? pct || s.note : s.note, nw = g.measureText(note).width, pw = pct && !small ? g.measureText(pct).width + 10 : 0, bw = Math.max(small ? 60 : 96, w + pw, nw), bh = small ? 34 : 43, l = x - bw / 2, t = y - bh / 2;
  taken.push([l - 9, t - 6, l + bw + 9, t + bh + 5]);
  g.globalAlpha = s.live ? 1 : 0.72; g.fillStyle = 'rgba(10,13,17,.88)'; g.beginPath(); g.roundRect(l - 8, t - 5, bw + 16, bh + 9, 5); g.fill();
  g.textBaseline = 'top'; g.textAlign = 'left'; g.font = `600 13px ${FONT}`; g.fillStyle = s.live ? '#eef2f6' : '#b6c0ca'; g.fillText(name, l, t);
  if (pw) { g.textAlign = 'right'; g.font = `600 12px ${FONT}`; g.fillText(pct, l + bw, t + 1); g.textAlign = 'left'; }
  let v = t + 19; if (s.done != null && !small) { g.fillStyle = 'rgba(205,218,232,.17)'; g.fillRect(l, v, bw, 4); g.fillStyle = s.live ? '#eef2f6' : '#93a0ac'; g.fillRect(l, v, bw * s.done, 4); v += 9; }
  g.font = `12px ${FONT}`; g.fillStyle = '#9eabb7'; g.fillText(note, l, v); g.globalAlpha = 1;
}

// A little laptop beside every agent that runs on another computer.
function laptops(z) {
  g.lineWidth = 1.4; g.lineJoin = 'round'; g.strokeStyle = PLACE;
  for (const a of shown.values()) {
    const f = a.place && pond.fish.get(a.id); if (!f) continue;
    const [mx, my] = pond.toScreen(...pond.at(f)), r = pond.reach(f)[1] * z * 0.7, x = mx + r + 10, y = my + r + 2;
    g.globalAlpha = f.alpha * (spotlight && a.tool !== spotlight ? 0.25 : 1);
    g.fillStyle = '#0b1420'; g.beginPath(); g.roundRect(x - 8, y - 6.5, 16, 12.5, 3); g.fill();
    g.beginPath(); g.roundRect(x - 3.5, y - 4, 7, 5, 1); g.moveTo(x - 5.5, y + 3.5); g.lineTo(x + 5.5, y + 3.5); g.stroke();
  }
  g.globalAlpha = 1;
}

// Curved wire between two fish. Returns a function giving the point at 0..1 along it.
function wire(a, b, bow) {
  const [x0, y0] = pond.toScreen(...pond.at(a)), [x1, y1] = pond.toScreen(...pond.at(b));
  const mx = (x0 + x1) / 2 - (y1 - y0) * bow, my = (y0 + y1) / 2 + (x1 - x0) * bow;
  return { path() { g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx, my, x1, y1); }, at: u => { const v = 1 - u; return [v * v * x0 + 2 * v * u * mx + u * u * x1, v * v * y0 + 2 * v * u * my + u * u * y1]; } };
}

function wiresAndRings(dt, now, z, fa, related) {
  // Wires: every helper to its parent. Working ones glow, finished ones stay as thin threads.
  g.globalCompositeOperation = 'lighter';
  const wires = new Map();
  for (const a of shown.values()) {
    const f = pond.fish.get(a.id), p = pond.fish.get(a.parent); if (!f || !p) continue;
    const l = wire(p, f, (f.seed - 0.5) * 0.24), up = awake(a), lit = related(a) && fa; wires.set(a.id, l);
    const alpha = Math.min(f.alpha, p.alpha) * (fa && !related(a) ? 0.35 : 1);
    g.strokeStyle = COLOR[a.tool]; l.path();
    if (up) {
      g.globalAlpha = alpha * 0.06; g.lineWidth = 7; g.stroke();
      g.globalAlpha = alpha * 0.45; g.lineWidth = 1.5; g.stroke();
    } else { g.globalAlpha = alpha * (lit ? 0.34 : 0.22); g.lineWidth = 1; g.stroke(); }
  }
  // Each real step sends a spark back to the parent and throws off a ring.
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i], f = pond.fish.get(s.id), l = wires.get(s.id); s.u += dt / 1.8;
    if (s.u > 1 || !f) { sparks.splice(i, 1); continue; }
    if (s.u < 0) continue;
    const [x, y] = pond.toScreen(...pond.at(f));
    g.strokeStyle = COLOR[s.tool]; g.globalAlpha = (1 - s.u) * 0.8; g.lineWidth = 2; g.beginPath(); g.arc(x, y, f.len * z * (0.3 + s.u * 0.65), 0, TAU); g.stroke();
    if (l) for (let j = 0; j < 9; j++) { const u = 1 - s.u * 1.12 + j * 0.013; if (u < 0 || u > 1) continue; const [px, py] = l.at(u); g.globalAlpha = (1 - j / 9) * 0.95; g.fillStyle = j ? COLOR[s.tool] : '#fff'; g.beginPath(); g.arc(px, py, 4.2 - j * 0.36, 0, TAU); g.fill(); }
  }
  // Working fish wear a turning ring; it spins faster for hands-on work than for thinking.
  for (const a of shown.values()) {
    const f = pond.fish.get(a.id); if (!f || !awake(a)) continue;
    const [x, y] = pond.toScreen(...f.spine[6]), r = f.len * 0.56 * z, dimmed = fa && !related(a) ? 0.4 : 1;
    if (a.state === 'wait') {
      const u = calm.matches ? 0.4 : pulse / 1.7;
      g.strokeStyle = AMBER; g.lineWidth = 2.5; g.globalAlpha = f.alpha; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke();
      g.globalAlpha = f.alpha * (1 - u); g.beginPath(); g.arc(x, y, r * (1 + u * 0.7), 0, TAU); g.stroke(); continue;
    }
    const spin = now * (a.act === 'think' ? 0.5 : a.act === 'delegate' ? 0.25 : 1.7) + f.seed * TAU;
    g.strokeStyle = COLOR[a.tool]; g.lineWidth = a.parent ? 1.6 : 2;
    g.globalAlpha = 0.16 * f.alpha * dimmed; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke();
    g.globalAlpha = 0.85 * f.alpha * dimmed;
    for (const o of a.parent ? [0] : [0, Math.PI]) { g.beginPath(); g.arc(x, y, r, spin + o, spin + o + (a.act === 'think' ? 0.7 : 1.25)); g.stroke(); }
  }
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
}

function overlay(dt, now) {
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.lineCap = 'round';
  const z = pond.cam.z, focus = shown.has(hovered) ? hovered : selected, fa = shown.get(focus);
  const related = a => !fa || a.id === focus || a.parent === focus || fa.parent === a.id || (fa.parent && a.parent === fa.parent);

  // Project names sit in the water behind everything.
  g.textAlign = 'center'; g.textBaseline = 'top'; g.font = `600 14px ${FONT}`;
  if (z > 0.62) for (const s of areas) { if (s.part) continue; const [x, y] = pond.toScreen(s.x, s.y); if (y < 46 || x > edge() - 40) continue; g.globalAlpha = s.live ? 0.8 : 0.62; g.strokeStyle = 'rgba(2,10,10,.7)'; g.lineWidth = 4; g.strokeText(s.name, x, y); g.fillStyle = theme.sign; g.fillText(s.name, x, y); }

  // Some worlds draw their own wires, sparks and rings in the scene itself.
  if (!pond.pulse) wiresAndRings(dt, now, z, fa, related);

  laptops(z);

  const ff = pond.fish.get(focus);
  // Text keeps clear of the header, the open panel, the zoom buttons and the feed.
  taken = [[0, -999, W, W > 820 ? 50 : 92], [edge() - 150, H - 56, W, H]]; if (edge() < W) taken.push([edge() - 6, 0, W, H]); if (wide()) taken.push([0, H - 275, 344, H]);
  for (const s of areas) if (s.part) progress(s, z);
  const chips = [];
  if (fa && ff) {
    const [x, y] = pond.toScreen(...pond.at(ff)), r = pond.ring(ff) * z; g.strokeStyle = '#f5f8f3'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(x, y, r, r * (pond.flat || 1), 0, 0, TAU); g.stroke();
    chips.push(label(fa, ff, true, dt)); g.globalAlpha = 1;
  }
  const rank = a => a.state === 'wait' ? 0 : a.parent ? 2 : 1;
  for (const a of [...shown.values()].filter(awake).sort((a, b) => rank(a) - rank(b))) {
    const f = pond.fish.get(a.id);
    if (f && a.id !== focus) chips.push(label(a, f, false, dt));
    g.globalAlpha = 1;
  }
  for (const draw of chips) draw?.();
  if (pond.shout?.text) { // what the overseer is really saying
    const { text, a, hard } = pond.shout, [x, y] = pond.toScreen(pond.shout.x, pond.shout.y), font = `600 13px ${FONT}`, { rows, w } = wrap(text, font, 250, 2), h = rows.length * 17 + 11, l = Math.max(8, Math.min(edge() - w - 30, x - w / 2 - 11)), top = Math.max(52, Math.min(H - h - 10, y - h - 6));
    g.globalAlpha = a; g.fillStyle = hard ? '#a32214' : '#3a1d10'; g.beginPath(); g.roundRect(l, top, w + 22, h, 7); g.fill(); g.strokeStyle = '#ff9a5c'; g.lineWidth = 1; g.stroke();
    g.font = font; g.textAlign = 'left'; g.textBaseline = 'top'; g.fillStyle = '#fff3ea'; rows.forEach((r, i) => g.fillText(r, l + 11, top + 6 + i * 17));
  }
  g.globalAlpha = 1;
  // Zoomed in, the resting ones get names too.
  if (z > (pond.close || 1.6)) for (const a of shown.values()) { const f = pond.fish.get(a.id); if (f && !awake(a) && a.id !== focus) { label(a, f, false, dt); g.globalAlpha = 1; } }
}

/* ---------- frame ---------- */
let last = 0, pulse = 0, now = 0;
function frame(ms) {
  requestAnimationFrame(frame);
  if (stats) return void (last = ms); // nothing to draw behind the numbers
  // 60 a second at most, and half that in the background or in heavier worlds, so your agents keep the machine.
  const busy = moving || goal || fingers.size || Math.hypot(...glide) > 4;
  if (ms - last < (document.hasFocus() && (busy || !pond.fps) ? 15 : 32)) return;
  const real = (ms - last) / 1000, dt = Math.min(0.05, real); last = ms; now += dt;
  moveCam(Math.min(0.25, real)); holding();
  pond.step(calm.matches ? dt * 0.15 : dt);
  pulse += dt;
  if (pulse > 1.7) { pulse = 0; if (!pond.pulse) for (const a of shown.values()) if (a.state === 'wait') { const f = pond.fish.get(a.id); if (f) pond.ripple(...pond.at(f), 1); } }
  pond.draw();
  overlay(dt, now);
}

/* ---------- live feed and activity chart ---------- */
function onFeed(items) {
  const first = !feed.length; pond.log?.(items, first);
  feed = feed.concat(items).filter(e => Date.now() - e.t < 10 * MIN);
  if (!first && !stats) items.slice(-24).forEach((e, i) => {
    const a = shown.get(e.id), f = pond.fish.get(e.id); if (!a || !f) return;
    if (e.act === 'told' && pond.told) return pond.told(e.id, e.text.replace(/^Overseer: /, ''), e.hard);
    if (pond.pulse) return pond.pulse(e.id, (i % 8) * 0.12);
    sparks.push({ id: e.id, tool: a.tool, u: -(i % 8) * 0.09 }); pond.ripple(f.x, f.y, 0.7);
  });
  drawFeed();
}
function drawFeed() {
  if (stats) return paintStats();
  const byId = new Map(data.agents.map(a => [a.id, a]));
  const items = feed.filter(e => byId.has(e.id) && (!spotlight || byId.get(e.id).tool === spotlight));
  const c = $('#chart'), w = 316, h = 38, d = c.getContext('2d'), n = 60, bins = Array.from({ length: n }, () => ({}));
  c.width = w * dpr; c.height = h * dpr; d.scale(dpr, dpr);
  for (const e of items) { const i = n - 1 - Math.floor((Date.now() - e.t) / (10 * MIN / n)); if (bins[i]) { const t = byId.get(e.id).tool; bins[i][t] = (bins[i][t] || 0) + 1; } }
  const max = Math.max(4, ...bins.map(b => Object.values(b).reduce((s, v) => s + v, 0))), bw = w / n;
  bins.forEach((b, i) => { let y = h; for (const t in TOOLS) if (b[t]) { const bh = b[t] / max * (h - 2); d.fillStyle = COLOR[t]; d.fillRect(i * bw, y - bh, bw - 1.5, bh); y -= bh; } if (y === h) { d.fillStyle = 'rgba(200,225,210,.2)'; d.fillRect(i * bw, h - 1.5, bw - 1.5, 1.5); } });
  $('#rate').textContent = items.length ? `${items.length} steps in the last 10 minutes` : 'No steps in the last 10 minutes';
  $('#feed ol').replaceChildren(...items.slice(-5).map(e => {
    const a = byId.get(e.id), b = el('button', { onclick: () => select(a.id) }, el('b', { textContent: a.title, style: `color:${TINT[a.tool]}` }), el('span', { textContent: e.text }));
    return el('li', {}, b);
  }));
}

/* ---------- plain numbers ---------- */
function paintStats() {
  if (stats) drawStats($('#stats'), { agents: data.agents.filter(a => !a.friend && inRange(a) && (!spotlight || a.tool === spotlight)), feed, range, past, pick: select, tools: TOOLS, el, row, awake, timer });
}
// Hourly counts for the longer ranges, asked for only while Stats is open.
let past = null, asking = false;
async function askPast() {
  if (!stats || range === 'now' || asking) return; asking = true;
  try { const r = await fetch('/api/history'); if (r.ok) past = await r.json(); } catch {} // the notice already says the connection dropped
  asking = false; paintStats(); if (!past?.ready) setTimeout(askPast, 2000);
}
function setStats(on) {
  stats = on; localStorage.stats = on ? 'on' : 'off';
  document.body.classList.toggle('stats', on); $('#stats').hidden = !on; $('#statsBtn').setAttribute('aria-pressed', on);
  // The numbers get the whole window; going back restores the list if it was open.
  if (on && view) show(null, true); else if (!on && !view && innerWidth > 1100 && localStorage.list !== 'off') show('list', true);
  drawFeed(); askPast();
}

/* ---------- controls ---------- */
const dot = a => { const d = el('i', { className: `dot ${a.tool} ${a.state === 'wait' ? 'wait' : awake(a) ? 'on' : a.failed ? 'failed' : ''}` }); return d; };

function drawHeader() {
  const mine = data.agents.filter(a => WATCH || !a.friend), live = mine.filter(awake), away = WATCH ? [] : data.agents.filter(a => a.friend && awake(a)), theirs = away.length, waiting = live.filter(a => a.state === 'wait');
  const shownResting = mine.filter(a => !awake(a) && inRange(a)).length;
  $('#tools').replaceChildren(...Object.entries(TOOLS).map(([tool, name]) => {
    const own = live.filter(a => a.tool === tool).length, far = away.filter(a => a.tool === tool).length, n = own + far, split = far ? ` (${own} yours, ${far} from friends)` : '';
    const idle = mine.filter(a => a.tool === tool && !awake(a) && inRange(a)).length;
    const b = el('button', { title: `${n} working${split}, ${idle} resting. Click to spotlight ${name}.` }, el('i', { className: `dot ${tool} ${n ? 'on' : ''}` }), el('span', { textContent: name }), n || !idle ? el('b', { textContent: n }) : el('em', { textContent: `${idle} resting` }));
    b.setAttribute('aria-pressed', spotlight === tool);
    b.setAttribute('aria-label', `${name}, ${n} working${split}, ${idle} resting`);
    b.onclick = () => { spotlight = spotlight === tool ? null : tool; layout(); drawHeader(); drawFeed(); if (view === 'list') drawList(); };
    return b;
  }));
  const busy = live.length - waiting.length;
  const text = live.length || theirs ? `${busy + theirs} working${theirs ? ` (${busy} yours, ${theirs} from friends)` : ''}, ${shownResting} resting` : WATCH ? data.agents.length ? "Everyone's resting." : '' : `Everyone's resting. Start an agent and it will surface here.`;
  const sum = $('#summary');
  sum.replaceChildren(text + data.sources.filter(s => s.place && !s.ok).map(s => `, can't reach the ${s.place}`).join(''));
  if (waiting.length) sum.append(el('button', { textContent: waiting.length === 1 ? '1 needs you' : `${waiting.length} need you`, onclick: () => select(waiting[0].id) }));
  document.title = waiting.length ? `(${waiting.length}) needs you · ${theme.name}` : live.length + theirs ? `${live.length + theirs} working · ${theme.name}` : theme.name;
  for (const b of document.querySelectorAll('#range button')) b.setAttribute('aria-pressed', b.dataset.range === range);
  $('#listBtn').setAttribute('aria-expanded', view === 'list');
  document.body.classList.toggle('open', !!view);
  $('#friendsBtn').setAttribute('aria-expanded', view === 'friends');
  const o = data.outage, box = $('#outage'), key = o && String(o.at);
  box.hidden = !o || localStorage.outageSeen === key;
  if (!box.hidden && box.dataset.sig !== JSON.stringify(o)) {
    box.dataset.sig = JSON.stringify(o);
    box.replaceChildren(el('div', {}, el('strong', { textContent: `${o.n} agents broke at ${new Date(o.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}, ${o.secs === 1 ? 'all at once' : `within ${o.secs} seconds`}` }), el('p', { textContent: o.why ? `They are not resting. The error: ${o.why}` : 'They are not resting. Something stopped them all.' })),
      el('button', { textContent: 'Show one', onclick: () => select(o.id) }), el('button', { textContent: 'Hide', onclick: () => { localStorage.outageSeen = key; box.hidden = true; } }));
  }
  const broken = data.sources.filter(s => !s.ok && !s.place).map(s => TOOLS[s.tool]);
  const notice = $('#notice');
  notice.hidden = WATCH || connected && !broken.length;
  notice.textContent = !connected ? 'Lost touch with Shoal. Start it again and this page will reconnect.' : `Can't read ${broken.join(' or ')} right now. Trying again every second.`;
}

const timer = t => { const s = el('time', { textContent: span(t) }); s.dataset.since = t; return s; };
const placeTag = a => a.place ? el('span', { className: 'place', textContent: a.place }) : null;
function row(a, kid) {
  const b = el('button', { className: 'row' + (kid ? ' kid' : '') + (awake(a) ? ' up' : '') }, dot(a),
    el('span', {}, el('strong', { textContent: a.title }, placeTag(a), a.strikes ? crosses(a.strikes) : null), el('small', { textContent: status(a) })), awake(a) && a.since ? timer(a.since) : null);
  b.dataset.id = a.id;
  b.onclick = () => select(a.id);
  b.onmouseenter = b.onfocus = () => { hovered = a.id; };
  b.onmouseleave = b.onblur = () => { hovered = null; };
  return b;
}
const closeBtn = () => { const b = el('button', { className: 'close', textContent: '✕', onclick: () => show(null) }); b.setAttribute('aria-label', 'Close'); b.dataset.id = 'close'; return b; };

function fill(...nodes) {
  // Rebuilding the panel must not lose the scroll position or keyboard focus.
  const top = panel.scrollTop, id = panel.contains(document.activeElement) && document.activeElement.dataset.id;
  nodes = nodes.filter(Boolean);
  // The talk box stays where it is, so typing in it is never interrupted.
  const keep = nodes.findIndex(n => n.dataset?.keep && n.parentNode === panel);
  if (keep < 0) panel.replaceChildren(...nodes);
  else { for (const n of [...panel.childNodes]) if (n !== nodes[keep]) n.remove(); nodes[keep].before(...nodes.slice(0, keep)); nodes[keep].after(...nodes.slice(keep + 1)); }
  panel.scrollTop = top;
  if (id && !panel.contains(document.activeElement)) [...panel.querySelectorAll('[data-id]')].find(n => n.dataset.id === id)?.focus();
}

function drawList() {
  const nodes = [closeBtn(), el('h2', { textContent: 'All agents' })];
  const mine = [...shown.values()].filter(a => !spotlight || a.tool === spotlight), ids = new Set(mine.map(a => a.id));
  const tops = mine.filter(a => !ids.has(a.parent)).sort(order);
  const add = (a, kid) => {
    nodes.push(row(a, kid));
    // Finished helpers fold away so the working ones stand out.
    const kids = kidsOf(a.id).filter(k => ids.has(k.id)), up = kids.filter(awake), down = kids.length - up.length;
    for (const k of up) add(k, true);
    if (down) nodes.push(el('button', { className: 'more in', textContent: `${down} finished ${down === 1 ? 'helper' : 'helpers'}`, onclick: () => select(a.id) }));
  };
  const working = tops.filter(awake), idle = new Map();
  if (working.length) { nodes.push(el('h3', { textContent: 'Working now' })); for (const a of working) add(a, false); }
  for (const a of tops) if (!awake(a)) { const p = a.project; idle.has(p) ? idle.get(p).push(a) : idle.set(p, [a]); }
  for (const [project, list] of idle) { nodes.push(el('h3', { textContent: `${project}, resting` })); for (const a of list) add(a, false); }
  if (nodes.length === 2) nodes.push(el('p', { className: 'meta', textContent: 'Nobody here. Try Everything to see older sessions.' }));
  fill(...nodes);
}

let detail = null, detailFor = null, unfolded = null;
// Repeats like five searches in a row read better as one line.
const squash = steps => steps.reduce((out, s) => { const p = out[out.length - 1]; if (p && p.text === s.text) p.n++; else out.push({ ...s, n: 1 }); return out; }, []);
async function drawAgent() {
  const id = selected, a = data.agents.find(x => x.id === id);
  if (!a) return show(null);
  const render = () => {
    const d = detailFor === id ? detail : null;
    const parent = data.agents.find(x => x.id === a.parent), kids = kidsOf(id);
    const back = el('button', { className: 'back', textContent: parent ? `‹ ${parent.title}` : '‹ All agents', onclick: () => parent ? select(parent.id) : show('list') });
    back.dataset.id = 'back';
    const some = unfolded === id ? kids : kids.slice(0, Math.max(4, kids.filter(awake).length));
    const more = some.length < kids.length && el('button', { className: 'more', textContent: `Show ${kids.length - some.length} more`, onclick: () => { unfolded = id; render(); } });
    const up = awake(a), text = up && a.after ? `${a.text}, after ${a.after}` : status(a), steps = squash(d?.steps || []);
    const section = (title, ...body) => body.some(Boolean) ? [el('h3', { textContent: title }), ...body] : [];
    fill(closeBtn(), back, el('h2', { textContent: a.title }, placeTag(a)),
      el('p', { className: 'meta', textContent: parent ? `Helper for ${parent.title}, in ${TOOLS[a.tool]}` : `${TOOLS[a.tool]}, in ${a.project === 'No folder' ? 'no folder' : a.project}` }),
      el('div', { className: 'now ' + (a.state === 'wait' ? 'wait' : up ? 'up' : '') }, el('p', { textContent: text }),
        up && a.started ? el('small', {}, 'Working for ', timer(a.started)) : null),
      talkBox({ a, reasons: data.reasons, helpers: kids.some(awake), onDone: (what, out) => {
        if (what === 'show') return data.agents.some(x => x.id === out.id) ? select(out.id) : null;
        const f = pond.fish.get(id); if (what === 'mad') { pond.scold ? pond.scold(id) : f && pond.ripple(f.x, f.y, 2); }
      } }),
      a.failed && d?.error && el('p', { className: 'meta', style: 'margin-top:8px', textContent: d.error }),
      ...section(a.parent ? 'Its job' : 'What you asked for', d?.asked && el('p', { className: 'said clamp', textContent: d.asked, title: d.asked })),
      ...section(`${kids.length} ${kids.length === 1 ? 'helper' : 'helpers'}, ${kids.filter(awake).length} working`, ...(kids.length ? [...some.map(k => row(k)), more] : [])),
      ...section(up ? "What it's been doing" : 'What it did last', steps.length > 0 && el('ol', {}, ...steps.map(s => el('li', { className: `step ${s.act} ${s.failed ? 'failed' : ''}`, title: s.raw || '' },
        el('span', { textContent: s.text + (s.n > 1 ? ` ×${s.n}` : '') }), el('time', { textContent: ago(s.t).replace(' ago', '') }))))),
      ...section('Last thing it said', d?.said && el('p', { className: 'said', textContent: d.said })),
      a.model && el('p', { className: 'meta', style: 'margin-top:20px', textContent: `Model: ${a.model}` }));
  };
  render();
  if (a.friend) return; // friends only share a summary
  try {
    const d = await (await fetch('/api/agent?id=' + encodeURIComponent(id))).json();
    if (selected === id && view === 'agent') { detail = d; detailFor = id; render(); }
  } catch {} // the notice already says the connection dropped
}

function show(next, quiet) {
  const was = view; view = next;
  if (view !== 'agent') selected = null;
  if (!quiet && !stats) if (view === 'list' || was === 'list' && !view) localStorage.list = view ? 'on' : 'off';
  panel.hidden = !view;
  if (!view) hovered = null;
  if (view !== 'agent' && slid) { slid = false; goHome(); } // undo the slide that select() made
  touched = Date.now(); layout(); drawHeader();
  if (view === 'list') drawList();
  if (view === 'agent') drawAgent();
  if (view === 'friends') drawFriends();
}
const drawFriends = () => fill(closeBtn(), el('h2', { textContent: 'Friends' }), sharePanel(data.friends));
// Leaving an agent returns to the list, unless the window is so small that the list would cover the view.
const back = () => show(view === 'agent' && !stats && innerWidth > 1100 && localStorage.list !== 'off' ? 'list' : null);
function select(id) {
  const f = pond.fish.get(id);
  hovered = null; selected = id; panel.scrollTop = 0; show('agent');
  if (!f || stats) return;
  pond.ripple(f.x, f.y, 1.1);
  const [x, y] = pond.toScreen(...pond.at(f)), c = cam();
  // Slide the view only if the one you picked is hidden, and only as far as needed.
  const low = W > 820 ? H - 120 : H * 0.45 - 70, dx = Math.min(0, edge() - 110 - x) + Math.max(0, 110 - x), dy = Math.min(0, low - y) + Math.max(0, 130 - y);
  if (x < 45 || x > edge() - 45 || y < 80 || y > low + 50) { slid = home() || slid; glide = [0, 0]; goal = { z: c.z, x: c.x - dx / c.z, y: c.y - dy / c.z }; }
}

/* ---------- the camera: scroll or pinch to zoom, drag to move, double-click to go in ---------- */
const ZMIN = 0.4, ZMAX = 6, cam = () => pond.cam;
let goal = null, glide = [0, 0], moving = false, slid = false;
const home = () => { const c = cam(); return Math.abs(c.z - 1) < 0.01 && Math.hypot(c.x, c.y) < 2; };
function clampCam() {
  const c = cam(); c.z = Math.max(ZMIN, Math.min(ZMAX, c.z));
  // Roam a little past the edges, but never so far that everyone is out of sight.
  const w = W / c.z / 2, h = H / c.z / 2; c.x = Math.max(-0.05 * W, Math.min(1.12 * W, c.x + w)) - w; c.y = Math.max(-0.05 * H, Math.min(1.05 * H, c.y + h)) - h;
}
// Zoom so that whatever is under (sx, sy) stays under it.
function zoomAt(sx, sy, factor) {
  const c = cam(), z = Math.max(ZMIN, Math.min(ZMAX, (goal?.z ?? c.z) * factor));
  slid = false; glide = [0, 0]; goal = { z, sx, sy, ax: sx / c.z + c.x, ay: sy / c.z + c.y };
}
const goHome = () => { glide = [0, 0]; goal = { z: 1, x: 0, y: 0 }; };
function moveCam(dt) {
  const c = cam(), was = [c.x, c.y, c.z], e = calm.matches ? 1 : 1 - Math.exp(-dt * 13);
  if (goal) {
    const z = c.z * (goal.z / c.z) ** e;
    if (goal.sx != null) { c.x = goal.ax - goal.sx / z; c.y = goal.ay - goal.sy / z; }
    else { c.x += (goal.x - c.x) * e; c.y += (goal.y - c.y) * e; }
    c.z = z;
    if (Math.abs(goal.z / z - 1) < 0.0015 && (goal.sx != null || Math.hypot(goal.x - c.x, goal.y - c.y) * z < 0.4)) { c.z = goal.z; if (goal.sx == null) { c.x = goal.x; c.y = goal.y; } else { c.x = goal.ax - goal.sx / c.z; c.y = goal.ay - goal.sy / c.z; } goal = null; }
  } else if (!fingers.size && Math.hypot(...glide) > 4) {
    c.x -= glide[0] * dt / c.z; c.y -= glide[1] * dt / c.z; const f = calm.matches ? 0 : Math.exp(-dt * 4.5); glide = glide.map(v => v * f);
  }
  clampCam();
  moving = Math.abs(was[0] - c.x) * c.z > 0.05 || Math.abs(was[1] - c.y) * c.z > 0.05 || was[2] !== c.z || !!drag?.moved;
  const pct = Math.round(c.z * 100) + '%'; if ($('#fit').textContent !== pct) $('#fit').textContent = pct;
}

const fingers = new Map();
let drag = null, tapped = 0, hold = null;
function holding() {
  if (hold && (!drag || drag.moved)) hold = null;
  if (!hold) return void (pond.charge && (pond.charge = null));
  const u = (performance.now() - hold.at - 180) / 700, id = hold.id; pond.charge = u > 0 ? { id, u: Math.min(1, u) } : null;
  if (u >= 1) { hold = pond.charge = null; drag.moved = true; select(id); getMad(id); }
}
ink.onpointerdown = e => {
  if (e.button > 1) return;
  if (e.button === 1) e.preventDefault();
  goal = null; glide = [0, 0]; fingers.set(e.pointerId, [e.clientX, e.clientY]); ink.setPointerCapture(e.pointerId);
  drag = { x: e.clientX, y: e.clientY, moved: fingers.size > 1, trail: [] };
  // In worlds that can show it, holding still on an agent you can tell off builds up to exactly that.
  const a = 'charge' in pond && fingers.size === 1 && data.agents.find(a => a.id === pond.hit(e.clientX, e.clientY));
  hold = a && a.tool === 'opencode' && !a.place && !a.friend && !a.replacedBy && (a.strikes || 0) < 3 ? { id: a.id, at: performance.now() } : null;
};
ink.onpointermove = e => {
  const old = fingers.get(e.pointerId), c = cam();
  if (old) {
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) { drag.moved = true; slid = false; }
    if (drag.moved) {
      const before = [...fingers.values()], mid = l => [l.reduce((s, p) => s + p[0], 0) / l.length, l.reduce((s, p) => s + p[1], 0) / l.length], far = l => l.length > 1 ? Math.hypot(l[0][0] - l[1][0], l[0][1] - l[1][1]) : 1;
      const a = mid(before), d0 = far(before); fingers.set(e.pointerId, [e.clientX, e.clientY]);
      const after = [...fingers.values()], b = mid(after), x = a[0] / c.z + c.x, y = a[1] / c.z + c.y;
      c.z = Math.max(ZMIN, Math.min(ZMAX, c.z * far(after) / Math.max(1, d0))); c.x = x - b[0] / c.z; c.y = y - b[1] / c.z; clampCam();
      const t = performance.now(); drag.trail.push([t, b[0] - a[0], b[1] - a[1]]); drag.trail = drag.trail.filter(p => t - p[0] < 100);
    }
  }
  hovered = drag?.moved ? null : pond.hit(e.clientX, e.clientY);
  ink.style.cursor = drag?.moved ? 'grabbing' : hovered ? 'pointer' : '';
};
// Letting go mid-swipe keeps the view sliding a little, at the speed of the last tenth of a second.
const lift = e => {
  fingers.delete(e.pointerId); if (fingers.size || !drag) return;
  const now = performance.now(), v = [0, 0]; for (const p of drag.trail) if (now - p[0] < 100) { v[0] += p[1] * 10; v[1] += p[2] * 10; }
  const cap = Math.min(1, 1300 / (Math.hypot(...v) || 1)); glide = v.map(n => n * cap); drag = null;
};
ink.onpointerup = e => {
  const moved = drag?.moved; lift(e); ink.style.cursor = '';
  if (moved || e.button) return;
  const id = pond.hit(e.clientX, e.clientY), c = cam();
  if (id) return select(id);
  if (performance.now() - tapped < 320) { tapped = 0; return zoomAt(e.clientX, e.clientY, 2); }
  tapped = performance.now();
  pond.ripple(e.clientX / c.z + c.x, e.clientY / c.z + c.y, 1);
  if (view === 'agent') back();
};
ink.onpointercancel = lift;
ink.onpointerleave = () => { hovered = null; };
ink.addEventListener('wheel', e => {
  e.preventDefault();
  const d = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 400 : 1);
  zoomAt(e.clientX, e.clientY, Math.exp(-Math.max(-240, Math.min(240, d)) * (e.ctrlKey ? 0.01 : 0.0022)));
}, { passive: false });
$('#zoomIn').onclick = () => zoomAt(edge() / 2, H / 2, 1.5);
$('#zoomOut').onclick = () => zoomAt(edge() / 2, H / 2, 1 / 1.5);
$('#fit').onclick = goHome;
for (const type of ['pointerdown', 'pointermove', 'wheel', 'keydown']) addEventListener(type, () => { touched = Date.now(); }, { passive: true, capture: true });
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || /^(TEXTAREA|INPUT)$/.test(e.target.tagName)) return;
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], c = cam();
  if (e.key === 'Escape') { if (view === 'agent') back(); else if (!stats && !home()) goHome(); else if (view) show(null); }
  else if (e.key === '+' || e.key === '=') $('#zoomIn').onclick();
  else if (e.key === '-') $('#zoomOut').onclick();
  else if (e.key === '0') goHome();
  else if (step && !panel.contains(document.activeElement)) { const g0 = goal?.sx == null && goal || { z: c.z, x: c.x, y: c.y }; goal = { z: g0.z, x: g0.x + step[0] * 140 / c.z, y: g0.y + step[1] * 140 / c.z }; }
});
$('#listBtn').onclick = () => show(view === 'list' ? null : 'list');
$('#friendsBtn').onclick = () => show(view === 'friends' ? null : 'friends');
$('#statsBtn').onclick = () => setStats(!stats);
$('#range').onclick = e => { if (e.target.dataset.range) { range = localStorage.range = e.target.dataset.range; layout(true); drawHeader(); paintStats(); askPast(); if (view === 'list') drawList(); } };

function resize() {
  W = innerWidth; H = innerHeight; dpr = Math.min(2, devicePixelRatio || 1);
  if (!W || !H) return;
  room = W - (W > 1100 && localStorage.list !== 'off' ? 366 : 0);
  ink.width = W * dpr; ink.height = H * dpr;
  // 1.5x is plenty for the scene; the text layer above stays fully sharp.
  pond.resize(W, H, Math.min(1.5, dpr)); clampCam(); layout();
}

const refresh = () => { layout(); drawHeader(); paintStats(); if (view === 'list') drawList(); if (view === 'agent') drawAgent(); if (view === 'friends') drawFriends(); };
try {
  pond = await theme.load($('#pond'));
  panel.hidden = !view;
  $('#pond').addEventListener('webglcontextlost', () => location.reload());
  addEventListener('resize', resize);
  resize(); setStats(stats);
  if (WATCH) watchRoom({ el, themes, theme, onData: d => { connected = true; data = d; refresh(); } });
  const stream = WATCH ? {} : new EventSource('/api/stream');
  stream.onopen = () => { feed = []; };
  stream.onmessage = e => { connected = true; data = JSON.parse(e.data); refresh(); };
  if (!WATCH) stream.addEventListener('feed', e => onFeed(JSON.parse(e.data)));
  setInterval(() => { for (const n of document.querySelectorAll('[data-since]')) n.textContent = span(+n.dataset.since); }, 1000);
  setInterval(drawFeed, 5000);
  setInterval(askPast, 60e3);
  stream.onerror = () => { connected = false; drawHeader(); };
  setInterval(refresh, 30e3); // keeps "5 min ago" honest and lets finished agents sink
  requestAnimationFrame(frame);
} catch (e) {
  console.error(e);
  $('#summary').textContent = `${theme.name} could not start. Turn on hardware acceleration in your browser, then reload.`;
}
