# Creative Studio Speed Release Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stop the Studio throwing model answers away for lack of room, run pictures and reviews for different pieces together, and add fast mode as an owner switch that is off by default.

**Architecture:** Every Claude call goes through one worker function, `stClaude`; the room, the attempt record and the fast switch all live there. The page's `pump` loop becomes a bounded pool for `render` and `inspect` jobs. The opening read loads its inputs concurrently. No prompt changes.

**Tech Stack:** Cloudflare Worker (one file, plain JS, D1 + KV), Preact + htm page in `docs/`, Node test harnesses (`tests/worker-env.mjs`, `tests/studio-fixture.mjs` with Playwright), providers mocked.

**Spec:** `design/specs/2026-12-23-studio-speed-design.md`

## Global Constraints

- The worker file is read and edited **only with the Read and Edit tools**. No Bash command may name it. Stage with `git add -u`; view its diff with `git diff -- ':!docs' ':!tests' ':!design'`.
- The worker must stay pure ASCII (`node tests/run.mjs check` enforces it).
- After any change under `docs/`: `node tests/asset-versions.mjs --write`.
- Nothing private goes under `docs/` (GitHub Pages serves it). Plans and specs live in `design/`.
- Work on a new local branch `claude/studio-speed`. **No commit, merge, push or deploy without the owner's word.** The "checkpoint" step of each task runs the tests and stops; it does not commit.
- No billed model call. Every test mocks the providers.
- Single harness: `node --experimental-sqlite tests/<file>` (browser harnesses need the sandbox off). Whole suites: `node tests/run.mjs check`, `node tests/run.mjs backend` (background, sandbox off).
- Exact values: room floors low `8000`, medium `20000`, high `40000`, max `64000`; ask-again ceiling `64000`; at most `4` jobs at once on the page; at most `4` files read at once; setting name `STUDIO_FAST`; fast models list `['claude-opus-5-5']`.
- Never stage the untracked items that are not ours: `.agents/`, `.claude/guide/`, `.claude/launch.json`, `.claude/shots/`, `.claude/worktrees/`, `AGENTS.md`.
- **Spec note.** The spec says a fast call is "recorded at the fast price". The Studio records calls and tokens, never money (`stBudget`, worker line 15585). So fast usage is kept apart (calls, tokens in and out, refusals) and the price is applied by whoever reads it.

## Review Focus

1. `STUDIO_FAST` typed loosely (`" Analyse, COPY "`, `"ALL"`, `"nonsense"`, empty): trimmed, case ignored, unknown names ignored, never throws. Test in Task 3.
2. A 400 from the API that is *not* about speed while fast is on (a bad request): it must surface as the same error as today, not be swallowed by the fallback. Test in Task 3.
3. A fast call that is refused, then cut off at normal speed: the ask-again still happens at normal speed and the job finishes. Test in Task 3.
4. Four queued renders where the provider fails one: the other three finish and their reviews still run. Test in Task 4.
5. A streamed answer (production) and a one-piece answer (most mocks) must both leave seconds on every attempt in the record. Test in Task 2.

---

## File map

| File | Change |
|---|---|
| worker, `stClaude` (lines 15728 to 15855) | room floors, attempt list, fast switch and fallback |
| worker, `stDispatchOpen` (15105 to 15125) | the ticket carries the job's stage |
| worker, `stStatus` / `stBudget` (15557 to 15591) | reports the fast setting and today's fast usage |
| worker, `stAnalyseStage` (16884 to 16913) | files and context loaded together |
| worker, `__test` export | adds `stRoom`, `stFastSteps`, `stFastWanted` |
| `wrangler.toml` (comment block near line 88) | documents `STUDIO_FAST` |
| `docs/studio.js` `pump` (about line 4772), `CompiledList` (2140), inspector mount (5659 to 5665), suggestion scope (3690) | pool, record lines, narrow-window button, layer names |
| `docs/studio-shell.css` (408 to 425) | the narrow-window button's rule |
| `tests/studio-speed-worker.mjs` (new) | Tasks 1, 2, 3, 5 |
| `tests/studio-speed-browser.mjs` (new, port 8899) | Tasks 2 (page line), 4, 6 |
| `tests/studio-fixture.mjs` | one optional hook: `providers.geminiFail` |
| `tests/studio-p22-worker.mjs` line 88 | the doubled-room assertion follows the new ceiling |
| `CREATIVE-STUDIO.md` | section 80 |

