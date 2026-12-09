/* Who is here, in the page (9 December 2026). Several people use the Studio at once, each with their own sign-in. The header
 * says who you are signed in as and shows the other people in the Studio now; the list says where each of them is; a library
 * row shows who has that project open; and a project a colleague changes is read again without a reload. The page asks the
 * worker (GET /studio/here) while it is on screen, and again the moment the window is looked at. Real Chromium against the
 * real worker in-process; providers MOCKED.
 * Run: node --experimental-sqlite tests/studio-here-browser.mjs */
import { makeStudio, runner, eq, ok } from './studio-fixture.mjs';
import { openProject } from './studio-flow.mjs';
const R = '#studio-root ';
const fx = await makeStudio({ port: +(process.env.HERE_PORT || 8935), inspect: false });
const { api } = fx;
// a third person with a full key, beside the fixture's Hesh (full) and Steve (read)
fx.env.AXIOM_KEYS = JSON.stringify(Object.assign(JSON.parse(fx.env.AXIOM_KEYS), { 'kai-key-0001': { n: 'Kai Lin', r: 'full' } }));
const T = runner('studio-here-browser (who is in the Studio now; where they are; a colleague\'s change arrives without a reload)');
const look = page => page.evaluate(() => window.dispatchEvent(new Event('focus')));   // the page asks again when the window is looked at
const others = page => page.$$eval(R + '.st-people .st-av[data-name]:not(.me)', els => els.map(e => e.getAttribute('data-name')));
const until = async (fn, what, ms = 8000) => { const t0 = Date.now(); let last; while (Date.now() - t0 < ms) { last = await fn(); if (last) return last; await new Promise(r => setTimeout(r, 150)); } throw new Error('timed out: ' + what + ' (last: ' + JSON.stringify(last) + ')'); };

const P = (await api('POST', '/studio/project', { ns: 'mca', campaign: 'hoof', title: 'Fuel tax credits response', brief: { objective: 'answer the subsidy framing', message: 'not a subsidy', channels: ['instagram'], deliverable: 'copy', campaignConfirmed: true } })).id;
ok(P, 'a project to be in');
const hesh = await fx.open({ viewport: { width: 1440, height: 900 } });
await hesh.waitForSelector(R + '.st-lib tbody tr', { timeout: 20000 });

