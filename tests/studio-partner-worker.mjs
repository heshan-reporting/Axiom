/* The Creative Partner on a piece that is one painted picture (Full AI), and its memory (build p86). Providers MOCKED: nothing
 * is spent.
 *
 * Found by audit on 16 December 2026. A Full AI piece has no layers, only a bitmap, and the Partner did not know it: a new headline was
 * filed as words over the old painting, a layout direction laid live type on top of it, and a confirmed render replaced the whole
 * piece with a bare background photograph. Corrections from a review took the same wrong road. After two corrections a piece could
 * never be read again. And the Partner never saw its own conversation, so an answer to its question meant nothing to it.
 *
 *   PT1 new words on the tile are proposed as one painting, with the cost; the caption changes at once, the picture kept
 *   PT2 a direction about the look (render, design, layout or layers) is proposed as one painting that continues the picture
 *   PT3 a proposal is not spent on another picture, and one that could not start stays open to press again
 *   PT4 other channels: the adapted piece is planned for its own shape, never handed the other shape's bitmap
 *   PT5 a painted piece regenerated keeps the other words painted on it
 *   PT6 a correction from a review is painted as the whole piece, with its mark; one that could not start is not recorded
 *   PT7 two corrections stop the automatic review; a person's own request is always read, and a fresh picture starts again
 *   PT8 the Partner is told what was said before, in order
 *   PT9 the review and the suggestions know the piece is painted, so neither calls a paid change free
 * Run: node --experimental-sqlite tests/studio-partner-worker.mjs */
import { workerEnv, suite, eq, ok } from './worker-env.mjs';
import { pngB64 } from './png.mjs';
const T = suite('studio-partner-worker (the Creative Partner on a painted piece, and its memory)');
const gem = { calls: [], fail: false }; const anth = { calls: [] }; let reviseAnswer = null, inspectAnswer = null, shade = 1;
const PLAN = { medium: 'photo-documentary', approach: 'artwork', mark: 'campaign', story: 'the credit, plainly', regions: [{ id: 'bg', role: 'background', x: 0, y: 0, w: 100, h: 100, prompt: 'A quiet regional road at dusk' }],
  elements: [{ id: 'kick', type: 'text', role: 'label', text: 'THE FACTS', x: 8, y: 50, w: 40, h: 4, size: 2.2, color: '#FFFFFF' }, { id: 'hl', type: 'text', role: 'headline', x: 8, y: 59, w: 64, h: 16, size: 5.2, color: '#FFFFFF' }, { id: 'sp', type: 'text', role: 'support', x: 8, y: 76, w: 64, h: 8, size: 2.6, color: '#FFFFFF' }, { id: 'cta', type: 'text', role: 'cta', x: 8, y: 85, w: 40, h: 5, size: 2.4, color: '#FFFFFF' }] };
