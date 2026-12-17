/* More designs, as a person meets them (page r61, build p86). Real Chromium against the worker module in this process; providers
 * MOCKED.
 *   DB1 the template library shows twenty layouts, every one of them drawn and measured sound with this piece's words, in each
 *       colourway; a purpose narrows it; the colourway chosen is the one that lands
 *   DB2 Full AI: the approaches are named and chosen, the cost follows the choice, and what was chosen is what is asked for
 * Run: node --experimental-sqlite tests/studio-designs-browser.mjs   (SHEET=<dir> saves a contact sheet of each colourway) */
import { makeStudio, runner, ok, eq, tool } from './studio-fixture.mjs';
import { seedStages } from './studio-s18-seed.mjs';
import { openProject, goStep } from './studio-flow.mjs';
import { pngB64, chunk } from './png.mjs';
import zlib from 'node:zlib';
import fs from 'node:fs';
const R = '#studio-root '; const sleep = ms => new Promise(r => setTimeout(r, ms));
const fx = await makeStudio({ port: +(process.env.DESIGNS_PORT || 8961), inspect: false }); const { api } = fx; const db = fx.env.MIND_DB.db;
const T = runner('studio-designs-browser (templates, colourways and approaches)');
// a solid white mark: the hard case, since half the colourways are light
const whiteMark = () => { const W = 240, H = 90, rows = Buffer.alloc((1 + W * 4) * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const on = (x > 8 && x < 72 && y > 12 && y < 78 && (x < 22 || x > 58 || y < 26 || y > 64)) || (x > 88 && x < 230 && [[22, 34], [42, 50], [60, 68]].some(r => y > r[0] && y < r[1])); rows.fill(on ? 0xff : 0, y * (1 + W * 4) + 1 + x * 4, y * (1 + W * 4) + 5 + x * 4); } const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 6; return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]).toString('base64'); };
await api('POST', '/brand/kit', { ns: 'mca', logoB64: whiteMark(), logoMime: 'image/png' });
const P = await seedStages(fx, { prefix: 'DS', only: ['design'] });
if (process.env.PHOTO) { for (const r of db.prepare("SELECT image FROM studio_versions WHERE project=? AND image!=''").all(P.design)) { const k = (JSON.parse(r.image || 'null') || {}).key; if (k) await fx.env.MIND_DOCS.put(k, fs.readFileSync(process.env.PHOTO), { httpMetadata: { contentType: 'image/jpeg' } }); } }
const panel = R + 'section[aria-label="Templates"] ';

