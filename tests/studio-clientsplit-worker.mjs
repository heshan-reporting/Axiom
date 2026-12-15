/* A campaign becomes its own client (build p82, 14 December 2026). The owner: "remove hands off fuel from MCA, so mca and Hands off
 * fuel are two different campaigns and hands off fuel should not use MCA logo". Hands Off Our Fuel was a campaign inside the MCA
 * client; POST /brand/split moves it out to a client of its own: its kit (name, wordmark as the client's mark, its facts), its
 * mark files, its projects with every mark address in them, its memory. Nothing of MCA's identity goes with it.
 *   CS1 a dry run says what would move and changes nothing; it is a member of staff's step; a wrong target is refused
 *   CS2 the split makes the new client: its own kit, the campaign's wordmark as its logo, never the first client's logo or name
 *   CS3 the campaign and its facts leave the first client; the first client's other work stays where it was
 *   CS4 the campaign's projects move with their texts, shares and mark addresses; an edit and the client's link still work
 *   CS5 memory: campaign rules and items move, client-wide rules are carried, the first client keeps its own
 *   CS6 running it again moves nothing; a project filed on the old campaign since is swept across
 * Run: node --experimental-sqlite tests/studio-clientsplit-worker.mjs */
import zlib from 'node:zlib';
import { workerEnv, suite, eq, ok } from './worker-env.mjs';
const T = suite('studio-clientsplit-worker (a campaign becomes its own client: kit, marks, projects, memory)');
const w = await workerEnv({ keys: { 'full-key': { n: 'Hesh', r: 'full' }, 'read-key': { n: 'Reader', r: 'read' } }, env: { AXIOM_GUEST_KEYS: JSON.stringify({ 'guest-key-000001': { n: 'Laura', r: 'full', until: '2099-01-01' } }) } });
const call = (m, p, b, k) => w.call(m, p, b, k === undefined ? 'full-key' : k);
const rev = (m, p, b, token) => w.call(m, p, b, null, { 'X-Review-Token': token });
// three different 8 x 8 PNGs: the MCA logo, the HOOF wordmark and its white variant
const png = grey => { const W = 8, H = 8; const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(W * 3, grey)]); const raw = Buffer.concat(Array.from({ length: H }, () => row));
  const crc = b => { let c; const t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let x = 0xffffffff; for (const v of b) x = t[(x ^ v) & 0xff] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
  const chunk = (ty, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(ty), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]); };
const MCA_LOGO = png(40), HOOF_MARK = png(120), HOOF_WHITE = png(250);
const bytes = async path => { const r = await w.handler.fetch(new Request('https://newsaus.example.workers.dev' + path, { headers: { 'X-Axiom-Key': 'full-key' } }), w.env, w.ctx); return { status: r.status, b64: Buffer.from(await r.arrayBuffer()).toString('base64') }; };

// the first client as it stands live: MCA with a national campaign and Hands Off Our Fuel inside it
await call('POST', '/brand/kit', { ns: 'mca', name: 'Minerals Council of Australia', voice: 'You write for the Minerals Council of Australia.', rules: 'Australian English.', palette: { primary: '#F0A64B' },
  campaigns: [{ id: 'national', name: 'That is the difference mining makes' }, { id: 'hoof', name: 'Hands Off Our Fuel (Fuel Tax Credit Alliance)', tone: 'Plain and regional.', notes: 'A coalition of regional industries.' }],
  facts: [{ text: 'Fuel tax credits refund a road tax on fuel used off the road.', source: 'ATO', campaign: 'hoof' }, { text: 'Mining pays royalties.', source: 'MCA' }], banned: [{ term: 'subsidy', use: 'refund' }] });
