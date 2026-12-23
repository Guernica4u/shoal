// The watch page: joins a room from the code after the # and hands friends' summaries to the board. It can only look.
import { join, readInvite, unpack } from './room.js';

export function watchRoom({ el, themes, theme, onData }) {
  const door = document.querySelector('#door'), pick = document.querySelector('#watchTheme');
  pick.replaceChildren(...themes.map(t => el('option', { value: t.id, textContent: t.name, selected: t === theme })));
  pick.onchange = () => { localStorage.watchTheme = pick.value; location.reload(); };
  addEventListener('hashchange', () => location.reload());

  const get = () => el('p', { className: 'more' }, 'Want your own agents on the board? ', el('a', { href: 'https://github.com/Guernica4u/shoal', textContent: 'Get Shoal' }), '.');
  const paste = () => {
    const box = el('input', { placeholder: 'Paste an invite link', autocomplete: 'off', spellcheck: false }); box.setAttribute('aria-label', 'Invite link');
    return el('form', { onsubmit: e => { e.preventDefault(); const code = box.value.trim().split('#')[1]; if (code) location.hash = code; else box.focus(); } }, box, el('button', { textContent: 'Watch' }));
  };
  let shown = '';
  const say = (title, text, ...more) => { door.hidden = !title; if (shown === title) return; shown = title; if (title) door.replaceChildren(el('h1', { textContent: title }), el('p', { textContent: text }), ...more, get()); };

  const code = location.hash.slice(1), to = readInvite(code);
  if (!code) return onData(empty), say("Watch a friend's agents", 'Open the invite link a friend sent you, or paste it here.', paste());
  if (!to) return onData(empty), say("This link doesn't work", 'It looks cut off or changed. Ask your friend to copy it again.', paste());
  let met = false;
  const room = join({ ...to, role: 'watch', change: paint });
  function paint() {
    const people = room.people(), s = room.state; if (people.length) met = true;
    onData({ ...empty, agents: people.flatMap(unpack) });
    if (people.length) say('');
    else if (s === 'joining') say('Joining the room', 'One moment.');
    else if (s === 'full') say('The room is full', "Too many people are watching. This page will try again in a minute.");
    else if (s !== 'in') say("Can't reach the room", 'The relay that connects you is not answering, or your internet is down. This page keeps trying.');
    else if (met) say('Sharing has ended', 'Your friend stopped sharing or closed Shoal. If they come back to this room, it shows up here.');
    else say('Nobody is sharing here', 'The room may have ended, or your friend has not started yet. This page shows them as soon as they do.');
  }
  paint();
}
const empty = { agents: [], sources: [], reasons: {}, friends: {}, outage: null };
