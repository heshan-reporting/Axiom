/* One review sheet per campaign, and only sheets the Studio laid out (build p88, from Laura's feedback of 17 December 2026
 * and Heshan's decisions that day). The sheet script is MOCKED: nothing leaves this machine.
 *   CS1 a campaign has its own sheet; a project writes to its campaign's sheet, else to the client's; the Studio says which
 *   CS2 the live MCA content calendar is never connected and never written, by link or by id, by anyone; a sheet kept by
 *       hand in the server's store is not written either
 *   CS3 a sheet is kept only when the script says it checked the sheet is blank or already the Studio's: an older script,
 *       and a sheet with other work in it, are each refused in plain words and nothing is kept
 *   CS4 a full tester link may connect a campaign's sheet (its link and nothing else); the client's sheet, the shared
 *       script and Slack stay a member of staff's; a reader may not
 *   CS5 Slack hears nothing from a client: a comment, a change request and an approval post nothing even with a Slack
 *       address kept; no new Slack address is taken; the connection test does not post
 *   CS6 the sheet is dressed in the client's brand: every set-up and write carries the palette's colour, a font Google Sheets
 *       has, and a signed address for the logo (the campaign's own mark when it has one); the logo address serves the
 *       logo, and a wrong signature serves nothing
 * Run: node --experimental-sqlite tests/studio-campaign-sheet-worker.mjs */
import zlib from 'node:zlib';
import { workerEnv, suite, eq, ok } from './worker-env.mjs';
const T = suite('studio-campaign-sheet-worker (a sheet per campaign, only the Studio\'s sheets, no Slack for clients)');
const w = await workerEnv({ keys: { 'full-key': { n: 'Hesh', r: 'full' }, 'read-key': { n: 'Reader', r: 'read' } },
  env: { AXIOM_GUEST_KEYS: JSON.stringify({ 'guest-key-000001': { n: 'Laura', r: 'full', until: '2099-01-01' }, 'guest-read-0001': { n: 'Viewer', r: 'read', until: '2099-01-01' } }) } });
const call = (m, p, b, k) => w.call(m, p, b, k === undefined ? 'full-key' : k);
const rev = (m, p, b, token) => w.call(m, p, b, null, { 'X-Review-Token': token });
const HUB = 'https://script.google.com/macros/s/AKfycbSECRETdeploy/exec'; const SLACK = 'https://hooks.slack.com/services/T000/B000/abcdefSECRET';
const id = n => 'SHEET' + String(n).padStart(39, '0'); const url = s => 'https://docs.google.com/spreadsheets/d/' + s + '/edit#gid=0';
const CLIENT = id(1), FUEL = id(2), OTHER = id(3);
const CALENDAR = '1ZzYVKt0FPaatPl0WlsnbsEQN_wEIK5ZsTUX7epR7Hpw';   // "MCA x VIC Election - Content Calendar": read only, never written
// the shared script: answers as the p88 script does (guarded: it checked the sheet is blank or the Studio's) unless told otherwise
const hub = []; const writes = []; const slack = []; let setupAnswer = null;
w.answer(/hooks\.slack\.com/, async (u, init) => { slack.push(JSON.parse(init.body)); return new Response('ok', { status: 200 }); });
w.answer(/script\.google\.com/, async (u, init) => { const b = JSON.parse(init.body); const J = o => new Response(JSON.stringify(o), { status: 200 });
  if (b.pieces) { writes.push(b); return J({ ok: true, guarded: true, url: url(b.sheet), pieces: b.pieces.length }); }
  hub.push(b); if (b.claim) return J({ ok: true, claimed: true });
  if (setupAnswer) return setupAnswer(b);
  return J({ ok: true, guarded: true, url: url(b.sheet), title: 'Sheet ' + b.sheet.slice(-2) }); });
const sent = () => hub.filter(b => b.sheet).map(b => b.sheet).concat(writes.map(b => b.sheet));

