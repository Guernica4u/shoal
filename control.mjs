// Talking back to the agents: send a message, give a strike, stop one, or swap it for a fresh one.
// Everything goes through each app's own command line, which passes it to the app's running service.
// Shoal itself never writes to an agent's database.
import { execFile } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const MAX = 3;
// What each telling-off says: what went wrong, and what to do about it now.
const MAD = {
  slack: ['Slacking', 'You are wasting time.', 'Stop going in circles. Say in one line what is left, do the next concrete step now, and keep going until the job is done.'],
  broke: ['Broke it', 'You broke something that worked.', 'Drop everything else. Run the build or the test, read the first real error, fix that, and show it passing before you touch anything new.'],
  sloppy: ['Sloppy work', 'This is sloppy.', 'Read back what you just made, line by line. List what is wrong with it, fix each one, and check it by running it, not by guessing.'],
  ignored: ['Ignored me', 'You did not do what you were told.', 'Read your instructions again from the top. Undo whatever goes against them, then do exactly what was asked and nothing extra.'],
};
export const reasons = Object.fromEntries(Object.entries(MAD).map(([k, v]) => [k, v[0]]));

export function controls({ home, appdata, file, find, job }) {
  // OpenCode only, through its own command. A second service opened on OpenCode's data makes every running agent fail.
  const CLI = { opencode: path.join(appdata, 'npm', 'node_modules', '@opencode', 'cli', 'bin', 'opencode.exe') };
  let book = {}; try { book = JSON.parse(readFileSync(file, 'utf8')); } catch {}
  const save = () => writeFileSync(file, JSON.stringify(book, null, 1));

  function api(tool, method, route, body) {
    const exe = CLI[tool];
    if (!existsSync(exe)) return Promise.reject(new Error(`Could not find the ${tool} command on this computer.`));
    return new Promise((ok, no) => {
      // No shell, so nothing in a message can be run as a command. Its input is closed or it would wait forever.
      const child = execFile(exe, ['api', method, route, ...(body ? ['--data', JSON.stringify(body)] : [])], { cwd: home, timeout: 30e3, windowsHide: true, maxBuffer: 4e6 }, (e, out, err) => {
        let res = {}; try { res = JSON.parse(out); } catch {}
        const bad = res._tag || res.error || (e && !res.data);
        bad ? no(new Error(String(res.message || res.error?.message || err || e?.message || 'It did not answer').split('\n')[0].slice(0, 200))) : ok(res);
      });
      child.stdin.end();
    });
  }
  // "steer" lets a working agent read it at its next step instead of after the whole job.
  const say = (tool, sid, text) => api(tool, 'POST', `/api/session/${sid}/prompt`, { text, delivery: 'steer' });

  async function act({ id, do: what, text = '', reason }) {
    const a = find(id), tool = a?.tool, sid = a?.id.slice(tool.length + 1);
    if (!a) throw new Error('That agent is not on the board any more.');
    if (a.place) throw new Error(`That agent is on the ${a.place}. Shoal can only watch it.`);
    if (!CLI[tool] || !/^ses_\w+$/.test(sid)) throw new Error('Shoal can only talk to OpenCode agents.');
    text = String(text).trim().slice(0, 6000);

    if (what === 'say') { if (!text) throw new Error('Write a message first.'); await say(tool, sid, text); return { note: 'Sent' }; }
    if (what === 'stop') { const r = await api(tool, 'POST', `/api/session/${sid}/interrupt`); return { note: r.interrupted ? 'Stopped' : 'It was not working on anything' }; }
    if (what === 'forgive') { delete book[id]; save(); return { note: 'Strikes cleared' }; }
    if (what === 'mad') {
      const m = MAD[reason], b = book[id] || { n: 0, notes: [] }; if (!m) throw new Error('Pick what it did wrong.');
      if (b.n >= MAX) throw new Error('It already has three strikes.');
      const n = b.n + 1;
      await say(tool, sid, [`Strike ${n} of ${MAX}, from the user. ${m[1]}`, text && `What I saw: ${text}`, m[2], n < MAX ? 'Then carry on with your job.' : 'That was your last warning. Fix it now.'].filter(Boolean).join('\n\n'));
      book[id] = { n, at: Date.now(), notes: [...b.notes, `${m[1]}${text ? ' ' + text : ''} ${m[2]}`] }; save();
      return { note: `Strike ${n} given` };
    }
    if (what === 'replace') {
      const b = book[id]; if (!a.parent) throw new Error('Only helpers can be replaced.');
      if (!(b?.n >= MAX)) throw new Error('It needs three strikes first.');
      if (b.replaced) throw new Error('It was already replaced.');
      const j = job(id); if (!j?.job) throw new Error('Could not find the job it was given.'); if (j.job.length > 14e3) throw new Error('Its job is too long to hand over from here.');
      // The old one must be stopped before a new one starts on the same files.
      await api(tool, 'POST', `/api/session/${sid}/interrupt`);
      const made = await api(tool, 'POST', '/api/session', { parentID: j.parent, title: j.title.replace(/ \(new\)$/, '') + ' (new)', ...(j.agent && { agent: j.agent }), ...(j.model && { model: j.model }) });
      const next = made.data.id;
      b.replaced = `${tool}:${next}`; save();
      await say(tool, next, `You are taking over a job from a helper that was removed after three strikes. Do not repeat its mistakes:\n${b.notes.map(x => '- ' + x).join('\n')}\n\nIts work so far is still on disk. Look at that first, keep what is good and finish the job.\n\nThe job:\n\n${j.job}`);
      return { note: 'A fresh one took over', id: b.replaced };
    }
    throw new Error('Unknown action');
  }
  const mark = agents => { for (const a of agents) { const b = book[a.id]; if (b) { a.strikes = b.n; a.scolded = b.at; if (b.replaced) a.replacedBy = b.replaced; } } return agents; };
  return { act, mark };
}
