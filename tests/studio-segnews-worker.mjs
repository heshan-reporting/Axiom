/* All of a client's segments, and a story that becomes drafts (build p86). Heshan, 15 December 2026: "widen the search associates
 * with MCA ALL the segments so that we can create relevant artworks ... click on a specific news related to MCA and go directly
 * to creative studio to make the caption, text and artworks".
 *   SN1 the MCA news covers every segment; the archive and the open index are read together, each story once, each with its segments
 *   SN2 what only sounds like mining is left out
 *   SN3 read once and kept: a second read within the half hour asks the index nothing; an index that fails leaves what was kept, and says so
 *   SN4 another client's news is its own issues, never MCA's segments; the issues the Den files under are untouched
 *   SN5 the Studio's own "From Axiom" feed is widened the same way
 *   SD1 a story started for first drafts runs the reading, the plan, a direction and the words without another press, and renders nothing
 *   SD2 with artwork asked for, it is queued in the mode that was asked for, once the words are written
 *   SD3 it stops, with the reason, where a person must decide: Axiom recommends not responding; the campaign is not chosen
 *   SD4 a person's own reading or directions are never carried on by themselves
 * Providers MOCKED. Run: node --experimental-sqlite tests/studio-segnews-worker.mjs */
import { workerEnv, suite, eq, ok } from './worker-env.mjs';
import { answerFor } from './studio-answers.mjs';
import { pngB64 } from './png.mjs';
const T = suite('studio-segnews-worker (every segment, and a story that becomes drafts)');
const w = await workerEnv({ env: { ANTHROPIC_API_KEY: 'test', GEMINI_KEY: 'g' } }); const db = w.env.MIND_DB; const NOW = Date.now(), H = 3600e3;
const PNG = pngB64(16, 16, { fill: 0x11 }); const mode = { none: false }; const asked = [];
w.answer(/api\.anthropic\.com\/v1\/messages/, async (u, init) => {
  const b = JSON.parse(init.body); const sys = String(b.system || ''); const c0 = b.messages[0].content; const user = typeof c0 === 'string' ? c0 : c0.filter(x => x.type === 'text').map(x => x.text).join(''); asked.push(sys.slice(0, 60));
  const a = answerFor(sys, user); if (mode.none && a && Array.isArray(a.strategies)) { a.strategies = [{ kind: 'none', objective: 'O1', message: 'Stay out of it', risk: 'Feeds the story', urgency: 'low', recommended: true }].concat(a.strategies.map(s => Object.assign({}, s, { recommended: false }))); if (a.recommendation) a.recommendation.strategy = 'S1'; }
  return new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(a) }], stop_reason: 'end_turn', model: b.model }), { status: 200 }); });
w.answer(/generativelanguage/, async u => /\/models\?/.test(u) ? new Response(JSON.stringify({ models: [{ name: 'models/gemini-3-pro-image' }] }), { status: 200 }) : new Response(JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { role: 'model', parts: [{ inlineData: { mimeType: 'image/png', data: PNG } }] } }] }), { status: 200 }));
const gn = { calls: [], fail: false };
const STORIES = [['Lithium miner restarts Pilbara plant as spodumene price lifts - Mining Weekly', 'battery'], ['Autonomous haul trucks to double at Queensland coal mine - The Courier', 'mets'], ['Traditional owners sign deal with copper mine near Mount Isa - NITV', 'firstnations'], ['Uranium ban review splits parliament - ABC News', 'uranium'], ['Mine safety inquest hears of rock fall - WA Today', 'safety'],
  ['Matildas chase gold medal in Tokyo - ABC Sport', ''], ['Bitcoin mining stocks jump - CoinDesk', ''], ['Data mining course opens at TAFE - TAFE', ''], ['Gold Coast council bans e-scooters - Gold Coast Bulletin', ''], ['Dozens trapped after blast at coal mine in eastern India - Reuters', ''], ['Emu Metals (ASX:EMU): what do the latest drilling results show for its gold project? - Kalkine', ''], ['India and Australia sign critical minerals pact - AFR', 'critical'], ['FWC says BHP stoppage is unprotected action - Mirage News', 'ir']];