await call('POST', '/brand/kit', { ns: 'mca', name: 'Minerals Council of Australia', campaigns: [{ id: 'hoof', name: 'Hands Off Our Fuel' }, { id: 'jobs', name: 'Mining Jobs' }] });
await call('POST', '/studio/connections', { ns: 'mca', hub: HUB });
const project = async (campaign, title, key) => (await call('POST', '/studio/project', { ns: 'mca', campaign, title, brief: { objective: 'o', message: 'm' } }, key)).body.id;
const piece = async (P, key) => (await call('POST', '/studio/asset', { project: P, family: 'Set', channel: 'facebook', format: '1:1', title: 'Post', copy: { headline: 'H', caption: 'C' }, mode: 'copy' }, key)).body.asset.id;
const FUELP = await project('hoof', 'Fuel round'); const JOBSP = await project('jobs', 'Jobs round'); const PLAIN = await project('', 'No campaign');
for (const P of [FUELP, JOBSP, PLAIN]) await piece(P);
const share = async (P, key) => (await call('POST', '/studio/share', { project: P, assets: [(await call('GET', '/studio/get?id=' + P, null, key)).body.assets[0].id], label: 'Round', allowApprove: true }, key)).body;

await T.t('CS1: a project writes to its campaign\'s sheet, else to the client\'s, and the Studio says which', async () => {
  const c = await call('POST', '/studio/connections', { ns: 'mca', sheet: url(CLIENT) }); eq([c.status, c.body.sheet], [200, true], c.text);
  const f = await call('POST', '/studio/connections', { ns: 'mca', campaign: 'hoof', sheet: url(FUEL) }); eq(f.status, 200, f.text);
  eq([f.body.sheet, f.body.sheetFor, f.body.sheetUrl], [true, 'campaign', 'https://docs.google.com/spreadsheets/d/' + FUEL + '/edit']);
  const setup = hub.filter(b => b.setup).pop(); eq([setup.sheet, setup.guard, setup.campaign], [FUEL, true, 'Hands Off Our Fuel'], 'the script is asked to check the sheet, and told the campaign');
  eq((await call('POST', '/studio/connections', { ns: 'mca', campaign: 'nope', sheet: url(OTHER) })).body.error, 'unknown_campaign');
  const g = c => call('GET', '/studio/connections?ns=mca' + (c ? '&campaign=' + c : '')).then(r => r.body);
  eq([(await g('hoof')).sheetFor, (await g('jobs')).sheetFor, (await g('')).sheetFor], ['campaign', 'client', 'client']);
  eq((await g('jobs')).sheetUrl, 'https://docs.google.com/spreadsheets/d/' + CLIENT + '/edit', 'a campaign with no sheet of its own uses the client\'s');
  const l = (await call('GET', '/studio/shares?project=' + FUELP)).body.connections; eq([l.sheet, l.sheetFor, l.campaign], [true, 'campaign', 'hoof'], 'the project\'s own view names its campaign\'s sheet');
  writes.length = 0; await share(FUELP); await share(JOBSP); await share(PLAIN); await w.settle();
  eq(writes.map(b => [b.project.id, b.sheet]), [[FUELP, FUEL], [JOBSP, CLIENT], [PLAIN, CLIENT]]);
  const off = await call('POST', '/studio/connections', { ns: 'mca', campaign: 'hoof', sheet: '' }); eq([off.body.sheetFor, off.body.sheetUrl], ['client', 'https://docs.google.com/spreadsheets/d/' + CLIENT + '/edit'], 'clearing the campaign\'s sheet falls back, and leaves the client\'s alone');
  await call('POST', '/studio/connections', { ns: 'mca', campaign: 'hoof', sheet: url(FUEL) });
});

