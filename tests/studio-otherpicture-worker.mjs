/* A correction to the picture is applied only to the picture it was written for (build p85). Providers MOCKED; no model call.
 *
 * The 15 December 2026 report, the Creative Partner's half. Five Full AI variations were painted. The review read the first to
 * land and offered one correction for it ("Remove the CAT badge ... on the haul truck"). The person picked variation 3, a
 * different painting with no haul truck in it, and pressed "Apply the correction to the current version anyway". The worker
 * sent that instruction to the image model as an edit of variation 3: one paid render, for a fault that painting never had.
 * "Apply anyway" exists for a review that judged an earlier state of the same piece; it was never meant to carry an edit of
 * one picture onto another.
 *
 *   OP1 an edit written for one painting is refused on another, forced or not, and nothing is queued or recorded
 *   OP2 the same on an editable piece whose photograph has been replaced since the review
 *   OP3 what is unchanged: the same picture on a later version (a variation picked, a caption edited) still takes the
 *       correction when forced, and a correction to the layout or the words is forced as before
 * Run: node --experimental-sqlite tests/studio-otherpicture-worker.mjs */
import { workerEnv, suite, eq, ok } from './worker-env.mjs';
import { pngB64 } from './png.mjs';
const T = suite('studio-otherpicture-worker (a picture\'s correction stays with that picture)');
const w = await workerEnv({ keys: { 'staff-key': { n: 'Jo', r: 'full' } }, env: { ANTHROPIC_API_KEY: 'test', GEMINI_KEY: 'g' } });
const St = (m, p, b) => w.call(m, p, b, 'staff-key');
// p86: a painted piece is corrected as a whole, so the client's mark file has to be there, as it is for a real client
await St('POST', '/brand/kit', { ns: 'mca', name: 'Minerals Council of Australia', palette: { primary: '#0E6A6E' }, campaigns: [], facts: [], logoB64: pngB64(16, 16, { fill: 0x11 }), logoMime: 'image/png' });
const db = w.env.MIND_DB.db;
const PLAN = { v: 5, format: '1:1', stage: { w: 1080, h: 1080 }, approach: 'artwork', finished: true, layers: [], baked: ['headline', 'support', 'logo'], image: { x: 0, y: 0, w: 100, h: 84 }, palette: { primary: '#0E6A6E' }, regions: [{ id: 'bg', role: 'background', x: 0, y: 0, w: 100, h: 84, prompt: 'A worker at dawn' }] };
const EDITABLE = { v: 4, stage: { w: 1080, h: 1080 }, bg: '#0E6A6E', layers: [{ id: 'headline', type: 'text', role: 'headline', x: 6, y: 10, w: 80, h: 30, size: 6, weight: 700, color: '#FFFFFF' }] };
let n = 0;
/** A piece with one version; more are filed straight into the table, each with the picture it holds. */
async function piece(mode, layout) {
  const P = ((await St('POST', '/studio/project', { ns: 'mca', title: 'Other picture ' + (++n), brief: { objective: 'o' } })).body || {}); const pid = (P.project || P).id;
  const A = (await St('POST', '/studio/asset', { project: pid, family: 'F', channel: 'facebook', format: '1:1', title: 'Facebook post', copy: { headline: 'Your next chapter' }, mode: 'composition', layout: EDITABLE })).body.asset;
  const base = db.prepare('SELECT * FROM studio_versions WHERE id=?').get(A.current);
  const file = (id, key, at) => { db.prepare('INSERT INTO studio_versions(id,asset,project,parent,kind,note,copy,layout,image,mode,checks,context,restored_from,who,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id, A.id, pid, base.id, 'render', 'painted', base.copy, JSON.stringify(layout), JSON.stringify({ key, url: '/studio/file?key=' + encodeURIComponent(key), model: 'gemini-3-pro-image', size: '2K' }), mode, '[]', '{}', '', 'studio', at); };
  const point = id => db.prepare('UPDATE studio_assets SET current=?, revision=revision+1 WHERE id=?').run(id, A.id);
  const review = (eid, version, fix) => db.prepare('INSERT INTO studio_events(project,kind,data,who,created) VALUES(?,?,?,?,?)').run(pid, 'inspection', JSON.stringify({ eid, asset: A.id, version, round: 1, verdict: 'fix', fix }), 'studio', Date.now());
  const jobs = () => db.prepare('SELECT stage, input FROM studio_jobs WHERE project=?').all(pid);
  const applied = () => db.prepare("SELECT COUNT(*) AS n FROM studio_events WHERE project=? AND kind='inspection_applied'").get(pid).n;
  return { pid, A, file, point, review, jobs, applied };
}
const TRUCK = { kind: 'edit', instruction: 'Remove the CAT badge on the haul truck', keeps: 'Everything else', element: 'image', layers: [] };

await T.t('OP1 an edit written for one painting is refused on another, forced or not; nothing is queued, nothing recorded', async () => {
  const x = await piece('finished', PLAN); const t0 = Date.now();
  x.file('vvariation1', 'studio/' + x.pid + '/' + x.A.id + '/one.png', t0 + 1); x.file('vvariation3', 'studio/' + x.pid + '/' + x.A.id + '/three.png', t0 + 2);
  x.review('evtruck', 'vvariation1', TRUCK); x.point('vvariation3');
  const plain = await St('POST', '/studio/inspection/apply', { project: x.pid, eid: 'evtruck' }); eq(plain.status, 409, JSON.stringify(plain.body).slice(0, 200));
  const forced = await St('POST', '/studio/inspection/apply', { project: x.pid, eid: 'evtruck', force: true });
  eq(forced.status, 409, 'forcing it does not carry the edit onto another picture: ' + JSON.stringify(forced.body).slice(0, 200)); eq(forced.body.error, 'other_picture');
  ok(/another picture/i.test(forced.body.detail) && /review/i.test(forced.body.detail) && /nothing was spent/i.test(forced.body.detail), 'the answer says why and what to do: ' + forced.body.detail);
  eq(x.jobs().filter(j => j.stage === 'render').length, 0, 'no render was queued'); eq(x.applied(), 0, 'and the correction is not recorded as applied, so the right picture can still take it');
});

await T.t('OP2 the same on an editable piece whose photograph was replaced since the review', async () => {
  const x = await piece('composition', EDITABLE); const t0 = Date.now();
  x.file('vphoto1', 'studio/' + x.pid + '/' + x.A.id + '/a.png', t0 + 1); x.file('vphoto2', 'studio/' + x.pid + '/' + x.A.id + '/b.png', t0 + 2);
  x.review('evphoto', 'vphoto1', TRUCK); x.point('vphoto2');
  const forced = await St('POST', '/studio/inspection/apply', { project: x.pid, eid: 'evphoto', force: true }); eq(forced.status, 409, JSON.stringify(forced.body).slice(0, 200)); eq(forced.body.error, 'other_picture');
  eq(x.jobs().filter(j => j.stage === 'render').length, 0, 'no render was queued');
});

await T.t('OP3 unchanged: the same picture on a later version still takes the correction when forced; a layout or copy correction is forced as before', async () => {
  // a variation picked is a new version holding the same picture as the one the review read
  const x = await piece('finished', PLAN); const t0 = Date.now(); const key = 'studio/' + x.pid + '/' + x.A.id + '/one.png';
  x.file('vread', key, t0 + 1); x.file('vpicked', key, t0 + 2); x.review('evsame', 'vread', TRUCK); x.point('vpicked');
  const stale = await St('POST', '/studio/inspection/apply', { project: x.pid, eid: 'evsame' }); eq(stale.status, 409); eq(stale.body.error, 'stale', 'an earlier version is still said, and asked about');
  const forced = await St('POST', '/studio/inspection/apply', { project: x.pid, eid: 'evsame', force: true }); eq(forced.status, 200, JSON.stringify(forced.body).slice(0, 200));
  const rj = x.jobs().filter(j => j.stage === 'render'); eq(rj.length, 1, 'one render, for the picture the correction was written for'); ok(/CAT badge/.test(rj[0].input), 'carrying the instruction');
  // a correction to the layout does not depend on which photograph is behind it
  const y = await piece('composition', EDITABLE); const t1 = Date.now();
  y.file('vlay1', 'studio/' + y.pid + '/' + y.A.id + '/a.png', t1 + 1); y.file('vlay2', 'studio/' + y.pid + '/' + y.A.id + '/b.png', t1 + 2);
  y.review('evlay', 'vlay1', { kind: 'design', instruction: 'Move the headline up', layers: [] }); y.point('vlay2');
  const d = await St('POST', '/studio/inspection/apply', { project: y.pid, eid: 'evlay', force: true }); eq(d.status, 200, JSON.stringify(d.body).slice(0, 200)); eq(d.body.kind, 'design');
});

w.restore();
const done = T.done(); process.exit(done.fail ? 1 : 0);