w.answer(/news\.google\.com\/rss\/search/, async u => { gn.calls.push(decodeURIComponent(u)); if (gn.fail) return new Response('no', { status: 503 });
  return new Response('<rss><channel>' + STORIES.map(([t], i) => '<item><title>' + t + '</title><link>https://news.google.com/rss/articles/x' + i + '</link><pubDate>' + new Date(NOW - (i + 2) * H).toUTCString() + '</pubDate><description>' + t + '</description></item>').join('') + '</channel></rss>', { status: 200 }); });
const call = (m, p, b, k) => w.call(m, p, b, k || 'full-key');
await call('GET', '/studio/status'); await call('POST', '/brand/kit', { ns: 'mca', name: 'Minerals Council of Australia', palette: { primary: '#0E6A6E' }, campaigns: [{ id: 'national', name: 'Australian mining', logoPolicy: 'logo' }], facts: [{ text: 'Mining paid $74 billion in company tax and royalties in 2023-24', source: 'MCA analysis', status: 'approved', campaign: 'national' }], logoB64: PNG, logoMime: 'image/png' });
const row = (t, src, h, body, meta) => db.prepare("INSERT INTO arc_items(kind,src,title,body,url,meta,ts,seen) VALUES('news',?,?,?,?,?,?,?)").bind(src, t, body || '', 'https://' + src + '.test/' + t.length, JSON.stringify(meta || {}), NOW - h * H, NOW - h * H).run();
try { await db.prepare('SELECT 1 FROM arc_items LIMIT 1').first(); } catch (e) { await db.prepare('CREATE TABLE IF NOT EXISTS arc_items(id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, src TEXT, title TEXT, body TEXT, url TEXT, author TEXT, tone REAL, meta TEXT, ts INTEGER, seen INTEGER)').run(); }
await row('Bauxite exports climb as alumina refinery restarts', 'afr', 1, 'The Gladstone refinery is back.');
await row('Uranium ban review splits parliament', 'smh', 3, 'The committee reports next week.');
await row('Regional town wins housing deal from mine expansion', 'abc', 5, 'The council says the mining company will pay.');
await row('Dyson V15 Detect Absolute $749 delivered', 'deals', 1, 'Cheapest ever.');
await row('Gas supply shortfall looms for the east coast', 'smh', 2, 'AEMO repeats its warning.', { issues: ['gas'] });
const news = async (q) => (await call('GET', '/studio/news?ns=' + (q || 'mca'))).body;

