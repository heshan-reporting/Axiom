/* Creative Studio speed release (p89), the worker side, providers MOCKED:
 *  - room: a call is sent with room for its effort the first time (low 8,000, medium 20,000, high 40,000, max 64,000); a
 *    cut-off answer is asked for once more with double, never above 64,000; the time limit of one request does not grow
 *  - record: every attempt of a call is kept with its seconds, tokens, how it ended and its speed
 *  - fast mode: off unless STUDIO_FAST names the step; a refused fast request runs at normal speed inside the same call
 *  - a brief's files are read together, in order
 * Run: node --experimental-sqlite tests/studio-speed-worker.mjs */
import { workerEnv, suite, eq, ok } from './worker-env.mjs';
import { answerFor } from './studio-answers.mjs';
import { pngB64 } from './png.mjs';

const T = suite('studio-speed-worker (room for the answer, the attempt record, fast mode as a switch, files read together)');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const w = await workerEnv({ env: { ANTHROPIC_API_KEY: 'test', GEMINI_KEY: 'g', STUDIO_INSPECT: '0' } });
const call = (m, p, b, k) => w.call(m, p, b, k || 'full-key');
const X = w.mod.__test;
const FILE_ERROR_TODAY = 'image: the picture could not be read (not retried: not a transient failure)';

/* Claude: every request body is kept. `cut.queue` gives the stop reason of the next answers (default end_turn); `hook.fn`
   may answer a request itself (a refusal, a delay); `stream.plan` answers as a server-sent event stream */
