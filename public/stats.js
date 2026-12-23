// The Stats view: the same agents as graphs. Draws into #stats, works the same in every theme.
// "Now" uses the live feed, minute by minute. The longer ranges use the hourly counts from history.mjs.
const MIN = 60e3, HOUR = 60 * MIN;
const DOING = { read: 'Reading', search: 'Searching', edit: 'Editing', run: 'Running commands', web: 'On the web', delegate: 'Sending out helpers', say: 'Talking', write: 'Talking', think: 'Planning', wait: 'Asking you' };
const RANGE = { now: 'last 10 minutes', today: 'last 24 hours', all: 'last 7 days' };
const num = n => n.toLocaleString('en-US');
const hour = d => d.toLocaleTimeString([], { hour: 'numeric' }), day = d => d.toLocaleDateString([], { weekday: 'short' });

// Slices of time, oldest first, each knowing who did what in it: slice.who is agent -> { act: steps }.
function slices(range, feed, past, known) {
  const now = Date.now(), out = [];
  const put = (s, id, act, n) => { if (!s || !known.has(id)) return; let w = s.who.get(id); if (!w) s.who.set(id, w = {}); w[act] = (w[act] || 0) + n; };
  if (range === 'now') {
    for (let i = 9; i >= 0; i--) out.push({ who: new Map(), name: i ? `${i} to ${i + 1} min ago` : 'Last minute', tick: i === 9 ? '10 min ago' : i === 4 ? '5 min ago' : i ? '' : 'Now' });
    for (const e of feed) put(out[9 - Math.floor(Math.max(0, now - e.t) / MIN)], e.id, e.act, 1);
    return out;
  }
  const at = new Map();
  if (range === 'today') {
    const h1 = Math.floor(now / HOUR);
    for (let h = h1 - 23; h <= h1; h++) {
      const d = new Date(h * HOUR), s = { who: new Map(), name: h === h1 ? `Since ${hour(d)}` : `${day(d)}, ${hour(d)} to ${hour(new Date((h + 1) * HOUR))}`, tick: h === h1 ? 'Now' : (h1 - h) % 4 === 3 ? hour(d) : '' };
      out.push(s); at.set(h, s);
    }
  } else {
    const days = new Map();
    for (let i = 6; i >= 0; i--) { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - i); const s = { who: new Map(), name: i ? d.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' }) : 'Today so far', tick: i ? day(d) : 'Today' }; out.push(s); days.set(d.toDateString(), s); }
    for (const [h] of past.rows) if (!at.has(h)) at.set(h, days.get(new Date(h * HOUR).toDateString()));
  }
  for (const [h, id, act, n] of past.rows) put(at.get(h), id, act, n);
  return out;
}

export function drawStats(root, { agents, feed, range, past, tools, el, row, awake, timer, pick }) {
  const up = agents.filter(awake), done = agents.filter(a => !awake(a)), byId = new Map(agents.map(a => [a.id, a]));
  const tally = (list, key, worth = () => 1) => { const m = new Map(); for (const x of list) { const k = key(x); m.set(k, (m.get(k) || 0) + worth(x)); } return m; };
  // Helpers count toward their session's project, wherever they happen to be working.
  const home = a => { for (let i = 0; i < 9 && byId.has(a.parent); i++) a = byId.get(a.parent); return a.project; };
  const section = (title, note, ...body) => el('section', {}, el('h2', {}, title, note && el('small', { textContent: note })), ...body);
  const none = text => el('p', { className: 'none', textContent: text });
  const counting = range !== 'now' && !past?.ready, when = RANGE[range];

  const time = slices(range, feed, past || { rows: [] }, byId), perAgent = new Map(), perAct = new Map();
  for (const s of time) {
    s.all = 0; s.tool = {};
    for (const [id, acts] of s.who) for (const [act, n] of Object.entries(acts)) {
      const t = byId.get(id).tool, name = DOING[act] || 'Other';
      s.all += n; s.tool[t] = (s.tool[t] || 0) + n; perAgent.set(id, (perAgent.get(id) || 0) + n); perAct.set(name, (perAct.get(name) || 0) + n);
    }
  }
  const total = time.reduce((s, b) => s + b.all, 0), did = [...perAgent.keys()].map(id => byId.get(id)), steps = a => perAgent.get(a.id) || 0;

  const waiting = up.filter(a => a.state === 'wait').length, ended = range === 'all' ? 'all time' : when;
  const tiles = el('dl', { className: 'tiles' }, ...[
    ['Working now', up.length - waiting], ['Waiting on you', waiting, waiting && 'wait'], [`Steps, ${when}`, counting ? '…' : total],
    [`Finished, ${ended}`, done.filter(a => !a.failed).length], [`Ended in an error, ${ended}`, done.filter(a => a.failed).length],
  ].map(([name, n, tone]) => el('div', { className: tone || '' }, el('dt', { textContent: name }), el('dd', { textContent: typeof n === 'number' ? num(n) : n }))));

  /* the frame both time graphs share: round numbers up the side, one hover strip per slice, times along the bottom */
  const used = Object.keys(tools).filter(t => time.some(s => s.tool[t]));
  const round = most => { const size = 10 ** Math.floor(Math.log10(Math.max(4, most) / 2)); return [2, 4, 6, 10, 20].map(n => n * size).find(n => n >= most && n >= 4); };
  const plot = (id, top, under, inside, say, tip) => el('div', {}, el('div', { className: 'chart ' + id },
    ...[1, 0.5, 0].map(v => { const line = el('div', { className: 'grid' }, el('span', { textContent: num(top * v) })); line.style.bottom = v * 100 + '%'; return line; }), under,
    el('div', { className: 'cols' }, ...time.map((s, i) => {
      const col = el('div', { className: 'col', tabIndex: 0 }, el('div', { className: 'tip' }, el('b', { textContent: say(s) }), el('small', { textContent: s.name }), ...tip(s)), ...inside(s));
      if (i < 2) col.classList.add('first'); if (i > time.length - 3) col.classList.add('last');
      col.dataset.id = id + i; col.setAttribute('role', 'img'); col.setAttribute('aria-label', `${s.name}: ${say(s)}`); return col;
    }))), el('div', { className: 'ticks' }, ...time.map(s => el('span', {}, s.tick && el('i', { textContent: s.tick })))));
  const count = (n, one) => `${num(n)} ${one}${n === 1 ? '' : 's'}`;

  const stepsTop = round(Math.max(...time.map(s => s.all)));
  const stepsPlot = plot('steps', stepsTop, null,
    s => used.filter(t => s.tool[t]).reverse().map(t => { const b = el('i', { className: 'seg ' + t }); b.style.height = s.tool[t] / stepsTop * 100 + '%'; return b; }),
    s => count(s.all, 'step'), s => used.filter(t => s.tool[t]).map(t => el('span', {}, el('i', { className: 'dot on ' + t }), `${tools[t]} ${num(s.tool[t])}`)));
  const legend = used.length > 1 ? el('p', { className: 'legend' }, ...used.map(t => el('span', {}, el('i', { className: 'dot on ' + t }), tools[t]))) : null;

  const crowdTop = round(Math.max(...time.map(s => s.who.size))), pts = time.map((s, i) => [(i + 0.5) / time.length * 100, 100 - s.who.size / crowdTop * 100]);
  const svg = (tag, at, ...kids) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in at) n.setAttribute(k, at[k]); n.append(...kids); return n; };
  const path = 'M' + pts.map(p => p.map(v => v.toFixed(2)).join(' ')).join('L');
  const crowd = plot('crowd', crowdTop, svg('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, svg('path', { class: 'area', d: `${path}L${pts.at(-1)[0]} 100L${pts[0][0]} 100Z` }), svg('path', { class: 'line', d: path })),
    s => { const d = el('i', { className: 'pin' }); d.style.bottom = s.who.size / crowdTop * 100 + '%'; return [d]; }, s => count(s.who.size, 'agent'), () => []);

  /* who did the most, and when: darker is quieter, brighter is busier */
  const best = did.sort((a, b) => steps(b) - steps(a) || (a.id < b.id ? -1 : 1)).slice(0, 10), peak = Math.max(1, ...time.flatMap(s => best.map(a => Object.values(s.who.get(a.id) || {}).reduce((x, y) => x + y, 0))));
  const heat = el('div', { className: 'heat' }, ...best.map(a => {
    const name = el('button', { onclick: () => pick(a.id), title: a.title }, el('i', { className: `dot on ${a.tool}` }), el('span', { textContent: a.title })); name.dataset.id = 'heat' + a.id;
    const cells = el('div', { className: 'cells' }, ...time.map(s => { const n = Object.values(s.who.get(a.id) || {}).reduce((x, y) => x + y, 0), c = el('i', { title: `${s.name}: ${count(n, 'step')}` }); if (n) c.style.background = `color-mix(in oklab, #6da7ec ${Math.round(18 + 82 * Math.sqrt(n / peak))}%, #15181d)`; return c; }));
    cells.setAttribute('aria-hidden', 'true');
    return el('div', {}, name, cells, el('b', { textContent: num(steps(a)) }));
  }), el('div', { className: 'foot' }, el('span'), el('div', { className: 'ticks' }, ...time.map(s => el('span', {}, s.tick && el('i', { textContent: s.tick })))), el('span')));

  const bars = (map, keep = 7) => {
    let list = [...map].sort((a, b) => b[1] - a[1]);
    if (list.length > keep + 1) list = [...list.slice(0, keep), [`${list.length - keep} others`, list.slice(keep).reduce((s, x) => s + x[1], 0)]];
    const max = Math.max(1, ...list.map(x => x[1]));
    return el('ul', { className: 'bars' }, ...list.map(([name, n]) => { const b = el('i'); b.style.width = n / max * 100 + '%'; return el('li', {}, el('span', { textContent: name, title: name }), el('div', {}, b, el('b', { textContent: num(n) }))); }));
  };

  /* who is working, in the order they started so the rows hold still */
  const table = el('table', { className: 'who' });
  table.append(el('thead', {}, el('tr', {}, ...['Agent', 'Doing', 'Working for', 'Steps'].map(t => el('th', { textContent: t, scope: 'col' })))),
    el('tbody', {}, ...[...up].sort((a, b) => (b.state === 'wait') - (a.state === 'wait') || a.created - b.created || (a.id < b.id ? -1 : 1)).map(a =>
      el('tr', {}, el('td', {}, row(a)), el('td', { textContent: a.text }), el('td', {}, a.started ? timer(a.started) : ''), el('td', { textContent: counting ? '…' : num(steps(a)) })))));

  // Rebuilding must not lose keyboard focus or the scroll position.
  const y = root.scrollTop, id = root.contains(document.activeElement) && document.activeElement.dataset.id;
  const graphs = counting ? [section('Steps', when, none('Counting the last 7 days of steps. The first time takes up to a minute.'))]
    : !total ? [section('Steps', when, none(`No steps in the ${when}.`))] : [
      section(`Steps per ${{ now: 'minute', today: 'hour', all: 'day' }[range]}`, when, legend, stepsPlot),
      el('div', { className: 'pair' }, section('Agents at work', `${range === 'now' ? 'each minute' : range === 'today' ? 'each hour' : 'each day'}, ${when}`, crowd), section("What they've been doing", `steps, ${when}`, bars(perAct))),
      section('Busiest agents', `steps, ${when}. Brighter is busier`, heat),
      el('div', { className: 'pair' }, section('Projects', `steps, ${when}`, bars(tally(did, home, steps))), section('Models', `steps, ${when}`, bars(tally(did, a => a.model || 'Unknown', steps)))),
    ];
  if (past?.bad?.length && range !== 'now') graphs.unshift(el('p', { className: 'none', textContent: `Couldn't read ${past.bad.map(t => tools[t]).join(' or ')} just now, so those steps may be missing.` }));
  root.replaceChildren(el('div', { className: 'page' }, tiles, ...graphs,
    section('Working now', up.length && total ? `steps are from the ${when}` : '', up.length ? table : none('Nobody is working right now.'))));
  root.scrollTop = y;
  if (id) [...root.querySelectorAll('[data-id]')].find(n => n.dataset.id === id)?.focus();
}