await T.t('CS2: the live MCA content calendar is never connected or written, by anyone, by link or by id', async () => {
  hub.length = 0; writes.length = 0;
  for (const [body, key] of [[{ ns: 'mca', sheet: url(CALENDAR) }, 'full-key'], [{ ns: 'mca', campaign: 'hoof', sheet: url(CALENDAR) }, 'full-key'], [{ ns: 'mca', campaign: 'jobs', sheet: CALENDAR }, 'full-key'], [{ ns: 'mca', campaign: 'jobs', sheet: url(CALENDAR) }, 'guest-key-000001']]) {
    const r = await call('POST', '/studio/connections', body, key); eq([r.status, r.body.error], [409, 'sheet_off_limits'], r.text); ok(/never written/.test(r.body.detail), r.body.detail);
  }
  eq(hub.length, 0, 'the script was never even asked to open it');
  // a hand-edited store: the calendar kept for a campaign is still never sent anywhere
  const kept = JSON.parse(w.kv.get('studio_sheets')); kept['mca/jobs'] = CALENDAR; w.kv.set('studio_sheets', JSON.stringify(kept));
  eq((await call('GET', '/studio/connections?ns=mca&campaign=jobs')).body.sheetFor, 'client', 'the store\'s calendar entry is passed over');
  await share(JOBSP); await w.settle(); await call('POST', '/studio/sheet/sync', { project: JOBSP }); await call('POST', '/studio/connections/test', { ns: 'mca', campaign: 'jobs' });
  ok(sent().length && sent().every(s => s !== CALENDAR), 'nothing was sent to the calendar: ' + JSON.stringify(sent()));
  delete kept['mca/jobs']; w.kv.set('studio_sheets', JSON.stringify(kept));
});

await T.t('CS3: a sheet is kept only when the script checked it is blank or the Studio\'s', async () => {
  setupAnswer = b => new Response(JSON.stringify({ ok: true, url: url(b.sheet), title: 'Old script' }), { status: 200 });
  const old = await call('POST', '/studio/connections', { ns: 'mca', campaign: 'jobs', sheet: url(OTHER) }); eq([old.status, old.body.error], [409, 'sheet_script_update'], old.text); ok(/Automation team/.test(old.body.detail), old.body.detail);
  setupAnswer = () => new Response(JSON.stringify({ ok: false, guarded: true, error: 'not a studio sheet' }), { status: 200 });
  const busy = await call('POST', '/studio/connections', { ns: 'mca', campaign: 'jobs', sheet: url(OTHER) }); eq([busy.status, busy.body.error], [409, 'sheet_not_ours'], busy.text); ok(/blank/.test(busy.body.detail), busy.body.detail);
  setupAnswer = null;
  eq((await call('GET', '/studio/connections?ns=mca&campaign=jobs')).body.sheetFor, 'client', 'neither was kept');
});

await T.t('CS4: a full tester link connects a campaign\'s sheet and nothing else; a reader cannot', async () => {
  const g = (b, k) => call('POST', '/studio/connections', b, k || 'guest-key-000001');
  const r = await g({ ns: 'mca', campaign: 'jobs', sheet: url(OTHER) }); eq([r.status, r.body.sheetFor], [200, 'campaign'], r.text);
  const v = (await call('GET', '/studio/connections?ns=mca&campaign=jobs', null, 'guest-key-000001')).body; eq([v.canSheet, v.canEdit], [true, false], 'the page offers the campaign box only');
  for (const body of [{ ns: 'mca', sheet: url(OTHER) }, { ns: 'mca', hub: HUB }, { ns: 'mca', campaign: 'jobs', sheet: url(OTHER), hub: HUB }]) {
    const x = await g(body); eq(x.status, 403, JSON.stringify(body) + ' ' + x.text); }
  eq((await g({ ns: 'mca', campaign: 'jobs', sheet: url(OTHER) }, 'guest-read-0001')).status, 403, 'a read-only tester link');
  eq((await g({ ns: 'mca', campaign: 'jobs', sheet: url(OTHER) }, 'read-key')).status, 403, 'a reader');
  eq((await call('GET', '/studio/connections?ns=mca', null, 'read-key')).body.canSheet, false);
});