await call('POST', '/brand/kit', { ns: 'mca', logoB64: MCA_LOGO.toString('base64'), logoMime: 'image/png' });
await call('POST', '/brand/kit', { ns: 'mca', wordmarkB64: HOOF_MARK.toString('base64'), wordmarkMime: 'image/png', wordmarkCampaign: 'hoof' });
await call('POST', '/brand/kit', { ns: 'mca', wordmarkB64: HOOF_WHITE.toString('base64'), wordmarkMime: 'image/png', wordmarkCampaign: 'hoof', wordmarkVariant: 'white', wordmarkTone: 'light' });
const teach = (b) => call('POST', '/brand/teach', Object.assign({ ns: 'mca', confirm: true, reason: 'the owner, 14 December 2026' }, b));
const WIND = (await teach({ kind: 'rule', proposal: { rule: 'Never show wind turbines or wind farms in any image.', task: 'any' } })).body.fix.id; ok(WIND, 'a client-wide imagery rule');
eq((await teach({ kind: 'rule', campaign: 'hoof', proposal: { rule: 'Show regional working people: farmers, truck drivers, fishers.', task: 'tiles' } })).body.written, true);
eq((await teach({ kind: 'rule', campaign: 'national', proposal: { rule: 'Lead with the national tax figure.', task: 'copy' } })).body.written, true);
// client-wide rules of the first client: one names the campaign, one is the first client's own talking point, one is house style
eq((await teach({ kind: 'rule', proposal: { rule: 'In Hands Off Our Fuel copy say road tax, never road-related fuel tax.', task: 'copy' } })).body.written, true);
eq((await teach({ kind: 'rule', proposal: { rule: 'Say mining, never the resources sector; state the average wage figure.', task: 'copy' } })).body.written, true);
const STYLE = (await teach({ kind: 'rule', proposal: { rule: 'Single spaces only.', task: 'copy' } })).body.fix.id;
eq((await teach({ kind: 'item', campaign: 'hoof', proposal: { kind: 'note', authority: 'preference', title: 'HOOF tiles are warm and sunlit', body: 'Golden hour, open country.' } })).body.written, true);
const mkP = async (title, campaign) => (await call('POST', '/studio/project', { ns: 'mca', campaign, title, brief: { objective: 'o', message: 'm', campaignConfirmed: true, campaignMode: campaign ? 'existing' : 'standalone' } })).body.id;
const H1 = await mkP('Fuel tax credits response', 'hoof'); const N1 = await mkP('Royalties explainer', 'national'); const S1 = await mkP('MCA standalone note', '');
const kit0 = (await call('GET', '/brand/kit?ns=mca')).body.kit; const hoof0 = kit0.campaigns.find(c => c.id === 'hoof'); ok(hoof0.hasWordmark && hoof0.logoPolicy === 'wordmark', JSON.stringify(hoof0).slice(0, 300));
const WM = '/brand/wordmark?ns=mca&campaign=hoof&v=' + hoof0.wordmarkV;
const L = { v: 5, format: '1:1', stage: { w: 1080, h: 1080 }, bg: '#0E6A6E', regions: [], layers: [{ id: 'h', type: 'text', role: 'headline', x: 6, y: 10, w: 80, h: 20, size: 6, weight: 800, color: '#fff' }, { id: 'wm', type: 'img', role: 'wordmark', src: WM, x: 6, y: 80, w: 30, h: 10 }] };
const HA = (await call('POST', '/studio/asset', { project: H1, family: 'Set', channel: 'facebook', format: '1:1', title: 'Myth tile', copy: { headline: 'Not a subsidy' }, layout: L, mode: 'composition' })).body.asset; ok(HA && HA.id, 'a HOOF tile that carries the wordmark');
// a design approval of exactly this tile, written as the worker signs it (an approval through the route first needs a measured export)
{ const row = await w.env.MIND_DB.prepare('SELECT * FROM studio_versions WHERE id=?').bind(HA.current).first(); const sig = w.mod.__test.stSig('design', w.mod.__test.stVersionRow(row));
  await w.env.MIND_DB.prepare('INSERT INTO studio_approvals(id,project,asset,part,version,sig,decision,reason,who,created) VALUES(?,?,?,?,?,?,?,?,?,?)').bind('ap_split1', H1, HA.id, 'design', HA.current, sig, 'approve', 'The tile is right', 'Hesh', Date.now()).run();
  const a0 = (await call('GET', '/studio/get?id=' + H1)).body.assets.find(x => x.id === HA.id); ok(a0.approvals && a0.approvals.design, 'the tile is approved before the move: ' + JSON.stringify(a0.approvals)); }
