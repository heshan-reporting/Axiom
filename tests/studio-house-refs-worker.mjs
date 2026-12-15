/* House references (15 December 2026). The owner: every new creative for a client should look like that client's live work
 * without anyone adding references to each project, and a brief that asks for a "new AI concept" switches that off. An artwork
 * in the client's memory flagged as a house reference is attached as a picture to any project whose own references leave a
 * picture slot free.
 *   HR1 the flag: set at filing or on artwork already on file, taken off again; only true is stored; another client's or an
 *       unknown artwork refuses the whole request; a read key, a guest link and a link scoped to another client are refused
 *   HR2 a project with no references gets up to two house pictures: its campaign's first (newest first), then client-wide,
 *       never another campaign's; the pack, the prompt text and the manifest name them by artwork id
 *   HR3 a project's own references come first: with two of its own it gets none, with one it gets one after its own
 *   HR4 a brief that asks for a new AI concept gets none, by its words or by the brief field, and is told so; look: house
 *       answers the question whatever the words say
 *   HR5 the image model: a house reference a plan names is resolved for this client and campaign only, and never under a
 *       new-AI-concept brief; another client's, another campaign's and unflagged artwork are not sent
 *   HR6 a client with no flagged artwork is unchanged, and a client is unchanged again once its flags are taken off
 *   HR7 the team's choice of no references, or of named ones, leaves the house pictures out and says so
 *   HR8 readiness: flagged artwork covers "no approved reference" and is named as what covers it; an undescribed one does not
 *   HR9 the suggestion fingerprint moves when the house references on offer change, and not for a client without any
 * Providers MOCKED. Run: node --experimental-sqlite tests/studio-house-refs-worker.mjs */
import { workerEnv, suite, eq, ok } from './worker-env.mjs';
import { pngB64 } from './png.mjs';
const T = suite('studio-house-refs-worker (flagged artwork stands in as reference pictures for a project with none)');
const GUESTS = { 'guest-any-00001': { n: 'Tester', r: 'full', until: '2999-01-01' }, 'guest-aep-00001': { n: 'Laura', r: 'full', ns: ['aep'], until: '2999-01-01' } };
const w = await workerEnv({ keys: { 'full-key': { n: 'Hesh', r: 'full' }, 'read-key': { n: 'Reader', r: 'read' } }, env: { GEMINI_KEY: 'g', AXIOM_GUEST_KEYS: JSON.stringify(GUESTS) } });
let describer = 'ok';
w.answer(/generativelanguage/, async () => describer === 'ok'
  ? new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Portrait tile. A yellow haul truck under a blue sky; heavy sans-serif headline top left, the key figure in orange; logo bottom right.' }] } }] }), { status: 200 })
  : new Response(JSON.stringify({ error: { code: 429, message: 'Resource has been exhausted' } }), { status: 429 }));
const call = (m, p, b, k) => w.call(m, p, b, k === undefined ? 'full-key' : k); const X = w.mod.__test;
const png = pngB64(16, 16, { fill: 0x40 });
const wait = ms => new Promise(r => setTimeout(r, ms));
await call('POST', '/brand/kit', { ns: 'mca', name: 'Minerals Council of Australia', voice: 'Plain.', campaigns: [{ id: 'national', name: 'National' }, { id: 'local', name: 'Local' }, { id: 'critical', name: 'Critical minerals' }] });
await call('POST', '/brand/kit', { ns: 'aep', name: 'Australian Energy Producers', voice: 'Plain.' });
const file = async (ns, title, campaign, house) => { await wait(3); const r = await call('POST', '/engine/artwork', { ns, title, imageB64: png, mime: 'image/png', meta: Object.assign({}, campaign ? { campaign } : {}, house === undefined ? {} : { house }) }); if (r.status !== 200) throw new Error(r.text.slice(0, 200)); return r.body.artwork; };
const mk = async (ns, campaign, brief, title) => (await call('POST', '/studio/project', { ns, campaign, title: title || 'Jobs in the regions', brief: Object.assign({ objective: 'Show what mining pays for', message: 'Mining pays for services', campaignConfirmed: true, campaignMode: campaign ? 'existing' : 'standalone' }, brief || {}) })).body.id;
const proj = async id => (await call('GET', '/studio/get?id=' + id)).body;
const compile = async (id, refs) => X.stCompileContext(w.env, await proj(id), { channels: [], stage: 'test', refs: refs || { images: 2 }, art: 4 });
const addRef = async (project, name, purpose) => { const r = await call('POST', '/studio/reference', { project, kind: 'image', name, purpose: purpose || 'approved', imageB64: png, analyse: false }); if (r.status !== 200) throw new Error(r.text.slice(0, 200)); return r.body.id; };
const flag = (ns, ids, house, key) => call('POST', '/engine/artwork/house', { ns, ids, house }, key);
const NONE = '\nREFERENCES: none on the project. Work from the kit, the campaign identity and the client\'s artwork memory.';

