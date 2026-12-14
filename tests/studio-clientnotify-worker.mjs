/* Client review tells the team (build p82). What a client does on a review link - a comment, a change request, an approval -
 * is posted to the agency's Slack and written into a Google Sheet laid out as the agency's content calendar: one column a
 * piece, a row for the copy first shown, the client's decision on it, the changes asked for, the updated copy, its decision,
 * the imagery and its decision. Slack and the sheet are MOCKED: nothing leaves this machine.
 *   CN1 nothing is connected by default: a client's reply posts nowhere, and the Studio says so
 *   CN2 connecting is a staff step (not a reader's, not a tester link's), takes only a Slack webhook or an Apps Script address,
 *       and no answer ever gives the address back
 *   CN3 a change request, a comment and an approval each post one Slack message naming the client, project, piece, version,
 *       the reviewer's name as given and their words, with a link that opens the project; opening a link posts nothing
 *   CN4 a Slack that refuses never fails the client's reply; the thread records that the team was not told
 *   CN5 sharing writes the sheet: the calendar's rows, one column a piece, the copy first shown, PENDING APPROVAL
 *   CN6 the sheet follows the review: NOT APPROVED and the change asked for, then the updated copy with its own decision,
 *       then APPROVED; the first copy stays where it was
 *   CN7 the links list says what is connected and when the sheet was last written; Update the sheet now is one call;
 *       a sheet that fails is said, and never fails the share or the reply
 *   CN8 a tester's project is marked TEST in both places
 * Run: node --experimental-sqlite tests/studio-clientnotify-worker.mjs */
import { workerEnv, suite, eq, ok } from './worker-env.mjs';
const T = suite('studio-clientnotify-worker (a client reply reaches Slack and the calendar sheet)');
const w = await workerEnv({ keys: { 'full-key': { n: 'Hesh', r: 'full' }, 'read-key': { n: 'Reader', r: 'read' } },
  env: { AXIOM_GUEST_KEYS: JSON.stringify({ 'guest-key-000001': { n: 'Laura', r: 'full', until: '2099-01-01' } }) } });
const call = (m, p, b, k) => w.call(m, p, b, k === undefined ? 'full-key' : k);
const rev = (m, p, b, token) => w.call(m, p, b, null, { 'X-Review-Token': token });
const SLACK = 'https://hooks.slack.com/services/T000/B000/abcdefSECRET'; const SHEET = 'https://script.google.com/macros/s/AKfycbSECRETdeploy/exec';
const slack = []; const sheet = []; let slackStatus = 200; let sheetAnswer = () => new Response(JSON.stringify({ ok: true, url: 'https://docs.google.com/spreadsheets/d/abc/edit#gid=7' }), { status: 200 });
w.answer(/hooks\.slack\.com/, async (u, init) => { slack.push({ url: u, body: JSON.parse(init.body) }); return new Response(slackStatus === 200 ? 'ok' : 'no', { status: slackStatus }); });
w.answer(/script\.google\.com/, async (u, init) => { sheet.push({ url: u, body: JSON.parse(init.body) }); return sheetAnswer(); });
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
  const r = await rev('POST', '/review/decision', { asset: A, version: await cur(A), decision: 'changes', text: 'Shorter please', author: 'Tania' }, TOKEN); eq(r.status, 200, r.text);
  await w.settle(); eq(told(), 0, 'nothing was posted anywhere');
  const l = (await call('GET', '/studio/shares?project=' + P)).body; eq([l.connections.slack, l.connections.sheet], [false, false]);
});

