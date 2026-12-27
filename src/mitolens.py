#!/usr/bin/python3
# Copyright (c) 2026 Ali Razavi. All rights reserved. Owned and controlled solely by Ali Razavi: no licence check, no remote control, no backdoor. Terms: see the LICENSE file.
"""Mito Lens: shows what the red light is doing in theory. Serves one page to this Mac only (127.0.0.1), keeps the timer
and the session log, and runs Alfred. Stops by itself two minutes after the window is closed, unless a timer is running."""
import json, os, queue, re, secrets, subprocess, sys, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs
sys.dont_write_bytecode = True                      # nothing is written into the app bundle
import engine, validator
from engine import DATA

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = HERE if os.path.isdir(os.path.join(HERE, 'data')) else os.path.dirname(HERE)      # inside the app, or in the project folder
PORT = int(os.environ.get('MITOLENS_PORT') or 47820)
ORIGIN = 'http://127.0.0.1:%d' % PORT
TOKEN = secrets.token_urlsafe(24)
JS = ('sim.js', 'avatar.js', 'scene.js', 'alfred.js', 'app.js')
LOCK = threading.RLock()
ENGINE = None
LAST_SEEN = [time.time() + 90]
RETRY = [0]
FABLE = None
LINE = []                                      # places waiting for Fable

p = lambda n: os.path.join(DATA, n)


def read(path, default):
    try:
        with open(path) as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def write(path, obj):
    with open(path + '.tmp', 'w') as f:
        json.dump(obj, f, indent=1, ensure_ascii=False)
    os.replace(path + '.tmp', path)


def lines(path, n=2000):
    out = []
    try:
        with open(path) as f:
            for l in f.readlines()[-n:]:
                try:
                    out.append(json.loads(l))
                except ValueError:
                    pass
    except OSError:
        pass
    return out


def append(path, obj):
    with open(path, 'a') as f:
        f.write((obj if isinstance(obj, str) else json.dumps(obj, ensure_ascii=False)) + '\n')


SHIP = {k: read(os.path.join(ROOT, 'data', k + '.json'), {}) for k in ('device', 'model', 'spots', 'tissues', 'claims', 'sources', 'benefits')}


def model_now():
    m = json.loads(json.dumps(SHIP['model']))
    for k, c in read(p('model.user.json'), {}).items():
        if k in m:
            m[k] = {'value': c['value'], 'basis': 'changed by Ali with Alfred', 'link': c.get('source')}
    return m


def data():
    spots = json.loads(json.dumps(SHIP['spots']))
    for k, s in read(p('regions.user.json'), {}).items():
        spots['spots'].setdefault(k, s)
    return dict(SHIP, model=model_now(), spots=spots)


def state():
    s = read(p('state.json'), {})
    day = time.time() * 1000 - 864e5 * 2
    return {'settings': s.get('settings', {}), 'ui': s.get('ui', {}), 'run': s.get('run'), 'cleared': s.get('cleared', {}), 'sessions': [x for x in lines(p('sessions.jsonl')) if x.get('end', 0) > day],
            'notes': notes(), 'changed': read(p('model.user.json'), {}), 'drafts': read(p('drafts.json'), {}), 'models': engine.MODELS, 'fable': FABLE.job, 'version': '1.5'}


def notes():
    try:
        with open(p('alfred_memory.md')) as f:
            return [l[2:].strip() for l in f if l.startswith('- ')]
    except OSError:
        return []


def save_state(**kw):
    with LOCK:
        s = read(p('state.json'), {})
        s.update(kw)
        write(p('state.json'), s)


def tell(**e):
    ENGINE.emit(keep=False, **e)


# --- the timer: it lives here, so it survives a closed window and can sound when Ali's eyes are covered ---
def beep(n):
    def go():
        for _ in range(n):
            try:
                subprocess.run(['/usr/bin/afplay', '/System/Library/Sounds/Glass.aiff'], timeout=5)
            except Exception:
                return
    threading.Thread(target=go, daemon=True).start()