New worker harness scaffold: copy the opening of `tests/studio-s23-worker.mjs` (lines 16 to 71: `workerEnv`, the Anthropic answer hook with `anth.calls`, `frame`/`START`/`textBlock`/`END`/`steps`, `mkLog`, `claude`). `__test.stClaude(env, o)` is already exported.

---

### Task 1: Room for the answer

**Files:**
- Modify: worker `stClaude` (line 15745 `floor`, 15746 `rich`, 15833 to 15838 ask-again); worker `__test` export
- Modify: `tests/studio-p22-worker.mjs:88`
- Test: `tests/studio-speed-worker.mjs` (create)

**Interfaces:**
- Produces: `stRoom(effort: string, asked: number): number`, the larger of `asked` and the floor for `effort` (`{ low: 8000, medium: 20000, high: 40000, max: 64000 }`; unknown effort uses `medium`). Exported on `__test`. `ST_ROOM_MAX = 64000`.
- Produces: `stCapMs(env, maxTok: number, timeoutMs: number): number`, the longest one request may run: `Number(env.STUDIO_STREAM_MAX_MS)` when set, else `Math.max(600000, Math.min(1280000, maxTok * 40), timeoutMs || 0)`. It replaces the inline formula at line 15771, so the larger room does not lengthen the time limit past today's 1,280 s. Exported on `__test`; add to the first test: `eq([C({}, 16000, 0), C({}, 40000, 0), C({}, 64000, 0), C({}, 40000, 1500000), C({ STUDIO_STREAM_MAX_MS: '5000' }, 40000, 0)], [640000, 1280000, 1280000, 1500000, 5000])`.

- [ ] **Step 1: Write the failing tests** in `tests/studio-speed-worker.mjs`

```js
await T.t('the room is the larger of what the step asks and the floor for its effort', async () => {
  const R = w.mod.__test.stRoom;
  eq([R('low', 1000), R('medium', 10000), R('high', 16000), R('max', 100), R('high', 50000), R('odd', 1)], [8000, 20000, 40000, 64000, 50000, 20000]);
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
  ok(/answer_truncated/.test(err) && /not retried/.test(err), err); eq(anth.calls.length, 1);
});
```

`cut.queue` is a list the answer hook shifts a `stop_reason` from (default `end_turn`).

- [ ] **Step 2: Run to see them fail**

Run: `node --experimental-sqlite tests/studio-speed-worker.mjs`
Expected: FAIL on `stRoom is not a function`, then on `[16000]` not equal to `[40000]`.

- [ ] **Step 3: Implement.** Add `stRoom` and `ST_ROOM_MAX` above `stClaude`; line 15746 uses `stRoom(effort, base.max_tokens)`; the ask-again uses `Math.min(ST_ROOM_MAX, sent.max_tokens * 2)` and, when that is not larger than `sent.max_tokens`, throws the existing `answer_truncated ... (not retried)` error without a second request. Update the comment at 15741 to say why the floors moved (the 23 December measurements). Export on `__test`.

- [ ] **Step 4: Fix the one older assertion.** `tests/studio-p22-worker.mjs:88`: `calls[0].max >= 40000 && calls[1].max === Math.min(64000, calls[0].max * 2)`.

- [ ] **Step 5: Run**

Run: `node --experimental-sqlite tests/studio-speed-worker.mjs`, `tests/studio-p22-worker.mjs`, `tests/studio-variations-worker.mjs`, `tests/studio-analyse-five-worker.mjs`, `tests/studio-s23-worker.mjs`
Expected: all pass.

