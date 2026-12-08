/* Anne's Den build p80 (the training call of 7 December 2026): Monday's report covers the weekend, and the client search,
 * against the worker module in this process. No provider is contacted. Every outlet, person and sentence here is invented.
 * Each case fails on c3439fa (build p73).
 *   SW1 the Monday window: a daily desk that asks for it (options.weekend true) reads 72 hours when its window ends on a
 *       Monday in Sydney, and says so (weekend); 24 on every other day; a desk that has not asked reads 24 on a Monday too;
 *       a window asked for by its hours is as asked (a stored brief's window never moves); a weekly desk and a desk whose
 *       own window is longer than a day are never widened
 *   SW2 the switch: options.weekend saves as true or false through POST /den/desk/update, survives a save that leaves it
 *       out, and anything but true or false is dropped
 *   SW3 the Board and the day: with the switch on, a Monday Board holds Saturday's story and names 72 hours; with it off it
 *       does not; GET /den/desks?day=<that Monday> gives win_h 72 and a window label that starts on the Friday; another
 *       day gives 24; a brief's own stored window is what win_h says once one is written
 *   SW4 the search finds the client's stories: every word asked for, in the headline or the text, whatever its case; another
 *       client's story with the same words is not found; copies of one headline fold into one row that counts them; the
 *       newest first; each row has its outlet, its link and a summary
 *   SW5 the search's bounds: days (30 unless asked, 180 at most); an issue narrows it; an issue with no words lists the
 *       issue's latest; nothing asked for answers the client's issues and no rows; % and _ are words, not wildcards; a desk
 *       that is not one answers 404
 *   SW6 the client's own reports: a passage that carries every word is found in every desk of the client, drafts and sent,
 *       its source marks struck; another client's report is not; no words, no reports
 *   SW7 who may ask: any valid key (view-only too), nobody without one; nothing is written by a search and no provider is
 *       reached
 *   SW8 what the review found: the draft is told a Monday window is the weekend too (never "the past 24 hours"), on the
 *       first draft and on a section written again, and told nothing of it on any other window; one headline's copies fold
 *       only within three days (a weekly column stays a row a week); a client with more reports than are read is told so
 * Run: node --experimental-sqlite tests/den-p80-worker.mjs */
import { workerEnv, suite, eq, ok } from './worker-env.mjs';

const S = suite('Anne\'s Den p80: Monday covers the weekend, and the client search');
const KEYS = { 'full-key': { n: 'Wren', r: 'full' }, 'read-key': { n: 'Reader', r: 'read' } };
const mk = async env => workerEnv({ env: Object.assign({ ANTHROPIC_API_KEY: 'test-anthropic' }, env || {}), keys: KEYS });
const F = (w, m, p, b, k) => w.call(m, p, b, k || 'full-key');
const H = 3600000, D = 86400000, NOW = Date.now();
const sydDay = t => new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));
const sydWd = t => new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Sydney', weekday: 'short' }).format(new Date(t));
// the latest instant, this time of day, that is a Monday in Sydney (today when today is one), and the Wednesday before it
let MON = NOW; while (sydWd(MON) !== 'Mon') MON -= D; const WED = MON - 5 * D;
eq(sydWd(WED), 'Wed', 'the harness found its Wednesday');
let seq = 0;
const push = async (w, kind, rows) => { const r = await F(w, 'POST', '/archive/add', { kind, rows }); if (r.status !== 200) throw new Error('seed failed: ' + r.text.slice(0, 200)); };
const story = o => Object.assign({ src: 'quaygazette', title: 'Harbour levy talks stall in the Senate ' + (++seq), body: 'Campaigners pressed the Senate on the gas export tax again this week.', url: 'https://quaygazette.example.com.au/story/' + seq, ts: NOW - 2 * H, meta: { issues: ['gastax'], source: 'quaygazette', tier: 'regional', juris: 'au', reg: 1 } }, o);
const setOpt = async (w, id, options) => { const r = await F(w, 'POST', '/den/desk/update', { id, patch: { options } }); eq(r.status, 200, r.text.slice(0, 200)); return r.body.desk; };
const search = async (w, q, k) => { const r = await F(w, 'GET', '/den/search?' + q, null, k || 'read-key'); eq(r.status, 200, r.text.slice(0, 200)); return r.body; };
const brief = (w, o) => w.env.MIND_DB.db.prepare("INSERT INTO den_briefs(id,desk,day,window_h,from_ts,to_ts,status,revision,sections,ratings,evidence,model,by,created,updated) VALUES(?,?,?,?,?,?,?,1,?,'{}','{}','claude','Wren',?,?)")
  .run(o.id, o.desk, o.day, o.hours || 24, (o.to || NOW) - (o.hours || 24) * H, o.to || NOW, o.status || 'draft', JSON.stringify(o.sections), NOW, NOW);

