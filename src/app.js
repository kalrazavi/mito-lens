// Copyright (c) 2026 Ali Razavi. All rights reserved. Owned and controlled solely by Ali Razavi: no licence check, no remote control, no backdoor. Terms: see the LICENSE file.
// State and wiring. Order of the panel: what it does for you, what is happening now in plain words, then why and how.
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const api = (path, body) => fetch(path, { method: body ? 'POST' : 'GET', headers: { 'X-Mito-Token': TOKEN, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }).then((r) => r.json());
const LAB = { people: 'Measured in people', lab: 'Measured in cells or animals', hypothesis: 'Hypothesis', model: 'Model estimate' };
const EV = { moderate: 'Moderate evidence', weak: 'Weak evidence', none: 'No evidence' };
const SURE = { moderate: 'Fairly good signs in human studies', weak: 'Early signs only, not certain', none: 'No lasting benefit shown so far' };
const GROUPS = [['Face, hair and neck', ['face', 'forehead', 'cheekL', 'cheekR', 'crown', 'neckF', 'neckB']], ['Upper body', ['chestL', 'chestR', 'shoulderL', 'shoulderR', 'bellyTop', 'bellyBottom', 'kidneyL', 'kidneyR', 'pelvic']], ['Legs and feet', ['calfL', 'calfR', 'footL', 'footR']]];
const MODE = { red: 'Red mostly stays in the skin. Good for skin and hair.', both: 'Red for the skin, near-infrared to go a bit deeper and get blood moving.', nir: 'Goes a bit deeper and gets blood moving. You cannot see it, so the lamp looks dim or off.' };
const PH = { idle: 'Preview', on: 'Light going in', priming: 'Waking up', charging: 'Charging up', carry: 'Still flowing', wave: 'Energy building', tail: 'Fading out' };
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const hm = (ms) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
const App = window.App = { D: null, st: null, id: null, li: 0, zoom: 1, scrub: null, debug: false, spot: null, past: false };
let painted = 0, hov = null, saveT, big = false; const seen = {};
const put = (id, v) => { if (seen[id] !== v) { seen[id] = v; $(id).textContent = v; } };                    // touch the page only when something differs
const html = (id, v) => { if (seen[id] !== v) { seen[id] = v; $(id).innerHTML = v; } };

const spots = () => App.D.spots.spots, cur = () => spots()[App.id];
const layersOf = (s) => s.layers || App.D.tissues.stacks[s.stack];
const setOf = (id) => { const s = spots()[id]; return { mode: s.mode, light: s.light || 'a', cm: 15, min: s.min, ...App.st.settings[id] }; };
const factor = (l) => App.D.device.lights[l]?.factor ?? 1;
const setup = (id) => { const s = setOf(id); return { ...s, factor: factor(s.light) }; };
// the light a spot still holds: every session of the last 24 hours, unless it was reset
const held = (id) => App.st.sessions.filter((x) => x.region === id && Date.now() - x.end < 864e5 && x.end > Math.max(App.st.cleared[id] || 0, App.st.cleared['*'] || 0)).map((x) => ({ ...x, factor: factor(x.light) }));
const lastSession = (id) => held(id).at(-1);
const minutes = (id) => held(id).reduce((n, x) => n + x.min, 0) + (App.st.run?.region === id ? Math.max(0, Math.min(Date.now(), App.st.run.end) - App.st.run.start) / 6e4 : 0);
// how full the skin is, 0 to 1 and a bit beyond: light so far against the top of the range studies cite
function charge(id) { const { device: dev, model: m } = App.D, run = App.st.run?.region === id ? { ...App.st.run, factor: factor(App.st.run.light) } : null, l = layersOf(spots()[id])[0]; let d = 0;
  for (const x of held(id)) d += Sim.layerDose(dev, m, x, l.probe, (x.end - x.start) / 1000).total; if (run) d += Sim.layerDose(dev, m, run, l.probe, Math.max(0, Math.min(Date.now(), run.end) - run.start) / 1000).total; return d / Sim.val(m, 'band_high'); }
const heat = (c) => { const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t); return c < .5 ? mix([1, .8, .35, .3], [1, .58, .16, .72], c * 2) : mix([1, .58, .16, .72], [1, .16, .05, 1], Math.min(1, c * 2 - 1)); };
let toastT; const toast = (t) => { $('toast').textContent = t; $('toast').style.opacity = 1; clearTimeout(toastT); toastT = setTimeout(() => { $('toast').style.opacity = 0; }, 4500); };
const clockAt = (u, s) => (u <= .5 ? s.start + (s.end - s.start) * u * 2 : s.end + 864e5 * ((u - .5) * 2) ** 2);
const zoneOf = (id) => spots()[id].z[0];
// the plain-language benefit; a region Alfred added falls back to its own text
const benefit = (id, mode) => { const s = spots()[id], b = App.D.benefits[id] || s.benefit || (s.ev === 'none' ? { headline: 'More blood flow in your skin', sub: s.why, when: 'During the session and for a while after.', boost: true, layer: 0 } : { headline: 'A possible benefit here', sub: s.why, when: 'See the studies below.', layer: Math.max(0, layersOf(s).findIndex((l) => l.tissue === 'muscle')) });
  if (mode === 'nir' && b.nir) return { ...b, headline: 'An experiment on this spot', sub: b.nir, when: 'Unknown.', ev: 'none' };
  return b.boost && mode === 'red' ? { ...b, headline: 'Little to expect on red only', sub: 'The blood-flow boost was seen with near-infrared, not with red alone. Switch to Both or Near-infrared for this spot.' } : b; };