await T.t('DB1 twenty layouts, each drawn and measured sound in every colourway; narrowed by purpose; the chosen colourway lands', async () => {
  const page = await fx.open({ viewport: { width: 1440, height: 900 } }); page.on('dialog', d => d.accept());
  await openProject(page, 'DS at design'); await sleep(500); await goStep(page, 'Create'); await page.waitForSelector(R + '.st-le-layer[aria-label="Layer headline"]', { timeout: 20000 }); await tool(page, 'Design');
  await page.click(panel + '.st-vars-head button.ov-link'); const bad = [];
  for (const s of ['brand', 'light', 'accent', 'dark']) {
    await page.waitForSelector(panel + '[data-scheme="' + s + '"]', { timeout: 20000 }); await page.click(panel + '[data-scheme="' + s + '"]'); await sleep(900);
    await page.waitForFunction(() => { const c = Array.from(document.querySelectorAll('#studio-root .st-templates [data-template]')); return c.length === 20 && c.every(x => !/measuring/.test(x.textContent)); }, null, { timeout: 40000 }); await sleep(600);
    bad.push(...await page.$$eval(panel + '[data-template]', (els, sc) => els.filter(e => /to fix/.test(e.textContent)).map(e => sc + ' ' + e.dataset.template + ': ' + ((e.querySelector('[title*="_"],.st-var-state [title]') || {}).title || '')), s));
    if (process.env.SHEET) { await page.setViewportSize({ width: 1700, height: 1200 }); await page.evaluate(() => { const g = document.querySelector('#studio-root .st-templates'); g.id = 'sheet'; let o = document.getElementById('sheetbox'); if (o) o.remove(); o = document.createElement('div'); o.id = 'sheetbox'; o.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#1b1f22;overflow:hidden;display:grid;grid-template-columns:repeat(7,1fr);gap:10px;padding:10px;align-content:start'; g.querySelectorAll('[data-template]').forEach(t => { const c = t.querySelector('canvas'); const b = document.createElement('div'); const i = document.createElement('img'); i.src = c.toDataURL(); i.style.cssText = 'width:100%;display:block'; b.append(i, Object.assign(document.createElement('div'), { textContent: t.dataset.template, style: 'color:#ccc;font:12px sans-serif' })); o.append(b); }); document.body.append(o); }); await sleep(300); await page.screenshot({ path: process.env.SHEET + '/sheet-' + s + '.png' }); await page.evaluate(() => document.getElementById('sheetbox').remove()); await page.setViewportSize({ width: 1440, height: 900 }); }
  }
  if (process.env.SHEET) { await page.locator(panel + '.st-tpl-bar').scrollIntoViewIfNeeded(); await page.screenshot({ path: process.env.SHEET + '/panel.png' }); }
  eq(bad, [], 'layouts that do not measure sound');
  await page.locator(panel + '.st-tpl-chip:has-text("Facts and figures")').click(); await sleep(300); eq(await page.locator(panel + '[data-template]').count(), 4, 'four for facts and figures');
  await page.click(panel + '[data-scheme="light"]'); await sleep(900); await page.click(panel + '[data-template="fact_file"] button:has-text("Use this template")');
  let v = null; for (let i = 0; i < 40 && !(v && /fact/i.test(v.note)); i++) { await sleep(250); v = db.prepare("SELECT note FROM studio_versions WHERE project=? ORDER BY created DESC, rowid DESC LIMIT 1").get(P.design); } ok(/template: Fact file, light ground \(no render\)/.test(v.note), v.note);
  ok(!page.errors.length, page.errors.join(' | ')); await page.ctxB.close();
});

await T.t('DB2 Full AI: approaches are named and chosen; the cost follows the choice', async () => {
  const g = await api('GET', '/studio/get?id=' + P.design); let k = 0, t0 = Date.now();
  for (const a of g.assets) { const base = db.prepare('SELECT * FROM studio_versions WHERE id=?').get(a.current); const key = 'studio/' + P.design + '/' + a.id + '/fin.png'; await fx.env.MIND_DOCS.put(key, Buffer.from(pngB64(64, 64, { fill: 0xbb }), 'base64'), { httpMetadata: { contentType: 'image/png' } });
    db.prepare('INSERT INTO studio_versions(id,asset,project,parent,kind,note,copy,layout,image,mode,checks,context,restored_from,who,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run('vf' + k, a.id, P.design, base.id, 'render', 'painted', base.copy, JSON.stringify({ v: 5, format: a.format, stage: a.format === '4:5' ? { w: 1080, h: 1350 } : { w: 1080, h: 1080 }, approach: 'artwork', finished: true, layers: [], baked: ['headline', 'logo'], regions: [{ id: 'bg', role: 'background', x: 0, y: 0, w: 100, h: 100, prompt: 'A road' }] }), JSON.stringify({ key, url: '/studio/file?key=' + encodeURIComponent(key), size: '2K' }), 'finished', '[]', '{}', '', 'studio', ++t0); db.prepare('UPDATE studio_assets SET current=?, revision=revision+1 WHERE id=?').run('vf' + k, a.id); k++; }
  db.prepare('UPDATE studio_projects SET revision=revision+1, updated=? WHERE id=?').run(++t0, P.design);
  const page = await fx.open({ viewport: { width: 1440, height: 900 } }); page.on('dialog', d => d.accept()); await openProject(page, 'DS at design'); await goStep(page, 'Create');
  const open = page.locator(R + '.st-finished button:has-text("Choose the approaches")').first(); await open.waitFor({ timeout: 20000 }); await open.click(); await page.waitForSelector(R + '.st-way', { timeout: 8000 }); ok(await page.locator(R + '.st-way').count() >= 12);
  await page.click(R + '.st-way[data-way="torn_paper"]'); await page.click(R + '.st-way[data-way="everyday"]'); if (process.env.SHEET) { await page.locator(R + '.st-ways').scrollIntoViewIfNeeded(); await page.screenshot({ path: process.env.SHEET + '/ways.png' }); }
  const go = page.locator(R + '.st-finished [data-variations]'); ok(/Generate 2 variations \(2 renders\)/.test(await go.textContent()), await go.textContent()); await go.click(); await sleep(1500);
  const s = fx.seen.filter(x => x.path === '/studio/finished/regenerate').pop(); ok(s, 'asked for'); const jobs = db.prepare("SELECT input FROM studio_jobs WHERE project=? AND stage='render' ORDER BY created DESC, rowid DESC LIMIT 2").all(P.design).map(r => JSON.parse(r.input).variation.approach).sort(); eq(jobs, ['everyday', 'torn_paper']);
  ok(!page.errors.length, page.errors.join(' | ')); await page.ctxB.close();
});
const res = T.done(); await fx.close(); process.exit(res && res.fail ? 1 : 0);