await T.t('HB1 the header says who you are signed in as; alone, nobody else is shown', async () => {
  const me = hesh.locator(R + '.st-people .st-av.me'); await me.waitFor({ timeout: 8000 });
  eq((await me.textContent()).trim(), 'H', 'your initial'); ok(/signed in as Hesh/i.test(await hesh.getAttribute(R + '.st-people-btn', 'aria-label')), await hesh.getAttribute(R + '.st-people-btn', 'aria-label'));
  eq(await others(hesh), []);
  await hesh.click(R + '.st-people-btn'); const pop = await hesh.textContent(R + '.st-people-pop');
  ok(/Hesh/.test(pop) && /you/i.test(pop) && /Nobody else is in the Studio/i.test(pop), pop); ok(/full access/i.test(pop), 'and what the sign-in may do: ' + pop);
  await hesh.keyboard.press('Escape'); eq(await hesh.$(R + '.st-people-pop'), null, 'Escape closes the list');
});
let steve = null;
await T.t('HB2 a colleague who opens the Studio appears in the header, by name; the list says what their sign-in may do and where they are', async () => {
  steve = await fx.open({ viewport: { width: 1280, height: 800 }, role: 'read' });
  await steve.waitForSelector(R + '.st-lib tbody tr', { timeout: 20000 }); await steve.waitForSelector(R + '.st-people .st-av.me');
  await look(hesh); await until(async () => (await others(hesh)).indexOf('Steve') >= 0, 'Steve in Hesh\'s header');
  ok(/1 other/i.test(await hesh.getAttribute(R + '.st-people-btn', 'aria-label')), await hesh.getAttribute(R + '.st-people-btn', 'aria-label'));
  await hesh.click(R + '.st-people-btn'); const row = hesh.locator(R + '.st-people-pop .st-people-row:has-text("Steve")'); await row.waitFor();
  const t = await row.textContent(); ok(/read-only/i.test(t) && /Project library/i.test(t), t);
  await hesh.keyboard.press('Escape');
  // and Steve sees Hesh
  await look(steve); await until(async () => (await others(steve)).indexOf('Hesh') >= 0, 'Hesh in Steve\'s header');
});
await T.t('HB3 where they are follows them: the project by name and the stage; the library row of that project shows who has it open, and the list opens it', async () => {
  await openProject(steve, 'Fuel tax credits response'); await steve.waitForSelector(R + '.st-flow');
  await look(steve); await look(hesh);
  const chip = hesh.locator(R + '.st-lib tbody tr:has-text("Fuel tax credits response") .st-lib-here .st-av'); await chip.first().waitFor({ timeout: 8000 });
  eq(await chip.first().getAttribute('data-name'), 'Steve', 'the row says who is in it');
  await hesh.click(R + '.st-people-btn'); const row = hesh.locator(R + '.st-people-pop .st-people-row:has-text("Steve")');
  await until(async () => /Fuel tax credits response/.test(await row.textContent()), 'the list names the project'); ok(/Brief/i.test(await row.textContent()), 'and the stage: ' + await row.textContent());
  await row.locator('button:has-text("Open")').click(); await hesh.waitForSelector(R + '.st-flow', { timeout: 15000 });
  eq(await hesh.$(R + '.st-people-pop'), null, 'opening closes the list');
  // both in the same project: the avatar is marked as being in this project
  await look(hesh); await until(async () => !!(await hesh.$(R + '.st-people .st-av.same[data-name="Steve"]')), 'Steve marked as in this project');
  ok(/also in this project/i.test(await hesh.getAttribute(R + '.st-people .st-av.same[data-name="Steve"]', 'title')), 'its title says so');
});
await T.t('HB4 a colleague\'s change to the open project arrives without a reload, and the page says whose it was', async () => {
  // Kai joins the project and renames it
  await api('GET', '/studio/here?ns=mca&project=' + P + '&stage=brief', null, 'kai-key-0001');
  const g = await api('GET', '/studio/get?id=' + P, null, 'kai-key-0001');
  const up = await api('POST', '/studio/project/update', { id: P, revision: g.revision, patch: { title: 'Fuel tax credits: the facts' } }, 'kai-key-0001'); eq(up._status, 200, JSON.stringify(up).slice(0, 300));
  const n0 = fx.seen.filter(x => x.path.indexOf('/studio/get?id=' + P) === 0).length;
  await look(hesh);
  await until(async () => /Fuel tax credits: the facts/.test(await hesh.textContent(R + '.st-head')), 'the new title in the header');
  ok(fx.seen.filter(x => x.path.indexOf('/studio/get?id=' + P) === 0).length > n0, 'the page read the project again itself');
  const note = hesh.locator(R + '.st-synced'); await note.waitFor({ timeout: 5000 }); ok(/Kai Lin/.test(await note.textContent()) && /updated/i.test(await note.textContent()), await note.textContent());
  eq(await others(hesh).then(x => x.slice().sort()), ['Kai Lin', 'Steve']); eq((await hesh.textContent(R + '.st-people .st-av[data-name="Kai Lin"]')).trim(), 'KL', 'two initials for two names');
  // nothing moves when nothing changed: a second look reads no project
  const n1 = fx.seen.filter(x => x.path.indexOf('/studio/get?id=' + P) === 0).length; await look(hesh); await new Promise(r => setTimeout(r, 700));
  eq(fx.seen.filter(x => x.path.indexOf('/studio/get?id=' + P) === 0).length, n1, 'no reload without a change');
});
await T.t('HB4b a change made from your own page is read again quietly, never announced as a colleague\'s; a colleague\'s change after it still is', async () => {
  await hesh.locator(R + '.st-synced').waitFor({ state: 'detached', timeout: 12000 });
  await api('GET', '/studio/here?ns=mca&project=' + P + '&stage=brief', null, 'kai-key-0001');   // Kai is still in the project
  const gets = () => fx.seen.filter(x => x.path.indexOf('/studio/get?id=' + P) === 0).length; const heres = () => fx.seen.filter(x => x.path.indexOf('/studio/here') === 0).length;
  // the page's own client writes (as any action of mine does) and nothing reads the project afterwards
  const wrote = await hesh.evaluate(pid => window.AXUI.call('/studio/note', { project: pid, text: 'Checked the figures with Laura' }).then(r => !!(r && r.ok), e => String(e.message || e)), P); eq(wrote, true);
  const g0 = gets(), h0 = heres(); await look(hesh); await until(async () => heres() > h0 && gets() > g0, 'the page read the project again after its own write'); await new Promise(r => setTimeout(r, 900));
  eq(await hesh.locator(R + '.st-synced').count(), 0, 'nothing says "updated" for a change that was mine');
  const g = await api('GET', '/studio/get?id=' + P, null, 'kai-key-0001');
  const up = await api('POST', '/studio/project/update', { id: P, revision: g.revision, patch: { title: 'Fuel tax credits: the facts, v2' } }, 'kai-key-0001'); eq(up._status, 200, JSON.stringify(up).slice(0, 300));
  await new Promise(r => setTimeout(r, 300)); await look(hesh); await until(async () => /the facts, v2/.test(await hesh.textContent(R + '.st-head')), 'Kai\'s later rename in the header');
  const note = hesh.locator(R + '.st-synced'); await note.waitFor({ timeout: 5000 }); ok(/Kai Lin/.test(await note.textContent()), await note.textContent());
});
await T.t('HB5 someone who leaves is gone: closing the tab tells the worker, and a sighting older than the window is dropped', async () => {
  await steve.context().close();
  await fx.env.MIND_DB.prepare("UPDATE studio_presence SET seen=seen-200000 WHERE name IN ('Steve','Kai Lin')").run();
  await look(hesh); await until(async () => (await others(hesh)).length === 0, 'nobody else left'); ok(/signed in as Hesh/i.test(await hesh.getAttribute(R + '.st-people-btn', 'aria-label')));
  eq(hesh.errors, [], 'no page errors');
});
const res = T.done(); await fx.close(); process.exit(res.fail ? 1 : 0);