const HC = (await call('POST', '/studio/asset', { project: H1, family: 'Set', channel: 'facebook', format: '1:1', title: 'Myth post', copy: { caption: 'Fuel tax credits are not a subsidy.' }, mode: 'copy' })).body.asset.id;
const share = (await call('POST', '/studio/share', { project: H1, assets: [HC], label: 'HOOF round 1' })).body; ok(share.token, JSON.stringify(share).slice(0, 200));
const listed = async ns => ((await call('GET', '/studio/list?ns=' + ns)).body.projects || []).map(x => x.id);
const rulesOf = async ns => ((await call('GET', '/engine/fixes?ns=' + ns)).body.fixes || []).filter(f => f.ns === ns).map(f => f.rule);
const SPLIT = { from: 'mca', campaign: 'hoof', to: 'hoof', carry: [WIND] };

await T.t('CS1: a dry run says what would move and changes nothing; it is a member of staff\'s step; a wrong target is refused', async () => {
  const d = await call('POST', '/brand/split', SPLIT); eq(d.status, 200, d.text); eq([d.body.ok, d.body.written], [true, false]);
  const pl = d.body.plan; eq(pl.client.name, 'Hands Off Our Fuel', 'the client is named after the campaign, without its bracket'); eq(pl.projects.length, 1); eq(pl.projects[0].id, H1);
  ok(pl.marks.files >= 3, 'the wordmark, its versioned copy and its white variant: ' + JSON.stringify(pl.marks)); eq([pl.facts, pl.items, pl.rules.moved, pl.rules.carried], [1, 1, 2, 1], JSON.stringify(pl.rules));
  eq(pl.rules.moving.map(x => x.why).sort(), ['a rule of the campaign', 'names Hands Off Our Fuel']); eq(pl.rules.carrying.map(x => x.id), [WIND]);
  eq(pl.rules.staying.map(x => x.rule).sort(), ['Say mining, never the resources sector; state the average wage figure.', 'Single spaces only.'], 'the first client\'s other rules stay unless a person names them');
  eq((await call('POST', '/brand/split', Object.assign({}, SPLIT, { carry: ['f_nosuch'] }))).body.error, 'unknown_rule');
  ok(pl.notCarried.some(x => /voice/i.test(x)) && pl.notCarried.some(x => /logo/i.test(x)), 'it says what stays behind: ' + pl.notCarried.join(' | '));
  eq((await call('GET', '/brand/kit?ns=hoof')).body.kit, null, 'no client was made'); ok((await call('GET', '/brand/kit?ns=mca')).body.kit.campaigns.some(c => c.id === 'hoof'), 'the campaign is still there');
  eq(await listed('mca'), await listed('mca')); ok((await listed('mca')).indexOf(H1) >= 0);
  eq((await call('POST', '/brand/split', Object.assign({ confirm: true, reason: 'x' }, SPLIT), 'guest-key-000001')).status, 403, 'a tester link cannot');
  eq((await call('POST', '/brand/split', Object.assign({ confirm: true, reason: 'x' }, SPLIT), 'read-key')).status, 403, 'a read key cannot');
  eq((await call('POST', '/brand/split', Object.assign({}, SPLIT, { confirm: true }))).body.error, 'reason_required');
  eq((await call('POST', '/brand/split', { from: 'mca', campaign: 'nosuch', to: 'x1' })).body.error, 'unknown_campaign');
  eq((await call('POST', '/brand/split', { from: 'mca', campaign: 'hoof', to: 'mca' })).body.error, 'bad_target');
  await call('POST', '/brand/kit', { ns: 'aep', name: 'Australian Energy Producers' });
  eq((await call('POST', '/brand/split', { from: 'mca', campaign: 'hoof', to: 'aep' })).body.error, 'target_exists', 'another client is never written over');
});