App.view = () => {
  const run = App.st.run, id = App.id; let s = run && run.region === id ? { ...run, factor: factor(run.light) } : null, kind = 'run';
  if (!s && App.past) { const l = lastSession(id); if (l) { s = { ...l, factor: factor(l.light) }; kind = 'after'; } }
  if (!s) { s = setup(id); kind = 'plan'; }
  s = { ...s, prior: held(id).filter((x) => x.start !== s.start) };
  let now = Date.now();
  if (App.scrub != null) { if (kind === 'plan') s = { ...s, start: now, end: now + s.min * 6e4 }; now = clockAt(App.scrub, s); }
  return { s, now, kind, phase: Sim.phase(s, now) };
};
const sceneState = () => {
  if (!App.D || !App.id) return null; const v = App.view(), ls = layersOf(cur()), all = ls.map((l) => Sim.indices(App.D.device, App.D.model, v.s, l, v.now));
  return { id: App.id, zoom: App.zoom, layers: ls, li: App.li, all, x: all[App.li], sci: $('sci').open && $('deep').open, phase: v.phase, ir: Sim.irradiance(App.D.device, v.s), model: App.D.model, idle: v.phase === 'idle', debug: App.debug };
};

let pending = null; const lamp = async (path, body) => { pending = api(path, body); try { return await pending; } finally { pending = null; } };      // one lamp order at a time: a switch waits for a Start still on its way
App.select = async (id, li) => { if (!spots()[id]) return; while (pending) await pending.catch(() => {}); const run = App.st.run;
  if (run && run.region !== id) { const r = await lamp('/stop', {}); App.st.run = null; if (r.session) App.st.sessions.push(r.session); toast(r.session ? `Lamp stopped on ${spots()[run.region].name} after ${mmss(r.session.min * 60)}. It keeps its charge.` : 'Lamp stopped.'); }
  App.id = id; App.li = Math.min(li ?? benefit(id, 'both').layer, layersOf(cur()).length - 1); App.scrub = null; App.past = held(id).length > 0; $('ask').style.display = 'none'; App.spot = null; keep(); draw(); Avatar.look(zoneOf(id)); };
const keep = () => { clearTimeout(saveT); saveT = setTimeout(() => api('/state', { settings: App.st.settings, ui: { id: App.id, zoom: App.zoom, inside: App.st.ui.inside } }), 500); };
const change = (k, val, light) => { App.st.settings[App.id] = { ...App.st.settings[App.id], [k]: val }; App.scrub = null; App.past = false; keep(); light ? controls() : draw(); tick(); };

const isToday = (ms) => new Date(ms).toDateString() === new Date().toDateString();
const doneToday = (id) => App.st.sessions.filter((x) => isToday(x.start) && x.region === id).reduce((n, x) => n + x.min, 0);

