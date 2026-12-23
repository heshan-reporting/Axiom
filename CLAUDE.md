# AXIOM — session guidance

AXIOM is an Australian political intelligence platform: a single-file frontend
(`docs/index.html`, served by GitHub Pages **from the /docs folder only** —
Settings -> Pages -> main //docs; this keeps `knowledge/`, the worker source
and tools off the public site) plus a Cloudflare Worker backend
(`axiomworkerv4.js`, deployed as `newsaus` — keep it pure ASCII). Design tokens
live in `docs/axiom-ds.css`; `docs/styleguide.html` documents them. Never move
non-public files into `docs/`.

## Knowledge vault (claude-obsidian)

This repo carries a source-cited Obsidian knowledge vault for research and
client intelligence, powered by the vendored
[claude-obsidian](https://github.com/AgriciDaniel/claude-obsidian) product
(MIT — see `tools/claude-obsidian/LICENSE` and `ATTRIBUTION.md`).

- Product root (code, read-only): `tools/claude-obsidian/`
  — CLI: `python3 tools/claude-obsidian/scripts/claude-obsidian.py`
- Vault (knowledge, mutable): `knowledge/` — selected automatically via the
  root `.claude-obsidian.json`; runtime state under `knowledge/.vault-meta/`
  is gitignored.
- Skills are registered project-scoped in `.claude/skills/` (wiki, wiki-ingest,
  wiki-query, wiki-retrieve, wiki-lint, wiki-fold, wiki-mode, save,
  autoresearch, canvas, defuddle, obsidian-bases, obsidian-markdown, think,
  wiki-cli). Their product-root references are pre-resolved to
  `/home/user/Axiom/tools/claude-obsidian`.
- Cloud containers are ephemeral: vault changes only survive if committed.
  After vault-mutating operations, commit and push `knowledge/`.

### The growth loop

Curation doctrine lives in the vault: `knowledge/wiki/concepts/How We Curate.md`
(the L0–L4 funnel — apply it before treating anything as knowledge).
Reviewed notes sync into the app's retrieval layer with
`python3 tools/vault2mind.py` (dry-run; add `--apply` to push; commit
`tools/mind-sync-state.json` afterwards). Client-specific notes declare
`client: <id>` frontmatter; the default namespace is `cmm`. In-app,
Ad Lab and Studio record approved/killed verdicts to the Mind as
`kind: outcome` — wins and losses that future briefs retrieve.

## The Sentinel (rapid response — the agency's flagship loop)

`CLIENT_ISSUES` in the worker is the one lexicon everything tags with: it maps
each client namespace to the issues they own (mca: fuel tax credits / critical
minerals / mining and resources; aep: gas supply and reservation / gas taxation / gas projects and
approvals / electrification and the gas phase-out / energy and climate; vicnats: VIC
election + regional Victoria; pca: housing; mba: construction and IR; pharm:
community pharmacy; guns: firearms laws and buyback / hunting and pest control,
for SIFA and Shooters Union together, at Kai's request on 20 October 2026; cmm:
cost of living / economy and tax / federal politics / activist campaigns). The
`guns` client also has register entities (SIFA, Shooters Union, SSAA, Gun Control
Australia as opponent, gun buyback and gun laws topics) and Australian-only markers
in the gate (Shooters Union, SSAA, National Firearms Agreement, brumby);
`tests/firearms-client-worker.mjs`. Each issue carries three things and the difference
matters: `rx` is the **tight** Sentinel trigger (what counts as a spike),
`wide` is the **broad** collection matcher used by `issueTag()` everywhere
rows are tagged (Reddit threads and comments, Meta comments, the Command
Center orbit), and `q` is the list of Reddit search terms for the keyword
sweep. `GET /reddit/issues` publishes the lexicon (ids, matchers, terms) so a
desktop collector tags exactly as the worker does; `docs/index.html`'s
`AX_ISSUES` mirrors the wide matchers for the frontend. Every cron tick
`sentinelScan()`
counts matching stories in a 6h hot window against that issue's own 14-day
baseline from the archive; a spike (>=2.5x, >=3 stories, 12h cooldown unless
intensity grows 1.6x) fires an alert, drafts an angle with Claude grounded in
Mind retrieval, and pushes it to Slack (webhooks in KV `slack_webhooks`:
`{"mca":"https://hooks.slack…","_default":"…"}`). Rows live in `arc_alerts`
with the lifecycle stamps that measure speed to respond: detected ->
notified -> acked -> drafted. Routes: `/sentinel/alerts|scan|ack|metrics`.
In-app: the Sentinel view (nav badge counts what is unactioned) with
Acknowledge (stops the clock) and Draft in Ad Lab (seeds the brief).

## The monitoring desk and Anne's Den (`DEN.md`, `prompts/annes-den.md`; releases 1 to 8 built and live; release 8 live since 16 November 2026, page `den.js?v=r52`; worker p71 since 18 November 2026 (Sydney); release 9, Today's report, built as p72 and awaiting the owner's merge and deploy)

The agency's monitoring analyst files daily and weekly activist-activity briefs per client. `DEN.md` holds what her
reports are made of (counts and public names only: the reports themselves are client material and never enter the
repo), the gap list, which collection layer can reach what, and the decisions in force. Built so far:

Three collection layers, and the difference matters: **layer 1** is the platforms' own programmes (the Graph API,
the Supermetrics public-data connectors) - built, and working for nobody until a licence or a Meta permission
exists; **layer 2** is a person's own signed-in session on the agency's Mac (`tools/reach-agent.py`: X and Reddit as
before, and Facebook, Instagram, YouTube search and subscriber outlets, each switched on only by a person signing in
there); **layer 3** is the keyless public routes the worker reads itself. Every row says which layer brought it
(`meta.layers`). `DEN.md` s.7 is the hand-over: the owner's commands, what was not verified in the sandbox and what
verifies each, and what was asked for and not built.

- **Release 1, coverage (build `2026-11-11.studio-p53`).** `CLIENT_ISSUES` grew three `aep` issues, each with its
  own tight trigger, wide matcher and search terms: `gastax` (windfall tax, gas export tax, PRRT - the trigger wants the
  Australian forms, or a windfall or super-profits tax beside gas with no North Sea in the sentence; PRRT beside the
  words of the cancer therapy never counts), `gasprojects` (Scott Reef, Browse, Burrup, Golden Beach, Bass Strait,
  Otway, NOPSEMA decisions - a place named alone is tagged, a holiday park is not) and `electrify` (gas connection
  bans, the phase-out, Rewiring Australia). `energy` reaches COP31 and data centres with an energy angle; `firearms`
  reaches ownership caps, the Alannah & Madeline Foundation and the Shooters, Fishers and Farmers Party; `gas` no
  longer tags a bare "Scarborough" or "Barossa". The Australian gate knows the new Australian-only markers, and a
  search term that names Scott Reef, Burrup, Bass Strait, the Otway or Browse basins vouches for its thread.
- **One source for the lexicon.** `node tools/lexicon-sync.mjs` writes the page's `AX_ISSUES` and the Mac collector's
  fallback (`ISSUES`, `ISSUE_NS`, `ISSUE_Q` in `tools/reach-reddit.py`) from the worker; `--check` fails when a copy
  has drifted (the page's copy had: it is in `tests/den-lexicon-worker.mjs`, so the gate holds it). Run it after any
  change to `CLIENT_ISSUES`. The gate markers (`AU_RX`, `AU_QUERY_RX`) are still mirrored by hand.
- **The entity matcher: the longest name wins.** "Hanson" inside "Hanson-Young" was counted as Pauline Hanson, and both
  senators Pocock resolved to one entity. `entityMatcher().match` now drops an entity only when every place it matched
  lies inside a longer match of another entity; the two senators are two entities and neither answers to the surname
  alone. The register grew the Greens and crossbench voices, state figures, environment and gun-control groups, gas
  producers and five topics the reports name.
- **Sources.** 28 seeds: The Point, National Tribune, regional and sector outlets, the campaign sites of the groups
  the reports cite, and official sources (Senate committees, NOPSEMA, the WA EPA, the Victorian energy minister, NSW
  Parliament inquiries). Seed addresses are unverified until a sweep proves them.
- Harness: `tests/den-lexicon-worker.mjs` (12).
- **Release 2, the ground every collector stands on (build `2026-11-11.studio-p54`, page `?v=r41`).** No official
  route to Facebook or Instagram works today (the Supermetrics public-data sources are not on the licence, and the
  Graph routes need permissions Meta has not granted), so this release is what both collection layers share.
  - **The watch register**, D1 `den_watch(id, ns, kind account|hashtag|term|source|group, platform, value, name,
    actor_kind org|official|media, issue, status proposed|active|off|dismissed, source, evidence, score, added_by,
    decided_by, decided_at, reason, last_ok, last_error, last_layer)`, unique on `(ns, kind, platform, value)`.
    `GET /den/watch?ns=`, `GET /den/plan?ns=&platform=` (read); `POST /den/watch/add|propose|decide|update|delete`
    (full). A proposal is read by nothing until a person approves it; a dismissal needs a reason and is never proposed
    again; a register is one client's and is never listed without `ns`.
  - **One way in: `POST /signals/ingest {ns, layer 1|2|3, via, rows, comments, fb}`** (full; `signalsIngest()`).
    Every collector on every layer files through it, and it is where the rules live: `canonPermalink()` (one post, one
    address; mirrored in `tools/den_permalink.py`, both held to `tests/fixtures/den/permalinks.json`), relevance to
    the client (an issue or an active term), the Australian gate for anything found by search with the term struck out,
    one row across layers (the newer count wins, `meta.layers`), a daily count snapshot (kind `sig_eng`), comments
    without authors, and Facebook reach written as `meta.fb` on a news row. **Names (decision D1, 11 November 2026):
    a social row carries `meta.actor {id, name, kind}` only for a register account marked as a public actor
    (`actor_kind`), on its own post, written from the register and never from what a collector sent. Commenters,
    repliers and unregistered accounts are never named. This widens the earlier MPs-only rule and nothing else.**
  - **Graph routes behind the probe**: `igDiscoverySweep`, `igHashtagSweep` (thirty unique hashtags in seven days, KV
    `ig_hashtags`; the thirty-first is refused before any request) and `fbPublicSweep` (`ppca_missing` in words).
    Vars: `META_IG_USER` (the agency's Instagram business account id), `META_PUBLIC_PAGES=1` once Page Public Content
    Access is granted. `GET /meta/status?probe=1` lists each as an optional step with what it needs. `socialCron`
    runs them only when set. `metaAdLibrary()` also searches each desk's approved terms.
  - **Supermetrics route**: `tools/den-pull-plan.py` (the day's queries) and `tools/supermetrics2signals.py`
    (saved answers to an ingest payload, `--push`). Unproven until the licence has the two sources.
  - Signals has Facebook and Instagram tabs; the coverage rows are `facebook` and `instagram` (the old
    `facebook_public` row is gone). Harnesses: `tests/den-collect-worker.mjs` (18), `tests/den-tools-test.py` (23).
- **Release 3, the signed-in layer (build `2026-11-11.studio-p55`, page `?v=r42`). Decision D7, 11 November 2026, at
  the owner's request: the Mac collector may read Facebook, Instagram and YouTube keyword search through a person's
  signed-in session, with agent-reach as the backend. Platforms switched on so far: Facebook
  (the owner's Mac, user heshhomefolder, 11 November 2026, through opencli) - add each here with who and when.** LinkedIn is unchanged: the clients' own pages through LinkedIn's API, no scraping path.
  TikTok and Threads are not collected.
  - `tools/reach_social.py` (`CHANNELS`: facebook -> keyword search, instagram -> registered accounts' posts,
    youtube -> keyword search, bridge source `ytsearch`). `status()` / `assert_ready()` check, not assume; `sweep()`
    keeps the pace (ten seconds at least, not a setting) and the caps in `~/.axiom-reach/reach.json`; `collect()`
    reads each desk's `GET /den/plan` and files through `POST /signals/ingest` as layer 2; `login()` shows the
    warning and asks the client-admin question. Rules it keeps: public content only; a person signs in by hand; a
    verification stops the sweep at once and pauses the platform 24 hours (`<platform>_challenge`); never a captcha
    solved, a proxy, a second account or a retry past a refusal; an unreadable answer is `<platform>_parse_failed`,
    never an empty success; `author` is never read; logs are scrubbed of anything shaped like a session.
  - `tools/reach-agent.py`: offers a social channel only while it is usable (rechecked every ten minutes), `--channels`,
    `--login PLATFORM`, and reports each stop to the worker under its own code.
  - Worker: `jobRoute()` sends Facebook and Instagram to the official route when granted, else to a live collector
    that offers it, else runs here and fails at once with what to set; `no_collector` after three minutes in the queue
    with nobody to serve it; `GET/POST /den/reach` (KV `reach_off`, the kill switch; KV `reach_challenges`);
    `reachChallenge()` tells Slack once a day a platform; `denReachCron()` queues the morning's jobs for the platforms
    a live collector offers (no model call, never gated); `xSyndSweep` reads the registers' X accounts.
  - **Comment text on Facebook and Instagram is collected by no layer**, and a Facebook page's own timeline only by
    the official route. `DEN.md` s.3 says what was assumed and what agent-reach actually offers.
  - Harnesses: `tests/reach-channels-test.py` (62, now 80), `tests/den-reach-worker.mjs` (7, now 9).
- **Release 4, subscriber news (build `2026-11-11.studio-p56`, page `?v=r43`). Decision D8, 11 November 2026, at the
  owner's request: a paid source may be read through a subscription the agency holds, signed in by a person on the
  Mac, and only after someone has recorded on that source what covers reading it for monitoring. Sources cleared so
  far: none recorded - add each here with who and when.** This replaces the old rule "no credentialed access
  anywhere" for cleared sources only; an uncleared source stays headlines only, and no paywall is ever worked around.
  - `sources` gained `access` (open / metered / subscriber / newsletter / official; `SOURCE_ACCESS_SEED` marks the
    mastheads the reports cite), `cleared_by`, `cleared_at`, `cleared_basis`. `POST /sources/access {id, access,
    cleared, basis}` (full; a basis of twelve characters or more). The Sources drawer shows how a source is read,
    who cleared it and on what basis, and holds the form.
  - **Subscriber text never enters `arc_items`.** It lives in D1 `arc_gated(item, src, url, text, chars, via, by,
    at)`, so no list, feed, summary, partner or review route can return it; the archive row keeps its public summary
    and `meta {ft: 'subscriber', gated: 1, layer: 2, access}`. `gatedView(env, row, auth)` is the one function that
    hands it out: to a roster key, with a thirty-word `excerpt` (`gatedExcerpt`) and the note that a brief quotes no
    more; a guest link or a keyless reader gets `403 gated_internal`. `gatedTexts(env, ids)` is for server-side
    analysis.
  - `gatedSave` (through `POST /fulltext/save {gated|wall}`): `source_not_cleared` 409, `subscription_wall` 422 (a
    page still showing its paywall is reported, never saved as a body), `too_short`. `POST /fulltext/gated {id}`
    queues one article; `gatedCron()` each tick queues at most `GATED_PER_TICK` = 8 issue-tagged rows under 48 hours
    from cleared sources, only while a live collector offers `gated`, `GATED_PER_SOURCE` = 20 a source a day (KV
    `gated_n_<src>_<day>`). Bridge source `gated` is desktop only and obeys the `/den/reach` kill switch.
  - On the Mac: `python3 tools/reach-agent.py --login news:<source id> [--url <sign-in page>]` opens a browser
    profile kept for that publisher (`~/.axiom-reach/profiles/`), after the warning; `job_gated` reads one article
    with it and saves the text or reports the wall. Never a paywall-bypass service, a borrowed login or a
    metered-wall trick.
  - `tools/den-import.py eml=<folder> --source <id> --ns aep` (newsletters saved as .eml: the source must be
    cleared, the text goes to `arc_gated`, the sender is not read) and `monitor=<csv> --ns aep` (a monitoring
    service's export, columns found by name; journalists' names not carried); dry by default, `--apply` files
    through `POST /den/import` and reports what AXIOM did not already hold.
  - `/sifa/results` no longer fails on a database that has never run a job.
  - Harnesses: `tests/den-gated-worker.mjs` (9), the publisher cases in `tests/reach-channels-test.py`, the
    importer cases in `tests/den-tools-test.py` (30), the clearance case in `tests/sources-browser.mjs` (15).
- **Release 5, keyword discovery (build `2026-11-11.studio-p57`; no page change).** A desk's lexicon grows by
  proposal, and a person decides.
  - `denDiscover(env, ns, {days, dry})` (`POST /den/discover`, full; no model call; `denDiscoverCron` runs one desk
    a tick, each desk once a Sydney day, only a desk that has a register) reads up to 6,000 rows of the window and
    proposes, each with a reason line, up to five evidence rows and a score: **terms** (phrases of one to three
    words in the desk's rows at `DISC_LIFT` = 3 times their rate in everything else held, at least `DISC_MIN` = 4
    rows from two sources; what the lexicon matches is struck out of the text first, the two-word core stands for the
    longer phrase, a single word has to earn it), **comment phrases** (the audience's words under the desk's posts),
    **hashtags**, **accounts and public groups** named or linked in registered accounts' own posts, **outlets** linked
    that the Source Registry does not hold, and the **terms of live narratives** on the desk's issues. Accounts that
    recur in search results are not proposed: an unregistered account is never recorded (D1). A decision on a phrase
    stands for the words inside it, so dismissing one does not bring back its parts.
  - `GET /den/preview?ns=&term=&days=` (read): what a term would have caught in what is already held - rows already
    on the desk, rows it would add by channel, how many say something Australian, a sample of twenty. Writes nothing.
  - **An approved term widens collection and tagging only.** `deskLexiconLoad(env)` (module cache `DESK_LEX`, five
    minutes an isolate, reloaded on a decision, loaded for the collecting routes and at the top of the tick) gives
    `issueTag()`, `issueQueries()` and `GET /reddit/issues` (`deskPublished()`: each issue's `q` and `wide` with the
    desk's terms merged, `added` naming them) one view, so no collector drifts. A term tags only when it names an
    issue its own client owns (`decide {issue}`); without one it is searched for and tags nothing. **It never
    changes a tight `rx`.** The page's `AX_ISSUES` and the Mac's fallback stay the hand-written lexicon.
  - Guards: `DESK_TERMS_MAX` = 60 active terms a desk (`409 term_cap`), `generic` when a term does not name
    Australia, off per term, and `GET /den/lexicon?ns=&review=1` marks terms approved thirty days ago that have
    matched nothing since (KV `den_review_<ns>`, a day).
  - One optional model step: `POST /den/themes {ns}` (full; one call on the narratives budget) groups what waits
    into themes with a line each and changes no status; `GET /den/themes?ns=` reads the last one.
  - `tools/den-mine-reports.py <folder> --ns aep [--key --apply]`: accounts, groups, hashtags, outlets and
    capitalised names that recur across exported reports, proposed as source `reports` with the count only - no
    sentence of a report leaves the Mac; a folder inside the repository is refused; dry by default.
  - Harnesses: `tests/den-discover-worker.mjs` (12), the report cases in `tests/den-tools-test.py` (41).
- **Release 6, Anne's Den (build `2026-11-11.studio-p58`, page `?v=r44`).** The analyst's workspace: the `v-den`
  view (React island `docs/den.js`, styles `docs/den.css` on the app's tokens, nav button in the Today group,
  `AXUI.goto('den', {desk, tab})`). The page is named for Anne; nothing in the data is hers alone.
  - **Desks.** D1 `den_desks(id, ns, name, region, cadence, window_h, sections, ratings, options, auto_draft,
    revision)`, seeded `aep_au`, `aep_vic`, `mca_au`, `mca_vic`, `guns_au` (never overwritten). A desk's `sections`
    (`DEN_FORMAT_A` for AEP and, unread, MCA; `DEN_FORMAT_B` for firearms) and `ratings` (levels, trends, items) are
    data, edited in Options. `GET /den/desks`; `POST /den/desk/update {id, revision, patch}` (compare-and-swap, `409
    conflict` with theirs; no `id` plus `ns`, `name` creates a desk).
  - **Today.** `GET /den/board?desk=&hours=&to=` (`denBoard`): the window's rows that carry the desk's issues or come
    from its register, in its region (`regionOf`), minus mutes: narratives; media with syndicated copies folded
    (`denFoldKey`; outlets, Facebook reach, the subscriber mark); social (interactions, growth against yesterday's
    `sig_eng` snapshot, tone of held comments, layer); registered public actors and MPs apart; **upcoming**
    (`denUpcoming`: a day and a month written beside an action word, not yet passed, within 120 days - never a
    guess). `POST /den/pin`, `/den/aside {reason}` (D1 `den_marks`, one desk's; the third set-aside of one account,
    site or term answers `offer`), `/den/mute` (in `options.mutes`, confirmed by a person).
  - **Nothing critical missed.** `GET /den/missed?desk=` (`denMissed`, no model): Sentinel spikes, narratives that
    became emerging, first-seen registered accounts and register entities (fourteen days), an issue at 2.5 times its
    baseline, a registered account's post at four times its usual, and **collection gaps** - a channel the desk
    relies on that delivered nothing, with why (not granted, switched off, paused at a verification, no collector).
    The worker still puts gaps first in `signals`, but **since release 8 (the owner's instruction of 16 November 2026)
    the page says a gap on the Collection tab only**: the rail shows the five other checks, the Board, the Brief and the
    filing dialog never count a gap, and Collection's first panel, Not delivering, carries each gap with its reason
    (`DEN.md` s.10.2). A failed read is not a gap and still says so with Try again on every tab.
  - **The brief.** `POST /den/brief {desk, hours, pins, replace}` (full) is **one model call** (a second only when
    the first answer was not JSON; none after a budget or account refusal), answered through `denHeartbeat` (the
    request keeps its connection with a space every fifteen seconds, because a job run after the response would be
    stopped at about thirty). Scope `den` in the `ai_usage` ledger, `DEN_DAILY_CALLS` (20); model `DEN_MODEL` or the
    brief's. `denEvidence` gives every row an id (`A:` alert, `N:` narrative, `M:` media, `S:` social, `P:` actor,
    `U:` upcoming, `T:` tone, `K:` memory - the client's namespace and `cmm` only); a subscriber row gives thirty
    words. `denClean` / `denCleanText` tie the answer back: an id the evidence never gave is removed and its sentence
    marked `uncited`; a figure its cited line does not carry is `unverified`; a quotation from a subscriber row is
    cut at thirty words; a rating outside the desk's words is blank; **the Source List is built from the cited rows,
    never written by a model**. A model cannot file, name an author (social rows carry none) or reach another desk's
    rows. One draft at a time a desk a day (KV `den_drafting_*`, `409 draft_in_progress`). D1 `den_briefs` (unique
    desk and day) and `den_brief_revisions` (the last sixty).
    `POST /den/brief/save {id|desk, revision, sections, ratings}` (a person's edit: checked the same way, marked
    `edited`; `409 conflict` with theirs; `{desk}` alone starts an empty brief by hand), `/den/brief/section`
    (one call; `409 edited_section` unless `force`), `/den/brief/file {acknowledge | reopen}` (`409
    uncited_signals` lists what the strip holds and the brief neither cites nor names, once, never a collection gap
    since p67; a filed brief is final until reopened). `GET /den/brief?desk=&day=&prev=1&format=md|html|slack`, `/den/briefs`,
    `/den/brief/history`. The morning draft (`denBriefCron`) is off unless a desk's `auto_draft` is set, and runs
    inside the `AI_AUTOMATION` window.
  - **Collection.** `GET /den/collection?desk=`: each channel, how it is read, whether the worker reads it itself,
    the collector's state, what it delivered for this desk, the paid sources and their clearance, the hashtag
    allowance, the last recall result. `POST /den/collect {desk, channel}` is one bridge job the console tails.
    `GET /den/held?u=` (read) and `tools/den-backtest.py <folder> --desk aep_au --key [--save]`: of the links in
    filed reports, the share AXIOM held by the end of the day after each report, by channel and layer, with the
    misses; `--save` posts the summary to `POST /den/backtest` for the tab. **This is the measure of the work.**
  - `/den/` joined `AX_CONFIDENTIAL_RX`: open access never reads a desk. Reading is read role; every POST is full.
  - In the page: the desk select, the strip (foldable), the tabs Today, Brief, Watch (proposals with Preview,
    Approve under an issue, Dismiss with a reason; the register by kind; add), Collection (Collect now, the
    switches) and Options. Every panel has loading, empty-with-why, error-with-retry and read-only states, and an
    error boundary. The Brief keeps this person's unsaved words in localStorage `ax_den_work_<brief>`, saves on
    leaving a field or Ctrl/Cmd+S, offers Keep mine / Take theirs on a conflict, and restores unsaved words after a
    reload. Exports: Copy for the document (HTML and plain text on the clipboard), `.md`, `.html`, the Slack
    summary. Keyboard: j/k, p, x, o, 1-5, Alt+1-5, ?. A dropped connection mid-draft offers Check for the draft.
  - A read that answers 200 without what was asked for (a gateway's page, an older worker, the wrong shape) is an
    error in words (`get(path, need)` in `docs/den.js`), never an empty panel: the strip must not say "nothing
    found" because a route misbehaved.
  - **The first live open overloaded the database (build `2026-11-11.studio-p61`, page `den.js?v=r48`; 11 November 2026).**
    D1 answered "overloaded: too many resources consumed within a 10 second window". Opening the page read the
    window twice at once (the board, and the strip through its own board) and ran the strip's fortnight and month
    scans on every open. Now: on Today the page asks once, `GET /den/board?desk=&missed=1`, and the strip rides in
    that answer (`missed`; the strip asks `/den/missed` itself on the other tabs, and on Today only when the board
    came back without it); the board's read is narrowed in the database to rows that name one of the desk's issues
    or a registered account (`instr(meta, ...)`; the test in the loop is still the rule); the strip's slow figures
    (an issue against its baseline, first-seen entities and accounts, a registered account's usual, the channels a
    desk relies on) are counted once in `DEN_SLOW_TTL` = 900 seconds for a desk and window (KV `den_slow_<desk>_<hours>`,
    `slow {cached, at}` on the answer, `fresh=1` counts again; never cached for a past window or when a part
    failed) while Sentinel spikes, emerging narratives and collection gaps are read every time; a busy database is
    `503 db_busy` in words on every Den route (`denBusy`, `DEN_BUSY`), never swallowed into an empty strip, and the
    page's `get()` asks again by itself twice (2.5 s, 6 s) and says so once. **Not measured on the live database**:
    the sandbox cannot reach it, so the reduction is reasoned from the queries, not timed.
  - Harnesses: `tests/den-worker.mjs` (20), `tests/den-browser.mjs` (27, with axe at 1366, 1440 and 1920 for a
    full and a read-only key), `tests/den-inject-browser.mjs` (60: every read failing, answering a gateway page,
    answering the wrong shape, hanging and dropping, and every write failing and dropping, one at a time), the
    recall cases in `tests/den-tools-test.py` (63); `tests/studio-tokens-test.mjs` covers `den.css`. The browser
    fixture is `tests/den-fixture.mjs` (`w.hooks` makes a route misbehave); `tests/den-shots.mjs` saves each tab at
    1366 x 768 and 1920 x 1080 into the ignored `tests/shots/den/`.
  - **The Storyboard (13 November 2026; page `den.css?v=r46`, `den.js?v=r49`; the worker is unchanged; branch
    `worktree-annes-den-storyboard`, not deployed).** The owner chose concept A of four
    (`design/prototypes/annes-den-concepts/`, `prompts/annes-den-ui-variations.md`). **A focused window:** `go('den')`
    sets `body.in-den` and AXIOM's masthead, navigation, scope bar and the view's note step aside (`#vtitle` and the
    navigation button still say where this is); the Den draws a 48px top bar (Back to AXIOM, the desk, the day and
    window, model calls today, Refresh, `?`) and a 44px rail: the tabs (Today is named **Board**; the id is still
    `den-tab-today`) and the checks as pills (`.den-strip`, one pill a check with its count; five since release 8, no
    collection gap; a pill opens its findings, each with whether the brief covers it and its one action). The frame rules are in `den.css`
    only, on `--dn-*` tokens scoped to `#den-root` (the app tokens the older rules and the job console read are
    re-pointed there); Manrope and DM Sans from `docs/vendor/fonts/`; dark only. **The Board** replaces the five
    tables: every row is a card (`article.den-row[data-kind][data-key]`: media, social, actors, narratives,
    upcoming) in **Unsorted** (search, a kind filter with counts, Undo, cards by
    weight with pinned first, folded Low weight and Set aside, a line for each kind with no row and why) or under a
    column for each section of the desk (`section.den-col[data-sec]`, from the desk's `sections`; its number key, a
    state chip, the checks it has not covered, Write, an excerpt of its words; the Source List column is built, not a
    place to file). A card is filed by dragging, by focusing it and pressing the section's number (1-9, 0), or by
    its select. **Filing pins:** a row the worker can pin goes through `POST /den/pin` exactly as the Pin button
    does; a narrative or a date is not sent (the worker pins archive rows only). **Which section a story or post
    sits under is the desk's record since build p66** (`DEN.md` s.6.11): `den_marks.section`, written by
    `POST /den/pin {section}` (`''` is Unsorted and keeps the pin; a pin that says nothing keeps the section; an id the
    desk has not, or the Source List, is `400 unknown_section`), returned as `section` on every media, social and
    actor row (`''` when unfiled; narratives and dates carry none), and adopted by the page over this browser's note
    (`adopt()` in `DenApp`, a hidden section read as Unsorted; localStorage `ax_den_file_<desk>_<Sydney day>`
    `{cardKey: sectionId}` mirrors the worker, and stands alone only for narratives and dates, which the worker does
    not pin, or under a worker older than the page; the first board with sections seen on a computer sends its earlier
    notes to the worker once, `ax_den_sec_sent_<desk>`). The Den opened on a tab other than the Board reads the window
    once too (`GET /den/board?desk=`, no checks) so the Brief's evidence is the desk's record; the Board reads the
    window again after each filing. The open section is `ax_den_sec_<desk>`. `weigh(card, signals, now)` is the one pure function behind a
    card's weight (a base for the kind, reach on a log scale, outlets, growth since yesterday, a check that names
    it, recency), shown with its reasons; `covered(signal, brief, texts)` applies the worker's filing rule to the
    words in the editor. **The Brief** shows one section at a time between its outline and the evidence filed under
    it (the other sections stay mounted, hidden). Since release 8 (`docs/den-brief.js`, `DEN.md` s.10.3) a section is
    one page that opens **read** (each citation a numbered chip with the row's outlet or channel from the brief's
    `evidence` map, each flag at the sentence it concerns, cut the way `denCleanText` cuts sentences) and is edited in
    place: a sentence click, Edit or Tab opens the editor at that point, Esc or leaving saves once and reads again; the
    rating selects sit in the section they rate (`ratings.items` matched by id; the rest stay in a bar); an evidence
    card, headed by its source in words (the id only in its accessible name), inserts its citation at the caret -
    only an id the brief's evidence holds is offered, since the worker removes any other. **What is stored is
    unchanged**: plain text with `[K:id]` tokens. "Pull from the rest of the window" files a card
    under the open section from the Board's own read (lifted into `DenApp`; the Brief tab reads no board and falls
    back to the brief's evidence map). A foot bar holds the save state, words, flags, checks not yet mentioned (both
    buttons since release 8, never a collection gap), History and
    Compare (a drawer), Export (the four exports in one menu), Draft again, Save changes, Mark as filed / Reopen. A
    draft shows the time so far and no percentage. Watch's Delete asks in the Den's own dialog; Collection's
    console opens under the row that started the job. **Reads:** the Board still makes one
    `GET /den/board?desk=&missed=1` and no `/den/missed`; the brief is now read when the Den opens
    (`GET /den/brief`, one row) so the columns can show it, where it was read on the first visit to Brief.
    Harnesses: `tests/den-browser.mjs` (32: the 27 kept, with the table assertions moved to cards, columns and
    pills, and five new - the focused window and the way back, the first card on the first screen at 1366 x 768,
    filing by key with the pin, Undo, a reload, the select and a drag, the Write surface and the pull, citing at the
    cursor), `tests/den-inject-browser.mjs` (60), `tests/studio-tokens-test.mjs` (5: TK5 holds the Den's inks to
    AA); fixture helpers `CARD`, `cards`, `checks`, `sec`, `exportItem`. **Not verified:** nothing was seen against
    the live worker or real rows (weights and column widths on a busy day), and the drag was tried in Chromium only.
    Merged to `main` and live on GitHub Pages on 14 November 2026.
  - **Filing follows the desk (15 November 2026; build `2026-11-15.studio-p66`, page `den.js?v=r50`; branch
    `claude/den-section-marks`).** The section rides on the pin (above); `tests/den-worker.mjs` DK21 (21), and
    `tests/den-browser.mjs` (33: the filing case opens a second browser as another person; a new case opens on the
    Brief tab on another computer and its Unfile reaches the worker). Merged to `main` (c057ef9) and live on GitHub Pages on
    15 November 2026; the owner deployed the worker the same day (11:49 UTC, deploy token `6709076c463c0290`), so
    filing is shared.
  - **The four items s.6.10 left, and the quiet desk (15 November 2026; page `den.css?v=r47`, `den.js?v=r51`; no
    worker change; branch `claude/den-storyboard-next`; `DEN.md` s.6.12).** Page only. **Bulk set-aside:** a tick
    (`input.den-pick`) or a shift-click selects Unsorted cards the worker can set aside; the `.den-bulk` bar takes one
    reason and sends each row through `POST /den/aside` in turn (the mute offer and one Undo as by hand). **A citation
    chip** (`button.den-cite` under As it reads) scrolls its card in the evidence pane into view and focuses it
    (`li.den-evitem[data-cite]`, lit for a moment); the card's Open link is the next press. **A meter** (`[role="meter"]`
    in `.den-budget`, used of cap from `budget`, the same title as the count). **A day picker** (`input[type=date]
    [aria-label="Day"]` in the top bar, today by default, never later): another day sends `to=` (the last millisecond of
    that Sydney day, `dayEnd`) on `/den/board` and `/den/missed` and `day=` on `/den/brief`, the top bar says "not
    today" with a Today button, nothing drafts for another day, the filing note is kept under that day, and the day is
    never kept across opens. **Compact empty columns** (`.den-col.empty`, `--dn-col-w-c`): a section column with no
    card is 160px wide with its key, state, Write and drop zone, and opens to full width when a card is filed under
    it. `tests/den-browser.mjs` (36), `tests/den-inject-browser.mjs` (60), `tests/den-worker.mjs` (21).
  - **Release 8, the release-ready Den (16 November 2026; build `2026-11-16.studio-p67`, page `den.js?v=r52`,
    `den.css?v=r48`, `den-brief.js` / `den-brief.css` / `den-desk.js` / `den-desk.css` / `den-tour.js` / `den-tour.css`
    at `?v=r1`; branch `claude/den-release`; `DEN.md` s.10 is the hand-over).** The page is split along its seams:
    `docs/den.js` (shell, rail, Board, top bar, `DenApp`) calls the factories `window.__DEN_PARTS.brief(D)` and
    `.desk(D)` once with its shared names; the tour is a standalone script on `#den-tour`. What binds:
    - **Collection gaps on the Collection tab only** (the owner, 16 November 2026, reversing "an empty table is never
      read as a quiet day" outside Collection): five checks on the rail; no gap line on the Board; no gap in any
      column, foot or filing count (a gap-only filing files in one press); Collection's first panel **Not delivering**
      (`[data-tour="gaps"]`: the reason in sentences, setup names under a closed "Setup details", one action); a
      neutral CSS dot on the Collection tab (`data-attn`, `aria-description`, the tab text stays "Collection"); Watch
      shows the last good read, never a collector's `last_error`. Failed reads still show on every tab. The p67 draft
      gets no gap and one built line, `CHANNELS READ IN THIS WINDOW: ...; not read: ...`, and is told never to write
      about collection, collectors, sign-ins or repairs, nor read an unread channel as quiet. Open for the owner: the
      p67 filing revision note still records "; not read in this window: <channels>", which the Brief's History hides.
    - **The section editor** (`docs/den-brief.js`): read by default, edited in place, Esc or leaving saves once;
      evidence cards headed in words, filing words ("Add to this section", "Remove") only on rows the desk can file;
      citations inserted at the caret as one save; `DEN_EDITOR_STACK = false` restores the stacked layout. Storage is
      unchanged (`[K:id]` in plain text). Worker p67: every evidence id records `text` (160) and `sub` (120), returned by
      `GET /den/brief`; an `S:` label is "<platform> post" only; a brief started by hand holds the window's evidence;
      a save merges ids collected since; an uncited flag survives later saves.
    - **The guided tour** (`docs/den-tour.js`, 24 steps in six chapters): finishes a step only on the person's real
      action; never presses a Den control, makes no request (no `fetch(`, `XMLHttpRequest`, `AXUI`, `.click(`), never
      spends (a `data-paid` control is ringed with its cost and pressed by the person or not at all; a sample path
      costs nothing); a read key sees every step shown, not done. Memory: localStorage `ax_den_tour`. Entry: a first
      visit's welcome, "Carry on with the guide?", then "Want the guide again?" on each open until "Don't ask again";
      the Guide button beside `?` and the Keyboard sheet replay it. Removing its two tags from `index.html` removes it.
    - **Working titles and naming** (D4 amended, `DEN.md` s.10.5): every narrative has a computed working title
      (`auto_label`; only a news headline that passes a strict no-person check, else a template from the issue,
      register names and plain lower-case words; never a comment or a post); `named` = person | model | auto on the
      Board, tagged "working title"; the morning window drains the queue of the last seven days, client issues first,
      20 calls and four minutes at most, within `NARRATIVE_DAILY_CALLS`; `NARRATIVE_AUTO=tick` (off) names on held ticks
      on ledger scope `narr_auto`, `NARRATIVE_AUTO_DAILY_CALLS` (24).
    - **A wider net** (`DEN.md` s.10.6): the tick timed per stage in KV `tick_last` and shown with `pipeline` on
      `/den/collection`; core-feed rows tagged and archived before the 120 cut (600 a tick); a back-fill of 300 untagged
      news rows a tick (KV `tagfill`); Bluesky search on `api.bsky.app` with a 403 fallback, desk terms first, stopped
      after three failures in a row and at 180 s; registered X accounts every run (20); 14 Google News issue queries a
      lexicon run; three seed sources, unverified.
    Harnesses (all N passed, 0 failed on the release head): `node tests/run.mjs check` (30), `tests/den-worker.mjs`
    (22), `den-release-worker` (6), `den-autoname-worker` (15), `den-widen-worker` (11), `narratives-worker` (18) and
    `ai-automation-worker` (4) both unchanged, `widenet-worker` (12), `social-worker` (16), `collect-hardening-worker`
    (19), `auth-policy-worker` (20), `studio-tokens-test` (6), `den-browser` (36), `den-inject-browser` (60),
    `den-gaps-browser` (12), `den-editor-browser` (12), `den-collection-browser` (10), `den-tour-browser` (11),
    `den-visual-browser` (14), `den-release-browser` (7). **Not verified:** the live worker and real rows, a real draft
    under the new prompt, working titles on real clusters, Bluesky from Cloudflare's egress, the tick's real wall
    clock and CPU, the tour on a live desk, Firefox and WebKit. Merged to `main` (93bf0fd) and live on GitHub Pages on
    16 November 2026; the owner deployed the worker the same day (06:08 UTC, deploy token `aa4787ea59c482f4`;
    `DEN.md` s.10.8).
  - **Weekly desks (build p70, deployed 17 November 2026; `DEN.md` s.10.12).** The morning draft drafts a daily desk every morning
    as before and a weekly desk only on its report day, `options.weekday` (0 Sunday to 6 Saturday, on the Sydney calendar,
    Monday unless set; saved by `POST /den/desk/update`, any other value dropped). `tests/den-weekly-worker.mjs` (3).
  - **The real-data fixes (build p71, deployed 17 November 2026 19:11 UTC, token `b57b52bbbe82758e`; `DEN.md` s.10.13).** Every fix the real-data
    check of 17 November called for that needs no decision of the owner: what the draft is told (the reader, platforms,
    continuity, positions and names rules; her guides and lengths; `options.title`, `options.channels`), which evidence
    reaches it (relevance first; a check's or pin's row always sent; folds, outlet names, clean links, engagement as read;
    the sponsored label for `DEN_SPONSORED_HOSTS`), the strip, tone and the window before (citable bursts; tags compared
    only from their change: `DEN_TAG_P71`, KV `den_tagsince`), the figure check and upcoming dates (the CK36 table of every
    case the reviews listed), the document (one numbering, her header, ratings where they belong), collection (five
    sources, the MCA mentions issue, three matchers, a listing's first read as a baseline, `POST /sources/listing` for the
    Mac agent), and the morning draft (a guarded write, a deadline, make-up ticks within two tries a desk: KV
    `den_cron_left_<day>`, `den_cron_day`). Seven harnesses: `den-p71-prompt` (14), `-signals` (20), `-checker` (41),
    `-rank` (19), `-export` (25), `-sources` (29), `-merge` (4). Page den.js r58, den-brief.js r6, overview.js r2.
  - **Today's report (build p72, release 9; `DEN.md` s.11).** A report-first room for the analyst (tab id `report`, Alt+0):
    Your reports with their state today (`GET /den/desks?day=` head, today, drafting, morning), the report as it will be
    pasted, Check before you send (one list, one count, each fix in place; `docs/den-flags.js`), Copy for Google Docs
    (`nodraft=1`) and Mark as sent (D2 `acknowledge:'left'`), Next, a Sources drawer (stories, posts and added links only).
    The workbench's section page gains the pane (Part A) and the same list; its words follow D8 (Mark as sent, Send anyway,
    AI drafts, Sections and sources, Must mention, Alerts). The worker adds the review column (`POST /den/brief/review`,
    `review_rev`), flags with FNV keys (denwords on, compare/unread/mark/rating off behind `options.flags`), H: added
    sources, nosource, filing's `left`, hash `U:` ids, and no names for guest readers. The tour is no longer offered on
    open. Page `den.js` r63, `den-brief.js` r11, `den-desk.js` r3, `den-tour.js` r2, `den-flags.js` r3, `den-today.js` r2.
  - **The coverage report (24 November 2026; page `den-snapshot.js?v=r2`, `den-snapshot.css?v=r2`, `den-today.js` r3, `den-today.css` r3, `den.js`
    r64; no worker change; `DEN.md` s.12).** A monitoring-service style page of figures beside her report: **Coverage report** in
    Today's top bar, More tools and the workbench's bar opens a dialog with six headline figures and their change against the
    window before, mentions by hour and channel, share of voice by issue, the channel mix (delivering channels only), top
    outlets, tone where rated, top stories, most engaged posts, public voices, narratives, dates coming up; Print or save as PDF
    and Download .html. Counted in the browser from `GET /den/board` (twice: the window and the one before it), one
    self-contained document in a sandboxed frame, every text escaped, nobody named but registered actors and MPs, no model
    call. `tests/den-snapshot-browser.mjs` (12; after review: the focus trap, keys behind the modal, Sydney buckets,
    cut lists as "150+", the worker's pick of dates).
  - **After the training call (8 December 2026; build p80; page `den.js` r65, `den-today.js` r4, `den-today.css` r4,
    `den-desk.js` r4, `den.css` r56; `DEN.md` s.13).** Today's bar always carries **All reports (n)**, every desk under its
    client (a first open seeds Your reports with one client's desks, and the others were two presses away); **Search**
    (`GET /den/search?desk=&q=&issue=&days=`, read role, no model call: the client's archive rows that carry every word,
    copies folded, and passages of the client's own reports; never a subscriber read's text); a daily desk's Monday report
    can cover the weekend (`options.weekend`, off unless set: `denWindow` reads 48 hours further back when the default
    window ends on a Monday in Sydney; `win_h` on `GET /den/desks`; `denSys(desk, only, win)` tells the draft a Monday
    window is three days, and the workbench's bar counts the shown day's window with `winH`); a tab left open is told when
    a newer page is published (`useNewer` in `den.js`: a line with Reload when a `?v=` mark is a higher number, never a
    reload by itself). The bar gives way under 1500 px (labels, then tabs) instead of running off the window. A guest
    link cannot write in the Den (`axGuestGuard`): an analyst who edits needs an `AXIOM_KEYS` entry.
    `tests/den-p80-worker.mjs` (8), `tests/den-p80-browser.mjs` (6).
- **Release 7, public-record routes (build `2026-11-11.studio-p60`, page `den.js?v=r47`; `DEN.md` s.8 is the hand-over).**
  Keyless public routes only; no signed-in route added, no decision changed, no model call.
  - **The public reader, `pubFetch(env, url)`**: every new route fetches through it, and it is where the rules live -
    robots.txt obeyed (`robotsAllows`, cached a day in KV `pub_robots_<host>`), an honest user agent (`pubUA`:
    `AxiomPublicRecord/1.0`, or the var `PUBLIC_UA`), `PUB_PACE_MS` = ten seconds between requests to one host (not a
    setting; kept per isolate), and a refusal (401, 403, 407, 429, a challenge page) recorded in KV
    `pub_refused_<host>` and not asked again for a day (`refused`, then `refused_backoff`); a sign-in page is
    `login_required`. Never a retry, a proxy or a solved challenge. Do not fetch a new public source any other way.
  - **Source methods `public` and `process`** (`urls.public`, `urls.process` + `ptype` + `house`; seed key `b`).
    `public` files a headline and a link, never a body. `sourceRun` counts a method that answers `quiet` as a success
    with no items; a refused source is not due again for a day.
  - **The process calendar**, D1 `den_process(id, juris, house, type bill|inquiry|motion|disallowance|regulation|
    decision, title, stage, url, issues, next_date, next_what, dates, submissions, src, seen, updated)`:
    `processParse` (labelled status and dates only; a date with no year is not read), `processNotices` (a notice on a
    client issue; the agency's own `cmm` issues do not count), `srcProcess` (first sight and each stage change file one
    `news` row with `meta.process`). `GET /den/process?ns=|desk=` (read), `POST /den/process/add` (full).
    `denBoard` puts `processUpcoming()` first in Upcoming, marked `recorded`. Submitters' names are never read.
  - **`hansardSweep`** (kind `hansard`, once a Sydney day a client, needs `OPENAUSTRALIA_KEY`; the speaker named only
    from the MP register), **`petitionCountersSweep`** (campaign pages' own counts, `meta.self_reported`, a daily
    snapshot; a count not found is `<host>_parse_failed`, never zero; `GET/POST /social/petitions/counters`),
    **`claimOf`** (`meta.claim {kind, sponsor, pollster, n}` on registry rows, "sponsor not stated" otherwise),
    **`bskyActorSweep`** (register accounts on Bluesky marked as public actors, own posts only, through
    `signalsIngest`; `bluesky` joined `DEN_INGEST_PLATFORMS` and `canonPermalink`), and **`POST /den/watch/seed`**
    (full; proposes campaign names as terms - nothing is proposed unasked). Job sources `hansard`, `blueskyaccounts`.
  - In Anne's Den, Collection (`PublicRecord` in `docs/den.js`): the desk's watched parliament pages (`pages` on
    `GET /den/process`: stage, next date, the last read or its failure) with Watch this page and Stop (`POST
    /den/process/remove`), the desk's petition counters with Add and Remove, and Propose campaign names. The pace is
    also shared across isolates through KV `pub_next_<host>`.
  - Every seed address and every parser is unverified until a live sweep: the fixtures in `tests/fixtures/public/`
    are invented stand-ins. Harness: `tests/den-public-worker.mjs` (12).

- **The first live run of the Mac collector (build `2026-11-11.studio-p59`, page `?v=r45`; `DEN.md` s.3.1).**
  - **Agent Reach v1.5.0 has no `facebook`, `instagram`, `youtube` or `login` command** (its commands: setup, install,
    configure, doctor, uninstall, skill, format, transcribe, check-update, watch, version). The release 3 command form
    was read from documentation and does not exist in the installed tool, so layer 2 collects nothing for those three
    until the owner chooses a backend. `reach_social.py` reads the real `agent-reach doctor` text (`doctor_marks()`:
    U+2705 usable, `[!]` needs configuration, `[X]` not installed, and the sentence listing channels still to unlock;
    `doctor --text` is not a command) and the real `--help` (`commands()`); a channel with no command is
    `no_command`, an answer in neither shape `unreadable`, never usable; `login()` stops before any question. The
    owner's paste is the fixture (`tests/fixtures/den/agent-reach-*-1.5.0.txt`) and the only real agent-reach answer
    anything is tested against.
  - **X search that does not work.** `tools/reach-x.py`: `X_REMEDY` (what to try: `uv tool upgrade twitter-cli`, then
    `--channels`) comes before `X_CAUSE`, inside the first 300 characters. `tools/reach-agent.py`: `x_check()` at the
    start and every ten minutes while down (`X_RECHECK`; one `twitter status`, never a search), `X_DOWN`,
    `offering()`, `serve()` (the loop, drivable by a test); after `XUnavailable` X leaves the offer at once, said
    once, and every poll carries `&down=x`. Upstream, checked on PyPI: twitter-cli 0.8.5 and xclienttransaction 1.0.3
    are the newest and both still carry the unguarded `.group(1)`, so the upgrade is not promised to work.
  - **Worker.** `agentBeat(env, agent, sources, down)` and `agentsSeen` carry `down`; `noCollector(source, agents)`
    writes the reason (`why: 'x_unavailable'` with `X_DOWN_REMEDY` when a live collector says X is down);
    `bridgeExpire(env, {source, maxAgeMs})` fails queued jobs nobody can serve - every tick after
    `BRIDGE_STALE_MS` (30 minutes; the morning plan keeps its twelve hours), and at once for X when
    `/bridge/done` reports `x_unavailable` (unless another live collector offers X); `jobTail` skips the
    three-minute wait when a live collector reports the platform down.
  - **Topics.** `topicRun` queues an X job only when a live collector offers X and none for that topic is still
    waiting; otherwise it says once why (`xSkipped`). The keywords "came round twice" because every run queued one
    and nothing removed an unserved one. `topicMpPosts()` is the stand-in for the MP accounts: posts already held
    with `meta.mp` (the keyless timeline reader) that carry the keyword, returned by `topicResults` under `x` with
    `held: true` and `xNote`. Nothing new is fetched.
  - **After the deploy, same day (tools only; `DEN.md` s.3.2).** Seen on the owner's Mac and the live worker: the
    agent offers `reddit, render`, says once that X is not offered and claims no X job. twitter-cli is pipx-installed
    at 0.8.5 / xclienttransaction 1.0.3, and the unreleased 0.8.6 did not fix X search: **no fix exists upstream.**
    The collector runs from its own environment (`~/.axiom-reach/venv/bin/python`; Homebrew's Python refuses pip).
    `x_versions()` / `x_remedy()` in `tools/reach-x.py` say which case a machine is in ("Nothing to do on this Mac"
    on the newest; the pipx or uv command when behind). `--install-launchd` uses the Python that runs it
    (`launchd_command`). **Decision D7 amended (the owner, 11 November 2026): YouTube keyword search reads through
    yt-dlp directly** (`backend()`, `run_ytsearch()`, `ytdlp_ready()` in `reach_social.py`: public search, no sign-in,
    no cookies; a bot check is a challenge; names never carried; switched on once with `--login youtube`, status
    `not_switched_on` until then). Its field names are unproven until the first dry run on the Mac. YouTube is not yet switched on
    (`--login youtube`).
  - **The backend the owner chose (11 November 2026; `DEN.md` s.3.3): Facebook and Instagram through opencli, the tool agent-reach installs for them.**
    When agent-reach has no command for the channel and opencli is on the machine (`NATIVE`, `use_native`), `reach_social.py`
    runs it itself (YouTube keeps its own yt-dlp path above): Facebook search is `opencli facebook search` and Instagram's registered accounts are
    `opencli instagram user`, both in the Chrome a person signed in to. opencli can also write (like, follow, post):
    `OPENCLI_READS` is the whole list of commands this collector may run and anything else raises before a process
    starts. Facebook and Instagram stay `needs_login` until a person runs `--login <platform>` (the warning, the
    question, `opencli <site> login`, then `whoami` must report someone); each job asks `whoami` first and never logs
    the name. A Facebook result's `title` is never read (it can be a person's name) and only post addresses are kept;
    this route gives Facebook no counts or dates. Instagram posts with no address fail as `instagram_no_address`. A
    refusal is read from the error stream, never from a post's own words. A sign-in the platform refuses (429, a verification)
    pauses it 24 hours and a second `--login` inside the day asks nothing. `whoami` is the one real opencli answer
    seen (it confirmed the Facebook switch-on); every sweep answer in the tests is a stand-in until the first sweep.
  - Harnesses: `tests/reach-agent-test.py` (41), `tests/reach-channels-test.py` (141), `tests/den-reach-worker.mjs`
    (9), `tests/topics-worker.mjs` (4).

## The research agent

POST `/research {q, ns?, hours?}` (key-gated, full role — it spends API
tokens): `researchRun()` plans 3-4 Google News queries with Claude, sweeps
each, reads up to 3 pages live (`pageGrab`), cross-references `arc_items`
(LIKE) and `mindRetrieve(ns||cmm)`, then synthesises a cited dossier
([W#] pages, [N#] news, [A#] archive, [S#] Mind). The run is archived as
kind `research` and logged to `mind_runs`. In-app: the Deep Research panel
on the Analyst view (query + client scope, staged progress, rendered
dossier, source list, Save to the Mind as kind `research`).

## Opposition ad monitoring (paid political persuasion)

Kinds `oppads*` in the archive hold disclosed political advertising.
`python3 tools/oppads.py all --key KEY` streams Google's political-ads
transparency bundle (public, daily), keeps the Australian rows and loads
`oppads_gadv` (advertiser lifetime AUD), `oppads_gweek` (weekly AUD spend)
and `oppads_gad` (creatives with targeting); re-runs are url-deduped. The
cron sweeps Reddit's own disclosure feed (r/RedditPoliticalAds, AU-filtered)
into kind `oppads` every tick. Map node: `x_oppads`.

## Campaign performance (the feedback loop)

Archive kind `campaign` holds one row per campaign per day across Meta,
LinkedIn, Google Ads, Reddit, Snapchat (and Pinterest/TikTok when pulled),
`meta.ns` tagging the owning client (account-name rules in
`tools/supermetrics2rows.py`). History is pulled through the Supermetrics
MCP in this session (query per platform, results saved as tool-result
files), converted with `tools/supermetrics2rows.py <platform>=<file> ...`
and loaded with `tools/archive-push.py rows.json --key KEY` (url-deduped,
re-runs safe). The worker's Meta sync (`metaInsights`) keeps Meta current
without a third party. Map node: `o_campaign`.

## Social engagement and audience comments

Beside `campaign` sit four more archive kinds: `engagement` (Meta campaign-
day reactions/comments/shares/saves/video views), `adcreative` (each ad's
copy plus lifetime engagement), `social_post` (organic Facebook/Instagram/
LinkedIn post performance) and `comments` (comment text with `tone` -1/0/1
from a colloquial lexicon; author names are never stored). Pull via the
Supermetrics MCP (Meta Ads for ads; Facebook Insights, Instagram Insights
and LinkedIn Pages for organic - those expose comment text as
`post_comment_text`, `media_comment_text`, `share_comment`), convert with
`tools/supermetrics2social.py <dataset>=<file> ...` and load with
`tools/archive-push.py`. The worker's `metaComments()` sweeps comments on
the posts behind each account's ads every 6h (needs pages_read_engagement
+ pages_read_user_content on the System User token) and tags each one with
`issueTag()`, so an audience comment is filed under the client issue it
argues about, the same ids the Reddit rows and the Sentinel use.

## The Audience view (Ads · Social · Comments & sentiment)

In-app view `v-audience` with three tabs, a client-scope select, a date
range, and a **Load data** button that pushes a prepared rows file
(`campaign-rows.json`, `social-rows.json`) straight into the archive from
the browser - same 150-row batches as the CLI, with progress and a verified
count, so loading never needs a terminal. Empty panels diagnose themselves
(what the archive holds, and a Run archive diagnostic button that calls
`/archive/selftest`). It reads aggregates the worker computes over the archive with
SQLite `json_extract`: GET `/perf/ads` (spend/impressions/clicks/leads by
platform, day, client; top campaigns with CPL), `/perf/social` (engagement
by day, most-discussed organic posts, ad copy ranked by engagement rate),
`/perf/comments` (tone totals and by day, latest comments, per-post heat,
attack-line counts over hostile comments) - all read-role. POST
`/perf/analyse {ns,days}` (full role) has Claude group the recent comments
into themes with verbatim quotes, risks, openings and ready replies;
results are logged to `mind_runs` as mode `sentiment`. Harness: `aud.js`.

## Signals: Reddit, X, LinkedIn and Meta (internal agency sentiment)

The `v-signals` view (React island, `docs/signals.js`) holds public conversation
about our clients in one shape across four platforms, with a **live console**
that shows the collection happening. Pressing **Sweep** does not fetch in the
browser: it creates a JOB (`POST /bridge/run {source,params}`). Sources the
worker can reach run there and narrate into the job log; sources that need a
logged-in machine are left queued for `tools/reach-agent.py` on a Mac, which
claims them (`GET /bridge/next`), runs the collector, and streams every command
and its answer back (`POST /bridge/log`) before reporting the outcome
(`POST /bridge/done`). The view tails `GET /bridge/job?id=&after=` either way,
so `$ twitter search "fuel tax credit" ...` and its answer appear as they run.
Tables `bridge_jobs` and `bridge_log` in D1; `GET /bridge/status` lists the
connected collectors (KV heartbeats) and which sources are configured.
`jobRoute()` decides where a job runs **by capability, not by category**: X
always goes to the desktop; Reddit goes there too whenever a live collector
offers it, because Reddit 403s Cloudflare's whole network - the worker keeps
Reddit only when `REDDIT_CLIENT_ID`/`SECRET` are set, since OAuth reads do work
from the cloud. A worker-side Reddit job probes one listing before sweeping and
fails immediately with the fix if that probe is refused, instead of spending
three minutes being refused thirty more times.

Per platform:
- **Reddit** - the sweep described below; worker-side where Reddit allows it,
  desktop-side reliably (`tools/reach-reddit.py`). Kinds `reddit_thread` /
  `reddit_comment`.
- **X** - desktop only. `tools/reach-x.py` drives `twitter` (public-clis/
  twitter-cli) with the client keywords, reads the replies under the posts that
  drew argument, and files kinds `sig_thread` / `sig_comment` with
  `meta.platform: x`. **Signed in is not the same as able to search:** X needs
  an `x-client-transaction-id` header on search and ignores it on `status`, so
  when twitter-cli's generator breaks upstream (`Failed to init
  ClientTransaction` on stderr) the session authenticates and every search 404s.
  `assert_searchable()` raises `XUnavailable` before a sweep that would return
  nothing and look successful; the agent reports it as `x_unavailable` so the
  job log names the platform rather than blaming the collector, and a 404 from
  any call carries the explanation. Handles and display names are never stored; permalinks use
  the `x.com/i/web/status/<id>` form, which carries no handle.
- **LinkedIn** - the clients' own pages through LinkedIn's own API:
  `linkedinSweep()` reads `/rest/posts?author=<org urn>` and
  `/rest/socialActions/<urn>/comments`. Needs the secret `LINKEDIN_TOKEN`
  (r_organization_social) and the var `LINKEDIN_ORGS`
  (`urn:li:organization:123:mca,456:aep`). There is no scraping path and none
  is wanted; without the token the view says exactly what to set.
- **Meta, organic** - `metaOrganicSweep()` reads each page's own posts and their
  comments through the Graph API (`META_PAGES` = `123456:mca,789012:aep`), which
  is where most of the argument happens. The ad-side sweep (`metaComments`) and
  the whole Supermetrics path are untouched - **ad comments and campaign
  performance stay in the Audience view**.

**The Australian gate.** The keyword pass searches all of Reddit (and X), so a
generic client term - "interest rates", "gas prices", "question time" - also
finds American and British threads, and the wide matchers tag them. A hit
outside the watched subs is kept only when something on it says Australia
(`AU_RX` in the worker, mirrored in `tools/reach-reddit.py`: sub name, place,
institution, politician, masthead, or one of our clients' own terms). **The
search term that found a thread is not evidence on its own** - most client terms
are ordinary English elsewhere and `AU_RX` contains those very terms, so folding
the query into the checked text passed every American hit; a query vouches for a
thread only when the query itself names Australia (`AU_QUERY_RX`), so
"nuclear power australia" and "v/line regional rail" hits stay while
"fuel tax credit" and "rising tide protest" hits must earn it. The console
logs "N hits, M Australian kept". Threads filed before the gate are hidden by
`/signals/threads` (default `sort=relevance`: issue breadth, comments held,
busyness; `sort=new` for time order; `all=1` shows the off-topic rows, `noise`
counts them) and deleted by `POST /signals/prune {platform:'reddit'}` (full
role) with their comments. In the view: an order select, an "N off-topic
hidden" toggle and a Prune button on the Reddit tab. The desktop collector reads
comment trees for the 60 highest-weight threads by default (`--threads`).
**Load live comments** on a Reddit thread is a job too: `POST /bridge/run
{source:'reddit', params:{thread,sub,title,permalink,commentsPer}}` - routed by
`jobRoute()` like a sweep, so it runs on the Mac collector (`job_reddit` with a
`thread` param runs `rdt read`) whenever Reddit refuses the worker, and the
Comments panel tails the job and shows where it ran. `/reddit/comments?live=1`
remains for a worker that holds Reddit app credentials.

Read routes (read role): `/signals/threads?platform=&days=&issue=&q=&sort=&all=`,
`/signals/comments?thread=&platform=`, `/signals/status` (counts and tone per
platform, what is configured, who is connected). Full role: `/signals/analyse`
(Claude reads the platform in its own register - LinkedIn is professional and
named, X is fast and adversarial, Meta is emotive, Reddit runs ahead of
mainstream) and `/signals/mind` (a digest into the Mind, kind `signal`).
Harnesses: `signals-worker.js` (33 route tests), `signals.js` (24 browser
tests), `reach-agent-test.py` (17 collector tests).

## Topics (keyword research for SIFA and for us)

SIFA, the partner system, hands AXIOM keywords and topics; AXIOM researches
each one across everything it can reach and hands the results back. Contract
for SIFA's developers: `SIFA-INTEGRATION.md` at the repo root.

- **Keywords in.** `sifaPull()` GETs `SIFA_URL` (default
  `https://sifa.wearecuriousminds.com/api/keywords`) with the secret
  `SIFA_TOKEN` as bearer; `topicNormalize()` reads any shape (array of strings,
  array of objects under data/keywords/items, fields keyword|term|name,
  topic|category, client|ns, priority) into D1 `topics`. SIFA may also push:
  `POST /sifa/keywords` gated by **its own** bearer, the secret
  `SIFA_INBOUND_KEY` (`sifaInbound()`, timing-safe), never the AXIOM key.
  `topicsCron()` pulls hourly and researches the two stalest active topics per
  tick; `POST /topics/sync`, `/topics/add|update|delete` and `GET /topics/probe`
  (raw SIFA answer) are the manual path.
- **The research job** (`topicRun`, bridge source `topic`, worker-side):
  Google News for the keyword, for the keyword with MP/minister/opposition, and
  for the keyword on government and party sites (`TOPIC_STATEMENT_SITES`);
  Hansard through OpenAustralia when `OPENAUSTRALIA_KEY` is set
  (`hansardSearch`); the archive across every kind; the Mind for the client
  namespace; then two child jobs - X restricted to the MPs' own accounts
  (`from:` handles from the register, replies included) and the Reddit keyword
  pass with `listings:false` - both stamped `meta.topic`. SIFA sends generic
  nouns ("guns", "shooting"), which searched worldwide return American
  discussion that the Australian gate then throws away, so `auQualify()`
  appends "australia" to the open search unless the keyword already names it;
  the X `from:` account searches keep the bare term (`fromQueries`), those
  accounts being Australian by definition. Hits are filed as
  kind `topic_hit` (`meta.source` news|statement|hansard), the full brief goes
  to KV `topic_brief_<id>` with a pointer row of kind `topic_brief`, and the
  brief is strict JSON from Claude: summary, volume, positions (who, role,
  stance, evidence, source), coverage, statements, changes, risks, openings,
  watch, gaps - every item cited by source id.
- **The MP register** (`mps`): every sitting member and senator from Wikidata
  (`mpsSync`, SPARQL on P39 without an end date; X P2002, Facebook P2013,
  Instagram P2003, party P102, electorate P768). `GET /mps`, `POST /mps/sync`.
  **MPs are public officials speaking in office: their name, party and house
  are kept on their own posts (`meta.mp`); replies and everyone else stay
  anonymous.** Meta pages of MPs cannot be read through the Graph API without
  Page Public Content Access, so Facebook stays a register field for now.
- **Results out.** `GET /topics/results?id=&days=` and, for SIFA,
  `GET /sifa/results?keyword=` / `GET /sifa/topics` / `POST /sifa/run` -
  brief, news, statements, hansard, MP posts on X, Reddit threads, comment
  tone, and the child job states.
- In-app: the Topics view (`docs/topics.js`): SIFA and register status chips,
  Sync from SIFA, Probe, Sync MPs, add a keyword with a client, the keyword
  list with client select, active toggle and Run (job console), and results by
  tab with the brief first. Harnesses: `topics-worker.js`, `topics.js`
  (browser), and the topic cases in `reach-agent-test.py`.

## The Engine (the memory the model cannot work without, and how it learns)

The Engine is not a fine-tune. Claude and Gemini stay the reasoning muscle;
the Engine is the memory around them, the watchers that feed it, the
corrections that shape it, and the record of what worked. Namespaces stay
walls: a client's corrections and exemplars never reach another client.

- **Corrections (Teach mode).** `POST /engine/fix {ns,task,scope,wrong,right,
  why,source}` turns one correction into a standing rule - Claude compiles it
  (`engineCompileFix`, plain fallback if Claude is down) - stored in D1
  `engine_fixes` with who taught it and when, `scope` client or all, `task`
  tiles / copy / analysis / any, switchable (`/engine/fix/update`) and
  deletable. `engineRules(env, ns, task)` builds the prompt block ("LEARNED
  CORRECTIONS - N in force; these outrank taste") and counts hits;
  `releaseCompose()` includes it on every build (the console logs "applying N
  learned corrections"), and Ad Lab / Studio append the `task=copy` rules to
  the client playbook via `ccPlaybook()`. In the Release Desk every tile has
  **Fix this** (what it wrote, prefilled; what it should have been; why; scope;
  reach) and the **N learned** panel lists, switches off and deletes rules.
- **Outcomes.** `POST /engine/outcome {ns,surface,ref,n,verdict,why,...}`
  records **Approve** / **Kill** on a tile in `engine_outcomes` and files a
  WIN/LOSS exemplar in the Mind (kind `outcome`) so future briefs retrieve the
  wins and learn from the losses. This is also the approved corpus a future
  per-client style adapter would train on.
- **Artwork memory.** `POST /engine/artwork {ns,title,imageB64,mime,meta}`
  has a vision model (`engineDescribe`: `GEMINI_MODEL` if set, else
  gemini-3.6-flash, then gemini-2.5-flash) catalogue a past
  creative - layout, palette, typography, every word on it, tags - stores the
  image in R2 `art/<ns>/<id>` (served by `GET /engine/art?id=`), files the
  description in the Mind as kind `artwork`, and records it in `engine_art`.
  `GET /engine/artworks?ns=` lists them. **The image is kept even when the
  describer fails** (quota, key, outage): the row's description starts
  `[not yet described]` with the reason, the answer carries a `warning`, and
  `POST /engine/artwork/describe {id}` (one) or `{ns, limit}` (the undescribed
  ones, newest first, with `remaining`) fills the descriptions in later.
  `mindNs` on the upload sends the Mind document to a shelf of the client
  namespace (`mca_creative`); the image itself stays under `art/<ns>/`.
  **House references** (15 December 2026, `CREATIVE-STUDIO.md` s.74, in
  build `2026-12-15.studio-p84`):
  `meta.house: true` at filing, or `POST /engine/artwork/house {ns, id|ids,
  house}` on artwork on file (`tools/studio-house.py`), makes an artwork a
  picture the Studio attaches to any project of that campaign (or, filed
  without a campaign, of the client) whose own references leave a picture
  slot free; a brief that asks for a "new AI concept" gets none.
- **Ingest.** `python3 tools/engine-ingest.py <folder> --ns mca --key
  $AXIOM_KEY` walks an export folder: .txt .md .html .csv .json .docx (native)
  .pdf (pdftotext) go to `/mind/ingest` with kind guessed from the path
  (release / brief / slack / copy / doc) and date from the filename; images go
  to `/engine/artwork` with the folder as campaign. A state file in the folder
  (content hashes) makes re-runs pick up only what is new or changed;
  `--dry-run`, `--kinds`, `--force`, `--max`; `--house` files the images as
  house references.
- `GET /engine/status?ns=` sums what the Engine holds: fixes in force and
  applied, outcomes, artworks, Mind docs by kind. Roles: reading is read-role;
  teaching, approving and filing are full. Harnesses: `engine-worker.js` (29),
  `engine-ingest-test.py` (12), and the Teach / Approve / Learned cases in
  `release.js`.

Next slices, in order: the golden set (past releases and the tiles the team
approved, re-run on every prompt or model change and scored), the entity
graph (people, organisations, issues, opponents, journalists - a claims ledger
with sources), watchers writing to that graph, then per-client style adapters
once the approved corpus is large enough.

## The Source Registry and full text (Phase 1 of the intelligence expansion)

Everything AXIOM reads is data in D1 `sources`, not code: id, name, `tier`
(core / national / metro / regional / broadcaster / wire / independent /
official / party / polling / thinktank / sector / podcast / sweep), `juris`
(au or a state), the client `issues` it speaks to, ordered `methods`, `urls`
(`rss`, `wp` WordPress root, `json`, `sitemap`, `home` listing page, `site`
for Google News `site:`, `gnews` explicit query, `podcast` Apple-directory
search term), `schedule` minutes, `enabled`, and the health columns
(`last_try`, `last_ok`, `next_due`, `fails`, `method_ok`, `last_error`,
`latest_ts`, `alerted`). `SOURCE_SEED_EXT` in the worker (about 200 rows) plus
the `AU_FEEDS` core (mirrored as `core=1`, named by `CORE_META`) seed the
table through `ensureSources()`; the seed refreshes rows the operator has never
edited (`edited=0`) when its hash changes and never touches edited rows.
**Seed URLs are unverified until a sweep proves them** - that is the point of
the health table.

`sourceRun(env, src, {all})` walks the method chain - `srcRss`, `srcWp`
(`/wp-json/wp/v2/posts`, brings full text), `srcJson`, `srcSitemap`
(`robots.txt` -> news sitemap, follows one index level), `srcPodcast`
(iTunes search -> feedUrl cached in KV `pod_feed_<id>` -> feed; episodes
without a link file under their enclosure), `srcHtml` (`listingLinks()`:
article-shaped links on a listing page, undated, stamped at first sight),
`srcGnews` (`site:` or the query, `when:2d`, outlet suffix stripped to
`meta.outlet`), `srcRender` - and stops at the first that delivers, trying
`method_ok` first; the Probe (`all`) runs every method and reports each.
`sourceRows()` files kind `news` with `src` = source id and
`meta {reg:1, source, tier, juris, method, issues: issueTag(), dated, full, ft}`.
`sourceSweep(env, {ids|all|limit, log})` runs the due registry sources
(`next_due<=now`, oldest first, `SOURCES_PER_TICK` = 50) every cron tick,
writes one `source_health` row per attempt (kept to 4000) and updates the
source; `sourcesAlertDead()` posts once to Slack (`_default` webhook) when a
source reaches `SOURCE_DEAD_FAILS` = 6 consecutive failures (`alerted` 1, or 2
when no webhook is set); a later success resets it. Core feeds are fetched by
`buildAllNews` as before; the cron passes `onHealth` so `sourcesCoreHealth()`
mirrors their result, and a core feed switched off in the view is skipped
there too (KV `sources_core_off`, a mirror of the registry's `enabled=0` core
rows; since p73 it is rebuilt from the registry when it has expired, and
`CORE_OFF_DEFAULT` names the core feeds the seed switches off on a registry the
operator has not edited: `ozbargain`, a deals feed whose every post reached the
wire; `tests/newsroom-off-worker.mjs`). `/allnews` merges the registry's last-72h
archive rows (`json_extract(meta,'$.reg')=1`, marked `reg:1`) so the newsroom
shows the whole estate; `arcNewsSnap` does not re-file them.

Routes (read role for GETs, full for POSTs): `GET /sources?tier=&juris=&status=
&issue=&q=` (rows with `status` ok / failing / dead / stale / unverified / off,
`items24` and `latest_ts` from the archive, a `summary`, `lastSweep`),
`/sources/health?id=&limit=`, `/sources/probe?id=` (every method live; files
nothing), `/sources/export`; `POST /sources/add|update|delete|import|sweep|
report` (`sweep` with up to 5 ids runs inline with `tried` per source, more or
`all` becomes a bridge job `sources` the console tails; `report` is how the
Mac records a render probe; core feeds cannot be deleted or re-pointed, only
switched off).

**Full text.** `fullText(env, url, {light, save, render})` tries, in order:
Google News link decode (`gnewsDecode`: base64 id, else the interstitial's
`data-n-a-sg`/`data-n-a-ts` through `batchexecute`), the page itself
(`extractArticle`: JSON-LD `articleBody`, then `<article>` paragraphs, then
`<main>`, then the page's paragraphs; `FT_MIN` = 600 chars; paywall signals
noted), AMP (`<link rel=amphtml>`, `amp.<host>`, `/amp`, `?outputType=amp`),
Google's AMP cache (`cdn.ampproject.org/c/s/`), the Wayback Machine
(`wayback/available`, `id_` snapshot; `save=1` requests a snapshot first),
archive.today (`archive.ph/newest/`, fails soft), then a real browser. Every
attempt is returned with its reason. `GET /fulltext?url=|id=&save=&light=`
(read; a full key also files the result on the row), `POST /fulltext/save`
(the Mac writes back). `fulltextCron()` gives `FT_PER_TICK` = 40 news rows
under 48h with a body under 600 chars their text each tick (`light`: no
archive.today, no render unless `FULLTEXT_RENDER=1`), marks `meta.ft` with the
method, or `retry` then `none` after two failures with `meta.ft_err`. The worker
itself holds no credential for any publisher: from the cloud, paywalled copy
comes only from routes a publisher serves publicly, or not at all. The one
exception is decision D8 (11 November 2026, the owner): a source a person has
cleared is read on the Mac through the agency's own subscription, and that
text is kept apart from the archive (see the monitoring desk, release 4).

**Rendering.** `renderConfigured(env)` is true with `RENDER_URL` (an HTTP
service taking `{url}` and answering `{html}` - a Playwright box on AWS or a
Mac; `RENDER_KEY` sent as `X-Axiom-Key`) or `CF_ACCOUNT_ID` +
`CF_BROWSER_TOKEN` (Cloudflare Browser Rendering `/content`). Bridge source
`render` (`{source}` renders a listing page and files it; `{url,id}` reads an
article and saves it) runs in the worker when configured, otherwise
`jobRoute()` sends it to a Mac: `tools/reach-agent.py` offers `render` when
Playwright imports (`pip install playwright && playwright install chromium`),
`job_render` drives headless Chromium with `listing_links` / `extract_article`
mirroring the worker's, files rows through `/archive/add` (`meta.via: reach`)
and reports through `/sources/report` or `/fulltext/save`.

In-app: the Sources view (`docs/sources.js`, `#v-sources`): the strip (sources,
delivering by method, failing, dead, untried, items 24h, last sweep), a dead
banner, filters (search, tier, jurisdiction, status, client issue, method,
sort), the table (source, tier, jurisdiction, delivers via + fallbacks, latest
item, 24h, fails, status), and a drawer per source (facts in Australian
Eastern time, routes in order, urls, Probe every route with a per-method table,
Sweep now, Probe with a browser, Switch off, Edit, Delete, recent attempts),
Add source, Import / Export JSON. Harnesses in the session scratchpad:
`sources-worker.mjs` (23 route tests over a real SQLite behind the D1 API,
`d1lite.mjs`), `sources-browser.mjs` (13 browser tests), `reach-render-test.py`
(16 agent tests). The sandbox has no egress, so live per-source results come
from the first deployed sweep: read them at `/sources` or in the view.

## Social and community capture (Phase 2 of the intelligence expansion)

Beyond Reddit and the clients' own pages, the worker reads the public
conversation through routes that need no login, and files it in the Signals
shape - `sig_thread` / `sig_comment` with `meta.platform`, `meta.eng`
`{likes, reposts, replies, quotes, views}`, `meta.issues` from `issueTag()`,
no names (sitting MPs on their own posts excepted, `meta.mp`). One table says
what each platform needs, reaches, cannot reach and how it fared:
`GET /social/coverage?probe=1` (`socialCoverage()`; `probe=1` asks each
keyless platform one small live question), the Coverage tab in Signals.

| Platform | How | Needs | Cannot |
|---|---|---|---|
| Bluesky | `bskySweep`: public AppView `searchPosts` per client term (the Australian gate applies, with the search term struck out of the text first), `getPostThread` for posts with replies | nothing | - |
| Mastodon | `mastodonSweep`: tag timelines for `MASTO_TAGS` on `MASTO_INSTANCES`, `statuses/:id/context` for replies | nothing | full-text search (needs an instance token) |
| X | `xSyndSweep`: account timelines through X's embed service (`syndication.twitter.com/srv/timeline-profile/screen-name/`) for the MP register plus KV `x_watch` (`GET/POST /social/x/watch`), 30 accounts a run by cursor; `xTweet()` reads one post through `cdn.syndication.twimg.com/tweet-result` | nothing for timelines; a signed-in Mac (twitter-cli) for search and replies | keyword search and reply text from the cloud |
| YouTube | Source Registry method `youtube` (`urls.youtube` = `@handle` or `UC...`; `ytChannelId` resolves handles, KV `yt_ch_*`; the channel feed files videos as `sig_thread` platform youtube); `youtubeEnrich` then reads comments (`ytCommentsApi` with `YOUTUBE_KEY`, else `ytCommentsWeb` through `youtubei/v1/next`) and captions (`ytTranscript`: watch page or the Android player endpoint, `fmt=json3`) into kind `transcript` (`x:yt:tr:<video>`), issue videos first, each video once (`meta.enriched`) | `YOUTUBE_KEY` optional | keyword search without a key |
| Petitions | `petitionsSweep`: `PETITION_SITES` (APH, Vic, QLD, NSW e-petitions) - list page anchors, then each petition's page for text, signatures and closing date; kind `petition`: one canonical row per petition (`meta.signatures` kept current with `json_set`) plus a daily snapshot `x:pet:<hash>:<day>`; `GET /social/petitions` ranks by 24h growth | nothing | change.org (bot-walled) |
| Substack | Source Registry method `substack` (`urls.substack`): `/feed` posts as `sig_thread` platform substack, `/api/v1/posts/<slug>` then `/api/v1/post/<id>/comments` for the threads; `GET /social/substack/search?q=` finds publications | nothing | - |
| TikTok | `GET /social/tiktok?url=` oEmbed for one post | nothing; Research API is approval-gated | profiles, search, comments (signed browser requests) |
| Threads, Facebook public pages and groups | none | Threads API is own-account only, keyword search needs `threads_keyword_search`; Facebook needs Page Public Content Access or the Meta Content Library | everything else - stated, not skipped |

`socialCron()` runs at most two-hourly from `handleScheduled`: ten Bluesky
terms by cursor (KV `bsky_q_cursor`), all Mastodon tags, thirty X timelines,
six videos' comments and captions, and the petitions once a day (KV
`petitions_last`); results in KV `social_last` feed the coverage table.
Sweeps are bridge jobs the console tails: sources `bluesky`, `mastodon`,
`youtube`, `petitions` run in the worker (`socialSweep()` dispatch in
`jobRunLocal`); an `x` job sent with `where:'worker'` (or `POST /social/sweep
{platform:'x'}`) runs the timelines there while the Mac keeps search. The
YouTube job with `sweepChannels` refreshes the listed channels first. Routes
under `/social/` are read-role for GETs, full for POSTs. The Signals view
grew Bluesky, Mastodon, YouTube and Substack tabs (same components), a
Petitions tab (growth table, Read now) and the Coverage tab (Probe), and the
X tab has **Read account timelines**. Harnesses in the session scratchpad:
`social-worker.mjs` (16 route and cron tests over the SQLite-backed D1),
`signals-browser.mjs` (7 browser tests).

## A wider net (build `2026-11-11.studio-p62`; no page marker changed; `DEN.md` s.9 is the hand-over)

At the owner's request (11 November 2026): more news, more community threads and the comments under them, on the
clients' topics, because the engines have nothing to analyse without rows. Everything here is a keyless public route
under the rules already in force: a new site is read only through `pubFetch` (robots.txt, the honest user agent, ten
seconds a host, a refusal backed off a day), nobody is named, and a row is kept because it is on a client issue, not
because it exists. **Every address and every answer shape below is unverified until a live sweep proves it.**

- **Four Source Registry methods** (so each is a row in `sources` with health, a probe and a switch):
  `lexicon` (`urls.lexicon` = `gnews` | `gdelt`; seed key `x`) asks a news index for the lexicon's own search terms
  (`issueQueries()`: the client terms plus each desk's approved terms), `LEX_PER_RUN` = 12 a run on Google News and 3
  on GDELT (Australian sources only, through `pubFetch`), in turn by cursor (KV `lex_cur_<source>`; a probe does not
  move it); only a headline that carries a client issue is kept, with `meta.q` the term that found it.
  `lemmy` (`urls.lemmy` = host or host/c/community; key `l`): an instance's own posts, kept when on an issue or from a
  politics community, `meta.lemmy {host, post}`. `hn` (`urls.hn` = words; key `k`): Hacker News stories that say
  Australia and carry an issue. `forum` (`urls.forum` = a forum's own feed; key `f`): a general forum keeps only
  threads on a client issue, a board the registry lists under an issue keeps them all. The three community methods
  file `sig_thread` rows (platforms `lemmy`, `hn`, `forum`), tier `community` (hourly).
- **Comments** - `communityEnrich(env, {max})`: Lemmy comment lists, Hacker News comment trees, and the comments under
  a WordPress article on a client issue (the site's own `/wp-json/wp/v2/comments?post=`, only for sources that already
  deliver through `wp`, once an article is three hours old; `srcWp` now carries the post number as `meta.wp`). The
  article becomes a `sig_thread` of platform `web` (url `<article>#comments`) and the comments hang from it. Each
  thread and article is asked once (`meta.enriched`, `meta.wpc`). No commenter's name is read.
  `communitySweep(env, p, log)` reads the registry's community sources and then the comments: bridge source and
  `/social/sweep` platform `community`, which is what the Sweep button on the new Signals tabs starts; `socialCron`
  runs the comments each time (the registry sweep reads the sources).
- **The seed** grew by 96 (481 sources in the table, 86 of them the core feeds): `lex_gnews`, `lex_gdelt`, `lemmy_aussiezone`, `hn_australia`, three
  forum feeds (`forum_*`), and 89 outlets, peak bodies, unions, campaign groups, agencies and ministers not held
  before (`wn_*`: site only, so Google News and the site's own sitemap are the routes; no feed address was guessed).
  `REDDIT_POLITICS` is 28 subreddits (the other capitals and regions, law, property, money, work), published to the
  Mac by `GET /reddit/issues` and mirrored in `tools/reach-reddit.py` `SUBS`; `MASTO_TAGS` gained `vicpol` and
  `auspolitics`.
- **Room for it.** The registry wants about 6,100 source runs a day and a tick reads 50 (2,400 a day), so it was
  already behind. `sourceWaitMs(s, ok)`: one failure changes nothing, from the second in a row the wait doubles, a dead
  source (six) is asked once a day, a success restores the schedule - a failing source walks every method it has and
  was retried at full pace forever. `sourcesPerTick(env)`: the var `SOURCES_PER_TICK` (1 to 150) raises what a tick
  reads once `lastSweep.ms` on `GET /sources` shows there is time. **More rows made every archive read dearer** (the
  p61 overload) until the `(kind, ts)` index of p64, below; the tags-by-item table proposed in `DEN.md` s.6.9 is not built.
- In the app: Signals tabs Lemmy, Hacker News, Forums and Web comments (one Sweep job, `community`); the Coverage
  table rows `lemmy`, `hn`, `web` and a rewritten `forums`; the Sources view labels the methods and the Community
  tier and has fields for a forum feed, a Lemmy instance and Hacker News words, so a person adds a community source
  there.
- Not built, and why: a forum with no feed of its own is not read page by page (the older listing readers still
  take thread titles from Whirlpool, BigFooty, HotCopper and PropertyChat as kind `forum`); Disqus, Facebook-plugin and publisher-hosted comment systems are not read (no public,
  keyless interface); Reddit and X stay where they were (the Mac). Nothing signed-in was added.
- Harnesses: `tests/widenet-worker.mjs` (12), the community tabs case in `tests/signals-browser.mjs` (9).
- **Published and not seen (12 November 2026).** `signals.js`, `sources.js` and six other islands, and `axiom-ds.css`,
  were loaded with no `?v=` at all, so a browser kept its old copies and the new tabs reached nobody who had opened the
  app before. Every one of the page's own scripts and stylesheets now carries a marker (`?v=r1` for those nine), and
  `tests/asset-versions.mjs` fails on any that does not (`unversioned()`; the vendored libraries are pinned files and are
  left out). **A change to any island needs its `?v=` bumped in `docs/index.html`, then `--write`.** The same push
  showed `tests/den-reach-worker.mjs` RR8 failing in CI only: jobs created inside one millisecond share the time part
  of their id, so their order by `(created, id)` is random; the test names the waiting jobs by id now.
- **"worker said HTTP 500" (build `2026-11-12.studio-p63`; 12 November 2026).** The owner's collector printed the
  number and nothing else. The bridge routes answer a failure as `500 bridge_failed` with the reason in `detail`, and
  the collector threw that away: `http_reason()` in `tools/reach-agent.py` now prints the worker's code, its sentence
  and the id to quote (a gateway's page is said as "not the worker's own", its markup never printed; the key is never
  read). A database that will not answer is `503 db_busy` in words **on every route**, not only Anne's Den: `jsonResp`
  turns any 5xx whose detail is the database's overload sentence into it (`was` keeps the area's code), the request
  wrapper does the same for an error nothing caught, and the collector waits `BUSY_WAIT` = 60 seconds on it instead of
  asking again in fifteen. **The live cause was not seen from the sandbox**: the route answers correctly here for the
  four channels that Mac offered, so the next run of the collector is what names it. One read was bounded on the way:
  the comment pass looks through `WP_COMMENT_SOURCES` = 12 WordPress sites a run, in turn (KV `wpc_cur`), since that
  read looks inside `meta`. Harnesses: the busy-database case in `tests/diagnostics-worker.mjs` (4), the refused-poll
  cases in `tests/reach-agent-test.py` (45), WN12 in `tests/widenet-worker.mjs` (12).
- **Why the database was busy: the archive had no index for "this kind, since this time" (build
  `2026-11-12.studio-p64`).** With p63 live the collector said it in words: the database is busy, poll after poll.
  D1 runs one statement at a time. Of the 65 distinct statements a tick and the main screens run on `arc_items`, 59
  filter on a kind and a time window, and with only `(kind, url)` and `(ts)` to choose from SQLite takes the first -
  every row of that kind ever held (136,564 news rows on 12 November, article text included) - because an equality
  looks cheaper to it than a range (`EXPLAIN QUERY PLAN` says `arc_items_kurl (kind=?)`). **`arc_items_kind_ts
  (kind, ts)`** makes the same statements walk the window only. It is made apart from `ensureArchive`
  (`archiveIndexEnsure`, `ARC_INDEXES`): at the top of the tick, once, remembered in KV `arc_idx_v2`; a refusal is soft
  and tried again on the next tick; `POST /archive/index` (full) makes it now and says how long it took, `GET
  /archive/index` (read) lists what exists and what is missing. **A new read of the archive must name its kind and its
  window**, and a new statement that filters neither way needs its own reason. The public `/archive/stats`, asked by
  every page load, is counted once in ten minutes (KV `arc_stats_v1`, `cached: true`), its by-source count is held to
  the time index (`INDEXED BY arc_items_ts`; left alone the planner walked the whole table by source) and its four
  issue counts are one pass. On a local copy shaped like the live archive (172,470 rows, 553 MB) four of the tick's
  and screens' statements went from 156-187 ms to 1-26 ms and the index built in 0.2 s; **D1 itself was not timed.**
  Still whole-kind by design, and small today: reads with no window (`/signals/status`, held comments by thread).
  Harness: `tests/archive-index-worker.mjs` (4).
- **"Sweep every source  FAILED  86 lines" (build `2026-11-23.studio-p74`, `sources.js?v=r3`; written 12 November 2026 on a
  branch that was not merged, so it first ships with p74).** The
  two sweep buttons in the Sources view started a bridge job the worker ran after its response, and such a job is
  stopped at about thirty seconds: 481 sources never fit, so the console ended in `worker_stopped` every time. The
  page now repeats **`POST /sources/step {what: due|all, before, limit}`** (full; `sourcesStep`): `SOURCES_STEP` = 4
  sources inside the request (one round of the pool, at most `SOURCES_STEP_MAX` = 5), answering `ran`, `results`, the
  step's console `lines`, `skipped` and `remaining`. `before` is when the walk began: `all` takes the sources not
  tried since then, `due` those that were due then, so a walk ends and never reads a source twice; a source with no
  route is stamped and named, never the head of every step. The console counts "N of M swept", **Stop** halts between
  steps, a busy database is waited out (20 seconds, three times), and a worker with no step route is said in words.
  `POST /sources/sweep` with more than five ids, or `all`, is still a job for other callers and still bound by the
  thirty seconds: **do not start whole-registry work from the app as a job; step it.** The banner over the failing
  and stopped sources says why, by route tried (`failReasons` in `docs/sources.js`: each source's `last_error`, the
  site's own name struck out, counted in sources), and a reason narrows the table (the search reads the failure too).
  Why 276 of 481 sources were dark on the first day was not seen from the sandbox: that line is how it will be.
  Harnesses: STEP1-3 in `tests/sources-worker.mjs` (27), the step and reason cases in `tests/sources-browser.mjs` (19).
- **Release 8 widened it again (build `2026-11-16.studio-p67`; `DEN.md` s.10.6).** Core-feed rows carry
  `meta.issues`, `source`, `tier`, `juris`, `outlet`, `tagv` and are archived before the snapshot's 120 cut (600 a tick);
  `arcTagFill` tags 300 untagged news rows of the week a tick (KV `tagfill`, re-tagging after a desk term is approved);
  Bluesky search asks `api.bsky.app` first and the public host after a 403 (`social_last.bluesky.host` / `fallback`),
  desk terms first, stopping after three failures in a row, five seconds a search and 180 s a run; registered X accounts
  every run (`X_DEN_EVERY_RUN` 20); Google News asks 14 issue OR-queries a lexicon run (`LEX_PER_RUN.issues`); the tick
  is timed per stage (KV `tick_last`, on `/den/collection` with `pipeline`); three seed sources (`v67_*`), unverified.
  Read `tick` before raising `SOURCES_PER_TICK`. Harnesses: `tests/den-widen-worker.mjs` (11), `widenet-worker` (12),
  `social-worker` (16).

## Collection hardening (build `2026-11-12.studio-p65`, page `sources.js?v=r2`; on `main`, live in the worker since the owner's deploy of 15 November 2026)

At the owner's request (12 November 2026): every collector audited for rate limits, a refused token, retry, timeouts
and pagination; Meta and LinkedIn engagement through their own APIs; two official datasets. No signed-in source was
added and nothing here works around a refusal. **Every Meta, LinkedIn and Reddit answer in the tests is a stand-in in
the documented shape; the two official datasets answered from the build machine, not from the worker.**

- **One collector fetch, `cfetch(url, init, {ms, retry, retryTimeout, shared, noLimit, beforeRetry})`.** Every
  collector's outbound request goes through it (`tests/collect-hardening-worker.mjs` CH15 fails on a bare `fetch(`
  outside the model providers, messaging, the render service and `axFetchPublic`): a timeout on every request
  (`CF_TIMEOUT_MS` = 12 s unless named); **one** retry after a backoff with jitter on a network error or a 5xx, GET and
  HEAD only, never a POST; the rate headers read on every answer - `Retry-After` (seconds or a date),
  `(x-)ratelimit-remaining` / `-reset` (Reddit's seconds, Bluesky's epoch, Mastodon's date), Meta's `X-App-Usage`,
  `X-Business-Use-Case-Usage` and `X-Ad-Account-Usage`. A wait of three seconds or less is waited once; a longer one
  is recorded (`cfLimit`) and the service is not asked again until it has passed (`rate_limited:` with the time), per
  isolate for every host and through KV `rl_<host>` for Meta, LinkedIn and Reddit OAuth (`shared`). A Meta limit on one
  object (`graph.facebook.com#<id>`) holds only requests that name it; the app at 95% of its allowance pauses the host.
  `GET /social/limits` (read) lists limits in force and the usage last seen.
- **Who uses it how.** `srcFetch` (the registry): retry on 5xx and dropped connections, not on a timeout (it already
  spent its seven seconds). `pubRaw`: the same, the retry waits the host's ten seconds first, and a refusal (401, 403,
  429, a challenge) is still never asked again - `noLimit`, the refusal is `pubFetch`'s to record. `redditGet`: a 401
  deletes the cached token, takes one new one and asks once more (`reddit_oauth_401` after that); the three anonymous
  hosts are their own fallback and are not retried. `socialJson`, `fetchYt`, `safeFetch`, the core feeds and the older
  inline readers (Trends, GDELT, Wikipedia pageviews, TheyVoteForYou, Guardian, the forums, the feed proxy, Hacker
  News) all go through it, which is where about twenty of them got a timeout they never had.
- **Meta.** `metaGet` checks the status (a gateway page is `meta_http_<status>`, never an empty success), names an
  expired or revoked token (`meta_token_invalid`: a System User token cannot be renewed from the worker) and a
  throttle named in the body (codes 4, 17, 32, 341, 613, 80000-80014: `meta_rate_limited`, recorded like a header).
  `metaPaged(url, max, onPage)` follows `paging.next` and answers `capped`.
- **LinkedIn.** `liVersion(env)`: `LINKEDIN_VERSION` when set, else the month three months back (the old fixed
  default, 202409, is past LinkedIn's one-year support and would be refused; **whether the rolling default always names
  a shipped version is not verified** - a refused version is `linkedin_version` with the var to set). A 401 is
  `linkedin_token_invalid` in words, or renewed once when `LINKEDIN_REFRESH_TOKEN`, `LINKEDIN_CLIENT_ID` and
  `LINKEDIN_CLIENT_SECRET` are set (`liRefresh`, KV `li_token`).
- **Pagination says when it stopped short**: `capped[]` on the sweep's answer (and in the job log as `cap:`) from Meta
  insights (20 pages), the Ad Library (`META_ADLIB_PAGES` = 3 a term, it read one before), ad comments (the newest 100
  a post; more than 200 live ads; more posts than a run reads), our own Pages and Instagram, LinkedIn posts and
  comments, other organisations' Pages, Bluesky (a cursor) and Mastodon (a full page still inside the window).
- **Our own Pages (`metaOrganicSweep`, `META_PAGES`).** Each post with reactions by type (`meta.reactions`), shares and
  the comment total (`meta.eng {likes, reposts, replies}`), `META_ORGANIC_PAGES` = 2 pages of posts and
  `META_COMMENT_PAGES` = 3 of comments, and **the Instagram business account linked to each Page** (its media with
  likes and comment counts, and the comments; needs instagram_basic, and instagram_manage_comments for comment text;
  `opts.instagram === false` skips it; a refusal there is said in words and the Facebook half still files). Rows are
  `meta.layer: 1`, `meta.own: 1`. **`sigEngFile`**: the archive's insert is url-deduped, so a post used to keep the
  counts of the day it was first seen; counts are now refreshed on every run and snapshotted daily as `sig_eng`, the
  shape Anne's Den reads growth from. A commenter's name is never asked for.
- **LinkedIn engagement (`linkedinSweep`).** `liShareStats`: `organizationalEntityShareStatistics` for the
  organisation's own posts, twenty a request (likes, comments, shares, impressions, clicks; `meta.eng`, `meta.stats`;
  needs the admin scope - a refusal is said once and the posts still file), posts paged by `start` up to
  `LI_POST_PAGES` = 3 (`opts.pages`, one by default), comments up to `LI_COMMENT_PAGES` = 2. Only organisations in
  `LINKEDIN_ORGS`; there is still no scraping path.
- **Source Registry method `official`** (`urls.official` = `frl` | `austender`; seed key `o`; `srcOfficial`, through
  `pubFetch`): `off_frl`, the Federal Register of Legislation's API (the newest 200 registered titles; a title on a
  client issue is a headline linking to legislation.gov.au), and `off_austender`, AusTender's Open Contracting feed
  (contract notices of the last day by what was bought, the agency, the supplier and the amount; the link is a keyword
  search for the contract number, **its address form unverified**; a contact person is never read). Considered and
  not built: the ABS Data API and data.gov.au (both answered; indicator series and dataset listings, not rows on an
  issue); aph.gov.au refuses automated requests from the build machine (a WAF page) and is left to the routes that
  already read it.
- **The Mac collectors** (`http_json` in `tools/reach-reddit.py` and `tools/reach_social.py`, `http_retry`): a GET is
  asked once more after a 5xx, a dropped connection or a timeout; a POST only when the worker said it did not take it
  (429, 503), since a write whose answer was lost may have landed; `Retry-After` is waited, thirty seconds at most; the
  job claim (`/bridge/next`) is never asked twice. The signed-in channels' own rules are unchanged: a verification
  still stops the sweep and pauses the platform a day, and nothing retries past a refusal.
- **A hold is not a failure, and is bounded.** A host with no shared record (every host but Meta, LinkedIn and Reddit
  OAuth) is held `CF_LIMIT_PUBLIC_MAX_S` = fifteen minutes at most whatever its `Retry-After` says, so one answer from
  a busy news index cannot silence every reader of that host for a day. A registry source whose request was held
  (`srcFetch` answers `held`, the run is `held`) is **not counted toward dead**: `fails` is left alone, `last_error`
  starts `held:`, and it is due again when the hold has passed; `sourceSweep` answers `held` beside `failed`.
  `GET /social/limits` carries `counts` (`hits`: limits recorded, `held`: requests not sent, per isolate) and each
  recorded limit is a `collector limit:` log line, which is how often it bites is seen live.
- **The registry's retries are budgeted.** `SOURCE_RETRY_BUDGET` = 12 second asks a sweep (`SRC_RETRY_LEFT`, set by
  `sourceSweep` for its run); past it a failing request is not asked again that sweep. The sweep's answer, its log
  line and `lastSweep` on `GET /sources` carry `retries`, beside `ms`. The bound is reasoned (twelve short requests
  across four lanes), **not timed on the live worker**: read `lastSweep.ms` after the first ticks.
- Harnesses: `tests/collect-hardening-worker.mjs` (19), `tests/reach-http-test.py` (24). `tests/worker-env.mjs` passes
  the backoff at once (`__collectSleep`). `tests/reach-agent-test.py` and `tests/reach-channels-test.py` no longer read
  what is installed where they run (the real twitter-cli versions; the real agent-reach, whose `doctor` goes out to the
  network): they failed on the owner's Mac for that reason alone.
- **To switch on after a deploy** (none of it runs without these): `META_PAGES` with the Pages assigned to the token;
  instagram_basic on that token for the Instagram half; rw_organization_admin on the LinkedIn token for counts; and
  read `GET /social/limits` and each sweep's `capped` after the first run.

## Sentiment by party, person, organisation and topic (Phase 3)

Every number is a sum over rows in D1 `sent_entities`, each pointing at the
archive item it came from; nothing is a model's impression of the whole.

- **The register.** D1 `entities(id, kind party|person|org|topic, name,
  aliases json, party, role, side client|opponent|neutral, ns, active,
  edited, source seed|mps|operator, note)`. `ENTITY_SEED` (146 rows: parties,
  federal leaders and ministers, shadow ministers, premiers and chief
  ministers, the clients and their spokespeople, their opponents,
  institutions and industry, and topics such as fuel tax credits, gas
  reservation, nuclear, 60-day dispensing) seeds it through
  `ensureSentiment()`; the seed refreshes rows with `edited=0` when its hash
  changes and never touches an edit. Aliases are plain words; plurals are
  implied and whole-word boundaries are enforced (`entityMatcher()`, cached
  five minutes). Bare surnames that are also words (Watt, Cook, Bowen, Ley,
  Constable, Waters, Taylor, Allan) are deliberately not aliases. `POST
  /entities/sync-mps` turns every sitting member and senator in `mps` into a
  person entity (`mp_<qid>`, alias their name, party from the register's
  label), updating only unedited rows. Routes: `GET /entities?kind=&q=&active=`
  (with 7-day mention counts), `GET /entities/test?text=` (which entities a
  sentence mentions, and its region), `POST /entities/add|update|delete`.
- **The first pass and the verdicts.** `sentimentRun(env, {limit, hours,
  platform, log})`: the newest unclassified rows of `SENT_KINDS` (news, the
  Signals threads and comments, Reddit, Meta comments, forums, transcripts)
  within `SENT_WINDOW_H` = 72h (`SENT_SCAN` = 400 looked at), matched with the
  register; rows mentioning nothing are marked in `sent_items` with model
  `none` so they are never looked at again; the rest are ordered by client
  issue tags, client mentions and engagement, and the top `SENT_PER_TICK` =
  80 go to Claude in batches of `SENT_BATCH` = 20 texts and at most
  `SENT_BATCH_MENTIONS` = 40 entity mentions (`sentBatches`; `sentClassify`,
  model `SENTIMENT_MODEL` or Opus 5.5 (`claude-opus-5-5`) by the operator's
  choice). The answer's budget is sized by the mentions (`sentMaxTok`: 300 +
  60 a text + 90 a mention, at most 8000; it was 400 + 140 a text, which 20
  texts naming 46 entities overran, so the JSON was cut off and the
  same-sized retry was cut off again) and asked for compactly. An answer that
  does not parse: prose is asked once more for the JSON alone; an answer cut
  off (`stop_reason` max_tokens, read through `claudeMsg`'s `acct.info`), a
  timeout or a refusal is never asked again at the same size - the batch is
  judged again as two halves, once, so the texts that can be judged are (at
  most five calls a batch). What stays unjudged is named in the run's errors
  and counted in KV `sent_fail` (72h); a row left unjudged
  `SENT_FAIL_MAX` = 2 times goes last and is then set aside (`setAside`), so
  one text cannot cost calls on every run. For each text
  and each entity mentioned the model returns stance -1/0/1, intensity 1-3,
  sarcasm and a twelve-word `why`; for the text an overall tone -1..1 and a
  type news/opinion/question. Writes: `sent_items(item, kind, platform, src,
  ts, tone, texttype, region, issues, entities, model)`, `sent_entities(item,
  entity, stance, intensity, sarcasm, why, ts, platform, region, kind)`, and
  the archive row's `tone` is replaced by the model's (rounded), so every
  view that reads tone improves. `regionOf()` takes the source registry's
  `juris`, else the subreddit, else place names in the text; `platformOf()`
  maps kinds to channels. Spend: KV `sent_calls_<day>` against
  `SENTIMENT_DAILY_CALLS` (default 300); a run stops with a message when it
  is reached. `sentimentCron()` runs every tick within the budget; `POST
  /sentiment/run {limit,hours,platform}` is a bridge job (`sentiment`,
  worker-side) the console tails - but a job the worker runs after an HTTP
  response lives about 30 seconds and one Sonnet call on twenty texts can
  take longer, so **Classify now** in the app does not use it: it loops
  `POST /sentiment/step {limit<=20}` (one batch, synchronously, inside
  the request; returns the run's counts, its log lines and the remaining
  `backlog`) up to five times and stops when nothing waits; **Classify all
  waiting** loops it until the backlog is empty, the budget or the account
  limit is hit, or Stop is pressed. The tick still does the routine work.
- **The sums.** `GET /sentiment/entities?days=&platform=&region=&issue=&kind=`
  (per entity: mentions, net stance -1..1, critical and supportive counts,
  sarcasm, intensity, change against the previous window of the same length,
  by platform, by region), `/sentiment/series?entity=&days=&bucket=day|hour`
  (an entity's stance over time, or the whole conversation's tone, optionally
  by issue), `/sentiment/topics?days=` (tone by client issue through
  `json_each(issues)`, with the entities named inside), `/sentiment/items?
  entity=&stance=&issue=&platform=&region=&days=` (the evidence rows: the
  deciding phrase, the excerpt, the link), `/sentiment/status` (judged 24h
  and 7d, rows marked as mentioning nothing, the backlog of matched rows
  waiting, budget, model, register size). All read-role; writes full.
- **In-app.** The Sentiment view (`docs/sentiment.js`, `#v-sentiment`): the
  strip (stances this week, critical and supportive shares, judged 24h, the
  backlog, today's budget and model), filters (window, channel, region,
  client issue, kind), the leaderboard (net-stance bar, shares, change vs the
  previous window, channel mix; headers sort), the topic table, a drawer per
  entity (facts, a volume-and-stance chart, by channel and region, and the
  rows behind the numbers with stance chips and the deciding phrase), a
  drawer per topic, **Classify now** with the console, and the **Entity
  register** panel (add, edit aliases, switch off, delete, test a sentence,
  sync MPs). Australian Eastern time. Harnesses in the session scratchpad:
  `sentiment-worker.mjs` (15 route and cron tests with a stub Claude),
  `sentiment-browser.mjs` (9 browser tests).

## Narratives: the stories the conversation keeps telling (Phase 4)

A narrative is a cluster of rows, across every channel, that say the same
thing in different words. Everything known about one is a count over its
rows (D1 `narrative_items`, each pointing at the archive item), so origin,
spread, pace and split are all traceable to posts; only the name is Claude's.

- **Placement.** `narrativesRun(env, {hours, scan, log})`: the oldest
  unplaced rows of `SENT_KINDS` within `NARR_WINDOW_H` = 72h (`NARR_SCAN` =
  300 a run) are embedded with Workers AI (`NARR_EMBED`, bge-base, 768 dims).
  A row joins the live narrative whose centroid is closest when the cosine
  is >= `NARR_SIM` = 0.84 and they share a **leading** issue (one of the
  three its rows name most, `issue_counts`) or an entity, or >=
  `NARR_SIM_STRICT` = 0.91 regardless (bge-base scores the same story across
  outlets about 0.84-0.93 and unrelated political headlines 0.70-0.83; the vars
  `NARRATIVE_SIM` / `NARRATIVE_SIM_STRICT` override). Three guards stop a
  narrative drifting into "politics in general": the centroid freezes after
  `NARR_FREEZE` = 20 rows; past `NARR_BIG` = 60 rows the bar rises by 0.03;
  at `narrMax(env)` rows (var `NARRATIVE_MAX_ROWS`, default 600 - a huge
  story can legitimately run to hundreds of rows) it is a topic, not a
  narrative - status `broad`, takes no more rows, hidden from the list and
  never named. `POST
  /narratives/reset {broad:true}` (full; the **Dissolve broad clusters**
  button) frees such clusters' rows to be placed again; `{all:true,
  confirm:'reset'}` clears everything. The candidates are the narratives
  active within `NARR_LIVE_H` = 96h with two or more rows and under
  `NARR_MAX`, plus singletons started in the last day, at most 1500 (largest
  and latest first). The cron makes several passes while its eight minutes
  last, so a backlog clears in hours. A row
  that joins nothing **starts a narrative only if it is a story and carries
  an anchor** - a news item, thread or post that fires a client issue's
  **tight** Sentinel trigger (`CLIENT_ISSUES[].rx`, not the wide collection
  matcher) or names a register entity (a party, a politician, an
  organisation, a topic); a lone comment, or a row naming neither, is set
  aside (narrative `''`, counted as `unanchored`) rather than seeding noise.
  A wide-tag-only story may still join a narrative it resembles, but it
  cannot seed one, which is what keeps celebrity, crime, sport and weather
  news from becoming narratives of their own.
  Singletons that never grow are pruned after 48h and their rows freed (p68: a run never writes a one-row cluster
  whose row is already older than that; the row is set aside instead, so a freed row is placed once more, not for ever).
  Without AI bound the run falls back to term vectors (`narrTokens`, stop
  list; thresholds 0.32 / 0.47). Rows under 20 characters are marked with
  narrative `''` so they are never looked at again. Every id list sent to D1
  is sliced under its 100-variable limit (naming, pruning). Centroids are stored as base64 Float32 (`f32b64`/`b64f32`), term
  counts in `terms`. `narrRefresh(env, id, now)` recounts a touched narrative
  in seven batched queries: n / n24 / nprev; the channels in the order they
  first carried it (`spread`); the channels by volume (subreddit, outlet,
  page, YouTube channel); the loudest rows (score + 3 x comments); the
  sentiment split from `sent_items`; where it stands toward the client (mean
  stance of `sent_entities` rows on entities with `side='client'`: <= -0.25
  hostile, >= 0.25 supportive, else mixed; unknown under two judgments); the
  entities named. Status: new (< 3 rows), emerging (>= `NARR_ALERT_MIN` = 6
  rows within 48h of first sight), growing, steady, fading; velocity is n24 /
  nprev. **The run has a time budget** (`budgetMs`): the cron tick gets
  eight minutes; a run started from the app gets 22 seconds, because a job
  the worker runs after an HTTP response lives about 30 seconds. Placement
  always completes; recounting stops when the budget is nearly spent, naming
  is skipped or cut short (`deferred`, `namingDeferred`) and the next tick
  finishes the rest. `jobTail` marks a worker-side job that has written
  nothing for three minutes as `failed` with `worker_stopped`, so the console
  says what happened instead of spinning.
- **Working titles (release 8, build p67).** Every narrative carries a computed title until a model or a person
  names it: `narratives.auto_label` (with `auto_n`, `label_tries`, `label_try_ts`), only from a published news
  headline that passes `narrPersonish` (no possible private name), else `narrTemplate` (issue, register names, words
  the rows write in plain lower case); written at insert, refreshed when the narrative doubles, back-filled 60 a run,
  cleared by a merge; `narrRow` and the Den's board carry `named` (person | model | auto). `label` keeps its meaning
  (a model's or a person's name only). The daily window drains the naming queue (`narrLabelQueue`: the last seven
  days, client issues first, a claim before each call, three strikes a day, `NARR_WINDOW_CALLS` 20 and four minutes a
  window). `tests/den-autoname-worker.mjs` (15).
- **Draining (build p68, deployed 16 November 2026 09:40 UTC; `DEN.md` s.10.10).** When a run writes, a cluster it started that is still
  one row older than `NARR_SINGLE_KEEP_H` = 48h is not written; its row is set aside (`unanchored`, `aged`): p67's prune
  took such singletons the same run and the next run re-placed the row forever. Rows of the same run may still join an
  old row's cluster, so old rows still form narratives together (after a reset, Dissolve broad clusters or a backlog).
  Singletons are candidates for `NARR_SINGLE_CAND_H` = 24h (keep it <= `NARR_SINGLE_KEEP_H`). Naming gives
  `narrOutTokens(n)` = 600 + 450 a cluster (at most 4,096); an answer that does not parse, is declined or times out
  (`NARR_CALL_MS` 45 s) is asked again in halves, then singles (at most eight calls a batch of five), each call reserved
  on the same ledger and checked against the cap and the run's share; errors carry the narratives and the reason, the
  answer's first 120 characters go to the console lines only (a model's words in errors read as a budget or spend-limit
  stop to the page and the tool); `calls` counts provider calls. The drain renews its claims before each call
  (`narrRenew`, compare-and-set), and a stop inside a split releases only what was never sent: what was sent keeps its
  claim and strike. `POST /narratives/step {what:'name'}` runs `narrLabelQueue` for one batch (claims, three strikes,
  seven days honoured) and answers `remaining` (nameable now), `setAside`, `claimed`, `stopped`. `tools/daily-brief.py`
  stops naming at `remaining` 0, on the budget, an account limit, two steps in a row with no call, or three in a row
  that made calls and named nothing; it stops placing after ten steps that leave the backlog no lower.
  `tests/narr-drain-worker.mjs` (23), `tests/daily-brief-test.py` (11).
- **Duplicates (build p69, deployed 16 November 2026 15:45 UTC; `DEN.md` s.10.11; merge mode `auto` since 17:15 UTC that
  day on the owner's instruction, near mode `shadow`; the first live run merged 42 and kept 25 apart on the owner's yes).** Near-miss join on headline evidence (near mode off|shadow|on, default
  shadow; the evidence is the candidate's stored titles, 40 recent titles and label; every would-join and join in D1
  `narrative_near`; a row past the three-a-run or twelve-reads cap waits unplaced; undone with `POST /narratives/near`,
  100 a call); a late singleton is a candidate 24h from placement unless its first row is a would-join (it stands alone,
  as in p68); a near-born duplicate raises no second alert for its story; the recount keeps entities until rows are
  judged; acronym aliases take no plural; a D1 lease (`narr_lease`) around placement, prune, merge, undo and reset.
  Merge pass (merge mode off|propose|auto, default propose; KV `narr_merge_last`, the true count and a slim list):
  centroid cosine, IDF term cosine and the census word score, the automatic clause reading S_auto (no person or party
  words, the best headline pair's own words out of U and X as well as H); bounded by pairs scored (80,000 a tick,
  `NARRATIVE_MERGE_PAIRS`), never by a clock; guards (never edited, pinned, muted, broad, counter or opposite claims;
  auto never across ns or a hidden scope; complete link across ticks, the absorbed side's own members included;
  per component; caps 5 a tick, 40 a day, 3 a survivor; a pause after three undos); every merge logged in
  `narrative_merges` and undoable in either order (a later carry of a name or pin replayed, the centroid rebuilt from
  the logged weights or left), an undone pair kept apart (`narrative_keep`, every active row read); an absorbed id
  resolves to its survivor. Modes and the automatic clause in KV, set only by `POST /narratives/merges {mode}` (logged
  in `narr_mode_log`). Routes `GET/POST /narratives/merges`, `GET/POST /narratives/near`, full key. No model call.
  `tests/narr-merge-worker.mjs` (76).
- **Naming, counters, alerts.** `narrLabel()` sends narratives with >=
  `NARR_LABEL_MIN` = 3 rows that are unnamed or have doubled since their last
  naming to Claude five at a time (`narrLabelBatch`, strict JSON: a label of
  at most twelve words as its proponents would put it, summary, claim,
  counter-claim, proponents, up to three issue ids, and a **relevance
  judgment**: `scope` client / politics / off, `relevance` 0-3 and a
  six-word `why`) - model `NARRATIVE_MODEL` || `SENTIMENT_MODEL` || Opus 5.5,
  budget KV `narr_calls_<day>` against `NARRATIVE_DAILY_CALLS` (default 120),
  one retry on invalid JSON; edited or muted narratives are never renamed,
  and the first issue's client becomes `ns`. `off` is for celebrity, sport,
  entertainment, ordinary crime, weather and foreign news with no Australian
  political actor, policy or economic stake; a politician, a minister, a
  regulator or a company that matters to the economy makes a story
  `politics` even when the event itself is a kidnapping or a court case.
  `client` needs at least one client issue (`narrLabelBatch` demotes a client
  verdict without issues to politics). Stored in `scope`, `relevance`,
  `scope_why`; narratives named before the judgment existed
  (`COALESCE(scope,'')=''`) are re-judged by the next naming pass. Off-topic
  narratives are hidden from the list by default and are never alerted.
  `narrCounters()` makes two narratives on the same top issue facing
  opposite ways each other's `counter`. `narrAlerts()` posts each emerging,
  named narrative on a client issue once to that client's Slack (`slackPost`,
  the `slack_webhooks` map, `_default` otherwise): label, client, where it was
  first seen, rows across channels, stance, the spread order, the origin link
  (`alerted` 1 sent, 2 no webhook). `narrativesCron()` runs every tick after
  the sentiment pass. Day buckets follow Sydney days (`auOffsetMs`).
- **Routes.** `GET /narratives?days=&issue=&ns=&platform=&status=&side=&q=
  &entity=&scope=&sort=velocity|n|new|latest&all=1&muted=1` (pinned first;
  singletons, broad clusters and `scope='off'` hidden unless `all`; `scope=`
  `client` shows client-issue narratives only, `politics` client and
  politics, `off` the hidden off-topic ones), `/narratives/one?id=` (summary, claim, counter-claim, the
  counter-narrative, the spread timeline, rows a day by channel, channels,
  amplifiers, top terms, every row newest first with fit and tone, the
  origin), `/narratives/status` (live, emerging, growing, named, alerts, rows
  placed today, backlog, budget, what is bound) - read-role. `POST
  /narratives/run {hours, scan}` (a bridge job, source `narratives`,
  worker-side, tailed by the console), `/narratives/update {id, label,
  summary, claim, counter_claim, issues, muted, pinned}` (a text edit sets
  `edited=1`, which stops renaming), `/narratives/merge {into, from}` (rows,
  terms and the weighted centroid move across; logged and undoable, p69) -
  full role.
- **In-app.** The Narratives view (`docs/narratives.js`, `#v-narratives`):
  the strip (live, emerging, growing, alerts sent, waiting, naming budget),
  filters (window, client issue, channel, status, stance, relevance - client
  issues / include politics / off-topic only, sort, search), the
  table (label with issues, client and proponents, `politics` or `off-topic`
  tags where the namer judged so; stance toward the client;
  rows; pace; the order the channels took it up; first seen; the split bar;
  status) and a drawer per narrative: the claim and counter-claim with a link
  to the counter-narrative, what changed (24h vs before, first seen, hostile
  and warm shares, channels), how it spread in Australian Eastern time, rows a
  day by channel, who carries it, the loudest rows, shared terms, every row
  with the origin marked, and for full keys Edit / Pin / Mute / Merge into.
  **Place and name now** runs the job with the console; **Finish all waiting
  (N)** loops `POST /narratives/step` (`{what:'place', scan}` is one
  synchronous placement pass of up to 200 rows with a 20-second budget and
  naming skipped, answering the `remaining` backlog; `{what:'recount'}`
  refreshes up to 60 stale narratives a step; `{what:'name'}` is one naming
  call of five, then counters and alerts; each answers `remaining`) until
  nothing waits, the budget or the account limit is hit, or Stop is pressed.
  The same three loops run from a Mac in `tools/daily-brief.py` (below).
  Harnesses in the session scratchpad: `narratives-worker.mjs` (18
  placement, naming, relevance, counter, alert, list, merge, fallback,
  budget, step and cron tests with a semantic stub embedding, a stub Claude
  and a Slack recorder), `narratives-browser.mjs` (10 browser tests).

## The daily brief (the day, written once, for the person presenting it)

`briefWrite(env, {days, mind, by, log})` reads what the modules keep for one
window - `overview()` (alerts, narratives moving, movers, issues against
their fourteen-day baseline, the newest headlines, collection), the largest
narratives with their claim, counter-claim and proponents, the stance
leaderboard and tone by issue - and renders it as evidence in which every
row carries an id (`[A:]` alert, `[N:]` narrative, `[E:]` entity, `[I:]`
issue, `[L:]` headline). Claude (`BRIEF_MODEL` || `NARRATIVE_MODEL` ||
`SENTIMENT_MODEL` || Opus 5.5; `BRIEF_SYS`; one retry on invalid JSON, none
on an account spend-limit answer) writes strict JSON: headline, summary,
`changed[]` (what, why, evidence), `clients[]` (ns, read, watch, risks,
openings, actions, evidence - every client namespace, most change first),
`narratives[]`, `sentiment[]`, risks, actions, gaps. `briefClean()` bounds
it and ties it back: narrative and entity ids the evidence never gave are
dropped, labels, counts and client names come from the data, never the
model. The record (`{day, at, hours, model, brief, stats, by, md}`) is
stored in KV `brief_<YYYY-MM-DD>` (Sydney days via `auDayKey()`, kept 120
days), `briefMarkdown()` renders it as a document, and it is filed in the
Mind as kind `brief_daily` under `cmm` unless `mind:false`. `briefCron()`
runs every tick and writes the day's brief once after 7am Sydney when none
exists; a rewrite on demand is the right move after the queues are drained.

Routes: `GET /brief/daily?day=&format=json|md` (the day's brief, the latest
when `day` is left out; `md` serves `text/markdown`), `GET /brief/list`
(days held) - read role; `POST /brief/daily {days, mind}` writes today's
inside the request, a minute or two - full role. In-app: the panel at the
top of the front page (`Brief` in `docs/overview.js`): headline, summary,
what changed with evidence chips that open the view holding the evidence,
by client (read, watch, risks, openings, actions), narratives to watch,
stances that moved, risks, actions, gaps; Copy, Download .md, Fold, and for
full keys **Write / Rewrite today's brief**.

**Closing the day from a Mac:** `python3 tools/daily-brief.py --key
$AXIOM_KEY` drains the sentiment queue (`/sentiment/step` until the backlog
is empty), places, recounts and names every waiting narrative
(`/narratives/step` place / recount / name), then writes today's brief and
saves it as `briefs/brief-<day>.md`, `.html` (a standalone page, print it
for a PDF) and `.json`. `--skip-queue` writes only, `--only sentiment|
narratives|brief` runs one part, `--days`, `--out`, `--no-mind`. Each loop
stops on its own when nothing waits, when the worker's daily Claude budget
is spent, or when the Anthropic account's spend limit answers, and says
which. The `briefs/` folder is gitignored: a brief is client intelligence.
Harnesses: the brief cases in `overview-worker.mjs` (8) and
`overview-browser.mjs` (12).

## The interface (Phase 5): restraint, the front page, the scope, drill-down

The rule for every screen is the same three questions - what changed, why it
matters (which client, which issue), where the evidence is (a row that opens
the view holding it) - answered in tables, not cards.

- **The shell.** A flat token ground (`--x-bg1`), a small masthead with a
  plain readout, and one line of text navigation grouped Today / Signals /
  Clients / System (`.rgrp`, `.rbtn`, underline on the current view); panels
  are flat 8px surfaces with no glass, glow, hover lift or entrance
  animation; the islands' status colours are the semantic tokens (`--x-pos`,
  `--x-neg`, `--x-warn`, `--x-ac-hi`), never hex. Figures sit in one hairline
  strip (`.sen-strip`, `.src-stats`, `.kpis` share the rule) rather than a
  row of tiles, and the long note at the top of each view folds behind
  "About this view" (`.note-toggle`, added at load). Body text is 13px,
  numbers tabular mono, section labels small uppercase mono.
- **The front page** (`docs/overview.js`, mounted into `#overview-root` at
  the top of the Command view; the old ticker, attention radar, gauge and
  insight cards stay in the page hidden so their loaders keep working).
  `GET /overview?days=` (read-role; `overview()` in the worker) reads for one
  window: Sentinel alerts awaiting a response; narratives that gained rows
  (`moving`: rows today against the day before, stance, split, origin,
  status; `fading`); entities whose net stance moved most (`movers`, needs
  three judged mentions in both windows), the loudest, and the client-side
  entities spoken of critically (`hostileTo`); every client issue against its
  own fourteen-day baseline for the same window length (`overviewIssues`,
  `json_each` over `meta.issues`, ratio and a bar); the newest rows tagged
  with an issue (`overviewLatest`); collection health (sources delivering /
  dead / failing / untried, rows judged and placed today, the social
  platforms from KV `social_last`). Every part fails soft and is named in
  `errors`. In the island each row carries the client and issue and a link
  that opens the evidence. Rows that belong to a client (the brief's By client
  rows, open alerts, moving narratives with a client, the latest rows) carry
  **draft in Studio** (Kai, ClickUp, 30 October 2026): `AXUI.goto('studio', {ns,
  intake:'brief', deliverable:'set', text, from:'overview'})`, the Sentinel's
  contract, which the wizard opens as a response to a situation; nothing is made
  until the project is created; hidden for read-only keys. Studio scripts load
  with `?v=r39` since P52.
- **Drill-down.** `AXUI.goto(view, params)` opens a view and hands it
  params; an island adopts them with `AXUI.useGoto(view, apply)` (at mount
  through `consume`, later through the `ax:goto` event). Narratives take
  `{id, issue, status, side, platform}`, Sentiment `{id, issue, platform,
  region}`; the front page uses both, and `go('sentinel')` for alerts.
- **The scope bar** (`docs/scope.js`, `#scope-root` under the navigation).
  `AXUI.scope()` / `setScope(patch)` / `useScope(apply)` keep one set of
  filters per browser (localStorage `ax_scope`: `ns`, `issue`, `entity`,
  `platform`, `days` with 0 meaning each view's own window, `region`) and
  fire `ax:scope`. Narratives adopt client, issue, channel, window and
  entity (`GET /narratives` gained `entity=`, a LIKE on the `entities`
  column); Sentiment adopts issue, channel, region and window and opens the
  entity's drawer; Signals adopts issue and window and switches to a channel
  that is one of its tabs; Sources adopts issue and region; the front page
  narrows its alerts, narratives, issues and rows to the client and issue
  and follows the window. The bar only sets; each island keeps its own
  finer controls. The Newsroom (inline in `docs/index.html`, `renderNews`)
  follows the client: with one chosen, its general feed shows only stories
  that touch one of the client's issues (`AX_ISSUES`) or name one of its
  registered entities (`/entities?active=1`, those with the client's `ns`,
  name or alias as a whole word); "All news" lifts it until the client
  changes, and a search is never narrowed (Kai's ticket of 16 November 2026,
  `tests/newsroom-browser.mjs` E-I). The other legacy views (Pulse, Radar,
  Audience, Briefing) keep their own controls and do not read the scope yet.
- **Sources** opens on the delivering sources, most productive first
  (`status: 'ok'`, sort `items`); failing, dead, stale, untried and off are
  one quiet figure with a breakdown that filters to them, and the dead line
  is a sentence until asked.
- Harnesses in the session scratchpad: `overview-worker.mjs` (4),
  `overview-browser.mjs` (11, including the drill-downs), `scope-browser.mjs`
  (6); the sources (14), narratives (9), sentiment (9) and signals (7)
  browser harnesses run against the new shell. Not rebuilt in this phase:
  the legacy inline views (Newsroom, Pulse, Radar, Analyst, Briefing,
  Audience, Knowledge, Clients) inherit the shell and panel rules only.

## The Creative Studio (one client-aware workspace; Phases 0-4 built)

The approved proposal (`CREATIVE-STUDIO.md`) consolidates the Release Desk,
the Content Desk and the Client Central Studio into one feature. Phase 0
was the clickable prototype; **Phase 1 is the durable ground** in the worker
behind `/studio/*` (`ensureStudio`, build id `AXIOM_BUILD`, also returned by
`/engine/status` so the deploy script proves the release); **Phase 2 is the
production journey on it**, and `docs/studio.js` now runs on the worker, not
on synthetic data. Phase 2, in short (details in `CREATIVE-STUDIO.md` s.9):

- **Models by role, checked not assumed.** `stModel(env, role)`:
  `CREATIVE_MODEL` (default `claude-opus-5-5`) for directions and copy,
  `EXTRACT_MODEL` (default `claude-sonnet-5-5`) for the ledger. `stClaude()`
  sends 5.x models `thinking: {type:'adaptive'}` and `output_config.effort`
  (`STUDIO_EFFORT`, default medium / low for extraction) and repeats the call
  plain on a 400 that names those fields. Every call counts against
  `STUDIO_DAILY_CALLS` (default 200; KV `studio_calls_<day>`, `stBudget`,
  `GET /studio/budget`, also on `/studio/status`); an exhausted budget, an
  account spend limit, a refusal or a missing key fail the stage with the
  reason and are not retried (`(not retried)` in the message stops
  `stTransient`). Live reachability is still `GET /studio/models`.
- **Stages** (`stStageRun`, dispatched from `stJobRun`; each writes its log
  lines into the job's `progress.lines`): `extract {source}` builds the claim
  ledger on `studio_sources.claims` (`stExtractLocal` rule pass: every figure
  with unit and sentence, every quotation with speaker; the model pass is
  verified by `stLedgerVerify` against the passages and merged by
  `stLedgerMerge`; rows the source does not carry stay, marked
  `verified:false`; a brief is proposed into empty fields with the
  assumption recorded, `brief.proposed`); `direct {n, instruction}` records
  2-3 directions in `studio_directions` (unknown claim ids dropped,
  near-duplicates flagged `similar`, status -> `directions`); `copy
  {channels, formats, deliverable copy|visual|set, template, instruction,
  direction, render}` writes one piece per channel from the chosen direction,
  the brief, the ledger, the source excerpt and the client context, creates
  one asset per channel (mode `copy` or `composition` with `stLayout`), runs
  `stChecks`, and for a set queues one `render` job per asset (idem
  `render:<asset>:<version>`, prompt from `stArtPrompt`: no text, no logos,
  the panel area kept quiet); `export {assets}` takes exactly the versions
  whose approvals stand (copy for copy-only, copy and design otherwise),
  writes `studio/<project>/export/<id>.json` and `.txt` (the copy sheet) to
  R2, references the browser's PNG from `POST /studio/render/save {asset,
  version, imageB64}` (`studio/<p>/<a>/<v>-export.png`), and sends nothing.
- **The client context** (`stContext`): `contentKitBlock` + shelf examples
  (`contentExemplars`, creative shelf) + `engineRules` for `copy` and
  `tiles`, one client only; the snapshot (kit revision, rule ids, facts,
  examples, models) is stored in every version's `context`. `GET
  /studio/context?project=` (`stContextView`) itemises it for the view.
- **Checks** (`stChecks`, deterministic, advisory): per figure `matches`
  (ledger value and unit, with passage and period), `differs` (unit or value,
  with what the source says), `fact` (in the approved facts or brief, not a
  passage), `unsupported`; quotations verbatim or `unsupported`; `banned`
  (negation-aware); `over_limit`, `too_many_hashtags`, `exclamation`; and
  fit (`stFit` over the layout's text layers: `overflow`, `small_type`,
  `logo_size`). `stVersionChecks` recomputes them on every `/studio/version`
  and `/studio/asset` write. The label is never "verified".
- **Layouts** (`stLayout`): the Ad Lab layer model in per cent of the stage -
  a panel (`stTemplateFor`: teal for HOOF, gold for the national campaign,
  plain, or `kit` = the palette primary), headline, support, CTA, and the
  logo as an exact `img` layer `/brand/logo?ns=` when the kit has one;
  `layout.stage` is the format's pixel size, `layout.fonts` the kit fonts
  with the app fallbacks. **`docs/studio-render.js` is the one renderer**
  (`STRender.render/toBlob/zip`): the preview canvas and the export PNG are
  the same drawing at different widths.
- **In-app** (`docs/studio.js`): library from `/studio/list` with the build
  chip; intake (release + optional instruction, brief or one line, reference
  image; campaign from the kit; channels and deliverable stored on the
  brief); a clear instruction goes straight to `copy`, an open brief to
  `direct`; the browser steps every job (`runJob`) and pumps queued renders
  while the tab is open; brief, sources (ledger with passages and
  `unverified` chips, add and extract), references (upload), directions
  (choose -> production), client context, jobs (log lines, retry, run now,
  cancel); the asset view draws the composition, hand edits become versions
  (debounced, `no render`), headline smaller/larger is a layout version,
  Re-render is announced first, checks and approvals come from the server;
  export draws each approved composition at native size, saves it, runs the
  export stage and downloads a zip (`STRender.zip`); ClickUp is a separate
  confirmed dialog; the composer records a **note** (`POST /studio/note`) and
  records a team note when asked to. Harnesses:
  `tests/studio-p2-worker.mjs` (11), `tests/studio-browser.mjs` (the page
  against the worker module in-process).

**Phase 3, direction by instruction** (`stReviseStage`, stage `revise
{target asset|family|set, asset, instruction}`): one creative-model call
reads the direction against the assets in scope (their copy, locks, layout
and background note), the ledger and the client context, and decides what
it asks for - `text` (versions with the new fields, locked fields kept and
named, checks recomputed, no render), `layout` (headline size as a layout
version), `alternatives` (two to four options for one field, each with its
checks, offered on the thread and applied only when chosen through
`/studio/version`), `render` (a `proposal` event with the art direction and
steps; `POST /studio/proposal {project, eid, decision do|decline}` queues
one render job per asset by idempotent key `render:<eid>:<asset>` or
records the decline; a second answer is 409), `adapt` (new assets in the
family for the channels and formats named, the model's adapted copy,
`stLayout` per format, the source image reused, locks carried, no render)
or `question`. An ambiguous pronoun aimed at the whole set is asked about
before any model call. A standing preference (`memory.standing`, confidence
>= 0.6) rides on the event as `offer {rule, scope, campaign, task}` and is
never saved alone: `POST /studio/remember {project, eid, scope campaign|
client|none, rule, task}` writes an `engine_fixes` row through
`engineAddFix` with the model's wording (a campaign preference carries
`:campaign:<id>` in its `source`; `engineRules(env, ns, task, limit,
{campaign})` and `stContext` read such a rule only for that campaign, and
the Content Desk passes its set's campaign) or records `offer_declined`.
Every event carries `eid`, `instruction`, `model` and `job`. Approve and
reject on `/studio/approve` also file WIN / LOSS exemplars through
`engineOutcome` (surface `studio`). The Studio's checks now treat the kit's
approved facts as claims of their own (`opts.facts`), so a wrong unit
against a fact is `differs`, not `approved fact`. In-app, the creative
partner panel sends directions (target select), renders alternatives as
chips, proposals with Do this / Not that, offers with editable wording and
Campaign preference / Lasting client rule / Don't save, and "record as a
note instead" for plain notes. Harness: `tests/studio-p3-worker.mjs` (10).

**Phase 4, one island.** The Release Desk and the Content Desk nav buttons
and mobile tabs are gone; `go('release')` and `go('content')` open the
Studio's intake through `AXUI.goto('studio', {intake, deliverable, from})`
(release preset, or brief + copy-only), the Sentinel's **Draft in Studio**
does the same with the alert as the brief and the client set, and the
Client Central Creative Studio tab is the Studio view. The island adopts
these with `useGoto('studio')` (the intake remounts on each preset). The
**Client panel** (header link "client", the context view) opens the voice
profile editor - `content.js` exposes `window.AX_CONTENT = {VoicePanel,
LearnedPanel}` and the Studio reuses `VoicePanel` - and a Learned table of
every rule for the client with its scope (campaign, client, every client),
switch off and delete through `/engine/fix/update|delete`. The **layout
editor** (`LayoutEditor`, "Edit layout" on a composition whose layout is
not locked) overlays the layers on the same renderer: drag to move, the
corner to resize (text scales with its box), arrow keys nudge the focused
layer; Save writes a layout version, no render. **KV sessions** (Ad Lab
and the old Studio, `imgsess_<id>`) that recorded a client list as legacy
rows `ks:<id>` (`stSessions`), open read-only with each saved artwork as a
flattened `generated` asset (`stSessionGet`; `/session/img?raw=1` serves
the bytes) and import once with the images copied into R2 so the project
outlives the session's thirty days; a session without images answers
`no_images`. The mobile tab bar scrolls sideways instead of clipping.
`tools/studio-golden.py <folder> --key` re-runs a folder of golden cases
(client material, outside the repo) through the live Studio with renders
off and diffs copy, checks and context counts against the baseline
(`--accept` writes it; exit 1 on any difference). Harnesses: the browser
harness (14, entry points, layout editor, Client panel) and the session
case in `studio-p3-worker.mjs`. The Release Desk and Content Desk sections
and scripts stay in the page (their routes keep answering) but have no
entry point of their own.

**Art direction (the re-render area as an art director).** Stage `concepts
{asset, feedback, refine:{eid,index}}` (`stConceptsStage`): one
creative-model call sees the artwork itself - the background image goes to
the model as an image block when it is on file under 4.5 MB (`stClaude`
takes `images`) - with the words on it, the layout, the locks, the brief,
the campaign, the palette and fonts, the references, the ledger and the
client context, plus the team's feedback ("Come up with a better creative"
by default), and answers a critique and three or four distinct directions.
Each is normalised into a card: name, concept, rationale, imagery,
composition, typography, colour, text placement, keeps and changes,
`basis[]` tagged `rule` / `preference` / `inferred`, `missing[]`,
`needsImage` with a tailored photograph prompt, `cost` ("layout only, no
render" or "1 render at 2K plus a layout version"), and a full `layout`
document built deterministically by `stLayoutVariant` from the direction's
`layoutWant` (`style` same / large / compact / translucent / none (dark
overlay, no box) / gradient / split, `placement` top / middle / bottom,
`template`, `headline` larger / smaller) so the browser previews every card
on the current photograph with the same renderer; locked or hidden layers
of the current layout carry over by role. `stLayout` grew `opts.style /
placement / headlineDelta`, overlay layers (`role: 'overlay'`, `gradient`)
and `radius: 0` for the split field, and `layout.image {x,y,w,h}` for a
split (the photograph is cover-cropped into the field the panel leaves free
so its focal point stays in view); the renderer skips `hidden` layers, draws
gradient shapes and clips the photograph to `layout.image` when set. The
event `concepts {eid, asset, version, feedback, critique, options,
imageSeen, model}` is the record (`stEvent` gives concepts, alternatives,
proposal and applied events room beyond the 4000-char note cap); `POST
/studio/concept/apply {project, eid, index, render}` (`stConceptApply`)
appends a layout version (the direction's headline only when not locked)
and queues one render job (`render:<eid>:<i>:<asset>`) only when the
direction needs a photograph and `render` is true; a locked layout is 409;
the event `applied` names the version. `stArtPrompt` now grounds every
photograph in the words on the tile and forbids unrelated scenes (sport,
skate, leisure, lifestyle stock, crowds), which is what the skate-park tile
lacked. In-app the Background box is the **Art direction** area: the
feedback line, Propose directions, the critique, the cards (preview, basis
chips, cost chip, Apply layout only, Apply and render with the cost, Refine
which re-proposes from that card), a stale marker when the cards were
proposed against an earlier version, and the plain "re-render from a
description" link kept underneath. The layout editor lists every layer with
hide / show and lock / unlock (`layer.hidden`, `layer.locked`; a locked
layer does not drag and keeps its place through directions).
`tools/brand-logo.py <file> --ns mca --key` puts a client's logo into the
kit exactly as supplied. Harnesses: the art-direction case in
`studio-p3-worker.mjs` and in the browser harness.

**Design, not a template (build `studio-p6`; `CREATIVE-STUDIO.md` s.12).**
Every composition carries `layout.design`, a spec the models fill in and
`stLayoutFromSpec` draws: concept and objective; an image brief (`keep`, or
subject / setting / framing / lighting / mood / `focal`); `composition`
(`style` panel / translucent / none / gradient / split / typographic,
`zone` top / middle / bottom / left / right, `coverage` compact / standard /
large); `type` (`align`, a running headline `delta`); `panel` (`fill` teal /
gold / plain / kit / dark, `opacity`); `logo.corner` (br / bl / tr / tl /
panel); `cta.style` button / text. A gradient darkens from the zone edge
(`dir`), a split gives the photograph `layout.image` and the renderer crops
it there, a typography-led tile fills the stage with `layout.bg` and shows a
small photograph opposite the words; type scales with the column and steps
down until the stack fits, and boxes stay bounded by the zone so an
over-long headline is still flagged `overflow`. `stLayout` builds a spec
from its old arguments, so first production, adaptation and the variants
share the path; the copy stage accepts a `design` per piece. `stArtPrompt`
takes the spec and describes the photograph for its composition
(`stQuietZone`: the quiet third, the half beside the words, or its own
region for a split), never a fixed lower third.
References reach the models: `studio_references.analysis` is a vision pass
(`stRefAnalyse`, the extraction model) at upload or on `POST
/studio/reference/analyse {id}` - summary, typography, colour palette and
relationships, hierarchy, composition, image treatment, panels, spacing,
logo, verbatim words, takeaways; a failure is stored as `{error}` and shown
as "not analysed" with a retry. `stRefBundle` ranks by purpose, attaches
the strongest as images beside the artwork, and states the purpose
semantics (brand and approved are constraints; an approved layout is an
example unless the note says mandatory; inspiration lends nothing exact);
`stArtMemory` adds the client's catalogued artwork (`engine_art`, that
client only). Concepts, revise, copy, direct and suggestions all receive
them; events record `refsUsed` and `unanalysed`.
The concepts stage returns a `design` per option (`summary` =
`stDescribeSpec`), `refs` and basis kind `reference`; options must differ
in composition and at least one keeps the photograph. `POST
/studio/concept/apply {eid, index, render, imageFrom}` applies one card's
layout with another card's photograph. The revise stage gained kind
`design` (`{assets, spec, image|null, steps, refs}`): the composition is
applied now as a layout version on the current image; an `image` becomes a
`proposal` (`design:true`, `spec`) confirmed through `/studio/proposal`,
whose render prompt follows the applied composition. `POST /studio/suggest
{asset, refresh}` (full role; `stSuggest`, the extraction model, cached in
KV `studio_sugg_<asset>` on version + references + last event) answers
three `design` and three `image` suggestions with `why` and `refs`. In-app:
cards show the spec summary, "Draws on" and a **Photograph from** select;
**Suggested next directions** beside the Creative Partner fill the composer
as editable text; **Suggested photographs** inside the re-render controls
fill its description; the References view shows each analysis or its
limitation with **Analyse now**. Harnesses: `tests/studio-p6-worker.mjs`
(8), the suggestions case in the browser harness (16), and
`tests/studio-variations-demo.mjs`, which draws five compositions of one
message to `tests/shot-variations.png`.

**Design beyond the preset (build `studio-p7`; `CREATIVE-STUDIO.md` s.13).**
A concept decides the medium, not a template: layouts `v: 5` come from a
**plan** (`ST_PLAN_SCHEMA`, `stPlanNormalise`): `medium` (photo-cinematic /
photo-documentary / editorial / composite / cutout / collage / illustration /
diagram / infographic / typographic / carousel), `approach` (`editable`: the
image model makes each region's imagery and the renderer composes the
words, shapes and marks as live layers; `artwork`: the image model paints
the whole piece, words included, and the version is `mode: 'artwork'` with
`layout.baked` naming the roles that are now bitmap and not editable - the
app says so and disables those fields), `regions[]` (background / cutout /
inset, each with its own image `prompt` and `refs` with roles), free
`elements[]` (text roles headline / support / cta take the copy; kicker /
label / myth / fact / caption / free carry their own text; `emphasis`
highlight / underline / box / caps, `letterSpacing`, `rotate`; shapes rect /
pill / circle / rule, gradients with `dir`), a stage `bg` colour or
gradient, and `frames[]` for a carousel. Anything the renderer cannot draw
is recorded in `layout.unsupported` and shown as "cannot draw", never
reduced to a preset in silence. **Marks follow the campaign:** kit campaigns
carry `identity`, `logoPolicy` (logo / wordmark / both / none) and a
wordmark file (`POST /brand/kit {wordmarkB64, wordmarkMime,
wordmarkCampaign, logoPolicy?}` -> R2 `brand/<ns>/wordmark/<campaign>`,
served by `GET /brand/wordmark?ns=&campaign=`; `tools/brand-logo.py <file>
--campaign hoof --wordmark`, `--policy`); `stMarkLayers` places the client
logo, the campaign wordmark, both or none as exact image layers (HOOF
carries its wordmark and never the MCA logo), on preset and plan layouts
alike. The renderer draws gradient grounds, image regions (`fit` cover or
contain, keyed by layer id, sketched as dashed boxes until their image
lands), emphasis, rules and circles, rotation and a frame counter;
`useImages` loads every image layer from its own `src`.
**Three actions** on a composition: **Refine this design** (mode `refine`),
**Explore variations** (`explore`: three concepts that must differ in the
drawn result - `stPlanSignature` / `stPlanDistance` measure medium,
approach, image region and a 4x4 occupancy grid of words and images; a
look-alike is marked `similar`), **Create a new design** (`new`: a custom
instruction, chosen `refs`, `keep {imagery, copy, composition}`; the
panel and layout are never inherited; the result is a fresh asset in the
family "New designs" or one asset per frame for a carousel). The concepts
call runs the creative model at `effort: 'high'` with the artwork, the
chosen reference images, the campaign identity, the facts and the
preferences, and each option carries the full `plan`, `summary`, `renders`
and `cost`. `POST /studio/concept/apply {eid, index, render, imageFrom,
size}` applies (or creates) and, with `render`, queues the plan's image
work through `stPlanRenders`: one render per region that does not keep the
current image, or one full-artwork render.
**The image model gets the plan.** `stRenderJob` resolves `referenceIds`
to the reference images and passes them to Gemini with their roles
(`nanoRender` lists "REFERENCE IMAGES, attached in this order" with each
role and purpose); `stRegionPrompt` writes a concept-specific brief in the
medium's own terms (no universal "documentary realism"), with the exact
words when the approach is artwork and a reservation for the mark, which
is placed afterwards from its file. Multi-turn edits (`input.edit`) replay
the conversation the image came from - the model's parts and thought
signatures are kept in R2 `.../<version>-conv.json` (`image.conv`) and
`image.editOf` names the source. `image.requested`, `image.model`,
`image.fallback` and `image.size` record what actually ran (1K / 2K / 4K;
a fallback is named on the version note, the thread and the asset view).
A cutout or inset lands in its own layer (`context.regions`) without
touching the background.
**Inspection.** Every render queues stage `inspect` (unless
`STUDIO_INSPECT=0`): the creative model sees the rendered image and judges
fidelity, hierarchy, readability, relevance and identity 1-5, lists the
words it can read and any not in the approved copy, gives a verdict (ship
/ fix / redo) and one bounded `fix {kind design|render|edit|copy,
instruction}`; event `inspection`. `POST /studio/inspection/apply {eid,
instruction?}` runs it once (a direction for design / copy, a render
re-brief or an edit for the others), event `inspection_applied`
(`fixKind`); after two applied corrections on a line the next inspection
answers `stop`. In-app: the inspection card on the thread with scores,
issues, wording, an editable correction and **Apply the correction**.
**Showing it.** `tests/studio-plan-demo.mjs` draws the mechanics with
synthetic imagery to `tests/shot-plans.png` (not finished quality: the
sandbox cannot reach the models). `tools/studio-showcase.py --key --ref
<file:purpose:note>...` runs the three demonstrations on the live worker
with the real models - the MCA myth opener and fact-response carousel, the
HOOF myth / fact creative with its wordmark, and a fresh concept through
Create a new design - saving before and after PNGs, the inspections and
the facts (model, resolution, fallback, baked words, wording checks) to
`showcase/index.html`. Harnesses: `tests/studio-p7-worker.mjs` (6) and the
three-actions case in the browser harness (17).

**A production-quality, client-aware workflow (build `studio-p8`;
`CREATIVE-STUDIO.md` s.14).** First production (`stCopyStage`) plans each
channel with `ST_PLAN_SCHEMA` at high effort, lays it out with
`stPlanNormalise` and queues `stPlanRenders` (`forceAll`) at `input.size`;
no plan, or a plan without words, falls back to the house composition with
`context.how: 'house'` and a note. `context.planIn` is kept on the version
(and carried through hand edits on `/studio/version`) so adaptation
re-normalises the master's plan per format (`context.master`).
- **The brief.** `stBriefNorm` keeps objective, audience, message, action,
  deliverables, `<field>Source` and `requirements {mandatory, preferred,
  open}` (items `{text, source approved|preference|previous|reference|team|
  ai, from}`). `stBriefCheck` (`GET /studio/brief/check?project=`) returns
  gaps (`campaign_unconfirmed` mandatory with two or more campaigns,
  `objective/message_missing` mandatory only when there is also no source,
  direction or instruction, `mark_missing` level `blocking`), assumptions and
  the campaign's marks; the copy stage fails `brief_incomplete` (not retried)
  on a mandatory gap unless `acknowledge:true`. `stBriefSuggest` (`GET
  /studio/brief/suggest?project=|ns=&campaign=&ai=1`) answers sourced
  suggestions; `ai=1` is one extraction-model call and needs a full key.
- **Identity.** `stMarkLayers(kit, ns, campaign, format, want, pos,
  {placement})`: the campaign policy wins over `plan.mark` (noted,
  `markOverridden`); a missing mandatory mark adds `layout.incomplete[]`
  (`stChecks` state `mark_missing`); `/studio/approve` refuses design with
  409 `incomplete`; export leaves it out. `stMarkPlacement(refs)` reads corner
  words from approved and brand reference analyses (`basis observed`, else
  `default`). `GET /studio/identity?ns=` (`stIdentityAudit`, read) and
  `tools/studio-identity.py` report what is in R2 per campaign.
- **References.** `studio_references` gained `campaign` and `prep_key` (a
  browser-prepared copy under 4.5 MB; the original kept; upload up to 12 MB
  with `prepB64`). `stReferencePack(refs, {mode recommended|chosen|none,
  chosen, campaign})` groups the pack, excludes another campaign's references
  in recommended mode, and records `{attached, read, excluded, unavailable}`
  on the concepts and produced events (`refPack`).
- **Concepts.** `keep` binds only when sent (`keep.explicit`): kept imagery
  rewrites the plan's background to keep the current image, kept copy refuses
  the model's headline, kept composition keeps the current layers; apply
  honours the same. Look-alikes in explore get one `REPLAN.` call
  (`replanned`). `size` travels from `/studio/concept/apply` to the renders.
- **Render.** `nanoRender` replays history only when `historyModel` is the
  answering model (else `currentImage` is attached), picks the last non-thought
  image part, returns `ms`, `usage`, `historyReplayed`. `stRenderJob` merges a
  region render into the live current version (no branch), checks a cutout's
  PNG colour type for alpha (`opaque` on the layer), and stores `image.meta`
  `{references, model, requested, size, fallback, ms, usage, historyReplayed,
  alpha}`.
- **Inspection.** `stInspectStage` reads `studio/<p>/<a>/<v>-export.png` when
  saved (`composed:true`), else the imagery (`imageryOnly`); the prompt carries
  the full text inventory, the marks that should (and must not) appear and a
  carousel's sibling frames. `/studio/inspection/apply` answers 409 `stale`
  when the asset has moved past the inspected version (`force:true` applies it
  anyway); a ship verdict never approves. The island composes and saves the
  export before it runs an inspect job (`composeExport` in `pump`).
- **In-app.** Intake asks for the campaign when the kit has several; the brief
  view has `Combo` fields with source chips, the requirement bands, the check
  panel and a 1K draft / 2K / 4K final select; cards show states (queued,
  generating, generated, reviewed, approved, failed), retained, incomplete and
  the reference pack with thumbnails; Generate has a resolution select; the
  asset view has the family strip and the render record; suggestions are
  grouped (design, type, copy, concepts) with basis, changes, keeps and paid;
  the client context shows the identity audit.
- **Tools.** `tools/studio-compose.mjs` draws a project's tiles with
  `docs/studio-render.js` in headless Chromium and saves them as exports.
  `tools/studio-showcase.py` prints an estimate and runs nothing paid without
  `--approve-budget N`, holds renders past the cap, composes before inspecting
  and compares composed tiles. Harnesses: `tests/studio-p8-worker.mjs` (14),
  `tests/studio-compose-test.mjs` (5), `tests/studio-showcase-test.mjs` (10),
  the P8 case in the browser harness (18).

**Typography, validation and production readiness (build `studio-p9`;
`CREATIVE-STUDIO.md` s.15).** The renderer measures what it draws:
`layoutText()` gives each text layer its lines, size, padding and the space it
really occupies (emphasis and rotation included; explicit line breaks kept,
long words and addresses broken and reported); `measure()` reports every layer
at the output size; `layoutRules()` judges the boxes - overflow, collisions
between any words and marks (an `overlaps: [id]` exception covers that pair
only), off the stage, the Instagram 9:16 interface (top 14%, bottom 20%),
unreadable type and contrast, duplicate ids, impossible geometry, unloaded
marks and sketch imagery (blocking in production), font fallbacks. The same
function is in the worker between `/* RULES:BEGIN */` and `/* RULES:END */`
and must stay byte-identical (the layout harness checks it). `ensureFonts()`
waits for the faces and reports, per role and weight, the family that drew.
`validate()` is the whole check; `repair()` is the smallest geometric fix that
never changes a word (fit boxes, restack with gaps, lift clear of the safe area
and marks, refit panels, widen, move a mark only without an observed
placement, bounded type steps, the approved mark variant that measures best;
locked layers named, copy too long says by how much) and is saved as a layout
version with no render. **Evidence is the server's:** `POST /studio/validation
{asset, version, report, imageB64}` (full) re-judges the report against the
version (`stValidationJudge`: size, layers, geometry within 1.6 px, displayed
characters, type size, plausible lines, mark file; a mismatch is 422
`report_mismatch`) with the shared rules and stores it in D1
`studio_validations` under `stCompSig` (displayed words, layout, imagery, mark
files and versions, fonts, format, stage); the PNG becomes the export the
inspection reads. `GET /studio/readiness?asset=&version=` (read) keeps
technical (not_validated / stale / failed / passed), the art director's
assessment (none / stale / imagery_only / inconsistent / verdict), painted
words (artwork mode) and approval apart. Design approval is 409 without a
passing validation of exactly the current composition, without painted words
read back, or on an inconsistent inspection unless `acknowledgeInspection`
(which never overrides a technical blocker); export leaves out anything not
technically passed. A caption-only version carries the evidence; a displayed
word or a new mark file makes it stale (`stSig('design')` includes the
displayed words, so approvals made before p9 drop on deploy). The inspection
records severities and `assessment: inconsistent` for ship with problems.
`stChecks` reads every displayed layer, the campaign's approved facts only
(pending and other campaigns named), units (dollars are not cents, a dropped
unit differs) and periods. Wordmark variants: `POST /brand/kit
{wordmarkCampaign, wordmarkVariant, wordmarkTone light|dark|colour,
wordmarkDefault, wordmarkB64}` -> R2 `brand/<ns>/wordmark/<campaign>/<variant>/<v>`,
served by `/brand/wordmark?ns=&campaign=&variant=&v=`; the logo has immutable
`logo@<v>` copies (`/brand/logo?v=`); `tools/brand-logo.py --variant --tone
--default`. In-app: the Readiness panel (three states, Fix layout (no render),
Measure again, Download draft PNG), measured on opening and filed when there
is no evidence. Harnesses: `tests/studio-layout-browser.mjs` (64, real
Chromium; writes `tests/shot-layout-repair.png`, synthetic) and
`tests/studio-p9-worker.mjs` (14); `tests/fixtures/studio-layouts.mjs` holds the
labelled HOOF reconstruction and `tests/studio-measure-stub.mjs` a measurement
for worker-only harnesses.

**The Brand Workspace (build `studio-p10`; `CREATIVE-STUDIO.md` s.16, which
also holds the research notes, the audit and the phased plan).** `GET
/brand/workspace?ns=&campaign=` (read) assembles what the Studio knows for a
client or one campaign, every item with `authority` (rule = approved rule,
observation = reference observation, preference, decision = project decision,
inference = AI inference), `scope` (client / campaign), `status` (active,
proposed, retired, outdated) and `source`: the kit (voice, standing rules,
campaign wording, banned terms, facts - pending facts are unreviewed
inferences, another campaign's facts are left out and counted), the marks
actually in R2 (`brMarks`: the logo and its `logoVersions`, each named wordmark
variant with tone, version, default and per-variant `history`, the legacy
single slot labelled as such), references across the client's projects
(observations), learned corrections (preferences), engine outcomes (decisions),
catalogued artwork, and D1 `brand_items` (`POST /brand/item`,
`/brand/item/update`, `/brand/item/review {decision keep|dismiss, scope,
authority, reason}`, full; `GET /brand/items`, `/brand/item/history`). An
inference is always created as a proposal and cannot be made active as it
stands; every change is a `brand_item_revisions` row with its reason.
`brandSave` writes `brand_revisions` (a summary in words and the kit as saved;
`GET /brand/revisions[?id=]`) and now keeps `logoV` across saves that do not
upload a logo (it used to drop it). `brReadiness` reports blocking (a mark the
policy requires is not on file), gaps, conflicts (single slot beside variants,
a banned term inside approved knowledge, approved facts that disagree, a
preference about the client logo on a campaign that does not carry it) and
items to review; `/studio/brief/check` carries it as `brand`. An approval or
rejection with a reason of twelve characters or more proposes an `accepted` /
`rejected` item (`brPropose`, with project, asset and version) that nothing
applies until a person keeps it. `GET /studio/used?asset=&version=` (read,
`stUsed`) names the version that made the words and plan and the one that
rendered the imagery (walking back through hand edits), the reference pack
(attached, read, left out), the rules applied, facts and banned counts, the kit
revision in force, the marks with variant and version, models, size and pixels,
and the brief's assumptions. Renders now honour the requested size over the
var `IMAGE_SIZE` (a default only); `IMAGE_SIZE_MAX` caps and is disclosed, and
the pixels received are recorded. In-app: the **Brand** rail view (readiness,
proposals with Keep / Dismiss, identity with the variant library and an
uploader that names the variant and its tone, typography and colour,
references and placement, voice and claims, preferences and decisions, kit
history, item history) and **What the Studio used** on every asset.
Harnesses: `tests/studio-p10-worker.mjs` (9) and the P10 case in
`tests/studio-browser.mjs` (19).

**Client review (build `studio-p11`; `CREATIVE-STUDIO.md` s.17).** `POST
/studio/share {project, assets[], label, expiresDays 0-90, allowApprove}`
(full) creates a private link: a random 256-bit token returned once, stored
only as its SHA-256 (`studio_shares.token_hash`), scoped to the assets named;
an asset is refused unless it is copy-only or its current version passed the
technical validation (the client sees exactly the validated export). `GET
/studio/shares?project=`, `POST /studio/share/revoke`. The reviewer's page is
`docs/review.html#t=<token>&w=<worker>` (the token stays in the fragment and
travels as `X-Review-Token`); its routes are outside the AXIOM key gate:
`GET /review/get` (an allow-list: client and project names, each shared
asset's current version as `/review/file` or its copy, the reviewer's own
comments with "addressed in version N"; never the thread, notes, checks,
layouts, other assets or another client), `GET /review/file`, `POST
/review/comment {asset, version, text, pin:{x,y}, author}`, `POST
/review/decision {decision approve|changes}`. A comment or decision on a
superseded version is `stale_version` 409; an unvalidated current version
shows "in revision"; approval needs `allowApprove` and the agency's own copy
and design approval, and is of that exact version (it stops standing when a
new one is made). Wrong tokens lock an address out after twelve tries (KV
`rf_<ip>`, ten minutes); a revoked link is 403, an expired one 410; 300
comments per link per day. Rows live in `studio_review`; every comment and
decision is a `client_review` event on the thread with the name as the
reviewer gave it. `GET /studio/review?project=` (read) and `POST
/studio/review/resolve {id, version | decision:'wontfix', note}` (full; the
version must be of the same asset and not older than the comment). The export
manifest records each asset's `client` decision; `input.requireClient` leaves
out what the client has not approved in its current version. In-app: the
**Client review** rail view (create a link - shown once with Copy -, the
links with state, views and Withdraw, comments by asset with their pins on
the tile, "Addressed in vN" and "Answer without a change"). Harnesses:
`tests/studio-p11-worker.mjs` (8) and `tests/studio-review-browser.mjs` (5,
both pages in Chromium).

**Strategy, exploration and sequence (build `studio-p12`; `CREATIVE-STUDIO.md`
s.18).** Stage `strategy {instruction}` (`stStrategyStage`, the creative model
at high effort) writes `brief.strategy`: problem, audience (who, now, wanted,
insight), idea, proposition, proof (ledger ids it holds only), tone, avoid,
risks, measures (qualitative signals, never forecasts), questions - status
`proposed`, source `ai`; the team edits and confirms it through
`/studio/project/update` (status `confirmed`, `confirmedBy`; `stBriefNorm`
bounds it), and `stBriefText` carries it (`stStrategyText`) into every later
stage. Stage `direct {n}` takes an exploration budget of 1-5 (default 3) and
each direction now carries idea, copyApproach, medium, composition,
typography, colour, references, plan and `renders`; `stDiversity` scores the
set (1 - mean pairwise overlap with a same-medium penalty; on the
`directions` event) and a look-alike is flagged. Stage `sequence {direction,
channels, count 2-8, deliverable, instruction}` (`stSequenceStage`) plans an
ordered sequence (role opener / explain / proof / response / voices /
call-to-action / reminder, channel, format, day, purpose, relation to the
idea, copy) and makes each item an editable house composition in the family
`Sequence: <name>` with `context.{sequence, order, of, role, day, purpose,
relation}`, no render; the plan is kept in `brief.sequences`. The brief is
stored up to 60,000 characters (it was cut at 12,000, which would have broken
its JSON). In-app: the intake's **Route** (Quick production / Guided campaign
development: strategy, then three directions), the **Creative strategy**
panel on the brief (edit, Confirm, Draft again), the exploration budget on
Directions with the new card lines and the set's diversity, and the
**Sequence** board. Harnesses: `tests/studio-p12-worker.mjs` (5) and the P12
case in `tests/studio-browser.mjs` (20).

**The canvas, Board and Copy deck (build `studio-p13`; `CREATIVE-STUDIO.md`
s.19).** `LayoutEditor` is now a canvas with a history (every finished
gesture or command is one step; Undo / Redo buttons and Ctrl or Cmd+Z,
Shift+Z, Y), multi-select (Shift-click), align left / centre / right / top /
middle / bottom (to the selection's bounds, or to the stage's 3% margin for
one layer), distribute across and down, paint order (To front / Forward /
Backward / To back for the whole selection, keeping its order), Group /
Ungroup (`layer.group`; grouped layers move together), a typography panel
for the text layer last clicked (size, weight, alignment, tracking, colour,
emphasis), safe-area guides (the 3% margin, and the Instagram 9:16 story
interface hatched), keyboard nudging of the selection (Shift for 2%), and the
renderer's `validate()` on the working layout at the output size as it
changes (blocking layers outlined). Saving is still one layout version, no
render. The rail has **Board** (every asset by family, drawn by the renderer,
with its validation and approvals) and **Copy deck** (every asset's
headline, support, CTA and caption in one table, edited in place as text
versions with the checks beside them). Harness: the P13 case in
`tests/studio-browser.mjs` (21).

**Recipes, impact and usage (build `studio-p14`; `CREATIVE-STUDIO.md`
s.20).** A recipe is a saved order of stages, not a node graph: D1
`studio_recipes` (ns, optional campaign, name, `steps [{stage, input,
label}]` from extract / strategy / direct / sequence / copy / export, note)
plus four built in (`ST_BUILTIN_RECIPES`: guided, release-set, sequence,
deliver). Inputs may say `$latestSource` or `$briefChannels`
(`stRecipeResolve`). `GET /studio/recipe/estimate?project=&recipe=`
(`stStepEstimate`: model calls with one inspection per image, renders at the
brief's size, `missing` inputs) comes before anything runs; `POST
/studio/recipe/run {project, recipe, confirm}` answers 409 `confirm_spend`
when the estimate renders and `confirm` is absent, 409 `other_campaign` for
another campaign's recipe, and otherwise queues one job per step with
`studio_jobs.after` naming the step before and `recipe` the recipe.
`stJobClaim` will not claim a job whose upstream is unfinished (the step
answers "waiting for the step before it"); `stJobGate` fails it with
`upstream_failed ... (not retried)` when the upstream failed or was
cancelled. `GET /studio/impact?project=` (`stImpact`) lists per asset what an
upstream change made stale - `kit_changed` (facts, banned terms, rules or
voice revised in `brand_revisions` after the words were written; remedy
`recheck`, free), `strategy_changed` (revise, paid), `master_changed`
(adaptations record `masterVersion`; readapt, paid), `measurement_stale`
(measure, free), `client_approved_earlier` (share, free) - with the asset's
locks; `POST /studio/recheck {asset}` recomputes the checks against today's
kit with no model call. `GET /studio/usage?project=` counts what actually ran
(calls by stage, images by size, failed, waiting, free versions against
rendered ones). In-app: the **Production** rail view (recipes with estimate
and Run, a confirm naming images and calls before a recipe that renders,
Save a recipe for the client or its campaign; Needs attention with the
remedy and a free / paid chip; usage). The browser's pump leaves a step
whose upstream is still queued for its next round. Harnesses:
`tests/studio-p14-worker.mjs` (4) and the P14 case in the browser harness
(22).

**Outcome metrics (build `studio-p15`; `CREATIVE-STUDIO.md` s.21).** `GET
/studio/metrics?ns=&days=` (read role; `stMetrics`) counts recorded rows for
one client and window, never estimates: per project the time from creation
to its first version (`timeToFirstDraft`), its first passing technical
validation (`timeToFirstValidated`) and its first agency approval
(`timeToFirstApproval`), each `{n, median, mean}`; versions up to the
standing approval of each fully approved asset (`versionsPerApproved`);
finished model calls and images divided by fully approved assets
(`costPerApproved`, null with `costNote` when none); constraint adherence
(current versions with no `differs`, `unsupported`, `banned` or
`mark_missing` check, `ST_ADHERENCE_BAD`); validation pass rate; agency
rejections; client changes asked and approvals. Legacy imports and archived
projects are left out. Baselines: `baseline.earlier` (the same client's
previous window of the same length) and `baseline.legacy` / `legacyAll`
(release packs and content sets: first Approve from `engine_outcomes`,
revisions per set, flagged pieces, approved and killed, and `notRecorded`
naming what the desks never measured). `isolation` (`stIsolationAudit`)
reads every rule id, reference id and mark layer on the client's current
versions and lists any belonging to another client, a recommended reference
of another campaign, or another campaign's wordmark. `definitions` says what
each figure counts. In-app: **Outcome metrics** under the project library
(7 / 30 / 90 days; measure, this window, the window before, the desks;
"none yet" with n, "not recorded" for the desks; the isolation line).
`firstPass` counts compositions whose first measurement passed before any
repair, and approved assets approved as first drafted. Harnesses: `tests/studio-p15-worker.mjs` (7), the P15 case in the browser
harness (23).

**The demonstration (`tools/studio-demo.py`, P16; `CREATIVE-STUDIO.md`
s.22).** The six steps the request named, run on the live worker per case
and written to `<out>/index.html` + `demo.json` + each case's delivery
bundle: (1) the brief with the workspace's knowledge counts, the mark policy,
references and the gaps before spending; (2) three directions with medium and
diversity; (3) production from the chosen direction, then a refine concept
applied as a layout version on the same imagery (no image call); (4) the set
adapted for the other channels (`revise` kind adapt); (5) a private review
link, a client comment answered by a text edit and resolved against the new
version; (6) agency approval of copy and design, client approval of that
exact version, and an export with `requireClient`. Cases `hoof`, `mca`
(national) and `synth` - "Harbourline Ferries - SYNTHETIC DEMO CLIENT" in
namespace `synthdemo`, whose invented kit is written only into an empty
namespace or over itself. Afterwards it checks every composed asset's marks
against its case and reads `/studio/metrics` isolation for each namespace.
Nothing runs without `--approve-calls N`; images need `--approve-renders N`
(default 0: typographic directions, nothing generated). Composition and
validation use `tools/studio-compose.mjs` (Node + Playwright). Output folders
`demo/` and `showcase/` are gitignored. Harness: `tests/studio-demo-test.mjs`
(20).

**Editing the imagery by area (build `studio-p17`; `CREATIVE-STUDIO.md`
s.23).** Gemini edits by described area (semantic masking), never a pixel
mask, so a render job with `edit: true, editKind: 'area'|'background'|
'restyle', area {x,y,w,h} (per cent), instruction` gets its prompt from
`stAreaPrompt` (the area in words and numbers via `stAreaWords`, "everything
outside it must stay exactly as it is", no text or logos; a background swap
keeps the subject; a restyle keeps every element), the current image is
attached, and `image.meta.edit {kind, area, instruction, of, preservation,
limits}` records it (kept through `stImage`). No image, or no instruction,
fails before any call. The words and marks are layers and are untouched.
The browser then measures both images at 160 px (`measurePreservation`:
mean change outside and inside the area, share of outside pixels moved by
more than 10%) and files `POST /studio/preservation {asset, version,
against, outside, inside, changedOutside}` (full role; `stPreservation`):
the baseline must be the version the edit came from; an area edit is
`held` (outside <= 2% and moved <= 3%), `drifted` (<= 6% / 15%) or
`changed`, with a warning when almost nothing changed inside; a background
swap or restyle is `measured`, for a person to judge. Event `preservation`
(field `editKind`, since `kind` would clobber the thread's). In-app: **Edit
an area of the imagery** under Art direction (drag a box or type it in per
cent, three kinds, resolution, the limit stated before spending) and the
preservation card on the asset with a compare link. Harnesses:
`tests/studio-p17-worker.mjs` (5), the P17 case in the browser harness (24).

**No imagery, and repair outside the tab (build `studio-p18`).** The copy
and concepts stages take `imagery: 'none'` (the demonstration sends it when
no render is approved): the planner is told (`ST_NO_IMAGERY_LINE`) and
`stPlanNoImagery` holds the plan to it - every image region dropped (an
empty image box is a sketch that never passes validation), a photographic
medium made typographic, artwork made editable, the ground the kit colour -
and the version records `context.imagery: 'none'`, which a later
refinement of an imageless version honours. `tools/studio-compose.mjs
--repair` (with `--save`) gives a failing tile the app's "Fix layout (no
render)" first - the bounded `repair()` that never changes a word, saved as
a layout version, then measured and filed; `tools/studio-demo.py` composes
with it. `package.json` lists Playwright for these tools (`npm install &&
npx playwright install chromium`; `node_modules/` is ignored). Harnesses:
`tests/studio-p18-worker.mjs` (3), the repair cases in
`tests/studio-compose-test.mjs` (11).

**Freeform everywhere (build `studio-p19`; `CREATIVE-STUDIO.md` s.26).**
Every path after first production keeps the composition a plan, not the
house panel. The revise stage's kind `layers` edits named layers by stable
id (`stLayerList` in the prompt, `stApplyLayerOps`): locked layers, the
words of a copy role, removing a role or a mark, and moving a mark held by
a campaign `markRule {corner, mandatory, note}` are refused and named; the
event lists changed and unchanged layers, no render. Kind `design` answers
with a plan that keeps the current photograph unless an image is asked for
and carries locked layers (`stCarryLocked`). Adaptation starts from the
master as it stands (`stLayoutToPlan`, `stPlanForFormat` rescales type and
mark). Sequence items carry their own plans. Production asks once (REPLAN)
before a house layout, which is then labelled "not a bespoke design" with
the reason. `markPlace` places the mark unless a mandatory rule holds it.
Split headlines (`part`) must reproduce the approved words or collapse to
one block (`stPartsReconcile`). `stArtMemory` takes only the campaign's
own and client-wide artwork. Harness: `tests/studio-p19-worker.mjs` (10).

**Layouts from the same photograph and words (build `studio-p20`; s.27).**
Concepts mode `layouts` ("Explore layouts (same image and copy)") binds the
imagery and the approved copy, keeps only the background region
(`stPlanLayoutsOnly` sets aside new regions, painted lettering and words
the version does not carry, and names them), measures each option against
the current layout too and replans a look-alike once; every option is
layout only. Framing: `layout.imageFocus` and region `focus` `{x, y,
zoom}` (`stFocus`) move the cover crop in the renderer, preview and export
alike, and survive adaptation. The editor resizes a text box without its
type (toggle "resize scales type"), takes X/Y/W/H, line height, panel
opacity and fill, and framing; all layout versions, no render. The thread
shows focused edits as changed / left / refused. Harnesses:
`tests/studio-p20-worker.mjs` (5), the P20 browser case, section 9 of
`tests/studio-layout-browser.mjs`.

**Recipes, compiled instructions, capabilities (build `studio-p21`;
s.28).** `studio_references.recipe` (`POST /studio/reference/recipe`, full;
`ST_REF_COMPONENTS`; an exclusion beats a borrow; excluding from a brand or
approved reference is a recorded conflict) rides on the reference's prompt
line; concepts name `influence` (reference x component) and one outside the
recipe is marked. Every model call of a job is filed at
`studio/<project>/compiled/<job>.json` (`stClaude` pushes onto
`log.compiled`; `nanoRender` returns `sent`; `stCompiledSave`): system and
user text, images by name, model asked and answered, effort, plain retry;
for images the prompt, reference roles, image config, history replay and
`masks: false`. Never a key. `GET /studio/compiled?job=` (read); "What the
Studio used" lists the jobs behind a version. `GET /studio/capabilities`
(read) says per operation what it takes and cannot do (no pixel masks) and
claims no verified real output. Harness: `tests/studio-p21-worker.mjs` (6).

**Inspection reasons and brand requests (build `studio-p22`; s.29-30).**
Each inspection score carries the model's reason; a missing score is null
("not scored"), never 3; the event records `version`, `versionNumber`,
`sig`, `round` of 2; readiness reports an inspection of an earlier version
as `stale` (with `inspected`). `tools/studio-brand-gaps.py --ns --key
[--out requests/] [--analyse --approve-calls N]` turns the workspace's
readiness into a request for approved material (NEEDED BEFORE PRODUCTION,
PLEASE CONFIRM) and analyses unanalysed references only within the
approved call budget; `requests/` is gitignored. Harnesses:
`tests/studio-p22-worker.mjs` (4), `tests/studio-brand-gaps-test.mjs` (10).
From the first live HOOF render (a blue wordmark at 1.28:1 on an orange
road, a pale label on the sky): the asset view took the approved mark
variant that reads (`STRender.markVariants`, measured against what is
behind the mark) by itself when a measurement found `mark_unreadable` or
`mark_low_contrast` - a layout version noted "mark variant chosen for
contrast", no render, never a locked mark or layout (until S11, which
reports the mark and leaves the correction to Fix layout: placement first,
then the variants); `repair()` makes words
read by colour (white or near-black) and only then a backing plate, words,
place and size untouched - always for `unreadable_contrast`, for
`low_contrast` only with `fixContrast` (the Fix button), so a deliberate
brand colour is not changed on its own; the Fix button now shows for every
contrast finding; `tools/studio-compose.mjs --repair` passes the variants.
Section 10 of `tests/studio-layout-browser.mjs`.

**One workspace (build `studio-p23`; `CREATIVE-STUDIO.md` s.31).** The island is
one frame: a sticky context bar (client, All projects, project, campaign, asset and
version, save state, live jobs, whether the models are configured), a sticky
navigator of six stages - Brief, Directions, Produce, Refine, Review, Export - whose
states come from the project (`flowOf`: done, in progress, to do, running, skipped,
blocked with the reason), a stage heading with the purpose, the main action and the
views inside the stage as tabs, the assets rail (renderer thumbnails, approval and
validation state) with Brand, Client context and Jobs, the workspace, and an
inspector: in Refine the tabs Copy, Quality (validation, the art director's scores,
human approval kept apart), Partner and Versions, rendered through a portal from
`AssetView`; elsewhere the creative partner, which can be hidden. Review is one
approvals table plus the client review; Export lists every file with its pixels
against the version's stage. Wiring: copy edits go through one queue per asset on the
latest revision (`flushCopy`; a clash with someone else's change to the same field
is shown with Keep mine / Take theirs), the brief keeps its working copy in
localStorage (`ax_studio_brief_<pid>`) and merges field by field on a 409, layout
saves re-send only when the layout did not change elsewhere (`putLayout`), library
loads are sequence-guarded per client, every paid action is guarded against a second
start (`guard`) and retries use `retry:<job>:<n>`, errors are explained in a notice
with a real Retry (`explain`: missing keys, budget, account limit, brief gaps,
unreadable answers, provider busy, conflicts, locks, roles, network), and the place
(`ax_studio_v1`: client, project, stage, asset) reopens on reload. Alt+1..6 jump to a
stage. The worker's `stPlanForFormat` now maps an adaptation into the target's safe
area when it is wider (a 9:16 story). Harnesses: `tests/studio-journey-browser.mjs`
(8 journeys on `tests/studio-fixture.mjs`, providers mocked), `tests/studio-p23-worker.mjs`
(2), `tests/studio-shots.mjs` (before/after screenshots into the ignored `tests/shots/`).

**Layout variations, imagery remedies, the Art Director (page p24; `CREATIVE-STUDIO.md` s.32).**
`STRender.variants(layout, copy, images, opts)` lays the same words, marks and imagery out nine ways
(bands foot / top, columns left / right, cards low / high, a centred statement over a shade, a fade
from the foot, type only with `layout.noImagery`), each by measurement inside the format's safe area,
then validates (and repairs) it at the output size; the result names what blocks and what is pending
(`imagery_missing`, `mark_unloaded`). Free, no model call; the words never change. The Refine workspace
shows them as cards; **Use this layout** is a layout version "layout variation: <name> (no render)".
Under the artwork, **Remedies** names what no layout can fix: no imagery yet (Generate the imagery, 1
render, confirmed; or Retry the failed render; or Use a solid ground, the type-only arrangement, no
render) and a mark that did not load. Fix layout's note now names the remaining non-layout blockers. The
creative partner is the **Art Director**: the latest review pinned above the thread (scores with
reasons, verdict, version judged, top issue, correction with Apply) and **Review vN (1 model call)**,
which composes the tile as it exports and runs `inspect` on that version; advice, never approval.
Suggestions are fetched only on **Suggest for this version (1 model call)**, no longer on every new
version. Studio scripts load with a release query (`?v=r1` now) so a browser cannot keep a stale
renderer: bump it on each page release. Harnesses: section 11 of `tests/studio-layout-browser.mjs`, journey 9 of
`tests/studio-journey-browser.mjs`.

**Two creation modes (S2; page `?v=r2`, `?v=r3` since S10, `?v=r4` since S11, `?v=r5` since the hidden-render fix, `?v=r6` since S12, `?v=r7` since S13, `?v=r8` since S14, `?v=r9` since S15, `?v=r10` since S16, `?v=r11` since S17).** The brief carries `creationMode`
(`stBriefNorm`: `editable` by default, `finished` only when chosen; anything
else falls to editable), chosen at intake before anything is generated and
shown as a header chip. **Editable Studio** is everything above: Gemini makes
imagery, the Studio composes words, exact mark files, URL and shapes as live
layers. **Gemini Finished Creative** (`stCopyStage` with the brief in finished
mode): the plan is forced to `approach: 'artwork'` with `layout.finished`, the
version is `mode: 'finished'`, and `stPlanRenders` queues one render job
`{finished:true, marks:[{role,key,...}], baked, bakedText, copy?, edit?}` whose
prompt (`stFinishedPrompt`) sets the exact words, the URL and the mark
"exactly as attached"; `stMarkImages` reads the campaign policy's logo and/or
wordmark from R2 and `stRenderJob` attaches them to Gemini as image inputs with
the role "exact: reproduce as attached" (HOOF: the wordmark, never the MCA
logo, and the prompt says the client logo must not appear). A mark not on file
fails the copy stage before any spend (`mark_missing`, not retried). The filed
version has `layout.layers = []`, `layout.baked` = text roles plus the mark
roles, `image.meta.finished` and `marksSent`; `stReadiness` reports
`technical: 'not_applicable'`, `finished: true` and a `baked` block whose
`verified` needs an inspection that read every word and every mark back
(`ST_INSPECT_SYS` now asks for `marks {present, missing, wrong}`;
`stInspectStage` attaches the mark files beside the bitmap for comparison);
design approval gates on it (`baked_text_unverified`). `POST /studio/version`
refuses painted words, layout, image or mode changes with 409
`finished_bitmap` (caption, alt text and restore stay); `POST
/studio/finished/regenerate {asset, copy?, instruction?, size?}` is the only
revision (a new bitmap; direction-only continues the image conversation);
`POST /studio/derive {asset, to:'editable', regenerate?}` makes a derived asset
in the family "Editable from finished" from the plan the bitmap was briefed
from (words as live type, mark placed from its file, no imagery until asked,
`context.derivedFrom` with the reconstruction note) and leaves the original.
Export takes the bitmap itself (`exportKey` = the image key, `finished: true`).
The older `artwork` mode is labelled the hybrid it is (`readiness.hybrid`);
`GET /studio/capabilities` has op `finished` (cannot guarantee spelling or the
mark; fallback: Switch to Editable) and `modes`. In-app: the intake's Creation
mode segment with the explanation, the header chip, the finished note under the
bitmap (no layout editor, variations, art direction or area edit; painted
fields read-only with "in the artwork"), the **Finished creative** panel
(Regenerate with the painted words, a direction and the resolution, 1 render,
confirmed; Switch to Editable, free), Review and Export reading "words and mark
read back" in place of the technical validation. Harnesses:
`tests/studio-s2-worker.mjs` (8), `tests/studio-modes-browser.mjs` (4).

**One scene representation (S3).** What the renderer draws is what it
measures, hit-tests, judges and exports. `measure()` gives a mark the box of
its visible pixels (`vx vy vw vh`, from `markStats` bounds inside the
contained image; `markFill`) and turns a rotated image or mark into the
axis-aligned bounds of its turned rectangle, so collisions, safe areas and
clear space are judged by ink, not by boxes; `regionStats` returns the darkest
and brightest tenth of the ground (`p10`, `p90`) and `contrastOf` records
`contrastMin`, the worst local contrast under the words. The RULES block
(byte-identical in the worker) gained `safeAreaOf(format, channel)` - the one
safe-area table: the Instagram story interface (14 / 20 / 6%, hard) and the
3% feed margin - which the rules, `repair()`, `variants()`, the editor's
guides and align, and the worker's `stSafeInset` (placement = the table plus a
margin) all read; `patchy_contrast` (blocking under 1.6:1 on the worst
patch, a warning under three quarters of the wanted ratio); `mark_padding`
(ink under a quarter of the box) and `mark_small` (ink under 6% of the stage
width); and `pixels_unmeasured` (blocking in production) when
`validate()` reports `unresolved: ['contrast'|'occlusion']` because
`getImageData` failed - an unresolved state, never a pass. `repair()` treats a
blocking patchy finding as a contrast fix (colour, then a 72% plate, then a
92% plate; the words untouched). `report()` carries `contrastMin`, the
visible bounds and `unresolved`; `stValidationJudge` adopts the bounds only
inside the layer's box (refused otherwise), reads `contrastMin`, and marks a
live text box reported with no contrast as unresolved. The layout editor's
handles sit on the measured ink (`data-ink`, the layer box drawn faintly
behind when it differs) and its guides come from `STRender.safeArea`.
Harnesses: `tests/studio-scene-browser.mjs` (20), `tests/studio-s3-worker.mjs`
(3), the ink-handle case in `tests/studio-editor-browser.mjs` (3).

**Background positioning (S4).** One documented transform in the renderer,
`coverTransform(iw, ih, box, focus)`: scale `max(boxW/iw, boxH/ih) * zoom`,
origin `boxX - (w - boxW) * fx/100` (and y alike), so the image point at
(fx%, fy%) sits at (fx%, fy%) of the box - focus 50/50 is the plain centred
crop, 0 and 100 pin the edges, zoom is 1-3, and because fx/fy are clamped the
box is always covered (no pan shows an empty edge). The same focus therefore
keeps the subject at the same relative place in 1:1, 4:5, 9:16 and 16:9.
`imageToCanvas` / `canvasToImage` map points, `panFocus(iw, ih, box, focus,
dx, dy)` inverts a drag, and `cover()` draws through the same function, so
preview, export, hit-testing and the subject check agree. **Subject
awareness is evidence, not detection:** `subjects(img)` is colour-and-edge
saliency on a 48x48 grid (regions with a score, `confidence` capped at 0.6,
`method` naming what it is not; a flat image returns none);
`subjectCoverage()` maps the regions through the transform and measures what
words, panels (opacity >= 0.5) and marks cover and what the crop cuts off;
the RULES block gained `subject_covered` and `subject_cropped` (warnings
that carry the confidence; the worker's judge reads `rep.subjects`);
`frameSuggest()` searches a 5x5 grid of focus points at zoom 1 and 1.25 and
offers the framing that keeps the subjects clearest without cropping more
than half of one away - offered, never applied. `validate()` returns
`subjects`, `report()` carries them. In the layout editor the Framing panel
has **Frame by dragging** (a stage overlay: drag pans the photograph or the
selected region's image through `panFocus`, the wheel zooms; one drag or one
zoom gesture is one undo step), zoom - / +, **centre and reset**, the likely
subjects marked on the stage with their confidence, and **Keep the subject
clear (measured)** applying the suggestion as a layout change (no render).
Harnesses: `tests/studio-framing-browser.mjs` (17), the framing case in
`tests/studio-editor-browser.mjs` (4).

**Dependable editing and repair (S5).** Locks hold everywhere: in the layout
editor a locked layer is left out of every command (move, resize, nudge,
align, distribute, paint order, group), a mark held by a mandatory campaign
rule (`layer.rule.mandatory`) is shown as held, has no handle and no position
fields, and an exact image layer (logo, wordmark) keeps its proportions when
its corner is dragged; on the server `POST /studio/version` refuses a layout
that moves, resizes, retypes, recolours or removes a layer with
`locked: true` (409 `locked`, `element` and `changed` named) or moves a
rule-held mark (409 `mark_held`), unless `unlock: true`, in which case the
version's note records that a held mark moved against the rule. Dirty is
distinct from saved: the editor shows an "unsaved layout changes" chip, the
header shows "Unsaved layout", Cancel asks before discarding, and leaving the
page asks while a draft or an unsaved layout exists. **Fix layout** returns
one of four outcomes - `complete`, `partial`, `blocked`, `nothing` - with the
blocking count before and after, the steps taken, what still stands and why
(and that it is not a layout matter where it is not), an **Undo fix** (a
restore of the version before the fix, as its own version), and a bound:
three saved fixes per asset in a session, and a stop when a fix would return
to an arrangement an earlier fix already left (oscillation). **Measure again**
reloads the images and fonts first (`nonce`), then files the measurement for
the current version; the signature is recorded only when the worker accepted
it (S1). Harnesses: `tests/studio-s5-worker.mjs` (2), the two S5 cases in
`tests/studio-editor-browser.mjs` (6).

**Client knowledge (S6).** `GET /brand/inventory?ns=&campaign=` (read;
`brInventory`) says, for a client or one campaign, what the models can
actually use (`usable[]`: marks on file under the campaign's policy, approved
facts, banned terms, voice and wording, analysed references, corrections in
force, active items, described artwork - each with what it reaches), what is
stored but never reaches a model (`notRetrieved[]`: a pending fact, another
campaign's facts and references, switched-off corrections, undescribed
artwork, proposals waiting), what is not analysed, what is missing or
conflicting (the readiness lists), `recommendations[]` each with an action
(`/brand/teach` bodies, `/studio/reference/analyse` ids, `/engine/artwork/
describe`, marked `paid` where a model call is spent) and the curated
`examples[]` still wanted (one per reference purpose the scope has none of).
**Placement is evidence, not a vote**: `stPlacementEvidence(rows, kit,
campaign)` gives one row per approved or brand reference that shows a mark
(`corner`, `basis` structured | text, `confidence` 0.85 / 0.55 / 0.3, kind,
size, clear space, approval, link), weighs them (approved x1.2), names the
agreement and every disagreeing reference as an `exception`, and puts the
rule layer above: a campaign `markRule` makes the basis `rule`; nothing is
the house default. `stMarkPlacement` keeps its shape (`corner`, `basis`,
`text`, `refs`) and carries the evidence. The vision pass (`ST_REF_SYS`) now
answers a `mark` object (present, kind, corner, size, clearSpace), sanitised
by `stRefMark`; `brReadiness` reports `placement_contested` when the
references disagree and no rule stands. **Teach this brand**: `GET
/brand/teach/inspect?ns=&campaign=` proposes from the evidence and the gaps
(a placement rule with its confidence, evidence and exceptions; pending
facts; waiting items) and writes nothing; `POST /brand/teach {ns, campaign,
kind placement|fact|banned|rule|item, proposal, confirm, reason}` (full)
answers a `preview` (what would be written, the evidence, the exceptions,
how many compositions the rule will hold) without `confirm`, and with
`confirm:true` and a `reason` writes the campaign `markRule` through
`brandSave` (a `brand_revisions` entry names it) plus a brand item of
authority rule with the evidence, or approves a pending fact in place /
adds a fact with its source, adds a banned term, adds a learned correction
(`engine_fixes`, source `teach:brand[:campaign:<id>]`), or a knowledge item.
**The rule holds in production**: `stMarkLayers` stamps `layer.rule` on the
mark layers when the campaign rule is mandatory, and the house layout
(`stLayoutFromSpec`) honours it like the plan path does, so the S5 gates
(`mark_held`, the editor's held state) now fire from real compositions. In
the Brand workspace: the **inventory** section (strip, usable table, stored
but never sent with show / hide, recommendations with Teach / Analyse /
Describe buttons that name the paid calls, examples wanted), the **mark
placement evidence** table (reference, approval, corner, read as,
confidence, exceptions; "make it the rule" / "teach it"), and **Teach this
brand** (Inspect, a form per kind, Preview, Confirm with a reason; hidden
from read-only keys). Harnesses: `tests/studio-s6-worker.mjs` (7),
`tests/studio-brand-browser.mjs` (4).

**One context compiler (S7).** Every stage that asks a model for words, a
plan or a judgement - strategy, directions, production, sequence, revise,
concepts, suggestions - gets its context from `stCompileContext(env, p,
{channels, stage, refs: {images, mode, chosen, attachChosen} | null, art})`:
the client context (`stContext`: kit block, exemplars, learned corrections),
the references and their pack (`stRefBundle` + `stReferencePack`, the chosen
references attached as images when asked), the artwork memory, the placement
evidence (`stPlacementEvidence` on the pack) and one `identityText`
(CAMPAIGN IDENTITY, PALETTE, the placement rule or observation) that now
reaches every path alike - the directions and the revise stage used to see
no identity line at all. It returns a **manifest** of what informed the
call: the facts by id with source, the banned terms, voice and standing
rules, identity and mark policy, the corrections by id with their rule, the
examples count, the references attached / read / excluded / unavailable, the
artwork memory counts, the placement (basis, corner, confidence, mandatory),
the marks on file, the prompt sections with their sizes, the models, and
`omitted[]` - what was held but left out, each with its reason (a pending
fact, another campaign's fact, an excluded or unanalysed reference, another
campaign's artwork). Stages store it as `informed` on the versions and
events they write (production and sequence versions, the revise versions and
event, the strategy / directions / concepts events, the suggestions answer),
and `GET /studio/used` answers `informed` from the generating version
through later hand edits (or from the concept event that made the words).
The Studio's kit block is now campaign-scoped (`contentKitBlock(...,
{campaignOnly: true})`: the campaign's own facts and the client-wide ones;
other campaigns' facts counted in `excludedFacts`), because the figure
checks already judge against the campaign's facts only; the Content Desk
keeps every approved fact, the campaign's first. In-app: **What informed this
creative?** inside "What the Studio used" on every asset, and the client
context view names the other campaigns' facts it leaves out. Harness:
`tests/studio-s7-worker.mjs` (5).

**Genuinely different directions, and the six actions stated first (S8).**
Directions are measured on the argument (headline and message) and on the
medium: two that argue the same thing in different words, or share a medium
with a near idea, are look-alikes; three or more in one medium are a
`narrow` set even when the arguments differ. Either sends the set back to
the model once (`REPLAN.`, like the concepts stage) for replacements that
differ from every standing direction in the argument AND in the medium;
the result is re-measured, a replacement that still reads alike is marked
`replanFailed` and never hidden, and `replan:false` declines the round.
The `directions` event and the job result record `media`, `replanned`,
`replanWhy` (`alike` | `one medium`) and `narrow`. `GET /studio/actions?
asset=&version=` (read; `stActions`) states, for one composition as it
stands, the six creative actions - `refine`, `explore`, `layouts`, `new`,
`imagery` (Generate or Re-render), `area` - each with `what`, `changes[]`,
`preserves[]`, `cost {calls, renders, size, text}` (an inspection counted
when `STUDIO_INSPECT` is on), `available` and `why`: copy only and a
finished bitmap close all six (a finished creative is offered `regenerate`
and the free `derive` instead), a locked layout closes refine, explore and
layouts (a new design stays open), hybrid artwork closes layouts and area,
no imagery closes layouts and area (typographic by choice closes imagery and
area), a render or inspection in flight closes imagery and area. Nothing in
the registry runs anything. In-app the Art direction panel has "Show what
each action changes, keeps and costs" (a table with the reasons), and the
action buttons carry the statement as their title and are disabled when the
worker says not now. Harnesses: `tests/studio-s8-worker.mjs` (5),
`tests/studio-actions-browser.mjs` (2).

**Workflow and interface (S9).** The context bar names, on every project,
the campaign, the creation mode (Editable / Finished creative) and the
content type with its channels (Copy only / Visual / Set - Instagram,
Facebook; the title says what that means). The Refine workspace stays
artwork-first: the composition, then the measurement strip, the remedies,
the layout variations, the family strip, then art direction; the words,
quality, Art Director and versions in the inspector. **Issue-to-element
highlighting:** every issue in the Quality tab that names layers has "show
on the tile" (`aria-pressed`), which outlines those layers on the
composition itself (`Composition` takes `highlight`, drawing `.st-hl` boxes
from the layers' per-cent geometry with the role and id as the label, and
a status line under the stage with "clear"); the outline toggles off and is
cleared when the version moves. **An honest Art Director:** the pinned
review says what the model saw (the composed tile as it exports, or the
imagery only, in which case the words and marks were not in the picture),
the words it read against the approved copy (present, not in the approved
copy, approved words it could not find), what it did not score (nothing
assumed), that one read by one model is an opinion and not a measurement,
when the verdict disagrees with the measurements (`inconsistent`), when it
judged an earlier version, and that it never approves. **Accessibility:**
every control in the island carries a name (the brief's combo fields now
have `aria-label`s - the audit found two textareas without one), every
image and canvas has a name (`role="img"` with `aria-label`), headings do
not skip a level, status lines are `aria-live` / `role="status"`, Alt+1..6
moves between stages and Tab leaves a stage button for the next control.
Harness: `tests/studio-s9-browser.mjs` (5): the chips, the highlighting and
its clearing, the Art Director lines, an audit of the library, the brief,
Refine (Copy, Quality, Art Director), Brand, Review and Export for unnamed
controls, unnamed images, heading jumps and live regions, keyboard
movement, and the same views with a read-only key.

**End-to-end verification (S10; build `2026-10-05.studio-p25`, page
`?v=r3`; `CREATIVE-STUDIO.md` s.33 is the report).** One HOOF project goes
through the whole S-series in real Chromium against the worker module, with
every provider mocked and nothing spent: the placement rule is taught from
the reference evidence, production carries it on the mark layer
(`layer.rule`) and records `informed`, the six actions answer with their
costs, the inventory counts what reaches the models, and the composed tile
is then **read back from its pixels**, not from the layout: each text box is
cropped from the export canvas, scaled three times, binarised at luminance
170 and read with tesseract.js (page segmentation mode 6, English data on the
machine; `OCR_DIR` names the folder holding `node_modules`, default the
session scratchpad), and the words found are compared with the approved copy
per role; the mark box is checked for ink where the rule holds it. Without an
OCR engine the harness runs an ink check (non-ground pixels in every text box
and the mark box), says so in the report and never calls it OCR. Screenshots
of every stage go to `tests/shots/s10-*.png` and the figures to
`tests/shots/s10-report.json` (both ignored by git). The OCR engine is not a
repository dependency: CI runs the ink check. Harness:
`tests/studio-s10-browser.mjs` (3).

**Mark readability per pixel, placement constraints and the artwork-first
workspace (S11; build `2026-10-06.studio-p26`, page `?v=r4`;
`CREATIVE-STUDIO.md` s.34 is the report).** The 5 October screenshot (the white
HOOF wordmark across the cream panel and the dark green footer, shown as
"Technical validation passed") is reconstructed, labelled as such, in
`tests/fixtures/studio-layouts.mjs` (`HOOF_STRADDLE`); the client's asset was
not retrievable from the sandbox and nothing of the user's was overwritten.
Root cause: a mark's contrast was one mean of its colour against the mean
ground under its box, which a split ground satisfies while half the lettering
vanishes. Now `markReadability()` in the renderer reads every stroke of a mark
as drawn (contain or cover, scale, rotation, opacity composited; padding is
never ink) against the ground actually behind that pixel (the imagery and the
layers below it) and counts a stroke painted over by a later layer as lost,
giving the share lost (`inkLost`), the share weak, the worst local contrast (a
tenth percentile), the longest unreadable stretch along the mark (`inkRun`),
which part is lost (`inkWhere`), whether the ground is split (`inkBoundary`),
and multicolour marks colour by colour. Thresholds: a wordmark is lettering
(under 2:1 lost, under 3:1 weak), a symbol survives less (1.6 / 2.5);
`mark_unreadable` blocks at 12% lost or a quarter-length run,
`mark_low_contrast` warns from 4%. `markConstraints()` in the shared RULES
block carries a campaign rule's `clearSpace` (share of the mark's height,
default 0.5), `minWidth` (per cent of the stage, default 6) and `region` into
`mark_clear_space` (warning; blocking when the rule is mandatory; an `overlaps`
exception covers one pair), `mark_outside_region` and `mark_small`;
`double_styling` names a text with both a filled plate and a box outline (the
outline is drawn around the plate, never wider: the wide rectangle in the
screenshot was editor chrome, absent from the export pixels). **Validation
contract 2:** `CONTRACT` in the renderer and `ST_VALIDATION_CONTRACT` in the
worker; the contract is part of `stCompSig`, so every pass filed before S11
reads as stale on deploy, a report that does not state it is refused (422,
with the remedy), and a loaded mark reported without its ink figures is
`unmeasured`, never clean. `markRegion()` finds a flat band painted into the
bitmap under a mark as pixel evidence with a confidence, offered in Properties
and never applied by itself. `stMarkRuleClean` / `stLayerRule` carry the
rule's fields and its `basis` (rule / preferred / inferred) through the kit,
production (a preferred rule rides on the layer too and does not hold the
mark) and Teach this brand. **Repair is judged on the complete final
validation:** `repair()` returns `outcome` complete / partial / blocked /
nothing with `counts`, `kinds` (geometry, readability, brand, pending) and
`remaining`; a mark that does not read is first moved within its own corner
or region (nudges, never a jump to another corner), then takes the approved
variant that reads best where it stands, then has a supporting panel extended
beneath it; a locked unreadable text or a missing photograph can never make
"Fixed" (the island reads `outcome`, never `ok` alone). The view no longer
swaps a mark's variant on sight. `variants()` leaves a bottom band or fade
room for the mark and picks the corner where every stroke reads. Alignment of
one layer uses the format's own insets per edge (`safeAreaOf`: a story's top
14%, bottom 20%, sides 6%) on the measured ink, and a drag snaps to the same
edges. **The workspace:** a compact header in Refine (client, campaign, asset,
format, mode, saved state; Preview / Review / Export), a collapsible and
resizable left panel with the assets and a **Layers** list (front to back,
hide and lock, selection; the editor's working layout while editing), a canvas
toolbar (Fit, zoom, actual size, overlays, checkerboard, Preview, full screen)
over a neutral surround with the composition's facts (`compTag`) under the
stage and nothing written on the artwork, and a contextual inspector:
**Properties** (a mark: approved variant, position and size with the aspect
locked, clear space, the placement rule with its provenance, local readability
from the measurement, the band offered from the pixels; text: typography and
box; image: framing; the editor's panels render here through a portal while
editing), Copy, Quality, Art Director, **Brand** (policy, marks on file,
provenance), Versions. One quality hierarchy at the top of the strip -
Blocked / Needs review / Checks passed / Approved (`qualityState`, from
`R.qualityOf` plus the worker's record and the approvals) - with the top issue
named first, "show on the tile" and its remedy; technical, the art director's
opinion and human approval stay distinct beneath it. The client's palette
primary is a restrained accent (`--st-client`). Harnesses:
`studio-marks-browser.mjs` (35), `studio-s11-worker.mjs` (8),
`studio-s11-browser.mjs` (9, with before and after screenshots at 1366 x 768
and 1920 x 1080 in `tests/shots/`). **A provider answer that is not the
model's is never an "empty answer":** `stClaude` reads the body as text first,
so a gateway page in place of JSON (HTTP 502 / 504 / 524 as HTML) becomes
`overloaded: HTTP <status> ... without a JSON answer` with an excerpt, and a
200 whose content has no text block (thinking only, or an empty list) becomes
`overloaded: the model answered with no text (stop_reason, blocks, output
tokens)`, logged on the job; both are transient, so the job retries up to its
three attempts instead of failing a concepts run as `concepts_unparseable`
(not retried) on nothing (the 6 October screenshot).

**Renders that landed but were never seen (build `2026-10-06.studio-p27`,
page `?v=r5`; `CREATIVE-STUDIO.md` s.34.11).** The 6 October report ("i still
cannot see Gemini renders": three render versions filed, every tile flat
teal). Two layout states tell the renderer to draw no photograph -
`layout.noImagery`, set by the type-only "solid ground" variation, and a
`v: 5` plan with no `background` region (`planNoBg`) - and a whole-image
render used to land on `v.image` under either and stay hidden behind the
ground. `stLayoutShowImage()` in the worker reopens the layout on the version
a render makes (the flag lifted, a full-stage background region added with
"keep the current image", `context.imagery` of `none` dropped, the words,
marks and shapes untouched) and the note says why; region renders and the
finished and hybrid paths are unchanged. In-app `hiddenImagery(v)` names the
state for versions filed before the fix - the composition facts under the
stage read `IMAGERY HIDDEN`, a note sits on the stage, and Remedies offers
**Show the imagery (no render)**, a layout version through `showImagery()`.
**The readiness strip says things once.** Fix layout is offered beside the
top issue only (no second copy in the action row); the repair note is the
outcome, a compact count (`repairCounts`: "1 blocking before and after
(1 readability)", only the kinds left), the renderer's verdict, "Nothing was
saved", and the next steps as buttons - Undo fix, **Move it by hand** (the
layout editor) and **Layout variations (N of M pass)** - with no second
sentence of generic advice and no "Still blocking" repeat when the verdict
already names what blocks. Properties' composition facts no longer repeat
the medium and imagery the tag line already carries (size, layers, hidden,
locked instead). Harnesses: the hidden-render and blocked-fix cases in
`studio-s11-worker.mjs` (11) and `studio-s11-browser.mjs` (11, the
photograph read back from the canvas pixels before and after).

**Words shown twice, padded marks, thin overlays (the 6 October carousel
frame).** The shared RULES block gained `duplicate_text` (blocking): two
live text layers whose displayed words are near-equal (punctuation and case
aside, the shorter at least seven tenths of the longer and contained in it,
twelve characters or more), so a planner's "label" carrying the support
sentence with a dash in front is caught, while a headline that quotes a
phrase of the support is not; the worker's judge now carries each text
box's displayed words for it. `stDupText()` hides such a free layer on the
version as `stAppendVersion` writes it (the copy's own layer stays, the
note says "hid <id>: the same words as the support, shown once"), and
`repair()` hides it where it was filed before. `repair()` also enlarges a
mark whose visible ink is under the minimum width (`mark_small`: the file
carries padding, or the box was drawn small) about the ink's corner nearest
the stage edge until the ink reaches the minimum, kept only when the complete
validation finds nothing new blocking on it (the file is never redrawn), and
for words that do not read it first makes an editable panel, band or
gradient already beneath them denser (85%, then 95%) before any word is
recoloured or plated, so one change serves every word on the overlay and
the design's own device is kept. Harnesses: section 7 of
`studio-marks-browser.mjs` (50) and the words-shown-twice case in
`studio-s11-worker.mjs`.

**Everything that runs is visible (S12; build `2026-10-06.studio-p28`, page
`?v=r6`; `CREATIVE-STUDIO.md` s.35).** Until S12 a job's progress was written
once, when it ended, and the Studio ran silently through a long image
generation. Now the attempt reports what it is doing while it runs:
`job.progress(patch, lines)` in `stJobRun` persists `progress.activity`
(`phase`, `label`, `startedAt`, `at`, and counts `completed` / `total` where
the work is countable) with the log lines so far, under the attempt's fence
and throttled to one write per 700 ms unless the phase changes; `log.phase()`
from the stage runner, `stClaude` reports the model call (`phase: 'model'`,
the model named), `stRenderJob` reports `preparing` / `generating` /
`filing`, the copy stage counts its channels (`composing`, then `queueing`
with the renders queued), and `done()` closes the activity (`endedAt`) and
records the finished attempt's duration in KV `studio_dur_<stage>` (the last
40), which `/studio/status` publishes as `durations {stage: {n, median,
p80}}`. **Never a percentage invented from the clock**: a model call shows no
share until it answers. A bug found on the way: `stJobRun` returned the
stage's promise instead of awaiting it, so a fence thrown when a job was
cancelled under a running provider call escaped to the route as a 500
("studio_failed: fenced ..."); it is awaited now and the cancel answers with
the cancelled job. In-app, `docs/studio-progress.js` (`window.STProgress`:
`job`, `run`, `jobsForDisplay`, `typical`; loads before the island, also
runs in Node) is the job model and `WorkspaceActivity` in `docs/studio.js`
its one consumer, replacing the line of job chips above the work: a summary
(beacon live / queued / failed / done, the top job and its phase with the
elapsed time and "typically about N s" from the history, running / queued /
failed counts, the run's finished steps as the only determinate share) and
cards per job (stage in plain words, asset, the phase text or latest log
line, a bar determinate only from counts, elapsed, attempt, a slow hint
after 90 s without an update, the explained error, Retry / Cancel / log).
The island polls `GET /studio/job?id=` every 2.5 s for queued and running
jobs while a step is in flight and ticks a clock while anything runs or
just finished; the header's chip ("N running" / "needs attention") opens the
panel. Each stage head now carries **What happens next** (`STAGES[].next`):
what the main action runs, what is paid, what the person will see.
`docs/studio-progress.css` holds the panel's styles on the Studio tokens
(flat, 8px, no glass or entrance animation; the beacon and the indeterminate
stripe stop under reduced motion). Started from a ChatGPT draft of the
helper and stylesheet (branch `chatgpt/index-html`), which had no consumer,
no worker support and glass chrome; rewritten here. Harnesses:
`studio-progress-worker.mjs` (3: phases read inside the provider call,
channel counts, the fenced cancel), `studio-progress-test.mjs` (22, Node),
`studio-activity-browser.mjs` (3, Chromium: a slow render visible while it
runs, done at 100, a refused render with Retry).

**The guided flow (S13; build `2026-10-06.studio-p30`, page `?v=r7`;
`CREATIVE-STUDIO.md` s.36).** From a reviewed interactive mockup (branch
`mockup/creative-studio-guided`, folder `design/mockups/`, never served): its
flow and its Canva-like workspace were kept, its scores, progress and AI
answers were placeholders and are wired to the worker's real data instead.
The six steps are **Brief, Direction, Copy, Design, Review, Export**
(`STAGES[].sub`; the old `produce` / `refine` names still route, to Copy and
Design). **Copy** (`CopyStage`, view `copywrite`; tabs By channel / All copy /
Sequence): the set by channel on the left, one piece's headline, supporting
line, CTA, caption and alt text with counts and help in the middle (an edit is
a text version, saved on leaving the field), its checks, and **Mark this copy
ready for design** - the agency's copy approval of exactly that version, with
the short reason `copy ready` (under the length that proposes a brand item);
an edit to the words drops it, as every approval does. Beside it the copy
partner: Shorter headline / Plainer words / Three headline options and a free
ask, each one `revise` call, answered as options with "Use this headline" (a
text version; the view stays in Copy) and the brief's objective, audience,
message and action. **Imagery timing** (`brief.imageryTiming`, `stBriefNorm`:
`with_copy` by default or `after_copy`; chosen at intake and on the brief's
action bar): with `after_copy` the copy stage writes and lays out but queues no
render (`render:true` forces), and the log says so. `POST /studio/imagery
{asset, size, attempt?}` (full; `stImageryQueue`) queues the imagery the current
version plans - every planned region (`stPlanRenders`, forced), the finished
painting with the mark files, or a house background (`stArtPrompt`) -
idempotent per version, refused for copy only (`copy_only`), with imagery on
file (`has_imagery` unless `again`), with a render in flight
(`render_in_flight`), with no imagery by choice, without `GEMINI_KEY`; the
thread records it. **Design** (views asset / Board / Recipes and usage / Jobs):
the canvas with the **dock** (`DesignDock`: Design -> layout variations, Text ->
the Copy tab, Images -> art direction or the finished panel, Brand -> the Brand
tab, Layers -> the layout editor, Partner -> the Art Director; disabled with the
reason where a tool does not apply) and the creation mode stated (Editable /
AI finished; a finished creative offers the free editable copy, an editable one
cannot become finished), the page strip of the family directly under the
canvas, and on the Board **Generate imagery (N)** for the compositions that wait
(`needsImagery`), the cost stated in a confirm first. **Review** is a preflight
per piece read from the record (`preflight()`): Copy (the copy checks), Design
(technical validation, its blocking findings, warnings named), Brand (mark
findings, a missing mark), Accessibility (contrast and type findings, alt text),
with the Art Director's last reading as advice, then the approvals.
`flowOf` counts copy-ready, visual assets and those awaiting imagery; Design is
`skipped` for a copy-only set. Also adopted from the parallel ChatGPT branch
(`chatgpt/local-work`) after review, each with a test: a render keeps an edit
made while the image was generated (the image lands on the version current
when it returns, a layout the render changes is built from that version, region
renders merge there; the stale guard is unchanged), a worker with no `MIND_DOCS`
refuses a render before calling, the judge treats a type-only ground as
expecting no photograph and keeps a browser's `imageryMissing`, a 15 s image
decode timeout, variations show a photograph on file over a type-only ground,
ordered reloads, a composition never ready with the previous version's images,
and an export that stops with the asset named when an image does not load, the
preflight blocks or a bitmap does not download. Its milestone percentages were
not taken. Styles: `docs/studio-flow.css`. Harnesses: `studio-s13-worker.mjs`
(7), `studio-guided-browser.mjs` (6, Chromium); the studio, journey, modes, S9
and S10 browser harnesses follow the new steps.

**The product skin (S14; page `?v=r8`; `CREATIVE-STUDIO.md` s.37).** The
Studio now wears the reviewed mockup's visual language, at the owner's
request, scoped to `#studio-root` so the rest of the app keeps the Phase 5
shell: `docs/studio-skin.css` remaps the Studio's `--st-*` tokens and the app
tokens its older rules read (`--x-*`, `--t0..3`, `--sur*`, `--line*`) onto one
palette (ground #101318, panel #191d24, raised #232831, line #303741, ink
#edf0f5, accent #5dd4e5 on #062e39), sets Manrope for display and DM Sans for
text (both added to the page's Google Fonts link), and frames the Studio as one
16px-radius workspace. Markup changes in `docs/studio.js`: a brand mark and a
two-line project title in the header; the navigator's numbered steps (01-06,
a drawn check when done, a live dot while running) with each step's sub-label
and live note; each stage head an eyebrow ("03 Copy") over an editorial
headline (`STAGES[].headline`: "Get the words right first." and so on) with the
purpose and What happens next under it; an inline line-icon set (`ICON`,
`Icon`; no icon CDN) used by the dock, the copy list and the steps; the dock a
vertical tool column beside the canvas (sticky; the creation mode under it);
direction cards with an art tile (the headline set on a ground chosen by the
medium; a text preview, never imagery); review rows with the composition's
thumbnail. Motion explains state: stage content rises in, the step underline
grows, notices drop in, a sweep under the busy bar, a ring on running steps, a
drawn tick on "ready for design", shimmer while a project opens, lift on cards;
all of it off under `prefers-reduced-motion`. Harness changes: journey 8's
focus check reads the headline; `tests/studio-shots.mjs` captures Copy and the
Board too.

**The Creative Studio tab, Back, and the brief engine (S15; build
`2026-10-06.studio-p31`, page `?v=r9`; `CREATIVE-STUDIO.md` s.38).** The
Studio has its own tab in a **Create** group of the navigation
(`.rbtn-studio`). Every view change is a browser history entry: `go(v)`
pushes `{ax:1, v}` with `#v=<view>`, a `popstate` handler calls `go(v, true)`
and hands the Studio its part (`ax:studio-history`), and inside the Studio
opening a project or moving between stages pushes `{studio:{pid, view}}`, so
Back returns to the previous view, from a project to the library, and never
off to the page before the app. Coming back to the tab with no project open
re-reads the library (`ax:studio-shown`). **The brief engine:** stage
`analyse {source, kind brief|daily|article|release|upload|other,
instruction}` (`stAnalyseStage`, the creative model, one call) reads material
pasted, uploaded or fetched (**Use today's daily brief** reads `GET
/brief/daily`) paragraph by paragraph against THIS client through
`stCompileContext`: its campaigns, approved facts (pending ones never),
banned terms with their negation rule, voice and corrections, and the Mind
(`mindRetrieve(ns, creative)`). It answers which paragraphs concern the client
(kept) and which do not (set aside, with the reason; one the model did not
place is listed as not placed), the campaign it matches (only one the kit
has, with a confidence), each claim against the facts (matches / conflicts /
new and unverified; a fact id never given is not trusted), the knowledge it
used, a proposed brief (written into empty fields only, `<field>Source:
'ai'`), three copy angles (a banned term flagged by `contentBannedCheck`,
negation allowed), two to four **visual narratives** that differ in medium,
each with its route - `editable` (generated imagery, words and the exact mark
as live layers) or `finished` (Gemini paints the whole piece) - and the next
step (copy / directions / brief). The record is `brief.analysis`; the
narratives become directions carrying `route` and `fromAnalysis` (status moves
to directions); the source keeps the kept paragraphs as its **focus**
(`studio_sources.extract.focus`) with a rule-pass ledger from them, and
`stLedger` reads only the focus, so the copy stage never sees what was set
aside; `stBriefText` carries the analysis (`stAnalysisText`: summary,
campaign, the clean angles, claims not to use or to attribute, risks) into
every later stage. Choosing a narrative sets `creationMode` to its route
before production. In-app: **A brief or article to analyse** at intake and on
the empty library, the **Analyse** box on the Brief (paste, upload .txt / .md
/ .html, today's brief, a note), and the **Brief analysis** panel (summary,
counts, Next with its button, campaign with Use, proposed brief, angles,
narratives with Produce as an editable layout / as a finished creative,
claims, knowledge, risks and gaps, and the kept / set-aside table); the
Direction cards show each route. Harnesses: `tests/studio-s15-worker.mjs`
(5), `tests/studio-s15-browser.mjs` (4).

**The Brief Intelligence and Creative Response Engine (S16; build
`2026-10-06.studio-p32`, page `?v=r10`; `CREATIVE-STUDIO.md` s.39).** A brief
rarely arrives as a brief, so the engine never goes from material to copy: it
reads, then the team chooses, then production follows, and every output is
traceable back. **Material in** (the Analyse box's four routes): paste (a
brief, today's daily brief, an article, a statement, a social post, a
situation), a link (`POST /studio/source/url {project, url}` - `axUrlProblem`,
then `fullText` light; 422 `unreadable` with the attempts when a page cannot be
read), a file or screenshot (`POST /studio/source {fileB64, mime}` - PNG / JPEG
/ WebP / GIF / PDF up to 8 MB, kept as it came in R2 `studio/<p>/sources/`,
column `studio_sources.file`; the analyse stage first has the extraction model
read it into paragraphs - `stTranscribeSource`, the image attached or the PDF
as a `document` block, which `stClaude` now takes as `docs` - and then analyses
with the image in view), or **From Axiom** (`GET /studio/intake/feed?ns=`, read:
the client's Sentinel alerts, its live narratives, today's news rows on its
issues, the daily brief; `POST /studio/source/item {project, type news|alert|
narrative|brief, id}`). A URL pasted at intake goes the link route. **The
reading** (`stAnalyseStage`, the creative model at high effort, one call): input
type (`ST_INPUT_TYPES`); understanding - every brief field (client, campaign,
situation, objective, topic, issue, audience, platforms, deliverable, key
message, CTA, tone, timing, urgency, mandatory, restrictions, compliance,
sources, evidence, stakeholders), each `stated` / `inferred` / `knowledge`; the
situation (what happened, why it matters to THIS client, opportunity kinds
`ST_OPPORTUNITY`, respond yes / no / monitor - not responding is a legitimate
recommendation); paragraphs kept or set aside with a class (`ST_PARA_CLASSES`);
topics and issues judged high / potential / not against the client's issue
lexicon (`CLIENT_ISSUES` ids only); a comparison with what Axiom knows - new,
known, supports, contradicts, campaign affected, narrative emerging / existing,
already said, public discussion, gaps, missing context, conflicts, brief
improvements - and a Creative Intelligence Summary; three to five ranked
objectives (`ST_OBJ_KINDS`) each with key messages (primary, supporting,
evidence, proof, takeaway, emotion, reaction, CTA; ids `O1`, `M1.1`); response
strategies (`ST_STRATEGIES`: direct, indirect, evidence, values, rapid,
education, campaign, none) with exactly one recommended; three or four creative
directions, each an approach (`ST_APPROACHES`, seventeen), core narrative,
relevance, audience, objective / message / strategy ids, desired response,
hook, visual idea, platforms, risks, evidence, three headlines, two captions, a
visual format (`ST_VISUAL_FORMATS`), a medium, a full visual narrative
(`ST_VISUAL_FIELDS`: scene, art direction, composition, subject, environment,
camera, lighting, typography, hierarchy, colour, brand, data visualisation,
emotion, motion, dimensions, text and CTA placement) and its route (editable or
finished); a recommendation; the next step (copy / directions / brief /
`decide` when it recommends not responding). **Knowledge is retrieved by
relevance** (`stIntelKnowledge`), each item with an id the model may cite: K
Mind passages (creative shelf), N live narratives on the client's issues, A
Sentinel alerts (14 days), D recorded decisions (approvals and rejections with
reasons, engine outcomes), H the team's earlier choices in this engine, S
sentiment toward the client's own entities, F approved facts. Every cited id,
paragraph, issue, objective, message and strategy is checked against what was
given; the whole record is D1 `studio_intel` (`GET /studio/intel?project=`,
and `intel` on `/studio/get` with the knowledge items as labels), the brief
carries a compact `analysis` (v 2) and `intel {id, selected, decisions,
noResponse}`, the kept paragraphs are the source's focus as in S15, and each
direction is a `studio_directions` row with `approach`, `format`,
`visualNarrative`, `headlines`, `captions`, `route` and a `trace {intel,
source, sources, evidence, objective, message, strategy}`. **Choosing**: `POST
/studio/intel/select {project, objective, message, strategy}` (full) writes the
brief's objective, message and action (and an empty audience) from the choice
and records it; a message under another objective is 400. `POST
/studio/intel/decision {project, kind no_response|respond_anyway|
reject_objective|reject_message|reject_strategy|reject_direction, ref, reason}`
needs a reason. Choices, decisions, direction choices, approvals and rejections
with reasons, kit verdicts and kit edits go to D1 `studio_intel_log` (the
learning loop: the next analysis for the client reads them as H, and the
engine outcomes as D). **Production**: the copy stage reads the chosen
objective, message and strategy (`stAnalysisText`) and the whole direction
(`stDirectionText`: approach, format, hook, audience, response, headlines,
risks, visual narrative, route), and every version it writes carries
`context.trace`; `variant:true` puts a direction's assets in the family
`Narrative: <title>` and `creationMode` lets a variant keep its own route, so
several narratives are produced side by side and compared on the Board. **The
message kit**: stage `kit {direction, kinds}` (`stKitStage`, `ST_TEXT_KINDS`:
talking points, media response, statement, video script, voiceover, email,
landing page, Google ads, carousel, quote cards, LinkedIn, Meta, X, TikTok,
long and short captions, hooks, on-screen text) writes D1 `studio_texts`, each
piece traced (evidence ids checked) and checked (figures not in the facts, brief
or kept source `unsupported`; banned terms); `GET /studio/texts?project=`,
`POST /studio/text/update {id, body, revision}` (re-checked, 409 on a stale
revision), `POST /studio/text/verdict {id, verdict approve|reject, reason}`
(an engine outcome, surface `studio_kit`). **In-app**: the Analyse box (Paste /
Link / File or screenshot / From Axiom); **Axiom Understanding** inside the
Brief analysis panel - the chips (input type, urgency, respond), What happened /
Why it matters / Should they respond (Record: no response, Respond after all),
the Creative Intelligence Summary, Understanding with each field's basis,
Topics in three columns, Compared with what Axiom knows (with the knowledge
retrieved and what was cited), Objectives ranked / Key messages / Response
strategy as three columns of choices with **Use these choices in the brief**
and **Accept Axiom's recommendation**, the recommendation, Creative directions
(chips, hook, headlines, the visual narrative on demand, compare, produce,
set aside), a comparison table and **Produce N as variants**, the message-kit
picker, and Information ignored; the Copy step's **Message kit** tab (edit,
copy, approve and reject with a reason) and a **Traceable to** line on every
produced piece. Harnesses: `tests/studio-s16-worker.mjs` (8),
`tests/studio-s16-browser.mjs` (4).

**One creative operating system: the guided workflow and the canvas editor (S17;
build `2026-10-07.studio-p33`, page `?v=r11`; `CREATIVE-STUDIO.md` s.40).** A
project made in the **wizard** carries `brief.workflow = 2` and walks seven
steps the server holds: **Brief, Objectives, Strategy, Directions, Copy, Design,
Review** (Export is a tab of Review; Alt+1..7 move between them). `stWorkflow(p)`
works out every step's state from the record - not_started, in_progress,
processing, needs_review, complete, skipped, locked (with `need`, the sentence
that says what opens it) or error - and travels on `/studio/get` and `GET
/studio/workflow?project=`; `stWfGate` refuses a job or a choice that would skip
ahead with 409 `workflow_locked` naming the need (objectives, strategy, direct /
choose, copy / sequence / kit, a variant direction that is not current), so the
gate holds on both sides. Projects made before the guided workflow (no
`workflow: 2`) keep their free order. The steps: Brief is the material read and
the understanding **reviewed by a person** (a campaign change after the review
sends it back: analyse again or keep the reading); Objectives and Strategy are
confirmed through `POST /studio/workflow/confirm {project, step brief|objectives|
strategy|keep, objective, message, topics, strategy, campaign, acknowledge}`
(no direction is proposed before the strategy is confirmed; not responding is a
decision with a reason); Directions are built on that confirmed **basis** and
carry it (`basis {intel, objective, message, strategy}`), and one is chosen
(`POST /studio/direction/choose`); Copy writes the words and the visual
narrative per channel **with no render**, each piece carrying the basis forward,
and each piece is marked ready for design; Design opens once a piece is ready (or
once anything was produced: a later word change sends that piece back to Copy for
review but never locks the canvas away), and the **production mode** - `POST
/studio/production {project, mode editable|finished, assets?, size?}`
(`stProduction`) - is chosen there per piece whose copy is ready (`copy_not_ready`
names the rest; finished needs the mark files, `mark_missing` before any spend);
Review opens on a validated piece (a finished creative: its words and mark read
back). **Changing an earlier choice asks first:** a confirm that would leave
directions or pieces on an earlier basis is refused once with 409
`affects_downstream` and the `impact` (directions, chosen, pieces, approvals);
the island asks **Update directions / Keep existing directions / Cancel** -
`keep` adds the old basis to `brief.intel.kept`, `update` leaves the work in
place marked as built on an earlier choice; step `keep` keeps named pieces or
directions one by one (`brief.intel.keptItems`). Nothing is deleted or
regenerated by itself, and **the page never moves on its own**: a finished job
leaves the page where it is and offers a ready card or notice with a button.
Directions are worked on, not only chosen: fresh, alternatives, refine and merge
(stage `direct` with the parts named), `POST /studio/direction/update` (save for
later, set aside with a reason, edits) and `/studio/direction/duplicate`. The
wizard reads `GET /studio/clients` (what the Studio holds per client: campaigns,
marks, knowledge, recent work) and creates a campaign in the kit deliberately
through `POST /studio/campaign/create` (full key, once). The analysis reads
several sources as one (paragraphs numbered across them; each keeps its own
focus). In-app (`docs/studio-guided.js`, `window.STFlow`, styles
`studio-guided.css`): the **Wizard** (project type from `ST_WF_TYPES`, client
cards with what the Studio holds, campaign context - existing, standalone or
new - and the material; four questions in order, Back keeps the answers, Escape
leaves; "Create and analyse" disabled with the reason when Claude is not
configured), the **Brief workspace** (the material composer: text, links, files
and screenshots, notes, Axiom items, several at once; the **processing card**
names the step it is on from the job's live activity and counts what is
countable, never a percentage from the clock, and on a failure offers Retry /
Change input / Continue manually and says nothing earlier was touched),
**UnderstandingReview**, **ObjectivesStep** (ranked, with messages and topics),
**StrategyStep** (Axiom's recommendation, the campaign decision, the decision not
to respond), the **Directions board** (`DirCard`: free previews drawn by the
renderer, compare, merge, combine, alternatives, refine, save for later, set
aside, duplicate, keep earlier ones), **CopyStart** (direction, channels, content
type: one call, no image), **StaleCopy** (copy on an earlier choice said once:
Rewrite or Keep), **ProductionModes** (Editable or Full AI, the cost stated),
**LockedStage**, **ImpactDialog**, and in the early steps the **ContextPanel** in
place of the assets rail (with Brand, Client context and Jobs). The header's mode
chip follows `brief.production.mode` on a guided project ("mode: chosen in
Design" before then).

**The canvas editor (S17).** `LayoutEditor` in `docs/studio.js` with the parts in
`docs/studio-editor.js` (`window.STEditor`, styles `studio-editor.css`): a
selected layer has eight handles (an edge resizes from that edge in the layer's
own frame; Shift keeps proportions, Alt resizes from the centre; a mark always
keeps its proportions) and a rotation handle (Shift: 15 degree steps; settles on
the square angles within 3); a marquee from the empty stage selects what it
touches (Shift adds); a drag snaps the measured ink's edges and centre to the
stage edges and centre, the format's safe area, a 10% grid when on, and the other
layers' edges and centres within 0.8% (`snapMove`; Alt passes) and draws the
guide while the gesture lasts; gestures are throttled to the display's frames and
each is one undo step (Ctrl+Z, Shift+Ctrl+Z or Ctrl+Y). **Words typed on the
canvas** (double-click or Enter; Ctrl+Enter or leaving the field keeps them,
Escape puts them back): a copy role
writes the approved copy field, saved with the layout as one version ("layout and
words (headline) edited on the canvas"); a locked field or a split part is not
opened; a text layer names its words to a screen reader (`aria-description`). A
**floating toolbar** over the selection (font, size, bold, italic, alignment,
colour, edit the words; a shape's fill and opacity; an image's flip, fit and
replace; duplicate, lock, order, delete, more); the **font picker** (brand faces,
recommended, recent, a 40-family Google Fonts catalogue in the renderer, search,
preview on hover; a brand-kit font name outside the catalogue is never sent to
Google, a face chosen here is, and one that does not load is reported); **effects** (drop shadow,
outline, glow, blend modes, blur, opacity) and **image treatment** (brightness,
contrast, saturation, warmth, tint, sharpness, flip, circle mask, radius, replace)
drawn by the renderer in the layer's own box, never on a mark; **Add** a heading,
text, a label, shapes (rectangle, pill, circle, line, triangle), an icon from the
catalogue, or an image (`POST /studio/image/upload`, checked by its bytes, stored
in the project's uploads). Ctrl+D duplicates, Delete removes (a copy-role layer is
hidden, never its approved words lost; a mark is neither duplicated nor deleted),
Ctrl+C / Ctrl+V copy and paste through localStorage (an image from another project
is not carried), Ctrl+G groups, Ctrl+] / [ reorder (with Shift: to the front or back, read by
the key's code since Shift turns the bracket into a brace); the keyboard stays on
the stage when the focused layer leaves it, and a key pressed with nothing focused
still reaches the canvas. **?** (or the Shortcuts button) opens the shortcuts sheet
(`STEditor.ShortcutsSheet` over `STEditor.SHORTCUTS`, Cmd or Ctrl named for the
machine; a key pressed in the sheet never reaches the canvas). Alt+1..7 is read by
the key's code too, since Option with a digit types a symbol on a Mac. **Drafts**: an unsaved layout autosaves for this person only
(`GET/POST /studio/draft`, `/studio/draft/discard`; D1 `studio_drafts`, one per
person per asset, naming the version it was made on, never a version) and is
offered back after a reload ("Restore my changes"). **Zoom**: Shift+1 fits,
Shift+0 actual size, Shift+2 200%, the zoom control follows. **Style variations**
(`STRender.styles`): ten named treatments of the same words, marks and imagery -
Minimal, Bold, Editorial, Data-led, Social-first, Corporate, Premium,
High-impact, Clean, Campaign-style - each measured (and repaired) at the output
size; **Use this style** is a layout version "style variation: <name> (no
render)". **Resize to other formats** (`POST /studio/resize {asset, presets[],
formats[]}`, `stResize`; presets Meta square, Meta portrait, Story or reel,
LinkedIn link, LinkedIn square, X landscape, Display, YouTube thumbnail): one
new asset per format in the same family from the composition as it stands -
words, styling, placed images and the photograph kept - no model call, no
render; a painted bitmap is refused (`not_reflowable`). The **Creative quality
summary** (Quality tab) rates Readability, Layout, Imagery, Brand,
Accessibility and Platform fit (plus Other findings) Good / Fair / Poor from the
renderer's measurement and the copy checks, never a model; **Fix automatically**
is the bounded repair and is offered only for a layout matter, and what no layout
can fix is named with its remedy. The **Art Director** hears the selection: the
composer names the selected layers and the revise job carries `layers`. Imagery
edits by description gained **remove** (the marked area is enough) and
**relight** (the words of the change). Harnesses: `tests/studio-s17-worker.mjs`
(13), `tests/studio-s17-editor-worker.mjs` (8), `tests/studio-s17-render-browser.mjs`
(28), `tests/studio-s17-browser.mjs` (8), `tests/studio-s17-editor-browser.mjs`
(12); the shared guided steps for the other suites are in `tests/studio-flow.mjs`.

**The focused studio and the Creative Director (S18; build
`2026-10-07.studio-p34`, page `?v=r12`; `CREATIVE-STUDIO.md` s.41).** Opening the
Studio sets `body.in-studio`: AXIOM's masthead, navigation, scope bar and mobile
tab bar step aside and the Studio takes the whole window as one flex column with
its own scroll regions (header, step navigator, notice, then the body grid whose
columns each scroll). **`docs/studio-shell.css` is the one authority for the
frame** (header, navigator, stage heads, body grid, Design workspace, inspector,
Creative Director, drawers); the old frame rules in `index.html`,
`studio-skin.css`, `studio-guided.css` and `studio-flow.css` were removed, not
overridden - add frame rules there and nowhere else. **The header** is one line:
Back to AXIOM (`go('command')`, asks first over unsaved layout changes), the
project with client, campaign, content type and mode, one save state (`Version
saved`, `Saving...`, `Draft saved` - a layout draft kept for this person only -
`Unsaved changes`, `Not saved` with retry), Jobs, the models line and Help (the
seven steps, what costs a call, the keys). **The theme contract:**
`studioTheme(kit, campaign)` sets `--st-client-accent` and `--st-client-ink` on
the root - the campaign's `accent` (a new optional kit campaign field, `#rrggbb`,
kept by `kitStructured`), else the palette primary, else the neutral `#5dd4e5`,
lightened until it reads at 4.5:1 on the panel, with a black or white ink at
4.5:1 on it; `data-theme` names the source. Only the interface reads them; the
renderer never sees a CSS variable. **Stage heads** answer the same questions in
the same places: the step's purpose, `Needs` and `Main action` (`STAGES[].need`,
`.act`), what blocks it, the main action on the right, the longer "What happens
next" behind the help toggle; Design's head is one compact row. Review is
**Review & Delivery**: its Delivery tab (formerly Export) states the package
before anything is drawn - what is in it (each version's file and pixels, the copy
sheet, the manifest) and what is left out with the reason (copy or design not
approved, validation failing or missing, painted words not read back).
**Design** is dock | library | canvas | inspector: the dock's five tools (Design:
layout variations, styles, other formats; Text: the words and their checks;
Images: art direction, area edits, preservation; Brand: the identity, the Brand
workspace and Client context; Layers) open their panel beside the canvas
(`tool`, remembered per browser) and never scroll the page; the stage takes the
height left and the artboard fits it (`container-type: size`, Fit by default,
zoom - / select / +); **the canvas is the editor** for an editable composition
(no Edit layout mode; read-only keys, locked layouts, bitmaps and flattened tiles
show the composition as it stands), its tools above and its save line below the
stage (portals `toolsSlot` / `footSlot`): the working layout measured, the draft
state, Save layout as a version, Discard changes; layer outlines and names show
on hover and selection only, never in Preview; the safe-area and subject guides are off until the Guides button
(remembered per browser, localStorage `ax_studio_guides`), while an outline asked for through "show on the tile" always
shows. The measured / save line and the composition tag share the page strip's row (`.st-canvas-sub`). Under the canvas: the page strip
(every visual piece, `.st-pagechip`, the same `.st-assetpick` class as the rail's
asset buttons), the compact readiness strip, the remedies, and a finished
creative's Regenerate / Switch to Editable panel. **The inspector** has two modes,
Properties (the editor's panels; for a mark, its variant, placement provenance,
per-pixel readability and the band found in the pixels - disabled while the
canvas has unsaved changes) and **Creative Director**, and two controls, Checks
(the quality summary, readiness and the human approval of this version) and
History (versions and what the Studio used). The Creative Director
(`CreativeDirector`) states its scope (client, campaign, asset and version,
selected layers) and has three parts: **Review** (`CDReview`, the one current
review - the exact version judged or `outdated`, composed tile or imagery only,
round, top issue first, scores with reasons, words read back, the correction
editable and applied once; ship is never approval), **Ideas** (suggestions asked
for per version, each with what changes and stays, its basis and whether it needs
a render; use as instruction, or apply as it stands after a confirm; new
directions through art direction and free layout variations), and
**Conversation** (the selected asset's dialogue plus project-level messages,
Whole project on request; the Studio's system and job events in a separate
collapsed log; inspections summarised with a link to the current review). The
composer is anchored at the foot: **an instruction stays until the worker accepts
it** (`directTeam` answers `{accepted}` when the job exists, `{error}` or
`{busy}` otherwise; a refusal shows "Not sent" with Retry and Edit), and Enter and
Send go through one check (empty, in flight, IME composition by
`nativeEvent.isComposing` and composition events, never twice); the copy
partner's Ask keeps its words the same way. The conversation follows new
messages only while the reader is at its foot. Below 1180 px the inspector is a
drawer (`.st-insp-toggle`, Escape closes) and the library an overlay; at phone
width the dock runs across the top. Test helpers: `place(page, name)` and
`tool(page, name)` in `tests/studio-fixture.mjs` open the S18 home of each S17
place (Copy -> Text tool, Quality -> Checks, Versions -> History, Art Director ->
the Conversation, whole project). Harnesses: `tests/studio-s18-browser.mjs`
(the five reported defects and the investigations: switching asset mid-request,
outdated review, scroll position, double apply, save states, read-only, three
more window sizes), `tests/studio-s18-shots.mjs` (matched screenshots of every
step at four sizes into the ignored `tests/shots/s18/`), seeded by
`tests/studio-s18-seed.mjs`.

**Data safety, the canvas workspace and an exact Creative Director (S19; build
`2026-10-07.studio-p35`, page `?v=r13`; `CREATIVE-STUDIO.md` s.42).** Three
data-loss defects of S18, each reproduced first (`tests/studio-s19-browser.mjs`
A-C failed on 225aa54): a version save deleted the recovery draft before the
save succeeded; a conflict while saving a canvas edit kept the layout and
dropped the words typed on the canvas; switching asset inside the draft
debounce (or mid-typing) lost the edit. Now: **one edit is layout plus words**
(`docs/studio-merge.js`, `window.STMerge`: a three-way merge by layer id and
copy field against the version the edit was made on; independent changes
combine, the same field or layer changed by both is a conflict a person
decides in `ConflictDialog` - Keep mine / Keep theirs / item by item / Cancel,
never a silent choice); `saveEdit()` posts with an **op id** (`POST
/studio/version {op}` answers a repeat with the version it wrote,
`duplicate:true`, so a save that committed but timed out is never written
twice), checks the saved version contains the edit (`STMerge.contains`) and
only then discards the draft through the **guarded discard** (`POST
/studio/draft/discard {savedVersion}` deletes only a draft on that base written
no later than the version; a newer draft survives a late acknowledgement).
The **working copy lives outside the editor** (`WORK`, `window.STWork`: per
key fingerprint - never the key - and asset, in memory and localStorage
`ax_studio_work_<fp>`, written every 250 ms and on `pagehide`, kept 14 days):
leaving an asset, a stage or the page and coming back restores the unsaved
edit, words being typed included (`TextEditor onChange`), with no question.
Save states: Unsaved / Saving recovery draft / Draft saved / Saving version /
Version saved / Save failed (the draft and the edit kept, Save again).
**The canvas workspace**: one contextual tool row (Undo, Redo, Add always;
Align and order only with a selection; Distribute with three; Group with two;
guides, grid and how a resize treats type in a View menu); reframing the
photograph is a **crop mode** with Apply framing / Cancel in the tool row
(Enter / Escape; Cancel restores zoom and pan from before), never a bar over
the artwork, and the framing panel belongs to the photograph (no selection, or
an image region); secondary controls fold (`Sec`, remembered per browser:
typeface, effects, image adjustments); panels the person sizes
(`usePanelWidth`: drag the edge or arrow keys on it, Shift for 40 px,
double-click resets, localStorage `ax_studio_w_<key>`) - the inspector
(300-640) and the tool panel (220-560) - and the inspector **folds to a rail**
of four icons (`.st-inspector.min`, any tab asked for opens it again); the
layers list has search, colour swatches and rename (double-click or F2;
`layer.name`); the activity in Design is one line over the canvas
(`WorkspaceActivity compact`) and Copy no longer shows the assets rail beside
its own list of pieces. **The Creative Director in every stage** works on the
asset on screen (Copy: the piece being written; elsewhere an asset picker,
`.st-cd-asset`), offers only targets that exist, each named (`<title> vN`,
`The <family> family (n)`, `The whole set (n)`), and a direction with no asset
named waits - it is never widened (`directTeam` takes `o.asset` from the
sender; the worker refuses `asset_required` too). Review findings and the
correction carry `element` / `layers` only when that layer exists on the
judged version (`stInspectStage` drops invented ones); the correction states
Changes / Keeps / Needs / Lands as, "select it" selects the layer on the
canvas (`st:select-layers`, which also follows "show on the tile" without
leaving the panel), and after it is applied **Undo** restores the reviewed
version as a new version. Stage heads add **Produces** and **Your decision**.
**Imagery is one stated state** (`imageryState`: queued, generating, failed -
the last usable imagery kept and named -, on file and loading, on file but
**did not load** with *load again*, hidden, none by choice, drawn), beside the
composition's facts; a render that lands while the canvas has unsaved changes
merges with them (test J); Checks say they judge the saved version while the
canvas holds unsaved changes. Harnesses: `tests/studio-s19-browser.mjs` (16),
`tests/studio-s19-worker.mjs` (8), `tests/studio-merge-test.mjs` (10),
`tests/studio-s19-perf-browser.mjs` (a 50-layer composition: draw, measure,
validate, drag frame intervals, long tasks, pointer-to-frame latency, keyboard
input-to-paint; figures to `tests/shots/s19/perf-<label>.json`) and
`tests/studio-s19-shots.mjs` (matched captures at 1440 x 900, 1920 x 1080,
1024 x 768 and 390 x 844 into the ignored `tests/shots/s19/`).

**An agency workspace (S20; build `2026-10-07.studio-p36`, page `?v=r14`;
`CREATIVE-STUDIO.md` s.43).** Four defects, each reproduced by a failing test
first: (A) a suggestion is sent with its own scope - asset, version, layers -
never the composer's target, the server's current version is read before
sending, and the worker refuses a revise job whose version moved
(`stale_version`); (B) a save is bound to an immutable snapshot (`pending` in
the working store) and newer edits are rebased onto the saved version; drafts
carry a sequence (`seq`, a late older write never lands over a newer one) and
after a save `POST /studio/draft/discard {upto}` removes only drafts written
before the snapshot; a save cut off by a reload keeps its snapshot; (C) layer
order is merged pairwise, an incompatible order is a conflict of kind `order`;
(D) one lock contract, `ST_LOCK_FREE` (name, renamed, locked): every other
property of a locked layer is protected on saves, the editor, AI layer edits,
repair and resize (`stKeepLocked`), and an unlock is recorded in the note.
**Five phases** over the worker's seven steps (`PHASES`, `phaseFlow`,
`phaseTarget` in `docs/studio.js`): Brief (Understanding, Objectives, Strategy
as steps in its head), Explore, Copy, Design, Review & Deliver; the navigator
sits in the header; Alt+1..5; each head says what it is working on and what
needs attention, with one main action, the long account behind help. Design
has no head row: its views and main action ride in the canvas bar
(Checkerboard, Compare, previous / next under More) and the readiness line is
one line, so a fitted 4:5 artboard is 618px tall at 1440 x 900 with the
inspector open (W1 in `tests/studio-s20-browser.mjs` asserts >= 560). The
Creative Director is Review / Explore / Conversation; its scope line always
names the selection; each suggestion states Changes, Keeps, Scope, Generation,
Why and Basis, with Edit instruction (composer, nothing sent) and Apply (its
own scope; Undo once it lands). Directions carry `sketch` (`stCompDescriptor`:
medium, imagery, where the words sit, type scale, palette) and the set a
composition diversity (`stCompositionDiversity`, a reading of descriptions,
not pixels) beside the argument diversity; card previews are laid out from
the sketch, and Explore shows them side by side first. Refine and Explore take
an optional Keep. `stCampaignUrl` resolves the campaign's address explicitly
and `stChecks` flags another campaign's address (`url_mismatch`) or one with
none resolved (`url_unresolved`). Type size in px at the output size, tracking
in thousandths of an em; Fix layout offers Compare before and after.
Higgsfield was not built: its hosts are refused by this environment's egress
and no credential exists. Harnesses: `tests/studio-s20-worker.mjs` (21),
`tests/studio-s20-browser.mjs` (10), `tests/studio-merge-test.mjs` (15),
`tests/studio-s20-perf-browser.mjs` (canvas, network and provider time),
`tests/studio-s20-shots.mjs` and `tests/studio-s20-sheet.mjs` (matched before /
after captures into the ignored `tests/shots/s20/`); the flow helper
(`tests/studio-flow.mjs`) maps the S17 step names onto the phases.

**What the first live run found (S21; build `2026-10-07.studio-p37`, page `?v=r15`;
`CREATIVE-STUDIO.md` s.44).** `tools/studio-demo.py --cases hoof,mca --approve-calls
12` on the live worker (real Claude, no images, 10 calls) produced seven tiles and
none passed the technical validation. Four causes, each reproduced by a failing test
before the fix: (A) the HOOF refinement drew a bar through the myth and it was judged
`occluded` - the plan had no way to say an overlap was intended and `stPlanNormalise`
and adaptation (`ST_TEXT_KEYS` / `ST_SHAPE_KEYS`) dropped `overlaps`. Now the plan's
elements carry `id` and `overlaps`; the normaliser records a pair on both layers when
the words still read through the device (under 45% of their height, translucent at 60%
or less, or a third of their box at most), drops an opaque block with the reason, and
recognises an undeclared thin device across words as a strike or underline
(`layout.intended`); the text emphasis `strike` is drawn by the renderer through the
letters and offered in the editor. (B) marks on grounds they do not read on: the
worker now reads each mark file's ink from its PNG (`stPngInk`: 8-bit, any colour
type, transparent or opaque; `brMarkInks` caches it in KV `mark_ink_<version>` and
attaches `kit.logoInk`, `logoVariants[].ink`, `wordmarks[].ink`, never stored in the
kit), the client logo takes approved variants like a wordmark (`POST /brand/kit
{logoB64, logoVariant, logoTone, logoDefault}` -> R2 `brand/<ns>/logo/<variant>/<v>`,
`removeLogoVariant`, served by `/brand/logo?ns=&variant=&v=`; `tools/brand-logo.py
<file> --ns mca --variant white --tone light`), `stGroundAt` computes the ground the
plan paints under a mark (stage colour or gradient, then shapes; null over imagery),
`stMarkLayers` picks the file that reads there (3:1), and where nothing holds the mark
the normaliser moves it to the nearest free corner it reads in, or says plainly it
will not read and which variant to upload; the planner gets `stMarkInkText` (each
mark's ink and the grounds it reads on) in the identity block; the Brand workspace
lists logo variants and flags `logo_tones`. (C) text off the stage: a plan's text is
brought inside 0-100, and `repair()` closes a column's gaps evenly
(`fitColumns`, down to 0.4%) before spacing could push a block past the safe foot -
the MCA list tile now repairs to a pass. (D) adaptation to 16:9 shrank type under
the blocking line: `stPlanForFormat` floors type at 3.2% (headline) / 2.4%, and
`repair()` raises `unreadable_type` to that minimum when the validation allows.
`tools/studio-compose.mjs --repair` now takes the first passing layout variation
(`STRender.variants`, no model call, no render; note "layout variation: <name>")
when Fix layout cannot clear a tile (`--no-variations` turns it off), and the demo
stops with the reason before sharing a master that still fails. Opening a
composition no longer freezes the page: the free layout variations and style
variations are computed one arrangement at a time (`STRender.variantsAsync` /
`stylesAsync`, `opts.only`, a cancel token, the page given a turn between each), and
the measurement reads back only the pixels it judges (the mark's own box in
`markReadability`, each word's box in `occlusionOf`, the union of the words and marks
in `contrastOf`; read-back canvases `willReadFrequently`) - in this sandbox one
arrangement fell from about 1.1 s to 0.9 s and one style from 0.7 s to 0.4 s, and the
two S17 editor cases that timed out (also on the S20 commit) pass. Harnesses:
`tests/studio-s21-worker.mjs` (14), `tests/studio-s21-browser.mjs` (12), the
variation cases in `tests/studio-compose-test.mjs` (14).

**Long model calls, streamed (S22; build `2026-10-08.studio-p38`, page `?v=r16`;
`CREATIVE-STUDIO.md` s.45).** The 8 October report: "Understanding your brief" sat on
"Checking campaign relevance, topics, issues, facts and risks ... 1 of 4" with only a
clock moving. The reading is one creative-model call at high effort (up to 16,000
tokens) that went out as one non-streamed request with a 240 s timeout: nothing came
back until the whole answer was written, an answer that took longer was aborted and
retried (and paid for) up to three times, the step request sat silent for minutes, the
lease was set once for five minutes, and "1 of 4" was a count left over from the step
before. Now every `stClaude` call streams (`stream: true`, events parsed by
`stSseRead`; thinking asked for with `display: 'summarized'`, visibility only, billed
the same): each delta moves `progress.activity` on (`thinking` and `written`
characters, `streamAt`, the label "writing the answer: N characters so far"); the
lease is renewed every `STUDIO_LEASE_BEAT_MS` (30 s) to `ST_LEASE_MS` ahead, and a
renewal or progress write that finds the job no longer this attempt's (`job.lease` and
`job.progress` now answer false) aborts the fetch, so a cancel stops the generation; a
stream silent for `STUDIO_STREAM_IDLE_MS` (120 s) is abandoned as `stream_idle` and one
that ends before `message_stop` is `stream_cut` (both retried, never parsed); an
`error` event is `overloaded:` (retried); past `STUDIO_STREAM_MAX_MS` (default the
larger of 10 minutes and 40 ms per max token) it stops as `stream_cap` (not retried); an
answer that is not a stream (an error status, a proxy) is read as JSON as before. The
reading's model phase counts 2 of 4 (`phaseCounts`), as do the directions calls. `POST
/studio/job/step` answers through `stStepRespond`: a step still running after
`STUDIO_HEARTBEAT_MS` (15 s) begins its answer and sends a space every interval until
the JSON (`Cache-Control: no-store, no-transform`, so an edge does not hold the spaces
back); a failure after that is a JSON error body with status 200; an unknown job is
still a plain 404. In the island `runJob` survives a dropped step connection (no
status, a cut answer, a gateway page without a code): it reads the job, waits while a
runner holds it (up to 400 rounds) and carries on; the processing card and the
activity panel show "N characters of the answer written" or "thinking, N characters of
reasoning so far", how long since the model last sent anything, and "Trying again
(attempt 2 of 3): ..." on a retry; `explain()` names `stream_idle`, `stream_cut` and
`stream_cap`. The tools (`studio-demo.py`, `studio-showcase.py`, `studio-golden.py`)
stop on a step answer that carries no `job`. Harnesses: `tests/studio-s22-worker.mjs`
(9), `tests/studio-s22-browser.mjs` (2), the stream cases in
`tests/studio-progress-test.mjs`; the fixture's Claude stub streams with
`setProvider('claude', 'stream')`, and `failNext(re, 0, null, {abort, detach})` drops a
connection while the worker carries on.

**Production reliability, a professional workspace and a complete creative workflow (S23; build
`2026-10-09.studio-p39`, page `?v=r18`; `CREATIVE-STUDIO.md` s.46 holds the checklist, the bug ledger and the evidence
per slice).** Ten slices, each defect reproduced by a failing test first. **A** - the image request is chosen before
anything is sent: required marks are never dropped behind references (the request's own payload is what `marksSent`
records), the prompt is never cut through its identity rules or approved words. **B** - one filtered reference package for
every generation path: a reference excluded as another campaign's reaches no model as text, id or image. **C** -
suggestions are cached on a context fingerprint (rules, references, campaign, version); outdated advice is marked and an
older answer never lands over a newer one. **D** - examples by explicit metadata: rejected work is "avoid", never
"imitate". **E** - the answer stream read as the documented state machine (`message_stop` ends it; an unparseable frame
fails it). **F** - every long operation visible and recoverable. **G** - the workspace redesigned (library, stage heads,
brief, Explore, Copy, Design, the Creative Director's scope and stated costs). **H** - the canvas: elements, context menus,
arrange, smart guides, rulers, text auto-fit, colour, crop, pages as assets; `POST /studio/version` refuses a mark the
campaign policy does not carry (409 `mark_policy`). **I** - creative quality and brand memory: the render fingerprint shared
by validation, repair and export; imagery on file but mostly covered reads "Imagery mostly covered"; board repetition;
reference records (`studio_references.meta`: where it ran, approval, likes and dislikes) and observations with authority
(observed / inferred / preferred / mandatory) through `/studio/reference/meta|observation`, promoted to campaign rules by
Teach this brand with ambiguity resolved by a person; readiness names `scope_uncertain`, `rule_outdated` and the references
`wanted`; the identity audit lists each wordmark variant against storage (`docs/studio-brandmem.js`). **J** - failure
contained: `PanelBoundary` around the workspace, the Creative Director, the context panel and the rail (Try again; the rest
keeps working), `getRead()` retries reads on a dropped connection, 429 or 502-504 (writes are sent once), an offline banner
and a re-read on reconnect (the banner is evidence, not the browser's guess: `navigator.onLine` and the `offline` event,
which a VPN, a virtual adapter or a Mac waking from sleep get wrong, only prompt a check - a no-cors GET of the worker's
public `/`; offline is said only when that request cannot be made, and asked again every 15 s; J-B2b, 3 November 2026), Try again after a failed open opens the project, the processing card reads the reconnecting
state when it mounts (`STKit.linkNow()`), and suggestions that arrive after the version moved are shown, labelled outdated
by the worker (`suggLanded`); axe-core 4.10.2 (dev dependency) finds no
serious or critical violation; measured budgets (cold 347 ms, transitions p95 76 ms, no growth over 200 actions); the core
journey in Chromium, Firefox and WebKit (`tests/pw.mjs` exports all three; CI installs them; an engine not installed is
skipped, never passed). **The live test is owner-run and capped:** `python3 tools/studio-smoke.py --key $AXIOM_KEY
[--approve-calls N] [--approve-renders N] [--cases hoof,mca,synth] [--size 1K]` prints the worst-case estimate and runs
nothing without `--approve-calls`; it reserves every job at its worst case (three attempts; a render with its inspection),
cancels what it will not run, reads `/studio/budget` before and after, and writes `smoke/` (ignored by git). Since S25 it
**never approves anything** (a passing measurement is not a person's approval; the export is asked for to prove it leaves
unapproved tiles out), runs only the synthetic client unless `--allow-client mca` is given for the HOOF and MCA cases, and keeps
its projects unless `--archive`, which archives only a project it read back as its own (titled "Smoke", carrying this run's
allowance) and names each one. Harnesses:
`studio-s23-worker.mjs`, `studio-s23f-worker.mjs`, `studio-s23g/h/i-worker.mjs`, `studio-s23-browser.mjs`,
`studio-s23g/h/i/j-browser.mjs`, `studio-s23-perf-browser.mjs`, `studio-xbrowser-browser.mjs`, `studio-smoke-test.mjs`;
captures `tests/studio-s23-shots.mjs before|after` into the ignored `tests/shots/s23/`.

**Verified defects fixed, the workflow finished, the result proven (S24; build `2026-10-11.studio-p40`, page `?v=r19`;
`CREATIVE-STUDIO.md` s.47 holds the matrix, the bug ledger and the evidence).** Each defect reproduced by a failing test
first (`tests/studio-s24-worker.mjs`: 0 of 18 on `2e382a7`). **S24-01** every provider request of a job passes one gate
(`stDispatchOpen`: ownership, the job's cap, the project's allowance, the day's budget) before every request, retry and
fallback; the backoff is abortable and a cancel watch trips an `AbortController`; a cancel names what was requested, that no
further attempts follow, and the request already sent that cannot be recalled. **S24-02** one image attempt policy
(`stImagePolicy`: 4 requests a job, 2 tries per model, 2 per attempt, a later job attempt continuing the chain), every request a
`studio_dispatch` row (ok, http_N, malformed, no_image, unknown, abandoned), the ledger scope `studio_image` beside `studio`,
the policy on `/studio/budget`, live-test allowances (`POST /studio/allowance`, `/studio/allowance/revoke`, `allowance` on a
project) enforced before every dispatch, child jobs and concurrent runners included; `tools/studio-smoke.py` reserves the
published worst case and runs inside its own allowance. **S24-03** the suggestion fingerprint is built from the same resolved
records as the context and names what changed. **S24-04** `stRefEffective` resolves each reference once - purpose apart from
approval (rejected = AVOID, never placement evidence, never an image constraint), a person's correction above the vision pass
(kept as superseded), placement weighted by format - and prompts, the pack, image references, placement and readiness read it.
**S24-05** rules keep their `origin`; retiring or correcting evidence asks (keep / retire, supersede with provenance); promotion
is idempotent (`rule_exists`); contradictions are named (`stRuleConflicts`), never deleted; reference records are written by
compare-and-swap (`/studio/reference/meta|observation` with `rev`). **S24-06** a mark source must be a canonical identity
(`stMarkSourceProblem`: this worker's brand route, this client and campaign, a recorded variant, a file in storage) on create,
edit and every version write (`stMarkSanitize`); an invalid legacy mark restores hidden with the reason (`markSources` in
readiness). **The workspace** (`tests/studio-s24-browser.mjs`, 1 of 14 on `2e382a7`, 14 of 14 now): Design has **one toolbar row**
- the Design views, the editor's tools (icon Undo / Redo / Steps, Add, an **Arrange** menu with align, spread, order and group
when something is selected; `arrange(page, label)` in `tests/studio-fixture.mjs`), zoom (-, the level with Fit, +), one
**View** menu (guides, safe area, rulers, grid, resize scales type, checkerboard; the editor portals its options into it through
`viewSlot`), Preview, full screen, More, the main action; the restore banner goes to `noticeSlot` under the bar; the bar wraps
rather than overlaps and sits above the stage (its menus were painted under the stage before). Working views carry no model id
and no "fallback fonts" (`compTag`: "imagery 2K"; History names the model); `plainIssue()` says findings with layer names and a
subject estimate as an estimate; the asset's facts are under the canvas in full (`.st-comp-info.st-asset-head`); the project name
is a button that opens its facts (`ProjTitle`); step names never shrink; stage heads carry an **AI** line (`STAGES[].ai`); Checks
names Measured / AI opinion / Person; on a phone the stage status folds to its missing item (`useNarrow`). **Fix layout is
measured, not believed**: it runs once the images and fonts have loaded, and a saved fix reads "Checking the fix" until the saved
version is measured again - only that may say Fixed (D1, D2). **Long requests that are not jobs** go through `runOp()` and the
operations line (`OpsLine`; `window.STKit.runOp`; `AXUI.call(path, body, {signal})`): acknowledged, elapsed, n of N, Cancel
that says a sent model call may still finish and be charged, a dropped connection named - brief-field suggestions, artwork
description, reference analysis from the inventory, link reading. The activity panel states the closed-tab window (about 32
minutes). A render that used up its image attempts (`image_attempts_exhausted`) is explained and offers Retry (a new job
with its own cap); the activity label names the work, never the image model's id. **Test guards attach before navigation**:
`fx.open({onPage})` (`tests/studio-fixture.mjs`) runs `onPage(page)` before `goto`, and a harness that collects page errors names its expected faults by
route (CDN fonts, `/trends` and `/gdelt` 502 in the sandbox, `/brief/daily` 404). Matched captures: `tests/studio-s24-shots.mjs
before|after` into the ignored `tests/shots/s24/`.

**The production workflow, end to end (S25; build `2026-11-03.studio-p41`, page `?v=r23`; `CREATIVE-STUDIO.md` s.48 holds the
journey map and the findings ledger).** A change of direction in a guided project names what it leaves behind: `/studio/direction/
choose` answers 409 `affects_downstream` (`impact.kind: 'direction'`, the pieces and the direction each was written from) unless
`decision` is `update` (chosen; the pieces are marked in Copy, `steps.copy.why: 'other_direction'`, `earlier.otherDirection`, for a
rewrite from the new one - nothing regenerated or deleted) or `keep` (chosen; the pieces join `intel.keptItems`); the keep step
clears them one by one; variant families and pieces already flagged on an earlier basis are not asked about again
(`stWfAssetDirection`, `stWfOtherDirection`). The island shows the dialog (no browser confirm). Brief suggestions keep campaigns
apart: earlier briefs of this campaign only, the AI prompt gets this campaign's and client-wide facts only, no campaign-specific
record before the campaign is set (`campaignNeeded`), and `empty[field]` says in words when nothing reliable is on file (shown
under the field). The Creative Director's review opens with Measured / AI advice / Person (`.st-cd-sources`) and says a score is
never an approval; suggestions can be dismissed and restored per asset and version (the team's since S26). The deploy is proven,
not believed: `AXIOM_REV` (`'dev'` in the repository) is stamped with the git revision in the uploaded copy by
`tools/deploy-verify.mjs`, and `tools/deploy-worker.sh` fails unless the live worker answers what it uploaded (since S26 an opaque
token on `/`, the build and revision on the gated routes). `studio-s22-browser` A's intermittent count failure was its sampler reading
two renders (case C reproduces it); it now takes one snapshot per sample. Harnesses: `studio-s25-worker.mjs` (9),
`studio-s25-browser.mjs` (6), `deploy-verify-test.mjs` (7), `studio-smoke-test.mjs` (27).

**What S25 left open, closed (S26; build `2026-11-04.studio-p42`, page `?v=r24`; `CREATIVE-STUDIO.md` s.49).** A **classic**
project (made without the wizard) now asks before a direction change too: `/studio/direction/choose` answers 409
`affects_downstream` with `impact.classic`; `update` leaves the pieces listed in Production > Needs attention (`GET
/studio/impact` reason `direction_changed`, remedy `redirect` - a revise job with `input.direction`, which `stReviseStage` stamps
on the versions it writes - and a free **Keep as written** through `POST /studio/direction/keep {project, assets}`); `keep` records
them in `brief.keptDirection` (a classic project's list, which a new brief analysis does not reset; guided projects keep
`intel.keptItems`; `stDirKept` reads both). The classic Directions view no longer asks a browser confirm first when the worker
will ask. **Dismissed suggestions are the team's**: D1 `studio_dismissals(asset, version, skey, project, who, at)`, `POST
/studio/suggest/dismiss {asset, version, key: kind|text, dismissed}` (full), `dismissed: [{key, who, at}]` on GET and POST
`/studio/suggest`; the island shows who set one aside and when, and sends a browser's pre-S26 localStorage dismissals up once.
**The public `/` names no build or revision**: it answers `deploy`, an opaque random token `tools/deploy-worker.sh` stamps into
each upload (`AXIOM_DEPLOY`, `''` in the repository); `build`, `rev` and `deploy` are on the key-gated `/engine/status` and
`/studio/status`; `deploy-verify.mjs verify <url> <token> --build --rev` checks the token, and with `AXIOM_KEY` exported the gated
build and revision too. **The Design artboard**: under the canvas the page strip and the measurement line share a row and the
composition's facts take the full width (they wrapped to four lines beside the page strip; the fitted 4:5 artboard at 1440 x 900
was 548 px here, now 592), and the readiness line no longer names the same layers twice (`namesAll`). The Studio's faces (DM Sans,
Manrope) are served from `docs/vendor/fonts/` (OFL, from @fontsource-variable 5.3.0), not Google Fonts. `tests/workerd-deploy-
test.mjs` runs the stamped module in **workerd** (Cloudflare's runtime, through `miniflare`, a pinned dev dependency) and the
deploy verifier against it over HTTP, plus the S26 routes on workerd's D1; it says SKIP when miniflare is missing. Harnesses:
`studio-s26-worker.mjs` (4), `studio-s26-browser.mjs` (4), `studio-s26-xbrowser-browser.mjs` (the classic direction dialog, a
dismissal and the artboard in Chromium, Firefox and WebKit; an engine not installed is skipped, never passed),
`deploy-verify-test.mjs` (7), `workerd-deploy-test.mjs` (3).

**The S27 audit (page `?v=r25`, worker unchanged; `CREATIVE-STUDIO.md` s.50).** The Studio asks its own questions:
`STKit.ask` (`askStudio({title, text, ok, cancel, cost, paid, reason, min, initial})`, `AskDialog` in `AskHost`) in place of
`window.confirm` / `window.prompt` - do not add a browser dialog. Every Studio dialog uses `useDialogFocus` (focus in, Tab kept
inside, Escape as Cancel, focus returned). `tests/studio-fixture.mjs` hands each Studio question to a harness's `page.on('dialog')`
listeners as a dialog-shaped object (`studio: true`) and answers by pressing its buttons; with no listener it is dismissed, as
Playwright dismisses a browser dialog - so a harness that wants to answer a question by hand registers a listener that ignores
`d.studio`. Job snapshots are merged by `STProgress.fresher` / `mergeJobs`, so a delayed poll or reload never moves progress
backwards; `explain()` names refusals by kind (`TITLES`, `humanCode`). Harnesses: `studio-s27-browser.mjs` (6),
`studio-explain-test.mjs` (11), the S27 cases in `studio-progress-test.mjs`; `tests/studio-s27-sweep.mjs` is an evidence tool
(overflow and axe across views, widths and roles), not a harness.

**Ready for testers (S28; build `2026-11-05.studio-p43`, page `?v=r26`; `CREATIVE-STUDIO.md` s.51, `TESTING.md`).** Learning is
filed once and taken back: a final verdict (a design decision, the copy decision of a copy-only piece, any rejection) files one WIN or
LOSS per asset, version and part (`engine_outcomes.doc`, `withdrawn`); the "ready for design" tick is a hand-off that files nothing; a
withdrawal or a reversed verdict retracts the document (`engineRetract`, `mindRetract`: vectors deleted, `mind_docs.status`
`retracted`); readers of outcomes leave withdrawn ones out. **Test projects** (`studio_projects.test`: asked for, a namespace in
`ST_TEST_NS`/`STUDIO_TEST_NS` such as `synthdemo`, or made by a guest key unless both `STUDIO_GUEST_TEST=0` and `STUDIO_GUEST_LIVE=1`) file nothing in a client's
memory (outcomes, `studio_intel_log`, brand proposals, `/studio/remember` is 409 `test_project`), are left out of `/studio/metrics`
unless `tests=1`, carry a badge, filter in the library (`/studio/list?tests=only|hide`) and are archived together (`POST
/studio/project/archive-tests {ns}`). A guest key cannot change a live client's kit, taught rules, brand items or corrections
(`guest_live_memory`; `STUDIO_GUEST_BRAND=1` allows it); `POST /brand/kit/restore {ns, revision, reason}` puts the kit back as a new
revision. **Identity:** `auth.pid` is a hash of the key (`k...`, guests `gk...`), never the display name; drafts and the daily allowance
belong to it; anonymous public mode does not write under `/studio`, `/brand` or `/engine` (`public_write_refused`;
`STUDIO_PUBLIC_WRITE=1`). **Export integrity:** a measurement's PNG must be a PNG at the stage's size (`not_png`, `image_size`) and is
stored under its hash (`<v>-export-<sha16>.png`, `studio_validations.export_hash/_w/_h`); `/studio/render/save` never replaces it
(`export_locked` with the validated file named for an approved or shared version; the first image binds to a measurement filed
without one; every save is an `export_image` event); the review link and the export use the validated file and the manifest names
`exportHash`; image types come from the bytes (`stImgSniff`). **Spend:** `studio_person_usage` caps each person per Sydney day inside
`stDispatchOpen` (`STUDIO_PERSON_DAILY_CALLS`/`_IMAGES` 120/40, guests `STUDIO_GUEST_DAILY_*` 40/12, 0 lifts;
`person_budget_exhausted`); jobs carry `pid`; `/studio/budget` answers `you`; stage lines and the paid question state the worst case
from `budget.policy` (`costCeil`, `costNote` in `docs/studio.js`). Review links last 14 days unless asked, at most
`STUDIO_SHARE_MAX_DAYS` (30); a client decision is "through the review link ... name as given, not verified" (`via`,
`nameVerified: false`); `docs/review.html` talks only to the configured worker. Review has **Measure them here**. The header chip
says configured, budget left and each provider's last answer (`/studio/status` `lastProvider`). `/studio/source/url` checks every
redirect (`fullText` `publicOnly`, `srcFetchPublic`). **Report a problem** (Help) files `POST /studio/feedback` (read back with `GET
/studio/feedback`): release, project, piece, view, the last codes and request ids, browser; never a key. `tools/studio-test-kit.py
seed|reset` (dry run by default) seeds and clears the synthetic client; `tools/guest-link.py` makes read-only links unless `--full`;
`npm run test:release` is the gate. Harnesses: `studio-ready-worker.mjs` (10), `studio-ready2-worker.mjs` (8),
`studio-ready-browser.mjs` (8), `studio-test-kit-test.py` (4), `guest-link-test.py` (11).

**The p43 audit closed (build `2026-11-06.studio-p44`, page `?v=r27`; `CREATIVE-STUDIO.md` s.52).** A guest link writes test work
only, decided in one place before any route runs: `axGuestGuard(env, req, path, url)` reads the client or project a request writes to
the way that route's own handler reads it (the address before the body on `/brand`, the stored row for anything named by id: a rule,
an artwork, a text, a direction, a reference, a job, a share, a comment) and answers `guest_live_memory` (a live client's kit, rules,
corrections, outcomes, artwork or the Mind; an every-client rule), `guest_live_project` (a live project, or importing a live client's
earlier work, whose one import slot is the agency's) or `guest_scope` (anything else in AXIOM, acting reads included; `/mind/query`
stays open). Backstop: in a guest's Studio write `env` is `Object.create(env, {__guestGate})`, `stProject` answers null for a live
project and the request wrapper turns the answer into `guest_live_project` (`AX_GUEST_GATES`). `/studio/get` marks a live project
`readOnly` with `readOnlyWhy: 'guest_live'` for a guest (the island's chip says so). Opened only on purpose: `STUDIO_GUEST_BRAND=1`,
`STUDIO_GUEST_LIVE=1`, `AXIOM_GUEST_WRITE=any`; a guest's own projects are live only with both `STUDIO_GUEST_TEST=0` and
`STUDIO_GUEST_LIVE=1`, so a guest never gets a project it cannot work in. For everyone, a test project now files nothing by any route (kit text verdicts too; a
reference observation there changes no live rule; `brTeachObservation` refuses its references, `test_reference`), and the client-wide
reads (brand workspace, inventory, identity audit, teach evidence, recorded decisions, brief suggestions) leave test projects out
(`stLiveSql`). A measured export is a PNG by its structure: `stPngCheck(buf, want)` (every chunk whole with its CRC, IHDR first and
legal, consecutive IDAT, IEND last, nothing after it, the stage size checked before inflating, the image data inflated through
`DecompressionStream` to exactly its stated size with a legal filter on every row) in `stValidationSubmit` (the stage size is now
required, 0 x 0 refused: `bad_png` / `image_size` 422) and `/studio/render/save`. A withdrawal is retracted only when its vectors are
gone: `mindRetract` marks the document `retracting` first (`mindDropRetracted` leaves it out of `mindRetrieve` and `/mind/query` from
then on), deletes the vectors, then `retracted`; a failed deletion stays pending (`engine_outcomes.retract` / `retract_err`,
`/studio/approve` answers `learned: 'retraction_pending'` and `retract {done, pending, detail}`) and `mindRetractPending` finishes it
each tick, and the withdrawals the S28 build left half-done (withdrawn, no retract state, the document not retracted); refiling
identical text never revives a retracted document. Harnesses: `tests/studio-p44-worker.mjs` (13);
`tests/png.mjs` builds whole PNGs (and broken ones) for every harness that files a measurement.

**Concept C in production (page `?v=r28`, worker unchanged; `CREATIVE-STUDIO.md` s.53).** The owner chose concept C (guided
production with an immersive canvas; prototypes in `design/prototypes/creative-studio-concepts/`, never served) and asked for the
editing interface to look like their reference editor - a Webflow-style layout - and for the whole interface to follow it; the
reference's green was an example, not a requirement, so the accent stays the client's (`--st-client-accent`, else the Studio's
cyan). **Seven stages** in the header (`PHASES`): Brief (`brief`), Message (`objectives`, `strategy` as its two steps), Direction
(`directions`), Copy, Design, Review (`review`, approvals only) and Deliver (a new `STAGES` entry `export` over the export view,
its state from `flowCounts`); Alt+1..7; numbered steps with an underline for where you are; `tests/studio-flow.mjs` maps the old
names (Explore -> Direction, Export or Delivery -> Deliver, Objectives and Strategy through Message). **The palette** in
`studio-skin.css`: charcoal panels (#1b1f22 on #0b0e10, raised #252a2e, hairlines #262c30/#2e3438), larger radii, round icon
buttons. **The Design workspace is the reference editor**, one seamless frame: a 64 px rail (`DesignDock`) with **Add** as its
accent button (the elements tool, its flyout titled "Add item" with folding sections over three-up tiles - Layouts, Typography,
Basic elements, Lines and arrows, Frames, Brand colours, Brand assets, Media, Icons; folds remembered in `ax_studio_elfold`), the
other tools as icons (names kept for screen readers and tests), and the Design views (Canvas, Board, Recipes, Jobs) at the foot
of the rail; one 48 px top bar (still one row at 1024 to 1920 with a selection, the S24 rule) with the editor's tools, the
**formats of the piece's family** as device-style buttons (`.st-fmts`, hidden when the bar is narrower than 760 px; the page strip
offers the same pieces), the output width and one zoom control that names the measured zoom ("Fit - 54 %", from the artboard's
own size through a ResizeObserver); the canvas on #111518 with the selection drawn as a 2 px accent outline, a name tag and white
square handles; under it the compact page chips (drawing and ratio; the full name stays in the text for search and tests) and
the **version strip** (`VersionStrip`: the newest six versions drawn small, the current one marked, a click compares with the
current version and changes nothing, History holds the rest). **The Style panel** (`docs/studio-style.js`, `window.STStyle`):
"Style" with the selected layer as an accent chip (a select of every layer), folding sections (`ax_studio_stysec`) - Spacing (the
box model: the layer's distance to each edge in output pixels, typed to move it; disabled with the reason for a locked layer or
a rule-held mark), Size (width and height in px, aspect kept for exact marks, then the per-cent box as before), Overflow (Fit the
words to the box / keep fitted), Typography (Font opens the font picker, weight with its name, size, line height, tracking,
alignment, emphasis, and the colour field), Effects, Image adjustments, Background (the photograph's framing). **The colour
picker** (portalled to the Studio root, placed beside the panel that holds the field): saturation and brightness, hue, HSB and
hex fields, the eyedropper, the contrast ratio and its WCAG grade against the ground the renderer measured behind the words
(`groundLum` and `groundRange` on the validation boxes - never a guess from the layout), the worst patch, the client's saved
colours from the kit palette and the recent ones; a drag previews in the picker and commits once on release (one undo step).
Every edit is a patch through the editor's `setOne`, so locks, history, drafts and saving are unchanged. **Every wait shows a
percentage:** `STProgress.estimate` gives each running job a measured share where the work is countable, else the time so far
against the stage's own median (`/studio/status` durations, two runs or more) or a stated rough guess per stage (`GUESS`)
before there is history - always labelled as an estimate ("~42% (estimate from the last 8 runs), about 20 s left"), drawn
striped (`.st-progress-track.estimated`, `.st-minibar.estimated`) so it never reads as measured, held under 95% until the worker
says done, and saying when a job runs past its usual time. It shows on the activity line over the canvas, the activity cards,
the guided processing card and the operations line for requests that are not jobs. This supersedes S12's "never a percentage
from the clock": a counted share is still only ever counted. Harnesses updated for the seven stages, the rail and the estimate;
`tests/studio-progress-test.mjs` covers the estimate (49).

**The release candidate for the team's test round (build `2026-11-07.studio-p45`, page `?v=r29`; `CREATIVE-STUDIO.md` s.54,
`TESTING.md`).** Part A of `prompts/studio-rc-team-test.md`, run test-first with providers mocked; the owner's decisions D1-D7
are in s.54.0. The synthetic test clients are named by `/studio/status` (`testNs`, from `ST_TEST_NS` and `STUDIO_TEST_NS`) and
listed in the Studio for every key under "Synthetic test clients"; `tools/studio-test-kit.py seed` parks seven free projects
(Brief, no campaign, Direction, Copy, Design with one tile passing and one blocked, Review), takes `--tester NAME`, prints the
build and approves nothing. The page names a worker older than it needs in a banner (`PAGE_NEEDS_BUILD`). Open access never
writes: every anonymous write or acting GET answers `public_write_refused` (`STUDIO_PUBLIC_WRITE=1` opens the Studio's own writes
only), and `/studio/status` carries `posture` (public mode, guard flags, key counts by role; never a key). The retraction filter
fails closed and checks every document. Provider image bytes are checked whole before filing (`stImageBytesCheck`; a broken one is
`malformed`, retried within the policy) and a finished bitmap before delivery; a render may put only the chain's own models first.
A measurement is filed with its PNG or refused (`png_required`), and the worker reads that PNG itself (`stPngDecode`,
`stServerText`, `stServerMark`): its contrast and mark-ink figures replace the browser's when clearly worse (s.54.4). "Produce N
as variants" asks for the campaign instead of acknowledging the gate; an explicit Standalone is a decision, scoped to client-wide
facts at production and on recheck; the reading proposes campaign candidates and asks when they are close (`campaign.candidates`,
`ambiguous`, `question`); facts and Mind passages reach the model labelled with campaign and approval. Photographic media are one
family for look-alike directions, and compositional look-alikes get the one replanning round. A job the open tab steps in the background (a queued
render, an inspection) never takes the shared busy label, so it never disables the person's own actions (U10). Up to 1340 px the Design tool panel
overlays the canvas above its bar, closes on Escape and returns the focus; the bar is one row from 1024 to 1920 with any panel
open; nothing under the canvas overprints. Every project the demo, showcase, golden and smoke tools make is `test: true`.
`tests/studio-a11y-browser.mjs` is the enforcing accessibility gate (both roles, three widths, light, panels, dialogs, wizard,
review page); `run.mjs` reports skipped parts separately; `makeStudio` refuses a port already in use. Harnesses:
`studio-rc-seed-worker` (8), `studio-rc-security-worker` (13), `studio-rc-brief-worker` (5), `studio-rc-creative-worker` (3),
`studio-rc-browser` (5), `studio-a11y-browser` (10). Open after this release: U6-U8, Q2, S7 and P1 (measured, change proposed).

**The fresh audit (S29; build `2026-11-08.studio-p46`, page `?v=r30`; `CREATIVE-STUDIO.md` s.55).** Six role agents audited p45
with providers mocked; 54 findings, each fix reproduced by a failing test first. **Roles come from the worker**: the page asks
`GET /auth/me` (any role; `/studio/status` also carries `role`, `guest` and `you`, the person's own allowance, which the header chip
shows) and sets `window.AX_ROLE`; `tests/studio-fixture.mjs` no longer injects a role, so a read key in a harness is read-only the
way it is in production. **Image addresses are the worker's own**: `stUserImageProblem` refuses an image key in another
project's folder or outside the Studio's store, unless the project already holds it on a version (`image_not_owned`), and any image `url` or layer `src` that is not a worker route (`ST_OWN_URL_RX`, `not_worker_url`) on
`/studio/asset` and `/studio/version`; the page fetches only through `AXUI.own()` (a single-slash path on the worker's origin), so
a key is never sent elsewhere; a review link serves only the project's own files. `stPngDecode` inflates into an exact buffer
(a decompression bomb is cancelled). **Open access does not show client work**: keyless requests under `/studio/`, `/brand/`,
`/mind/`, `/engine/`, `/content/`, `/release/`, `/perf/` answer `401 sign_in_required` (`AX_CONFIDENTIAL_RX`; `STUDIO_PUBLIC_READ=1`
reopens them on purpose); `STUDIO_PUBLIC_WRITE=1` opens `/studio/` (its reads and writes) and nothing else; a guest archives only the test projects it made
(`studio_projects.creator_pid`). Approvals name their version (`409 version_moved`); a guided strategy is confirmed with the
campaign decision when the kit has several (`409 campaign_required`; `campaign: ''` is standalone) and the directions gate refuses
an undecided campaign; finished mode with no imagery is refused before spend (`finished_needs_imagery`); brand items kept as a rule
or preference reach the models (`stContext`, campaign-scoped); the reading labels passages, decisions and earlier choices with
their campaign; look-alike directions are matched by position. `/studio/list` carries each guided project's step
(`stListPhase`), which the library names as the header does. An expired link that is still on the roster does not count toward the wrong-key lockout; a Fix
layout press that changes nothing keeps the Undo of the fix before it. UI: light-appearance tokens for the colour picker, the Spacing box
and the dock; the selection toolbar wraps and stays on the stage; the header's state chips come first; the version compare grid
is `.st-vcmp`; art direction stays in its card; the review page fits a phone. Harnesses: `tests/studio-s29-worker.mjs` (16),
`tests/studio-s29-browser.mjs` (7). Open: PM6 (two project reads per finished job), U6, U7.

**The p46 audit fixed, Minerals Council first (S30; build `2026-11-09.studio-p47`, page `?v=r32`; `CREATIVE-STUDIO.md`
s.56).** Campaign walls: a standing rule the Content Desk learns on a campaign's set is that campaign's
(`content:<set>:campaign:<id>`; rules saved before are scoped once by `ensureEngine`), voice-pack documents take their
campaign from the `pack:<ns>:<campaign>:` tag (a platform segment is client-wide, a campaign the kit does not hold is used
nowhere), and standalone work reads client-wide background only. Job idempotency keys are stored per project
(`<project>|<key>`, project keys per person); the per-person daily cap holds for model calls outside a job (`env.__pid` on
`/studio/` and `/brand/` requests); only a matched roster key clears the wrong-key count; a guest archives or renames only
the test projects it made (`not_your_project`); logo, wordmark and artwork uploads are stored with the type their bytes say
(`brImageType`, `bad_image`); an ordinary picture layer can never be a brand mark or another project's file
(`brand_mark_as_image`, `image_not_owned`). Copy drafts keep the words they were typed over and ask Keep mine / Take theirs
when the saved words moved; Deliver reloads before drawing and stops on a moved or excluded piece; Generate imagery after a
failure takes the next attempt itself. The renderer's measured text box holds each line's ink and sets Arabic and Hebrew
right to left; inspection scores off the 1-5 scale are not scored. The legacy views' inline handlers pass data through
`jsAttr()` (`tests/index-handlers-test.mjs`), and `tests/asset-versions.mjs` (in `run.mjs check`; `--write` after a bump)
fails when a versioned page asset changes without a new `?v=`. Follow-up (page `r32`): the other stages show their names
from 1000 px only (below, they squeezed the project name); the wizard moves the focus at once and never off a field the
person reached (a late timer lost typing in CI); the intermittent editor test read a handle while the
artboard was still settling and now waits for it to stop moving. Harnesses: `tests/studio-s30-worker.mjs` (11),
`tests/studio-s30-browser.mjs` (15).

**The p47 audit fixed (S31; build `2026-11-04.studio-p48`, page `?v=r33`; `CREATIVE-STUDIO.md` s.57).** A guest key may name its
clients: `"ns"` on an `AXIOM_GUEST_KEYS` entry (`tools/guest-link.py add NAME --ns mca`); `axScopeGuard` lets a scoped key reach
`/studio/`, `/brand/`, `/engine/` and `/mind/` only, for a request that says which client it is for (address, body, or the stored
row it names), and refuses another client with `403 guest_client_scope`; `stProject` is the backstop (`env.__scope`); the
Studio lists only those clients. Unscoped guest keys keep decision D2. The worker reads every legal PNG (`stPngDecode`: 1-16 bits,
Adam7) and measures faded, turned and cropped marks itself (`stServerMark` through the renderer's transform); a mark it cannot
read answers why, readiness lists it as `browserOnly`, Checks and the approval dialog say "checked in the browser only", the
approval's reason records it, and approval stays possible. Brand uploads are checked whole (`stJpegWalk`, `stWebpWalk`, PNG
decoded; a kit upload that fails is `422 bad_image`, an artwork upload stays `400`). Harnesses: `tests/studio-s31-worker.mjs` (7), `tests/studio-s31-browser.mjs` (2).

**The UI debt closed (S32; page `?v=r34`, worker unchanged at p48; `CREATIVE-STUDIO.md` s.58).** A finished job is read once:
`AXUI.writes()` counts writes through `call()`, and `reload()` straight after `runJob` takes the snapshot the job's last step loaded
when nothing was written since (PM6). With nothing selected the canvas shows only the artwork: the corner handle is the selection's,
the dotted ink box shows for the selected or hovered layer, and hovering the artboard outlines only the layer under the pointer (U6).
Stage heads are at most 180 px at 1366 x 768: the four status cells on one row with the long answers held to a line (full words in
the title and under help), no repeated "nothing waiting", a top row that does not wrap from 1100 px (U7). Harness:
`tests/studio-s32-browser.mjs` (3).

**The production-readiness audit (P49; build `2026-11-04.studio-p49`, page `?v=r36`; `CREATIVE-STUDIO.md` s.60,
`prompts/studio-production-ready.md`).** Copy checks are advisory: Review lists `differs`, `banned`, `unsupported` and
`url_mismatch` as serious warnings a person decides on, the copy approval dialog names them, and the worker appends "(approved
with unresolved copy checks: ...)" to the approval's reason (`ST_COPY_OPEN`). The brief form (`BriefFields`) keeps the person's
edits field by field over the saved brief in localStorage `ax_studio_bf_<project>` (restored on return, cleared when saved);
a save that meets a 409 re-reads, sets aside a field someone else changed (named, Keep mine / Take theirs) and sends the rest
once more (`saveBriefPatch(patch, {quiet409})`). The wizard's "One visual" is one chosen channel. `stBriefNorm` keeps known
channels and formats only. D1's limit of 100 bound variables: `stList` and `sourceSweep` read in parts of 90, and
`tests/d1lite.mjs` enforces the limit when `maxVars` is set. `stGet` builds the asset views six at a time, in order (P1).
Harnesses: `tests/studio-p49-worker.mjs` (5), `tests/studio-r3-browser.mjs` (5).

**The engines release, part 1 (P50; build `2026-11-05.studio-p50`, page `?v=r37`; `CREATIVE-STUDIO.md` s.61,
`prompts/studio-engines-and-canvas.md`).** Desktop first (1366 x 768 up; phone and tablet out of scope by the owner's
decision). `tools/deploy-verify.mjs reach` retries the post-upload check (6 x 5 s, said as it retries; 404 stops it) and
`deploy-worker.sh` uses it. `AX_ERROR_DETAIL`: `jsonResp` gives words to any refusal sent without its own (a test fails on a
bare code with no entry). Editors say what they started from: `/studio/direction/update {base}` (409 `direction_changed`) and
`/brand/kit {ifUpdated}` (409 `kit_changed`). Every paid button states its cost (`studio-r4-browser` C1 walks every step).
**One writing core**: `stWritingCore` builds the client block - kit text with the campaign's and client-wide facts (another
campaign's never), banned terms, examples, learned copy corrections, kept brand items - for the Studio (`stContext`) and the
Content Desk alike, marked `=== CLIENT WRITING CORE ===` (the Desk no longer quotes another campaign's facts). **Measured
craft and voice** on every current version (`stCraft`, `stVoice`, attached by `stAssetView`; shown in Copy as Measured, never
a gate): headline fit, reading grade, the feed fold, hashtags, the CTA against the brief's action, one message, sign-off and
address; banned and preferred terms, sentence length, person, tense, exclamation marks, jargon - each with its source.
Alternatives name their approach, carry their measures and a near-copy (`similar`). The canvas toolbar's **Rewrite** (Shorter,
Plainer, More urgent, Fix to the facts, In the campaign's tone) is one revise call scoped to the layer (window event
`st:rewrite`). The copy golden set: `tests/fixtures/copy-golden/` (synthetic client) and `tools/copy-eval.mjs` (live only with
`--approve-calls N`). `tests/d1lite.mjs` enforces D1's 100 bound variables when `maxVars` is set. Harnesses:
`tests/studio-p50-worker.mjs` (8), `tests/studio-r4-browser.mjs` (4).

**The engines release, part 2: client knowledge, relevance and memory (P51; build `2026-11-05.studio-p51`, page `?v=r38`;
`CREATIVE-STUDIO.md` s.61.3-61.4).** **Knowledge**: `GET /brand/knowledge?ns=&campaign=` (`brKnowledge`) lists every fact,
banned term, voice and rule, campaign wording, kept brand item, learned correction and mark with authority, scope, status,
source, last confirmation and uses (versions it informed); possible duplicates (`brKnowSim` >= 0.75) are listed and merged only
by a person (`POST /brand/knowledge/merge {keep, drop, reason}`: retired, switched off or removed through `brandSave`, never by
the engine); a kit fact may carry `reviewBy` - past it (`brFactExpired`) it is expired, out of the writing core and context, and
a figure only in it is `unsupported` until `POST /brand/knowledge/confirm {id, reviewBy, reason}`. `/brand/kit` and Teach this
brand answer `receipt {added, proposed, removed, refused}`; `tools/engine-ingest.py` ends with "What the Studio learned this
run". The guided Brief opens with **Before anything is spent** (`GapsFirst`: the brief check's blocking and mandatory gaps,
the brand's blocking items, `facts_expired`, each with its one action). **Relevance**: `stRelevancePrepass` (CLIENT_ISSUES
trigger or wide matcher, register entities, campaign terms from the campaign's name and its own facts, the client's name) is
given to the reading as PRE-PASS EVIDENCE; `stRelevanceAudit` sets aside an unanchored paragraph kept with no reason; kept,
set-aside and topics carry `evidence`; the labelled set `tests/fixtures/relevance/synthdemo.json` and `tools/relevance-eval.mjs`
(precision, recall, topic accuracy; live only with `--approve-calls N`). **Retrieval**: `stRankKnowledge` (this campaign, then
client-wide, then others; approved, unrecorded, background, rejected marked AVOID; then score) and `stRankDecisions`.
**Memory**: `engine_fixes.last_hit` / `reviewed`; `GET /engine/memory?ns=&campaign=` (rules with hits and last applied,
90-day review, contradictions from `stRuleConflicts` and `stRuleTextConflicts`, the learning summary from recorded verdicts);
`POST /engine/fix/review {id, decision keep|off, reason}`; the Brand workspace's What the Studio knows and What the Studio has
learned. `informed.memory` names the examples (example / avoid / background) and kept items by id. A withdrawal is exact: only
the latest decision per asset and part is read, and the log entry it supersedes is marked `withdrawn:`. `stIsolationAudit` also
reads each version's `informed` for another campaign's facts, corrections and examples. Harnesses: `tests/studio-p51-worker.mjs`
(13), `tests/studio-r5-browser.mjs` (4), `tests/engine-ingest-test.py` (23).

**The engines release, part 3: the design engine and the visible UI (P52; build `2026-11-05.studio-p52`, page `?v=r39`;
`CREATIVE-STUDIO.md` s.61.5-61.6).** **Templates**: `ST_LIB_TEMPLATES` (myth and fact, stat card, quote, announcement, carousel
opener, event, petition, explainer), original plans (`stTemplatePlan`) filled from the piece's words, coloured from the kit
(campaign accent first), carrying the campaign's mark by policy, laid out by `stPlanNormalise`; a type-led template sets
`noImagery`. `GET /studio/templates?asset=&q=` (read, writes nothing), `POST /studio/template/apply {asset, template, base}` (a
layout version, no render). A plan may say `{"template": id, "elements": [changes or {id, remove: true}]}`
(`stPlanExpandTemplate`; `layout.fromTemplate`); the plan schema lists the templates. **Measured design quality**:
`STRender.designScore(val, layout)` - alignment, margins, type scale, contrast, hierarchy, whitespace, mark against its rule -
shown in Checks beside the Creative Partner, never as an approval; **Brand control** names colours and typefaces off the kit
(`STEditor.brandOff`), warning only. `POST /studio/resize {preview: true}` lays out the formats and creates nothing (the Resize
panel previews and measures them first). Text effect presets (`STEditor.TEXT_PRESETS`: None, Shadow, Lift, Hollow, Outline,
Neon, Plate, Splice) are one patch of the effects the renderer draws. **Team notes**: `studio_comments` (`POST
/studio/comment {asset, version, text, pin}`, `@Name` mentions, `/studio/comment/resolve`, `GET /studio/comments`), and `GET
/studio/presence?asset=` from drafts (which carry `name`); both in History. **Design system**: canvas-chrome colour tokens and
the radius scale (`--st-r-hair` .. `--st-r-pill`) in `studio-skin.css`; `tests/studio-tokens-test.mjs` fails on a hex colour or a
pixel radius outside the token files or a token declaration, on a text/surface token pair under AA (dark and light), and on an
animating stylesheet without a reduced-motion rule. Not yet built: curved text, lists, tables, charts, photo grids, stickers,
one-click background removal (each needs the RULES block and the validation contract). Harnesses: `tests/studio-p52-worker.mjs`
(6), `tests/studio-r6-browser.mjs` (6), `tests/studio-tokens-test.mjs` (4).

**Two ways to build: Express and Detailed (build `2026-11-23.studio-p74`, page `?v=r46`; `CREATIVE-STUDIO.md` s.62).** The
team's complaint was the number of steps (about a dozen decisions across eight screens before a tile could be downloaded). The
wizard now asks first, before the client and the brief: **Express build** (three stages) or **Detailed build** (the seven
steps, unchanged). Nothing is assumed for a first project; afterwards the last answer is offered selected (localStorage
`ax_studio_build`). The answer is `brief.build` (`stBriefNorm`: `express` | `detailed`; unknown is detailed; none is read as
detailed), on `workflow.build` and on `/studio/list` rows. **An express project keeps the same record and the same seven worker
steps** and groups them (`PHASES_X`, `phasesFor(build)`, `phaseOf(id, build)` in `docs/studio.js`; Alt+1..3): **Brief** - the
material, the reading and the plan on one page (`ExpressPlan` in `docs/studio-guided.js`: objective, key message, strategy and
campaign, Axiom's recommendation selected and marked) confirmed in ONE request, `POST /studio/workflow/confirm {step: 'plan',
objective?, message?, strategy?, campaign?, topics?, upto?, acknowledge?}` (`stWfConfirmPlan`: every part checked before any is
written, so a refusal confirms nothing - `campaign_required`, `use_decision`, `affects_downstream`; `upto: 'objectives'` for the
team recording a decision not to respond), then the directions (one model call, stated on the button); **Make** - Direction,
Words, Canvas: "Use this and write the copy" selects the direction, writes the copy (one model call, no image) and opens the
canvas (`chooseExpress`), with **no "ready for design" tick** (`stWfExpress(p)`: the canvas opens once the copy exists;
`/studio/imagery` and `/studio/production` do not answer `copy_not_ready`); **Ship** - Approve and Deliver: Review opens on a
piece that passes its checks and **one approval** covers the words and the design of exactly that version (`approveBoth`: copy
first with the short reason `with design`, then design with the person's reason). Not relaxed in express: approval is a
person's, the campaign is asked for when open, not responding needs a reason, a paid render states its cost, validation and the
campaign walls. An express page moves on only where the pressed button said it would. `PAGE_NEEDS_BUILD` was 74 (75 since s.63, 76 since s.64). The harnesses
written for the seven steps start as a person who chose Detailed last time (the fixtures seed `ax_studio_build`;
`wizardCreate(page, {build})`). Harnesses: `tests/studio-express-worker.mjs` (8), `tests/studio-express-browser.mjs` (6).

**Typesetting the Studio measures and repairs (build `2026-11-24.studio-p75`, page `?v=r47`; `CREATIVE-STUDIO.md` s.63).** From the
owner's screenshot (a headline whose letters collided, a mixed-case label tracked so wide it overflowed its box, a headline off
the column's left edge, handles on the words). The shared RULES block judges tracking (`tracking_tight`: under -50/1000 em
blocking, under -25 a warning; `tracking_loose`: lower case over +200 blocking, over +100 a warning, capitals twice the room) and
near-miss left edges (`edges_ragged`, warning: stacked left-set blocks within 3% but more than 0.6% off the edge most share,
judged at the ink); `measure()` reports `ls`, `caps`, `inkL` and `report()` carries `inkL`; the worker's judge reads tracking,
case and alignment from the layout and believes a reported ink edge only within a side bearing of the box. Fix layout sets
tracking back (-15, +30, capitals +120) and moves a near-miss edge onto the column's, never a word or a locked layer.
`stTracking()` holds planned text to -25..+100 (+200 in capitals); `ST_LAYER_OPS` bounds a model's edits to -25..+200. The
editor grows a text box to its words when the words or their setting change (`growToWords`, same undo step, never shrinks);
a selected layer's frame and handles sit 5 px outside its ink, and subject tags hide while a layer is selected. Harnesses:
`tests/studio-typeset-browser.mjs` (27), `tests/studio-typeset-worker.mjs` (3), `tests/studio-typeset-editor-browser.mjs` (3).

**A review that does the work (build `2026-11-25.studio-p76`, page `?v=r48`; `CREATIVE-STUDIO.md` s.64).** The inspection lists
what is ON THE TILE layer by layer with each layer's id, the post caption apart (a caption layer on the tile read as unapproved
words), and asks for the layer id in `element`; `/studio/inspection/apply` scopes a design or copy correction to the layers it
names (`input.layers`) and answers `asset` and `from`. The Creative Partner's review (`CDReview`) is a worklist: one status line
(`.st-cd-status`), What to fix row by row with Select it on the canvas and Hide it (free) for a layer that carries none of the
approved words (a layout version, no render, no model call), then the correction with **Apply the correction and review the
result** (one more call, stated; a correction answered with a question changes nothing and says so), and a second review read
against the first (`.st-cd-delta`, Compare). `PAGE_NEEDS_BUILD` is 76. Harnesses: `tests/studio-review-worker.mjs` (3),
`tests/studio-cdreview-browser.mjs` (4).

**Fix layout that does the work (page `?v=r49`, worker unchanged at p76; `CREATIVE-STUDIO.md` s.65).** `repair()` names copy to
shorten only among the layers that still block, and its last step moves the smaller block of a remaining collision, whole, to
the nearest free place inside the safe area (its own column first), kept only when the complete validation then has less
blocking and nothing new; never a locked or hidden layer or a mark. `STRender.nearestVariant(layout, list)` picks the passing
arrangement nearest to a layout (never type-only on a tile with a photograph, never one that moves a locked layer). When the
repair still leaves a layout blocker, Fix layout in the Studio (`repairLayout`) saves that arrangement as a layout version
"layout variation: <name>, chosen by Fix layout", no render, with Undo; with nothing passing, nothing is saved. Harnesses:
`tests/studio-fixlayout-browser.mjs` (17), `tests/studio-fixlayout-island-browser.mjs` (3).

**The testing feedback of 18 November (page `?v=r53`, worker unchanged at p76; `CREATIVE-STUDIO.md` s.66).** Laura's eight
ClickUp tasks: client cards clip long campaign names; five starting points (Paste or type, Add a link, Upload a file or
screenshot, From a campaign, From Axiom's monitoring); Add from monitoring reads Added and brings the tray item into view; the
production modes in plain words with no model named; every Board card names its next step and a sticky bar at the Board's foot
carries the action (`boardNext`, `.st-board-next`); Review's lock goes to Create whenever Create is open and explains a Full AI
creative's read-back and the free editable copy (`LockedStage`); the Creative Partner says it is optional. Harness:
`tests/studio-laura-browser.mjs` (8).

**Images always from Nano Banana Pro (build `2026-11-26.studio-p78`, page unchanged; `CREATIVE-STUDIO.md` s.67).** The
owner's instruction of 26 November 2026. `ST_IMAGE_CHAIN` is `gemini-3-pro-image` alone: no fallback to
`gemini-3.1-flash-image` or `gemini-2.5-flash-image` in the Studio or Ad Lab's `/nano`. Pro may use every image request a job has
(`triesPerModel` = `requestsPerJob`, 4; two an attempt); a render that still has no image fails saying no other model was used,
and a refusal fails at once. Capabilities list no fallbacks. Harness: `tests/studio-pro-only-worker.mjs` (5).
**A large render is reviewed from a smaller copy (build `2026-11-26.studio-p79`, page unchanged; `CREATIVE-STUDIO.md` s.68).**
A Pro PNG over 4.5 MB (or six million pixels) was dropped by the review as `no_image`. `stModelImage` box-averages it while
decoding (`stPngDecode(buf, {box, maxPx})`, row by row) to at most 1024 px and writes an RGB PNG for the model only; the file on
record is unchanged. Used by `stVersionImage` and the composed-export read. Harness: `tests/studio-bigimage-worker.mjs` (3).
**No LIKE pattern past D1's 50 bytes (same build; s.69).** D1 refuses a LIKE or GLOB pattern over 50 bytes ("pattern too complex";
Generate 5 variations failed on it). Compare a key or text prefix with `substr(col, 1, ?) = ?`; cut a search with `likeFit`
(`arcLike` does). `tests/d1lite.mjs` enforces the limit (`likeMax`). Harness: `tests/d1-like-limit-worker.mjs` (2).
**Full AI from a plan with no text elements, and Full AI in Client review (build `2026-12-09.studio-p81`, page `?v=r56`;
`CREATIVE-STUDIO.md` s.70).** Finished production queues a piece whose plan is a full artwork with words but no text layer
(`stProduction`). A finished creative has no technical validation to pass: what lets it in front of a client is the reading
back of its painted words and mark (`readiness.production`), in `stReviewable` and in the page's Client review form alike.
Harness: `tests/studio-express-worker.mjs` X9, `tests/studio-s2-worker.mjs`, `tests/studio-express-browser.mjs` EB7.
Since page `?v=r54` an Express project also asks Editable or Full AI on the Board once its words are written (s.66.1;
`tests/studio-express-browser.mjs` EB3).
Same build, s.70.3 to 70.6: **Editable means live words** (`stEditableFromArtwork` refiles an unpainted artwork version as a
composition before any render, on `/studio/production`, `/studio/imagery` and a bare render job); **a Full AI creative is
approved only once read** (`not_painted`, `finished_unverified`; "approve anyway" does not apply to a finished creative);
**who is here** (D1 `studio_presence`, `GET /studio/here`, 90-second window, the page's 25-second heartbeat, the `People`
header cluster, and `stStamp` so a colleague's change is read without a reload; ids in the answer are opaque, a scoped tester
link sees only its clients); `/studio/finished/regenerate` answers `render_in_flight` while that piece is being painted;
Express wording says Make, Ship and Words (`createWord`, `reviewWord`, `copyWord`). Harness: `tests/studio-here-worker.mjs`,
`tests/studio-here-browser.mjs`. s.70.7 and 70.8, page only: the stage head wraps its actions instead of clipping a step or a
view; the Creative Partner's Review is off while a Full AI piece is unpainted; the Board says "being painted" while renders
run; Client review reads again when the project's stamp moves (a client's comment shows without leaving Ship); an image
provider that stays down reads "The image provider kept failing" with Retry render, not "The model declined".
**Client review tells the team: Slack, the client's Google Sheet, and a one-press share (build `2026-12-14.studio-p82`, page
`?v=r57`; `CREATIVE-STUDIO.md` s.71).** A client's comment, change request or approval through a review link is sent to Slack
(`stReviewTell`) and the project's columns are written into the client's own Google Sheet in the content-calendar format
(`stSheetPayload`, `stSheetSync`, labels `ST_SHEET_ROWS`), both after the answer (`ctx.waitUntil`): neither can slow or fail
what the client did, and a failure is a `notify_failed` line in the thread. Nothing is sent until connected: Slack only to a
hook connected for the Studio (KV `slack_webhooks` key `studio:<ns>` or `studio`, or env `STUDIO_SLACK_WEBHOOK`), never the
Den's channels; the sheet through an Apps Script web app bound to that client's spreadsheet (KV `studio_sheets`, optional
shared key `STUDIO_SHEET_KEY` = script property `STUDIO_KEY`; source `tools/studio-sheet.gs`). Staff connect both in Client
review (`GET/POST /studio/connections`, `POST /studio/connections/test`; a guest link gets `staff_only`; an address is checked
by host, kept without a TTL and never returned). `POST /studio/sheet/sync` writes now; `/studio/shares` also answers
`connections` and `sheet` (last write). The sheet is one-way: the Studio never reads it, and never writes its `Status` or
`Link:` rows. A test project is marked `[TEST]` / tab `TEST ...` (`STUDIO_NOTIFY_TESTS=0` silences them). `/review/get?peek=1`
is the team's preview: not counted as an opening. Page: `ReviewView` opens with the ready pieces ticked, the made link comes
with a message, an email and a preview, each shared piece says where it stands (`clientStanding`), and a link
`#v=studio&sn=<ns>&sp=<project>[&sa=<piece>]` opens the project at Client review (`LINKED`). `docs/review.html` has a summary
line, "sent to the agency" confirmations and a preview mode (`&p=1`) that cannot reply. Harness:
`tests/studio-clientnotify-worker.mjs` (9), `tests/studio-sheet-script-test.mjs` (4), `tests/studio-share-browser.mjs` (7).

**Hands Off Our Fuel is its own client; no wind turbines; Client review as one guided round (same build, p82;
`CREATIVE-STUDIO.md` s.71.5 and s.72).** `POST /brand/split {from, campaign, to, ...}` (`brSplit`; staff with a full key; a dry
run until `{confirm:true, reason}`) makes a campaign a client of its own: the campaign's wordmark becomes the new client's logo
and the first client's logo, name, voice and rules are never copied; projects move with their versions' mark addresses
rewritten (`stSplitLayout`) and a design approval re-signed when only the address changed; the campaign's items, its rules and
client-wide rules that name it move, a rule named in `carry` is copied, the rest stay; safe to run again (`splitFrom` on the new
kit). The Mind's documents, the Den's desks and the Newsroom's topics are not touched. Owner's tools:
`tools/studio-split.py` and `tools/studio-teach.py` (a rule through `/brand/teach`, `--list` shows what is in force).
`CC_SEED_V=4` lists `hoof` as a client and takes the campaign out of MCA; the page goes live before the split runs. The
wind-turbine rule is an ordinary memory rule (task `any`), so it is in the planner, the inspection and all three image prompts.
`ReviewView` now has a four-step track (`reviewRound`), a composer with a tile per piece (`PieceTile`), plain terms and a
sentence saying what the client gets, a history per shared piece, cards for Slack and the sheet, and link rows; the aria-labels
the suites use are unchanged. `docs/review.html` has a progress bar, counts, a head per piece and 44px replies. Harness:
`tests/studio-clientsplit-worker.mjs` (6), `tests/studio-imagery-rule-worker.mjs` (4); `tests/studio-express-browser.mjs` EB7
unticks the pre-ticked form before it asserts that nothing makes no link.

**The client's review sheet, rebuilt: one shared script, a sheet's ordinary link, the artwork shown (build
`2026-12-15.studio-p84`, page `?v=r58`; `CREATIVE-STUDIO.md` s.73).** Page r59 (s.75, 15 December 2026) makes the Slack and Sheet connection boxes masked text boxes, not password boxes, and refuses in the page what is not an address: a password manager had filled them and a Save sent a saved password as the Slack address. The script first ran in real Google that day (s.75.1); the artwork picture is still unseen. Page r60 and build `2026-12-15.studio-p85` (s.76, 15 December 2026): a painted Full AI piece (`layout.finished`, `layout.baked`, no layers; `STRender.paintedWhole`) is drawn whole over the stage, never fitted to the plan's `layout.image` region or `imageFocus` (a plan with a footer band kept an 84% region, so the Studio cut the painting's top and bottom and showed a band of ground, while the export and the review read the whole picture); and `/studio/inspection/apply` answers `other_picture` for a picture correction (`edit`, or `render` on a Full AI piece) when the current version holds another picture than the one the review read, forced or not. The Partner card does not offer it either. This replaces the sheet half of the p82 note above
(`ST_SHEET_ROWS`, a script per spreadsheet, `STUDIO_SHEET_KEY` are gone). ONE Apps Script for the agency
(`tools/studio-sheet.gs` v2) opens each client's spreadsheet by id; it is paired once (`POST /studio/connections {ns, hub}`:
the worker makes the key, the script keeps it as `STUDIO_KEY`; KV `studio_sheets._hub`), then a client is its sheet's ordinary
`docs.google.com` address (`{ns, sheet}`; the script lays the sheet out before it is kept; KV `studio_sheets[<ns>]` = the
spreadsheet id). The sheet is an Overview (a row a piece, who has the next move), a tab a project copied from the sheet's own
"Project template" tab, and a Guide; rows and sections are `ST_SHEET_LAYOUT`, sent with every write (`v: 2`, `layout`,
`pieces[].cells`, `pieces[].o` for the Overview). Rows marked `team` are never written. No section may be named as a row is
(the script finds a row by its label): "The artwork" over "Artwork". The artwork is shown in the cell from
`GET /sheet/art?a=&v=&s=` (`stArtServe`; no key, the HMAC signature keyed with the hub key is the permission; one version of
one shared piece; route policy `token`). Everything supplied by a client is written as rich text, never a formula.
`/studio/connections` answers `{slack, sheet, hub, sheetUrl, sheetTitle}` and never the script's address or the key. Not
verified: the script has never run in Google (stand-in only), so `IMAGE()` on the worker's address is unseen. Harness:
`tests/studio-sheet-script-test.mjs` (7), `tests/studio-clientnotify-worker.mjs` (9), `tests/studio-s2-worker.mjs`,
`tests/studio-share-browser.mjs` (7).

**A story becomes drafts; the Partner on a painted piece; twenty templates; every MCA segment (build `2026-12-16.studio-p86`, page `?v=r61`; `CREATIVE-STUDIO.md` s.77, 16 December 2026).** On a painted Full AI piece the Partner proposes one painting for words and look (never live type over the bitmap) and is given its own conversation; twenty templates with `scheme` and `align`; `CLIENT_SEGMENTS` (23 MCA segments, reading only, never `CLIENT_ISSUES`) behind `GET /studio/news`; a story opens `StoryDesk`, and `input.auto` on the job lets `stAutoNext` carry it to first drafts through the Express gates, stopping for a person where a rule wants one, approving nothing.

**A Full AI piece that can be approved (build `2026-12-17.studio-p87`, page `?v=r62`; `CREATIVE-STUDIO.md` s.78, 17 December 2026).** `stIsBriefWords` keeps the brief's own words (an angle, a role, the direction's title) off a model's plan and out of a painted piece's record; `remove: [...]` on `/studio/finished/regenerate` paints out words the reading found stray; one expected mark is read under `logo`, `wordmark` or the client's name, a missing or wrong one still holds. `FinishedPanel` shows one line and one fix button.

**A review sheet per campaign, and only the Studio's own sheets (build `2026-12-17.studio-p88`, page `?v=r63`; `CREATIVE-STUDIO.md` s.79, 17 December 2026).** A project writes to its campaign's sheet, else its client's. The live MCA content calendar is in `ST_SHEETS_NEVER` and is never connected or written; `tools/studio-sheet.gs` writes only a blank sheet or one it laid out and answers `guarded: true`, and the worker keeps no sheet without it. A full tester link may connect its campaign's sheet. Client replies are not posted to Slack. Sheets are dressed in the client's brand (`stSheetBrand`, signed `/sheet/logo`).

**Speed: room for the answer, pictures and reviews together, fast mode as a switch (build `2026-12-23.studio-p89`, page `?v=r65`; `CREATIVE-STUDIO.md` s.80, 23 December 2026).** `stRoom` gives a call room for its effort the first time (low 8,000, medium 20,000, high 40,000, max 64,000; the ask-again never passes `ST_ROOM_MAX`); a call's record keeps every `attempts` entry. `STUDIO_FAST` (empty = off) names the job steps whose creative-model calls ask for `speed: "fast"`; a refused fast request runs at normal speed inside the same call, and fast use is counted apart in `studio_fast_usage` (`budget.fast` in `/studio/status`), because it costs double per token. The page's `pump` runs `render` and `inspect` jobs side by side in a room of four places (a review or a 1K picture one, a 2K picture two, a 4K picture four), never two for one piece, and a job's own read after its step never takes the `jobFresh` snapshot; `stAnalyseStage` reads a brief's files through `stPool`, as many together as `stReadLanes` allows for their sizes. Do not lower the floors, widen the room or run two jobs for one piece without reading s.80 first.

**The split ran on live on 14 December 2026; build p83 corrects its dry run (`CREATIVE-STUDIO.md` s.72.5).** Hands Off Our
Fuel is a client on live (`hoof`); MCA no longer holds the campaign. A dry run made after the split read the wordmark from the
first client's kit, which no longer has the campaign, and said the new client would have no logo. The plan now carries
`marks.hasLogo` from the new client's own kit and `tools/studio-split.py` says the client keeps its logo. Nothing else changed
(no page change, `?v=r57`); a confirmed second run was already safe. Harness: `tests/studio-clientsplit-worker.mjs` CS7 (7).

Phase 1, the ground:

- **Projects own everything.** D1 `studio_projects` (ns, campaign, title,
  brief, status, owner, `revision`, `legacy_kind/legacy_id`, `idem`,
  archived) with `studio_sources` (text and passages; the claim ledger is
  Phase 2), `studio_references` (purpose brand / composition / mood /
  imagery / typography / inspiration / approved; image in R2
  `studio/<project>/refs/`), `studio_directions`, `studio_assets` (family,
  channel, format, `current`, `locks`, `revision`), `studio_versions`
  (**immutable**: a change appends and moves `current`; `restoreFrom`
  appends a version with `restored_from`; a render's image lives in R2
  `studio/<project>/<asset>/<version>.png`, served by `GET /studio/file?
  key=`), `studio_approvals`, `studio_events` (the project thread),
  `studio_jobs`. The namespace a request supplies is never trusted: every
  child row is authorised through its project (`stAsset` returns the pair;
  a `project` that disagrees is `cross_project` 403). Roles are agency-wide
  full and read, as decided.
- **Concurrency.** Writes may carry `revision`; a stale one is refused with
  `conflict` 409 and the current revision, nothing written. `POST
  /studio/lock {asset, element, locked}`; a version write that changes a
  locked element is `locked` 409 unless `unlock:true`.
- **Approvals name their content.** `POST /studio/approve {asset, part
  copy|design, decision approve|reject|withdraw, reason}` stores the
  signature of the copy (or of image key, layout and mode); `stStanding()`
  reports an approval only while the current version still matches, so a
  copy edit drops the copy approval and leaves design standing
  (`carried:true`). A reason is required; the thread records it as client
  acceptance or feedback, never performance.
- **Durable jobs.** `POST /studio/job {project, asset, stage, input, idem}`
  (stages `echo`, `render`; Phase 2 adds extract, direct, copy, export) is
  idempotent on `idem`. `POST /studio/job/step {id}` claims the job with an
  atomic lease (`stJobClaim`: queued, or running past `ST_LEASE_MS` = 2 min,
  `attempts < 3`) and runs one stage synchronously; `studioCron()` does the
  same from the tick for anything queued or abandoned. Transient failures
  (5xx, 429, timeouts, no image) requeue up to three attempts, invalid input
  fails at once; `cancel` stops a queued job and notes that an in-flight
  provider call may still complete and cost, and a cancelled job's result
  is never filed. **Stale guard:** a render whose asset has moved past
  `input_version` is filed as a branch off the version it was asked for and
  `current` is left alone.
- **Legacy access.** `GET /studio/list?ns=` returns the client's projects
  plus its release packs and content sets as read-only legacy rows
  (`rp:<id>`, `cs:<id>`); `GET /studio/get?id=rp:<id>` builds a project
  view on the fly (tiles as `generated`, pieces as `copy`, fields never
  recorded marked `notRecorded`). `POST /studio/import {legacy}` creates a
  project once (unique `legacy_id`; a repeat returns the same project),
  references tile images by their existing R2 key, and never writes the
  original. `GET /studio/inventory` counts packs, sets and projects per
  client and samples KV `imgsess_*` sessions for a recorded client;
  `tools/studio-inventory.py` does the same from a Mac through the read
  routes. `GET /studio/models` asks Anthropic and Google which of the
  candidate identifiers the worker's keys can list (true / false / null),
  a statement about reachability only. `GET /studio/status` is the build,
  counts and bindings; the prototype's library shows it when deployed.
- **Auth hardening.** `/chat`, `/nano` and `/clickup` are gated (writes,
  full role) with the rest of the creative routes; `axAuth` fails closed
  when `AXIOM_KEYS` is set but is not a JSON object (`auth_misconfigured`
  401 for every key) unless `AXIOM_ACCESS_KEY` also exists.
- **Tests live in the repo now:** `tests/` holds every harness on relative
  paths (`tests/README.md`), including `studio-worker.mjs` with a case per
  Phase 1 acceptance line. Run `node --experimental-sqlite
  tests/studio-worker.mjs`.

## The Content Desk (copy for each client and platform, changed by instruction)

The `v-content` view (React island, `docs/content.js`) writes social and
digital copy in a client's own voice and is corrected by telling it what to
change. It writes from three memories, all namespaced to the client:

- **The voice profile** - the brand kit (KV `brand_<ns>`, `GET/POST
  /brand/kit`) grew a structured half, sanitised by `kitStructured()`:
  `campaigns[]` (id, name, url, signoff, cta, sourceLine, tone, structure,
  notes, active), `facts[]` (text, source, status approved|pending, campaign -
  **the only figures the Desk may quote** besides the brief and pasted
  source), `banned[]` (term, use, why, `allowNegated` so "not a subsidy" is
  fine), `platforms{}` notes per platform, `segments[]`, `people[]`,
  `approval`. Arrays sent replace the stored array; arrays left out are kept,
  so a palette edit in the Release Desk never wipes the words. The palette,
  fonts and logo stay where they were. `contentKitBlock()` turns it into the
  prompt block; the Release Desk composer now also carries the banned terms.
- **Approved examples in the Mind** - kind `copy` (the client's approved
  captions), `outcome` (WIN/LOSS), `brief` (the content guide), retrieved by
  `contentExemplars()` through `mindRetrieve(ns)` and preferred when their
  `source` names the campaign (`pack:<ns>:<campaign>:<platform>:<file>`).
- **Learned corrections** - `engineRules(env, ns, 'copy')`, the same
  `engine_fixes` the Release Desk uses.

`POST /content/generate {ns,campaign,segment,platforms[],brief,source:{kind:
'text'|'release'|'topic',text,id},n,instructions}` (full role) creates a
bridge job (source `content`, worker-side) and runs `contentBuild()` after the
response: `contentCompose()` is one Claude call writing `n` pieces per platform
against `CONTENT_PLATFORMS` (label, max chars, hashtag policy, register, title
or script) and the client's own platform notes, strict JSON, then every piece
is normalised and checked - `contentItemCheck()` flags `unverified_figure`
(`contentNumberCheck`: digits not in the facts, brief or source; years and
single digits ignored), `banned_term` (`contentBannedCheck`, negation-aware),
`over_limit`, `too_many_hashtags`, `exclamation`. Flagged, never dropped. Rows
live in D1 `content_sets` (items, history). `GET /content/set?id=`,
`/content/list?ns=`, `/content/platforms` are read-role.

**Revise by instruction.** `POST /content/revise {id, n|null, instruction,
remember:'auto'|'always'|'never'}` has Claude edit the chosen piece (or all of
them) and classify the instruction: `memory.standing` is true for a preference
that should apply next time (a wording, a term, a tone, a format, an always or
a never), false for a one-off (this figure, this place). Standing instructions
(confidence >= 0.6 in `auto`, always in `always`, never in `never`) become an
`engine_fixes` row via `engineAddFix()` - task `copy`, scope `client`, source
`content:<id>`, rule pre-compiled from the model - so the next build obeys
them. The revision, its note and the rule id go into the set's `history`,
which is the chat thread the view shows. `POST /content/update` is a hand
edit (re-checked); `POST /content/verdict` records Approve/Kill through
`engineOutcome()` (surface `content`) and files WIN/LOSS exemplars.

In-app: a client header (logo, "Writing as", what the Desk knows - campaigns,
approved facts, corrections in force, examples in the Mind, or a warning when
no profile exists), campaign chips, platform chips, audience, pieces per
platform, a brief, optional pasted source or a release pack as the source,
the console, then the pieces grouped by platform (character meter, check
chips, Copy / Edit / Ask the Desk / Approve / Kill) beside the chat pane
(target: all pieces or one; remember mode; quick chips; each reply shows
"Remembered for <client>: <rule>" or "Applied to this set only"). The
**Voice profile** panel edits voice, rules, campaigns, facts and banned terms;
the **Learned** panel switches rules off. Harnesses in the session scratchpad:
`content-worker.mjs` (17 route tests through the handler with a fake D1 and a
stub Claude), `content-browser.mjs` (15 Playwright tests), `engine-ingest-
test.py` (16).

**The creative shelf.** Client creative memory - campaign identities and
their visual conventions, the client's explicit creative feedback, exact
approved copy, approval status, open conflicts - is filed in the Mind under
`<ns>_creative` (`tools/engine-ingest.py <pack> --ns mca --mind-ns
mca_creative`), and `mindRetrieve(env, ns, q, k, {creative:true})` reads it
**only for the creative surfaces**: `contentExemplars()` (Content Desk),
`releaseCompose()` (Release Desk), and `POST /mind/query {creative:true}`
(Studio, Ad Lab and `ccPlaybook()`). The Sentinel, the research agent,
topic research, narratives, sentiment and the daily brief retrieve `ns` and
`cmm` only and never see it. Rules that come with such a pack are task
`copy` or `tiles`, the two tasks those surfaces read. The MCA creative
memory (the 30 September 2026 handoff: Australian mining / 1.5, Hands Off
Our Fuel and Victoria's Golden Opportunity kept as three identities; explicit
requirements, observed conventions, conditional proposals and approval
snapshots kept distinct; the evidence appendices whole, not split by
campaign) is loaded this way as the `mca-creative-memory` pack; a
content-free provenance stub sits in `knowledge/wiki/sources/`.

**Voice packs.** A client's profile is loaded in bulk with
`python3 tools/engine-ingest.py <pack> --ns <ns> --key $AXIOM_KEY`: the tool
now recognises `brand-kit.json` (-> `/brand/kit`, ns forced, logo fields
dropped), `fixes.json` (-> one `/engine/fix` each, skipping rules already in
force so re-runs only add), and `.md` files with a frontmatter block (`kind:`,
`title:`, `campaign:`, `platform:` -> `/mind/ingest` with that kind and a
`pack:` source tag). The kit goes first, then the rules, then the documents.
The MCA pack (distilled in September 2026 from the approved content calendars
in Drive - national, Phase 1.5, Victoria, Hands Off Our Fuel, myth busting -
the strategy documents, and the #minerals-council Slack threads where Dee,
Tania, Steve, Stef and Laura briefed the writers and designers) holds the
voice, 8 campaigns, 37 facts, 14 banned terms, 24 of Dee's corrections as
rules, 9 exemplar files and a content guide. **Voice packs are confidential
client material and never enter the repo**: they are handed over as files
and loaded straight into the Mind.

## The Release Desk (a media release in, a pack of social tiles out)

The `v-release` view (React island, `docs/release.js`, shared pieces in
`docs/ax-ui.js`) is the rapid-response desk clients like MCA will use daily:
paste a release, pick the client, press Build. `POST /release/pack
{ns,text,tiles,format,brief}` creates a bridge job and runs `releaseBuild()`
after the response - `releaseExtract()` (Claude: headline, spokesperson,
claims, numbers, quotes, asks, risks, strict JSON) then `releaseCompose()`
(Claude as creative director with the client voice from the brand kit, the
Client Central brief, and the playbook retrieved from the Mind) - narrating
every step into the job log the view tails with `AXUI.tailJob`. Tiles carry
`kind` (lead, stat, people, proof, warning, quote, cta), headline/support/cta,
captions for LinkedIn, X and Facebook, alt text and art direction. **Every
figure on a tile is checked back against the release text**
(`relNumberCheck`) and flagged amber if it is not there - flagged, never
silently dropped. The release itself is archived as kind `release` with the
pack id and the author (provenance).

Rendering is one tile per request - `POST /release/render {id,n,patch}` -
so each stays inside worker limits and the grid fills in as it goes; the view
auto-renders in order and can be stopped. `releasePrompt()` bakes the exact
copy, the brand palette and fonts, a kind-specific art direction, and places
the client logo (attached as a reference) bottom-right. Images live in R2
(`packs/<id>/<n>.png`, served by `GET /release/tile?id=&n=` behind the key -
the island fetches them with the key and shows blob URLs, never a bare
`<img src>`). `POST /release/update` edits copy and captions without
spending a render. `GET /release/pack?id=`, `GET /release/list?ns=`.

**Brand kit**, one per client, set once: `GET/POST /brand/kit?ns=` (name,
palette primary/secondary/bg/text, display and body fonts, voice, standing
rules) in KV `brand_<ns>`; the logo (PNG/JPEG/WebP, 2 MB cap) in R2
`brand/<ns>/logo`, served by `GET /brand/logo?ns=`. The panel prefills from
Client Central (accent colours, the client brief as the voice).

**Open in canvas** hands a rendered tile to Ad Lab: `alSeedFromDesk()` in
`index.html` switches client, sets the art as the canvas base, the copy as
editable layers (overlay mode) and the kit logo, then opens the canvas.
`nanoRender()` is the image engine factored out of `POST /nano` (unchanged for
Ad Lab and Studio). Roles: viewing packs and kits is read-role; building,
rendering and editing the kit are full. Harnesses: `release-worker.js` (34
route tests), `release.js` (26 browser tests).

## The Reddit signal (the first React island)

`REDDIT_POLITICS` in the worker names the subs we watch - national politics
and money (AustralianPolitics, australia, AusPol, AusFinance, AusEcon,
auscorp), the state and city subs where planning, power bills, mining towns
and pharmacies come up (melbourne, perth, brisbane, sydney - not r/victoria,
which is Victoria, British Columbia), and the
trades (AusPropertyChat, AusRenovation, ausjdocs). `redditSweep()` runs two
passes: every thread on hot and top-of-day (one multi-subreddit listing per
sort, paced), then a **keyword pass** - `redditSearch()` runs the client search
terms (`CLIENT_ISSUES[].q`, ~70 of them) across all of Reddit so the argument
is found wherever it happens, with `meta.q` recording the term that found the
thread. Threads are filed as kind `reddit_thread` (url = permalink) tagged
with `issueTag()`, then the comment trees of the threads that matter most
(issue breadth first, then a keyword hit, then comment count) are flattened
into kind `reddit_comment` (url `x:rcmt:<id>`) with tone from the colloquial
lexicon; a comment carries its own tags **and** the thread's.
**Usernames are never stored.** `redditCron()` runs it at most 3-hourly.
Access: with secrets `REDDIT_CLIENT_ID` + `REDDIT_CLIENT_SECRET` (a Reddit
"script" app) `redditGet()` uses application-only OAuth on `oauth.reddit.com`
(token cached in KV, 60 req/min); without them it reads anonymously through
`api.reddit.com`, `old.reddit.com` and `www.reddit.com` in turn at ~10/min,
which Reddit often refuses from cloud networks. `GET /reddit/status?probe=1`
walks credentials, token and one listing live and names the failing step;
the in-app sweep result quotes Reddit's errors and offers the probe.

**The desktop bridge (agent-reach).** Reddit closed self-service API
registration in late 2025 and refuses anonymous reads from cloud networks, so
the reliable collector runs where a logged-in session exists:
`python3 tools/reach-reddit.py --key $AXIOM_KEY` on a Mac with agent-reach's
`rdt` (`rdt login`, or a cookie file) sweeps the same subs and runs the same
keyword pass through `rdt sub|search|read ... --json`, pulling the live
lexicon from `GET /reddit/issues` first so its tags can never drift, writes
rows in exactly the
worker's shape (kinds `reddit_thread` / `reddit_comment`, `meta.via: reach`,
no usernames) and pushes them through `/archive/add` with a before/after
count. `--out rows.json --dry-run` produces a file for the in-app Load data
button; `--issue pharmacy,activism` (issue ids or client namespaces) narrows
the keyword pass, `--queries off` skips it, `--time month` widens the search
window; `--install-launchd` schedules it 3-hourly via a LaunchAgent that runs
`zsh -lc` so `$AXIOM_KEY` comes from `~/.zshrc` and never touches the plist.
The same pattern now carries X as well: `tools/reach-agent.py` is the always-on
version - it claims Sweep jobs from the portal and runs whichever collector the
job names (`reach-reddit.py`, `reach-x.py`), streaming its commands and answers
into the Signals console. `--install-launchd` keeps it connected.
Routes under `/reddit/` (gated; GETs read-role unless `live=1`): `issues`,
`threads?sub=&days=&issue=&q=` (with tone of held comments per thread),
`comments?thread=<id>[&live=1]`, `status`, POST `sweep`, POST `analyse
{threads|sub|issue,days,ns}` (Claude: themes, attack and support lines, risks,
openings, ready replies; logged to `mind_runs` mode `reddit`) and POST `mind
{threads,ns,title}` which builds a digest of the chosen threads plus their top
comments and files it in the Mind through `mindIngestDoc()` - the module-level
twin of `/mind/ingest`, usable from any server-side code.

In-app: Reddit is the first tab of the Signals view, built with **React as an
island**: `docs/signals.js` mounts `SignalsApp` into `#signals-root` on first open, using
`htm` for JSX-shaped templates with no build step. React, ReactDOM and htm are
vendored under `docs/vendor/` (never a CDN). New sections should follow this
pattern - a component file under `docs/`, a `<section class="view">` shell in
`index.html`, `go()` title + init hook - rather than growing the inline script.
Components read `AX_ISSUES`, `CC_CLIENTS`, `csBase()`, `axHeaders()`,
`axScrub()` and `toast()` from the page. Harnesses: `signals.js` (browser) and
`reddit-worker.js` (routes driven through the handler with stubbed Reddit, D1,
KV, AI and Vectorize).

## Meta, direct (no third party)

Worker secrets `META_TOKEN` (Business System User token, ads_read +
read_insights) and text var `META_AD_ACCOUNTS` (`act_123:mca,act_456:aep`)
turn on `metaInsights()`: campaign-level daily rows (spend, reach, clicks,
CTR/CPC/CPM, leads, CPL) into archive kind `campaign`, src `meta`, deduped
per campaign-day. Optional `META_USER_TOKEN` (an ID-verified user's token,
~60-day expiry) turns on `metaAdLibrary()`: AU political/issue ads matching
each `CLIENT_ISSUES` label into kind `oppads`, src `meta`, with funder,
spend band and snapshot URL.

Audience sentiment, straight from Meta, needs `pages_read_engagement` +
`pages_read_user_content` on `META_TOKEN`. `metaAdPosts()` resolves the
distinct page posts behind each account's active/paused ads, then
`metaComments()` files each comment as kind `comments` (tone from the
colloquial lexicon; author names never stored) and `metaReactions()` files
one row per post per day as kind `reactions` with the full mix - like, love,
care, wow, haha, sad, angry - plus comments, shares and a score:
`(like+love+care - angry - haha) / total`, so +1 is unanimous agreement and
-1 unanimous hostility. Haha counts against because on political advertising
it reads as mockery; wow and sad are ambiguous and stay out of the score.
`/perf/comments` returns those aggregates under `reactions` and the Audience
Comments tab renders the mix and the posts drawing anger.

`metaCron()` runs all four at most 6-hourly; GET `/meta/status` (read) and
POST `/meta/sync {since,until,postsPerAccount}` (full) for inspection and
history backfill (chunk by month). `GET /meta/status?probe=1` walks the whole
chain live - token valid, ads_read, pages_read_engagement,
pages_read_user_content - and names the first step that fails, which is the
fastest way to debug a System User token.

## Access roles

Two worker secrets, at least one required. `AXIOM_ACCESS_KEY` is a single
full-access key (it also opens beside a broken roster, so the roster can be
repaired). `AXIOM_KEYS` is JSON of per-person keys:
`{"key1":{"n":"Heshan","r":"full"},"key2":{"n":"Steve","r":"read"}}` - every
entry must say `"r":"read"` or `"r":"full"`; anything else closes the roster
(`401 auth_misconfigured`), never full access. **Guest keys** for shareable
sign-in links live in a third secret, `AXIOM_GUEST_KEYS`, same shape plus an
optional `"until":"2026-10-31"` (midnight UTC at the start of that day, or a
date and time) after which the key answers `401 link_expired`; it is its own
list so testers are added or removed without rewriting `AXIOM_KEYS`, which
Cloudflare cannot show back, and a broken guest list refuses every guest key
but never closes the main roster (`axGuests`, `axRosterParse`). A guest key past its
date answers `401 link_expired` ("Your sign-in link has ended" in the Studio), except while
public mode is open, when it gets the public role, exactly what no key would (3 November
2026: Laura's browser kept an old link and was shut out of an open worker); an unknown key
is still 401. **Guest links are made on the Mac** with `python3 tools/guest-link.py add
<name> [--until DATE | --days 30] [--full]` (read-only unless `--full`, since S28; also `renew [--read|--full]`, `link`, `remove`, `list`): the
key is made there, the list is kept in `~/.axiom-guests.json` (600) and written whole to the
secret each time; it stops when the worker has guest keys but the Mac has no list, since
writing would end every old link (`--fresh` does that on purpose). Harness:
`tests/guest-link-test.py` (11, a stub in place of wrangler). **Public mode** is the var `AXIOM_PUBLIC` = `read` or `full`
(optional `AXIOM_PUBLIC_UNTIL`, a date): a request with no key gets that role until the date
(`axPublic`); a supplied key is still checked, a wrong one still 401; any other value opens
nothing; after the date keyless requests answer `401 link_expired`. Off unless set. Since S29 public mode
never shows client work: keyless requests under `/studio/`, `/brand/`, `/mind/`, `/engine/`, `/content/`, `/release/` and
`/perf/` answer `401 sign_in_required` unless `STUDIO_PUBLIC_READ=1`. With no secret
at all the worker is **closed** (`503 auth_not_configured`); `AXIOM_DEV_OPEN=1`
opens only a localhost origin. `axRoutePolicy(path, method, query)` decides every request,
deny by default: `/` and `/archive/stats` are public; `/review/*` and `/sifa/*`
use their own tokens; every non-GET is full; GETs that act (`/collect`,
`/fetchurl`, `/integrity`, probes `?probe=1`, live reads `?live=1`, bridge
claims, Meta sync, the self-test, `/fulltext?save=1`, `/studio/brief/suggest?
ai=1`) are full; other GETs are read. Writes and acting GETs with a read key
return `403 read_only`. The app hides mutating buttons for read-only keys.
**A sign-in link** hands a person their key without a Settings visit:
`docs/index.html#k=<key>&v=studio` stores the key as that browser's access
key and strikes it out of the address at once (`history.replaceState`), so
the key is never sent to a server, never in a referrer and never left in the
history; `#v=<view>` opens that view. Keys are `[A-Za-z0-9_-]{8,}`; anything
else is ignored. The link is the key: send it privately, and make each
person their own roster entry so a leaked link is one entry to remove.
Harness: `tests/access-link-browser.mjs` (4).
URLs a person supplies (`/fetchurl`, the forum readers) are fetched only when
`axUrlProblem` finds a public http(s) address (no private, local, credentialed
or non-default-port host; redirects rechecked by hand).

## Security & org knowledge (Curious Minds = namespace `cmm`)

- Access control: the keys above gate every route through the `X-Axiom-Key`
  header (closed until a key is set; see Access roles). `/archive/stats` stays
  public by design: aggregate counts only, so the map shows presence of
  knowledge without revealing content. The app sends the key from Settings ->
  Access key.
- Confidential material NEVER goes into the git vault (`knowledge/` is in the
  repo). It goes straight to the Mind (`/mind/ingest`, key-gated, R2/D1/
  Vectorize) under the owning client's namespace; the vault may hold only a
  provenance stub. Client namespaces are isolated: retrieval sees the client's
  own namespace plus `cmm`, never another client's.
- Org ingestion paths: Google Drive / Slack via this session's MCP connectors
  (operator names folders/channels; distill -> vault note or direct Mind
  ingest per confidentiality); file uploads via Ad Lab/Studio in-app; email
  as exports dropped into Drive.
- Historical series: `python3 tools/backfill.py gdelt|wiki|aec|polls|all`
  loads multi-year history (GDELT issue volume/tone, Wikipedia attention,
  AEC results CSVs, polling CSVs) into the archive as `hist_*` kinds via the
  key-gated `/archive/add`. Re-runs are safe (url-deduped).

## Reliability (release r1; `RELIABILITY.md` holds the system map, the defect list and the evidence)

Patterns every change keeps to, each with its harness (`npm test` runs them all;
CI runs the same on every push with providers MOCKED and no secrets):

- **Access** - deny by default through `axRoutePolicy`; a new route that acts
  must be full (non-GET, or listed in `AX_GET_FULL`). `auth-policy-worker.mjs`
  tries every acting route with no key, a wrong key, a read key and a full key,
  and proves through the recording `fetch` that a refusal reached no provider.
- **Persisted JSON** - never `JSON.stringify(x).slice(...)`. Diagnostics use
  `jsonFit(v, max)` (valid, shrunk field by field, `_truncated`); anything that
  drives work is refused past its limit with the field named (`jsonLimitProblem`,
  413: input 60,000, field 20,000, brief 60,000, layout 250,000). A job whose
  stored input does not parse fails `input_corrupt`. `GET /integrity` (full,
  read-only) lists unparseable records per `AX_JSON_COLUMNS` with the recovery.
  `integrity-worker.mjs`.
- **Concurrent writes** - compare-and-swap on `revision` with affected rows
  checked (projects, assets, locks); `stAppendVersion` inserts and moves
  `current` in one guarded batch; stages write the brief through
  `stBriefPatch`; approvals only for the version still current (`409
  version_moved`). `concurrency-worker.mjs` (`slowReads` interleaves requests).
- **Jobs** - bridge claims and finishes are conditional (`409 job_ended` for a
  late report); Studio attempts are fenced by attempt number (`job.fence`), the
  lease is extended before each provider call (`job.lease`), cancel is terminal.
  `jobs-lifecycle-worker.mjs`.
- **Versions** - the asset view carries the newest 60 plus the current version,
  numbered by `(created, rowid)`; `versionsTotal`; `GET /studio/versions?asset=
  &before=&limit=` pages the rest; the page never falls back to another version
  as current. `versions-worker.mjs`.
- **Knowledge** - `mindIngestDoc` is the one path: whole text up to 2,000,000
  characters (413 beyond), every chunk indexed in checkpointed batches of
  `MIND_INGEST_CHUNKS_PER_CALL` (400), `mind_docs.status` indexing / complete /
  partial with `chars`, `hash`, `indexed`, `error`; vectors carry `seq`,
  `start`, `end`; `POST /mind/ingest/resume {docId}`; `GET /mind/coverage?
  namespace=` (read-only) measures documents filed under the old 120-chunk cap
  and proposes the backfill - nothing reindexes itself. `ingest-worker.mjs`.
- **AI accounting** - one D1 ledger `ai_usage(day, scope)` for studio,
  sentiment and narratives: `aiReserve` (conditional, before the call; refusal
  is `budget_exhausted`), `aiSettle` (confirmed with tokens, or failed; retries
  counted). `claudeMsg(env, system, user, maxTok, timeoutMs, model, acct)` takes
  `{scope, retry}`. `/studio/budget` reports reserved, confirmed, failed,
  retries, in flight and tokens. `usage-worker.mjs`.
- **AI boundaries** - every system prompt ends with `AX_UNTRUSTED_RULE` (source
  material is data, never instructions); the deterministic guards (mark policy,
  figure checks, namespace walls, approval gates) must hold when an answer is
  subverted. `ai-boundaries-worker.mjs`. A figure written inside an injected
  source still "matches the source": the check is provenance, not truth.
- **Diagnostics** - every answer carries `X-Request-Id` (exposed to the
  browser); an unhandled failure answers `500 internal_error` with
  `requestId`; log lines strike keys out with `axRedact`. `diagnostics-worker.mjs`.
- **Tests** - `tests/run.mjs check|backend|browser|all` (`npm run check`,
  `test:backend`, `test:browser`, `test`); Playwright pinned by the committed
  `package-lock.json` and found by `tests/pw.mjs` (`PLAYWRIGHT_MJS`, the
  project, then the global install); `tests/worker-env.mjs` is the backend
  fixture. Backups of the earlier states: branches
  `backup/2026-10-02-main-p23` and `backup/2026-10-02-studio-p24`.

## Automated model spend (AI_AUTOMATION; from 5 October 2026)

The cron used to spend the Anthropic account every tick (sentiment verdicts,
narrative naming, topic research, the Sentinel's drafted angles); $14 went in
one evening. The var `AI_AUTOMATION` now gates that work in `handleScheduled`
through `aiAutomationGate()`: **`daily` (the default)** runs it in one window a
day, the first tick at or after 07:00 Sydney, each module doing one tick's
worth (KV `ai_cron_day` remembers the day); `always` restores every tick;
`off` stops it until a person asks. Held outside the window: `sentimentCron`,
narrative naming (`narrativesRun` places rows with `skipNaming`, since
placement embeds with Workers AI, not the model account), the research half of
`topicsCron` (`{research:false}`; the SIFA keyword sync still runs hourly) and
the Sentinel's angle (`sentinelScan(env, {noAngle})`: spikes are still
detected, stored and posted to Slack, without the drafted angle). The daily
brief keeps its own once-a-day guard and is held only by `off`. **Never
gated:** news, the Source Registry sweep, full text, social, Reddit, Meta,
forums, petitions, the pulse, Sentinel detection and alerts, narrative
placement, and the Creative Studio's jobs (a person's commands, finished by
the tick when a tab closes), nor any on-demand action (Classify now, Place
and name now, Run on a topic, Write today's brief, the research agent, chat).
`/studio/status` reports `aiAutomation {mode, lastDay, today, text}`.
Release 8 (build p67) adds `NARRATIVE_AUTO`: the default `window` keeps naming
inside the daily window (which now drains the whole queue within the same
cap); `tick` lets a held tick make at most two naming batches (up to four
provider calls) for client-issue narratives that moved in the last day, on its
own ledger scope `narr_auto` capped by `NARRATIVE_AUTO_DAILY_CALLS` (default
24 a Sydney day), never when `AI_AUTOMATION=off`. It is off: switching it on is
the owner's. Every narrative meanwhile has a computed working title (no model).
Harness: `tests/ai-automation-worker.mjs` (4: the window, the modes, a whole
held tick on seeded data making no Anthropic call while the same data with
the gate open does, and the Studio answering on command); the sentiment
cron case asserts both `off` and `always`.

## Working conventions

- Verify changes with the harnesses in `tests/` (`npm test`; a new defect
  gets a test that fails before the fix); never break the Studio/Ad Lab
  conversation flows.
- Worker secrets (ANTHROPIC_API_KEY, GEMINI_KEY, CLICKUP_TOKEN, …) exist only
  in Cloudflare — never in the repo.
- Ship flow: commit on `claude/…` branch → push → fast-forward merge to
  `main` (GitHub Pages serves `main` **/docs**). The worker ships from the
  laptop with `tools/deploy-worker.sh` (checks syntax and ASCII, reads the
  live settings through the Workers API, uploads the module with
  `keep_bindings` for every binding type plus secrets and vars, proves the
  new code answers on `/engine/status`; it refuses to deploy onto a worker
  with no access key, since the worker is closed without one; auth from the `wrangler login`
  session or `CLOUDFLARE_API_TOKEN`). Never `wrangler deploy` from the repo
  root: `wrangler.toml` is a template whose Mind bindings are placeholders,
  so that would detach D1/Vectorize/AI/R2 from the live worker. Since S25 the
  script stamps the upload with the git revision, and since S26 with a fresh
  deploy token, and fails unless the live `/` answers that token (with
  `AXIOM_KEY` exported, `/engine/status` must also answer the build and
  revision; `tools/deploy-verify.mjs`). Secrets:
  `npx wrangler secret put NAME --name newsaus`.