await T.t('CS5: Slack hears nothing from a client, and takes no new address', async () => {
  const s = await call('POST', '/studio/connections', { ns: 'mca', slack: SLACK }); eq([s.status, s.body.error], [410, 'slack_off'], s.text);
  w.kv.set('slack_webhooks', JSON.stringify({ 'studio:mca': SLACK }));   // an address kept from before
  eq((await call('GET', '/studio/connections?ns=mca')).body.slack, false, 'a kept address is not used');
  const sh = await share(FUELP); const A = (await call('GET', '/studio/get?id=' + FUELP)).body.assets[0]; slack.length = 0;
  await rev('POST', '/review/comment', { asset: A.id, version: A.current, text: 'Nice', author: 'Morgan' }, sh.token);
  await rev('POST', '/review/decision', { asset: A.id, version: A.current, decision: 'changes', text: 'Shorter', author: 'Morgan' }, sh.token);
  await call('POST', '/studio/approve', { asset: A.id, part: 'copy', decision: 'approve', reason: 'ok' });
  await rev('POST', '/review/decision', { asset: A.id, version: A.current, decision: 'approve', author: 'Morgan' }, sh.token); await w.settle();
  const t = (await call('POST', '/studio/connections/test', { ns: 'mca', campaign: 'hoof' })).body; eq([t.slack, t.sheet], ['off', 'answered']);
  eq(slack.length, 0, 'nothing was posted to Slack');
  const th = (await call('GET', '/studio/get?id=' + FUELP)).body.thread || []; ok(!th.some(e => e.kind === 'notify_failed'), 'and nothing says Slack failed');
});

const png = grey => { const W = 8, H = 8; const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(W * 3, grey)]); const raw = Buffer.concat(Array.from({ length: H }, () => row));
  const crc = b => { let c; const t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let x = 0xffffffff; for (const v of b) x = t[(x ^ v) & 0xff] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
  const chunk = (ty, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(ty), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]); };

await T.t('CS6: the sheet wears the client\'s brand: colour, a font Sheets has, and a signed logo address that serves the logo', async () => {
  const LOGO = png(40), MARK = png(120);
  eq((await call('POST', '/brand/kit', { ns: 'mca', logoB64: LOGO.toString('base64'), logoMime: 'image/png' })).status, 200);
  await call('POST', '/brand/kit', { ns: 'mca', palette: { primary: '#123B5D', secondary: '#C9A227' }, fonts: { body: 'Montserrat', display: 'Some Private Font' } });
  await call('POST', '/brand/kit', { ns: 'mca', wordmarkB64: MARK.toString('base64'), wordmarkMime: 'image/png', wordmarkCampaign: 'hoof' });
  hub.length = 0; await call('POST', '/studio/connections', { ns: 'mca', campaign: 'jobs', sheet: url(OTHER) });
  const su = hub.filter(b => b.setup).pop(); ok(su && su.brand, 'the set-up carries the brand: ' + JSON.stringify(su && su.brand));
  eq([su.brand.primary, su.brand.accent, su.brand.font], ['#123B5D', '#C9A227', 'Montserrat']);
  ok(/^https:\/\/.+\/sheet\/logo\?/.test(su.brand.logo), 'a logo address on this worker: ' + su.brand.logo);
  const get = async u => { const r = await w.handler.fetch(new Request(u), w.env, w.ctx); const buf = Buffer.from(await r.arrayBuffer()); return { status: r.status, buf, text: buf.toString().slice(0, 200) }; };
  const r = await get(su.brand.logo); eq(r.status, 200, r.text); ok(r.buf.equals(LOGO), 'it is the client\'s logo');
  eq((await get(su.brand.logo.replace(/s=[0-9a-f]+/, 's=' + '0'.repeat(32)))).status, 404, 'a wrong signature serves nothing');
  writes.length = 0; await call('POST', '/studio/sheet/sync', { project: FUELP }); const wb = writes.pop(); ok(wb && wb.brand, 'every write carries it too');
  const m = await get(wb.brand.logo); eq(m.status, 200); ok(m.buf.equals(MARK), 'a campaign with its own mark shows that mark');
  await call('POST', '/brand/kit', { ns: 'mca', fonts: { body: 'Some Private Font' } }); hub.length = 0;
  await call('POST', '/studio/connections', { ns: 'mca', campaign: 'jobs', sheet: url(OTHER) }); eq(hub.filter(b => b.setup).pop().brand.font, 'Inter', 'a font Sheets does not have falls back to Inter');
});

T.done();
