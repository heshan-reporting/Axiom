/* A Full AI piece that could not be approved (build p87). Providers MOCKED: nothing is spent.
 *
 * Reported by the Brisbane team on 17 December 2026. Our own brief to the copywriter said "Instagram with the human consequence"; the
 * model set THE HUMAN CONSEQUENCE above the headline, it was painted, and every later reading called it unapproved. The client's logo is
 * lettering, the reader answered "wordmark", and the piece was held for a missing logo that was plainly there. No button fixed either.
 *
 *   AP1 words that are the brief's own (an angle, a role, the direction's title) never reach a tile; real labels do
 *   AP2 the brief to the copywriter no longer hands it a phrase that reads as a label
 *   AP3 one already painted is read as a stray word, and one press paints it out, keeping everything else
 *   AP4 a logo that is lettering is read whatever the reader calls it; a mark that is missing or wrong still holds the piece
 *   AP5 the client's own name, read off its logo, is not an unapproved word
 * Run: node --experimental-sqlite tests/studio-approval-worker.mjs */
import { workerEnv, suite, eq, ok } from './worker-env.mjs';
import { pngB64 } from './png.mjs';
const T = suite('studio-approval-worker (a Full AI piece that can be approved)');
const anth = []; let label = 'THE FACTS', read = null, shade = 1;
const PLAN = () => ({ medium: 'photo-documentary', approach: 'artwork', mark: 'campaign', story: 'the credit, plainly', regions: [{ id: 'bg', role: 'background', x: 0, y: 0, w: 100, h: 100, prompt: 'A quiet regional road at dusk' }],
  elements: [{ id: 'kick', type: 'text', role: 'kicker', text: label, x: 8, y: 50, w: 40, h: 4, size: 2.2, color: '#FFFFFF' }, { id: 'hl', type: 'text', role: 'headline', x: 8, y: 59, w: 64, h: 16, size: 5.2, color: '#FFFFFF' }, { id: 'sp', type: 'text', role: 'support', x: 8, y: 76, w: 64, h: 8, size: 2.6, color: '#FFFFFF' }, { id: 'cta', type: 'text', role: 'cta', x: 8, y: 85, w: 40, h: 5, size: 2.4, color: '#FFFFFF' }] });
const w = await workerEnv({ env: { ANTHROPIC_API_KEY: 'test', GEMINI_KEY: 'g', STUDIO_PERSON_DAILY_IMAGES: '0', STUDIO_PERSON_DAILY_CALLS: '0' } });
w.answer(/generativelanguage/, async u => /\/models\?/.test(u) ? new Response(JSON.stringify({ models: [{ name: 'models/gemini-3-pro-image' }] }), { status: 200 })
  : new Response(JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { role: 'model', parts: [{ inlineData: { mimeType: 'image/png', data: pngB64(16, 16, { fill: (shade++) % 250 }) } }] } }] }), { status: 200 }));
const textOf = body => { const c0 = body.messages[0].content; return typeof c0 === 'string' ? c0 : c0.filter(x => x.type === 'text').map(x => x.text).join(''); };
const good = o => Object.assign({ fidelity: 4, hierarchy: 4, readability: 4, relevance: 4, identity: 4, reasons: {}, words: { present: ['Mining pays its way'], wrong: [], missing: [] }, marks: { present: ['logo'], missing: [], wrong: [] }, issues: [], verdict: 'ship', fix: { kind: 'none', instruction: '' }, note: '' }, o || {});
w.answer(/api\.anthropic\.com\/v1\/messages/, async (u, init) => {
  const body = JSON.parse(init.body); anth.push(body); const sys = String(body.system || ''); let out = {};
  if (/producing a coordinated set/.test(sys)) out = { pieces: [{ channel: 'instagram', headline: 'Mining pays its way', support: 'Royalties fund hospitals and schools.', cta: 'Read more', caption: 'Where royalties go.', alt: 'A teal tile', visual: 'A regional road at dusk', claims: [], hashtags: [], plan: PLAN() }] };
  else if (/art director inspecting a rendered social tile/.test(sys)) out = read ? read(textOf(body)) : good();
  return new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(out) }], stop_reason: 'end_turn', model: body.model }), { status: 200 });
});
const call = (m, p, b) => w.call(m, p, b, 'full-key');
const run = async job => { let j = job; for (let i = 0; i < 5 && (j.state === 'queued' || j.state === 'running'); i++) j = (await call('POST', '/studio/job/step', { id: j.id })).body.job; return j; };
const jobOf = async id => (await call('GET', '/studio/job?id=' + id)).body.job;
await call('POST', '/brand/kit', { ns: 'mca', name: 'Minerals Council of Australia', palette: { primary: '#0E6A6E' }, campaigns: [{ id: 'national', name: 'Australian mining' }], facts: [], logoB64: pngB64(16, 16, { fill: 0x11 }), logoMime: 'image/png' });
let n = 0;
async function painted(text) {
  label = text; read = null; const k = 'ap' + (++n);
  const P = (await call('POST', '/studio/project', { ns: 'mca', campaign: 'national', title: 'Painted ' + n, brief: { objective: 'o', message: 'm', channels: ['instagram'], deliverable: 'visual', creationMode: 'finished' }, idem: k })).body.id;
  const j = await run((await call('POST', '/studio/job', { project: P, stage: 'copy', input: { channels: ['instagram'], deliverable: 'visual', acknowledge: true }, idem: k + 'c' })).body.job); if (j.state !== 'done') throw new Error(j.error);
  const brief = (await jobOf(j.result.renders[0])).input; for (const id of j.result.renders) await run(await jobOf(id));
  const A = j.result.assets[0]; const x = { P, A, brief };
  x.asset = async () => (await call('GET', '/studio/get?id=' + P)).body.assets.find(a => a.id === A);
  x.cur = async () => { const a = await x.asset(); return a.versions.find(v => v.id === a.current); };
  x.review = async r => { read = r; const j2 = await run((await call('POST', '/studio/job', { project: P, asset: A, stage: 'inspect', input: { asset: A, requested: true, person: true }, idem: k + 'i' + Math.random() })).body.job); if (j2.state !== 'done') throw new Error(j2.error); return (await x.asset()).readiness; };
  x.regenerate = body => call('POST', '/studio/finished/regenerate', Object.assign({ asset: A }, body));
  return x;
}
const STRAY = 'THE HUMAN CONSEQUENCE';
/** A reader that reads the label off the picture and checks it against the inventory it was given, as the real one is told to. */
const reads = text => t => { const inv = (t.match(/ON THE TILE[^\n]*/) || [''])[0]; return good({ words: { present: ['Mining pays its way', text], wrong: inv.indexOf(text) >= 0 ? [] : [text], missing: [] } }); };

