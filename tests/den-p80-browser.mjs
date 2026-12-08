/* Anne's Den build p80 (the training call of 7 December 2026), in a real browser against the worker module: every report on
 * the bar, the client search, the line that says a newer page is published, and the Monday switch in Options. No provider
 * is contacted. Every outlet, person and sentence is invented. Each case fails on e410783 (build p79).
 *   B1 All reports: on a wide bar a button names every report, under its client's name, and choosing another client's opens
 *      it and adds it to Your reports; on a narrow bar the button carries the open report's name, as before; More tools has
 *      the same list
 *   B2 Search: the button opens a sheet with the focus in its field; words find the client's stories (copies folded, the
 *      words marked) and passages of the client's reports; Open this report opens that report; an issue lists its stories and
 *      posts; nothing found says so in words; Escape closes it and gives the focus back; the sheet has no accessibility fault
 *   B3 Search on a worker that has no such route says so, and a view-only key may search
 *   B4 a newer page: when the address serves a higher ?v= mark than this tab loaded, a line offers Reload; the same marks,
 *      and a copy of the page that is older than the tab, say nothing
 *   B5 Options: a daily desk has the Monday switch, it saves, and a weekly desk has none
 *   B6 what the review found: a lone letter is answered in words and not searched; Escape closes a menu open over the sheet
 *      before the sheet; the sheet does not come back after a tool is visited; the bar stays inside a 1000px window with
 *      three reports on it; the workbench's bar counts the window of the day shown (72 hours on a past Monday, 24 on the
 *      Tuesday), not today's
 * Run with the sandbox off: node --experimental-sqlite tests/den-p80-browser.mjs */
import fs from 'node:fs';
import { world, open, t, ok, eq, finish, vicBrief, tab, panel } from './den-fixture.mjs';

