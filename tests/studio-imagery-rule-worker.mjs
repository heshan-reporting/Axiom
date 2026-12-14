/* An imagery rule in the client's memory reaches every picture the Studio asks a model for (build p82, 14 December 2026). The
 * owner: "do not use images of wind turbines and add it to the client memory". The rule is taught once for the whole client
 * (POST /brand/teach, kind rule, task any) and is then part of the planner's context and of each of the three image prompts: the
 * photographic background, a planned region, and a finished (Full AI) tile. Another client does not get it; a client made from
 * one of this client's campaigns (POST /brand/split) carries it when it is named to carry.
 *   IR1 the rule is previewed, then written with its reason, and is listed in the client's memory
 *   IR2 it is in the planner's context and in all three image prompts, with and without a campaign
 *   IR3 another client's pictures are not bound by it
 *   IR4 a client split from a campaign carries it into its own image prompts
 * Run: node --experimental-sqlite tests/studio-imagery-rule-worker.mjs */
import { workerEnv, suite, eq, ok } from './worker-env.mjs';
const T = suite('studio-imagery-rule-worker (an imagery rule in client memory reaches every image prompt)');
const w = await workerEnv({ keys: { 'full-key': { n: 'Hesh', r: 'full' } } });
const call = (m, p, b) => w.call(m, p, b, 'full-key'); const X = w.mod.__test;
const RULE = 'Imagery: never show or suggest wind turbines or wind farms in any image, photograph, illustration, background or visual direction. Writing about wind energy in copy is not affected.';
await call('POST', '/brand/kit', { ns: 'mca', name: 'Minerals Council of Australia', voice: 'Plain.', campaigns: [{ id: 'national', name: 'National' }, { id: 'hoof', name: 'Hands Off Our Fuel (Fuel Tax Credit Alliance)' }] });
await call('POST', '/brand/kit', { ns: 'aep', name: 'Australian Energy Producers', voice: 'Plain.' });
const mk = async (ns, campaign) => (await call('POST', '/studio/project', { ns, campaign, title: 'Energy explainer', brief: { objective: 'o', message: 'm', campaignConfirmed: true, campaignMode: campaign ? 'existing' : 'standalone' } })).body.id;
const PM = await mk('mca', ''), PN = await mk('mca', 'national'), PH = await mk('mca', 'hoof'), PA = await mk('aep', '');
const prompts = async id => {
  const p = (await call('GET', '/studio/get?id=' + id)).body; const ctx = await X.stContext(w.env, p, { channels: [] });
  const piece = { headline: 'Energy that works', support: 'Reliable and affordable', visual: 'a wind farm on a ridge at dawn' };
  return { context: ctx.text,
    background: X.stArtPrompt(piece, null, ctx, '1:1', 'panel', null),
    region: X.stRegionPrompt({ medium: 'photography', story: 'Energy in the regions', approach: 'layered' }, { role: 'background', prompt: 'a wind farm on a ridge at dawn' }, piece, ctx, '1:1'),
    finished: X.stFinishedPrompt({ medium: 'photography', story: 'Energy in the regions' }, piece, ctx, '1:1', [], {}) };
};
let WIND = '';
const has = s => /never show or suggest wind turbines or wind farms/.test(s);

await T.t('IR1: the rule is previewed, then written with its reason, and is listed in the client\'s memory', async () => {
  const before = await prompts(PM); ok(!has(before.background) && !has(before.region) && !has(before.finished), 'nothing is taught yet');
  const pre = await call('POST', '/brand/teach', { ns: 'mca', kind: 'rule', proposal: { rule: RULE, task: 'any' } }); eq([pre.status, pre.body.written], [200, false]); eq(pre.body.preview.fix.scope, 'client');
  eq((await call('POST', '/brand/teach', { ns: 'mca', kind: 'rule', proposal: { rule: RULE, task: 'any' }, confirm: true })).body.error, 'reason_required');
  const r = await call('POST', '/brand/teach', { ns: 'mca', kind: 'rule', proposal: { rule: RULE, task: 'any' }, confirm: true, reason: 'the owner, 14 December 2026' }); eq([r.status, r.body.written], [200, true], r.text.slice(0, 300)); WIND = r.body.fix.id;
  const fixes = (await call('GET', '/engine/fixes?ns=mca')).body.fixes || []; const f = fixes.find(x => has(x.rule)); ok(f && f.active && f.task === 'any', JSON.stringify(fixes).slice(0, 300));
});

await T.t('IR2: it is in the planner\'s context and in all three image prompts, with and without a campaign', async () => {
  for (const [id, what] of [[PM, 'no campaign'], [PN, 'the national campaign'], [PH, 'Hands Off Our Fuel']]) {
    const p = await prompts(id);
    for (const k of ['context', 'background', 'region', 'finished']) ok(has(p[k]), what + ': the ' + k + ' carries the rule: ' + p[k].slice(-300));
  }
});

await T.t('IR3: another client\'s pictures are not bound by it', async () => {
  const p = await prompts(PA); for (const k of ['context', 'background', 'region', 'finished']) ok(!has(p[k]), 'AEP ' + k + ' is free of the MCA rule');
});

await T.t('IR4: a client split from a campaign carries it into its own image prompts', async () => {
  const s = await call('POST', '/brand/split', { from: 'mca', campaign: 'hoof', to: 'hoof', carry: [WIND], confirm: true, reason: 'the owner, 14 December 2026' }); eq([s.status, s.body.written], [200, true], s.text.slice(0, 300)); eq(s.body.moved.carried, 1);
  const p = await prompts(PH); eq((await call('GET', '/studio/get?id=' + PH)).body.ns, 'hoof');
  for (const k of ['context', 'background', 'region', 'finished']) ok(has(p[k]), 'Hands Off Our Fuel, its own client: the ' + k + ' carries the rule');
  ok(/Hands Off Our Fuel/.test(p.finished) && !/Minerals Council/.test(p.finished + p.background + p.region), 'and its prompts name Hands Off Our Fuel, never the Minerals Council: ' + p.finished.slice(0, 200));
  const still = await prompts(PM); ok(has(still.finished), 'MCA keeps its rule');
});

const res = T.done(); process.exit(res.fail ? 1 : 0);
