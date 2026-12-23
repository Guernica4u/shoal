// The Friends panel: turn sharing on or off, and see who is here.
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(Boolean)); return n; };
let node, name, link, note = '', bad = false, sig = '', busy = false;

export function sharePanel(f = {}) {
  if (!node) {
    node = el('div', { className: 'talk share' }); node.dataset.keep = '1';
    name = el('input', { id: 'shareName', maxLength: 24, value: f.name || '', autocomplete: 'off' });
    link = el('input', { id: 'shareLink', maxLength: 300, value: '', autocomplete: 'off', spellcheck: false, placeholder: 'https://' });
    for (const i of [name, link]) i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') set(true); };
  }
  paint(f); return node;
}
async function set(on, f) {
  if (busy) return; busy = true;
  const r = await fetch('/api/friends', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ on, name: name.value, link: link.value }) }).catch(() => null), out = await r?.json().catch(() => ({})) || {};
  busy = false; bad = !r?.ok; note = r?.ok ? '' : out.error || 'Shoal did not answer.'; sig = ''; paint(out.friends || f || last);
}
let last = {};
function paint(f) {
  last = f; const now = JSON.stringify([f, note]); if (now === sig) return; sig = now;
  const p = (textContent, className = 'meta') => el('p', { textContent, className }), btn = (textContent, onclick, className = '') => el('button', { textContent, onclick, className });
  const says = note && p(note, bad ? 'bad' : 'ok');
  const seen = [el('h3', { textContent: 'What friends see' }), p('Your name, your project names, how many agents you have and roughly what each is doing, like “Reading” or “Finished”.'), el('h3', { textContent: 'What they never see' }), p("Agent names, messages, file names, commands or code. They can only watch. They can't message or stop your agents.")];
  if (!f.on) return node.replaceChildren(p('See your agents and your friends’ agents on one board. Sharing is off.'),
    el('label', { htmlFor: 'shareName', textContent: 'Your name' }), name, el('label', { htmlFor: 'shareLink', textContent: f.ready ? 'Joining a friend? Paste their link. To start your own room, leave this empty.' : 'Paste an invite link, or the address of a relay to start a room' }), link,
    el('div', { className: 'tools' }, btn('Start sharing', () => set(true, f), 'send')), says, ...seen);
  const copy = btn('Copy invite link', async () => { await navigator.clipboard.writeText(f.invite).catch(() => {}); copy.textContent = 'Copied'; }, 'send');
  node.replaceChildren(...[p(`You are sharing as ${f.name}. Your friends just open the link in a browser. Anyone who has it can watch or join, so only send it to friends.`), el('div', { className: 'tools' }, copy, btn('Stop sharing', () => set(false, f), 'mad')), f.error && p(f.error, 'bad'), says,
    el('h3', { textContent: 'In the room' }), ...(f.people?.length ? f.people.map(x => p(`${x.name}: ${x.working ? `${x.working} working` : 'all resting'}`, '')) : [p('Nobody else is sharing yet.')]), f.watching > 0 && p(`${f.watching} watching in a browser`), ...seen].filter(Boolean));
}
