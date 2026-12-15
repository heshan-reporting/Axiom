/* Sharing with a client, made easy (build p82, 14 December 2026). Client review used to hide the form behind a button, start
 * with nothing ticked, show the link in a bare field, and say nothing about where the client's reply would go. Now: the ready
 * pieces are ticked when the form opens; the link is made in one press and comes with a message to send, an email and a
 * preview; each piece with the client says where it stands; and the same panel says whether replies reach Slack and the
 * client's Google Sheet, with the connection a member of staff's step. Real Chromium against the real worker in-process;
 * providers, Slack and the sheet MOCKED.
 *   SB1 with nothing shared, Client review invites it; the form opens with every ready piece ticked and the link is one press
 *   SB2 the new link comes with a message naming the project, the link and its last day; an email; a preview that is not
 *       counted as the client opening it
 *   SB3 each piece with the client says where it stands: not opened, seen, changes requested, approved by name
 *   SB4 where replies go is said; a member of staff connects Slack from the panel, a wrong address is explained, a test is sent;
 *       a tester's link is not offered the connection
 *   SB5 a connected sheet says when it was last written, opens, and is brought up to date in one press
 *   SB6 a link from Slack or the sheet opens the project at Client review
 * Run: node --experimental-sqlite tests/studio-share-browser.mjs */
import { makeStudio, runner, eq, ok, W } from './studio-fixture.mjs';
import { openProject } from './studio-flow.mjs';
const R = '#studio-root ';
const fx = await makeStudio({ port: +(process.env.SHARE_PORT || 8937), inspect: false });
const { api } = fx;
fx.env.AXIOM_GUEST_KEYS = JSON.stringify({ 'guest-key-000001': { n: 'Laura', r: 'full', until: '2099-01-01' } });
const slack = []; const sheet = []; const hub = [];   // sheet[]: what the shared sheet script was asked to write; hub[]: its pairing, set-up and test calls
const HUB = 'https://script.google.com/macros/s/AKfycbSECRETdeploy/exec'; const SID = 'SHEETID0000000000000000000000000000000000001'; const SHEET = 'https://docs.google.com/spreadsheets/d/' + SID + '/edit?gid=0#gid=0';
{ const base = globalThis.fetch; globalThis.fetch = async (u, init) => { const s = String(u);
  if (/hooks\.slack\.com/.test(s)) { slack.push(JSON.parse(init.body)); return new Response('ok', { status: 200 }); }
  if (/script\.google\.com/.test(s)) { const b = JSON.parse(init.body); const J = o => new Response(JSON.stringify(o), { status: 200 });
    if (b.pieces) { sheet.push(b); return J({ ok: true, url: 'https://docs.google.com/spreadsheets/d/' + SID + '/edit#gid=7' }); }
    hub.push(b); return J(b.claim ? { ok: true, claimed: true } : { ok: true, url: 'https://docs.google.com/spreadsheets/d/' + SID + '/edit', title: 'MCA - Creative Studio review' }); }
  return base(u, init); }; }
const T = runner('studio-share-browser (sharing with a client in one press; where each piece stands; where the replies go)');
const until = async (fn, what, ms = 9000) => { const t0 = Date.now(); let last; while (Date.now() - t0 < ms) { last = await fn(); if (last) return last; await new Promise(r => setTimeout(r, 150)); } throw new Error('timed out: ' + what + ' (last: ' + JSON.stringify(last) + ')'); };
const shot = async (pg, name, sel) => { if (!process.env.SHOT) return; await pg.waitForTimeout(350); const o = { path: process.env.SHOT + '/' + name + '.png' }; if (sel) await pg.locator(sel).first().screenshot(o); else await pg.screenshot(o); };   // SHOT=<folder> keeps pictures of each state
const look = page => page.evaluate(() => window.dispatchEvent(new Event('focus')));
const track = () => page.$$eval('#studio-root .st-review .st-rv-track .st-rv-step', els => els.map(e => [e.querySelector('b').textContent, e.classList.contains('on'), e.classList.contains('now')]));

