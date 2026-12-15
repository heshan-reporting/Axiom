/* Client review tells the team (build p82; the sheet side rebuilt in p84). What a client does on a review link - a comment, a
 * change request, an approval - is posted to the agency's Slack and written into the client's review sheet in Google Sheets:
 * an Overview row a piece, and a tab a project with one column a piece (the artwork, the copy first shown, the client's
 * decision, the changes asked for, the updated copy and its decision). Slack and the sheet script are MOCKED: nothing leaves
 * this machine.
 *   CN1 nothing is connected by default: a client's reply posts nowhere, and the Studio says so
 *   CN2 connecting is a staff step (not a reader's, not a tester link's). The one shared sheet script is paired once (the
 *       Studio makes the key); a client is then its sheet's ordinary address, laid out as it is connected; a wrong address,
 *       a missing connection and a sheet the script cannot edit are each explained; no answer gives a secret back
 *   CN3 a change request, a comment and an approval each post one Slack message naming the client, project, piece, version,
 *       the reviewer's name as given and their words, with a link that opens the project; opening a link posts nothing
 *   CN4 a Slack that refuses never fails the client's reply; the thread records that the team was not told
 *   CN5 sharing writes the sheet: the rows in their sections, one column a piece, the copy first shown, Awaiting client
 *   CN6 the sheet follows the review: Changes requested with who and when, then the updated copy with its own decision,
 *       then Approved; the first copy stays where it was; the Overview says who has the next move
 *   CN7 the links list says what is connected and when the sheet was last written; Update the sheet now is one call;
 *       a sheet that fails is said, and never fails the share or the reply
 *   CN8 a tester's project is marked TEST in both places
 *   CN9 the team's own preview of a link is not counted as the client opening it
 * The artwork's own address (GET /sheet/art) is tested in tests/studio-s2-worker.mjs, where a piece has a picture.
 * Run: node --experimental-sqlite tests/studio-clientnotify-worker.mjs */
import { workerEnv, suite, eq, ok } from './worker-env.mjs';
const T = suite('studio-clientnotify-worker (a client reply reaches Slack and the calendar sheet)');
const w = await workerEnv({ keys: { 'full-key': { n: 'Hesh', r: 'full' }, 'read-key': { n: 'Reader', r: 'read' } },
  env: { AXIOM_GUEST_KEYS: JSON.stringify({ 'guest-key-000001': { n: 'Laura', r: 'full', until: '2099-01-01' } }) } });
const call = (m, p, b, k) => w.call(m, p, b, k === undefined ? 'full-key' : k);
const rev = (m, p, b, token) => w.call(m, p, b, null, { 'X-Review-Token': token });
const SLACK = 'https://hooks.slack.com/services/T000/B000/abcdefSECRET'; const HUB = 'https://script.google.com/macros/s/AKfycbSECRETdeploy/exec';
const SID = 'SHEETID0000000000000000000000000000000000001'; const SHEET = 'https://docs.google.com/spreadsheets/d/' + SID + '/edit?gid=0#gid=0';
// the one shared Apps Script: sheet[] holds what it was asked to write, hub[] the pairing, set-up and test calls
const slack = []; const sheet = []; const hub = []; let slackStatus = 200; let sheetAnswer = null; let hubAnswer = null;
w.answer(/hooks\.slack\.com/, async (u, init) => { slack.push({ url: u, body: JSON.parse(init.body) }); return new Response(slackStatus === 200 ? 'ok' : 'no', { status: slackStatus }); });
w.answer(/script\.google\.com/, async (u, init) => { const b = JSON.parse(init.body); const J = o => new Response(JSON.stringify(o), { status: 200 });
  if (b.pieces) { sheet.push({ url: u, body: b }); return sheetAnswer ? sheetAnswer() : J({ ok: true, url: 'https://docs.google.com/spreadsheets/d/' + SID + '/edit#gid=7', pieces: b.pieces.length }); }
  hub.push({ url: u, body: b }); if (hubAnswer) return hubAnswer(b);
  return J(b.claim ? { ok: true, claimed: true } : { ok: true, url: 'https://docs.google.com/spreadsheets/d/' + SID + '/edit', title: 'MCA - Creative Studio review' }); });
