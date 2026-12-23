// The Themes page: each world runs live in its own strip, with a small made-up crew.
import { TAU, seedOf } from './gl.js';
import { themes } from './themes.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)'), box = document.querySelector('#worlds');
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(Boolean)); return n; };
const TOOLS = ['claude', 'opencode'], LABEL = ['Claude Code', 'OpenCode'];

// Three sessions, with helpers. Placed around the middle of a W by H strip.
function crew(W, H, seen) {
  const k = Math.min(1.25, Math.max(0.6, Math.min(seen / 640, H / 760))), out = [], tall = H > W * 0.9;
  const add = (id, parent, kind, dx, dy, act, up = true) => {
    const x = W / 2 + dx * k, y = H * (tall ? 0.40 : 0.44) + dy * k, seed = seedOf(id), u = t => t * TAU / (18 + seed * 10) + seed * TAU, r = up ? (parent ? 17 : 26) : 8;
    out.push({ id, parent, kind, x, y, up, act, wait: false, fresh: false, dim: false, hot: false, busy: 1, depth: up ? 0 : 0.4,
      length: (up ? (parent ? 92 : 150) : parent ? 34 : 62) * k, path: t => [x + Math.cos(u(t)) * r * k, y + Math.sin(u(t)) * r * 0.6 * k] });
  };
  add('a', '', 0, -70, -40, 'edit'); add('a1', 'a', 0, -235, -125, 'read'); add('a2', 'a', 0, -215, 60, 'run'); add('a3', 'a', 0, 40, -205, 'think');
  add('b', '', 1, 165, 105, 'think'); add('b1', 'b', 1, 255, -70, 'edit'); add('c', '', 1, -110, 235, 'run'); add('c1', 'c', 1, 75, 290, 'edit');
  add('r1', '', 0, 215, 255, '', false); add('r2', '', 1, -270, 190, '', false);
  return out;
}

const live = [];
for (const t of themes) {
  const canvas = el('canvas'), card = el('a', { className: 'world ' + t.id, href: '/' + t.id }, canvas,
    el('div', {}, el('h1', { textContent: t.name }), t.say && el('small', { textContent: t.say }), el('p', { textContent: t.about }),
      el('ul', {}, ...t.who.map((w, i) => el('li', {}, el('i', { className: 'dot on ' + TOOLS[i] }), `${w}: ${LABEL[i]}`)))));
  canvas.setAttribute('aria-hidden', 'true'); box.append(card);
  t.load(canvas).then(world => { const v = { t, world, canvas, card, look: 0 }; live.push(v); fit(v);
    // Made-up steps for the made-up crew, so the clocks have something on them.
    world.log?.(['a', 'a1', 'a2', 'a3', 'b', 'b1', 'c', 'c1'].flatMap(id => Array.from({ length: 14 + seedOf(id) * 26 | 0 }, (_, i) => ({ id, t: Date.now() - (seedOf(id + i) ** 1.4) * 590e3 })))); }).catch(e => { console.error(e); card.classList.add('off'); });
  card.onpointerenter = card.onfocus = () => { for (const v of live) v.hot = v.card === card; box.dataset.hot = t.id; };
  card.onpointerleave = card.onblur = () => { for (const v of live) v.hot = false; delete box.dataset.hot; };
}
function fit(v) {
  const r = v.canvas.getBoundingClientRect(); if (!r.width) return;
  v.W = Math.round(r.width); v.H = Math.round(r.height);
  v.world.resize(v.W, v.H, Math.min(1.25, devicePixelRatio || 1)); v.world.set(crew(v.W, v.H, Math.min(v.W, innerWidth > 1000 ? innerWidth / themes.length : innerWidth))); v.canvas.classList.add('ready');
}
addEventListener('resize', () => live.forEach(fit));

let last = 0, beat = 0;
requestAnimationFrame(function frame(ms) {
  requestAnimationFrame(frame);
  if (ms - last < 15) return;
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; beat += dt;
  const act = beat > 0.9 && (beat = 0, true);
  for (const v of live) {
    if (!v.W) continue;
    // Lean in slightly on the one being pointed at.
    v.look += ((v.hot && !calm.matches ? 1 : 0) - v.look) * (1 - Math.exp(-dt * 4));
    const z = 1 + v.look * 0.12; Object.assign(v.world.cam, { z, x: v.W / 2 * (1 - 1 / z), y: v.H * 0.4 * (1 - 1 / z) });
    if (act) { const who = ['a1', 'a2', 'a3', 'b1', 'c1', 'a', 'c'][Math.random() * 7 | 0]; const f = v.world.fish.get(who); v.world.log?.([{ id: who, t: Date.now() }]); if (v.world.pulse) v.world.pulse(who); else if (f) v.world.ripple(f.x, f.y, 0.8); }
    v.world.step(calm.matches ? dt * 0.15 : dt); v.world.draw();
  }
});

const stream = new EventSource('/api/stream');
stream.onmessage = e => { const n = JSON.parse(e.data).agents.filter(a => !a.friend && a.state !== 'idle').length; document.querySelector('#count').textContent = n ? `${n} of your agents ${n === 1 ? 'is' : 'are'} working right now` : 'None of your agents are working right now'; };
