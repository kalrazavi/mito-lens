// Copyright (c) 2026 Ali Razavi. All rights reserved. Owned and controlled solely by Ali Razavi: no licence check, no remote control, no backdoor. Terms: see the LICENSE file.
// The model: pure functions, no screen access. Every constant comes from data/model.json and data/device.json.
// setup: { mode:'both'|'red'|'nir', cm, min, factor }. session: { ...setup, start, end } in ms (end = real or planned end).
(function (root) {
  const v = (m, k) => (typeof m[k] === 'object' ? m[k].value : m[k]);
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };

  function irradiance(dev, s) {                       // mW/cm² on the skin, per band
    const tot = dev.irradiance_mw_cm2 * (dev.at_cm / s.cm) ** 2 * (s.factor ?? 1);
    return { red: s.mode === 'nir' ? 0 : tot * dev.band_split.red, nir: s.mode === 'red' ? 0 : tot * dev.band_split.nir };
  }
  const fraction = (m, band, mm) => (mm <= 0 ? 1 : Math.min(1, v(m, 'surface_loss') * Math.exp(-mm / v(m, `delta_${band}_mm`))));
  function layerDose(dev, m, s, mm, sec) {            // J/cm² at a depth after sec seconds
    const i = irradiance(dev, s);
    const red = i.red * fraction(m, 'red', mm) * sec / 1000, nir = i.nir * fraction(m, 'nir', mm) * sec / 1000;
    return { red, nir, total: red + nir };
  }
  function layerState(m, dose, projected) {
    if (projected < v(m, 'unreached')) return 'unreached';
    return dose < v(m, 'band_low') ? 'below' : dose <= v(m, 'band_high') ? 'inside' : 'past';
  }
  const activity = (m, F) => { const x = F / v(m, 'band_peak'); return x * Math.exp(1 - x); };
  const spot = (dev, cm) => dev.face_cm + 2 * cm * Math.tan(dev.beam_deg / 2 * Math.PI / 180);  // lit diameter, cm

  function phase(s, now) {
    if (!s || !s.start || now < s.start) return 'idle';
    const on = (now - s.start) / 1000, after = (now - s.end) / 60000;
    if (now < s.end) return on < 10 ? 'on' : on < 120 ? 'priming' : 'charging';
    return after < 20 ? 'carry' : after < 360 ? 'wave' : after < 1440 ? 'tail' : 'idle';
  }

  // Everything the picture and the readout need for one depth at one moment.
  function indices(dev, m, s, layer, now) {
    const running = s && s.start && now >= s.start;
    const sec = running ? clamp((Math.min(now, s.end) - s.start) / 1000, 0, 1e6) : 0;
    const full = s && s.start ? (s.end - s.start) / 1000 : (s ? s.min * 60 : 0);
    const mm = layer.probe, dose = layerDose(dev, m, s, mm, sec); let before = 0;
    for (const q of s?.prior || []) before += layerDose(dev, m, q, mm, (q.end - q.start) / 1000).total;      // light this spot already got in the last 24 hours
    dose.total += before; const projected = layerDose(dev, m, s, mm, full).total + before;
    const state = layerState(m, dose.total, projected), on = running && now < s.end;
    const r = { mm, dose, projected, state, on, sec, unblock: 0, activity: 0, flow: 0, atp: 0, reach: 0 };
    const ir = irradiance(dev, s);
    r.reach = (ir.red * fraction(m, 'red', mm) + ir.nir * fraction(m, 'nir', mm)) / dev.irradiance_mw_cm2;
    if (!running || state === 'unreached') return r;
    const after = Math.max(0, (now - s.end) / 60000), h = after / 60, act = activity(m, dose.total);
    r.unblock = (1 - Math.exp(-sec / v(m, 'unblock_tau_s'))) * (on ? 1 : clamp(1 - after / 60));
    r.activity = act * (on ? 1 : clamp(1 - (h - 6) / 18));
    if (layer.tissue === 'skin' && s.mode !== 'red') {
      const lvl = v(m, 'flow_during_level') * clamp(sec / 60 / v(m, 'flow_during_min')), pk = v(m, 'flow_peak_after_min');
      r.flow = on ? lvl : after < pk ? lvl + (lvl / v(m, 'flow_during_level') - lvl) * after / pk
        : lvl / v(m, 'flow_during_level') * clamp(1 - (after - pk) / (v(m, 'flow_zero_after_min') - pk));
    }
    const a0 = v(m, 'atp_from_min') / 60, a1 = v(m, 'atp_peak_from_h'), a2 = v(m, 'atp_peak_to_h'), a3 = v(m, 'atp_zero_h');
    const tail = s.mode === 'nir' ? 0 : v(m, 'atp_red_tail');
    r.atp = act * (h <= a0 ? .1 : h < a1 ? .1 + .9 * ease((h - a0) / (a1 - a0)) : h <= a2 ? 1 : h < a3 ? 1 - (1 - tail) * ease((h - a2) / (a3 - a2)) : 0);
    return r;
  }

  const fmt = (x) => (x >= 10 ? x.toFixed(0) : x >= 1 ? x.toFixed(1) : x >= .1 ? x.toFixed(2) : x >= .001 ? x.toFixed(3) : x > 0 ? 'under 0.001' : '0');
  const STATE = { below: 'Still below the commonly cited range of 1 to 10.', inside: 'Inside the commonly cited range of 1 to 10.', past: 'Past the commonly cited range, so more light likely adds little here.', unreached: '' };

  // The sentences for the readout: [{ text, label, sources }]
  function narrate(claims, dev, m, s, layers, layer, now) {
    const ph = phase(s, now), x = indices(dev, m, s, layer, now);
    const kid = layers.find((l) => /kidney surface/i.test(l.name));
    const at = (mm) => (ph === 'idle' ? indices(dev, m, s, { probe: mm }, now).projected : indices(dev, m, s, { probe: mm }, now).dose.total);
    const f = { cm: s.cm, min: s.min, layer: layer.name.toLowerCase(), dose: fmt(ph === 'idle' ? x.projected : x.dose.total), statetext: STATE[x.state],
      surf: fmt(at(0)), kidney: kid ? fmt(at(kid.probe)) : '',
      bands: { both: 'red and near-infrared', red: 'red', nir: 'near-infrared' }[s.mode] };
    const dark = x.state === 'unreached';
    const ok = { light: !dark, nir: s.mode !== 'red' && layer.tissue === 'skin', redonly: s.mode === 'red' && layer.tissue === 'skin', unreached: dark, kidney: !!kid && !(dark && layer === kid) };
    return claims.filter((c) => (c.phase === ph || c.phase === 'any') && (!c.when || ok[c.when]))
      .map((c) => ({ ...c, text: c.text.replace(/\{(\w+)\}/g, (_, k) => f[k]) }));
  }
  const api = { irradiance, fraction, layerDose, layerState, activity, spot, phase, indices, narrate, fmt, clamp, val: v };
  if (typeof module !== 'undefined') module.exports = api; else root.Sim = api;
})(typeof window !== 'undefined' ? window : globalThis);