const LABELS = ['Creative', 'Platform', 'Shared with the client', 'Status', 'Go-live date', 'Artwork', 'Artwork version', 'Client decision on the artwork', 'Client comments on the artwork', 'Copy first shown', 'Client decision on the copy',
  'Changes the client asked for', 'Updated copy', 'Client decision on the updated copy', 'Open the artwork', 'Open in the Creative Studio', 'Live post link', 'Client lead', 'Final sign-off', 'Studio reference'];
let KEY = '';
const told = () => w.outbound.filter(o => /hooks\.slack\.com|script\.google\.com/.test(o.url)).length;

await call('POST', '/brand/kit', { ns: 'mca', name: 'Minerals Council of Australia', campaigns: [{ id: 'hoof', name: 'Hands Off Our Fuel', logoPolicy: 'none' }] });
const P = (await call('POST', '/studio/project', { ns: 'mca', campaign: 'hoof', title: 'Fuel tax review', brief: { objective: 'o', message: 'm' } })).body.id;
const mk = async (title, caption) => (await call('POST', '/studio/asset', { project: P, family: 'Set', channel: 'facebook', format: '1:1', title, copy: { headline: title + ' headline', caption }, mode: 'copy' })).body.asset.id;
const A = await mk('Myth post', 'Fuel tax credits are not a subsidy.'); const B = await mk('Jobs post', 'Mining pays for regional jobs.');
const cur = async id => { const g = (await call('GET', '/studio/get?id=' + P)).body; return g.assets.find(x => x.id === id).current; };
const share = async extra => (await call('POST', '/studio/share', Object.assign({ project: P, assets: [A, B], label: 'Round 1', allowApprove: true }, extra || {}))).body;
const col = (body, id) => (body.pieces.find(x => x.id === id) || {}).cells || {};

let TOKEN = '';
await T.t('CN1: nothing is connected by default: a client reply posts nowhere, and the Studio says so', async () => {
  const c = await call('GET', '/studio/connections?ns=mca'); eq(c.status, 200, c.text); eq([c.body.slack, c.body.sheet], [false, false]);
  const s = await share(); eq(!!s.token, true, JSON.stringify(s)); TOKEN = s.token;
  const r = await rev('POST', '/review/decision', { asset: A, version: await cur(A), decision: 'changes', text: 'Shorter please', author: 'Morgan' }, TOKEN); eq(r.status, 200, r.text);
  await w.settle(); eq(told(), 0, 'nothing was posted anywhere');
  const l = (await call('GET', '/studio/shares?project=' + P)).body; eq([l.connections.slack, l.connections.sheet], [false, false]);
});

