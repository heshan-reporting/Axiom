/* The Express build in the page (23 November 2026), in real Chromium against the worker module in this process, every provider
 * MOCKED. The team's complaint was the number of steps; the wizard now asks first how the project is built, and an express
 * project is three stages over the same seven worker steps.
 *   EB1  the wizard asks Express or Detailed before anything else: nothing is assumed for a first project (Next waits for the
 *        answer), the answer is remembered for the next one, and one click changes it
 *   EB2  an express project shows Brief, Make, Ship; the Brief holds the plan with Axiom's picks selected, and one press
 *        confirms the reading, the objective, the message and the strategy in ONE request and asks for the directions
 *   EB3  choosing a direction writes the copy from it and opens the canvas, with no "ready for design" tick and nothing approved
 *   EB4  Ship: one approval of exactly this version - the words and the design - by a person, with one reason; a piece that
 *        has not passed its checks cannot be approved, and says why
 *   EB5  a detailed project is the seven stages it was: the same wizard, the other answer
 * Run: node --experimental-sqlite tests/studio-express-browser.mjs   (EXPRESS_PORT picks the static server's port, default 8896) */
import { makeStudio, runner, ok, eq, answerFor } from './studio-fixture.mjs';
import { wizardCreate, openProject } from './studio-flow.mjs';
import { pngForVersion } from './png.mjs';
import { stubReport } from './studio-measure-stub.mjs';
import fs from 'node:fs';