const w = await workerEnv({ env: { ANTHROPIC_API_KEY: 'test', GEMINI_KEY: 'g', STUDIO_PERSON_DAILY_IMAGES: '0', STUDIO_PERSON_DAILY_CALLS: '0' } });
w.answer(/generativelanguage/, async (u, init) => {
  if (/\/models\?/.test(u)) return new Response(JSON.stringify({ models: [{ name: 'models/gemini-3-pro-image' }] }), { status: 200 });
  gem.calls.push(JSON.parse(init.body));
  return new Response(JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { role: 'model', parts: [{ inlineData: { mimeType: 'image/png', data: pngB64(16, 16, { fill: (shade++) % 250 }) } }] } }] }), { status: 200 });
});
w.answer(/api\.anthropic\.com\/v1\/messages/, async (u, init) => {
  const body = JSON.parse(init.body); anth.calls.push(body); const sys = String(body.system || ''); let text = '{}';
  if (/producing a coordinated set/.test(sys)) text = JSON.stringify({ pieces: [{ channel: 'instagram', headline: 'Mining pays its way', support: 'Royalties fund hospitals and schools.', cta: 'Read more', caption: 'Where royalties go.', alt: 'A teal tile', visual: 'A regional road at dusk', claims: [], hashtags: [], plan: JSON.parse(JSON.stringify(PLAN)) }] });
  else if (/You are the creative team/.test(sys)) text = JSON.stringify(reviseAnswer);
  else if (/art director inspecting a rendered social tile/.test(sys)) text = JSON.stringify(inspectAnswer || { fidelity: 4, hierarchy: 4, readability: 4, relevance: 4, identity: 4, reasons: {}, words: { present: ['Mining pays its way'], wrong: [], missing: [] }, marks: { present: ['logo'], missing: [], wrong: [] }, issues: [], verdict: 'ship', fix: { kind: 'none', instruction: '' }, note: '' });
  else if (/suggesting the next things/.test(sys)) text = JSON.stringify({ design: [{ text: 'Move the headline to the top', why: 'w', basis: 'inferred', paid: false }], image: [{ text: 'A dawn photograph', why: 'w', paid: true }], typography: [{ text: 'Set the headline larger', why: 'w', paid: false }], copy: [{ text: 'Shorten the headline', why: 'w', paid: false }, { text: 'Open the caption with a question', why: 'w', paid: false }], concept: [] });
  return new Response(JSON.stringify({ content: [{ type: 'text', text }], stop_reason: 'end_turn', model: body.model }), { status: 200 });
});
const call = (m, p, b) => w.call(m, p, b, 'full-key'); const db = w.env.MIND_DB.db;
const run = async job => { let j = job; for (let i = 0; i < 5 && (j.state === 'queued' || j.state === 'running'); i++) j = (await call('POST', '/studio/job/step', { id: j.id })).body.job; return j; };
const jobOf = async id => (await call('GET', '/studio/job?id=' + id)).body.job;
const textOf = body => { const c0 = body.messages[0].content; return typeof c0 === 'string' ? c0 : c0.filter(x => x.type === 'text').map(x => x.text).join(''); };
const lastSeen = re => anth.calls.filter(b => re.test(String(b.system || ''))).pop();
await call('POST', '/brand/kit', { ns: 'mca', name: 'Minerals Council of Australia', palette: { primary: '#0E6A6E' }, campaigns: [{ id: 'national', name: 'Australian mining' }], facts: [], logoB64: pngB64(16, 16, { fill: 0x11 }), logoMime: 'image/png' });

let n = 0;
/** A Full AI piece with its painting on file. */
async function painted() {
  const k = 'pt' + (++n);
  const P = (await call('POST', '/studio/project', { ns: 'mca', campaign: 'national', title: 'Painted ' + n, brief: { objective: 'o', message: 'm', channels: ['instagram'], deliverable: 'visual', creationMode: 'finished' }, idem: k })).body.id;
  const j = await run((await call('POST', '/studio/job', { project: P, stage: 'copy', input: { channels: ['instagram'], deliverable: 'visual', acknowledge: true }, idem: k + 'c' })).body.job); if (j.state !== 'done') throw new Error(j.error);
  for (const id of j.result.renders) await run(await jobOf(id));
  const A = j.result.assets[0]; const x = { P, A };
  x.asset = async id => (await call('GET', '/studio/get?id=' + P)).body.assets.find(a => a.id === (id || A));
  x.cur = async id => { const a = await x.asset(id); return a.versions.find(v => v.id === a.current); };
  x.events = kind => db.prepare('SELECT data FROM studio_events WHERE project=? AND kind=? ORDER BY id').all(P, kind).map(r => JSON.parse(r.data));
  x.renders = () => db.prepare("SELECT id, state, input FROM studio_jobs WHERE project=? AND stage='render' ORDER BY created, rowid").all(P).map(r => Object.assign(r, { input: JSON.parse(r.input) }));
  x.direct = async (instruction, answer, o) => { reviseAnswer = answer; const r = await call('POST', '/studio/job', { project: P, stage: 'revise', input: Object.assign({ target: 'asset', asset: A, instruction }, o || {}), idem: k + ':' + Math.random() }); return run(r.body.job); };
  x.decide = eid => call('POST', '/studio/proposal', { project: P, eid, decision: 'do' });
  x.review = (o) => { const input = Object.assign({ asset: A }, o || {}); return call('POST', '/studio/job', { project: P, asset: A, stage: 'inspect', input, idem: k + 'i' + Math.random() }).then(r => run(r.body.job)); };
  const v = await x.cur(); if (v.mode !== 'finished' || !v.image || !v.image.key) throw new Error('the fixture is not a painted piece: ' + v.mode);
  return x;
}
const FIX = (kind, instruction) => ({ fidelity: 3, hierarchy: 3, readability: 3, relevance: 3, identity: 3, reasons: {}, words: { present: ['Mining pays its way'], wrong: [], missing: [] }, marks: { present: ['logo'], missing: [], wrong: [] }, issues: [{ text: 'The light is flat', severity: 'material', element: 'image' }], verdict: 'fix', fix: { kind, instruction, element: 'image', keeps: 'the rest' }, note: '' });