await T.t('CN2: connecting is a staff step, takes only a Slack webhook or an Apps Script address, and never gives the address back', async () => {
  eq((await call('POST', '/studio/connections', { ns: 'mca', slack: SLACK }, 'read-key')).status, 403, 'a reader cannot connect');
  const g = await call('POST', '/studio/connections', { ns: 'mca', slack: SLACK }, 'guest-key-000001'); eq(g.status, 403, 'a tester link cannot connect: ' + g.text);
  eq((await call('POST', '/studio/connections', { ns: 'mca', slack: 'https://evil.example/hooks/x' })).body.error, 'bad_slack_address');
  eq((await call('POST', '/studio/connections', { ns: 'mca', slack: 'http://hooks.slack.com/services/T/B/x' })).body.error, 'bad_slack_address', 'https only');
  eq((await call('POST', '/studio/connections', { ns: 'mca', sheet: 'https://script.google.com.evil.example/macros/s/x/exec' })).body.error, 'bad_sheet_address');
  eq((await call('POST', '/studio/connections', { ns: 'mca', sheet: 'https://docs.google.com/spreadsheets/d/abc/edit' })).body.error, 'bad_sheet_address', 'the sheet itself is not the address: the script\'s web app is');
  const r = await call('POST', '/studio/connections', { ns: 'mca', slack: SLACK, sheet: SHEET }); eq(r.status, 200, r.text); eq([r.body.slack, r.body.sheet], [true, true]);
  const c = await call('GET', '/studio/connections?ns=mca', null, 'read-key'); eq([c.body.slack, c.body.sheet, c.body.canEdit], [true, true, false]);
  ok(!/SECRET/.test(r.text + c.text + (await call('GET', '/studio/shares?project=' + P)).text), 'no answer carries an address');
  eq((await call('GET', '/studio/connections?ns=aep')).body.slack, false, 'another client is not connected by this');
  const off = await call('POST', '/studio/connections', { ns: 'mca', sheet: '' }); eq([off.body.slack, off.body.sheet], [true, false], 'an empty address disconnects that one only');
  await call('POST', '/studio/connections', { ns: 'mca', sheet: SHEET });
});

await T.t('CN3: a change request, a comment and an approval each post one Slack message with the piece, the name and the words', async () => {
  slack.length = 0; const s = await share(); TOKEN = s.token; await w.settle(); slack.length = 0;
  await rev('GET', '/review/get', null, TOKEN); await w.settle(); eq(slack.length, 0, 'opening the link posts nothing');
  const v = await cur(A);
  eq((await rev('POST', '/review/decision', { asset: A, version: v, decision: 'changes', text: 'Make the claim softer <b>&</b> shorter', author: 'Tania' }, TOKEN)).status, 200); await w.settle();
  eq(slack.length, 1, 'one message'); eq(slack[0].url, SLACK); let t = slack[0].body.text;
  ok(/Changes requested/.test(t) && /Tania/.test(t) && /Myth post/.test(t) && /Fuel tax review/.test(t) && /Minerals Council of Australia/.test(t), t);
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
  const r = await rev('POST', '/review/comment', { asset: A, version: await cur(A), text: 'Second thought', author: 'Tania' }, TOKEN); eq(r.status, 200, r.text); await w.settle();
  eq(slack.length, 1, 'it was tried once');
  const th = (await call('GET', '/studio/get?id=' + P)).body.thread; ok(th.some(e => e.kind === 'notify_failed' && /Slack/.test(e.text || '')), 'the thread says Slack was not told');
  slackStatus = 200;
});

await T.t('CN5: sharing writes the sheet: the calendar rows, one column a piece, the copy first shown, PENDING APPROVAL', async () => {
  const C = await mk('Royalties post', 'Royalties build schools.'); sheet.length = 0;
  const s = (await call('POST', '/studio/share', { project: P, assets: [C], label: 'Round 2' })).body; eq(!!s.token, true); await w.settle();
  eq(sheet.length, 1, 'one write'); eq(sheet[0].url, SHEET); const b = sheet[0].body;
  eq(b.heading, 'Minerals Council of Australia_Fuel tax review'); eq(b.project.id, P); eq(b.tab, 'Fuel tax review');
  eq(b.labels, ['Creative', 'Status', 'Platform', 'Post Copy - Suggestion', 'Link:', 'Copy approved/Not approved - Client:', 'Suggested changes if not approved - Client:', 'Updated Copy - Curious Minds:', 'Content Link',
    'Updated copy approved/Not approved - Client:', 'Imagery - Curious Minds', 'Imagery approved/Not approved - Client:', 'Comments or Suggested changes if not approved - Client:', 'Studio reference']);
  eq(b.pieces.map(x => x.id), [A, B, C], 'every piece ever shared, in the project\'s order');
  const c = col(b, C); eq(c.Creative, 'Royalties post'); eq(c.Platform, 'Facebook 1:1');
  ok(/Royalties build schools\./.test(c['Post Copy - Suggestion']) && /Royalties post headline/.test(c['Post Copy - Suggestion']), c['Post Copy - Suggestion']);
  eq(c['Copy approved/Not approved - Client:'], 'PENDING APPROVAL'); eq(c['Updated Copy - Curious Minds:'], ''); eq(c['Updated copy approved/Not approved - Client:'], '');
  ok(/sp=/.test(c['Content Link']), c['Content Link']); eq(c['Studio reference'], C);
  ok(!('Status' in c) && !('Link:' in c), 'Status and Link are the team\'s rows: the Studio never writes them');
});

