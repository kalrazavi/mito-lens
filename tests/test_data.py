#!/usr/bin/python3
"""Checks the data files. Run: python3 tests/test_data.py"""
import json, os, re, sys
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
D = {k: json.load(open(os.path.join(R, 'data', k + '.json'))) for k in ('device', 'model', 'spots', 'tissues', 'claims', 'sources', 'benefits')}
ref = open(os.path.join(R, 'tests', 'core.ref.js')).read().replace("\\'", "'")
sp, bad = D['spots']['spots'], []
ids = re.findall(r"^  (\w+): \{ (?:cam: 1, )?name:", ref, re.M)
mine = [k for k, s in sp.items() if s['origin'].startswith('extension')]
if sorted(ids) != sorted(mine) or len(mine) != 19: bad.append('spot ids differ from the extension: %s' % (set(ids) ^ set(mine)))
for k in mine:
    if "why: '" + sp[k]['why'] + "'" not in ref: bad.append('benefit text changed: ' + k)
for k, s in sp.items():
    if s['stack'] not in D['tissues']['stacks']: bad.append('no stack: ' + k)
    if s['ev'] not in ('moderate', 'weak', 'none') or not s['care']: bad.append('label or care missing: ' + k)
    bad += ['source? ' + x for x in s.get('sources', []) if x not in D['sources']]
    bad += ['overlap? ' + x for x in s['overlaps'] if x not in sp]
for c in D['claims']:
    if c['label'] not in ('people', 'lab', 'hypothesis', 'model'): bad.append('claim label: ' + c['text'])
    bad += ['source? ' + x for x in c['sources'] if x not in D['sources']]
for k, s in sp.items():
    b = D['benefits'].get(k)
    if not b or b['layer'] >= len(D['tissues']['stacks'][s['stack']]): bad.append('benefit: ' + k)
    elif s['ev'] == 'none' and not b.get('boost'): bad.append('no evidence, but a lasting benefit is promised: ' + k)
    elif s['ev'] == 'weak' and 'may' not in b['headline'] + b['sub'] + b['when']: bad.append('weak evidence worded too strongly: ' + k)
for k, m in D['model'].items():
    if not m.get('basis') or ('source' in m and m['source'] not in D['sources']): bad.append('model basis: ' + k)
for k, st in D['tissues']['stacks'].items():
    if any(a['probe'] >= b['probe'] for a, b in zip(st, st[1:])): bad.append('layer order: ' + k)
print('\n'.join(bad) or 'data ok: %d regions, %d claims, %d sources' % (len(sp), len(D['claims']), len(D['sources'])))
sys.exit(bool(bad))