await T.t('CN2: connecting is a staff step: the shared script is paired once, a client is its sheet\'s ordinary address, and no answer gives a secret back', async () => {
  eq((await call('POST', '/studio/connections', { ns: 'mca', slack: SLACK }, 'read-key')).status, 403, 'a reader cannot connect');
  const g = await call('POST', '/studio/connections', { ns: 'mca', slack: SLACK }, 'guest-key-000001'); eq(g.status, 403, 'a tester link cannot connect: ' + g.text);
  eq((await call('POST', '/studio/connections', { ns: 'mca', slack: 'https://evil.example/hooks/x' })).body.error, 'bad_slack_address');
  eq((await call('POST', '/studio/connections', { ns: 'mca', slack: 'http://hooks.slack.com/services/T/B/x' })).body.error, 'bad_slack_address', 'https only');
  const early = await call('POST', '/studio/connections', { ns: 'mca', sheet: SHEET }); eq([early.status, early.body.error], [409, 'sheet_hub_missing'], 'a sheet cannot be connected before the shared script is');
  eq((await call('POST', '/studio/connections', { ns: 'mca', hub: 'https://script.google.com.evil.example/macros/s/x/exec' })).body.error, 'bad_hub_address');
  eq((await call('POST', '/studio/connections', { ns: 'mca', hub: SHEET })).body.error, 'bad_hub_address', 'a sheet is not the script'); eq(hub.length, 0, 'nothing was asked of anyone yet');
  hubAnswer = () => new Response(JSON.stringify({ ok: false, error: 'already paired' }), { status: 200 });
  const taken = await call('POST', '/studio/connections', { ns: 'mca', hub: HUB }); eq([taken.status, taken.body.error], [409, 'hub_not_paired'], taken.text); ok(/STUDIO_KEY/.test(taken.body.detail), taken.body.detail);
  eq((await call('GET', '/studio/connections?ns=mca')).body.hub, false); hubAnswer = null; hub.length = 0;
  const h = await call('POST', '/studio/connections', { ns: 'mca', hub: HUB }); eq(h.status, 200, h.text); eq([h.body.hub, h.body.sheet], [true, false]);
  eq(hub.length, 1); eq(hub[0].url, HUB); KEY = hub[0].body.claim; ok(typeof KEY === 'string' && KEY.length >= 40, 'the Studio makes the key and the script keeps it: ' + KEY); eq(hub[0].body.v, 2);
  eq((await call('POST', '/studio/connections', { ns: 'mca', sheet: HUB })).body.error, 'bad_sheet_address', 'the script is not a sheet');
  eq((await call('POST', '/studio/connections', { ns: 'mca', sheet: 'https://docs.google.com.evil.example/spreadsheets/d/' + SID + '/edit' })).body.error, 'bad_sheet_address');
  hubAnswer = () => new Response(JSON.stringify({ ok: false, error: 'cannot open the sheet' }), { status: 200 });
  const shut = await call('POST', '/studio/connections', { ns: 'mca', sheet: SHEET }); eq([shut.status, shut.body.error], [502, 'sheet_not_reachable'], shut.text); ok(/edit/.test(shut.body.detail), shut.body.detail);
  eq((await call('GET', '/studio/connections?ns=mca')).body.sheet, false, 'a sheet the script cannot open is not kept'); hubAnswer = null; hub.length = 0;
  const r = await call('POST', '/studio/connections', { ns: 'mca', slack: SLACK, sheet: SHEET }); eq(r.status, 200, r.text); eq([r.body.slack, r.body.sheet, r.body.hub], [true, true, true]);
  eq(r.body.sheetUrl, 'https://docs.google.com/spreadsheets/d/' + SID + '/edit', 'the sheet itself is no secret'); eq(r.body.sheetTitle, 'MCA - Creative Studio review');
  eq(hub.length, 1, 'the sheet is laid out as it is connected'); const su = hub[0].body; eq([su.v, su.key, su.sheet, su.setup, su.client], [2, KEY, SID, true, 'Minerals Council of Australia']);
  eq([].concat(...su.layout.map(x => x.rows.map(y => y.l))), LABELS);
  const c = await call('GET', '/studio/connections?ns=mca', null, 'read-key'); eq([c.body.slack, c.body.sheet, c.body.hub, c.body.canEdit], [true, true, true, false]);
  ok(!new RegExp('SECRET|' + KEY).test(r.text + h.text + c.text + (await call('GET', '/studio/shares?project=' + P)).text), 'no answer carries an address or the key');
  const other = (await call('GET', '/studio/connections?ns=aep')).body; eq([other.slack, other.sheet, other.hub], [false, false, true], 'another client is not connected by this; the shared script is there for it');
  const off = await call('POST', '/studio/connections', { ns: 'mca', sheet: '' }); eq([off.body.slack, off.body.sheet, off.body.hub], [true, false, true], 'an empty address disconnects that one only');
  await call('POST', '/studio/connections', { ns: 'mca', sheet: SHEET });
});

await T.t('CN3: a change request, a comment and an approval each post one Slack message with the piece, the name and the words', async () => {
  slack.length = 0; const s = await share(); TOKEN = s.token; await w.settle(); slack.length = 0;
  await rev('GET', '/review/get', null, TOKEN); await w.settle(); eq(slack.length, 0, 'opening the link posts nothing');
  const v = await cur(A);
  eq((await rev('POST', '/review/decision', { asset: A, version: v, decision: 'changes', text: 'Make the claim softer <b>&</b> shorter', author: 'Morgan' }, TOKEN)).status, 200); await w.settle();
  eq(slack.length, 1, 'one message'); eq(slack[0].url, SLACK); let t = slack[0].body.text;
  ok(/Changes requested/.test(t) && /Morgan/.test(t) && /Myth post/.test(t) && /Fuel tax review/.test(t) && /Minerals Council of Australia/.test(t), t);
  ok(/version 1/.test(t) && /Round 1/.test(t), 'the version and the link\'s label: ' + t);
  ok(/Make the claim softer &lt;b&gt;&amp;&lt;\/b&gt; shorter/.test(t), 'the client\'s words, with Slack\'s three characters escaped: ' + t);
  ok(new RegExp('sp=' + P).test(t) && /sn=mca/.test(t) && /v=studio/.test(t), 'a link that opens the project: ' + t);
  ok(/name as given/.test(t), 'the name is the one typed, and the message says so');
  await rev('POST', '/review/comment', { asset: B, version: await cur(B), text: 'Love this one', pin: null, author: 'Dee' }, TOKEN); await w.settle();
  eq(slack.length, 2); t = slack[1].body.text; ok(/Comment/.test(t) && /Dee/.test(t) && /Jobs post/.test(t) && /Love this one/.test(t), t);
  await call('POST', '/studio/approve', { asset: B, part: 'copy', decision: 'approve', reason: 'agency ok' });
  eq((await rev('POST', '/review/decision', { asset: B, version: await cur(B), decision: 'approve', author: 'Dee' }, TOKEN)).status, 200); await w.settle();
  eq(slack.length, 3); t = slack[2].body.text; ok(/Approved/.test(t) && /Dee/.test(t) && /Jobs post/.test(t), t);
  eq((await rev('POST', '/review/comment', { asset: A, version: 'nope', text: 'x', author: 'T' }, TOKEN)).status, 409); await w.settle(); eq(slack.length, 3, 'a refused reply posts nothing');
});

