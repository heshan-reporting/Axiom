/* From a story to drafts, as a person does it (page r61, build p86). Heshan, 15 December 2026: "make it available to click on a
 * specific news related to MCA, click on it and go directly to creative studio to make the caption, text and artworks".
 *   ST1 the Newsroom on MCA shows every segment as a chip that narrows the list; "Make a creative" is on each story, and opens the Studio with it
 *   ST2 the Studio's library has the client's news, by segment and by search; a card opens the same sheet
 *   ST3 one press on the sheet runs to the drafts: the run is shown step by step and the first piece opens by itself, captions written, nothing approved
 *   ST4 where a person must decide, it stops there, says why and shows the step
 *   ST5 step by step: the same story as an ordinary Express project, stopped at the plan as always
 *   ST6 a story whose page cannot be read asks before anything is spent, and can wait at the Brief
 *   ST7 a read-only key sees the news and cannot start anything; keyboard and phone width
 * SHOTS=<dir> saves pictures. Run: node --experimental-sqlite tests/studio-story-browser.mjs */
import { makeStudio, runner, eq, ok } from './studio-fixture.mjs';
import { answerFor } from './studio-answers.mjs';
const T = runner('studio-story-browser (a story becomes drafts)'); const t = T.t; const R = '#studio-root '; const NOW = Date.now(), H = 3600e3;
const S = await makeStudio({ port: Number(process.env.STORY_PORT || 8962), inspect: false }); const db = S.env.MIND_DB;
const mode = { none: false };
S.answerWith(/^/, (sys, user) => { const a = answerFor(sys, user); if (mode.none && a && Array.isArray(a.strategies)) { a.strategies = [{ kind: 'none', objective: 'O1', message: 'Stay out of it', risk: 'Feeds the story', urgency: 'low', recommended: true }].concat(a.strategies.map(s => Object.assign({}, s, { recommended: false }))); if (a.recommendation) a.recommendation.strategy = 'S1'; } return a; });
const ART = 'Glenmoor copper mine approval refused over lead dust risks. The planning commission refused the mine on Monday.\n\n' + Array.from({ length: 8 }, (_, i) => 'Paragraph ' + (i + 1) + ': the commission said the mining company had not shown how dust would be controlled near the town, and the council said regional jobs would be lost as a result of the decision.').join('\n\n');
const row = (t2, src, h, body) => db.prepare("INSERT INTO arc_items(kind,src,title,body,url,meta,ts,seen) VALUES('news',?,?,?,?,?,?,?)").bind(src, t2, body || '', 'https://' + src + '.test/' + t2.length, JSON.stringify({ outlet: src.toUpperCase() }), NOW - h * H, NOW - h * H).run();
try { await db.prepare('SELECT 1 FROM arc_items LIMIT 1').first(); } catch (e) { await db.prepare('CREATE TABLE IF NOT EXISTS arc_items(id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, src TEXT, title TEXT, body TEXT, url TEXT, author TEXT, tone REAL, meta TEXT, ts INTEGER, seen INTEGER)').run(); }
await row('Glenmoor copper mine approval refused over lead dust risks', 'abc', 1, ART);
await row('Bauxite exports climb as alumina refinery restarts', 'afr', 2, 'The Gladstone refinery is back.');
await row('Uranium ban review splits parliament', 'smh', 3, 'The committee reports next week.');
for (let i = 0; i < 9; i++) await row('Iron ore exports from Pilbara port number ' + (i + 1) + ' steady this week', 'west' + i, 4 + i, 'Shipments held.');
const shot = async (page, n) => { if (process.env.SHOTS) { await page.waitForTimeout(2600); await page.screenshot({ path: process.env.SHOTS + '/' + n + '.png' }); } };
const toSheet = async (page, title) => { await page.locator(R + '.st-newscard', { hasText: title }).click(); await page.waitForSelector(R + '.st-story'); };
const projects = async () => (await S.api('GET', '/studio/list?ns=mca')).projects;
const full = async id => S.api('GET', '/studio/get?id=' + id);