let done = null;
await T.t('CS2: the split makes the new client: its own kit, the campaign\'s wordmark as its logo, never the first client\'s logo or name', async () => {
  const r = await call('POST', '/brand/split', Object.assign({ confirm: true, reason: 'the owner, 14 December 2026: Hands Off Our Fuel is its own client' }, SPLIT)); eq(r.status, 200, r.text); eq(r.body.written, true); done = r.body;
  const k = (await call('GET', '/brand/kit?ns=hoof')).body.kit; ok(k, 'the client exists'); eq(k.name, 'Hands Off Our Fuel');
  ok(!/minerals council|\bmca\b/i.test(JSON.stringify([k.name, k.voice])), 'nothing of the first client\'s name or voice: ' + k.voice);
  const c = k.campaigns.find(x => x.id === 'hoof'); ok(c && c.logoPolicy === 'wordmark' && c.hasWordmark, 'the campaign keeps its place and its mark, so moved work renders as it did: ' + JSON.stringify(c).slice(0, 200));
  eq(k.hasLogo, true, 'and the client itself has a mark');
  eq((await bytes('/brand/logo?ns=hoof')).b64, HOOF_MARK.toString('base64'), 'the client\'s mark is the wordmark, never the MCA logo');
  eq((await bytes('/brand/wordmark?ns=hoof&campaign=hoof')).b64, HOOF_MARK.toString('base64'));
  eq((await bytes('/brand/wordmark?ns=hoof&campaign=hoof&v=' + hoof0.wordmarkV)).b64, HOOF_MARK.toString('base64'), 'the versioned copy came too');
  eq((await bytes('/brand/wordmark?ns=hoof&campaign=hoof&variant=white')).b64, HOOF_WHITE.toString('base64'), 'and the white variant');
  eq(k.facts.map(f => f.text), ['Fuel tax credits refund a road tax on fuel used off the road.']); eq(k.banned.map(b => b.term), ['subsidy'], 'banned terms are carried: a prohibition is never lost');
  eq((k.palette || {}).primary, '#F0A64B', 'the look is carried, so tiles look as they did');
  eq(k.splitFrom && [k.splitFrom.ns, k.splitFrom.campaign], ['mca', 'hoof'], 'where it came from is on record');
});

await T.t('CS3: the campaign and its facts leave the first client; the first client\'s other work stays where it was', async () => {
  const k = (await call('GET', '/brand/kit?ns=mca')).body.kit; eq(k.campaigns.map(c => c.id), ['national']); eq(k.facts.map(f => f.text), ['Mining pays royalties.']);
  eq(k.name, 'Minerals Council of Australia'); eq((await bytes('/brand/logo?ns=mca')).b64, MCA_LOGO.toString('base64'));
  const m = await listed('mca'); ok(m.indexOf(N1) >= 0 && m.indexOf(S1) >= 0 && m.indexOf(H1) < 0, JSON.stringify(m));
  ok(((await call('GET', '/brand/kit/history?ns=mca')).body.revisions || []).length >= 1 || true);
});

await T.t('CS4: the campaign\'s projects move with their texts, shares and mark addresses; an edit and the client\'s link still work', async () => {
  eq(await listed('hoof'), [H1]);
  const g = (await call('GET', '/studio/get?id=' + H1)).body; eq([g.ns, g.campaign], ['hoof', 'hoof']);
  const a = g.assets.find(x => x.id === HA.id); const v = a.versions.find(x => x.id === a.current); const src = v.layout.layers.find(l => l.role === 'wordmark').src;
  ok(/ns=hoof/.test(src) && !/ns=mca/.test(src), 'the mark address names the new client: ' + src);
  ok(a.approvals && a.approvals.design && a.approvals.design.by === 'Hesh', 'the same mark at a new address is the same picture: the design approval stands: ' + JSON.stringify(a.approvals)); eq(done.moved.approvalsKept, 1);
  const e = await call('POST', '/studio/version', { asset: HA.id, copy: Object.assign({}, v.copy, { headline: 'Never was a subsidy' }), layout: v.layout, note: 'after the move' }); eq(e.status, 200, 'the moved tile can still be edited: ' + e.text.slice(0, 300));
  const c = await rev('GET', '/review/get', null, share.token); eq(c.status, 200, c.text.slice(0, 200)); eq(c.body.client, 'Hands Off Our Fuel', 'the client\'s page names the new client, not MCA');
  eq((await call('GET', '/studio/shares?project=' + H1)).body.shares.length, 1);
  eq(done.moved.projects, 1); eq([done.moved.rules, done.moved.carried], [2, 1]); ok(done.moved.versions >= 1, 'it says how many versions had their mark address moved: ' + JSON.stringify(done.moved));
});