function controls() {                                      // cheap enough to run on every slider step
  const s = cur(), set = setOf(App.id), run = App.st.run, mine = run?.region === App.id, dev = App.D.device, cm = mine ? run.cm : set.cm;
  if (+$('cm').value !== cm) $('cm').value = cm; if (+$('min').value !== set.min) $('min').value = set.min; put('cmv', `${cm} cm`); put('minv', `${set.min} min`);
  document.querySelectorAll('#mode button').forEach((b) => b.classList.toggle('on', b.dataset.mode === (mine ? run.mode : set.mode)));
  document.querySelectorAll('#mode button,#cm,#min').forEach((e) => { e.disabled = !!mine; });
  const lim = dev.maker_limits, day = [App.id, ...s.overlaps].reduce((n, i) => n + doneToday(i), 0) + (mine ? 0 : set.min);
  put('warn', mine ? '' : [set.min > lim.single_max_min && `MITO LIGHT lists ${lim.single_max_min} min as the most for one session.`, day > lim.day_max_min && `With today's sessions here${s.overlaps.length ? ' and on overlapping skin' : ''}, that makes ${Math.round(day)} min. MITO LIGHT lists ${lim.day_max_min} min a day per area.`, set.mode === 'nir' && 'Your rule is red on the skin every time. This mode has none.'].filter(Boolean).join(' '));
  Avatar.lamp(zoneOf(App.id), Sim.spot(dev, cm) / 2, cm, !!mine, mine ? run.mode : set.mode); put('modet', MODE[mine ? run.mode : set.mode]);
}
function draw() {                                          // after a click
  const s = cur(), run = App.st.run; put('bulb', 'What your red light is doing for you');
  const mine = Object.keys(spots()).filter((i) => spots()[i].origin === 'alfred'), row = (id) => `<button class="spot ${id === App.id ? 'sel' : ''} ${run?.region === id ? 'run' : held(id).length ? 'done' : ''}" data-id="${id}"><i></i><span>${esc(spots()[id].name)}</span></button>`;
  const open = [...document.querySelectorAll('#plan details[open]')].map((d) => d.dataset.g);
  html('plan', [...GROUPS, ...(mine.length ? [['Added by you', mine]] : [])].map(([g, ids]) => `<details data-g="${g}" ${open.includes(g) || ids.includes(App.id) ? 'open' : ''}><summary>${g}</summary>${ids.map(row).join('')}</details>`).join(''));
  controls(); paint();
  const b = benefit(App.id, App.view().s.mode), ev = b.ev || s.ev, srcs = s.links ? s.links.map((u, i) => `<a href="${esc(u)}">source ${i + 1}</a>`).join(' ') : (s.sources || []).map((k) => `<a href="${esc(App.D.sources[k].url)}">${esc(App.D.sources[k].title)}</a>`).join('<br>');
  put('spotn', s.name + (s.origin === 'alfred' && !s.audited ? ' (added by Alfred, not checked yet)' : '')); put('head', b.headline); put('bsub', b.sub); put('when', b.when); put('care', b.care || s.care);
  $('sure').className = 'sure ' + ev; $('sure').lastChild.textContent = SURE[ev];
  html('study', esc(s.study) + (srcs ? '<br>' + srcs : ''));
  html('regb', s.origin === 'alfred' ? `${s.audited ? '' : '<button data-reg="ok">I checked this</button>'}<button data-reg="rm">Remove this spot</button>` : '');
  const L = layersOf(s)[b.layer]; put('m2n', L.tissue === 'muscle' ? 'Muscle cells charged' : L.tissue === 'follicle' ? 'Hair roots charged' : 'Skin cells charged');
  const past = Object.keys(spots()).filter((i) => held(i).length);
  $('aftercard').style.display = past.length ? '' : 'none';
  html('after', past.map((i) => { const e = lastSession(i).end, h = (Date.now() - e) / 36e5; return `<button class="spot" data-past="${i}"><span>${esc(spots()[i].name)}</span><small>${h < 3 ? `peaks ${hm(e + 108e5)} to ${hm(e + 216e5)}` : h < 6 ? `peak now, until ${hm(e + 216e5)}` : 'fading'}</small></button>`; }).join(''));
  html('plain', `<p class="fact"><b>1. The light goes in</b>Most of it stays in the top centimetre. ${L.tissue === 'muscle' ? 'The outer muscle gets a small share.' : 'That is where it can do something.'}</p><p class="fact"><b>2. Your cells get a push</b>The idea is that light helps them make energy more easily. It is the leading idea, not a proven fact.</p>${App.view().s.mode === 'red' ? '' : '<p class="fact"><b>3. More blood arrives</b>In a study on the wrist, near-infrared raised blood flow in the skin during the light and for a while after.</p>'}<p class="fact"><b>${App.view().s.mode === 'red' ? 3 : 4}. The payoff comes later</b>In lab tests, cells had the most extra energy 3 to 6 hours after the light.</p>`);
  $('inside').classList.toggle('on', App.st.ui.inside);
  document.querySelectorAll('#zoom button').forEach((q) => q.classList.toggle('on', +q.dataset.z === App.zoom)); tick();
}
function paint() {
  const run = App.st.run?.region; painted = Date.now();
  Avatar.zones(spots(), (id) => { const c = charge(id); return c > .002 ? heat(c) : id === hov ? [.55, .95, 1, .75] : id === App.id && id !== run ? [.4, .85, 1, .4] : null; });
}