await S.t('SW1 the Monday window: 72 hours for a daily desk that asks, 24 on other days, never a stored window', async () => {
  const w = await mk(); const T = w.mod.__test; const off = await T.deskGet(w.env, 'aep_au');
  eq([T.denWindow(off, {}, MON).hours, !!T.denWindow(off, {}, MON).weekend], [24, false], 'a desk that has not asked reads its day on a Monday');
  const on = await setOpt(w, 'aep_au', { weekend: true }); const m = T.denWindow(on, {}, MON);
  eq([m.hours, m.weekend, m.to - m.from, m.day], [72, true, 72 * H, sydDay(MON)], 'Monday reads back to Friday');
  ok(/-/.test(m.label), 'the label spans days: ' + m.label);
  for (let k = 1; k <= 6; k++) eq([T.denWindow(on, {}, MON + k * D).hours, T.denWindow(on, {}, MON + k * D).weekend], [24, false], 'no other day is widened (' + sydWd(MON + k * D) + ')');
  eq(T.denWindow(on, { to: MON }).hours, 72, 'a window that ends on a Monday, asked for by its end');
  eq([T.denWindow(on, { hours: 24, to: MON }).hours, T.denWindow(on, { hours: '24', to: MON }).weekend], [24, false], 'a window asked for by its hours is as asked');
  eq(T.denWindow(on, { hours: 72, to: MON }).hours, 72, 'a Monday brief\'s stored 72 hours is read as 72, not widened again');
  eq(T.denWindow(Object.assign({}, on, { cadence: 'weekly', window_h: 168 }), {}, MON).hours, 168, 'a weekly desk is never widened');
  eq(T.denWindow(Object.assign({}, on, { window_h: 48 }), {}, MON).hours, 48, 'a desk whose own window is longer than a day is left alone');
  eq(T.denWindow(Object.assign({}, on, { window_h: 12 }), {}, MON).hours, 60, 'a shorter daily window is widened by the same two days');
});

await S.t('SW2 the switch saves as true or false, survives a save that leaves it out, and drops anything else', async () => {
  const w = await mk(); const T = w.mod.__test;
  ok((await T.deskGet(w.env, 'aep_au')).options.weekend !== true, 'off until a person switches it on');
  eq((await setOpt(w, 'aep_au', { weekend: true })).options.weekend, true);
  eq((await setOpt(w, 'aep_au', { density: 'compact' })).options.weekend, true, 'a save without it keeps it');
  eq((await setOpt(w, 'aep_au', { weekend: 'no' })).options.weekend, true, 'a value that is not true or false is dropped');
  eq((await setOpt(w, 'aep_au', { weekend: 1 })).options.weekend, true, 'a number is not a switch');
  eq((await setOpt(w, 'aep_au', { weekend: false })).options.weekend, false);
  eq((await F(w, 'POST', '/den/desk/update', { id: 'aep_au', patch: { options: { weekend: true } } }, 'read-key')).status, 403, 'a view-only key changes nothing');
  eq((await T.deskGet(w.env, 'aep_au')).options.weekend, false);
});