def start_run(b):
    if b.get('region') not in data()['spots']['spots'] or b.get('mode') not in ('red', 'both', 'nir'):
        return None
    mins, cm = min(60.0, max(.05, float(b['min']))), min(50.0, max(15.0, float(b['cm'])))
    with LOCK:
        end_run()
        now = int(time.time() * 1000)
        run = {'region': b['region'], 'mode': b['mode'], 'light': 'b' if b.get('light') == 'b' else 'a', 'cm': cm, 'min': mins, 'start': now, 'end': now + int(mins * 60000)}
        save_state(run=run)
    beep(1)
    return run


def end_run():
    """Close the running timer, early or on time, and log it (anything under 5 seconds was a misclick)."""
    with LOCK:
        run = read(p('state.json'), {}).get('run')
        if not run:
            return None
        run['planned'] = run['min']
        run['end'] = min(run['end'], int(time.time() * 1000))
        run['min'] = round((run['end'] - run['start']) / 60000, 2)
        save_state(run=None)
        if run['end'] - run['start'] >= 5000:
            append(p('sessions.jsonl'), run)
            return run


def clockwork():
    while True:
        time.sleep(.5)
        run = read(p('state.json'), {}).get('run')
        if run and time.time() * 1000 >= run['end']:
            late = time.time() * 1000 - run['end'] > 60000
            done = end_run()
            if not late:
                beep(3)
            tell(t='session', session=done)
        elif FABLE.job and time.time() - FABLE.since > 1200:
            fable_tell('fail', 'It took longer than 20 minutes, so I stopped it.')
        elif not run and not ENGINE.clients and not ENGINE.busy and not FABLE.job and time.time() - LAST_SEEN[0] > 120:
            ENGINE.stop_engine()
            os._exit(0)


# --- Alfred: action blocks at the end of an answer ---
BLOCK = re.compile(r'```(mito-(?:point|region|model|note|research))\s*\n(.*?)```', re.S)


def on_text(text, src=None):
    src = src or ENGINE
    for kind, raw in BLOCK.findall(text):
        try:
            d = json.loads(raw)
        except ValueError:
            d = {'text': raw.strip()} if kind == 'mito-note' else None
        errs = act(kind, d, src)
        if errs:
            bounce(kind, errs, src)
    return BLOCK.sub('', text).strip() or '…'


def act(kind, d, src):
    if not isinstance(d, dict):
        return ['the block is not valid JSON']
    if kind == 'mito-point':
        if d.get('region') and d['region'] not in data()['spots']['spots']:
            return ['no region has the id "%s"' % d['region']]
        tell(t='point', d=d)
    elif kind == 'mito-research' or (kind == 'mito-region' and src is ENGINE):      # new spots are Fable's job, whatever Alfred tries
        z = (d.get('zone') or [[None] * 3])[0] if kind == 'mito-region' else None
        research({'place': d.get('name'), 'view': z[0], 'dx': z[1], 'y': z[2]} if z else d)
    elif kind == 'mito-note':
        note = ' '.join(str(d.get('text') or '').split())[:200]
        if note and note not in notes():
            append(p('alfred_memory.md'), '- ' + note)
            tell(t='notes', notes=notes())
    else:
        reg = kind == 'mito-region'
        errs = validator.region(d, data()['spots']['spots']) if reg else validator.model(d, {k: v['value'] for k, v in model_now().items()})
        if errs:
            return errs
        with LOCK:
            dr = read(p('drafts.json'), {})
            i = secrets.token_hex(4)
            dr[i] = {'kind': 'region' if reg else 'model', 'd': d}
            write(p('drafts.json'), dr)
        if reg:
            FABLE.drafted = True
            ENGINE.emit(t='note', x='Fable finished %s. The card is below.' % d['name'])
        tell(t='drafts', drafts=dr)
    return []


