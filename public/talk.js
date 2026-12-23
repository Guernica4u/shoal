// The box in an agent's panel for talking to it: message, get mad, stop, replace.
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(k => k != null && k !== false)); return n; };
const boxes = new Map();

async function send(ask) {
  const r = await fetch('/api/act', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(ask) });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(out.error || 'Shoal did not answer.');
  return out;
}

export const crosses = n => { const s = el('span', { className: 'strikes', textContent: '✕'.repeat(n) }); s.setAttribute('aria-label', `${n} ${n === 1 ? 'strike' : 'strikes'}`); return s; };

// One box per agent, kept between redraws so nothing you typed is lost. ctx: { a, name, reasons, helpers, onDone(what, result) }
export function talkBox(ctx) {
  const { a } = ctx;
  let box = boxes.get(a.id);
  if (!box) {
    const node = el('div', { className: 'talk' }), text = el('textarea', { rows: 2, maxLength: 6000 });
    node.dataset.keep = '1'; box = { node, text, mode: '', note: '', bad: false, busy: false, sig: '' };
    text.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); box.mode === 'mad' ? null : box.go('say'); } if (e.key === 'Escape') text.blur(); };
    boxes.set(a.id, box);
  }
  box.ctx = ctx;
  box.go = async (what, more = {}) => {
    if (box.busy) return;
    if (what === 'say' && !box.text.value.trim()) return box.text.focus();
    box.busy = true; box.note = ''; paint(box);
    try {
      const out = await send({ id: a.id, do: what, text: what === 'say' || what === 'mad' ? box.text.value : '', ...more });
      if (what === 'say' || what === 'mad') box.text.value = '';
      box.note = out.note; box.bad = false; box.mode = ''; box.ctx.onDone(what, out);
    } catch (e) { box.note = e.message; box.bad = true; }
    box.busy = false; paint(box);
    clearTimeout(box.timer); if (!box.bad) box.timer = setTimeout(() => { box.note = ''; paint(box); }, 6000);
  };
  paint(box);
  return box.node;
}

// Opens the telling-off choices for one agent. Nothing is sent until one is picked.
export function getMad(id) { const box = boxes.get(id); if (box) { box.mode = 'mad'; box.note = ''; paint(box); box.text.focus(); } }

function paint(box) {
  const { a, reasons, helpers, name } = box.ctx, n = a.strikes || 0, up = a.state !== 'idle', out = n >= 3;
  const sig = JSON.stringify([n, up, box.mode, box.note, box.busy, a.replacedBy, helpers]);
  if (sig === box.sig) return; box.sig = sig;
  const cant = a.friend ? `This is ${a.friend}'s agent. You can watch it, but not control it.` : a.place ? `This one is on the ${a.place}. You can watch it, but not message it from here.` : a.tool === 'claude' ? "Shoal can't message Claude Code agents. Talk to this one in the Claude app." : '';
  if (cant) return box.node.replaceChildren(el('p', { className: 'meta', textContent: cant }));
  if (a.replacedBy) return box.node.replaceChildren(el('p', { className: 'meta', textContent: 'Fired after three strikes. ' }, el('button', { className: 'more', textContent: 'Show the new one', onclick: () => box.ctx.onDone('show', { id: a.replacedBy }) })));
  const mode = m => () => { box.mode = box.mode === m ? '' : m; box.note = ''; paint(box); if (m === 'mad' && box.mode) box.text.focus(); };
  const btn = (textContent, onclick, className = '') => el('button', { textContent, onclick, className, disabled: box.busy });
  box.text.placeholder = box.mode === 'mad' ? 'What did it do wrong? You can leave this empty.' : up ? 'Tell it something' : 'Wake it with a message';
  box.text.setAttribute('aria-label', `Message for ${a.title}`);
  const mad = btn('Get mad', mode('mad'), 'mad'); mad.setAttribute('aria-expanded', box.mode === 'mad');
  const ask = { stop: ['Stop it right now?' + (helpers ? ' Its helpers may keep going.' : ''), 'Yes, stop it', 'stop'], replace: ['Fire this one and give its job to a fresh helper?', 'Yes, replace it', 'replace'] }[box.mode];
  // The text box itself is never taken out of the page, so typing is not interrupted.
  const top = el('div', { className: 'tools' }, box.mode !== 'mad' && btn(box.busy ? 'Sending…' : 'Send', () => box.go('say'), 'send'),
    out ? a.parent && btn('Replace it', mode('replace'), 'mad') : mad, up && btn('Stop', mode('stop')), n > 0 && crosses(n), n > 0 && btn('Forgive', () => box.go('forgive'), 'quiet'));
  const rest = [
    box.mode === 'mad' && el('div', { className: 'ask' }, el('p', { textContent: `Strike ${n + 1} of 3. Pick what it did:` }), el('div', { className: 'tools' }, ...Object.entries(reasons || {}).map(([k, t]) => btn(t, () => box.go('mad', { reason: k }), 'mad')))),
    top,
    ask && el('div', { className: 'ask' }, el('p', { textContent: ask[0] }), el('div', { className: 'tools' }, btn(ask[1], () => box.go(ask[2]), 'mad'), btn('Never mind', mode(box.mode)))),
    box.note && el('p', { className: box.bad ? 'bad' : 'ok', textContent: box.note, role: 'status' }),
  ].filter(Boolean);
  if (box.text.parentNode !== box.node) box.node.replaceChildren(box.text);
  while (box.text.nextSibling) box.text.nextSibling.remove();
  box.text.after(...rest);
}