// the client's memory before anything is flagged: five national pieces, one local, one critical, one client-wide, and one of another client's
const N1 = await file('mca', 'Live ad national one', 'national'), N2 = await file('mca', 'Live ad national two', 'national'), N3 = await file('mca', 'Live ad national three', 'national');
const OLD = await file('mca', 'Old national tile', 'national');
const LOC = await file('mca', 'Live ad local', 'local'), CRIT = await file('mca', 'Live ad critical', 'critical'), CW = await file('mca', 'Live ad client-wide', '');
const AEP = await file('aep', 'An AEP tile', '');
const PN = await mk('mca', 'national'), PC = await mk('mca', 'critical'), PM = await mk('mca', ''), PA = await mk('aep', '');
let before = null;

await T.t('HR1: the flag is set at filing or on artwork on file, and taken off; only true is stored; a foreign or unknown artwork, a read key and guest links are refused', async () => {
  eq((await compile(PN)).refs.images.length, 0, 'nothing is flagged yet');
  const filed = await file('mca', 'Filed as house', 'critical', true); eq(filed.house, true);
  const odd = await file('mca', 'Filed with an odd value', 'local', 'yes'); eq(odd.house, undefined, 'only true is a flag');
  before = await compile(PN); eq(before.refs.images.length, 0, 'another campaign\'s flag gives the national project nothing'); eq(before.refs.text, NONE);
  let list = (await call('GET', '/engine/artworks?ns=mca&house=1')).body.artworks; eq(list.map(a => a.title), ['Filed as house']); eq(list[0].meta.house, true); eq(list[0].meta.houseSet.by, 'Hesh');
  ok(!('house' in (await call('GET', '/engine/artworks?ns=mca')).body.artworks.find(a => a.id === odd.id).meta), 'the odd value was not stored');
  const r = await flag('mca', [N1.id, N2.id, N3.id, LOC.id, CW.id], true); eq([r.status, r.body.changed, r.body.house], [200, 5, true], r.text.slice(0, 300)); ok(!r.body.warning, 'all described');
  eq((await flag('mca', [N1.id], true)).body.changed, 0, 'flagging again changes nothing');
  list = (await call('GET', '/engine/artworks?ns=mca&house=1')).body.artworks; eq(list.length, 6);
  // refusals: nothing is written by any of them
  eq((await flag('mca', [N1.id, AEP.id], false)).body.error, 'artwork_not_owned'); eq((await flag('mca', [N1.id, 'nosuchartwork'], false)).body.error, 'unknown_artwork');
  eq((await flag('aep', [N1.id], false)).status, 403, 'naming another client does not reach this one\'s artwork');
  eq((await call('POST', '/engine/artwork/house', { ids: [N1.id], house: false })).body.error, 'missing_ns');
  eq((await call('POST', '/engine/artwork/house', { ns: 'mca', house: false })).body.error, 'missing_id');
  eq((await call('POST', '/engine/artwork/house', { ns: 'mca', ids: [N1.id], house: 'no' })).body.error, 'bad_house');
  eq((await flag('mca', [N1.id], false, 'read-key')).status, 403);
  const g = await flag('mca', [N1.id], false, 'guest-any-00001'); eq([g.status, g.body.error], [403, 'guest_live_memory']);
  const s = await flag('aep', [N1.id], false, 'guest-aep-00001'); eq([s.status, s.body.error], [403, 'guest_client_scope'], s.text.slice(0, 200));
  eq((await call('GET', '/engine/artworks?ns=mca&house=1')).body.artworks.length, 6, 'no refusal wrote anything');
  // taken off, and put back
  const off = await flag('mca', [filed.id], false); eq([off.body.changed, off.body.house], [1, false]);
  const m = (await call('GET', '/engine/artworks?ns=mca')).body.artworks.find(a => a.id === filed.id).meta; ok(!('house' in m) && !('houseSet' in m), JSON.stringify(m));
});

