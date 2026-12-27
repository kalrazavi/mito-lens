// Copyright (c) 2026 Ali Razavi. All rights reserved. Owned and controlled solely by Ali Razavi: no licence check, no remote control, no backdoor. Terms: see the LICENSE file.
// The cell view: one canvas, three zoom levels. Every motion is driven by a named number from sim.js (press D to see them).
(function () {
  const COL = { red: '#ff4b3a', nir: '#b3262b', e: '#5fe6ff', atp: '#ffc24d', no: '#8fa3b8', blood: '#d5383f', sig: '#c79bff', ink: '#cfe6ee', dim: '#6d8794' };
  const TIS = { skin: '#5a3a35', fat: '#5c5030', muscle: '#5b2a30', tendon: '#4a5058', bone: '#5d625f', follicle: '#4d3a33', organ: '#4a2c3e', joint: '#3d5058', nerve: '#4f4a2c' };
  const TAU = Math.PI * 2, R = Math.random, mix = (a, b, t) => a + (b - a) * t;
  let cv, c, W, S, bg, key = '', parts = [], t = 0, last = 0, raf = 0, get = null, load = 0, shown = {};
  const sprites = {};
  const glow = (col, r) => { const k = col + r; if (sprites[k]) return sprites[k]; const s = document.createElement('canvas'); s.width = s.height = r * 2; const g = s.getContext('2d'), q = g.createRadialGradient(r, r, 0, r, r, r);
    q.addColorStop(0, col); q.addColorStop(.25, col + 'aa'); q.addColorStop(1, col + '00'); g.fillStyle = q; g.fillRect(0, 0, r * 2, r * 2); return sprites[k] = s; };
  // small pictures drawn once and stamped from then on: glowing dots, dashed rings and every piece of text
  const stamps = new Map();
  const stamp = (k, w, h, f) => { let e = stamps.get(k); if (e) return e; if (stamps.size > 500) stamps.clear(); const q = 2.5; e = document.createElement('canvas'); e.width = Math.ceil(w * q); e.height = Math.ceil(h * q); const g = e.getContext('2d'); g.scale(q, q); f(g); e.w = w; e.h = h; stamps.set(k, e); return e; };
  const dot = (g, x, y, r, col, a = 1) => { const e = stamp(`d${r}${col}`, r * 6, r * 6, (q) => { q.drawImage(glow(col, 24), 0, 0, r * 6, r * 6); q.fillStyle = col; q.beginPath(); q.arc(r * 3, r * 3, r, 0, TAU); q.fill(); }); g.globalAlpha = a; g.drawImage(e, x - r * 3, y - r * 3, r * 6, r * 6); g.globalAlpha = 1; };
  const ring = (g, x, y, r, col, a = 1) => { const z = r + 2, e = stamp(`r${r}${col}`, z * 2, z * 2, (q) => { q.strokeStyle = col; q.lineWidth = 1.4; q.setLineDash([2, 2]); q.beginPath(); q.arc(z, z, r, 0, TAU); q.stroke(); }); g.globalAlpha = a; g.drawImage(e, x - z, y - z, z * 2, z * 2); g.globalAlpha = 1; };
  const font = (w, size) => `${w} ${size}px -apple-system, "Helvetica Neue", Arial, sans-serif`, wide = new Map(), ruler = document.createElement('canvas').getContext('2d');
  const width = (s, size = 11, w = 500) => { const k = `${s}|${size}|${w}`; if (!wide.has(k)) { if (wide.size > 500) wide.clear(); ruler.font = font(w, size); wide.set(k, ruler.measureText(s).width); } return wide.get(k); };
  const text = (g, s, x, y, col = COL.ink, size = 11, al = 'left', w = 500) => { if (!s) return; const n = width(s, size, w) + 4, h = size * 1.7, e = stamp(`t${s}|${col}|${size}|${w}`, n, h, (q) => { q.fillStyle = col; q.font = font(w, size); q.fillText(s, 2, size * 1.2); }); g.drawImage(e, x - 2 - (al === 'center' ? (n - 4) / 2 : al === 'right' ? n - 4 : 0), y - size * 1.2, e.w, e.h); };
  const photon = (g, x, y, band, a) => (band === 'red' ? dot(g, x, y, 2, COL.red, a) : ring(g, x, y, 2.8, '#ff6d70', a));
  const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };

  // ---- zoom 1: the layers under the lamp ----
  const TOP = 46;
  function rows(ls) { const h = ls.map((l) => Math.max(1, Math.sqrt(l.bottom - l.top))), sum = h.reduce((a, b) => a + b, 0); let y = TOP; return ls.map((l, i) => { const o = { y0: y, y1: y += h[i] / sum * (W - TOP - 12) }; return o; }); }
  const depthY = (ls, rw, mm) => { for (let i = 0; i < ls.length; i++) if (mm <= ls[i].bottom || i === ls.length - 1) return mix(rw[i].y0, rw[i].y1, Sim.clamp((mm - ls[i].top) / (ls[i].bottom - ls[i].top))); };
  function bg1(g, m) {
    const ls = m.layers, rw = rows(ls);
    ls.forEach((l, i) => {
      const { y0, y1 } = rw[i], q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, TIS[l.tissue] + 'd0'); q.addColorStop(1, TIS[l.tissue] + '70'); g.fillStyle = q; g.fillRect(0, y0, W, y1 - y0);
      g.save(); g.beginPath(); g.rect(0, y0, W, y1 - y0); g.clip(); g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 1;
      if (l.tissue === 'fat') for (let k = 0; k < 90; k++) { g.beginPath(); g.arc(R() * W, mix(y0, y1, R()), 7 + R() * 7, 0, TAU); g.stroke(); }
      else if (l.tissue === 'muscle' || l.tissue === 'tendon') for (let y = y0 + 4; y < y1; y += 5) { g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(W / 3, y + 5, W * 2 / 3, y - 5, W, y); g.stroke(); }
      else if (l.tissue === 'follicle') for (let x = 24; x < W; x += 44) { g.beginPath(); g.moveTo(x + 6, y0); g.lineTo(x, y1 - 12); g.stroke(); g.beginPath(); g.ellipse(x, y1 - 9, 5, 7, 0, 0, TAU); g.stroke(); }
      else for (let k = 0; k < 60; k++) { g.beginPath(); g.ellipse(R() * W, mix(y0, y1, R()), 6, 3.4, R(), 0, TAU); g.stroke(); }
      g.restore(); g.strokeStyle = 'rgba(200,235,245,.22)'; g.beginPath(); g.moveTo(0, y0); g.lineTo(W, y0); g.stroke();
    });
  }
  function draw1(g, m) {
    const ls = m.layers, rw = rows(ls), on = m.x.on;
    ls.forEach((l, i) => { const { y0, y1 } = rw[i], a = m.all[i]; if (a.activity > .01) { g.globalAlpha = .3 * a.activity * (.85 + .15 * Math.sin(t * 2)); g.fillStyle = '#ffb14d'; g.fillRect(0, y0, W, y1 - y0); g.globalAlpha = 1; } });
    if (on) for (const [band, col] of [['red', '#ff3a2a'], ['nir', '#a81e2c']]) { if (!m.ir[band]) continue; const q = g.createLinearGradient(0, TOP, 0, W); for (let k = 0; k <= 10; k++) { const y = TOP + (W - TOP) * k / 10, i = Math.max(0, rw.findIndex((r) => y <= r.y1)), l = ls[i], mm = mix(l.top, l.bottom, (y - rw[i].y0) / (rw[i].y1 - rw[i].y0)); q.addColorStop(k / 10, col + Math.round(110 * Sim.fraction(m.model, band, mm) ** .5).toString(16).padStart(2, '0')); } g.fillStyle = q; g.fillRect(W * .14, 0, W * .72, W); }
    // each photon stops at a depth drawn from the model's own curve, so the picture thins out as the light does
    want(on ? 90 : 0, () => { const band = R() * (m.ir.red + m.ir.nir) < m.ir.red ? 'red' : 'nir', mm = R() > Sim.val(m.model, 'surface_loss') ? R() * .8 : -Math.log(R()) * Sim.val(m.model, `delta_${band}_mm`); return { x: W * (.16 + .68 * R()), y: -R() * W, v: 130 + R() * 60, band, end: Math.max(TOP + 2, depthY(ls, rw, mm)) }; });
    move((p, dt) => { p.y += p.v * dt; if (p.y > p.end) { p.a = (p.a ?? 1) - dt * 4; p.y = p.end; } if (p.y > -4) photon(g, p.x, p.y, p.band, p.a ?? 1); return (p.a ?? 1) > 0; });
    const y = rw[0].y1 - Math.min(16, (rw[0].y1 - rw[0].y0) * .35), fx = m.all[0].flow;      // a small vessel in the skin
    g.strokeStyle = 'rgba(190,50,58,.4)'; g.lineWidth = 9 + 3 * fx; g.beginPath(); for (let x = -5; x <= W + 5; x += 8) g.lineTo(x, y + Math.sin(x / 26) * 3); g.stroke();
    shown.bx = ((shown.bx || 0) + shown.dt * 26 * (1 + fx)) % 22; g.fillStyle = '#ff6a66'; for (let x = shown.bx - 22; x < W + 10; x += 22) { g.beginPath(); g.ellipse(x, y + Math.sin(x / 26) * 3, 4, 2.6, .3, 0, TAU); g.fill(); }
    ls.forEach((l, i) => { const { y0, y1 } = rw[i], a = m.all[i], sel = i === m.li, my = (y0 + y1) / 2 + 4; if (sel) { g.strokeStyle = '#7fe9ff'; g.lineWidth = 1.5; g.strokeRect(1, y0 + 1, W - 2, y1 - y0 - 2); }
      g.fillStyle = 'rgba(5,10,14,.62)'; const w = width(l.name, 11, 600) + 14; rr(g, 6, my - 13, w, 18, 5); g.fill(); text(g, l.name, 13, my, COL.ink, 11, 'left', 600);
      const s = a.state === 'unreached' ? 'no light gets here' : !m.sci ? m.idle ? '' : { below: 'a little light', inside: 'charging', past: 'full' }[a.state] : `${Sim.fmt(m.idle ? a.projected : a.dose.total)} J/cm²`; g.fillStyle = 'rgba(5,10,14,.62)'; const w2 = width(s, 11, 600) + 14; if (s) { rr(g, W - w2 - 6, my - 13, w2, 18, 5); g.fill(); } text(g, s, W - 13, my, STC[a.state], 11, 'right', 600); });
  }
  const STC = { unreached: '#7d93a0', below: '#8fd0ff', inside: '#ffcf5e', past: '#ff9a7a' };

  // ---- zoom 2: one cell ----
  const MITO = Array.from({ length: 12 }, (_, i) => { const a = i / 12 * TAU + .3, r = i % 2 ? .335 : .25; return [.5 + Math.cos(a) * r * 1.12, .53 + Math.sin(a) * r, a * 1.7]; });
  const blob = (g, r) => { g.beginPath(); for (let k = 0; k <= 60; k++) { const a = k / 60 * TAU, q = r * (1 + .035 * Math.sin(a * 3 + 1) + .025 * Math.sin(a * 5)); g.lineTo(W * .5 + Math.cos(a) * q * 1.08, W * .53 + Math.sin(a) * q * .98); } g.closePath(); };
  function bg2(g, m) {
    const q = g.createRadialGradient(W * .5, W * .5, 20, W * .5, W * .53, W * .46); q.addColorStop(0, '#1b3a46'); q.addColorStop(1, '#0d2029'); blob(g, W * .43); g.fillStyle = q; g.fill(); g.strokeStyle = '#6fd6e6aa'; g.lineWidth = 2.5; g.stroke(); blob(g, W * .415); g.strokeStyle = '#6fd6e640'; g.lineWidth = 1; g.stroke();
    g.fillStyle = '#2b3560'; g.beginPath(); g.ellipse(W * .5, W * .53, W * .115, W * .105, 0, 0, TAU); g.fill(); g.strokeStyle = '#8f9cf0aa'; g.stroke(); g.fillStyle = '#4a58a0'; g.beginPath(); g.arc(W * .52, W * .515, W * .034, 0, TAU); g.fill();
    if (m.sci) text(g, 'nucleus', W * .5, W * .6, '#aab4f4', 9.5, 'center');
  }
  function mito(g, x, y, a, s, act) { g.save(); g.translate(x, y); g.rotate(a); if (act > .01) { g.globalAlpha = Math.min(1, act * 1.1); g.drawImage(glow('#ff9a3c', 48), -s * 2, -s * 1.7, s * 4, s * 3.4); g.globalAlpha = 1; }
    g.fillStyle = act > .02 ? `rgb(${mix(110, 255, act) | 0},${mix(66, 150, act) | 0},${mix(56, 60, act) | 0})` : '#5b4038'; rr(g, -s, -s * .48, s * 2, s * .96, s * .48); g.fill(); g.strokeStyle = `rgba(255,214,160,${.35 + .6 * act})`; g.lineWidth = 1.2; g.stroke();
    g.beginPath(); for (let k = -3; k <= 3; k++) { const u = k * s * .24; g.moveTo(u, k % 2 ? -s * .4 : s * .4); g.lineTo(u, k % 2 ? s * .18 : -s * .18); } g.stroke(); g.restore(); }
  function draw2(g, m) {
    const x = m.x; MITO.forEach(([mx, my, a], i) => mito(g, W * mx, W * my, a, W * .058, x.activity * (.88 + .12 * Math.sin(t * 2.4 + i))));
    const lit = x.on && x.state !== 'unreached', ph = lit ? Math.max(3, Math.round(46 * x.reach ** .45)) : 0, atp = Math.round(8 + 130 * x.atp), sig = x.state === 'unreached' ? 0 : Math.round((m.phase === 'charging' ? 5 : m.phase === 'carry' || m.phase === 'wave' ? 9 : 0) * x.activity);
    want2('p', ph, () => ({ k: 'p', x: W * (.12 + .76 * R()), y: -R() * W * .6, v: 170, band: R() * (m.ir.red * Sim.fraction(m.model, 'red', x.mm) + m.ir.nir * Sim.fraction(m.model, 'nir', x.mm)) < m.ir.red * Sim.fraction(m.model, 'red', x.mm) ? 'red' : 'nir', to: MITO[R() * 12 | 0] }));
    want2('a', atp, () => { const o = MITO[R() * 12 | 0], a = R() * TAU; return { k: 'a', x: W * o[0], y: W * o[1], vx: Math.cos(a) * 14, vy: Math.sin(a) * 14, life: 2 + R() * 4, age: 0 }; });
    want2('s', sig, () => { const o = MITO[R() * 12 | 0]; return { k: 's', x: W * o[0], y: W * o[1], u: 0, ox: W * o[0], oy: W * o[1] }; });
    move((p, dt) => {
      if (p.k === 'p') { if (p.y < W * (p.to[1] - .1)) p.y += p.v * dt; else { p.x += (W * p.to[0] - p.x) * dt * 7; p.y += (W * p.to[1] - p.y) * dt * 7; p.a = (p.a ?? 1) - dt * 2.2; } if (p.y > 0) photon(g, p.x, p.y, p.band, Math.max(0, p.a ?? 1)); return (p.a ?? 1) > 0; }
      if (p.k === 'a') { p.age += dt; p.vx += (R() - .5) * 60 * dt; p.vy += (R() - .5) * 60 * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (Math.hypot((p.x - W / 2) / 1.08, p.y - W * .53) > W * .39) { p.vx *= -1; p.vy *= -1; p.x += p.vx * dt * 2; p.y += p.vy * dt * 2; } const q = Math.min(1, p.age * 2, p.life - p.age); dot(g, p.x, p.y, 2.1, COL.atp, Math.max(0, q)); return p.age < p.life; }
      p.u += dt * .7; dot(g, mix(p.ox, W * .5, p.u), mix(p.oy, W * .53, p.u), 1.7, COL.sig, 1 - p.u * .5); return p.u < 1;
    });
    legend(g, [[m.sci ? 'ATP' : 'energy', COL.atp], [m.sci ? 'signals' : 'repair signals', COL.sig], ...(x.on ? [['red', COL.red], ['near-infrared (invisible)', '#ff6d70', 1]] : [])]);
  }

  // ---- zoom 3: the inner membrane of one mitochondrion ----
  const CXS = [['I', .13], ['III', .33], ['IV', .54], ['ATP synthase', .82]], my = () => W * .5;
  const mem = (x) => my() + Math.sin(x / W * 5) * 5;
  function bg3(g, m) {
    const q = g.createLinearGradient(0, 0, 0, W); q.addColorStop(0, '#0f2530'); q.addColorStop(.47, '#143442'); q.addColorStop(.53, '#2b1c20'); q.addColorStop(1, '#1b1115'); g.fillStyle = q; g.fillRect(0, 0, W, W);
    for (let x = 0; x < W; x += 7) for (const s of [-1, 1]) { const y = mem(x); g.strokeStyle = '#c9a56a80'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y + s * 2); g.lineTo(x, y + s * 9); g.stroke(); g.fillStyle = '#e2c083'; g.beginPath(); g.arc(x, y + s * 11, 2.8, 0, TAU); g.fill(); }
    if (m.sci) text(g, 'space between the membranes', 12, W * .2, '#8fc4d4', 10); if (m.sci) text(g, 'inside (matrix)', 12, W * .93, '#d7a3a0', 10);
  }
  function draw3(g, m) {
    const x = m.x, w = W * .062, sp = .35 + 1.5 * x.activity, spin = .5 + 4.5 * x.atp + x.activity;
    CXS.slice(0, 3).forEach(([n, u], i) => { const cx = W * u, cy = mem(cx), hot = i === 2 ? Math.max(x.activity, x.unblock * .7) : x.activity * .8; if (hot > .03) { g.globalAlpha = hot * .8; g.drawImage(glow('#ff8a3c', 48), cx - w * 2.4, cy - w * 2.4, w * 4.8, w * 4.8); g.globalAlpha = 1; }
      g.fillStyle = ['#3e7f8f', '#4a6fa5', '#b5563f'][i]; rr(g, cx - w * .75, cy - w * 1.05, w * 1.5, w * 2.1, w * .55); g.fill(); g.strokeStyle = '#ffffff55'; g.lineWidth = 1; g.stroke(); if (m.sci) text(g, n, cx, cy + 4, '#fff', 12, 'center', 700); });
    text(g, m.sci ? 'light is thought to act here' : 'light lands here', W * .5, W * .67, '#ffb9a6', 11, 'center', 600);
    const sx = W * .82, sy = mem(sx); shown.rot = (shown.rot || 0) + shown.dt * spin;                                   // ATP synthase: the rotor turns with atp
    g.fillStyle = '#7b5bb0'; rr(g, sx - w * .8, sy - w * .6, w * 1.6, w * 1.2, 5); g.fill(); g.strokeStyle = '#ffffff40'; for (let k = 0; k < 5; k++) { const q = Math.sin(shown.rot + k * TAU / 5); g.globalAlpha = Math.cos(shown.rot + k * TAU / 5) > 0 ? .9 : .15; g.beginPath(); g.moveTo(sx + q * w * .75, sy - w * .55); g.lineTo(sx + q * w * .75, sy + w * .55); g.stroke(); } g.globalAlpha = 1;
    g.fillStyle = '#a98be0'; g.fillRect(sx - 3, sy + w * .6, 6, w * .8); g.save(); g.translate(sx, sy + w * 1.95); g.rotate(shown.rot * .33); for (let k = 0; k < 6; k++) { g.fillStyle = k % 2 ? '#c2a6f0' : '#8d6fcb'; g.beginPath(); g.ellipse(Math.cos(k * TAU / 6) * w * .55, Math.sin(k * TAU / 6) * w * .5, w * .42, w * .42, 0, 0, TAU); g.fill(); } g.restore(); text(g, m.sci ? 'ATP synthase' : 'energy maker', sx, sy - w * 1.0, '#d6c3fb', 11, 'center', 600);
    const lit = x.on && x.state !== 'unreached';
    want2('p', lit ? Math.max(2, Math.round(26 * x.reach ** .45)) : 0, () => ({ k: 'p', x: W * (.54 + (R() - .5) * .3), y: -R() * W * .5, v: 200, band: R() * (m.ir.red + m.ir.nir) < m.ir.red ? 'red' : 'nir' }));
    want2('e', 9, () => ({ k: 'e', u: R() })); want2('h', 16 + Math.round(34 * x.activity), () => ({ k: 'h', i: R() * 3 | 0, u: R() * 4, v: .7 + R() * .6, j: (R() - .5) * w }));
    want2('a', Math.round(3 + 42 * x.atp), () => ({ k: 'a', u: -R() * .8, j: R() - .5 }));
    move((p, dt) => {
      if (p.k === 'p') { p.y += p.v * dt; p.x += (W * .54 - p.x) * dt * 2; const e = mem(W * .54) - w; if (p.y > e) return false; if (p.y > 0) photon(g, p.x, p.y, p.band, 1); return true; }
      if (p.k === 'e') { p.u += dt * .16 * sp; if (p.u > 1) p.u -= 1; const ex = W * mix(.13, .54, p.u); dot(g, ex, mem(ex) - Math.abs(Math.sin(p.u * Math.PI * 2)) * w * .9, 2.1, COL.e); return true; }
      if (p.k === 'h') { p.u += dt * .3 * sp * p.v; const cx = W * CXS[p.i][1]; let hx, hy; if (p.u < 1) { hx = cx + p.j * .4; hy = mem(cx) + mix(w * 2.2, -w * 2.4, p.u); } else if (p.u < 3) { const q = (p.u - 1) / 2; hx = mix(cx + p.j * .4, sx + p.j * .3, q); hy = mem(cx) - w * 2.4 - Math.sin(q * Math.PI) * w * 1.6 + p.j * q * .3; } else if (p.u < 4) { hx = sx + p.j * .3; hy = mix(mem(sx) - w * 2.4, mem(sx) + w * 2.4, p.u - 3); } else return false; if (m.sci) text(g, '+', hx, hy, '#bfeaff', 12, 'center', 700); else { g.fillStyle = '#bfeaff'; g.globalAlpha = .55; g.fillRect(hx - 1, hy - 1, 2.4, 2.4); g.globalAlpha = 1; } return true; }
      p.u += dt * .28; if (p.u < 0) return true; const ax = sx - p.u * W * .62 + p.j * 18, ay = sy + w * (2.4 + 2.6 * Math.min(1, p.u * 4)) + Math.sin(p.u * 6 + p.j * 9) * 7 + p.j * W * .16; g.globalAlpha = Math.min(1, (1 - p.u) * 3); g.drawImage(glow(COL.atp, 24), ax - 9, ay - 9, 18, 18); text(g, m.sci ? 'ATP' : '⚡', ax, ay + 3, COL.atp, m.sci ? 8.5 : 11, 'center', 700); g.globalAlpha = 1; return p.u < 1;
    });
    for (let k = 0; k < 5; k++) { const free = Sim.clamp(x.unblock * 5.5 - k), a = k * 1.25 + 3.6, cx = W * .54, cy = mem(cx); const nx = cx + Math.cos(a) * w * (1 + free * 1.8) , ny = cy - w * .5 + Math.sin(a) * w * .9 - free * W * .2 + Math.sin(t + k) * 2; g.globalAlpha = 1 - free * .6; g.fillStyle = '#4d6072'; g.beginPath(); g.arc(nx, ny, 8, 0, TAU); g.fill(); g.strokeStyle = COL.no; g.lineWidth = 1; g.stroke(); if (m.sci) text(g, 'NO', nx, ny + 3, '#dbe6f0', 8, 'center', 700); g.globalAlpha = 1; }
    if (m.sci) legend(g, [['electrons', COL.e], ['protons +', '#bfeaff'], ['nitric oxide', COL.no], ['ATP', COL.atp]]);
  }

  const legend = (g, a) => { if (W < 400) return; let x = 12; for (const [n, col, hollow] of a) { hollow ? ring(g, x, W - 13, 3, col) : dot(g, x, W - 13, 2.6, col); text(g, n, x + 7, W - 9.5, COL.dim, 9.5); x += width(n, 9.5) + 22; } };
  // particle upkeep: add slowly up to the wanted number, let the rest live out their time
  const want = (n, make) => { for (let k = 0; k < 3 && parts.length < n; k++) parts.push(make()); if (!n) parts = parts.filter((p) => p.y > 0); };
  const want2 = (k, n, make) => { let have = 0; for (const p of parts) if (p.k === k) have++; for (let i = 0; i < 4 && have < n && parts.length < 300; i++, have++) parts.push(make()); if (k !== 'p' && k !== 's' && have > n + 3) { const i = parts.findIndex((p) => p.k === k); parts.splice(i, 1); } if (k === 'p' && !n) parts = parts.filter((p) => p.k !== 'p' || p.y > 0); };
  const move = (f) => { const dt = shown.dt; parts = parts.filter((p) => f(p, dt)); };

  let hold = 0, step = .016;
  function frame(now) {
    const m = get(); if (!m) return; step += (Math.min(.1, (now - last) / 1000 || .016) - step) * .15; const dt = step * 2.4; last = now; shown.dt = dt; shown.idle = m.idle; t += dt;
    const k = `${m.zoom}|${m.id}|${W}|${m.sci}`; if (k !== key) { key = k; parts = []; const g = bg.getContext('2d'); g.setTransform(S, 0, 0, S, 0, 0); g.fillStyle = '#081117'; g.fillRect(0, 0, W, W); [bg1, bg2, bg3][m.zoom - 1](g, m); }
    if (m.li !== shown.li) { shown.li = m.li; if (m.zoom > 1) parts = []; }
    const a = performance.now(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(bg, 0, 0); c.setTransform(S, 0, 0, S, 0, 0); [draw1, draw2, draw3][m.zoom - 1](c, m);
    if (m.zoom > 1 && m.x.state === 'unreached') { c.fillStyle = 'rgba(6,12,17,.6)'; c.fillRect(0, 0, W, W); rr(c, W * .16, W * .43, W * .68, 48, 10); c.fillStyle = '#0d1c25'; c.fill(); c.strokeStyle = '#4f6875'; c.lineWidth = 1; c.stroke(); text(c, 'Light does not reach here', W / 2, W * .43 + 21, '#e6f3f8', 13, 'center', 700); text(c, 'a resting cell, unchanged by this session', W / 2, W * .43 + 37, '#93abb7', 10, 'center'); }
    load = load * .95 + (performance.now() - a) * .05;
    if (m.debug) { const d = { dose: Sim.fmt(m.x.dose.total), state: m.x.state, reach: m.x.reach.toFixed(4), unblock: m.x.unblock.toFixed(2), activity: m.x.activity.toFixed(2), flow: m.x.flow.toFixed(2), atp: m.x.atp.toFixed(2), phase: m.phase, parts: parts.length, 'ms/frame': load.toFixed(2) }; c.fillStyle = 'rgba(0,0,0,.72)'; c.fillRect(W - 128, 40, 122, 14 * 10 + 8); Object.entries(d).forEach(([n, v], i) => text(c, `${n}: ${v}`, W - 121, 56 + i * 14, '#9ff0c0', 10)); }
  }
  function loop(now) { raf = 0; if (document.hidden) return; raf = requestAnimationFrame(loop); if (now < hold) { last = now; return; } frame(now); }
  const go = () => { if (!raf && !document.hidden) raf = requestAnimationFrame(loop); };
  window.Scene = {
    rest(ms) { hold = performance.now() + ms; },
    init(canvas, getter) { cv = canvas; get = getter; c = cv.getContext('2d'); bg = document.createElement('canvas');
      const size = () => { const w = Math.round(cv.clientWidth); if (!w || w === W) return; W = w; S = Math.min(w > 400 ? 1.25 : 1.5, devicePixelRatio || 1); cv.width = cv.height = bg.width = bg.height = W * S; key = ''; };
      new ResizeObserver(size).observe(cv); size(); document.addEventListener('visibilitychange', go); go(); },
    layerAt(ls, y) { return rows(ls).findIndex((r) => y >= r.y0 && y <= r.y1); },
  };
})();
