/* Creative Studio speed release (p89) in real Chromium against the worker module, providers MOCKED:
 *   R  the list of model calls behind a version says when a call ran twice and what the first attempt cost
 *   Q  queued pictures and reviews for different pieces run together (at most four), never two for the same piece, and one
 *      failure does not stop the others
 *   N  on a narrow window the Creative Partner can be opened and closed off the canvas
 *   S  a suggestion made for selected layers names them as the person sees them
 * Run: node --experimental-sqlite tests/studio-speed-browser.mjs */
import { makeStudio, runner, ok, eq, place } from './studio-fixture.mjs';
import { seedStages } from './studio-s18-seed.mjs';
const fx = await makeStudio({ port: Number(process.env.SPEED_PORT) || 8902, inspect: false });
fx.env.STUDIO_PERSON_DAILY_IMAGES = '200'; fx.env.STUDIO_PERSON_DAILY_CALLS = '400';   // this suite queues more pictures than one person's default day (40)
const { api } = fx; const R = '#studio-root ';
const T = runner('studio-speed-browser (the attempt record on the page, pictures and reviews together, the narrow-window Partner, layer names)');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const pageErrors = [];
async function openProject(title, o) {
  const page = await fx.open(Object.assign({ viewport: { width: 1440, height: 900 }, quiet: true }, o || {}));
  page.on('pageerror', e => pageErrors.push(String(e.message)));
  page.on('dialog', d => { pageErrors.push('unexpected browser dialog: ' + d.message().slice(0, 120)); d.dismiss(); });
  const row = R + '.st-lib tbody tr:has-text("' + title + '"), ' + R + '.st-libcard:has-text("' + title + '")';
  await page.waitForSelector(row, { timeout: 15000 }); await page.locator(row).first().locator('button.st-lib-open, .ov-link, button:has-text("Open")').first().click();
  await page.waitForSelector(R + '.st-step', { timeout: 15000 });
  return page;
}
async function toCanvas(page) {
  await page.click(R + '.st-step:has(.st-step-l:text-is("Create"))');
  const asset = page.locator(R + '.st-assetpick, ' + R + '.st-pagechip').first(); if (await asset.count()) await asset.click();
  await page.waitForSelector(R + '.st-le-layer[aria-label="Layer headline"], ' + R + 'canvas', { timeout: 15000 }); await sleep(1200);
}

/* the list of model calls behind the current version of a copy-stage project's first piece, with its one call open */
async function openCalls(title) {
  const page = await openProject(title);
  try {
    await page.click(R + '.st-step:has(.st-step-l:text-is("Create"))'); await sleep(800);
    const pick = page.locator(R + '.st-assetpick, ' + R + '.st-pagechip').first(); if (await pick.count()) await pick.click();
    await sleep(500); await place(page, 'Versions');
    await page.locator(R + '.st-used summary').first().click({ timeout: 15000 });
    await page.waitForSelector(R + '.st-compiled .ov-link:has-text("words and plan")', { timeout: 15000 });
    await page.click(R + '.st-compiled .ov-link:has-text("words and plan")'); await page.waitForSelector(R + '.st-compiled-call');
  } catch (e) { await page.screenshot({ path: 'tests/shots/speed-fail.png' }).catch(() => {}); throw e; }
  return page;
}

/* the seeded project: its words-and-plan call is cut off once at the token limit, so the worker asks again with more room */
let cutDone = false;
fx.providers.claudeCut = sys => { if (cutDone || !/^You are the creative team/.test(sys)) return false; cutDone = true; return true; };
fx.env.STUDIO_FAST = 'copy';   // the words-and-plan step asks for fast output
const seeded = await seedStages(fx, { only: ['copy', 'design'], prefix: 'Speed' });
fx.providers.claudeCut = 0;
// a second project whose fast request is refused by the provider's fast rate limit
fx.providers.fastRefuse = true; const refusedSeed = await seedStages(fx, { only: ['copy'], prefix: 'Refused' }); fx.providers.fastRefuse = false;
delete fx.env.STUDIO_FAST;
const P = seeded.design; const PC = seeded.copy;

