/* Who is here (9 December 2026). The Studio is used by several people at once, each with their own sign-in, and until now nobody
 * could see who else was in it: presence existed only on one asset, read from unsaved drafts. GET /studio/here is a heartbeat the
 * page sends while it is on screen. It records where the person asking is (the client, the project, the stage, the piece) and
 * answers who else was seen in the last 90 seconds, so the header can show the people in the Studio now and a project can say who
 * else has it open. It also carries a stamp of the open project, so a page learns a colleague changed it without being reloaded.
 *   - a person is the sign-in, never a display name: two tabs are one person, and the key (or its hash) is never sent to anyone;
 *   - a tester link limited to named clients sees only the people working in those clients, and must say which client it asks for;
 *   - a request with no sign-in is not recorded; a person who leaves is gone at once, and a closed laptop after 90 seconds.
 * Providers MOCKED: nothing is spent.
 * Run: node --experimental-sqlite tests/studio-here-worker.mjs */
import { workerEnv, suite, eq, ok } from './worker-env.mjs';
const T = suite('studio-here-worker (who is in the Studio now, per sign-in; scoped links see their own clients; the project stamp)');
const w = await workerEnv({
  keys: { 'full-key': { n: 'Hesh', r: 'full' }, 'kai-key-0001': { n: 'Kai', r: 'full' }, 'read-key': { n: 'Steve', r: 'read' } },
  env: { ANTHROPIC_API_KEY: 'test', GEMINI_KEY: 'g', AXIOM_GUEST_KEYS: JSON.stringify({ 'guest-mca-00001': { n: 'Laura', r: 'full', ns: ['mca'], until: '2999-01-01' }, 'guest-any-00001': { n: 'Marian', r: 'full', until: '2999-01-01' } }) },
});
const call = (m, p, b, k) => w.call(m, p, b, k === undefined ? 'full-key' : k);
const here = (q, k) => call('GET', '/studio/here?' + q, null, k);
const names = r => (r.body.here || []).map(x => x.name).sort();
const age = (name, ms) => w.env.MIND_DB.prepare('UPDATE studio_presence SET seen=seen-? WHERE name=?').bind(ms, name).run();

for (const ns of ['mca', 'nationals']) await call('POST', '/brand/kit', { ns, name: ns === 'mca' ? 'Minerals Council of Australia' : 'The Nationals', palette: { primary: '#0E6A6E' }, campaigns: [{ id: 'national', name: 'National' }] });
const mk = async (ns, title) => (await call('POST', '/studio/project', { ns, campaign: 'national', title, brief: { objective: 'o', message: 'm', channels: ['instagram'], deliverable: 'copy' } })).body.id;
const P = await mk('mca', 'Fuel tax credits response'); const PN = await mk('nationals', 'Regional roads');
ok(P && PN, 'two projects, two clients');

