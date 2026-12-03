/* The Creative Studio, Partner view (option 3 of the four UI options, chosen by the owner on 3 December 2026).
 *
 * One conversation and one tile. The person says what happened; the Studio reads it, proposes the plan, the directions and the
 * words, and the tile stays in view while the person asks for changes and approves. It is a front on the Express build: the same
 * seven worker steps, the same jobs, the same rules. Nothing here talks to the worker on its own account - every action is one the
 * Studio already has (handed in as `S` by StudioApp in docs/studio.js), so a paid call still asks first and states its cost, a
 * person still approves, the campaign walls and the checks are the worker's, and a change of plan still asks what to do with the
 * work built on it. "Edit by hand" and "Classic Studio" open the same project in the classic workspace; nothing is lost either way.
 *
 * Registers window.STPartner = { Start, Work }. Loads after studio.js and studio-guided.js (it reads window.STKit and
 * window.STFlow). Styles: docs/studio-partner.css, on the Studio's own tokens (--sk-*), so the light and dark themes both hold.
 */
(function () {
  'use strict';
  const K = window.STKit; if (!K || !window.React) return;
  const { html, call, Composition, useComposition, Chip, Icon, current, standing, chanLabel, vnum, vtotal, canWrite, explain, needsImagery } = K;
  const { useState, useEffect, useRef, useMemo } = React;
  const R = window.STRender; const P = window.STProgress;
  const F = () => window.STFlow || {};

  const live = j => !!j && (j.state === 'queued' || j.state === 'running');
  const lastJob = (p, stage, asset) => ((p && p.jobs) || []).filter(j => j.stage === stage && (!asset || j.asset === asset)).sort((x, y) => (y.created || 0) - (x.created || 0))[0] || null;
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const firstLine = t => String(t || '').split('\n').map(x => x.replace(/^#+\s*/, '').trim()).filter(Boolean)[0] || '';
  const visual = a => { const v = current(a); return !!v && v.mode !== 'copy'; };
  const CHANNEL_ORDER = ['instagram', 'facebook', 'linkedin', 'x'];
  /* the dialogue about one piece: what a person asked for and what the Studio answered (the same kinds the Creative Partner shows) */
  const DIALOGUE = { note: 1, revise: 1, alternatives: 1, proposal: 1, decided: 1, question: 1, adapted: 1, applied: 1, inspection_applied: 1 };
  const about = (e, a) => !!a && (e.asset === a.id || (e.assets || []).indexOf(a.id) >= 0 || (e.changed || []).indexOf(a.id) >= 0);

  /* where one piece stands, in one sentence the person can act on */
  function pieceState(a, p) {
    const v = current(a) || {};
    if (standing(a, 'copy') && (v.mode === 'copy' || standing(a, 'design'))) return { kind: 'ok', word: 'Approved', text: 'Approved' + ((a.approvals && a.approvals.design && a.approvals.design.by) ? ' by ' + a.approvals.design.by : '') + '. It goes in the package.' };
    if (((p && p.jobs) || []).some(j => j.asset === a.id && j.stage === 'render' && live(j))) return { kind: 'busy', word: 'Painting', text: 'The imagery is being generated. You can keep working.' };
    if (v.mode === 'copy') return { kind: 'ready', word: 'Ready to approve', text: 'Copy only: the words are ready for you to approve.' };
    if (v.mode === 'finished') { const b = (a.readiness || {}).baked || {}; return b.verified ? { kind: 'ready', word: 'Ready to approve', text: 'The painted words and mark were read back. It is ready for you to approve.' } : { kind: 'warn', word: 'Needs a read-back', text: 'A full AI creative: its painted words and mark are checked by a review before it can be approved.' }; }
    if (needsImagery && needsImagery(a)) return { kind: 'warn', word: 'No imagery yet', text: 'The words are laid out; the photograph has not been generated yet.' };
    const t = (a.readiness || {}).technical;
    if (t === 'passed') return { kind: 'ready', word: 'Ready to approve', text: 'It passed its checks. It is ready for you to approve.' };
    if (t === 'failed') { const n = ((a.readiness || {}).blocking || []).length; return { kind: 'warn', word: n ? plural(n, 'thing') + ' to fix' : 'To fix', text: 'The measurement found ' + (n ? plural(n, 'problem') : 'a problem') + ' on the tile. Fix layout tries a free repair first.' }; }
    return { kind: 'busy', word: 'Measuring', text: 'Measuring the tile at its real size.' };
  }

  /* a job in words: what it is doing, a share only where one is counted or estimated (and said so), and the way out of a failure */
  function JobLine({ j, now, durations, label, onRetry, onCancel }) {
    if (!j) return null;
    const x = P ? P.job(j, now, (durations || {})[j.stage]) : { phaseText: j.state, elapsed: 0 };
    if (j.state === 'failed') {
      const e = explain({ code: String(j.error || '').split(':')[0], message: j.error || '' }, label || 'The job did not finish');
      return html`<div class="stp-job bad" role="alert"><b>${e.title}</b> <span>${e.text}</span>${onRetry && canWrite() ? html`<button class="stp-btn small" onClick=${() => onRetry(j)}>Try again</button>` : null}</div>`;
    }
    if (!live(j)) return null;
    const pct = x.percent != null ? x.percent : x.est && x.est.percent != null ? x.est.percent : null;
    return html`<div class="stp-job" role="status" aria-live="polite">
      <div class="stp-job-h"><span class="stp-spin" aria-hidden="true"></span><b>${label || x.title}</b><span class="stp-job-t">${Math.round(x.elapsed || 0)} s${x.est && x.est.text && x.percent == null ? ' - ' + x.est.text : ''}</span>${onCancel && canWrite() ? html`<button class="stp-link" onClick=${() => onCancel(j.id)}>Cancel</button>` : null}</div>
      <div class="stp-job-p">${x.phaseText}</div>
      ${pct != null ? html`<div class=${'stp-bar' + (x.percent == null ? ' est' : '')} aria-hidden="true"><span style=${{ width: Math.max(4, Math.min(100, pct)) + '%' }}></span></div>` : null}
    </div>`;
  }
  const Me = ({ children }) => html`<div class="stp-say me">${children}</div>`;
  const It = ({ children, cls }) => html`<div class=${'stp-say it' + (cls ? ' ' + cls : '')}><span class="stp-av" aria-hidden="true"></span><div class="stp-say-b">${children}</div></div>`;

  /* ------------------------------------------------------------------ the start: what do we need to respond to? */
  function Start({ S }) {
    const ro = !canWrite(); const kit = S.kit || {}; const camps = (kit.campaigns || []).filter(c => c && c.active !== false);
    const [text, setText] = useState(''); const [items, setItems] = useState([]); const [link, setLink] = useState(null);
    const [chs, setChs] = useState(['instagram', 'facebook']); const [camp, setCamp] = useState(''); const [feed, setFeed] = useState(null);
    const fileRef = useRef(null);
    useEffect(() => { setFeed(null); setCamp(''); if (!S.clientId) return; let ok = true; call('/studio/intake/feed?ns=' + encodeURIComponent(S.clientId)).then(d => { if (ok) setFeed(d); }).catch(() => { if (ok) setFeed({}); }); return () => { ok = false; }; }, [S.clientId]);
    const add = it => setItems(xs => xs.some(x => x.type === it.type && (x.id || x.url || x.label) === (it.id || it.url || it.label)) ? xs : xs.concat([it]));
    const onFile = async e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return; if (f.size > 8 * 1024 * 1024) { K.toastMsg('That file is over 8 MB'); return; }
      if (/^text\/|\.(txt|md|html?)$/i.test(f.type + ' ' + f.name)) { const t = await f.text(); add({ type: 'upload', label: f.name, text: t.slice(0, 60000) }); return; }
      const b = new Uint8Array(await f.arrayBuffer()); let bin = ''; for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); add({ type: 'file', label: f.name, b64: btoa(bin), mime: f.type || 'application/octet-stream' }); };
    const url = /^\s*https?:\/\/\S+\s*$/.test(text) ? text.trim() : '';
    const enough = text.trim().length >= 20 || !!url || items.length > 0;
    const noClaude = !!(S.prov && S.prov.claude === false);
    const start = () => {
      if (!enough || S.busy) return;
      const its = url ? items.concat([{ type: 'url', url, label: url }]) : items;
      S.createGuided({ build: 'express', type: 'response', ns: S.clientId, campaignMode: camp === '__none' ? 'standalone' : camp ? 'existing' : 'detect', campaign: camp && camp !== '__none' ? camp : '', newCampaign: null, title: '', text: url ? '' : text, kind: 'brief', items: its, channels: CHANNEL_ORDER.filter(c => chs.indexOf(c) >= 0), deliverable: chs.length === 1 ? 'visual' : 'set', analyse: true, kit });
    };
    const projects = ((S.lib && S.lib.projects) || []).filter(x => !x.archived).slice(0, 6);
    const feedRows = feed ? [].concat((feed.alerts || []).slice(0, 2).map(x => ({ k: 'a' + x.id, t: x.label, s: 'Alert, ' + x.ratio + ' times the usual volume', it: { type: 'item', item: 'alert', id: x.id, label: 'Alert: ' + x.label } })),
      (feed.narratives || []).slice(0, 2).map(x => ({ k: 'n' + x.id, t: x.label, s: 'Narrative, ' + plural(x.rows || 0, 'row'), it: { type: 'item', item: 'narrative', id: x.id, label: 'Narrative: ' + x.label } })),
      (feed.news || []).slice(0, 2).map(x => ({ k: 's' + x.id, t: x.title, s: 'News' + (x.outlet ? ', ' + x.outlet : ''), it: { type: 'item', item: 'news', id: x.id, label: x.title } }))).slice(0, 3) : [];
    return html`<div class="stp-start">
      <div class="stp-start-in">
        <h1 class="stp-h1">What do we need to respond to?</h1>
        <p class="stp-lede">Tell the Studio what happened. It reads it against what it knows about ${S.client ? S.client.name : 'the client'}, then proposes a plan before anything is made.</p>
        ${ro ? html`<p class="stp-note" role="note">This key can look at projects; it cannot start one.</p>` : html`<section class="stp-compose" aria-label="Start a project">
          <label class="stp-sr" for="stp-what">What happened</label>
          <textarea id="stp-what" class="stp-ta" rows="4" value=${text} onInput=${e => setText(e.target.value)} onKeyDown=${e => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') start(); }} placeholder="Paste the brief or the article, or say it in a line. A link on its own is read for you."></textarea>
          ${items.length ? html`<ul class="stp-tray" aria-label="Added material">${items.map((it, i) => html`<li key=${i}><span>${it.label}</span><button class="stp-x" aria-label=${'Remove ' + it.label} onClick=${() => setItems(items.filter((_, j) => j !== i))}><${Icon} n="x" size=${12} /></button></li>`)}</ul>` : null}
          ${link != null ? html`<div class="stp-linkrow"><label class="stp-sr" for="stp-link">Link to read</label><input id="stp-link" class="stp-in" value=${link} placeholder="https://" onInput=${e => setLink(e.target.value)} onKeyDown=${e => { if (e.key === 'Enter' && /^https?:\/\//.test(link.trim())) { add({ type: 'url', url: link.trim(), label: link.trim() }); setLink(null); } if (e.key === 'Escape') setLink(null); }} /><button class="stp-btn small" disabled=${!/^https?:\/\//.test(link.trim())} onClick=${() => { add({ type: 'url', url: link.trim(), label: link.trim() }); setLink(null); }}>Add</button></div>` : null}
          <div class="stp-compose-f">
            <button class="stp-pill" onClick=${() => setLink(link == null ? '' : null)}>Add a link</button>
            <button class="stp-pill" onClick=${() => fileRef.current && fileRef.current.click()}>Upload a file</button>
            <input ref=${fileRef} type="file" hidden accept=".txt,.md,.html,.pdf,image/png,image/jpeg,image/webp" onChange=${onFile} />
            <span class="stp-chs" role="group" aria-label="Channels">${CHANNEL_ORDER.map(c => html`<button key=${c} class=${'stp-ch' + (chs.indexOf(c) >= 0 ? ' on' : '')} aria-pressed=${chs.indexOf(c) >= 0 ? 'true' : 'false'} onClick=${() => setChs(chs.indexOf(c) >= 0 ? (chs.length > 1 ? chs.filter(x => x !== c) : chs) : chs.concat([c]))}>${chanLabel(c)}</button>`)}</span>
            ${camps.length ? html`<label class="stp-sr" for="stp-camp">Campaign</label><select id="stp-camp" class="stp-sel" value=${camp} onChange=${e => setCamp(e.target.value)}><option value="">Campaign: Axiom decides</option>${camps.map(c => html`<option key=${c.id} value=${c.id}>${c.name || c.id}</option>`)}<option value="__none">Standalone</option></select>` : null}
            <button class="stp-btn go" disabled=${!enough || !!S.busy || noClaude} title=${noClaude ? 'Claude is not configured on the worker' : enough ? 'Creates the project and reads the material: one model call' : 'Write, paste, link or upload the material first'} onClick=${start}>Start<span class="stp-cost">1 model call</span></button>
          </div>
        </section>`}
        ${feedRows.length && !ro ? html`<section class="stp-sec" aria-label="From monitoring today"><h2 class="stp-h2">From monitoring today</h2><div class="stp-cards">${feedRows.map(r => { const on = items.some(x => x.type === 'item' && x.id === r.it.id && x.item === r.it.item); return html`<button key=${r.k} class=${'stp-card' + (on ? ' on' : '')} aria-pressed=${on ? 'true' : 'false'} onClick=${() => on ? setItems(items.filter(x => !(x.type === 'item' && x.id === r.it.id && x.item === r.it.item))) : add(r.it)}><b>${r.t}</b><span>${on ? 'Added to what the Studio reads' : r.s}</span></button>`; })}</div></section>` : null}
        <section class="stp-sec" aria-label="Pick up where you left off"><h2 class="stp-h2">Pick up where you left off</h2>
          ${S.libErr ? html`<div class="stp-note" role="alert">The projects did not load: ${S.libErr} <button class="stp-link" onClick=${S.loadLib}>Try again</button></div>` : !S.lib ? html`<div class="stp-note" aria-busy="true">Loading the projects...</div>` : !projects.length ? html`<div class="stp-note">No projects for ${S.client ? S.client.name : 'this client'} yet. Start one above.</div>`
            : html`<ul class="stp-list">${projects.map(x => html`<li key=${x.id}><button class="stp-row" onClick=${() => S.openProject(x.id)}><${Thumb} x=${x} ns=${S.clientId} /><span class="stp-row-m"><b>${x.title}</b><span>${x.phase ? 'At ' + x.phase + (x.build === 'express' ? ', express build' : '') : String(x.status || 'brief')}${x.pieces ? ' - ' + plural((x.pieces.visual || 0) + (x.pieces.copy || 0), 'piece') : ''}</span></span><span class="stp-row-go" aria-hidden="true"><${Icon} n="arrow" size=${14} /></span></button></li>`)}</ul>`}
          <button class="stp-link stp-all" onClick=${() => S.toClassic(null)}>Every project, in the classic library</button>
        </section>
      </div>
    </div>`;
  }
  function Thumb({ x, ns }) {
    const L = x.lead; if (!L || (!L.layout && !L.image)) return html`<span class="stp-thumb none" aria-hidden="true">${(x.title || '?').trim().slice(0, 1).toUpperCase()}</span>`;
    const v = { id: L.version, layout: L.layout, copy: L.copy, image: L.image, mode: L.mode };
    return html`<span class="stp-thumb" aria-hidden="true"><${Composition} v=${v} a=${{ id: L.asset, title: L.title, format: L.format }} ns=${ns} size="mini" /></span>`;
  }

  /* ------------------------------------------------------------------ the work: the conversation beside the tile */
  function Work({ S }) {
    const p = S.p; const ro = !canWrite() || p.readOnly; const A = p.assets || [];
    const a = A.find(x => x.id === S.selAsset) || A.find(visual) || A[0] || null;
    useEffect(() => { if (a && a.id !== S.selAsset) S.setSel(a.id); }, [a && a.id]);
    const [msg, setMsg] = useState(''); const [sending, setSending] = useState(''); const inputRef = useRef(null);
    const boxRef = useRef(null); const stick = useRef(true);
    const wf = p.workflow || {}; const st = wf.steps || {}; const express = wf.v === 2 && wf.build === 'express';
    const it = p.intel; const i0 = (p.brief || {}).intel || {};
    const dirs = (p.directions || []).filter(d => !d.archived && !d.saved);
    const aj = lastJob(p, 'analyse'), dj = lastJob(p, 'direct'), cj = lastJob(p, 'copy');
    const vis = A.filter(visual);
    const modeOpen = express && vis.length && !(p.brief || {}).production && !vis.some(x => { const v = current(x); return v && v.image && v.image.key; }) && !(p.jobs || []).some(j => j.stage === 'render' && live(j));
    const thread = (p.thread || []).filter(e => DIALOGUE[e.kind] && about(e, a)).slice(-24);
    const n = (thread.length + ':' + (p.jobs || []).length + ':' + A.length + ':' + dirs.length + ':' + (it ? 1 : 0));
    useEffect(() => { const el = boxRef.current; if (el && stick.current) el.scrollTop = el.scrollHeight; }, [n, S.busy]);
    const onScroll = () => { const el = boxRef.current; if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; };
    const noClaude = !!(S.prov && S.prov.claude === false);
    const send = async (text) => {
      const t = String(text || '').trim(); if (!t || !a || ro || sending) return;
      setSending(t); stick.current = true;
      const r = await S.directTeam(t, 'asset', { asset: a.id, version: a.current });
      setSending('');
      if (r && r.accepted) setMsg(''); else if (r && r.busy) K.toastMsg('One change is already being made; send this when it lands.'); else if (r && r.error) K.toastMsg('Not sent: ' + ((r.error && (r.error.detail || r.error.message)) || 'the worker refused it'));
    };
    const turns = [];
    // 1. what the person brought
    const src = (p.sources || []).filter(s => !/^note/.test(s.kind || ''));
    if (src.length) turns.push(html`<${Me} key="src"><div class="stp-src">${firstLine(src[0].text).slice(0, 220) || src[0].name}</div>${src.length > 1 ? html`<div class="stp-dim">and ${plural(src.length - 1, 'more source')}</div>` : null}</${Me}>`);
    // 2. the reading
    if (!it) {
      if (live(aj) || (aj && aj.state === 'failed')) turns.push(html`<${It} key="aj"><${JobLine} j=${aj} now=${S.now} durations=${S.durations} label=${'Reading it against ' + (S.client ? S.client.name : 'the client')} onRetry=${S.retryJob} onCancel=${S.cancelJob} /></${It}>`);
      else if (!aj && src.length && !ro) turns.push(html`<${It} key="aj0"><p>Nothing has been read yet.</p><button class="stp-btn" disabled=${!!S.busy || noClaude} onClick=${() => S.analyseGuided({ text: '', items: [], sources: src.map(s => s.id) })}>Read it<span class="stp-cost">1 model call</span></button></${It}>`);
      else if (!src.length) turns.push(html`<${It} key="nosrc"><p>This project has no material yet. Add it in the classic Brief.</p><button class="stp-btn ghost" onClick=${() => S.toClassic('brief')}>Open the Brief</button></${It}>`);
    } else if (express && !A.length) {
      const sit = it.situation || {};
      turns.push(html`<${It} key="plan"><p class="stp-lead">${it.summary || sit.why || 'I read the material.'}</p>${F().ExpressPlan ? html`<div class="stp-embed"><${F().ExpressPlan} p=${p} kit=${S.kit} client=${S.client} busy=${S.busy} wf=${wf} prov=${S.prov} onConfirm=${S.confirmPlan} onNoResponse=${S.noResponseExpress} onRespond=${() => S.intelDecision('respond_anyway', '', true)} onGoMake=${() => {}} /></div>` : null}</${It}>`);
    } else if (!express && !A.length) {
      turns.push(html`<${It} key="detailed"><p>This project uses the detailed build: its seven steps are confirmed one at a time in the Classic Studio. The pieces come back here once they are written.</p><button class="stp-btn" onClick=${() => S.toClassic(null)}>Continue in the Classic Studio</button></${It}>`);
    }
    if (it && i0.noResponse) turns.push(html`<${It} key="nr"><p>The team decided not to respond: ${i0.noResponse.reason}</p></${It}>`);
    // 3. the directions
    if (express && !A.length && (st.strategy || {}).state === 'complete') {
      if (live(dj) || (dj && dj.state === 'failed' && !dirs.length)) turns.push(html`<${It} key="dj"><${JobLine} j=${dj} now=${S.now} durations=${S.durations} label="Proposing creative directions" onRetry=${S.retryJob} onCancel=${S.cancelJob} /></${It}>`);
      else if (dirs.length) {
        const chosen = dirs.find(d => d.chosen);
        turns.push(html`<${It} key="dirs"><p>${chosen ? 'You chose "' + chosen.title + '".' : plural(dirs.length, 'direction') + '. Pick one and I write the words from it.'}</p>
          <div class="stp-dirs" role="list">${dirs.map(d => html`<article key=${d.id} role="listitem" class=${'stp-dir' + (d.chosen ? ' on' : '')} aria-label=${'Direction ' + d.title}>
            <h3>${d.title}</h3>${d.headline ? html`<p class="stp-dir-hl">"${d.headline}"</p>` : null}<p class="stp-dim">${d.idea || d.message || ''}</p>
            ${!ro && !chosen ? html`<button class="stp-btn small" disabled=${!!S.busy || noClaude || live(cj)} onClick=${() => S.chooseExpress(d)}>Use this and write the copy<span class="stp-cost">1 model call</span></button>` : d.chosen ? html`<${Chip} kind="ok">chosen</${Chip}>` : null}
          </article>`)}</div>
          ${!ro && !chosen ? html`<button class="stp-link" disabled=${!!S.busy || noClaude} onClick=${() => S.directGuided({ n: 3, mode: 'alternatives' })}>None of these: three more (1 model call)</button>` : null}</${It}>`);
      } else if (!dj && !ro) turns.push(html`<${It} key="dj0"><p>The plan is confirmed. Shall I propose directions?</p><button class="stp-btn" disabled=${!!S.busy || noClaude} onClick=${() => S.directGuided({ n: 5 })}>Propose directions<span class="stp-cost">1 model call</span></button></${It}>`);
    }
    if (live(cj) || (cj && cj.state === 'failed' && !A.length)) turns.push(html`<${It} key="cj"><${JobLine} j=${cj} now=${S.now} durations=${S.durations} label="Writing the words for each channel" onRetry=${S.retryJob} onCancel=${S.cancelJob} /></${It}>`);
    // 4. how the pieces are made, once the words exist
    if (A.length) {
      const doneIds = (cj && cj.state === 'done') ? A.length : 0;
      turns.push(html`<${It} key="written"><p>${doneIds ? 'Words written for ' + plural(A.length, 'piece') + ': ' : 'The pieces: '}${A.map(x => x.title).join(', ')}.</p></${It}>`);
    }
    if (modeOpen && F().ProductionModes) turns.push(html`<${It} key="mode"><p>How should they be made? Nothing is generated until you choose.</p><div class="stp-embed"><${F().ProductionModes} p=${p} busy=${S.busy} prov=${S.prov} express=${true} onProduce=${S.produceMode} /></div></${It}>`);
    // 5. the conversation about the piece on screen
    thread.forEach(e => {
      if (e.instruction && /^(revise|adapted|alternatives|proposal|question)$/.test(e.kind)) turns.push(html`<${Me} key=${'i' + e.id}>${e.instruction}</${Me}>`);
      else if (e.kind === 'note' && e.who !== 'studio') { turns.push(html`<${Me} key=${'n' + e.id}>${e.text}</${Me}>`); return; }
      turns.push(html`<${It} key=${'e' + e.id}><p>${e.text}</p>
        ${e.kind === 'alternatives' && e.options && !ro ? html`<div class="stp-alts">${e.options.map((o, i) => html`<button key=${i} class="stp-alt" disabled=${!!S.busy} onClick=${() => S.pickAlternative(e.asset, e.field, o)}>${o}</button>`)}</div>` : null}
        ${e.kind === 'proposal' && !ro && !(p.thread || []).some(x => x.kind === 'decided' && x.eid === e.eid) ? html`<div class="stp-acts"><button class="stp-btn small" disabled=${!!S.busy} onClick=${() => S.decideProposal(e.eid, 'do')}>Do this<span class="stp-cost">${plural((e.assets || []).length || 1, 'image')}</span></button><button class="stp-btn small ghost" onClick=${() => S.decideProposal(e.eid, 'decline')}>Not that</button></div>` : null}
        ${e.render === false && /^(revise|applied)$/.test(e.kind) ? html`<div class="stp-dim">No image was spent.</div>` : null}</${It}>`);
    });
    if (sending) turns.push(html`<${Me} key="sending">${sending}</${Me}>`);
    (p.jobs || []).filter(j => a && j.asset === a.id && (j.stage === 'revise' || j.stage === 'render') && live(j)).forEach(j => turns.push(html`<${It} key=${'j' + j.id}><${JobLine} j=${j} now=${S.now} durations=${S.durations} label=${j.stage === 'render' ? 'Painting the imagery for ' + a.title : 'Working on ' + a.title} onCancel=${S.cancelJob} /></${It}>`));
    // 6. where the piece on screen stands, and the one thing to do next
    if (a && !modeOpen) { const s = pieceState(a, p); turns.push(html`<${It} key="state" cls=${'state ' + s.kind}><p>${a.title}: ${s.text}</p>${s.kind === 'warn' && !ro ? html`<${Remedy} S=${S} a=${a} />` : null}</${It}>`); }

    const chips = a && !ro ? [['Shorter headline', 'Make the headline shorter and plainer. Keep everything else.'], ['Plainer words', 'Use plainer, shorter words throughout. Keep the meaning and the facts.']] : [];
    return html`<div class="stp-work">
      <section class="stp-talk" aria-label="Conversation">
        <div class="stp-talk-h"><button class="stp-iconbtn" onClick=${S.closeProject} aria-label="All projects" title="All projects"><${Icon} n="back" size=${15} /></button><div class="stp-talk-t"><b>${p.title}</b><span>${[S.client && S.client.name, S.campName].filter(Boolean).join(', ')}</span></div></div>
        <div class="stp-thread" ref=${boxRef} onScroll=${onScroll} aria-live="polite">${turns}</div>
        <div class="stp-talk-f">
          ${a && !ro ? html`<div class="stp-quick" role="group" aria-label="Quick changes">
            ${chips.map(([l, ins]) => html`<button key=${l} class="stp-pill small" disabled=${!!sending || noClaude} onClick=${() => send(ins)}>${l}<span class="stp-cost">1 call</span></button>`)}
            ${visual(a) && current(a).mode !== 'finished' ? html`<${NextLayout} S=${S} a=${a} />` : null}
            ${visual(a) && current(a).mode !== 'finished' ? html`<button class="stp-pill small" disabled=${!!S.busy || !(S.prov && S.prov.gemini)} onClick=${() => needsImagery(a) ? S.generateImagery([a]) : send('Make a new photograph for this tile. Keep the words and the layout.')}>${needsImagery(a) ? 'Generate the imagery' : 'New photo'}<span class="stp-cost">1 image, asks first</span></button>` : null}
          </div>` : null}
          <form class="stp-ask" onSubmit=${e => { e.preventDefault(); send(msg); }}>
            <label class="stp-sr" for="stp-msg">Message</label>
            <input id="stp-msg" ref=${inputRef} class="stp-in" value=${msg} onInput=${e => setMsg(e.target.value)} disabled=${!a || ro} placeholder=${ro ? 'Read-only' : !a ? 'Pick a direction first; then tell me what to change.' : 'Say what to change on the ' + a.title} />
            <button class="stp-send" type="submit" disabled=${!a || ro || !msg.trim() || !!sending || noClaude} aria-label="Send"><${Icon} n="arrow" size=${14} /></button>
          </form>
          ${a && !ro ? html`<div class="stp-dim stp-cost-note">A change is one model call; it lands as a new version you can undo.</div>` : null}
        </div>
      </section>
      <${Stage} S=${S} p=${p} a=${a} ro=${ro} onAsk=${() => inputRef.current && inputRef.current.focus()} />
    </div>`;
  }

  /* the free remedy for a tile that does not pass: the Studio's own Fix layout (a repair, then the nearest passing arrangement) */
  function Remedy({ S, a }) {
    const v = current(a) || {}; const comp = useComposition(v, S.p.ns); const [out, setOut] = useState(null); const [busy, setBusy] = useState(false);
    if (needsImagery && needsImagery(a)) return html`<div class="stp-acts"><button class="stp-btn small" disabled=${!!S.busy || !(S.prov && S.prov.gemini)} onClick=${() => S.generateImagery([a])}>Generate the imagery<span class="stp-cost">1 image</span></button></div>`;
    if (v.mode === 'finished' || !v.layout) return null;
    return html`<div class="stp-acts"><button class="stp-btn small" disabled=${busy || !comp.ready || !!S.busy} onClick=${async () => { setBusy(true); const r = await S.repairLayout(a, v, comp); setBusy(false); setOut(r); if (r && (r.state === 'complete' || r.state === 'partial')) await S.reload(); }}>${busy ? 'Fixing...' : 'Fix layout'}<span class="stp-cost free">free</span></button><button class="stp-btn small ghost" onClick=${() => S.toClassic('asset')}>Fix it by hand</button>${out ? html`<div class="stp-dim" role="status">${out.text}</div>` : null}</div>`;
  }

  /* another arrangement of the same words, marks and imagery: measured in the browser, saved as a layout version, no model call */
  function NextLayout({ S, a }) {
    const v = current(a) || {}; const comp = useComposition(v, S.p.ns); const idx = useRef(0); const [busy, setBusy] = useState(false);
    const go = async () => {
      if (!R || !comp.ready || busy) return; setBusy(true);
      try {
        const o = { fonts: comp.fonts, format: a.format, channel: a.channel, locks: a.locks };
        const list = (await (R.variantsAsync ? R.variantsAsync(v.layout, v.copy, comp.imgs, o) : R.variants(v.layout, v.copy, comp.imgs, o)) || []).filter(x => x && x.layout && x.ok !== false);
        if (!list.length) { K.toastMsg('No other arrangement passes for this tile.'); return; }
        const pick = list[idx.current % list.length]; idx.current++;
        await S.putLayout(a, pick.layout, v.id, 'layout variation: ' + (pick.name || 'another arrangement'));
        await S.reload(); K.toastMsg('Layout: ' + (pick.name || 'another arrangement') + '. No image was spent.');
      } catch (e) { K.toastMsg('The layout was not changed: ' + (e.message || e)); } finally { setBusy(false); }
    };
    return html`<button class="stp-pill small" disabled=${busy || !comp.ready || !!S.busy || (a.locks || {}).layout} onClick=${go}>${busy ? 'Laying out...' : 'Another layout'}<span class="stp-cost free">free</span></button>`;
  }

  /* the tile: the pieces, the composition, its versions, and the approval that is the person's */
  function Stage({ S, p, a, ro, onAsk }) {
    const A = p.assets || []; const [peek, setPeek] = useState(null);
    useEffect(() => { setPeek(null); }, [a && a.id, a && a.current]);
    const v = a ? (peek ? (a.versions || []).find(x => x.id === peek) : null) || current(a) : null;
    // the tile on screen is measured at its real size and the measurement filed, so its checks (and approval) follow without a visit to the canvas
    const comp = useComposition(a && !peek ? current(a) : null, p.ns);
    const asked = useRef({});
    useEffect(() => {
      if (!a || peek || ro || !comp.ready) return; const cv = current(a); if (!cv || !cv.layout || !Array.isArray(cv.layout.layers) || cv.mode === 'finished' || cv.mode === 'copy') return;
      const t = (a.readiness || {}).technical; if (t === 'passed' || t === 'failed') return;
      if ((p.jobs || []).some(j => j.asset === a.id && j.stage === 'render' && live(j))) return;
      if (asked.current[cv.id]) return; asked.current[cv.id] = 1;
      S.measure(a.id);
    }, [a && a.id, a && a.current, comp.ready, a && (a.readiness || {}).technical]);
    const allDone = A.length && A.every(x => standing(x, 'copy') && ((current(x) || {}).mode === 'copy' || standing(x, 'design')));
    const ready = A.map(x => { const cv = current(x); const c = standing(x, 'copy'), d = standing(x, 'design'); const copyOnly = cv && cv.mode === 'copy'; const fin = cv && cv.mode === 'finished'; const valid = copyOnly || (cv && cv.mode === 'generated') || (fin ? !!(x.readiness || {}).production : (x.readiness || {}).technical === 'passed'); return { a: x, v: cv, ok: !!(c && (d || copyOnly) && valid) }; }).filter(x => x.ok);
    const s = a ? pieceState(a, p) : null; const vs = a ? (a.versions || []).slice(-6) : [];
    const canApprove = a && !ro && s && s.kind === 'ready' && !peek;
    const ex = S.exportState || {};
    return html`<section class="stp-stage" aria-label="The piece">
      <div class="stp-pieces"><div class="stp-tabs" role="tablist" aria-label="Pieces">${A.map(x => { const xs = pieceState(x, p); return html`<button key=${x.id} role="tab" aria-selected=${a && a.id === x.id ? 'true' : 'false'} class=${'stp-piece' + (a && a.id === x.id ? ' on' : '')} onClick=${() => S.setSel(x.id)}>${x.title}<span class=${'stp-dot ' + xs.kind} aria-hidden="true"></span><span class="stp-piece-s">${xs.word}</span></button>`; })}</div>
        ${a && !ro && visual(a) ? html`<button class="stp-btn small ghost stp-hand" onClick=${() => S.toClassic('asset')}>Edit by hand</button>` : null}</div>
      <div class="stp-tile">${a && v ? html`<div class=${'stp-art' + (visual(a) ? '' : ' copy')} style=${{ '--ar': (((v.layout || {}).stage || {}).w || 1080) / (((v.layout || {}).stage || {}).h || 1080) }}><${Composition} v=${v} a=${a} ns=${p.ns} size="stage" tagOut=${true} /></div>
          ${peek ? html`<div class="stp-peek" role="note">You are looking at version ${vnum(a, v)}. <button class="stp-link" onClick=${() => setPeek(null)}>Back to the current one</button>${!ro ? html` <button class="stp-btn small" onClick=${async () => { await S.restore(a, peek); setPeek(null); }}>Make version ${vnum(a, v)} current</button>` : null}</div>` : null}`
        : html`<div class="stp-empty"><b>The tile appears here.</b><span>Once the words are written, each piece shows here and you can change it by asking.</span></div>`}</div>
      ${a ? html`<div class="stp-bar-b">
        <div class="stp-vers" role="group" aria-label="Versions">${vs.map(x => { const on = peek ? x.id === peek : x.id === a.current; return html`<button key=${x.id} class=${'stp-ver' + (on ? ' on' : '')} aria-pressed=${on ? 'true' : 'false'} onClick=${() => setPeek(x.id === a.current ? null : x.id)}>v${vnum(a, x)}</button>`; })}</div>
        <span class=${'stp-check ' + s.kind}><span class=${'stp-dot ' + s.kind} aria-hidden="true"></span>${s.word}</span>
        <span class="stp-dim stp-who">A person approves. The Studio never does.</span>
        ${allDone && !ro ? html`${ex.url ? html`<a class="stp-btn go" href=${ex.url} download=${ex.name}>Download the package</a>` : html`<button class="stp-btn go" disabled=${!!ex.busy || !ready.length} onClick=${() => S.doExport(ready)}>${ex.busy ? 'Preparing...' : 'Deliver ' + plural(ready.length, 'piece')}</button>`}`
          : !ro && !(s.kind === 'ok') ? html`<button class="stp-btn ghost" onClick=${onAsk}>Ask for changes</button><button class="stp-btn go" disabled=${!canApprove || !!S.busy} title=${canApprove ? 'Approves the words and the design of exactly this version, with your reason' : s.text} onClick=${() => S.approveBoth(a)}>Approve version ${vnum(a, current(a))}</button>` : null}
      </div>` : null}
    </section>`;
  }

  window.STPartner = { Start, Work, pieceState };
})();