await T.t('AP1 the brief\'s own words never reach a tile; a real label does', async () => {
  for (const t of [STRAY, 'Human consequence', 'The plain ask', 'Figure and its source', 'Call to action', 'Key message']) { const x = await painted(t); ok(!new RegExp(t, 'i').test(x.brief.prompt), t + ' is not in the brief to the painter'); eq(x.brief.bakedText, [], t); }
  for (const t of ['THE FACTS', 'For regional Australia']) { const x = await painted(t); ok(x.brief.prompt.indexOf(t) >= 0, t + ' is kept'); eq(x.brief.bakedText.map(b => b.text), [t]); }
});

await T.t('AP2 the copywriter is not handed a phrase that reads as a label, and is told what a label is for', async () => {
  await painted('THE FACTS'); const sys = String(anth.filter(b => /producing a coordinated set/.test(String(b.system))).pop().system);
  ok(!/Instagram with the human consequence/.test(sys)); ok(/never the name of the angle/i.test(sys), 'said plainly');
});

await T.t('AP3 one already painted is a stray word, and one press paints it out', async () => {
  const x = await painted('THE FACTS'); const v = await x.cur();
  // a piece painted before this build: the record of the painting holds the label
  w.env.MIND_DB.db.prepare('UPDATE studio_versions SET layout=? WHERE id=?').run(JSON.stringify(Object.assign({}, v.layout, { bakedText: [{ role: 'kicker', text: STRAY }, { role: 'label', text: 'For regional Australia' }] })), v.id);
  const rd = await x.review(reads(STRAY)); ok(!rd.baked.verified, 'not waved through as the team\'s own words'); eq(rd.baked.wordProblem.wrong, [STRAY]);
  const none = await x.regenerate({ remove: ['Words that are not there'] }); eq(none.status, 409); eq(none.body.error, 'not_on_picture');
  const r = await x.regenerate({ remove: [STRAY] }); eq(r.status, 200, JSON.stringify(r.body)); eq(r.body.jobs.length, 1); const j = await jobOf(r.body.jobs[0]);
  ok(j.input.edit, 'the same picture, edited'); ok(/Remove the words "THE HUMAN CONSEQUENCE"/.test(j.input.prompt)); ok(!/kicker "THE HUMAN/.test(j.input.prompt), 'not asked for in the same breath'); ok(/For regional Australia/.test(j.input.prompt), 'the real label stays');
  eq((await run(j)).state, 'done'); eq((await x.review(reads('For regional Australia'))).baked.verified, true, 'approvable');
  eq((await call('POST', '/studio/approve', { asset: x.A, part: 'design', decision: 'approve', version: (await x.cur()).id, reason: 'ok' })).status, 200);
});

await T.t('AP4 a logo that is lettering is read whatever it is called; a missing or wrong one still holds the piece', async () => {
  const x = await painted('THE FACTS'); const m = async marks => (await x.review(() => good({ marks }))).baked;
  for (const seen of ['logo', 'wordmark', 'the wordmark', 'Minerals Council of Australia', 'Minerals Council of Australia logo']) eq((await m({ present: [seen], missing: [], wrong: [] })).verified, true, seen);
  for (const bad of [{ present: [], missing: ['logo'], wrong: [] }, { present: [], missing: [], wrong: [] }, { present: ['wordmark'], missing: ['logo'], wrong: [] }, { present: ['logo'], missing: [], wrong: ['wordmark'] }, { present: ['Another company badge'], missing: [], wrong: [] }]) eq((await m(bad)).verified, false, JSON.stringify(bad));
  ok(/call it "logo"/i.test(textOf(anth.filter(b => /art director inspecting/.test(String(b.system))).pop())), 'the reader is told which word to answer with');
});

await T.t('AP5 the client\'s name read off its logo is not an unapproved word', async () => {
  const x = await painted('THE FACTS'); const w1 = async wrong => (await x.review(() => good({ words: { present: ['Mining pays its way'], wrong, missing: [] } }))).baked.verified;
  eq(await w1(['MINERALS COUNCIL OF AUSTRALIA']), true); eq(await w1(['MINERALS COUNCIL OF AUSTRALIA', 'SALE']), false);
});
T.done();