- [ ] **Step 6: Checkpoint.** `node tests/run.mjs check` passes. No commit.

### Task 2: An honest record of every attempt

**Files:**
- Modify: worker `stClaude` (`once`, lines 15750 to 15825; `rec`, 15827); `docs/studio.js` `CompiledList` (line 2146)
- Test: `tests/studio-speed-worker.mjs`; `tests/studio-speed-browser.mjs` (create)

**Interfaces:**
- Produces: `rec.attempts: Array<{ maxTok: number, ms: number, out: number|null, stop: string, speed: 'fast'|'standard' }>`, one entry per request `once` sends, in order. `stop` is the stop reason, or the error type when the request failed. `rec.ms` stays the last attempt's seconds (older readers); `rec.totalMs` is the sum. `/studio/compiled` passes `rec` through as it does today.

- [ ] **Step 1: Write the failing tests**

```js
await T.t('a call that ran twice keeps both attempts, with seconds, tokens and how each ended', async () => {
  cut.queue = ['max_tokens', 'end_turn']; const log = mkLog();
  await claude({ role: 'creative', effort: 'high', maxTok: 16000, log });
  const rec = log.compiled[0];
  eq(rec.attempts.map(a => [a.maxTok, a.stop, a.speed]), [[40000, 'max_tokens', 'standard'], [64000, 'end_turn', 'standard']]);
  ok(rec.attempts.every(a => a.ms >= 0 && a.out === 10), JSON.stringify(rec.attempts));
  eq(rec.totalMs, rec.attempts[0].ms + rec.attempts[1].ms); eq(rec.truncatedFirst, 40000);
});
await T.t('a streamed answer leaves seconds on its attempt too', async () => {
  stream.plan = steps([START].concat(textBlock(0, ['{"a":', '1}']), END(42)), 20); const log = mkLog();
  await claude({ role: 'creative', effort: 'medium', log }); stream.plan = null;
  const a = log.compiled[0].attempts; eq(a.length, 1); ok(a[0].ms >= 40 && a[0].out === 42 && a[0].stop === 'end_turn', JSON.stringify(a));
});
```

Browser (`tests/studio-speed-browser.mjs`): a version whose job record holds two attempts shows, in the open "Compiled instructions" entry, text matching `/ran twice: the first was cut off at 40,000 tokens after \d+ s/`.

- [ ] **Step 2: Run to see them fail.** Expected: `rec.attempts` is undefined.

- [ ] **Step 3: Implement.** In `once`, push one entry when the request ends on every path (stream complete, stream failed, one-piece answer, fetch threw); seconds from `counts.t0`. In `CompiledList`, after the line that names the model, add one `ov-dim` line when `c.attempts.length > 1`:
  `ran ${n === 2 ? 'twice' : n + ' times'}: the first was cut off at ${first.maxTok.toLocaleString('en-AU')} tokens after ${Math.round(first.ms / 1000)} s` (only when `first.stop === 'max_tokens'`; otherwise `the first ended as ${first.stop}`).

- [ ] **Step 4: Run.** Both harnesses pass; `node tests/asset-versions.mjs --write`.

- [ ] **Step 5: Checkpoint.** `node tests/run.mjs check`. No commit.

### Task 3: Fast mode as a switch

**Files:**
- Modify: worker `stDispatchOpen` (line 15124 return), `stClaude` (`once` and the record), `stBudget` (15585), `__test`; `wrangler.toml` comment block near line 88; `docs/studio.js` `CompiledList`
- Test: `tests/studio-speed-worker.mjs`