await T.t('a heartbeat says who you are and who else is here: yourself never listed, a colleague listed by name and role once they have been seen', async () => {
  const h1 = await here('ns=mca'); eq(h1.status, 200, JSON.stringify(h1.body));
  eq([h1.body.me.name, h1.body.me.role, h1.body.me.guest], ['Hesh', 'full', false]); eq(h1.body.here, [], 'alone so far');
  const s1 = await here('ns=mca', 'read-key'); eq(s1.body.me.name, 'Steve'); eq(s1.body.me.role, 'read');
  eq(names(s1), ['Hesh']); eq([s1.body.here[0].role, s1.body.here[0].ns, s1.body.here[0].project], ['full', 'mca', ''], 'in the library of that client');
  const h2 = await here('ns=mca'); eq(names(h2), ['Steve']); eq(h2.body.here[0].role, 'read');
  ok(h2.body.window >= 60 && h2.body.window <= 120, 'the answer says how long a sighting counts: ' + h2.body.window);
});
await T.t('where a person is: the project by its title, the stage, and the piece; the client is read from the project, never taken from the query', async () => {
  await here('ns=mca&project=' + P + '&stage=make');
  let s = await here('ns=mca', 'read-key'); const h = s.body.here.find(x => x.name === 'Hesh');
  eq([h.project, h.title, h.stage, h.ns], [P, 'Fuel tax credits response', 'make', 'mca']);
  // a project of another client named beside ns=mca is recorded under its own client
  await here('ns=mca&project=' + PN + '&stage=brief', 'kai-key-0001');
  s = await here('ns=mca', 'read-key'); const k = s.body.here.find(x => x.name === 'Kai'); eq([k.ns, k.title], ['nationals', 'Regional roads']);
  // an unknown project is not an error for a heartbeat: the person is simply in the library
  const u = await here('ns=mca&project=pnope', 'kai-key-0001'); eq(u.status, 200); s = await here('ns=mca', 'read-key'); eq(s.body.here.find(x => x.name === 'Kai').project, '');
  ok(h.since > 0 && h.seen >= h.since, 'since when, and last seen');
});
await T.t('one person is one entry however many tabs they have open; the key and its hash are never sent', async () => {
  await here('ns=mca&project=' + P + '&stage=ship'); await here('ns=mca');
  const s = await here('ns=mca', 'read-key'); eq(s.body.here.filter(x => x.name === 'Hesh').length, 1);
  const pid = (await w.env.MIND_DB.prepare("SELECT pid FROM studio_presence WHERE name='Hesh'").first()).pid; ok(pid && pid.length > 8, 'the row is keyed on the person: ' + pid);
  ok(s.text.indexOf(pid) < 0 && s.text.indexOf('full-key') < 0, 'neither the key nor its hash is in the answer');
  ok(s.body.here.every(x => x.id && x.id !== pid) && s.body.me.id, 'each person carries an opaque id for the page to key on');
  eq(s.body.here.find(x => x.name === 'Hesh').id, (await here('ns=mca', 'kai-key-0001')).body.here.find(x => x.name === 'Hesh').id, 'the same for every onlooker');
});
await T.t('a sighting lasts 90 seconds; leaving removes the person at once', async () => {
  await here('ns=mca'); await here('ns=mca', 'kai-key-0001');
  await age('Hesh', 60000); eq(names(await here('ns=mca', 'read-key')).indexOf('Hesh') >= 0, true, 'seen a minute ago: still here');
  await age('Hesh', 40000); eq(names(await here('ns=mca', 'read-key')).indexOf('Hesh'), -1, 'not seen for 100 seconds: gone');
  const bye = await here('ns=mca&leave=1', 'kai-key-0001'); eq(bye.status, 200); eq(names(await here('ns=mca', 'read-key')).indexOf('Kai'), -1, 'left');
  await here('ns=mca'); const s = await here('ns=mca', 'read-key'); const h = s.body.here.find(x => x.name === 'Hesh'); ok(h && Date.now() - h.since < 5000, 'back again counts from now');
});
await T.t('a tester link limited to MCA says which client it asks for, sees only the people in MCA, and is shown to the team as a guest', async () => {
  await here('ns=mca&project=' + P + '&stage=make'); await here('ns=nationals&project=' + PN + '&stage=brief', 'kai-key-0001');
  const none = await here('', 'guest-mca-00001'); eq(none.status, 403); eq(none.body.error, 'guest_client_scope');
  const other = await here('ns=nationals', 'guest-mca-00001'); eq(other.status, 403, 'another client is refused, as everywhere');
  const g = await here('ns=mca', 'guest-mca-00001'); eq(g.status, 200, JSON.stringify(g.body)); eq([g.body.me.name, g.body.me.guest], ['Laura', true]);
  eq(names(g), ['Hesh', 'Steve'].filter(n => names(g).indexOf(n) >= 0), 'only people in MCA'); ok(names(g).indexOf('Hesh') >= 0 && names(g).indexOf('Kai') < 0, 'Kai is in another client: ' + names(g));
  ok(g.text.indexOf('Regional roads') < 0, 'and nothing of the other client is said');
  const team = await here('ns=nationals', 'kai-key-0001'); const l = team.body.here.find(x => x.name === 'Laura'); ok(l && l.guest === true && l.ns === 'mca', 'the team sees the tester, marked as a guest: ' + JSON.stringify(l));
  // a tester link with no client limit is a guest who sees the Studio's people as the team does
  const any = await here('ns=mca', 'guest-any-00001'); eq(any.status, 200); ok(names(any).indexOf('Kai') >= 0, 'unlimited tester link: ' + names(any));
});
await T.t('a request with no sign-in is refused and recorded nowhere', async () => {
  const n0 = (await w.env.MIND_DB.prepare('SELECT COUNT(*) n FROM studio_presence').first()).n;
  const r = await here('ns=mca', ''); ok(r.status === 401 || r.status === 403, 'no key: ' + r.status);
  eq((await w.env.MIND_DB.prepare('SELECT COUNT(*) n FROM studio_presence').first()).n, n0);
});
await T.t('the page learns its own name: /auth/me and /studio/status say who the sign-in is', async () => {
  const me = await call('GET', '/auth/me', null, 'kai-key-0001'); eq([me.body.name, me.body.role], ['Kai', 'full']);
  const st = await call('GET', '/studio/status', null, 'guest-mca-00001'); eq([st.body.name, st.body.guest], ['Laura', true]);
});
await T.t('the stamp of the open project: the same from /studio/get and the heartbeat, unchanged while nothing happens, different once a colleague changes the project', async () => {
  const g0 = await call('GET', '/studio/get?id=' + P); ok(g0.body.stamp, 'the project carries its stamp');
  const h0 = await here('ns=mca&project=' + P + '&stage=brief'); eq(h0.body.stamp, g0.body.stamp, 'the heartbeat answers the same stamp');
  eq((await here('ns=mca&project=' + P + '&stage=brief', 'read-key')).body.stamp, g0.body.stamp, 'a heartbeat changes nothing');
  eq((await here('ns=mca')).body.stamp, undefined, 'no project, no stamp');
  const up = await call('POST', '/studio/source', { project: P, kind: 'note', name: 'A note from Kai', text: 'Regional radio picked the story up this morning.' }, 'kai-key-0001'); eq(up.status, 200, JSON.stringify(up.body));
  const h1 = await here('ns=mca&project=' + P + '&stage=brief'); ok(h1.body.stamp && h1.body.stamp !== g0.body.stamp, 'a colleague added a source: the stamp moved');
  eq((await call('GET', '/studio/get?id=' + P)).body.stamp, h1.body.stamp);
  const g1 = await call('GET', '/studio/get?id=' + P); const ed = await call('POST', '/studio/project/update', { id: P, revision: g1.body.revision, patch: { title: 'Fuel tax credits response, v2' } }, 'kai-key-0001'); eq(ed.status, 200, JSON.stringify(ed.body).slice(0, 200));
  const h2 = await here('ns=mca&project=' + P); ok(h2.body.stamp !== h1.body.stamp, 'a renamed project moves it too'); eq((await call('GET', '/studio/get?id=' + P)).body.title, 'Fuel tax credits response, v2');
  if (ed.status === 200) ok((await here('ns=mca&project=' + P)).body.stamp !== h1.body.stamp, 'a renamed project moves it too');
});
T.done();