console.log('den-p80-browser harness (all reports, search, a newer page, the Monday switch)');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const AXE = fs.readFileSync(new URL('../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const until = async (p, fn, what, arg) => { try { await p.waitForFunction(fn, arg === undefined ? null : arg, { timeout: 15000 }); } catch (e) { throw new Error('never happened: ' + what + ' (' + (await p.evaluate(() => ((document.querySelector('#den-app') || {}).innerText || '').replace(/\s+/g, ' ').slice(0, 300)).catch(() => '')) + ')'); } };
const go = async (w, o) => { o = Object.assign({ room: 'today', width: 1440, height: 900 }, o || {}); const p = await open(w, o.key || 'full-key', o); await p.waitForSelector(o.room === '' ? '#den-app' : '.dt-status h1', { timeout: 20000 }); return p; };
const h1 = p => p.evaluate(() => (document.querySelector('.dt-status h1') || {}).textContent || '');
const drawn = (p, sel) => p.evaluate(s => Array.from(document.querySelectorAll(s)).some(e => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden'), sel);
const live = p => p.evaluate(() => (document.querySelector('[data-dt-live="polite"]') || {}).textContent || '');
const json = (route, status, body) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
const W = await world(); { const d = await W.F('POST', '/den/brief', { desk: 'aep_au' }); if (d.status !== 200) throw new Error('draft ' + d.text.slice(0, 160)); } await vicBrief(W);
const find = async (p, words) => { await p.fill('#dt-search input[type="search"]', words); await p.click('#dt-search [data-act="search"]'); await until(p, () => !!document.querySelector('#dt-search .dt-sres') && !document.querySelector('#dt-search .dt-sbusy'), 'an answer to ' + words); };

await t('B1 All reports: every report, under its client, one press from a wide bar; the open report\'s name on a narrow one', async () => {
  const p = await go(W, { room: 'fresh' }); await p.waitForSelector('.dt-mine .dt-rep');
  eq(await p.$$eval('.dt-mine .dt-rep b', els => els.map(e => e.textContent)), ['AEP national', 'AEP Victoria'], 'a first open starts with one client\'s reports');
  ok(await drawn(p, '#dt-btn-others'), 'the button is drawn on a wide bar'); ok(/All reports/.test(await p.evaluate(() => document.querySelector('#dt-btn-others').innerText)), 'and says All reports');
  await p.click('#dt-btn-others'); const desks = (await W.F('GET', '/den/desks')).body.desks;
  eq(await p.$$eval('#dt-list-others .dt-mi[data-desk]', els => els.map(e => e.getAttribute('data-desk'))), desks.map(d => d.id), 'every report');
  eq(await p.$$eval('#dt-list-others .dt-client', els => els.map(e => e.textContent)), Array.from(new Set(desks.map(d => d.client))), 'each client named once, above its reports');
  await p.click('#dt-list-others .dt-mi[data-desk="mca_au"]'); await until(p, () => /^MCA national report/.test((document.querySelector('.dt-status h1') || {}).textContent || ''), 'MCA national opened');
  await until(p, () => document.querySelectorAll('.dt-mine .dt-rep').length === 3, 'MCA national joined Your reports');
  await p.click('#dt-btn-more'); await p.locator('#dt-list-more .dt-mi', { hasText: 'All reports' }).click(); eq(await p.locator('#dt-list-others .dt-mi[data-desk]').count(), desks.length, 'More tools has the same list'); await p.keyboard.press('Escape');
  await p.setViewportSize({ width: 800, height: 900 }); await sleep(150);
  ok(!(await drawn(p, '#dt-btn-others .dt-m1a')) && (await drawn(p, '#dt-btn-others .dt-m1n')), 'a narrow bar: the open report\'s name'); eq(await p.evaluate(() => document.querySelector('#dt-btn-others .dt-m1n').textContent), 'MCA national');
  eq(p.errors, []); await p.context().close();
});

await t('B2 Search: words find the client\'s stories and its reports; an issue lists its own; nothing found says so; Escape closes it', async () => {
  const p = await go(W); eq(await p.locator('#dt-search').count(), 0); await p.click('#dt-btn-search');
  await until(p, () => { const a = document.activeElement; return !!a && a.matches('#dt-search input[type="search"]'); }, 'the focus in the search field');
  eq(await p.getAttribute('#dt-btn-search', 'aria-expanded'), 'true'); ok(/Search Australian Energy Producers/.test(await p.evaluate(() => document.querySelector('#dt-search-h').textContent)), 'the client is named');
  await find(p, 'Harbour LEVY');
  const titles = await p.$$eval('#dt-search .dt-sfound .dt-stitle', els => els.map(e => e.textContent)); eq(titles.filter(x => /Harbour levy divides the Senate/.test(x)).length, 1, 'the two copies are one row: ' + titles.join(' | '));
  ok((await p.locator('#dt-search .dt-sfound mark').count()) >= 2, 'the words are marked'); ok(/also in /.test(await p.evaluate(() => document.querySelector('#dt-search .dt-sfound').innerText)), 'the other outlet is named');
  eq(await p.getAttribute('#dt-search .dt-sfound a.dt-stitle', 'target'), '_blank'); ok(/noopener/.test(await p.getAttribute('#dt-search .dt-sfound a.dt-stitle', 'rel')), 'a story opens in its own tab');
  const reps = await p.$$eval('#dt-search .dt-sreports li', els => els.map(e => e.innerText.replace(/\s+/g, ' '))); eq(reps.length, 1, reps.join(' | ')); ok(/^AEP Victoria .* a draft, not sent/.test(reps[0]) && /harbour levy stayed quiet/.test(reps[0]), 'the passage of the Victorian report: ' + reps[0]);
  await until(p, () => /found\.$/.test((document.querySelector('[data-dt-live="polite"]') || {}).textContent || ''), 'what was found is said'); eq(await live(p), '1 story or post and 1 past report found.');
  await p.evaluate(AXE); const ax = await p.evaluate(() => window.axe.run('#dt-search', { resultTypes: ['violations'] })); eq(ax.violations.map(v => v.id + ': ' + v.nodes.map(n => n.target.join(' ')).join(', ')), [], 'no accessibility fault in the sheet');
  await p.click('#dt-search .dt-sreports [data-open]'); await until(p, () => /^AEP Victoria report/.test((document.querySelector('.dt-status h1') || {}).textContent || ''), 'the Victorian report opened'); eq(await p.locator('#dt-search').count(), 0, 'the sheet closed');
  await p.click('#dt-btn-search'); await p.click('#dt-search .dt-chip[data-issue="gastax"]'); await until(p, () => !!document.querySelector('#dt-search .dt-sres') && !document.querySelector('#dt-search .dt-sbusy'), 'the issue\'s rows');
  eq(await p.getAttribute('#dt-search .dt-chip[data-issue="gastax"]', 'aria-pressed'), 'true'); ok((await p.locator('#dt-search .dt-sfound li').count()) >= 5, 'the issue\'s stories and posts'); ok(/\bX\b/.test(await p.evaluate(() => document.querySelector('#dt-search .dt-sfound').innerText)), 'a post is named by its platform');
  eq(await p.locator('#dt-search .dt-sreports').count(), 0, 'no words, no report passages');
  await p.click('#dt-search .dt-chip[data-issue="gastax"]'); await find(p, 'zzzzqq');
  ok(/Nothing held for Australian Energy Producers with the words "zzzzqq" in the last 30 days/.test(await p.evaluate(() => document.querySelector('#dt-search .dt-snone').textContent)), 'nothing found, in words');
  await p.keyboard.press('Escape'); await until(p, () => !document.querySelector('#dt-search') && document.activeElement && document.activeElement.id === 'dt-btn-search', 'closed, the focus back on its button');
  eq(p.errors, []); await p.context().close();
});

await t('B3 a worker with no search route says so; a view-only key may search', async () => {
  const p = await go(W); W.hooks = [async (route, r, path) => { if (!/^\/den\/search/.test(path)) return false; await json(route, 404, { error: 'not_found' }); return true; }];
  await p.click('#dt-btn-search'); await p.fill('#dt-search input[type="search"]', 'levy'); await p.click('#dt-search [data-act="search"]'); await p.waitForSelector('#dt-search .den-notice.bad');
  ok(/search is not switched on yet/.test(await p.evaluate(() => document.querySelector('#dt-search .den-notice.bad').textContent)), 'the old worker is said in words'); W.hooks = []; await p.context().close();
  const q = await go(W, { key: 'read-key' }); await q.click('#dt-btn-search'); await find(q, 'levy'); ok((await q.locator('#dt-search .dt-sfound li').count()) >= 1, 'a view-only key finds the stories'); eq(q.errors, []); await q.context().close();
});

await t('B4 a newer page: other ?v= marks at the page\'s own address offer Reload; the same marks say nothing', async () => {
  const same = await go(W); await same.evaluate(() => window.dispatchEvent(new Event('focus'))); await sleep(900); eq(await same.locator('.den-newer').count(), 0, 'the page as loaded: nothing said'); await same.context().close();
  const old = await go(W); const stale = (await old.evaluate(async () => (await fetch(location.pathname)).text())).replace(/den\.js\?v=[a-z0-9]+/, 'den.js?v=r1');
  await old.route('**/index.html', route => (route.request().resourceType() === 'document' ? route.continue() : route.fulfill({ status: 200, contentType: 'text/html', body: stale })));
  await old.evaluate(() => window.dispatchEvent(new Event('focus'))); await sleep(900); eq(await old.locator('.den-newer').count(), 0, 'an older copy of the page: nothing said'); await old.context().close();
  const p = await go(W); const body = (await p.evaluate(async () => (await fetch(location.pathname)).text())).replace(/den\.js\?v=[a-z0-9]+/, 'den.js?v=r9999');
  await p.route('**/index.html', route => (route.request().resourceType() === 'document' ? route.continue() : route.fulfill({ status: 200, contentType: 'text/html', body })));
  await p.evaluate(() => window.dispatchEvent(new Event('focus'))); await p.waitForSelector('.den-newer', { timeout: 10000 });
  ok(/The Den has been updated/.test(await p.evaluate(() => document.querySelector('.den-newer').textContent)), 'the line'); eq(await p.locator('.den-newer button').count(), 1, 'one Reload');
  ok(/^AEP /.test(await h1(p)), 'nothing reloaded by itself'); eq(p.errors, []); await p.context().close();
});

await t('B5 Options: a daily desk has the Monday switch and it saves; a weekly desk has none', async () => {
  const p = await go(W, { room: '' }); await tab(p, 'options'); const sel = panel(p, 'The desk').locator('select[data-opt="weekend"]'); await sel.waitFor();
  eq(await sel.inputValue(), '0', 'off until switched on'); await sel.selectOption('1'); await p.getByRole('button', { name: 'Save', exact: false }).first().click();
  await until(p, () => /Saved\./.test((document.querySelector('.den-notice.good') || {}).textContent || ''), 'saved');
  const id = await p.evaluate(() => JSON.parse(localStorage.getItem('ax_den_desk') || '""')) || 'aep_au'; eq((await W.F('GET', '/den/desks')).body.desks.find(d => d.id === id).options.weekend, true, 'the desk keeps it');
  await panel(p, 'The desk').locator('select').nth(1).selectOption('weekly'); await sleep(100); eq(await panel(p, 'The desk').locator('select[data-opt="weekend"]').count(), 0, 'a weekly desk has no Monday switch');
  eq(p.errors, []); await p.context().close();
});

await t('B6 the review: a lone letter, Escape under a menu, a tool visited, a 1000px bar, the day\'s own window', async () => {
  const p = await go(W); let asked = 0; W.hooks = [async (route, r, path) => { if (/^\/den\/search/.test(path)) asked++; return false; }];
  await p.click('#dt-btn-search'); await p.fill('#dt-search input[type="search"]', 'a'); await p.click('#dt-search [data-act="search"]'); await p.waitForSelector('#dt-search .dt-shint');
  ok(/two letters or more/.test(await p.evaluate(() => document.querySelector('#dt-search .dt-shint').textContent)), 'a lone letter is answered in words'); eq([asked, await p.locator('#dt-search .dt-sres').count()], [0, 0], 'and not searched');
  await find(p, 'levy'); eq(await p.locator('#dt-search .dt-shint').count(), 0, 'the hint goes with a real search'); W.hooks = [];
  await p.click('#dt-btn-more'); await p.waitForSelector('#dt-list-more'); await p.keyboard.press('Escape'); await until(p, () => !document.querySelector('#dt-list-more'), 'the menu closed');
  eq(await p.locator('#dt-search').count(), 1, 'Escape closed the menu, not the sheet under it'); await p.keyboard.press('Escape'); await until(p, () => !document.querySelector('#dt-search'), 'then the sheet');
  await p.click('#dt-btn-search'); await p.waitForSelector('#dt-search'); await p.keyboard.press('Alt+2'); await until(p, () => !document.querySelector('.dt-top'), 'a tool is visited'); await p.keyboard.press('Alt+0'); await p.waitForSelector('.dt-status h1');
  await sleep(200); eq([await p.locator('#dt-search').count(), await p.getAttribute('#dt-btn-search', 'aria-expanded')], [0, 'false'], 'the sheet did not come back'); eq(p.errors, []); await p.context().close();
  // three reports on a 1000px bar
  const n = await go(W, { width: 1000 }); await n.evaluate(() => { const m = {}; ['aep_vic', 'mca_au', 'aep_au'].forEach((d, i) => { m[d] = Date.now() - i; }); localStorage.setItem('ax_den_mine', JSON.stringify(m)); localStorage.setItem('ax_den_desk', JSON.stringify('aep_au')); });
  await n.reload(); await n.waitForSelector('.dt-status h1'); await sleep(300);
  const bar = await n.evaluate(() => { const b = document.querySelector('.dt-top'); return { over: b.scrollWidth - b.clientWidth, out: Array.from(b.querySelectorAll('button')).filter(e => e.getClientRects().length && e.getBoundingClientRect().right > innerWidth + 0.5).map(e => e.id || e.className), tabs: Array.from(b.querySelectorAll('.dt-mine .dt-rep')).filter(e => e.getClientRects().length).map(e => e.querySelector('b').textContent) }; });
  eq([bar.over, bar.out], [0, []], 'nothing runs off the window'); eq(bar.tabs, ['AEP national'], 'the report being read keeps its tab; the others are in All reports'); ok(await drawn(n, '#dt-btn-others'), 'All reports is there'); await n.context().close();
  // the workbench's bar counts the window of the day shown
  const u = await W.F('POST', '/den/desk/update', { id: 'aep_au', patch: { cadence: 'daily', window_h: 24, options: { weekend: true } } }); eq(u.status, 200, u.text.slice(0, 160));
  const syd = x => new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(x)); const wd = d => new Date(d + 'T00:00:00Z').getUTCDay();
  let m = Date.now() - 86400000; while (wd(syd(m)) !== 1) m -= 86400000; const mon = syd(m), tue = syd(m - 6 * 86400000);
  const b = await go(W, { room: '' }); await b.evaluate(() => localStorage.setItem('ax_den_desk', JSON.stringify('aep_au'))); await b.reload(); await b.waitForSelector('.den-win'); const win = () => b.evaluate(() => document.querySelector('.den-win').textContent);
  await b.fill('.den-daypick input[type="date"]', mon); await until(b, () => /hours to the end of that day/.test((document.querySelector('.den-win') || {}).textContent || ''), 'a past day shown');
  ok(/the 72 hours to the end of that day \(Monday: the weekend too\)/.test(await win()), 'a past Monday: ' + await win());
  await b.fill('.den-daypick input[type="date"]', tue); await until(b, () => /the 24 hours to the end of that day/.test((document.querySelector('.den-win') || {}).textContent || ''), 'the Tuesday reads 24 hours'); ok(!/weekend/.test(await win()), 'and says nothing of a weekend');
  await W.F('POST', '/den/desk/update', { id: 'aep_au', patch: { options: { weekend: false } } }); eq(b.errors, []); await b.context().close();
});

await finish();