await T.t('R the model-call list says a call ran twice: the first was cut off, at how many tokens and after how long', async () => {
  ok(cutDone, 'the fixture cut the words-and-plan call once');
  const g = await api('GET', '/studio/get?id=' + PC); const a = g.assets[0]; const v1 = a.versions[0];
  const used = await api('GET', '/studio/used?asset=' + a.id + '&version=' + v1.id); const cj = (used.compiled || []).find(c => c.stage === 'copy');
  ok(cj, 'the first version lists its words-and-plan job: ' + JSON.stringify(used.compiled));
  const rec = (await api('GET', '/studio/compiled?job=' + cj.job)).calls[0];
  eq((rec.attempts || []).map(x => [x.maxTok, x.stop]), [[40000, 'max_tokens'], [64000, 'end_turn']], 'the worker kept both attempts');
  for (const x of g.assets) await api('POST', '/studio/approve', { asset: x.id, part: 'copy', decision: 'approve', reason: 'copy ready' });   // Create opens; no picture is asked for, so v1 stays current
  const page = await openCalls('Speed at copy');
  const one = (await page.textContent(R + '.st-compiled-call')).replace(/\s+/g, ' ');
  ok(/ran twice: the first was cut off at 40,000 tokens after \d+ s/.test(one), one.slice(0, 400));
  ok(/effort high, fast/.test(one), 'the call is marked fast: ' + one.slice(0, 200));
  await page.ctxB.close();
});
await T.t('R a fast request the provider refused says so, and is not marked fast', async () => {
  const g = await api('GET', '/studio/get?id=' + refusedSeed.copy);
  for (const x of g.assets) await api('POST', '/studio/approve', { asset: x.id, part: 'copy', decision: 'approve', reason: 'copy ready' });
  const page = await openCalls('Refused at copy');
  const one = (await page.textContent(R + '.st-compiled-call')).replace(/\s+/g, ' ');
  ok(/fast mode was not available; ran at normal speed/.test(one), one.slice(0, 400));
  ok(!/effort high, fast/.test(one) && !/ran twice/.test(one), one.slice(0, 300));
  await page.ctxB.close();
});

/* ------------------------------------------------------------------------------------- Q. pictures and reviews together */
const LAY = { v: 5, format: '4:5', stage: { w: 1080, h: 1350 }, medium: 'editorial', approach: 'editable', regions: [{ id: 'bg', role: 'background', x: 0, y: 0, w: 100, h: 100, prompt: 'a road', refs: [] }], palette: { primary: '#0E6A6E' }, fonts: { display: 'Bricolage Grotesque', body: 'Instrument Sans' },
  layers: [{ id: 'hl', type: 'text', role: 'headline', x: 6, y: 60, w: 88, h: 14, size: 6, weight: 800, color: '#FFFFFF', align: 'left', font: 'display' }] };