const P = (await api('POST', '/studio/project', { ns: 'mca', campaign: 'hoof', title: 'Fuel tax review', brief: { objective: 'o', message: 'm', channels: ['facebook'], deliverable: 'copy', campaignConfirmed: true } })).id;
const mk = async (title, body) => (await api('POST', '/studio/asset', Object.assign({ project: P, family: 'Set', channel: 'facebook', format: '1:1', title }, body))).asset.id;
const A = await mk('Myth post', { copy: { caption: 'Fuel tax credits are not a subsidy.' }, mode: 'copy' });
const B = await mk('Jobs post', { copy: { caption: 'Mining pays for regional jobs.' }, mode: 'copy' });
const L = { v: 5, format: '1:1', stage: { w: 1080, h: 1080 }, bg: '#0E6A6E', regions: [], layers: [{ id: 'h', type: 'text', role: 'headline', x: 6, y: 10, w: 80, h: 20, size: 6, weight: 800, color: '#fff' }] };
const C = await mk('Unmeasured tile', { copy: { headline: 'Not yet' }, layout: L, mode: 'composition' });
ok(P && A && B && C, 'a project with two ready pieces and one that is not');
const curOf = async id => (await api('GET', '/studio/get?id=' + P)).assets.find(x => x.id === id).current;
const client = (tok, method, path, body) => fx.handler.fetch(new Request(W + path, { method, headers: { 'Content-Type': 'application/json', 'X-Review-Token': tok }, body: body ? JSON.stringify(body) : undefined }), fx.env, { waitUntil() {}, passThroughOnException() {} }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));

const page = await fx.open({ viewport: { width: 1440, height: 1000 } });
await page.waitForSelector(R + '.st-lib tbody tr', { timeout: 20000 });
const toReview = async pg => { await openProject(pg, 'Fuel tax review'); await pg.click(R + '.st-step:has(.st-step-l:text-matches("^(Review|Ship)"))'); await pg.waitForSelector(R + '.st-review', { timeout: 20000 }); };
await toReview(page);
const form = R + '.st-offer-box[aria-label="Share for review"] '; const made = R + '.st-offer-box[aria-label="New review link"] ';
let LINK = '', TOKEN = '';