def bounce(kind, errs, src):
    """A refused draft goes back to whoever wrote it with the reasons, twice at most; Ali only sees one line about it."""
    ENGINE.emit(t='note', x='Draft refused by the checker: ' + '; '.join(errs[:3]) + '.')
    if src is ENGINE:
        RETRY[0] += 1
        n = RETRY[0]
    else:
        FABLE.tries += 1
        n = FABLE.tries
        FABLE.said = 'the draft did not pass the checker'
    if n > 2:
        return
    if src is not ENGINE:
        FABLE.retry = True

    def go():
        for _ in range(240):
            if not src.busy:
                break
            time.sleep(.25)
        src.send('The app\'s checker refused your %s block: %s. Correct it honestly (lower the evidence label rather than stretching a source) and send it again, or say why it cannot be done.' % (kind, '; '.join(errs)), **({'show': False} if src is ENGINE else {}))
    threading.Thread(target=go, daemon=True).start()


def decide(b):
    with LOCK:
        dr = read(p('drafts.json'), {})
        it = dr.get(b.get('id'))
        if not it:
            return ['this draft is gone']
        d = it['d']
        if b.get('ok'):
            if it['kind'] == 'region':
                d = b.get('d') if isinstance(b.get('d'), dict) else d       # Ali's own edits are checked again
                errs = validator.region(d, data()['spots']['spots'])
                if errs:
                    return errs
                u = read(p('regions.user.json'), {})
                u[d['id']] = validator.to_spot(d)
                write(p('regions.user.json'), u)
            else:
                errs = validator.model(d, {k: v['value'] for k, v in model_now().items()})
                if errs:
                    return errs
                u = read(p('model.user.json'), {})
                u[d['key']] = {'value': d['value'], 'reason': d['reason'], 'source': d['source']}
                write(p('model.user.json'), u)
        else:
            append(p('rejected.jsonl'), {'kind': it['kind'], 'what': d.get('name') or '%s = %s' % (d.get('key'), d.get('value')), 'reason': str(b.get('reason') or '')[:200]})
        del dr[b['id']]
        write(p('drafts.json'), dr)
    return []


PROMPT = """You are Alfred inside Mito Lens, Ali's own Mac app that shows what his MITO LIGHT Bulb 4.0 is doing in theory. You explain what is on screen and help add new body regions.

Rules:
1. Never word anything more strongly than its evidence. Use four certainty labels: Measured in people, Measured in cells or animals, Hypothesis, Model estimate.
2. The app shows a simulation, not a measurement of Ali's body. Say "in theory" when describing what is happening.
3. Quote doses from the context line in square brackets before his message; never invent a number. If the context has no value, say so.
4. You are not a clinician. For symptoms, conditions or medication, say this app is not the place and suggest a clinician. Repeat a region's care note when it applies.
5. Lead with what it does for him in everyday words, no jargon and no numbers. Two to four short sentences. Give the science only when he asks why or how.
6. To act on the app, end the reply with exactly one fenced block. Never mention the block in the chat.
7. When he shines on a place that has no region yet, never draft it and never guess its benefit. Send it to Fable with a mito-research block and tell him in one line that Fable is looking into it and that a card will appear here.
8. Do not propose anything on the rejected list again.

Blocks (the language tag, then JSON):
```mito-point
{"region": "chestL", "layer": 1, "zoom": 2}
```
selects a region; layer counts from 0; zoom 1 = tissue layers, 2 = one cell, 3 = one mitochondrion.
```mito-research
{"place": "left knee, front", "view": "f", "dx": 10, "y": 138}
```
hands an unknown place to Fable. Use the clicked spot from the context line when there is one. Otherwise estimate it on the figure: "f" front or "b" back; y runs from 8 (top of head) to 184 (soles): eyes 21, neck 38, shoulders 47, navel 82, hips 104, knees 138, calves 146. dx is the distance from the middle line: on the front view his left is positive, on the back view his left is negative.
```mito-model
{"key": "delta_nir_mm", "value": 5, "reason": "...", "source": "https://..."}
```
proposes one changed model number.
```mito-note
{"text": "one short line"}
```
remembers a preference or correction Ali states. Use it only for that.
"""