let qn = 0;
/* a project with n pieces and queued pictures: jobsFor(i) says how many for piece i (default one each) */
async function queued(n, jobsFor, sizeFor) {
  const title = 'Queue ' + (++qn); const pid = (await api('POST', '/studio/project', { ns: 'mca', campaign: 'hoof', title, brief: { objective: 'o', message: 'm', channels: ['instagram'], deliverable: 'set', campaignConfirmed: true } })).id;
  const assets = [];
  for (let i = 0; i < n; i++) {
    const a = (await api('POST', '/studio/asset', { project: pid, family: 'Set', channel: 'instagram', format: '4:5', title: 'Tile ' + (i + 1), copy: { headline: 'Not a subsidy ' + (i + 1) }, layout: LAY, mode: 'composition' })).asset.id; assets.push(a);
    for (let k = 0; k < (jobsFor ? jobsFor(i) : 1); k++) { const r = await api('POST', '/studio/job', { project: pid, asset: a, stage: 'render', input: { prompt: 'a road at dusk, take ' + (k + 1), size: sizeFor ? sizeFor(i) : '1K' }, idem: 'q' + qn + ':' + i + ':' + k }); ok(r.job, 'queued: ' + JSON.stringify(r).slice(0, 200)); }
  }
  return { pid, title, assets };
}
const jobsOf = async (pid, stage) => (await api('GET', '/studio/get?id=' + pid)).jobs.filter(j => !stage || j.stage === stage);
const settled = async (pid, ms, stage) => { const t0 = Date.now(); for (;;) { const js = await jobsOf(pid, stage); if (js.length && js.every(j => /done|failed|cancelled/.test(j.state))) return js; if (Date.now() - t0 > ms) throw new Error('still running after ' + ms + ' ms: ' + js.map(j => j.stage + ' ' + j.state).join(', ')); await sleep(250); } };
/* when the provider was working for each job: the fixture stamps every image request with its job's start and end */
const span = j => { const a = (j.progress && j.progress.activity) || {}; return [Number(a.startedAt || j.started || j.updated), Number(a.endedAt || j.ended || j.updated)]; };
const peak = spans => Math.max(...spans.map(([s]) => spans.filter(([s2, e2]) => s2 <= s && s < e2).length));

await T.t('Q four queued pictures for four pieces run together', async () => {
  fx.setProvider('gemini', 'slow'); fx.providers.slowMs = 3000;
  const q = await queued(4); const page = await openProject(q.title);
  const js = await settled(q.pid, 40000, 'render'); eq(js.map(j => j.state), ['done', 'done', 'done', 'done'], js.map(j => j.error).join(' | '));
  const sp = js.map(span); ok(sp.every(([s, e]) => e - s >= 2500), 'each job held the provider for its three seconds: ' + JSON.stringify(js[0]).slice(0, 600));
  eq(peak(sp), 4, 'all four were in flight at once: ' + JSON.stringify(sp.map(([s, e]) => [s - sp[0][0], e - sp[0][0]])));
  ok(Math.max(...sp.map(x => x[1])) - Math.min(...sp.map(x => x[0])) < 9000, 'not one after another (that is twelve seconds)');
  await page.ctxB.close();
});
await T.t('Q two queued pictures for the same piece never run together, while another piece runs beside them', async () => {
  const q = await queued(2, i => i === 0 ? 2 : 1); const page = await openProject(q.title);
  const js = await settled(q.pid, 40000, 'render'); eq(js.filter(j => j.state === 'done').length, 3, js.map(j => j.state + ' ' + (j.error || '')).join(' | '));
  const same = js.filter(j => j.asset === q.assets[0]).map(span).sort((x, y) => x[0] - y[0]); eq(same.length, 2);
  ok(same[1][0] >= same[0][1], 'the second waited for the first: ' + JSON.stringify(same));
  const other = span(js.find(j => j.asset === q.assets[1])); ok(other[0] < same[0][1], 'the other piece did not wait: ' + JSON.stringify([other, same]));
  await page.ctxB.close();
});
await T.t('Q six queued pictures: never more than four in flight', async () => {
  const q = await queued(6); const page = await openProject(q.title);
  const js = await settled(q.pid, 60000, 'render'); eq(js.filter(j => j.state === 'done').length, 6, js.map(j => j.state + ' ' + (j.error || '')).join(' | '));
  eq(peak(js.map(span)), 4, JSON.stringify(js.map(span)));
  await page.ctxB.close();
});
await T.t('Q one picture the provider refuses does not stop the others, and the page says which step failed', async () => {
  const n0 = fx.calls.gemini; fx.providers.geminiFail = n => n === n0 + 2;
  const q = await queued(4); const page = await openProject(q.title);
  const js = await settled(q.pid, 40000, 'render'); fx.providers.geminiFail = null;
  eq(js.map(j => j.state).sort(), ['done', 'done', 'done', 'failed'], js.map(j => j.state + ' ' + (j.error || '')).join(' | '));
  await page.waitForSelector(R + '.st-notice-body', { timeout: 10000 });
  const note = (await page.locator(R + '.st-notice-body').allTextContents()).join(' | '); ok(/render/i.test(note), 'the notice names the step that failed: ' + note.slice(0, 300));
  eq((await jobsOf(q.pid, 'render')).filter(j => j.state === 'failed').length, 1, 'one failure, counted once');
  await page.ctxB.close(); fx.setProvider('gemini', 'ok');
});
await T.t('Q the reviews of three finished pictures run together too, each after its own picture', async () => {
  delete fx.env.STUDIO_INSPECT; fx.setProvider('gemini', 'ok'); fx.setProvider('claude', 'slow'); fx.providers.slowMs = 2500;
  try {
    const q = await queued(3); const page = await openProject(q.title);
    await settled(q.pid, 30000, 'render'); await sleep(1500); const ins = await settled(q.pid, 60000, 'inspect');
    eq(ins.length, 3, 'one review per picture: ' + ins.map(j => j.state).join(',')); eq(ins.filter(j => j.state === 'done').length, 3, ins.map(j => j.state + ' ' + (j.error || '')).join(' | '));
    eq(peak(ins.map(span)), 3, JSON.stringify(ins.map(span)));
    await page.ctxB.close();
  } finally { fx.env.STUDIO_INSPECT = '0'; fx.setProvider('claude', 'ok'); }
});

