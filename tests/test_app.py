#!/usr/bin/python3
"""Validator, timer and Alfred checks with a stand-in engine (no Claude used). Run: python3 tests/test_app.py"""
import json, os, stat, sys, tempfile, time, copy
sys.dont_write_bytecode = True
tmp = tempfile.mkdtemp(); os.environ['MITOLENS_DATA'] = tmp
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src'))
import mitolens as M, engine, validator as V
ok = [0]
def check(n, c):
    ok[0] += bool(c)
    if not c: print('FAIL', n); ok.append(n)
G = {'id': 'kneeL', 'name': 'Left knee', 'zone': [['f', 10, 138, 6, 7]], 'layers': [{'tissue': 'skin', 'mm': 1.5}, {'tissue': 'fat', 'mm': 3}, {'tissue': 'joint', 'mm': 20}], 'defaults': {'mode': 'both', 'min': 5},
     'ev': 'weak', 'headline': 'Knees that may feel easier', 'when': 'After some weeks.', 'target': 2, 'why': 'Possible short-term comfort.', 'study': 'Small trials.', 'care': 'See a clinician for a swollen knee.', 'sources': ['https://pubmed.ncbi.nlm.nih.gov/1/']}
check('good draft', V.region(G) == [])
for n, k, v in [('no source', 'sources', []), ('bad id', 'id', 'x y'), ('treats', 'why', 'Treats arthritis.'), ('heals', 'why', 'It heals the knee.'), ('ev', 'ev', 'strong'), ('zone', 'zone', [['f', 90, 138, 6, 7]]), ('nir alone', 'defaults', {'mode': 'nir', 'min': 5}),
                ('minutes', 'defaults', {'mode': 'red', 'min': 90}), ('no care', 'care', ''), ('target', 'target', 7), ('no skin', 'layers', G['layers'][1:]), ('thick skin', 'layers', [{'tissue': 'skin', 'mm': 9}, {'tissue': 'fat', 'mm': 3}]), ('tissue', 'layers', [{'tissue': 'skin', 'mm': 1}, {'tissue': 'aura', 'mm': 3}]), ('link', 'sources', ['javascript:alert(1)'])]:
    d = copy.deepcopy(G); d[k] = v; check('refuses ' + n, V.region(d))
check('refuses weak without may', V.region(dict(G, headline='Easier knees', why='Less pain.'))); check('refuses a used id', V.region(G, ['kneeL'])); check('refuses junk', V.region([]))
cur = {k: v['value'] for k, v in M.SHIP['model'].items()}
check('model ok', V.model({'key': 'delta_nir_mm', 'value': 5, 'reason': 'living tissue data', 'source': 'https://a.org/x'}, cur) == []); check('model range', V.model({'key': 'delta_nir_mm', 'value': 50, 'reason': 'living tissue data', 'source': 'https://a.org/x'}, cur)); check('model order', V.model({'key': 'band_peak', 'value': 12, 'reason': 'living tissue data', 'source': 'https://a.org/x'}, cur))
# stand-in engine
fake = os.path.join(tmp, 'claude')
open(fake, 'w').write('''#!%s
import sys, json
open(%r, 'a').write(json.dumps(sys.argv) + "\\n")
R = %r
n = 0
def out(o): print(json.dumps(o), flush=True)
out({"type": "control_request", "request_id": "r1", "request": {"subtype": "can_use_tool", "tool_name": "Bash", "input": {"command": "ls"}}})
for l in sys.stdin:
    m = json.loads(l)
    if m["type"] != "user":
        open(%r, 'a').write(l); continue
    n += 1; t = m["message"]["content"][0]["text"]
    d = dict(R)
    if n == 1: d["sources"] = []
    if "claude-fable-5-2" not in sys.argv:
        out({"type": "assistant", "message": {"id": "a", "content": [{"type": "text", "text": "Fable is on it.\\n```mito-research\\n" + json.dumps({"place": "left knee", "view": "f", "dx": 10, "y": 138}) + "\\n```"}]}}); out({"type": "result", "is_error": False}); continue
    out({"type": "assistant", "message": {"id": "t%%d" %% n, "content": [{"type": "tool_use", "id": "x", "name": "Agent", "input": {}}]}})
    x = "In theory, " + ("here it is." if n > 1 else "a draft.") + "\\n```mito-region\\n" + json.dumps(d) + "\\n```"
    out({"type": "assistant", "message": {"id": "m%%d" %% n, "content": [{"type": "text", "text": x}]}}); out({"type": "result", "is_error": False})
''' % (sys.executable, tmp + '/args', G, tmp + '/ctl'))
os.chmod(fake, 0o755)
M.ENGINE = E = engine.Engine(); E.bin = fake; M.FABLE = FB = M.make_fable(); FB.bin = fake; check('Alfred is on Opus', E.model == 'claude-opus-5-6'); E.prompt, E.on_text = M.prompt, M.on_text; M.beep = lambda n: beeps.append(n); beeps = []
check('send', E.send('Add my left knee', '[ctx]')); time.sleep(4)
args = json.loads(open(tmp + '/args').readline())
check('locked down', 'Bash' in args[args.index('--disallowedTools') + 1] and '--strict-mcp-config' in args and '--chrome' not in args)
fa = json.loads(open(tmp + '/args').readlines()[1]); check('Fable run', fa[fa.index('--model') + 1] == 'claude-fable-5-2' and '"model": "opus"' in fa[fa.index('--agents') + 1] and 'Bash' in fa[fa.index('--disallowedTools') + 1] and 'Agent' not in fa[fa.index('--disallowedTools') + 1].split(',')); check('researcher counted', FB.sent >= 1 and FB.job is None)
check('Bash refused in code', '"deny"' in open(tmp + '/ctl').read())
check('first draft bounced', any('refused' in e.get('x', '') for e in E.events)); check('block hidden', not any('mito-region' in e.get('x', '') for e in E.events))
dr = M.state()['drafts']; check('second draft shown', len(dr) == 1)
i = next(iter(dr)); check('accept', M.decide({'id': i, 'ok': True}) == []); s = M.data()['spots']['spots'].get('kneeL'); check('region in app', s and not s['audited'] and s['layers'][2]['top'] == 4.5 and s['benefit']['headline'].startswith('Knees'))
M.on_text('ok\n```mito-note\n{"text": "prefers 20 cm"}\n```'); check('note', M.notes() == ['prefers 20 cm'] and 'prefers 20 cm' in M.prompt())
check('no unknown region', M.start_run({'region': 'nope', 'mode': 'red', 'min': 5, 'cm': 15}) is None)
import threading; threading.Thread(target=M.clockwork, daemon=True).start()
M.start_run({'region': 'chestL', 'mode': 'both', 'min': .1, 'cm': 3}); check('distance kept in range', M.state()['run']['cm'] == 15)
time.sleep(7.5); st = M.state(); check('timer ended by itself', st['run'] is None and len(st['sessions']) == 1 and beeps == [1, 3])
E.stop_engine(); print('%d checks pass' % ok[0] if len(ok) == 1 else 'FAILED: %s' % ok[1:], flush=True); os._exit(len(ok) > 1)