await S.t('SW3 the Board on a Monday holds the weekend, and the day names its 72 hours', async () => {
  const w = await mk(); const T = w.mod.__test;
  await push(w, 'news', [story({ title: 'Saturday rally at the quay over the levy', url: 'https://quaygazette.example.com.au/sat', ts: MON - 50 * H }), story({ title: 'Monday morning levy vote listed', url: 'https://quaygazette.example.com.au/mon', ts: MON - 3 * H })]);
  const titles = async q => { const r = await F(w, 'GET', '/den/board?desk=aep_au' + q, null, 'read-key'); eq(r.status, 200, r.text.slice(0, 200)); return { hours: r.body.window.hours, t: r.body.media.map(x => x.title).sort() }; };
  eq(await titles('&to=' + MON), { hours: 24, t: ['Monday morning levy vote listed'] }, 'off: Monday reads one day');
  const d0 = (await F(w, 'GET', '/den/desks?day=' + sydDay(MON), null, 'read-key')).body.desks.find(x => x.id === 'aep_au'); eq(d0.win_h, 24, 'off: the day says 24');
  await setOpt(w, 'aep_au', { weekend: true });
  eq(await titles('&to=' + MON), { hours: 72, t: ['Monday morning levy vote listed', 'Saturday rally at the quay over the levy'] }, 'on: Monday holds Saturday\'s story');
  eq((await titles('&to=' + MON + '&hours=24')).t, ['Monday morning levy vote listed'], 'a window asked for by its hours is as asked');
  eq((await titles('&to=' + WED)).hours, 24, 'a Wednesday is a day');
  const all = (await F(w, 'GET', '/den/desks?day=' + sydDay(MON), null, 'read-key')).body.desks; const d1 = all.find(x => x.id === 'aep_au');
  eq(d1.win_h, 72, 'the day says 72'); ok(/^\d+ ?[A-Za-z]* ?[-\u2013]\d+ /.test(d1.head.window), 'the header\'s window spans days: ' + d1.head.window);
  eq(all.find(x => x.id === 'aep_vic').win_h, 24, 'a desk that has not asked says 24');
  eq((await F(w, 'GET', '/den/desks?day=' + sydDay(WED), null, 'read-key')).body.desks.find(x => x.id === 'aep_au').win_h, 24, 'another day says 24');
  // a brief written over its own window says that window, whatever the desk's setting is now
  const day = sydDay(WED); brief(w, { id: 'bwed1', desk: 'aep_au', day, hours: 36, to: WED, sections: { summary: { text: 'A quiet window.' } } });
  eq((await F(w, 'GET', '/den/desks?day=' + day, null, 'read-key')).body.desks.find(x => x.id === 'aep_au').win_h, 36, 'a brief\'s stored window');
});

await S.t('SW4 the search finds the client\'s stories by every word, folds copies, and leaves other clients\' rows', async () => {
  const w = await mk();
  await push(w, 'news', [
    story({ title: 'Senators weigh a PRRT overhaul', body: 'A crossbench plan would lift the petroleum resource rent tax on offshore gas, the Treasurer said on Tuesday.', url: 'https://quaygazette.example.com.au/prrt-1', ts: NOW - 30 * H }),
    story({ src: 'tidewire', title: 'Senators weigh a PRRT overhaul - Tidewire', body: 'A crossbench plan would lift the petroleum resource rent tax.', url: 'https://tidewire.example.com.au/prrt', ts: NOW - 20 * H, meta: { issues: ['gastax'], source: 'tidewire' } }),
    story({ title: 'Export levy rally draws hundreds', body: 'Campaigners called the offshore industry undertaxed.', url: 'https://quaygazette.example.com.au/rally', ts: NOW - 5 * H }),
    story({ title: 'Harbour dredging contract awarded', body: 'Nothing about tax here at all.', url: 'https://quaygazette.example.com.au/dredge', ts: NOW - 4 * H }),
    story({ title: 'Miners answer the PRRT overhaul plan', body: 'The minerals sector says the petroleum resource rent tax debate is not theirs.', url: 'https://quaygazette.example.com.au/miners', ts: NOW - 3 * H, meta: { issues: ['cm'], source: 'quaygazette' } })]);
  const a = await search(w, 'desk=aep_au&q=' + encodeURIComponent('prrt OVERHAUL'));
  eq([a.desk, a.client, a.q, a.days, a.issue], ['aep_au', 'Australian Energy Producers', 'prrt overhaul', 30, '']);
  eq(a.found.map(x => x.title), ['Senators weigh a PRRT overhaul - Tidewire'], 'one row for the two copies, the newest; the miners\' story is another client\'s');
  eq([a.found[0].n, a.total, a.more], [2, 1, false], 'the copies are counted'); ok(a.found[0].outlets.length === 2, 'both outlets named: ' + a.found[0].outlets.join(', '));
  eq([a.found[0].channel, a.found[0].url, a.found[0].issues], ['news', 'https://tidewire.example.com.au/prrt', ['gastax']]); ok(/petroleum resource rent tax/.test(a.found[0].summary), 'a summary: ' + a.found[0].summary);
  const b = await search(w, 'desk=aep_au&q=offshore');   // a word in the text only
  eq(b.found.map(x => x.title), ['Export levy rally draws hundreds', 'Senators weigh a PRRT overhaul'], 'newest first; found by the text');
  eq((await search(w, 'desk=aep_au&q=' + encodeURIComponent('offshore dredging'))).found.length, 0, 'every word, not any word');
  eq((await search(w, 'desk=aep_vic&q=offshore')).found.length, 2, 'the search is the client\'s: a region desk finds the national rows');
  eq((await search(w, 'desk=mca_au&q=prrt')).found.map(x => x.title), ['Miners answer the PRRT overhaul plan'], 'each client finds its own');
});

