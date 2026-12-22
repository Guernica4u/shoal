// The Stats view: the same agents as plain numbers. Draws into #stats, works the same in every theme.
const MIN = 60e3, SPAN = 10;
const DOING = { read: 'Reading', search: 'Searching', edit: 'Editing', run: 'Running commands', web: 'On the web', delegate: 'Sending out helpers', say: 'Talking', write: 'Talking', think: 'Thinking', wait: 'Asking you' };
const RANGE = { now: 'last 10 minutes', today: 'last 24 hours', all: 'all time' };

export function drawStats(root, { agents, feed, range, tools, el, row, awake, timer }) {
  const up = agents.filter(awake), done = agents.filter(a => !awake(a)), byId = new Map(agents.map(a => [a.id, a]));
  const steps = feed.filter(e => byId.has(e.id) && Date.now() - e.t < SPAN * MIN);
  const tally = (list, key) => { const m = new Map(); for (const x of list) { const k = key(x); m.set(k, (m.get(k) || 0) + 1); } return m; };
  // Helpers count toward their session's project, wherever they happen to be working.
  const home = a => { for (let i = 0; i < 9 && byId.has(a.parent); i++) a = byId.get(a.parent); return a.project; };
  const num = n => n.toLocaleString('en-US');
  const section = (title, note, ...body) => el('section', {}, el('h2', {}, title, note && el('small', { textContent: note })), ...body);

  const waiting = up.filter(a => a.state === 'wait').length;
  const tiles = el('dl', { className: 'tiles' }, ...[
    ['Working now', up.length - waiting], ['Waiting on you', waiting, waiting && 'wait'], ['Steps, last 10 minutes', steps.length],
    [`Finished, ${RANGE[range]}`, done.filter(a => !a.failed).length], [`Ended in an error, ${RANGE[range]}`, done.filter(a => a.failed).length],
  ].map(([name, n, tone]) => el('div', { className: tone || '' }, el('dt', { textContent: name }), el('dd', { textContent: num(n) }))));

  /* who is working, in the order they started so the rows hold still */
  const perAgent = tally(steps, e => e.id), table = el('table', { className: 'who' });
  table.append(el('thead', {}, el('tr', {}, ...['Agent', 'Doing', 'For', 'Steps'].map(t => el('th', { textContent: t, scope: 'col' })))),
    el('tbody', {}, ...up.sort((a, b) => (b.state === 'wait') - (a.state === 'wait') || a.created - b.created || (a.id < b.id ? -1 : 1)).map(a =>
      el('tr', {}, el('td', {}, row(a)), el('td', { textContent: a.text }), el('td', {}, a.started ? timer(a.started) : ''), el('td', { textContent: num(perAgent.get(a.id) || 0) })))));

  /* steps per minute, stacked by tool */
  const bins = Array.from({ length: SPAN }, () => ({ all: 0 }));
  for (const e of steps) { const b = bins[SPAN - 1 - Math.floor(Math.max(0, Date.now() - e.t) / MIN)], t = byId.get(e.id).tool; if (b) { b[t] = (b[t] || 0) + 1; b.all++; } }
  const most = Math.max(...bins.map(b => b.all)), size = 10 ** Math.floor(Math.log10(Math.max(4, most) / 2)), top = [2, 4, 6, 10, 20].map(n => n * size).find(n => n >= most && n >= 4);
  const chart = el('div', { className: 'chart' },
    ...[1, 0.5, 0].map(v => { const line = el('div', { className: 'grid' }, el('span', { textContent: num(top * v) })); line.style.bottom = v * 100 + '%'; return line; }),
    el('div', { className: 'cols' }, ...bins.map((b, i) => {
      const ago = SPAN - 1 - i, when = ago ? `${ago} to ${ago + 1} min ago` : 'Last minute', used = Object.keys(tools).filter(t => b[t]);
      const col = el('div', { className: 'col', tabIndex: 0 }, el('div', { className: 'tip' }, el('b', { textContent: `${when}: ${num(b.all)}` }), ...used.map(t => el('span', {}, el('i', { className: 'dot on ' + t }), `${tools[t]} ${num(b[t])}`))),
        ...used.map(t => { const s = el('i', { className: 'seg ' + t }); s.style.height = b[t] / top * 100 + '%'; return s; }).reverse());
      col.dataset.id = 'col' + i; col.setAttribute('role', 'img'); col.setAttribute('aria-label', `${when}, ${b.all} steps. ${used.map(t => `${tools[t]} ${b[t]}`).join(', ')}`);
      return col;
    })));

  /* one row per tool: doubles as the chart's legend */
  const perTool = tally(steps, e => byId.get(e.id).tool), toolTable = el('table');
  toolTable.append(el('thead', {}, el('tr', {}, ...['Tool', 'Working', 'Resting', 'Steps'].map(t => el('th', { textContent: t, scope: 'col' })))),
    el('tbody', {}, ...Object.entries(tools).map(([t, name]) => el('tr', {}, el('td', {}, el('i', { className: 'dot on ' + t }), name),
      ...[up.filter(a => a.tool === t).length, done.filter(a => a.tool === t).length, perTool.get(t) || 0].map(n => el('td', { textContent: num(n) }))))));

  const bars = (map, keep = 7) => {
    let list = [...map].sort((a, b) => b[1] - a[1]);
    if (list.length > keep + 1) list = [...list.slice(0, keep), [`${list.length - keep} others`, list.slice(keep).reduce((s, x) => s + x[1], 0)]];
    const max = Math.max(1, ...list.map(x => x[1]));
    return el('ul', { className: 'bars' }, ...list.map(([name, n]) => { const b = el('i'); b.style.width = n / max * 100 + '%'; return el('li', {}, el('span', { textContent: name, title: name }), el('div', {}, b, el('b', { textContent: num(n) }))); }));
  };
  const none = text => el('p', { className: 'none', textContent: text });

  // Rebuilding must not lose keyboard focus or the scroll position.
  const y = root.scrollTop, id = root.contains(document.activeElement) && document.activeElement.dataset.id;
  root.replaceChildren(el('div', { className: 'page' }, tiles,
    section('Working now', up.length ? 'steps are from the last 10 minutes' : '', up.length ? table : none('Nobody is working right now.')),
    el('div', { className: 'pair' },
      section('Steps per minute', 'last 10 minutes', chart, el('div', { className: 'ends' }, el('span', { textContent: '10 min ago' }), el('span', { textContent: 'Now' }))),
      section('Tools', '', toolTable)),
    el('div', { className: 'pair' },
      section("What they've been doing", 'steps, last 10 minutes', steps.length ? bars(tally(steps, e => DOING[e.act] || 'Other')) : none('No steps in the last 10 minutes.')),
      section('Projects', `agents, ${RANGE[range]}`, agents.length ? bars(tally(agents, home)) : none('No agents in this time.')))));
  root.scrollTop = y;
  if (id) [...root.querySelectorAll('[data-id]')].find(n => n.dataset.id === id)?.focus();
}