await T.t('HR2: a project with no references gets up to two house pictures - its campaign\'s first, newest first, then client-wide, never another campaign\'s - named in the pack and the manifest', async () => {
  const cc = await compile(PN);
  eq(cc.refs.images.map(im => im.ref), [N3.id, N2.id], 'the two newest of the national campaign'); ok(cc.refs.images.every(im => im.purpose === 'house' && im.b64 && im.mime === 'image/png'));
  ok(/HOUSE REFERENCES - THE CLIENT'S OWN PUBLISHED WORK/.test(cc.pack.text) && cc.pack.text.indexOf('[' + N3.id + '] Live ad national three (house; from the client\'s artwork memory, campaign national) - Portrait tile.') > 0, cc.pack.text.slice(0, 900));
  ok(/\[attached as an image\]/.test(cc.pack.text) && cc.pack.text.indexOf(LOC.id) < 0 && cc.pack.text.indexOf(OLD.id) < 0, 'another campaign\'s and an unflagged piece are not in the pack');
  eq(cc.pack.record.attached, [N3.id, N2.id]); eq(cc.pack.record.house.map(h => h.id), [N3.id, N2.id]); eq(cc.pack.record.groups.house, 2);
  eq(cc.manifest.references.house, [{ id: N3.id, name: 'Live ad national three', campaign: 'national' }, { id: N2.id, name: 'Live ad national two', campaign: 'national' }]);
  eq(cc.manifest.references.attached.map(a => a.purpose), ['house', 'house']);
  ok(cc.refs.rows.some(r => r.id === N3.id), 'a plan may name the artwork id: it is among the known references');
  // a campaign with no flagged piece of its own is shown the client-wide one; a project with no campaign only the client-wide one
  const c2 = await compile(PC); eq(c2.refs.images.map(im => im.ref), [CW.id], 'critical has none flagged now: the client-wide one');
  await flag('mca', [CRIT.id], true);
  const c3 = await compile(PC); eq(c3.refs.images.map(im => im.ref), [CRIT.id, CW.id], 'the campaign\'s own first, then the client-wide one');
  const c4 = await compile(PM); eq(c4.refs.images.map(im => im.ref), [CW.id], 'no campaign: no campaign\'s look is borrowed');
  // one picture where the stage asks for one
  eq((await compile(PN, { images: 1 })).refs.images.map(im => im.ref), [N3.id]);
});

await T.t('HR3: the project\'s own references come first - with two of its own it gets none, with one it gets one after its own', async () => {
  const P1 = await mk('mca', 'national'); const r1 = await addRef(P1, 'Approved tile');
  const one = await compile(P1); eq(one.refs.images.map(im => im.ref), [r1, N3.id], 'its own, then one house picture');
  ok(one.pack.text.indexOf('APPROVED DESIGNS') < one.pack.text.indexOf('HOUSE REFERENCES'), 'listed in the order attached');
  eq(one.manifest.references.house.map(h => h.id), [N3.id]);
  const r2 = await addRef(P1, 'Brand sheet', 'brand');
  const two = await compile(P1); eq(two.refs.images.map(im => im.ref).sort(), [r1, r2].sort(), 'two of its own: no slot is free');
  ok(!/HOUSE REFERENCES/.test(two.pack.text) && !two.manifest.references.house && !('house' in two.pack.record) && !('house' in two.pack.record.groups), 'and nothing says house');
});