await S.t('SW5 the bounds: days, an issue, nothing asked, wildcards as words, an unknown desk', async () => {
  const w = await mk();
  await push(w, 'news', [story({ title: 'Reservation policy floated for the east coast', body: 'A domestic gas reservation is back on the table.', url: 'https://quaygazette.example.com.au/res', ts: NOW - 2 * D, meta: { issues: ['gas'], source: 'quaygazette' } }),
    story({ title: 'Old levy story from the spring', body: 'The gas export tax was debated.', url: 'https://quaygazette.example.com.au/old', ts: NOW - 45 * D }),
    story({ title: 'Levy at 100% of nothing', body: 'A headline with a percent sign.', url: 'https://quaygazette.example.com.au/pct', ts: NOW - 3 * H })]);
  eq((await search(w, 'desk=aep_au&q=levy')).found.map(x => x.title), ['Levy at 100% of nothing'], 'thirty days unless asked');
  const far = await search(w, 'desk=aep_au&q=levy&days=90'); eq([far.days, far.found.length], [90, 2], 'ninety days finds the spring');
  eq((await search(w, 'desk=aep_au&q=levy&days=9999')).days, 180, '180 days at most');
  const iss = await search(w, 'desk=aep_au&issue=gas'); eq([iss.issue, iss.found.map(x => x.title)], ['gas', ['Reservation policy floated for the east coast']], 'an issue with no words lists its latest');
  eq((await search(w, 'desk=aep_au&issue=gas&q=levy')).found.length, 0, 'an issue narrows the words');
  eq((await search(w, 'desk=aep_au&issue=cm&q=levy')).issue, '', 'another client\'s issue is not one of this desk\'s');
  const none = await search(w, 'desk=aep_au'); eq([none.found, none.reports, none.q], [[], [], '']); ok(none.issues.some(i => i.id === 'gastax' && i.label), 'nothing asked: the client\'s issues are offered');
  eq((await search(w, 'desk=aep_au&q=' + encodeURIComponent('100%'))).found.map(x => x.title), ['Levy at 100% of nothing'], 'a percent sign is itself');
  eq((await search(w, 'desk=aep_au&q=' + encodeURIComponent('l_vy'))).found.length, 0, 'an underscore is not a wildcard');
  eq((await F(w, 'GET', '/den/search?desk=nope&q=levy', null, 'read-key')).status, 404);
});

await S.t('SW6 the client\'s own reports: passages with every word, across the client\'s desks, marks struck', async () => {
  const w = await mk(); const T = w.mod.__test; await T.deskGet(w.env, 'aep_au'); const day = sydDay(NOW - D), day2 = sydDay(NOW - 2 * D);
  brief(w, { id: 'bs1', desk: 'aep_au', day, status: 'filed', sections: { summary: { text: 'The crossbench pressed for a PRRT overhaul this week [M:12]. Coverage stayed regional.\n\nA separate rally drew hundreds to the quay [M:13].' }, bottom: { text: 'Expect the levy debate to return.' } } });
  brief(w, { id: 'bs2', desk: 'aep_vic', day: day2, sections: { summary: { text: 'Victorian senators split on the PRRT overhaul [M:14].' } } });
  brief(w, { id: 'bs3', desk: 'mca_au', day, sections: { summary: { text: 'Miners said the PRRT overhaul was not theirs [M:15].' } } });
  const a = await search(w, 'desk=aep_au&q=' + encodeURIComponent('PRRT overhaul'));
  eq(a.reports.map(r => [r.id, r.desk, r.name, r.day, r.status]), [['bs1', 'aep_au', 'AEP national', day, 'sent'], ['bs2', 'aep_vic', 'AEP Victoria', day2, 'draft']], 'both of the client\'s desks, the newest first; the miners\' report is another client\'s');
  eq(a.reports[0].hits.length, 1); eq(a.reports[0].hits[0].text, 'The crossbench pressed for a PRRT overhaul this week.', 'the sentence that carries the words, its mark struck');
  ok(a.reports[0].hits[0].section, 'the section is named: ' + a.reports[0].hits[0].section);
  eq((await search(w, 'desk=aep_au&q=' + encodeURIComponent('rally quay'))).reports.map(r => r.id), ['bs1'], 'a second paragraph is searched too');
  eq((await search(w, 'desk=aep_au&q=' + encodeURIComponent('overhaul rally'))).reports.length, 0, 'the words are in one passage, not scattered over the report');
  eq((await search(w, 'desk=aep_au&issue=gastax')).reports, [], 'no words, no reports');
});

