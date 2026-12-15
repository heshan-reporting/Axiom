/* The Creative Partner offers a picture's correction only on that picture (page r60, build p85). Real Chromium against the
 * worker module in this process; providers MOCKED.
 *
 * The 15 December 2026 report: the review had read variation 1 of a Full AI piece and offered "Remove the CAT badge on the
 * haul truck". With variation 3 chosen (another painting, no truck), the card still offered that correction under "Apply the
 * correction to the current version anyway", and pressing it spent a render on it.
 *
 *   OB1 a review that read another picture says so, names the one press that gets a review of this picture, and offers no
 *       correction to apply
 *   OB2 the painted piece is drawn whole on the canvas (the same rule the renderer test proves, seen in the page)
 * Run: node --experimental-sqlite tests/studio-otherpicture-browser.mjs */
import { makeStudio, runner, eq, ok } from './studio-fixture.mjs';
import { seedStages } from './studio-s18-seed.mjs';
import { pngB64 } from './png.mjs';
const fx = await makeStudio({ port: +(process.env.OTHERPIC_PORT || 8941), inspect: true });
const { api } = fx; const R = '#studio-root ';
const T = runner('studio-otherpicture-browser (a picture\'s correction is offered only on that picture)');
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

const page = await fx.open({ viewport: { width: 1440, height: 900 }, quiet: true }); page.on('dialog', d => d.accept());
await page.evaluate(() => { try { localStorage.removeItem('ax_studio_v1'); } catch (e) {} });
const row = R + '.st-lib tbody tr:has-text("S18 at design"), ' + R + '.st-libcard:has-text("S18 at design")';
await page.waitForSelector(row, { timeout: 15000 }); await page.locator(row).first().locator('button.st-lib-open, .ov-link, button:has-text("Open")').first().click();
await page.waitForSelector(R + '.st-step', { timeout: 15000 }); await page.click(R + '.st-step:has(.st-step-l:text-is("Create"))');
const pick = page.locator(R + '.st-assetpick').first(); if (await pick.count()) await pick.click();
await page.waitForSelector(R + '.st-stage canvas, ' + R + '.st-artboard canvas', { timeout: 15000 }); await sleep(800);

await T.t('OB1 a review that read another picture says so and offers no correction to apply; a review of this picture is one press', async () => {
  await page.locator(R + '.st-insp-mode:has-text("Creative Partner"), ' + R + '#st-tabbtn-director').first().click();
  const tab = page.locator(R + '.st-cd-tab:has-text("Review")'); if (await tab.count()) await tab.first().click();
  await page.waitForSelector(R + '.st-cd-review', { timeout: 10000 }); await sleep(300);
  const card = await page.textContent(R + '.st-cd-review');
  ok(/read another picture/i.test(card), 'the card says the review read another picture: ' + card.slice(0, 260));
  eq(await page.$(R + '.st-cd-review button:has-text("anyway")'), null, 'the other picture\'s correction is not offered "anyway"');
  eq(await page.$(R + '.st-cd-review button:has-text("Apply the correction")'), null, 'nor under any other wording');
  eq(await page.$(R + '.st-cd-review textarea'), null, 'and its wording is not put up to be edited and sent');
  ok(/Review v\d+ \(1 model call\)/.test(await page.textContent(R + '.st-cd-review .st-adreview-head')), 'a review of this picture is one press, its cost stated');
  ok(!/CAT badge on the haul truck/.test(await page.textContent(R + '.st-cd-review .st-cd-status')), 'the status line does not send the person to fix a fault this picture does not have');
  eq(fx.seen.filter(s => s.path === '/studio/inspection/apply').length, 0, 'nothing was sent');
});

await T.t('OB2 the painted piece is drawn whole on the canvas: no band of the palette ground under it', async () => {
  const px = await page.evaluate(() => { const c = document.querySelector('#studio-root .st-stage canvas, #studio-root .st-artboard canvas'); const x = c.getContext('2d'); const at = (fx, fy) => Array.from(x.getImageData(Math.round(c.width * fx), Math.round(c.height * fy), 1, 1).data).slice(0, 3); return { top: at(0.5, 0.03), foot: at(0.5, 0.95) }; });
  const teal = p => Math.abs(p[0] - 0x0e) < 14 && Math.abs(p[1] - 0x6a) < 14 && Math.abs(p[2] - 0x6e) < 14;
  ok(!teal(px.foot), 'the bottom of the tile is the painting, not the ground: ' + JSON.stringify(px.foot));
  eq(px.foot, px.top, 'the one flat painting covers the tile from top to bottom');
  ok(!page.errors.length, page.errors.join(' | '));
});

await page.ctxB.close();
const res = T.done(); await fx.close(); process.exit(res && res.fail ? 1 : 0);