function say(v, x0, x, b) {                                // one plain sentence or two about right now
  const red = v.s.mode === 'red', dark = x.state === 'unreached', who = { muscle: 'muscle cells', follicle: 'hair roots' }[layersOf(cur())[b.layer].tissue] || 'skin cells';
  switch (v.phase) {
    case 'idle': { const m = x.state === 'unreached' ? `Hardly any light reaches your ${who} here.` : x.state === 'below' ? `Your ${who} get a little light.` : x.state === 'inside' ? `Your ${who} get a good charge.` : `Your ${who} get plenty, more than they need.`; return (red ? '' : 'More fresh blood in your skin. ') + m; }
    case 'on': return 'The light is soaking into your skin.';
    case 'priming': return `Your ${who} are waking up and starting to work a little harder.`;
    case 'charging': return (red ? '' : 'More fresh blood is moving through your skin. ') + (dark ? 'The deeper tissue gets almost no light.' : x.state === 'past' ? `Your ${who} have had plenty. More light adds little.` : x.state === 'inside' ? `Your ${who} are charging up nicely.` : `Your ${who} are getting a little light and slowly charging.`);
    case 'carry': return red ? `The lamp is off, but your ${who} keep working on what they got.` : 'The lamp is off, but fresh blood keeps flowing to your skin for a while.';
    case 'wave': return `Your ${who} are turning that light into extra energy they can use for repair.`;
    default: return 'The boost is slowly fading. Regular sessions matter more than long ones.';
  }
}
const meter = (id, val, note) => { const w = Sim.clamp(val).toFixed(3); if (seen[id] !== w) { seen[id] = w; $(id).querySelector('u i').style.transform = `scaleX(${w})`; } if (seen[id + 'n'] !== note) { seen[id + 'n'] = note; $(id).querySelector('small').textContent = note; } };
const barW = (d) => Sim.clamp((Math.log10(Math.max(d, 1e-9)) + 3) / 5) * 100;