await S.t('SW7 any valid key may search, nobody without one; a search writes nothing and reaches no provider', async () => {
  const w = await mk(); await push(w, 'news', [story({})]); const db = w.env.MIND_DB.db; await search(w, 'desk=aep_au&q=levy');   // the first read makes the Den's tables
  const count = () => ['arc_items', 'den_briefs', 'den_desks', 'den_marks'].map(t => db.prepare('SELECT COUNT(*) n FROM ' + t).get().n); const before = count(); const out = w.outbound.length;
  eq((await F(w, 'GET', '/den/search?desk=aep_au&q=levy', null, 'read-key')).status, 200); eq((await F(w, 'GET', '/den/search?desk=aep_au&q=levy', null, 'full-key')).status, 200);
  eq((await F(w, 'GET', '/den/search?desk=aep_au&q=levy', null, 'not-a-key')).status, 401, 'no key, no answer');
  eq(count(), before, 'nothing written'); eq(w.outbound.length, out, 'no provider reached');
});

await S.t('SW8 the review: the draft knows a Monday window, a headline folds within three days, the reports cap is said', async () => {
  const w = await mk(); const T = w.mod.__test; const on = await setOpt(w, 'aep_au', { weekend: true });
  const mon = T.denSys(on, null, T.denWindow(on, {}, MON)), wed = T.denSys(on, null, T.denWindow(on, {}, WED)), bare = T.denSys(on);
  ok(/covers the weekend as well/.test(mon) && /72 hours since Friday/.test(mon), 'the Monday draft is told its window');
  ok(/3 days since Friday's report/.test(mon), 'and the period is worded as three days'); ok(/never call the period "the past 24 hours"/.test(mon), 'and what not to call it');
  ok(!/weekend/.test(wed) && !/weekend/.test(bare), 'no other draft hears of a weekend'); eq(wed, bare, 'a Wednesday draft is the draft it always was');
  ok(/covers the weekend as well/.test(T.denSys(on, on.sections[0].id, { hours: 72, to: MON })), 'a section written again over a stored Monday window is told too');
  ok(!/weekend/.test(T.denSys(on, null, { hours: 72, to: WED })), 'a 72-hour window that does not end on a Monday is not a weekend');
  ok(!/weekend/.test(T.denSys(Object.assign({}, on, { cadence: 'weekly', window_h: 120 }), null, { hours: 168, to: MON })), 'a weekly desk never');
  // one headline, twice in a day and again nine days before
  await push(w, 'news', [story({ title: 'The week in the Senate', url: 'https://quaygazette.example.com.au/week-3', ts: NOW - 2 * H }),
    story({ src: 'tidewire', title: 'The week in the Senate', url: 'https://tidewire.example.com.au/week-3', ts: NOW - 20 * H, meta: { issues: ['gastax'], source: 'tidewire' } }),
    story({ title: 'The week in the Senate', url: 'https://quaygazette.example.com.au/week-2', ts: NOW - 9 * D })]);
  const f = (await search(w, 'desk=aep_au&q=' + encodeURIComponent('week senate'))).found;
  eq(f.map(x => [x.url, x.n]), [['https://quaygazette.example.com.au/week-3', 2], ['https://quaygazette.example.com.au/week-2', 1]], 'this week\'s copies are one row, last week\'s column is its own');
  // more reports in the period than are read
  ok(!(await search(w, 'desk=aep_au&q=levy')).reports_more, 'a client with a few reports is told nothing');
  for (let i = 1; i <= 125; i++) for (const d of ['aep_au', 'aep_vic']) brief(w, { id: 'bm_' + d + '_' + i, desk: d, day: sydDay(NOW - i * D), sections: { summary: { text: i % 50 === 0 ? 'A quiet day.' : 'The harbour levy was argued again.' } } });
  const m = await search(w, 'desk=aep_au&q=' + encodeURIComponent('harbour levy') + '&days=180');
  eq([m.reports.length, m.reports_more], [30, true], 'thirty shown, and the page is told there are more'); ok(/^\d{4}-\d\d-\d\d$/.test(m.reports_from), 'and from which day the reports were read: ' + m.reports_from);
});

S.done();
