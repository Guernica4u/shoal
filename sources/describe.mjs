// Turns raw tool calls into { act, text, raw }: the kind of work, a plain-English caption, and the original for the curious.
export const clip = (s, n = 90) => {
  s = String(s ?? '').replace(/\s+/g, ' ').trim();
  return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
};
const base = p => String(p || '').replace(/["']/g, '').split(/[\\/]/).filter(Boolean).pop() || '';
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return 'the web'; } };
const lower = s => s.charAt(0).toLowerCase() + s.slice(1);

// A file name people can read. Throwaway files and shell variables get described instead of named.
function file(p, whole = '') {
  const b = base(p);
  if (!b || /[$*?{}<>|]/.test(b)) return 'several files';
  if (/^(tmp|temp)[_\-.\d]|[\\/](tmp|temp)[\\/]/i.test(String(p)) || /^[a-z]{1,3}\d*\.(pl|py|js|mjs|sh|txt|log)$/i.test(b)) return /\.(py|pl|js|mjs|cjs|sh|ps1)$/i.test(b) ? 'a scratch script' : /\.log$/i.test(b) ? 'a log' : 'its scratch notes';
  if (/\.log$/i.test(b)) return `the ${b.replace(/\.log$/i, '').replace(/[_-]+/g, ' ')} log`;
  return clip(b, 38);
}
const looks = p => /\.(png|jpe?g|gif|webp|bmp|svg|mp4)$/i.test(p || '');

// Splits a shell line into its commands, ignoring separators inside quotes.
function split(cmd) {
  const out = []; let cur = '', q = '';
  for (let i = 0; i < cmd.length; i++) {
    const c = cmd[i];
    if (q) { if (c === q && cmd[i - 1] !== '\\') q = ''; cur += c; continue; }
    if (c === '"' || c === "'") { q = c; cur += c; continue; }
    if (c === '\n' || c === ';' || c === '|' || (c === '&' && cmd[i + 1] === '&')) { out.push(cur); cur = ''; if (cmd[i + 1] === c) i++; continue; }
    cur += c;
  }
  out.push(cur);
  return out.map(s => s.trim()).filter(Boolean);
}
const words = s => (s.match(/"(?:[^"\\]|\\.)*"|'[^']*'|[^\s]+/g) || []);
const args = s => words(s).slice(1).filter(w => !/^-|^\d?>|^</.test(w) && !/^\/dev\/null$/.test(w));
const term = p => {
  const first = String(p || '').replace(/^["']|["']$/g, '').split(/\\?\|/)[0].replace(/\\?\{\d+(,\d*)?\\?\}/g, ' ').replace(/\\[bsdwn.()]|[\\^$()[\]*+?{}"']/g, ' ').replace(/\s+/g, ' ').trim();
  return /[A-Za-z]{3}/.test(first) ? clip(first, 26) : '';
};