await T.t('HR4: a brief that asks for a new AI concept gets none, by its words or the brief field, and is told so; look: house answers whatever the words say', async () => {
  const PW = await mk('mca', 'national', { objective: 'A new AI concept for the jobs story' });
  const cw = await compile(PW); eq(cw.refs.images.length, 0); eq(cw.refs.rows.length, 0);
  ok(/NEW CONCEPT: the brief asks for a new creative direction, so the client's house reference pictures \(4 on file\) are not attached/.test(cw.pack.text), cw.pack.text);
  const om = cw.manifest.omitted.find(o => o.what === 'house reference pictures'); ok(om && /new AI concept \(in its words\)/.test(om.why), JSON.stringify(cw.manifest.omitted)); ok(!cw.manifest.references.house);
  const PF = await mk('mca', 'national', { look: 'new' }); const cf = await compile(PF); eq(cf.refs.images.length, 0); ok(/set on the brief/.test(cf.manifest.omitted.find(o => o.what === 'house reference pictures').why));
  eq((await proj(PF)).brief.look, 'new', 'the field is kept on the brief');
  const PH = await mk('mca', 'national', { objective: 'A totally new creative for the jobs story', look: 'house' }); eq((await compile(PH)).refs.images.length, 2, 'look: house has answered');
  const PT = await mk('mca', 'national', {}, 'Royalties - new AI concept'); eq((await compile(PT)).refs.images.length, 0, 'said in the title');
  // what counts as asking, and what the brief keeps
  const said = (objective, look) => X.stNewConcept({ title: 't', brief: Object.assign({ objective }, look ? { look } : {}) });
  eq([said('Give us a new AI concept'), said('a totally new creative, please'), said('we want a fresh creative direction'), said('a completely fresh look')], ['words', 'words', 'words', 'words']);
  eq([said('New jobs figures for the concept of royalties'), said('a new tile for the AI summit'), said('refresh the creative')], ['', '', ''], 'near misses are not a request');
  eq([said('x', 'new'), said('a new AI concept', 'house')], ['field', '']);
  eq([X.stBriefNorm({ look: 'new' }).look, X.stBriefNorm({ look: 'house' }).look, 'look' in X.stBriefNorm({ look: 'bold' }), 'look' in X.stBriefNorm({})], ['new', 'house', false, false]);
});

await T.t('HR5: the image model gets a house reference a plan names for this client and campaign only, and never under a new-AI-concept brief', async () => {
  const p = await proj(PN); const ex = [];
  const out = await X.stRefsForGemini(w.env, p, [{ id: N3.id, role: 'the look' }, { id: CW.id, role: '' }, { id: LOC.id, role: '' }, { id: OLD.id, role: '' }, { id: AEP.id, role: '' }, { id: 'nosuchartwork', role: '' }], { excluded: ex });
  eq(out.map(o => o.id), [N3.id, CW.id], 'this campaign\'s and the client-wide one'); ok(out.every(o => o.data && o.mime === 'image/png' && o.house));
  ok(/^the look \(house reference: Live ad national three; the client's own published work - start from its look, never copy its words, figures or claims\)$/.test(out[0].role), out[0].role);
  eq(ex.map(e => e.id), [LOC.id], 'another campaign\'s is left out and said'); ok(/a house reference of the campaign local, not national/.test(ex[0].reason));
  const PW = await mk('mca', 'national', { look: 'new' }); const ex2 = [];
  eq((await X.stRefsForGemini(w.env, await proj(PW), [{ id: N3.id, role: '' }], { excluded: ex2 })).length, 0); ok(/new AI concept/.test(ex2[0].reason));
  eq((await X.stRefsForGemini(w.env, await proj(PA), [{ id: N3.id, role: '' }], { excluded: [] })).length, 0, 'another client\'s project never resolves it');
});

await T.t('HR6: a client with no flagged artwork is unchanged, and a client is unchanged again once its flags are taken off', async () => {
  const a = await compile(PA); eq(a.refs.images.length, 0); eq(a.refs.text, NONE); eq(a.pack.text, NONE);
  ok(!a.refs.house && !a.manifest.references.house && !('house' in a.pack.record) && !('house' in a.pack.record.groups) && !a.manifest.omitted.some(o => /house/.test(o.what)));
  eq(a.pack.record, { mode: 'recommended', attached: [], read: [], excluded: [], unavailable: [], groups: { identity: 0, approved: 0, composition: 0, imagery: 0, inspiration: 0, avoid: 0 } }, 'the pack record is what it was before house references existed');
  const flagged = (await call('GET', '/engine/artworks?ns=mca&house=1')).body.artworks.map(x => x.id);
  await flag('mca', flagged, false);
  const now = await compile(PN); eq(now.refs.text, before.refs.text); eq(now.refs.images.length, 0); eq(now.pack.record, before.pack.record); eq(now.manifest.references, before.manifest.references); eq(now.manifest.omitted, before.manifest.omitted);
  await flag('mca', flagged, true);
  eq((await compile(PN)).refs.images.length, 2, 'and back on');
});

await T.t('HR7: the team\'s choice of no references, or of named ones, leaves the house pictures out and says so', async () => {
  const none = await compile(PN, { images: 2, mode: 'none' }); eq(none.refs.images.length, 0); ok(!/HOUSE REFERENCES/.test(none.pack.text) && !none.manifest.references.house);
  ok(none.manifest.omitted.some(o => o.what === 'reference' && o.id === N3.id && /chose to use no references/.test(o.why)), JSON.stringify(none.manifest.omitted));
  const P2 = await mk('mca', 'national'); const r1 = await addRef(P2, 'Chosen tile');
  const chosen = await compile(P2, { images: 2, mode: 'chosen', chosen: [r1], attachChosen: true }); eq(chosen.refs.images.map(im => im.ref), [r1], 'only what the team chose'); ok(!chosen.manifest.references.house);
});

await T.t('HR8: flagged artwork covers "no approved reference" and is named as what covers it; an undescribed one does not', async () => {
  const inv = (await call('GET', '/brand/inventory?ns=mca&campaign=local')).body; ok(!inv.missing.some(m => m.code === 'no_approved_reference'), JSON.stringify(inv.missing).slice(0, 300));
  eq([inv.covered[0].code, inv.covered[0].by, inv.covered[0].n], ['no_approved_reference', 'house', 2], 'the local one and the client-wide one'); ok(/2 house references from the artwork memory stand in/.test(inv.covered[0].text), inv.covered[0].text);
  const art = inv.usable.find(u => u.kind === 'artwork'); eq(art.house, 2); ok(/2 of them are house references, attached as pictures/.test(art.reaches), art.reaches);
  ok(inv.missing.some(m => m.code === 'placement_unobserved'), 'where the mark sits is still unobserved');
  const a = (await call('GET', '/brand/inventory?ns=aep')).body; ok(a.missing.some(m => m.code === 'no_approved_reference') && !a.covered, 'a client with none keeps the gap');
  describer = 'fail'; const und = await file('aep', 'Stored, not described', '', true); describer = 'ok'; eq(und.described, false);
  const a2 = (await call('GET', '/brand/inventory?ns=aep')).body; ok(a2.missing.some(m => m.code === 'no_approved_reference') && !a2.covered, 'an undescribed house reference is not attached, so it covers nothing');
  eq((await compile(PA)).refs.images.length, 0);
  const again = await flag('aep', [und.id], true); ok(/not described yet and will not be attached/.test(again.body.warning || ''), JSON.stringify(again.body));
  await flag('aep', [und.id], false);
});

await T.t('HR9: the suggestion fingerprint moves when the house references on offer change, and not for a client without any', async () => {
  const fp = async id => (await X.stSuggestFingerprint(w.env, await proj(id), { id: 'asset1' }, { id: 'v1' })).parts.artwork;
  const a0 = await fp(PA), n0 = await fp(PN);
  await flag('mca', [N1.id], false); const n1 = await fp(PN); ok(n1 !== n0, 'one fewer on offer'); eq(await fp(PA), a0, 'another client is not touched');
  await flag('mca', [N1.id], true); eq(await fp(PN), n0, 'the same offer hashes the same');
  const PW = await mk('mca', 'national', { look: 'new' }); ok((await fp(PW)) !== n0, 'held back by the brief is a different context');
});

const res = T.done(); process.exit(res.fail ? 1 : 0);