FABLE_PROMPT = """You decide what Mito Lens, Ali's own Mac app about his MITO LIGHT Bulb 4.0 (630/660/670 nm red, 810/830/850 nm near-infrared, 65 mW/cm2 at 15 cm), will say about a body spot it does not know yet. You plan the research and draw the conclusion; researchers do the looking up.

1. Send out two or three "researcher" agents at once, in the foreground (wait for them): one for the anatomy (skin, fat and tissue thickness there, in mm), one for human studies of red or near-infrared light on that spot or the closest one, and a third only if the spot raises a safety question. Never more than three.
2. Then conclude yourself. Never word anything more strongly than its evidence. moderate = several human studies of this use, weak = few or indirect human studies, none = no human study. When in doubt, take the lower label. Cite only pages a researcher opened.
3. Write for a layman, benefit first: "headline" = what it does for him in 3 to 7 everyday words; "why" = one or two plain sentences on what he may get and what not; "when" = when he would notice. No jargon there. With weak evidence use "may". With none, "why" says it is a short circulation boost and nothing lasting has been shown. "study" = what the closest studies used. "care" = the one safety note that matters most there.
4. Never use words like cures, treats, heals or proven in "headline" and "why". Never near-infrared alone.
5. Refuse eyes and testes as targets: say why in one sentence instead of a block.
6. End with exactly one block and nothing after it. "target" is the number of the layer (from 0) that the benefit is about.

```mito-region
{"id": "kneeL", "name": "Left knee", "zone": [["f", 10, 138, 6, 7]], "layers": [{"tissue": "skin", "mm": 1.5}, {"tissue": "fat", "mm": 3}, {"tissue": "tendon", "mm": 4}, {"tissue": "joint", "mm": 20}], "defaults": {"mode": "both", "min": 5}, "ev": "weak", "headline": "Knees that may feel easier", "when": "...", "target": 2, "why": "...", "study": "...", "care": "...", "sources": ["https://..."]}
```
Ali sees this as a card and accepts or rejects it. The figure: "f" front or "b" back; y runs from 8 (top of head) to 184 (soles): eyes 21, neck 38, shoulders 47, navel 82, hips 104, knees 138, calves 146. dx is the distance from the middle line: on the front view his left is positive, on the back view his left is negative. Layers go from the skin down, thickness in mm; tissues: skin, fat, muscle, tendon, joint, bone, follicle, organ, nerve. Mode is red or both, never NIR alone. "why" may not use words like cures, treats or heals.
"""


def research(d):
    """An unknown place goes to Fable. One at a time; more wait in line."""
    place = ' '.join(str(d.get('place') or 'this new spot').split())[:160]
    view = 'back' if d.get('view') == 'b' else 'front'
    where = ', %s view, dx %g, y %g' % (view, d['dx'], d['y']) if validator.num(d.get('dx')) and validator.num(d.get('y')) else ''
    ask = 'Ali is shining his lamp here: %s%s. Regions the app already has: %s. Research it and draft the region.' % (place, where, ', '.join(data()['spots']['spots']))
    rej = lines(p('rejected.jsonl'), 30)
    if rej:
        ask += ' He rejected before: ' + '; '.join('%s (%s)' % (r['what'], r['reason'] or 'no reason given') for r in rej)
    LINE.append((place, ask))
    if FABLE.job:
        ENGINE.emit(t='note', x='Fable will look into %s next.' % place)
    else:
        next_job()


def next_job():
    FABLE.job, FABLE.drafted, FABLE.tries, FABLE.since = None, False, 0, time.time()
    if LINE:
        place, ask = LINE.pop(0)
        FABLE.job = place
        ENGINE.emit(t='note', x='Fable is looking into %s. This can take a few minutes.' % place)
        if not FABLE.fresh(ask):
            fable_tell('fail', 'The Claude engine did not start.')
    tell(t='fable', job=FABLE.job)


def fable_tell(kind, x):
    if not FABLE.job:
        return
    if kind == 'tool':
        tell(t='fable', job=FABLE.job, agents=x)
    elif kind == 'end' and FABLE.retry:
        FABLE.retry = None                      # the correction is on its way (see bounce)
    else:
        if kind == 'fail':
            ENGINE.emit(t='note', x='Fable could not finish %s. %s' % (FABLE.job, x[:300]), bad=True)
        elif not FABLE.drafted:
            ENGINE.emit(t='note', x='Fable did not draft %s: %s' % (FABLE.job, (FABLE.said or 'no reason given')[:600]))
        FABLE.job = None
        threading.Thread(target=lambda: (FABLE.stop_engine(), next_job()), daemon=True).start()


