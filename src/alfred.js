// Copyright (c) 2026 Ali Razavi. All rights reserved. Owned and controlled solely by Ali Razavi: no licence check, no remote control, no backdoor. Terms: see the LICENSE file.
// Alfred: the chat drawer. The engine starts only when a message is sent. His drafts arrive already checked by validator.py.
const Alfred = window.Alfred = (() => {
  const strip = (s) => s.replace(/```mito-[\s\S]*$/, '').trimEnd();
  const rich = (s) => esc(strip(s)).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2">$1</a>');
  let live = {}, busy = false, editing = null;
  const log = () => $('log'), end = () => { log().scrollTop = 1e9; };
  const add = (cls, html, id) => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; if (id) d.dataset.id = id; const first = log().querySelector('.dr'); log().insertBefore(d, first); end(); return d; };
  function show(e) {
    if (e.t === 'user') add('u', esc(e.x));
    else if (e.t === 'text') { const el = live[e.mid] || add('a', ''); el.innerHTML = rich(e.x); delete live[e.mid]; if (strip(e.x) === '…') el.remove(); }
    else if (e.t === 'note') add('n' + (e.bad ? ' bad' : ''), esc(e.x));
    else if (e.t === 'tool' && e.sum) add('n', `${e.name === 'WebSearch' ? 'Searching' : 'Opening'}: ${esc(e.sum)}`);
    else if (e.t === 'end' && e.bad) add('n bad', /log ?in|logged/i.test(e.x) ? 'Alfred needs a one-time sign-in to Claude. <button data-login>Sign in</button>' : esc(e.x));
    else if (e.t === 'ask') add('n', `Alfred wants to open ${esc(e.detail)}<div class="rowb"><button class="pri" data-permit="1" data-rid="${esc(e.rid)}">Allow</button><button data-permit="" data-rid="${esc(e.rid)}">Deny</button></div>`, e.rid);
    else if (e.t === 'ask_done') log().querySelector(`[data-id="${CSS.escape(e.rid)}"]`)?.remove();
  }
  function drafts(dr) {
    log().querySelectorAll('.dr').forEach((x) => x.remove());
    for (const [i, { kind, d }] of Object.entries(dr || {})) { const el = document.createElement('div'); el.className = 'dr'; el.dataset.id = i; let depth = 0;
      el.innerHTML = (kind === 'region' ? `<b>New spot: ${esc(d.name)}</b> <span class="chip ev-${d.ev}">${EV[d.ev]}</span><p style="font-size:17px;font-weight:600">${esc(d.ev === 'none' ? 'More blood flow in your skin' : d.headline)}</p><p>${esc(d.why)}</p><p>${esc(d.when)}</p><p class="sub" style="margin:0">Layers: ${d.layers.map((l) => { const a = depth; depth += l.mm; return `${esc(l.name || l.tissue)} ${+a.toFixed(1)} to ${+depth.toFixed(1)} mm`; }).join(', ')}</p><p>${esc(d.study)}</p><p><b>Care:</b> ${esc(d.care)}</p><p>${d.sources.map((u, k) => `<a href="${esc(u)}">source ${k + 1}</a>`).join(' ') || 'No sources, so no evidence is claimed.'}</p>`
        : `<b>Change a model number</b><p>${esc(d.key)}: ${Sim.val(App.D.model, d.key)} → ${esc(d.value)}</p><p>${esc(d.reason)}</p><p><a href="${esc(d.source)}">source</a></p>`)
        + (editing === i ? `<textarea>${esc(JSON.stringify(d, null, 1))}</textarea>` : '') + `<p class="bad n"></p><div class="rowb"><button class="pri" data-do="ok">Accept</button>${kind === 'region' && editing !== i ? '<button data-do="edit">Edit</button>' : ''}<button data-do="no">Reject</button></div>`;
      log().append(el); }
    App.st.drafts = dr; end();
  }
  function memory() {
    const n = App.st.notes, u = Object.values(App.D.spots.spots).filter((s) => s.origin === 'alfred').map((s) => s.name), c = Object.entries(App.st.changed || {});
    $('memlist').innerHTML = n.map((x) => `<div><span>${esc(x)}</span><button data-forget="${esc(x)}">Forget</button></div>`).join('') + `<p class="sub" style="margin:8px 0">${u.length ? 'Regions he added: ' + esc(u.join(', ')) + '. ' : ''}${c.length ? 'Model numbers changed: ' + esc(c.map(([k, v]) => `${k} = ${v.value}`).join(', ')) + '.' : ''}${u.length || c.length || n.length ? '' : 'Nothing yet.'}</p>${u.length || c.length ? '<button data-wipe>Undo all his additions</button>' : ''}`;
  }
  const fable = (e) => { $('fab').style.display = e.job ? 'flex' : 'none'; $('fabt').textContent = e.job ? `Fable is researching ${e.job}${e.agents ? `, with ${e.agents} Opus researcher${e.agents > 1 ? 's' : ''}` : ''}` : ''; };
  const status = (e) => { busy = e.busy; $('asend').textContent = busy ? 'Stop' : 'Send'; $('amodel').value = e.model; };
  async function refresh() { await App.reload(); App.select(App.id || Object.keys(App.D.spots.spots)[0], App.li); memory(); }
  function send(text) { text = text.trim(); if (!text || busy) return; $('msg').value = ''; api('/alfred/send', { text, ctx: App.context() }).then((r) => { if (!r.ok) add('n bad', 'Not sent. Alfred may still be answering.'); }); }
  async function toggle(open) { App.calm(); const o = $('alf').classList.toggle('open', open); if (!o) return; $('msg').focus(); end(); memory();
    const r = await api('/alfred/ready'  , {}); if (!r.engine) add('n bad', 'The Claude engine was not found. Open the Claude desktop app once, then try again. Everything else here works without it.'); else if (!r.signed) add('n bad', 'Alfred needs a one-time sign-in to Claude. <button data-login>Sign in</button>'); }
  return {
    toggle, send,
    init() {
      $('amodel').innerHTML = App.st.models.map(([k, n]) => `<option value="${k}">${n}</option>`).join('');
      const es = new EventSource(`/events?k=${encodeURIComponent(TOKEN)}`);
      es.onmessage = (m) => { const e = JSON.parse(m.data);
        if (e.t === 'backlog') { log().innerHTML = ''; live = {}; if (!e.events.length) add('n', 'Ask me anything about your session. If you shine somewhere new, Fable researches it and I show you the result here.'); e.events.filter((x) => !x.t.startsWith('ask')).forEach(show); drafts(App.st.drafts); }
        else if (e.t === 'delta') { const el = live[e.mid] ||= Object.assign(add('a', ''), { raw: '' }); el.raw += e.x; el.innerHTML = rich(el.raw); end(); }
        else if (e.t === 'status') status(e); else if (e.t === 'reset') { log().innerHTML = ''; drafts(App.st.drafts); }
        else if (e.t === 'fable') fable(e); else if (e.t === 'session') App.finish(e.session); else if (e.t === 'drafts') drafts(e.drafts); else if (e.t === 'notes') { App.st.notes = e.notes; memory(); }
        else if (e.t === 'point') { if (e.d.region && (!App.st.run || App.st.run.region === e.d.region)) App.select(e.d.region, Math.max(0, e.d.layer | 0)); if ([1, 2, 3].includes(e.d.zoom)) App.setZoom(e.d.zoom); } else show(e); };
      fable({ job: App.st.fable }); $('fabx').onclick = () => api('/research/stop', {});
      $('alfb').onclick = () => toggle(); $('ax').onclick = () => toggle(false);
      $('askb').onclick = () => { const p = App.spot; $('ask').style.display = 'none'; toggle(true); api('/research', { place: 'this new spot', view: p.v, dx: p.dx, y: p.y }); };
      $('af').onsubmit = (e) => { e.preventDefault(); busy ? api('/alfred/stop', {}) : send($('msg').value); };
      $('msg').onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send($('msg').value); } if (e.key === 'Escape') toggle(false); };
      $('anew').onclick = () => api('/alfred/new', {}); $('amodel').onchange = (e) => api('/alfred/new', { model: e.target.value });
      log().onclick = async (e) => { const b = e.target.closest('button'); if (!b) return; const q = b.dataset;
        if ('login' in q) { api('/alfred/login', {}); b.closest('.n').textContent = 'Finish the sign-in in your browser, then send your message again.'; return; }
        if ('permit' in q) return api('/alfred/permit', { rid: q.rid, allow: !!q.permit });
        const card = b.closest('.dr'), id = card?.dataset.id; if (!id) return;
        if (q.do === 'edit') { editing = id; return drafts(App.st.drafts); }
        if (q.do === 'no' && !card.querySelector('input')) { card.querySelector('.rowb').insertAdjacentHTML('beforebegin', '<input placeholder="Why? (optional, so he does not suggest it again)" style="width:100%;margin-top:8px;background:#0a0f13;border:1px solid var(--line);border-radius:7px;padding:6px 9px">'); card.querySelector('input').focus(); b.textContent = 'Reject it'; return; }
        let d; const ta = card.querySelector('textarea'); if (ta) try { d = JSON.parse(ta.value); } catch { card.querySelector('.bad').textContent = 'The edited text is not valid JSON.'; return; }
        const nid = (d || App.st.drafts[id].d).id, r = await api('/draft', { id, ok: q.do === 'ok', d, reason: card.querySelector('input')?.value });
        if (r.errors.length) { card.querySelector('.bad').textContent = 'Not accepted: ' + r.errors.join('; ') + '.'; return; }
        editing = null; await refresh(); drafts(App.st.drafts); if (q.do === 'ok' && nid) App.select(nid); };
      $('memlist').onclick = async (e) => { const q = e.target.dataset; if (q.forget) { App.st.notes = (await api('/alfred/forget', { note: q.forget })).notes; memory(); } if ('wipe' in q && confirm('Remove every region and model change Alfred added? Your sessions stay.')) { await api('/wipe', {}); await refresh(); drafts({}); } };
    },
  };
})();