await T.t('CN4: a Slack that refuses never fails the client reply; the thread records that the team was not told', async () => {
  slackStatus = 500; slack.length = 0;
  const r = await rev('POST', '/review/comment', { asset: A, version: await cur(A), text: 'Second thought', author: 'Morgan' }, TOKEN); eq(r.status, 200, r.text); await w.settle();
  eq(slack.length, 1, 'it was tried once');
  const th = (await call('GET', '/studio/get?id=' + P)).body.thread; ok(th.some(e => e.kind === 'notify_failed' && /Slack/.test(e.text || '')), 'the thread says Slack was not told');
  slackStatus = 200;
});

await T.t('CN5: sharing writes the sheet: the rows in their sections, one column a piece, the copy first shown, awaiting the client', async () => {
  const C = await mk('Royalties post', 'Royalties build schools.'); sheet.length = 0;
  const s = (await call('POST', '/studio/share', { project: P, assets: [C], label: 'Round 2' })).body; eq(!!s.token, true); await w.settle();
  eq(sheet.length, 1, 'one write'); eq(sheet[0].url, HUB); const b = sheet[0].body; eq([b.v, b.key, b.sheet], [2, KEY, SID], 'the write names the client\'s sheet and carries the key');
  eq(b.heading, 'Minerals Council of Australia: Fuel tax review'); eq(b.client, 'Minerals Council of Australia'); eq(b.project.id, P); eq(b.tab, 'Fuel tax review');
  eq(b.layout.map(x => x.t), ['The piece', 'The artwork', 'Copy', 'Links', 'Client sign-off', 'For the Studio']); ok(!b.layout.some(x => LABELS.indexOf(x.t) >= 0), 'no section is named as a row is: the script finds a row by its label'); eq([].concat(...b.layout.map(x => x.rows.map(y => y.l))), LABELS);
  eq([].concat(...b.layout.map(x => x.rows.filter(y => y.team).map(y => y.l))), ['Status', 'Go-live date', 'Live post link', 'Client lead', 'Final sign-off'], 'the team\'s rows are marked as theirs');
  eq(b.pieces.map(x => x.id), [A, B, C], 'every piece ever shared, in the project\'s order');
  const c = col(b, C); eq(c.Creative, 'Royalties post'); eq(c.Platform, 'Facebook 1:1'); ok(/^\d{1,2} [A-Z][a-z]{2} \d{4}$/.test(c['Shared with the client']), c['Shared with the client']);
  ok(/Royalties build schools\./.test(c['Copy first shown']) && /Royalties post headline/.test(c['Copy first shown']), c['Copy first shown']);
  eq(c['Client decision on the copy'], 'Awaiting client'); eq(c['Updated copy'], ''); eq(c['Client decision on the updated copy'], '');
  eq([c['Artwork'], c['Open the artwork'], c['Client decision on the artwork']], ['Copy only: no artwork', '', ''], 'a copy-only piece has no artwork to show');
  ok(/sp=/.test(c['Open in the Creative Studio']), c['Open in the Creative Studio']); eq(c['Studio reference'], C);
  ok(!('Status' in c) && !('Go-live date' in c) && !('Live post link' in c) && !('Client lead' in c), 'the team\'s rows are never sent');
  const o = b.pieces.find(x => x.id === C).o; eq([o.creative, o.platform, o.version, o.decision, o.waiting, o.image, o.replied, o.comment], ['Royalties post', 'Facebook 1:1', '1', 'Awaiting client', 'Client', '', '', '']); ok(/sp=/.test(o.link)); eq(o.shared, c['Shared with the client']);
});

