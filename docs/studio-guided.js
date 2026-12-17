/* AXIOM Creative Studio - the guided workflow (S17).
 *
 * The parts of the Studio a project made by the wizard walks through, in order: the project wizard (type, client,
 * campaign context, the brief), the brief workspace (several pieces of material read as one, the honest processing
 * checklist, Axiom's understanding to review), the Objectives and Strategy steps, the Creative Directions board, and
 * the production-mode choice in Create. Every state shown here is the worker's (p.workflow): a locked step says what
 * unlocks it, a change to an earlier choice asks what to do with the work built on it, and nothing moves the person
 * to another step by itself - finished work is announced with a button to go and see it.
 * Loads after studio.js, which shares its renderer, chips, icons and helpers as window.STKit. */
(function () {
  'use strict';
  const K = window.STKit; if (!K || !window.React) return;
  const { html, call, blobUrl, toastMsg, ago, Chip, Icon, Lbl, Drafting, Composition, explain, canWrite, chanLabel, CHANNELS, WORD, INPUT_WORD, STRAT_WORD, BASIS_WORD, FIELD_WORD, KNOW_WORD, VIS_WORD, CLAIM_WORD, StrategyPanel } = K;
  const { useState, useEffect, useMemo, useRef } = React;
  const S = window.STProgress;

  /* ------------------------------------------------------------ vocabulary */
  const TYPES = [
    ['campaign', 'Campaign Creative', 'Ongoing campaign work: one argument across channels', 'flag'],
    ['response', 'Response Creative', 'Answer something that has happened', 'reply'],
    ['social', 'Social Content', 'Posts for the client\'s own channels', 'chat'],
    ['paid', 'Paid Advertisement', 'Ads with a budget behind them', 'megaphone'],
    ['announcement', 'Announcement', 'News the client is making', 'bell'],
    ['news_response', 'News Response', 'React to a story in the media', 'news'],
    ['explainer', 'Explainer', 'Make something complicated clear', 'bulb'],
    ['brand', 'Brand Content', 'Who the client is and what it stands for', 'diamond'],
    ['reactive', 'Reactive Content', 'A fast turn-around on a live moment', 'bolt'],
    ['other', 'Other', 'Anything else', 'dots'],
  ];
  const TYPE_CHANNELS = { campaign: ['facebook', 'instagram', 'linkedin'], response: ['facebook', 'x', 'linkedin'], social: ['facebook', 'instagram'], paid: ['facebook', 'instagram'], announcement: ['linkedin', 'facebook', 'x'], news_response: ['x', 'facebook', 'linkedin'], explainer: ['instagram', 'linkedin'], brand: ['instagram', 'linkedin'], reactive: ['x', 'facebook'], other: ['facebook', 'instagram'] };

  /* R2 (the redesign): the kind of work is read from what the person wrote, never asked for first; they correct it when it is wrong.
     A plain reading of the words, said as Axiom's reading, and replaced by the person's choice the moment they make one. */
  function inferType(t) {
    const s = String(t || '').toLowerCase(); if (s.trim().length < 12) return '';
    if (/\b(ads?|paid|budget|boost(ed)?|sponsored|targeting)\b/.test(s)) return 'paid';
    if (/\b(announce(ment|s|d)?|launch(es|ed|ing)?|unveil(s|ed)?|new (program|scheme|plan))\b/.test(s)) return 'announcement';
    if (/\b(article|story|reported|headline|journalist|op-?ed|editorial|masthead|news)\b/.test(s)) return 'news_response';
    if (/\b(respond|response|reply|rebut|claim(s|ed)?|called|said|attack(s|ed)?|crossbench\w*|senat\w*|minister|myth)\b/.test(s)) return 'response';
    if (/\b(explain(er|s)?|how (it|the|this) works|what is|break(s)? down)\b/.test(s)) return 'explainer';
    if (/\b(today|tonight|breaking|urgent|right now|this morning)\b/.test(s)) return 'reactive';
    if (/\b(brand|values|who (we|they) are|reputation)\b/.test(s)) return 'brand';
    if (/\bcampaign\b/.test(s)) return 'campaign';
    return 'social';
  }  const STEP_WORD = { not_started: 'Not started', in_progress: 'In progress', processing: 'Processing', needs_review: 'Needs review', complete: 'Complete', locked: 'Locked', error: 'Error', skipped: 'Skipped' };
  const STEP_LABEL = { brief: 'Brief', objectives: 'Objectives', strategy: 'Strategy', directions: 'Direction', copy: 'Copy', design: 'Create', review: 'Review' };
  const STEP_LABEL_ALL = STEP_LABEL;
  // concept C: the seven stages the person moves between, over the worker's seven steps (Deliver has no worker step)
  const PHASE_STEPS = [['Brief', ['brief']], ['Plan', ['objectives', 'strategy']], ['Direction', ['directions']], ['Copy', ['copy']], ['Create', ['design']], ['Review', ['review']], ['Deliver', ['export']]];   // S29 (UX11): the seven stages the header names
  // the Express build's three stages over the same seven steps (23 November 2026)
  const PHASE_STEPS_X = [['Brief', ['brief', 'objectives', 'strategy']], ['Make', ['directions', 'copy', 'design']], ['Ship', ['review', 'export']]];
  const SUB_LABEL = { brief: 'Understanding', objectives: 'Objectives', strategy: 'Strategy', directions: 'Direction', copy: 'Words', design: 'Canvas', review: 'Approve', export: 'Deliver' };
  // the worker's workflow ends at Review; Deliver opens once Review is complete
  const wfStep = (wf, id) => (wf.steps || {})[id] || (id === 'export' ? { state: ((wf.steps || {}).review || {}).state === 'complete' ? 'not_started' : 'locked' } : undefined);
  // five ways in (Laura, 18 November 2026: fewer fields, named for what they do). A brief, a situation and an article were three
  // buttons onto the same text box (the reading tells them apart), and files and screenshots were two buttons onto one upload.
  const STARTS = [
    ['brief', 'Paste or type', 'pen'], ['url', 'Add a link', 'link'], ['file', 'Upload a file or screenshot', 'upload'],
    ['campaign', 'From a campaign', 'flag'], ['axiom', 'From Axiom\'s monitoring', 'sparkle'],
  ];
  const PLACEHOLDER = 'Paste a brief, describe what happened, upload an article, or tell Axiom what you need to respond to...';

  /* ------------------------------------------------------------ the honest processing checklist */
  /* each item is a phase the worker reports while the job runs (progress.activity.step or .phase); what came before the
     current phase is done, the current one is working, the rest wait. A model call streams (S22): while it runs, the
     characters of reasoning and of the answer that have arrived are shown - counts, never a share of an unknown length. */
  const CHECKLISTS = {
    analyse: { title: 'Understanding your brief', items: [['reading', 'Reading the material'], ['knowledge', 'Matching client knowledge'], ['model', 'Checking campaign relevance, topics, issues, facts and risks', 'and drafting objectives and the strategy Axiom recommends'], ['checking', 'Checking every citation against what was given'], ['filing', 'Filing the understanding']] },
    direct: { title: 'Building Creative Directions', items: [['strategy', 'Reviewing the selected strategy'], ['campaign', 'Matching campaign messaging'], ['model', 'Developing visual narratives', 'and generating creative concepts'], ['checking', 'Measuring how different they are'], ['filing', 'Filing the directions']] },
    copy: { title: 'Writing the copy and the visual narrative', items: [['context', 'Gathering the direction, the voice and the facts'], ['model', 'Writing each channel\'s words', 'and planning its composition'], ['composing', 'Laying out each composition'], ['queueing', 'Filing the pieces']] },
  };
  function stepOf(kind, a) {
    const ph = a.step || a.phase || '';
    if (kind === 'analyse' && ph === 'model' && !a.step) return 'reading';   // the file transcription call, inside "reading the material"
    if (kind === 'copy' && (!ph || ph === 'starting')) return 'context';
    return ph;
  }
  function ProcessingCard({ job, kind, now, onRetry, onCancel, onManual, onChange, durations }) {
    // S23: when the step connection to the worker drops, the card says it is reconnecting (the job carries on in the worker)
    // the state now, then every change: a card that mounts after the connection dropped still says so
    const [link, setLinkState] = useState(() => (K.linkNow ? K.linkNow() : null));
    useEffect(() => { const h = e => setLinkState(e.detail || null); window.addEventListener('st:link', h); if (K.linkNow) setLinkState(K.linkNow()); return () => window.removeEventListener('st:link', h); }, []);
    const cl = CHECKLISTS[kind] || CHECKLISTS.analyse; if (!job) return null;
    const a = (job.progress || {}).activity || {}; const x = S ? S.job(job, now || Date.now(), (durations || {})[job.stage]) : { time: '', typical: '' };
    const order = cl.items.map(i => i[0]); const cur = stepOf(kind, a); let at = order.indexOf(cur);
    const failed = job.state === 'failed', done = job.state === 'done', queued = job.state === 'queued';
    if (done) at = order.length; if (queued || at < 0) at = queued ? -1 : 0;
    return html`<section class=${'st-proc' + (failed ? ' failed' : done ? ' done' : '')} role="status" aria-live="polite" aria-label=${cl.title}>
      <div class="st-proc-head"><span class=${'st-proc-orb' + (failed ? ' bad' : done ? ' ok' : '')} aria-hidden="true">${done ? html`<${Icon} n="check" size=${18} />` : failed ? html`<${Icon} n="alert" size=${18} />` : html`<span class="st-proc-spin"></span>`}</span>
        <div><h3>${failed ? 'We couldn\'t complete this generation.' : done ? cl.title.replace(/^Building /, '').replace(/^Understanding your brief$/, 'Understanding ready') + (done && kind !== 'analyse' ? ' ready' : '') : cl.title}</h3>
          <span class="ov-dim">${failed ? explain({ message: job.error, code: (String(job.error || '').match(/^[a-z_0-9]+/) || [''])[0] }).title + '. Nothing you made before was touched.' : queued ? (job.attempts && job.error ? 'Trying again (attempt ' + (Number(job.attempts) + 1) + ' of 3): ' + explain({ message: job.error, code: (String(job.error || '').match(/^[a-z_0-9]+/) || [''])[0] }).title.toLowerCase() : 'Queued, waiting to start') : done ? 'Finished in ' + x.time : x.time + (x.typical ? ' so far, typically ' + x.typical : ' so far') + (x.streaming ? '. The model is answering: ' + x.streamText + (x.quiet > 20 ? ' (nothing new for ' + Math.round(x.quiet) + ' s)' : '') + '.' : cur === 'model' ? '. One model call; what it writes is counted as it arrives.' : '.')}</span></div></div>
      <ol class="st-proc-list">${cl.items.map(([k, l, sub], i) => { const st = failed && i === Math.max(0, at) ? 'bad' : i < at ? 'done' : i === at && !done ? 'now' : 'wait'; return html`<li key=${k} class=${'st-proc-item ' + st} style=${{ '--i': i }}><span class="st-proc-dot" aria-hidden="true">${st === 'done' ? html`<${Icon} n="check" size=${12} />` : st === 'bad' ? '!' : ''}</span><span>${l}${sub ? html` <span class="ov-dim">${sub}</span>` : null}${st === 'now' && a.completed != null && a.total ? html` <span class="st-proc-count">${a.completed} of ${a.total}</span>` : null}${st === 'now' && x.streamText ? html` <span class="st-proc-count st-proc-stream" data-written=${x.written} data-thinking=${x.thinking}>${x.streamText}</span>` : null}</span></li>`; })}</ol>
      ${!failed && !done && x.est ? html`<div class="st-proc-est"><div class=${'st-progress-track' + (x.est.measured ? '' : ' estimated') + (queued ? '' : ' active')} role="progressbar" aria-label=${cl.title + ' progress'} aria-valuemin="0" aria-valuemax="100" aria-valuenow=${x.est.percent} aria-valuetext=${x.est.measured ? x.est.percent + '%' : 'about ' + x.est.percent + '%, an estimate'}><span style=${{ width: x.est.percent + '%' }}></span></div><span class="ov-dim">${queued ? 'Not started yet' : x.est.text}</span></div>` : null}
      ${link && link.id === job.id && !failed && !done ? html`<div class="st-work-link full" role="status" data-state="reconnecting">Reconnecting to the worker (try ${link.tries}). The job carries on there; this page reads it again and nothing is started twice.</div>` : null}
      ${!failed && !done && Drafting ? html`<${Drafting} draft=${a.draft} />` : null}
      ${failed ? html`<div class="st-proc-acts">${onRetry ? html`<button class="btn sm" onClick=${onRetry}>Retry</button>` : null}${onChange ? html`<button class="btn sm ghost" onClick=${onChange}>Change input</button>` : null}${onManual ? html`<button class="btn sm ghost" onClick=${onManual}>Continue manually</button>` : null}</div>`
        : !done && onCancel ? html`<div class="st-proc-acts"><button class="ov-link" onClick=${onCancel}>Cancel</button><span class="ov-dim">a model call that is writing stops within half a minute; what it wrote so far may be billed</span></div>` : null}
    </section>`;
  }

  /* ------------------------------------------------------------ locked steps, ready notices, the impact question */
  function LockedStage({ step, wf, onGo }) {
    const STEP_LABEL0 = STEP_LABEL_ALL;
    const s = (wf && wf.steps && wf.steps[step]) || {}; const order = (wf && wf.order) || Object.keys(STEP_LABEL0);
    const unlock0 = order.slice(0, order.indexOf(step)).find(k => wf.steps[k] && wf.steps[k].state !== 'complete' && wf.steps[k].state !== 'skipped');
    // an express project confirms its plan on the Brief: what unlocks a later step is there, never on a step it does not walk
    const xp = !!(wf && wf.build === 'express'); let unlock = xp && (unlock0 === 'objectives' || unlock0 === 'strategy') ? 'brief' : unlock0;
    // Review waits on what was made in Create (a piece validated, or a Full AI creative's words read back): the way there is
    // Create whenever Create is open, never the first earlier step with something unfinished - Copy then had nothing to do
    // for the piece in hand (Laura, 18 November 2026)
    const dz = (wf && wf.steps && wf.steps.design) || {}; if (step === 'review' && dz.state && dz.state !== 'locked' && dz.state !== 'skipped') unlock = 'design';
    const painted = step === 'review' && /painted words/.test(s.need || '');
    const STEP_LABEL = xp ? Object.assign({}, STEP_LABEL0, { brief: 'the Brief', directions: 'Direction', copy: 'Words', design: 'Canvas', review: 'Approve' }) : STEP_LABEL0;
    return html`<div class="st-locked" role="region" aria-label=${STEP_LABEL[step] + ' is locked'}>
      <span class="st-locked-ic" aria-hidden="true"><${Icon} n="lock" size=${26} /></span>
      <h3>${STEP_LABEL[step]} is locked</h3>
      <p>${s.need || 'Complete the step before it to continue.'}</p>
      ${painted ? html`<p class="ov-dim st-locked-how">A Full AI creative has its words painted into the image, so they are read back before it can be approved: open it in ${STEP_LABEL.design} and press Review in the Creative Partner (1 model call). If the words came out wrong, regenerate it, or make an editable copy (free) and fix the words yourself.</p>` : null}
      ${!canWrite() ? html`<p class="ov-dim">This key is read-only: a teammate with a full key completes ${unlock ? STEP_LABEL[unlock] : 'the step before it'}. You can look at it in the meantime.</p>` : null}
      ${unlock && onGo ? html`<button class=${'btn sm' + (canWrite() ? '' : ' ghost')} onClick=${() => onGo(unlock)}>${canWrite() ? 'Go to ' : 'Look at '}${STEP_LABEL[unlock]}</button>` : null}
    </div>`;
  }
  /** The question a change to an earlier choice asks before anything is written: update the work built on it, keep it, or cancel. */
  function ImpactDialog({ q, onAnswer }) {
    const dref = useRef(null); K.useDialogFocus(dref, () => onAnswer(null));
    if (!q) return null; const im = q.impact || {};
    // a change of direction (3 November 2026): the pieces written from the earlier one are named, and the choice is rewrite or keep
    if (im.kind === 'direction') return html`<div class="st-dialog" role="dialog" aria-modal="true" aria-label="This direction change affects written pieces" ref=${dref}><div class="st-dialog-box narrow st-impact" data-kind="direction">
      <span class="st-impact-ic" aria-hidden="true"><${Icon} n="alert" size=${22} /></span>
      <div class="ov-title">${q.title || 'Choosing "' + im.to + '" changes the direction your copy was written from'}</div>
      <div class="st-pad">${im.assets} piece${im.assets === 1 ? ' was' : 's were'} written from ${im.from ? '"' + im.from + '"' : 'another direction'}${im.approvals ? ' (' + im.approvals + ' with an approval)' : ''}: ${(im.items || []).slice(0, 6).map(x => x.title).join(', ')}${(im.items || []).length > 6 ? ' and ' + ((im.items || []).length - 6) + ' more' : ''}. Nothing is deleted either way.</div>
      ${q.classic || im.classic
        ? html`<ul class="st-ul st-impact-opts"><li><b>Rewrite from "${im.to}" later</b>: the pieces stay as they are, listed under Production > Needs attention as written from another direction, each with a rewrite from the new one (1 model call, when you start it) or Keep as written (free). The new direction is produced as usual.</li><li><b>Keep them as written</b>: they stay current under the new direction; nothing is marked or regenerated.</li></ul><div class="ov-dim">Either way the new direction is then produced as a new set: model calls, and renders unless the brief says no imagery.</div>`
        : html`<ul class="st-ul st-impact-opts"><li><b>Rewrite from "${im.to}"</b>: the pieces stay as they are, marked as written from another direction; Copy offers to write new copy from the new one (1 model call, when you start it).</li><li><b>Keep them as written</b>: they stay current under the new direction; nothing is regenerated.</li></ul>`}
      <div class="st-dialog-acts"><button class="btn sm" onClick=${() => onAnswer('update')}>Choose it; rewrite later</button><button class="btn sm ghost" onClick=${() => onAnswer('keep')}>Choose it; keep them as written</button><button class="btn sm ghost" onClick=${() => onAnswer(null)}>Cancel</button></div>
    </div></div>`;
    const what = [im.directions ? im.directions + ' creative direction' + (im.directions === 1 ? '' : 's') + (im.chosen ? ' (one chosen)' : '') : '', im.assets ? im.assets + ' piece' + (im.assets === 1 ? '' : 's') + ' of copy and design' + (im.approvals ? ', ' + im.approvals + ' with an approval' : '') : ''].filter(Boolean).join(' and ');
    return html`<div class="st-dialog" role="dialog" aria-modal="true" aria-label="This change affects later work" ref=${dref}><div class="st-dialog-box narrow st-impact">
      <span class="st-impact-ic" aria-hidden="true"><${Icon} n="alert" size=${22} /></span>
      <div class="ov-title">${q.title || 'Changing this may affect your current Creative Directions'}</div>
      <div class="st-pad">${what ? 'Built on the current choice: ' + what + '. ' : ''}Nothing is deleted either way.</div>
      <ul class="st-ul st-impact-opts"><li><b>Update directions</b>: the existing work stays, marked as built on the earlier choice, and new directions are built on the new one (1 model call).</li><li><b>Keep existing directions</b>: the work stays current under the new choice; nothing is regenerated.</li></ul>
      <div class="st-dialog-acts"><button class="btn sm" onClick=${() => onAnswer('update')}>Update directions</button><button class="btn sm ghost" onClick=${() => onAnswer('keep')}>Keep existing directions</button><button class="btn sm ghost" onClick=${() => onAnswer(null)}>Cancel</button></div>
    </div></div>`;
  }

  /* ------------------------------------------------------------ the material composer: several pieces, one brief */
  /** A brief rarely arrives as one thing: text, links, files, screenshots, notes, something Axiom holds, a campaign. Each
      becomes a source; they are read together. The composer keeps them as a list until the project asks for them. */
  function MaterialComposer({ client, kit, text, setText, kind, setKind, items, setItems, busy, compact }) {
    const [mode, setMode] = useState(''); const [url, setUrl] = useState(''); const [note, setNote] = useState(''); const [feed, setFeed] = useState(null); const [err, setErr] = useState('');
    const fileRef = useRef(null); const taRef = useRef(null); const trayRef = useRef(null); const [added, setAdded] = useState('');
    const add = it => {
      setItems(items.concat([Object.assign({ key: 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) }, it)])); setAdded(it.label || '');
      // what was added comes into view, so a press is never silent (Laura, 18 November 2026)
      setTimeout(() => { const el = trayRef.current && trayRef.current.lastElementChild; const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; if (el && el.scrollIntoView) { try { el.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' }); } catch (e) {} } }, 60);
    };
    const has = it => items.some(x => x.type === 'item' && x.item === it.item && String(x.id) === String(it.id));
    const addBtn = it => has(it) ? html`<button class="btn sm ghost st-added" disabled aria-label=${'Added: ' + it.label}><${Icon} n="check" size=${12} /> Added</button>` : html`<button class="btn sm ghost" onClick=${() => add(it)} aria-label=${'Add ' + it.label}>Add</button>`;
    const camps = ((kit && kit.campaigns) || []).filter(c => c.active !== false);
    const start = k => { setErr(''); if (k === 'url' || k === 'campaign' || k === 'axiom') { setMode(mode === k ? '' : k); return; } if (k === 'file') { fileRef.current && fileRef.current.click(); return; } setKind(k); setMode(''); if (taRef.current) { try { taRef.current.focus(); } catch (e) {} } };
    useEffect(() => { if (mode !== 'axiom' || feed || !client) return; let live = true; call('/studio/intake/feed?ns=' + encodeURIComponent(client.id)).then(d => { if (live) setFeed(d); }).catch(e => { if (live) setFeed({ error: e.message }); }); return () => { live = false; }; }, [mode]);
    const readFile = (f, shot) => new Promise(res => {
      if (f.size > 8000000) { setErr(f.name + ' is over 8 MB: upload a smaller copy, or paste the part that matters.'); return res(null); }
      const bin = /^image\/(png|jpeg|webp|gif)$/.test(f.type) || f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
      const rd = new FileReader();
      if (bin) { rd.onload = () => res({ type: 'file', label: f.name, mime: f.type || 'application/pdf', b64: String(rd.result).split(',')[1], kb: Math.round(f.size / 1024), shot: !!shot }); rd.readAsDataURL(f); return; }
      rd.onload = () => { let t = String(rd.result || ''); if (/html?$/i.test(f.name) || /<\/(p|div|h\d)>/i.test(t)) { const d = new DOMParser().parseFromString(t, 'text/html'); d.querySelectorAll('script,style,nav,header,footer').forEach(x => x.remove()); t = Array.from(d.body.querySelectorAll('h1,h2,h3,h4,p,li,blockquote')).map(x => x.textContent.trim()).filter(Boolean).join('\n\n') || d.body.textContent; } res({ type: 'text', label: f.name, text: t.trim(), kind: 'upload' }); };
      rd.readAsText(f);
    });
    const pickFiles = async (e, shot) => { const fs = Array.from((e.target.files || [])); e.target.value = ''; const got = []; for (const f of fs.slice(0, 6)) { const it = await readFile(f, shot || /^image\//.test(f.type)); if (it) got.push(Object.assign({ key: 'm' + Math.random().toString(36).slice(2, 9) }, it)); } if (got.length) setItems(items.concat(got)); };
    const urlOk = /^https?:\/\/\S+\.\S+/.test(url.trim());
    const n = items.length + (text.trim().length >= 20 ? 1 : 0);
    return html`<div class=${'st-compose' + (compact ? ' compact' : '')} aria-label="Brief material">
      <div class="st-starts" role="group" aria-label="Starting points">${STARTS.map(([k, l, ic], i) => html`<button key=${k} class=${'st-start' + ((kind === k && !mode && ['brief', 'situation', 'article'].indexOf(k) >= 0) || mode === k ? ' on' : '')} style=${{ '--i': i }} aria-pressed=${(kind === k && !mode) || mode === k} disabled=${k === 'campaign' && !camps.length} title=${k === 'campaign' && !camps.length ? 'This client has no campaign in its kit yet' : ''} onClick=${() => start(k)}><${Icon} n=${ic} size=${16} /><span>${l}</span></button>`)}</div>
      <input ref=${fileRef} type="file" multiple hidden accept=".txt,.md,.markdown,.html,.htm,.pdf,application/pdf,text/plain,text/markdown,text/html,image/png,image/jpeg,image/webp,image/gif" onChange=${e => pickFiles(e)} aria-label="Upload a file or screenshot" />
      ${mode === 'url' ? html`<div class="st-compose-row"><input class="st-in" type="url" value=${url} placeholder="https://... a news story, a statement, a post" aria-label="Link to the material" onInput=${e => setUrl(e.target.value)} onKeyDown=${e => { if (e.key === 'Enter' && urlOk) { add({ type: 'url', label: url.trim(), url: url.trim() }); setUrl(''); } }} /><button class="btn sm" disabled=${!urlOk} onClick=${() => { add({ type: 'url', label: url.trim(), url: url.trim() }); setUrl(''); }}>Add link</button><span class="ov-dim">read through Axiom's full-text reader when the project analyses it</span></div>` : null}
      ${mode === 'campaign' ? html`<div class="st-compose-row wrap">${camps.map(c => html`<button key=${c.id} class="st-chipbtn" onClick=${() => { add({ type: 'campaign', label: 'Campaign: ' + c.name, text: ['Campaign: ' + c.name, c.notes, c.tone ? 'Tone: ' + c.tone : '', c.structure ? 'Structure: ' + c.structure : '', c.cta ? 'Call to action: ' + c.cta : '', c.url ? 'URL: ' + c.url : ''].filter(Boolean).join('\n\n'), campaign: c.id }); setMode(''); }}>${c.name}</button>`)}<span class="ov-dim">the campaign's own notes join the brief as material</span></div>` : null}
      ${mode === 'axiom' ? html`<div class="st-feed st-compose-feed" aria-label="What Axiom holds for this client">${!feed ? html`<div class="ov-dim">Reading what Axiom holds for ${client ? client.name : 'the client'}...</div>` : feed.error ? html`<div class="ov-dim">${feed.error}</div>` : html`
        ${feed.brief ? html`<div class="st-feed-row"><span><b>Daily brief ${feed.brief.day}</b> <span class="ov-dim">${feed.brief.headline}</span></span>${addBtn({ type: 'item', item: 'brief', id: feed.brief.day, label: 'Daily brief ' + feed.brief.day })}</div>` : null}
        ${(feed.alerts || []).map(x => html`<div key=${'a' + x.id} class="st-feed-row"><span><${Chip} kind="warn">Sentinel</${Chip}> <b>${x.label}</b> <span class="ov-dim">x${x.ratio}, ${ago(x.at)} ago</span></span>${addBtn({ type: 'item', item: 'alert', id: x.id, label: 'Sentinel: ' + x.label })}</div>`)}
        ${(feed.narratives || []).map(x => html`<div key=${'n' + x.id} class="st-feed-row"><span><${Chip}>narrative</${Chip}> <b>${x.label}</b> <span class="ov-dim">${x.rows} rows, ${x.status}</span></span>${addBtn({ type: 'item', item: 'narrative', id: x.id, label: 'Narrative: ' + x.label })}</div>`)}
        ${(feed.news || []).map(x => html`<div key=${'s' + x.id} class="st-feed-row"><span><${Chip}>news</${Chip}> <b>${x.title}</b> <span class="ov-dim">${x.outlet}</span></span>${addBtn({ type: 'item', item: 'news', id: x.id, label: x.title })}</div>`)}
        ${!feed.brief && !(feed.alerts || []).length && !(feed.narratives || []).length && !(feed.news || []).length ? html`<div class="ov-dim">Nothing live for ${client ? client.name : 'this client'}: no alerts, narratives or news on its issues in the last days.</div>` : null}`}</div>` : null}
      <textarea ref=${taRef} class="st-ta st-compose-ta" rows=${compact ? 6 : 9} value=${text} placeholder=${PLACEHOLDER} aria-label="The brief or the material" onInput=${e => setText(e.target.value)}></textarea>
      <div class="st-compose-row"><input class="st-in" value=${note} placeholder="Add a note for Axiom, e.g. only the regional angle, due Friday" aria-label="A note" onInput=${e => setNote(e.target.value)} onKeyDown=${e => { if (e.key === 'Enter' && note.trim()) { add({ type: 'note', label: note.trim(), text: note.trim() }); setNote(''); } }} /><button class="btn sm ghost" disabled=${!note.trim()} onClick=${() => { add({ type: 'note', label: note.trim(), text: note.trim() }); setNote(''); }}><${Icon} n="plus" size=${13} /> Note</button></div>
      ${err ? html`<div class="st-compose-err" role="alert">${err}</div>` : null}
      ${items.length ? html`<ul class="st-tray" ref=${trayRef} aria-label="Material added">${items.map(it => html`<li key=${it.key} class=${'st-tray-item ' + it.type}><${Icon} n=${it.type === 'url' ? 'link' : it.type === 'file' ? (it.shot || /^image/.test(it.mime || '') ? 'image' : 'file') : it.type === 'item' ? 'sparkle' : it.type === 'campaign' ? 'flag' : it.type === 'note' ? 'pen' : 'file'} size=${14} /><span class="st-tray-l" title=${it.label}>${it.label}</span><span class="ov-dim">${it.type === 'file' ? it.kb + ' KB' : it.type === 'url' ? 'link' : it.type === 'item' ? 'from Axiom' : it.type}</span>${!busy ? html`<button class="st-tray-x" aria-label=${'Remove ' + it.label} onClick=${() => setItems(items.filter(x => x.key !== it.key))}><${Icon} n="x" size=${12} /></button>` : null}</li>`)}</ul>` : null}
      <div class="st-compose-foot ov-dim" role="status">${added ? html`<b class="st-added-note">Added to the brief: ${added}.</b> ` : null}${n ? n + ' piece' + (n === 1 ? '' : 's') + ' of material: read together as one brief' : 'Nothing added yet: write, paste, link or upload'}</div>
    </div>`;
  }
  /** A story as a source: its page where the publisher makes it public, else what Axiom's archive holds of it, else its headline and
      summary, marked as such so nothing is written as if the article had been read. `thin` says which of the last two it was. */
  async function storySource(pid, st) {
    let why = '';   // tried quietly: a page that cannot be read is not a failure here, and what was used instead is said where it is decided
    if (/^https?:/.test(st.url || '')) { try { const r = await call('/studio/source/url', { project: pid, url: st.url }); if (r && r.id) return { id: r.id }; } catch (e) { why = e && e.paywall ? 'it is behind a paywall' : 'the page could not be read'; } }
    if (st.id) { try { const r = await call('/studio/source/item', { project: pid, type: 'news', id: st.id }); if (r && r.id) return { id: r.id, thin: (r.chars || 0) >= 900 ? '' : why || 'only its summary is on file' }; } catch (e) {} }
    const text = ['Headline: ' + st.title, [st.outlet, st.at ? new Date(st.at).toISOString().slice(0, 10) : ''].filter(Boolean).join(', '), st.desc || '', 'Only this headline' + (st.desc ? ' and summary were' : ' was') + ' available: the article itself was not read. State nothing about the story beyond these words.'].filter(Boolean).join('\n\n');
    const r = await call('/studio/source', { project: pid, kind: 'analyse:article', name: String(st.title || 'Story').slice(0, 80), text, provenance: st.url || 'news headline' }); return { id: r.id, thin: why || 'it has no page to read' };
  }
  /** Each piece of material becomes a source of the project; the ids are what one analysis reads together. */
  async function materialSources(pid, text, kind, items) {
    const ids = []; const fails = []; let thin = '';
    if (text && text.trim().length >= 20) { const r = await call('/studio/source', { project: pid, kind: 'analyse:' + (kind || 'brief'), name: (text.trim().split('\n').map(x => x.replace(/^#+\s*/, '').trim()).filter(Boolean)[0] || 'Brief').slice(0, 80), text: text.trim(), provenance: 'pasted' }); ids.push(r.id); }
    for (const it of items || []) {
      try {
        if (it.type === 'url') { const run = (window.STKit && window.STKit.runOp) || ((l, f) => f({})); ids.push((await run('Reading the link ' + String(it.url).replace(/^https?:\/\//, '').slice(0, 60), ({ signal }) => call('/studio/source/url', { project: pid, url: it.url }, signal ? { signal } : undefined))).id); }
        else if (it.type === 'file') ids.push((await call('/studio/source', { project: pid, name: it.label, fileB64: it.b64, mime: it.mime, provenance: 'upload: ' + it.label })).id);
        else if (it.type === 'story') { const r = await storySource(pid, it.story || {}); ids.push(r.id); if (r.thin) thin = r.thin; }
        else if (it.type === 'item') ids.push((await call('/studio/source/item', { project: pid, type: it.item, id: it.id })).id);
        else if (it.text && it.text.trim().length >= 20) ids.push((await call('/studio/source', { project: pid, kind: 'analyse:' + (it.type === 'campaign' ? 'brief' : it.type === 'note' ? 'note' : it.kind || 'upload'), name: it.label.slice(0, 80), text: it.text, provenance: it.type === 'campaign' ? 'campaign ' + it.campaign : it.type === 'note' ? 'note' : 'upload' })).id);
        else if (it.text) fails.push(it.label + ' (too short to read on its own: add it to the main text)');
      } catch (e) { fails.push(it.label + ': ' + ((e && (e.detail || e.message)) || e)); }
    }
    return { ids, fails, thin };
  }

  /* ------------------------------------------------------------ the project wizard */
  function ClientLogo({ c, size }) {
    const [u, setU] = useState('');
    useEffect(() => { let live = true; setU(''); if (c && c.hasLogo) blobUrl('/brand/logo?ns=' + encodeURIComponent(c.ns || c.id) + (c.logoV ? '&v=' + encodeURIComponent(c.logoV) : '')).then(x => { if (live) setU(x); }).catch(() => {}); return () => { live = false; }; }, [c && (c.ns || c.id), c && c.logoV]);
    const initials = String((c && c.name) || '?').split(/\s+/).filter(w => /^[A-Z]/.test(w)).map(w => w[0]).join('').slice(0, 3) || '?';
    return u ? html`<img class="st-clogo" src=${u} alt="" style=${{ width: (size || 44) + 'px', height: (size || 44) + 'px' }} />` : html`<span class="st-clogo ph" aria-hidden="true" style=${{ width: (size || 44) + 'px', height: (size || 44) + 'px', '--c': (c && c.accent) || '#5dd4e5' }}>${initials}</span>`;
  }
  /** Four steps before a project exists: what kind of work, for which client, in which campaign context, and the brief. */
  /* the two ways to build, asked first: [id, name, what it means, chip, icon] */
  const BUILDS = [
    ['express', 'Express build', 'Three stages: Brief, Make, Ship. Axiom\'s plan is pre-selected and you confirm it once; choosing a direction writes the copy; the words and the design are approved together at the end.', 'fewest steps', 'sparkle'],
    ['detailed', 'Detailed build', 'Seven steps, each one confirmed: Brief, Plan, Direction, Copy, Create, Review, Deliver. For work where every choice is weighed before the next begins.', 'most control', 'layers'],
  ];
  function Wizard({ clients, clientId, preset, onCreate, onCancel, onClient, busy, prov }) {
    // the model that reads the brief is checked before it is asked for: without it the project is made, unanalysed
    const noClaude = !!(prov && prov.claude === false); const NO_CLAUDE = 'Claude is not configured on the worker (ANTHROPIC_API_KEY): create the project now and analyse the brief once it is. Nothing is spent.';
    const pr = preset || {};
    const [step, setStep] = useState(0);
    const [type0, setType0] = useState(pr.type || ''); const [typeTouched, setTypeTouched] = useState(!!pr.type);
    const [ns, setNs] = useState(pr.ns || clientId || '');
    const [q, setQ] = useState('');
    const [info, setInfo] = useState(null); const [inv, setInv] = useState(null); const [kit, setKit] = useState(null);
    const [cmode, setCmode] = useState(''); const [camp, setCamp] = useState(''); const [ncName, setNcName] = useState(''); const [ncDesc, setNcDesc] = useState('');
    const [title, setTitle] = useState(''); const [text, setText] = useState(pr.text || ''); const [kind, setKind] = useState(pr.kind || 'brief'); const [items, setItems] = useState([]);
    const [chs, setChs] = useState(null); const [deliverable, setDeliverable] = useState('set');
    // P49 (F5): one visual is one channel the person chooses (it was always Instagram, with the choice hidden)
    const [one, setOne] = useState('instagram');
    /* 23 November 2026: the first question. Express is three stages (Brief, Make, Ship) with Axiom's plan confirmed once; Detailed
       is the seven steps, each confirmed. Nothing is assumed for a first project; afterwards the last answer is offered, already
       selected, and one click changes it. */
    const [build, setBuild0] = useState(() => { if (pr.build === 'express' || pr.build === 'detailed') return pr.build; try { const v = localStorage.getItem('ax_studio_build'); return v === 'express' || v === 'detailed' ? v : ''; } catch (e) { return ''; } });
    const setBuild = k => { setBuild0(k); try { localStorage.setItem('ax_studio_build', k); } catch (e) {} };
    useEffect(() => { let live = true; call('/studio/clients?ns=' + encodeURIComponent(clients.map(c => c.id).join(','))).then(d => { if (live) setInfo(d.clients || []); }).catch(() => { if (live) setInfo([]); }); return () => { live = false; }; }, []);
    // choosing a client prepares its knowledge in the background: the kit and what of it reaches the models
    useEffect(() => { if (!ns) return; let live = true; setInv(null); setKit(null); setCamp(''); setCmode('');
      call('/brand/kit?ns=' + encodeURIComponent(ns)).then(d => { if (live) setKit((d && d.kit) || {}); }).catch(() => { if (live) setKit({}); });
      call('/brand/inventory?ns=' + encodeURIComponent(ns)).then(d => { if (live) setInv(d); }).catch(e => { if (live) setInv({ error: e.message }); });
      return () => { live = false; }; }, [ns]);
    // the type is the person's choice once made, otherwise Axiom's reading of the brief (and a sensible default before there is one)
    const inferred = inferType(text + ' ' + items.map(x => x.title || x.name || x.text || '').join(' '));
    const type = typeTouched ? type0 : (inferred || type0 || 'social');
    const setType = k => { setType0(k); setTypeTouched(true); if (!chsTouched.current) setChs(TYPE_CHANNELS[k] || ['facebook', 'instagram']); };
    const chsTouched = useRef(false);
    useEffect(() => { if (!chsTouched.current) setChs(TYPE_CHANNELS[type] || ['facebook', 'instagram']); }, [type]);
    const merged = clients.map(c => Object.assign({ ns: c.id, campaigns: [], projects: 0, knowledge: {} }, (info || []).find(x => x.ns === c.id) || {}, { id: c.id, name: c.name, accent: c.accent, test: !!c.test }));
    const shown = merged.filter(c => !q.trim() || (c.name + ' ' + c.id + ' ' + c.campaigns.map(x => x.name).join(' ')).toLowerCase().indexOf(q.trim().toLowerCase()) >= 0);
    const client = merged.find(c => c.id === ns) || null;
    const camps = ((kit && kit.campaigns) || []).filter(c => c.active !== false);
    const campOk = cmode === 'existing' ? !!camp : cmode === 'new' ? ncName.trim().length >= 2 : !!cmode;
    const hasMaterial = text.trim().length >= 20 || items.length > 0;
    const can = [!!ns && !!build, campOk, true][step];
    const steps = [['Brief', 'What do you need?'], ['Campaign', 'Which campaign context?'], ['Deliverables', 'What should we make?']];
    const next = () => { if (can && step < 2) setStep(step + 1); };
    const make = analyse => onCreate({ build: build === 'express' ? 'express' : 'detailed', type, ns, campaignMode: cmode, campaign: cmode === 'existing' ? camp : '', newCampaign: cmode === 'new' ? { name: ncName.trim(), description: ncDesc.trim() } : null, title: title.trim(), text, kind, items, channels: deliverable === 'visual' ? [one] : (chs || []).filter(c => CHANNELS[c]), deliverable, analyse, kit });
    const keys = e => { if (e.key === 'Escape') { e.preventDefault(); onCancel(); } else if (e.key === 'Enter' && !e.shiftKey && step < 2 && can && !/^(TEXTAREA|INPUT|BUTTON|SELECT|A)$/.test((e.target || {}).tagName || '')) { e.preventDefault(); next(); } };
    const usable = inv && !inv.error ? (inv.usable || []).filter(u => u.n) : [];
    /* S30 (UX-5): the focus moves to each step's question as it opens (it was left on the page behind), and Escape leaves the
       wizard wherever the focus is, unless a Studio question is open over it */
    const titleRef = useRef(null);
    // at once, not on a timer (a late move took the focus from a field the person had already tabbed to, and their typing was
    // lost), and never away from a field inside the wizard that already has it
    useEffect(() => { const ae = document.activeElement; if (ae && ae.closest && ae.closest('.st-wiz') && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return; try { if (titleRef.current) titleRef.current.focus({ preventScroll: true }); } catch (e) {} }, [step]);
    useEffect(() => { const h = e => { if (e.key !== 'Escape' || e.defaultPrevented) return; if (document.querySelector('#studio-root [role="alertdialog"], #studio-root [role="dialog"][aria-modal="true"]')) return; const ae = document.activeElement; if (ae && ae.closest && ae.closest('.st-wiz')) return; e.preventDefault(); onCancel(); }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [onCancel]);
    return html`<div class="st-wiz" onKeyDown=${keys} role="region" aria-label="Create a project">
      <div class="st-wiz-top"><div><span class="st-eyebrow-n">New project</span><h2 class="st-wiz-title" tabIndex="-1" ref=${titleRef}>${steps[step][1]}</h2></div><button class="ov-link" onClick=${onCancel}>Cancel</button></div>
      <ol class="st-wiz-steps" aria-label="Steps">${steps.map(([l], i) => html`<li key=${l} class=${i < step ? 'done' : i === step ? 'on' : ''}><button disabled=${i > step} onClick=${() => i < step && setStep(i)} aria-current=${i === step ? 'step' : undefined}><span class="st-wiz-n">${i < step ? html`<${Icon} n="check" size=${12} />` : i + 1}</span>${l}</button></li>`)}</ol>
      <div class="st-wiz-body" key=${'s' + step}>
        ${step === 0 ? html`<div class="st-wiz-start">
          <div class="st-buildq"><span class="st-lbl" id="st-buildq-l">How do you want to build this?</span>
            <div class="st-builds" role="radiogroup" aria-labelledby="st-buildq-l">${BUILDS.map(([k, l, t, chip, ic], i) => html`<button key=${k} role="radio" aria-checked=${build === k} data-build=${k} class=${'st-type st-build' + (build === k ? ' on' : '')} style=${{ '--i': i }} onClick=${() => setBuild(k)}><span class="st-type-ic"><${Icon} n=${ic} size=${20} /></span><b>${l}</b><span>${t}</span><span class="st-mini-chip">${chip}</span></button>`)}</div></div>
          <div class="st-cpick">
          <label class="st-search"><${Icon} n="search" size=${15} /><input class="st-in" value=${q} placeholder="Search clients and campaigns" aria-label="Search clients" onInput=${e => setQ(e.target.value)} /></label>
          <div class="st-clients" role="radiogroup" aria-label="Client">${!info ? html`<div class="ov-dim">Reading the clients...</div>` : shown.map((c, i) => html`<button key=${c.id} role="radio" aria-checked=${ns === c.id} class=${'st-client-card' + (ns === c.id ? ' on' : '')} style=${{ '--i': i, '--c': c.accent }} onClick=${() => { setNs(c.id); if (onClient) onClient(c.id); }}>
            <${ClientLogo} c=${c} /><span class="st-client-main"><b>${c.name}</b>${c.test ? html`<span class="st-mini-chip st-test-chip">test client: nothing reaches a live client</span>` : null}<span class="st-client-camps">${c.campaigns.length ? c.campaigns.slice(0, 3).map(x => html`<span key=${x.id} class="st-mini-chip" title=${x.name}>${x.name}</span>`) : html`<span class="ov-dim">no campaign in the kit</span>`}${c.campaigns.length > 3 ? html`<span class="ov-dim">+${c.campaigns.length - 3}</span>` : null}</span>
            <span class="ov-dim st-client-act">${c.last ? 'Last: ' + c.last.title + ', ' + ago(c.last.updated) + ' ago' : 'No projects yet'}${c.projects ? ' - ' + c.projects + ' project' + (c.projects === 1 ? '' : 's') : ''}</span></span></button>`)}</div>
          ${client ? html`<div class="st-knowprep" role="status" aria-live="polite"><span class=${'st-knowprep-dot' + (inv ? ' ok' : '')} aria-hidden="true"></span>${!inv ? 'Preparing ' + client.name + '\'s knowledge...' : inv.error ? 'Knowledge not read: ' + inv.error : html`<span><b>${client.name}'s knowledge is ready.</b> ${usable.length ? usable.map(u => u.n + ' ' + u.kind).join(' - ') : 'Nothing on file yet: the brief carries everything.'}${(inv.notRetrieved || []).length ? html` <span class="ov-dim">(${inv.notRetrieved.length} stored item${inv.notRetrieved.length === 1 ? '' : 's'} not used: see Brand)</span>` : null}</span>`}</div>` : null}
        </div>
          <div class="st-wiz-what"><span class="st-lbl">The brief: paste it, type it, or add the material</span>
            <${MaterialComposer} client=${client} kit=${kit} text=${text} setText=${setText} kind=${kind} setKind=${setKind} items=${items} setItems=${setItems} busy=${busy} /></div>
          <div class="st-infer" role="group" aria-label="Type of work"><span class="st-infer-read">${typeTouched ? html`Type of work: <b>${(TYPES.find(t => t[0] === type) || [])[1] || type}</b> <span class="ov-dim">(your choice)</span>` : inferred ? html`Axiom reads this as <b>${(TYPES.find(t => t[0] === type) || [])[1] || type}</b> <span class="ov-dim">(from the brief; change it if it is wrong)</span>` : html`<span class="ov-dim">Axiom will read the type of work from the brief; or choose it:</span>`}</span>
            <div class="st-types mini" role="radiogroup" aria-label="Project type">${TYPES.map(([k, l, t]) => html`<button key=${k} role="radio" aria-checked=${type === k} class=${'st-type mini' + (type === k ? ' on' : '')} title=${t} onClick=${() => setType(k)}>${l}</button>`)}</div></div>
        </div>` : null}
        ${step === 1 ? html`<div class="st-cmode">
          <div class="st-cmodes" role="radiogroup" aria-label="Campaign context">${[['existing', 'Select existing campaign', 'Work inside one of ' + (client ? client.name : 'the client') + '\'s campaigns: its marks, facts and tone apply', 'flag'], ['new', 'Create new campaign', 'Start a campaign in the brand kit for this work', 'plus'], ['standalone', 'Standalone', 'No campaign: the client\'s own identity and facts only', 'square'], ['detect', 'Let Axiom detect', 'Axiom reads the brief and recommends a campaign; you decide', 'sparkle']].map(([k, l, t, ic], i) => html`<button key=${k} role="radio" aria-checked=${cmode === k} class=${'st-type' + (cmode === k ? ' on' : '')} style=${{ '--i': i }} disabled=${k === 'existing' && kit && !camps.length} onClick=${() => setCmode(k)}><span class="st-type-ic"><${Icon} n=${ic} size=${20} /></span><b>${l}</b><span>${k === 'existing' && kit && !camps.length ? 'This client has no campaign in its kit yet' : t}</span></button>`)}</div>
          ${cmode === 'existing' ? html`<div class="st-camps" role="radiogroup" aria-label="Campaign">${camps.map((c, i) => html`<button key=${c.id} role="radio" aria-checked=${camp === c.id} class=${'st-camp' + (camp === c.id ? ' on' : '')} style=${{ '--i': i }} onClick=${() => setCamp(c.id)}><b>${c.name}</b><span class="ov-dim">${c.notes || c.tone || 'No notes in the kit'}</span><span class="st-mini-chip">${c.logoPolicy === 'wordmark' ? 'carries its wordmark' : c.logoPolicy === 'both' ? 'logo and wordmark' : c.logoPolicy === 'none' ? 'no mark' : 'client logo'}</span></button>`)}</div>` : null}
          ${cmode === 'new' ? html`<div class="st-newcamp"><label><span class="st-lbl">Campaign name</span><input class="st-in" value=${ncName} onInput=${e => setNcName(e.target.value)} placeholder="e.g. Regional jobs 2026" aria-label="Campaign name" /></label><label><span class="st-lbl">What it is for</span><textarea class="st-ta" rows="3" value=${ncDesc} onInput=${e => setNcDesc(e.target.value)} placeholder="The argument, the audience, the period" aria-label="Campaign description"></textarea></label><div class="ov-dim">The campaign is added to ${client ? client.name : 'the client'}'s brand kit when the project is created (a recorded kit revision). Its marks and facts can be added in Brand.</div></div>` : null}
          ${cmode === 'detect' ? html`<div class="ov-dim st-pad">Axiom will compare the brief with ${camps.length ? camps.map(c => c.name).join(', ') : 'the kit\'s campaigns'} and recommend one, with its confidence. Use it or keep the work standalone: nothing is assumed.</div>` : null}
        </div>` : null}
        ${step === 2 ? html`<div class="st-wiz-brief">
          <div class="st-wiz-meta"><label class="st-wiz-titlein"><span class="st-lbl">Project name</span><input class="st-in" value=${title} onInput=${e => setTitle(e.target.value)} placeholder="Named from the brief if left empty" aria-label="Project name" /></label>
            <div><span class="st-lbl">Deliverable</span><div class="st-seg">${[['set', 'Coordinated set'], ['visual', 'One visual'], ['copy', 'Copy only']].map(([k, l]) => html`<button key=${k} class=${'st-segbtn' + (deliverable === k ? ' on' : '')} aria-pressed=${deliverable === k} onClick=${() => setDeliverable(k)}>${l}</button>`)}</div></div>
            ${deliverable === 'visual' ? html`<div><span class="st-lbl">Channel</span><div class="st-seg" role="radiogroup" aria-label="Channel for the one visual">${Object.keys(CHANNELS).map(k => html`<button key=${k} role="radio" aria-checked=${one === k} class=${'st-segbtn' + (one === k ? ' on' : '')} onClick=${() => setOne(k)}>${CHANNELS[k].label}</button>`)}</div></div>` : null}
            ${deliverable !== 'visual' ? html`<div><span class="st-lbl">Channels</span><div class="st-seg">${Object.keys(CHANNELS).map(k => html`<button key=${k} class=${'st-segbtn' + ((chs || []).indexOf(k) >= 0 ? ' on' : '')} aria-pressed=${(chs || []).indexOf(k) >= 0} onClick=${() => { chsTouched.current = true; setChs((chs || []).indexOf(k) >= 0 ? (chs || []).filter(x => x !== k) : (chs || []).concat([k])); }}>${CHANNELS[k].label}</button>`)}</div></div>` : null}</div>
          <div class="st-wiz-recap" role="status"><span class="st-lbl">Recap</span><span>${build === 'express' ? 'Express build (Brief, Make, Ship); ' : 'Detailed build (seven steps); '}${client ? client.name : ''}${cmode === 'existing' && camp ? ' - ' + ((camps.find(c => c.id === camp) || {}).name || camp) : cmode === 'new' ? ' - new campaign ' + ncName.trim() : cmode === 'standalone' ? ' - standalone' : cmode === 'detect' ? ' - campaign detected from the brief' : ''}; ${(TYPES.find(t => t[0] === type) || [])[1] || type}${typeTouched ? '' : ' (Axiom\'s reading)'}; ${deliverable === 'visual' ? 'one visual for ' + CHANNELS[one].label : (deliverable === 'copy' ? 'copy only for ' : 'a coordinated set for ') + ((chs || []).filter(c => CHANNELS[c]).map(c => CHANNELS[c].label).join(', ') || 'no channel yet')}; ${hasMaterial ? (items.length ? items.length + ' item' + (items.length === 1 ? '' : 's') + ' of material' : '') + (text.trim().length >= 20 ? (items.length ? ' and ' : '') + 'a written brief' : '') : 'no material yet: create it and add the material on the Brief'}</span></div>
        </div>` : null}
      </div>
      <div class="st-wiz-foot">
        ${step > 0 ? html`<button class="btn sm ghost" onClick=${() => setStep(step - 1)}><${Icon} n="back" size=${14} /> Back</button>` : html`<span></span>`}
        <span class="ov-dim">${step === 0 ? (!build ? 'Choose Express or Detailed' : !client ? 'Choose the client' : hasMaterial ? client.name + ': the brief is in' : client.name + ': add the brief now or on the Brief later') : step === 1 ? (cmode ? { existing: camp ? 'Inside ' + ((camps.find(c => c.id === camp) || {}).name || camp) : 'Choose the campaign', new: 'A new campaign in the kit', standalone: 'Standalone', detect: 'Axiom will recommend a campaign' }[cmode] : 'Choose the campaign context') : 'Analysing is one model call (at most ' + (K.costCeil ? K.costCeil('analyse') : 3) + ' requests with retries, more for each uploaded file it must read first); nothing else is spent until you choose'}</span>
        ${step < 2 ? html`<button class="btn sm" disabled=${!can} onClick=${next}>Next <${Icon} n="arrow" size=${14} /></button>`
          : html`<span class="st-wiz-go"><button class="btn sm ghost" disabled=${!!busy || (deliverable !== 'visual' && !(chs || []).length)} onClick=${() => make(false)}>Create without analysing</button><button class="btn sm" disabled=${!!busy || noClaude || !hasMaterial || (deliverable !== 'visual' && !(chs || []).length)} title=${noClaude ? NO_CLAUDE : !hasMaterial ? 'Write, paste, link or upload the brief first' : ''} onClick=${() => make(true)}>Create and analyse <span class="ov-dim">(1 model call)</span></button></span>`}
      </div>
    </div>`;
  }

  /* ------------------------------------------------------------ the brief workspace and Axiom's understanding */
  function UnderstandingReview({ p, it, client, kit, ro, busy, onConfirm, onCampaign, onAgain, wf, express }) {
    const a = (p.brief || {}).analysis || {}; const sit = it.situation || {}; const u = it.understanding || {}; const cmp = it.comparison || {};
    const [showParas, setShowParas] = useState(false);
    const camps = ((kit && kit.campaigns) || []); const c = it.campaign || {};
    const topicsBy = r => (it.topics || []).filter(t => t.relevance === r);
    const st = (wf && wf.steps && wf.steps.brief) || {}; const reviewed = st.state === 'complete';
    const cl = it.claims || []; const L = (label, list) => (list || []).length ? html`<div class="st-cmp-row"><span class="st-lbl">${label}</span><ul class="st-ul">${list.map((x, i) => html`<li key=${i}>${x}</li>`)}</ul></div>` : null;
    const detect = (c.id && c.id !== p.campaign) || (c.ambiguous && (c.candidates || []).length && !p.campaign && !(p.brief || {}).campaignConfirmed);   // S29 (PR3): a decision taken closes the question
    return html`<div class="st-under" aria-label="Axiom Understanding">
      <div class="st-under-head"><div><span class="st-eyebrow-n">Axiom Understanding</span><h3>${it.summary || 'What Axiom read in the material'}</h3></div>
        <div class="st-under-chips"><${Chip}>${INPUT_WORD[(it.input || {}).type] || 'Material'}</${Chip}>${u.urgency ? html`<${Chip} kind=${u.urgency.v === 'critical' || u.urgency.v === 'high' ? 'warn' : ''}>urgency ${u.urgency.v}</${Chip}>` : null}<${Chip} kind=${sit.respond === 'no' ? 'bad' : sit.respond === 'monitor' ? 'warn' : 'ok'}>${sit.respond === 'no' ? 'recommends not responding' : sit.respond === 'monitor' ? 'monitor' : 'respond'}</${Chip}><span class="ov-dim">${(it.sources || [it.source]).length} source${(it.sources || [it.source]).length === 1 ? '' : 's'}, ${it.paragraphs} paragraphs</span></div></div>
      <div class="st-sit" role="group" aria-label="The situation">
        <div><span class="st-lbl">What happened</span><p>${sit.what || '-'}</p></div>
        <div><span class="st-lbl">Why it matters to ${client ? client.name : 'the client'}</span><p>${sit.whyItMatters || '-'}</p></div>
        <div><span class="st-lbl">Should ${client ? client.name : 'the client'} respond?</span><p><b>${sit.respond === 'no' ? 'No.' : sit.respond === 'monitor' ? 'Watch it, not yet.' : 'Yes.'}</b> ${sit.why || ''}</p></div>
      </div>
      ${it.intelSummary ? html`<div class="st-intel-sum"><span class="st-lbl">Creative Intelligence Summary</span><p>${it.intelSummary}</p></div>` : null}
      ${detect || (p.brief || {}).campaignMode === 'detect' ? html`<div class=${'st-detect' + (detect ? '' : ' none')} role="group" aria-label="Campaign detection">${c.id ? html`<span><${Icon} n="sparkle" size=${16} /> <b>Axiom detected ${c.name}</b> <${Chip} kind=${c.confidence >= 0.7 ? 'ok' : 'warn'}>${Math.round((c.confidence || 0) * 100)}% match</${Chip}> <span class="ov-dim">${c.why}</span></span>${!ro ? (p.campaign === c.id ? html`<${Chip} kind="ok">in use</${Chip}>` : html`<span class="st-detect-acts"><button class="btn sm" disabled=${!!busy} onClick=${() => onCampaign(c.id)}>Use campaign</button><button class="btn sm ghost" disabled=${!!busy} onClick=${() => onCampaign('', true)}>Keep standalone</button></span>`) : null}` : c.ambiguous && (c.candidates || []).length ? html`<span><b>Which campaign is this for?</b> <span class="ov-dim">The reading cannot tell: ${c.candidates.map(x => x.name + ' ' + Math.round(x.confidence * 100) + '%').join(', ')}. You decide; nothing is applied until you do.</span></span>${!ro ? html`<span class="st-detect-acts">${c.candidates.map(x => html`<button key=${x.id} class="btn sm ghost" disabled=${!!busy} onClick=${() => onCampaign(x.id)}>Use ${x.name}</button>`)}<button class="btn sm ghost" disabled=${!!busy} onClick=${() => onCampaign('', true)}>Keep standalone</button></span>` : null}` : html`<span class="ov-dim">No campaign of ${camps.length} matched${c.why ? ': ' + c.why : ''}; the work stays standalone.</span>`}</div>` : null}
      ${(it.topics || []).length ? html`<div class="st-topics" role="group" aria-label="Topics and issues">${[['high', 'Highly relevant'], ['potential', 'Potentially relevant'], ['not', 'Not relevant']].map(([r, l]) => html`<div key=${r} class=${'st-topic-col ' + r}><span class="st-lbl">${l}</span>${topicsBy(r).length ? html`<ul class="st-ul">${topicsBy(r).map((t, i) => html`<li key=${i}><b>${t.name}</b>${t.issue ? html` <${Chip}>${t.issue}</${Chip}>` : null}<div class="ov-dim">${t.why}</div>${t.evidence && t.issue ? html`<div class="ov-dim st-topic-ev" data-topic-ev=${t.evidence.by}>${t.evidence.paragraphs.length ? 'the ' + (t.evidence.by === 'trigger' ? 'Sentinel trigger' : 'collection matcher') + ' for this issue fired in ' + t.evidence.paragraphs.join(', ') : t.evidence.unsupported ? 'judged high by the reading, but no paragraph fires this issue\'s matcher' : 'judged by the reading; no paragraph fires this issue\'s matcher'}</div>` : null}</li>`)}</ul>` : html`<div class="ov-dim">none</div>`}</div>`)}</div>` : null}
      <div class="st-under-grid">
        <details class="st-und"><summary><span class="st-lbl">Understanding (${Object.keys(u).length} fields)</span> <span class="ov-dim">each stated, inferred or from what Axiom knows</span></summary>
          <table class="ov-table st-und-table"><tbody>${Object.keys(FIELD_WORD).filter(k => u[k]).map(k => html`<tr key=${k}><th scope="row">${FIELD_WORD[k]}</th><td>${u[k].v}</td><td><${Chip} kind=${u[k].basis === 'stated' ? 'ok' : u[k].basis === 'knowledge' ? '' : 'warn'}>${BASIS_WORD[u[k].basis] || u[k].basis}</${Chip}></td></tr>`)}</tbody></table></details>
        <details class="st-cmp"><summary><span class="st-lbl">Compared with what Axiom knows</span> <span class="ov-dim">${[(cmp.gaps || []).length ? cmp.gaps.length + ' gap' + (cmp.gaps.length === 1 ? '' : 's') : '', (cmp.contradicts || []).length ? cmp.contradicts.length + ' contradiction' + (cmp.contradicts.length === 1 ? '' : 's') : ''].filter(Boolean).join(' / ') || 'new, known, supporting, contradicting'}</span></summary>
          <div class="st-cmp-grid">${L('New', cmp.new)}${L('Already known', cmp.known)}${L('Supports', cmp.supports)}${L('Contradicts', cmp.contradicts)}${L('Messaging gaps', cmp.gaps)}${L('Missing context', cmp.missingContext)}${L('How the brief could be better', cmp.briefImprovements)}</div>
          <div class="st-know"><span class="st-lbl">Knowledge retrieved</span>${Object.keys(KNOW_WORD).map(k => ((it.knowItems || {})[k] || []).length ? html`<div key=${k}><b>${KNOW_WORD[k]}</b> ${it.knowItems[k].map(x => html`<span key=${x.id} class="st-know-item" title=${x.why || ''}><span class="ov-dim">${x.id}</span> ${x.label}</span>`)}</div>` : null)}</div></details>
      </div>
      ${cl.length ? html`<div class="st-an-sec"><span class="st-lbl">Claims against the approved facts</span><ul class="st-ul">${cl.map((x, i) => { const w = CLAIM_WORD[x.status] || ['', x.status]; return html`<li key=${i}><${Chip} kind=${w[0]}>${w[1]}</${Chip}> ${x.text}${x.p ? html` <span class="ov-dim">(${x.p})</span>` : null}</li>`; })}</ul></div>` : null}
      ${(it.risks || []).length || (it.gaps || []).length ? html`<div class="st-an-grid">${(it.risks || []).length ? html`<div class="st-an-card"><span class="st-lbl">Risks</span><ul class="st-ul">${it.risks.map((x, i) => html`<li key=${i}>${x}</li>`)}</ul></div>` : null}${(it.gaps || []).length ? html`<div class="st-an-card"><span class="st-lbl">Gaps</span><ul class="st-ul">${it.gaps.map((x, i) => html`<li key=${i}>${x}</li>`)}</ul></div>` : null}</div>` : null}
      <div class="st-an-sec"><button class="st-tools-toggle" aria-expanded=${showParas} onClick=${() => setShowParas(!showParas)}><span class="st-lbl">What was kept and what was set aside (${(it.relevant || []).length} / ${(it.filtered || []).length})</span><span aria-hidden="true">${showParas ? '-' : '+'}</span></button>
        ${showParas ? html`${it.relevance ? html`<div class="ov-dim st-rel-counts">The pre-pass anchored ${it.relevance.anchored} of ${it.relevance.anchored + it.relevance.unanchored} paragraphs to a client issue, entity, campaign term or the client's name${it.relevance.keptByReason ? '; ' + it.relevance.keptByReason + ' kept on the reading\'s stated reason alone' : ''}${it.relevance.demoted ? '; ' + it.relevance.demoted + ' the reading kept without a reason ' + (it.relevance.demoted === 1 ? 'was' : 'were') + ' set aside' : ''}.</div>` : null}<table class="ov-table st-an-paras"><thead><tr><th>Paragraph</th><th>Read as</th><th>Why</th><th>Evidence</th></tr></thead><tbody>${(it.relevant || []).map(x => html`<tr key=${'k' + x.p} data-p=${x.p}><td><span class="ov-dim">${x.p}</span> ${x.text}</td><td><${Chip} kind="ok">kept</${Chip}></td><td>${x.why}</td><td><${K.RelEvidence} x=${x} /></td></tr>`)}${(it.filtered || []).map(x => html`<tr key=${'f' + x.p} data-p=${x.p}><td><span class="ov-dim">${x.p}</span> ${x.text}</td><td><${Chip}>set aside</${Chip}></td><td>${x.why}</td><td><${K.RelEvidence} x=${x} /></td></tr>`)}</tbody></table>` : null}</div>
      ${!ro ? html`<div class="st-stepbar" role="group" aria-label="Review the understanding">
        <div><b>${reviewed ? 'Understanding confirmed.' : st.why === 'campaign_changed' ? 'The campaign changed after this reading.' : 'Does Axiom have this right?'}</b><span class="ov-dim">${reviewed ? 'The objectives come from this reading.' : st.why === 'campaign_changed' ? 'Analyse again so relevance and the strategy follow the new campaign, or keep this reading.' : express ? 'This is the reading the plan above is built on: confirming the plan confirms it. If it is wrong, add material and analyse again.' : 'Confirm it to choose the objectives, or add material and analyse again.'}</span></div>
        <div class="st-stepbar-acts"><button class="btn sm ghost" disabled=${!!busy} onClick=${onAgain}><${Icon} n="refresh" size=${13} /> ${st.why === 'campaign_changed' ? 'Analyse again' : 'Add material and analyse again'}</button>${!reviewed && !(express && st.why !== 'campaign_changed') ? html`<button class="btn sm" disabled=${!!busy} onClick=${onConfirm}>${st.why === 'campaign_changed' ? 'Keep this reading' : 'Confirm and continue to Objectives'} <${Icon} n="arrow" size=${14} /></button>` : null}</div>
      </div>` : null}
    </div>`;
  }
  /* ------------------------------------------------------------ the Express build: the plan, confirmed once */
  /** In an express project the reading, the objective with its key message, the response strategy and the campaign are one
      decision on one page. Axiom's recommendation is selected already and says so; each part can be changed here; one button
      confirms them all (one request, nothing spent) and asks for the creative directions (one model call, stated on the button).
      Not responding stays a decision with its reason, and the campaign is asked for when the kit leaves it open. */
  function ExpressPlan({ p, kit, client, busy, wf, prov, onConfirm, onNoResponse, onRespond, onGoMake }) {
    const it = p.intel || {}; const i0 = (p.brief || {}).intel || {}; const sel = i0.selected || {}; const rec = it.recommendation || {}; const ro = !canWrite() || p.readOnly;
    const objs = it.objectives || []; const strats = (it.strategies || []).filter(s => s.kind !== 'none'); const noneS = (it.strategies || []).find(s => s.kind === 'none');
    const recStrat = (strats.find(s => s.id === rec.strategy) || strats.find(s => s.recommended) || strats[0] || {}).id || '';
    const [obj, setObj] = useState(sel.objective ? sel.objective.id : rec.objective || (objs[0] || {}).id || '');
    const O = objs.find(o => o.id === obj) || null; const msgs = (O && O.messages) || [];
    const [msg, setMsg] = useState(sel.message ? sel.message.id : '');
    const M = msgs.find(m => m.id === msg) || msgs.find(m => m.id === rec.message) || msgs[0] || null;
    const [strat, setStrat] = useState(sel.strategy ? sel.strategy.id : recStrat);
    const S0 = strats.find(s => s.id === strat) || null;
    const c = it.campaign || {}; const kitCamps = ((kit && kit.campaigns) || []).filter(x => x && x.active !== false);
    const undecided = !p.campaign && !(p.brief || {}).campaignConfirmed && (!!c.ambiguous || kitCamps.length > 1);
    const offer = !!(c.id && c.id !== (p.campaign || ''));
    const [campPick, setCampPick] = useState(null);
    const steps = (wf && wf.steps) || {}; const done = (steps.strategy || {}).state === 'complete' && !(steps.strategy || {}).noResponse;
    const [edit, setEdit] = useState(false);
    const conf = i0.confirmed || {}; const same = done && (conf.objectives || {}).objective === obj && (conf.objectives || {}).message === (M || {}).id && (conf.strategy || {}).strategy === strat && campPick == null;
    const recNo = (it.situation || {}).respond === 'no' || !!(noneS && noneS.recommended);
    const noClaude = !!(prov && prov.claude === false); const sit = it.situation || {};
    const body = () => Object.assign({ objective: obj, message: (M || {}).id, strategy: strat }, campPick != null ? { campaign: campPick } : {});
    const tag = on => on ? html`<${Chip} kind="ok">Axiom's pick</${Chip}>` : html`<${Chip}>your choice</${Chip}>`;
    if (i0.noResponse) return html`<section class="st-xplan decided" aria-label="The plan"><div class="st-decided" role="status"><${Icon} n="archive" size=${18} /><div><b>The team decided not to respond.</b> <span class="ov-dim">${i0.noResponse.reason}</span></div>${!ro ? html`<button class="btn sm ghost" disabled=${!!busy} onClick=${onRespond}>Respond after all</button>` : null}</div></section>`;
    if (done && !edit) return html`<section class="st-xplan confirmed" aria-label="The plan" data-plan="confirmed"><div class="st-xplan-done" role="status"><${Icon} n="check" size=${18} /><div><b>Plan confirmed.</b> <span class="ov-dim">${(sel.objective || {}).title || ''}${sel.strategy ? ' - ' + (STRAT_WORD[sel.strategy.kind] || sel.strategy.kind) : ''}</span></div>${!ro ? html`<button class="ov-link" onClick=${() => setEdit(true)}>Change the plan</button>` : null}${!ro && (steps.directions || {}).state === 'not_started' ? html`<button class="btn sm st-xplan-go" disabled=${!!busy || noClaude} title=${noClaude ? 'Claude is not configured on the worker' : 'One model call proposes the creative directions built on this plan'} onClick=${() => onConfirm(null, true)}><${Icon} n="sparkle" size=${14} /> Propose directions <span class="st-cost">1 model call</span></button>` : (steps.directions || {}).state && (steps.directions || {}).state !== 'locked' && onGoMake ? html`<button class="btn sm ghost" onClick=${onGoMake}>Go to Make <${Icon} n="arrow" size=${14} /></button>` : null}</div></section>`;
    return html`<section class="st-xplan" aria-label="The plan" data-plan=${done ? 'editing' : 'open'}>
      <div class="st-xplan-h"><div><span class="st-eyebrow-n">The plan</span><h3>${done ? 'Change the plan' : 'Confirm the plan once'}</h3></div><span class="ov-dim">Axiom's recommendation is selected. Change any part, then confirm them together: nothing is spent by confirming.</span></div>
      <p class="st-xplan-sit"><b>${sit.respond === 'no' ? 'Axiom recommends not responding.' : sit.respond === 'monitor' ? 'Axiom would watch this, not answer yet.' : 'Axiom recommends responding.'}</b> ${sit.why || it.summary || ''}</p>
      ${recNo && !ro ? html`<div class="st-warnbar" role="note"><${Icon} n="alert" size=${16} /> <span>Not responding is a decision with its reason, recorded for the client's memory. Or choose a strategy below and respond.</span><button class="btn sm ghost" disabled=${!!busy || !O || !M} onClick=${() => onNoResponse({ objective: obj, message: (M || {}).id })}>Record: no response</button></div>` : null}
      <div class="st-xplan-grid">
        <label class="st-xplan-row"><span class="st-lbl">Objective ${tag(obj === (rec.objective || (objs[0] || {}).id))}</span>
          <select class="st-in" value=${obj} disabled=${ro || !!busy} aria-label="Objective" onChange=${e => { setObj(e.target.value); setMsg(''); }}>${objs.map(o => html`<option key=${o.id} value=${o.id}>${o.rank}. ${o.title}${rec.objective === o.id ? ' (recommended)' : ''}</option>`)}</select>
          <span class="ov-dim">${O ? O.why : 'The analysis proposed no objective: add material and analyse again.'}</span></label>
        <label class="st-xplan-row"><span class="st-lbl">Key message ${tag(!!M && (M.id === rec.message || (!msgs.some(m => m.id === rec.message) && M === msgs[0])))}</span>
          <select class="st-in" value=${(M || {}).id || ''} disabled=${ro || !!busy || !O} aria-label="Key message" onChange=${e => setMsg(e.target.value)}>${msgs.map(m => html`<option key=${m.id} value=${m.id}>${m.primary}${rec.message === m.id ? ' (recommended)' : ''}</option>`)}</select>
          <span class="ov-dim">${M ? [M.supporting, M.cta ? 'Call to action: ' + M.cta : ''].filter(Boolean).join(' ') : ''}${M && M.banned ? html` <${Chip} kind="bad">uses "${M.banned}"</${Chip}>` : null}</span></label>
        <label class="st-xplan-row"><span class="st-lbl">How to respond ${tag(strat === recStrat)}</span>
          <select class="st-in" value=${strat} disabled=${ro || !!busy} aria-label="Response strategy" onChange=${e => setStrat(e.target.value)}>${strats.map(s => html`<option key=${s.id} value=${s.id}>${STRAT_WORD[s.kind] || s.kind}${s.id === recStrat ? ' (recommended)' : ''}</option>`)}</select>
          <span class="ov-dim">${S0 ? [S0.message, S0.audience ? 'For ' + S0.audience + '.' : '', S0.risk ? 'Risk: ' + S0.risk : ''].filter(Boolean).join(' ') : 'The analysis proposed no response strategy.'}</span></label>
        ${undecided || offer || p.campaign ? html`<label class="st-xplan-row"><span class="st-lbl">Campaign ${undecided && campPick == null ? html`<${Chip} kind="warn">your decision</${Chip}>` : null}</span>
          <select class="st-in" value=${campPick != null ? (campPick || '__none') : (p.campaign || (undecided ? '' : '__none'))} disabled=${ro || !!busy} aria-label="Campaign" onChange=${e => setCampPick(e.target.value === '__none' ? '' : e.target.value)}>${undecided && campPick == null ? html`<option value="">Choose the campaign...</option>` : null}${kitCamps.map(k => html`<option key=${k.id} value=${k.id}>${k.name || k.id}${c.id === k.id ? ' (Axiom\'s match, ' + Math.round((c.confidence || 0) * 100) + '%)' : ''}</option>`)}<option value="__none">Standalone (the client's own identity and facts only)</option></select>
          <span class="ov-dim">${undecided && campPick == null ? (c.question || 'The kit has ' + kitCamps.length + ' campaigns and none is chosen: the marks, facts and tone follow this choice, so it is yours.') : offer && campPick == null ? 'Axiom matched ' + c.name + '; the project keeps ' + (p.campaign ? 'its campaign' : 'standalone') + ' unless you change it.' : 'The campaign\'s marks, facts and tone apply.'}</span></label>` : null}
      </div>
      ${!ro ? html`<div class="st-stepbar"><div><b>${same ? 'This is the confirmed plan.' : !O || !M || !S0 ? 'The plan is not complete' : undecided && campPick == null ? 'Choose the campaign, or keep it standalone' : 'One confirmation covers the reading, the objective, the message and the strategy'}</b><span class="ov-dim">${done ? 'A change asks what to do with work already built on the earlier plan; nothing is deleted.' : 'Then Axiom proposes creative directions built on it: one model call. Choosing one writes the copy.'}</span></div>
        <div class="st-stepbar-acts">${done ? html`<button class="ov-link" onClick=${() => setEdit(false)}>Cancel</button>` : null}<button class="btn sm ghost" disabled=${!!busy || !O || !M || !S0 || same || (undecided && campPick == null)} onClick=${() => onConfirm(body(), false).then(ok => { if (ok) setEdit(false); })}>Confirm only</button><button class="btn sm st-xplan-go" disabled=${!!busy || noClaude || !O || !M || !S0 || (undecided && campPick == null)} title=${noClaude ? 'Claude is not configured on the worker: confirm the plan now and ask for directions once it is' : undecided && campPick == null ? 'Choose the campaign, or keep it standalone, first' : 'Confirms the plan (nothing spent), then one model call proposes the creative directions'} onClick=${() => onConfirm(same ? null : body(), true).then(ok => { if (ok) setEdit(false); })}><${Icon} n="sparkle" size=${14} /> ${same ? 'Propose directions' : 'Confirm and propose directions'} <span class="st-cost">1 model call</span></button></div></div>` : null}
    </section>`;
  }
  /* P51 (Phase 3): what blocks the work, stated before anything is spent - the brief check's blocking and mandatory gaps and the
     brand workspace's blocking items, each with the one action it needs. Preferred gaps are left to the brief form below. */
  const GAP_ACT = { campaign_unconfirmed: ['Choose the campaign', 'campaign'], campaign_unknown: ['Choose the campaign', 'campaign'], mark_missing: ['Open Brand', 'brand'], logo_missing: ['Open Brand', 'brand'], wordmark_missing: ['Open Brand', 'brand'], facts_expired: ['Confirm in Brand', 'brand'], objective_missing: ['Fill in the brief', 'brief-details'], message_missing: ['Fill in the brief', 'brief-details'] };
  function GapsFirst({ p, ro, onGo, onCampaign, kit }) {
    const [c, setC] = useState(null);
    const sig = [p.id, p.campaign || '', p.revision || 0].join('|');
    useEffect(() => { let live = true; call('/studio/brief/check?project=' + encodeURIComponent(p.id)).then(d => { if (live) setC(d); }).catch(() => { if (live) setC(null); }); return () => { live = false; }; }, [sig]);
    if (!c) return null;
    const rows = (c.gaps || []).filter(g => g.level === 'blocking' || g.level === 'mandatory' || g.code === 'facts_expired').map(g => ({ code: g.code, text: g.text, level: g.level }));
    ((c.brand || {}).blocking || []).forEach(b => { if (!rows.some(r => r.code === b.code || (r.code === 'mark_missing' && /missing$/.test(b.code)))) rows.push({ code: b.code, text: b.text, level: 'blocking', fix: b.fix }); });
    if (!rows.length) return null;
    const camps = ((kit || {}).campaigns || []).filter(x => x.active !== false);
    const act = r => { const a = GAP_ACT[r.code]; if (!a || ro) return null;
      if (a[1] === 'campaign' && camps.length && onCampaign) return html`<select class="st-in st-gap-act" aria-label="Choose the campaign" value="" onChange=${e => { if (e.target.value) onCampaign(e.target.value === '__none' ? '' : e.target.value); }}><option value="">Choose the campaign...</option>${camps.map(x => html`<option key=${x.id} value=${x.id}>${x.name || x.id}</option>`)}<option value="__none">Standalone (client-wide only)</option></select>`;
      return html`<button class="btn sm ghost st-gap-act" onClick=${() => onGo(a[1])}>${a[0]}</button>`; };
    return html`<section class="st-gaps" aria-label="Before anything is spent" data-gaps=${rows.length}><div class="st-lbl">Before anything is spent: ${rows.length} thing${rows.length === 1 ? '' : 's'} to settle</div>
      <ul class="st-ul">${rows.map(r => html`<li key=${r.code + r.text} data-gap=${r.code}><span class=${'st-pf-chip ' + (r.level === 'blocking' ? 'bad' : 'warn')}>${r.level === 'blocking' ? 'blocks' : r.level === 'mandatory' ? 'needed' : 'check'}</span> ${r.text}${act(r)}${!GAP_ACT[r.code] && r.fix ? html` <span class="ov-dim">(${r.fix})</span>` : null}</li>`)}</ul></section>`;
  }
  function BriefWorkspace({ p, client, kit, busy, wf, job, now, durations, onAnalyse, onConfirm, onCampaign, onRetry, onCancel, onGo, onSaveBrief, prov, express, onPlan, onNoResponse, onRespond }) {
    const noClaude = !!(prov && prov.claude === false);
    const ro = !canWrite() || p.readOnly; const it = p.intel && ((p.brief || {}).analysis || {}).intel === p.intel.id ? p.intel : null;
    const [again, setAgain] = useState(false);
    const [text, setText] = useState(''); const [kind, setKind] = useState('brief'); const [items, setItems] = useState([]);
    const [useSources, setUseSources] = useState(true);
    const pending = (p.sources || []).filter(s => !((p.intel || {}).sources || [(p.intel || {}).source]).some(id => id === s.id));
    const live = job && (job.state === 'queued' || job.state === 'running');
    const showCompose = !ro && (!it || again) && !live;
    const go = () => { onAnalyse({ text, kind, items, sources: useSources ? pending.map(s => s.id) : [] }).then(ok => { if (ok) { setText(''); setItems([]); setAgain(false); } }); };
    const n = items.length + (text.trim().length >= 20 ? 1 : 0) + (useSources ? pending.length : 0);
    const b = p.brief || {};
    return html`<div class="st-briefws">
      <${GapsFirst} p=${p} ro=${ro} onGo=${onGo} onCampaign=${onCampaign} kit=${kit} />
      ${job && (live || job.state === 'failed' || (job.state === 'done' && now - (job.updated || 0) < 4000)) ? html`<${ProcessingCard} job=${job} kind="analyse" now=${now} durations=${durations} onRetry=${onRetry} onCancel=${live ? onCancel : null} onChange=${() => setAgain(true)} onManual=${() => onGo('brief-details')} />` : null}
      ${showCompose ? html`<section class="st-compose-wrap" aria-label="The brief">
        <div class="st-compose-head"><h3>${it ? 'Add material and analyse again' : 'What do we need to respond to?'}</h3><span class="ov-dim">${it ? 'A new reading replaces this one for the steps that follow; directions and copy made on it stay, marked as built on the earlier reading.' : 'Everything you add is read together, against ' + (client ? client.name : 'the client') + '\'s campaigns, facts and knowledge.'}</span>${it ? html`<button class="ov-link" onClick=${() => setAgain(false)}>Close</button>` : null}</div>
        <${MaterialComposer} client=${client} kit=${kit} text=${text} setText=${setText} kind=${kind} setKind=${setKind} items=${items} setItems=${setItems} busy=${busy} />
        ${pending.length ? html`<label class="st-check st-pending"><input type="checkbox" checked=${useSources} onChange=${e => setUseSources(e.target.checked)} /> Include the ${pending.length} source${pending.length === 1 ? '' : 's'} already on the project (${pending.map(s => s.name).join(', ')})</label>` : null}
        <div class="st-stepbar"><div><b>Analyse the brief</b><span class="ov-dim">One model call reads ${n || 'the'} piece${n === 1 ? '' : 's'} of material: what happened, why it matters, what to keep, the objectives and the strategy Axiom recommends. Nothing else is spent.</span></div>
          <div class="st-stepbar-acts"><button class="btn sm" disabled=${!!busy || !n || noClaude} title=${noClaude ? 'Claude is not configured on the worker (ANTHROPIC_API_KEY): the brief is kept and is analysed once it is. Nothing is spent.' : !n ? 'Write, paste, link or upload the brief first' : 'One model call reads the material against the client (up to ' + (K.costCeil ? K.costCeil('analyse') : 3) + ' requests with retries; more for each file it must read first)'} onClick=${go}><${Icon} n="sparkle" size=${14} /> Analyse brief <span class="st-cost">1 model call</span></button></div></div>
      </section>` : null}
      ${express && it && !(live && again) ? html`<${ExpressPlan} key=${'xp:' + it.id} p=${p} kit=${kit} client=${client} busy=${busy} wf=${wf} prov=${prov} onConfirm=${onPlan} onNoResponse=${onNoResponse} onRespond=${onRespond} onGoMake=${() => onGo(((wf && wf.steps && wf.steps.directions) || {}).state === 'complete' && (p.assets || []).length ? 'design' : 'directions')} />` : null}
      ${it && !(live && again) ? html`<${UnderstandingReview} p=${p} it=${it} client=${client} kit=${kit} ro=${ro} busy=${busy} wf=${wf} express=${express} onConfirm=${onConfirm} onCampaign=${onCampaign} onAgain=${() => setAgain(true)} />` : null}
      ${!it && !showCompose && !live && ro ? html`<div class="st-empty-state"><b>No brief has been analysed yet.</b><span>A full key adds the material and analyses it.</span></div>` : null}
      <span id="st-brief-details" class="st-anchor"></span>
      ${K.BriefFields ? html`<${K.BriefFields} p=${p} busy=${busy} onSave=${onSaveBrief} />` : null}
    </div>`;
  }

  /* ------------------------------------------------------------ Objectives and Strategy */
  function ObjectivesStep({ p, busy, onConfirm, onDecision }) {
    const it = p.intel || {}; const i0 = (p.brief || {}).intel || {}; const sel = i0.selected || {}; const rec = it.recommendation || {}; const ro = !canWrite() || p.readOnly;
    const [obj, setObj] = useState(sel.objective ? sel.objective.id : rec.objective || ((it.objectives || [])[0] || {}).id || '');
    const [msg, setMsg] = useState(sel.message ? sel.message.id : rec.message || '');
    const high = (it.topics || []).filter(t => t.relevance === 'high').map(t => t.name);
    const [topics, setTopics] = useState(Array.isArray((p.brief || {}).topics) && (p.brief || {}).topics.length ? p.brief.topics : high);
    useEffect(() => { setObj(sel.objective ? sel.objective.id : rec.objective || ((it.objectives || [])[0] || {}).id || ''); setMsg(sel.message ? sel.message.id : rec.message || ''); }, [it.id]);
    const O = (it.objectives || []).find(o => o.id === obj) || null; const M = O && (O.messages || []).find(m => m.id === msg);
    const conf = (i0.confirmed || {}).objectives; const same = conf && conf.intel === it.id && conf.objective === obj && conf.message === msg && JSON.stringify((p.brief || {}).topics || []) === JSON.stringify(topics);
    const togg = t => setTopics(topics.indexOf(t) >= 0 ? topics.filter(x => x !== t) : topics.concat([t]));
    return html`<div class="st-objectives">
      <div class="st-choose3">
        <section class="st-choose-col" aria-label="Objectives"><div class="st-col-h"><span class="st-col-n">1</span><span class="st-lbl">Objective</span><span class="ov-dim">ranked by Axiom</span></div>
          ${(it.objectives || []).map((o, i) => html`<label key=${o.id} class=${'st-opt card' + (obj === o.id ? ' on' : '')} style=${{ '--i': i }}><input type="radio" name="st-obj" checked=${obj === o.id} disabled=${ro} onChange=${() => { setObj(o.id); setMsg(((o.messages || [])[0] || {}).id || ''); }} /><span><span class="st-opt-top"><b>${o.rank}. ${o.title}</b>${rec.objective === o.id ? html`<${Chip} kind="ok">recommended</${Chip}>` : null}</span><span class="st-opt-line ov-dim">${o.why}</span><${Chip}>${WORD(o.kind)}</${Chip}></span></label>`)}</section>
        <section class="st-choose-col" aria-label="Key messages"><div class="st-col-h"><span class="st-col-n">2</span><span class="st-lbl">Key message${O ? ' for ' + O.id : ''}</span></div>
          ${O ? (O.messages || []).map((m, i) => html`<label key=${m.id} class=${'st-opt card msg' + (msg === m.id ? ' on' : '')} style=${{ '--i': i }}><input type="radio" name="st-msg" checked=${msg === m.id} disabled=${ro} onChange=${() => setMsg(m.id)} /><span><span class="st-opt-top"><b>${m.primary}</b>${m.banned ? html`<${Chip} kind="bad">uses "${m.banned}"</${Chip}>` : null}${rec.message === m.id ? html`<${Chip} kind="ok">recommended</${Chip}>` : null}</span>${m.supporting ? html`<span class="st-opt-line">${m.supporting}</span>` : null}<span class="st-opt-meta">${[m.proof ? 'Proof: ' + m.proof : '', (m.evidence || []).length ? 'Evidence: ' + m.evidence.join(', ') : '', m.takeaway ? 'Takeaway: ' + m.takeaway : '', m.cta ? 'CTA: ' + m.cta : ''].filter(Boolean).join(' / ')}</span></span></label>`) : html`<div class="ov-dim">Choose an objective first.</div>`}</section>
        <section class="st-choose-col" aria-label="Topics and issues"><div class="st-col-h"><span class="st-col-n">3</span><span class="st-lbl">Topics and issues in play</span></div>
          ${(it.topics || []).filter(t => t.relevance !== 'not').map((t, i) => html`<label key=${t.name} class=${'st-opt card topic' + (topics.indexOf(t.name) >= 0 ? ' on' : '')} style=${{ '--i': i }}><input type="checkbox" checked=${topics.indexOf(t.name) >= 0} disabled=${ro} onChange=${() => togg(t.name)} /><span><span class="st-opt-top"><b>${t.name}</b><${Chip} kind=${t.relevance === 'high' ? 'ok' : ''}>${t.relevance === 'high' ? 'high' : 'potential'}</${Chip}>${t.issue ? html`<${Chip}>${t.issue}</${Chip}>` : null}</span><span class="st-opt-line ov-dim">${t.why}</span></span></label>`)}
          ${!(it.topics || []).some(t => t.relevance !== 'not') ? html`<div class="ov-dim">No topic of this client's was found in the material.</div>` : null}</section>
      </div>
      ${!ro ? html`<div class="st-stepbar sticky"><div><b>${same ? 'Objectives confirmed.' : M ? 'Objective ' + O.id + ', message ' + M.id + (topics.length ? ', ' + topics.length + ' topic' + (topics.length === 1 ? '' : 's') : '') : 'Choose an objective and a key message'}</b><span class="ov-dim">${same ? 'The strategy is chosen next.' : 'The brief\'s objective, message and call to action follow this choice; it is recorded for the engine to learn from.'}</span></div>
        <div class="st-stepbar-acts">${O ? html`<button class="ov-link" onClick=${() => onDecision('reject_objective', O.id)}>Set this objective aside</button>` : null}<button class="btn sm" disabled=${!!busy || !O || !M || same} onClick=${() => onConfirm({ objective: O.id, message: M.id, topics })}>${same ? 'Confirmed' : 'Confirm and continue to Strategy'} <${Icon} n="arrow" size=${14} /></button></div></div>` : null}
    </div>`;
  }
  function StrategyStep({ p, kit, busy, wf, job, now, durations, onConfirm, onDecision, onCampaign, onDraftStrategy, onSaveStrategy, onRetry, onGo }) {
    const it = p.intel || {}; const i0 = (p.brief || {}).intel || {}; const sel = i0.selected || {}; const ro = !canWrite() || p.readOnly;
    const strats = (it.strategies || []).filter(s => s.kind !== 'none'); const noneS = (it.strategies || []).find(s => s.kind === 'none');
    const [strat, setStrat] = useState(sel.strategy ? sel.strategy.id : ((strats.find(s => s.recommended) || strats[0] || {}).id || ''));
    const S0 = strats.find(s => s.id === strat) || null; const st = (wf && wf.steps && wf.steps.strategy) || {};
    const conf = (i0.confirmed || {}).strategy; const same = conf && conf.intel === it.id && conf.strategy === strat;
    const c = it.campaign || {}; const live = job && (job.state === 'queued' || job.state === 'running');
    // the campaign Axiom matched is decided with the strategy: chosen here, written when the strategy is confirmed
    const [campPick, setCampPick] = useState(null);
    const campNow = campPick != null ? campPick : (p.campaign || '');
    // S29 (PR2): an ambiguous reading leaves the campaign to a person; it is asked here again, before the paid directions
    const kitCamps = ((kit && kit.campaigns) || []).filter(x => x && x.active !== false);
    const undecided = !p.campaign && !(p.brief || {}).campaignConfirmed && (!!c.ambiguous || kitCamps.length > 1);
    const candidates = ((c.candidates && c.candidates.length) ? c.candidates : kitCamps).filter(k => k && k.id && k.id !== c.id);
    const dirsReady = wf && wf.steps && wf.steps.directions && (wf.steps.directions.state === 'needs_review' || wf.steps.directions.state === 'complete');
    const recNo = (it.situation || {}).respond === 'no' || (noneS && noneS.recommended);
    return html`<div class="st-strategy-step">
      ${i0.noResponse ? html`<div class="st-decided" role="status"><${Icon} n="archive" size=${18} /><div><b>The team decided not to respond.</b> <span class="ov-dim">${i0.noResponse.reason}</span></div>${!ro ? html`<button class="btn sm ghost" onClick=${() => onDecision('respond_anyway', '', true)}>Respond after all</button>` : null}</div>` : null}
      ${recNo && !i0.noResponse ? html`<div class="st-warnbar" role="note"><${Icon} n="alert" size=${16} /> <span><b>Axiom recommends not responding.</b> ${(it.situation || {}).why || ''}</span>${!ro ? html`<button class="btn sm ghost" onClick=${() => onDecision('no_response', '')}>Record: no response</button>` : null}</div>` : null}
      <div class="st-strats" role="radiogroup" aria-label="Response strategy">${strats.map((s, i) => html`<label key=${s.id} class=${'st-strat' + (strat === s.id ? ' on' : '')} style=${{ '--i': i }}><input type="radio" name="st-strat" checked=${strat === s.id} disabled=${ro || !!i0.noResponse} onChange=${() => setStrat(s.id)} />
        <span class="st-strat-top"><b>${STRAT_WORD[s.kind] || s.kind}</b>${s.recommended ? html`<${Chip} kind="ok">Axiom recommends</${Chip}>` : null}<${Chip} kind=${s.urgency === 'critical' || s.urgency === 'high' ? 'warn' : ''}>${s.urgency}</${Chip}></span>
        ${s.message ? html`<span class="st-strat-msg">${s.message}</span>` : null}
        <span class="st-strat-grid">${[['For', s.audience], ['Gains', s.benefit], ['Risk', s.risk], ['Where', (s.platforms || []).join(', ')], ['Format', s.format]].filter(x => x[1]).map(([l, v]) => html`<span key=${l}><span class="st-lbl">${l}</span>${v}</span>`)}</span></label>`)}</div>
      ${c.id || p.campaign || undecided ? html`<div class="st-campdec" role="group" aria-label="Campaign"><span class="st-lbl">Campaign</span><span>${undecided && campPick == null ? html`<b>Not chosen yet.</b> <span class="ov-dim">${c.question || (c.id ? 'Confirm the match or choose another.' : 'The kit has ' + kitCamps.length + ' campaigns and none is chosen.')} Directions wait for this choice.</span>` : campNow ? html`Inside <b>${(((kit && kit.campaigns) || []).find(x => x.id === campNow) || {}).name || campNow}</b>` : 'Standalone'}${c.id && c.id !== campNow ? html` <span class="ov-dim">- Axiom matched ${c.name} (${Math.round((c.confidence || 0) * 100)}%)</span>` : null}${campPick != null && campPick !== (p.campaign || '') ? html` <${Chip} kind="warn">set when you confirm</${Chip}>` : null}</span>${!ro && c.id && c.id !== campNow ? html`<button class="btn sm ghost" disabled=${!!busy} onClick=${() => setCampPick(c.id)}>Use ${c.name}</button>` : null}${!ro && undecided && campPick == null ? candidates.map(k => html`<button key=${k.id} class="btn sm ghost" disabled=${!!busy} onClick=${() => setCampPick(k.id)}>Use ${k.name || k.id}</button>`) : null}${!ro && (campNow || (undecided && campPick == null)) ? html`<button class="ov-link" disabled=${!!busy} onClick=${() => setCampPick('')}>Keep standalone</button>` : null}</div>` : null}
      <details class="st-cstrat"><summary><span class="st-lbl">Creative strategy (optional)</span> <span class="ov-dim">the problem, the insight and the campaign idea, as one paragraph the directions work within</span></summary>${StrategyPanel ? html`<${StrategyPanel} p=${p} onDraft=${onDraftStrategy} onSave=${onSaveStrategy} busy=${busy} />` : null}</details>
      ${job && (live || job.state === 'failed') ? html`<${ProcessingCard} job=${job} kind="direct" now=${now} durations=${durations} onRetry=${onRetry} />` : null}
      ${job && job.state === 'done' && dirsReady && st.state === 'complete' ? html`<div class="st-ready-card" role="status"><${Icon} n="check" size=${18} /><div><b>Creative Directions ready.</b> <span class="ov-dim">${(p.directions || []).filter(d => !d.archived && d.basis && wf && d.basis.strategy === (wf.basis || {}).strategy).length} built on this strategy.</span></div><button class="btn sm" onClick=${() => onGo('directions')}>View directions <${Icon} n="arrow" size=${14} /></button></div>` : null}
      ${!ro && !i0.noResponse ? html`<div class="st-stepbar sticky"><div><b>${same ? 'Strategy confirmed: ' + (STRAT_WORD[(S0 || {}).kind] || '') + '.' : S0 ? (STRAT_WORD[S0.kind] || S0.kind) + ' chosen' : 'Choose a response strategy'}</b><span class="ov-dim">${same ? 'Directions are built on the objective, the message and this strategy.' : 'Confirming opens Directions; generating them is one model call.'}</span></div>
        <div class="st-stepbar-acts">${!same ? html`<button class="btn sm ghost" disabled=${!!busy || !S0} onClick=${() => onConfirm(Object.assign({ strategy: strat }, campPick != null ? { campaign: campPick } : {}), false)}>Confirm only</button>` : null}<button class="btn sm" disabled=${!!busy || !S0 || live || (undecided && campPick == null)} title=${undecided && campPick == null ? 'Choose the campaign, or keep it standalone, first' : ''} onClick=${() => same && campPick == null ? onConfirm(null, true) : onConfirm(Object.assign({ strategy: strat }, campPick != null ? { campaign: campPick } : {}), true)}><${Icon} n="sparkle" size=${14} /> ${same ? 'Generate creative directions' : 'Confirm and generate directions'} <span class="ov-dim">(1 model call)</span></button></div></div>` : null}
    </div>`;
  }

  /* ------------------------------------------------------------ the Creative Directions board */
  /** S20: a free sketch of a direction, laid out from what it says it would draw (the worker's descriptor: medium, where the words
      sit, how much is imagery, type scale, palette words) in the client's palette by the one renderer. Image areas are drawn as
      dashed sketch boxes - nothing is generated here, and the card says so. Directions filed before S20 carry no descriptor and
      are sketched from their medium alone. */
  const SKETCH_HEX = { black: '#111418', white: '#f6f4ef', dark: '#141a20', light: '#f4f1ea', teal: '#0E6A6E', gold: '#C9A227', orange: '#E07A2E', blue: '#1F4E8C', green: '#2F6B3A', red: '#B03A2E', yellow: '#E8C547', navy: '#14213D', cream: '#F3EAD7', grey: '#5B6470', ochre: '#C08A2E', sand: '#D8C7A3', earth: '#6B4F3A', charcoal: '#2B2F33', pastel: '#E9DDEB', monochrome: '#2B2F33' };
  function dirSketch(d) {
    if (d.sketch && d.sketch.zone) return d.sketch;
    const m = d.medium || ''; return { medium: m, zone: 'bottom', image: m === 'typographic' ? 'none' : m === 'infographic' || m === 'diagram' ? 'chart' : m === 'cutout' ? 'inset' : 'full', scale: 'standard', palette: [] };
  }
  function dirPreview(d, kit, i) {
    const pal = (kit && kit.palette) || {}; const primary = /^#[0-9a-f]{6}$/i.test(pal.primary || '') ? pal.primary : '#0E6A6E';
    const sk = dirSketch(d); const hexes = (sk.palette || []).map(w => SKETCH_HEX[w]).filter(Boolean);
    const lum = h => { const n = parseInt(h.slice(1), 16); return (0.2126 * (n >> 16 & 255) + 0.7152 * (n >> 8 & 255) + 0.0722 * (n & 255)) / 255; };
    // a photograph's area is a neutral placeholder ground (never the palette, which belongs to the type and the panels)
    const ground = sk.image === 'full' ? '#2a3038' : hexes[0] || (sk.image === 'none' ? primary : i % 2 ? '#1d2630' : '#18222b'); const light = lum(ground) > 0.6;
    const ink = light ? '#111418' : '#ffffff'; const accent = hexes[1] || primary;
    const hl = d.headline || d.hook || d.title; const big = sk.scale === 'large' ? 1.3 : sk.scale === 'small' ? 0.78 : 1;
    const hs = Math.round((hl.length > 60 ? 6 : 7.6) * big * 10) / 10;
    // where the words go, and what the image takes
    const Z = { top: { x: 8, y: 8, w: 84 }, bottom: { x: 8, y: 56, w: 84 }, middle: { x: 10, y: 32, w: 80 }, left: { x: 6, y: 30, w: 44 }, right: { x: 50, y: 30, w: 44 } }[sk.zone] || { x: 8, y: 56, w: 84 };
    const layers = [];
    if (sk.image === 'full') layers.push({ id: 'image', name: 'photograph', type: 'img', role: 'region', x: 0, y: 0, w: 100, h: 100 }, { id: 'shade', type: 'shape', shape: 'rect', role: 'overlay', x: 0, y: sk.zone === 'top' ? 0 : sk.zone === 'middle' ? 25 : 45, w: 100, h: sk.zone === 'middle' ? 50 : 55, fill: '#000000', opacity: 0.45 });
    else if (sk.image === 'split') layers.push({ id: 'image', name: 'photograph', type: 'img', role: 'region', x: sk.zone === 'left' ? 50 : 0, y: sk.zone === 'left' || sk.zone === 'right' ? 0 : sk.zone === 'top' ? 50 : 0, w: sk.zone === 'left' || sk.zone === 'right' ? 50 : 100, h: sk.zone === 'left' || sk.zone === 'right' ? 100 : 50 });
    else if (sk.image === 'inset') layers.push({ id: 'image', name: 'inset', type: 'img', role: 'region', x: sk.zone === 'right' ? 8 : 56, y: sk.zone === 'top' ? 56 : 8, w: 36, h: 36 });
    else if (sk.image === 'chart') [38, 62, 48, 80].forEach((h, k) => layers.push({ id: 'bar' + k, type: 'shape', shape: 'rect', role: 'free', x: 12 + k * 18, y: (sk.zone === 'top' ? 92 : 50) - h * 0.4, w: 12, h: h * 0.4, fill: k === 3 ? accent : (light ? '#9aa3ad' : 'rgba(255,255,255,0.5)') }));
    const onImg = sk.image === 'full'; const textInk = onImg ? '#ffffff' : ink;
    layers.push(
      { id: 'k', type: 'text', role: 'free', text: String(d.title || '').toUpperCase(), x: Z.x, y: Z.y, w: Z.w, h: 5, size: 2.4, weight: 700, letterSpacing: 0.12, color: onImg ? 'rgba(255,255,255,0.8)' : light ? accent : 'rgba(255,255,255,0.78)', font: 'mono' },
      { id: 'r', type: 'shape', shape: 'rule', role: 'rule', x: Z.x, y: Z.y + 6.5, w: 14, h: 0.6, fill: onImg ? '#ffffff' : light ? accent : '#ffffff' },
      { id: 'h', type: 'text', role: 'free', text: hl, x: Z.x, y: Z.y + 10, w: Z.w, h: sk.zone === 'left' || sk.zone === 'right' ? 40 : 26, size: Math.min(hs, Z.w < 60 ? 6 : hs), weight: 800, lineHeight: 1.04, color: textInk }
    );
    return { v: 5, stage: { w: 1080, h: 1350 }, bg: ground, palette: pal, fonts: (kit && kit.fonts) || {}, layers, sketch: true };
  }
  const SKETCH_WORD = { full: 'full-bleed image', split: 'split with an image', inset: 'inset image', chart: 'a chart', none: 'type only' };
  function DirCard({ d, i, p, kit, ro, busy, picked, earlier, onPick, onChoose, onRefine, onUpdate, onDuplicate, onArchive, onKeep, express, noClaude }) {
    const [open, setOpen] = useState(false); const [ref, setRef] = useState(null);
    const layout = useMemo(() => dirPreview(d, kit, i), [d.id, d.headline, d.hook, d.title, d.medium, JSON.stringify(d.sketch || null), kit]);
    const v = { id: 'preview-' + d.id, layout, copy: {}, mode: 'composition' };
    const vn = d.visualNarrative || {};
    return html`<article role="listitem" class=${'st-dcard' + (d.chosen ? ' chosen' : '') + (picked ? ' picked' : '') + (earlier ? ' earlier' : '') + (d.saved ? ' saved' : '')} style=${{ '--i': i }} aria-label=${'Direction ' + d.title}>
      <div class="st-dcard-art"><${Composition} v=${v} a=${{ id: d.id, format: '4:5', channel: 'instagram' }} ns=${p.ns} size="card" /><span class="st-dcard-note" title="Laid out from what the direction says it would draw; image areas are dashed boxes">sketch: ${SKETCH_WORD[dirSketch(d).image] || 'layout'}, ${dirSketch(d).zoneSaid === false || !(d.sketch && d.sketch.zone) ? 'words placed by default (the direction does not say where)' : 'words at the ' + dirSketch(d).zone}${dirSketch(d).scale !== 'standard' ? ', ' + dirSketch(d).scale + ' type' : ''} - nothing generated</span>
        <span class="st-dcard-badges">${d.chosen ? html`<${Chip} kind="ok">selected</${Chip}>` : null}${d.saved ? html`<${Chip}>saved</${Chip}>` : null}${earlier ? html`<${Chip} kind="warn">earlier choice</${Chip}>` : null}${d.refinedFrom ? html`<${Chip}>refined</${Chip}>` : null}${d.mergedFrom ? html`<${Chip}>merged</${Chip}>` : null}${d.similar ? html`<${Chip} kind="warn" title=${'reads close to ' + d.similar}>close to another</${Chip}>` : null}${d.lookalike ? html`<${Chip} kind="warn" title=${'would look like "' + d.lookalike + '" on the page'}>looks like another</${Chip}>` : null}</span></div>
      <div class="st-dcard-body">
        <div class="st-dcard-h"><h4>${d.title}</h4>${d.route ? html`<${Chip} kind=${d.route === 'finished' ? 'warn' : ''}>${d.route === 'finished' ? 'full AI' : 'editable'}</${Chip}>` : null}${d.medium ? html`<${Chip}>${String(d.medium).replace('photo-', '')}</${Chip}>` : null}</div>
        <p class="st-dcard-idea">${d.idea || d.message}</p>
        <dl class="st-dcard-dl">
          ${d.objectiveTitle ? html`<div><dt>Objective</dt><dd>${d.objectiveTitle}</dd></div>` : null}
          <div><dt>Key message</dt><dd>${d.messageText || d.message}</dd></div>
          ${d.audience ? html`<div><dt>Audience</dt><dd>${d.audience}</dd></div>` : null}
          ${d.tone ? html`<div><dt>Tone</dt><dd>${d.tone}</dd></div>` : null}
          ${d.hook ? html`<div><dt>Hook</dt><dd>${d.hook}</dd></div>` : null}
          ${d.headline ? html`<div><dt>Headline</dt><dd>${d.headline}</dd></div>` : null}
          ${d.layout || d.composition ? html`<div><dt>Layout</dt><dd>${d.layout || d.composition}</dd></div>` : null}
          ${(d.platforms || []).length ? html`<div><dt>Platforms</dt><dd>${d.platforms.map(chanLabel).join(', ')}</dd></div>` : null}
          ${d.why || d.rationale ? html`<div><dt>Why it could work</dt><dd>${d.why || d.rationale}</dd></div>` : null}
          ${(d.risks || []).length || d.uncertainty ? html`<div><dt>Risks</dt><dd>${(d.risks || []).join('; ') || d.uncertainty}</dd></div>` : null}
        </dl>
        <button class="ov-link st-dcard-vn" aria-expanded=${open} onClick=${() => setOpen(!open)}>${open ? 'Hide' : 'Show'} the visual narrative</button>
        ${open ? html`<dl class="st-vis">${d.visual ? html`<div><dt>Visual</dt><dd>${d.visual}</dd></div>` : null}${Object.keys(VIS_WORD).filter(k => vn[k]).map(k => html`<div key=${k}><dt>${VIS_WORD[k]}</dt><dd>${vn[k]}</dd></div>`)}${d.typography ? html`<div><dt>Typography</dt><dd>${d.typography}</dd></div>` : null}${d.colour ? html`<div><dt>Colour</dt><dd>${d.colour}</dd></div>` : null}</dl>` : null}
        ${ref != null ? html`<div class="st-dcard-refine"><input class="st-in" value=${ref} autoFocus placeholder="What should change? e.g. more defiant, lead with the farmer" aria-label=${'Refine ' + d.title} onInput=${e => setRef(e.target.value)} onKeyDown=${e => { if (e.key === 'Enter' && ref.trim()) { onRefine(d, ref.trim()); setRef(null); } if (e.key === 'Escape') setRef(null); }} /><button class="btn sm" disabled=${!ref.trim() || !!busy} onClick=${() => { onRefine(d, ref.trim()); setRef(null); }}>Refine (1 call)</button><button class="ov-link" onClick=${() => setRef(null)}>cancel</button></div>` : null}
        ${!ro ? html`<div class="st-dcard-acts">
          ${!d.chosen && !earlier ? (express ? html`<button class="btn sm st-dcard-use" disabled=${!!busy || noClaude} title=${noClaude ? 'Claude is not configured on the worker' : 'Selects this direction and writes each channel\'s words and layout from it: one model call, no image'} onClick=${() => onChoose(d)}>Use this and write the copy <span class="st-cost">1 model call</span></button>` : html`<button class="btn sm" disabled=${!!busy} onClick=${() => onChoose(d)}>Select</button>`) : null}
          ${earlier && onKeep ? html`<button class="btn sm ghost" disabled=${!!busy} title="Keep this direction under the current objective, message and strategy; nothing is regenerated" onClick=${() => onKeep(d)}>Keep under the current choice</button>` : null}
          <button class="btn sm ghost" disabled=${!!busy} title="Refine this direction with an instruction (1 model call)" onClick=${() => setRef('')}><${Icon} n="pen" size=${13} /> Refine</button>
          <button class="st-iconbtn" disabled=${!!busy} title="Duplicate" aria-label=${'Duplicate ' + d.title} onClick=${() => onDuplicate(d)}><${Icon} n="copy" size=${15} /></button>
          <button class=${'st-iconbtn' + (d.saved ? ' on' : '')} disabled=${!!busy} title=${d.saved ? 'Saved for later: click to unsave' : 'Save for later'} aria-pressed=${!!d.saved} aria-label=${(d.saved ? 'Unsave ' : 'Save for later ') + d.title} onClick=${() => onUpdate(d, { saved: !d.saved })}><${Icon} n="bookmark" size=${15} /></button>
          <button class="st-iconbtn" disabled=${!!busy} title="Set aside (with a reason)" aria-label=${'Set aside ' + d.title} onClick=${() => onArchive(d)}><${Icon} n="archive" size=${15} /></button>
          <label class="st-check st-dcard-pick" title="Tick two or more to compare, merge or combine them"><input type="checkbox" checked=${!!picked} onChange=${() => onPick(d)} aria-label=${'Compare ' + d.title} /> Compare</label>
        </div>` : null}
      </div>
    </article>`;
  }
  const PARTS = [['idea', 'idea'], ['hook', 'hook'], ['headline', 'headline'], ['visual', 'visual'], ['tone', 'tone'], ['layout', 'layout']];
  function DirectionsBoard({ p, kit, busy, wf, job, now, durations, onDirect, onChoose, onUpdate, onDuplicate, onDecision, onRetry, onGo, onKeep, express, prov, copyJob }) {
    const ro = !canWrite() || p.readOnly; const [pick, setPick] = useState([]); const [parts, setParts] = useState({}); const [showOld, setShowOld] = useState(false); const [showAside, setShowAside] = useState(false);
    const earlierIds = new Set(((wf || {}).earlier || {}).directions || []);
    const all = (p.directions || []).filter(d => !d.archived);
    const cur = all.filter(d => !earlierIds.has(d.id) && !d.saved); const saved = all.filter(d => d.saved && !earlierIds.has(d.id)); const old = all.filter(d => earlierIds.has(d.id)); const aside = (p.directions || []).filter(d => d.archived);
    const picked = all.filter(d => pick.indexOf(d.id) >= 0);
    const live = job && (job.state === 'queued' || job.state === 'running');
    const st = (wf && wf.steps && wf.steps.directions) || {};
    const togg = d => setPick(pick.indexOf(d.id) >= 0 ? pick.filter(x => x !== d.id) : pick.concat([d.id]));
    const archive = async d => { const why = await K.ask({ reason: true, min: 4, title: 'Set "' + d.title + '" aside?', text: 'Why? Recorded with the decision; the engine learns from it. The direction is kept and can be brought back.', ok: 'Set it aside' }); if (why == null || why.trim().length < 4) return; onUpdate(d, { archived: true }, why.trim()); };
    const card = (d, i, earlier) => html`<${DirCard} key=${d.id} d=${d} i=${i} p=${p} kit=${kit} ro=${ro} busy=${busy} earlier=${earlier} picked=${pick.indexOf(d.id) >= 0} onPick=${togg} onChoose=${onChoose} onRefine=${(x, ins) => onDirect({ mode: 'refine', ids: [x.id], instruction: ins })} onUpdate=${onUpdate} onDuplicate=${onDuplicate} onArchive=${archive} onKeep=${onKeep} express=${express} noClaude=${!!(prov && prov.claude === false)} />`;
    const copyLive = !!(express && copyJob && (copyJob.state === 'queued' || copyJob.state === 'running'));
    const partList = Object.keys(parts).filter(k => parts[k]).map(k => ({ id: k.split(':')[0], part: k.split(':')[1] }));
    return html`<div class="st-dboard">
      ${live || (job && job.state === 'failed') ? html`<${ProcessingCard} job=${job} kind="direct" now=${now} durations=${durations} onRetry=${onRetry} />` : null}
      ${copyLive || (express && copyJob && copyJob.state === 'failed' && !(p.assets || []).length) ? html`<${ProcessingCard} job=${copyJob} kind="copy" now=${now} durations=${durations} onRetry=${() => onGo('copy')} onManual=${() => onGo('copy')} />` : null}
      ${!all.length && !live ? html`<div class="st-empty-state st-dboard-empty"><span class="st-locked-ic" aria-hidden="true"><${Icon} n="compass" size=${26} /></span><b>No creative directions yet.</b><span>${st.state === 'error' ? 'The last attempt did not complete; nothing was lost.' : 'Directions are built on the objective, the message and the strategy you confirmed: genuinely different arguments and media, measured for how different they are.'}</span>${!ro ? html`<button class="btn sm" disabled=${!!busy} onClick=${() => onDirect({ n: 5 })}><${Icon} n="sparkle" size=${14} /> Generate creative directions <span class="ov-dim">(1 model call)</span></button>` : null}</div>` : null}
      ${(() => { const ev = (p.thread || []).filter(e => e.kind === 'directions' && (e.composition != null || e.diversity != null)).pop(); if (!ev || !cur.length) return null;
        return html`<div class="st-divline" role="note"><span><span class="st-lbl">Argument diversity</span> ${ev.argument != null ? ev.argument : ev.diversity}</span>${ev.composition != null ? html`<span><span class="st-lbl">Composition diversity</span> ${ev.composition}</span>` : html`<span class="ov-dim">composition not measured for this set (made before S20)</span>`}<span class="ov-dim">1 = nothing in common. Composition is read from what each direction says it would draw, not from rendered images.</span>${(ev.lookalikes || []).length ? html`<span class="st-divwarn">Would look alike on the page: ${ev.lookalikes.map(x => '"' + x.a + '" and "' + x.b + '" (' + (x.same || []).join(', ') + ')').join('; ')}</span>` : null}</div>`; })()}
      ${/* S23: one coherent set of cards - each with its own sketch and words - and no strip of the same previews above them */ ''}
      ${cur.length ? html`<div class=${'st-dgrid st-dgrid-n' + Math.min(cur.length, 4)} role="list" aria-label="Creative directions">${cur.map((d, i) => card(d, i, false))}</div>` : null}
      ${saved.length ? html`<div class="st-dgroup"><span class="st-lbl">Saved for later (${saved.length})</span><div class="st-dgrid" role="list" aria-label="Directions saved for later">${saved.map((d, i) => card(d, i, false))}</div></div>` : null}
      ${old.length ? html`<div class="st-dgroup"><button class="st-tools-toggle" aria-expanded=${showOld} onClick=${() => setShowOld(!showOld)}><span class="st-lbl">Built on an earlier choice (${old.length})</span><span aria-hidden="true">${showOld ? '-' : '+'}</span></button>${showOld ? html`<div class="st-dgrid">${old.map((d, i) => card(d, i, true))}</div>` : null}</div>` : null}
      ${aside.length ? html`<div class="st-dgroup"><button class="st-tools-toggle" aria-expanded=${showAside} onClick=${() => setShowAside(!showAside)}><span class="st-lbl">Set aside (${aside.length})</span><span aria-hidden="true">${showAside ? '-' : '+'}</span></button>${showAside ? html`<ul class="st-ul">${aside.map(d => html`<li key=${d.id}><b>${d.title}</b> <span class="ov-dim">${d.idea || d.message}</span>${!ro ? html` <button class="ov-link" onClick=${() => onUpdate(d, { archived: false })}>restore</button>` : null}</li>`)}</ul>` : null}</div>` : null}
      ${picked.length >= 2 ? html`<section class="st-dcompare" aria-label="Picked directions"><div class="st-dcompare-h"><b>Comparing ${picked.length} directions</b><span class="ov-dim">compare them, merge them, or combine named parts of each into one direction</span></div>
        <div class="st-copydeck-scroll"><table class="ov-table"><thead><tr><th></th>${picked.map(d => html`<th key=${d.id}>${d.title}</th>`)}</tr></thead><tbody>${PARTS.map(([k, l]) => html`<tr key=${k}><th scope="row">${l}</th>${picked.map(d => html`<td key=${d.id}><label class="st-check"><input type="checkbox" checked=${!!parts[d.id + ':' + k]} onChange=${e => setParts(Object.assign({}, parts, { [d.id + ':' + k]: e.target.checked }))} aria-label=${'Take the ' + l + ' of ' + d.title} /> ${d[k] || html`<span class="ov-dim">-</span>`}</label></td>`)}</tr>`)}</tbody></table></div>
        ${!ro ? html`<div class="st-nd-row"><button class="btn sm" disabled=${!!busy} onClick=${() => { onDirect({ mode: 'merge', ids: picked.map(d => d.id), parts: partList }); setPick([]); setParts({}); }}><${Icon} n="merge" size=${14} /> ${partList.length ? 'Combine the ticked parts' : 'Merge into one'} <span class="ov-dim">(1 model call)</span></button><button class="ov-link" onClick=${() => { setPick([]); setParts({}); }}>clear</button></div>` : null}</section>` : null}
      ${!ro && all.length ? html`<div class="st-stepbar"><div><b>${st.state === 'complete' ? 'Direction selected: ' + ((all.find(d => d.chosen) || {}).title || '') : st.why === 'chosen_earlier' ? 'The selected direction was built on an earlier choice' : 'Select the direction the copy follows'}</b><span class="ov-dim">${st.state === 'complete' ? 'Copy is open: the words and the visual narrative are written from it.' : 'Refine, merge or ask for alternatives until one is right; nothing is produced until you select.'}</span></div>
        <div class="st-stepbar-acts"><button class="btn sm ghost" disabled=${!!busy || live} onClick=${() => onDirect({ mode: 'alternatives', n: 2 })}><${Icon} n="sparkle" size=${14} /> Ask Axiom for alternatives <span class="ov-dim">(1 call)</span></button>${st.state === 'complete' ? html`<button class="btn sm" onClick=${() => onGo(express && (p.assets || []).length ? 'design' : 'copy')}>${express && (p.assets || []).length ? 'Open the canvas' : 'Continue to Copy'} <${Icon} n="arrow" size=${14} /></button>` : null}</div></div>` : null}
    </div>`;
  }

  /* ------------------------------------------------------------ Copy: the words and the visual narrative, before any image */
  const DELIVERABLES = [['set', 'Set', 'a creative and its words per channel'], ['visual', 'Visual', 'one creative, adapted per channel'], ['copy', 'Copy only', 'words for the channels, no creative']];
  /** Copy's start in a guided project: the direction it follows, the channels and the content type, and one model call that
      writes each channel's words with its visual narrative (the composition plan the design is built from). No image is
      generated here: the production mode is chosen in Create once the words are marked ready. */
  function CopyStart({ p, busy, prov, job, now, durations, onGenerate, onSaveBrief, onRetry, onGo }) {
    const ro = !canWrite() || p.readOnly; const b = p.brief || {}; const chosen = (p.directions || []).find(d => d.chosen && !d.archived);
    const [chans, setChans] = useState(() => (b.channels || []).filter(c => CHANNELS[c]));
    const [deliv, setDeliv] = useState(b.deliverable || 'set');
    const live = job && (job.state === 'queued' || job.state === 'running'); const noClaude = prov && prov.claude === false;
    const changed = chans.join(',') !== (b.channels || []).join(',') || deliv !== (b.deliverable || 'set');
    const go = async () => { if (changed) { const ok = await onSaveBrief({ channels: chans, deliverable: deliv, formats: Object.assign({}, b.formats || {}, ...chans.filter(c => !(b.formats || {})[c]).map(c => ({ [c]: (CHANNELS[c] || {}).format || '1:1' }))) }); if (ok === false) return; } onGenerate(); };
    const vn = (chosen && chosen.visualNarrative) || {};
    const fields = deliv === 'copy' ? ['headline', 'supporting line', 'call to action', 'caption'] : ['headline', 'supporting line', 'call to action', 'caption', 'alt text'];
    return html`<section class="st-copystart" aria-label="Generate the copy">
      ${live || (job && job.state === 'failed') ? html`<${ProcessingCard} job=${job} kind="copy" now=${now} durations=${durations} onRetry=${onRetry} onManual=${() => onGo('brief')} />` : null}
      ${chosen ? html`<div class="st-copystart-dir"><span class="st-lbl">Following the direction</span><h3>${chosen.title}</h3><p>${chosen.idea || chosen.message}</p>
        <dl class="st-dcard-dl">${chosen.hook ? html`<div><dt>Hook</dt><dd>${chosen.hook}</dd></div>` : null}${chosen.headline ? html`<div><dt>Headline</dt><dd>${chosen.headline}</dd></div>` : null}${chosen.messageText || chosen.message ? html`<div><dt>Key message</dt><dd>${chosen.messageText || chosen.message}</dd></div>` : null}${vn.scene || chosen.visual ? html`<div><dt>Visual narrative</dt><dd>${vn.scene || chosen.visual}</dd></div>` : null}${chosen.medium ? html`<div><dt>Medium</dt><dd>${String(chosen.medium).replace('photo-', 'photograph, ')}</dd></div>` : null}</dl>
        <button class="ov-link" onClick=${() => onGo('directions')}>Change the direction</button></div>` : html`<div class="st-warnbar" role="note"><${Icon} n="alert" size=${16} /> <span>No direction is selected; the copy follows the brief alone.</span><button class="btn sm ghost" onClick=${() => onGo('directions')}>Go to Directions</button></div>`}
      <div class="st-copystart-grid">
        <fieldset class="st-copystart-f" disabled=${ro || live}><legend class="st-lbl">Channels</legend><div class="st-chiprow">${Object.keys(CHANNELS).map(c => { const on = chans.indexOf(c) >= 0; return html`<button key=${c} type="button" class=${'st-chipbtn' + (on ? ' on' : '')} aria-pressed=${on} onClick=${() => setChans(on ? chans.filter(x => x !== c) : chans.concat([c]))}>${chanLabel(c)}</button>`; })}</div><span class="ov-dim">one piece per channel, in its own format and length</span></fieldset>
        <fieldset class="st-copystart-f" disabled=${ro || live}><legend class="st-lbl">Content type</legend><div class="st-seg" role="radiogroup" aria-label="Content type">${DELIVERABLES.map(([k, l, t]) => html`<button key=${k} type="button" role="radio" aria-checked=${deliv === k} class=${'st-segbtn' + (deliv === k ? ' on' : '')} title=${t} onClick=${() => setDeliv(k)}>${l}</button>`)}</div><span class="ov-dim">${(DELIVERABLES.find(x => x[0] === deliv) || [])[2]}</span></fieldset>
      </div>
      <div class="st-copystart-what"><span class="st-lbl">What one call writes</span><ul class="st-ul"><li>For each channel: the ${fields.join(', ')}, checked against the approved facts and banned terms.</li>${deliv !== 'copy' ? html`<li>The visual narrative: the medium, the composition and what each image should show, laid out as an editable composition you can see straight away.</li><li><b>No image is generated here.</b> Once the words are marked ready, Design asks how the creative is made (editable layers or a full AI painting) before anything is spent on imagery.</li>` : html`<li>Copy only: nothing to design; the pieces go to Review once the words are ready.</li>`}</ul></div>
      ${!ro ? html`<div class="st-stepbar"><div><b>${chans.length ? chans.length + ' channel' + (chans.length === 1 ? '' : 's') + ': ' + chans.map(chanLabel).join(', ') : 'Choose at least one channel'}</b><span class="ov-dim">${changed ? 'The channels and content type are saved to the brief when you generate.' : 'From the confirmed objective, key message, strategy' + (chosen ? ' and direction' : '') + '.'}</span></div>
        <div class="st-stepbar-acts"><button class="btn sm" disabled=${!!busy || live || !chans.length || noClaude} title=${noClaude ? 'Claude is not configured on the worker' : ''} onClick=${go}><${Icon} n="sparkle" size=${14} /> Generate copy${deliv === 'copy' ? '' : ' and visual narrative'} <span class="ov-dim">(1 model call)</span></button></div></div>` : null}
    </section>`;
  }
  /** Copy written on an earlier objective, message, strategy or direction: said once, with the two honest choices. */
  function StaleCopy({ p, wf, busy, onRewrite, onKeep }) {
    const st = (wf && wf.steps && wf.steps.copy) || {}; if ((st.why !== 'earlier_choice' && st.why !== 'other_direction') || !(st.stale || []).length) return null;
    const n = st.stale.length; const ro = !canWrite() || p.readOnly; const dir = st.why === 'other_direction';
    const chosen = (p.directions || []).find(d => d.chosen); const names = st.stale.map(id => ((p.assets || []).find(a => a.id === id) || {}).title).filter(Boolean);
    return html`<div class="st-warnbar st-stalecopy" role="status" data-why=${st.why}><${Icon} n="alert" size=${16} /> <span><b>${n} piece${n === 1 ? ' was' : 's were'} ${dir ? 'written from another direction' : 'written on an earlier choice'}.</b> ${dir ? 'The chosen direction is now "' + ((chosen && chosen.title) || 'another') + '".' : 'The objective, message or strategy changed after ' + (n === 1 ? 'it was' : 'they were') + ' written.'} ${n === 1 ? 'It stays' : 'They stay'} as ${n === 1 ? 'it is' : 'they are'} until you decide${names.length ? ': ' + names.slice(0, 5).join(', ') + (names.length > 5 ? ' and ' + (names.length - 5) + ' more' : '') : ''}.</span>
      ${!ro ? html`<span class="st-stalecopy-acts"><button class="btn sm" disabled=${!!busy} onClick=${onRewrite}>Write new copy from ${dir ? 'the chosen direction' : 'the current choice'} <span class="ov-dim">(1 model call)</span></button><button class="btn sm ghost" disabled=${!!busy} onClick=${() => onKeep(st.stale)}>Keep ${n === 1 ? 'it' : 'them'} ${dir ? 'as written' : 'under the current choice'}</button></span>` : null}</div>`;
  }

  /* ------------------------------------------------------------ production mode: chosen once the words are ready */
  function ProductionModes({ p, busy, prov, onProduce, express }) {
    const ro = !canWrite() || p.readOnly; const visual = p.assets.filter(a => { const v = K.current(a); return v && v.mode !== 'copy'; });
    // express: no ready tick stands between the words and the imagery; every piece can go, and the words are approved in Ship
    const okCopy = a => !!express || !!K.standing(a, 'copy');
    const ready = visual.filter(okCopy); const notReady = visual.filter(a => !okCopy(a));
    const [mode, setMode] = useState(''); const [size, setSize] = useState((p.brief || {}).size || '2K'); const [sel, setSel] = useState(() => ready.map(a => a.id));
    useEffect(() => { setSel(ready.map(a => a.id)); }, [ready.map(a => a.id).join(',')]);
    const n = sel.filter(id => ready.some(a => a.id === id)).length; const noGem = prov && prov.gemini === false;
    return html`<section class="st-pmodes" aria-label="Production mode">
      <div class="st-pmodes-h"><h3>Choose the production mode</h3><span class="ov-dim">How should the creative be made? Nothing is generated until you press.</span></div>
      <div class="st-pmode-cards" role="radiogroup" aria-label="Production mode">${[['editable', 'Editable creative', 'AI makes the picture only. The exact words, the logo from its file and the link go on top as live layers that stay editable, and the piece is checked and exported exactly as approved.', 'layers', 'one render per planned image'], ['finished', 'Full AI creative', 'AI paints the whole piece, words and logo included, as one image. It can misspell a word or redraw the logo, so it is read back before it can be approved. Its words are not editable as layers: to change them, paint it again or make an editable copy (free).', 'sparkle', 'one painting per piece, then a reading']].map(([k, l, t, ic, cost], i) => html`<button key=${k} role="radio" aria-checked=${mode === k} class=${'st-pmode' + (mode === k ? ' on' : '')} style=${{ '--i': i }} onClick=${() => setMode(k)}><span class="st-type-ic"><${Icon} n=${ic} size=${22} /></span><b>${l}</b><span>${t}</span><span class="st-mini-chip">${cost}</span></button>`)}</div>
      ${visual.length ? html`<div class="st-pm-pieces"><span class="st-lbl">Pieces</span>${visual.map(a => { const ok = okCopy(a); return html`<label key=${a.id} class=${'st-pm-piece' + (ok ? '' : ' off')}><input type="checkbox" checked=${sel.indexOf(a.id) >= 0 && ok} disabled=${!ok || ro} onChange=${e => setSel(e.target.checked ? sel.concat([a.id]) : sel.filter(x => x !== a.id))} /><span class="st-pm-thumb"><${Composition} v=${K.current(a)} a=${a} ns=${p.ns} size="mini" /></span><span>${a.title}<span class="ov-dim">${express ? (K.standing(a, 'copy') ? ' words approved' : ' words approved later, in Ship') : ok ? ' copy ready' : ' copy not marked ready yet'}</span></span></label>`; })}</div>` : null}
      ${!ro ? html`<div class="st-stepbar"><div><b>${mode ? (mode === 'finished' ? 'Full AI creative' : 'Editable creative') + ' for ' + n + ' piece' + (n === 1 ? '' : 's') : 'Choose a mode'}</b><span class="ov-dim">${notReady.length ? notReady.length + ' piece' + (notReady.length === 1 ? '' : 's') + ' wait for their copy to be marked ready (Copy step). ' : ''}${noGem ? 'Image generation is not configured on the worker.' : 'Each image is a job you can watch, retry or cancel.'}</span></div>
        <div class="st-stepbar-acts"><label class="ov-dim">Resolution <select class="st-sel" value=${size} onChange=${e => setSize(e.target.value)} aria-label="Resolution"><option value="1K">1K draft</option><option value="2K">2K</option><option value="4K">4K final</option></select></label><button class="btn sm" disabled=${!mode || !n || !!busy || noGem} onClick=${() => onProduce(mode, sel.filter(id => ready.some(a => a.id === id)), size)}><${Icon} n="image" size=${14} /> Generate ${n} piece${n === 1 ? '' : 's'}</button></div></div>` : null}
    </section>`;
  }

  /* ------------------------------------------------------------ from the news (page r61, worker p86) */
  /* Heshan, 15 December 2026: every segment of the client's industry in one place, and a story that becomes the caption, the words
     and the artwork. NewsDesk lists the stories (GET /studio/news: the archive and the open index together, no model call);
     StoryDesk is the one page between a story and its drafts; DraftRun shows the run the worker carries from step to step. */
  const dayAgo = at => at ? ago(at) + ' ago' : '';
  function NewsDesk({ client, onStory }) {
    const [d, setD] = useState(null); const [err, setErr] = useState(''); const [seg, setSeg] = useState(''); const [q, setQ] = useState(''); const [all, setAll] = useState(false); const [n, setN] = useState(0);
    useEffect(() => { let live = true; setD(null); setErr(''); setSeg(''); call('/studio/news?days=7&ns=' + encodeURIComponent(client.id)).then(x => { if (live) setD(x); }).catch(e => { if (live) setErr(String((e && (e.detail || e.message)) || e)); }); return () => { live = false; }; }, [client.id, n]);
    if (err) return /404|not_found|no such route/i.test(err) ? null : html`<section class="st-news" aria-label="From the news"><div class="st-news-head"><h3>From the news</h3></div><div class="st-news-none" role="status">The news did not load: ${err} <button class="ov-link" onClick=${() => setN(n + 1)}>Try again</button></div></section>`;
    const items = (d && d.items) || []; const name = id => ((d.segments || []).find(s => s.id === id) || {}).name || '';
    const needle = q.trim().toLowerCase(); const hit = items.filter(i => (!seg || i.segments.indexOf(seg) >= 0) && (!needle || (i.title + ' ' + i.outlet + ' ' + i.desc).toLowerCase().indexOf(needle) >= 0));
    const open = all || !!seg || !!needle; const shown = hit.slice(0, open ? 60 : 4); const live = (d && d.live) || {};
    return html`<section class="st-news" aria-label="From the news" aria-busy=${d ? undefined : 'true'}>
      <div class="st-news-head"><div><h3>From the news</h3><span class="ov-dim">${!d ? 'Reading the news on ' + client.name + '\'s segments...' : items.length ? items.length + ' stories in ' + d.days + ' days. Choose one to make its caption, words and artwork.' : 'Nothing on ' + client.name + '\'s segments in the last ' + d.days + ' days.'}</span></div>
        ${items.length ? html`<div class="st-news-tools"><label class="st-lib-search"><${Icon} n="search" size=${15} /><input type="search" value=${q} onInput=${e => setQ(e.target.value)} placeholder="Search the news" aria-label="Search the news" /></label>
          <select class="st-sel" value=${seg} onChange=${e => setSeg(e.target.value)} aria-label="Segment"><option value="">Every segment</option>${(d.segments || []).map(s => html`<option key=${s.id} value=${s.id} disabled=${!s.n}>${s.name} (${s.n})</option>`)}</select></div>` : null}</div>
      ${!d ? html`<div class="st-newsgrid" aria-hidden="true">${[0, 1, 2, 3].map(i => html`<div key=${i} class="st-newscard-skel"></div>`)}</div>` : null}
      ${d && items.length && !hit.length ? html`<div class="st-news-none" role="status">No story matches. <button class="ov-link" onClick=${() => { setQ(''); setSeg(''); }}>Show every story</button></div>` : null}
      ${shown.length ? html`<div class="st-newsgrid">${shown.map(i => html`<button key=${i.key} class="st-newscard" onClick=${() => onStory({ id: i.id, title: i.title, url: i.url, outlet: i.outlet, at: i.at, desc: i.desc, segments: i.segments.map(name).filter(Boolean) })}>
        <span class="st-newscard-top"><b>${i.outlet}</b><span>${dayAgo(i.at)}${i.outlets.length > 1 ? ', ' + i.outlets.length + ' outlets' : ''}</span></span><span class="st-newscard-t">${i.title}</span>
        <span class="st-newscard-foot"><span class="st-mini-chip">${name(i.segments[0]) || 'Industry'}</span><span class="st-newscard-go">Make a creative <${Icon} n="arrow" size=${13} /></span></span></button>`)}</div>` : null}
      ${d && items.length ? html`<div class="st-news-foot">${!open && hit.length > shown.length ? html`<button class="btn sm ghost" onClick=${() => setAll(true)}>See all ${hit.length} stories</button>` : all && !seg && !needle ? html`<button class="btn sm ghost" onClick=${() => setAll(false)}>Show fewer</button>` : html`<span></span>`}<span class="ov-dim">${live.at ? 'Read ' + ago(live.at) + ' ago' : ''}${live.failed ? (live.at ? '; ' : '') + live.failed + ' of ' + live.asked + ' searches did not answer, so the list may be short' : ''}</span></div>` : null}
    </section>`;
  }
  const STORY_ART = [['none', 'Caption and words', 'The captions and the words for each tile, on a designed layout. Add the artwork when you are happy with them.', 'text'], ['editable', 'With editable artwork', 'A new picture under live layers: every word, the logo and the colours stay editable.', 'layers'], ['finished', 'With Full AI artwork', 'The image model paints the whole piece, words and logo included. Read it closely: its words are part of the picture.', 'sparkle']];
  /** The one page between a story and its drafts: what it says, for which campaign and channels, and how far to go at what cost. */
  function StoryDesk({ story, client, clients, kit, busy, prov, onClient, onBack, onMake }) {
    const camps = ((kit && kit.campaigns) || []).filter(c => c.active !== false); const [camp, setCamp] = useState(null);
    const [chs, setChs] = useState(['facebook', 'instagram']); const [art, setArt] = useState('editable'); const [angle, setAngle] = useState('');
    const ref = useRef(null); useEffect(() => { try { if (ref.current) ref.current.focus({ preventScroll: true }); } catch (e) {} }, []);
    useEffect(() => { setCamp(null); }, [client.id]); useEffect(() => { if (kit && camp === null && camps.length === 1) setCamp(camps[0].id); if (kit && camp === null && !camps.length) setCamp(''); }, [kit]);
    useEffect(() => { const h = e => { if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('#studio-root [role="alertdialog"], #studio-root [role="dialog"][aria-modal="true"]')) return; e.preventDefault(); onBack(); }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [onBack]);
    const noClaude = !!(prov && prov.claude === false), noGem = !!(prov && prov.gemini === false); const ro = !canWrite(); const eff = noGem ? 'none' : art;
    const most = K.costCeil ? ['analyse', 'direct', 'copy'].reduce((n, s) => n + K.costCeil(s), 0) : 0;
    const why = noClaude ? 'Claude is not configured on the worker, so nothing can be written yet.' : camp === null ? 'Choose the campaign first.' : !chs.length ? 'Choose at least one channel.' : '';
    const go = auto => onMake({ build: 'express', type: 'news_response', ns: client.id, campaignMode: camp ? 'existing' : 'standalone', campaign: camp || '', title: story.title, text: '', kind: 'article', items: [Object.assign({ type: 'story', label: story.title }, { story })].concat(angle.trim() ? [{ type: 'note', label: 'What we want from this story', text: 'What the team wants from this story: ' + angle.trim() }] : []), channels: Object.keys(CHANNELS).filter(c => chs.indexOf(c) >= 0), deliverable: 'set', analyse: true, auto: auto ? { art: eff } : undefined, kit });
    return html`<div class="st-story" role="region" aria-label="Make a creative from this story">
      <div class="st-wiz-top"><div><span class="st-eyebrow-n">From the news</span><h2 class="st-wiz-title" tabIndex="-1" ref=${ref}>Make a creative from this story</h2></div><button class="btn sm ghost" onClick=${onBack}><${Icon} n="back" size=${14} /> Back</button></div>
      <div class="st-story-cols">
        <article class="st-story-card"><span class="st-newscard-top"><b>${story.outlet || 'News'}</b><span>${dayAgo(story.at)}</span></span><h3>${story.title}</h3>${story.desc ? html`<p>${story.desc}</p>` : null}
          ${(story.segments || []).length ? html`<div class="st-story-segs">${story.segments.slice(0, 4).map(s => html`<span key=${s} class="st-mini-chip">${s}</span>`)}</div>` : null}
          ${/^https?:/.test(story.url || '') ? html`<a class="ov-link" href=${story.url} target="_blank" rel="noopener">Open the article</a>` : null}
          <label class="st-story-angle"><span class="st-lbl">What do you want from this story? (optional)</span><textarea class="st-ta" rows="3" value=${angle} disabled=${ro} onInput=${e => setAngle(e.target.value)} placeholder="e.g. regional jobs, or answer the claim about tax"></textarea></label></article>
        <div class="st-story-set">
          <div><label class="st-lbl" for="st-story-client">Client</label><select id="st-story-client" class="st-sel" value=${client.id} onChange=${e => onClient(e.target.value)}>${clients.map(c => html`<option key=${c.id} value=${c.id}>${c.name}${c.test ? ' (test)' : ''}</option>`)}</select></div>
          <div><span class="st-lbl" id="st-story-c">Campaign</span>${!kit ? html`<div class="ov-dim">Reading ${client.name}'s brand...</div>` : html`<div class="st-camps" role="radiogroup" aria-labelledby="st-story-c">${camps.map(c => html`<button key=${c.id} role="radio" aria-checked=${camp === c.id} class=${'st-camp' + (camp === c.id ? ' on' : '')} onClick=${() => setCamp(c.id)}><b>${c.name}</b></button>`)}<button role="radio" aria-checked=${camp === ''} class=${'st-camp' + (camp === '' ? ' on' : '')} onClick=${() => setCamp('')}><b>No campaign</b></button></div>`}</div>
          <div><span class="st-lbl">Channels</span><div class="st-seg">${Object.keys(CHANNELS).map(k => html`<button key=${k} class=${'st-segbtn' + (chs.indexOf(k) >= 0 ? ' on' : '')} aria-pressed=${chs.indexOf(k) >= 0} onClick=${() => setChs(chs.indexOf(k) >= 0 ? chs.filter(x => x !== k) : chs.concat([k]))}>${CHANNELS[k].label}</button>`)}</div></div>
          <div><span class="st-lbl" id="st-story-a">What to make</span><div class="st-story-arts" role="radiogroup" aria-labelledby="st-story-a">${STORY_ART.map(([k, l, tx, ic]) => html`<button key=${k} role="radio" data-art=${k} aria-checked=${eff === k} disabled=${k !== 'none' && noGem} class=${'st-story-art' + (eff === k ? ' on' : '')} onClick=${() => setArt(k)}><span class="st-type-ic"><${Icon} n=${ic} size=${17} /></span><span><b>${l}</b><span>${k !== 'none' && noGem ? 'Images are not configured on the worker.' : tx}</span></span></button>`)}</div></div>
        </div>
      </div>
      ${ro ? html`<div class="st-stepbar"><div><b>This key is read-only</b><span class="ov-dim">A full key is needed to make a creative. Nothing here changes anything.</span></div></div>` : html`<div class="st-stepbar sticky"><div><b>${why || 'Axiom reads the story, plans the answer and writes the drafts'}</b><span class="ov-dim st-story-cost">${'About 3 model calls' + (most ? ' (at most ' + most + ' with retries)' : '') + (eff === 'none' ? '' : ' and ' + chs.length + ' image' + (chs.length === 1 ? '' : 's')) + '. Nothing is approved or published for you.'}</span></div>
        <div class="st-stepbar-acts"><button class="btn sm ghost" disabled=${!!busy || !!why} title="Read the story, then confirm the plan and choose the direction yourself" onClick=${() => go(false)}>Step by step</button><button class="btn sm st-story-go" disabled=${!!busy || !!why} title=${why} onClick=${() => go(true)}><${Icon} n="sparkle" size=${14} /> Make the drafts</button></div></div>`}
    </div>`;
  }
  /** Where a first-drafts run stands, from the worker's jobs and its own mark on the brief: null when there is none to show. */
  function draftRun(p, now) {
    const js = ((p && p.jobs) || []).filter(j => j.input && j.input.auto).sort((a, b) => (a.created || 0) - (b.created || 0)); const last = js[js.length - 1]; if (!last) return null; const A = (p.brief || {}).auto || {};
    if (A.state === 'done' || A.state === 'stopped') return null;
    if (last.state === 'cancelled') return null;
    if (last.state === 'failed') return { state: 'failed', job: last };
    // between two steps the next job is a moment away; a run that has gone quiet is not shown as running
    if (last.state === 'done' && (now || Date.now()) - (last.updated || 0) > 90000) return null;
    return { state: 'running', job: last };
  }
  function DraftRun({ p, run, now, onRetry, onCancel, onLeave }) {
    const order = ['analyse', 'direct', 'copy']; const art = ((run.job.input || {}).auto || {}).art; const at = order.indexOf(run.job.stage) + (run.job.state === 'done' ? 1 : 0);
    const steps = [['Reading the story', 'what happened, who said it, and whether it needs an answer'], ['Choosing the angle', 'the plan Axiom recommends, then three directions'], ['Writing the captions and the words', (p.brief.channels || []).map(chanLabel).join(', ')]].concat(art && art !== 'none' ? [[art === 'finished' ? 'Painting the artwork' : 'Making the pictures', 'on the canvas, as each one lands']] : []);
    const V = S && S.job ? S.job(run.job, now) : null; const sec = V ? Math.round(V.elapsed) : 0;
    return html`<section class="st-proc st-drafts" role="status" aria-live="polite" aria-label="First drafts"><div class="st-proc-head"><span class="st-proc-orb" aria-hidden="true">${run.state === 'failed' ? html`<${Icon} n="alert" size=${18} />` : html`<span class="st-proc-spin"></span>`}</span><div><h3>${run.state === 'failed' ? 'The drafts stopped part way' : 'Making your first drafts'}</h3><span class="ov-dim">${run.state === 'failed' ? String(run.job.error || 'The step failed').slice(0, 220) : 'This usually takes a few minutes. You can close the tab: the worker carries on, and the drafts will be here.'}</span></div></div>
      <ol class="st-proc-list">${steps.map(([l, d], i) => { const st = i < at ? 'done' : i === at ? (run.state === 'failed' ? 'bad' : 'now') : 'wait'; return html`<li key=${l} class=${'st-proc-item ' + st} style=${{ '--i': i }}><span class="st-proc-dot" aria-hidden="true">${st === 'done' ? html`<${Icon} n="check" size=${12} />` : st === 'bad' ? html`<${Icon} n="x" size=${12} />` : ''}</span><span>${l} <span class="ov-dim">${st === 'now' && V && run.job.state === 'running' ? (V.phaseText || d) + (sec ? ', ' + sec + ' s' : '') : d}</span></span></li>`; })}</ol>
      <div class="st-drafts-acts">${run.state === 'failed' ? html`<button class="btn sm" onClick=${() => onRetry(run.job)}>Try this step again</button><button class="btn sm ghost" onClick=${onLeave}>Carry on by hand</button>` : html`<button class="btn sm ghost" onClick=${() => onCancel(run.job.id)}>Stop here</button>`}</div></section>`;
  }
  /** A run that stopped for a person: the reason, above the step it needs, until the work has moved on. */
  function autoStop(p) { const A = (p && p.brief && p.brief.auto) || {}; if (A.state !== 'stopped') return null; const made = (p.assets || []).length; if (A.step === 'design' ? (p.assets || []).some(a => { const v = K.current(a); return v && v.image && v.image.key; }) : made || (p.directions || []).some(d => d.chosen)) return null; return A; }
  function AutoStop({ a, onGo, at }) { return html`<div class="st-autostop" role="status"><${Icon} n="alert" size=${16} /><div><b>The drafts stopped for your decision.</b> <span>${a.why}</span></div>${at !== a.step ? html`<button class="btn sm ghost" onClick=${() => onGo(a.step)}>Show me</button>` : null}</div>`; }

  /* ------------------------------------------------------------ the project context, beside the early steps */
  function ContextPanel({ p, client, kit, wf }) {
    const b = p.brief || {}; const i0 = b.intel || {}; const sel = i0.selected || {}; const camp = ((kit && kit.campaigns) || []).find(c => c.id === p.campaign);
    const chosen = (p.directions || []).find(d => d.chosen);
    const T = (TYPES.find(t => t[0] === b.projectType) || [])[1];
    const row = (l, v, extra) => v ? html`<div class="st-ctx-row"><span class="st-lbl">${l}</span><span>${v}</span>${extra || null}</div>` : null;
    return html`<aside class="st-ctxpanel" aria-label="Project context">
      <div class="st-ctx-client"><${ClientLogo} c=${Object.assign({ ns: p.ns, name: client ? client.name : p.ns, accent: client && client.accent }, { hasLogo: !!(kit && kit.hasLogo), logoV: kit && kit.logoV })} size=${36} /><div><b>${client ? client.name : p.ns}</b><span class="ov-dim">${camp ? camp.name : b.campaignMode === 'detect' ? 'campaign: Axiom detects' : 'standalone'}${T ? ' - ' + T : ''}</span></div></div>
      ${row('Brief', ((b.analysis || {}).summary || '').slice(0, 220))}
      ${row('Objective', sel.objective && sel.objective.title)}
      ${row('Key message', sel.message && sel.message.primary)}
      ${row('Topics', (b.topics || []).join(', '))}
      ${row('Strategy', sel.strategy && (STRAT_WORD[sel.strategy.kind] || sel.strategy.kind))}
      ${row('Direction', chosen && chosen.title)}
      ${row('Channels', (b.channels || []).map(chanLabel).join(', '))}
      ${wf && wf.steps ? html`<ol class="st-ctx-steps" aria-label="Where the project stands">${(wf.build === 'express' ? PHASE_STEPS_X : PHASE_STEPS).map(([ph, ids]) => ids.length === 1 ? html`<li key=${ph} class=${(wfStep(wf, ids[0]) || {}).state}><span>${ph}</span><span class="ov-dim">${STEP_WORD[(wfStep(wf, ids[0]) || {}).state] || (wfStep(wf, ids[0]) || {}).state || ''}</span></li>`
        : html`<li key=${ph} class="st-ctx-phase"><span>${ph}</span><ol class="st-ctx-sub">${ids.map(k => { const sk = wfStep(wf, k) || wf.steps[k] || {}; return html`<li key=${k} class=${sk.state}><span>${SUB_LABEL[k]}</span><span class="ov-dim">${STEP_WORD[sk.state] || sk.state || ''}</span></li>`; })}</ol></li>`)}</ol>` : null}
    </aside>`;
  }

  window.STFlow = { Wizard, BriefWorkspace, ObjectivesStep, StrategyStep, DirectionsBoard, CopyStart, StaleCopy, ProductionModes, ProcessingCard, LockedStage, ImpactDialog, ContextPanel, NewsDesk, StoryDesk, DraftRun, draftRun, AutoStop, autoStop, MaterialComposer, materialSources, STEP_WORD, STEP_LABEL, TYPES, TYPE_CHANNELS };
})();