await T.t('SN1 every segment is listed and read; a story appears once, with its segments, from the archive and the open index together', async () => {
  const d = await news(); ok(d.ok, JSON.stringify(d).slice(0, 200)); const ids = d.segments.map(s => s.id); ok(ids.length >= 20, 'segments: ' + ids.length);
  for (const x of ['ftc', 'tax', 'critical', 'battery', 'gold', 'copper', 'iron', 'coal', 'uranium', 'aluminium', 'mets', 'jobs', 'ir', 'safety', 'approvals', 'water', 'climate', 'firstnations', 'regions', 'investment', 'trade', 'policy', 'mentions']) ok(ids.includes(x), 'segment ' + x); ok(d.segments.every(s => s.name && Number.isInteger(s.n)));
  const find = t => d.items.filter(i => i.title.indexOf(t) === 0); for (const [t, seg] of STORIES.filter(x => x[1])) { const f = find(t.replace(/ - [^-]+$/, '')); eq(f.length, 1, t); ok(f[0].segments.includes(seg), t + ' -> ' + f[0].segments); }
  const u = find('Uranium ban review')[0]; ok(u.id > 0, 'the archive row is the one kept: it has the text'); ok(u.outlets.length === 2, JSON.stringify(u.outlets)); ok(find('Bauxite')[0].segments.includes('aluminium')); ok(find('Regional town')[0].segments.includes('regions'));
  ok(d.items.every((x, i, l) => !i || l[i - 1].at >= x.at), 'newest first'); ok(d.items.every(i => i.url && i.outlet)); eq(d.live.failed, 0); ok(gn.calls.every(c => /when:\d+d/.test(c)));
});
await T.t('SN2 what only sounds like mining is left out', async () => { const d = await news(); for (const t of ['Matildas', 'Bitcoin', 'Data mining', 'Gold Coast', 'Dyson', 'Gas supply', 'Dozens trapped', 'Emu Metals']) ok(!d.items.some(i => i.title.indexOf(t) === 0), t); });
await T.t('SN2b headlines seen on the live index on 16 December 2026: share news and company notices are left out, industry news is kept', async () => {
  const { segTag, CLIENT_SEGMENTS } = w.mod.__test; const tag = t => segTag(CLIENT_SEGMENTS.mca, t);
  for (const t of ['Battery Age Minerals wins Egyptian gold block', 'Kibali gold mine aims at record output after underground ramp-up', 'Cash Returns Meet a Changing Market: Iron Ore Royalty Corporation as S&P/TSX Composite Investors Reassess Risk (TSX:ABC)', 'Global Gold Mining Notifies Cessation of 3,000,000 Options Expired 12 December 2026', 'Australian Critical Minerals Requests Trading Halt Pending Capital Raising Announcement', 'Why Did Alcoa (AA) Move Today?', 'Does Mine Expansion Approval Change The Bull Case For Lundin Gold Stock?', 'Top Performing Companies In The Other Industrial Metals & Mining Industry List | Screener', 'What Comes After the Licence, Capacity Plan and Mine Approval at Example Systems (ASX:ABC)']) eq(tag(t).length, 0, t);
  for (const t of ['Industry alliance opposes $50 million cap on fuel tax credits', 'Whyalla Steelworks funding negotiations to progress', 'BHP promises better cultural heritage protections in revised Nyiyaparli deal', "NSW Minerals Council slams 'rogue' Bowden Silver rejection", 'Union wins same job, same pay ruling at BHP coal mine (ASX:BHP)', 'Australian lithium miners feel chill as China battery glut looms']) ok(tag(t).length, t);
});
await T.t('SN3 read once and kept; a failing index leaves what was kept and says so; no key, no client news', async () => {
  const n = gn.calls.length; ok(n >= 18 && n <= 30, 'asked ' + n); const a = await news(); eq(gn.calls.length, n, 'nothing asked again'); ok(a.live.at > 0);
  const kv = w.env.AXIOM_KV; const keys = (kv.keys ? Array.from(kv.keys()) : (await kv.list({ prefix: 'segnews_' })).keys.map(k => k.name)).filter(k => /^segnews_/.test(k)); eq(keys.length, 1, 'one entry for the client, however many segments');
  for (const k of keys) { const v = JSON.parse(await kv.get(k)); v.at = NOW - 2 * H; await kv.put(k, JSON.stringify(v)); } gn.fail = true; const b = await news(); gn.fail = false; ok(b.live.failed > 0, 'says so'); ok(b.items.some(i => /Lithium miner/.test(i.title)), 'what was kept is shown'); const n2 = gn.calls.length; await news(); eq(gn.calls.length, n2, 'an index that does not answer is left alone for a few minutes'); const d3 = await news('mca&days=3'); ok(d3.days === 3 && d3.items.length > 0); eq(gn.calls.length, n2, 'a shorter window reads the same entry');
  eq((await w.call('GET', '/studio/news?ns=mca', undefined, 'nobody')).status, 401);
});
await T.t('SN4 another client reads its own issues; the issues the Den files under are untouched', async () => {
  const d = await news('aep'); ok(d.segments.length >= 1 && d.segments.every(s => !['coal', 'iron', 'battery'].includes(s.id)), JSON.stringify(d.segments)); ok(!d.items.some(i => /Bauxite|Lithium/.test(i.title))); ok(d.items.some(i => /Gas supply/.test(i.title)), 'its own story');
  const x = (await call('GET', '/studio/intake/feed?ns=aep')).body; ok(!x.news.some(i => /Bauxite/.test(i.title)));
});
await T.t('SN5 the Studio\'s "From Axiom" feed is widened the same way', async () => { const x = (await call('GET', '/studio/intake/feed?ns=mca')).body; ok(x.news.some(i => /Bauxite/.test(i.title)), JSON.stringify(x.news.map(i => i.title))); ok(x.news.some(i => /Uranium/.test(i.title))); ok(!x.news.some(i => /Dyson|Gas supply/.test(i.title))); });