await T.t('CN6: the sheet follows the review: NOT APPROVED and the change, then the updated copy and its decision, then APPROVED', async () => {
  sheet.length = 0; let b = (await call('POST', '/studio/sheet/sync', { project: P })).body; eq(b.ok, true, JSON.stringify(b)); b = sheet.pop().body;
  let a = col(b, A); eq(a['Copy approved/Not approved - Client:'], 'NOT APPROVED');
  ok(/Tania/.test(a['Suggested changes if not approved - Client:']) && /Make the claim softer/.test(a['Suggested changes if not approved - Client:']) && /Second thought/.test(a['Suggested changes if not approved - Client:']), a['Suggested changes if not approved - Client:']);
  eq(col(b, B)['Copy approved/Not approved - Client:'], 'APPROVED');
  const first = await cur(A);
  eq((await call('POST', '/studio/version', { asset: A, copy: { headline: 'Myth post headline', caption: 'Fuel tax credits return a tax. That is all.' }, note: 'softer' })).status, 200);
  sheet.length = 0; await rev('GET', '/review/get', null, TOKEN); await w.settle(); eq(sheet.length, 1, 'the client opening the link brings the sheet up to date');
  a = col(sheet[0].body, A);
  ok(/not a subsidy/.test(a['Post Copy - Suggestion']), 'the copy first shown stays: ' + a['Post Copy - Suggestion']);
  ok(/return a tax/.test(a['Updated Copy - Curious Minds:']), a['Updated Copy - Curious Minds:']); eq(a['Updated copy approved/Not approved - Client:'], 'PENDING APPROVAL'); eq(a['Copy approved/Not approved - Client:'], 'NOT APPROVED');
  const open = (await call('GET', '/studio/review?project=' + P)).body.review.find(x => x.asset === A && x.kind === 'changes');
  sheet.length = 0; eq((await call('POST', '/studio/review/resolve', { project: P, id: open.id, version: await cur(A), note: 'softened' })).status, 200); await w.settle();
  ok(/addressed in v2/.test(col(sheet.pop().body, A)['Suggested changes if not approved - Client:']), 'a resolved change says where it was addressed');
  await call('POST', '/studio/approve', { asset: A, part: 'copy', decision: 'approve', reason: 'agency ok' });
  sheet.length = 0; eq((await rev('POST', '/review/decision', { asset: A, version: await cur(A), decision: 'approve', author: 'Tania' }, TOKEN)).status, 200); await w.settle();
  a = col(sheet.pop().body, A); eq(a['Updated copy approved/Not approved - Client:'], 'APPROVED'); eq(a['Copy approved/Not approved - Client:'], 'NOT APPROVED', 'the first decision is history and stays');
  ok(first !== await cur(A));
});

await T.t('CN7: the links list says what is connected and when the sheet was last written; a failing sheet is said and fails nothing', async () => {
  let l = (await call('GET', '/studio/shares?project=' + P)).body; eq([l.connections.slack, l.connections.sheet], [true, true]);
  eq([l.sheet.ok, l.sheet.url], [true, 'https://docs.google.com/spreadsheets/d/abc/edit#gid=7']); ok(l.sheet.at > Date.now() - 60000);
  sheetAnswer = () => new Response('<html>Sign in</html>', { status: 200 });
  const m = await call('POST', '/studio/sheet/sync', { project: P }); eq(m.status, 502, m.text); eq(m.body.error, 'sheet_not_written'); ok(/Apps Script/.test(m.body.detail), m.body.detail);
  const r = await rev('POST', '/review/comment', { asset: B, version: await cur(B), text: 'One more', author: 'Dee' }, TOKEN); eq(r.status, 200, 'the reply still lands'); await w.settle();
  l = (await call('GET', '/studio/shares?project=' + P)).body; eq(l.sheet.ok, false); ok(l.sheet.detail, 'and the list says why');
  sheetAnswer = () => new Response(JSON.stringify({ ok: true, url: 'https://docs.google.com/spreadsheets/d/abc/edit#gid=7' }), { status: 200 });
  eq((await call('POST', '/studio/sheet/sync', { project: P }, 'read-key')).status, 403, 'writing the sheet is a write');
  await call('POST', '/studio/connections', { ns: 'mca', sheet: '' });
  eq((await call('POST', '/studio/sheet/sync', { project: P })).body.error, 'sheet_not_connected');
  await call('POST', '/studio/connections', { ns: 'mca', sheet: SHEET });
  const tt = await call('POST', '/studio/connections/test', { ns: 'mca' }); eq(tt.status, 200, tt.text); eq([tt.body.slack, tt.body.sheet], ['sent', 'answered']);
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
