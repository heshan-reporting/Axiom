# Creative Studio speed: fix the waste, fast mode as a switch

Short design, 23 December 2026. Project 1 of 4 in the Studio upgrade. Target build `studio-p89`, page `?v=r65`.
Status: waiting for the owner's approval. Nothing is built.

## Why

A piece in four channels takes about 11 minutes of machine time today. The owner asked for a faster Studio
without losing quality. Most of the time is lost in two places that have nothing to do with what the model
is asked, so they can be fixed without touching the answers.

## What the live numbers show

Read-only, from the recorded model calls of the last 14 MCA projects and `/studio/status` (23 December).

| Step | Typical time | Tokens written | Note |
|---|---|---|---|
| Opening read (`analyse`) | 190 s for the run that counts | 21,000 (12,000 to 28,000) | 11 of 13 were cut off at 16,000 first and run again |
| Directions (`direct`) | 68 s | 6,600 (up to 9,000) | 2 of 18 cut off first |
| Copy and layout (`copy`) | 57 s | 6,000 (up to 12,500) | none cut off |
| Picture (`render`) | 30 s | | one at a time |
| Review (`inspect`) | 20 to 26 s | 2,000 | one at a time |

- The model writes about 110 tokens a second in every step. Time is tokens written divided by that speed.
- A cut-off opening read throws away about 145 s and about US$0.40, then starts again with double the room.
  The record keeps only the second run's time, so the waste is invisible today.
- The largest opening read seen was 28,000 tokens, close to the 32,000 the second run is given.
- Four channels queue four pictures and four reviews in one line: about 3.5 minutes. Nothing makes them wait
  for each other except the page's loop.

## Goals

1. An answer is never thrown away for lack of room in normal use.
2. Pictures and reviews for different pieces run at the same time.
3. Fast mode can be turned on per step by the owner, is off by default, and never fails a job.
4. Every figure above can be read again after release, including time that was wasted.

## Not in this release

- Splitting the opening read into two calls. Project 4 redesigns the analysis; splitting now would be done twice.
- Lower effort, a different model, or any change to a prompt. Those change answers and need billed test runs.
- Prompt caching. Prompts are 13,000 to 21,000 tokens; caching would cut cost more than waiting time. Later.
- The half-hourly tick that runs jobs when no tab is open. It stays one job after another.
- The two "ask again" corrections (a look-alike direction, a missing layout plan). On a close read they ask
  only for the replacement, with a small limit. They protect quality and stay.
- The reload after each job. It happens once per finished job and is what shows the result. It stays.

## Must never happen

- A different request reaching the model while the switch is off, other than the size of the room.
- A job failing, or being retried, only because fast mode was refused or rate limited.
- Two jobs for the same piece running at once from the page.
- A fast call recorded at the normal price.

## Approaches considered

- **A. Fix the waste.** Right room first time, pictures and reviews together, a brief's files read together.
  About 11 min to about 6. The model is asked what it is asked today.
- **B. A plus splitting the opening read** into two calls side by side. About 5 min. The halves can disagree,
  it needs billed test runs, and project 4 would redo it.
- **C. A plus fast mode.** Same model and prompts, written up to 2.5 times faster at double the price.
  About 3 min. After the fix a fast opening read costs about what a cut-off one costs today (about US$1.00).

**Picked by the owner, 23 December: A, with fast mode built as a switch that stays off until he turns it on.**

## The design

### 1. Room for the answer (worker, the one function that calls Claude)

Today the limit is the larger of what the step asks and a floor by effort (low 4,000, medium 8,000,
high 16,000, max 32,000). Thinking is paid out of the same limit. Only tokens actually written are billed,
so a larger limit costs nothing unless it is used.

- New floors: low 8,000, medium 20,000, high 40,000, max 64,000.
- The "cut off, ask once more with double, up to 64,000" rule stays as the backstop. A second cut-off is
  still a failure and is never parsed as a partial answer.