const BRIEF = { workflow: 2, build: 'express', projectType: 'news_response', campaignMode: 'existing', channels: ['facebook', 'instagram'], deliverable: 'set', formats: { facebook: '1:1', instagram: '4:5' }, campaignConfirmed: true, creationMode: 'editable', imageryTiming: 'after_copy' };
const mk = async (o) => { o = o || {}; const P = (await call('POST', '/studio/project', { ns: 'mca', campaign: o.campaign === undefined ? 'national' : o.campaign, title: 'Story ' + Math.random().toString(36).slice(2, 6), brief: Object.assign({}, BRIEF, o.brief || {}) })).body.id; const s = (await call('POST', '/studio/source', { project: P, kind: 'analyse:article', name: 'Story', text: 'Uranium ban review splits parliament.\n\nMining paid $74 billion in company tax and royalties, the committee heard on Tuesday.' })).body.id; return { P, s }; };
const drain = async P => { for (let i = 0; i < 12; i++) { const q = (await get(P)).jobs.filter(j => j.state === 'queued' && j.stage !== 'inspect'); if (!q.length) break; await call('POST', '/studio/job/step', { id: q[0].id }); } return get(P); };
const get = async P => (await call('GET', '/studio/get?id=' + P)).body;
const start = async (o, auto) => { const { P, s } = await mk(o); const r = await call('POST', '/studio/job', { project: P, stage: 'analyse', input: Object.assign({ sources: [s], kind: 'article' }, auto ? { auto } : {}), idem: 'a:' + P }); if (!r.body.job) throw new Error(JSON.stringify(r.body)); return { P, g: await drain(P) }; };

await T.t('SD1 first drafts: the reading, the plan, a direction and the words, with no further press and no render', async () => {
  const { P, g } = await start({}, { art: 'none' }); const st = g.jobs.map(j => j.stage + ':' + j.state).sort(); eq(st, ['analyse:done', 'copy:done', 'direct:done']);
  eq(g.assets.length, 2, 'a piece per channel'); ok(g.assets.every(a => { const v = a.versions[a.versions.length - 1]; return v.copy.headline && v.copy.caption; }), 'caption and words'); eq(g.directions.filter(d => d.chosen).length, 1); ok(g.directions.length >= 2, 'the others stay on the board');
  eq(g.brief.auto.state, 'done'); const ev = db.db.prepare("SELECT data FROM studio_events WHERE project=?").all(P).map(r => r.data).join(' '); ok(/first draft/i.test(ev), 'said in the history'); eq(g.assets.filter(a => a.approvals && (a.approvals.copy || a.approvals.design)).length, 0, 'nothing is approved for anyone');
});
await T.t('SD2 artwork asked for is queued in its mode once the words are written', async () => {
  const a = await start({}, { art: 'editable', size: '1K' }); ok(a.g.jobs.some(j => j.stage === 'render' && j.state === 'done'), 'rendered'); eq(a.g.brief.production.mode, 'editable'); ok(a.g.assets.every(x => { const v = x.versions[x.versions.length - 1]; return v.image && v.image.key; }), 'pictures'); eq(a.g.brief.auto.state, 'done');
  const f = await start({}, { art: 'finished', size: '1K' }); eq(f.g.brief.production.mode, 'finished'); ok(f.g.assets.every(x => x.versions[x.versions.length - 1].mode === 'finished'));
});
await T.t('SD3 it stops where a person must decide, with the reason, and spends nothing more', async () => {
  mode.none = true; const n = await start({}, { art: 'editable' }); mode.none = false; eq(n.g.jobs.map(j => j.stage), ['analyse']); eq(n.g.brief.auto.state, 'stopped'); ok(/not responding/i.test(n.g.brief.auto.why), n.g.brief.auto.why); eq(n.g.assets.length, 0);
  await call('POST', '/brand/kit', { ns: 'mca', campaigns: [{ id: 'national', name: 'Australian mining', logoPolicy: 'logo' }, { id: 'skills', name: 'Skills for mining', logoPolicy: 'logo' }] });
  const c = await start({ campaign: '', brief: { campaignConfirmed: false, campaignMode: 'detect' } }, { art: 'none' }); eq(c.g.jobs.map(j => j.stage), ['analyse']); eq(c.g.brief.auto.state, 'stopped'); ok(/campaign/i.test(c.g.brief.auto.why));
});
await T.t('SD4 a person\'s own reading, or their own directions, never carry on by themselves', async () => {
  const p = await start({}, null); eq(p.g.jobs.map(j => j.stage), ['analyse']); eq(p.g.brief.auto, undefined);
  await call('POST', '/studio/workflow/confirm', { project: p.P, step: 'plan' }); await call('POST', '/studio/job', { project: p.P, stage: 'direct', input: { n: 3 }, idem: 'd:' + p.P }); const g = await drain(p.P); eq(g.directions.filter(d => d.chosen).length, 0); ok(!g.jobs.some(j => j.stage === 'copy'));
});
T.done();