await T.t('SB1 with nothing shared, Client review invites it; the form opens with every ready piece ticked, and the link is one press', async () => {
  const start = page.locator(R + '.st-review .st-share-start'); await start.waitFor({ timeout: 8000 }); ok(/Nothing is with the client yet/.test(await start.textContent()), await start.textContent());
  await start.locator('button:has-text("Share for review")').click(); await page.waitForSelector(form);
  const ticks = await page.$$eval(form + 'label.st-check.st-share-pick', els => els.map(e => [e.textContent.replace(/\s+/g, ' ').trim().slice(0, 40), e.querySelector('input').checked, e.querySelector('input').disabled]));
  eq(ticks.map(x => [x[1], x[2]]), [[true, false], [true, false], [false, true]], 'the two ready pieces are ticked; the unmeasured one cannot be: ' + JSON.stringify(ticks));
  ok(/not validated yet/.test(ticks[2][0] + (await page.textContent(form))), 'and it says why');
  ok(/2 of 2 ready pieces/.test(await page.textContent(form)), await page.textContent(form));
  ok(!(await page.locator(form + 'button:has-text("Create the link")').isDisabled()), 'nothing more to choose');
  // the round's track: four steps, none reached, and the first is where the work is
  eq(await track(), [['Shared', false, true], ['Opened', false, false], ['Feedback', false, false], ['Approved', false, false]]);
  // a tile per piece, the terms in plain words, and a sentence saying what the client will get
  eq(await page.locator(form + '.st-share-pick .st-share-pick-thumb').count(), 3, 'every piece is shown, not only named');
  const sum = () => page.textContent(form + '.st-share-sum'); const s14 = await sum(); ok(/The client will see 2 pieces/.test(s14) && /request changes and approve/.test(s14) && /works until \d{1,2} [A-Z][a-z]+/.test(s14), s14);
  await page.click(form + '.st-seg button:has-text("7 days")'); eq(await page.getAttribute(form + '.st-seg button:has-text("7 days")', 'aria-checked'), 'true'); const s7 = await sum(); ok(s7 !== s14, 'a shorter link names an earlier day: ' + s7);
  await page.click(form + '.st-seg button:has-text("14 days")'); eq(await sum(), s14);
  await page.locator(form + '.st-share-switch input').uncheck(); ok(/comment and request changes, and/.test(await sum()) && !/approve/.test(await sum()), await sum()); await page.locator(form + '.st-share-switch input').check();
  await page.click(form + '.st-share-quick button:has-text("None")'); ok(/Tick at least one ready piece/.test(await sum()), await sum()); ok(await page.locator(form + 'button:has-text("Create the link")').isDisabled(), 'no link of nothing');
  await page.click(form + '.st-share-quick button:has-text("All ready")'); eq(await sum(), s14); await shot(page, '1-share-form');
  await page.click(form + 'button:has-text("Create the link")'); await page.waitForSelector(made + 'input[aria-label="Review link"]', { timeout: 15000 });
  LINK = await page.inputValue(made + 'input[aria-label="Review link"]'); ok(/review\.html#t=/.test(LINK), LINK.slice(0, 60)); TOKEN = decodeURIComponent((LINK.match(/[#&]t=([^&#]+)/) || [])[1] || '');
  const sh = (await api('GET', '/studio/shares?project=' + P)).shares; eq([sh.length, sh[0].assets], [1, [A, B]]);
});

await T.t('SB2 the new link comes with a message naming the project, the link and its last day; an email; a preview that is not counted as the client opening it', async () => {
  const note = await page.inputValue(made + 'textarea[aria-label="Message to send"]'); 
  ok(note.indexOf(LINK) >= 0 && /Fuel tax review/.test(note) && /works until \d{1,2} [A-Z][a-z]+/.test(note) && /approve/.test(note), note);
  const mail = await page.getAttribute(made + 'a:has-text("Email it")', 'href'); ok(/^mailto:\?subject=/.test(mail) && mail.indexOf(encodeURIComponent(LINK)) > 0, mail.slice(0, 120));
  const pv = await page.getAttribute(made + 'a:has-text("Preview")', 'href'); ok(pv.indexOf(LINK) === 0 && /&p=1$/.test(pv), pv.slice(-30));
  const peek = await fx.handler.fetch(new Request(W + '/review/get?peek=1', { headers: { 'X-Review-Token': TOKEN } }), fx.env, { waitUntil() {} }); eq(peek.status, 200);
  eq((await api('GET', '/studio/shares?project=' + P)).shares[0].views, 0, 'a preview is not the client opening it');
  await shot(page, '2-link-made');
  const next = (await page.textContent(made + '.st-share-next')).replace(/\s+/g, ' '); ok(/They open it/.test(next) && /only the 2 pieces you chose/.test(next) && /Slack is off/.test(next) && /You answer here/.test(next), next);
  await page.click(made + 'button:has-text("Done")'); eq(await page.$(made), null);
});

await T.t('SB3 each piece with the client says where it stands: not opened, seen, changes requested, approved by name', async () => {
  const board = R + '.st-review .st-share-board '; const stands = () => page.$$eval(board + '.st-share-piece', els => els.map(e => e.textContent.replace(/\s+/g, ' ').trim()));
  await page.waitForSelector(board + '.st-share-piece'); let s = await stands(); eq(s.length, 2, 'the two shared pieces, not the third: ' + s); ok(s.every(x => /Not opened yet/.test(x)), s.join(' | '));
  eq((await client(TOKEN, 'GET', '/review/get')).status, 200); await look(page);
  await until(async () => (await stands()).every(x => /Seen, no reply yet/.test(x)), 'seen');
  await client(TOKEN, 'POST', '/review/decision', { asset: A, version: await curOf(A), decision: 'changes', text: 'Softer please', author: 'Morgan' });
  await api('POST', '/studio/approve', { asset: B, part: 'copy', decision: 'approve', reason: 'agency ok' });
  await client(TOKEN, 'POST', '/review/decision', { asset: B, version: await curOf(B), decision: 'approve', author: 'Dee' }); await look(page);
  s = await until(async () => { const x = await stands(); return /Changes requested/.test(x[0]) && /Approved by Dee/.test(x[1]) ? x : null; }, 'the two decisions');
  ok(/Myth post/.test(s[0]) && /Jobs post/.test(s[1]), s.join(' | '));
  // the round as a whole: shared, opened, feedback waiting on the team, not yet all approved
  const tr = await track(); eq(tr.map(x => x[1]), [true, true, true, false], JSON.stringify(tr)); eq(tr[3][2], true, 'approval is where the round now is');
  const said = (await page.textContent(R + '.st-review .st-rv-track')).replace(/\s+/g, ' '); ok(/2 pieces with the client/.test(said) && /1 view/.test(said) && /1 to answer/.test(said) && /1 of 2 approved/.test(said), said);
  const stats = (await page.textContent(R + '.st-review .st-rv-stats')).replace(/\s+/g, ' '); ok(/1\s*approved/.test(stats) && /1\s*need your answer/.test(stats) && /0\s*waiting on the client/.test(stats), stats);
  // each piece carries its own short history, and the one with something open takes you to it
  const lines = await page.$$eval(board + '.st-share-piece', els => els.map(e => [...e.querySelectorAll('.st-share-line li')].map(li => li.classList.contains('on'))));
  eq(lines, [[true, true, true, false], [true, true, true, true]], 'shared, opened, replied; and the second approved');
  eq(await page.locator(board + '.st-share-piece button:has-text("Answer")').count(), 1, 'only the piece with something to answer'); await shot(page, '3-round');
  await page.click(board + '.st-share-piece button:has-text("Answer")'); await until(async () => page.evaluate(id => { const el = document.getElementById('st-rv-' + id); if (!el) return false; const r = el.getBoundingClientRect(); return r.top < window.innerHeight && r.bottom > 0; }, A), 'the comment is brought into view');
  ok(/Softer please/.test(await page.textContent('#st-rv-' + A)), 'and it is the right one');
  eq(await page.locator(R + '.st-review .st-share-links .st-share-link').count(), 1, 'the link is listed'); await shot(page, '3-with-the-client', R + '.st-review');
});

await T.t('SB4 where replies go is said; staff connect Slack from the panel, a wrong address is explained, a test is sent; a tester\'s link is not offered the connection', async () => {
  const conn = R + '.st-review .st-share-conn '; const setup = R + '.st-offer-box[aria-label="Connections"] ';
  ok(/Slack off/.test(await page.textContent(conn)) && /Google Sheet off/.test(await page.textContent(conn)), await page.textContent(conn));
  await page.click(conn + 'button:has-text("Connections")'); await page.waitForSelector(setup);
  // r59: a browser's password manager fills password boxes with a saved password (seen in Chrome on 15 December 2026, where a
  // Save then sent one as the Slack address). The address boxes are not password boxes, are still masked, and what is not an
  // address never leaves the page
  const slackIn = setup + 'input[aria-label="Slack webhook address"]'; const sent = []; const onReq = r => { if (/\/studio\/connections$/.test(r.url()) && r.method() === 'POST') sent.push(r.postData() || ''); }; page.on('request', onReq);
  ok((await page.getAttribute(slackIn, 'type')) !== 'password', 'the Slack box is not a password box, so a password manager leaves it alone');
  eq([await page.getAttribute(slackIn, 'autocomplete'), await page.getAttribute(slackIn, 'data-1p-ignore'), await page.getAttribute(slackIn, 'data-lpignore')], ['off', 'true', 'true'], 'and it is marked for password managers to skip');
  await page.fill(slackIn, 'a-saved-password-0000'); eq(await page.$eval(slackIn, e => getComputedStyle(e).webkitTextSecurity), 'disc', 'what is typed in it is still masked');
  await page.click(setup + 'button:has-text("Save")'); await until(async () => /hooks\.slack\.com\/services/.test(await page.textContent(setup + '[role=status]').catch(() => '')), 'what is not an address is explained');
  ok(/Nothing was sent/.test(await page.textContent(setup + '[role=status]')), 'and the page says it was not sent'); await page.waitForTimeout(300); eq(sent.length, 0, 'nor was it: what is not an address never leaves the page');
  await page.fill(slackIn, 'https://evil.example/hook'); await page.click(setup + 'button:has-text("Save")');
  await until(async () => /hooks\.slack\.com\/services/.test(await page.textContent(setup + '[role=status]').catch(() => '')), 'the wrong address explained'); await page.waitForTimeout(300); eq(sent.length, 0, 'an address on another host is not sent either'); page.off('request', onReq);
  await page.fill(setup + 'input[aria-label="Slack webhook address"]', 'https://hooks.slack.com/services/T000/B000/abcdefSECRET'); await page.click(setup + 'button:has-text("Save")');
  await until(async () => /Slack on/.test(await page.textContent(conn)), 'Slack on');
  eq(await page.inputValue(setup + 'input[aria-label="Slack webhook address"]'), '', 'the address is not left on screen'); ok(!/SECRET/.test(await page.textContent(R + '.st-review')), 'nor anywhere in the panel');
  slack.length = 0; await page.click(setup + 'button:has-text("Send a test")');
  await until(async () => /Slack: a test message was sent/.test(await page.textContent(setup + '[role=status]').catch(() => '')), 'the test result'); eq(slack.length, 1);
  await client(TOKEN, 'POST', '/review/comment', { asset: A, version: await curOf(A), text: 'And a new photo', author: 'Morgan' }); await until(async () => slack.length >= 2, 'the reply reached Slack'); ok(/And a new photo/.test(slack[1].text), slack[1].text);
  await shot(page, '4-connections', R + '.st-review'); await page.click(setup + 'button:has-text("Close")');
  const guest = await fx.open({ viewport: { width: 1280, height: 900 }, key: 'guest-key-000001' }); await guest.waitForSelector(R + '.st-lib', { timeout: 20000 });
  const gp = (await fx.handler.fetch(new Request(W + '/studio/project', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Axiom-Key': 'guest-key-000001' }, body: JSON.stringify({ ns: 'mca', campaign: 'hoof', title: 'Laura tries it', brief: { objective: 'o', message: 'm', channels: ['facebook'], deliverable: 'copy', campaignConfirmed: true } }) }), fx.env, { waitUntil() {} }).then(r => r.json())).id;
  await fx.handler.fetch(new Request(W + '/studio/asset', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Axiom-Key': 'guest-key-000001' }, body: JSON.stringify({ project: gp, family: 'Set', channel: 'facebook', format: '1:1', title: 'Try post', copy: { caption: 'Trying.' }, mode: 'copy' }) }), fx.env, { waitUntil() {} });
  await guest.reload(); await guest.waitForFunction(() => typeof go === 'function' && typeof studioInit === 'function'); await guest.evaluate(() => go('studio')); await guest.waitForSelector(R + '.st-lib tbody tr', { timeout: 20000 });
  await openProject(guest, 'Laura tries it'); await guest.click(R + '.st-step:has(.st-step-l:text-matches("^(Review|Ship)"))'); await guest.waitForSelector(R + '.st-review .st-share-conn', { timeout: 20000 });
  ok(/Slack on/.test(await guest.textContent(conn)), 'a tester sees that replies reach Slack'); eq(await guest.$(conn + 'button:has-text("Connections")'), null, 'and is not offered the connection');
  await guest.ctxB.close();
});

await T.t('SB5 staff pair the shared sheet script once, then connect the client\'s sheet by its ordinary address; it says when it was written, opens, and is brought up to date in one press', async () => {
  const conn = R + '.st-review .st-share-conn '; const setup = R + '.st-offer-box[aria-label="Connections"] '; const said = () => page.textContent(setup + '[role=status]').catch(() => '');
  const hubIn = setup + 'input[aria-label="Sheet connection address"]'; const sheetIn = setup + 'input[aria-label="Google Sheet address"]';
  await page.click(conn + 'button:has-text("Connections")'); await page.waitForSelector(setup);
  ok(await page.isDisabled(sheetIn), 'a client\'s sheet waits for the sheet connection'); ok((await page.getAttribute(hubIn, 'type')) !== 'password', 'the sheet connection box is not a password box either'); ok(/once for every client/i.test(await page.textContent(setup)), 'and the box says the connection is set once');
  await page.fill(hubIn, SHEET); await page.click(setup + 'button:has-text("Save")'); await until(async () => /script\.google\.com\/macros/.test(await said()), 'a sheet pasted as the connection is explained'); eq(hub.length, 0);
  await page.fill(hubIn, HUB); await page.click(setup + 'button:has-text("Save")'); await until(async () => /Sheet connection on/.test(await page.textContent(setup)), 'the connection is paired');
  eq(hub.length, 1); ok(hub[0].claim && hub[0].claim.length >= 40, 'the Studio made the key itself'); eq(await page.$(hubIn), null, 'the address is not left on screen, and is not asked for again');
  ok(!(await page.isDisabled(sheetIn)), 'now a sheet can be connected');
  await page.fill(sheetIn, HUB); await page.click(setup + 'button:has-text("Save")'); await until(async () => /docs\.google\.com\/spreadsheets/.test(await said()), 'the script pasted as a sheet is explained');
  await page.fill(sheetIn, SHEET); await page.click(setup + 'button:has-text("Save")'); await until(async () => /Google Sheet on, nothing written yet/.test(await page.textContent(conn)), 'the sheet is connected');
  eq([hub.length, hub[1].setup, hub[1].sheet], [2, true, SID], 'the sheet was laid out as it was connected'); ok(/MCA - Creative Studio review/.test(await page.textContent(R + '.st-review')), 'the sheet is named, so the right one is seen to be connected');
  eq(await page.getAttribute(conn + 'a:has-text("Open the sheet")', 'href'), 'https://docs.google.com/spreadsheets/d/' + SID + '/edit', 'the sheet opens before anything is written');
  ok(!new RegExp('SECRET|' + hub[0].claim).test(await page.textContent(R + '.st-review')), 'no secret is on screen');
  await page.click(setup + 'button:has-text("Send a test")'); await until(async () => /Google Sheet: the connection opened the sheet/.test(await said()), 'the test result'); eq([hub.length, hub[2].ping, hub[2].sheet], [3, true, SID]);
  await shot(page, '5a-sheet-connections', R + '.st-review'); await page.click(setup + 'button:has-text("Close")');
  sheet.length = 0; await page.click(conn + 'button:has-text("Update the sheet now")');
  await until(async () => /Google Sheet updated/.test(await page.textContent(conn)), 'the sheet was written'); eq(sheet.length, 1); eq(sheet[0].pieces.map(x => x.id), [A, B]);
  eq(await page.getAttribute(conn + 'a:has-text("Open the sheet")', 'href'), 'https://docs.google.com/spreadsheets/d/' + SID + '/edit#gid=7', 'then it opens at the project\'s tab'); await shot(page, '5-sheet-connected', R + '.st-review');
});

await T.t('SB6 a link from Slack or the sheet opens the project at Client review', async () => {
  const link = sheet[0].pieces[0].cells['Open in the Creative Studio']; ok(/#v=studio&sn=mca&sp=/.test(link), link);
  const pg = await fx.open({ viewport: { width: 1440, height: 900 }, go: false });
  await pg.goto('http://127.0.0.1:' + fx.PORT + '/index.html' + link.slice(link.indexOf('#')), { waitUntil: 'domcontentloaded' }); await pg.reload();
  await pg.waitForSelector(R + '.st-review', { timeout: 20000 });
  ok(/Fuel tax review/.test(await pg.textContent(R + '.st-head')), 'the project is open: ' + (await pg.textContent(R + '.st-head')).replace(/\s+/g, ' ').slice(0, 160));
  await pg.ctxB.close();
});

await T.t('SB7 the client page says how many pieces wait for them, confirms what was sent, and the team\'s preview cannot reply', async () => {
  // the first link: Morgan asked for changes to the first piece on it, Dee approved the second (a link shows only its own replies)
  const url = 'http://127.0.0.1:' + fx.PORT + '/review.html#t=' + encodeURIComponent(TOKEN) + '&w=' + encodeURIComponent(W);
  const viewsOf = async () => (await api('GET', '/studio/shares?project=' + P)).shares.find(x => x.assets.length === 2 && x.views).views;
  const cp = await fx.open({ viewport: { width: 1280, height: 1000 }, go: false }); await cp.goto(url); await cp.waitForSelector('section.card');
  const sum = (await cp.textContent('#sum')).replace(/\s+/g, ' '); ok(/2 pieces/.test(sum) && /1 approved/.test(sum) && /1 with changes requested/.test(sum) && /0 waiting for you/.test(sum), sum);
  const card = 'section.card:nth-of-type(1)'; await cp.fill('#name', 'Morgan'); await cp.fill(card + ' textarea', 'One more thought');
  await cp.click(card + ' button:has-text("Add comment")');
  await until(async () => /Your comment was sent to the agency/.test(await cp.textContent(card + ' [role=status]').catch(() => '')), 'the confirmation');
  ok(/One more thought/.test(await cp.textContent(card + ' ol.comments')), 'and it is in the list'); await shot(cp, '6-client-page');
  const before = (await api('GET', '/studio/review?project=' + P)).review.length; const seen = await viewsOf();
  await cp.goto(url + '&p=1'); await cp.reload(); await cp.waitForSelector('section.card');
  ok(/Preview/.test(await cp.textContent('#preview')), await cp.textContent('#preview')); await shot(cp, '7-client-preview');
  const acts = await cp.$$eval('section.card .acts button', els => els.map(b => b.disabled)); ok(acts.length >= 4 && acts.every(Boolean), 'every reply button is off in the preview: ' + JSON.stringify(acts));
  eq((await api('GET', '/studio/review?project=' + P)).review.length, before, 'nothing was sent from the preview');
  eq(await viewsOf(), seen, 'the preview was not counted as the client opening it');
  await cp.ctxB.close();
});

const res = T.done(); await fx.close(); process.exit(res && res.fail ? 1 : 0);
