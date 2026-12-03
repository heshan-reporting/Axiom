/* The Partner view (3 December 2026, option 3 of the four UI options, the owner's choice), in real Chromium against the worker
 * module in this process, every provider MOCKED. One conversation beside one tile, as a front on the Express build: the same worker
 * steps and rules, asked for from a conversation.
 *   PV1 the Studio opens on the Partner start by default: the question, the composer with its cost, the channels, the campaign,
 *       and the projects to pick up; the classic workspace is one press away and the choice is remembered both ways
 *   PV2 Start creates an express project and reads the material (one model call); the plan arrives in the conversation with
 *       Axiom's picks, and one press confirms it in ONE request and asks for the directions
 *   PV3 the directions arrive in the conversation; choosing one writes the words (one copy job), then the conversation asks
 *       Editable or Full AI; nothing is approved and no image is asked for
 *   PV4 the tile is on screen with its pieces and versions; a change asked for in the conversation is one revise job naming that
 *       piece and its version; Edit by hand opens the same piece in the classic workspace
 *   PV5 approval is the person's: Approve waits for a passing measurement, then records the words and the design of exactly
 *       this version with the person's reason
 *   PV6 a read-only key sees the projects and cannot start one; no serious or critical accessibility violation on either screen
 * Run: node --experimental-sqlite tests/studio-partner-browser.mjs   (PARTNER_PORT picks the static server's port, default 8897) */
import { makeStudio, runner, ok, eq } from './studio-fixture.mjs';
import { pngForVersion } from './png.mjs';
import { stubReport } from './studio-measure-stub.mjs';
import fs from 'node:fs';

