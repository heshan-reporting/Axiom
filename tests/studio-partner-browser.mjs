/* The Creative Partner on a painted (Full AI) piece, as a person meets it (page r61, build p86). Real Chromium against the worker
 * module in this process; providers MOCKED.
 *
 *   PB1 a proposed painting shows the picture it is about, the words it would change (old beside new) and its cost, and one press
 *       paints it; the decision is said in plain words
 *   PB2 a proposal made for a picture the piece no longer holds is not offered
 *   PB3 an offered headline on a painted piece asks before it paints, and is never filed over the old picture
 *   PB4 the review button asks for a review as a person (a third one is read, not refused)
 *   PB5 an empty conversation offers directions that suit a painted piece, put in the composer and never sent
 * Run: node --experimental-sqlite tests/studio-partner-browser.mjs */
import { makeStudio, runner, eq, ok } from './studio-fixture.mjs';
import { seedStages } from './studio-s18-seed.mjs';
import { pngB64 } from './png.mjs';
const fx = await makeStudio({ port: +(process.env.PARTNER_PORT || 8957), inspect: true });
const { api } = fx; const R = '#studio-root ';
const T = runner('studio-partner-browser (the Creative Partner on a painted piece)');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const P = await seedStages(fx, { only: ['design'] });
const db = fx.env.MIND_DB.db;
// every piece of the project becomes a Full AI piece with two paintings: the review read the first, the second is current
const g0 = await api('GET', '/studio/get?id=' + P.design);
const PLAN = { v: 5, format: '1:1', stage: { w: 1080, h: 1080 }, approach: 'artwork', finished: true, layers: [], baked: ['headline', 'support', 'logo'], image: { x: 0, y: 0, w: 100, h: 84 }, palette: { primary: '#0E6A6E' }, regions: [{ id: 'bg', role: 'background', x: 0, y: 0, w: 100, h: 84, prompt: 'A worker at dawn' }] };
// the seed leaves its own reviews queued; they are run to the end first, so the review filed below is the latest one
for (const j of db.prepare("SELECT id FROM studio_jobs WHERE project=? AND state IN ('queued','running')").all(P.design)) { for (let i = 0; i < 8; i++) { const r = await api('POST', '/studio/job/step', { id: j.id }); if (!r.job || /done|failed|cancelled/.test(r.job.state)) break; } }
let t0 = Date.now(), k = 0;
for (const a of g0.assets) {
  const base = db.prepare('SELECT * FROM studio_versions WHERE id=?').get(a.current); const stage = a.format === '4:5' ? { w: 1080, h: 1350 } : { w: 1080, h: 1080 };
  for (const [id, name, fill] of [['vone' + k, 'one', 0xcc], ['vthree' + k, 'three', 0xee]]) {
    const key = 'studio/' + P.design + '/' + a.id + '/' + name + '.png'; await fx.env.MIND_DOCS.put(key, Buffer.from(pngB64(64, a.format === '4:5' ? 80 : 64, { fill }), 'base64'), { httpMetadata: { contentType: 'image/png' } });
    db.prepare('INSERT INTO studio_versions(id,asset,project,parent,kind,note,copy,layout,image,mode,checks,context,restored_from,who,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id, a.id, P.design, base.id, 'render', 'variation, finished creative', base.copy, JSON.stringify(Object.assign({}, PLAN, { format: a.format, stage })), JSON.stringify({ key, url: '/studio/file?key=' + encodeURIComponent(key), model: 'gemini-3-pro-image', size: '2K' }), 'finished', '[]', '{}', '', 'studio', ++t0);
  }
  db.prepare('INSERT INTO studio_events(project,kind,data,who,created) VALUES(?,?,?,?,?)').run(P.design, 'inspection', JSON.stringify({ eid: 'evtruck' + k, asset: a.id, version: 'vone' + k, round: 1, of: 2, verdict: 'fix', composed: true, finished: true, scores: { fidelity: 5, hierarchy: 5, readability: 4, relevance: 5, identity: 5 }, reasons: {}, issues: [{ text: 'Invented CAT badge painted on the haul truck', severity: 'material', element: 'image', layers: [] }], words: { present: [], wrong: ['CAT'], missing: [] }, fix: { kind: 'edit', instruction: 'Remove the CAT badge on the haul truck', keeps: 'Everything else', element: 'image', layers: [] }, text: 'Inspection: fix' }), 'studio', ++t0);
  db.prepare('UPDATE studio_assets SET current=?, revision=revision+1, updated=? WHERE id=?').run('vthree' + k, ++t0, a.id); k++;
}
db.prepare('UPDATE studio_projects SET revision=revision+1, updated=? WHERE id=?').run(++t0, P.design);

const page = await fx.open({ viewport: { width: 1440, height: 900 }, quiet: true }); const asked = []; let answer = true; page.on('dialog', d => { asked.push(d.message()); return answer ? d.accept() : d.dismiss(); });
await page.evaluate(() => { try { localStorage.removeItem('ax_studio_v1'); } catch (e) {} });
const row = R + '.st-lib tbody tr:has-text("S18 at design"), ' + R + '.st-libcard:has-text("S18 at design")';
await page.waitForSelector(row, { timeout: 15000 }); await page.locator(row).first().locator('button.st-lib-open, .ov-link, button:has-text("Open")').first().click();
await page.waitForSelector(R + '.st-step', { timeout: 15000 }); await page.click(R + '.st-step:has(.st-step-l:text-is("Create"))');
const pick = page.locator(R + '.st-assetpick').first(); if (await pick.count()) await pick.click();
await page.waitForSelector(R + '.st-stage canvas, ' + R + '.st-artboard canvas', { timeout: 15000 }); await sleep(800);

const A0 = g0.assets[0]; const openConv = async () => { await page.locator(R + '.st-insp-mode:has-text("Creative Partner"), ' + R + '#st-tabbtn-director').first().click(); await page.waitForSelector(R + '.st-partner', { timeout: 10000 }); const t = page.locator(R + '.st-cd-tab:has-text("Conversation")'); if (await t.count()) await t.first().click(); await sleep(250); };
const asset = async () => (await api('GET', '/studio/get?id=' + P.design)).assets.find(a => a.id === cur); const reopen = async () => { await page.reload(); await page.waitForSelector(R + '.st-step, ' + R + '.st-lib', { timeout: 20000 }); if (!(await page.$(R + '.st-step'))) { await page.waitForSelector(row, { timeout: 15000 }); await page.locator(row).first().locator('button.st-lib-open, .ov-link, button:has-text("Open")').first().click(); await page.waitForSelector(R + '.st-step', { timeout: 15000 }); } await page.click(R + '.st-step:has(.st-step-l:text-is("Create"))'); const pk = page.locator(R + '.st-assetpick').first(); if (await pk.count()) await pk.click(); await sleep(900); await openConv(); };
await openConv(); const title = (await page.textContent(R + '.st-cd-sel').catch(() => '')) && (await page.evaluate(() => { const s = document.querySelector('#studio-root .st-cd-scope'); return s ? s.textContent : ''; }));
const cur = (g0.assets.find(a => title.indexOf(a.title) >= 0) || A0).id; const curV = () => db.prepare('SELECT current FROM studio_assets WHERE id=?').get(cur).current; const keyOf = v => JSON.parse(db.prepare('SELECT image FROM studio_versions WHERE id=?').get(v).image).key; const copyOf = v => JSON.parse(db.prepare('SELECT copy FROM studio_versions WHERE id=?').get(v).copy);
const ev = (kind, d) => { db.prepare('INSERT INTO studio_events(project,kind,data,who,created) VALUES(?,?,?,?,?)').run(P.design, kind, JSON.stringify(d), 'studio', ++t0); db.prepare('UPDATE studio_projects SET revision=revision+1, updated=? WHERE id=?').run(++t0, P.design); };
const queued = () => db.prepare("SELECT COUNT(*) n FROM studio_jobs WHERE asset=? AND stage='render'").get(cur).n;

await T.t('PB5 an empty conversation offers directions that suit a painted piece, put in the composer and never sent', async () => {
  const n0 = fx.seen.filter(s => s.path === '/studio/job').length; const chips = page.locator(R + '.st-starter'); ok(await chips.count() >= 3, 'directions to start from: ' + await chips.count());
  const t = (await chips.first().textContent()).trim(); await chips.first().click(); eq(await page.inputValue(R + '.st-composer textarea'), t); eq(fx.seen.filter(s => s.path === '/studio/job').length, n0, 'nothing is sent');
  ok(/painted/i.test(await page.textContent(R + '.st-cd-hint')), 'the composer says a change to the picture is painted again, after you confirm'); await page.fill(R + '.st-composer textarea', '');
});

await T.t('PB1 a proposed painting shows its picture, old words beside new, and its cost; one press paints it', async () => {
  const v = curV(); ev('proposal', { eid: 'evp1', instruction: 'Make it about schools', target: 'asset', text: 'It is one painted picture, so new words on it mean painting it again.', assets: [cur], steps: ['Paint the piece again with the new headline'], render: true, words: ['headline'], painted: [{ asset: cur, version: v, picture: keyOf(v), copy: { headline: 'Royalties build schools' } }] });
  await reopen(); const card = page.locator(R + '.st-proposal[data-eid="evp1"]'); await card.waitFor({ timeout: 8000 }); const txt = await card.textContent();
  ok(/Royalties build schools/.test(txt) && txt.indexOf(copyOf(v).headline) >= 0, 'the old headline and the new one: ' + txt); ok(!/undefined/.test(txt), txt); ok(await card.locator('.st-prop-pic').count() === 1, 'with the picture it would replace');
  const b = card.locator('button:has-text("Paint it")'); ok(/1 render/.test(await b.textContent()), 'the cost is on the button'); const n0 = queued(); await b.click(); await page.waitForFunction(() => /painting queued|painted|confirmed/i.test((document.querySelector('#studio-root .st-proposal[data-eid="evp1"]') || {}).textContent || ''), null, { timeout: 20000 });
  eq(queued(), n0 + 1); const inp = JSON.parse(db.prepare("SELECT input FROM studio_jobs WHERE asset=? AND stage='render' ORDER BY created DESC, rowid DESC LIMIT 1").get(cur).input); ok(inp.finished && inp.copy.headline === 'Royalties build schools', 'the whole piece, with the new words');
  for (let i = 0; i < 60 && copyOf(curV()).headline !== 'Royalties build schools'; i++) await sleep(250); eq(copyOf(curV()).headline, 'Royalties build schools');
});

await T.t('PB2 a proposal made for a picture the piece no longer holds is not offered', async () => {
  ev('proposal', { eid: 'evp2', instruction: 'Warmer', target: 'asset', text: 'Warmer light.', assets: [cur], steps: ['Warmer light'], render: true, painted: [{ asset: cur, version: 'vold', picture: 'studio/old.png', instruction: 'Warmer' }] });
  await reopen(); const card = page.locator(R + '.st-proposal[data-eid="evp2"]'); await card.waitFor({ timeout: 8000 }); eq(await card.locator('button:has-text("Paint it")').count(), 0); ok(/another picture/i.test(await card.textContent()), 'and the reason is said');
});

await T.t('PB3 an offered headline on a painted piece asks before it paints, and is never filed over the old picture', async () => {
  ev('alternatives', { eid: 'evalt', instruction: 'options', target: 'asset', asset: cur, field: 'headline', options: ['Paid in full', 'Royalties at work'], checks: [[], []], text: 'Two.', paints: true }); await reopen();
  const alts = page.locator(R + '.st-alts').last(); ok(/painted again/i.test(await alts.textContent()) && !/as a text change/i.test(await alts.textContent()), await alts.textContent()); const v0 = curV(), n0 = queued();
  answer = false; asked.length = 0; await alts.locator('.st-alt').first().click(); await sleep(900); ok(asked.some(m => /Paint .* again/.test(m) && /1 render/.test(m) && /Paid in full/.test(m)), 'the question says what and what it costs: ' + asked.join(' | ')); eq(curV(), v0); eq(queued(), n0, 'a no changes nothing');
  answer = true; await alts.locator('.st-alt').first().click(); for (let i = 0; i < 80 && copyOf(curV()).headline !== 'Paid in full'; i++) await sleep(250); eq(copyOf(curV()).headline, 'Paid in full'); ok(keyOf(curV()) !== keyOf(v0), 'in a new picture'); eq(queued(), n0 + 1);
});

await T.t('PB4 the review button asks for a review as a person', async () => {
  for (let i = 0; i < 40 && db.prepare("SELECT COUNT(*) n FROM studio_jobs WHERE project=? AND state IN ('queued','running')").get(P.design).n; i++) await sleep(500);
  await page.locator(R + '.st-cd-tab:has-text("Review")').first().click(); const b = page.locator(R + '.st-adreview-head button'); await b.waitFor(); for (let i = 0; i < 40 && await b.isDisabled(); i++) await sleep(250); const n0 = fx.seen.length; await b.click(); await sleep(1500);
  const j = db.prepare("SELECT input FROM studio_jobs WHERE asset=? AND stage='inspect' ORDER BY created DESC, rowid DESC LIMIT 1").get(cur); ok(j && JSON.parse(j.input).asked === true, 'the job says a person asked: ' + (j || {}).input);
});

if (process.env.SHOT) { await page.locator(R + '.st-cd-tab:has-text("Conversation")').first().click(); await sleep(400); await page.screenshot({ path: process.env.SHOT }); }
await fx.close();
const done = T.done(); process.exit(done.fail ? 1 : 0);