- The longest a single call may run stays at what the second run has today (about 21 minutes). The idle
  limit and the lease are unchanged.

### 2. An honest record of every attempt

Each model call's record keeps a list of its attempts: the limit, the seconds, the tokens written, how it
ended, and the speed it ran at. The job's list of model calls shows one extra line when there was more than
one attempt, for example "ran twice: the first was cut off at 16,000 tokens after 145 s".

### 3. Fast mode as a switch

- One worker setting, `STUDIO_FAST`. Empty or absent means off. Otherwise a comma list of steps
  (`analyse`, `direct`, `copy`, `inspect`, `revise`, `suggest`, and so on) or `all`.
- It applies only to the creative model, and only when that model has fast mode on the Claude API
  (`claude-opus-5-5` today; the list lives in one place). The request gains `speed: "fast"` and nothing else.
- If the API refuses the speed field, or answers that the fast limit is reached, the same call is sent once
  more at normal speed straight away. That is logged in words, is not a failed attempt of the job, and a
  refused request is not counted as a model call.
- The call's record carries the speed the API reports it ran at. The job's list of model calls shows "fast".
  `/studio/status` says which steps are set to fast.
- Wherever the Studio records what a call cost, a fast call is recorded at the fast price
  (US$8 and US$40 per million tokens for Opus 5.5, against US$4 and US$20).
- Turned on by the owner: one line in the worker's settings and a deploy. Both are his.

Not verified: that fast mode is enabled on this API account. The first run with the switch on says so in
the job's record ("fast" or "normal speed, because ...").

### 4. Pictures and reviews together (the page's queue)

- In each round the page takes the queued jobs it may run, exactly as today, and runs `render` and
  `inspect` jobs up to four at once.
- Never two jobs for the same piece at once. A job that must follow another still waits for it.
- Any other queued step runs on its own, in order, as today.
- The export a review needs is composed just before that review, as today.
- One job failing does not stop the others. Leaving the project starts no new jobs; those already running
  finish in the worker as they do now.
- Budgets, caps and the daily limit are enforced in the worker per call and are unchanged. The image
  provider's own rate limit is already retried by the existing policy.

### 5. A brief's files read together (worker, the opening read)

- Files that have not been read yet are read at the same time, up to four at once. Paragraph numbering and
  the order of attached images follow the order of the sources, as today.
- The client context loads (entities, the kit, the compiled context, the Mind's knowledge) start together
  where one does not need another's result.
- A small gain for a pasted brief; the larger gain is for a brief with several files.

### 6. Two bugs

- On a window 1180 px wide or less, the button that opens the Properties and Creative Partner panel shows
  whenever a piece is open, not only on the canvas.
- A suggestion's scope line, and what Apply shows, name layers as the person sees them (for example
  "Headline"), never an internal id.

## Left to the builder

- Where exactly cost is computed, and the smallest change that prices a fast call correctly.
- How the step's name reaches the function that calls Claude.
- Whether the page waits for a whole round or starts the next job as soon as one of the four ends.
- Wording of the new log and record lines, in the Studio's existing plain style.

## How we will know

- Tests first for each rule above (worker harnesses for 1, 2, 3 and 5; a browser test for 4 and 6).
  The full suites run before release.
- After release, the same read-only timing read from the owner's terminal:
  opening reads cut off first time (was 11 of 13, expected 0); opening read median from `/studio/status`
  (was 284 s, expected about 190 s); pictures and reviews for one real four-channel project
  (was about 3.5 min, expected about 1 min).
- Timings are reported as measured. With the switch off the request to the model is unchanged apart from
  the room, so answer quality is not separately tested. With the switch on, results are labelled
  "same model, quality not separately checked".

## Release

Worker build `studio-p89` and page `?v=r65` (asset versions rewritten). The record goes in
`CREATIVE-STUDIO.md` as section 80. Commit, merge, worker deploy and push are the owner's word each time.