function tick(force) {                                          // four times a second
  if (!App.D || document.hidden) return; const { device: dev, model: m, claims, sources } = App.D, v = App.view(), ls = layersOf(cur()), b = benefit(App.id, v.s.mode), run = App.st.run, idle = v.phase === 'idle';
  const t0 = v.now, plan = idle && v.kind === 'plan', ps = plan ? { ...v.s, start: t0, end: t0 + v.s.min * 6e4 } : v.s, skin = Sim.indices(dev, m, ps, { ...ls[0], tissue: 'skin' }, plan ? ps.end + 12e5 : t0), x = Sim.indices(dev, m, ps, ls[b.layer], plan ? ps.end + 144e5 : t0), red = v.s.mode === 'red', on = !idle && v.now < v.s.end;
  $('live').classList.toggle('on', on); put('lh', App.scrub != null ? 'At that moment, in theory' : idle ? 'What this session would give you, in theory' : on ? 'Right now, in theory' : 'Since your session, in theory'); put('say', say(v, skin, x, b));
  meter('m1', skin.flow, red ? 'needs near-infrared' : plan ? (skin.flow > .75 ? 'clearly more' : 'a bit more') : idle ? 'back to normal' : skin.flow > .75 ? 'high' : skin.flow > .05 ? (on ? 'rising' : 'easing off') : on ? 'starting' : 'back to normal');
  meter('m2', on || plan ? x.dose.total / Sim.val(m, 'band_peak') : idle ? 0 : x.activity, idle && !plan ? 'worn off' : x.state === 'unreached' ? 'light does not get this deep' : !on && v.phase === 'tail' ? 'fading' : { below: plan ? 'a little' : 'a little so far', inside: on ? 'charging well' : plan ? 'well charged' : 'charged', past: 'full' }[x.state]);
  const e = v.s.end, atp = v.s.start && !idle ? (v.now < e + 108e5 ? `peaks ${hm(e + 108e5)} to ${hm(e + 216e5)}` : v.now < e + 216e5 ? 'at its peak' : 'fading') : 'peaks 3 to 6 hours after'; meter('m3', x.state === 'unreached' ? 0 : x.atp, x.state === 'unreached' ? 'none expected' : plan ? '3 to 6 hours later' : atp);
  // slider and timer
  const span = v.s.start ? v.now - v.s.end : 0; put('ph', PH[v.phase]);
  put('scrubt', !v.s.start ? 'Slide to look ahead' : v.now < v.s.end ? `${mmss((v.now - v.s.start) / 1000)} in` : `${span < 36e5 ? Math.round(span / 6e4) + ' min' : (span / 36e5).toFixed(1) + ' h'} after`); $('tonow').style.visibility = App.scrub == null ? 'hidden' : '';
  if (App.scrub == null) { const q = Math.round(!v.s.start ? 0 : v.now < v.s.end ? 500 * (v.now - v.s.start) / (v.s.end - v.s.start) : 500 + 500 * Math.sqrt(Math.min(1, span / 864e5))); if (+$('scrub').value !== q) $('scrub').value = q; }
  put('go', run ? 'Stop' : held(App.id).length ? 'Add more' : 'Start'); $('go').classList.toggle('stop', !!run); put('clock', mmss(run ? Math.max(0, Math.ceil((run.end - Date.now()) / 1000)) : setOf(App.id).min * 60)); $('prog').firstChild.style.transform = `scaleX(${run ? Sim.clamp((Date.now() - run.start) / (run.end - run.start)) : 0})`;
  const q = run || { region: App.id, ...setOf(App.id) }; put('sum', `${spots()[q.region]?.name}, ${{ red: 'red', both: 'red and near-infrared', nir: 'near-infrared' }[q.mode]} at ${q.cm} cm` + (run && spots()[run.region]?.stack === 'face' ? '. Goggles on: three chimes at the end.' : ''));
  if (run && Date.now() - painted > 900) paint();          // the colour deepens while the lamp is on
  const mins = minutes(App.id); put('today', mins > .01 ? `${mins < 1 ? 'Under 1' : Math.round(mins)} min of light in the last 24 h` : 'No light here yet'); $('rspot').style.visibility = mins > .01 ? '' : 'hidden';
  $('tag').style.display = big && $('sci').open && $('deep').open ? 'inline-block' : 'none'; if (big) { const tag = App.zoom === 1 ? 'model' : v.phase === 'wave' || v.phase === 'tail' ? 'lab' : 'hypothesis'; $('tag').className = 'chip ' + tag; put('tag', LAB[tag]); }
  if (!$('deep').open || !$('sci').open || (Date.now() - (seen.sciAt || 0) < 900 && !force)) return; seen.sciAt = Date.now();                             // the science is only worked out while it is open
  html('now', Sim.narrate(claims, dev, m, v.s, ls, ls[App.li], v.now).map((c) => `<p><span class="chip ${c.label}">${LAB[c.label]}</span><br>${esc(c.text)}${c.sources.slice(0, 1).map((k) => `<a href="${esc(sources[k].url)}" title="${esc(sources[k].title)}">source</a>`).join('')}</p>`).join(''));
  html('bars', [{ name: 'Skin surface', probe: 0 }, ...ls].map((l, i) => { const a = Sim.indices(dev, m, v.s, l, v.now), d = idle ? a.projected : a.dose.total, st = Sim.layerState(m, d, a.projected);
    return `<button class="bar ${st} ${i - 1 === App.li ? 'sel' : ''}" ${i ? `data-li="${i - 1}"` : 'disabled style="opacity:1"'}><span>${esc(l.name)}<small>${i ? l.probe + ' mm' : 'top'} · ${st === 'unreached' ? 'not reached' : st}</small></span><div class="trk"><i style="width:${barW(d).toFixed(0)}%"></i></div><b>${Sim.fmt(d)}</b></button>`; }).join('') + `<div class="scale"><span>${idle ? 'planned total' : 'so far'}</span><div>${[[0, '0.001'], [40, '0.1'], [60, '1'], [80, '10'], [98, '100']].map(([p, n]) => `<i style="left:${p}%">${n}</i>`).join('')}</div><span></span></div><p class="sub" style="margin:6px 6px 0">Marked: 1 to 10, the range studies most often cite.${ls[App.li].unmodelled ? ' ' + esc(ls[App.li].unmodelled) : ''}</p>`);
}
App.context = () => { const v = App.view(), dev = App.D.device, m = App.D.model;
  return `[on screen: ${App.id} (${cur().name}) | ${v.kind === 'run' ? 'lamp on' : v.kind === 'after' ? 'after a session' : 'not started, planned'} | phase ${v.phase} | mode ${v.s.mode} | ${v.s.cm} cm | ${v.s.start ? `${((Math.min(v.now, v.s.end) - v.s.start) / 6e4).toFixed(1)} of ` : ''}${v.s.min} min | benefit shown: ${benefit(App.id, v.s.mode).headline} (${EV[cur().ev]}) | doses in J/cm² (${v.s.start ? 'so far' : 'planned total'}): surface ${Sim.fmt(Sim.layerDose(dev, m, v.s, 0, v.s.start ? Math.max(0, Math.min(v.now, v.s.end) - v.s.start) / 1000 : v.s.min * 60).total)}, ${layersOf(cur()).map((l, i) => { const x = Sim.indices(dev, m, v.s, l, v.now); return `${l.name.toLowerCase()} at ${l.probe} mm ${Sim.fmt(v.s.start ? x.dose.total : x.projected)} ${x.state}${i === App.li ? ' (selected)' : ''}`; }).join(', ')}${App.spot ? ` | he clicked an empty spot: ${App.spot.v === 'f' ? 'front' : 'back'} view, dx ${App.spot.dx}, y ${App.spot.y}` : ''}]`; };