const anth = { calls: [] }; const cut = { queue: [] }; const hook = { fn: null }; const stream = { plan: null };
const STRATEGY = { problem: 'p', audience: { who: 'w', now: 'n', wanted: 'x', insight: 'i' }, idea: 'It is a road tax refund', proposition: 'p', proof: [], tone: 't', avoid: [], risks: [], measures: [], questions: [] };
const usage = { fn: body => ({ input_tokens: 10, output_tokens: 10 }) };
w.answer(/api\.anthropic\.com\/v1\/messages/, async (u, init) => {
  const body = JSON.parse(init.body); anth.calls.push(body);
  if (hook.fn) { const r = await hook.fn(body); if (r) return r; }
  if (stream.plan) {
    const plan = stream.plan;
    return new Response(new ReadableStream({ async start(c) { for (const s of plan) { if (s.wait) await sleep(s.wait); try { c.enqueue(new TextEncoder().encode(s.bytes)); } catch (e) { return; } } try { c.close(); } catch (e) {} } }), { status: 200, headers: { 'Content-Type': 'text/event-stream; charset=utf-8' } });
  }
  const stop = cut.queue.shift() || 'end_turn'; const sys = String(body.system || '');
  const text = stop === 'max_tokens' ? '{"problem":"cut of' : JSON.stringify(/creative strategist/.test(sys) ? STRATEGY : { hello: 1 });
  return new Response(JSON.stringify({ content: [{ type: 'text', text }], stop_reason: stop, model: body.model, usage: usage.fn(body) }), { status: 200, headers: { 'Content-Type': 'application/json' } });
});
const frame = (type, data) => 'event: ' + type + '\ndata: ' + JSON.stringify(Object.assign({ type }, data || {})) + '\n\n';
const START = frame('message_start', { message: { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], usage: { input_tokens: 120, output_tokens: 1 } } });
const textBlock = (i, pieces) => [frame('content_block_start', { index: i, content_block: { type: 'text', text: '' } })].concat(pieces.map(t => frame('content_block_delta', { index: i, delta: { type: 'text_delta', text: t } })), [frame('content_block_stop', { index: i })]);
const END = out => [frame('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: out || 42 } }), frame('message_stop', {})];
const steps = (frames, wait) => frames.map(f => ({ bytes: f, wait: wait == null ? 5 : wait }));
const mkLog = over => { const lines = []; const f = async (lvl, t) => { lines.push([lvl, t]); }; f.lines = lines; f.phase = async () => true; f.lease = async () => true; f.fence = async () => {}; f.compiled = []; return Object.assign(f, over || {}); };
const claude = o => X.stClaude(w.env, Object.assign({ role: 'extract', system: 'Answer in JSON.', user: 'Say hello.', maxTok: 1000 }, o || {}));
const run = async job => { let j = job; for (let i = 0; i < 5 && (j.state === 'queued' || j.state === 'running'); i++) j = (await call('POST', '/studio/job/step', { id: j.id })).body.job; return j; };

await call('POST', '/brand/kit', { ns: 'mca', name: 'MCA', palette: { primary: '#0E6A6E' }, campaigns: [{ id: 'national', name: 'Australian mining', logoPolicy: 'none' }] });
const P = (await call('POST', '/studio/project', { ns: 'mca', campaign: 'national', title: 'Speed', brief: { objective: 'o', message: 'm' } })).body.id;
const runStrategy = async () => run((await call('POST', '/studio/job', { project: P, stage: 'strategy', input: { instruction: 'draft it' }, idem: 'st:' + Math.random() })).body.job);

/* ------------------------------------------------------------------------------------------------ 1. room for the answer */
await T.t('the room is the larger of what the step asks and the floor for its effort; the time limit of one request does not grow with it', async () => {
  const R = X.stRoom, C = X.stCapMs;
  eq([R('low', 1000), R('medium', 10000), R('high', 16000), R('max', 100), R('high', 50000), R('odd', 1)], [8000, 20000, 40000, 64000, 50000, 20000]);
  eq([C({}, 16000, 0), C({}, 40000, 0), C({}, 64000, 0), C({}, 40000, 1500000), C({ STUDIO_STREAM_MAX_MS: '5000' }, 40000, 0)], [640000, 1280000, 1280000, 1500000, 5000]);
});
await T.t('a high-effort call is sent with 40,000 tokens of room the first time', async () => {
  anth.calls.length = 0; await claude({ role: 'creative', effort: 'high', maxTok: 16000 });
  eq(anth.calls.map(b => b.max_tokens), [40000]);
});
await T.t('cut off at 40,000: asked once more with 64,000, never more', async () => {
  cut.queue = ['max_tokens', 'end_turn']; anth.calls.length = 0;
  await claude({ role: 'creative', effort: 'high', maxTok: 16000 });
  eq(anth.calls.map(b => b.max_tokens), [40000, 64000]);
});
await T.t('cut off when the room is already 64,000: a failure at once, no second request', async () => {
  cut.queue = ['max_tokens']; anth.calls.length = 0; let err = '';
  try { await claude({ role: 'creative', effort: 'max', maxTok: 1000 }); } catch (e) { err = e.message; }
  ok(/answer_truncated/.test(err) && /not retried/.test(err), err); eq(anth.calls.length, 1); cut.queue = [];
});

/* --------------------------------------------------------------------------------------- 2. a record of every attempt */
await T.t('a call that ran twice keeps both attempts, with seconds, tokens and how each ended', async () => {
  cut.queue = ['max_tokens', 'end_turn']; const log = mkLog();
  await claude({ role: 'creative', effort: 'high', maxTok: 16000, log });
  const rec = log.compiled[0];
  eq(rec.attempts.map(a => [a.maxTok, a.stop, a.speed]), [[40000, 'max_tokens', 'standard'], [64000, 'end_turn', 'standard']]);
  ok(rec.attempts.every(a => a.ms >= 0 && a.out === 10), JSON.stringify(rec.attempts));
  eq(rec.totalMs, rec.attempts[0].ms + rec.attempts[1].ms); eq(rec.truncatedFirst, 40000); eq(rec.ms, rec.attempts[1].ms);
});
await T.t('a streamed answer leaves seconds on its attempt too', async () => {
  stream.plan = steps([START].concat(textBlock(0, ['{"a":', '1}']), END(42)), 20); const log = mkLog();
  await claude({ role: 'creative', effort: 'medium', log }); stream.plan = null;
  const a = log.compiled[0].attempts; eq(a.length, 1); ok(a[0].ms >= 40 && a[0].out === 42 && a[0].stop === 'end_turn', JSON.stringify(a));
});
await T.t('a request the API answers with an error is an attempt too, named by its error', async () => {
  hook.fn = async () => new Response(JSON.stringify({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }), { status: 529, headers: { 'Content-Type': 'application/json' } });
  const log = mkLog(); let err = ''; try { await claude({ role: 'creative', effort: 'medium', log }); } catch (e) { err = e.message; } hook.fn = null;
  ok(/overloaded/.test(err), err); eq(log.compiled[0].attempts.map(a => [a.stop, a.out]), [['overloaded_error', null]]);
});
await T.t('the job\'s record of its model calls carries the attempts', async () => {
  cut.queue = ['max_tokens', 'end_turn']; const j = await runStrategy(); eq(j.state, 'done', j.error);
  const c = (await call('GET', '/studio/compiled?job=' + j.id)).body; const rec = (c.calls || [])[0];
  eq((rec.attempts || []).map(a => [a.maxTok, a.stop]), [[40000, 'max_tokens'], [64000, 'end_turn']]);
});

/* ------------------------------------------------------------------------------------------- 3. fast mode as a switch */
const fastUsage = body => Object.assign({ input_tokens: 10, output_tokens: 10 }, body.speed === 'fast' ? { speed: 'fast' } : {});
const refuse = (status, type, message) => new Response(JSON.stringify({ type: 'error', error: { type, message } }), { status, headers: { 'Content-Type': 'application/json' } });
const budget = async () => (await call('GET', '/studio/status')).body.budget;
const recOf = async j => ((await call('GET', '/studio/compiled?job=' + j.id)).body.calls || [])[0];
await T.t('the setting is read loosely and never throws', async () => {
  eq(X.stFastSteps({ STUDIO_FAST: ' Analyse, COPY ,nonsense,' }), ['analyse', 'copy']);
  eq(X.stFastSteps({ STUDIO_FAST: 'ALL' }), ['all']); eq(X.stFastSteps({}), []); eq(X.stFastSteps({ STUDIO_FAST: '' }), []); eq(X.stFastSteps({ STUDIO_FAST: 42 }), []); eq(X.stFastSteps(null), []);
  eq([X.stFastWanted({ STUDIO_FAST: 'analyse' }, 'claude-opus-5-5', 'analyse'), X.stFastWanted({ STUDIO_FAST: 'analyse' }, 'claude-opus-5-5', 'copy'), X.stFastWanted({ STUDIO_FAST: 'all' }, 'claude-sonnet-5-5', 'analyse'), X.stFastWanted({ STUDIO_FAST: 'all' }, 'claude-opus-5-5', ''), X.stFastWanted({ STUDIO_FAST: 'all' }, 'claude-opus-5-5', 'strategy')], [true, false, false, false, true]);
});
await T.t('switch off: no request carries a speed, and the status says no step is fast', async () => {
  delete w.env.STUDIO_FAST; anth.calls.length = 0; const j = await runStrategy(); eq(j.state, 'done', j.error);
  ok(anth.calls.length >= 1 && anth.calls.every(b => !('speed' in b)), JSON.stringify(anth.calls.map(b => b.speed)));
  eq((await recOf(j)).attempts.map(a => a.speed), ['standard']);
  const f = (await budget()).fast; eq([f.steps, f.models, f.today], [[], ['claude-opus-5-5'], { calls: 0, in: 0, out: 0, refused: 0 }]);
});
await T.t('switch on for strategy: the job\'s call asks for fast and nothing else changes, the record says fast, the day\'s fast usage counts it', async () => {
  delete w.env.STUDIO_FAST; anth.calls.length = 0; await runStrategy(); const plain = anth.calls[0];
  w.env.STUDIO_FAST = 'strategy'; usage.fn = fastUsage; anth.calls.length = 0; const j = await runStrategy(); eq(j.state, 'done', j.error);
  eq(anth.calls.map(b => b.speed), ['fast']);
  const strip = b => { const c = Object.assign({}, b); delete c.speed; c.messages = '(same)'; return c; };
  eq(strip(anth.calls[0]), strip(plain), 'the request is the same but for the speed');
  eq((await recOf(j)).attempts.map(a => [a.speed, a.stop]), [['fast', 'end_turn']]);
  eq((await budget()).fast, { steps: ['strategy'], models: ['claude-opus-5-5'], today: { calls: 1, in: 10, out: 10, refused: 0 } });
});
await T.t('fast refused with 429: the same call runs at normal speed at once, the job is done on its first attempt, and one model call is counted', async () => {
  w.env.STUDIO_FAST = 'strategy'; usage.fn = fastUsage; const b0 = await budget();
  hook.fn = async body => body.speed === 'fast' ? refuse(429, 'rate_limit_error', 'This request would exceed the rate limit for fast mode') : null;
  anth.calls.length = 0; const j = await runStrategy(); hook.fn = null;
  eq([j.state, j.attempts], ['done', 1], j.error); eq(anth.calls.map(b => b.speed || 'standard'), ['fast', 'standard']);
  const b1 = await budget(); eq(b1.used - b0.used, 1, 'one model call counted'); eq(b1.fast.today.refused - b0.fast.today.refused, 1); eq(b1.fast.today.calls, b0.fast.today.calls, 'no fast call counted');
  ok(j.progress.lines.some(l => /fast mode was not available \(429: This request would exceed the rate limit for fast mode\); ran at normal speed/.test(l.text)), JSON.stringify(j.progress.lines.map(l => l.text)));
  eq((await recOf(j)).attempts.map(a => [a.speed, a.stop]), [['fast', 'fast_refused'], ['standard', 'end_turn']]);
});
await T.t('fast refused with 529 (no capacity), and with 400 naming the speed: the same fallback', async () => {
  for (const [status, type, message] of [[529, 'overloaded_error', 'Overloaded'], [400, 'invalid_request_error', 'speed: fast mode is not available for this organization']]) {
    hook.fn = async body => body.speed === 'fast' ? refuse(status, type, message) : null;
    anth.calls.length = 0; const j = await runStrategy(); hook.fn = null;
    eq([j.state, j.attempts, anth.calls.map(b => b.speed || 'standard')], ['done', 1, ['fast', 'standard']], status + ' ' + j.error);
  }
});
await T.t('a 400 that is not about speed surfaces as it does today: one request, the job fails with that message', async () => {
  hook.fn = async () => refuse(400, 'invalid_request_error', 'messages: at least one message is required');
  anth.calls.length = 0; const j = await runStrategy(); hook.fn = null;
  eq(anth.calls.length, 1); eq(j.state, 'failed'); ok(/at least one message is required/.test(j.error), j.error);
  delete w.env.STUDIO_FAST; hook.fn = async () => refuse(400, 'invalid_request_error', 'messages: at least one message is required');
  const j0 = await runStrategy(); hook.fn = null; w.env.STUDIO_FAST = 'strategy'; eq(j.error, j0.error, 'the same words as with the switch off');
});
await T.t('refused, then cut off at normal speed: asked again and finished, every refusal answered at normal speed', async () => {
  hook.fn = async body => body.speed === 'fast' ? refuse(429, 'rate_limit_error', 'fast mode rate limit') : null; cut.queue = ['max_tokens', 'end_turn'];
  anth.calls.length = 0; const j = await runStrategy(); hook.fn = null;
  eq(anth.calls.map(b => [b.speed || 'standard', b.max_tokens]), [['fast', 40000], ['standard', 40000], ['fast', 64000], ['standard', 64000]]); eq([j.state, j.attempts], ['done', 1], j.error);
});
await T.t('a call outside a job is never fast, and neither is the reading model', async () => {
  w.env.STUDIO_FAST = 'all'; anth.calls.length = 0; await claude({ role: 'creative', effort: 'high' }); await claude({ role: 'extract' });
  ok(anth.calls.every(b => !('speed' in b)), JSON.stringify(anth.calls.map(b => b.speed))); delete w.env.STUDIO_FAST; usage.fn = () => ({ input_tokens: 10, output_tokens: 10 });
});

/* ------------------------------------------------------------------------------------- 5. a brief's files read together */
await T.t('the pool keeps order, never runs more than its limit, and reports the first failure after the running ones settle', async () => {
  let live = 0, peak = 0; const P5 = X.stPool;
  const out = await P5([30, 10, 20, 5, 15], 2, async (ms, i) => { live++; peak = Math.max(peak, live); await sleep(ms); live--; return i; });
  eq(out, [0, 1, 2, 3, 4]); eq(peak, 2); eq(await P5([], 4, async () => 1), []);
  let err = '', ran = []; try { await P5([1, 2, 3, 4, 5, 6], 2, async n => { ran.push(n); await sleep(10); if (n === 2 || n === 1) throw new Error('item ' + n); return n; }); } catch (e) { err = e.message; }
  eq(err, 'item 1', 'the failure of the earliest item is the one reported'); ok(live === 0 && ran.length <= 3, 'nothing new started after a failure: ' + ran);
});
/* three screenshots on one brief; each reading takes 400 ms and says which file it read (by the picture's bytes) */
const PNGS = [0x21, 0x42, 0x63].map(f => pngB64(16, 16, { fill: f }));
const reads = { spans: [], fail: -1 };
const briefWithFiles = async () => {
  const pid = (await call('POST', '/studio/project', { ns: 'mca', campaign: 'national', title: 'Files ' + Math.random(), brief: {} })).body.id; const ids = [];
  for (let i = 0; i < 3; i++) { const r = await call('POST', '/studio/source', { project: pid, name: 'shot' + (i + 1) + '.png', fileB64: PNGS[i], mime: 'image/png' }); eq(r.status, 200, JSON.stringify(r.body)); ids.push(r.body.id); }
  return { pid, ids };
};
const fileHook = async body => {
  const sys = String(body.system || ''); const c0 = body.messages[0].content; const user = typeof c0 === 'string' ? c0 : c0.filter(x => x.type === 'text').map(x => x.text).join('');
  const reply = (obj, status) => new Response(JSON.stringify(status ? obj : { content: [{ type: 'text', text: JSON.stringify(obj) }], stop_reason: 'end_turn', model: body.model, usage: { input_tokens: 10, output_tokens: 10 } }), { status: status || 200, headers: { 'Content-Type': 'application/json' } });
  if (!/You read an uploaded/.test(sys)) return reply(answerFor(sys, user));
  const img = (Array.isArray(c0) ? c0 : []).find(x => x.type === 'image'); const n = PNGS.indexOf(img && img.source && img.source.data);
  const sp = { n, start: Date.now(), end: 0 }; reads.spans.push(sp); await sleep(400); sp.end = Date.now();
  if (n === reads.fail) return reply({ type: 'error', error: { type: 'invalid_request_error', message: 'image: the picture could not be read' } }, 400);
  return reply({ name: 'File ' + (n + 1), kind: 'social post', paragraphs: ['File ' + (n + 1) + ' says the fuel tax credit is a subsidy for miners.', 'File ' + (n + 1) + ' second paragraph about regional jobs.'] });
};
const analyseFiles = async f => run((await call('POST', '/studio/job', { project: f.pid, stage: 'analyse', input: { sources: f.ids, kind: 'mixed' }, idem: 'an:' + Math.random() })).body.job);
await T.t('three unread files are read together, and the paragraphs keep the order of the sources', async () => {
  hook.fn = fileHook; reads.spans = []; reads.fail = -1; anth.calls.length = 0; const f = await briefWithFiles(); const j = await analyseFiles(f); hook.fn = null;
  eq(j.state, 'done', j.error); eq(reads.spans.map(x => x.n).sort(), [0, 1, 2]);
  ok(Math.max(...reads.spans.map(x => x.start)) < Math.min(...reads.spans.map(x => x.end)), 'all three readings were in flight at once: ' + JSON.stringify(reads.spans.map(x => [x.n, x.start - reads.spans[0].start, x.end - reads.spans[0].start])));
  const an = anth.calls.find(b => /strategy lead of an Australian/.test(String(b.system))); const text = an.messages[0].content.filter(x => x.type === 'text').map(x => x.text).join('');
  const order = (text.match(/\[P\d+\] File \d/g) || []).map(x => x.replace(/\[P(\d+)\] File (\d)/, '$1:$2'));
  eq(order, ['1:1', '2:1', '3:2', '4:2', '5:3', '6:3'], 'P1.. follow the sources in order');
  eq(an.messages[0].content.filter(x => x.type === 'image').map(x => PNGS.indexOf(x.source.data)), [0, 1, 2], 'the pictures are shown in source order');
});
await T.t('one unreadable file among three: the job ends with the error it gives today', async () => {
  hook.fn = fileHook; reads.spans = []; reads.fail = 1; const f = await briefWithFiles(); const j = await analyseFiles(f); hook.fn = null; reads.fail = -1;
  eq(j.state, 'failed'); eq(j.error, FILE_ERROR_TODAY);
});
await T.t('the client knowledge lookup starts while the client context is still loading, not after it', async () => {
  const ev = []; const kv = w.env.AXIOM_KV, ai = w.env.AI, vec = w.env.MIND_VECTORS; const kvGet = kv.get, aiRun = ai.run, vq = vec.query;
  kv.get = async k => { ev.push(['kv+', Date.now(), k]); await sleep(40); const v = await kvGet(k); ev.push(['kv-', Date.now(), k]); return v; };
  ai.run = async (...a) => { ev.push(['know+', Date.now()]); await sleep(200); return aiRun(...a); };
  vec.query = async (...a) => { ev.push(['know+', Date.now()]); return vq(...a); };
  let tModel = 0; hook.fn = async body => { if (/strategy lead of an Australian/.test(String(body.system)) && !tModel) tModel = Date.now(); const sys = String(body.system || ''); const c0 = body.messages[0].content; const user = typeof c0 === 'string' ? c0 : c0.filter(x => x.type === 'text').map(x => x.text).join(''); return new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(answerFor(sys, user)) }], stop_reason: 'end_turn', model: body.model, usage: { input_tokens: 10, output_tokens: 10 } }), { status: 200 }); };
  try {
    const pid = (await call('POST', '/studio/project', { ns: 'mca', campaign: 'national', title: 'Context ' + Math.random(), brief: {} })).body.id;
    const sid = (await call('POST', '/studio/source', { project: pid, name: 'note', text: 'Fuel tax credits are under attack: a crossbencher called the credit a subsidy for miners.\n\nPlease respond this week.' })).body.id;
    ev.length = 0; const j = await run((await call('POST', '/studio/job', { project: pid, stage: 'analyse', input: { sources: [sid] }, idem: 'cx:' + Math.random() })).body.job); eq(j.state, 'done', j.error);
  } finally { kv.get = kvGet; ai.run = aiRun; vec.query = vq; hook.fn = null; }
  if (process.env.SPEED_DEBUG) console.log(ev.filter(e => e[1] <= tModel).map(e => e[0] + ' ' + (e[1] - ev[0][1]) + ' ' + String(e[2] || '').slice(0, 40)).join('\n'));
  const know = ev.filter(e => e[0] === 'know+' && e[1] <= tModel).map(e => e[1]); const ctxEnds = ev.filter(e => e[0] === 'kv-' && e[1] <= tModel && /^brand_/.test(e[2])).map(e => e[1]);   // the client's kit is what the context load reads
  ok(know.length && ctxEnds.length, 'both the knowledge lookup and the context load were seen: ' + know.length + ', ' + ctxEnds.length);
  ok(Math.min(...know) < Math.max(...ctxEnds), 'the lookup began ' + (Math.min(...know) - Math.max(...ctxEnds)) + ' ms after the context finished loading');
});