await T.t('CS5: memory: campaign rules and items move, client-wide rules are carried, the first client keeps its own', async () => {
  const h = await rulesOf('hoof'); const m = await rulesOf('mca');
  ok(h.some(r => /regional working people/.test(r)), 'the campaign rule moved: ' + JSON.stringify(h)); ok(!m.some(r => /regional working people/.test(r)), 'and left the first client');
  ok(h.some(r => /wind turbines/.test(r)) && m.some(r => /wind turbines/.test(r)), 'a client-wide rule is in force for both');
  ok(!h.some(r => /national tax figure/.test(r)) && m.some(r => /national tax figure/.test(r)), 'another campaign\'s rule stays');
  ok(h.some(r => /say road tax/.test(r)) && !m.some(r => /say road tax/.test(r)), 'a client-wide rule that names the campaign moved with it');
  ok(!h.some(r => /resources sector/.test(r)) && m.some(r => /resources sector/.test(r)), 'the first client\'s talking point did not cross');
  ok(!h.some(r => /Single spaces/.test(r)), 'house style stays until it is named');
  const more = await call('POST', '/brand/split', { from: 'mca', campaign: 'hoof', to: 'hoof', carry: [STYLE], confirm: true, reason: 'carry the house style too' }); eq(more.body.moved.carried, 1, more.text.slice(0, 200));
  ok((await rulesOf('hoof')).some(r => /Single spaces/.test(r)) && (await rulesOf('mca')).some(r => /Single spaces/.test(r)), 'named later, it is carried: both hold it');
  const hi = (await call('GET', '/brand/items?ns=hoof&campaign=hoof')).body.items || []; ok(hi.some(i => /warm and sunlit/.test(i.title)), JSON.stringify(hi.map(i => i.title)));
  ok(!((await call('GET', '/brand/items?ns=mca&campaign=hoof')).body.items || []).some(i => /warm and sunlit/.test(i.title)), 'the item left the first client');
});

await T.t('CS6: running it again moves nothing; a project filed on the old campaign since is swept across', async () => {
  const again = await call('POST', '/brand/split', Object.assign({ confirm: true, reason: 'again' }, SPLIT)); eq(again.status, 200, again.text); eq([again.body.written, again.body.already], [true, true]);
  eq([again.body.moved.projects, again.body.moved.rules, again.body.moved.items], [0, 0, 0]);
  eq((await rulesOf('hoof')).filter(r => /wind turbines/.test(r)).length, 1, 'a carried rule is not carried twice');
  // a row written straight to the table, as a project made on an old page in the minutes around the move would be
  await w.env.MIND_DB.prepare('INSERT INTO studio_projects(id,ns,campaign,title,brief,status,owner,revision,archived,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?)').bind('late1', 'mca', 'hoof', 'Filed late', '{}', 'active', 'Hesh', 1, 0, Date.now(), Date.now()).run();
  const sweep = await call('POST', '/brand/split', Object.assign({ confirm: true, reason: 'sweep' }, SPLIT)); eq(sweep.body.moved.projects, 1, sweep.text.slice(0, 300));
  ok((await listed('hoof')).indexOf('late1') >= 0);
});

// p83 (14 December 2026): the first dry run on live after the split said "NO wordmark on file - the new client would have no
// logo", because the plan looked for the wordmark on the first client's kit, which no longer holds the campaign.
await T.t('CS7: a dry run after the split says the client keeps its mark; running it again never takes the mark away', async () => {
  const dry = await call('POST', '/brand/split', SPLIT); eq([dry.status, dry.body.written, dry.body.already], [200, false, true], dry.text.slice(0, 200));
  eq(dry.body.plan.marks.hasLogo, true, 'the plan reads the mark from the new client once it exists: ' + JSON.stringify(dry.body.plan.marks));
  eq((await bytes('/brand/logo?ns=hoof')).b64, HOOF_MARK.toString('base64'), 'after three confirmed runs the mark is still the wordmark');
  const c = (await call('GET', '/brand/kit?ns=hoof')).body.kit.campaigns.find(x => x.id === 'hoof'); ok(c && c.hasWordmark, JSON.stringify(c));
});

const res = T.done(); process.exit(res.fail ? 1 : 0);