/* --------------------------------------------------- Q2. the queue under the conditions the first tests did not exercise */
const reviewsOn = async fn => { delete fx.env.STUDIO_INSPECT; fx.setProvider('gemini', 'ok'); fx.setProvider('claude', 'slow'); fx.providers.slowMs = 3000; try { await fn(); } finally { fx.env.STUDIO_INSPECT = '0'; fx.setProvider('claude', 'ok'); fx.providers.geminiMs = null; fx.providers.geminiFail = null; fx.providers.slowMs = 1500; } };
await T.t('Q two pictures that finish half a second apart are both reviewed at once, not one after the other', () => reviewsOn(async () => {
  const n0 = fx.calls.gemini; fx.providers.geminiMs = n => (n === n0 + 1 ? 3000 : 3600);
  const q = await queued(2); const page = await openProject(q.title);
  await settled(q.pid, 30000, 'render'); await sleep(1500); const ins = await settled(q.pid, 60000, 'inspect');
  eq(ins.filter(j => j.state === 'done').length, 2, ins.map(j => j.state + ' ' + (j.error || '')).join(' | '));
  eq(peak(ins.map(span)), 2, 'the later picture\'s review did not wait for the earlier one\'s: ' + JSON.stringify(ins.map(span).map(([s, e]) => [s - span(ins[0])[0], e - span(ins[0])[0]])));
  await page.ctxB.close();
}));
await T.t('Q four pictures, one refused, reviews on: the other three are reviewed, together', () => reviewsOn(async () => {
  const n0 = fx.calls.gemini; fx.providers.geminiFail = n => n === n0 + 1; fx.providers.geminiMs = n => 3000 + 300 * ((n - n0) % 4);
  const q = await queued(4); const page = await openProject(q.title);
  const rs = await settled(q.pid, 40000, 'render'); eq(rs.map(j => j.state).sort(), ['done', 'done', 'done', 'failed'], rs.map(j => j.state + ' ' + (j.error || '')).join(' | '));
  await sleep(1500); const ins = await settled(q.pid, 60000, 'inspect');
  eq(ins.length, 3, 'a review for each picture that was made, none for the one refused'); eq(ins.filter(j => j.state === 'done').length, 3, ins.map(j => j.state + ' ' + (j.error || '')).join(' | '));
  eq(peak(ins.map(span)), 3, JSON.stringify(ins.map(span).map(([s, e]) => [s - span(ins[0])[0], e - span(ins[0])[0]])));
  await page.ctxB.close();
}));
await T.t('Q leaving the project starts nothing new: the four in flight finish, the two waiting stay queued', async () => {
  fx.setProvider('gemini', 'slow'); fx.providers.slowMs = 3000;
  try {
    const q = await queued(6); const page = await openProject(q.title);
    for (let i = 0; i < 40 && (await jobsOf(q.pid, 'render')).filter(j => j.state === 'running').length < 4; i++) await sleep(150);
    await page.locator(R + '.st-head .ov-link:has-text("All projects"), ' + R + 'button:has-text("All projects")').first().click();
    await sleep(8000); const js = await jobsOf(q.pid, 'render');
    eq(js.map(j => j.state).sort(), ['done', 'done', 'done', 'done', 'queued', 'queued'], js.map(j => j.state + ' ' + (j.error || '')).join(' | '));
    await page.ctxB.close();
  } finally { fx.setProvider('gemini', 'ok'); fx.providers.slowMs = 1500; }
});
await T.t('Q a picture told to wait for another step waits for it, even though it is for a different piece', async () => {
  fx.setProvider('gemini', 'slow'); fx.providers.slowMs = 2500;
  try {
    const q = await queued(2, () => 0);
    const first = (await api('POST', '/studio/job', { project: q.pid, asset: q.assets[0], stage: 'render', input: { prompt: 'a road', size: '1K' }, idem: 'af1:' + qn })).job;
    const second = (await api('POST', '/studio/job', { project: q.pid, asset: q.assets[1], stage: 'render', input: { prompt: 'a road', size: '1K' }, after: first.id, idem: 'af2:' + qn })).job; eq(second.after, first.id);
    const page = await openProject(q.title); const js = await settled(q.pid, 40000, 'render'); eq(js.map(j => j.state), ['done', 'done'], js.map(j => j.error).join(' | '));
    const a = span(js.find(j => j.id === first.id)), b = span(js.find(j => j.id === second.id)); ok(b[0] >= a[1], 'the second began after the first ended: ' + JSON.stringify([a, b]));
    await page.ctxB.close();
  } finally { fx.setProvider('gemini', 'ok'); fx.providers.slowMs = 1500; }
});
await T.t('Q larger pictures take more of the room: four at 2K run two at a time, and one at 4K runs alone', async () => {
  fx.setProvider('gemini', 'slow'); fx.providers.slowMs = 2500;
  try {
    const q = await queued(4, null, () => '2K'); const page = await openProject(q.title);
    const js = await settled(q.pid, 40000, 'render'); eq(js.filter(j => j.state === 'done').length, 4, js.map(j => j.state + ' ' + (j.error || '')).join(' | '));
    eq(peak(js.map(span)), 2, 'two 2K pictures at a time: ' + JSON.stringify(js.map(span).map(([s, e]) => [s - span(js[0])[0], e - span(js[0])[0]]))); await page.ctxB.close();
    const q2 = await queued(3, null, i => (i === 0 ? '4K' : '1K')); const page2 = await openProject(q2.title);
    const j2 = await settled(q2.pid, 40000, 'render'); eq(j2.filter(j => j.state === 'done').length, 3, j2.map(j => j.state + ' ' + (j.error || '')).join(' | '));
    const big = span(j2.find(j => j.asset === q2.assets[0])); const small = j2.filter(j => j.asset !== q2.assets[0]).map(span);
    ok(small.every(([s, e]) => s >= big[1] || e <= big[0]), 'nothing ran beside the 4K picture: ' + JSON.stringify([big, small])); eq(peak(small), 2, 'the two small ones ran together');
    await page2.ctxB.close();
  } finally { fx.setProvider('gemini', 'ok'); fx.providers.slowMs = 1500; }
});
await T.t('Q four picture steps answered at once by the worker: each piece gets its own new version and its own review', () => reviewsOn(async () => {
  fx.providers.slowMs = 500; fx.setProvider('gemini', 'slow');
  const q = await queued(4); const stepAll = async id => { for (let k = 0; k < 40; k++) { const j = (await api('POST', '/studio/job/step', { id })).job; if (/done|failed|cancelled/.test(j.state)) return j; } throw new Error('never ended: ' + id); };
  const rs = await Promise.all((await jobsOf(q.pid, 'render')).map(j => stepAll(j.id))); eq(rs.map(j => j.state), ['done', 'done', 'done', 'done'], rs.map(j => j.error).join(' | '));
  let d = await api('GET', '/studio/get?id=' + q.pid);
  eq(d.assets.map(a => a.versions.length), [2, 2, 2, 2], 'no piece lost its new version to another');
  const keys = d.assets.map(a => { const v = a.versions.find(x => x.id === a.current); return v && v.image && v.image.key; }); ok(keys.every(Boolean) && new Set(keys).size === 4, 'each piece shows its own picture: ' + JSON.stringify(keys));
  eq(rs.map(j => j.result.key).sort(), keys.slice().sort(), 'and it is the picture its own job made');
  const ins = d.jobs.filter(j => j.stage === 'inspect'); eq(ins.map(j => j.asset).sort(), q.assets.slice().sort(), 'one review queued per piece');
  const done = await Promise.all(ins.map(j => stepAll(j.id))); eq(done.map(j => j.state), ['done', 'done', 'done', 'done'], done.map(j => j.error).join(' | '));
  d = await api('GET', '/studio/get?id=' + q.pid); eq(d.jobs.filter(j => j.state !== 'done').length, 0, 'nothing left over');
}));