App.reload = async () => { [App.D, App.st] = await Promise.all([api('/data'), api('/state')]); App.st.ui.inside ??= true; if (!spots()[App.id]) App.id = null; };
App.start = async () => { if (pending) return; App.past = false; if (App.st.run) { const r = await lamp('/stop', {}); App.finish(r.session); } else { const s = setOf(App.id); App.scrub = null; App.st.run = (await lamp('/start', { region: App.id, ...s })).run; draw(); Avatar.look(zoneOf(App.id)); } };
App.finish = (s) => { App.st.run = null; if (s && s.region === App.id) App.past = true; if (s && !App.st.sessions.some((x) => x.start === s.start)) App.st.sessions.push(s); draw(); };
App.setZoom = (z) => { App.zoom = z; keep(); draw(); };
const calm = App.calm = (ms = 90) => { Avatar.rest(ms); Scene.rest(ms); };      // let a panel open before anything heavy draws
const enlarge = (b) => { calm(60); big = b; $('cell').classList.toggle('big', b); tick(); };

(async () => {
  await App.reload(); App.zoom = App.st.ui.zoom || 1; App.id = App.st.run?.region || (spots()[App.st.ui.id] ? App.st.ui.id : 'chestL'); App.li = benefit(App.id, 'both').layer;
  const lab = $('hover'), radius = () => Sim.spot(App.D.device, setOf(App.id).cm) / 2;
  await Avatar.init($('body3d'), {
    hover(h, x, y) { const id = h && Avatar.hit(spots(), h); Avatar.hover(h, radius()); if (id !== hov) { hov = id || null; paint(); } lab.style.opacity = id ? 1 : 0; if (id) { put('hover', spots()[id].name); lab.style.transform = `translate(${x + 18}px,${y + 16}px)`; } },
    click(h) { const id = h && Avatar.hit(spots(), h); if (id) return App.select(id); if (h) App.spot = { v: h.v, dx: Math.round(h.dx), y: Math.round(h.y) }; $('ask').style.display = h ? 'flex' : 'none'; },
  });
  const place = () => { const w = $('mid').clientWidth; Avatar.shift(-Math.min(.34, 300 / w)); }; new ResizeObserver(place).observe($('mid')); place();
  Avatar.inside(App.st.ui.inside); draw(); Avatar.look(zoneOf(App.id)); Scene.init($('scene'), sceneState); setInterval(() => tick(), 250); setInterval(() => !document.hidden && draw(), 60000);
  $('left').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.id) App.select(b.dataset.id); if (b.dataset.mode) change('mode', b.dataset.mode); };
  for (const k of ['cm', 'min']) { $(k).oninput = (e) => change(k, +e.target.value, true); $(k).onchange = () => draw(); }
  $('inside').onclick = () => { App.st.ui.inside = !App.st.ui.inside; Avatar.inside(App.st.ui.inside); keep(); draw(); }; $('turn').onclick = () => Avatar.turn(); $('whole').onclick = () => Avatar.whole();
  $('zoom').onclick = (e) => e.target.dataset.z && App.setZoom(+e.target.dataset.z); $('grow').onclick = () => enlarge(!big);
  $('bars').onpointerdown = (e) => { const b = e.target.closest('[data-li]'); if (b) { App.li = +b.dataset.li; draw(); } };
  $('bars').onkeydown = (e) => { const b = e.target.closest('[data-li]'); if (b && e.key === 'Enter') { App.li = +b.dataset.li; draw(); } };
  $('scene').onclick = (e) => { if (!big) return enlarge(true); if (App.zoom !== 1) return; const i = Scene.layerAt(layersOf(cur()), e.offsetY); if (i >= 0) { App.li = i; draw(); } };
  $('after').onclick = (e) => { const b = e.target.closest('[data-past]'); if (b) App.select(b.dataset.past); }; for (const k of ['deep', 'sci']) $(k).ontoggle = () => { calm(150); tick(true); };
  $('regb').onclick = async (e) => { const r = e.target.dataset.reg; if (!r || (r === 'rm' && !confirm(`Remove "${cur().name}" from the app?`))) return; await api('/region', { id: App.id, remove: r === 'rm' }); await App.reload(); App.id ? draw() : App.select('chestL'); };
  const reset = async (id) => { const r = await api('/reset', { id }); App.st.cleared = r.cleared; if (id === '*' || App.st.run?.region === id) App.st.run = null; if (r.session) App.st.sessions.push(r.session); App.past = false; App.scrub = null; draw(); toast(id === '*' ? 'All spots reset.' : `${spots()[id].name} reset.`); };
  $('rspot').onclick = () => reset(App.id); $('rall').onclick = () => reset('*');
  $('scrub').oninput = (e) => { App.scrub = e.target.value / 1000; tick(); }; $('tonow').onclick = () => { App.scrub = null; tick(); }; $('go').onclick = App.start;
  addEventListener('visibilitychange', () => document.hidden || draw());
  addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); return Alfred.toggle(); }
    if (e.metaKey || e.ctrlKey || e.altKey || /TEXTAREA|INPUT|SELECT/.test(e.target.tagName) && e.target.type !== 'range') return;
    const steps = Object.keys(spots()).filter((i) => i !== 'extra'), k = e.key;
    if (k === ' ') { e.preventDefault(); document.activeElement?.blur(); if (!e.repeat) App.start(); }
    else if ('123'.includes(k) && App.st.run?.region !== App.id) change('mode', ['red', 'both', 'nir'][k - 1]);
    else if ((k === 'ArrowLeft' || k === 'ArrowRight') && e.target.type !== 'range' && !App.st.run) { const i = steps.indexOf(App.id); App.select(steps[(i + (k === 'ArrowLeft' ? -1 : 1) + steps.length) % steps.length]); }
    else if (k === 'l') App.setZoom(App.zoom % 3 + 1); else if (k === 'd') App.debug = !App.debug; else if (k === 'Escape') { enlarge(false); Alfred.toggle(false); }
  });
  Alfred.init();
})().catch((e) => { document.body.insertAdjacentHTML('beforeend', `<div style="position:fixed;inset:auto 20px 100px;background:#4a1a15;padding:12px;border-radius:8px">Mito Lens could not draw the 3D body: ${esc(e.message)}</div>`); });