**Interfaces:**
- Consumes: `rec.attempts[].speed` (Task 2).
- Produces:
  - `ST_FAST_MODELS = ['claude-opus-5-5']`.
  - `stFastSteps(env): string[]`: `STUDIO_FAST` split on commas, trimmed, lower-cased, kept only when it is `all` or a member of `ST_STAGES`; `[]` when unset.
  - `stFastWanted(env, model: string, stage: string): boolean`: true when `model` is in `ST_FAST_MODELS` and `stage` is non-empty and the steps hold `all` or `stage`.
  - The ticket from `stDispatchOpen` gains `stage: job.stage`. A call with no ticket (outside a job) is never fast.
  - D1 table `studio_fast_usage(day TEXT PRIMARY KEY, calls INTEGER DEFAULT 0, in_tok INTEGER DEFAULT 0, out_tok INTEGER DEFAULT 0, refused INTEGER DEFAULT 0, updated INTEGER)`, created lazily like `stPersonLedger` (line 15089), day from `auDayKey()`.
  - `stBudget(env)` answer gains `fast: { steps: string[], models: string[], today: { calls, in, out, refused } }`.

**Behaviour inside `once`** (one reserved call, whatever happens):
1. After the ticket is opened, if `stFastWanted(env, body.model, ticket && ticket.stage)` the request body gains `speed: 'fast'`.
2. If that request comes back 429 or 529, or 400 with an error message matching `/speed|fast/i`, the same body without `speed` is sent at once under the same ticket. Log line: `fast mode was not available (<status>: <first 80 chars of the message>); ran at normal speed`. `refused` is counted. The refused request gets its own `rec.attempts` entry with `stop: 'fast_refused'`, `speed: 'fast'`.
3. Any other error is handled exactly as today.
4. The speed recorded for an attempt is `usage.speed` from the answer when present, else what was asked. A fast answer adds its `input_tokens` and `output_tokens` to `studio_fast_usage`.
5. The ask-again after a cut-off goes through `once` again, so the same rules apply.

- [ ] **Step 1: Write the failing tests**

```js
const F = w.mod.__test;
await T.t('the setting is read loosely and never throws', async () => {
  eq(F.stFastSteps({ STUDIO_FAST: ' Analyse, COPY ,nonsense,' }), ['analyse', 'copy']);
  eq(F.stFastSteps({ STUDIO_FAST: 'ALL' }), ['all']); eq(F.stFastSteps({}), []); eq(F.stFastSteps({ STUDIO_FAST: '' }), []);
  eq([F.stFastWanted({ STUDIO_FAST: 'analyse' }, 'claude-opus-5-5', 'analyse'), F.stFastWanted({ STUDIO_FAST: 'analyse' }, 'claude-opus-5-5', 'copy'), F.stFastWanted({ STUDIO_FAST: 'all' }, 'claude-sonnet-5-5', 'analyse'), F.stFastWanted({ STUDIO_FAST: 'all' }, 'claude-opus-5-5', '')], [true, false, false, false]);
});
await T.t('switch off: no request carries a speed', async () => { /* run a strategy job; every anth.calls body has no "speed" key */ });
await T.t('switch on for strategy: the job\'s call asks for fast, the record says fast, today\'s fast usage counts it', async () => {
  /* w.env.STUDIO_FAST = 'strategy'; answer hook returns usage { input_tokens: 10, output_tokens: 10, speed: 'fast' };
     body.speed === 'fast'; compiled calls[0].attempts[0].speed === 'fast';
     (await call('GET', '/studio/status')).d.budget.fast deep-equals { steps: ['strategy'], models: ['claude-opus-5-5'], today: { calls: 1, in: 10, out: 10, refused: 0 } } */
});
await T.t('fast refused with 429: the same call runs at normal speed, the job is done on its first attempt, one model call is counted', async () => {
  /* hook: body.speed === 'fast' -> 429 { error: { type: 'rate_limit_error', message: 'fast mode rate limit' } };
     job.state 'done', job.attempts 1; bodies: [speed 'fast', no speed]; budget.used rose by 1; budget.fast.today.refused 1;
     a progress line matches /fast mode was not available \(429/ */
});
await T.t('fast refused with 400 naming speed: same fallback', async () => { /* 400 { message: 'speed: fast is not available for this organization' } */ });
await T.t('a 400 that is not about speed surfaces as today', async () => {
  /* 400 { message: 'messages: at least one message is required' } with fast on: one request only, the job fails with that message */
});
await T.t('refused, then cut off at normal speed: asked again at normal speed and finished', async () => {
  /* bodies in order: fast (429), standard 40000 (max_tokens), fast 64000 (429), standard 64000 (end_turn); job done */
});
await T.t('a call outside a job is never fast', async () => { /* __test.stClaude directly with STUDIO_FAST=all: no speed key */ });
```

