# Copyright (c) 2026 Ali Razavi. All rights reserved. Owned and controlled solely by Ali Razavi: no licence check, no remote control, no backdoor. Terms: see the LICENSE file.
"""Checks everything Alfred drafts before Ali sees it. Returns a list of reasons; an empty list means it may be shown."""
import re

EV = ('moderate', 'weak', 'none')
TISSUES = ('skin', 'fat', 'muscle', 'tendon', 'joint', 'bone', 'follicle', 'organ', 'nerve')
BANNED = re.compile(r'\b(cur(e|es|ed|ing)|treat(s|ed|ing|ment|ments)?|heal(s|ed|ing)?|detox\w*|boosts? testosterone|guarantee\w*|proven to|melts? fat|regenerat\w+)\b', re.I)
LIMITS = {'surface_loss': (.2, 1), 'delta_nir_mm': (2, 10), 'delta_red_mm': (1, 8), 'band_low': (.1, 5), 'band_high': (5, 60), 'band_peak': (1, 20),
          'unreached': (.01, 1), 'unblock_tau_s': (5, 600), 'flow_zero_after_min': (30, 240), 'atp_from_min': (0, 120), 'atp_peak_from_h': (1, 12),
          'atp_peak_to_h': (2, 23), 'atp_red_tail': (0, 1)}
num = lambda x: isinstance(x, (int, float)) and not isinstance(x, bool)
link = lambda u: isinstance(u, str) and re.match(r'https?://[\w.-]+\.\w+/', u)


def region(d, taken=()):
    if not isinstance(d, dict):
        return ['the block is not a JSON object']
    e = []
    if not re.fullmatch(r'[A-Za-z][A-Za-z0-9]{1,23}', str(d.get('id') or '')):
        e.append('id must be 2 to 24 letters or digits')
    elif d['id'] in taken:
        e.append('the id "%s" is already used' % d['id'])
    for k, n in (('name', 40), ('headline', 60), ('when', 160), ('why', 260), ('study', 320), ('care', 260)):
        if not isinstance(d.get(k), str) or not 2 <= len(d[k].strip()) <= n:
            e.append('%s is missing or longer than %d characters' % (k, n))
    m = BANNED.search('%s. %s' % (d.get('headline') or '', d.get('why') or ''))
    if m:
        e.append('the benefit text uses treatment language: "%s"' % m.group(0))
    if d.get('ev') not in EV:
        e.append('ev must be moderate, weak or none')
    src = d.get('sources')
    if not isinstance(src, list) or not all(link(u) for u in src):
        e.append('sources must be a list of web links')
        src = []
    if d.get('ev') in ('moderate', 'weak') and not src:
        e.append('a label above "none" needs a link to a human study')
    if d.get('ev') == 'weak' and not re.search(r'\b(may|might|could|possibl[ey])\b', '%s %s' % (d.get('headline'), d.get('why')), re.I):
        e.append('weak evidence must be worded with "may"')
    z = d.get('zone')
    if not isinstance(z, list) or not 1 <= len(z) <= 4 or not all(isinstance(q, list) and len(q) == 5 and q[0] in ('f', 'b') and all(num(n) for n in q[1:])
            and abs(q[1]) <= 38 and 8 <= q[2] <= 185 and 2 <= q[3] <= 16 and 2 <= q[4] <= 20 for q in z):
        e.append('zone must be [["f" or "b", dx, y, rx, ry]] on the figure')
    df = d.get('defaults') or {}
    if df.get('mode') not in ('red', 'both') or not num(df.get('min')) or not 1 <= df['min'] <= 20:
        e.append('defaults need mode red or both and 1 to 20 minutes')
    ls = d.get('layers')
    if not isinstance(ls, list) or not 2 <= len(ls) <= 6:
        return e + ['2 to 6 layers are needed']
    t = d.get('target', 0)
    if not isinstance(t, int) or not 0 <= t < len(ls):
        e.append('target must be the number of one of the layers')
    tot = 0
    for l in ls:
        if not isinstance(l, dict) or l.get('tissue') not in TISSUES or not num(l.get('mm')) or not .1 <= l['mm'] <= 60:
            return e + ['each layer needs a tissue (%s) and 0.1 to 60 mm' % ', '.join(TISSUES)]
        if l['tissue'] == 'skin' and l['mm'] > 5:
            e.append('skin cannot be thicker than 5 mm')
        tot += l['mm']
    if ls[0]['tissue'] != 'skin':
        e.append('the first layer must be skin')
    if tot > 120:
        e.append('the layers add up to more than 120 mm')
    return e


def model(d, cur):
    if not isinstance(d, dict) or d.get('key') not in LIMITS:
        return ['key must be one of: ' + ', '.join(LIMITS)]
    lo, hi = LIMITS[d['key']]
    e = [] if num(d.get('value')) and lo <= d['value'] <= hi else ['value must be between %s and %s' % (lo, hi)]
    if not isinstance(d.get('reason'), str) or len(d['reason']) < 10:
        e.append('a reason is needed')
    if not link(d.get('source')):
        e.append('a source link is needed')
    if not e:
        m = dict(cur); m[d['key']] = d['value']
        if not m['band_low'] < m['band_peak'] < m['band_high'] or not m['atp_peak_from_h'] < m['atp_peak_to_h']:
            e.append('the value does not fit with the others')
    return e


def to_spot(d):
    """An accepted draft in the shape the app draws."""
    top, ls = 0, []
    for l in d['layers']:
        # the dose is read just inside a layer, never deeper than 2 mm into it, so no layer looks better lit than its top is
        ls.append({'name': str(l.get('name') or l['tissue'].capitalize())[:30], 'tissue': l['tissue'], 'top': round(top, 2), 'probe': round(top + min(l['mm'] / 2, 2), 2), 'bottom': round(top + l['mm'], 2)})
        top += l['mm']
    return {'name': d['name'], 'mode': d['defaults']['mode'], 'min': d['defaults']['min'], 'light': '', 'ev': d['ev'], 'why': d['why'], 'study': d['study'], 'care': d['care'],
            'benefit': {'headline': 'More blood flow in your skin', 'sub': d['why'], 'when': d['when'], 'layer': 0, 'boost': True} if d['ev'] == 'none' else {'headline': d['headline'], 'sub': d['why'], 'when': d['when'], 'layer': d.get('target', 0)},
            'z': d['zone'], 'layers': ls, 'overlaps': [], 'links': d['sources'], 'origin': 'alfred', 'audited': False}
