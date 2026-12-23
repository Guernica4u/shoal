# Runs on another computer, sent there over ssh by remote.mjs. Reads OpenCode's database without changing it and
# prints one line of JSON whenever something is new. Stops by itself when the connection closes.
import json, os, sqlite3, sys, time
FILE = os.path.expanduser('~/.local/share/opencode/opencode.db')
WEEK, STALE = 7 * 864e5, 45 * 60e3
INPUTS = ('path', 'filePath', 'command', 'description', 'pattern', 'query', 'url', 'id', 'code')
PARTS = "select p.message_id || '.' || p.ordinal k, p.type y, p.time_created t, json_extract(p.data,'$.name') name, json_extract(p.data,'$.state.status') st, substr(json_extract(p.data,'$.text'),1,600) txt, " + \
    ', '.join("substr(json_extract(p.data,'$.state.input.%s'),1,1500) i_%s" % (f, f) for f in INPUTS) + " from session_part p where p.message_id = ? and p.type in ('tool','text','reasoning') order by p.ordinal"
sent, seen = {}, {}  # part -> what was sent of it, session -> when it last changed

def out(o):
    sys.stdout.write(json.dumps(o, separators=(',', ':')) + '\n'); sys.stdout.flush()

def one(db, sql, *a):
    r = db.execute(sql, a).fetchone(); return r[0] if r else None

def look(db):
    now, sessions, parts = time.time() * 1000, [], []
    for s in db.execute('select id, parent_id parent, title, directory dir, model, time_created created, time_updated updated, time_busy busy, time_idle idle, idle_outcome outcome from session_v2 where time_archived is null').fetchall():
        s = dict(s); sid = s['id']; mark = (s['updated'], s['busy'], s['idle'])
        busy = s['busy'] and s['busy'] > (s['idle'] or 0) and now - s['updated'] < STALE
        if seen.get(sid) != mark or busy:
            first = sid not in seen; seen[sid] = mark
            msgs = db.execute("select id, time_created t from session_message where session_id=? and type='assistant' and time_created > ? order by seq desc limit ?", (sid, now - WEEK, 100000 if first else 4)).fetchall()
            for m in reversed(msgs):
                for p in db.execute(PARTS, (m['id'],)):
                    p = {k: v for k, v in dict(p).items() if v is not None}; sig = (p.get('st'), len(p.get('txt') or ''))
                    if sent.get(p['k']) == sig: continue
                    sent[p['k']] = sig
                    if p['y'] == 'reasoning': p.pop('txt', None)
                    p['s'] = sid; parts.append(p)
                    if len(parts) >= 400: out({'parts': parts}); parts = []
            s['msg'] = msgs[0]['id'] if msgs else ''; s['msgAt'] = msgs[0]['t'] if msgs else 0
            s['asked'] = one(db, "select substr(json_extract(data,'$.text'),1,1000) from session_message where session_id=? and type='user' order by seq desc limit 1", sid)
            s['error'] = one(db, "select substr(json_extract(data,'$.error.message'),1,300) from session_message where session_id=? and type='idle' order by seq desc limit 1", sid)
        sessions.append(s)
    out({'now': now, 'parts': parts, 'sessions': sessions})

db = None
while True:
    try:
        if not os.path.exists(FILE): out({'now': time.time() * 1000, 'sessions': []})
        else:
            if db is None:
                db = sqlite3.connect('file:' + FILE + '?mode=ro', uri=True, timeout=2); db.row_factory = sqlite3.Row
            look(db)
    except sqlite3.Error as e:
        out({'error': str(e)}); db = None
    except (BrokenPipeError, OSError):
        os._exit(0)
    time.sleep(2.5)