await T.t('PT1 new words on the tile are proposed as one painting; the caption changes at once', async () => {
  const x = await painted(); const v0 = await x.cur(); const r0 = x.renders().length;
  const j = await x.direct('Make the headline about schools and tidy the caption', { kind: 'text', reply: 'Both done.', changes: [{ asset: x.A, copy: { headline: 'Royalties build schools', caption: 'Royalties, put to work.' }, note: 'schools' }] }); eq(j.state, 'done', j.error);
  const v1 = await x.cur(); eq(v1.copy.caption, 'Royalties, put to work.', 'the caption is posted beside the tile, so it changes now'); eq(v1.copy.headline, v0.copy.headline, 'the headline on file still matches the one in the picture'); eq(v1.image.key, v0.image.key);
  const pr = x.events('proposal').pop(); ok(pr, 'a painting is proposed'); ok(/one render|1 render/i.test(pr.text) && /painted/i.test(pr.text), 'with what it is and what it costs: ' + (pr || {}).text); eq(x.renders().length, r0, 'nothing painted until someone confirms');
  const d = await x.decide(pr.eid); eq(d.status, 200, JSON.stringify(d.body)); eq(d.body.jobs.length, 1);
  const rj = await jobOf(d.body.jobs[0]); ok(rj.input.finished, 'the whole piece is painted, not a background'); eq((rj.input.marks || []).map(m => m.role), ['logo']); eq(rj.input.copy.headline, 'Royalties build schools'); ok(/Royalties build schools/.test(rj.input.prompt), 'the new words are in the brief to the painter');
  eq((await run(rj)).state, 'done'); const v2 = await x.cur(); eq(v2.copy.headline, 'Royalties build schools'); eq(v2.mode, 'finished'); ok(v2.image.key !== v0.image.key, 'a new painting'); eq(v2.copy.caption, 'Royalties, put to work.', 'the caption edit is kept');
});

await T.t('PT2 a direction about the look is proposed as one painting that continues the picture, whatever kind the model called it', async () => {
  for (const ans of [{ kind: 'render', render: { assets: [], visual: 'Warm dawn light', steps: ['warmer light'] } }, { kind: 'design', design: { assets: [], plan: PLAN, why: 'calmer' } }, { kind: 'layout', layout: { assets: [], headlineSize: 'larger' } }, { kind: 'layers', layers: { ops: [{ id: 'hl', y: 10 }] } }]) {
    const x = await painted(); const a0 = await x.asset(); const j = await x.direct('Warmer light and a bigger headline at the top', Object.assign({ reply: 'On it.' }, ans)); eq(j.state, 'done', ans.kind + ': ' + j.error);
    eq((await x.asset()).current, a0.current, ans.kind + ': nothing is laid over the painting');
    const pr = x.events('proposal').pop(); ok(pr && pr.render, ans.kind + ': a painting is proposed'); const d = await x.decide(pr.eid); eq(d.status, 200, JSON.stringify(d.body));
    const rj = await jobOf(d.body.jobs[0]); ok(rj.input.finished && rj.input.edit, ans.kind + ': the whole piece, continuing from this picture'); eq((rj.input.marks || []).length, 1, 'with its mark'); ok(/bigger headline at the top/.test(rj.input.prompt), 'in the team\'s own words');
    eq((await run(rj)).state, 'done'); const v = await x.cur(); eq(v.mode, 'finished'); eq(v.layout.layers.length, 0, 'and it is still one picture');
  }
});