/* ------------------------------------------------------------------------- N. the Creative Partner on a narrow window */
const plain = await queued(1, () => 0);   // one piece, nothing queued: its headline layer has the id "hl" and the role "headline"
const TOGGLE = R + 'button.st-insp-toggle';
async function offCanvas(o) {
  const page = await openProject(plain.title, o);
  await page.locator(R + '.st-head button:has-text("Jobs"), ' + R + 'button:has-text("Jobs")').first().click();
  await page.waitForFunction(() => !document.querySelector('#studio-root .st.has-asset'), null, { timeout: 10000 });
  return page;
}
const drawer = page => page.evaluate(() => { const el = document.querySelector('#st-inspector'); if (!el) return null; const r = el.getBoundingClientRect(); return { open: el.classList.contains('open'), inert: el.hasAttribute('inert'), hidden: el.getAttribute('aria-hidden'), left: Math.round(r.left), right: Math.round(r.right), vw: window.innerWidth, label: el.getAttribute('aria-label') }; });
await T.t('N at 1100 px, off the canvas, the Creative Partner can be opened, used and closed', async () => {
  const page = await offCanvas({ viewport: { width: 1100, height: 800 } });
  try {
    const d0 = await drawer(page); ok(d0 && d0.left >= d0.vw && d0.inert && d0.hidden === 'true', 'closed, the panel is off the screen and out of the tab order: ' + JSON.stringify(d0));
    const btn = page.locator(TOGGLE); await btn.waitFor({ state: 'visible', timeout: 5000 }); eq((await btn.textContent()).trim(), 'Creative Partner'); eq(await btn.getAttribute('aria-expanded'), 'false');
    await btn.click(); await sleep(450);
    const d1 = await drawer(page); ok(d1.open && !d1.inert && d1.hidden == null && d1.left >= 0 && d1.right <= d1.vw + 1, 'open, the panel is on the screen and usable: ' + JSON.stringify(d1));
    ok(await page.locator('#st-inspector .st-cd-body, #st-inspector .st-partner-wrap').first().isVisible(), 'the Creative Partner is what it shows');
    await page.keyboard.press('Escape'); await sleep(450);
    const d2 = await drawer(page); ok(!d2.open && d2.inert, 'Escape closes it: ' + JSON.stringify(d2));
    ok(await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('st-insp-toggle')), 'and the button has the focus again');
  } catch (e) { await page.screenshot({ path: 'tests/shots/speed-fail.png' }).catch(() => {}); throw e; }
  await page.ctxB.close();
});
await T.t('N at 1100 px with the Creative Partner switched off, the same button brings it back', async () => {
  const page = await offCanvas({ viewport: { width: 1100, height: 800 }, onPage: pg => pg.addInitScript(() => { try { const k = 'ax_studio_v1'; const cur = JSON.parse(localStorage.getItem(k) || '{}'); cur.partner = false; localStorage.setItem(k, JSON.stringify(cur)); } catch (e) {} }) });
  const btn = page.locator(TOGGLE); await btn.waitFor({ state: 'visible', timeout: 5000 }); eq((await btn.textContent()).trim(), 'Creative Partner');
  await btn.click(); await sleep(450); const d1 = await drawer(page); ok(d1 && d1.open && !d1.inert && d1.left >= 0, JSON.stringify(d1));
  await page.ctxB.close();
});
await T.t('N on the canvas at 1100 px the button keeps its name, and at 1400 px there is no drawer button off the canvas', async () => {
  const page = await openProject(plain.title, { viewport: { width: 1100, height: 800 } }); await page.waitForSelector(R + '.st.has-asset', { timeout: 15000 });
  eq((await page.locator(TOGGLE).textContent()).trim(), 'Properties and Creative Partner'); await page.ctxB.close();
  const wide = await offCanvas({ viewport: { width: 1400, height: 900 } });
  ok(!(await wide.locator(TOGGLE).isVisible().catch(() => false)), 'no drawer button on a wide window'); const d = await drawer(wide); ok(d && !d.inert && d.left < d.vw, 'the panel sits beside the work: ' + JSON.stringify(d));
  await wide.ctxB.close();
});