// [importance, act, caption] for one command. The most important command in a line speaks for all of it.
function one(seg, whole) {
  let s = seg.replace(/^(?:do|then|else|time|sudo|&|\(|\{)\s+/, '').replace(/^(?:[A-Za-z_]\w*=(?:"[^"]*"|'[^']*'|\$\([^)]*\)|\S*)\s*)+/, '').replace(/^\$\w+\s*=\s*/, '').replace(/^\(+/, '');
  const w = words(s), a = args(s);
  let c = base(w[0]).toLowerCase().replace(/\.(exe|cmd)$/, '');
  if (!c) return null;
  const sub = (w[1] || '').toLowerCase(), last = a[a.length - 1];
  const out = /(?:^|\s)>{1,2}\s*([^\s&|]+)/.exec(s.replace(/\d>\S+/g, ''));
  if (/^(cat|tee|printf|echo|set-content|out-file|write-output)$/.test(c) && (out || /<</.test(s)) && !/\/dev\/null|\$null/.test(out?.[1] || '')) return [7, 'edit', `Writing ${file(out?.[1])}`];
  if (/^(cd|echo|set|export|true|done|fi|esac|exit|wait|pushd|popd|source|write-output|write-host|set-location|printf|test|\[|\[\[)$/.test(c)) return null;
  if (c === 'git' || c === 'gh') {
    const verb = c === 'git' && sub === '-c' ? (w[3] || '') : sub;
    const say = { push: 'Uploading its work to GitHub', commit: 'Saving its work in git', add: 'Saving its work in git', pull: 'Getting the latest code', fetch: 'Getting the latest code', clone: 'Downloading a repo', status: 'Checking what changed', diff: 'Checking what changed', log: 'Looking through git history', show: 'Looking through git history', blame: 'Looking through git history', checkout: 'Switching versions in git', switch: 'Switching versions in git', stash: 'Setting changes aside', merge: 'Merging changes', rebase: 'Merging changes', worktree: 'Setting up a separate copy', release: 'Publishing a release on GitHub', pr: 'Working on a pull request', run: 'Checking GitHub builds', issue: 'Looking at GitHub issues' }[verb];
    return [/^(push|commit|release|clone|merge)$/.test(verb) ? 10 : 5, 'run', say || 'Using git'];
  }
  if (/^(npm|pnpm|yarn|bun|npx|cargo|dotnet|make|cmake|gradle|gradlew|go|msbuild|tsc|vite|unity|pip|pip3|uv|pytest|vitest|jest|playwright)$/.test(c)) {
    if (/\b(test|pytest|vitest|jest|playwright)\b/.test(s)) return [9, 'run', 'Running the tests'];
    if (/\b(install|add|ci|restore)\b/.test(s)) return [9, 'run', 'Installing packages'];
    if (/\b(lint|check|clippy|tsc|fmt|format)\b/.test(s)) return [8, 'run', 'Checking the code for mistakes'];
    if (/\b(dev|start|serve|preview)\b/.test(s)) return [8, 'run', 'Starting the app'];
    return [9, 'run', 'Building the project'];
  }
  if (/^(python3?|py|node|deno|perl|ruby|bash|sh|pwsh|powershell|wsl)$/.test(c)) {
    if (/\s-(c|e|p)\b|<<|\s-$|\s-\s/.test(s) || !a.length) return [6, 'run', 'Running a quick script'];
    if (/-m\s+(http\.server|pytest|pip)/.test(s)) return [8, 'run', /pytest/.test(s) ? 'Running the tests' : /pip/.test(s) ? 'Installing packages' : 'Starting a local server'];
    if (/^[($]/.test(a[0])) return [8, 'run', 'Running a script']; // a worked-out path, not a name
    const f = file(a[0], whole);
    return [8, 'run', /^(a |its |several)/.test(f) ? `Running ${f}` : `Running its ${f.replace(/\.\w+$/, '')} script`];
  }
  if (/\.(sh|ps1|bat|cmd|py|exe)$/i.test(w[0])) return [8, 'run', `Running ${file(w[0]).replace(/\.\w+$/, '')}`];
  if (/^(blender|ffmpeg|magick|convert)$/.test(c)) return [8, 'run', { blender: 'Working in Blender', ffmpeg: 'Processing audio or video' }[c] || 'Editing images'];
  if (/^(rm|del|remove-item|rmdir)$/.test(c)) return [4, 'edit', `Deleting ${a.length === 1 ? file(a[0]) : 'files'}`];
  if (/^(cp|mv|copy-item|move-item|rsync|robocopy)$/.test(c)) return [3, 'edit', `${/^(mv|move)/.test(c) ? 'Moving' : 'Copying'} ${file(a[0])}`];
  if (/^(mkdir|new-item|touch)$/.test(c)) return [1, 'edit', 'Making folders'];
  if (/^(curl|wget|invoke-webrequest|invoke-restmethod|iwr)$/.test(c)) { const u = /https?:\/\/[^\s"']+/.exec(s)?.[0]; return [7, 'web', /localhost|127\.0\.0\.1/.test(u || '') ? 'Testing the running app' : `Fetching from ${host(u)}`]; }
  if (c === 'sed' && /\s-i|--in-place/.test(s)) return [7, 'edit', `Editing ${file(last)}`];
  if (/^(grep|rg|egrep|findstr|select-string|ack)$/.test(c)) {
    const t = term(a[0]), f = a[1] && a.length === 2 && /\.\w{1,6}["']?$/.test(a[1]) ? file(a[1]) : '';
    return [5, 'search', `Searching ${f || 'the code'}${t ? ` for “${t}”` : ''}`];
  }
  if (/^(sed|awk|cat|head|tail|less|more|get-content|type|bat|strings|xxd|jq|nl)$/.test(c)) {
    const f = c === 'sed' || c === 'awk' || c === 'jq' ? a[1] : a[0]?.replace(/^\d+$/, '') || a[1];
    return f ? [4, 'read', `${looks(f) ? 'Looking at' : 'Reading'} ${file(f)}`] : null;
  }
  if (/^(ls|dir|find|fd|tree|get-childitem|gci|test-path|stat|du|file)$/.test(c)) return [2, 'search', 'Looking through folders'];
  if (/^(diff|cmp|comm|compare-object)$/.test(c)) return [6, 'read', 'Comparing versions'];
  if (/^(wc|measure-object)$/.test(c)) return [2, 'read', 'Counting lines'];
  if (/^(ps|pgrep|tasklist|get-process|netstat|get-nettcpconnection)$/.test(c)) return [3, 'search', "Checking what's running"];
  if (/^(kill|pkill|taskkill|stop-process)$/.test(c)) return [4, 'run', 'Stopping a program'];
  if (/^(sleep|start-sleep|timeout)$/.test(c)) return [1, 'think', 'Waiting for something to finish'];
  return null;
}

export function describeCommand(cmd) {
  let c = String(cmd || '').trim();
  const wrapper = /^&?\s*['"]?[^'"]*bash(?:\.exe)?['"]?\s+-l?c\s+(['"])/i.exec(c);
  if (wrapper) c = c.slice(wrapper[0].length).replace(new RegExp(wrapper[1] + '\\s*$'), '').replace(/\\"/g, '"');
  // The body of a heredoc is content being written, not commands.
  c = c.replace(/(<<-?\s*['"]?(\w+)['"]?[^\n]*)\n[\s\S]*?(?:\n\2\b|$)/g, '$1');
  c = c.replace(/\b(for|foreach|while)\b[^;\n{]*(;|\n|\{)\s*(do\b)?/g, ';');
  let best = null;
  for (const seg of split(c)) { const r = one(seg, c); if (r && (!best || r[0] > best[0])) best = r; }
  if (!best && /\b(grep|sed|awk|cat|select-string|get-content)\b/i.test(c)) return { act: 'search', text: 'Searching several files' };
  return { act: best?.[1] || 'run', text: best?.[2] || 'Running a command' };
}

// "Check the build" -> "Checking the build", so every caption reads the same way.
const VERBS = /^(add|adjust|analy[sz]e|apply|ask|audit|build|capture|change|check|clean|clear|close|commit|compare|compile|compute|confirm|convert|copy|count|create|debug|delete|deploy|detect|dig|download|dump|edit|examine|execute|extract|fetch|fill|find|finish|fix|generate|get|give|grab|identify|improve|inspect|install|kill|launch|list|load|locate|look|make|measure|merge|move|open|parse|patch|peek|play|preview|print|probe|pull|push|put|read|rebuild|recheck|record|reload|remove|rename|render|replace|rerun|reset|restart|rework|restore|review|rewrite|run|sample|save|scan|search|see|serve|set|show|sketch|smoke|sort|split|spread|start|stop|swap|switch|sync|syntax-check|take|test|tidy|time|trace|trim|try|tune|turn|update|upload|use|validate|verify|view|wait|watch|wire|write)\b/i;
export function gerund(s) {
  const m = VERBS.exec(s); if (!m) return s;
  const v = m[1].toLowerCase();
  const ing = /^(run|rerun|get|set|reset|stop|put|cut|dig|grab|trim|swap|split|commit|scan)$/.test(v) ? v + v.slice(-1) + 'ing' : /[^e]e$/.test(v) && v !== 'see' ? v.slice(0, -1) + 'ing' : v + 'ing';
  const rest = s.slice(m[1].length).replace(/( and | then )([a-z]+)(?= (?:it|them|the|its|which|for|what|how|all|against)\b)/g, (all, j, v) => VERBS.test(v) ? j + lower(gerund(v)) : all);
  return ing.charAt(0).toUpperCase() + ing.slice(1) + rest;
}

export function describe(name = '', i = {}) {
  const n = name.toLowerCase(), f = i.file_path || i.filePath || i.path || i.notebook_path;
  const raw = clip(i.command || i.code || f || i.pattern || i.query || i.url || '', 300);
  const say = (act, text) => ({ act, text, raw });
  if (/^(askuserquestion|question|exitplanmode)$/.test(n)) return say('wait', 'Has a question for you');
  if (/^(bash|shell|powershell|execute|run_in_terminal|monitor)$/.test(n)) {
    const d = i.command ? describeCommand(i.command) : { act: 'run', text: 'Running a quick script' };
    return say(d.act, i.description ? clip(gerund(i.description), 70) : d.text);
  }
  if (/^(edit|multiedit|notebookedit|patch|apply_patch)$/.test(n)) return say('edit', `Editing ${file(f)}`);
  if (n === 'write') return say('edit', `Writing ${file(f)}`);
  if (n === 'read') return say('read', `${looks(f) ? 'Looking at' : 'Reading'} ${file(f)}`);
  if (n === 'grep' || n === 'search') { const t = term(i.pattern || i.query); return say('search', `Searching ${/\.\w{1,6}$/.test(f || '') ? file(f) : 'the code'}${t ? ` for “${t}”` : ''}`); }
  if (n === 'glob' || n === 'list') return say('search', 'Looking through folders');
  if (n === 'webfetch') return say('web', `Reading ${host(i.url)}`);
  if (n === 'websearch') return say('web', `Looking up “${clip(i.query, 40)}”`);
  if (/^(agent|task|subagent)$/.test(n)) return say('delegate', `Starting a helper: ${clip(i.description || 'new task', 50)}`);
  if (n === 'sendmessage') return say('delegate', 'Messaging another agent');
  if (n === 'senduserfile') return say('write', 'Sending you a file');
  if (n === 'skill') return say('read', `Reading up on ${String(i.skill || i.id || 'a skill').split(':').pop().replace(/-/g, ' ')}`);
  if (n === 'toolsearch') return say('think', 'Finding the right tool');
  if (/todo|update_plan|task(create|update)/.test(n)) return say('think', 'Updating its to-do list');
  if (/screenshot/.test(n)) return say('web', 'Taking a screenshot');
  if (/browser|chrome/.test(n)) return say('web', 'Testing in the browser');
  if (n.startsWith('mcp__')) { const [, server, tool] = name.split('__'); return say('run', clip(`Using ${String(tool || server).replace(/[-_]/g, ' ')}`)); }
  return say('run', `Using ${name || 'a tool'}`);
}

// Its own words, trimmed to the first sentence, for the feed.
export const sayStep = text => {
  const plain = String(text).replace(/```[\s\S]*?```/g, ' ').replace(/[*_#`>|]+/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\s+/g, ' ').trim();
  return { act: 'say', text: `“${clip(/^.{12,}?[.!?:](?=\s|$)/.exec(plain)?.[0] || plain, 120)}”` };
};
export const thinking = last => ({ act: 'think', text: 'Thinking', after: last && /ing\b/.test(last.text.split(' ')[0]) ? lower(last.text) : '' });

export const projectName = dir => {
  const b = String(dir || '').replace(/[\\/]\.?(?:claude|opencode)?[\\/]?worktrees?[\\/].*$/i, '').split(/[\\/]/).filter(Boolean).pop() || '';
  return !b || /^scratch-\d{4}/.test(b) ? 'No folder' : b;
};

// Some apps name a session after the first few words typed ("Okay, so basically, I want a").
// Those say nothing, so use what was asked for, or the folder it is working in.
const FILLER = /^(?:(?:gosh|okay|ok|so|yeah|yep|um|uh|well|basically|hey|hi|hello|alright|now|please|like|also|can you|could you|i want you to|i need you to|i want|i need|i'd like|your job is to|let's|lets|you should)\b[\s,.!-]*)+/i;
export function betterTitle(title, first, folder) {
  const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const t = norm(title), cut = !t || (norm(first).startsWith(t) && norm(first).length > t.length + 4) || /\b(a|an|the|of|to|and|is|in|for|with|that|my)$/.test(t) || (FILLER.test(title) && t.split(' ').length > 3);
  if (!cut) return clip(title, 70);
  const want = String(first || '').replace(FILLER, '').replace(/^(?:an?|the)\s+/i, '').replace(/\s+/g, ' ').trim();
  const idea = /^.{10,}?(?=[.!?,;:\n]|\s(?:where|so that|because|and then)\b|$)/i.exec(want)?.[0] || '';
  if (/^(make|build|create|fix|add|write|find|help|design|research|turn|port|set up|update)\b/i.test(idea) || (idea && /^\W*(an?|the)\s/i.test(String(first).replace(FILLER, '')))) return clip(idea.charAt(0).toUpperCase() + idea.slice(1), 52);
  if (folder && folder !== 'No folder') return folder.charAt(0).toUpperCase() + folder.slice(1).replace(/[-_]+/g, ' ');
  return clip(title || first || 'Untitled session', 52);
}

// A helper's brief usually opens with setup for the machine. Skip to the part that says what to do.
export const brief = text => {
  let s = String(text || '').replace(/^\s*You are a (?:sub-?agent|helper)[^.]*\.\s*/i, '');
  const at = /\byour (?:job|task|goal)\s*(?::|is to|is)\s*/i.exec(s) || /\b(?:task|goal|problem)\s*:\s*/i.exec(s);
  if (at) s = s.slice(at.index + at[0].length);
  s = s.replace(/[A-Za-z]:\\(?:[^\\\n"]+\\)+/g, '').replace(/[*_#`]+/g, '').trim();
  return clip(s.charAt(0).toUpperCase() + s.slice(1), 500);
};