await T.t('PT3 a proposal is not spent on another picture, and one that could not start stays open', async () => {
  const x = await painted(); await x.direct('Warmer light', { kind: 'render', reply: 'ok', render: { assets: [x.A], visual: 'Warm light' } }); const pr = x.events('proposal').pop();
  // someone is painting this piece already: refused, and the proposal is still there to press
  const busy = (await call('POST', '/studio/finished/regenerate', { asset: x.A, instruction: 'cooler light' })).body; const r1 = await x.decide(pr.eid); eq(r1.status, 409, JSON.stringify(r1.body)); eq(r1.body.error, 'render_in_flight'); eq(x.events('decided').length, 0, 'not recorded as decided');
  await run(await jobOf(busy.job)); // and now the piece holds another picture than the one the proposal was about
  const n0 = x.renders().length; const r2 = await x.decide(pr.eid); eq(r2.status, 409, JSON.stringify(r2.body)); eq(r2.body.error, 'other_picture'); ok(/nothing was spent/i.test(r2.body.detail), r2.body.detail); eq(x.renders().length, n0);
});

await T.t('PT4 an adaptation is planned for its own shape and painted on request, never handed the other shape\'s bitmap', async () => {
  const x = await painted(); const v0 = await x.cur(); const j = await x.direct('Make a LinkedIn version', { kind: 'adapt', reply: 'One for LinkedIn.', adapt: { from: x.A, pieces: [{ channel: 'linkedin', format: '16:9', copy: { headline: 'Mining pays its way' } }] } }); eq(j.state, 'done', j.error);
  const id = j.result.changed[0]; const v = await x.cur(id); eq(v.mode, 'finished'); ok(!(v.image && v.image.key), 'the 4:5 painting is not filed as a 16:9 one'); ok(v.layout.finished, 'planned as a painted piece'); ok(v.layout.stage.w > v.layout.stage.h, 'in its own shape');
  const pr = x.events('proposal').pop(); ok(pr && pr.assets.indexOf(id) >= 0, 'its painting is proposed with its cost'); const d = await x.decide(pr.eid); eq(d.status, 200, JSON.stringify(d.body)); const rj = await run(await jobOf(d.body.jobs[0])); eq(rj.state, 'done', rj.error); ok(rj.input.finished && rj.input.aspect === '16:9');
  const v2 = await x.cur(id); ok(v2.image && v2.image.key && v2.image.key !== v0.image.key);
});

await T.t('PT5 a painted piece regenerated keeps the other words painted on it', async () => {
  const x = await painted(); const v0 = await x.cur(); eq((v0.layout.bakedText || []).map(t => t.text), ['THE FACTS'], 'the label is on the record');
  const r = (await call('POST', '/studio/finished/regenerate', { asset: x.A, instruction: 'warmer light' })).body; const rj = await run(await jobOf(r.job)); eq(rj.state, 'done', rj.error);
  ok(/THE FACTS/.test(rj.input.prompt), 'the painter is told every word on the tile'); const v1 = await x.cur(); eq((v1.layout.bakedText || []).map(t => t.text), ['THE FACTS'], 'and the record keeps it, so a review does not call it unapproved');
  ok(/keep/i.test(rj.input.prompt) && /change only/i.test(rj.input.prompt), 'an edit says what stays');
});