Each commented body is written out as real assertions with the scaffold's `call`, `anth.calls` and a `runStrategy` helper like `tests/studio-p22-worker.mjs:84`.

- [ ] **Step 2: Run to see them fail.** Expected: `stFastSteps is not a function`.

- [ ] **Step 3: Implement** the interfaces and the five behaviours above. Read the refused response's body once and reuse it, so a 400 that is not about speed reaches today's error handling unchanged.

- [ ] **Step 4: Page and settings.** `CompiledList`: append `, fast` after the effort when the last attempt's speed is `fast`; when any attempt has `stop === 'fast_refused'` add the `ov-dim` line `fast mode was not available; ran at normal speed`. `wrangler.toml`: add a comment entry beside `STUDIO_EFFORT`:
  `#   STUDIO_FAST       (plain text var, optional: steps that run in fast mode, e.g. "analyse" or "analyse,direct,copy" or "all"; empty = off. Fast mode costs double per token.)`

- [ ] **Step 5: Run.** `tests/studio-speed-worker.mjs`, `tests/studio-s23-worker.mjs`, `tests/studio-s24-worker.mjs`, `tests/jobs-lifecycle-worker.mjs` pass.

- [ ] **Step 6: Checkpoint.** `node tests/run.mjs check`; `node tests/asset-versions.mjs --write`. No commit.

### Task 4: Pictures and reviews together

**Files:**
- Modify: `docs/studio.js` `pump` (about lines 4772 to 4786); `tests/studio-fixture.mjs` (Gemini branch, about line 124)
- Test: `tests/studio-speed-browser.mjs`

**Interfaces:**
- Produces (page-local): `const PUMP_MAX = 4`. Fixture: optional `providers.geminiFail: (n: number) => boolean`; when it returns true for the n-th Gemini request the mock answers 400 `{ error: { code: 400, message: 'refused by the fixture' } }`.