/* ------------------------------------------------------------------------------------------- S. layers by their names */
await T.t('S a suggestion made with a layer selected names the layer as the person sees it, never its internal id', async () => {
  const page = await openProject(plain.title); await page.waitForSelector(R + '.st-le-layer[aria-label="Layer headline"]', { timeout: 15000 }); await sleep(1200);
  try {
    await page.click(R + '.st-le-layer[aria-label="Layer headline"]');
    for (let i = 0; i < 10; i++) {
      if (!(await page.locator(R + '.st-cd-tabs:visible').count())) { const tab = page.locator(R + '.st-instab:has-text("Creative Partner")').first(); if (await tab.count()) await tab.click(); await sleep(300); }
      const ex = page.locator(R + '.st-cd-tabs:visible button:has-text("Suggestions")').first(); if (await ex.count() && (await ex.getAttribute('aria-current')) !== 'true') await ex.click();
      if (await page.locator(R + 'button:has-text("Suggest for this version"), ' + R + '.st-sugg-item').count()) break; await sleep(700);
    }
    const ask = page.locator(R + 'button:has-text("Suggest for this version")').first(); if (await ask.count() && !(await page.locator(R + '.st-sugg-item').count())) await ask.click();
    await page.waitForSelector(R + '.st-sugg-item', { timeout: 15000 });
    const scope = (await page.locator(R + '.st-sugg-item .st-sugg-facts div:has(dt:text-is("Scope")) dd').first().textContent()).trim();
    ok(/selected: headline\)/.test(scope), scope); ok(!/\bhl\b/.test(scope), 'no internal id: ' + scope);
  } catch (e) { await page.screenshot({ path: 'tests/shots/speed-fail.png' }).catch(() => {}); throw e; }
  await page.ctxB.close();
});

const res = T.done(); await fx.close();
if (pageErrors.length) { console.log('page errors: ' + pageErrors.join(' | ')); }
process.exit(res.fail || pageErrors.length ? 1 : 0);