await T.t('CN6: the sheet follows the review: the change asked for and by whom, then the updated copy with its own decision, then approved', async () => {
  sheet.length = 0; let b = (await call('POST', '/studio/sheet/sync', { project: P })).body; eq(b.ok, true, JSON.stringify(b)); b = sheet.pop().body;
  let a = col(b, A); ok(/^Changes requested \(Morgan, \d{1,2} [A-Z][a-z]{2}\)$/.test(a['Client decision on the copy']), a['Client decision on the copy']);
  ok(/Morgan/.test(a['Changes the client asked for']) && /Make the claim softer/.test(a['Changes the client asked for']) && /Second thought/.test(a['Changes the client asked for']), a['Changes the client asked for']);
  ok(/^Approved \(/.test(col(b, B)['Client decision on the copy']), col(b, B)['Client decision on the copy']);
  let o = b.pieces.find(x => x.id === A).o; eq([o.decision, o.waiting], ['Changes requested', 'Curious Minds'], 'a change asked for is ours to make'); ok(o.comment && /^\d{1,2} [A-Z][a-z]{2} \d{4}$/.test(o.replied) && o.by, JSON.stringify(o));
  eq(b.pieces.find(x => x.id === B).o.waiting, 'No one');
  const first = await cur(A);
  eq((await call('POST', '/studio/version', { asset: A, copy: { headline: 'Myth post headline', caption: 'Fuel tax credits return a tax. That is all.' }, note: 'softer' })).status, 200);
  sheet.length = 0; await rev('GET', '/review/get', null, TOKEN); await w.settle(); eq(sheet.length, 1, 'the client opening the link brings the sheet up to date');
  a = col(sheet[0].body, A); o = sheet[0].body.pieces.find(x => x.id === A).o;
  ok(/not a subsidy/.test(a['Copy first shown']), 'the copy first shown stays: ' + a['Copy first shown']);
  ok(/return a tax/.test(a['Updated copy']), a['Updated copy']); eq(a['Client decision on the updated copy'], 'Awaiting client'); ok(/^Changes requested/.test(a['Client decision on the copy']));
  eq([o.version, o.decision, o.waiting], ['2', 'Awaiting client', 'Client'], 'a new version is the client\'s to answer');
  const open = (await call('GET', '/studio/review?project=' + P)).body.review.find(x => x.asset === A && x.kind === 'changes');
  sheet.length = 0; eq((await call('POST', '/studio/review/resolve', { project: P, id: open.id, version: await cur(A), note: 'softened' })).status, 200); await w.settle();
  ok(/addressed in v2/.test(col(sheet.pop().body, A)['Changes the client asked for']), 'a resolved change says where it was addressed');
  await call('POST', '/studio/approve', { asset: A, part: 'copy', decision: 'approve', reason: 'agency ok' });
  sheet.length = 0; eq((await rev('POST', '/review/decision', { asset: A, version: await cur(A), decision: 'approve', author: 'Morgan' }, TOKEN)).status, 200); await w.settle();
  b = sheet.pop().body; a = col(b, A); ok(/^Approved \(Morgan, /.test(a['Client decision on the updated copy']), a['Client decision on the updated copy']); ok(/^Changes requested/.test(a['Client decision on the copy']), 'the first decision is history and stays');
  o = b.pieces.find(x => x.id === A).o; eq([o.decision, o.waiting, o.by], ['Approved', 'No one', 'Morgan']);
  ok(first !== await cur(A));
});

await T.t('CN7: the links list says what is connected and when the sheet was last written; a failing sheet is said and fails nothing', async () => {
  let l = (await call('GET', '/studio/shares?project=' + P)).body; eq([l.connections.slack, l.connections.sheet], [true, true]);
  eq([l.sheet.ok, l.sheet.url], [true, 'https://docs.google.com/spreadsheets/d/' + SID + '/edit#gid=7']); ok(l.sheet.at > Date.now() - 60000);
  sheetAnswer = () => new Response('<html>Sign in</html>', { status: 200 });
  const m = await call('POST', '/studio/sheet/sync', { project: P }); eq(m.status, 502, m.text); eq(m.body.error, 'sheet_not_written'); ok(/sheet connection/.test(m.body.detail), m.body.detail);
  sheetAnswer = () => new Response(JSON.stringify({ ok: false, error: 'cannot open the sheet' }), { status: 200 });
  const m2 = await call('POST', '/studio/sheet/sync', { project: P }); eq(m2.status, 502); ok(/can edit/.test(m2.body.detail), 'a sheet the script cannot open says what to do: ' + m2.body.detail);
  sheetAnswer = () => new Response('<html>Sign in</html>', { status: 200 });
  const r = await rev('POST', '/review/comment', { asset: B, version: await cur(B), text: 'One more', author: 'Dee' }, TOKEN); eq(r.status, 200, 'the reply still lands'); await w.settle();
  l = (await call('GET', '/studio/shares?project=' + P)).body; eq(l.sheet.ok, false); ok(l.sheet.detail, 'and the list says why');
  sheetAnswer = null;
  eq((await call('POST', '/studio/sheet/sync', { project: P }, 'read-key')).status, 403, 'writing the sheet is a write');
  await call('POST', '/studio/connections', { ns: 'mca', sheet: '' });
  eq((await call('POST', '/studio/sheet/sync', { project: P })).body.error, 'sheet_not_connected');
  await call('POST', '/studio/connections', { ns: 'mca', sheet: SHEET });
  hub.length = 0; const tt = await call('POST', '/studio/connections/test', { ns: 'mca' }); eq(tt.status, 200, tt.text); eq([tt.body.slack, tt.body.sheet], ['sent', 'answered']);
  eq([hub.length, hub[0].body.ping, hub[0].body.sheet, hub[0].body.key], [1, true, SID, KEY], 'the test asks the script to open this client\'s sheet');
});

await T.t('CN8: a tester\'s project is marked TEST in both places', async () => {
  const g = (m, p, b) => call(m, p, b, 'guest-key-000001');
  const TP = (await g('POST', '/studio/project', { ns: 'mca', campaign: 'hoof', title: 'Laura tries it', brief: { objective: 'o', message: 'm' } })).body.id; ok(TP, 'a tester makes a test project');
  const TA = (await g('POST', '/studio/asset', { project: TP, family: 'Set', channel: 'facebook', format: '1:1', title: 'Try post', copy: { caption: 'Trying.' }, mode: 'copy' })).body.asset.id;
  slack.length = 0; sheet.length = 0;
  const s = (await g('POST', '/studio/share', { project: TP, assets: [TA] })).body; ok(s.token, JSON.stringify(s)); await w.settle();
  eq(sheet.length, 1); ok(/^TEST /.test(sheet[0].body.tab), sheet[0].body.tab);
  const tv = (await g('GET', '/studio/get?id=' + TP)).body.assets[0].current;
  await rev('POST', '/review/comment', { asset: TA, version: tv, text: 'Testing', author: 'Laura' }, s.token); await w.settle();
  eq(slack.length, 1); ok(/TEST/.test(slack[0].body.text), slack[0].body.text);
  const live = await g('POST', '/studio/sheet/sync', { project: P }); eq(live.status, 403, 'a tester link does not write a live project\'s sheet: ' + live.text);
});

await T.t('CN9: the team\'s own preview of a link is not counted as the client opening it, and writes nothing', async () => {
  const s = await share({ label: 'Round 3' }); await w.settle(); sheet.length = 0; slack.length = 0;
  const pv = await rev('GET', '/review/get?peek=1', null, s.token); eq(pv.status, 200, pv.text); eq(pv.body.assets.length, 2, 'the preview shows what the client would see');
  await w.settle();
  const row = (await call('GET', '/studio/shares?project=' + P)).body.shares.find(x => x.id === s.share.id); eq([row.views, row.lastSeen || 0], [0, 0], 'not opened');
  const ev = (await call('GET', '/studio/get?id=' + P)).body.events || []; ok(!ev.some(e => e.kind === 'share_opened' && e.data && e.data.share === s.share.id), 'and the thread does not say the client opened it');
  eq([sheet.length, slack.length], [0, 0], 'nothing was sent anywhere');
  eq((await rev('GET', '/review/get', null, s.token)).status, 200); eq((await call('GET', '/studio/shares?project=' + P)).body.shares.find(x => x.id === s.share.id).views, 1, 'the client opening it is counted');
});

T.done();