const R = '#studio-root ';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fx = await makeStudio({ port: +(process.env.EXPRESS_PORT || 8896), inspect: false });
const { api } = fx;
// EB7 answers the reading of a painted tile itself once it has one; every other call keeps the shared answers
let READBACK = null; fx.answerWith(/inspecting a rendered social tile/, (sys, user) => READBACK || answerFor(sys, user));
const T = runner('Express build: asked first, three stages, one confirmation, one approval; detailed unchanged');
const TEXT = 'Fuel tax credits are under attack: a crossbencher called the credit a subsidy for miners.\n\nPlease respond on social this week, regional focus. Mining directly employs more than 300,000 Australians.';
const posts = (n0, path) => fx.seen.slice(n0).filter(x => x.method === 'POST' && x.path.split('?')[0] === path).map(x => { try { return JSON.parse(x.body || '{}'); } catch (e) { return {}; } });
const stages = page => page.$$eval(R + '.st-flow .st-step .st-step-l', els => els.map(e => e.textContent.trim()));
const step = async id => { let j; for (let i = 0; i < 20; i++) { j = (await api('POST', '/studio/job/step', { id })).job; if (!j || /done|failed|cancelled/.test(j.state)) return j; } return j; };
let PID = ''; let REVIEW_LINK = '';
// the accessibility gate's own check (axe-core, serious and critical) over the screens this release adds
const AXE = (() => { try { return fs.readFileSync(new URL('../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8'); } catch (e) { return ''; } })();
async function axe(page, where) {
  if (!AXE) return ['axe-core is not installed (npm install): ' + where + ' was not checked'];
  await page.evaluate(AXE);
  const v = await page.evaluate(async () => { const r = await window.axe.run(document.querySelector('#studio-root') || document, { resultTypes: ['violations'] }); return r.violations.filter(x => x.impact === 'serious' || x.impact === 'critical').map(x => x.id + ' (' + x.nodes.length + '): ' + x.nodes.slice(0, 2).map(n => n.target.join(' ')).join(' | ')); });
  return v.map(x => where + ': ' + x);
}

const page = await fx.open({ viewport: { width: 1440, height: 900 } });

await T.t('EB1 the wizard asks Express or Detailed first: nothing assumed for a first project, the answer remembered, one click to change it', async () => {
  await page.evaluate(() => localStorage.removeItem('ax_studio_build'));   // a person who has never been asked
  await page.locator(R + 'button:has-text("New project")').first().click();
  await page.waitForSelector(R + '.st-wiz .st-buildq');
  eq(await page.$$eval(R + '.st-build', els => els.map(e => [e.dataset.build, e.getAttribute('aria-checked')])), [['express', 'false'], ['detailed', 'false']], 'two options, neither chosen');
  ok(/How do you want to build this\?/.test(await page.textContent(R + '.st-buildq')), 'the question is asked in words');
  ok(await page.evaluate(() => { const q = document.querySelector('#studio-root .st-buildq'); const c = document.querySelector('#studio-root .st-cpick'); return q.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING; }), 'it comes before the client and the brief');
  await page.waitForSelector(R + '.st-client-card'); await page.click(R + '.st-client-card:has-text("Minerals Council")');
  const next = page.locator(R + '.st-wiz-foot button:has-text("Next")');
  ok(await next.isDisabled(), 'Next waits for the answer'); ok(/Choose Express or Detailed/.test(await page.textContent(R + '.st-wiz-foot')), 'and the foot says what is missing');
  await page.click(R + '.st-build[data-build="express"]');
  eq(await page.getAttribute(R + '.st-build[data-build="express"]', 'aria-checked'), 'true'); ok(!(await next.isDisabled()), 'Next opens');
  eq(await page.evaluate(() => localStorage.getItem('ax_studio_build')), 'express', 'remembered for the next project');
  await page.click(R + '.st-wiz-top button:has-text("Cancel")'); await page.waitForSelector(R + '.st-wiz', { state: 'detached' });
  await page.locator(R + 'button:has-text("New project")').first().click(); await page.waitForSelector(R + '.st-buildq');
  eq(await page.getAttribute(R + '.st-build[data-build="express"]', 'aria-checked'), 'true', 'the last answer is offered, already selected');
  await page.click(R + '.st-build[data-build="detailed"]'); eq(await page.getAttribute(R + '.st-build[data-build="express"]', 'aria-checked'), 'false', 'one click changes it');
  eq(await axe(page, 'the wizard\'s first question'), [], 'no serious or critical accessibility violation');
});

await T.t('EB2 an express project is Brief, Make, Ship; one press confirms the whole plan in one request and asks for the directions', async () => {
  await wizardCreate(page, { build: 'express', text: TEXT, title: 'Express crossbencher' });
  eq(await stages(page), ['Brief', 'Make', 'Ship'], 'three stages in the header');
  eq(await page.getAttribute(R + '.st-flow', 'data-build'), 'express');
  await page.waitForSelector(R + '.st-xplan[data-plan="open"]', { timeout: 15000 });
  eq(await page.$$eval(R + '.st-xplan select', els => els.map(e => e.getAttribute('aria-label'))), ['Objective', 'Key message', 'Response strategy', 'Campaign'], 'the whole plan on one page (the campaign chosen in the wizard can still be changed)');
  ok((await page.$$eval(R + '.st-xplan .st-xplan-row .st-lbl', els => els.map(e => e.textContent))).slice(0, 3).every(t => /Axiom's pick/.test(t)), 'each part starts as Axiom\'s recommendation, and says so');
  ok(/Hands Off Our Fuel/.test(await page.$eval(R + '.st-xplan select[aria-label="Campaign"]', s => s.options[s.selectedIndex].textContent)), 'the campaign is the one the person chose');
  ok(!(await page.$(R + 'button:has-text("Confirm and continue to Objectives")')), 'no separate confirmation of the reading');
  ok(!(await page.$(R + '.st-stagehead .st-phasesteps')), 'the Brief is one page: no steps to walk');
  ok(/1 model call/.test(await page.textContent(R + '.st-xplan-go')), 'the button states what it spends');
  eq(await axe(page, 'the plan'), [], 'no serious or critical accessibility violation on the plan');
  // Make is locked until the plan is confirmed, and the lock sends the person to the Brief, never to a step express does not walk
  await page.click(R + '.st-step:has(.st-step-l:text-is("Make"))'); await page.waitForSelector(R + '.st-locked', { timeout: 15000 });
  ok(/Confirm the plan in the Brief/.test(await page.textContent(R + '.st-locked')), 'the lock says what opens it');
  await page.click(R + '.st-locked button:has-text("Go to the Brief")'); await page.waitForSelector(R + '.st-xplan[data-plan="open"]', { timeout: 15000 });
  PID = await page.evaluate(() => (history.state && history.state.studio && history.state.studio.pid) || '');
  const n0 = fx.seen.length;
  await page.click(R + '.st-xplan-go');
  await page.waitForSelector(R + '.st-dcard', { timeout: 40000 });
  const conf = posts(n0, '/studio/workflow/confirm'); eq(conf.length, 1, 'one confirmation request'); eq(conf[0].step, 'plan');
  eq(posts(n0, '/studio/job').filter(b => b.stage === 'direct').length, 1, 'one directions job');
  if (!PID) PID = conf[0].project;
  const g = await api('GET', '/studio/get?id=' + PID); eq(g.brief.build, 'express');
  eq(['brief', 'objectives', 'strategy'].map(k => g.workflow.steps[k].state), ['complete', 'complete', 'complete']);
  eq(await page.$eval(R + '.st-flow .st-step.on .st-step-l', e => e.textContent.trim()), 'Make', 'the page is in Make, where the person sent it');
  eq(await page.$$eval(R + '.st-stagehead .st-phasesteps .st-substep', els => els.map(e => e.textContent.replace(/[0-9,]|not started|needs review|complete|locked|processing|in progress/gi, '').trim())), ['Direction', 'Words', 'Canvas'], 'Make holds three steps');
});

await T.t('EB3 choosing a direction writes the copy from it, then asks Editable or Full AI before the canvas: no "ready for design" tick, nothing approved', async () => {
  const use = page.locator(R + '.st-dcard-use').first();
  ok(/Use this and write the copy/.test(await use.textContent()) && /1 model call/.test(await use.textContent()), 'the button says what it does and spends');
  const n0 = fx.seen.length;
  await use.click();
  // Laura, 25 November 2026: express never offered the choice between an editable creative and a full AI one
  await page.waitForSelector(R + '.st-pmodes', { timeout: 60000 });
  const modes = await page.$$eval(R + '.st-pmode', els => els.map(e => e.querySelector('b').textContent.trim()));
  eq(modes, ['Editable creative', 'Full AI creative'], 'the two production modes are offered once the words are written');
  ok(/words approved later, in Ship/.test(await page.textContent(R + '.st-pmodes')), 'every piece can go: the words are approved in Ship');
  eq(posts(n0, '/studio/direction/choose').length, 1); eq(posts(n0, '/studio/job').filter(b => b.stage === 'copy').length, 1, 'one copy job');
  eq(posts(n0, '/studio/approve').length, 0, 'nothing was approved for the person');
  eq(posts(n0, '/studio/job').filter(b => b.stage === 'render').length, 0, 'and no image was asked for');
  const g = await api('GET', '/studio/get?id=' + PID);
  ok(g.assets.length >= 2, 'a piece per channel: ' + g.assets.length); eq(g.workflow.steps.copy.state, 'complete'); ok(g.workflow.steps.design.state !== 'locked', 'the canvas is open: ' + g.workflow.steps.design.state);
  eq(await page.$eval(R + '.st-flow .st-step.on .st-step-l', e => e.textContent.trim()), 'Make');
  // choosing a mode is the person's: nothing is generated until they press, and the canvas opens on a piece from the Board
  await page.locator(R + '.st-board-card').first().click();
  await page.waitForSelector(R + '.st-phasesteps-bar .st-substep.on', { timeout: 15000 });
  ok(/Canvas/.test(await page.textContent(R + '.st-phasesteps-bar .st-substep.on')), 'a piece opens on the canvas, with the way back to the direction and the words beside it');
  // reached any way at all, the canvas asks the mode while none is chosen and no image exists (Laura, 25 November 2026)
  ok(await page.$(R + '.st-refine .st-modeask .st-pmode'), 'the canvas itself offers Editable or Full AI until one is chosen');
});

await T.t('EB4 Ship: one approval of the words and the design of exactly this version, by a person with one reason; an unchecked piece says why it waits', async () => {
  // the imagery a person would ask for on the canvas, and a passing measurement of one piece, filed as the canvas files it
  const pr = await api('POST', '/studio/production', { project: PID, mode: 'editable' }); eq((pr.skipped || []).map(x => x.code), [], 'express: no piece waits for a ready tick'); ok(pr.done.length >= 2, 'the imagery is queued for every piece: ' + pr.done.length);
  for (const j of (await api('GET', '/studio/get?id=' + PID)).jobs.filter(j => (j.stage === 'render' || j.stage === 'inspect') && (j.state === 'queued' || j.state === 'running'))) await step(j.id);
  let g = await api('GET', '/studio/get?id=' + PID); const a = g.assets[0]; const v = a.versions.find(x => x.id === a.current);
  const val = await api('POST', '/studio/validation', { asset: a.id, version: v.id, report: stubReport(v, a), imageB64: pngForVersion(v, { fill: 3 }) });
  eq(val.readiness && val.readiness.technical, 'passed', 'the measurement passes: ' + JSON.stringify(val).slice(0, 300));
  await page.reload(); await page.waitForFunction(() => typeof go === 'function' && window.AXUI && typeof studioInit === 'function'); await page.evaluate(() => go('studio'));
  await page.waitForSelector(R + '.st-flow', { timeout: 20000 }).catch(async () => { await openProject(page, 'Express crossbencher'); });
  await page.click(R + '.st-step:has(.st-step-l:text-is("Ship"))');
  await page.waitForSelector(R + '.st-reviewstage .st-approvals', { timeout: 20000 });
  eq(await page.$$eval(R + '.st-stagehead .st-phasesteps .st-substep', els => els.map(e => e.textContent.replace(/[0-9,]|not started|needs review|complete|locked|processing|in progress/gi, '').trim())), ['Approve', 'Deliver'], 'Ship holds the approval and the package');
  const btn = page.locator(R + 'button[aria-label="Approve ' + a.title + '"]'); eq(await btn.count(), 1, 'one approval button for the piece');
  ok(/Approve words and design/.test(await btn.textContent())); ok(!(await btn.isDisabled()), 'open, because this version passed its checks');
  const other = page.locator(R + 'button[aria-label="Approve ' + g.assets[1].title + '"]'); ok(await other.isDisabled(), 'the piece with no passing measurement cannot be approved');
  ok(/passing validation of this exact version/.test(await page.textContent(R + '.st-approvals tbody tr:nth-child(2) .st-apboth')), 'and says why');
  const n0 = fx.seen.length;
  await btn.click(); await page.waitForSelector(R + '.st-dialog textarea');
  ok(/Approve the words and the design/.test(await page.textContent(R + '.st-dialog')), 'the dialog says it is both');
  await page.fill(R + '.st-dialog textarea', 'Agreed with the client on the Tuesday call.'); await page.click(R + '.st-dialog button:has-text("Record")');
  await page.waitForSelector(R + '.st-dialog', { state: 'detached' }); await sleep(600);
  const ap = posts(n0, '/studio/approve'); eq(ap.map(b => b.part), ['copy', 'design'], 'the words, then the design');
  ok(ap.every(b => b.version === v.id && b.decision === 'approve'), 'both name the version the person saw');
  eq(ap[1].reason, 'Agreed with the client on the Tuesday call.', 'the person\'s reason is on the design');
  eq(await axe(page, 'Ship'), [], 'no serious or critical accessibility violation in Ship');
  g = await api('GET', '/studio/get?id=' + PID); const a2 = g.assets.find(x => x.id === a.id);
  ok(a2.approvals && a2.approvals.copy && a2.approvals.design, 'both approvals stand'); eq(a2.approvals.design.by, 'Hesh', 'in the person\'s name');
});

await T.t('EB6 "Confirm only" confirms the plan and spends nothing; the confirmed plan then offers the directions, and can be changed', async () => {
  const p3 = await fx.open({ viewport: { width: 1440, height: 900 } });
  try {
    await wizardCreate(p3, { build: 'express', text: TEXT, title: 'Express confirm only' });
    await p3.waitForSelector(R + '.st-xplan[data-plan="open"]', { timeout: 15000 });
    const n0 = fx.seen.length;
    await p3.click(R + '.st-xplan .st-stepbar button:has-text("Confirm only")');
    await p3.waitForSelector(R + '.st-xplan[data-plan="confirmed"]', { timeout: 15000 });
    eq(posts(n0, '/studio/workflow/confirm').map(b => b.step), ['plan']); eq(posts(n0, '/studio/job').length, 0, 'no model call was asked for');
    ok(/Plan confirmed/.test(await p3.textContent(R + '.st-xplan')), 'the page says the plan is confirmed');
    eq(await p3.$eval(R + '.st-flow .st-step.on .st-step-l', e => e.textContent.trim()), 'Brief', 'and stays where the person is');
    ok(/Propose directions/.test(await p3.textContent(R + '.st-xplan .st-xplan-go')) && /1 model call/.test(await p3.textContent(R + '.st-xplan .st-xplan-go')), 'the directions are one press away, with their cost');
    await p3.click(R + '.st-xplan button:has-text("Change the plan")'); await p3.waitForSelector(R + '.st-xplan[data-plan="editing"]');
    ok(/This is the confirmed plan/.test(await p3.textContent(R + '.st-xplan .st-stepbar')), 'the plan opens again, as confirmed, to be changed');
  } finally { await p3.context().close(); }
});

await T.t('EB5 a detailed project is the seven stages it was, through the same wizard and the other answer', async () => {
  const p2 = await fx.open({ viewport: { width: 1440, height: 900 } });
  try {
    await wizardCreate(p2, { build: 'detailed', text: TEXT, title: 'Detailed crossbencher' });
    eq(await stages(p2), ['Brief', 'Plan', 'Direction', 'Copy', 'Create', 'Review', 'Deliver'], 'seven stages');
    eq(await p2.getAttribute(R + '.st-flow', 'data-build'), 'detailed');
    ok(!(await p2.$(R + '.st-xplan')), 'no one-confirmation plan');
    ok(await p2.$(R + '.st-stepbar button:has-text("Confirm and continue to Objectives")'), 'the reading is confirmed on its own, as before');
    const rows = (await api('GET', '/studio/list?ns=mca')).projects;
    eq(rows.find(r => r.title === 'Detailed crossbencher').build, 'detailed'); eq(rows.find(r => r.title === 'Express crossbencher').build, 'express');
  } finally { await p2.context().close(); }
});

await T.t('EB7 Client review takes a Full AI creative once its painted words and mark are read back; until then it cannot be chosen, and the reason names the painting or the reading, never a validation that does not apply (9 December 2026)', async () => {
  let g = await api('GET', '/studio/get?id=' + PID); const b = g.assets[1];
  const pr = await api('POST', '/studio/production', { project: PID, mode: 'finished', assets: [b.id], size: '1K' }); eq(pr.done, [b.id], JSON.stringify(pr).slice(0, 300));
  const form = R + '.st-offer-box[aria-label="Share for review"] ';
  const row = () => page.locator(form + 'label.st-check:has-text("' + b.title + '")');
  const openForm = async () => {
    await page.reload(); await page.waitForFunction(() => typeof go === 'function' && window.AXUI && typeof studioInit === 'function'); await page.evaluate(() => go('studio'));
    await page.waitForSelector(R + '.st-flow', { timeout: 20000 }).catch(async () => { await openProject(page, 'Express crossbencher'); });
    await page.click(R + '.st-step:has(.st-step-l:text-is("Ship"))'); await page.waitForSelector(R + '.st-review', { timeout: 20000 });
    await page.click(R + '.st-review button:has-text("Share for review")'); await page.waitForSelector(form);
  };
  // painted, not read back (the open page runs the queued render itself, so the moment before the painting lands is the
  // worker harness's to hold: tests/studio-express-worker.mjs X9)
  for (const j of (await api('GET', '/studio/get?id=' + PID)).jobs.filter(j => j.stage === 'render' && (j.state === 'queued' || j.state === 'running'))) await step(j.id);
  g = await api('GET', '/studio/get?id=' + PID); let a = g.assets.find(x => x.id === b.id); const v = a.versions.find(x => x.id === a.current);
  eq(v.mode, 'finished'); ok(v.image && v.image.key, 'the painting landed'); eq([a.readiness.technical, a.readiness.production], ['not_applicable', false]);
  await openForm(); ok(await row().locator('input').isDisabled(), 'not read back: it cannot be chosen');
  const t1 = await row().textContent(); ok(/painted words and mark not read back yet/.test(t1) && /Review in the Creative Partner/.test(t1) && !/so the Studio measures it/.test(t1), t1);
  // p82: the form opens with the ready pieces ticked; with none ticked there is nothing to make a link of
  const untick = async () => { const on = page.locator(form + 'label.st-share-pick input:checked'); while (await on.count()) await on.first().uncheck(); };
  await untick(); ok(await page.locator(form + 'button:has-text("Create the link")').isDisabled(), 'and no link can be made of nothing');
  // Ship speaks this build's language: an Express project has no Create or Design stage to send anyone to
  { const said = (await page.$eval('#studio-root', el => el.innerText + ' ' + [...el.querySelectorAll('[title]')].map(x => x.getAttribute('title')).join(' '))).replace(/\s+/g, ' '); ok(/press Review/.test(said) && /in Make/.test(said), 'the reading is asked for where it happens: ' + (said.match(/.{0,90}read back.{0,170}/g) || []).join(' ~ ').slice(0, 900)); ok(!/in Create|in Design|open it in Review/.test(said), 'no Detailed-build stage is named: ' + (said.match(/.{0,80}(in Create|in Design|open it in Review).{0,40}/) || [''])[0]); }
  // read back: the piece can be chosen and the link is made
  READBACK = { fidelity: 5, hierarchy: 5, readability: 5, relevance: 5, identity: 5, reasons: {}, words: { present: [v.copy.headline, v.copy.support, v.copy.cta].filter(Boolean), wrong: [], missing: [] }, marks: { present: (v.layout.baked || []).filter(x => x === 'logo' || x === 'wordmark'), missing: [], wrong: [] }, issues: [], verdict: 'ship', fix: { kind: 'none', instruction: '' }, note: '' };
  const ij = await api('POST', '/studio/job', { project: PID, asset: b.id, stage: 'inspect', input: { asset: b.id, composed: false } }); const done = await step(ij.job.id); eq(done.state, 'done', done.error);
  a = (await api('GET', '/studio/get?id=' + PID)).assets.find(x => x.id === b.id); eq(a.readiness.production, true, JSON.stringify(a.readiness.baked));
  await openForm(); ok(!(await row().locator('input').isDisabled()), 'read back: it can be chosen'); ok(!/not read back|not validated|not generated/.test(await row().textContent()), await row().textContent());
  ok(await row().locator('input').isChecked(), 'p82: a ready piece is ticked when the form opens'); await untick(); await row().locator('input').check(); await page.click(form + 'button:has-text("Create the link")');
  await page.waitForSelector(R + '.st-offer-box[aria-label="New review link"] input[aria-label="Review link"]', { timeout: 15000 });
  const link = await page.inputValue(R + '.st-offer-box[aria-label="New review link"] input[aria-label="Review link"]'); REVIEW_LINK = link; ok(/review\.html/.test(link), 'the link is shown once: ' + link.slice(0, 60));
  const sh = (await api('GET', '/studio/shares?project=' + PID)).shares; eq(sh.length, 1); eq(sh[0].assets, [b.id], 'the link holds the Full AI piece');
});

await T.t('EB7b what the client writes through the link shows in Ship without leaving it: the page reads it when the window is looked at again (9 December 2026: the row stayed "not opened" and "No client comments yet" until Ship was left and reopened)', async () => {
  { const done = page.locator(R + '.st-offer-box[aria-label="New review link"] button:has-text("Done")'); if (await done.count()) await done.click(); }
  const tok = decodeURIComponent((REVIEW_LINK.match(/[#?&]t=([^&#]+)/) || [])[1] || ''); ok(tok, 'the link carries its token: ' + REVIEW_LINK.slice(0, 80));
  const client = (method, path, body) => fx.handler.fetch(new Request('http://worker.test' + path, { method, headers: { 'Content-Type': 'application/json', 'X-Review-Token': tok }, body: body ? JSON.stringify(body) : undefined }), fx.env, { waitUntil() {}, passThroughOnException() {} }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
  const seenBy = await client('GET', '/review/get'); eq(seenBy.status, 200, JSON.stringify(seenBy.body).slice(0, 200)); const it = seenBy.body.assets[0];
  ok(!/Please make the logo larger/.test(await page.textContent(R + '.st-review')), 'nothing from the client yet');
  const c = await client('POST', '/review/comment', { asset: it.id, version: it.version.id, text: 'Please make the logo larger', author: 'Dana (MCA)' }); eq(c.status, 200, JSON.stringify(c.body).slice(0, 200));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  const t0 = Date.now(); let said = ''; while (Date.now() - t0 < 9000) { said = await page.textContent(R + '.st-review'); if (/Please make the logo larger/.test(said)) break; await page.waitForTimeout(200); }
  ok(/Please make the logo larger/.test(said) && /Dana \(MCA\)/.test(said), 'the comment and the name as given are in Client review: ' + said.replace(/\s+/g, ' ').slice(-400));
});
await T.t('EB8 the stage head never cuts a step or a view off: Make\'s Direction, Words, Canvas and its views, and Ship\'s Approve and Deliver, are whole at 1440, 1280 and 1120 wide with the Creative Partner open (9 December 2026: "Word", "Rec" and an 8-pixel Deliver switch)', async () => {
  const clipped = () => page.$$eval(R + '.st-stagehead .st-phasesteps, ' + R + '.st-stagehead .st-subnav', els => els.filter(e => e.offsetParent !== null).map(e => { const kids = [...e.children].map(k => k.textContent.trim().replace(/\s+/g, ' ').slice(0, 22)); const r = e.getBoundingClientRect(); return { kids, need: e.scrollWidth, has: Math.round(r.width), over: e.scrollWidth - e.clientWidth }; }).filter(x => x.over > 1 || x.has < 40));
  const bad = []; const w8 = (sel, what) => page.waitForSelector(sel, { timeout: 8000 }).catch(async () => { throw new Error(what + ' not found: ' + (await page.$eval('#studio-root', el => [...el.querySelectorAll('.st-stagehead')].map(x => x.className).join(',') + ' | ' + el.innerText.replace(/\s+/g, ' ').slice(0, 420)))); });
  { const done = page.locator(R + '.st-offer-box[aria-label="New review link"] button:has-text("Done")'); if (await done.count()) await done.click(); }
  for (const w of [1440, 1280, 1120]) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.click(R + '.st-step:has(.st-step-l:text-is("Make"))', { timeout: 8000 }); await page.waitForSelector(R + '.st-stagehead, ' + R + '.st-dock-views', { timeout: 8000 });
    if (!(await page.locator(R + '.st-stagehead .st-phasesteps').count())) { await page.locator(R + 'button:text-matches("^Board")').first().click({ timeout: 8000 }); }
    await w8(R + '.st-stagehead .st-phasesteps', 'Make steps at ' + w); await page.waitForTimeout(250);
    for (const c of await clipped()) bad.push('Make at ' + w + ': ' + JSON.stringify(c));
    if (w === 1440) { const said = (await page.$eval('#studio-root', el => el.innerText)).replace(/\s+/g, ' '); const m = said.match(/.{0,50}(Ready for Review|Continue to Review|approve it in Review|approves, in Review|in Create\b|words in Copy).{0,30}/); ok(!m, 'the Board of an Express project names only its own stages (Brief, Make, Ship): ' + (m || [''])[0]); ok(/Ready for Ship\.|Continue to Ship/.test(said) || !/pass their checks/.test(said), 'and the way on is Ship'); }
    if (process.env.EB8_SHOTS) await page.screenshot({ path: process.env.EB8_SHOTS + '/make-' + w + '.png' });
    await page.click(R + '.st-step:has(.st-step-l:text-is("Ship"))', { timeout: 8000 }); await w8(R + '.st-stagehead .st-phasesteps', 'Ship steps at ' + w); await page.waitForTimeout(250);
    for (const c of await clipped()) bad.push('Ship, Approve at ' + w + ': ' + JSON.stringify(c));
    await page.click(R + '.st-stagehead .st-substep:has-text("Deliver")', { timeout: 8000 }); await page.waitForTimeout(350);
    // the longest the Deliver actions get: the package's download link beside "Prepare again"
    await page.evaluate(() => { const acts = document.querySelector('#studio-root .st-stagehead .st-stagehead-acts'); if (acts && !acts.querySelector('[data-eb8]')) { const a = document.createElement('a'); a.className = 'btn sm'; a.setAttribute('data-eb8', '1'); a.textContent = 'Download studio-mca-pmxg3xswfgfnok.zip (265 KB)'; acts.insertBefore(a, acts.firstChild); } });
    await page.waitForTimeout(150);
    for (const c of await clipped()) bad.push('Ship, Deliver at ' + w + ': ' + JSON.stringify(c));
    if (process.env.EB8_SHOTS) await page.screenshot({ path: process.env.EB8_SHOTS + '/deliver-' + w + '.png' });
    ok(await page.locator(R + '.st-stagehead .st-substep:has-text("Approve")').isVisible(), 'the way back to Approve is on screen at ' + w);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  eq(bad, [], 'nothing in the stage head is cut off');
});

await page.context().close();
const r = T.done(); await fx.close(); process.exit(r.fail ? 1 : 0);