await T.t('large files are not all read at once: 5 MB files one at a time, 3 MB files two at a time', async () => {
  const docs = w.env.MIND_DOCS; const head0 = docs.head;
  try {
    for (const [mb, want] of [[5, 1], [3, 2]]) {
      docs.head = async () => ({ size: mb * 1048576 });
      hook.fn = fileHook; reads.spans = []; reads.fail = -1; const f = await briefWithFiles(); const j = await analyseFiles(f); hook.fn = null;
      eq(j.state, 'done', j.error); const sp = reads.spans; eq(sp.length, 3);
      eq(Math.max(...sp.map(x => sp.filter(y => y.start <= x.start && x.start < y.end).length)), want, mb + ' MB each: ' + JSON.stringify(sp.map(x => [x.n, x.start - sp[0].start, x.end - sp[0].start])));
    }
    docs.head = async () => { throw new Error('storage would not say'); };
    hook.fn = fileHook; reads.spans = []; const f = await briefWithFiles(); const j = await analyseFiles(f); hook.fn = null; eq(j.state, 'done', j.error);
    const sp = reads.spans; eq(Math.max(...sp.map(x => sp.filter(y => y.start <= x.start && x.start < y.end).length)), 1, 'a size that cannot be learned is treated as large');
  } finally { docs.head = head0; hook.fn = null; }
});

T.done(); w.restore();