await T.t('PT6 a correction is painted as the whole piece with its mark; one that could not start is not recorded', async () => {
  for (const kind of ['edit', 'render', 'design']) {
    const x = await painted(); inspectAnswer = FIX(kind, 'Give the sky more depth'); const i = await x.review(); eq(i.state, 'done', i.error); const ins = x.events('inspection').pop(); ok(ins.fix, kind); ok(ins.fix.kind !== 'design', 'a painted piece is never offered a free layout correction (got ' + ins.fix.kind + ')');
    const r = await call('POST', '/studio/inspection/apply', { project: x.P, eid: ins.eid }); eq(r.status, 200, JSON.stringify(r.body)); const rj = await jobOf(r.body.job); eq(rj.stage, 'render', kind); ok(rj.input.finished, kind + ': the whole piece'); eq((rj.input.marks || []).map(m => m.role), ['logo'], kind + ': with its mark file'); eq(!!rj.input.edit, kind !== 'render', kind + ': an edit continues the picture, a re-brief starts again');
    ok(/more depth/.test(rj.input.prompt)); eq((await run(rj)).state, 'done');
  }
  const x = await painted(); inspectAnswer = FIX('edit', 'Give the sky more depth'); await x.review(); const ins = x.events('inspection').pop();
  const busy = (await call('POST', '/studio/finished/regenerate', { asset: x.A, instruction: 'cooler light' })).body; ok(busy.job);
  const r = await call('POST', '/studio/inspection/apply', { project: x.P, eid: ins.eid }); eq(r.status, 409, JSON.stringify(r.body)); eq(x.events('inspection_applied').length, 0, 'a correction that never ran is not recorded as applied');
  inspectAnswer = null;
});

await T.t('PT7 two corrections stop the automatic review; a person\'s request is always read; a fresh picture starts again', async () => {
  const x = await painted(); inspectAnswer = FIX('edit', 'More depth');
  for (let i = 0; i < 2; i++) { await x.review(); const ins = x.events('inspection').pop(); const r = await call('POST', '/studio/inspection/apply', { project: x.P, eid: ins.eid }); eq(r.status, 200, JSON.stringify(r.body)); eq((await run(await jobOf(r.body.job))).state, 'done'); }
  eq((await x.review()).result.verdict, 'stop', 'the automatic pass stops after two, as before');
  const asked = await x.review({ asked: true }); eq(asked.state, 'done', asked.error); ok(asked.result.verdict !== 'stop', 'a person who asks for a review gets one'); eq(x.events('inspection').pop().round <= x.events('inspection').pop().of, true, 'and it never says round 3 of 2');
  const r = (await call('POST', '/studio/finished/regenerate', { asset: x.A, copy: { headline: 'A new start' } })).body; eq((await run(await jobOf(r.job))).state, 'done');
  const fresh = await x.review(); ok(fresh.result.verdict !== 'stop', 'a fresh painting is read again'); eq(fresh.result.round, 1);
  inspectAnswer = null;
});

await T.t('PT8 the Partner is told what was said before, in order', async () => {
  const x = await painted(); await x.direct('Give me some other headlines', { kind: 'alternatives', reply: 'Three to pick from.', alternatives: { asset: x.A, field: 'headline', options: [{ text: 'Royalties at work' }, { text: 'Where royalties go' }, { text: 'Paid in full' }] } });
  await x.direct('The second one', { kind: 'question', reply: 'r', question: 'Shall I paint it?' });
  const t = textOf(lastSeen(/You are the creative team/)); ok(/THE CONVERSATION SO FAR/.test(t), 'the conversation travels with the instruction');
  ok(t.indexOf('Give me some other headlines') >= 0 && t.indexOf('2. "Where royalties go"') > t.indexOf('Give me some other headlines'), 'what was asked, then what was offered, numbered: ' + t.slice(t.indexOf('THE CONVERSATION'), t.indexOf('THE CONVERSATION') + 500));
  await x.direct('Yes please', { kind: 'question', reply: 'r', question: 'q' }); ok(/Shall I paint it\?/.test(textOf(lastSeen(/You are the creative team/))), 'its own question is there when it is answered');
});

await T.t('PT9 the review and the suggestions know the piece is painted', async () => {
  const x = await painted(); await x.review(); const t = textOf(lastSeen(/art director inspecting/)); ok(/never offer "?design"?/i.test(t), 'the reviewer is told there are no layers to move');
  const s = (await call('POST', '/studio/suggest', { asset: x.A })).body; ok(s.ok, JSON.stringify(s)); ok(s.design.every(i => i.paid) && s.typography.every(i => i.paid), 'a change to the picture costs a render and says so'); eq(s.copy.map(i => i.paid), [true, false], 'words on the tile are painted; the caption is free');
});

w.restore();
const done = T.done(); process.exit(done.fail ? 1 : 0);