**Rule for one round of `pump`:** from the claimable queued jobs (today's filter and order), jobs whose stage is `render` or `inspect` form the pool; every other job runs alone, in order, as today, before the pool. The pool runs with at most `PUMP_MAX` in flight and never two jobs with the same `j.asset` in flight; a job without an asset counts as its own piece. When a pooled job ends, the next eligible one starts. A job that throws or fails does not stop the pool. If `pidRef.current !== j.project` no new job starts. The export for a review (`composeExport`) is made just before that review's `runJob`, as today. After the pool drains: `cur = await reload()` and the next round, as today.

- [ ] **Step 1: Write the failing tests** (fixture `makeStudio({ port: 8899, inspect: false })`, Gemini `slow`, `slowMs = 3000`)

```js
await T.t('four queued pictures for four pieces run together', async () => {
  /* project with four composition assets A1..A4, one queued render each; open the project;
     wait until all four are done; read jobs from /studio/get;
     spans = jobs.map(j => [j.progress.activity.startedAt, j.progress.activity.endedAt]);
     ok(max(start) < min(end), 'all four were in flight at once');
     ok(max(end) - min(start) < 7000, 'not one after another (that is 12 s)'); */
});
await T.t('two queued pictures for the same piece never run together', async () => {
  /* two queued renders on A1 (different idem and prompt): the second's startedAt >= the first's endedAt */
});
await T.t('six queued pictures: never more than four in flight', async () => {
  /* six assets; sample fx.calls or the jobs' spans: at any start time at most 4 spans contain it */
});
await T.t('one picture refused by the provider: the other three finish', async () => {
  /* providers.geminiFail = n => n === 2; four assets; three jobs done, one failed; the notice names the failed step once */
});
```

- [ ] **Step 2: Run to see them fail.** Expected: the first test fails on the overlap assertion (jobs run one after another).

- [ ] **Step 3: Implement** the round rule in `pump`. Keep `seen`, the ten-round limit and the labels passed to `runJob`. Add the fixture hook.

- [ ] **Step 4: Run.** `tests/studio-speed-browser.mjs`, then the harnesses that exercise the queue: `tests/studio-activity-browser.mjs`, `tests/studio-express-browser.mjs`, `tests/studio-browser.mjs`, `tests/studio-partner-browser.mjs`. All pass. `node tests/asset-versions.mjs --write`.

- [ ] **Step 5: Checkpoint.** No commit.

### Task 5: A brief's files read together

**Files:**
- Modify: worker `stAnalyseStage` (lines 16889 to 16913)
- Test: `tests/studio-speed-worker.mjs`

**Interfaces:**
- Produces: `stPool(items: T[], limit: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]>`, results in input order, at most `limit` running, rejects with the first error after the running ones settle. Exported on `__test`.

- [ ] **Step 1: Read `stTranscribeSource`** (called at line 16895) with the Read tool. Decision rule: if everything it writes is keyed by the source's own id, files are read through `stPool(..., 4, ...)`. If it writes anything keyed by project or job (a counter, a shared row), files stay one after another and only step 4's context loads change; say so in the release record.

- [ ] **Step 2: Write the failing tests**

```js
await T.t('the pool keeps order, never runs more than its limit, and reports the first failure', async () => {
  let live = 0, peak = 0; const P = w.mod.__test.stPool;
  const out = await P([30, 10, 20, 5, 15], 2, async (ms, i) => { live++; peak = Math.max(peak, live); await sleep(ms); live--; return i; });
  eq(out, [0, 1, 2, 3, 4]); eq(peak, 2);
  let err = ''; try { await P([1, 2, 3], 2, async n => { if (n === 2) throw new Error('two'); return n; }); } catch (e) { err = e.message; } eq(err, 'two');
});
await T.t('three unread files are read together, and the paragraphs keep the order of the sources', async () => {
  /* three file sources on one project; the extract answer is delayed 400 ms (anthDelay);
     the analyse job's extract calls overlap in time (three requests started before the first answered);
     the reading's paragraphs P1.. follow source order 1, 2, 3 */
});
await T.t('one unreadable file among three: the job ends with the same error it gives today', async () => {
  /* capture today's error text for a single unreadable file first (run before the change), assert the same text after */
});
```

- [ ] **Step 3: Run to see them fail.**

- [ ] **Step 4: Implement.** `stPool`; the read loop becomes the pool when step 1 allows it, re-reading each source row after its read as today and filling `seenImages` in source order (first three). Start `entityMatcher(env)`, `brandKit(env, p.ns)`, `stCompileContext(...)` and `stIntelKnowledge(...)` together and await them where each is used today; keep the two `log.phase` lines in their current order; keep `entityMatcher`'s failure falling to `null`.

- [ ] **Step 5: Run.** `tests/studio-speed-worker.mjs`, `tests/studio-analyse-five-worker.mjs`, and every `tests/studio-*analyse*`, `tests/studio-s17*` and `tests/studio-intel*` harness pass.

- [ ] **Step 6: Checkpoint.** `node tests/run.mjs check`. No commit.

### Task 6: Two bugs

**Files:**
- Modify: `docs/studio.js` (inspector mount, lines 5659 to 5665; suggestion scope, line 3690); `docs/studio-shell.css` (lines 421 to 424)
- Test: `tests/studio-speed-browser.mjs`

**Rules:**
- Narrow window (`drawerMode`, 1180 px or less): the `.st-insp-toggle` button is rendered whenever a project is open, the view is not `early`, and the right-hand column is not the project-context panel. Off the canvas its label is `Creative Partner` (open) / `Close panel`; on the canvas it keeps `Properties and Creative Partner`. Pressing it when the Partner is switched off (`partnerOpen` false) turns it on and opens the drawer. The aside is `inert` and `aria-hidden` whenever the drawer is closed in drawer mode, on or off the canvas. Esc and focus return work as they do on the canvas (lines 5646 to 5647).
- Suggestion scope: `scopeLabel` names selected layers with the existing `layerName(id)` (line 3640), joined by `, `. No id appears in the label.

- [ ] **Step 1: Write the failing tests**

```js
await T.t('at 1100 px, off the canvas, the Creative Partner can be opened and closed', async () => {
  /* viewport 1100x800; open the project on the review (asset) view, not the canvas;
     a visible button named "Creative Partner" exists; click: #st-inspector has class "open", is not inert, its box is inside the viewport;
     Escape closes it and focus is back on the button */
});
await T.t('at 1100 px with the Partner switched off, the same button brings it back', async () => { /* store partner:false */ });
await T.t('at 1400 px nothing changes: no drawer button off the canvas', async () => {});
await T.t('a suggestion made for selected layers names them as the person sees them', async () => {
  /* select the headline layer (id "hl", role headline) on the canvas, open Suggestions:
     the Scope line contains "selected: headline" and does not contain "hl)" */
});
```

- [ ] **Step 2: Run to see them fail.** Expected: no button found at 1100 px; scope shows `hl`.

- [ ] **Step 3: Implement** the two rules. In the CSS block, drop `.st-aside-open{display:none}` only if the button it hides is still needed; otherwise leave it, since the drawer button replaces it at this width.

- [ ] **Step 4: Run.** `tests/studio-speed-browser.mjs`, `tests/studio-partner-browser.mjs`, `tests/studio-cdreview-browser.mjs`, `tests/studio-c-browser.mjs` pass. `node tests/asset-versions.mjs --write`.

- [ ] **Step 5: Checkpoint.** No commit.

### Task 7: Release record and the full suites

**Files:**
- Modify: worker build constant (`AXIOM_BUILD`, currently `2026-12-17.studio-p88`) to `2026-12-23.studio-p89`; `docs/index.html` page version `r64` to `r65` (through `node tests/asset-versions.mjs --write`); `CREATIVE-STUDIO.md` (new section 80); any harness that asserts the build string
- Test: whole suites

- [ ] **Step 1: Build string and page version.** Find the constant by reading the worker's header block with the Read tool. Run `node tests/asset-versions.mjs --write`.

- [ ] **Step 2: Write section 80** of `CREATIVE-STUDIO.md` in the style of section 79: what changed (six parts), the 23 December measurements from the spec's table, the spec note about tokens not money, what Task 5 step 1 decided, what is not done (the tick, caching, the split), and how to turn fast mode on:
  one line `STUDIO_FAST = "analyse"` under `[vars]` in `wrangler.toml`, then the owner's usual deploy.

- [ ] **Step 3: Run everything.**

Run: `node tests/run.mjs check` (expected: all checks ok), `node tests/run.mjs backend` in the background with the sandbox off (expected: every harness passes; the count rises by one), then each browser harness named in Tasks 2, 4 and 6 once more.

- [ ] **Step 4: Report to the owner** with the test output, the diff summary (`git status -sb`, `git diff --stat`), and ask for his word on commit and merge. After his deploy, re-run the read-only timing read (`scratchpad/profile_calls.py`, from his terminal) and report: opening reads cut off first time (was 11 of 13), opening read median from `/studio/status` (was 284 s), pictures and reviews for one real four-channel project.