const R = '#studio-root ';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fx = await makeStudio({ port: +(process.env.PARTNER_PORT || 8897), inspect: false });
const { api } = fx;
const T = runner('Partner view: one conversation beside one tile, on the Express build');
const TEXT = 'Fuel tax credits are under attack: a crossbencher called the credit a subsidy for miners.\n\nPlease respond on social this week, regional focus. Mining directly employs more than 300,000 Australians.';
const posts = (n0, path) => fx.seen.slice(n0).filter(x => x.method === 'POST' && x.path.split('?')[0] === path).map(x => { try { return JSON.parse(x.body || '{}'); } catch (e) { return {}; } });
const step = async id => { let j; for (let i = 0; i < 20; i++) { j = (await api('POST', '/studio/job/step', { id })).job; if (!j || /done|failed|cancelled/.test(j.state)) return j; } return j; };
const AXE = (() => { try { return fs.readFileSync(new URL('../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8'); } catch (e) { return ''; } })();
async function axe(page, where) {
  if (!AXE) return ['axe-core is not installed (npm install): ' + where + ' was not checked'];
  await page.evaluate(AXE);
  const v = await page.evaluate(async () => { const r = await window.axe.run(document.querySelector('#studio-root') || document, { resultTypes: ['violations'] }); return r.violations.filter(x => x.impact === 'serious' || x.impact === 'critical').map(x => x.id + ' (' + x.nodes.length + '): ' + x.nodes.slice(0, 2).map(n => n.target.join(' ')).join(' | ')); });
  return v.map(x => where + ': ' + x);
}
let PID = '';
const page = await fx.open({ viewport: { width: 1440, height: 900 }, store: { ax_studio_ui: 'partner' } });

await T.t('PV1 the Studio opens on the Partner start: the question, the composer and its cost, the channels, the projects; Classic is one press away and remembered', async () => {
  await page.waitForSelector(R + '.st[data-ui="partner"] .stp-start', { timeout: 20000 });
  eq((await page.textContent(R + '.stp-h1')).trim(), 'What do we need to respond to?');
  ok(/1 model call/.test(await page.textContent(R + '.stp-compose .stp-btn.go')), 'Start says what it spends');
  ok(await page.$eval(R + '.stp-compose .stp-btn.go', b => b.disabled), 'and waits for the material');
  eq(await page.$$eval(R + '.stp-ch[aria-pressed="true"]', els => els.map(e => e.textContent.trim())), ['Instagram', 'Facebook'], 'two channels to start with');
  await page.click(R + '.stp-switch');
  await page.waitForSelector(R + '.st:not([data-ui="partner"]) .st-head', { timeout: 15000 });
  eq(await page.evaluate(() => localStorage.getItem('ax_studio_ui')), 'classic', 'the classic choice is remembered');
  await page.click(R + '.st-uiswitch');
  await page.waitForSelector(R + '.st[data-ui="partner"] .stp-start', { timeout: 15000 });
  eq(await page.evaluate(() => localStorage.getItem('ax_studio_ui')), 'partner', 'and the way back');
  eq(await axe(page, 'the Partner start'), [], 'no serious or critical accessibility violation');
});

await T.t('PV2 Start makes an express project and reads it (one call); the plan is in the conversation and one press confirms it and asks for directions', async () => {
  await page.fill(R + '#stp-what', TEXT);
  const camp = await page.$(R + '#stp-camp');
  if (camp) { const val = await page.$eval(R + '#stp-camp', s => (Array.from(s.options).find(o => /Hands Off Our Fuel/.test(o.textContent)) || {}).value || ''); if (val) await page.selectOption(R + '#stp-camp', val); }
  const n0 = fx.seen.length;
  await page.click(R + '.stp-compose .stp-btn.go');
  await page.waitForSelector(R + '.stp-work .stp-embed .st-xplan', { timeout: 40000 });
  const pr = posts(n0, '/studio/project'); eq(pr.length, 1, 'one project'); eq([pr[0].brief.build, pr[0].brief.workflow], ['express', 2], 'an express project on the guided workflow');
  eq(posts(n0, '/studio/job').filter(b => b.stage === 'analyse').length, 1, 'one reading');
  ok(/Fuel tax credits/.test(await page.textContent(R + '.stp-thread .stp-say.me')), 'the material is the person\'s first message');
  PID = (await api('GET', '/studio/list?ns=mca')).projects.find(x => x.title && /Fuel tax credits/.test(x.title)).id;
  const n1 = fx.seen.length;
  await page.click(R + '.stp-embed .st-xplan-go');
  await page.waitForSelector(R + '.stp-dir', { timeout: 40000 });
  const conf = posts(n1, '/studio/workflow/confirm'); eq(conf.length, 1, 'one confirmation'); eq(conf[0].step, 'plan');
  eq(posts(n1, '/studio/job').filter(b => b.stage === 'direct').length, 1, 'one directions job');
  ok(await page.$(R + '.st[data-ui="partner"] .stp-work'), 'still the conversation: the page did not move to another screen');
});

await T.t('PV3 choosing a direction writes the words (one copy job) and the conversation asks Editable or Full AI; nothing approved, no image asked for', async () => {
  const use = page.locator(R + '.stp-dir .stp-btn').first();
  ok(/Use this and write the copy/.test(await use.textContent()) && /1 model call/.test(await use.textContent()));
  const n0 = fx.seen.length;
  await use.click();
  await page.waitForSelector(R + '.stp-embed .st-pmode', { timeout: 60000 });
  eq(posts(n0, '/studio/direction/choose').length, 1); eq(posts(n0, '/studio/job').filter(b => b.stage === 'copy').length, 1, 'one copy job');
  eq(posts(n0, '/studio/approve').length, 0, 'nothing approved for the person'); eq(posts(n0, '/studio/job').filter(b => b.stage === 'render').length, 0, 'no image asked for');
  ok(await page.$(R + '.st[data-ui="partner"] .stp-work'), 'the conversation stays: no jump to the board');
  ok((await page.$$(R + '.stp-piece')).length >= 2, 'a piece per channel above the tile');
});

await T.t('PV4 the tile, its pieces and versions; a change asked for is one revise job naming the piece and its version; Edit by hand opens the classic canvas', async () => {
  await page.waitForSelector(R + '.stp-art canvas', { timeout: 20000 });
  ok(await page.$(R + '.stp-piece.on'), 'one piece is on screen'); ok(await page.$(R + '.stp-ver.on'), 'its current version is marked');
  const g = await api('GET', '/studio/get?id=' + PID); const onTitle = (await page.textContent(R + '.stp-piece.on')).trim(); const a = g.assets.find(x => onTitle.indexOf(x.title) === 0);
  ok(a, 'the piece on screen is one of the project\'s: ' + onTitle);
  const n0 = fx.seen.length;
  await page.fill(R + '#stp-msg', 'Make the headline bigger.'); await page.click(R + '.stp-send');
  await page.waitForFunction(() => !document.querySelector('#stp-msg') || document.querySelector('#stp-msg').value === '', null, { timeout: 15000 });
  const rv = posts(n0, '/studio/job').filter(b => b.stage === 'revise'); eq(rv.length, 1, 'one revise job');
  eq([rv[0].input.asset, rv[0].input.version, rv[0].input.instruction], [a.id, a.current, 'Make the headline bigger.'], 'naming the piece, its version and the words');
  await sleep(1500);
  await page.click(R + '.stp-hand');
  await page.waitForSelector(R + '.st:not([data-ui="partner"]) .st-head', { timeout: 15000 });
  ok(await page.$(R + '.st-flow'), 'the classic workspace, on the same project');
  await page.click(R + '.st-uiswitch'); await page.waitForSelector(R + '.st[data-ui="partner"] .stp-work', { timeout: 15000 });
});

await T.t('PV5 approval waits for a passing measurement, then records the words and the design of exactly this version with the person\'s reason', async () => {
  const pr = await api('POST', '/studio/production', { project: PID, mode: 'editable' }); ok((pr.done || []).length >= 1, 'imagery queued');
  for (const j of (await api('GET', '/studio/get?id=' + PID)).jobs.filter(j => (j.stage === 'render' || j.stage === 'inspect' || j.stage === 'revise') && (j.state === 'queued' || j.state === 'running'))) await step(j.id);
  const g = await api('GET', '/studio/get?id=' + PID); const onTitle = (await page.textContent(R + '.stp-piece.on')).trim(); const a = g.assets.find(x => onTitle.indexOf(x.title) === 0); const v = a.versions.find(x => x.id === a.current);
  const val = await api('POST', '/studio/validation', { asset: a.id, version: v.id, report: stubReport(v, a), imageB64: pngForVersion(v, { fill: 3 }) });
  eq(val.readiness && val.readiness.technical, 'passed', 'the measurement passes');
  await page.reload(); await page.waitForFunction(() => typeof go === 'function' && typeof studioInit === 'function'); await page.evaluate(() => go('studio'));
  await page.waitForSelector(R + '.stp-work', { timeout: 20000 }).catch(async () => { await page.click(R + '.stp-row:has-text("Fuel tax credits")'); await page.waitForSelector(R + '.stp-work', { timeout: 20000 }); });
  await page.click(R + '.stp-piece:has-text("' + a.title + '")');
  const btn = page.locator(R + '.stp-bar-b .stp-btn.go');
  await page.waitForFunction(() => { const b = document.querySelector('#studio-root .stp-bar-b .stp-btn.go'); return b && !b.disabled; }, null, { timeout: 15000 });
  ok(/Approve version/.test(await btn.textContent()), 'Approve names the version');
  const n0 = fx.seen.length;
  await btn.click(); await page.waitForSelector(R + '.st-dialog textarea');
  await page.fill(R + '.st-dialog textarea', 'Agreed with the client on the Tuesday call.'); await page.click(R + '.st-dialog button:has-text("Record")');
  await page.waitForSelector(R + '.st-dialog', { state: 'detached' }); await sleep(600);
  const ap = posts(n0, '/studio/approve'); eq(ap.map(b => b.part), ['copy', 'design'], 'the words, then the design');
  ok(ap.every(b => b.version === v.id && b.decision === 'approve'), 'both name the version the person saw');
  eq(await axe(page, 'the Partner work screen'), [], 'no serious or critical accessibility violation');
});

await T.t('PV6 a read-only key sees the projects and cannot start one', async () => {
  const rp = await fx.open({ viewport: { width: 1440, height: 900 }, role: 'read', store: { ax_studio_ui: 'partner' } });
  await rp.waitForSelector(R + '.stp-start', { timeout: 20000 });
  ok(!(await rp.$(R + '.stp-compose')), 'no composer'); ok(/cannot start one/.test(await rp.textContent(R + '.stp-start')), 'and says why');
  await rp.waitForSelector(R + '.stp-row', { timeout: 15000 }); ok((await rp.$$(R + '.stp-row')).length >= 1, 'the projects to look at');
  await rp.close();
});

const r = T.done(); await fx.close(); process.exit(r.fail ? 1 : 0);