await t('ST1 Newsroom: every segment as a chip, and "Make a creative" opens the Studio on that story', async () => {
  const page = await S.open({ go: false }); await page.evaluate(() => { AXUI.setScope({ ns: 'mca' }); go('news'); }); await page.waitForSelector('#news-segs .chip:has-text("Uranium")', { timeout: 15000 });
  const all = await page.$$eval('#news-list .wi-t', e => e.map(x => x.textContent)); ok(all.some(x => /Bauxite/.test(x)) && all.some(x => /Uranium/.test(x)), JSON.stringify(all));
  await shot(page, 'newsroom'); await page.click('#news-segs .chip:has-text("Uranium")'); const u = await page.$$eval('#news-list .wi-t', e => e.map(x => x.textContent)); eq(u, ['Uranium ban review splits parliament']); ok(/Uranium/i.test(await page.textContent('#news-count')));
  await page.click('#news-segs .chip:has-text("Every segment")'); const btn = page.locator('#news-list .wi', { hasText: 'Glenmoor' }).locator('.wi-make'); await btn.click();
  await page.waitForSelector(R + '.st-story'); const txt = await page.textContent(R + '.st-story'); ok(/Glenmoor copper mine approval refused/.test(txt), txt.slice(0, 200)); ok(page.url().indexOf('127.0.0.1') >= 0, 'did not follow the link'); eq((await projects()).length, 0, 'nothing is made until asked'); eq(page.errors, []); await page.ctxB.close();
});
await t('ST2 the library shows the client\'s news: segments, search, and the same sheet', async () => {
  const page = await S.open(); await page.waitForSelector(R + '.st-newscard'); const n0 = await page.$$eval(R + '.st-newscard', e => e.length); ok(n0 >= 3 && n0 <= 4, 'a short list first: ' + n0);
  await shot(page, 'library'); await page.click(R + '.st-news button:has-text("See all")'); ok(await page.$$eval(R + '.st-newscard', e => e.length) >= 12);
  await page.selectOption(R + '.st-news select', 'aluminium'); eq(await page.$$eval(R + '.st-newscard', e => e.length), 1); await page.selectOption(R + '.st-news select', ''); await page.fill(R + '.st-news input[type=search]', 'uranium'); eq(await page.$$eval(R + '.st-newscard', e => e.length), 1);
  await page.fill(R + '.st-news input[type=search]', ''); await toSheet(page, 'Glenmoor'); await page.click(R + '.st-story button:has-text("Back")'); await page.waitForSelector(R + '.st-news'); eq(page.errors, []); await page.ctxB.close();
});
let made = '';
await t('ST3 one press: the run is shown, the drafts open by themselves with captions, and nothing is approved', async () => {
  const page = await S.open(); const asked = []; page.on('dialog', d => asked.push(d.message())); await page.waitForSelector(R + '.st-newscard'); await toSheet(page, 'Glenmoor'); await page.waitForFunction(() => document.querySelectorAll('#studio-root .st-story .st-camp').length > 0);
  await page.click(R + '.st-story .st-camp:has-text("Hands Off Our Fuel")'); for (const c of ['Facebook', 'Instagram', 'LinkedIn', 'X']) { const b = page.locator(R + '.st-story .st-segbtn', { hasText: new RegExp('^' + c) }); if (!(await b.count())) continue; const on = (await b.first().getAttribute('aria-pressed')) === 'true'; if (on !== (c === 'Facebook' || c === 'Instagram')) await b.first().click(); }
  await page.fill(R + '.st-story textarea', 'the regional jobs angle'); const cost = async () => page.textContent(R + '.st-story .st-story-cost'); await page.click(R + '.st-story [data-art="none"]'); ok(/3 model calls/.test(await cost()) && !/image/.test(await cost()), await cost()); await page.click(R + '.st-story [data-art="editable"]'); ok(/2 images/.test(await cost()), await cost()); await shot(page, 'sheet');
  S.setProvider('claude', 'slow'); S.providers.slowMs = 3500; await page.click(R + '.st-story .st-story-go'); await page.waitForSelector(R + '.st-drafts', { timeout: 20000 }); ok(/Reading the story/.test(await page.textContent(R + '.st-drafts'))); await shot(page, 'running'); await page.waitForSelector(R + '.st-refine', { timeout: 60000 }); await page.waitForTimeout(1500); await shot(page, 'drafts');
  made = (await projects())[0].id; let g = await full(made); for (let i = 0; i < 40 && g.jobs.some(j => j.state === 'queued' || j.state === 'running'); i++) { await page.waitForTimeout(500); g = await full(made); }
  S.setProvider('claude', 'ok'); ok(!/could not be read as an article/.test(await page.textContent('#studio-root')), 'no failure is shown for a page it read another way'); eq(g.assets.length, 2); ok(g.assets.every(a => { const v = a.versions[a.versions.length - 1]; return v.copy.caption && v.copy.headline && v.image && v.image.key; }), 'caption, words and picture on each'); eq(g.assets.filter(a => a.approvals && (a.approvals.copy || a.approvals.design)).length, 0);
  ok(g.sources.some(s => /Paragraph 3/.test(s.text || '')), 'the article itself was read'); ok(g.sources.some(s => /regional jobs angle/.test(s.text || '')), 'with the angle asked for'); eq(g.brief.projectType, 'news_response'); eq(g.brief.auto.state, 'done'); eq(asked, []); eq(page.errors, []); await page.ctxB.close();
});
await t('ST4 it stops where a person must decide, says why, and shows that step', async () => {
  mode.none = true;
  const page = await S.open(); page.on('dialog', d => d.accept()); await page.waitForSelector(R + '.st-newscard'); await page.click(R + '.st-news button:has-text("See all")'); await toSheet(page, 'Uranium'); await page.click(R + '.st-story .st-camp:has-text("Hands Off Our Fuel")'); await page.click(R + '.st-story .st-story-go');
  await page.waitForSelector(R + '.st-autostop', { timeout: 30000 }); const why = await page.textContent(R + '.st-autostop'); ok(/not responding/i.test(why) && !/POST|\/studio/.test(why), why); ok(!(await page.$(R + '.st-drafts')), 'the run card gives way'); ok(await page.$(R + '.st-under, ' + R + '.st-plan, ' + R + '.st-xplan'), 'the plan is on screen'); await shot(page, 'stopped'); eq(page.errors, []); await page.ctxB.close(); mode.none = false;
});
await t('ST5 step by step: an ordinary Express project that waits at the plan', async () => {
  const page = await S.open(); page.on('dialog', d => d.accept()); await page.waitForSelector(R + '.st-newscard'); await toSheet(page, 'Bauxite'); await page.click(R + '.st-story .st-camp:has-text("Hands Off Our Fuel")'); await page.click(R + '.st-story button:has-text("Step by step")'); await page.waitForSelector(R + '.st-under', { timeout: 30000 });
  const p = (await projects()).find(x => /Bauxite/.test(x.title)); const g = await full(p.id); eq(g.brief.build, 'express'); eq(g.brief.auto, undefined); eq(g.jobs.map(j => j.stage), ['analyse']); ok(!(await page.$(R + '.st-drafts'))); eq(page.errors, []); await page.ctxB.close();
});
await t('ST6 a story whose page cannot be read asks before anything is spent, and can wait at the Brief', async () => {
  const page = await S.open({ go: false }); const asked = []; page.on('dialog', d => { asked.push(d.message()); d.dismiss(); }); await page.evaluate(() => { AXUI.setScope({ ns: 'mca' }); AXUI.goto('studio', { ns: 'mca', story: { title: 'Gold mine rescue team wins national award', url: 'https://walled.test/story', outlet: 'The Courier', at: Date.now(), desc: '' } }); }); await page.waitForSelector(R + '.st-story');
  await page.click(R + '.st-story .st-camp:has-text("Hands Off Our Fuel")'); await page.click(R + '.st-story .st-story-go'); for (let i = 0; i < 60 && !asked.length; i++) await page.waitForTimeout(250); ok(/headline/i.test(asked.join(' ')), JSON.stringify(asked)); await page.waitForTimeout(1500); const p6 = (await projects()).find(x => /Gold mine rescue/.test(x.title)); const g6 = await full(p6.id); eq(g6.jobs.length, 0, 'nothing spent'); ok(g6.sources.some(s => /was not read|only this headline/i.test(s.text || '')), 'the headline is kept, marked as such'); eq(page.errors, []); await page.ctxB.close();
});
await t('ST7 a read-only key sees the news and starts nothing; the keyboard and a phone width work', async () => {
  const r = await S.open({ role: 'read', key: 'read-key' }); await r.waitForSelector(R + '.st-newscard'); await toSheet(r, 'Glenmoor'); ok(!(await r.$(R + '.st-story .st-story-go')), 'no start button'); ok(/read/i.test(await r.textContent(R + '.st-story'))); await r.ctxB.close();
  const m = await S.open({ viewport: { width: 390, height: 844 } }); await m.waitForSelector(R + '.st-newscard'); await m.locator(R + '.st-newscard').first().focus(); await m.keyboard.press('Enter'); await m.waitForSelector(R + '.st-story'); ok(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.querySelector('#studio-root .st-story').scrollWidth <= innerWidth + 1), 'no sideways scroll'); await shot(m, 'sheet-phone'); await m.keyboard.press('Escape'); await m.waitForSelector(R + '.st-news'); eq(m.errors, []); await m.ctxB.close();
});
await S.close(); const done = T.done(); process.exit(done.fail ? 1 : 0);