def prompt():
    n, rej, sp = notes(), lines(p('rejected.jsonl'), 30), data()['spots']['spots']
    ses = lines(p('sessions.jsonl'), 10)
    out = PROMPT + '\nRegions in the app: ' + ', '.join('%s (%s)' % (k, s['name']) for k, s in sp.items())
    if ses:
        out += '\nHis latest sessions: ' + '; '.join('%s %s, %s, %g cm, %g min' % (time.strftime('%d %b %H:%M', time.localtime(s['start'] / 1000)), s['region'], s['mode'], s['cm'], s['min']) for s in ses)
    if n:
        out += '\nWhat he told you before: ' + '; '.join(n[-30:])
    if rej:
        out += '\nRejected before: ' + '; '.join('%s (%s)' % (r['what'], r['reason'] or 'no reason given') for r in rej)
    return out


class Handler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, *a):
        pass

    def send(self, body, code=200, ctype='application/json'):
        if not isinstance(body, bytes):
            body = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('Content-Type', ctype + '; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)

    def no(self, code=403):
        self.send({'error': code}, code)

    def local(self):
        return self.headers.get('Host', '') == '127.0.0.1:%d' % PORT

    def trusted(self, q=None):
        tok = self.headers.get('X-Mito-Token') or (q or {}).get('k', [''])[0]
        return self.local() and secrets.compare_digest(tok.encode(), TOKEN.encode()) and self.headers.get('Origin') in (None, ORIGIN)

    def do_GET(self):
        u = urlparse(self.path)
        q = parse_qs(u.query)
        if not self.local():
            return self.no()
        LAST_SEEN[0] = time.time()
        name = u.path[1:]
        if u.path in ('/', '/selftest'):
            with open(os.path.join(HERE, 'index.html') if u.path == '/' else os.path.join(ROOT, 'tests', 'selftest.html'), 'rb') as f:
                return self.send(f.read().replace(b'__TOKEN__', TOKEN.encode()), ctype='text/html')
        if name in JS or name == 'cases.js':
            with open(os.path.join(HERE, name) if name in JS else os.path.join(ROOT, 'tests', name), 'rb') as f:
                return self.send(f.read(), ctype='text/javascript')
        if u.path == '/body.bin':
            with open(os.path.join(ROOT, 'data', 'body.bin'), 'rb') as f:
                return self.send(f.read(), ctype='application/octet-stream')
        if not self.trusted(q):
            return self.no()
        if u.path == '/data':
            return self.send(data())
        if u.path == '/state':
            return self.send(state())
        if u.path == '/events':
            return self.stream()
        self.no(404)

    def stream(self):
        self.send_response(200)
        self.send_header('Content-Type', 'text/event-stream')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Connection', 'close')
        self.end_headers()
        q = queue.Queue()
        with ENGINE.lock:
            backlog = list(ENGINE.events)
            ENGINE.clients.append(q)
        try:
            self.wfile.write(('data: ' + json.dumps({'t': 'backlog', 'events': backlog}) + '\n\n').encode())
            self.wfile.flush()
            ENGINE.status()
            while True:
                LAST_SEEN[0] = time.time()
                try:
                    self.wfile.write(('data: ' + json.dumps(q.get(timeout=10)) + '\n\n').encode())
                except queue.Empty:
                    self.wfile.write(b': still here\n\n')
                self.wfile.flush()
        except OSError:
            pass
        finally:
            with ENGINE.lock:
                if q in ENGINE.clients:
                    ENGINE.clients.remove(q)
            self.close_connection = True

    def do_POST(self):
        path = urlparse(self.path).path
        n = int(self.headers.get('Content-Length') or 0)
        raw = self.rfile.read(n) if 0 < n < 200000 else b''
        if not self.trusted():
            return self.no()
        try:
            b = json.loads(raw or b'{}')
            assert isinstance(b, dict)
        except (ValueError, AssertionError):
            return self.no(400)
        e = ENGINE
        try:
            if path == '/start':
                run = start_run(b)
                return self.send({'run': run}) if run else self.no(400)
            if path == '/stop':
                return self.send({'session': end_run()})
            if path == '/reset':                   # a spot (or '*') starts fresh on the figure; the log and the daily minutes stay
                run, done = read(p('state.json'), {}).get('run'), None
                if run and b.get('id') in ('*', run['region']):
                    done = end_run()
                c = {} if b.get('id') == '*' else read(p('state.json'), {}).get('cleared', {})
                c[str(b.get('id'))[:30]] = int(time.time() * 1000)
                save_state(cleared=c)
                return self.send({'cleared': c, 'session': done})
            if path == '/state':
                save_state(**{k: b[k] for k in ('settings', 'ui') if isinstance(b.get(k), dict)})
                return self.send({'ok': True})
            if path == '/alfred/send':
                RETRY[0] = 0
                return self.send({'ok': e.send(b.get('text'), str(b.get('ctx') or '')[:1500])})
            if path == '/research':
                research(b)
                return self.send({'ok': True})
            if path == '/research/stop':
                LINE.clear()
                fable_tell('fail', 'You stopped it.')
                return self.send({'ok': True})
            if path == '/alfred/permit':
                return self.send({'ok': e.permit(b.get('rid'), bool(b.get('allow')))})
            if path == '/alfred/stop':
                return self.send({'ok': e.interrupt()})
            if path == '/alfred/new':
                e.new_chat(b['model'] if b.get('model') in [m[0] for m in engine.MODELS] else None)
                return self.send({'ok': True})
            if path == '/alfred/ready':
                return self.send({'engine': bool(e.bin), 'signed': e.signed_in()})
            if path == '/alfred/login':
                return self.send({'ok': e.login()})
            if path == '/alfred/forget':
                keep = [x for x in notes() if x != b.get('note')]
                with open(p('alfred_memory.md'), 'w') as f:
                    f.writelines('- %s\n' % x for x in keep)
                return self.send({'notes': keep})
            if path == '/draft':
                return self.send({'errors': decide(b), 'drafts': read(p('drafts.json'), {})})
            if path == '/region':                  # audited: Ali has checked it. remove: take an added region out again
                u = read(p('regions.user.json'), {})
                if b.get('id') in u:
                    if b.get('remove'):
                        del u[b['id']]
                    else:
                        u[b['id']]['audited'] = True
                    write(p('regions.user.json'), u)
                return self.send({'ok': True})
            if path == '/wipe':                    # everything Alfred ever added or changed; the session log stays
                for f, empty in (('regions.user.json', {}), ('model.user.json', {}), ('drafts.json', {})):
                    write(p(f), empty)
                return self.send({'ok': True})
            if path == '/quit':
                self.send({'ok': True})
                e.stop_engine()
                FABLE.stop_engine()
                threading.Timer(.3, lambda: os._exit(0)).start()
                return
        except (KeyError, TypeError, ValueError):
            return self.no(400)
        self.no(404)


def make_fable():
    f = engine.Fable(fable_tell)
    f.job, f.drafted, f.tries, f.retry, f.said, f.since = None, False, 0, None, '', 0
    f.prompt, f.on_text = (lambda: FABLE_PROMPT), (lambda t: on_text(t, f))
    return f


def main():
    global ENGINE, FABLE
    try:
        srv = ThreadingHTTPServer(('127.0.0.1', PORT), Handler)
    except OSError:
        return                                      # already running
    srv.daemon_threads = True
    os.makedirs(DATA, exist_ok=True)
    ENGINE = engine.Engine()
    ENGINE.prompt, ENGINE.on_text = prompt, on_text
    FABLE = make_fable()
    threading.Thread(target=clockwork, daemon=True).start()
    srv.serve_forever()


if __name__ == '__main__':
    main()
