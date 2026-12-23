# Creative Studio: design record (Phases 0-4)

Status: Phases 0-2 are merged; Phases 3 (direction by instruction) and 4 (one island) are built on branch `claude/peaceful-gates-g1t4ss` and await the merge and the worker redeploy. Sections 1-8 are the Phase 0 record; sections 9 and 10 record what the build settled. The approved proposal (30 September 2026) governs scope: consolidate the Release Desk, the Content Desk and the existing Creative Studio into one feature; reuse the Ad Lab layer editor where it helps; retiring Ad Lab is a separate decision; everything else in AXIOM is out of scope. This document records the design decisions the proposal left to Phase 0 and what was found.

## 1. Prototype

`docs/studio.js` (React island, `#v-studio`, nav tab "Studio") runs the whole journey on synthetic data with simulated models and jobs, and says so on screen. It exists to correct the design before the backend is built. Harness: `studio-browser.mjs` in the session scratchpad (to be committed under `tests/` in Phase 1 with the other harnesses).

What it demonstrates, and where each acceptance line of the proposal is exercised:

| Proposal requirement | In the prototype |
|---|---|
| Project library with client filter, status, owner, activity | Library view; switching client clears the open project and shows only that client's work; legacy items listed read-only with Import |
| Three starting points, minimal intake, visible assumptions | Intake: start from a release / a brief or one line / existing creative; deliverable copy, visual or set; campaign choice; channels as editable suggestions; the brief view lists assumptions with Remove |
| Clear instruction skips ideation; open brief gets directions | Intake reads the text: an imperative line goes straight to production and the Directions stage is shown struck through; an open brief creates two directions first |
| Directions: message, insight, headline, opening, visual, rationale, claims, uncertainty; choose, combine, another | Directions view; Choose saves the decision and starts production |
| Assets with families, formats, versions, copy, layout | Left-rail asset tree by family; asset view with composition preview, editable fields, layout line, versions drawer |
| Editable composition versus generated artwork | Composition tag on the preview; imported legacy tiles are flattened, their on-image fields disabled, with Rebuild as composition offered |
| Text change without a render; regeneration announced first | "Keep the layout, sharpen the headline" creates a text version, same image, "no render spent"; "more restrained visual" answers with a proposed interpretation and a Do this button; the job appears under Jobs while it runs |
| Alternatives beside the field | "three alternative opening lines" returns three chips; choosing one is a text change |
| Explicit targets; ambiguous pronoun is questioned | Composer target: selected element / this asset / the family / the whole set; "make this shorter" aimed at the set is asked about, not applied |
| Locks survive revisions | Per-field lock; a direction at a locked field is refused until unlocked; replies list what stayed locked |
| Compare, restore, immutable versions | Compare shows the differing fields and images side by side; Restore creates a new version referencing the earlier one, later history kept |
| Component approvals with reasons; edits invalidate the changed component only | Approve copy / design records a reason ("acceptance, never performance"); a copy edit removes the copy approval and leaves design |
| Checks: matches / differs (value, unit) / not supported / overflow | Deterministic ledger matching on figures with units and on quotations; "$74 million" against a "$74 billion" source is *differs from source*; a 9:16 headline over the fit is flagged |
| Export against exact approved versions; hand-off is a separate explicit step | Export dialog includes only assets whose copy and design approvals name the current version; Send to ClickUp is its own confirmed dialog naming destination and assets |
| Save as preference, not automatic; proposed wording; campaign or client scope | A standing-sounding instruction or rejection reason produces a non-blocking offer; the wording is editable; Campaign preference / Lasting client rule / Don't save |
| Job status without invented percentages; retry, cancel | Jobs view: stage, asset, state, attempts, elapsed; cancel notes the in-flight call may still cost |
| Read-only role | A read key reviews, compares and exports; no composer, locks or approvals |

## 2. Ad Lab canvas audit

Read from `docs/index.html` (`alCanvasRender`, `alStageBind`, `alPropsRender`, `alExport`, `AL_FONTS`).

- **Document model.** Layers of three types (text, image, shape) positioned in percentages of the stage, rotation, opacity; text carries size as a percentage of stage width, weight, colour, plate, alignment and one of three families. This is a sound, format-independent base for the Studio's layout document.
- **Fonts.** Three app families (Bricolage Grotesque, Instrument Sans, Spline Sans Mono), not the client kit's display and body fonts. The Studio needs kit fonts loaded as web fonts with fallbacks recorded in the version.
- **Wrapping and export fidelity.** On screen the browser wraps text; on export `alExport` re-wraps with `measureText` on a canvas at native size. The two can disagree at line breaks, so a preview is not a guarantee of the export. The Studio should render the preview from the same layout engine as the export (one canvas renderer, or one SVG-to-PNG path), and store the export it produced.
- **Missing checks.** No overflow detection, no safe areas for platform UI, no minimum type size, no logo proportion guard. All four are needed for the "long headline must not silently shrink" requirement.
- **Interaction.** Pointer drag, resize and rotate with centre snapping; layer order, delete, properties. Keyboard operation is absent; the Studio needs arrow-key nudging and focusable layers.
- **Reuse decision.** Reuse the document model and the pointer interactions as the Studio's layout editor; replace the renderer with one engine used for preview and export; add the checks. Ad Lab keeps its entry point and its own state; the shared editor becomes a component both call.

## 3. Durable jobs

The constraint: a Worker request may run long while the client is connected, but work continued after the response lives about thirty seconds; the cron tick has minutes. The account's Cloudflare Workflows and Queues availability was not checked from the sandbox (no egress); the deploy script preserves bindings but adding a Workflow or Queue binding is a one-time dashboard change.

**Baseline (no new bindings).** A `studio_jobs` table in D1: `id, project, asset, stage, input_version, state (queued|running|done|failed|cancelled), attempts, lease_until, idempotency_key (unique), progress, cost, result, error, created, updated`. Stages: `extract`, `direct`, `copy`, `render`, `export`. A `POST /studio/job` with an idempotency key returns the existing job on repeat. Short stages (a text revision, a hand edit) run synchronously inside the request. Long stages are claimed by a runner with an atomic lease (`UPDATE ... WHERE state='queued' AND lease_until<now`), run from two places: the cron tick every 30 minutes for anything queued, and the browser's own `POST /studio/job/step {id}` which advances one stage synchronously while the tab is open and the lease is free. A terminated runner leaves an expired lease, which the next runner claims. Bounded retries (three for transient, none for invalid input or unavailable models). A stale result cannot overwrite a newer version: the write checks `input_version` is still the asset's current version and otherwise files the result as a branch. This is the pattern the sentiment and narrative work already proved.

**Upgrade.** Cloudflare Workflows, once bound, replace the cron runner with durable steps and built-in retries; the job table and routes stay as the contract, so the switch is internal. Recommendation: build the baseline in Phase 1, evaluate Workflows during Phase 2 against the live account.

## 4. Data model

D1 `studio_projects`, `studio_sources`, `studio_references`, `studio_directions`, `studio_assets`, `studio_versions`, `studio_context`, `studio_jobs`, `studio_approvals`, `studio_events`; R2 `studio/<project>/...` for originals, backgrounds, layout snapshots, export bundles; KV as cache only. Versions immutable; `restore` writes a new version with `restored_from`. Optimistic concurrency via a `revision` column on project and asset, checked on every write; on conflict the write is refused and both edits are shown. Namespace is stored on the project and enforced server-side for every child row; no request parameter can widen it.

## 5. Migration

Read-only adapters present `release_packs` and `content_sets` as projects (kind `legacy`). First edit imports explicitly and idempotently (`imported_from` unique). Flattened tiles stay flattened until rebuilt. KV sessions: `GET /studio/inventory` (Phase 1) lists `imgsess_*` keys with any client recorded in the document; import validates ownership; expired sessions are reported as not recoverable. `tools/studio-inventory.py` counts packs and sets per client today through the existing routes.

## 6. Model evaluation plan

Candidates: Opus 5.5 and Sonnet 5.5 for the creative stages (brief, directions, copy, critique), Sonnet 5.5 for extraction and adaptation, Gemini 3 Pro Image for rendering, Gemini 3.6 Flash for description. Identifiers are verified at deploy by `GET /studio/models`, which lists what the worker's keys can reach; nothing is hard-coded as fact. Evaluation set: eight briefs across two clients built from synthetic fixtures in the repo plus, privately, three real MCA packs already approved. Scored by two reviewers on brand adherence (rules applied, checked against output), factual accuracy against the ledger, copy quality, instruction following, revision precision, image fidelity to references, latency and measured cost per approved deliverable. Cost-bounded: a `STUDIO_DAILY_CALLS` budget and a per-job limit; the live evaluation needs a separately authorised allowance.

## 7. First-release scope (proposed, for decision 1)

Channels: LinkedIn, Facebook, Instagram, X. Formats: 1:1, 4:5, 9:16, 16:9, matching the current Release Desk and Ad Lab. Layout families: the teal fact panel (HOOF), the gold panel (national), a plain photographic panel. Deferred: TikTok, Reddit, YouTube, Spotify and email as copy-only channels (already in the Content Desk specs, kept), video, co-editing, portals, publishing.

## 8. Estimate (after the prototype)

Phase 1 four to five days; Phase 2 five to six; Phase 3 four to five; Phase 4 three to four. Seventeen to twenty working days, each phase shipped behind the existing views until Phase 4 retires the entry points. The estimate assumes the baseline job design; Workflows would add a day to Phase 2 and remove the cron runner.

## 9. Phases 1 and 2: what was built and what was decided

**Phase 1** put the durable ground under the prototype: projects that own every child row (the namespace a request supplies is never trusted), immutable versions with `restoreFrom`, optimistic concurrency by `revision`, locks, approvals by content signature, the job table with atomic leases, idempotency keys, bounded retries and the stale-result branch, read-only legacy adapters and idempotent import, `/studio/models` and the build id on `/engine/status`.

**Phase 2** is the production journey on that ground, with the models chosen by role and checked rather than assumed:

- **Models.** `CREATIVE_MODEL` (default `claude-opus-5-5`) for directions and copy; `EXTRACT_MODEL` (default `claude-sonnet-5-5`) for the ledger. `stClaude()` sends the 5.x models adaptive thinking and an effort level (`STUDIO_EFFORT`), and repeats a call plain if a deployment answers 400 to those fields, so an API change cannot stall production. Every call counts against `STUDIO_DAILY_CALLS` (default 200, KV `studio_calls_<day>`); an exhausted budget or an account spend limit fails the stage with the reason and no retry. Reachability is `GET /studio/models`; quality is the evaluation in section 6, still to be run live.
- **The ledger.** `extract` runs a rule pass (every figure with its unit and sentence, every quotation with its speaker) and, with a key, the model pass; the model's claims are verified against the passages (a figure must appear in the passage it names, a quotation must be verbatim) and kept but marked `unverified` when the source does not carry them. A brief is proposed only into empty fields and the assumption is recorded.
- **Directions and copy.** `direct` asks for two or three directions citing ledger ids (unknown ids dropped, near-duplicates flagged); `copy` writes one piece per channel from the chosen direction, the brief, the ledger, the kit block, the shelf examples and the learned corrections (`copy` and `tiles`), then checks every piece deterministically: matches / differs (value or unit, with what the source says) / unsupported / approved fact / banned term (negation-aware) / over the limit / hashtags / overflow at the format. Checks are recomputed on every hand edit. "Matches source" is never called verified.
- **Compositions.** The layout document is the Ad Lab layer model in per cent of the stage: a panel (teal for Hands Off Our Fuel, gold for the national campaign, plain otherwise, or the kit's primary), headline, support, CTA and the logo as an exact image layer from the brand kit. `docs/studio-render.js` is the one renderer: the preview canvas and the export PNG are the same function at different widths. A text or layout change is a version with the same image and no image-model call; a background is a `render` job per asset, queued by the copy stage with an idempotency key and run by the browser's step loop or the cron.
- **Export.** The export stage takes exactly the versions whose approvals stand (copy for copy-only assets, copy and design otherwise), writes the manifest and a copy sheet to R2, references the browser-rendered PNG saved through `/studio/render/save`, and sends nothing anywhere; the bundle downloads as a zip built in the browser. ClickUp is a separate, confirmed dialog.
- **Not in Phase 2, by design.** Direction by instruction (revise, alternatives, adapt to a channel, regenerate on request) is Phase 3; the composer records a note to the team meanwhile and says so. The layer editor UI beyond headline size is Phase 4. Rebuilding a flattened legacy tile as a composition is later.
- **Harnesses.** `tests/studio-p2-worker.mjs` (11 cases, one per acceptance line above) and `tests/studio-browser.mjs` (11 cases, the journey in a real browser through the worker module in-process).

## 10. Phases 3 and 4: direction, and one entry point

- **Direction is one decision per instruction.** The model is asked first what the instruction is - a text change, a layout change, alternatives, a new image, an adaptation, or a question - and the worker applies only that. Text and layout changes are versions with no render; alternatives are offered and applied only when chosen; a new image is proposed with its steps and runs only on confirmation, one render job per asset by an idempotent key tied to the proposal; an adaptation reuses the image. Locked fields are never written and are named in the reply. An ambiguous pronoun aimed at the set is asked about before the model is called.
- **Remember is a question, and campaign scope is real.** A standing preference the model detects rides on the event as an offer; nothing is saved until the team answers campaign, client or no. A campaign preference is an `engine_fixes` row whose source carries the campaign id, and every reader of the rules (the Studio, the Content Desk routes that remain, the Release Desk composer) filters such rules to the campaign at hand. Approve and reject file WIN and LOSS exemplars, as the proposal asked.
- **One entry point.** The Release Desk and Content Desk are intake presets of the Studio; their nav buttons are gone and their sections stay only so the redirect and their routes keep working. The Sentinel drafts into the Studio. The Client Central Studio tab is the Studio. Ad Lab keeps its tab, as decided.
- **The Client panel** reuses the Content Desk's voice profile editor and adds a Learned table that shows scope (campaign, client, every client) with switch off and delete. **The layout editor** overlays the layers on the same renderer used for preview and export: drag, resize, keyboard nudging, saved as a layout version.
- **KV sessions** import as flattened artwork with the images copied to R2, once, and only when the session recorded the client and still holds images.
- **The golden set** is `tools/studio-golden.py`: cases and baselines live outside the repo; a run re-produces every case with renders off and exits non-zero on any change in copy, checks or context counts. It spends model calls and is meant to run before a prompt or model change ships.
- **Not done, stated.** Live model quality has still not been measured (section 6): the sandbox has no egress, and the evaluation needs an authorised allowance. Rebuilding a flattened legacy tile as an editable composition is not built. The Release Desk's tile-pack renderer (text painted into the image) is untouched and unreachable from the nav; the Studio's compositions are the way forward.

## 11. The re-render area as an art director

The re-render box was an image button: a description in, a photograph out, and a skate park behind a fuel tax credit tile when the description was thin. It is now an art director's desk. Feedback on an asset goes to the creative model with the artwork itself attached, and the answer is a critique and three or four distinct directions, each a deterministic layout variant the renderer previews on the current photograph before anything is applied: a larger panel with a stronger hierarchy, a compact container, a translucent panel, no box over a darkened image, a gradient overlay, a split field. Every card says what it keeps and what it changes, what it rests on (a stated brand rule, a recorded preference, or the model's inference), what the brief and the kit do not give, whether it needs a new photograph, and what that costs. Applying a card is a layout version with no render; a render is queued only when the card needs a photograph and the team asks for it, with a prompt grounded in the words on the tile and barred from unrelated scenes. Layers can be hidden and locked one by one, and locked layers keep their place through every direction. The supplied Minerals Council logo goes into the kit as a file through `tools/brand-logo.py` and is placed exactly, only on that client's work.

## 12. Design, not a template: how the art director now works

The compositions were one geometry: a panel in the lower third, white type, logo bottom right, and a different photograph each time. That treatment stays as the house default, but it is now one point in a vocabulary the models fill in and the layout engine draws.

**The design spec.** Every composition carries `layout.design`: a concept and objective; an image brief (keep the photograph, or subject, setting, framing, lighting, mood and where the subject sits); a composition (style `panel` / `translucent` / `none` / `gradient` / `split` / `typographic`, the zone the words occupy, how much they cover); type alignment and a running headline-size delta; the panel fill and opacity; the logo corner (including inside the panel); the CTA as a button or as text. `stLayoutFromSpec` turns a spec into layers for any format - the gradient darkens from the zone's edge, a split gives the photograph its own region (`layout.image`) and crops it there, a typography-led tile fills the stage with the brand colour and shows a small photograph in the opposite corner - and type scales with the column and steps down until the stack fits the zone; when the words are simply too long the boxes stay bounded by the zone so the fit check flags the overflow rather than hiding it. Locked and hidden layers carry through by role. The old entry (`stLayout`) builds a spec from its arguments, so first production and adaptation take the same path, and the creative team may now give each piece its own composition at production.

**References reach the models.** A reference uploaded to a project is read by a vision pass (the extraction model, one call) into typography, colour relationships and palette, hierarchy, composition, image treatment, panels, spacing, logo treatment, the words on it and takeaways, stored on the row; a reference the model cannot describe is stored as the limitation and shown as "not analysed" with a retry. `stRefBundle` ranks references by purpose (approved, brand, composition, typography, mood, imagery, inspiration), attaches the strongest as images beside the artwork, and tells the model how to read each purpose: brand and approved references are constraints, an approved layout is an example with room for variation unless the note says mandatory, the others speak to their one respect, inspiration lends nothing exact. The client's catalogued artwork (`engine_art`, that client only) rides along. The concepts, revise, copy, direct and suggestion prompts all receive this.

**Distinct alternatives, combinable.** "Come up with a better creative" or "Give me different variations" returns a critique and three or four directions that differ in composition, each a spec laid out for the asset's format and previewed on the current photograph, with what it draws on (a named reference, a rule, a recorded preference, an inference). At least one keeps the photograph; at most two need a new one. A card applies as a layout version; its layout can be applied with the photograph of another card (`imageFrom`), and the render prompt then describes the photograph for that composition's quiet zone rather than a fixed lower third.

**Combined directions.** The revise stage gained the kind `design`: "use a split layout and create a wider photograph" is one answer - the composition is applied now as a layout version on the current image, and the photograph is proposed through the existing confirmation with the affected assets and the render count; a design that needs no photograph spends nothing.

**Suggested next directions.** `POST /studio/suggest {asset}` asks the extraction model, with the tile, its words, the brief, the kit, the references and the recent feedback, for three design suggestions and three photograph suggestions, each specific and ready to send; cached on the asset's version, its references and the last event, refreshed on demand. In the Studio the design suggestions sit beside the Creative Partner and fill the composer as editable text, the photograph suggestions sit inside the re-render controls and fill its description.

**Verified** in `tests/studio-p6-worker.mjs`, the suggestions and export-equals-preview case in the browser harness, and `tests/studio-variations-demo.mjs`, which draws the house default and four directions for one message onto one sheet.

## 13. Design beyond the preset: the concept decides the medium

The comparison sheet in section 12 proved layout mechanics. This slice removes the assumption behind them: that every creative is a photograph with words arranged into one of a few presets.

**The plan.** A concept now arrives as a plan: a medium (cinematic or documentary photography, editorial design, surreal compositing, cutout imagery, collage, illustration, diagram, infographic, typography-led artwork, or a carousel), an approach, image regions each with its own instructions and references, free elements in per cent of the stage (text groups with emphasis, rules, shapes, overlays, gradients, rotation), a stage colour or gradient, and frames for a carousel. The normaliser keeps everything the renderer can draw and names what it cannot in `unsupported`, which the cards show as "cannot draw" rather than quietly falling back to a panel. The presets of section 12 remain starting points inside this vocabulary.

**Two honest approaches.** *Editable composition*: the image model makes the imagery of each region and the shared renderer composes the words, shapes and marks as live layers; the finish comes from typography, hierarchy and layering, which the renderer now supports. *Full artwork*: the image model paints the whole designed piece, lettering included, from the exact approved words; the version is marked `artwork`, its baked roles are named, the fields are disabled with "in the artwork", and only the mark stays a live layer placed from its original file. Neither claims what it cannot deliver.

**Campaign identity is not content type.** Kit campaigns carry an identity note, a logo policy and a wordmark file. Hands Off Our Fuel tiles carry the HANDS OFF OUR FUEL wordmark and never the MCA logo; MCA campaigns carry the MCA logo; myth-busting is a format either can use. The marks are placed exactly, on preset and plan layouts alike.

**Three actions.** Refine this design keeps the idea and improves it in named ways. Explore variations develops three concepts that must differ in the drawn result, measured on medium, approach, image region and where the words and images sit, not on their names. Create a new design works independently of the cards: an instruction, the references to use, and what to retain (imagery, copy, composition); mandatory campaign requirements always carry forward; the panel and layout never do; the result is a fresh asset, or one asset per frame.

**Claude as the art director.** The concepts call runs Claude Opus 5.5 at high effort with the artwork, the chosen reference images, the brief, the audience, the message, the campaign identity, the approved facts and the recorded preferences, and requires a critique and an executable plan per concept.

**Gemini gets the whole plan.** Each region's brief is written in the medium's own terms, the universal "documentary realism, natural light" is gone, the reference images go to the image model with their roles spelled out, edits replay the conversation the image came from (the model's parts and thought signatures kept), 2K stays the default with 4K on request, and the model and resolution actually used, and any fallback, are recorded on the version and shown.

**Inspection.** After every render the art director reads the actual result for fidelity, hierarchy, readability, image relevance and campaign identity, lists the words it can read against the approved copy, and offers one correction, applied once from the thread and bounded to two rounds per line.

**Demonstration.** `tests/studio-plan-demo.mjs` draws the mechanics with synthetic imagery and says so on the sheet. The finished work, with the real models, comes from `tools/studio-showcase.py` against the live worker: the MCA myth opener and fact-response carousel, the HOOF myth / fact creative with its wordmark, and a fresh concept through Create a new design, saved before and after with the inspections and the facts about each render. The sandbox that builds AXIOM cannot reach the models, so that is where the quality is judged.

## 14. A production-quality, client-aware workflow (build studio-p8)

Reviewed baseline: commit 110a6f9, build studio-p7. This slice closes the gaps between the art-direction tools and a production line a client team can rely on.

**One pipeline from the brief.** First production now runs through the same plan engine as art direction. The creative team plans each channel at high effort with the reference pack attached; `stPlanNormalise` lays the plan out and `stPlanRenders` queues each region's imagery with the references it names, at the resolution the team chose. A piece that comes back with no plan, or a plan that places no words, falls back to the house composition and the version says so; it is never silent. A complete brief goes straight to production (the quick route); an open one still gets directions first.

**The brief is checked before anything is spent.** Objective, audience, message, action and deliverables are searchable, editable fields whose suggestions name their source: approved (the kit's own records), preference (a learned correction), previous brief, reference, or AI (only on request, one call). Design requirements sit in three bands, mandatory, preferred and open, each item with its source, and reach the model with it. `GET /studio/brief/check` lists the gaps: with more than one campaign the first is never assumed; a brief with no objective, no message, no source, no direction and no instruction has nothing to write from and stops production unless the team acknowledges the stated assumptions; a missing campaign mark is named as blocking approval. Assumptions are recorded on every version made from them.

**Identity is enforced on the server.** A campaign's logo policy is mandatory: a plan that asks for another mark is overruled and the layout says so. A mark the policy needs but that is not on file is never drawn, substituted or replaced by another campaign's; the composition is marked incomplete, a `mark_missing` check names it, design approval is refused (409) and export leaves it out. Mark placement is learned only from approved and brand references whose analysis describes a corner; otherwise the house default applies and the audit says so. `GET /studio/identity?ns=` (and `tools/studio-identity.py`) reports what is actually in R2 per campaign, the references by purpose, the observed placement, the recorded tile preferences and the gaps.

**References are a visible pack.** Each concept, and first production, sees a pack grouped as identity and marks, approved designs, composition and typography, imagery and mood, and inspiration, in one of three modes: recommended (another campaign's references excluded and named), chosen, or none. The event records what was attached as an image, what was read only by analysis, what was excluded and why, and what had no image to show. An original over the models' 4.5 MB limit is kept exactly; the browser prepares a smaller copy that stands in for it.

**Retain means retain.** Kept imagery, copy and composition hold in planning (the plan is rewritten to keep the current image; the model's headline is not taken) and again in application. Explore measures distinctness on the drawn result and sends look-alikes back once with the measure; a second failure is marked, not hidden.

**Gemini, honestly.** The size chosen on Generate reaches the render. An edit history is replayed only to the model that made it; a fallback model gets the current image attached instead and the version says so. The final image is the last non-thought image part. Regions rendered from the same version merge into the current version instead of branching. A cutout's PNG header is checked for transparency and an opaque one is named. Each image records the references given, the model asked and the model that answered, the size asked and made, the time and the usage.

**The inspection reads the finished tile.** Before an inspection runs, the browser (or `tools/studio-compose.mjs` from a Mac) draws the composition with the one renderer and saves it as that version's export; the inspector sees the composed tile, the complete text inventory (free text included), the marks that should and should not appear, and the sibling frames of a carousel. Without a composed export the event says it judged the imagery only. A correction aimed at an earlier version is refused unless the team chooses to apply it anyway; a ship verdict is an opinion and never an approval.

**The interface.** The intake asks for the campaign when the kit has several; the brief view carries the combos, the requirement bands, the check and the draft or final resolution; concept cards move through proposed or sketch, queued, generating, generated, reviewed, approved or failed, and show what was retained, whether the mark is missing and the reference pack with thumbnails; the asset view shows the family (carousel frames, master and adaptations), what the render actually was, and refuses design approval while incomplete; suggestions are grouped as design, type, copy and concepts with their basis, what changes, what stays and whether they cost a render; the client context shows the identity audit. Adaptation re-plans the master's own plan for the new format.

**Showing it.** `tools/studio-showcase.py` now prints its estimate and runs nothing paid without `--approve-budget N`, holds any render past the cap, composes every tile with the app renderer before the inspection, and builds an index that compares composed tiles and discloses model, resolution, references, fallbacks and what the inspection saw. The sandbox cannot reach the models, so the finished renders still come from the user's machine.

## 15. Typography, layout validation and production readiness (build studio-p9)

Reviewed baseline: commit 2174332, build studio-p8. The defect that started it: a HOOF tile whose three-line headline ("A new tax on the people who grow our food") ran into its support line, a blue wordmark that barely read on the dark scrim, and an inspection that answered ship while listing problems. The original asset was not retrievable from the build sandbox, so `tests/fixtures/studio-layouts.mjs` carries a labelled reconstruction read off the screenshot.

**Root cause.** The renderer wrapped by measuring but drew every text layer at its fixed position whatever height its lines took, collapsed explicit line breaks and never broke a long word; nothing compared one layer's real extent with another's. The worker's fit check (`stFit`) was a character-count estimate, blind to fonts and to collisions, and neither approval, export nor the inspection consulted it. The island drew before the web fonts had loaded and redrew only when the background or logo changed; a failed image load was cached as nothing. The house CTA box ignored the button's own padding. The inspection's verdict stood on its own.

**One measurement, one rule set.** `docs/studio-render.js` (renderer `studio-render/2`) lays out each text layer once (`layoutText`) for both drawing and measuring: lines, size, padding, and the space really occupied including highlight, underline and box emphasis and the rotated bounds. `measure()` reports every layer at the output size; `layoutRules()` judges the boxes - blocking: duplicate id, impossible geometry, overflow, a line wider than its box, type under 1.8% of the width, unreadable contrast, a collision between any two of words and marks (a declared `overlaps` exception covers that pair only), off the stage, the Instagram story interface; warnings: a broken word, small type, low contrast (4.5:1 for a wordmark), a font fallback; production-dependent: an unloaded mark, a sketch or missing imagery. The same function, byte for byte, runs in the worker between `RULES:BEGIN` and `RULES:END`. `ensureFonts()` loads and waits for every face the words use and reports, per role and weight, the family that actually drew; the compose tool reads the app's font link from `index.html` so the two cannot drift.

**Evidence the server keeps.** A browser (or `tools/studio-compose.mjs`) measures at the output size and posts the report and the PNG to `POST /studio/validation`. The worker never takes a client's verdict: `stValidationJudge` checks the report against the version (output size, every layer present, positions within 1.6 px, the number of displayed characters, the type size, a plausible line count, the mark file) and refuses a mismatch with 422; it then rebuilds the boxes and applies the shared rules itself. The row in `studio_validations` is tied to `stCompSig`: the displayed words, layout, imagery, mark files and their versions, fonts, format and stage. `GET /studio/readiness` reports three separate things - technical (not validated, stale, failed, passed), the art director's assessment, and human approval - and the reasons. A caption is posted beside the tile, so a caption-only version carries the evidence and the design approval; a change to any displayed word, or a new file for the campaign's mark, makes it stale.

**Gates.** Design approval needs a passing validation of exactly the current composition (409 `not_validated` / `validation_stale` / `validation_failed`); painted words in artwork mode need an inspection that read every one back; an inconsistent inspection needs a person's acknowledgement, recorded on the approval, and that acknowledgement never overrides a technical blocker. Export leaves out anything not technically passed for what it shows and records the validation, the imagery and the output size. A draft PNG can always be downloaded.

**Repair.** `STRender.repair()` makes the smallest geometric correction and never changes a word: boxes take the height their lines need, related blocks restack with explicit gaps, a column moves up clear of the safe bottom or a mark (never past what sits above it), panels and scrims refit, a crowded block widens into free space, a mark comes in from the edge in its own corner or moves to a free corner only when no approved reference fixes its placement, then bounded type steps (to 82%, above each role's readable minimum). A mark that reads badly takes the approved variant that measures best against what is actually behind it. Locked layers are never moved; when they make a fix impossible the answer names them; when geometry cannot fit the words it says how much shorter the copy would need to be and leaves the cutting to a person. The fix is saved as a layout version: no model, no render. The worker's 9:16 house layout now starts clear of the story interface.

**Inspection.** The art director sees the composed export, the deterministic issues of that tile, the whole text inventory (free text included), the painted words to read back and the campaign's marks. Findings carry a severity; a ship verdict with a blocking or material finding, unreadable or unapproved words, or a failing measurement is recorded as an inconsistent assessment. The inspection reads the export the current evidence points to.

**Words and figures.** Every displayed layer is checked, not just headline, support and CTA. A figure matches an approved fact of this campaign or a source passage, in the same unit and period; dollars are not cents, a dropped unit and a different year are differences; a pending fact or another campaign's fact is named as such; a number only in the brief or kit prose is unsupported. Suggested copy with an unsupported figure is flagged and never presented as a rule.

**Identity.** Campaign wordmarks are stored as approved variants side by side (`wordmarkVariant`, `wordmarkTone` light / dark / colour, `wordmarkDefault`) under immutable content-versioned keys, served by `/brand/wordmark?variant=&v=`; the logo has the same immutable versions. A composition carries the versioned src and the alternatives; repair and layout pick by measured contrast or by the ground. Nothing is redrawn. `tools/brand-logo.py --variant --tone --default`. HOOF's three supplied files (blue, white, black) are client assets and are uploaded by the team, not by the build.

**Stale and duplicate work.** A region render whose region has since been removed branches off the version it was asked for; a render that returns no image writes nothing; the same request is the same job.

**Proof.** `tests/studio-layout-browser.mjs` (64 checks in real Chromium, including the worker's own layouts in four formats) and `tests/studio-p9-worker.mjs` (14); before and after in `tests/shot-layout-repair.png`, synthetic and labelled so.

**Limits.** The live HOOF asset was not inspected; the reconstruction stands in. The worker trusts the measured boxes it is sent within its plausibility checks - it cannot run a font engine - so a full-role key could file a crafted report; the checks make an honest mistake impossible, not a deliberate forgery. Approvals recorded before this build will not stand after deploy for compositions (the design signature now includes the displayed words) and every composition needs one measurement, which the app files on opening.

## 16. Toward an agency-grade production platform: research, audit, plan, and the first slice (build studio-p10)

Reviewed baseline: commit 34efc4b (build studio-p9, merged to main 1 October 2026), plus the two fixes that followed: the resolution select now reaches every render path (a6a744e), and a request's size wins over the worker variable IMAGE_SIZE, which until then overrode every render (c1fb86a). Whether studio-p9 is deployed could not be checked from the build sandbox; the worker answers its build on `/engine/status`.

### 16.1 What the reference products show (and how sure we are)

The five pages named in the request could not be fetched: the sandbox's egress proxy refuses higgsfield.ai, runwayml.com and runway.com, and ai.google.dev as well. What follows comes from web-search excerpts of those vendors' own help and product pages, and is labelled by how sure it is.

- **Verified from the vendors' own pages (via search excerpts).** Runway Workflows are node graphs: nodes take inputs from other nodes, content types are colour coded, and workflows can be published as apps or endpoints. Runway References use up to three reference images per generation; a reference can be tagged with a name and recalled with @name in any prompt. Runway's Team plan gives a shared workspace where assets, references and Brand Kits live in shared projects, with pooled credits and frame-accurate comments. Higgsfield Marketing Studio starts from a product URL and a chosen format (product shots, UGC, ads, posters and others), with reusable, pinned avatars across campaigns. Gemini 3 Pro Image takes up to 14 reference images (Google: up to 6 object, 5 character and 3 style images), edits by semantic, text-described masking rather than a pixel mask, and makes interim "thought images" before the final one.
- **Third-party claims, not relied on.** Figures such as "94% text accuracy" or a "16-bit colour pipeline" come from review sites, not the vendors. A Google developer-forum thread reports `imageSize` being ignored by one SDK. Our worker sends `imageConfig.imageSize` over REST and now records the pixels it receives, so the question is answered by measurement, not belief.
- **Architectural inference, not knowledge.** Nothing here says how those products orchestrate models internally, and nothing is assumed about their APIs.
- **Our decisions, translated.**
  - Named, reusable references become the Brand Workspace: references with authority and scope, recalled by campaign.
  - Guided creation becomes the two routes: quick production and guided development.
  - Workflow graphs become recipes over a dependency graph that ordinary users never have to draw.
  - Team consistency becomes campaign-scoped memory with reviewed updates.
  - Semantic editing becomes instruction-led edits whose preservation is compared afterwards, since no pixel mask is available.

### 16.2 Audit of the Studio against the request

- **Already working and preserved:**
  - sourced brief combos with requirement bands and a check before spending (P8)
  - campaign identity enforcement and reference packs (P8)
  - free-form plans and diverse concepts: explore, refine and Create a new design (P7)
  - editable composition, full artwork and flattened legacy assets, kept distinct
  - retain controls, immutable versions and component approvals
  - durable jobs with leases, idempotency, the stale guard and budgets
  - the shared renderer, composed-tile inspection, and P9's measured validation, repair and server-enforced readiness (verified present on main)
- **Incomplete:**
  - brand knowledge was scattered across the kit, R2, references, engine_fixes and outcomes, with no provenance, authority or history in one place
  - wordmark variants had a back end but no interface, and the identity audit ignored them
  - a kit save without a new logo dropped the logo's version (fixed here)
  - nothing showed what a production actually used
  - strategy is folded into directions instead of standing as its own stage
  - the canvas lacks align, group, reorder, undo/redo, typography controls and safe-area guides
  - a campaign set is per-channel copy, not a planned sequence
- **Missing:**
  - client review: scoped, revocable and expiring sharing, comments, pinned annotations
  - delivery bundles per client
  - recipes and selective re-runs over a dependency graph
  - outcome metrics: time to first usable concept, revisions, cost per approved asset
  - a third-client demonstration

### 16.3 The plan, by dependency

1. **Phase 1: the ground.** P9 typography, validation and readiness (done). The Brand Workspace, brand readiness and "What the Studio used" (this slice). Next in this phase: the strategy stage as a structured brief document shared by every later stage.
2. **Phase 2: exploration and craft.**
   - Three directions by default with an exploration budget, a strategy rationale and a measured diversity score (P7's plan signature).
   - Board, Canvas, Copy and Review views.
   - The canvas: align, group, reorder, undo and redo, typography controls and safe-area guides.
   - Targeted refinement on a selected element, with preservation compared before and after.
3. **Phase 3: production at scale.**
   - Recipes over a dependency graph (brief, references, copy, imagery, composition, adaptations, review), re-running only what changed and keeping what is locked.
   - Campaign sequences with asset roles.
   - Agency review, then client review through scoped, revocable, expiring links with comments and pinned annotations.
   - Delivery bundles, and metrics with baselines measured first.

### 16.4 Delivered in this slice

- **The Brand Workspace** (`GET /brand/workspace?ns=&campaign=`, read role) assembles a client's knowledge, for the whole client or one campaign. Each item is normalised with:
  - **authority:** approved rule, reference observation, preference, project decision, or AI inference
  - **scope:** the whole client, or one campaign
  - **status:** active, proposed, retired, or outdated
  - **source:** where it came from

  It draws on the kit, the marks actually in R2, references across the client's projects, learned corrections, accepted and rejected work, catalogued artwork, and the new `brand_items` (`POST /brand/item`, `/brand/item/update`, `/brand/item/review`, full role). An AI inference is always a proposal and cannot be switched on as it stands. A proposal is kept with a chosen scope and authority, or dismissed with a reason. Every change is a revision with its reason (`/brand/item/history`).
- **Kit history.** Every kit save writes a revision in words with the kit as saved (`brand_revisions`, `GET /brand/revisions`). Logo uploads keep a version list. Re-uploading a wordmark variant keeps the earlier version in that variant's history, and every version stays under its own immutable key.
- **Readiness** (`brReadiness`), shown in the workspace and on the brief check, covers four things:
  - **Blocking:** a mark the campaign policy requires is not on file.
  - **Gaps:** only the unnamed single wordmark slot, no light-and-dark pair, no fonts, palette or voice, no identity note, no brand or approved reference, no observed placement, no approved facts, or proposals waiting.
  - **Conflicts:** both the single slot and named variants exist; a banned term sits inside approved knowledge; two approved facts disagree; a preference speaks of the client logo on a campaign that does not carry it.
  - **Review:** unanalysed references, facts naming an old year, pending facts.
- **The wordmark library in the page.** Named variants with tone, version, default and history are shown on a light and a dark ground. They are uploaded through the page with a name and a tone, and "make default" chooses between them. The old single slot is shown as what it is, never as a library. HOOF's three supplied files (blue, white, black) are uploaded by the team; the build never did.
- **Reviewed memory.** An approval or rejection whose reason runs to twelve characters or more becomes a proposed `accepted` or `rejected` item, with its project, asset and version. Nothing writes a learned rule from it until a person keeps it.
- **What the Studio used** (`GET /studio/used?asset=&version=`, read role; a panel on every asset). It names:
  - the version that made the words and plan, with its model and concept card
  - the version that rendered the imagery, with its model, size, pixels received, reference images and brief
  - hand edits since then
  - the reference pack: attached, read, left out and why
  - the learned rules applied, and whether they are still in force
  - the count of approved facts and banned terms
  - the kit revision in force
  - the marks with variant and version
  - the assumptions the brief proceeded on
- **Identity separation holds by construction.**
  - MCA work carries the MCA logo under the logo policy.
  - HOOF carries its own wordmark variants and never the MCA logo, and a preference that says otherwise is reported as a conflict.
  - A myth-busting format does not change which identity applies.
  - Another client's items, facts, references, marks and history never appear, and cannot be edited by naming another namespace.

### 16.5 Proof and limits

- **Tests:**
  - `tests/studio-p10-worker.mjs` (9): history, readiness, the variant library, authorities and scope, conflicts, items and reviews, proposals, isolation, used.
  - The P10 case in `tests/studio-browser.mjs` (19 cases in all): the Brand view, keeping a proposal, uploading a named variant through the page, the used panel.
  - `tests/studio-p9-worker.mjs` (15): adds size precedence and the cap.
  - Every earlier Studio suite still passes.
- **Not done in this slice:** the strategy stage, the canvas upgrade, recipes, client review, delivery and metrics (see 16.3).
- **Not measured:** the effect on creative quality. No real model was called; the demonstration with real models waits for an approved spending cap.

## 17. Client review (build studio-p11)

The second slice of the plan in s.16.3 is the agency-to-client loop.

**Sharing.** It is private by default and explicitly scoped:
- a link per review, naming the assets the client may see
- a random 256-bit token shown once and stored only as a hash
- optional expiry (7, 14 or 30 days, or none)
- withdrawal at any time
- a lockout for an address that guesses
- no AXIOM key and no storage URL ever reaches the client

**What the client sees.** Only work that is finished enough to judge: a composition appears once its current version has passed the technical validation, as exactly the export that would be delivered. A version in progress reads "in revision". Copy-only assets read as copy. The client never sees the thread, internal notes, checks, layouts, other assets or another client.

**What the client does.** The reviewer gives a name, comments (optionally pinned to a point on the tile), requests changes, or approves. Approval is only possible when the link allows it and the agency has approved the version itself, and it is of that exact version: a new version needs a new approval.

**The agency's side.** The agency sees every comment with its pin on the thread and in the Client review view. It resolves each comment by naming the version that addresses it (not an older one), or answers it without a change. The client then sees "addressed in version N".

**Delivery.** The manifest records the client's decision per asset and can be told to require it.

**Proof.**
- `tests/studio-p11-worker.mjs` (8) covers the token hash, the allow-list, pins, stale versions, approval order, resolution, the manifest, revocation, expiry, lockout and isolation.
- `tests/studio-review-browser.mjs` (5) runs both pages in Chromium: the page never sends an AXIOM key, a comment is pinned, the client approves, the agency resolves, the client sees the new version, and the link is withdrawn.

**Not yet.**
- Delivery bundles sent to the client.
- Reviewer identity beyond the name typed (an email one-time code would be the next step if needed).
- Comment threads with replies.

## 18. Strategy, exploration and the campaign sequence (build studio-p12)

The third slice of the plan in s.16.3 covers two routes into the work and three stages that make a campaign set a campaign.

**Routes.** The intake asks which route the work takes:
- **Quick production** is for a clear, approved brief and goes straight to production, as before.
- **Guided campaign development** reads the source, drafts a creative strategy, and proposes three directions. Nothing is produced until someone chooses.

**Creative strategy.** The strategy is one structured document on the brief:
- the communication problem
- the audience: who they are, what they believe now, what the work wants them to believe, and the insight
- the campaign idea and the proposition
- proof, limited to ledger claims the project actually holds
- tone and what to avoid
- risks
- how the team will judge it, as signals rather than forecasts
- the questions still open

The model drafts it as a proposal; the team edits it and confirms it. Every later stage reads it: directions, the sequence, copy and concepts.

**Exploration.** Directions take an exploration budget of one to five, three by default. Each direction carries:
- its idea and copy approach
- medium, composition, typography and colour
- the references it draws on
- a production plan and the images it would need

The set's diversity is measured (1 minus the mean overlap between directions, with a penalty for sharing a medium). A look-alike is flagged rather than presented as new.

**Sequence.** A campaign set is planned as one argument told in order. Each asset has a role, a channel and format, a day, a purpose and its relation to the idea. Every item is made as an editable composition in its own family with no image spent; imagery is asked for per asset when the team wants it.

**Proof.** `tests/studio-p12-worker.mjs` (5) covers:
- the strategy drafted, then confirmed and read downstream
- the budget, the new direction fields and the diversity score
- an ordered sequence made with no render
- the brief kept whole

The guided case in `tests/studio-browser.mjs` runs the same journey in the page.

**Not yet.** The canvas upgrade (align, group, reorder, undo, typography controls, guides), recipes with selective re-runs, and outcome metrics.

## 19. The canvas, Board and Copy deck (build studio-p13)

The fourth slice brings the professional design workspace from s.16.3, Phase 2.

**The canvas.** The layout editor is now a canvas:
- **Undo and redo:** every finished gesture or command is one step, from buttons or the keyboard.
- **Selection:** several layers at once (Shift-click).
- **Align and distribute:** to the selection's bounds, or to the stage margin for one layer.
- **Paint order:** for the whole selection, keeping its internal order.
- **Groups:** grouped layers move together.
- **Typography:** size, weight, alignment, tracking, colour and emphasis for the text layer last clicked, even inside a group.
- **Safe-area guides:** the 3% margin, and the story interface hatched on a 9:16 Instagram tile.
- **Keyboard:** nudges move the selection.

It measures the working layout with the same `validate()` the readiness uses, at the output size, outlining any layer that blocks. A save is one layout version with no render, and the version then goes through technical validation like any other.

**Board and Copy deck.** Board shows the whole project by family, each asset drawn by the renderer with where it stands. Copy deck holds every word in the project in one table, editable in place; each edit is a text version checked against the ledger, the facts and the banned terms.

**Views.** Board, the asset's canvas, the Copy deck and Client review are the four views the request named. Technical job logs stay under Jobs, out of the creative path.

**Not yet:**
- recipes with selective re-runs (s.20), and outcome metrics
- image editing on a selected region, which needs Gemini's semantic (text-described) masking, with preservation compared afterwards

## 20. Recipes, impact and usage (build studio-p14)

The fifth slice is s.16.3, Phase 3: dependable production without a node graph.

**Recipes.** A recipe is a list of stages in order, saved for a client or for one of its campaigns. Four come built in: a guided campaign (strategy, then three directions), release to a coordinated set (read the latest source, then write and lay out a piece per channel), strategy then a four-asset sequence with no images, and deliver what the client approved. A step may name `$latestSource` or `$briefChannels` and the project fills it in.

**Cost first.** The estimate comes before the run: model calls (counting one inspection per image), images, and the size from the brief. It is an estimate, and says so: a plan with several image regions renders more. A recipe that renders is refused without `confirm`, and the Studio asks in words ("would generate about 4 images and 6 model calls") before sending it. Usage afterwards is counted from the jobs that ran, not from the estimate, so the two can be compared.

**Chains that fail honestly.** Each step is a durable job that names the step before it. It is not claimed until that one is done. If the upstream fails or is cancelled, the step fails as `upstream_failed` and is not retried, so nothing runs on a broken input. The browser leaves a waiting step for the next round, and the cron finishes a chain when the tab closes.

**Impact: selective re-runs.** The Production view lists what an upstream change made stale, asset by asset, with the remedy and whether it costs anything:
- **Kit changed** (facts, banned terms, standing rules or voice revised after the words were written): re-check, free. The checks are recomputed against today's kit, and a rewrite is offered only if they now flag something.
- **Strategy confirmed later:** revise, one model call.
- **Master changed** (an adaptation's master has a newer version): re-adapt, one model call.
- **Measurement stale:** open the asset to measure it again, free.
- **Client approved an earlier version:** share again, free.

Locked fields are named beside each asset, and the paid remedies keep them.

**Proof.** `tests/studio-p14-worker.mjs` covers estimate, confirm, chained claiming, upstream failure, impact and usage. The P14 case in the browser harness covers the kit-change re-check with no model call, the confirm on a rendering recipe (dismissing it starts nothing), and a two-step recipe running in order with no image.

**Not yet:**
- outcome metrics with baselines (s.21)
- the six-step demonstration
- region editing through Gemini's semantic masking

## 21. Outcome metrics against a baseline (build studio-p15)

The request asked for metrics with baselines and no fake certainty. Each figure is a count over rows the Studio already records. Nothing is a model's impression, and nothing is estimated.

**What is measured, per client and window:**

| Measure | Counted from |
|---|---|
| Time to first draft | project created to its first version |
| Time to a validated composition | project created to the first validation with `ok=1` |
| Time to first approval | project created to the first agency approval |
| Versions per approved asset | versions up to the standing approval (copy, and design unless copy only) |
| Spend per approved asset | finished model calls and images over fully approved assets |
| Constraint adherence | current versions with no figure that differs, nothing unsupported, no banned term, no missing mandatory mark |
| Technical validation passed | latest validation of each current composition |
| Rejections and client decisions | agency rejections; client changes asked and approvals |

**Baselines.**
- **The same client's previous window** of the same length.
- **The Release and Content Desks** over the same window, measured the same way where they recorded something: first Approve, revisions per content set, figure and banned-term flags.

Where the desks recorded nothing, the table says "not recorded", not zero. They never measured a composition, never kept versions of a tile, never counted spend per pack and had no client review.

**Reading it.** Every median carries its n. A project without the event is left out of the median, not counted as zero. Small numbers are small numbers.

**Isolation, audited.** Every rule, reference and mark recorded on the client's current versions is read back and checked against the client. Recommended references and wordmarks are also checked against the asset's campaign, so an MCA tile carrying an AEP rule, an AEP logo or the national wordmark on a HOOF asset is named.

**Proof.** `tests/studio-p15-worker.mjs` builds two windows and the desks' rows and checks each figure. It also checks the wall between clients, and that the audit names a planted rule, logo and wordmark. The P15 browser case reads the panel.

**Limits.** Until the deployed Studio has run real projects, these metrics describe test data. The first honest reading comes after a few weeks of real work. Comparisons with the desks are fair only for approval time, revisions and figure and banned-term adherence.

**First-pass quality** (added with s.22) counts two things: compositions whose first technical measurement passed before any repair or edit, and fully approved assets approved at their first version.

## 22. The demonstration (tools/studio-demo.py)

The request asked for a boss-ready demonstration in six steps. `tools/studio-demo.py` runs them on the live worker and writes one page of evidence. Every sentence on the page is what the worker recorded, not a description of what it would do.

1. **A brief with visible campaign knowledge and references.** The workspace's knowledge counts by authority, the campaign's mark policy, the references, and the gaps before anything is spent.
2. **Three genuinely different directions,** each with its medium, and the measured diversity between them.
3. **A selected concept refined without unnecessary regeneration.** Production from the chosen direction, then a refine card applied as a layout version on the same imagery. The page states that the refinement made no image call.
4. **A coordinated campaign set.** The master is adapted for the other channels, with each format re-composed from the master's plan.
5. **A client comment resolved in a new version.** A private, expiring review link; the client's pinned comment; a text edit (no model call); the comment marked as addressed in that version.
6. **Version-specific approval and a clean delivery bundle.** The agency approves copy and design, then the client approves the same version. The export takes only what the client approved, and the bundle (manifest, copy sheet, composed PNG) is downloaded.

**Cases.**
- **HOOF:** MCA's Hands Off Our Fuel campaign, carrying its wordmark.
- **MCA national:** carries the MCA logo.
- **A third, synthetic client:** "Harbourline Ferries - SYNTHETIC DEMO CLIENT", with an invented kit, facts, a flat placeholder logo and a swatch reference, all labelled synthetic. Its kit is written only into an empty namespace or over itself, never over a real client's.

After the cases, the page shows every mark on every composed asset, checked against its case, and the isolation audit for each namespace.

**Spending.** Nothing runs without `--approve-calls`: without it the tool prints the estimate (about five model calls per case) and stops. Images need `--approve-renders`, which defaults to 0. With no images, the demonstration chooses the typographic direction, so all six steps complete with nothing generated, and the page says so. With images approved, renders run up to the cap, each followed by one inspection, and anything beyond the cap is held.

**What the test proves.** `tests/studio-demo-test.mjs` runs the tool against the worker module, with stub models and the real compose tool in Chromium. It checks:
- all six steps for all three cases
- the refinement made no image call
- the bundle holds the client-approved version and its client decision
- every mark is the case's own, and the isolation audit is clean
- no image was generated
- the synthetic kit refuses to overwrite a kit that is not its own

The first run of the test caught a real issue: the synthetic navy logo was unreadable on its navy ground. The validator blocked sharing until it was changed.

**Not shown:** whether the work is good. With stub models, the words and layouts are placeholders. The real demonstration is the same command on the Mac against the deployed worker, with an approved call budget.

## 23. Editing the imagery by area, with preservation measured (build studio-p17)

The request asked to "verify provider support for masks, editing and preservation before implementing", and to disclose and measure where preservation cannot be guaranteed.

**What the provider supports.** Gemini's image models edit by semantic, text-described masking: the area is described in words. There is no pixel mask to send, so nothing guarantees that the rest of the image holds. This comes from Google's own documentation, read through search excerpts (s.16.1), not first-hand.

**What was built.** An area edit is a render job on the current image, of one of three kinds:
- **A marked area.** The rectangle is said in words and in per cent ("the upper right of the image, from 60% to 95% across...").
- **A new background, keeping the subject.**
- **A restyle, keeping the content.**

The prompt asks for everything else to stay as it is and for no text or logos. The current image is attached. The version records the edit, the version it came from and the limit. The words and marks are layers, and an image edit never touches them. An edit with no image or no instruction fails before any call.

**Measured, not promised.** When the edited version arrives, the browser draws it and its source at 160 px. It measures:
- the mean change outside the area
- the mean change inside the area
- the share of pixels outside the area that moved visibly

The worker files a verdict:
- **held:** outside under 2%, and under 3% of pixels moved
- **drifted:** look before approving
- **changed:** compare the versions before using it

It also warns when almost nothing changed inside the area. A background swap or restyle is recorded as measured, since the whole frame is meant to change, and a person judges whether the subject held. The card on the asset links to the side-by-side compare.

**Already in place from earlier phases:**
- **Panel size, opacity and placement, and removing the panel:** concepts and the layout editor (P6-P7, P13)
- **Replacing a mark with another approved variant:** P9's wordmark variants

**Not built:** a dedicated crop and negative-space control. Moving the photograph's focal region in a composition works only through split layouts and the layout editor.

**Proof:**
- `tests/studio-p17-worker.mjs` (5) covers the prompt, the record, the clamp, nothing spent on a bad edit, the verdicts and the baseline rule.
- The P17 browser case covers marking an area by keyboard, one image call, words untouched, the preservation card and the compare.

**Not proven:** how well Gemini actually holds the rest of a real photograph. The stub returns the same image. The first real edits on the Mac will show what the verdicts look like in practice, and the thresholds may need tuning against them.

## 24. Report: implemented, simulated, tested, unverified

This closes the request "Upgrade AXIOM Creative Studio into an agency-grade creative production platform" (builds studio-p10 to studio-p17, on top of P9). Everything is on the branch. Nothing has been deployed, merged or spent.

### Implemented, by the request's own headings

| Request | Where | State |
|---|---|---|
| Preserve the baseline (combos, identity, reference packs, plans, modes, retain, versions, approvals, renderer, inspection, budgets, Create a new design) | every earlier suite re-run each slice | kept, all suites pass |
| One journey, quick and guided routes, searchable free-typed fields, requirement bands | intake routes (P12), brief combos and bands (P8) | built |
| Campaign sets planned as a sequence | `sequence` stage, Sequence view (P12) | built |
| Brand Workspace: provenance, scope, status, history; rules vs observations, preferences, decisions, inferences; reviewed memory; "What the Studio used" | P10 | built |
| HOOF blue, white and black wordmarks as versioned assets; marks never redrawn | variant library and upload (P9-P10); marks are exact image layers | built; **the three HOOF files are not uploaded** (the team's step) |
| Strategy, art direction, copy, design and production review as stages, Opus 5.5 for demanding work | strategy (P12), concepts (P6-P8), copy, layout, inspection (P7-P9); `CREATIVE_MODEL` defaults to `claude-opus-5-5` | built |
| Three directions by default, adjustable budget, visible difference, diversity measured | P12 (1-5, default 3; plan-signature distance) | built |
| Refine, explore, combine, new, keep | P6-P8 (combine = a card's layout with another card's photograph) | built |
| Board, Canvas, Copy, Review views | P13, P11 | built |
| Canvas: select, move, resize, align, group, reorder, lock, hide, undo, redo, compare, typography, safe areas, keyboard | P13 (compare from P2) | built |
| Editing: modify a region, new background, restyle | P17, measured for preservation | built |
| Editing: panel size, opacity, placement, removal; replace a mark with a variant | concepts and editor (P6-P7, P13); variants (P9) | built |
| Editing: crop and negative space | - | **not built** as its own control |
| Recipes without node graphs, dependencies, selective re-runs, durable jobs, estimated vs actual cost | P14 (impact names what is stale and the remedy; a person starts each re-run) | built; re-runs are proposed, not automatic |
| Validation, visual review, human approval of exact versions; "ship" cannot override a blocking fault | P9 | built |
| Client review: comments, pins, private, scoped, revocable, expiring links, audit, isolation | P11 | built |
| Usage by project without leaking | `/studio/usage` (P14), metrics per client (P15) | built |
| Asset rights and consent records; generated imagery never passed off as documentary | - | **not built** beyond the export manifest naming the model per image |
| Metrics: first usable concept time, first-pass quality, revisions, cost per approved asset, constraint adherence, isolation, with baselines first | P15-P16 | built; baselines are the previous window and the old desks |
| Boss-ready six-step demonstration, MCA/HOOF separation, a third client | `tools/studio-demo.py` (P16), synthetic client labelled as such | built |
| Motion and video | - | not attempted, as the request allowed |

### Simulated

- **Every model call in every test** is a stub: Claude's answers and Gemini's images are fixed fixtures. The tests prove the plumbing, the gates and the records, not the quality of the creative.
- **The third client** is invented ("Harbourline Ferries - SYNTHETIC DEMO CLIENT") and labelled wherever it appears.
- **Preservation in tests** compares a stub image with itself, so "held" is the expected answer there.

### Tested (all passing at studio-p17)

- **Worker harnesses:**

  | Harness | Tests |
  |---|---|
  | studio-worker | 15 |
  | p2 | 11 |
  | p3 | 11 |
  | p6 | 8 |
  | p7 | 6 |
  | p8 | 14 |
  | p9 | 15 |
  | p10 | 9 |
  | p11 | 8 |
  | p12 | 5 |
  | p14 | 4 |
  | p15 | 7 |
  | p17 | 5 |

- **Tools:**
  - studio-compose (7)
  - studio-showcase (10)
  - studio-demo (20)
- **Browser, in real Chromium:**
  - the Studio island (24 cases)
  - the client review page (5)
  - the renderer's layout and validation (64)
- The rest of the worker's harnesses (content, narratives, sentiment, sources, overview, social, artwork) still pass. The worker stays pure ASCII.
- The request's hard cases are covered:
  - long copy and overflow
  - delayed fonts and assets
  - failed jobs and upstream failure
  - stale versions and stale review links
  - baked artwork
  - adaptations
  - read and full roles
  - cross-client isolation
  - spend gates

### Unverified

- **Real models.** The sandbox has no egress, so no Claude or Gemini call was made. The quality of directions, copy, imagery, inspections and area edits is unjudged. The way to judge it is to run `tools/studio-demo.py` (with `--approve-calls`, and `--approve-renders` for images) and `tools/studio-showcase.py` on the Mac against the deployed worker.
- **Deployment.** The live worker is still on an older build. `tools/deploy-worker.sh` from the laptop ships studio-p17, and `/engine/status` will then report the build.
- **Fonts.** Tests draw with fallback fonts because Google Fonts is unreachable here. The validator reports fallbacks rather than hiding them.
- **Thresholds.** The preservation thresholds (2% / 6%) and the metric definitions are first settings, to be tuned against real edits and a few weeks of real projects.
- **Research.** Higgsfield and Runway were read only through search excerpts (s.16.1), and are labelled as such.

### Before using it with clients

1. Deploy the worker.
2. Upload the HOOF wordmark variants and the MCA logo through the Brand view, or with `tools/brand-logo.py`.
3. Run the demonstration with a small approved budget.
4. Look at the work.

## 25. What the first live run taught (build studio-p18)

The first live run of `tools/studio-demo.py` (HOOF and the synthetic client, 20 calls approved, no images) completed all six steps for the synthetic client. HOOF stopped at step 5, and both of its faults were real:

1. **The diagram direction planned image boxes it could never fill.** With no image approved, those boxes stay empty sketches, which correctly block delivery. Production and refinement now take `imagery: 'none'`. The planner is told, and the server enforces it: image regions are dropped, a photographic medium becomes typographic, and the ground takes the kit colour.
2. **The re-composed adaptations overflowed** at 1:1 and 16:9. The app already had the repair for this ("Fix layout (no render)"), but the demonstration composed tiles outside the app and only measured them. `tools/studio-compose.mjs --repair` now applies the same bounded repair first. The repair never changes a word and is saved as a layout version.

Both are covered by tests (`studio-p18-worker.mjs`, and the repair cases in `studio-compose-test.mjs`).


## 26. Freeform everywhere (build studio-p19)

Before P19, a plan could compose a tile freely only in first production and in concepts. Everything that came after (the Partner's revisions, adaptation, sequences, the fallback when no plan came back) went back to the house panel. Now every path keeps the composition a plan:

- **Focused edits by layer.** The revise stage gained the kind `layers`. The model sees every layer by its stable id (`stLayerList`) and answers with operations on named layers only (`stApplyLayerOps`).
  - Refused and named: a locked layer, the words of a copy role (words change through a text edit), a mark held by a mandatory placement rule, and removing a role or a mark.
  - The thread records what changed, what was left alone, and that no render was spent.
- **Redesign by plan.** The `design` kind answers with a whole plan.
  - The current photograph is kept unless an image is asked for, and locked layers are carried in place (`stCarryLocked`).
  - A plan that places no words is refused. The older preset spec is accepted only as a labelled fallback.
- **Adaptation from the master as it stands.** `stLayoutToPlan` turns the current layout back into a plan, hand edits included. `stPlanForFormat` rescales type and the mark for the new stage.
- **Sequences.** Each item carries its own plan. An item without one becomes a house layout labelled "not a bespoke design", with the reason.
- **Production.** One bounded REPLAN call asks for a missing plan. Only then is the house layout used, labelled as such on the version and the thread.
- **Mark placement.** `markPlace` (corner or x/y, width) is honoured unless a campaign `markRule {corner, mandatory, note}` holds the mark. The rule wins, and the plan's request is noted.
- **Split copy.** A headline split across layers (`part`) must reproduce the approved words exactly. Otherwise it is collapsed into one block (`stPartsReconcile`), at normalisation and again after any copy edit.
- **Artwork memory.** `stArtMemory` now offers only this campaign's work and work filed without a campaign. Other campaigns' rows are counted and left out, which closes the HOOF / national leak.

Harness: `tests/studio-p19-worker.mjs` (10).

## 27. Layouts from the same photograph and words; the editor's finer controls (build studio-p20)

- **Explore layouts (same image and copy)** is a fourth action beside Refine, Explore variations and Create a new design (concepts mode `layouts`).
  - The imagery and the approved words are bound whatever the request says.
  - `stPlanLayoutsOnly` keeps only the background region (the current image). It sets aside, and names:
    - new image regions;
    - painted lettering (the words stay live layers);
    - text elements whose words the version does not carry.
  - Each option is measured against the current layout as well as against the others. A look-alike is sent back once (REPLAN); the replacement stands or is marked.
  - Every option is "layout only, no render", and applying one appends a layout version with the same image and copy.
  - The model writes the why under `rationale`. The card shows how far each option draws from the current layout.
- **Framing.**
  - `layout.imageFocus` and region `focus` (`{x, y, zoom}`, normalised by `stFocus`) set the focal point and zoom of the cover crop.
  - The renderer draws them identically in preview and export, and they survive adaptation.
  - This is the "crop and negative space" control the P17 report listed as missing.
- **The editor.**
  - The corner resizes the text box and the words rewrap at the same size. A toggle restores scaling the type with the box.
  - Fields for X, Y, width and height on any unlocked layer; line height on text; opacity and fill on shapes.
  - Framing sliders for the photograph or a selected image region.
  - All of these save as one layout version, with no render.
- **Partner thread.** A focused edit shows what changed (layer and fields), what was left as it was, what was refused and why.
- **Fix.** Shape opacity kept one decimal and is now kept to two.

Harnesses: `tests/studio-p20-worker.mjs` (5), the P20 case in `tests/studio-browser.mjs`, and section 9 of `tests/studio-layout-browser.mjs` (framing, line height, box versus type).

## 28. What the models were told, and what they can do (build studio-p21)

- **Reference recipes.** `studio_references.recipe` holds, per component, whether to borrow it or leave it.
  - The components are typography, colour, composition, hierarchy, imagery, image treatment, panels, spacing, mark placement and copy tone.
  - An exclusion beats a borrow.
  - Excluding a component from a brand or approved reference is recorded as a conflict, because the kit's requirement still holds.
  - Set with `POST /studio/reference/recipe` (full role) or the References view.
  - The recipe rides on the reference's line in every prompt ("BORROW ONLY: ... DO NOT TAKE: ...").
  - Concepts name their influences (reference × component). One outside the recipe is marked on the card and in "What the Studio used".
- **Compiled instructions.** Every model call of a job is filed in R2 at `studio/<project>/compiled/<job>.json`, and the record never holds a key. `GET /studio/compiled?job=` (read role) returns it.
  - Language-model calls: the system and user text exactly as sent, the images by name and size, the model asked for and the one that answered, the effort, thinking, and a plain retry.
  - Image calls: the prompt text, the reference images by role, the image configuration (size asked, size used, capped), whether history was replayed, and `masks: false`.
  - The job's progress, the version's `image.meta.compiled` and "What the Studio used" point at it. The latter lists only the jobs that made what the version shows.
- **Capability registry.** `GET /studio/capabilities` (read role) states, per operation (plan, extract, inspect, render, compose), the model, what it takes, and what it cannot do. Among the things it cannot do:
  - pixel masks (area edits are described in words and measured afterwards);
  - guaranteed transparency;
  - editable painted lettering;
  - size control on the 2.5 fallback.

  It also says how each operation is shown to work. No model operation is claimed as verified on real output. The table sits in the Production view.
- **Fix.** The reference colour swatches passed `style` as a string, which crashed the References view for any analysed reference with a palette.

Harnesses: `tests/studio-p21-worker.mjs` (6), the P21 case in `tests/studio-browser.mjs`.

## 29. The inspection as a record a person can weigh; brand gaps as a request (build studio-p22)

- **Scores with reasons.** Each of fidelity, hierarchy, readability, relevance and identity carries the model's reason.
  - A score the model did not give is null ("not scored"). It used to become a quiet 3.
- **Bound to its version.** The inspection records the version id, its number and the composition signature.
  - Readiness now reports an inspection of an earlier version as `stale`, naming the version it saw. It used to report `none`.
  - The card shows:
    - "verdict: ship / fix / redo";
    - "round N of 2";
    - "of vN";
    - "composed tile" or "imagery only";
    - a stale chip when the asset has moved on;
    - each reason under the scores.
  - A ship verdict still approves nothing, and the third look on a corrected line is refused as bounded.
- **Brand gaps as a request for approved material.** `tools/studio-brand-gaps.py --ns <ns> --key` reads `/brand/workspace` for the client and each campaign.
  - It writes what to ask the client for: marks, colour versions, fonts, palette, voice, identity notes, approved designs, the placement rule, and approved facts with sources.
  - Lines that stop a composition are marked NEEDED BEFORE PRODUCTION. Contradictions are marked PLEASE CONFIRM.
  - With `--out` it writes `requests/brand-requests-<ns>.md`. That folder is gitignored.
  - `--analyse --approve-calls N` analyses unanalysed references, at most N model calls. Without a budget it spends nothing and says how many are waiting.

Harnesses: `tests/studio-p22-worker.mjs` (4), `tests/studio-brand-gaps-test.mjs` (10), and the inspection assertions in `tests/studio-browser.mjs`.

### 29a. From the first live render

The first live HOOF render showed two faults:
- the default blue wordmark sat on an orange road at 1.28:1;
- a pale label sat on the sky at 2.15:1.

The variant swap existed, but only inside "Fix layout", and that button was hidden for the worst case (`mark_unreadable`).

Now:
- **The mark.** The asset view swaps an unreadable mark for its best approved variant on its own (`STRender.markVariants`), as a layout version with no render. A locked mark or a locked layout is left alone.
- **The words.** `repair()` makes words readable by colour first, then with a backing plate. The words, their place and their size never change.
  - Unreadable words are always fixed.
  - Merely low-contrast words are fixed only when someone presses Fix, so a deliberate brand colour such as a gold kicker is not changed on its own.

## 30. Report for the professional-platform request (builds studio-p19 to studio-p22)

All work is on `claude/peaceful-gates-g1t4ss`. Nothing in P19 to P22 is deployed or merged, no paid call was made, and nothing was approved on anyone's behalf.

- **The live worker** was last reported at build p17. The frontend on `main` is at p18.
- **The attached twelve-module specification** did not reach this session. The work follows the modules as the request described them.

### Implemented and tested (stub models, real Chromium for the renderer and the page)

| Requirement | Where |
|---|---|
| Recheck brand records, surface gaps, ask for approved information | P10 workspace and readiness; P22 request tool |
| References analysed by an authorised operation, observations with source ids, observed layouts not mandatory | P6/P8 analysis (full role), P10 observations, s.12 purpose semantics; P22 budgeted analysis |
| MCA logo vs HOOF wordmark; colour version chosen by ground; marks never redrawn | P8-P10 policy and variants; marks are exact image layers |
| Campaign scoping of facts, references, preferences, rules; `stArtMemory` leak | P8-P10; P19 closed the art-memory leak |
| Distinct territories with bounded replan; four separate actions | P8 explore, P12 directions; P20 adds Explore layouts as the fourth action |
| Freeform composition throughout production, Partner, variations, sequence, adaptation; no silent house fallback | P19 |
| Partner positioning by stable layer id; mark geometry separate from mandatory identity | P19 |
| Editor: box vs type, position, size, font size, line height, tracking, alignment, spacing, panel opacity, framing; groups, locks, undo, parity | P13, P20 |
| Three layouts from the same photograph and copy, each with a why | P20 |
| Reference recipes and influence; capability registry; compiled instructions per operation; fallbacks disclosed | P21 |
| Validation at delivery size; cheapest repair; layout edits never render | P9, P18 |
| P17 is described-area editing, not masking: labelled, measured, masks not exposed | P17, P21 registry |
| Locks respected; protected areas compared; repair rounds bounded | P9, P17, P19 |
| Brief suggestions with sources; Partner suggestions with changes, keeps, render and cost | P8, P6 |
| Inspection: scores with reasons, verdict, round, composed vs imagery, version binding, stale | P22 |

### Deferred, as the request asked

- The execution, spending and client-access hardening workstream.
- Interface restyling.

### Unverified

- **Real-model output.** No Claude or Gemini call was made from this sandbox for P19 to P22. The quality of the plans, layouts, inspections and reasons is unjudged.
- **The rendered demonstration (items 1 to 7).** It needs:
  - an explicitly approved budget;
  - the worker deployed;
  - `tools/studio-demo.py` / `tools/studio-showcase.py` run from the Mac.
- **Pixel masks.** Not available from the image model this worker calls, so not exposed.

## 31. One workspace: the Studio as a production tool (build studio-p23)

### Diagnosis (before)

Inspected in Chromium at 1440 x 900, 1920 x 1080 and 390 x 844 on a seeded project (screenshots in
`tests/shots/before-*.png`, written by `tests/studio-shots.mjs before`), and traced control by control:

- **No single workflow.** Twelve views sat in one rail list (Brief, Sources, References, Directions, Board,
  Copy deck, Sequence, Production, Brand, Client review, Client context, Jobs) beside the assets. The
  five-step strip above the work was decorative: "review" and "export" both opened the asset view, and
  export was a modal reached from the header.
- **The artwork did not dominate.** At 1440 x 900 the canvas began below the fold; the Partner column was
  always on, half its height spent on an inspection card that was not about the screen in view.
- **Edits could be lost.** The asset view cleared its draft whenever the version changed, so a keystroke
  typed while the previous save was in flight disappeared; two saves in quick succession raced for the
  same revision and the second came back 409. The brief reset to the server copy on every revision
  change (an extraction job proposing fields was enough to wipe unsaved edits), and a 409 on save said
  only "changed".
- **Client switching could show the wrong client.** The library and kit loads had no guard: a slow
  answer for the previous client could land after the switch.
- **Double clicks could spend twice.** Production, directions, concepts and retries used time-stamped
  idempotency keys, so a double click made two jobs.
- **Errors were toasts.** A missing key, an exhausted budget, a provider 503 and a brief gap all
  appeared as a red toast that vanished; nothing said whether work was kept or what to do next.
- **Nothing resumed.** A reload returned to the library; the project, the stage and the asset were gone.
- **Choosing a second direction re-ran production** without saying it would spend.
- **Adaptation clipped stories.** A 1:1 master adapted to 9:16 kept its per-cent geometry, so the CTA
  and the mark landed under Instagram's story interface (bottom 20%) and the adaptation failed
  validation (found by journey 5, fixed in the worker).

### Design direction

One frame, six stages, the work in the middle.

- **Context bar** (sticky): client, All projects, the project, its campaign, the asset and version in
  view; the save state ("Saving...", "All changes saved", "Not saved - retry"); live jobs; whether the
  models are configured (one chip when both are, a red chip naming the missing one otherwise).
- **Navigator** (sticky): Brief, Directions, Produce, Refine, Review, Export. Each step shows its state
  worked out from the project (done, in progress, to do, running, skipped, blocked) and a short note
  ("2 of 3 validated", "1 ready"). Every stage can be opened; a blocked one opens on its reason. Alt+1
  to Alt+6 jump; focus moves to the stage heading.
- **Stage heading**: the stage's purpose, its main action, the blocked reason, and the views inside it as
  tabs (Brief: Brief, Sources, References; Produce: Board, Sequence, Recipes and usage, Jobs; Refine:
  the asset, Copy deck).
- **Left rail**: the assets as thumbnails drawn by the renderer, with approval state, validation flag
  and a spinner while a job runs on one; below, Brand, Client context and Jobs.
- **Workspace**: in Refine the artwork is sized to the visible height and takes the width it needs; the
  validation strip sits under it with the free fixes; preservation, the family strip, art direction and
  area edits follow.
- **Inspector** (Refine): Copy (fields, locks, layout line, checks), Quality (technical validation,
  the art director's scores, verdict and round, human approval kept apart, and the approve buttons),
  Partner (the thread and composer), Versions (history, what the Studio used). Arrow keys move between
  tabs. Elsewhere the inspector is the creative partner, and can be hidden.
- **Review** is one table of every asset's version, validation, copy and design approval with the
  approve buttons, followed by the client review links and comments. **Export** lists what goes in and
  why the rest is left out, prepares the bundle, and lists every file with its pixels against the
  version's stage size.
- **Tokens**: `.st` defines one scale for space, type, radii, surfaces and states on top of the AXIOM
  tokens; focus is a 2px accent ring; `prefers-reduced-motion` stops the spinners.
- **Narrow screens**: one column; the navigator scrolls to the current stage; the assets become a
  sideways strip; the inspector follows the work.

### Wiring matrix (user action -> handler -> route or job -> engine -> saved result -> next state)

| Action | Handler | Route / job | Engine | Saved | Next |
|---|---|---|---|---|---|
| Choose client | `switchClient` | `GET /studio/list`, `/studio/status`, `/brand/kit` (sequence-guarded) | - | `ax_studio_v1.client` | library of that client only |
| Start (empty state / New project) | `Intake` -> `createProject` (guarded) | `POST /studio/project`, `/studio/source`, job `extract` | `stExtractStage` | project, source, ledger | Brief or Directions |
| Edit brief, Save | `BriefView.save` -> `saveBrief` | `POST /studio/project/update` (revision) | `stBriefNorm` | `brief`; draft in `ax_studio_brief_<pid>` until saved | merged on 409 unless the same field changed (clash offered) |
| Explore directions | `direct` (guarded) | job `direct` | `stDirectStage` | `studio_directions` | Directions |
| Choose a direction | `chooseDirection` -> `produce` | `POST /studio/direction/choose`, job `copy` | `stCopyStage` (`inp.direction` or `chosen=1`) | assets, versions, render jobs | Refine on the first new asset; renders pumped |
| Produce now / No imagery | `produce` (guarded) | job `copy` with `size` or `imagery:'none'` | `stCopyStage`, `stPlanNoImagery` | assets; no renders when none | Refine |
| Type in a field | `AssetView.edit` -> `editAsset` -> `flushCopy` (one queue per asset) | `POST /studio/version` (latest revision) | `stVersionChecks` | text version | draft clears per field once the server holds it |
| Measure | `AssetView.measure` -> `fileValidation` | `POST /studio/validation` | `stValidationJudge` | `studio_validations`, export PNG | strip and Quality tab |
| Fix layout | `repairLayout` -> `putLayout` | `POST /studio/version` (layout) | `STRender.repair` (never the words) | layout version | measured again |
| Edit layout | `LayoutEditor` -> `saveLayout` -> `putLayout` | `POST /studio/version` | - | layout version; on 409 re-sent only if the layout did not change elsewhere | - |
| Direct the partner | `directTeam` (guarded) | job `revise` | `stReviseStage` | versions / new assets (adapt) / proposal | adapted asset opened |
| Explore / refine / new design | `propose` (guarded per asset) | job `concepts` | `stConceptsStage` | `concepts` event | cards |
| Apply a card | `applyConcept` (guarded) | `POST /studio/concept/apply` | `stConceptApply`, `stPlanRenders` | layout version, render jobs | pumped |
| Approve / reject | `approve` -> `ReasonDialog` -> `recordDecision` | `POST /studio/approve` | `stStanding` signature | approval of the exact version | Review table, navigator |
| Share for review | `ReviewView.create` | `POST /studio/share` | token hash | `studio_shares` | link shown once |
| Prepare bundle | `doExport` (guarded) | `POST /studio/render/save` per PNG, job `export` | `STRender.toBlob` after fonts and images load | export manifest on the project | download; files listed with pixels |
| Retry a failed job | `retryJob` (guarded; idem `retry:<job>:<n>`) | `POST /studio/job` | the stage | new job | notice "ran on retry" |
| Cancel | `cancelJob` | `POST /studio/job/cancel` | lease | cancelled | notice: an in-flight provider call may still finish and be billed |
| Reload | `loadLib` -> `openProject(place)` | `/studio/get` | - | `ax_studio_v1.byClient[ns]` | same stage and asset; "Resumed" notice |

### States

First use (library explains a project and offers three starts); missing brief details (the check panel
before anything is spent; mandatory gaps block Produce unless acknowledged); missing marks (incomplete
chip, design approval and export wait); loading (busy line under the navigator naming the job, which
continues if the tab closes); queued and running (rail spinner, job chips with attempt n of 3 and
cancel); success (save state, navigator ticks); partial failure (the set is kept; the failed job is a
chip with Retry and a notice with the reason and Retry); timeout and provider down (explained as
"busy or timed out", work kept); missing credentials (context bar chip, disabled actions with the
reason, and a notice that says nothing was spent); unsaved changes (Unsaved changes in the stage head,
Saving... in the context bar, a beforeunload warning); save failure ("Not saved - retry"); restored
session (resume notice; restored brief edits offered to Save or Discard); conflicts (brief: merged or
the clash shown; copy: Keep mine / Take theirs; layout: Apply mine on top); cancelled or superseded work
(the cancel note; inspections of an earlier version marked).

### Evidence (all MOCKED providers; no live model was called)

- `tests/studio-journey-browser.mjs`: 8 of 8 - the eight journeys of the request, including the zip
  unpacked and each PNG's pixels checked against its version's stage (1080 x 1080, 1080 x 1350).
- `tests/studio-p23-worker.mjs`: 2 of 2 - adaptation into a story stays inside its safe area.
- Existing: `studio-browser.mjs` 26 of 26 (updated to the new navigation; one intermittent run of
  seven failed three art-direction cases and did not reproduce), `studio-review-browser.mjs` 5,
  `studio-layout-browser.mjs` 74, every Studio worker harness (P1-P22), compose, showcase, demo and
  brand-gaps tests, and the overview and scope browser harnesses.
- Not proven: live model output, live latency, real fonts on the production page (the harness has no
  webfonts and reports fallback fonts), Safari and Firefox, a screen reader pass.

## 32. Layout variations, imagery remedies and the Art Director (page build p24; worker unchanged at studio-p23)

### What was reported

A HOOF tile, live: the headline and support unreadable (contrast 1.05 and 1.30), a label overflowing by
one pixel (55 against 54), `imagery_missing`, and **Fix layout** answering "Partly fixed" with nothing
visibly better. Two causes:

- **Stale scripts.** GitHub Pages served `studio-render.js` and `studio.js` without a version in the URL,
  so a browser that had cached the pre-p22 renderer kept a `repair()` that could not change a colour. The
  Studio scripts (and `ax-ui.js`, `content.js`) now load as `?v=p24`; bump it with each page release.
- **A blocker no layout can clear.** `imagery_missing` is blocking in production: the composition expects
  a photograph nobody has made. Moving boxes cannot fix that, and the note never said so.

### What changed

- **Fix layout says what is left.** After the repair, every blocking issue that is not a layout matter is
  named with its remedy ("no imagery yet (generate it, or use a solid ground)", "a mark file did not load
  (load the marks again)", "an image region is still a sketch"). "Fixed" never hides a tile that still
  cannot pass, and an unfixable layout points at the variations.
- **Imagery remedies** (`Remedies` under the artwork, when the measurement finds `imagery_missing` or
  `mark_unloaded`): **Generate the imagery (1 render)** from the composition's own art direction (the
  background region's prompt, else the version's visual note), confirmed first with its size; when the
  last render failed, its explained error and **Retry the render (1 render)** instead; **Use a solid
  ground instead (no render)**, which applies the measured type-only arrangement as a layout version; and
  **Load the marks again** for a mark that did not load. Nothing paid runs without a click and a confirm.
- **Layout variations** (`STRender.variants(layout, copy, images, opts)`, free, no model call). Nine
  arrangements of the same words, marks and imagery: band across the foot, band across the top, words in
  a column on the left or the right (44% wide on 16:9, 52% otherwise), a card lower left or upper left, a
  centred statement over a shade, words over a fade from the foot, and type only (no photograph; the
  ground is the campaign colour; `layout.noImagery`). Each is laid out by measurement: the text layers in
  reading order (kicker, label, myth, fact, headline, support, free, caption, CTA) are stacked in the
  recipe's zone inside the format's safe area (the Instagram story interface for 9:16), sized from the
  original within the readable minimum and stepped down by 8% until the stack fits; a one-line label or
  CTA on its own plate keeps its natural width when centred; the marks go to a corner clear of the words
  (the observed corner first); locked layers stay where they are. Every arrangement is then validated at
  the output size and, if anything blocks, repaired with the contrast fix on; the result says whether it
  passes, what still blocks it, and what is pending that no layout can fix (`imagery_missing`,
  `mark_unloaded`, `imagery_sketch`). The words are never changed: the harness compares every displayed
  word. An arrangement identical to the current one is not offered; a locked layout offers none. The
  Refine workspace shows them as cards drawn by the renderer with their state; **Use this layout** saves
  a layout version noted "layout variation: <name> (no render)". The renderer honours `noImagery` in
  `draw` (no placeholder ground) and in `imageryMissing`; the worker's own rule already agrees (no
  background region on a v5 plan, `style: typographic` with no image on a v4 layout), so no worker change
  was needed.
- **The Art Director** (the creative partner, renamed). The inspector tab, the panel, its head and the
  composer name the role. Above the thread, the **latest review** of the asset is pinned: the five scores
  with their reasons, the verdict, which version it judged (and whether that is the current one), the
  round, whether it saw the composed tile, the most serious issue and the correction on offer with
  **Apply**. **Review vN (1 model call)** composes the tile exactly as it exports, files it with its
  measurement, and runs the existing `inspect` stage on that version; a review is advice and approves
  nothing (the panel says so, and the harness checks no approval moved).
- **No silent spending.** The suggestions beside the Art Director used to be fetched automatically for
  every new version of an open asset - and a pause in typing makes a version - so each hand edit could
  spend a model call. They now wait for **Suggest for this version (1 model call)**; the server's cache
  still answers for free when it holds one.

### Evidence

- `tests/studio-layout-browser.mjs` section 11: the worker's house layouts in 1:1, 4:5, 9:16 and 16:9
  with short and long copy, plus the reconstruction of the reported HOOF tile, each with and without a
  photograph: nine distinct arrangements every time, all nine passing (with the app's fonts), the same
  words in every one, no mark on the words, centred chips at their natural width, the type-only
  arrangement needing no imagery, the others saying the imagery is pending when there is none; a locked
  layout offers none and a locked text layer keeps its place (211 checks in the file).
- `tests/studio-journey-browser.mjs` journey 9: a production whose render failed shows the gap, the
  failed render and both remedies; the solid ground becomes a layout version with no model or image call
  and the worker then holds a passing validation; on a photographed tile every offered arrangement
  passes and one becomes a version with the same words and photograph and no call; the Art Director's
  review is one model call on the composed tile of the current version and changes no approval.
- `tests/studio-browser.mjs` (26) updated for the tab name and the on-demand suggestions; every other
  Studio harness passes unchanged.
- Providers are mocked in these harnesses: they prove the page, the renderer and the worker agree, not
  what a live model answers.

## 33. Report: the S-series (builds studio-p25, page r3) - correctness, brand context, two modes, interface, verification

The request was to upgrade the Studio into a reliable, brand-aware production workspace, in this order:
correctness defects first, then brand-context delivery and the two-mode workflow, then the interface, and
never to hide a rendering or data problem behind a redesign. Baseline `17fd0ec` (`2026-10-03.studio-p24-r2`).
Ten commits on `claude/peaceful-gates-g1t4ss`, one per section; nothing deployed, nothing merged to `main`,
no paid generation run, no migration that drops or rewrites data.

### What was built, by section

- **S1, the seven confirmed defects** (`33db5e2`). Invisible words passed (opacity now measured: `invisible`
  under 5%, `faint` under 50%); a transparent plate was read as an opaque ground (plates drawn with their real
  alpha, glyph colour composited before the contrast is read); a later layer covering the words passed
  (occlusion pass; `occluded` at 20%); the repair and the variations moved a rule-held mark (both hold it, the
  words move); Measure again did nothing after a failed filing (the signature is recorded only when the worker
  accepted the evidence); a placement negation ("No logo at bottom left") voted for the corner it denied
  (clauses read, negation honoured); the reference line omitted the words the analysis read. Each has a test
  that fails on the baseline.
- **S2, two creation modes** (`ccccb89`). `creationMode` editable | finished on the brief, chosen at intake and
  shown as a chip; a finished creative is one Gemini bitmap with the exact words, URL and mark files sent "as
  attached", `layout.layers = []`, `layout.baked`, readiness `not_applicable` with a `baked` block that needs an
  inspection reading every word and mark back, `finished_bitmap` 409 on painted-word edits, `regenerate` and
  `derive` to an editable asset (the S2 paragraph of CLAUDE.md).
- **S3, one scene representation** (`0edeb98`). Marks measured by their visible ink (`vx vy vw vh`), rotated
  boxes as their turned bounds, `contrastMin` and `patchy_contrast`, one `safeAreaOf` table read by the rules,
  the repair, the variations, the editor and the worker, `pixels_unmeasured` as a blocking unresolved state.
- **S4, background positioning** (`1a7a5ab`). `coverTransform` documented and shared by preview, export,
  hit-testing and the subject check; Frame by dragging, zoom, centre and reset; `subjects()` as saliency
  evidence with confidence capped at 0.6; `subject_covered` / `subject_cropped` warnings; `frameSuggest`
  offered, never applied.
- **S5, dependable editing and repair** (`408e29c`). Locks hold in every editor command and on the server
  (`locked`, `mark_held` 409 unless `unlock`); dirty distinct from saved; Fix layout answers complete |
  partial | blocked | nothing with before and after, steps, what stands and why, Undo fix, three fixes a
  session and an oscillation stop; Measure again reloads first.
- **S6, client knowledge** (`8d412c3`). `GET /brand/inventory` (usable, stored but never retrieved,
  unanalysed, missing, conflicting, recommendations with actions, examples wanted); placement as one row of
  evidence per reference with basis, confidence, agreement and exceptions, the rule layer above; Teach this
  brand (inspect writes nothing, preview writes nothing, confirm with a reason writes the campaign `markRule`
  as a kit revision); the taught rule stamped on the produced mark layer, so the S5 gates fire from real
  compositions - a gap found and fixed here: `stMarkLayers` had never set `layer.rule`.
- **S7, one context compiler** (`daf5407`). `stCompileContext` for strategy, directions, production, sequence,
  revise, concepts and suggestions, with a manifest of what informed the call (facts by id, banned terms,
  corrections by id, references attached / read / excluded, artwork memory, placement, marks, sections,
  models, and `omitted[]` with reasons) stored on versions and events; "What informed this creative?" in the
  app. The directions and revise stages had seen no identity line before; the Studio kit block is now
  campaign-scoped (other campaigns' facts counted, not sent), the Content Desk unchanged.
- **S8, genuinely different directions and the six actions** (`209ef22`). Directions measured on argument and
  medium with one bounded REPLAN; `GET /studio/actions` states each action's changes, preserves, cost,
  availability and reason before anything runs; the buttons follow it.
- **S9, workflow and interface** (`b481a0a`). Mode, campaign and content type in the context bar;
  issue-to-element highlighting from the Quality tab onto the tile; the Art Director panel says what the model
  saw, what it read against the approved copy, what it did not score, and that it is one read and never an
  approval; an accessibility audit (named controls and images, heading order, live regions, Alt+1..6, Tab)
  across the views, which found and fixed two unlabelled brief fields.
- **S10, verification** (this commit). Build `2026-10-05.studio-p25`, page scripts `?v=r3`;
  `tests/studio-s10-browser.mjs` and this report.

### Evidence

Every harness runs with the providers MOCKED (a stub Claude, a synthetic gradient as the "photograph"): they
prove that the page, the renderer and the worker agree with each other and with the rules, not what a live
model answers. The renderer and the page run in real Chromium.

- The full suite (`node tests/run.mjs all`, backend then browser, sequentially): `check` 18 of 18; the
  backend and browser harnesses are listed below under "Suite figures" as the run reported them.
- New in the S-series: `studio-s1-worker` (5), `studio-quality-browser`, `studio-s2-worker` (8),
  `studio-modes-browser` (4), `studio-scene-browser` (20), `studio-s3-worker` (3), `studio-framing-browser`
  (17), `studio-editor-browser` (6), `studio-s5-worker` (2), `studio-s6-worker` (7), `studio-brand-browser`
  (4), `studio-s7-worker` (5), `studio-s8-worker` (5), `studio-actions-browser` (2), `studio-s9-browser` (5),
  `studio-s10-browser` (3).
- **The pixel read-back** (S10). One HOOF project: the placement rule taught from the reference evidence
  (bottom left, mandatory), production carrying `layer.rule` on the wordmark and `informed` on the version,
  the six actions all available with their costs stated, the inventory at 7 usable items and 0 stored but
  never retrieved. The composed tile (700 x 875, the Instagram 4:5 export) was then read from its pixels, not
  from its layout: each text box cropped, scaled three times, binarised and read with tesseract.js (English
  data on the machine).

  | Role | Approved words | Words read back | Confidence |
  |---|---|---|---|
  | headline | 6 | 6 | 94 |
  | support | 10 | 10 | 95 |
  | CTA | 3 | 3 | 95 |

  The wordmark's box (x 5%, y 89.6%, w 24%, h 6.4% - the rule's corner) carries ink; every text box carries
  ink against the ground. A whole-tile OCR pass read almost nothing ("|B "), which is why the read-back is per
  box - the figures above are what the engine found, and the whole-tile result is reported too.
- Screenshots of the library, brief, Refine, the actions table, the highlighting, the Art Director, the
  editor with the held mark, Review, Export and Brand in `tests/shots/s10-*.png` (ignored by git), the
  figures in `tests/shots/s10-report.json`; its `gaps` array is empty for this run.

### Simulated, unverified, and known limits

- **No live model output was verified.** Every Claude and Gemini answer in the harnesses is a stub. What a
  real model writes, plans or paints under the new prompts (the identity line, the manifest, REPLAN, the
  finished-creative brief) is unmeasured until a live run is approved; `tools/studio-showcase.py` and
  `tools/studio-demo.py` exist for that and spend nothing without `--approve-calls`.
- **The OCR engine is machine-local.** tesseract.js and its English data are installed in the session
  scratchpad (`OCR_DIR`), not as a repository dependency, because the CDN that fetches the language data is
  not reachable from the sandbox and the data should not be vendored. In CI the harness runs the ink check and
  says so in the report; the word-for-word read-back is a local verification step.
- **`tests/studio-browser.mjs` is flaky under concurrency.** The art-direction and P21 cases time out when
  several Chromium harnesses run at once; alone it passes 26/26 every time. `tests/run.mjs` runs the browser
  suites sequentially for this reason; the cause (a shared port range and slow cold starts, not a product
  defect) has not been removed.
- **The artwork-first workspace was not restructured.** S9 kept the Refine order as it stood (composition,
  measurement strip, remedies, variations, family strip, art direction; words, quality, Art Director and
  versions in the inspector) and documented it rather than moving panels, since moving them would have been a
  redesign with no defect behind it.
- **The S10 harness has one fallback it did not exercise this run:** when no measured issue names a layer on
  the produced tile, the highlighting step records that in `gaps` and defers to `studio-s9-browser`. This run
  found an issue to outline.
- **Subject awareness is saliency, not detection** (S4), and says so with a capped confidence.
- **Deployment and merge are not done.** The worker ships from a laptop with `tools/deploy-worker.sh`; GitHub
  Pages serves `main`. Both wait for approval. The page scripts are at `?v=r3`, so a deployed page will not
  keep a stale renderer.

### Suite figures

Recorded from `node tests/run.mjs all` at build studio-p25 (providers MOCKED; backend first, then the browser
harnesses one at a time): **86 of 86 harnesses passed, none failed**, after `check` 18 of 18. Among them the
S-series harnesses: `studio-s1-worker` 5, `studio-quality-browser` 25 checks, `studio-s2-worker` 8,
`studio-modes-browser` 4, `studio-scene-browser` 20, `studio-s3-worker` 3, `studio-framing-browser` 17,
`studio-editor-browser` 6, `studio-s5-worker` 2, `studio-s6-worker` 7, `studio-brand-browser` 4,
`studio-s7-worker` 5, `studio-s8-worker` 5, `studio-actions-browser` 2, `studio-s9-browser` 5,
`studio-s10-browser` 3; `studio-browser` 26 of 26 in this sequential run (the concurrency flakiness noted
above did not appear). The figures are the harnesses' own summary lines; a harness that counts checks rather
than cases (quality, scene, framing) is listed by what it printed.

## 34. Report: S11 - mark readability per pixel, placement constraints, a trustworthy Fix layout and the artwork-first workspace (build studio-p26, page r4)

The brief for this slice named one screenshot and nine sections. This is what was found, what was changed, how it
is proved, and what is not claimed.

### 34.1 Versions and the defect, established before anything was changed

- The reviewed baseline is commit `e112a33`, worker build `2026-10-05.studio-p25`, page `?v=r3`. The deployed worker
  answered that build on `/engine/status` on 5 October (deployed from the laptop; the sandbox cannot reach it). A
  GitHub merge is not a deploy: the build id and the page's release query are the two facts a browser and a worker
  can be checked against, and the S11 build bumps both (`2026-10-06.studio-p26`, `?v=r4`) so a stale renderer cannot
  be mistaken for the new one.
- **The screenshot could not be retrieved.** The sandbox has no route to the live worker, so the asset and version
  behind the screenshot were not read. The tile was reconstructed from the picture as a **labelled synthetic
  fixture**, `HOOF_STRADDLE` in `tests/fixtures/studio-layouts.mjs` (a cream fact panel from 46% to 86% of the
  stage, a dark green footer below it, a small MYTH label at the top of the panel, a filled CTA chip that also
  carries a box emphasis, the URL on the footer, and the white wordmark placed at 81.5% to 90.5% so its upper
  lettering sits on the cream). Nothing of the user's was read, changed or overwritten.
- **Root cause of the false pass.** A mark's contrast was one number: the mark's mean colour against the mean
  luminance of the ground under its whole box. A mark straddling a light panel and a dark footer averages to a
  middling ground and passes (4.6:1 on the reconstruction) while half its lettering has no contrast at all
  (1.19:1 locally). The same number let a 10% straddle pass in silence. Nothing in the rules looked at where each
  stroke actually sat.
- **The wide outline round the CTA** is not in the artwork. Read from the export pixels, the plate is 209 px wide
  inside a 432 px layer box and no stroke of the plate colour is painted beyond it. The box emphasis the layer also
  carries is drawn around the plate (never wider), and the two together are now named `double_styling`. The wide
  dashed rectangle in the screenshot is the layout editor's layer handle (the layer box, drawn when it differs
  from the ink), which Preview mode never shows.
- **The label over the artwork** was the composition tag, absolutely positioned at the top left of the canvas. It
  now sits under the stage.

### 34.2 Pixel-level mark visibility (section 2 of the brief)

`markReadability()` in `docs/studio-render.js` draws three things for each loaded mark at the output size: the
ground below it (the imagery and only the layers under the mark, with their alpha), the mark alone at full alpha
through the same contain/cover, scale, rotation and opacity `draw()` uses, and what later layers paint over it.
Every sampled pixel whose mark alpha is at least half is a stroke; padding is never sampled. Each stroke is
composited with the layer's opacity and compared with the ground pixel behind it; a stroke under a later opaque
layer counts as lost. The result is a distribution: `inkLost` (share under the lost bar), `inkWeak`, `inkLocal`
(the tenth-percentile contrast, so one pixel does not decide), `inkMean`, `inkRun` (the longest run of twelve
bands along either axis in which most strokes are lost), `inkWhere` (the axis whose bands differ most names the
part: upper, lower, left, right, whole), `inkBoundary` (the ground's tenth and ninetieth percentiles differ by at
least 0.35), `inkCovered`. A multicolour mark is read colour by colour by construction (every stroke against its
own ground), and `markStats` counts the colour families so the fact is recorded. Thresholds, documented in the
code: a wordmark is lettering, so a stroke under 2:1 is lost and under 3:1 weak; a graphic symbol survives less
(1.6 and 2.5). The rule: `mark_unreadable` (blocking) at 12% lost or a run of a quarter of the mark's length;
`mark_low_contrast` (warning) from 4% lost, 30% weak or a tenth percentile under the wanted ratio. `contrast` and
`contrastMin` on a mark box are now the mean and the worst local value from this pass, so the older fields read
the new figures.

The worker judges the same way: `stValidationJudge` requires `report.contract === 2` (a report without it is
refused with "reload the page and measure again"), reads the ink fields bounded to [0, 1], and treats a loaded
mark with no `inkLost` and no `inkLocal` as unmeasured (`mark readability` in `unresolved`, which is
`pixels_unmeasured`, blocking in production). The slim report stored with every validation carries the ink
fields, `clearWant`, `ruleBasis` and `ruleMandatory`. **The contract is versioned:** `ST_VALIDATION_CONTRACT = 2`
is part of `stCompSig`, so every validation filed before this build reads as `stale` the moment the worker is
deployed; `studio-s11-worker` proves a row under another signature is stale, refuses approval on it, and passes
again once measured under contract 2.

Evidence (`tests/studio-marks-browser.mjs`, 35 checks, real Chromium, the expected figures computed from the
fixture's geometry, not from the validator): on the reconstruction the measured lost share is 50% against 50% by
geometry (19,314 stroke samples); at seven boundary positions (y 78, 80, 81.5, 83, 84.5, 86.5, 89) the measured
share matches the geometric share within five points (100/100, 73/72, 50/50, 27/28, 0/0, 0/0, 0/0), blocking
wherever 12% or more is lost and silent where every stroke is on the footer; a 10% straddle is a warning, never
silent (the old average passed it at 6.06:1); a black mark over a near-black footer loses its lower part; a
red-and-white mark on a red panel loses exactly its red half (the left part) and blocks; transparent padding that
crosses the boundary with every stroke on the footer reads (lost 0%); a quarter-turned mark's lost share follows
the turned geometry; a half-size mark in the same relative place gives the same share; strokes under a later badge
count as covered and lost, and an `overlaps` exception for that pair removes them from the count.

### 34.3 Placement constraints and the minimal local correction (section 3)

`markConstraints(rule, b, W, H)` in the shared RULES block (byte-identical in the worker) turns a mark layer's rule
into pixel wants: `clearWant` (the rule's `clearSpace` as a share of the mark's visible height, default 0.5),
`minWant` (`minWidth` per cent of the stage, default 6%), `region` in pixels, `ruleMandatory`, `ruleBasis`. The
rules then judge `mark_clear_space` against any words, URL, CTA or other mark (a warning by the house default,
blocking under a mandatory rule, suppressed by an `overlaps` exception for that one pair), `mark_outside_region`,
and `mark_small` by the rule's minimum. On the server `stMarkRuleClean` sanitises a campaign rule (clear space 0 to
3 heights, minimum 2% to 60%, a region inside the stage; a rule needs a corner or a region to exist), `stLayerRule`
stamps it on the mark layers with its `basis` (rule, preferred or inferred; a preferred rule rides on the layer
and does not hold the mark), and Teach this brand accepts the three fields in a placement proposal.

`repair()` corrects a mark that does not read in this order and names each step: (1) another place inside its
permitted region, or a nudge within its own corner's neighbourhood (never a jump to another corner), each
candidate measured per pixel and refused if it collides, leaves the safe area or breaks the clear space; (2) the
approved variant that reads best where the mark now stands (`swapMarks`, an improvement of 0.4 on the ink score
required); (3) when the mark is held by a mandatory corner rule, or no place reads, the editable supporting panel
beneath it is extended to carry it; (4) otherwise the conflict is named for a person. No box, shadow, outline or
recolour is ever added to a mark. `markRegion()` scans the ground under a mark for a flat band (a footer painted
into the bitmap) and returns it with a confidence and a note saying it is pixel evidence, not a known shape;
Properties offers "Move into this band" and nothing applies it by itself. Evidence: the reconstruction's wordmark
is moved 3% down within its corner (same x, same size, same file) and every stroke reads; with a mandatory rule
holding it bottom right the footer is extended from 86% to 80.6% instead; a mark outside a rule's region is named
and inside it nothing is raised; the bitmap footer is found at y 86%, h 14%, confidence 0.9.

### 34.4 A trustworthy Fix layout, and alignment (section 4)

`repair()` returns `outcome` (`complete` only when the complete validation of the result has no blocking issue;
`partial` when it changed the layout and something still blocks; `blocked` when it could change nothing; `nothing`
only when the tile already passed), `counts` before and after, `kinds` of what remains (geometry, readability,
brand, pending, other) and `remaining`. The island (`repairLayout`) reads `outcome`, never the geometry-only `ok`
and never a filtered list that strikes contrast out: "Fixed" is said only for `complete`, "Nothing to fix" only
for `nothing`, and the note names what still blocks and what is not a layout matter (imagery, a mark file,
unmeasured pixels). Reproduced in the marks harness: an off-canvas mark plus a locked unreadable text gives
`partial` with geometry 0 and readability 1 left; a locked unreadable text keeps the outcome off `complete` and
the conflict names the lock; `nothing` is said only when the tile passes. Alignment of one layer in the editor
uses the format's own safe-area insets per edge (`safeAreaOf`: a 9:16 story's top 14%, bottom 20%, sides 6%; a feed
tile's 3%) on the layer's measured ink, and a drag snaps the ink's edges to the same insets (Alt passes);
`studio-s11-browser` aligns a story headline to 14%, 80% and 6%.

### 34.5 The workspace (sections 5 and 6)

In Refine the context bar is one line (client, All projects, project, campaign, mode, content type, the asset with
its version and format; Preview, Review, Export; saved state, jobs, models); the workflow strip is compact and
disappears in Preview. The left panel holds **Layers** (front to back, hide and lock, selection; the editor's
working layout while editing, through a portal) above the assets, collapses to a strip and resizes by a handle
(this browser only). The canvas has a toolbar - Fit, zoom 50% to 200%, actual size, Overlays, Checkerboard,
Preview, Full screen, Edit layout - over a neutral surround; the composition's facts (mode, medium, imagery,
model, resolution, fallback, incomplete marks, failed loads, fallback fonts) sit under the stage, and nothing is
written on the artwork. Preview is the artwork alone. The inspector is contextual: **Properties** (a selected mark:
approved variant, position and size with the aspect locked, clear space, the placement rule with its provenance -
mandatory rule, preferred, observed on approved references, house default - the local readability figures from
the measurement, and the band offered from the pixels; a text: typography and box; an image: framing; nothing
selected: the composition's facts; the editor's own panels render here while editing), Copy, Quality, Art
Director, **Brand** (the campaign's policy, the marks on file with variants, what is on this composition, the
provenance, the way to the Brand workspace), Versions. One status at the top of the strip - **Blocked / Needs
review / Checks passed / Approved** (`qualityState`: the renderer's `qualityOf` plus the worker's record and the
approvals; an incomplete mark blocks; a pass not yet accepted by the worker, an unresolved measurement or an
inconsistent inspection is review) - with the top issue named first, "show on the tile" and its remedy (Fix layout,
Generate the imagery, Load the marks again, Measure again). Technical, the art director's opinion and human
approval stay as three rows beneath it; no score is hard-coded and a ship verdict never approves. The client's
palette primary colours the current stage, the selected asset and the active tab (`--st-client`); the sticky bars
have a faint translucency.

### 34.6 Design quality (section 7)

The reconstruction's own type problems are reported honestly by the same rules - the MYTH label and the URL are
under the 2.4% feed minimum (`small_type` warnings), the CTA carries a plate and an outline (`double_styling`) - so
after the mark is fixed the tile is **Needs review**, not Checks passed. The layout variations place the mark where
it reads: a band or a fade at the foot leaves the mark room on the preferred side, and the mark's corner is chosen
by per-pixel readability among the clear corners (journey 9's band-foot and fade arrangements, which put the mark
over the sky, now put it on the band). Approved wording and facts are never changed by any correction; both
creation modes stand (a finished bitmap gets no live elements composed over it).

### 34.7 Brand knowledge (section 8)

The inventory and Teach this brand workflow (S6) and the context compiler (S7) are unchanged; the rule's new
fields flow through them, and the Properties and Brand tabs show the provenance of what holds a mark. HOOF keeps
its wordmark policy (the client logo is named as "must not appear here" on the Brand tab).

### 34.8 Regression coverage (section 9)

New: `tests/studio-marks-browser.mjs` (35), `tests/studio-s11-worker.mjs` (8), `tests/studio-s11-browser.mjs`
(9, with screenshots `tests/shots/s11-after-*.png` at 1366 x 768 and 1920 x 1080; `tests/studio-shots.mjs
s11-before` and `s11-after` give the same seeded project at 1440, 1920 and 390 before and after). Updated for the
contract and the rule's provenance: `studio-s1-worker`, `studio-s3-worker` (reports state contract 2 and carry the
mark's ink figures), `studio-s6-worker`, `studio-s10-browser` (the layer rule carries `basis: 'rule'`). No test was
weakened; where an expected figure was wrong by geometry (the 10% straddle position, a black mark on a footer that
is 2.35:1 rather than 1.19:1, the URL's measured width in the clear-space case) the fixture was corrected and the
expectation kept.

### 34.9 Limits

- The reconstruction is synthetic: its marks are solid blocks (every pixel ink, with the fixture's darker lower
  band), its photograph a gradient. The real asset was not inspected; on the deployed worker every earlier
  validation now reads stale and must be measured again under contract 2 before any approval stands.
- `markRegion` is colour evidence (a flat band under the mark) with a capped confidence; it is offered, never
  applied, and is not detection of a footer.
- Snapping and alignment act on measured ink, so a layer whose image has not loaded aligns by its box.
- The left panel's width and open state, the overlays and the checkerboard are this browser's.
- `tests/studio-browser.mjs` remains sensitive to concurrency; the figures below are from sequential runs.
- Deployment and merge are not done; the worker ships from a laptop with `tools/deploy-worker.sh`.

### 34.10 Suite figures

`node tests/run.mjs check`: 18 of 18. `node tests/run.mjs all` (providers MOCKED, backend first, then the browser harnesses one
at a time) at the first complete S11 build: **87 of 90 harnesses passed**; the three that failed were then corrected and re-run
one at a time, each passing (`studio-compose-test` 11, `studio-demo-test` 20, `studio-editor-browser` 6). Two of the three were
the same fixture fault: the harnesses used the 4 x 4 photograph placeholder as the client's mark, and a scaled-up 4 x 4 image has
no strokes to read, so the per-pixel rule refused it (true of the fixture, not the product; the marks are now solid blocks,
`pngSolid`). The third was the editor case dragging a layer that the larger Fit size had put below the viewport; Fit now keeps the
whole artwork in view (zoom and full screen are for a closer look). The S11 harnesses: `studio-marks-browser` 35 of 35,
`studio-s11-worker` 8 of 8, `studio-s11-browser` 9 of 9 (no page errors at either size); `studio-layout-browser` 211 of 211,
`studio-scene-browser` 20, `studio-quality-browser` 25, `studio-framing-browser` 17; `studio-browser` 26 of 26 and
`studio-journey-browser` 9 of 9 in sequential runs; the S-series worker harnesses (s1 5, s3 3, s5 2, s6 7, p9 15, p10 9, p8 14,
s2 8) with their reports updated to contract 2. The figures are the harnesses' own summary lines.

### 34.11 Renders that landed but were never seen (build studio-p27, page r5)

The report after the S11 deploy, with a screenshot: "i still cannot see Gemini renders" - an Instagram portrait at v11, three
earlier versions labelled `render` ("imagery as directed", "restyle: give me real images", "re-brief: Render the planned
illustration"), and every one of them a flat teal tile.

**Cause.** Two layout states tell the renderer to draw no photograph: `layout.noImagery`, which the type-only "Use a solid ground"
variation sets (the words on the campaign colour, offered when no imagery exists yet), and a `v: 5` plan with no `background`
region (`planNoBg`: the plan's ground is drawn and nothing else). A whole-image render filed its bitmap on `v.image` without
touching the layout, so under either state the image landed, was recorded (the composition facts said "gemini-3-pro-image 2K"),
and stayed behind the ground. The renders were made and paid for; nothing showed them. The repair's panel extension was checked
and ruled out: it grows a panel only to carry the mark and its clear space, bounded to a few per cent.

**Fix.** `stLayoutShowImage(L)` in the worker: when a plain render (not a region, not the finished or hybrid path) lands on a
layout in either state, the version it makes carries the layout reopened for it - `noImagery` lifted, a full-stage `background`
region added ahead of the plan's own with the prompt "keep the current image", `context.imagery` of `none` dropped - with the
words, marks and shapes exactly as they were, and the note says why ("the type-only ground that would have hidden the imagery is
lifted" / "the plan had no background region; one is added so the imagery shows"). A layout already showing its imagery is left
as it is; a region render still touches only its layer. In the island, `hiddenImagery(v)` names the state for versions filed
before this build: the facts under the stage read `IMAGERY HIDDEN: <why>`, a note sits on the stage, and Remedies offers **Show
the imagery (no render)** - a layout version through `showImagery()`, no render spent. The page scripts move to `?v=r5` and the
build to `2026-10-06.studio-p27` so a stale island cannot hide the fix.

**Evidence.** `studio-s11-worker` gained the case (10 of 10): a render on a `noImagery` layout and on a plan without a background
region is shown with the note; a region render leaves the ground alone; a layout already showing its imagery is untouched.
`studio-s11-browser` gained the case (10 of 10): a render version written as the earlier worker filed it (image on the version,
`noImagery` still on the layout) opens with the hidden state named under and on the stage, the canvas pixel at the top-left is the
green ground before and the cream photograph after Show the imagery, the new version is kind `layout` with the flag lifted and the
render count unchanged. Re-run clean: `studio-worker` 15, `studio-s2-worker` 8, `studio-p8-worker` 14, `studio-p17-worker` 5,
`studio-p18-worker` 3, `studio-p19-worker` 10, `studio-s8-worker` 5, `jobs-lifecycle-worker` 10, `studio-browser` 26,
`studio-journey-browser` 9, `check` 18 of 18. Not verified from the sandbox: the user's own asset (no access to the live D1); on
deploy, opening it shows the hidden state and the remedy if the layout is in either state, and the Jobs view names the one failed
job the screenshot showed.

## 35. S12 - everything that runs is visible (build studio-p28, page r6)

The brief, in the user's words: "everything is running silently ... add completion percentage ... everything happening silently
should show in the UI as a progress". A ChatGPT draft had arrived as a helper (`docs/studio-progress.js`) and a stylesheet
(`docs/studio-progress.css`) referenced from the page, with no consumer in the island, no worker support (the shape it read,
`progress.activity`, did not exist), and chrome against the shell rules (glass, 14 px radius, an entrance animation). Reviewed,
kept as the starting point, rewritten.

**What can honestly be shown.** The models give no progress during a call: a percentage for a running image generation would be
invented from the clock, and the draft itself said never to do that. So the worker now reports what it is doing - a phase, a
label, and counts where the work is countable - and the Studio shows that, with the elapsed time against how long the stage has
typically taken here. A share is determinate in two places only: the copy stage's channels ("laying out facebook (2 of 2)") and
the run's finished steps ("3 of 7 steps finished"). A model call shows an indeterminate stripe and the words "no share until it
answers".

**Worker (S12a).** `job.progress(patch, lines)` in `stJobRun` persists `progress.activity` mid-run under the attempt's fence
(throttled to one write per 700 ms unless the phase changes); `log.phase()` for the stages; `stClaude` reports the model call
with the model named; `stRenderJob` reports preparing / generating / filing; the copy stage reports composing per channel and
queueing; `done()` closes the activity with `endedAt` and records the duration (KV `studio_dur_<stage>`, the last 40;
`/studio/status.durations`). **A bug found on the way:** `stJobRun` returned the stage's promise rather than awaiting it inside
its try, so a fence thrown when a job was cancelled under a running provider call escaped to the route as `500 studio_failed:
fenced ...` - a cancel the person had just asked for answered as a server failure. It is awaited now; the cancel answers with
the cancelled job and the attempt files nothing. `studio-progress-worker` 3 of 3 reads the job's row inside the mocked provider
calls to prove the phase is visible while the call is in flight.

**Island (S12b).** `STProgress` (`job`, `run`, `jobsForDisplay`, `typical`) is the model; `WorkspaceActivity` is its consumer,
replacing the chips above the work: summary (beacon, the top job's phase, elapsed and typical, counts, the run's finished
steps), cards per job (stage in plain words, asset, phase text or latest log line, bar determinate only from counts, elapsed,
attempt, slow hint, explained error, Retry / Cancel / log). The island polls `GET /studio/job?id=` every 2.5 s for live jobs and
ticks a clock while anything runs or just finished. The header chip opens the panel. The stylesheet is on the Studio tokens: flat
8 px surfaces, no glass, the beacon and the indeterminate stripe the only motion, both off under reduced motion.
`studio-progress-test` 22 of 22 (Node); `studio-activity-browser` 3 of 3: a nine-second render is visible as "the image model is
making the background image at 1K" with an indeterminate bar and "1 running" in the header, then done at 100; a refused render is
failed with the explanation and Retry, and the run counter reads 1 of 2.

**Flow (S12c).** Every stage head carries "What happens next": what the main action runs, what is paid, what the person will see.
Journey 6 of the journey harness moved to the panel's selectors; the journey harness ran 9 of 9 alone (8 timed out only under
four concurrent browser suites). Not done here, said plainly: the image generation engine itself is unchanged - what changed is
that its work is now visible - and nothing live was verified from the sandbox.

**The strip, tightened (the same screenshot).** The second request on that screenshot was the readiness strip itself: Fix layout
appeared twice (beside the issue and again in the action row); the repair note ran "Blocked (1 blocking before, 1 after; left:
geometry 0, readability 1, brand 0, pending 0). The logo still does not read ... Choose a layout variation, move it by hand, or
revise the ground. Still blocking: mark unreadable (logo). Nothing was saved. Move the words by hand, choose a layout variation, or
shorten the copy." - the issue named three times, zero counts listed, and a closing sentence of advice that did not apply to a
logo; and Properties repeated the medium and the imagery the tag line under the stage already carried. Now: Fix layout is offered
once, beside the top issue (the action row keeps Measure again and Download draft PNG, and shows Fix layout only when the top
issue has another remedy); the note is the outcome first ("Blocked."), a compact count naming only the kinds left ("1 blocking
before and after (1 readability)"), the renderer's verdict as it stands (it already names what blocks and what would clear it),
"Nothing was saved", and the next steps as buttons - Undo fix, Move it by hand (opens the layout editor), Layout variations (N of
M pass, scrolls to them) - with no second sentence of generic advice and no "Still blocking" repeat where the verdict names the
issue; Properties' composition facts give the size, the layer count, hidden and locked layers, and leave the medium and imagery
to the tag line. `studio-s11-browser` 11 of 11: the first case now asserts one Fix layout button; a new case locks the Story's
words so the fix has no colour it may change, runs it, and reads the note (outcome, count without zero kinds, the verdict, no
generic sentence, the issue not repeated), opens the editor from Move it by hand, reads the pass count on the variations button
once they are measured, and finds the imagery stated once in Properties.

### 34.12 Words shown twice, padded marks and thin overlays (the 6 October carousel frame)

The third screenshot (Frame 3: the truckie, v3): the support sentence appeared twice - once as the support, once faintly
beneath it with a dash in front, a free "label" the planner had filled with the same words; the logo sat as 43 px of ink inside
a 184 px box (the file is mostly padding) with the validation reading "passed, 4 to look at"; and the request named "overlay
fixes" that did not work well and "logo contrast issues" across the set.

**Words shown twice.** The shared RULES block gained `duplicate_text` (blocking): two live text layers whose displayed words are
near-equal - punctuation and case aside, the shorter at least seven tenths of the longer and contained in it, twelve characters or
more - are a repeat a reader sees twice, whatever the boxes do (a headline that quotes a phrase of the support is not: 22 of 83
characters). The worker's judge carries each text box's displayed words for it, so the finding holds server-side. The version
never carries the repeat in the first place: `stDupText()` in `stAppendVersion` hides a free layer that repeats the headline, the
support, the CTA or the caption (the copy's own layer stays; the words are not rewritten; the note says "hid echo: the same words
as the support, shown once"), and `repair()` hides one filed before this build.

**The padded mark.** `repair()` enlarges a mark whose visible ink is under the minimum width (`mark_small`, now a finding the fix
acts on) about the ink's corner nearest the stage edge - the box scales, the file is never redrawn or cropped - until the ink
reaches the minimum, and keeps the change only when the complete validation finds nothing new blocking on the mark (a collision,
the safe area, its clear space). `mark_padding` stays a warning that says how the mark is judged; it does not by itself call for
a change.

**The overlay first.** For words that do not read, `repair()` now looks for an editable, unlocked panel, band, footer or gradient
that already sits beneath them and covers them, and makes it denser (alpha or opacity 0.85, then 0.95) before any word is
recoloured or plated: one change serves every word on the overlay and keeps the design's own device; the colour and plate steps
remain for words with nothing beneath them. Not changed: a solid panel at full opacity whose fill is simply too light (no density
to add) still goes to the word's colour, then a plate.

**Evidence.** `studio-marks-browser` section 7 (50 of 50): the repeated sentence is `duplicate_text/blocking:support,echo`, the
repair hides the label and keeps the support, no word is rewritten; a wordmark in a box a third of the minimum grows from 42 to
70 px of ink anchored on its bottom-right ink corner with nothing new blocking; white words over a 25% overlay on the cream
photograph fail, the overlay becomes `rgba(10,14,22,0.85)`, the words keep their colour and get no plate, the headline's
contrast rises past the bar. `studio-s11-worker` (11 of 11): the echo is hidden on the version with the note, two free layers
with the same words are blocked by the worker's re-judging, the hidden echo is judged no more. The straddle, layout, scene and
S11 browser harnesses re-run clean with the new rule in force. Not verified from the sandbox: the user's frames (no access to the
live D1); on the next measurement of each, the repeated label reads as blocking with Fix layout hiding it, and the logo's size
is corrected by the same fix.

## 36. S13 - the guided flow from the reviewed mockup (build studio-p30, page r7)

### 36.1 What was reviewed

An interactive mockup of a guided Creative Studio (`design/mockups/creative-studio-guided/creative-studio-guided-mock.html`
on branch `mockup/creative-studio-guided`, with six visual variants beside it). It is a single static page: six steps
(Brief - Set the foundations, Direction - Choose the idea, Copy - Get the words right, Design - Build the creative,
Review - Check & approve, Export - Prepare delivery), a Canva-like design workspace (a tool dock of Design, Text, Images,
Brand, Layers and Partner; a library panel; the canvas with a page strip of formats; an inspector of Properties and a
creative partner), a copy step with one channel at a time and "Mark this copy ready for design", a review preflight
(Copy, Design, Brand, Accessibility) with a human approval that resets on edits, and an export delivery package. Its
progress ("N of 4 demo checkpoints"), its partner's scores and suggestions, and its preflight results are simulated -
the page says so itself in places ("Simulation only", "SAMPLE"). The mockup files stay out of `docs/` (GitHub Pages
serves only that folder); they were read as data and never served.

### 36.2 What was kept, what was wired, what was not taken

| Mockup | AXIOM now | Source of truth |
|---|---|---|
| Six steps in that order | `STAGES`: Brief, Direction, Copy, Design, Review, Export, each with purpose, sub-label and "What happens next" | the project (`flowOf`) |
| Copy before design | Copy step (`CopyStage`); production lands there; with "Imagery: after the copy is ready" no render is spent until Design | `brief.imageryTiming`, the copy stage's `afterCopy` |
| "Mark this copy ready for design" | the agency's copy approval of that exact version (reason `copy ready`); any word change drops it | `studio_approvals` signatures (`stStanding`) |
| "Final client approval happens in Review" | the client review link in Review (P11), separate from the agency's approvals | `studio_shares`, `studio_review` |
| Copy partner: a shorter headline, "Use this headline" | Shorter headline / Plainer words / Three headline options / a free ask, each one `revise` call; options become a text version | the `alternatives` event |
| Dock: Design, Text, Images, Brand, Layers, Partner | `DesignDock`, each going to the existing tool (variations, Copy tab, art direction, Brand tab, layout editor, Art Director); disabled with the reason | the version's mode, locks and role |
| Editable / AI finished toggle | the creation mode stated; a finished creative offers its free editable copy; an editable one cannot become finished (the words would be painted from an unsettled copy) | `brief.creationMode`, `/studio/derive` |
| Page strip of formats | the family strip directly under the canvas | `studio_assets.family` |
| Generate background | Board: Generate imagery (N), the cost confirmed first; `POST /studio/imagery` | `stImageryQueue` -> `stPlanRenders` |
| Preflight: Copy, Design, Brand, Accessibility | read from the record: copy checks, the stored technical validation (blocking findings and warnings named), mark findings, contrast and type findings, alt text; the Art Director's reading as advice | `stChecks`, `studio_validations`, the inspection event |
| Activity bar with a percentage over checkpoints | not copied: the S12 activity panel shows the worker's phases; a percentage only from counts | `progress.activity` |
| Partner scores 1-5, verdict, "Ship" | not copied: the Art Director's real inspection (scores with reasons, missing scores said, never approval) | the `inspection` event |
| Manrope / DM Sans, glass and gradients | not taken: the shell's flat token styling (`docs/studio-flow.css` on the Studio tokens) | the Phase 5 shell rules |

### 36.3 The parallel ChatGPT branch (`chatgpt/local-work`)

Reviewed line by line before anything was taken. Kept, each with a test that fails on the code before it
(`tests/studio-s13-worker.mjs`): a render that keeps an edit made while the image was generated (the bug was real:
a layout the render had to change - the imagery reopened on a type-only ground - was built from the version read
before the provider call and silently reverted a hand move; region renders merged into the old version too); a worker
with no image storage refusing before the call; the judge treating a type-only ground as expecting no photograph and
keeping a browser's "imagery did not load". Kept in the page: a 15 s image decode timeout, ordered reloads, a composition
never reported ready with the previous version's images, variations that show a photograph on file, and an export that
stops with the asset named rather than downloading a bundle with a hole or a blocked tile. Not kept: its progress model
(fixed milestones counted as a percentage of the work, which S12 had already replaced with phases and counts) and a
variant of the stale guard that would have hidden every render landing after an edit as a branch - the same "I cannot
see the render" failure the p27 fix removed.

### 36.4 Verified, and not

Verified in the sandbox with every provider mocked: `studio-s13-worker` (7 of 7), `studio-guided-browser` (6 of 6,
Chromium: the six steps, imagery after the copy with no image call, a copy edit as a text version, ready for design as
the copy approval and its falling away on an edit, the partner's three options and the chosen one applied, the dock
reaching each tool, Generate imagery as one confirmed call landing on the composition, the preflight read from the
measurement with a warning named rather than passed, a missing alt text named, a read-only key), and the studio (26),
journey (9), modes (4), S9 accessibility (5, now auditing the Copy step), S10 (3), S11 (11), activity (3) and actions (2)
browser harnesses on the new steps. Not verified: anything a live model answers, and the deployed worker (the Mac's
`tools/deploy-worker.sh` ships build `studio-p30`; until then `POST /studio/imagery` is an unknown route and production ignores
the imagery timing, while the page's Copy step and preflight work against p29).

## 37. S14 - the product skin from the mockup (page r8)

Asked for: "The UI must be exactly same as this or even better ... like it was designed by a senior UI designer ... advanced
CSS and animations ... development grade." The mockup's design system was read from its stylesheet (palette, type, radii,
spacing) and rendered step by step in Chromium to compare against; the Studio's own markup was then given that language
rather than rebuilt, so every wired behaviour (jobs, versions, measurement, approvals, the activity panel) is untouched.

- **One palette, one place.** `docs/studio-skin.css` defines the mockup palette as `--sk-*` and remaps the Studio's tokens and
  the app tokens its older rules read onto it, inside `#studio-root` only. Fonts: Manrope (display), DM Sans (text).
- **Structure from the mockup:** framed workspace; header with brand mark, project title over campaign / mode / content
  chips, client select; six numbered steps with sub-labels and live notes; editorial stage headlines with an eyebrow; a
  segmented sub-navigation; a Canva-like desk (vertical dock, canvas on a dotted ground with a deep artboard shadow, canvas
  bar, page strip, inspector tabs with an accent underline); copy list with format icons and state pills; direction cards
  with art tiles; preflight rows with thumbnails.
- **Better than the mockup, where the mockup was a picture:** every number on screen is the worker's; the step notes are
  live; the direction tiles are honest text previews; motion is tied to state (arrival, progress, completion, attention) and
  switched off under reduced motion; touch targets reach 44px on coarse pointers; the layout reflows at 1180, 900 and 640px.
- **Not copied:** the mockup's simulated percentages, sample scores, the lucide CDN (icons are drawn inline), its footer.

## 38. S15 - the Creative Studio tab, Back, and the brief engine (build studio-p31, page r9)

Asked for: a Creative Studio tab of its own; the browser's Back to go to the previous page, not to Google; an engine that
understands a written brief, an upload or a news article, analyses it and comes up with the next stage; today's brief pasted
in to be filtered for the client, run against its knowledge and campaigns, then copy and visual narratives - each for an
editable layout or a finished Gemini creative.

- **Tab and history.** A Create group with the Creative Studio tab. Each view is a history entry (`#v=<view>`); the Studio
  pushes its project and stage, so Back walks back through stages, to the library, to the view before the Studio.
- **The process, in order.** (1) The material becomes a source. (2) One model call reads it paragraph by paragraph against
  the client's compiled context (campaigns, approved facts, banned terms, voice, corrections, Mind passages). (3) The answer
  is normalised against what is real: paragraph ids that exist, a campaign the kit has, fact and knowledge ids that were
  given; a paragraph is never both kept and set aside; one not placed is named. (4) The proposal fills only empty brief
  fields and says so; the narratives become directions with their route; the kept paragraphs become the source's focus and
  ledger. (5) The next step is named, with the button for it. Nothing is produced until a person chooses.
- **Filtering holds downstream.** The copy stage reads the analysis (clean angles; claims that conflict with a fact listed as
  not to use; unverified ones to attribute or leave out) and only the kept paragraphs: in the harness, nothing from the gas
  and housing paragraphs of a multi-client daily brief reaches the writer.
- **Routes.** An editable narrative produces live layers over generated imagery; a finished one sets the project to
  Finished creative before production (every S2 safeguard - marks attached as files, words read back - applies).
- **Limits, stated.** The analysis is one model's reading: a kept paragraph can be wrong and the table shows every decision
  with its reason. Uploads are text (.txt, .md, .html); PDFs and Word files go through `tools/engine-ingest.py` or are
  pasted. The first 80 paragraphs are read; later ones are listed as not placed.

## 39. S16 - the Brief Intelligence and Creative Response Engine (build studio-p32, page r10)

Asked for: an engine that understands any input - a written brief, today's brief, a situation, breaking news, a competitor
or political statement, an article, a social post, a screenshot, documents, a URL, and what Axiom already knows - converts
it into a strategic brief, and never jumps from raw material to copy; with situation intelligence (what happened, why it
matters to this client, should they respond), generated and ranked objectives, key messages, topic and issue relevance,
brief cleaning, relevance-based retrieval, a comparison with existing knowledge, response strategies including not
responding, genuinely different creative directions with visual narratives, two production modes, multi-version
production, an Understanding panel before generation, a learning loop, and traceability from source to output.

The pipeline as built: **input** (paste, link, file or screenshot, From Axiom) -> **understand** (input type, every brief
field with its basis) -> **situation** (what, why it matters to this client, respond yes / no / monitor) -> **clean**
(paragraphs kept or set aside with a class) -> **retrieve** (Mind, live narratives, alerts, decisions, earlier choices,
sentiment, facts - by relevance, each with an id) -> **topics and issues** (high / potential / not) -> **compare**
(new, known, supporting, contradicting, gaps, a Creative Intelligence Summary) -> **objectives** (ranked) -> **key
messages** -> **response strategy** (one recommended) -> **directions** (approach, visual narrative, route) -> the team
chooses -> **production** (copy and layouts, or a finished painting, or several narratives as variants; the message kit for
the words that are not tiles) -> approval -> learning (every choice, rejection, edit and verdict logged and read by the
next analysis for the client).

Traceability: every direction carries `trace {source, kept paragraphs, evidence, objective, message, strategy}`; every
version produced from it carries the same in `context.trace` with the direction; every kit piece carries it with its own
checked evidence ids. The page shows it as a **Traceable to** line.

Limits, stated. The reading is one model's: the panel shows every decision with its basis and the kept / set-aside table so
a person can disagree, and nothing is produced until a person chooses. Performance data (CTR, conversions, engagement) is
not yet read into the comparison - the archive holds campaign rows per client but their fields differ by platform; it is
the next slice. Video scripts and motion ideas are text: no video is produced. A paywalled page that the full-text reader
cannot reach is refused with the attempts, never guessed. Uploads are images and PDFs up to 8 MB; Word files are pasted or
go through `tools/engine-ingest.py`.

## 40. S17 - one creative operating system: the guided workflow and the canvas editor (build studio-p33, page r11)

Asked for: the whole Creative Studio reviewed as a production product before launch and made into one structured creative
operating system - a strict progressive workflow with real gating (Brief, Objectives, Strategy, Directions, Copy, Design,
Review), a project wizard, a brief workspace that takes mixed input, a processing view that says what is happening, Axiom's
understanding reviewed before anything is built on it; dependency prompts ("Update Directions / Keep Existing Directions")
so nothing is silently regenerated or destroyed, and no automatic navigation; a rich Directions board; a professional canvas
editor (inline text, a contextual toolbar, fonts, snapping, layers, effects, image adjustments and AI image operations,
shapes and icons, style variations, an AI Creative Director, handles and rotation and marquee, undo and redo, autosave, zoom
and pan, responsive resize, a Creative Quality summary with Fix automatically); meaningful loading states with no invented
percentages; errors that offer Retry, Change input and Continue manually; keyboard shortcuts.

### 40.1 The workflow, held on both sides

A project made in the wizard carries `brief.workflow = 2`. `stWorkflow(p)` works out every step's state from the record -
not started, in progress, processing, needs review, complete, skipped, locked (with the sentence that says what opens it) or
error - and the island and the server read the same answer: the navigator draws it, `stWfGate` refuses a job or a choice
that would skip a step (409 `workflow_locked` with the need), so a stale tab or a direct API call cannot skip ahead either.
What each step needs:

| Step | Opens when | What a person does |
|---|---|---|
| Brief | always | adds the material (text, links, files and screenshots, notes, Axiom items - several at once, read as one), Axiom analyses it, a person reviews the understanding; a campaign change afterwards sends it back for review |
| Objectives | the understanding is reviewed | chooses and confirms an objective, a key message and the topics in play |
| Strategy | the objective is confirmed | confirms a response strategy (Axiom's recommendation marked) and the campaign, or records not responding with a reason |
| Directions | the strategy is confirmed | generates, refines, merges, makes alternatives, saves, sets aside, duplicates, compares, and chooses one |
| Copy | a current direction is chosen | writes the words and the visual narrative per channel (one call, no image) and marks each piece ready for design |
| Design | a piece is ready, or anything was produced | chooses the production mode per ready piece, then works on the canvas |
| Review | a validated piece with ready copy (a finished creative: words and mark read back) | the preflight, the approvals, the client review; Export is a tab here |

Projects made before the guided workflow keep their free order (the old steps report "not used in this project").

**Changing an earlier choice.** A confirm that would leave directions or pieces built on the earlier choice is refused once
with 409 `affects_downstream` and the impact (directions, whether one is chosen, pieces, approvals). The island asks:
**Update directions** (the work stays, marked as built on the earlier choice, and new directions are built on the new one),
**Keep existing directions** (the work stays current under the new choice; nothing is regenerated) or **Cancel** (nothing
written). Copy written on an earlier choice is said once, with Rewrite or Keep, and Keep is per piece
(`brief.intel.keptItems`): the piece named is current again, its neighbours on the same basis are not. Nothing is deleted
anywhere in this path.

**No automatic navigation.** Generation finishes where the person left it: a ready card or a notice with a button ("View
directions", "Open the editable copy"), never a jump. Back walks the history the Studio pushes (S15).

### 40.2 The Directions board and copy before imagery

Each direction card carries the approach, the core idea, the hook, three headlines, the visual narrative, the route and a
**free preview** drawn by the renderer from the direction's plan (no image call). Directions carry the basis they were built
on (`basis {intel, objective, message, strategy}`) and the copy carries it forward on every version (`context.basis`), so
"built on an earlier choice" is a fact read from the record, not a guess. The copy step renders nothing; imagery waits for the
words to be marked ready, because a render spent on words that will change is money spent twice. Then, in Design,
`POST /studio/production {mode editable|finished}` (`stProduction`) goes piece by piece: editable queues the imagery each
composition plans; finished appends a finished version and queues its one painting with the mark files attached; a piece
whose copy is not ready, a copy-only piece, a finished piece asked to be editable, or a locked layout is named with its
reason and the rest go. A finished request with no mark on file fails before any spend.

### 40.3 The canvas editor

`LayoutEditor` (in `docs/studio.js`) with its parts in `docs/studio-editor.js`, drawing through the one renderer:

- **Selection and gestures.** Eight handles (an edge resizes from that edge, in the layer's own frame so a turned layer
  resizes along its own sides; Shift keeps proportions, Alt from the centre; a mark always keeps its proportions), a rotation
  handle (Shift for 15 degree steps; it settles on the square angles within 3), a marquee from the empty stage (Shift adds),
  and snapping of the measured ink - its edges and centre - to the stage edges and centre, the format's safe area, a 10% grid
  when shown and the other layers' edges and centres within 0.8% of the stage (Alt passes), with the guide drawn while the
  gesture lasts. Gestures run on the display's frames; each is one undo step.
- **Words.** Double-click or Enter edits the words where they sit, set in the layer's face, size and colour; a copy role
  writes the approved copy field and saves with the layout as one version; a locked field or a part of a split headline is
  not opened. Each text layer names its words to a screen reader.
- **The floating toolbar** over the selection: font, size, bold, italic, alignment, colour and edit the words for text; fill
  and opacity for a shape; flip, fit and replace for an image; duplicate, lock, order, delete and more for every layer.
- **Fonts.** The picker groups the brand faces, recommended faces and recent ones over a 40-family Google Fonts catalogue,
  with search and preview on hover. A brand-kit font name outside the catalogue is never sent to Google; a face that does not
  load is reported by the validation, never silently replaced.
- **Effects and image treatment.** Drop shadow, outline, glow, blend modes, blur, opacity; brightness, contrast, saturation,
  warmth, tint, sharpness, flip, circle mask, corner radius - drawn by the renderer in the layer's own box, never on a mark.
- **Adding.** Heading, body text, a label; rectangle, pill, circle, triangle, line; an icon from the catalogue; an image from a
  file (`POST /studio/image/upload`, checked by its bytes, kept in the project's uploads).
- **Layers.** Ctrl+D duplicates, Delete removes (a copy-role layer is hidden, so the approved words are never lost; a mark is
  never duplicated or deleted), Ctrl+C and Ctrl+V copy and paste (an image from another project is not carried), Ctrl+G
  groups, Ctrl+] and Ctrl+[ reorder; the Layers panel orders by dragging, hides, locks, duplicates and deletes.
- **Autosave.** An unsaved layout is a draft for this person only (D1 `studio_drafts`, one per person per asset, naming the
  version it was made on) and is offered back after a reload; it never becomes a version by itself.
- **Zoom and pan.** Fit, 50 to 200% and actual size in the control; Shift+1 fits, Shift+0 is actual size, Shift+2 is 200%;
  Ctrl or Cmd with the wheel zooms from 25 to 400%; Space and drag pans.
- **Style variations.** Ten named treatments of the same words, marks and imagery - Minimal, Bold, Editorial, Data-led,
  Social-first, Corporate, Premium, High-impact, Clean, Campaign-style - each measured (and repaired) at the output size;
  "Use this style" is a layout version with no model call.
- **Resize to other formats.** Eight platform presets (Meta square and portrait, Story or reel, LinkedIn link and square, X
  landscape, Display, YouTube thumbnail): one new asset per format in the same family from the composition as it stands -
  words, styling, placed images and photograph - with no model call and no render; a painted bitmap is refused with the way
  forward (make an editable copy first).
- **The Creative quality summary.** Readability, Layout, Imagery, Brand, Accessibility and Platform fit (and Other findings,
  so no finding is dropped) rated Good, Fair or Poor from the renderer's measurement and the copy checks - never a model's
  opinion. **Fix automatically** is the bounded repair (it never changes a word) and is offered only when a blocking finding
  is a layout matter; what no layout move can fix (no imagery yet, a mark that did not load, pixels that could not be read) is
  named with its remedy.
- **The Art Director on the selection.** With layers selected the composer names them and the revise job carries them, so a
  direction like "make it bolder" is aimed where the person pointed.
- **AI image operations** stay edits by description (Gemini's semantic masking): change a marked area, remove an object (the
  marked area is enough), a new background keeping the subject, change the light (the words of the change), restyle keeping
  the content; each states its cost before it runs and is measured for preservation afterwards.

### 40.4 Loading, errors, keyboard

The processing card names the step a job is on from its live activity (S12) and counts only what is countable; a model call
shows elapsed time and the typical duration, never a share. A failure says what failed, that nothing made before was
touched, and offers Retry, Change input and Continue manually. Cancel says that a call already sent may still finish and be
billed. Alt+1..7 move between the steps; the canvas shortcuts work wherever the focus is not in a field, including after the
focused layer has left the canvas. **?** or the Shortcuts button opens the sheet of every shortcut (Selection, Layers, Words,
Gestures, History, View, Studio), written from the same list the editor answers to, naming Cmd on a Mac and Ctrl elsewhere;
while it is open the canvas takes no key.

### 40.5 What the ported suites found

Moving every browser suite onto the wizard and the seven gated steps (`tests/studio-flow.mjs` holds the shared steps) found
defects that are fixed in this release, each now covered: the renderer fetched any brand-kit font name from Google Fonts;
Design locked itself after production when a word changed, taking the canvas away from work already on it; the header named
the old intake's creation mode on guided projects; analysis was offered without a model key; the empty library promised a
start "straight to production"; the Layers panel squeezed a layer's name to nothing beside its order controls; Review's lock
spoke of validation for a painted bitmap; a new job did not appear until the next refresh, so the processing card was never
seen while the job ran; after Delete hid the focused layer the keyboard fell to the page and Ctrl+Z no longer reached the
editor; a text layer did not say its words to assistive technology; Ctrl+Shift+] and Ctrl+Shift+[ (to the front, to the
back) never fired, because with Shift held the key arrives as a brace; and Alt+1..7 never moved between steps on a Mac, where
Option with a digit types a symbol (both are now read by the key's code). The floating toolbar sits over the layer above a
selection, so the older suites now reach a covered layer through the Layers list, as a designer would.

### 40.6 Limits, stated

- Every model step in this release (analysis, objectives, strategy, directions, copy, the Art Director) ran against mocked
  providers in the harnesses. No live model output was judged here.
- Image operations are by description, never a pixel mask; there is no upscaling and no cut-out to transparency in the
  editor. A removal or relight can change more than asked: the preservation measure says how much, and a person decides.
- Handles appear for one layer at a time; a multi-selection moves, aligns, distributes, groups and reorders but is not scaled
  as one. A turned layer snaps by its box rather than its ink.
- Fonts come from Google Fonts at run time; the sandbox has no network, so the harnesses prove that a face that fails is
  reported, and real loading is seen only on the live page.
- A draft is one per person per asset: two tabs of the same person on one asset keep the later autosave.
- Projects made before the guided workflow are not moved into it; they keep their free order.

### 40.7 Suite figures

`npm test` on the final code: **108 of 108** - the 21 checks (worker syntax and ASCII, the RULES block byte-identical in
worker and renderer, every page script parses, nothing private in `docs/`), 53 backend harnesses and 34 browser harnesses,
1,064 cases in all, every provider mocked and nothing spent. S17's own: `studio-s17-worker.mjs` 13, `studio-s17-editor-worker.mjs`
8, `studio-s17-render-browser.mjs` 28, `studio-s17-browser.mjs` 8, `studio-s17-editor-browser.mjs` 12. The suites moved onto
the wizard and the seven steps: `studio-browser` 26, `studio-journey` 9, `studio-guided` 6, `studio-modes` 4, `studio-brand` 4,
`studio-s9` 5, `studio-s10` 3, `studio-s11` 11, `studio-s15` 4, `studio-s16` 4, `studio-layout` 211, `studio-editor` 6. The new
keyboard case was run against the old key handling first and failed on each half (the bracket with Shift, Option with a
digit), as a new defect's test must.

## 41. S18 - the focused studio (build studio-p34, page r12)

### 41.1 The baseline, before anything was changed (S17, build studio-p33, commit 54ac0cc)

Measured with `tests/studio-s18-shots.mjs before` (one guided project parked at each step, mocked providers) and the
reference mockup `creative-studio-guided-mock.html` (dock 54 px | library 166 px | canvas | inspector 255 px under one header
and one navigator, everything inside the window). Concrete failures, each seen in the captures:

1. **Three shells stacked.** Inside the Studio the AXIOM masthead, the full news navigation (two rows), the scope bar and its
   note take 225 px at 1440 x 900 before the Studio's own header (another 70-95 px), its navigator (65 px) and the stage
   head. A third of the window is chrome that has nothing to do with the work.
2. **The artwork is not in the window.** At 1440 x 900 the Design artboard occupies y 679-1139; at 1920 x 1080 y 621-1261.
   Nowhere does it fit by default.
3. **The Creative Director's composer is a page away.** y 1348 at 1440 x 900, y 1238 at 1920 x 1080: under an explanatory
   paragraph, the review card and the whole project thread.
4. **Four names for one assistant.** Partner (dock), Art Director (tab, panel head, thread), creative partner (stage note),
   Creative Director (nowhere).
5. **Duplicated controls.** Edit layout twice on the asset bar, Review / Export both in the header and as a stage, Fix layout
   beside the top issue and in the Quality tab, the inspection's correction twice (review card and thread).
6. **Conversation mixed with logs.** "Job queued: analyse", "Source added", "workflow" events sit between the team's
   directions and the answers, on every step.
7. **Editing hides behind a mode.** The canvas shows the artwork; selecting a layer needs "Edit layout" first, and the editor's
   panels then appear in other places (Properties tab, left panel).
8. **Every stage repeats itself.** Eyebrow, headline, purpose paragraph, a "What happens next" box and a status strip before
   the first input; the brief step's composer starts below y 760.
9. **Export is a hidden sub-tab** of Review ("Preflight and approvals | Export") with no summary of what the package holds.
10. **Save state contradicts itself.** "Saved" in the header beside "Unsaved layout" in the editor, no distinction between a
    draft, a pending save and a version.
11. **The client accent never reached the interface**: `studio.js` set `--st-client`, `studio-skin.css` read
    `--st-client-accent`; every client was cyan.
12. **Narrow screens**: at 390 px the scope bar fills the first screen and the step navigator scrolls sideways over the work;
    the assistant is thousands of pixels down.

Five reported defects reproduced first in `tests/studio-s18-browser.mjs` (all five failed on the baseline): the composer
cleared before the request succeeded; Enter submitted past the Send button's checks (and cleared the words while a request
was in flight); the composer outside the window; the accent variable mismatch; the correction shown twice.


### 41.2 What changed in the structure

- **One frame, owned by one stylesheet.** `docs/studio-shell.css` is now the only place the Studio's frame is laid out
  (header, navigator, body grid, the Design workspace, the inspector, the drawers). The frame rules that had accumulated in
  `studio-skin.css` (155 lines), `studio-guided.css`, `studio-flow.css` and the Studio block of `index.html` (70 lines) were
  removed rather than overridden; the skin keeps colour and type only. `go()` in `index.html` sets `body.in-studio` while the
  Studio is open, and only then are the AXIOM masthead, the news navigation and the scope bar folded away. Every other AXIOM
  view is untouched; **Back to AXIOM** in the Studio header returns to the front page (asking first over an unsaved layout).
- **One header.** Back to AXIOM, the Studio's name, the project (title; client, campaign, content type and creation mode on
  one line beneath), then the save state, the jobs, whether the models are configured and a help button. In the library the
  header carries the client select and the build.
- **Stage heads that answer the five questions.** Eyebrow, one headline, one sentence of purpose, and two facts - *Needs*
  (what this step requires; when it is blocked, what blocks it) and *Main action* (what the primary button does and whether it
  spends a model call or a render). "What happens next" folds behind the step's help button. Review is now **Review &
  Delivery** with Delivery as its own tab: what is in the package, what is left out and why, and one button that names the
  count.
- **Design is a workspace, not a page.** Tool dock (Design, Text, Images, Brand, Layers) | a contextual library that opens
  beside the canvas for the tool chosen and closes again | the artboard | the inspector. The artboard is fitted to the space it
  has with container queries (`cqw`/`cqh`), so it is in the window at every size; zoom, Fit, guides, checkerboard, Preview and
  full screen sit in one bar above it, the page strip of the family under it. **The canvas is the editor**: there is no "Edit
  layout" mode; a layer is selected on the artboard directly, with every S17 capability (handles, rotation, snapping, marquee,
  inline text, undo, drafts, framing) and the editor's panels shown in Properties. A finished bitmap or a locked layout shows
  the artwork without handles. Guides and outlines draw only on hover and selection, never in Preview or the export.
- **The save state is one vocabulary.** *Unsaved changes* (the canvas differs from the version), *Saving...*, *Draft saved*
  (kept for this person only, offered back after a reload), *Version saved*, *Not saved* (a failure, with a retry) - in the
  header and on the canvas foot, never contradicting each other.
- **The theme contract.** `studioTheme(kit, campaign)` picks the accent from the campaign (`accent`, a new optional field in
  the kit's campaigns), else the client's palette primary, else the neutral Studio accent, and computes an ink that reads on it
  (`--st-client-accent`, `--st-client-ink`). It colours the interface only: selection, the current step, the primary button.
  The artboard's surround stays neutral and nothing recolours the creative. Tested with MCA (teal), HOOF (its campaign accent)
  and a client with no kit (neutral).

### 41.3 The right panel

Two modes and two controls, in one tab row: **Properties** (the selection: a text layer's type and box, a mark's variant,
placement rule and readability, the photograph's framing, or the composition's facts when nothing is selected) and
**Creative Director**; **Checks** (the quality summary, the measurement, the readiness strip, and the human approval of the
version, kept apart) and **History** (the versions and what the Studio used). Brand moved into the Brand tool of the dock.
"Partner", "Art Director" and "creative partner" are all **Creative Director** now, in the island, the progress panel and the
worker's own messages.

The Creative Director has three views and one scroll region with the composer anchored under it:

- **Review** - the one current review of the asset: the version it judged and whether that is still the current one
  (*outdated: judged vN* when not, and the correction then asks before applying), what the model saw (the composed tile or the
  imagery only), the round, the top issue first, each score with its reason, what it did not score, the words it read, the
  verdict, and the correction - editable, applied once. "Ship" is stated as an opinion; approval stays with a person in Review
  & Delivery. **Review vN (1 model call)** asks for a new one.
- **Ideas** - the suggestions for this version, each with what changes, what stays, its basis and its cost; *use as
  instruction* fills the composer, *apply* runs it (one model call, confirmed). New directions link to the Images and Design
  tools rather than repeating their controls.
- **Conversation** - the team's instructions and the answers about this asset by default, or the whole project; the scope is
  named above it. The Studio's own log (jobs queued, sources added, workflow events, render chips) is folded into a separate
  "Studio log", so the conversation reads as one.

Below 1180 px the inspector and the library are drawers (Escape closes them); at phone width the step navigator, the stage
head and the canvas stack, and the inspector opens over the work.

### 41.4 The five reported defects, fixed and tested (`tests/studio-s18-browser.mjs`)

1. **Send cleared the words before success.** `directTeam` now answers whether the worker accepted the job; the composer keeps
   the text until then, and a refusal gives it back with the reason, Retry and Edit.
2. **Enter bypassed the checks.** Enter goes through the same `why()` as the Send button: not while a request is in flight
   (the words stay), not during an IME composition (`isComposing`, the composition events and keyCode 229 are all read), not
   empty, never twice (a once-key guards the request).
3. **The composer was outside the window.** At 1440 x 900 the composer, the artboard and the step navigator are all inside
   the window without scrolling the page; also asserted at 1920 x 1080, 1024 x 768 (drawer) and 390 x 844 (drawer).
4. **The accent never reached the interface.** One token name from end to end, a readable ink, and the artwork untouched;
   asserted for two clients and for the neutral fallback.
5. **The correction appeared twice.** One current review holds it; the conversation no longer repeats the inspection's
   controls; one `textarea[id^=fix-]` on the page.

The investigations, each now a test in the same file: switching assets while an instruction is in flight (it goes to the
asset it was written about, and the composer then names the new one); a review of an earlier version marked outdated once the
words change; the conversation following new messages only while the reader is at its foot; a double click on Apply sending one
request; the save state moving through unsaved, draft and version; a read-only key seeing the canvas without handles, composer,
save line or review controls. The canvas editor is keyed by the version, so a selection never survives onto another version; a
failed save says *Not saved* with a retry, and the words stay on the page.

### 41.5 Activity

Unchanged in substance from S12 and still the rule: phases are the worker's, a share is shown only where there is a count
(channels written, renders queued, the steps of a run), and an image call is indeterminate with its elapsed time and the
typical duration. In Design the live jobs sit in one line above the canvas rather than a block of cards.

### 41.5a Measured after (`tests/studio-s18-shots.mjs after`, the same seeded project as 41.1, mocked providers)

| Window | Document height | Design artboard (top + height) | Creative Director composer |
|---|---|---|---|
| 1440 x 900 | 900 at every step (was taller than the window) | y 268, 455 px, in the window (was y 679-1139, below the fold) | y 752, in the window (was y 1348) |
| 1920 x 1080 | 1080 at every step | y 268, 658 px, in the window (was y 621-1261) | y 932, in the window (was y 1238) |
| 1024 x 768 | 768 at every step | y 268, 323 px, in the window | in the inspector drawer, one tap (`.st-insp-toggle`) |
| 390 x 844 | 844 at every step | y 333, 229 px, in the window | in the drawer, as above |

No step scrolls the page and nothing scrolls sideways at any size. To make room for the artboard, the Design foot
went from four rows to two: the page strip shares a row with the measured / save line and the composition tag, and in
Design the readiness strip clamps its explanation to one line (the full readiness sits in Checks). Guides (safe area,
likely subjects) are off by default and remembered per browser (`ax_studio_guides`). An outline someone asked for
("show on the tile") shows whether the guides are on or not. On a phone the floating Properties and Creative Director
button has room to scroll past. The mockup's artboard is about 505 px in a 1050 px frame; ours is 455 px in 900, with
the measured state, page strip and readiness the mockup did not have. The before / after sheet was composed from the
captures (Design, Creative Director, Brief, Review & Delivery at 1440, the mockup, and the phone and tablet Design).

### 41.6 Limits and what is not verified

- Every capture and every test runs against the worker module in-process with **every provider mocked**; no paid generation
  was run. The imagery in the captures is synthetic.
- The comparison with the mockup is of proportions and hierarchy; the mockup's simulated scores, progress and approvals were
  not adopted - every figure in the Studio comes from the record.
- The legacy views inside the island (Sources, Sequence, Recipes and usage, the Brand workspace's long tables) inherit the new
  frame but were not redesigned.
- At phone width Design is usable but cramped: the asset title truncates beside the zoom control and the canvas foot
  scrolls inside its own region. The canvas editor's tool row scrolls sideways (faded at its edge) rather than wrapping.
- The Studio's frame was rebuilt; AXIOM's other screens were not touched, but `index.html`'s Studio block lost its frame
  rules, so a page served with an older `studio-shell.css` cached would look wrong until reloaded (the page scripts and
  styles carry `?v=r12`).

### 41.7 Compatibility and deployment

- The page (`docs/`, `?v=r12`) works with the deployed p33 worker: every route it calls exists there. Two things need the
  p34 worker: the campaign `accent` field is kept by `kitStructured()` only from p34 (an older worker drops it, and the
  accent then falls back to the client's primary), and the worker's own messages say "Art Director" until p34 is deployed.
- Deploy the worker with `tools/deploy-worker.sh` (never `wrangler deploy` from the repository root); the deploy script proves
  `2026-10-07.studio-p34` on `/engine/status`. No D1 migration, no new secret, no new binding.
- Nothing was deployed and no live model or image call was made in S18.

## 42. S19 - data safety, the canvas workspace and an exact Creative Director (build studio-p35, page r13)

### 42.1 Problems found, and their root causes

Baseline: S18, commit 225aa54 (build p34, page r12). Each data-safety defect was written as a failing test first
(`tests/studio-s19-browser.mjs` A-C; all failed on the baseline, `s19/baseline-fail.txt` in the session scratchpad).

1. **A version save destroyed the recovery draft before the save succeeded.** `save()` in the layout editor discarded the
   server draft and cleared its own state, then posted the version; a refused or timed-out save left nothing to recover, and
   autosave stopped. Root cause: discard was sequenced before the acknowledgement, and unconditional on the server.
2. **A conflict while saving dropped the words typed on the canvas.** `putLayout` retried a 409 with the layout only; the
   `copyPatch` of the same edit was not carried into the retry. Root cause: one logical edit (layout + words) travelled as two
   things, and only one of them through the conflict path.
3. **Fast navigation lost edits.** The working layout lived in the editor component; leaving the asset inside the 1.2 s draft
   debounce (or with a text field open) unmounted it with the edit. Root cause: unsaved state owned by a component's lifetime.
4. **The Creative Director could be sent nowhere, or anywhere.** Outside Design it was given no asset, so its "This asset"
   target pointed at nothing; the copy partner's quick asks relied on the app-wide selection, which could be empty while Copy
   showed its first piece; a direction for "this asset" was therefore sent with whatever was selected elsewhere, or refused
   only at the worker. Root cause: the target of a direction was implicit state, not named by the sender.
5. **Review findings could not be acted on.** An inspection named problems in prose only - no element, no statement of what a
   correction keeps or whether it renders, no undo.
6. **Generated is not visible.** An image on record that the browser failed to fetch was noted only in the composition tag;
   the tile looked finished. Root cause: one boolean (image key present) stood for both "generated" and "drawn".
7. **Interface weight.** The tool row showed every arrangement control, disabled, with nothing selected; the reframing bar
   sat over the artwork; Copy listed its pieces twice (rail and its own list); a running job pushed the canvas down as a panel.

### 42.2 What changed

- `docs/studio-merge.js` (`STMerge`): the three-way merge of one canvas edit (layout by layer id + copy fields) against the
  version it was made on; conflicts go to `ConflictDialog` (Keep mine / Keep theirs / item by item / Cancel).
- `saveEdit()` carries the whole edit through every round, posts with an op id, verifies the saved version contains it,
  and only then calls the guarded discard. Worker: `POST /studio/version {op}` is idempotent per asset
  (`json_extract(context,'$.op')`), never bypassing the revision check for a different op; `POST /studio/draft/discard
  {savedVersion}` deletes only the draft on that base written no later than the version.
- `WORK` (`window.STWork`): the working copy outside the editor, per key fingerprint and asset, in memory and localStorage,
  flushed on `pagehide`; the open text field's words fold into it as they are typed.
- Canvas workspace: contextual tool row, View menu, crop mode with Apply / Cancel in the tool row, folded secondary
  sections, `usePanelWidth` for the inspector and the tool panel (pointer and keyboard, remembered), an inspector that folds
  to a rail, layer search / swatches / rename, a one-line activity in Design, one list of pieces in Copy.
- Creative Director: the asset on screen in every stage (picker outside Design), only real targets with counts, a refusal
  instead of a widened target, findings and corrections with `element` / `layers` checked against the judged version,
  Changes / Keeps / Needs / Lands as, "select it", Undo after a correction.
- `imageryState()`: queued, generating, failed (last usable kept), loading, did not load (load again), hidden, none, drawn.
- Checks state which saved version they judge while the canvas holds unsaved changes.

### 42.3 Tests

New: `studio-s19-browser.mjs` (16: A-C data safety and their variants, D tool row, E panels, F layers, G Copy, H the
Creative Director's scope and targets, I review elements, J a late render merging with unsaved edits, K imagery that did not
load, L the scope of Checks), `studio-s19-worker.mjs` (8: op idempotency, the guarded discard, per-person drafts, read-only,
review elements, HOOF / MCA identity separation), `studio-merge-test.mjs` (10), `studio-s19-perf-browser.mjs` (3).
Updated for the new interface, never weakened: the activity harness reads the one-line form and opens details; the framing
harness uses Apply / Cancel; the effects harness opens its section; studio-browser reads Copy's own list and the
Conversation tab; studio-s9's issue highlight keeps the Checks tab open.

### 42.4 Performance, measured

`tests/studio-s19-perf-browser.mjs`, headless Chromium in the cloud sandbox (no GPU), a 1080 x 1350 composition of 50
layers over a photograph with three salient regions. Same harness on the S18 baseline and on S19:

| measure | S18 | S19 |
|---|---|---|
| full draw at 1080 px, median / worst | 4.4 / 6.5 ms | 4.6 / 8.3 ms |
| validate(), median / worst | 34.8 / 49.6 ms | 32.3 / 44.2 ms |
| frameSuggest(), median / worst | 2.6 / 7.3 ms | 2.1 / 3.5 ms |
| drag, frame interval p50 / p95 / worst | 16.7 / 16.7 / 16.8 ms | 16.7 / 16.7 / 16.8 ms |
| drag, long tasks (> 50 ms), during and after | 0 / 0 | 0 / 0 |
| drag, pointer to next frame p50 / p95 | 12.3 / 15.4 ms | 12.6 / 15.0 ms |
| keyboard nudge, input to paint (Event Timing) p95 | 32 ms | 32 ms |

The canvas met the budgets (60 fps while dragging, interaction p95 under 100 ms, no long task) before S19 and still does;
S19 added no measurable cost. validate() of 50 layers is the heaviest single call (up to ~50 ms); it is debounced 250 ms
after an edit and never runs during a drag. Provider latency (model calls, image generation) is not in these figures: it is
reported per job by the activity panel (`studio_dur_<stage>`), separately.

### 42.5 The screen, measured

`tests/studio-s19-shots.mjs before` (on the S18 checkout) and `after`, the same seeded projects, every step plus a layer
selected, reframing, a validation failure, the Creative Director and a job running; `tests/studio-s19-sheet.mjs` lays them
side by side (`tests/shots/s19/compare-<size>.png`, ignored by git). Artboard height in the Design step:

| state | 1440 x 900 | 1920 x 1080 | 1024 x 768 | 390 x 844 |
|---|---|---|---|---|
| design, nothing selected | 455 -> 454 px | 658 -> 656 | 323 -> 322 | 229 -> 229 |
| a job running | 330 -> 410 px | 533 -> 612 | 198 -> 282 | 122 -> 167 |
| a layer selected | 455 -> 454 px | 658 -> 656 | 323 -> 293 | 229 -> 229 |
| reframing | 455 -> 450 px | 658 -> 652 | 323 -> 322 | 229 -> 229 |

A running job no longer pushes the canvas down (+24% to +42% of artboard height). At 1024 px a selection's arrangement tools
wrap to a second row (30 px less artboard) where S18 cut them off at the edge of the row; on a phone the row scrolls
sideways instead. The Creative Director now appears in Copy (no S18 capture exists for that state).

A note on method: the first "after" run showed the S18 interface. A static server left running from the baseline capture
still held the shots port and served the old pages; the captures were discarded, the server stopped and every "after"
capture retaken. Figures above are from the retaken set.

The whole suite (`node tests/run.mjs all`) ran 114 suites: 113 passed and `studio-s17-browser` failed once on a step that
was clicked while still locked (the reload after the previous choice had not landed). It passed alone, twice, and under
4x CPU throttling; the harness now waits for the step to open before clicking.

### 42.6 Limitations

- Measured on one machine class (headless, no GPU); a designer's laptop with a large photograph and a high-DPI canvas will
  differ. The harness is in the suite so a regression shows.
- The merge resolves at layer granularity: two people changing different properties of the same layer is a conflict a person
  decides, not merged property by property.
- Review elements are as good as the model's naming: an element is shown only when this version has it; a correct finding
  the model did not tie to a layer is shown without "select it".
- Imagery load state is per browser: "did not load" says this browser could not fetch or decode it, which may be a network
  matter rather than a missing file.

## 43. S20 - an agency workspace: four defects, five phases, a canvas that dominates (build studio-p36, page r14)

Baseline: commit c51d813 (S19, build studio-p35, page r13). Every provider in the harnesses is MOCKED; nothing in this
section was generated by a real model, and nothing was deployed.

### 43.1 Four defects, each reproduced by a failing test first (commit 870f4ba)

| | Defect | Root cause | Fix | Tests |
|---|---|---|---|---|
| A | A suggestion applied for one asset was sent as a whole-set instruction | Apply reused the composer's target and sent no asset or version | Every send carries an explicit scope (target, asset, version, layers); a suggestion carries its own; before sending, the server's current version is read and a suggestion made for an earlier version is refused with the reason; the worker refuses a revise job whose version moved (`stale_version`, not retried) | s20-browser A, A2, A3; s20-worker |
| B | Editing while a save was pending lost the newer edit | The acknowledgement of save A cleared the working store and the server draft, which by then held edit B | A save is bound to an immutable snapshot (`pending` in the working store); the acknowledgement clears only that snapshot; newer edits are rebased onto the saved version by a three-way merge; drafts carry a sequence (`seq`: a late older write never replaces a newer one); after a save, drafts written before the snapshot's moment (`upto`) are discarded and later ones kept; a save cut off by a reload keeps its snapshot named (outcome unknown) | s20-browser B, B2, B3, B4; s20-worker |
| C | Concurrent reordering silently dropped one person's order | Stacking order was not merged: one array won | Order is merged pairwise as document state; an incompatible order is a conflict of kind `order` in the conflict dialog; additions, deletions and groups are placed by their neighbours | merge-test (15) |
| D | The lock check missed family and leading | A short list of guarded properties | One contract, `ST_LOCK_FREE` = name, renamed, locked: every other property of a locked layer is protected on manual saves, in the editor, in AI layer edits (`stApplyLayerOps`), in repair, and when resizing to another format (`stKeepLocked`: every property but the box and type size); an unlock is explicit and recorded in the version note | s20-worker (11 lock fields, locked words, rename, unlock, resize) |

The S17 editor's autosave case found a second B-family defect on the way: after a save, the rev-guarded discard kept an older
draft, which was then offered back as "restore" and blocked autosave. The discard by `upto` is the fix.

### 43.2 Five phases over seven gates

The navigator shows **Brief, Explore, Copy, Design, Review & Deliver** (`PHASES` in `docs/studio.js`); the worker's seven steps
and gates (`stWorkflow`) are unchanged. Brief holds Understanding, Objectives and Strategy as steps shown in its head with their
states; Explore is the directions; Review & Deliver holds approvals and the delivery package. A phase's state is the first of its
steps that needs attention (error, processing, review, in progress); a click lands on its first open step on a guided project, on
its first step otherwise. Alt+1..5 moves between phases. The navigator sits in the header - one 50px bar for the project, the
phases and the status - instead of a bar of its own.

Each phase answers three questions in one place: **what am I working on** (the "Working on" line with the step's note), **what
needs attention** (blocked with the reason, needs review, processing, or "Your decision: ...") and **the next action** (one
primary button). What a phase needs, produces and decides, and what happens next, are behind the help toggle.

### 43.3 The Design workspace

Design has no stage-head row: its views (Canvas, Board, Recipes, Jobs) and its one main action ("Continue to Review", in the
campaign accent) ride in the canvas bar beside the zoom; Checkerboard, Compare and previous / next asset fold into More. The
readiness line under the canvas is one line. Measured in the app (`tests/studio-s20-shots.mjs`, the same seeded project before
and after, 4:5 Instagram tile, library closed, inspector open):

| Window | Before (S20a) | After (S20) |
|---|---|---|
| 1440 x 900 | 454 px | **618 px** (target 560) |
| 1920 x 1080 | 657 px | 798 px |
| 1024 x 768 | 322 px | 486 px |
| 390 x 844 | 229 px | 324 px |

W1 in `tests/studio-s20-browser.mjs` asserts the 1440 figure in the app on every run. On a laptop the inspector opener is an
edge tab; on a phone the header is two rows and the main action stays.

### 43.4 The Creative Director

Three areas: **Review**, **Explore** (formerly Ideas) and **Conversation**. The scope line always names client, campaign, asset,
version and the selection ("no layer selected (the whole tile)" when none). Each suggestion states Changes, Keeps, Scope (the asset
and version, "only"), Generation (no render / needs a render, proposed first), Why and Basis (rule, preference, reference,
inferred - with what each means). **Edit instruction** puts it in the composer and sends nothing; **Apply** sends it as it stands
with its own scope, and once its version lands the card offers **Undo** (restore the version before as a new version). A visual
preview before applying is not offered: it would need the model call it previews; the result is a version that History compares.

### 43.5 Generation and diversity

- **Composition diversity** beside the argument diversity: `stCompDescriptor` reads what each direction says it would draw
  (medium, imagery full / split / inset / chart / none, where the words sit, type scale, palette words) and
  `stCompositionDiversity` scores the set (medium 0.3, imagery 0.25, words 0.2, scale 0.1, palette 0.15); a pair under 0.3 apart
  is named as looking alike on the page. It is a reading of descriptions, not of rendered pixels, and says so on the board, in the
  job log and in the event (`argument`, `composition`, `lookalikes`).
- **Sketches by plan:** each direction card's free preview is laid out from its descriptor (image areas as dashed sketch boxes,
  words where it says, the type scale, the palette), labelled "sketch: ... nothing generated"; Explore leads with all the
  sketches side by side above the long cards.
- **Preservation choices:** Refine and Explore take an optional Keep (the photograph, the approved words, the composition); a
  tick is sent as an explicit answer the worker binds; nothing ticked keeps each action's own defaults. Layout alternatives
  always keep the photograph and the words; a new design sets its own.
- Both production modes are unchanged (editable composition; Full AI finished bitmap read back before approval; Switch to
  Editable makes a derived asset).

### 43.6 Knowledge and validation

- **The campaign address is resolved explicitly** (`stCampaignUrl`): the campaign's own URL from the kit, or `unresolved` -
  never another campaign's. `stChecks` flags any web address shown on a piece that is not the campaign's (`url_mismatch`, naming
  the campaign it belongs to) and any address on a piece with no resolved campaign URL (`url_unresolved`). The Brand tool shows
  the resolved address, its source and the campaign CTA. HOOF and MCA addresses cannot be swapped silently.
- Type sizes are shown and typed in **pixels at the output size** (the layout still stores a share of the width so it scales
  with the format); tracking in thousandths of an em.
- **Fix layout** offers "Compare before and after" beside Undo fix.

### 43.7 Higgsfield (section 10 of the request)

Not built. From this environment `docs.higgsfield.ai`, `cloud.higgsfield.ai` and `platform.higgsfield.ai` are refused by the
egress proxy, the worker holds no Higgsfield credential, and the API could not be read or tried. An adapter written against an
API nobody here could verify would be invented; the image path stays Gemini. To evaluate it: read the image-generation and
marketing-studio-image pages, put a key in Cloudflare as a secret, and add it as a second provider behind `nanoRender`'s
interface (server-side only, the same job records, no second generation system).

### 43.8 Performance (`tests/studio-s20-perf-browser.mjs`, headless Chromium, 50-layer composition)

| Part | Figure |
|---|---|
| Canvas: draw / measure / validate at 1080 x 1350 | median 4.8 / 0.7 / 35.9 ms (worst 7.9 / 1.5 / 47.9) |
| Canvas: drag | frame interval p95 16.8 ms, pointer-to-frame p95 17.4 ms, no long task |
| Canvas: keyboard nudge | p95 32 ms of the presses Event Timing reports (it reports only those over 16 ms) |
| Network: /studio requests opening and saving | 7 requests, p50 17.7 ms, p95 66.4 ms - the worker in this process over SQLite, not the deployed worker |
| Provider | not measured: mocked here; real figures come from `/studio/status` durations on the deployed worker |

Interaction p95 is under the 100 ms budget in every measured interaction.

### 43.9 Limitations

- Every harness runs with providers mocked; no real model or image call was made, and no generated output is claimed.
- The brief-to-export path is demonstrated by `studio-journey-browser.mjs` (mocked); `tools/studio-demo.py` was not run (it
  spends real calls and needs the deployed worker and approval).
- Composition diversity reads descriptions; it does not look at rendered images.
- The 1920 / 1024 / 390 layouts are coherent in the captures; the 390 artboard is 324 px, a phone is not a production surface.
- Not deployed: the worker build `2026-10-07.studio-p36` and page `?v=r14` go live only when the branch is merged and the worker
  is deployed from the laptop.

## 44. S21 - what the first live run found, and the fixes (build studio-p37, page r15)

### 44.1 The run

On 7 October 2026 the demonstration ran for the first time against the live worker with real Claude output:
`tools/studio-demo.py --cases hoof,mca --approve-calls 12`, no images approved (typographic tiles). It spent 10 model
calls and no renders. What held: three genuinely different directions per client (HOOF diagram / carousel /
typographic, diversity 0.91; MCA carousel / typographic / diagram, 0.90), the refinement as a free layout version, the
adaptation to the other channels, the mark separation (HOOF tiles carry only the HOOF wordmark, MCA tiles only the MCA
logo; isolation clean), Fix layout naming what it could not fix, and the share gate refusing failing work. What failed:
none of the seven composed tiles passed the technical validation, so neither case reached client review.

| Case | Tile | Blocking after repair |
| --- | --- | --- |
| HOOF | Instagram 4:5, Facebook 1:1 | `occluded` (text2 under shape3) |
| HOOF | LinkedIn 16:9 | `occluded`, `unreadable_type` x3 |
| MCA | LinkedIn 1:1, Facebook 4:5, Facebook 1:1 | `off_canvas` (text13, text14), `mark_unreadable` (logo) |
| MCA | Facebook story 9:16 | `mark_unreadable` (logo) |

The mocked harnesses could never have shown this: the stub plans were written to pass.

### 44.2 Causes and fixes (each reproduced by a failing test first)

**A. An intended device read as occlusion.** The HOOF refinement ("Labelled strike, louder fact") drew a bar through
the myth. The validator has an exception for an intended overlap (`overlaps` on the layer), but the plan schema had no
such field, `stPlanNormalise` did not keep one, and `stLayoutToPlan` (adaptation) dropped it. Fix: elements carry `id`
and `overlaps`; the normaliser resolves the pair on both layers when the words still read through the device (the
device under 45% of the words' height, or translucent at 60% or less, or covering a third of their box at most) and
drops an opaque block with the reason; a thin device across words with nothing declared is recognised as a strike or
an underline and recorded (`layout.intended`). The rules tell the planner a strike or underline is the words' own
emphasis: `strike` is a new emphasis, drawn by the renderer through each line after the letters, and offered in the
editor. `overlaps` is in the keys adaptation carries.

**B. Marks placed on grounds they do not read on.** Nothing told the planner what the marks look like; the MCA logo
file is about 80% transparent padding with dark ink, placed on a dark ground, and the logo had no approved variants
(only wordmarks did), while repair never boxes or recolours a mark. Fix:
- `stPngInk` decodes a PNG in the worker (8-bit, any colour type, transparent or opaque, up to 6 MP) and reads the
  ink: tone, relative luminance, ink share, whether the file is opaque. `brMarkInks` caches it per file version in KV
  `mark_ink_<v>` and attaches it to the kit as read (`logoInk`, `logoVariants[].ink`, `wordmarks[].ink`); it is never
  written into the stored kit.
- Logo variants: `POST /brand/kit {logoB64, logoVariant, logoTone, logoDefault}` stores an approved variant under an
  immutable key `brand/<ns>/logo/<variant>/<v>` beside the primary logo; `removeLogoVariant` retires one;
  `/brand/logo?ns=&variant=&v=` serves it; `tools/brand-logo.py <file> --ns mca --variant white --tone light`.
- `stGroundAt` computes the ground the plan itself paints under a box (the stage colour or gradient, then every shape
  over it; null over imagery, where the browser measures). `stMarkLayers` takes the approved file that reads there at
  3:1 and carries every file on the layer for the browser's measurement. Where no file reads and nothing holds the
  mark, the normaliser moves it to the nearest corner that reads and that no words occupy, and says so; otherwise it
  says plainly that it will not read and which variant to upload.
- The planner is told each mark's ink and the grounds it reads on (`stMarkInkText`, in the identity block every stage
  receives).
- The Brand workspace lists the logo's variants with their ink, and readiness flags `logo_tones` when the logo reads on
  one kind of ground only.

**C. Text off the stage.** Reproduced with a long stacked list (the MCA "who uses the credit" shape): `repair()`
restacks with explicit gaps and, when the column cannot move up past what sits above it, pushed the last blocks (the
support and the call to action - text13 and text14 in the reproduction too) below the frame. Fix: `fitColumns` closes
a column's gaps evenly (down to 0.4%) from where it starts so it ends at the safe foot; the type steps take over only
when even hairline gaps do not fit. The reproduction now repairs to a complete pass with no type reduced. The
normaliser also brings any text box a plan puts off the stage inside it, and says so.

**D. Adaptation shrank type under the readable line.** `stPlanForFormat` keeps type against the short side; from 4:5
to 16:9 that is a factor of about 0.56, and its floor (1.6%) was under the 1.8% blocking line. Fix: the floor is the
feed minimum (3.2% for a headline, 2.4% otherwise), type already smaller is kept as it was and never under 1.8%; and
`repair()` raises `unreadable_type` to that minimum when the complete validation allows.

**E. The demonstration gave up where the app would not.** `tools/studio-compose.mjs --repair` now takes the first
measured layout variation that passes (`STRender.variants`; no model call, no render; the version note reads "layout
variation: <name> (no render)") when Fix layout cannot clear a tile; `--no-variations` keeps the old behaviour. The
demo stops with the reason before sharing a master that still fails, instead of meeting a 409.

**F. A freeze found on the way.** The full browser run showed the S17 editor harness timing out when the Design tool
opened. Profiling showed the free layout variations (9 arrangements) and style variations (10) were computed in one
synchronous block, about 40 seconds in this sandbox, on the S20 commit as well as here (one of the two cases already
failed there). Each arrangement is repaired and measured, and the time went to reading pixels back from full-stage
canvases. Now: `STRender.variantsAsync` / `stylesAsync` compute one arrangement at a time (`opts.only`, a cancel token,
the page given a turn between each) and the island uses them; `markReadability` draws and reads only the mark's own
box, `occlusionOf` only the word's box, `contrastOf` only the union of the words and marks; canvases drawn only to be
read are `willReadFrequently`. One arrangement fell from about 1.1 s to 0.9 s and one style from 0.7 s to 0.4 s in this
sandbox (software rendering; a machine with a GPU differs), and both editor cases pass.

### 44.3 Evidence

`tests/studio-s21-worker.mjs` (14): declared and inferred overlaps, an opaque block refused, the strike emphasis, the
overlap kept through adaptation, text brought onto the stage, the 16:9 floor, PNG ink for dark, white and opaque files,
logo variants stored and served, the light variant chosen on a dark ground, the move to a corner that reads, the held
mark's plain statement, the planner's mark line, a logo whose ink could not be read left alone. `tests/studio-s21-browser.mjs` (12, Chromium): the strike's pixels
read back, the intended overlap passing where the unrecorded one is occluded, the list repaired with nothing off the
stage, small type raised, a measured variation that passes where repair cannot. `tests/studio-compose-test.mjs` (14):
the covered tile failing with `--no-variations` and passing as "layout variation: Band across the foot" without it.
All providers mocked; nothing was spent.

### 44.4 Limits

- Not yet proven live: the fixes are tested against reproductions, not against the live run's own projects (the
  sandbox cannot reach the worker or its data). The next live run is the proof.
- The MCA logo will read on dark grounds only once an approved light variant is uploaded; until then the planner is
  told to keep a light ground under it, and a plan that does not is moved or named.
- Ink is read from PNG files only; a JPEG or WebP mark falls back to the tone its uploader gave.
- The ground is known only where the plan paints it; over a photograph the browser's per-pixel measurement decides,
  as before.

## 45. S22 - long model calls, streamed (build studio-p38, page r16)

### 45.1 The report

On 8 October 2026 the guided brief stopped on its processing card: "Understanding your brief - Checking campaign
relevance, topics, issues, facts and risks and drafting objectives and the strategy Axiom recommends - 1 of 4",
"1 min 7 s so far. One model call: no share is shown until it answers." The person could not tell a long answer from
a stuck one, and after a while it was a stuck one.

### 45.2 What was happening

The reading (`stAnalyseStage`) is one call to the creative model at high effort, with a `max_tokens` floor of 16,000
and a prompt carrying the client context, the knowledge retrieved by relevance, the material and a large answer
schema. `stClaude` sent it as a single non-streamed request with `AbortSignal.timeout(240000)`:

- nothing came back until the whole answer was written; at the speed such a model writes, sixteen thousand tokens of
  reasoning and JSON can take longer than four minutes, and an answer that outran the timeout was aborted as a
  `TimeoutError`, judged transient and sent again - up to three attempts, each of which could be billed;
- the browser's step request (`POST /studio/job/step`) stayed open and silent for the whole call, which a proxy or a
  network change can close; on Cloudflare a closed client connection ends the worker's run with it;
- the job's lease was set once, before the call, to the timeout plus a minute (five minutes for the reading), so a
  runner that died was noticed only when that ran out, and then only by the next step from an open tab or by the
  tick (twice an hour);
- the page could show nothing but a clock, and "1 of 4" was the count the step before ("Matching client knowledge")
  had left behind, since the model phase reported none of its own.

### 45.3 The fix

**The answer streams.** Every Studio model call now asks for `stream: true` and reads the server-sent events
(`stSseRead`): `message_start`, the content blocks and their deltas, `message_delta` (stop reason and usage),
`message_stop`, `ping`, `error`. The assembled message is the same object the rest of `stClaude` already handled, so
the plain retry on a refused thinking field, the retry with twice the room on `max_tokens`, the refusal and empty-answer
handling and the usage accounting are unchanged. The reasoning is asked for as a summary (`thinking.display:
'summarized'`; on these models it is otherwise omitted, which streams empty thinking blocks and looks like a pause):
visibility only, billed the same.

**What arrives is shown.** Each delta moves the job's `progress.activity` on through `job.progress` (one write per
700 ms at most): `thinking` and `written` (characters received), `streamAt` (when the model last sent anything) and
a label - "thinking: 2,345 characters of reasoning so far", then "writing the answer: 12,345 characters so far". These
are counts, not a share: the length of an answer is not known before it is written. The reading's model phase now
counts its own steps (`phaseCounts`: 2 of 4 while the model writes), and so do the directions calls.

**Three clocks run beside the call.**
- The lease is renewed every `STUDIO_LEASE_BEAT_MS` (default 30 s) to `ST_LEASE_MS` (2 minutes) ahead, so a runner
  that stops is noticed within two minutes. `job.lease` and `job.progress` now answer whether the attempt still owns
  the job; a renewal or a progress write that finds it cancelled or taken over aborts the fetch, so a cancel stops the
  generation itself (within a progress write while it writes, within a beat when it is quiet) instead of letting it
  run on and be billed.
- A stream that sends nothing at all for `STUDIO_STREAM_IDLE_MS` (default 120 s; the API pings while it works) is
  abandoned as `stream_idle` and retried. A stream that ends before `message_stop` is `stream_cut` and retried. An
  `error` event is `overloaded: the answer stream reported ...` and retried. None of them is ever parsed as a partial
  answer.
- A call still writing after `STUDIO_STREAM_MAX_MS` (default the larger of 10 minutes and 40 ms per max token) is
  stopped as `stream_cap` and not retried: the same request would very likely do the same again.

An answer that is not an event stream - an error status, or a proxy that answers in one piece - is read as JSON exactly
as before.

**The step request keeps its connection.** `stStepRespond` answers `POST /studio/job/step`: a step that finishes
within `STUDIO_HEARTBEAT_MS` (default 15 s) answers as before; one still running then begins its answer and sends a
single space every interval until the job's JSON ends it (JSON allows the leading whitespace; `Cache-Control: no-store,
no-transform` so an edge that compresses does not hold the spaces back). After the first space the status is
committed, so a failure is written as a JSON error body (`studio_failed`); an unknown job is still a plain 404, checked
before anything is streamed. The Python tools' step loops stop with that error instead of a `KeyError`.

**The page carries on when the connection drops.** `runJob` treats a step that ends without an answer from the worker
(a network error, an answer cut off mid-body, a gateway page with no error code) as a dropped connection, not a
failure: it reads the job, keeps waiting while a runner holds the lease (up to 400 rounds of three seconds), and steps
it again when the lease runs out. An answer from the worker that is an error is shown as before. The processing card
says what has arrived ("The model is answering: 12,345 characters of the answer written", with the count beside the
current step and "nothing new for N s" after twenty quiet seconds), says "Trying again (attempt 2 of 3): the model's
answer stopped arriving" when a transient failure requeued the job, and the activity panel's foot no longer says a
model call shows nothing until it answers. `explain()` words the three stream failures. The cancel note on the
worker and in the page says what is now true: a model call that is writing stops within half a minute (what it wrote
may be billed); an image generation already sent may still finish and be billed.

### 45.4 Evidence

`tests/studio-s22-worker.mjs` (9), the worker in process with a streamed Messages API stub: the request asks for a
stream and the reading is assembled and filed; mid-stream the activity counts thinking, then characters of the answer
with a label that says so, and the lease moves forward beat by beat; a silent stream is abandoned at the idle limit and
requeued (well before the stream itself ends); an error event and a cut-off stream are requeued and never parsed;
cancelling mid-stream returns the cancelled job, aborts the provider call and files nothing; the step answer begins with
whitespace and ends with the JSON while an unknown job is a 404; the model phase counts 2 of 4; a plain JSON answer is
still accepted. The first eight failed on the S21 worker; the ninth guards the path that did not change. `tests/studio-s22-browser.mjs` (2, Chromium): through the wizard, the
processing card shows 2 of 4 and the characters that have arrived, the count grows, and the understanding opens; a step
whose connection drops while the worker carries on is waited for and opens the understanding, with no error and no
second attempt. Both failed against the S21 page. `tests/studio-progress-test.mjs` gained the stream cases of the job
model. Every other backend and browser harness passes unchanged except two assertions in `tests/studio-p2-worker.mjs`
that named the thinking setting, updated for `display`. All providers mocked; nothing was spent.

### 45.5 Limits

- Not yet proven live: the sandbox cannot reach the model API. The event format and the summarized thinking display
  follow the Messages API documentation; the first reading after this deploy is the proof.
- When the browser's connection to the worker drops, Cloudflare ends the worker's run with it; the job is taken up
  again when its lease runs out (two minutes now, five before) by the next step from an open tab, or by the tick when no
  tab is open. Closing the tab still leaves a running job to the tick.
- A model that sends no reasoning summary shows "the model has started" and, after ninety seconds without an update,
  the activity panel's "no update" note; the idle limit (two minutes of nothing at all, pings included) is what ends a
  call that has really stalled.
- A cancelled call is stopped, not refunded: the tokens produced before the stop may be billed.

## 46. S23 - production reliability, a professional workspace and a complete creative workflow (build studio-p39, page r17; r18 after the release fixes)

This section is the working record of S23: the baseline it started from, the checklist it is held to, the bug ledger and
the evidence. It is updated with every slice; an item is marked done only with the test or capture that proves it.

### 46.1 Baseline (verified 8 October 2026)

- `origin/main` = `6eac13a` (S22), worker build `2026-10-08.studio-p38`, page assets `?v=r16`. The working branch
  `claude/peaceful-gates-g1t4ss` held two commits beyond it, both documents (the S23 prompt), so p39 / r17 is the next
  release.
- Full suite on the baseline (`node tests/run.mjs all`, providers mocked): 119 of 121 passed. The two failures
  (`studio-modes-browser.mjs`, `studio-s10-browser.mjs`) were render cases that ran while the defect-A fix was half
  written in the working tree; both pass on the finished fix (4 of 4, 3 of 3). The checks (syntax, ASCII, the shared
  RULES block, page scripts, nothing private in `docs/`) passed.
- No paid model call is made while S23 is built: Claude and Gemini are mocked in every harness. The owner-run live
  test is `tools/studio-smoke.py`, capped (described below when it lands).

### 46.2 Checklist

Status: **done** (with its evidence), **in progress**, **planned**, **deferred** (with the reason).

| # | Requirement (S23 prompt) | Status | Evidence |
|---|---|---|---|
| 1 | Baseline verified; checklist, bug ledger, wait inventory written | done | this section |
| 2A | Required marks never dropped from an image request; records read from the payload | done | `studio-s23-worker.mjs` A1-A7 |
| 2B | One filtered context package; excluded references reach no model, as text or image | done | `studio-s23-worker.mjs` B1-B5 |
| 2C | Suggestions keyed on a context fingerprint; outdated advice marked; no older answer over a newer one | done | `studio-s23-worker.mjs` C1-C3 |
| 2D | Examples labelled by explicit metadata; rejected material is "avoid", never "imitate" | done | `studio-s23-worker.mjs` D1-D4 |
| 2E | Stream read as the documented state machine | done | `studio-s23-worker.mjs` E1-E9 |
| 3 | Visibly redesigned workspace (library, stage heads, brief, Explore, Copy, Design) with before / after captures | done (canvas capabilities are row 5) | `studio-s23g-browser.mjs` G-B1-G-B4, G-B6-G-B8; captures `tests/shots/s23/before-*` and `after-*` (and `after-light-*`) |
| 4 | Creative Director: scope, Review / Explore / Conversation, stated cost of each suggestion, guarded apply | done | `studio-s23g-browser.mjs` G-B5; `studio-s20-browser.mjs` W3 (now asserting the model-call and render lines) |
| 5 | Canvas: elements, context menus, arrange, smart guides, rulers, text auto-fit, colour, crop, pages as assets | done | `studio-s23h-worker.mjs` H-W1-H-W9, `studio-s23h-browser.mjs` H-B1-H-B15 |
| 6 | Both creation paths explained; image lifecycle (stored versus displayed) | done (live output still unproven: `tools/studio-smoke.py`) | `studio-s23i-browser.mjs` I-B6, I-B7; `studio-s2-worker.mjs` (the reading's `markProblem`) |
| 7 | Validation, repair and export agree; render fingerprint | done | `studio-s23i-worker.mjs` I-W1; `studio-s23i-browser.mjs` I-B1, I-B2, I-B5 |
| 8 | Brand memory: reference metadata, HOOF variants verified, knowledge-gap report | done | `studio-s23i-worker.mjs` I-W2-I-W7; `studio-s23i-browser.mjs` I-B3, I-B4 |
| 9 | Every long operation visible and recoverable (the wait inventory, below) | done (two short synchronous calls deferred, named below) | `studio-s23f-worker.mjs` F1-F5, `studio-s23-browser.mjs` F-B1-F-B4 |
| 10 | Error boundaries, offline, budgets measured, axe, three browsers, console guard | done (Firefox and WebKit proven in CI run 97: the core journey passed in all three engines; this sandbox ships Chromium only) | `studio-s23j-browser.mjs` J-B1-J-B8, `studio-s23-perf-browser.mjs`, `studio-xbrowser-browser.mjs`; `tests/shots/s23/axe.json`, `perf.json` |
| 11 | Evidence package, `tools/studio-smoke.py`, docs, p39 / r17 | done (live model output unproven until the owner runs the smoke test) | `studio-smoke-test.mjs`; the local package `evidence/s23/` (ignored by git); build `2026-10-09.studio-p39`, page `?v=r17` |

### 46.3 Bug ledger

| Id | Defect | Reproduced by | Fixed in | Status |
|---|---|---|---|---|
| S23-A | A finished creative could leave out the campaign's required wordmark: `nanoRender` kept the first six images it was given and `stRenderJob` appended the marks after the references, while the version recorded the mark as sent (`marksSent` was written before the request). The prompt was also cut at 8,000 characters, which could cut the identity rules and the approved words at its end. | A1 (six references + wordmark), A2 (current image + logo + wordmark), A3 (fallback model), A4 (required over the limit), A5 (long prompt) - all failing on `e67f0e5` | slice A | fixed |
| S23-B | A reference excluded as another campaign's still reached the models: the suggestions, directions and revise calls sent the raw bundle text (its name and analysis), concepts and suggestions accepted its id as a cited basis, a render could attach its image, and even the pack text named it ("EXCLUDED FROM THIS PACK: ..."). | B1-B4 failing on `438104d` | slice B | fixed |
| S23-C | Suggestions were cached on version, references and last event only, so a retired rule, a re-analysed reference or a changed campaign left the old advice standing as current; and an older answer still in flight could overwrite newer advice (a KV write with no order). | C1-C3 failing on `cffc482` | slice C | fixed |
| S23-D | `contentExemplars` labelled everything of kind copy, outcome, brief or release "APPROVED EXAMPLES" - rejected work (LOSS outcomes), background briefs and other campaigns' captions included - and judged a document's campaign by whether its source contained the campaign id anywhere. | D1-D4 failing on `795a136` | slice D | fixed |
| S23-G1 | Reframing a photograph wrote its hint over the artwork, beside the mark (`.st-le-frame-hint`). | the S23 "before" captures (`before-crop-*`); G-B6 | slice G | fixed |
| S23-G2 | Essential words were cut off with an ellipsis: the readiness line's top issue in Design, the composition facts under the stage, the asset name in the canvas bar. | the "before" captures; G-B6 (no clipped text in the readiness line) | slice G | fixed |
| S23-G3 | On a phone the inspector opener sat over the readiness line's buttons, and an artwork shrank to make room for the strips under it. | the "before" 390 captures; G-B7 | slice G | fixed |
| S23-G4 | Explore showed every direction twice: a strip of miniature previews, then text-only cards. | the "before" directions captures; G-B4 | slice G | fixed |
| S23-G5 | The readiness line, the checks and the Fix layout note named layers by internal id ("panel, hl, sp, cta"), and the Creative Director's focused-edit messages did too. | the "before" design captures; G-B6 | slice G | fixed |
| S23-G6 | The Creative Director kept the previous part's scroll position when its part or asset changed (a review opened scrolled to its foot after the conversation). | G-B5 | slice G | fixed |
| S23-G7 | A suggestion's cost line read "no render" with nothing about the model call that applying it makes. | G-B5 / S20 W3 | slice G | fixed |
| S23-H1 | `POST /studio/version` took any mark layer a layout carried: a client logo on a HOOF tile (whose policy carries its own wordmark), another client's logo, another campaign's wordmark, or a picture labelled a wordmark were all saved. Nothing in the page could place a mark by hand before slice H, but any full key could post one. | H-W9 failing on `460b646` (200 where 409 is due) | slice H | fixed |
| S23-I1 | The identity audit (`GET /studio/identity`, `tools/studio-identity.py`) answered each campaign's wordmark as one `{onFile, bytes, mime}`: the variants it had just read from storage - their tones, and which recorded variant's file was gone - never reached the answer, so "HOOF blue, white and black verified against storage" could not be shown, and the client logo's absence from HOOF was not stated. | I-W6 failing on `460b646` (the variant list empty) | slice I | fixed |
| S23-I2 | Imagery on file and loaded was reported "Imagery drawn" (ok) however much of it a solid panel covered: stored and loaded was taken for visible. | I-B6 | slice I | fixed |
| S23-I3 | A reference was its picture and one vision pass: no record of where it ran, whether and when it was approved, or what the team liked and disliked; nothing it showed carried an authority, so an inference and a requirement read the same to the models, and a person could not correct one reading without re-running the pass. | I-W2-I-W4 failing on `460b646` (the routes did not exist) | slice I | fixed |
| S23-I4 | The Brand workspace did not name a reference counted under a campaign only because its project was, nor a learned rule for a campaign the kit no longer has (it reached no prompt and no one was told), and it could not say which references would help. | I-W5 failing on `460b646` | slice I | fixed |
| S23-J1 | The theme switch (Dark / Light / System) put `aria-pressed` on `role="radio"` buttons, which a screen reader cannot announce as a choice (axe `aria-allowed-attr`, serious). | J-B6 failing on `8ca278c` | slice J | fixed |
| S23-J2 | The inspector's tab list held its collapse and close buttons beside the tabs, so the `tablist` owned children that are not tabs (axe `aria-required-children`, critical). | J-B6 failing on `8ca278c` | slice J | fixed |
| S23-J3 | After a project failed to open (a worker error that is not retried), the notice's **Try again** did nothing: the failed open had already cleared the project the retry was waiting for, so the reload it called was thrown away. Found from the "failed" capture. | J-B3 (the second half) failing without the fix | slice J | fixed |
| S23-J4 | A single slow or refused read (`/studio/list`, `/studio/get`) failed the whole view: a busy gateway (502 / 503 / 504), a 429 or a dropped connection was shown as a failure on the first try, and nothing noticed the connection coming back. | J-B2, J-B3 | slice J | fixed |
| S23-J5 | One panel that threw (the Creative Director, the context panel, the rail, the workspace) took the whole Studio down to a blank island; unsaved work survived in the working store but nothing could be reached. | J-B1 | slice J | fixed |
| S23-J6 | After a step connection dropped, the processing card could fail to say "reconnecting": it learned of the drop only from the `st:link` event and started empty, so a card React committed after the drop (a loaded machine does) never said it. Found by CI on `main` (run 99). | F-B3, now run with the CPU slowed four times and the line recorded in the page: fails 2 of 2 on the old card | release fix (r18) | fixed |
| S23-J7 | Suggestions asked for while the composition moved on (a background render landing, an edit saved) were dropped: the request returned when its key changed, and the new key's own free read had run before the answer was filed, so the panel went back to its button with nothing to show for the call. Found by CI on `main` (run 99, the `studio-browser.mjs` suggestions case after a queued re-render). | J-B9 (both orders): fails on the old page | release fix (r18) | fixed |
| S23-E | The stream reader waited for the connection to close after `message_stop` (and then failed the finished answer as idle and paid for it again), accepted a stream that closed after an `end_turn` delta with no `message_stop`, and skipped a data frame that did not parse, so an answer could arrive with a piece missing (the test shows "not a subsidy" arriving as "a subsidy"). | E1, E2, E4, E6 failing on `0049485` (slice A) | slice E | fixed |

### 46.4 Slice A - the image request is chosen before anything is sent

- **Per-model input limits** (`ST_IMAGE_INPUT_LIMITS`, from Google's image generation guide and model pages as read on
  8 October 2026): `gemini-3-pro-image` 6 (up to 14 inputs, 6 objects at high fidelity), `gemini-3.1-flash-image` 10,
  `gemini-2.5-flash-image` 3 (best with up to three). Marks and references are objects to reproduce or follow, so the
  Studio attaches no more than the high-fidelity count; `STUDIO_IMAGE_INPUTS_MAX` lowers it for every model.
- **Required first** (`stImageAttach`): the current image to edit, then every required mark, then the optional
  references. When they do not all fit, the reference's purpose decides which stay (`ST_REF_RANK`: approved and brand,
  then composition and typography, then mood and imagery, then inspiration); the ones kept are attached in the order
  the plan named them, and each one left out is named with the reason. A request that cannot carry its required images
  is not sent at all (`required_assets_over_limit`, not retried); a model in the fallback chain with a smaller limit is
  skipped rather than sent a request without the mark.
- **No blind truncation** (`stPromptFit`, `ST_IMAGE_PROMPT_MAX` = 20,000 characters): a prompt is a list of parts,
  essential or optional. Essentials are never cut; optional parts give way in order and are named on the version
  (`image.meta.promptDropped`); essentials over the limit stop the job before the call (`prompt_over_limit`, not
  retried). The finished-creative prompt is built as parts (`stFinishedPromptParts`: format, words, address, marks,
  identity rules, palette and rules, the team's direction are essential; the concept is optional).
- **Records from the payload**: `nanoRender` builds the request for each model and returns `attached` (kind, role,
  name, mark, required), `excluded` and `promptDropped` from that request; `marksSent`, `image.meta.attached`,
  `excludedRefs`, the compiled-instruction record and the thread's "Render finished" line are read from it. A finished
  render whose wanted mark is not among the attachments is not filed (`mark_not_sent`). References a caller supplies
  (`/nano`, a raw `references` list on a job) are optional material and cannot pose as marks; the Release Desk's logo
  is a required mark.

### 46.5 Slice E - the answer stream as the documented state machine

The Messages API streams `message_start`; for each content block `content_block_start`, its deltas and
`content_block_stop`; `message_delta` (the stop reason and the cumulative usage); and `message_stop`, which alone
completes the message. `ping` may come at any time, `error` ends the stream, and new event and delta types may be added
and are to be ignored. `stStreamMachine` reads exactly that:

- **finished on `message_stop`**: reading stops there, whether or not the connection closes; a clock (idle, cap) that
  fires in the same moment does not undo a whole answer, but a fenced attempt (cancelled or taken over) files nothing;
- **cut without it**: a stream that ends before `message_stop` is `stream_cut` even when the stop reason has arrived,
  and is retried; nothing from it is parsed;
- **violations refuse the answer** (`stream_protocol`, retried): a data frame that is not JSON, a delta or stop for a
  block that never started or already stopped, a block started twice, text for a non-text block, anything before
  `message_start`, `message_stop` while a block is open;
- **tolerated**: `ping`, SSE comment lines, events with no data, unknown event types, signature and citation deltas;
- **decoding**: LF, CRLF and lone CR line ends; a CR at the end of a chunk waits for the next; a multi-byte character
  split across chunks is decoded whole; the last event counts without its blank line only when its data is whole JSON;
- **usage**: settled once - confirmed with the input tokens from `message_start` and the final cumulative output tokens
  from `message_delta`, or failed with what had arrived.

Tests (`studio-s23-worker.mjs`, providers mocked, bytes controlled): E1 open connection after `message_stop` (finished
in milliseconds, not at the idle limit), E2 no `message_stop`, E3 a stream cut every seven bytes with CRLF and multi-byte
characters, E4 an unparseable frame, E5 pings, comments and unknown events, E6 out-of-order events, E7 an error event, E8
a cancel mid-stream (the request is aborted), E9 the usage ledger. The browser fixture's stub follows the same order.
The island explains `stream_protocol` ("The model's answer arrived damaged ... none of it was used").

### 46.6 Slice B - one filtered reference package

`stCompileContext` now hands every stage the pack, never the raw bundle: `refs.text` is the pack's text, `refs.rows` the
references kept (so a model can cite only those ids, and plans are validated against them), `refs.images` only kept
references' images, and `refs.used` / `refs.unanalysed` only kept ones. What the pack left out - another campaign's
references in the recommended pack (every stage's default), references the team did not choose, or all of them by the
team's choice - is named only in the record: the version's `refPack.excluded` and the manifest's `omitted` list, with the
reason. The pack text counts the exclusions ("1 excluded") and no longer names them. Renders hold the same line
(`stRefsForGemini`): another campaign's reference is attached only when the team chose it (a chosen pack recorded on the
version, or `refsChosen` on the job), and otherwise lands in `image.meta.excludedRefs` with the reason.

Tests: B1 suggestions, B2 directions / copy / revise / concepts (the payloads read for the name, the analysis, the id and
the image), B3 a model citing the excluded id gets nothing for it, B4 a render, B5 the manifest. Updated to the new
contract: `studio-p8-worker.mjs` (the excluded name is no longer in the prompt; the record carries it) and
`studio-p6-worker.mjs` (the stages read "REFERENCE PACK", not the raw "REFERENCES ON THE PROJECT").

### 46.7 Slice C - suggestions keyed on their context

The suggestions for an asset live in D1 `studio_suggestions(asset, project, fp, parts, started, at, data)`, keyed on a
fingerprint of what they were made from (`stSuggestFingerprint`): the version, the campaign, the brand kit (its saved
time left out), the learned rules of the namespace with their state and wording, the project's references with their
analyses, recipes and notes, the brief's objective, audience and message, the last feedback event on the asset, and the
artwork memory. Each part is kept, so `GET /studio/suggest?asset=` (read role, never calls a model) answers the cached
advice with `outdated` and `changed` - "the learned rules and preferences in force", "the references or their analyses",
"the campaign" and so on. `POST /studio/suggest` serves the cache only when the fingerprint matches; otherwise the
person's explicit request makes one call. An answer is filed under the fingerprint it was made from (so a change made
while it ran reads as outdated afterwards) by a conditional upsert that only replaces advice started earlier: an older
answer arriving late is returned to its own requester marked `superseded` and never replaces the newer advice. In the
island, opening an asset reads the cache for free and shows it with an "outdated" note naming the change; "refresh (1
model call)" asks again.

Tests: C1 a rule retired (outdated, then a new call without the rule), C2 a reference re-analysed and a campaign
changed, C3 two requests in flight answering out of order. The p6, p3, s20 and s7 worker harnesses and the studio and
s20 browser harnesses pass unchanged.

### 46.8 Slice D - examples by explicit classification

`mind_docs` gained `campaign`, `approval` (approved / rejected / background), `scope` (campaign / client) and
`classified` (who or what said so). `/mind/ingest` takes them, `tools/engine-ingest.py` sends them from a pack's
frontmatter (`campaign:`, and `approval:` or `status:` when stated), and every outcome the Engine files carries its verdict
and the project's campaign (`engineOutcome`: Studio approvals, the message kit, the Content Desk). `contentExemplars`
reads each retrieved document's row and groups it:

- **APPROVED EXAMPLES** (learn from them): the client's own documents approved for this campaign, or for the client as a
  whole;
- **AVOID** (never imitate): what the team rejected for this campaign or the client;
- **BACKGROUND** (context and facts, not style): briefs, releases, guides;
- **not used**: another campaign's work (counted), the agency's own namespace as an example, and anything nobody classified
  (counted and listed by `GET /mind/unclassified?namespace=`; `POST /mind/classify {docId, campaign, approval, scope}`,
  full role, classifies one, recorded as the person who did).

One labelled legacy rule keeps the voice packs that were loaded before S23 working: a document whose source is the
ingest tool's tag `pack:<ns>:<campaign>:...` and whose kind is copy is an approved caption by the voice-pack contract,
attributed to a campaign only on exact equality with the tag's segment; such documents are counted as `legacy` until
someone classifies them. The context manifest records the example sets (`exampleSets`) and lists unclassified and
other-campaign examples under `omitted`.

Tests: D1 HOOF (approved, avoid, background, nothing from national or AEP, unclassified and a substring trap unused), D2
MCA national and a client-wide example, D3 a Studio rejection filed as a classified outcome, D4 classification by a
person (a read key refused). `content-worker.mjs` updated to the new narration.

### 46.9 Slice F - every long operation visible and recoverable

**The wait inventory.** Every Studio operation that can take more than a second, its contract, and what the person sees.

| Operation | Contract | Typical | What the person sees |
|---|---|---|---|
| Read the brief (`analyse`), strategy, directions, copy, sequence, message kit, revise, concepts, claim ledger, Creative Director review | durable job; the model answer streams | seconds to minutes | the processing card or activity card: the phase, counted steps, characters of reasoning and of the answer as they arrive, a **Drafting** preview of what has finished, elapsed time against the typical time here, Cancel |
| Suggestions for a tile (`suggest`) | durable job (S23; was one request held open) | 5-60 s | the activity panel; then the advice, or "outdated" with the reason |
| Reading a reference (`refanalyse`) | durable job queued by the upload (S23; the upload used to wait for it) | 5-30 s | the upload answers at once; the activity panel shows the reading |
| An image (`render`) | durable job; one image-model call, which does not stream | 10-90 s | the direction, the references offered and the marks attached; the tile on screen is labelled a placeholder (or the last imagery on file) until the image lands |
| Export | durable job, no model call; the browser draws each approved tile first | seconds | the export panel's progress per file |
| Measuring a composition, layout and style variations | in the browser, one arrangement at a time with the page given a turn between them (S21) | under 1 s each | "measuring each arrangement at the output size" |
| Creating a project with its material | three requests (project, material, job) | under 1 s each | the **Starting** card at once: creating the project, saving the material, queuing the reading |
| Reading a link into a source (`/studio/source/url`) | one request: the page fetched and read (no model) | up to about 20 s | the busy line; a failure names each route tried |
| AI suggestions for brief fields (`/studio/brief/suggest?ai=1`), describing catalogued artwork | one request with one small model call | 5-30 s | a loading state on the control. **Deferred:** moving these two onto jobs (named in the deferred list) |

**What the person sees, by state.** *Acknowledged* within 300 ms of the click (the control disabled, a card shown);
*described* within one second (a step marked current: the Starting card covers the requests before the job exists);
*working* with real stages and counts - a share only where there is a denominator (the copy stage's channels, a
run's finished steps), otherwise an indeterminate bar and the characters that have arrived; *Drafting* - the values the
model has finished, read-only, at most 8 KB, never a value still being written (the worker reads only closed values and
never adds a bracket), never the reasoning, never saved, gone when the answer is complete; *stalled* after 90 s
without an update, with what happens next said plainly; *reconnecting* when the step connection drops (the job carries
on in the worker; the page reads it again; nothing is started twice); *failed* with the explained error and Retry;
*completed*. Progress writes are throttled to one every 700 ms and a skipped write now lands at the end of its window
(a trailing write), so what is shown is never older than about 700 ms while a job runs; a model `ping` moves the
"last heard" time on.

**Notices.** A job that finishes while the Studio tab is in the background can raise a desktop notice - opt-in per
browser ("Notify me when a job finishes" in the activity panel; nothing is asked of the browser until then). The page
never moves by itself.

**Recovery, and the bound without a tab.** A running job renews its claim every 30 s. If the runner stops (the tab is
closed, the network drops, the worker is evicted), the claim lapses within two minutes; the next step from any open tab,
or the worker's tick (at 7 and 37 minutes past the hour), claims it as a new attempt and finishes it - up to three
attempts. With no tab open, a job therefore resumes within about 32 minutes of its last renewal (the lease plus the
time to the next tick), and each tick runs up to ten such jobs within its two-minute budget. The dead attempt's late
answer files nothing (the attempt is fenced). F5 runs exactly this: a runner stopped mid-call, the claim expired, the
tick finished the job as attempt 2, and the first attempt's answer, when it finally came, filed no version.

Tests: `studio-s23f-worker.mjs` F1 the Drafting preview (finished items only, no reasoning, 8 KB, removed at the
end), F2 suggestions as a job (one job per version), F3 reference reading queued by the upload, F4 the render brief, F5
recovery by the tick; `studio-s23-browser.mjs` F-B1 acknowledged in 15 ms and described in 15 ms in this harness (the
targets are 300 ms and 1 s), F-B2 the Drafting preview labelled and inert, F-B3 reconnecting shown and cleared with
one attempt, F-B4 notices opt-in, page unmoved.

### 46.10 Slice G - a workspace that answers its questions in place

Matched captures first (`node --experimental-sqlite tests/studio-s23-shots.mjs before|after [sizes]`, five sizes - 1440 x 900,
1920 x 1080, 1024 x 768, 834 x 1194 and 390 x 844 - and `THEME=light` for the light set; written to the ignored
`tests/shots/s23/`). The "before" set is the S22 page; the defects it showed are G1-G7 in the ledger.

- **The library** draws each project's lead composition with the one renderer (`p.lead` from `stList`: the newest visual
  asset's current version; its imagery is fetched through `/studio/file?key=` with the access key - never a public
  address, nothing copied into `docs/`), with the count of visual and copy pieces; a project without a composition says
  so in words. Search (name and campaign), a campaign filter and a stage filter where there is more than one, sort
  (recent activity, name, stage), "opened recently" (this browser, per client, localStorage `ax_studio_recent_<ns>`),
  skeleton cards while it loads (announced), a failure that says nothing was changed and offers **Try again**, and a
  plain answer when nothing matches with **Clear the search and filters**. The cards are still the table's rows (each
  cell placed by its class, so assistive technology reads a table of projects).
- **The appearance** - Dark (the default), Light or System - is a segmented control in the library header and in Help,
  kept per browser (`ax_studio_theme`) as `data-st-theme` on the Studio root. Light is a full token set in
  `studio-polish.css` (ground, panels, lines, inks, states) with its own accent: `studioTheme()` now also darkens the
  campaign or client colour until it reads at 4.5:1 on white (`--st-client-accent-light`) with its ink. Only the
  interface changes: the renderer draws the artwork from its layout, and G-B2 compares the artwork's pixels in both.
- **Motion and glass**: 120 / 180 / 240 ms tokens; translucent chrome only where it floats over work (header, canvas bar,
  inspector tabs) with a solid fallback where `backdrop-filter` is missing; the artwork surface stays solid; everything
  stops under reduced motion.
- **Every stage head answers the five questions from the record** (`stageQuestions`): "Working on" (the step and its
  state), **Missing** (from the gate's need, the brief check or the counts), **Accepted** (the confirmed objective,
  message, strategy, direction, ready copy, passing compositions, approvals), **Main action** and **Next**
  (`STAGES[].then`). Design keeps its canvas: the same answers sit behind **Step** in the canvas bar. A step upstream of
  finished work says what a change there would leave on an earlier choice (`workflow.impact`) before anything changes,
  and once a choice has changed every head names what is built on the earlier one (`workflow.earlier`) with a way to it;
  nothing is deleted.
- **Brief suggestions** state their authority and their source (an approved record, a preference, an earlier brief, an
  observation in a reference, the team, or an AI inference, not verified), beside free typing as before.
- **Explore** is one set of cards side by side (two, three or four to a row on a desktop), each with its sketch and its
  words; the S20 strip of the same previews above text-only cards is gone.
- **Copy** gained **Adapt for another channel**: one stated model call (the revise stage's adapt) that makes a new piece
  in the channel's format and length, checked like any other, no render.
- **Design**: the reframing hint is said once, in the tool row; the readiness line's top issue reads as one sentence that
  wraps instead of an ellipsis, with layers named (`layerLabel`: the layer's name, its role in words, its first words, or
  what it is - the ids stay in the records and behind disclosures); the asset's name is given by the page strip under
  the canvas rather than cut off in the bar; on a phone the inspector opener is a bar at the foot that never covers the
  readiness line (scroll padding keeps what is scrolled to above it) and the artwork keeps a minimum size. At 1440 x 900
  with the inspector open, a fitted 4:5 artboard measures 581 px (target 560).
- **The Creative Director** offers Review, Explore and Conversation wherever an asset is in scope (outside Design,
  Explore says it works on the composition and opens the piece in Design); a new asset, version, part or scope starts at
  its own beginning (the top of a review, the newest message of a conversation) while an unchanged review keeps the
  reader's place; each suggestion states its cost as two lines - the model call that applies it (editing it first costs
  nothing) and whether a render is needed - and, once applied, offers **Compare** beside **Undo**; the review's model,
  event, version and signature sit in a closed **Diagnostics** disclosure, the scores and their reasons stay in view,
  and the focused-edit messages name layers by name with the ids behind **Layer ids**.

Tests: `studio-s23g-browser.mjs` G-B1-G-B8 (library, appearance, stage questions and downstream, Explore, Creative
Director, Design geometry at 1440 x 900, phone, Copy adaptation). The fixture's `open()` takes `isMobile` and `hasTouch`.
Limits: the light theme is checked for its tokens, the accent's contrast and the artwork's pixels, and looked at in the
captures; a full contrast audit of every light-theme component is part of the accessibility run (row 10).

### 46.11 Slice H - a canvas that does what a designer reaches for

Every capability below is a property of a layer drawn by the one renderer, so what is edited is what is measured and
exported; nothing on the canvas calls a model or renders an image.

- **Pages are ordered assets, never versions.** `studio_assets` gained `ord`, `archived` and `guides`. `POST /studio/page
  {asset, action duplicate|add|move|delete|restore, to}` (full role; `stPage`) duplicates a page right after itself, adds
  a page after it with its layout and imagery and new words to write (refused for a painted bitmap, which cannot take new
  words), moves it, archives it (it leaves the project view, the workflow counts, impact, metrics, production and the
  export, and keeps its place) and restores it in that place. `stOrderAssets` keeps the order assets were made in and
  re-fills only the places a reordered family holds, so a project nobody reordered lists exactly as before (S23 found the
  first version of this grouping families, which broke `studio-p8-worker`'s reading of the newest asset; H-W7 holds it).
  **The page number a carousel tile draws** (`layout.frame`, "2 / 4") is content, so it follows every page action
  (`stPageNumbers`): each live page whose drawn number no longer matches its place gets a layout version with the number
  put right (no render; the tile changed, so a design approval of the old tile no longer stands); a page whose number is
  painted into its bitmap, or whose layout is locked, keeps it and is named on the thread; a new page is numbered in its
  first version. Under the canvas the strip numbers the pages of each family in that order, with **Add page**,
  **Duplicate**, move left and right, **Delete** (it asks, and says the page is archived) and **Deleted pages (n)** with
  **Restore in its place**; an action that would drop a design approval asks first, naming how many. The page actions
  are icon buttons (named for screen readers and in their titles): with labels they pushed the save line under the
  strip at 1440 x 900 and the fitted 4:5 artboard fell to 538 px, under the 560 px the S20 and S23-G tests hold
  (`studio-s20-browser.mjs` W1, `studio-s23g-browser.mjs` G-B6 caught it; 566 px after).
- **Guides are kept on the asset**, not in a version (`POST /studio/guides`, at most 40, bounded positions): the signature,
  the validation and the approvals stand. Rulers in output pixels sit just outside the artwork (View, rulers and guides):
  drag down from the top ruler for a horizontal guide, across from the left one for a vertical guide, drag a guide off the
  artwork to remove it; moving layers snap to them.
- **The Elements panel** (the dock's first tool): text styles (heading, subheading, body, label, quote, big number), shapes,
  a line and an arrow (the renderer draws arrows), frames (an image frame, a circle and a rounded one - an empty box that
  takes a dropped picture), the brand colours (palette and campaign accent), the brand assets the campaign's policy
  carries, from their files (HOOF: its wordmark variants, never the client logo; one mark per role, so another variant
  swaps the file), this project's uploads (`GET /studio/uploads`, read role) and the icons. A click adds at the centre of
  the part of the artwork in view; a drag shows a dashed preview and places it where it is dropped. Every element is
  checked before it becomes a layer (`cleanElement`): a kind the canvas knows, an upload of this project, a mark from the
  brand-kit file routes, an icon the renderer draws - a drag from another window cannot bring in anything else.
- **The worker holds the mark policy** (S23-H1): `POST /studio/version` refuses a mark placed or changed by hand (409
  `mark_policy`, nothing saved) unless the campaign's policy carries it, it is read from the brand kit's route, it belongs
  to this client and, for a wordmark, to this campaign. A mark left as it was is not re-judged, so a policy changed later
  does not block unrelated edits.
- **The clipboard and the desktop are data only** (`readTransfer`): a PNG, JPEG or WebP file is uploaded and placed; plain
  text (control characters removed, at most 1,000 characters) becomes words the renderer draws; HTML is never read, parsed
  or inserted - not even its text - and any other file is refused by name. Copying layers also writes a marker on the
  system clipboard through the copy event, so a paste knows which came last: the Studio's layers or something copied
  elsewhere; an empty clipboard pastes the Studio's own copy. A dropped picture lands where it is dropped, or fills the
  frame under it.
- **The context menu**: right-click, a long press on a touch screen (550 ms, cancelled by 8 px of movement or a second
  finger), Shift+F10 or the menu key. For a selection: copy, paste, duplicate, delete, copy and paste a style, paint order,
  align, group and ungroup, lock, hide, rename, edit the words, fit them, reframe and replace an image, zoom to the
  selection. On the empty canvas: paste, add text here, select all, rulers, reframe the photograph, zoom to fit, the
  editing steps. An action that cannot run now is shown disabled with the reason; the arrow keys skip it; Escape returns
  the focus to the layer. The menu is placed outside the stage, whose size containment would otherwise hold a fixed menu
  inside it.
- **Copy and paste a style** (Ctrl or Cmd with Alt and C, V): the look of its kind (`STYLE_KEYS`: type, colour, effects,
  fill, image treatment), never the place, the words, the role or the id; a mark has none and a locked layer takes none,
  and what was left as it was is named.
- **Several layers together**: a box with four corners and a turn handle. A corner scales every unlocked layer about the
  opposite corner (Alt: the centre), their type with them; the turn handle rotates them about the selection's centre
  (Shift: 15 degree steps). A mark keeps its proportions and is never turned; a mark the campaign rule holds stays put;
  each gesture is one undo step.
- **Smart guides**: while moving, the gap to each neighbour in output pixels, and a settle on equal spacing within 0.8%
  (Alt for neither).
- **Words fitted to their box**: the largest size at which they neither overflow nor break a word, searched with the
  renderer's own line layout, never under 2.4% of the width (the feed minimum); a box too small says by how much and
  changes nothing. "Keep fitted when the words change" refits words typed on the canvas, in the same step.
- **Colour, brand first**: the palette and the campaign accent, white and near-black, the colours used recently in this
  browser, any colour from the system picker (committed when it closes), hex, and an eyedropper - the browser's own where
  it has one, else the next click on the artwork reads that pixel of the composition as drawn.
- **Reframe by double-click**: any image - a frame, a placed image, a region - as well as the photograph, filled to crop
  first; Escape puts the crop and the fit back, Enter keeps them.
- **Zoom**: Shift+2 zooms to the selection and scrolls it into view once the new zoom is laid out (200% with nothing
  selected); Ctrl or Cmd with + and - steps; on a touch screen two fingers pinch about their midpoint and pan, and the
  second finger cancels the drag the first one began.
- **Named history**: every step is named from the two layouts ("Move Chip", "Recolour Chip", "Paste the style of Kicker
  onto support"), listed under **Steps** beside Undo and Redo; choosing a step goes back to it (later steps stay listed as
  undone); versions stay in History. Rename from the canvas (F2, the menu) opens the Layers list on that row.

Tests: `studio-s23h-worker.mjs` H-W1-H-W9 (H-W1, H-W3, H-W8 and H-W9 fail on `460b646`); `studio-s23h-browser.mjs`
H-B1-H-B15 in Chromium, providers mocked. Four older browser tests changed with the behaviour, each stated: the dock has
six tools (Elements first; `studio-guided-browser.mjs`), Shift+2 with a selection zooms to it (the S17 case now clears the
selection for 200% and checks the zoom to the selection too), a page of a family shows its number before its title (the S18
asset-switch case strips it), and the family group keeps its bare name as its accessible name (`studio-browser.mjs`). Limits: the clipboard and drops are driven with synthetic `ClipboardEvent` /
`DragEvent` and a `DataTransfer` built in the page (the security property lives in `readTransfer`, which every path uses);
the operating system's clipboard and a drag from the desktop itself are not driven; the browser's own `EyeDropper` is not
exercised (the fallback is); touch runs in Chromium's touch emulation through CDP; Firefox, WebKit and tablet runs belong
to slice J.

### 46.12 Slice I - creative quality, the image lifecycle, validation that agrees, and a brand memory that says where it came from

**Both production paths, stated before anything is generated.** The production-mode cards say what each can promise. The
editable creative: Gemini makes only the imagery for the planned regions; the Studio sets the exact words, the mark from its
file, the URL and the shapes as live layers, all measured and exported as approved. Full AI: Gemini paints the whole piece
as one flat image; the mark file goes with the request but the model redraws what it is shown and can misspell or alter it,
so each painting is read back against the approved words and the mark before it can be approved, nothing in it is editable
as layers, and when the reading cannot show the identity is right the way out is an editable copy. On a finished creative,
readiness now carries what the reading found wrong (`baked.markProblem {missing, wrong}`, `baked.wordProblem`); the panel
then says "identity not shown to match", names the mark the reading did not find (or found drawn wrongly) and the words
that differ, explains that another painting may fail the same way, and makes **Switch to Editable** the main action.

**Stored is not displayed.** The imagery state (S19's `imageryState`) gained `obscured`: a photograph on file and drawn,
with 85% or more of it under solid layers (a 24 x 24 sample of the photograph's box against shapes and text plates filled at
90% opacity or more; gradients, translucent fills, other images and marks do not count), reads "Imagery mostly covered" with
the share, never "Imagery drawn". The rest of the lifecycle (queued, generating, failed with the last usable kept, loading,
did not load, hidden, none by choice) was already distinct; a render that fails keeps the previous imagery named as such.

**Repetition measured on what is drawn.** The Board compares every two pieces of different families on the drawn tiles:
"the same arrangement" when the renderer's measured boxes of words, solid panels and marks share 80% of a 12 x 12 grid of the
stage, "near-identical pixels" under 4% mean luminance difference at 16 x 20. Pages of a carousel and adaptations of one
master are not compared (they repeat by design); a tile whose pixels cannot be read is named and compared by arrangement
only; the panel says that neither measure judges whether the ideas differ. The directions' diversity figures keep their
existing label: read from what each direction says it would draw, not from rendered images.

**Validation, repair and export agree.** The render fingerprint already covered what slice I was asked to prove: a change
to a typeface, the crop, a turn, an opacity, the paint order or a mark file's revision leaves the composition unvalidated
and drops the design approval, while a caption (not drawn) leaves both standing - I-W1 passed on its first run and stays as
the guard. Repair's invariants are now tested across seven failing layouts in real Chromium: every copy role and mark that
showed still shows; no words get smaller than 2.2% of the width (or smaller at all if they started under it); a locked
layer and every word are untouched; the outcome repair reports equals a fresh validation of its result; and the validator
itself still blocks type under 1.8%, overflow and words the colour of their ground.

**The reference record** (`studio_references.meta`; `POST /studio/reference/meta {id, project?, context paid|organic|both|
unknown, format, channel, approval {state approved|rejected|pending|unknown, date YYYY-MM-DD, by, evidence}, likes[],
dislikes[] ({text, evidence}), campaign}`, full role; also accepted as `meta` at upload). Fields sent replace, fields left
out stay, anything else is dropped; a date that is not a calendar date is 400; another project's reference is 403; a
campaign the kit does not have is 400. Setting the campaign here is how a reference stops being "scope uncertain".

**Observations** (`meta.observations[]`: `area` logo / url / typography / colour / spacing / composition / hierarchy /
imagery / panels / words / takeaway / other, `text`, `authority` observed / inferred / preferred / mandatory, `source`
analysis / team, `status` active / retired / promoted). The vision pass (which now also reads where the URL sits) seeds
observed items for what it saw and inferred items for its lessons, never preferred or mandatory. `POST
/studio/reference/observation {id, obs, action add|correct|retire|restore|authority, area, text, authority, why}`: a
correction keeps the vision pass's wording as `was`; retire and restore keep the item; a preferred or mandatory item, and
any change of authority, needs its reason. A re-analysis replaces only the pass's untouched items; anything a person wrote
or touched stays, an area the team corrected is not re-seeded, and a lesson the team set aside does not come back.

**Promotion asks first.** `POST /brand/teach {kind:'rule', campaign, proposal:{observation:{ref, obs}, resolve, rule?}}`
refuses an inference (409 `unconfirmed`: a person confirms it, with who and where), a reference with no campaign of its own
(409 `scope_uncertain`) or another campaign's (409 `wrong_campaign`), and - when approved or brand references of the same
campaign hold active observations about the same thing that say something else - answers 409 `ambiguous` with them named,
until the person resolves it: `this` (this one takes precedence; theirs are retired as superseded, kept and restorable) or
`both` (they do not conflict). Without `confirm` it previews (the rule's wording, what it writes, "retrieval memory: no
model is trained or changed"); with `confirm` and a reason it writes a campaign-scoped learned rule (`engine_fixes`, source
`teach:brand:campaign:<id>`, its `why` citing the reference and the observation) and marks the observation `promoted`
with the rule's id.

**What the models read.** A reference's line in every prompt now carries the record and the team's word after the vision
pass: "Record: ran paid, 4:5, on instagram, approved 2026-09-30 by Dee", likes, "The team disliked (avoid): ...", every
team item and confirmed item with its authority ("URL [mandatory, the team]: ..."), corrections marked as the team's, and
what was set aside ("do not take"). I-W7 reads this from the outgoing request.

**The knowledge-gap report.** Readiness gained `scope_uncertain` (a reference whose campaign is only its project's, on a
client with more than one identity), `rule_outdated` (a learned rule scoped to a campaign the kit no longer has, or has
switched off: it reaches no prompt) and `wanted[]` - exactly which references would help and why: an approved tile in each
format the campaign's compositions use that no recorded approved reference covers (the 9:16 HOOF story), an approved tile
with its approval recorded, one that shows the mark when placement is unobserved, a piece the client turned down with what
they disliked, and a brand, typography, imagery or composition reference where there is none. The Brand view lists them
and says that uploaded references are retrieved for the matching campaign and that no model is trained on them.

**The identity audit reads storage** (S23-I1): each campaign lists every wordmark variant the kit records with its tone,
version, bytes and whether its file is in R2; a variant whose file is gone is named in the gaps (and a missing default
names the variant standing in); the client logo is reported `carried: false` with the reason on a campaign whose policy is
the wordmark or none.

**In the References view** (`docs/studio-brandmem.js`, `window.STBrandMem`): under each reference, the record as chips
(where it ran, format, channel, approval with date and who, "no campaign" when it has none) with likes and dislikes and their
evidence; **edit the record** (campaign, ran, format, channel, approval, date - checked before anything is sent - by,
where it was approved, likes and dislikes one per line with the evidence after a bar); **Observations** with area,
authority chip (inferred in amber, with what it means), source, and per item correct (the vision pass's wording shown
beside), confirm (an inference; asks who confirmed it), retire (asks why) and restore, **make it a rule** on approved and
brand references (the preview, the disagreeing references with "This one takes precedence" / "They do not conflict", a
reason, Teach the rule), and add an observation (a preferred or mandatory one needs its reason).

Tests: `studio-s23i-worker.mjs` I-W1-I-W7 (I-W2-I-W6 fail on `460b646`: the routes did not exist, the variants were
missing, the gaps were not named; I-W1 passed there and is the fingerprint's guard), the `markProblem` assertions in
`studio-s2-worker.mjs`, and `studio-s23i-browser.mjs` I-B1-I-B7 in Chromium. The fixture gained `answerWith(re, fn)` so a
suite can answer one kind of model call (here the vision pass) without changing the shared answers. Limits: the obscured
measure is geometry from the layout, not pixels (a dark photograph under a 60% plate is not "covered"); repetition compares
drawn arrangements and pixels, never meaning; whether a live Gemini painting reproduces a mark is unproven here (providers
are mocked) and is what the owner-run smoke test reads back.

### 46.13 Slice J - failure contained, measured, checked in three engines, and a capped live test

**Panels stop alone** (S23-J5). `PanelBoundary` in `docs/studio.js` (a React error boundary) wraps the workspace
(`main.st-centre`), the Creative Director, the project context panel and the assets rail. A panel that throws is replaced by
a notice (`.st-panelerr`) that names what stopped, says that unsaved edits are kept in this browser and every saved version
is untouched, and offers **Try again**, which mounts the panel afresh; a boundary resets on its own when the project, the
step or the asset changes. The rest of the Studio keeps working: J-B1 throws inside the Creative Director (the named
fault-injection hook `window.__stCrashPanel`, which nothing but a harness sets) and then edits and saves on the canvas.

**Reads ride out a busy gateway; writes are never repeated behind the person's back** (S23-J4). `getRead(path)` retries
a read up to three times (400 ms, then 1.2 s) on no status (a dropped connection), 429, 502, 503 or 504; the library and the
project load go through it. A write (a version, an approval, a job) is sent once: a failure is shown with the edit kept
and the person decides (J-B3 counts the requests). **Offline**: the page listens for the browser's offline and online
events; offline, a banner (`.st-offline`) says that unsaved edits stay in this browser and are saved when the connection
returns and that nothing is generated, approved or exported until then; online, the project (or the library) is read
again and the notice says "Back online." (J-B2). **A failed open can be tried again** (S23-J3): the open now hands the
notice a Try again that opens the project, not a reload of a project the failed open had already cleared.

**Accessibility** (S23-J1, J2). axe-core 4.10.2 (pinned in `package.json`, a dev dependency read from `node_modules`, never
a CDN) runs in J-B6 over the library, the Brief, Design, Review and the Brand workspace. On `8ca278c` it found one serious
and one critical violation: `aria-pressed` on the theme radios, and the inspector's tab list owning its collapse and close
buttons. Both are fixed (the radios carry `aria-checked` only; the buttons sit beside the tab list in `.st-instabs-row`).
Now: **no serious or critical violation in any of the five**. Recorded, not hidden (`tests/shots/s23/axe.json`): the Brief
has two moderate landmark findings (`landmark-complementary-is-top-level`, `landmark-unique` - the project context aside
sits inside the Studio's own region beside the inspector), and Design one minor (`aria-allowed-role`). J-B5 is a keyboard-only
journey: search the library, open a project, move between phases with Alt+number, open and close the shortcuts sheet, the
focus never left on the page body. J-B7 is a tablet with touch at 820 x 1180: Design opens with the artwork in view, no
sideways scroll, the inspector reachable.

**Seeded random editing** (J-B4). A seeded generator chooses forty operations on a composition through the real editor's
keyboard (a layer selected at random, then a nudge or a shift-nudge, forward, backward, or an undo in the middle); undoing all of them gives back exactly the layout that
was opened, redoing all of them gives exactly the edited one, and saving writes exactly that layout (compared field by
field from the worker's record). The seed is fixed (23), so a failure reproduces.

**The console guard** (J-B8). Across the journeys every page error, console error and unhandled rejection is kept;
the run fails on any not named as injected on purpose. Named: the director fault of J-B1 (and React's report of it), the
503 and 500 the tests inject, the offline fetch failures of J-B2, and `fonts.googleapis.com` (the fixture refuses every
host but the worker, so the Google Fonts stylesheet fails here by design and the page falls back to system fonts).

**Measured** (`tests/studio-s23-perf-browser.mjs`, `tests/shots/s23/perf.json`; headless Chromium, 4 vCPU Xeon at 2.1 GHz,
17 GB, Node 22, the worker in-process, providers mocked - provider latency is not part of these figures):

| Budget (S23 prompt) | Target | Measured |
|---|---|---|
| Cold interactive: navigation to the library listing its projects | 2.5 s | median 347 ms (three runs: 403, 306, 347; the Studio's own part 82 ms) |
| Stage transitions: a phase clicked to the phase drawn, twelve times | 150 ms | p50 49 ms, p95 76 ms |
| Growth across 200 actions (tiles switched, nudged, undone, phases changed) | none unexplained | heap after a forced collection -0.6 MB; DOM nodes -329 (attached 2,148 before and after); listeners on window and document 0; unrevoked object URLs 0 |

A first measurement showed about 33,000 nodes retained across the run. The heap snapshot traced them to the harness, not
the page: each Playwright `waitForSelector` returns a handle that keeps its element, and the detached tree around it, alive.
The measured loop uses handle-free waits (`waitForFunction`); the growth is then nil. Editing input-to-paint, 50-layer drag
frames and long tasks stay with `studio-s20-perf-browser.mjs` (unchanged and passing).

**Three engines** (`tests/studio-xbrowser-browser.mjs`): the core journey - the library lists the project, it opens, Design
draws the composition on the canvas, a layer is nudged and saved as a version the worker holds, Review opens, no page error -
in Chromium, Firefox and WebKit. `tests/pw.mjs` exports all three and the fixture takes `browser`. An engine that is not
installed is reported as skipped with the reason and never counted as a pass. In this sandbox Chromium passes and Firefox and
WebKit are skipped (only Chromium ships here, and `playwright install` is not run); CI installs all three
(`npx playwright install --with-deps chromium firefox webkit`), and CI run 97 (commit `fc6e961`, 9 October) passed the
journey in all three engines: 3 passed, 0 failed.

**Captures** (`tests/studio-s23-shots.mjs after`, into the ignored `tests/shots/s23/`): every step at 1920, 1440, 1024, 834
and 390 wide, plus the states that are not a step - loading (the library read held), failed (an open refused with 500,
the notice and Try again), recovered (Try again, then Design), offline (the banner), and a panel stopped (the workspace
boundary's notice).

**The live test, capped** (`tools/studio-smoke.py`, owner-run). Built on `tools/studio-demo.py`. For each case (HOOF, MCA
national, the labelled synthetic client): the editable path - a release read into a claim ledger, the copy stage writes and
lays out the master, the master re-laid free for story 9:16, LinkedIn 1.91:1 and square, every tile drawn with the app's
renderer, repaired where it can be without a render, measured and filed, the passing tiles approved and exported, and the
export checked to hold exactly those; with renders approved, the Full AI path - one painting per piece with the campaign's
mark file attached, the words and the mark read back from that exact image, approval and export only when the reading
verified it. Then the marks of each case are its own and the isolation audit is clean. **Spending**: nothing runs without
`--approve-calls`; each job is charged before it starts at its worst case (a model call reserves `--reserve-attempts`
calls, default 3, the worker's own retry ceiling; a render reserves that many images and that many inspection calls); a job
that would pass a cap is not started, and a queued job the tool will not run is cancelled at once so the cron cannot take
it; the worker's ledger (`/studio/budget`) is read before and after, so the report gives the actual spend beside the
reservation. Output (`smoke/`, ignored by git): `smoke.json`, `index.html`, the drawn tiles, the export bundles; the
projects are archived unless `--keep`. `tests/studio-smoke-test.mjs` (16) runs the tool end to end against the worker module served over
HTTP in-process, with stub models and the real compose tool: without approval it prints the estimate and creates nothing; a
cap that cannot cover the next job at its worst case stops before it; the editable path finishes for all three cases with
several formats each, every tile measured, the export holding exactly the approved passing tiles and no image made; the
calls made sit inside the reservation inside the cap; a render the cap cannot cover is cancelled, never painted; and the
Full AI path approves and exports a piece only when its reading verified it.

**The full run** (9 October, this sandbox, providers mocked): checks 24 of 24, backend 63 of 63, browser 48 of 49. The one
failure was `studio-s22-browser.mjs` case A, whose first sample of the processing card read "thinking, 118 characters of
reasoning so far" without "2 of 4" while the whole suite loaded the machine; run alone it passed twice in a row. The worker
writes the count with every model-phase update (`phaseCounts`), so the gap is a page-side window between the card's first
streamed reading and the counts reaching it - not fixed in S23, recorded here as a known timing-dependent case. In CI (run
97) it passed, and the browser job's one failure was `studio-s23g-browser.mjs` G-B4, red on every CI run since slice G and
not seen locally: the direction cards rise in one after another (`sk-pop`, 60 ms apart) and the test read their row while
the third was still settling (312, 312, 313). With the animations slowed through the browser's animation clock the cards
measure 322, 331, 331 mid-entrance and 312, 312, 312 once finished; the test now waits for the entrances to finish. The
layout was never wrong; the measurement was early.

**Release**: worker build `2026-10-09.studio-p39`, page assets `?v=r17` (all fifteen references in `docs/index.html`).

**After the release (page `?v=r18`, worker unchanged).** The first CI run on `main` (run 99, commit `d0c4a33`) failed on two
cases that passed in run 97 on the same code; both were page races a slower runner exposed, and both are fixed with a test
that fails before the fix:
- *Reconnecting not said* (S23-J6). Under four times CPU slowdown the page entered the reconnecting state for about 2.1 s
  while the processing card stayed silent (3 of 3 runs); logging the card showed its listener registered after the drop and
  heard only the clear. The page now keeps the current state (`STKit.linkNow()`, set by `linkTo`), and the card reads it when
  it mounts, then follows the event. F-B3 runs with the CPU slowed four times and records the line through a mutation
  observer in the page, so a short display is never missed between two looks.
- *Suggestions dropped* (S23-J7). `fetchSugg` returned when its key had changed during the job, and the new key's free read
  had already run before the answer was filed. `suggLanded` now reads the filed answer for the version on screen when the
  request finishes for the same asset; the worker (`stSuggestPeek`) labels it outdated with what changed when it was made
  for an earlier version. J-B9 holds the job while a nudge is saved (the answer is current and shown as such), then lets a
  streamed answer arrive after the version moved (shown, marked outdated), the panel agreeing with the worker both times.

**Not proven here, stated plainly**: live model output (what a real Claude and Gemini make of these prompts, and whether a
real painting reproduces a mark) - the smoke test is how; the operating system's clipboard and a
drag from the desktop (the paste path is tested with synthetic clipboard events); performance on a person's laptop and over a
real network (the figures above are local and headless).


## 47. S24 - fix verified defects, finish the professional workflow, prove the result

The working record of S24: baseline, requirement matrix, bug ledger and evidence, updated with every slice. An item is
**done** only with the test or capture that proves it.

### 47.1 Baseline (verified 11 October 2026)

- `HEAD` = `origin/main` = `2e382a7` (S23 and the r18 release fixes), worker build `2026-10-09.studio-p39`, page
  `?v=r18`. The working branch `claude/peaceful-gates-g1t4ss` equals `main` and carries S24; nothing is merged or deployed
  without the owner's approval, no production record is touched and no paid provider call is made (every harness mocks
  Claude and Gemini).
- The six reported defects are reproduced by `tests/studio-s24-worker.mjs` before any change: **0 passed, 18 failed** on
  `2e382a7` (the log is kept in the private evidence folder, `evidence/s24/logs/s24-worker-before-2e382a7.log`). Highlights:
  a cancelled render with a held first request and a 503 sent 9 image requests (8 after the cancel); a cancel during the
  retry delay took 6.3 s to stop; `/studio/budget` published no image policy; a reference record change left advice
  `outdated: false`; two client-rejected "approved" references outvoted an approved one on placement (`br` over `tl`);
  `https://untrusted.invalid/brand/wordmark?ns=mca&campaign=hoof` was saved as a mark (200).

### 47.2 Requirement matrix

**implemented and proven** (test named), **partial** (what is missing), **missing**, **deferred** (with the reason).
Written at the start of S24; the last column is the state at the end of S24 (build `2026-10-11.studio-p40`, page `?v=r19`).

| Area | Requirement | At baseline | Now | Evidence |
|---|---|---|---|---|
| S24-01 | Cancellation checked before every provider request, retry and fallback; abortable backoff; no attempt after a cancel is observed; fencing kept; cancel distinguishes requested / no further attempts / already submitted | missing | **implemented and proven** | `studio-s24-worker.mjs` 01a-01d |
| S24-02 | One end-to-end attempt policy; image attempts, retries, fallbacks and outcomes recorded; separate text and image budgets; a server-side live-test allowance before every dispatch (child jobs, concurrent runners); the smoke tool reserves what can actually run; unknown outcomes recorded; progress shows the attempt and the fallback | missing (text ledger only; images uncounted) | **implemented and proven** (mocked providers) | 02a-02f, `studio-smoke-test.mjs` |
| S24-03 | Suggestion cache and generation context from one dependency definition (reference record, observations, artwork descriptions, example classifications); says what changed; irrelevant metadata does not invalidate; late-result protection kept | partial (S23-C) | **implemented and proven** | 03 |
| S24-04 | Purpose separate from approval; rejected is "avoid"; precedence rules > confirmed corrections > preferences > observations > inferences; the original analysis kept as superseded; one resolved record for prompts, image references, placement, readiness and the UI; format-specific placement | missing | **implemented and proven** | 04a, 04b, 04c |
| S24-05 | Durable observation-to-rule links; retiring evidence vs the rule; explicit supersede with provenance; idempotent promotion; contradictions detected, never deleted; concurrent edits safe | partial (S23-I) | **implemented and proven** | 05a-05c |
| S24-06 | Canonical mark identities (origin, path, client, campaign, variant, revision, file) on create, edit, duplicate, restore, import and AI plans; invalid legacy marks explained | partial (S23-H) | **implemented and proven** | 06, 06b |
| UI | One Design toolbar row, one zoom control; no truncation without a way to read it; no model ids or "fallback fonts" in working views; no layer ids or saliency jargon in readiness; stage heads say whether AI runs; Checks names measured / AI opinion / person; phone Copy opens on the words; Creative Director target line, real scores, inspected version, ship is not approval | partial (S18-S23) | **implemented and proven** for the items listed (one row from a 926 px canvas column up, with a selection and the main action; under 780 px the bar wraps by design); Creative Director items were already in place (S18-S23) and are kept | `studio-s24-browser.mjs` U1-U10; matched captures `tests/shots/s24/` |
| Gen | Repair measured after fonts and images settle, never success by the repair's return value; image lifecycle states told apart | partial (S19, S23-I) | **implemented and proven** for repair (D1, D2); the lifecycle states are S19's `imageryState` (queued, generating, failed with the last usable kept, on file and loading, did not load, hidden, none by choice, drawn), unchanged | D1, D2 |
| Ops | Long requests that are not jobs (brief-field suggestions, artwork description, reference analysis from the inventory, link reading) acknowledged at once, elapsed, n of N where countable, Cancel that says what it cannot stop, a dropped connection reported; the closed-tab window stated | partial (S23-F covered jobs) | **implemented and proven** | O1, O2 |
| QA | Page-error guard over every S24 journey; Chromium / Firefox / WebKit; axe; performance | partial (S23-J) | **implemented and proven** for the guard (G1, attached before navigation), axe and performance (re-run, 47.8) and the core journey in all three engines (CI: Chromium, Firefox 142, WebKit 26); **partial** in that the S24 journeys themselves run in Chromium only | G1, 47.8 |

### 47.3 Bug ledger

Each entry: the symptom, how it was reproduced, the root cause, the fix, the test that failed before and passes now, and
what it still does not do.

**S24-01 Cancelling a render did not stop its retries.** *Symptom*: a render cancelled while its first request was out
went on to send eight more image requests; a cancel during the retry delay took 6.3 s to take effect. *Reproduction*: 01a-01d
(a held request answered 503, a cancel in the delay, a cancel while the fallback was chosen, a cancel while the mark file was
read). *Root cause*: the image chain in `nanoRender` looped over models and retries without consulting the job; the job's
fence was checked only when the stage finished, and the backoff was a plain `setTimeout`. *Fix*: one dispatch gate
(`stDispatchOpen`) before every request (ownership, the job's cap, the project's allowance, the day's budget), an abortable
delay, a cancel watch that polls ownership and trips an `AbortController`, and a cancel answer that names what was requested,
that no further attempts will be made, and which request was already sent and cannot be recalled. *Limits*: a request already
with the provider runs to completion there and may be billed; the Studio says so and records it as `abandoned`.

**S24-02 Retries could spend past what was reserved, and images were not counted.** *Symptom*: nested retries (per model, per
attempt, per job attempt) multiplied; `/studio/budget` counted text only; the smoke tool reserved by guess. *Reproduction*:
02a-02f. *Root cause*: no single policy; the ledger had no image scope; no server-side cap for a live test. *Fix*:
`stImagePolicy` (4 requests a job, 2 tries per model, 2 per attempt, a later attempt continuing the chain), every request a
`studio_dispatch` row with its outcome (ok, http_N, malformed, no_image, unknown, abandoned), the `studio_image` ledger beside
`studio`, the policy published on `/studio/budget`, live-test allowances (`POST /studio/allowance`, `/studio/allowance/revoke`,
carried by projects) checked before every dispatch including child jobs and concurrent runners; `tools/studio-smoke.py`
reserves the published worst case per job and runs inside its own allowance. *Limits*: proven with mocked providers only; the
live smoke test is the owner's (47.6).

**S24-03 Advice did not go stale when what it was made from changed.** *Symptom*: editing a reference's record, an artwork
description or an example's classification left suggestions marked current. *Reproduction*: 03. *Root cause*: the suggestion
fingerprint was assembled separately from the generation context and missed those inputs. *Fix*: `stSuggestFingerprint` is
built from the same resolved records the context uses and names what changed; saving an unchanged record does not outdate
advice. *Limits*: a change to something the context does not read (a note field) is deliberately ignored.

**S24-04 A rejected reference voted on placement and reached the image model as a constraint.** *Symptom*: two
client-rejected references marked "approved" outvoted an approved one (`br` over `tl`). *Reproduction*: 04a-04c. *Root
cause*: purpose and approval were one field; no precedence between a person's correction and the vision pass. *Fix*:
`stRefEffective` resolves each reference once (stance, precedence, superseded analysis, retired evidence, mark) and the prompt
line, the reference pack (an AVOID group), the image references, placement evidence (weighted by format) and readiness all read
it. *Limits*: placement remains evidence with a confidence unless a person teaches a rule.

**S24-05 Rule lifecycle could leave two active rules.** *Symptom*: retire, restore, correct and promote again produced two
active rules from one observation. *Reproduction*: 05a-05c. *Root cause*: promotion was not idempotent and retiring evidence
did not ask about the rule built on it. *Fix*: rules keep their `origin`; each step that touches a rule asks (keep or retire,
supersede with provenance); promotion answers `rule_exists`; contradictions are named in readiness (`stRuleConflicts`), never
deleted; reference records are written by compare-and-swap (`rev`). *Limits*: resolving a contradiction is a person's choice.

**S24-06 A mark could point anywhere.** *Symptom*: `https://untrusted.invalid/brand/wordmark?ns=mca&campaign=hoof` was saved
as a mark. *Reproduction*: 06, 06b. *Root cause*: the check looked at the path and the query only. *Fix*:
`stMarkSourceProblem` requires a canonical identity (this worker, the brand route, this client and campaign, a recorded variant,
a file in storage) on create, edit and every version write (`stMarkSanitize`); an old version with an invalid source restores
with the mark hidden and the reason, and readiness reports it (`markSources`). *Limits*: no claim of credential leakage is made
from this finding; it was not demonstrated.

**U1 Two tool rows and two Fit controls in Design.** *Symptom*: the canvas bar, then the editor's row (which wrapped to a
third line with a selection); a zoom select with Fit and a separate Fit button. *Reproduction*: U1 measures the rows and the
controls at 1440, 1920 and 1024 (fails on `2e382a7`: "the editor tools sit inside the canvas toolbar, not in a row of their
own: 1 !== 0"). *Root cause*: the editor portalled its tools into a slot of their own under the bar. *Fix*: one bar - Design
views, the editor's tools (icon Undo / Redo / Steps, Add, **Arrange** menu with align, spread, order and group when something is
selected), zoom (-, the level with Fit in it, +), one **View** menu (guides, safe area, rulers, grid, how resize treats type,
checkerboard), Preview, full screen, More, the one main action; the bar wraps rather than overlaps when a narrow column cannot
hold it. A pre-existing defect found on the way: the bar's menus were painted under the stage (the stage's containment made
its own stacking context), so a View or More menu opened over the canvas could not be clicked; the bar is now raised above it.

**U2 Model identifiers and "fallback fonts" in working views.** *Fix*: the facts under the canvas say the imagery and its
resolution ("imagery 2K", "from a substitute image model"); the model is named in History (What the Studio used) and the
Creative Director's Diagnostics; a font that did not load is a finding in Checks. Also removed from the brief analysis and the
direction cards. Test U2.

**U3 Layer ids and saliency jargon in the readiness line.** *Fix*: `plainIssue()` names layers as the Layers list does, says
a role in full and a subject estimate as an estimate; the rules' own records keep their ids. Test U3.

**U4 / U9 Labels cut off with no way to read them.** *Fix*: the asset's facts are written in full under the canvas; the
measurement line wraps; the project name is a button that opens its facts in full (Escape closes); a step's name never
shrinks, and on a window too narrow for every note only the current step shows its note (the others keep it for screen
readers). Tests U4, U9 (834 and 1600).

**U5 Stage heads did not say whether AI runs.** *Fix*: each stage head has an AI line ("Analyse: 1 model call", "Selecting:
none", "Writing the copy: 1 model call, no render", "None: the checks are measured ..."); Design's step popover carries it.
Test U5.

**U6 Phone Copy buried the words under four status cards.** *Fix*: under 700 px the status folds to one line that says what
is missing, and opens on request. Test U6.

**U7 Checks did not say who judges.** *Fix*: Measured (technical validation), AI opinion (Creative Director), Person
(approval). Test U7.

**D1 "Fixed" said because the repair returned.** *Symptom*: Fix layout reported the repair function's own verdict.
*Reproduction*: D1 replaces the repair with one that claims a complete fix while it pushes the headline off the stage; on
`2e382a7` the note reads "Fixed". *Fix*: Fix layout runs only once the composition's images and fonts have loaded; a saved fix
reads "Checking the fix" until the saved version itself is measured again with its images and fonts, and only that measurement
may say Fixed (or Partly fixed, naming what still blocks). Tests D1, D2.

**O1 / O2 Long requests that are not jobs were silent.** *Fix*: `runOp()` and the operations line: acknowledged at once,
elapsed seconds, n of N for loops, Cancel (aborts the browser's wait and says a model call already sent may still finish and be
charged), a dropped connection reported as such. Applied to brief-field suggestions, artwork description, reference analysis
from the inventory and link reading (Analyse box and wizard). The activity panel states the closed-tab window (about 32
minutes: a 2-minute claim, then the next tick at 7 or 37 past the hour). Tests O1, O2.

Found by the full suite after the slices above, each failing first in the named harness:

**R1 A render that used up its image attempts offered no Retry.** *Symptom*: after S24-02 a render that exhausted its four
requests failed `image_attempts_exhausted`, which the island did not explain and offered no Retry for. *Reproduction*: journey
6 in `studio-journey-browser.mjs` (and journey 8 behind it). *Fix*: `explain()` says the image provider kept failing and that
Retry starts a new render job, a new paid attempt with its own cap; the failed card offers Retry for that reason.

**R2 The activity label named the image model.** *Symptom*: the progress label read "request 1 of 4 to <model id>", a model
identifier in a working view, and lost the words the activity harness reads. *Reproduction*: `studio-activity-browser.mjs`
(failed in CI run 103). *Fix*: the worker's label and `STProgress` name the work ("request 1 of 4: the image model is making
the background at 2K; no progress until it answers", "(a fallback model)", "(trying again)"); the model stays in the
activity's fields for History and diagnostics.

**R3 The canvas foot moved under the pointer.** *Symptom*: the line under the canvas grew a row when the measurement text
changed length, moving the layer a test (or a person) was about to click. *Reproduction*: S19 C2 (failed in CI run 103).
*Fix*: the page strip is top-aligned and the measurement has a line of its own, so the foot keeps its height.

**R4 The page-error guard was attached after the first load.** *Symptom*: an error thrown while the page first loaded escaped
the guard, and a 404 from `/brief/daily` that the page handles raced the guard (J-B8). *Fix*: the fixture's `onPage` attaches
the guards before navigation; the expected faults are named by route (the CDN fonts, `/trends` and `/gdelt` 502 in the
sandbox, `/brief/daily` 404 before a brief exists), everything else fails the case.

**R5 The one toolbar row wrapped once a layer was selected, and the colour swatch was squeezed.** *Symptom*: the after
captures showed the Design bar on two lines at 1440 x 900 (inspector open) and at 1024 x 768 as soon as a layer was selected,
and the floating text toolbar's colour swatch drawn as a sliver. *Reproduction*: U10 in `studio-s24-browser.mjs` (2 rows, 72
px at 1440, then at 1024). U1 had passed because its fixture turns the inspection stage off (`STUDIO_INSPECT=0`), where Design
shows no main action; with it on, "Continue to Review" (128 px) is in the bar too, and a selection adds Arrange: about 1,021 px
of controls in a 982 px column. The swatch had no `flex-shrink: 0` and gave way once the font button stopped shrinking (U4).
*Fix*: in a canvas column under 1120 px, Arrange and View show their icons (the names stay in the markup for screen readers and
in the tooltips); under 1000 px Add does too, the zoom select narrows and the gaps close; nothing in the floating bar shrinks
(it scrolls when it must). *Limits*: under 780 px the bar wraps by design (phone and narrow tablet).

### 47.4 Evidence

- Worker reproductions: `tests/studio-s24-worker.mjs` **0 of 18 on `2e382a7`**, **19 of 19 now** (04c added after slice 1).
- Browser: `tests/studio-s24-browser.mjs` **1 of 14 on `2e382a7`** (only G1, the error guard, passed; log in
  `evidence/s24/logs/`), **15 of 15 now** (U1-U10, D1-D2, O1-O2, G1; U10 was added after the after captures found R5).
- Matched captures: `tests/studio-s24-shots.mjs before|after` at 1440, 1920, 1024, 834 and 390 (and light at 1440), written
  to the ignored `tests/shots/s24/`; the private package `evidence/s24/index.html` puts them side by side.
- Full suite figures, accessibility and performance: 47.8 (filled from the final run).

### 47.5 What is mocked, what is live, what is unverified

Every figure in this section comes from harnesses with Claude and Gemini **mocked**. Nothing in S24 called a paid provider.
Live behaviour of the attempt policy, the allowances and the cancellation against the real providers is **unverified** until
the owner runs the smoke test (47.6). The worker is not deployed from this session; `main` is not merged.

### 47.6 The owner-run smoke test (capped)

```
python3 tools/studio-smoke.py --key $AXIOM_KEY                                   # estimate only; nothing runs
python3 tools/studio-smoke.py --key $AXIOM_KEY --approve-calls 30                 # editable path, no images
python3 tools/studio-smoke.py --key $AXIOM_KEY --approve-calls 60 --approve-renders 6 --size 1K --cases hoof,mca,synth
```

The tool reads the published attempt policy from `/studio/budget`, reserves each job at its worst case (every retry,
fallback and job attempt, a render with its inspection), creates a live-test allowance with exactly the approved calls and
images so the worker refuses anything past it on its own side, cancels anything queued it will not run, reads the ledger
before and after, writes `smoke/` (ignored by git) and archives its projects unless `--keep`. It needs the p40 worker
deployed first (`tools/deploy-worker.sh` from the laptop).

**Superseded in S25 (48.3 F2):** the tool no longer approves anything, runs only the synthetic client unless
`--allow-client mca` is given for the HOOF and MCA cases, and keeps its projects unless `--archive` (only its own, named).
The third command above is now `... --cases hoof,mca,synth --allow-client mca`.

### 47.7 Known limits

- A provider request already sent cannot be recalled; it may complete and be billed after a cancel (said in the UI).
- Firefox and WebKit are not installed in this sandbox; the cross-browser harness skips them here and says so, and runs them
  in CI (the core journey only; the S24 journeys are Chromium).
- **An intermittent failure is open**: `studio-s22-browser.mjs` case A (the reading card counts "2 of 4" while the model
  writes) failed in 3 of about 30 runs on this branch - the full local run, one isolated run straight after it, and CI run 107 -
  always on the first streamed sample ("thinking, 118 characters of reasoning so far"), and never in isolated runs under added
  load (0 of 20). It passed 5 of 5 isolated runs on the baseline; the baseline's own CI runs failed intermittently in other
  harnesses (`studio-browser`, `studio-s23`, `studio-s23g`). Every progress write of the reading carries the count, so the cause
  is not established; the harness now names the sample that lacks it, for the next occurrence. Not claimed fixed.
- At 1024 x 768 the facts under the canvas are written in full (U4) and take four lines, so the Design artboard is 416 px tall
  against 434 px before S24, when they were cut to an ellipsis; at 1440 x 900 it is 565 px (W1 asks at least 560).
- The Studio is not claimed to be bug-free: the harnesses prove the cases they name.

### 47.8 Final figures (11 October 2026, build `2026-10-11.studio-p40`, page `?v=r19`)

| Run | Result | Where |
|---|---|---|
| `node tests/run.mjs check` | 24 of 24 | local |
| `node tests/run.mjs backend` | 64 of 64 | local; CI run 108 |
| `node tests/run.mjs browser` | 49 of 50 locally (the open `studio-s22-browser` A, 47.7); 50 of 50 in CI runs 106 and 108 | local; CI |
| `studio-s24-worker.mjs` (S24-01..06) | 0 of 18 on `2e382a7`; 19 of 19 now | local; CI |
| `studio-s24-browser.mjs` (U1-U10, D1-D2, O1-O2, G1) | 1 of 14 on `2e382a7`; 15 of 15 now | local; CI |
| `studio-xbrowser-browser.mjs` (core journey) | 3 of 3: Chromium, Firefox 142.0.1, WebKit 26.0 | CI runs 103-108 (here: Chromium only, the others skipped and said so) |
| axe-core 4.10.2 (library, brief, brand, design, review) | no serious or critical finding; moderate: `landmark-complementary-is-top-level`, `landmark-unique` (brief); minor: `aria-allowed-role` (design) | `studio-s23j-browser.mjs` |
| Performance (`studio-s23-perf-browser.mjs`, this sandbox, providers mocked) | cold interactive median 436 ms (budget 2,500); stage transitions p50 47 ms, p95 87 ms (budget 150); over 200 actions heap -0.2 MB, DOM nodes -369, listeners 0, object URLs 0 | local |
| Canvas performance (`studio-s19-perf`, `studio-s20-perf`) | within their budgets (3 of 3, 4 of 4) | local; CI |
| Matched captures | before (`2e382a7`) and after at 1440, 1920, 1024, 834 and 390, after in light at 1440; per capture the artboard, the composer and side scroll measured | `tests/shots/s24/`, `evidence/s24/index.html` (private) |

Nothing in these figures called a paid provider. What they prove is the behaviour of this code with Claude and Gemini mocked;
live behaviour is the owner's smoke test (47.6), after the p40 worker is deployed from the laptop.

## 48. S25 - the production workflow, end to end (build `2026-11-03.studio-p41`, page `?v=r23`)

### 48.1 Baseline (verified 3 November 2026)

`main` and the checkout were at `908a03d` (two commits after the `acbbf51` the request named: the access fix and the offline
check), the worker build `2026-10-11.studio-p40`, the Studio scripts at `?v=r22` (not `r21`). The tree was clean. Chromium and
Playwright are installed in this environment, so the browser harnesses ran here; Firefox and WebKit are not (47.7 still holds).
Nothing in S25 was deployed, merged, committed or sent to a paid provider; every figure below is from harnesses with Claude and
Gemini mocked and isolated data.

### 48.2 The journey, mapped (guided project)

| Step | The person | Request | Server state after | Job and progress | What it touches downstream |
|---|---|---|---|---|---|
| Create | wizard: type, client, campaign, material | `POST /studio/project`, `/studio/source` (text, url, file, Axiom item), `/studio/job` analyse | workflow v2; Brief processing | analyse: reading 0 of 4, knowledge 1, model 2 (streamed characters), checking 3, filing 4 | `studio_intel`, `brief.analysis`, each source's focus |
| Understanding | reviews, confirms | `/studio/workflow/confirm {step:brief}` | Brief complete, Objectives open | none | a campaign change afterwards sends it back |
| Objectives | objective, message, topics | confirm `objectives` | Objectives complete | none | work on the old basis: 409 `affects_downstream` - update, keep or cancel |
| Strategy | a strategy, or a decision not to respond | confirm `strategy` | Strategy complete, Directions open | none | same impact rule |
| Explore | generate, refine, merge, alternatives; Select | `/studio/job` direct; `/studio/direction/choose` | Directions needs review, then complete | direct: model 2 of 4 (streamed) | **S25:** pieces written from another direction - 409 `affects_downstream` (48.3 F4) |
| Copy | write (1 call), edit, Mark ready for design | `/studio/job` copy; `/studio/version`; `/studio/approve {part:copy}` | Copy in progress, then complete | copy: composing n of N | a word change drops that copy approval |
| Design | production mode; imagery (confirmed render); canvas; Fix layout; Measure | `/studio/production`, `/studio/imagery`, `/studio/version`, `/studio/validation` | Review opens on a validated piece | render: request n of 4; inspect | approvals name exact versions |
| Review & Deliver | Creative Director review (advice); approve copy and design; client link; export | `/studio/job` inspect; `/studio/approve`; `/studio/share`; `/studio/job` export | review complete | inspect; export | the package holds approved versions only |

The two layers (five phases over seven server steps) were already drawn: the phase navigator in the header, the phase's steps
with their states in the stage head, the step list with states in the context panel, and Needs / Produces / Your decision / Main
action / AI in every head. S25 audited them against the server's `stWorkflow` and changed nothing there; the gaps it fixed were
in what happens when an earlier decision moves (F4) and in what the panels say (F5, F6).

### 48.3 Findings ledger

| # | Reproduction | Root cause | Fix | Evidence | Limits |
|---|---|---|---|---|---|
| F1 streamed-reading count (47.7) | `studio-s22-browser` A, run 8 times in a loop: run 7 failed with the sample `{"text":"Understanding ready...","written":5929,"thinking":177}` - the done card's text with the streaming figures | not the product: the worker writes `completed: 2, total: 4` with every progress record of the reading. The harness read one sample in two awaits - the card's text, then the stream figures from anywhere on the page (an element handle that may already be detached) - so a render landing between them paired one render's text with another's figures, at the start of the stream (47.7: the knowledge card's "1 of 4" with "thinking, 118") or at its end (this run) | each sample is one `page.evaluate` reading one card; case C renders the card in the two states with a render between two reads and asserts the old sampler produces the recorded failure and the snapshot never does | old sampler: 1 failure in 7 runs; new: A, B and C passed 10 of 10 runs | the card itself is proven by the snapshot only in Chromium |
| F2 smoke tool | `tools/studio-smoke.py --approve-calls 30` (mocked) | it POSTed `/studio/approve` copy and design for every tile that passed its technical validation - approval rows and WIN exemplars in the client's memory as if a person had decided; HOOF and MCA ran in the real `mca` namespace by default; projects were archived unless `--keep` | it never approves (the export is asked for to prove it leaves unapproved tiles out); `--cases` defaults to the synthetic client, and HOOF / MCA need `--allow-client mca`; projects are kept unless `--archive`, which reads each back and archives only one titled "Smoke" carrying this run's allowance, naming it | `studio-smoke-test` 27 of 27: no approval and no WIN / LOSS row after both paths, a client case without `--allow-client` refused with nothing created, a person's project in `mca` untouched by `--archive`; against the old tool the new cases fail | the tool has not been run live |
| F3 deploy proof | the 3 November deploy printed "new code is live: /engine/status answered 200" with build `2026-10-11.studio-p40`, the build before | any answer passed (the old code answers too) and the build id never changed between deploys | `AXIOM_REV` in the worker (`'dev'` in the repository); `tools/deploy-verify.mjs` stamps the uploaded copy with the git revision (`-dirty` when the worker file differs from HEAD) and asks the public `/` (which now reports `build` and `rev`, as do `/engine/status` and `/studio/status`) until it answers exactly that build and revision, up to a minute; anything else fails the script naming what serves | `deploy-verify-test` 7 of 7: stamping (once, ASCII, no code in a revision), the stamped worker answering, stale code refused, another revision refused, propagation then success, the command line, and the script uploading the stamped copy | proven against a stub server; the first real deploy is the live proof. `/` now discloses the build and a short git revision |
| F4 direction change | choose direction A, write copy, choose B | `/studio/direction/choose` switched silently; the browser asked a yes/no question that named nothing and the worker recorded nothing | a guided project answers 409 `affects_downstream` (`impact.kind: 'direction'`, the pieces with the direction each came from) unless `decision` is sent: `update` chooses and marks them in Copy (`steps.copy.why: 'other_direction'`, `earlier.otherDirection`) for a rewrite from the new one - nothing regenerated or deleted; `keep` chooses and records them as kept (`intel.keptItems`); the keep step clears them one by one. Pieces of a variant family, and pieces already flagged on an earlier objective or strategy, are not asked about twice. In-app: a dialog naming the pieces (Choose it; rewrite later / keep them as written / Cancel), no browser confirm; Copy's banner names the pieces | `studio-s25-worker` cases 1-4 (3 fail on the old worker); `studio-s25-browser` R3; `studio-s17-worker` 13 of 13 after the double-ask guard | classic (non-guided) projects keep the old behaviour |
| F5 brief suggestions | a HOOF project's suggestions | earlier briefs of every campaign were offered (only sorted HOOF first); the AI suggestion was given every approved fact of the client; with no campaign chosen every campaign's call to action, identity and mark were offered at once; an empty field showed nothing | earlier briefs of this campaign only; the AI prompt gets this campaign's and client-wide facts only; with no campaign only client-wide records, and `campaignNeeded` says to choose it first; each empty field carries `empty[field]`, the reason in words, shown under the field when it is focused; AI suggestions are named inferred | `studio-s25-worker` cases 5-9 (all fail on the old worker); `studio-s25-browser` R4; `studio-p8-worker` updated - it had asserted the National brief was offered to a HOOF project | the reasons are the worker's categories, not a model's judgement |
| F6 Creative Director | the review panel | the scores, verdict, round and composed status already came from the inspection (no hard-coded values found); what was missing was the three judgements said apart in the review itself, and a way to dismiss a suggestion | the review opens with Measured (the technical validation, or words and mark read back for a finished creative) / AI advice (the verdict, and when it judged an earlier version) / Person (the approvals on record) and "a score or a ship verdict is advice, never an approval"; suggestions get Dismiss and Restore, per asset and version, in this browser, nothing sent | `studio-s25-browser` R1 (an inspection with unusual scores 2 / 5 / 1 / 3 / 5 and verdict redo shown exactly), R2, R5 at 1440 x 900, 834 x 1194, 390 x 844 | dismissals are per browser |

### 48.4 Checked and left as they were

- HOOF carries the HANDS OFF OUR FUEL wordmark and never the MCA logo; the approved variant that reads on its ground is chosen
  (S21 `stMarkLayers`, `studio-s21-worker`); the smoke test's Full AI case sends the wordmark file only.
- Retries, fallbacks, cancellation, attempt accounting, allowances and stale or late answers: the S24 harnesses pass unchanged
  (`studio-s24-worker` 19 of 19 in the backend run).
- The editable / full AI modes, the canvas's move, resize, order and background reframing, and the agreement of preview,
  measurement and export: their S17-S24 harnesses pass in the browser run (48.5).

### 48.5 Runs

Backend (`node tests/run.mjs check`, `backend`): 24 of 24 checks, 68 of 68 harnesses, including the new `studio-s25-worker` (9),
`deploy-verify-test` (7) and `guest-link-test` (10).

Browser (`node tests/run.mjs browser`, Chromium only - Firefox and WebKit are not installed here): 47 of 52 on the first run.
Three failures were the harnesses reading S25's own interface changes - `studio-browser` counted every link on a photograph
suggestion (the new Dismiss link doubled it), `studio-s17-browser` looked for a button wording S25 had changed (restored for that
case), `studio-s19-browser` I took the word "verdict" in the new note for a review being present - and after the fixes they pass
26 of 26, 8 of 8 and 16 of 16. The other two, `studio-s20-browser` W1 and `studio-s23g-browser` G-B6, measure the fitted 4:5
Design artboard at 1440 x 900 as 548 px against a 560 px floor; both fail identically on the baseline `908a03d` in this
environment (run from a worktree of that commit), so they are not S25's; S24 recorded 565 px where it ran, and the cause here
(fonts the sandbox does not load are a candidate) is not established. (S26, s.49: fonts were ruled out; the cause was the text
under the canvas, and both now pass.) The new `studio-s25-browser` passed 6 of 6 in the suite and
fails 6 of 6 on the old code; `studio-s22-browser` passed A, B and C. Nothing here is claimed bug-free: the harnesses prove the
cases they name.

## 49. S26 - what S25 left open, closed (build `2026-11-04.studio-p42`, page `?v=r24`)

S25 ended with three things unverified and four remaining issues. Each remaining issue was reproduced by a test that fails on the
S25 code (`20164e9`) before it was fixed; each "not verified" line is answered with what this environment can actually reach, and
what it cannot is said plainly.

### 49.1 Findings ledger

| # | Reproduction | Root cause | Fix | Evidence |
|---|---|---|---|---|
| G1 classic direction change | a project made without the wizard: choose A, write copy, choose B | S25's ask was gated on `stWfOn` (guided projects only); a classic project switched silently and the browser asked only about cost | `/studio/direction/choose` asks on every project (409 `affects_downstream`, `impact.classic`); `update` lists the pieces under Production > Needs attention (`direction_changed`, a paid rewrite from the chosen direction that stamps it on the new versions, and a free Keep as written, `POST /studio/direction/keep`); `keep` records `brief.keptDirection`, which a new analysis does not reset; the classic view asks no browser confirm when the worker will ask | `studio-s26-worker` 1-3, `studio-s26-browser` B3 (fail on `20164e9`) |
| G2 dismissals in one browser | dismiss a suggestion, open the project in another browser | S25 kept them in localStorage | D1 `studio_dismissals` per asset, version and suggestion with who and when; `POST /studio/suggest/dismiss`; `dismissed` on the suggestion answers; pre-S26 local dismissals sent up once | `studio-s26-worker` 4, `studio-s26-browser` B1-B2, `studio-s25-browser` R2 (now one write, the dismissal) |
| G3 public build | `GET /` answered `build` and the git `rev` to anyone | S25 put them there so the deploy could be proven without a key | `/` answers `deploy`, an opaque random token stamped per upload; build and revision only on the key-gated status routes; the verifier checks the token and, with `AXIOM_KEY`, the gated build and revision | `deploy-verify-test` (7), `workerd-deploy-test` (3) |
| G4 artboard 548 px | `studio-s20-browser` W1 / `studio-s23g-browser` G-B6 at 1440 x 900 | the composition's facts sat beside the page strip and wrapped to four lines (69 px), the measurement line to two, and the readiness line repeated the layers it names; the footer took 217 px. Fonts were suspected and ruled out: with DM Sans and Manrope loaded (now served from `docs/vendor/fonts`) it still measured 548 | the facts take the full width under the page strip (two lines), the measurement line sits beside the strip, the readiness line names the layers once (`namesAll`); nothing is cut off (S24 U4 holds) | W1 and G-B6 pass here; the artboard measures 592 px (was 548) |

### 49.2 What could and could not be verified here

- **Real Claude and Gemini**: not run. This session has no provider key and no Axiom key, its network policy refuses
  `newsaus.heshan-998.workers.dev`, and no computer of the owner's is attached. The live check stays owner-run, capped and safe
  since S25: after deploying, `python3 tools/studio-smoke.py --key $AXIOM_KEY --approve-calls 12 --approve-renders 1 --size 1K`
  (synthetic client only; it approves nothing; it keeps its projects unless `--archive`).
- **Cloudflare**: the deploy proof now runs against **workerd**, Cloudflare's own Workers runtime, not only a stand-in server:
  `tests/workerd-deploy-test.mjs` stamps the module as `deploy-worker.sh` does, serves it through Miniflare with local D1, KV and
  R2, runs `deploy-verify.mjs verify` against it over HTTP (with a key, so the gated build and revision are read), and drives the
  S26 routes on workerd's D1. The upload to Cloudflare itself (the Workers API, `keep_bindings`) is proven only by the owner's next
  `tools/deploy-worker.sh`, which stops with the reason unless the live worker answers the new token.
- **Firefox and WebKit**: Playwright's browser downloads are refused by this sandbox's network policy. CI installs Chromium,
  Firefox and WebKit on every push and runs the browser suite: `studio-xbrowser-browser` (the core journey) and, new here,
  `studio-s26-xbrowser-browser` (the classic direction dialog, a dismissal kept by the worker, the 4:5 artboard at 1440 x 900)
  run in all three; an engine that is not installed is skipped, never counted as a pass. CI run 133 (`20164e9`, the S25 head)
  downloaded Firefox 142 and WebKit 26 and passed 52 of 52 browser harnesses.

### 49.3 Runs

- Here (Chromium only): `node tests/run.mjs check` 24 of 24; `backend` 70 of 70, including `studio-s26-worker` (4),
  `deploy-verify-test` (7) and `workerd-deploy-test` (3, workerd through miniflare); `browser` 53 of 53, including
  `studio-s20-browser` W1 and `studio-s23g-browser` G-B6 (which failed at 548 px before) and `studio-s26-browser` (4); and
  `studio-s26-xbrowser-browser` in Chromium (artboard 615 px for its composition; Firefox and WebKit skipped, not installed).
- The new worker and browser cases fail on `20164e9` (S25) and pass now: `studio-s26-worker` 0 of 3 before (the dismissal case
  was added after), `studio-s26-browser` 0 of 4 before.
- CI, `a34d185`: checks and backend 70 of 70, with `workerd-deploy-test` 3 of 3 on the GitHub runner. The browser job (Chromium,
  Firefox and WebKit) is recorded in the session report.
- Nothing here ran against a live model, image provider or Cloudflare account; nothing is claimed bug-free.

## 50. S27 - a production audit of the Studio (page `?v=r25`; the worker unchanged at `2026-11-04.studio-p42`)

An audit of the Creative Studio as it stood at `94210a3` (branch `claude/peaceful-gates-g1t4ss`, working tree clean; `origin/main`
at `908a03d`, seven commits behind it), done in this cloud session's checkout - the owner's Mac checkout was not reachable from
here. Providers MOCKED throughout; nothing was committed, pushed, merged or deployed.

### 50.1 Baseline (before any change)

- Tests at `94210a3`: `node tests/run.mjs check` 24 of 24; `backend` 70 of 70; `browser` 53 of 53 in Chromium; the S26 cross-engine
  harness 1 of 1 in Chromium. Firefox and WebKit cannot be installed in this sandbox (its network policy refuses Playwright's
  browser downloads): unavailable here, never counted. CI run 136 (`94210a3`, this baseline) passed checks, backend 70 of 70 and
  browser 54 of 54, with `studio-xbrowser-browser` and `studio-s26-xbrowser-browser` 3 of 3 each - Chromium, Firefox and WebKit.
- Screenshots: `tests/studio-s24-shots.mjs` into `tests/shots/s27/before-*.png` (16 states x 5 sizes: 1440 x 900, 1920 x 1080,
  1024 x 768, 834 x 1194, 390 x 844), ignored by git.
- Sweep (`tests/studio-s27-sweep.mjs before`, an evidence tool, not a harness): the library, Brief, Explore, Copy, Design, Review
  and Brand at 390, 834, 1024, 1366, 1440 and 1920 px, with a full key and a read-only key. No sideways page scroll anywhere. axe
  serious or critical: Explore `aria-required-children` (critical, the directions grid) and `role-img-alt` x3 (serious, the
  direction sketches); Copy `aria-progressbar-name` (serious, the activity panel). The existing axe harness (S23 J-B6) never
  visited Explore or Copy.
- Performance (the perf harnesses' last run on this code, `tests/shots/s27/perf-before/`): cold open median 420 ms; 50-layer drag
  frame p95 16.8 ms, no long task; pointer-to-frame p95 17.1 to 18.4 ms.

### 50.2 Findings ledger

| # | Sev | Surface | Reproduction | Root cause | Fix | Regression test | Limit |
|---|---|---|---|---|---|---|---|
| F27-1 | P2 | every job's progress (activity panel, processing card) | a job at 3 of 4; a poll answer that left the worker earlier (1 of 4) arrives after it | the 2.5 s poller laid every answer over the job (`Object.assign`) and a whole-project reload replaced `p.jobs` wholesale (`docs/studio.js`, the poll effect and `reload`), so a delayed or reordered answer moved counts, phases and even a finished state backwards - the intermittent "count" the ledger recorded in S22/S25 | `STProgress.fresher` / `mergeJobs` (`docs/studio-progress.js`): an older attempt never wins, then the later `updated` / activity stamp, a finished state on a tie; the poller and `reload` keep the newer snapshot of each job | `studio-progress-test` (+8: all 24 arrival orders of four snapshots never go backwards and end finished; a partial row never wipes progress), `studio-s27-browser` P1 (the page keeps 75% against an older poll) | ordering trusts the worker's own stamps, which every progress write and state change sets |
| F27-2 | P2 | every error notice | `explain({code:'workflow_locked',status:409})`; a 403 `cross_project`; a 404 `unknown_asset` with no detail | `explain()` matched `/locked/` (a step gate told people to "unlock the field"), called every 403 a read-only key, and showed a bare code as the explanation | the gate says which step is not open and what it needs; `cross_project` and `human_only` say what they are; `TITLES` names nineteen refusals the worker explains in its detail; `humanCode` puts a bare code into words | `studio-explain-test` (11; every Studio error code in the worker run through `explain()`: no bare code shown, no refusal misnamed; 7 fail on `94210a3`) | the code list is read from the worker's source by pattern; a code built at run time is not seen |
| F27-3 | P2 (a11y) | the Studio's dialogs: direction change, earlier choice, conflict, reason, ClickUp, client panel, item history | open the direction-change dialog with the keyboard; press Tab, then Escape | they said `aria-modal` but left the focus behind them; Tab walked the page underneath; Escape did nothing; the focus was not returned | `useDialogFocus` (focus in, Tab kept inside, Escape as Cancel, focus returned) on every dialog, `FocusDialog` for the inline one | `studio-s27-browser` P2 | the shortcuts sheet keeps its own handling (it already took the focus) |
| F27-4 | P2 | 24 questions in `docs/studio.js`, 1 in `studio-guided.js`, 3 in `studio-brandmem.js` | generate imagery, run a recipe, regenerate, produce variants, set a direction aside, approve a text, retire an observation | the browser's own `confirm()` / `prompt()`: unstyled, no cost said as such, a reason prompt that refused a short answer only after it was typed (a toast), the focus outside the Studio, while the Studio already had its own dialog pattern (`ReasonDialog`, `ImpactDialog`) | `askStudio` / `AskDialog` / `AskHost` (`STKit.ask`): the question, the cost as a chip, a reason held to its minimum in view, Escape as Cancel, one at a time; every call site moved to it. `tests/studio-fixture.mjs` hands each Studio question to a harness's `page.on('dialog')` listeners as a dialog-shaped object and answers by pressing the dialog's own buttons, so the existing harnesses keep their meaning | `studio-s27-browser` P3 (a recipe that renders asks in the Studio with "about N images and M calls"; Escape queues nothing), P4 (the reason's minimum in view), and the whole browser suite through the bridge | the `beforeunload` warning is the browser's by necessity. Three harnesses needed a change, each kept to its meaning: `studio-browser` and `studio-review-browser` open their own pages and now install the bridge (`studioAskBridge(page)`); `studio-guided-browser` and `studio-modes-browser` wait for the job the answer queues (the answer comes a moment after the click, where `confirm()` blocked it), and the guided one reads the cost from the chip (the bridge's message is title, text and cost) |
| F27-5 | P2 (a11y) | Explore, Copy | axe on Explore and Copy | the directions grid said `role="list"` over `<article>` cards; a direction sketch was `role="img"` with an empty name; the activity panel's progress bars had no name | the cards are `role="listitem"` (the saved-for-later grid is a list too); a composition's name falls back to its title and "preview"; both progress bars are labelled | `studio-s27-browser` P5 | axe proves only what it checks |

Hypotheses checked and **not** reproduced: clicking an open inspector tab folds the panel (it only switches tabs; the S26 test had
been clicking a different button); a sideways page scroll at some width (none, 390 to 1920, either role); a page error in any
swept view (none).

Checked and left as they were, each held by its own harness: HOOF carries its wordmark and never the MCA logo, MCA its mark
(`studio-s21-*`, `studio-s25-worker`); a measurement or a model verdict never approves (`studio-s24-*`, `studio-smoke-test`, the
worker's `human_only` gate); advice made for another version is not applied to newer artwork (`studio-s20-browser` A3); a failed
render keeps the last usable version (`studio-s19-*`, `studio-s24-worker`); offline is said only when the worker cannot be reached
(`studio-s23j-browser` J-B2b); every acting route refuses a read key (`auth-policy-worker`); edits survive saves, conflicts,
switches and reloads (`studio-s19/s20-browser`, `studio-merge-test`).

Deferred, with the reason: the repeated `.st-canvas-sub .st-comp-info` overrides across `studio-shell.css` (four blocks) and
`studio-polish.css` (P3, no visible defect; S26 changed this area and a consolidation should land with a pixel comparison of its
own); an exhaustive guided-versus-classic parity audit beyond the direction change (S26) and the dialogs here.

### 50.3 Runs

| | Baseline `94210a3` | After `410aff0` |
|---|---|---|
| `node tests/run.mjs check` | 24 of 24 | 24 of 24 |
| `backend` | 70 of 70 | 71 of 71 (`studio-explain-test` added) |
| `browser` (Chromium) | 53 of 53 | 55 of 55 (`studio-s26-xbrowser-browser` since `af1cdfa`, `studio-s27-browser` added) |
| Firefox and WebKit | CI run 136: both cross-engine harnesses 3 of 3 | CI run 137 on `410aff0`: in progress when this was written |
| Sweep: sideways scroll, 390 to 1920 px, both roles | none | none |
| Sweep: axe serious or critical | Explore (2 rules), Copy (1 rule), at every width | none in any view, width or role |
| Cold open, median | 420 ms | 422 ms |
| Phase switch, p95 | 91 ms | 106 ms (target 150 ms) |
| 50-layer drag, frame p95 / long tasks | 16.8 ms / 0 | 16.7 ms / 0 |
| Pointer to frame, p95 | 17.1 / 18.4 ms | 15.8 / 17.4 ms |
| Heap over 200 actions | +0.3 MB | -0.5 MB |

The first full browser run with the S27 page was 52 of 55: `studio-browser`, `studio-guided-browser` and `studio-modes-browser`
needed the adaptations in 50.2 (F27-4), after which they passed alone (26 of 26, 6 of 6, 4 of 4) and the whole suite passed on
the committed code. Screenshots: 80 matched before / after pairs (16 states, five sizes); 78 differ by under 0.5% of their pixels;
the Copy pair at 1920 differs only by the "Just finished" activity card, which shows for two minutes after a job and was inside
that window for the before capture. The loading and failed states exist only in the after set: the before run reached its time
limit before them. Nothing here ran against a live model, image provider, the live worker or Cloudflare; nothing is claimed
bug-free.

## 51. S28 - ready for testers (build `2026-11-05.studio-p43`, page `?v=r26`)

An audit for one question: can the Studio be handed to a group of testers without their activity damaging live client memory or
spend, with results that can be trusted? It found four blockers, six high and six medium findings; each was reproduced by a test
that fails on `d2a51b1` and passes now (51.2). `TESTING.md` at the repository root is the testers' page.

### 51.1 Baseline (`d2a51b1`)

CI run 138 on `d2a51b1`: the checks, every backend harness and 55 of 55 browser harnesses passed (providers mocked), the
cross-engine harnesses 3 of 3 in Chromium, Firefox and WebKit.

### 51.2 Findings ledger

| Id | Severity | Where | What was wrong | Fix | Test (failing on `d2a51b1`) |
|---|---|---|---|---|---|
| B1 | blocker | `/studio/approve`, `engineOutcome` | Every approval and every "ready for design" tick filed a WIN or LOSS document in the client's own Mind; twice filed two; a withdrawal took nothing back; testers would also teach live rules (`/studio/remember`) and change the live kit (`/brand/teach`); the kit had revisions but no restore. | A final verdict is filed once per asset, version and part (a design decision, the copy decision of a copy-only piece, any rejection; `engine_outcomes.doc`, `withdrawn`); the ready tick is a hand-off and files nothing; a withdrawal retracts the document (`mindRetract`: vectors deleted, row `retracted`); test projects file nothing anywhere; a guest key cannot change a live client's brand memory (`guest_live_memory`); `POST /brand/kit/restore {ns, revision, reason}`. | `studio-ready-worker` B1 x5 |
| B2 | blocker | `studio_drafts`, the gate | Drafts were keyed by the display name: everyone on the single access key was `admin`, every anonymous visitor `public`, two roster entries named Sam the same person. | `auth.pid`, a hash of the key (`k...`, guests `gk...`), keys drafts and the daily allowance; anonymous public mode cannot write in the Studio, the brand workspace or the engine (`public_write_refused`; `STUDIO_PUBLIC_WRITE=1` allows it). | B2 x2 |
| B3 | blocker | `/studio/render/save`, validation, export, review | The validated PNG lived at `<v>-export.png`, which `render/save` overwrote at any time with any bytes (type declared, not sniffed); the review link and the export served that key. | The measured PNG must be a PNG at the stage's size (`not_png`, `image_size`) and is stored under its hash (`<v>-export-<sha16>.png`, `studio_validations.export_hash/_w/_h`); `render/save` never replaces it - other bytes for an approved or shared version are `export_locked` with the validated file named (the app's package then carries that file), a measurement filed without an image takes the first one once, every save is an `export_image` event; the export manifest names `exportHash`; readiness says the pixel figures were measured in the browser. | B3 x2 |
| B4 | blocker | `stDispatchOpen` | One person could spend the agency's whole daily budget. | `studio_person_usage(day, pid, kind)`, reserved in the same gate before every request and given back when not sent; `STUDIO_PERSON_DAILY_CALLS`/`_IMAGES` (120/40), guests `STUDIO_GUEST_DAILY_*` (40/12), 0 lifts; `person_budget_exhausted`; `GET /studio/budget` answers `you`. Jobs carry `pid` (children inherit it). | B4 |
| H1 | high | stage lines, wizard, paid questions | "1 model call" everywhere, while a stage may re-plan (2) and retry (3 attempts) and a render send 4 image requests. | The stage lines and the wizard state the worst case from `/studio/status` `budget.policy` (`costCeil`, `costNote`); the Studio's paid question says retries are counted; the job card already says what was sent. | `studio-ready-browser` H1 |
| H2 | high | Copy step | "Ready for design is not approval" beside a checkbox that records the agency's copy approval and a Review column saying "ready / approved". | One meaning: the agency's approval of the words, handed to Design, filing nothing in the client's memory. | H2 |
| H3 | high | `docs/review.html` | The worker address came from the link's `w=` unchecked: the agency's page could show anyone's content. | Only the configured worker (or a local one); another server is refused with nothing asked of it. | H3 |
| H4 | high | `stShareCreate`, `stReviewPost` | Links could never expire; a client approval was recorded under any typed name as the client's. | 14 days unless asked, at most `STUDIO_SHARE_MAX_DAYS` (30); the thread, `stClientDecision` and the manifest say "through the review link ... name as given, not verified" (`via`, `nameVerified: false`). | `studio-ready2-worker` H4 x2 |
| H5 | high | Review | A piece was measurable only by opening it in Design. | "Measure them here (free)": the same renderer and filing, with progress; never an approval. | H5 |
| H6 | high | `tools/guest-link.py` | Guest links were full access by default. | Read-only unless `--full`; `renew --read` lowers. Per-key client scope: decision D1. | `guest-link-test` (3 failing before) |
| M1 | medium | header chip | "Models ready" meant only that keys exist. | Configured, budget left today and the last answer of each provider (`/studio/status` `lastProvider`). | ready2 M1, browser M1 |
| M2 | medium | `/studio/reference` | The declared type was trusted; the prepared copy could be another picture. | Type from the bytes (`stImgSniff`: PNG, JPEG and WebP with their sizes); a prepared copy of another shape is `prep_mismatch`. | ready2 M2 |
| M3 | medium | `/studio/source/url` | Only the first address was checked; redirects and a decoded Google News link were followed unchecked. | `fullText(..., {publicOnly})` fetches through `srcFetchPublic` (every hop checked by `axFetchPublic`) and checks the decoded link. | ready2 M3 |
| M4 | medium | `engineOutcome` | Exemplars were dated by the UTC day. | `auDayKey()` (Sydney). | ready2 M4 |
| M5 | medium | `stMetrics` | Test work would count as outcomes; calls read as cost. | Test projects left out unless `tests=1`; `costUnit` says requests, not money. | ready2 M5 |
| M6 | medium | library | Test work sat in live libraries with no way to clear it. | `studio_projects.test` (asked for, a test namespace in `ST_TEST_NS`/`STUDIO_TEST_NS`, or made by a guest), a badge, a filter, `POST /studio/project/archive-tests {ns}` (archived, never deleted). | ready2 M6, browser M6 |
| C1-C5 | testing kit | - | - | `tools/studio-test-kit.py seed|reset` (the synthetic client, dry run by default; `studio-test-kit-test.py`, 4); Report a problem in Help (`POST/GET /studio/feedback`: release, project, piece, view, the last codes and request ids, browser; never a key); `TESTING.md`; `npm run test:release`; the capped smoke command for the agency. | browser C2 |

Changed meaning, said plainly: a copy approval of a visual piece no longer files a WIN by itself (the design decision does);
`studio-p3-worker` was adjusted to that rule. Older harnesses that sent fake PNGs whose headers claimed impossible sizes now state no
size or the stage's (`p8`, `p9`, `p11`, `s11`); `auth-policy-worker` asserts the public-write refusal and the flag that lifts it;
`p2`, `p9` and `studio-compose-test` expect the content-addressed export key.

### 51.3 Decisions taken by default (each reversible; say if any should go the other way)

- D1 testers are kept apart by the `test` flag (and the synthetic client), not by a separate deployment; per-key client scope is not
  built. Proposal: an optional `ns: ["mca"]` on a roster or guest entry, checked in one place for every route that takes a namespace,
  project, asset, share or file key; entries without it stay agency-wide.
- D2 "ready for design" is the agency's approval of the words and files no learning; the design decision files the WIN.
- D3 anonymous public mode does not write in the Studio (`STUDIO_PUBLIC_WRITE=1` allows it).
- D4 review links last 14 days by default, 30 at most; no confirmation step for client approvals (wording only).
- D5 test projects are archived, never deleted.
- D6 per-person caps 120 calls and 40 images a day, guests 40 and 12.
- D7 a WIN stays when the approved words are later edited (it records what was approved then); a withdrawal or a reversed verdict
  retracts it.

### 51.4 Not verified here

Nothing ran against a live model, image provider, the live worker or Cloudflare. Vectorize `deleteByIds` is exercised against the
fixture's in-memory index only. Drafts saved before S28 under display names are orphaned (not shown to anyone); the browser's own
working copy still restores an unsaved edit. The per-person cap counts requests, not money.

### 51.5 Runs

`node tests/run.mjs all` on `2a501ac` (providers mocked): 152 of 154 - the 24 checks, every backend harness, and every browser
harness but two that still expected the old export rules: `studio-browser` (two checks looked for a key ending `-export.png`) and
`studio-review-browser` (its tile was a 4 x 4 PNG standing in for a 1080 x 1080 composition, now refused by the size check). Both
were adjusted in the two commits that follow and pass alone, 26 of 26 and 5 of 5. The new harnesses: `studio-ready-worker` 10,
`studio-ready2-worker` 8, `studio-ready-browser` 8, `studio-test-kit-test` 4, `guest-link-test` 11.

## 52. The p43 audit, closed (build `2026-11-06.studio-p44`, page `?v=r27`)

An external audit of `c40397d` (3 November 2026) judged the Studio not ready for broad testing on three findings. Each was
reproduced by a case in `tests/studio-p44-worker.mjs` that fails on `c40397d` (11 of 11 failed) and passes now. Two independent
reviewers ran over the work: a security review of every route a full guest key can call, which found more than the audit named
(52.1, G4 to G8), and a code review of the fixes, which found two follow-ups (52.1, R1 and R2).

### 52.1 Findings ledger

| Id | Severity | What was wrong | Fix | Test |
|---|---|---|---|---|
| G1 | high (audit) | `/studio/remember`, `/studio/approve` and `/studio/import` were open to a full guest key on live work: a guest could teach a live client rule, file a WIN or LOSS and a brand proposal, or import a live client's earlier work as a live project (and take the agency's one import slot). | `axGuestGuard` before any route: a guest writes test work only (`guest_live_project`); a guest import of a live client's work is refused. | A1 live project, A1 import |
| G2 | high (audit) | A measured export was accepted by its signature and IHDR alone; 0 x 0 passed the size check. | `stPngCheck`: every chunk whole with its CRC, IHDR first and legal, palette where needed, IDAT consecutive, IEND last with nothing after it, the stage size checked before inflating, the image data inflated (`DecompressionStream`) to exactly its stated size with a legal filter on every row. `stValidationSubmit` requires the stage size; `/studio/render/save` applies the same to a PNG. | A2 (ten malformed kinds, a wrong size, RGB and RGBA) |
| G3 | medium (audit) | `engineRetract` marked an outcome withdrawn even when the vector deletion failed; the document stayed retrievable while the answer said retracted. | The document is marked `retracting` first and `mindDropRetracted` leaves it out of `mindRetrieve` and `/mind/query` from then on; the outcome records `retract` done or pending with the error; `/studio/approve` answers `retraction_pending`; `mindRetractPending` finishes it each tick; identical text refiled makes a new document. | A3 |
| G4 | high (security review) | The S28 guard read `body.ns` first; the `/brand` handlers read the address first. `POST /brand/kit?ns=mca` with `{ns:'synthdemo'}` wrote the MCA kit. | The guard reads each route's namespace as its handler does. | A1 address |
| G5 | high (security review) | `/engine/fix/update` and `/delete` act by id with no namespace; a guest naming `synthdemo` changed any client's rule. `scope:'all'` from `synthdemo` reached every client. | The rule's own row decides; every-client rules are refused to a guest. | A1 rules |
| G6 | high (security review) | Unguarded live-memory writers: `/engine/outcome`, `/engine/artwork` and `/describe`, `/mind/ingest`, `/content/*`, `/studio/campaign/create`; and every other AXIOM write, acting reads included. | Memory routes need a test namespace; everything else is `guest_scope` (`/mind/query` stays open). | A1 memory, A1 elsewhere |
| G7 | high (security review) | A test project filed a WIN through `/studio/text/verdict`, and a reference observation there could supersede or switch off a live rule. | Neither touches client memory from a test project. | A1 test project files nothing (with a live-project control) |
| G8 | medium (security review) | The brand workspace, inventory, identity audit, teach evidence, recorded decisions and brief suggestions read every project of a client, test projects included. | `stLiveSql` leaves test projects out for a live client; `brTeachObservation` refuses a test project's reference (`test_reference`). | A1 client-wide reads |
| R1 | medium (code review) | Withdrawals the S28 build left half-done (withdrawn, deletion failed, no retract state) were never finished. | `mindRetractPending` picks them up. | A3 half-done |
| R2 | low (code review) | With `STUDIO_GUEST_TEST=0` alone a guest's projects were live, and the new guard then refused every write to them. | A guest's project is live only with both `STUDIO_GUEST_TEST=0` and `STUDIO_GUEST_LIVE=1`. | A1 the flag |

A guest reads a live project as before; `/studio/get` marks it `readOnly` with `readOnlyWhy: 'guest_live'`, and the island's chip
says "live client work, read-only for a guest link" (the job pump already leaves read-only projects alone, so a guest's browser never
steps an agency job). A backstop holds anything a route resolves later: in a guest's Studio write `stProject` answers nothing for a
live project and the request is answered `guest_live_project`. The guard resolves every Studio write route first, so no test reaches
the backstop; `/studio/direction/choose` now stops on a missing project rather than writing on. Opened only on purpose:
`STUDIO_GUEST_BRAND=1` (live memory), `STUDIO_GUEST_LIVE=1` (live projects), `AXIOM_GUEST_WRITE=any` (the rest of AXIOM).

Older harnesses that filed fake PNGs (a signature and filler) now file real ones from `tests/png.mjs` (`p2`, `p8`, `p9`, `p11`,
`s11`, `studio-ready-worker`).

### 52.2 Not changed, said plainly

- Per-key client scope (51.3 D1) is still not built: a guest link reads every client's projects. Treat guest links as internal-only
  until it is.
- The browser's pixel figures (contrast, ink readability) are still taken as reported; the worker now checks the PNG is whole and
  the composition's size, not what it shows.
- References and uploads keep the S28 byte sniffing; only the measured export is decoded.
- `npm audit` reports three high advisories, all in `miniflare` (a dev dependency used only by `workerd-deploy-test`; nothing of it
  ships). Its suggested fix is a downgrade, so it was left.

### 52.3 Runs

Providers mocked, in this sandbox:

- `tests/studio-p44-worker.mjs`: 0 of 11 on `c40397d`; 11 of 11 with the fixes; 13 of 13 with the review's two follow-ups (both
  failed first).
- `node tests/run.mjs check`: 24 of 24. Backend: 75 of 75, before and after the review fixes.
- Browser: 56 of 56 on the first fix commit. `studio-s17-browser` (8), `studio-s25-browser` (6) and `studio-s26-browser` (4), which
  choose directions, again after the `/studio/direction/choose` change. The cross-engine harnesses ran Chromium only here (Firefox
  and WebKit are not installed in this sandbox); CI runs all three.
- The code review ran `stPngCheck` on real Chromium `canvas.toBlob` output (1080 x 1920, 1080 x 1350 and 1080 x 1080, RGBA and
  opaque, 77 to 517 IDAT chunks): every one passes, in 20 to 120 ms under Node. It also checked `DecompressionStream('deflate')` in
  workerd (miniflare, compatibility date 2025-01-01).

Not run: anything against the live worker, a live model or image provider, Cloudflare's real Vectorize, or Firefox and WebKit
canvas output. The p44 worker is not deployed; `tools/deploy-worker.sh` from the Mac when the branch is merged.

## 53. Concept C in production (page `?v=r28`, worker unchanged)

**The decision (3 November 2026).** Of the three isolated prototypes (`design/prototypes/creative-studio-concepts/`: A a
production desk, B a creative direction board, C guided production with an immersive canvas) the owner chose C, and asked that
the editing interface look like their reference editor (a Webflow-style layout: an icon rail with an Add button, an "Add item"
flyout of tile sections, a centred device switcher with px and %, a selection drawn with a name tag and handles, a Style panel
with a style chip, a Spacing box model, Size, Overflow, Typography and a colour picker with a contrast grade and saved colours),
and that the rest of the interface be improved the same way. Mid-build they added that the colour need not be green: the
reference's green was its example, so the accent stays the client's own (`--st-client-accent`, else the Studio's cyan).

### 53.1 What changed

- **Seven stages** in the header, as concept C has them: Brief (the material and Axiom's understanding), Message (Objectives and
  Strategy, as two steps in the stage head), Direction, Copy, Design, Review (the preflight and approvals) and Deliver (the
  package, formerly the Delivery tab of Review; a new `STAGES` entry `export` whose state comes from `flowCounts`, since the
  worker's workflow has no export step). Numbered steps with an underline for where you are; Alt+1..7. The worker's seven
  steps and their gates are unchanged; only the grouping a person moves through changed.
- **The palette** (`studio-skin.css` tokens): charcoal panels on a near-black ground, hairline dividers, larger radii, round icon
  buttons, a solid header. Only the interface reads the tokens; the renderer never does.
- **The Design workspace as the reference editor**, one seamless frame: the rail (`DesignDock`) with **Add** as its accent button
  at the top, the tools as icons, the Design views (Canvas, Board, Recipes, Jobs) at its foot; the **Add item** flyout
  (`ElementsPanel`) with folding sections over three-up tiles (Layouts - layout and style variations and other formats, free -
  Typography, Basic elements, Lines and arrows, Frames, Brand colours, Brand assets, Media, Icons); the top bar with the editor's
  tools, the **formats of the piece's family** as device-style buttons, the output width and one zoom control naming the measured
  zoom ("Fit - 54 %", from the artboard's own size); the selection as a 2 px accent outline with a name tag and white square
  handles; under the canvas compact page chips and the **version strip** (the newest six versions drawn small; a click compares
  with the current one and changes nothing; History keeps the rest).
- **The Style panel** (`docs/studio-style.js`): "Style" with the selected layer as a chip, folding sections - Spacing (the layer's
  distance to each edge in output pixels, typed to move it), Size (px; aspect kept for exact marks; the per-cent box beneath),
  Overflow (fit now, keep fitted), Typography (font, weight by name, size, line height, tracking, alignment, emphasis, colour),
  Effects, Image adjustments, Background (the photograph's framing). Every change is a patch through the editor's `setOne`:
  locks, the history, the drafts and saving are untouched.
- **The colour picker**: saturation and brightness, hue, HSB and hex, the eyedropper, the client's saved colours (the kit's
  palette) and recent ones, and the **contrast ratio with its WCAG grade against the ground the renderer measured behind the
  words** (`groundLum`, `groundRange` on the validation boxes), with the worst patch. A drag previews in the picker and commits
  once on release.
- **Every wait shows a percentage** (`STProgress.estimate`): counted where the work is countable; otherwise the time so far
  against the stage's own median from the worker's history (two runs or more), or a stated rough guess per stage before there is
  history. Always labelled ("~42% (estimate from the last 8 runs), about 20 s left"), drawn striped so it never reads as measured,
  held under 95% until the worker says done, and saying so when a job runs past its usual time. On the activity line over the
  canvas, the activity cards, the guided processing card and the operations line. This replaces S12's rule of no percentage from
  the clock; a counted share is still only ever counted, and a model call still shows the characters it has written.

### 53.2 Kept, and why

- The S24 toolbar rule (one row, 48 px or less, at 1024 to 1920 with a selection) and the S20 rule (a fitted 4:5 artboard at least
  560 px tall at 1440 x 900 with the inspector open): the views moved to the rail, the zoom buttons folded into the zoom control
  (Ctrl or Cmd with + and -, and the wheel, still step it), the page chips became compact, and the formats hide when the bar is
  narrow. Measured here: one row at 1024, 1440 and 1920; the 4:5 artboard 581 px.
- Every class name, label and test hook the suites rely on (`.st-le-type[aria-label=...]`, `.st-le-fitrow`, `.st-le-colour`,
  `.st-dock-btn` names, `.st-pagechip` text), so the editor's behaviour is proven by the same harnesses.
- The inspector's width (360 px): narrower clipped the History tab.

### 53.3 Not done, said plainly

- The reference's Overflow modes (visible, hidden, scroll, auto) have no counterpart in the renderer; the section offers what the
  Studio has (fit now, keep fitted) and says that words that do not fit are flagged, never clipped.
- The picker sets solid colours; opacity stays in Effects. The Spacing box model has no padding ring, since layers carry no
  padding of their own.
- The estimate rests on the stage's history; a stage that has run fewer than twice uses a stated rough guess per stage.

### 53.4 Runs

Providers mocked, in this sandbox, Chromium only (Firefox and WebKit are not installed here; CI runs all three):

- `node tests/run.mjs all`: 157 of 157 (checks, every backend harness, every browser harness), including the new
  `tests/studio-c-browser.mjs` (8: the seven stages, the rail and Add item, the formats and the measured zoom, Spacing and Size,
  the colour picker's measured contrast, the version strip, the estimate on a slow render) and the estimate cases in
  `tests/studio-progress-test.mjs` (49).
- Found and fixed on the way, each by a harness that failed first: S19 C2 (a page chip clicked while typing on the canvas missed,
  because the save line beside it grew and the row moved under the pointer; the row's items now sit at its bottom edge), S23g
  G-B6 (the crop bar made the toolbar two rows; the formats step aside while reframing), S23j J-B6 (axe: the stage number in a
  head lacked contrast on the new palette; it is now the accent with its own ink).
- Measured: the canvas toolbar is one row at 1024, 1440 and 1920 with a selection; the fitted 4:5 artboard at 1440 x 900 with the
  inspector open is 581 px.

Not run: the live worker or any live provider. Nothing is deployed; the page goes live when the branch is merged to main.

## 54. The release candidate for the team's test round (build `2026-11-07.studio-p45`, page `?v=r29`)

Part A of `prompts/studio-rc-team-test.md`, run in one session on 3 November 2026 with every provider mocked: the baseline
first, then fixes test-first, then the test pack. Nothing was deployed, merged or spent; no live client was touched.

### 54.0 The owner's decisions (3 November 2026)

| Id | Question | Decision |
| --- | --- | --- |
| D1 | Deploy p44 and this release candidate's worker before the round? | Yes, by the owner, before the round |
| D2 | Limit a key to named clients? | Not now: guest links stay with internal testers; clients see work only through review links |
| D3 | Re-measure contrast and ink from the stored PNG in the worker? | Build it in this release (54.4) |
| D4 | Public mode during the round? | Read-only, with an end date |
| D5 | Keep the daily brief out of client analysis and creative retrieval (K4)? | Leave as is: `brief_daily` stays in `cmm` |
| D6 | The Content Desk's "remember: auto" (K5)? | Keep auto |
| D7 | Public mode's end date | Two weeks after the deploy |

### 54.1 Baseline (before any edit)

- Branch `claude/peaceful-gates-g1t4ss` at `d2ea1ba` (062251f plus the prompt); `origin/main` at `062251f`; `AXIOM_BUILD`
  `2026-11-06.studio-p44`, `AXIOM_REV` `'dev'`, page `?v=r28`; worktree clean.
- `node tests/run.mjs all` in a clean worktree of `d2ea1ba`: 156 of 157 suites in 28 min 42 s. The one failure,
  `studio-s26-xbrowser-browser` (artboard 541 px), was environmental: a static server left by an interrupted run held port 8874
  and served the working tree's pages. With the port free the base passes (603 px), and `studio-s23g-browser` (same port) passes
  8 of 8. Firefox and WebKit are not installed in this sandbox (skipped, never passed; CI runs them).
- `tests/studio-s27-sweep.mjs baseline`: one serious axe `color-contrast` on Message for full keys at all six widths (U4); read
  keys clean; the sweep exits 0 whatever it finds (Q1).
- CI: `d2ea1ba` run 41647799851, `062251f` (main) run 41643947711, `e53d10b` run 41637441141, all green in three engines.

### 54.2 The system as it stands (the map the round tests against)

- **Page** (GitHub Pages, `docs/`): the Studio island `docs/studio.js` with `studio-guided.js` (wizard and guided steps),
  `studio-editor.js` and `studio-canvas.js` (the canvas), `studio-style.js` (Style panel, colour picker), `studio-render.js` (the
  one renderer: preview, measurement, export; its RULES block is byte-identical in the worker), `studio-progress.js` (jobs and
  estimates), `studio-merge.js` (three-way merge); frame CSS in `studio-shell.css` only. `docs/review.html` is the client's page.
- **Worker** (`axiomworkerv4.js`, deployed as `newsaus` from the owner's Mac): every request passes `axRoutePolicy` (public `/`,
  `/archive/stats`; token `/review/*`, `/sifa/*`; GETs read unless they act - `AX_GET_FULL`, `?probe=1`, `?live=1`, `?ai=1`;
  every other method full), then `axAuth` (roster `AXIOM_KEYS`, `AXIOM_ACCESS_KEY`, guests `AXIOM_GUEST_KEYS` with `until`,
  public mode `AXIOM_PUBLIC`/`_UNTIL`), then `axGuestGuard` for a guest's writes.
- **Storage.** D1: `studio_projects` (with `test`), `_sources`, `_references`, `_directions`, `_assets`, `_versions`
  (immutable), `_approvals`, `_events`, `_jobs`, `_dispatch`, `_validations`, `_drafts`, `_shares`, `_review`, `_intel`,
  `_intel_log`, `_texts`, `_recipes`, `_suggestions`, `_dismissals`, `_allowances`, `_person_usage`, `_feedback`; `brand_items`,
  `brand_revisions`, `engine_fixes`, `engine_outcomes`, `engine_art`, `mind_docs`, `ai_usage`. R2: `studio/<project>/...`
  (versions, exports under their hash, references, sources, compiled calls, conversations), `brand/<ns>/logo|wordmark/...`,
  `art/<ns>/`. KV: `brand_<ns>` (the kit), budgets and counters, `mark_ink_<v>`, `studio_dur_<stage>`. Vectorize: `<ns>`,
  `<ns>_creative` (creative surfaces only), `cmm` (every client).
- **Providers.** Claude (`CREATIVE_MODEL` default `claude-opus-5-5`, `EXTRACT_MODEL` default `claude-sonnet-5-5`), streamed,
  adaptive thinking, every call reserved in `ai_usage` and gated by `stDispatchOpen`; Gemini images through `ST_IMAGE_CHAIN`
  (`gemini-3-pro-image`, `gemini-3.1-flash-image`, `gemini-2.5-flash-image`) under `stImagePolicy`. No web search is configured;
  briefs use client memory, the archive ("From Axiom") and pages a person supplies (`/studio/source/url`).
- **Boundaries.** Client (namespace; every child row through its project), campaign (facts, URL, marks, references, rules),
  test vs live (`test` projects and `ST_TEST_NS` file nothing in a client's memory), guest vs staff vs public (guests write test
  work only; public mode never writes), page build vs worker build (54.3 R1).

### 54.3 Findings ledger

Status: fixed (with the harness case that failed on the base first), known limit, decision (the owner's), not reproduced.

| Id | Sev | Finding | Fix | Test (fails on base, passes now) | Status |
| --- | --- | --- | --- | --- | --- |
| R3 | blocker | The synthetic client could not be chosen: the Studio listed the page's own clients only | `/studio/status` names `testNs` (`ST_TEST_NS` + `STUDIO_TEST_NS`, with the kit's name); the Studio lists them for every key under "Synthetic test clients" (a worker of S28-p44 implies `synthdemo`); the wizard marks them | `studio-rc-seed-worker` 1, `studio-rc-browser` R3/R4 | fixed |
| R4 | blocker | The seed made two brief-only projects, so every later journey cost model calls first | `tools/studio-test-kit.py seed` parks seven projects (brief to read with the off-topic paragraph and the pending 99 figure; no campaign chosen; three directions; copy written; Design with one tile laid out to pass and one to block; Review with nothing approved), a reference per campaign, uneven material (harbour four facts, nightboat one), a mandatory wordmark rule on nightboat, transparent drawn marks; `--tester NAME`; prints the build; stops unless every project comes back `test: true`; approves nothing; a re-seed restores the kit and adds nothing twice | `studio-rc-seed-worker` (8), `studio-test-kit-test.py` (4), `studio-rc-browser` R3/R4 | fixed |
| R1 | high | The page never compared the worker's build with the one it needs | `PAGE_NEEDS_BUILD` (45) in `docs/studio.js`; a banner names the worker's build and the page's release when it is older | `studio-rc-browser` R1 | fixed |
| R2 | high | `TESTING.md` described p44 as live and cited s.51 | Rewritten for this release candidate (54.6) | - | fixed |
| K6 | high | The demonstration, showcase, golden and smoke tools made live client projects | Every project a tool creates is `test: true` | `studio-demo-test` (K6 line), `studio-smoke-test` (K6 line) | fixed |
| S2 | high | With `AXIOM_PUBLIC=full` anonymous writes were refused only under `/studio`, `/brand`, `/engine` | Every anonymous write and acting GET is refused (`public_write_refused`); `STUDIO_PUBLIC_WRITE=1` still opens the Studio's own writes, nothing else; a posture readout on `/studio/status` (public mode and end, guard flags, roster and guest counts by role, ended links; never a key) | `studio-rc-security-worker` S2 (3) | fixed |
| S3 | high | The retraction filter failed open on a D1 error and checked only the first 90 documents | Every document is checked in slices of 90; a passage whose document cannot be cleared is left out and the failure logged | `studio-rc-security-worker` S3 (2) | fixed |
| S4 | medium | Provider image bytes were filed unchecked; a finished creative exported its bitmap as is | `stImageBytesCheck` (a whole PNG through `stPngCheck`, a JPEG with its end marker, a WebP its stated length) before filing - a broken image is `malformed` and retried within the image policy, the stored type comes from the bytes; a finished bitmap is checked whole before delivery | `studio-rc-security-worker` S4 (3) | fixed |
| S5 | medium | A measurement could be filed without its PNG and an image saved later bound to it, even after approval | `/studio/validation` requires the PNG (`png_required`); a measurement filed before this release gets no image after approval or sharing (`export_locked`) | `studio-rc-security-worker` S5 (2) | fixed |
| D3 | (decision) | The worker took contrast and ink from the browser's report | The worker reads the filed PNG itself (54.4) | `studio-rc-security-worker` D3 (2) | fixed |
| S6 | low | A render job could put any image model first | Only the chain's own models may go first; another name falls to the chain's head | `studio-rc-security-worker` S6 | fixed |
| K2 | high | "Produce N as variants" sent `acknowledge: true`, skipping the campaign gate | The brief's mandatory gaps are read first; with one, nothing is produced and the notice asks for the campaign | `studio-rc-browser` K2 | fixed |
| K3 | medium | An explicit Standalone still tripped the campaign gate with two campaigns; standalone work saw every campaign's facts at production and client-wide ones on a recheck | Standalone (or a confirmed "no campaign") is a recorded assumption, not a gap; the Studio's kit block with no campaign carries client-wide facts only, as the recheck does | `studio-rc-brief-worker` (2) | fixed |
| U1 | high | Below 1180 px the tool panel sat under the canvas bar; Escape did not close it; focus never entered | Up to 1340 px the panel overlays the canvas above the bar (z 35), takes the focus, closes on Escape and returns the focus to its dock button | `studio-rc-browser` U1-U3 | fixed |
| U2 | high | With a panel open from 1181 to 1366 px the canvas bar wrapped to two rows (75 px) | The overlay up to 1340 px (at 1366 the column stays beside the inspector and the compact bar fits one row; the overlay at 1366 covered Fix layout in `studio-s11-browser`); spacers take only what is left; the empty title slot claims no row; under 900 px of bar the output width folds and the main action reads "Review" | `studio-rc-browser` U1-U3 (one row, 40 px, at 1024-1920 with a selection and each panel) | fixed |
| U3 | high | At 1181-1280 px the readiness strip printed over the composition's facts | What sits under the canvas keeps its height; the foot scrolls | `studio-rc-browser` U1-U3 (no overprint at eight sizes) | fixed |
| K1 | high | The reading returned one campaign, and the knowledge it read carried no campaign or approval | The reading answers candidates (each with confidence, the paragraphs that point to it and why); ambiguous when the top two are within 0.2 or the top is under 0.6, and then nothing is detected and the question names the candidates and standalone; the reading proposes, a person chooses (the Brief and the guided understanding show the question with a Use button per candidate and Keep standalone); facts reach the model labelled with their campaign or client-wide and "approved by the team", Mind passages with the campaign of their pack and the approval their kind implies (`stKnowCampaign`, `stKnowApproval`). The judgement's quality is an owner-run live check | `studio-rc-brief-worker` K1 (3) | fixed (plumbing) |
| C1 | medium | Directions that would draw the same tile under different photographic labels were never replanned | Photographic media are one family for narrowness and composition likeness; a set whose compositions look alike (and no other trigger) goes back in the one replanning round, named as looking the same on the page; a look-alike still standing is marked (`lookalike`), never hidden. Found by the release gate after: the descriptor took an unstated word placement as "bottom", so a portrait with a low band and a hero image with words in the sky read as twins and one was replanned away (`studio-s17-browser`); the descriptor now records whether the placement was said (`zoneSaid`) and an unstated one is never counted as shared | `studio-rc-creative-worker` (3; the third case fails before the follow-up), `studio-s8-worker` unchanged (5), `studio-s17-browser` (8) | fixed |
| U4 | high | Serious axe contrast on Message (the "Set this objective aside" link) for full keys | The client accent is lightened until it reads at 4.5:1 on the raised surface as well as the panel (`studioTheme`) | `studio-a11y-browser` (full key, three widths) | fixed |
| Q1 | high | The axe sweep was not enforcing and had holes (no light appearance, no panels, dialogs, wizard or review page) | `tests/studio-a11y-browser.mjs` (in `run.mjs`, so CI): the library and the seven stages for both roles at 390, 1024 and 1440; light at 1440; Design with a selection, every dock panel, the Style panel and the colour picker; a Studio question, the wizard, Help with Report a problem; the review page on a phone and at 1440. Its first run found the light appearance failing in five places (the muted text 4.31:1, the "ok" green on its tint 4.38:1, the models chip 3.25:1): the light tokens were darkened (`--sk-quiet` #5c6776, `--sk-good` #166640) and the chip's opacity removed | `studio-a11y-browser` (10) | fixed |
| Q3 | low | `run.mjs` counted a harness that skipped engines as a plain pass | A harness that reports skipped parts is listed "ok*" with what was skipped, and the total names them as "with parts skipped, not passed" | the run output | fixed |
| U5 | medium | The appearance switch never showed the chosen option (`aria-checked` set, `aria-pressed` styled) | Styled on `aria-checked` too | `studio-a11y-browser` light case | fixed |
| U9 | low | "Reviewy" typo; `person_budget_exhausted` explained as the agency's budget | Fixed; a person's own daily cap is explained as theirs | `studio-explain-test` (11) | fixed in part (the image-call wording and "copy partner" remain) |
| U10 | medium | Every step of a job the open tab ran in the background (a queued render, an inspection) set the shared busy label, which disables the person's own actions (Art direction among them) for the length of the step - a few milliseconds mocked, the whole render live - and its end cleared a busy label the person's own action had set; a click landing then did nothing and said nothing. Found by the release gate (`studio-browser`, about two runs in five; read as load at first) | Background steps (`pump`) run with `runJob(id, label, {background: true})`, which neither sets nor clears busy; their progress stays on the activity line. The worker already allows Explore and Refine while a render runs (S8) | `studio-rc-browser` U10 (fails before); `studio-browser` 5 of 5 in a clean checkout where it failed 3 of 5 | fixed |
| P1 | medium | Opening a project grows with assets x versions | Measured here (in-process SQLite, so no network latency): 2x5 29 queries, 11 KB, 3 ms; 10x20 109, 173 KB, 13 ms; 20x40 209, 575 KB, 33 ms. On D1 each serial query is a round trip. Proposed, not built in this release: build the asset views concurrently, carry the current version per asset with history on demand, and make the page's `reload()` single-flight | the measurement script in the session | known limit (measured) |
| U6 | medium | Every movable layer shows a resize handle and a dotted box, selected or not | Not changed in this release | - | open (low risk, cosmetic) |
| U7 | medium | Stage heads take 208-306 px at 1366x768 | Not changed in this release | - | open |
| U8 | medium | At 1100 px and below a finished stage shows only a tick; the project subline clips without an ellipsis | Not changed in this release | - | open |
| Q2 | medium | No browser harness signs in with a guest key | Not added in this release (the guest gates are proven in the worker harnesses) | - | open |
| S7 | low | `innerHTML` sinks in `docs/index.html` | Not inventoried in this release; the Studio islands render through htm (escaped) | - | open |
| ENV | - | A harness started while a static server from an interrupted run held its port tested another tree's pages | `makeStudio` refuses a port in use, naming it | checked by hand against an occupied port | fixed |
| Q-PNG | - | Thirty harnesses stood in for images with a PNG signature and zeros, or a damaged 4x4 PNG | Whole PNGs (`tests/png.mjs`); `pngForVersion` paints a readable ground under each text box, as the stub report claims | the suites that use them | fixed |
| K4 | medium | The daily brief (all clients) is in `cmm`, retrieved for every client | Owner's decision D5: leave as is | - | decision |
| K5 | medium | The Content Desk's "remember: auto" saves a model-judged standing rule | Owner's decision D6: keep auto | - | decision |
| D2 | - | A guest key reads every client's projects, briefs and Mind documents | Owner's decision: internal testers only; clients use review links | - | decision |


### 54.4 What the worker judges itself (D3)

`stValidationSubmit` now requires the PNG, checks it whole at the stage size, decodes it (`stPngDecode`, 8-bit, non-interlaced;
anything else is `pixels_unmeasured`, blocking) and reads:

- **Words**: the text colour from the layout against the pixels in each text box that are not that colour (the ground), as a
  median and a tenth percentile; a box that is almost all the text's own colour is words the ground has swallowed
  (`stServerText`).
- **Marks** drawn from a transparent file: the file's own strokes laid over the image as the renderer contains them, each stroke
  pixel against the ground around it where the mark draws nothing; a stroke painted over by a later layer counts as lost
  (`stServerMark`).

The judge takes the worker's figure when it is clearly worse than the browser's (text contrast under 70% of the reported; ink
lost more than ten points above it) or when the browser gave none; otherwise the browser's finer measure stands. Both figures
are kept on the stored report (`boxes[].server`). Still taken from the browser, bounded: occlusion, the photograph's subjects,
the fonts that drew, and the readability of an opaque, rotated, faded or cropped mark (`server: {skipped: true}`). Geometry,
displayed characters, type size and line counts were already re-judged by the worker.

### 54.5 Runs (what was run, on what, with what result)

Every figure here was produced in this sandbox or by CI with providers mocked. No live worker was called, no model or image
provider was reached, nothing was deployed, merged or spent.

**Failing first.** Each new harness was run against `d2ea1ba` with the new test files copied in (a second clean worktree), then
against the fix:

| Harness | On the base (or before its fix) | Now |
| --- | --- | --- |
| `studio-rc-seed-worker` | 1 of 8 | 8 of 8 |
| `studio-rc-security-worker` | 0 of 13 | 13 of 13 |
| `studio-rc-brief-worker` | 0 of 2 (K3, base); 2 of 5 (K1, before its fix) | 5 of 5 |
| `studio-rc-creative-worker` | 0 of 2 (C1, base); 2 of 3 (the follow-up, before its fix) | 3 of 3 |
| `studio-rc-browser` | 0 of 4 (base); U10 0 of 1 before its fix | 5 of 5 |
| `studio-a11y-browser` | 3 of 10 | 10 of 10 |

**The release gate** (`node tests/run.mjs all`, the same as `npm run test:release`):

- On the release-candidate commit `039bf49`, in the working tree: 161 of 163 suites in 32 min 25 s. `studio-s17-browser` failed
  3 of 8 - a real regression of C1 (the follow-up in the C1 row: an unstated word placement was read as "bottom" and a
  photographic direction was replanned away); fixed test-first in `9a3f2b4`, after which the harness passes 8 of 8.
  `studio-editor-browser` failed 1 of 6 (a drag measured 7% for 10%) under the load of the full run; alone it passes 6 of 6, and
  in CI on the same commit 6 of 6 - recorded as a timing flake, not changed.
- In a clean checkout of `10aefb3` (a fresh worktree): 162 of 163 in 31 min 40 s. `studio-browser` failed 3 of 26 (Art
  direction's cards never came). Alone it failed again there, about two runs in five; the base passed three of three. Traced in
  the page: the "Explore variations" button turned disabled 179 ms after the probe began, the click landed on it at 182 ms and
  was dropped, and it re-enabled at 231 ms - a background render's step had set the shared busy label (U10). Fixed test-first;
  `studio-browser` then passed five of five in that checkout. The earlier full run in the previous session that showed the same
  three cases failing was this defect, not load.
- The run also showed the Q3 marker counting tests whose names contain "skip" ("skip ahead", "skip a level") as having skipped
  parts; `10aefb3` counts only a harness's own skip lines or its summary.
- **Final: a clean checkout of `eea6dd6` (a fresh worktree), 163 of 163 suites in 31 min 39 s.** The parts skipped are named,
  not passed: Firefox and WebKit in `studio-xbrowser-browser` and `studio-s26-xbrowser-browser` (not installed here; CI runs
  them). Against the baseline's 157 suites: six new harnesses (`studio-rc-seed-worker`, `-security-worker`, `-brief-worker`,
  `-creative-worker`, `studio-rc-browser`, `studio-a11y-browser`).
- `tests/studio-s27-sweep.mjs after` on the same checkout: 102 views (six widths, both roles), no serious or critical axe
  finding (the baseline had six: Message's contrast for a full key at each width), no sideways scroll, no page error.

**CI.** `039bf49` (run 41664222647): checks and every backend harness green; the browser job 58 of 59, the one failure
`studio-s17-browser` as above, with Firefox and WebKit installed and both cross-browser harnesses passing in all three engines.
`9a3f2b4` (run 41668606196): the browser job failed on `studio-browser` - the U10 defect, so CI saw it too. `7b8cc97` and
`10aefb3` (runs 41668733533, 41669907100) green, U10's race not hit. **`eea6dd6` (run 41682220398): green** - checks, every
backend harness and every browser harness in Chromium, Firefox and WebKit.

**Performance (P1).** Opening a project (`GET /studio/get`) measured in process on SQLite for assets x versions: 2 x 5 - 29
queries, 11 KB, 3 ms; 10 x 20 - 109 queries, 173 KB, 13 ms; 20 x 40 - 209 queries, 575 KB, 33 ms. The queries grow with the
assets (about ten each, whatever the number of versions; the payload grows with both); on D1 each is a round trip, so a 20-asset project is about 200 sequential round trips. Proposed, not
built: read the assets' versions in one query per project and page the thread. A tester opening a large project may wait;
`TESTING.md` lists it under known limits.

**Performance (D3).** `POST /studio/validation`, which now decodes and reads the measured PNG in the worker, timed in process
(Node, the V8 engine workerd also runs) three times per format: 1080 x 1080 87-137 ms wall and 129-204 ms CPU; 1080 x 1350
93-105 ms and 104-128 ms; 1080 x 1920 112-129 ms and 113-174 ms; 1920 x 1080 132-137 ms and 171-184 ms. That is inside a paid
Workers plan's default CPU limit (30 s) and far over the free plan's 10 ms; the worker's other work (minutes-long cron passes,
streamed model calls) already assumes a paid plan, but the first measurement filed after the deploy is the live proof. If it
answers `exceededCpu`, the reading can move to the browser's figure with the worker sampling a subset of the boxes.

**Proven only with mocks.** The image byte checks and the worker's reading of the measured PNG (D3) were proven on synthetic
PNGs built by `tests/png.mjs` and on the providers' answers as the stubs give them, not on a real Gemini render. The campaign
candidates (K1) were proven on scripted readings, not on a real Claude answer. Firefox and WebKit run in CI only. The guest
gates are proven in the worker harnesses; no browser harness signs in with a guest key (Q2, open).

### 54.6 The test pack and readiness

`TESTING.md` is the round's page: the owner's release steps in order, the gate, the roles, the seeded projects and where each
journey starts, the two synthetic briefs, six scripted journeys, the cost table, the known limits and how to report a problem.
Part B of `prompts/studio-rc-team-test.md` holds the round's sixteen cases for people.

Ready for the internal round once the owner has: deployed the worker (`tools/deploy-worker.sh`; `/studio/status` answers build
`2026-11-07.studio-p45` with every guard flag false), merged the branch so the page serves `?v=r29`, set public mode read-only
with its end date (D4, D7) or left it off, seeded the synthetic client (`tools/studio-test-kit.py seed --apply`), made each
tester's link, and run the capped smoke check on the synthetic client only. Not ready for clients to sign in: a key cannot be
limited to named clients (D2), so clients see work through review links only.

## 55. S29 - a fresh six-role audit of the release candidate, and its fixes (build `2026-11-08.studio-p46`, page `?v=r30`)

Asked for on 3 November 2026: "fresh full audit and then apply fixes. There are still UI errors there fix them too." Six role
agents (QA, full-stack, UI/UX, security, product, project management) audited `efa309e` (build p45, page r29) with every provider
mocked and reported 54 findings with evidence; each fix below was reproduced by a failing test first. On `efa309e` the new cases
fail (`tests/studio-s29-worker.mjs` 0 of 16, `tests/studio-s29-browser.mjs` 0 of 7, the S29 line of
`tests/studio-rc-creative-worker.mjs` and `tests/studio-rc-seed-worker.mjs` PM1); with the fixes they pass.

### 55.1 Findings ledger

| Id | Sev | Finding | Fix | Test | Status |
| --- | --- | --- | --- | --- | --- |
| SEC-1 | blocker | A version or asset could store an image `url` or a layer `src` outside the worker; the page fetched it with the person's key (a guest's test project could collect a staff key) | `stUserImageProblem`: an image key must be the project's own (or already on one of its versions), `image.conv` under the project, every URL and layer `src` one of the worker's own routes (`ST_OWN_URL_RX`), else `not_worker_url` / `image_not_owned`; the page fetches only through `AXUI.own()` (a single-slash path on the worker's origin) | `s29-worker` SEC-1; `s29-browser` FS1 + SEC-1 | fixed |
| SEC-2 | high | A review link could serve any R2 object named on a flattened asset | `stReviewable` serves only the project's own folder (or a legacy pack tile key); asset writes refuse other keys | `s29-worker` SEC-2 | fixed |
| SEC-3 | high | A PNG that inflates far past its header (a decompression bomb) was inflated whole | `stPngDecode` inflates into an exact buffer and cancels when the data exceeds or falls short of it | `s29-worker` SEC-3 (200 MB stated, under 40 MB used, under 3 s) | fixed |
| SEC-4 | medium | The worker's own contrast reading skipped rotated or slightly transparent words | Opacity gate 0.6, the rotated box read as its bounds, the tolerance widened with transparency | `s29-worker` SEC-4 | fixed |
| SEC-5 | high | `AXIOM_PUBLIC=read` published every client's Studio, brand, Mind and engine material | Keyless requests to `/studio/`, `/brand/`, `/mind/`, `/engine/`, `/content/`, `/release/`, `/perf/` answer `401 sign_in_required` (`AX_CONFIDENTIAL_RX`; `STUDIO_PUBLIC_READ=1` reopens them on purpose); the rest of AXIOM stays open | `s29-worker` SEC-5 | fixed |
| SEC-6 | low | `STUDIO_PUBLIC_WRITE=1` opened `/brand` and `/engine` too, unguarded | It opens `/studio/` only (its reads and writes), and anonymous writes pass the guest guard (no live project, no client memory) | `s29-worker` SEC-6 | fixed |
| SEC-7 | low | A guest could archive every test project of a client | `studio_projects.creator_pid`; a guest or public request archives only what it made | `s29-worker` SEC-7 | fixed in part; completed in S30 (SEC-05, s.56) |
| FS1 | high | Nothing set `window.AX_ROLE` in production: a read key saw the full Studio (the harness injected it) | The page asks the worker (`GET /auth/me`; `/studio/status` carries `role`, `guest`); the fixture no longer injects a role | `s29-browser` FS1 | fixed |
| FS2 | high | An approval was recorded on whatever version was current, not the one decided on | The page sends `version`; `/studio/approve` answers `409 version_moved` when it moved | `s29-worker` FS2 | fixed |
| FS3 | high | A dropped answer to a job request could start a second paid job | The page retries with the same idempotency key and reuses it for the same request within ten minutes | (worker idempotency, `studio-worker`) | fixed |
| FS4 | medium | A job stepped elsewhere finished, but its result appeared only on a manual reload | The poll re-reads the project when a job it watches ends | - | fixed |
| FS5 | medium | A refused measurement was hidden; upper-cased words were judged by a different length | The judge accepts the displayed (cased) length (`stApplyCase`); `report_mismatch` is a notice with Reload | - | fixed |
| FS6 | low | Deliver's "Missing" box always said no piece was ready | Reads the blocked reason of the step | - | fixed |
| FS7 | low | `public_write_refused` was explained as the model declining | Explained as open access | `studio-explain-test` | fixed |
| FS8 | low | A copy edit that timed out after committing wrote a duplicate version | Copy edits carry an operation id | - | fixed |
| QA-1 / PM3 | high | A failed or slow copy save dropped the typed words on screen; leaving did not warn; a second edit dropped the first | The draft is kept per project in the browser until the server holds those words; leaving warns on a failed save | - | fixed |
| QA-2 | medium | A read key tried to run queued jobs and showed an error | A read key steps nothing | `s29-browser` FS1 (no write from a read key) | fixed |
| QA-3 | medium | Fix layout could not bring words dragged off the stage back | `repair()` brings a movable text block back inside the safe area (narrowed if wider), words untouched | `s29-browser` QA-3 | fixed |
| QA-4 | medium | Analyse ran (paid) when part of the material could not be added | The Studio asks first; Cancel keeps the material to fix | - | fixed |
| QA-5 | low | One Retry of several failed renders said everything was in place | The notice names the pieces still without imagery and offers Generate imagery for them; the Board says their render failed | - | fixed in part; completed in S30 (QA3, s.56) |
| QA-6 | low | A typed edge distance could throw a layer far off the stage | Distances keep part of the layer on the stage | - | fixed |
| QA-7 | low | Message read "not started" with one step done; "Version saved" with no versions; Back restored the wrong piece | In progress; "Saved"; history entries carry the asset | - | fixed in part; completed in S30 (QA5, s.56) |
| PR1 | high | National voice-pack copy and guides filed without a platform were relabelled client-wide and reached HOOF prompts | The campaign from the pack tag is kept and scoped to the campaign | `s29-worker` PR1 | fixed in part; completed in S30 (RM-2, s.56) |
| PR2 | high | A guided project with no campaign decided reached paid directions | The strategy is confirmed with the campaign decision (`409 campaign_required` otherwise; `campaign: ''` records standalone); the directions gate refuses an undecided campaign; the Strategy step offers the kit's campaigns | `s29-worker` PR2 | fixed |
| PR3 | medium | Understanding contradicted the campaign question; "Keep standalone" left it up | The reading says "undecided" when ambiguous; a decision clears the question; the classic view has Keep it standalone | - | fixed |
| PR4 | medium | The reading never saw the project type or deliverable | Both are in CURRENT BRIEF | `s29-worker` PR10 + PR4 | fixed |
| PR5 | medium | Knowledge in the reading was unlabelled or mislabelled by campaign | Passages labelled from their document record; decisions and earlier choices carry their project's campaign | `s29-worker` PR5 | fixed |
| PR6 | medium | Finished mode with "No imagery" silently became editable | Refused before any spend (`finished_needs_imagery`); the Brief hides the option in finished mode | `s29-worker` PR6 | fixed in part; completed in S30 (QA8, s.56) |
| PR7 | medium | Brand items kept as a rule or preference never reached a model | `stContext` reads the active rule and preference items of the campaign and the client-wide ones | `s29-worker` PR7 | fixed |
| PR8 | low | Look-alikes were matched by title; a replan could file a direction twice; classic cards hid `lookalike` | Matched by position; a repeated replacement keeps the original, marked; classic cards show it | `rc-creative-worker` (S29 line) | fixed |
| PR9 | low | `/studio/remember` saved a campaign rule for any campaign | Only the project's own campaign | `s29-worker` PR9 | fixed |
| PR10 | low | Classic directions ignored the brief analysis | Read in | `s29-worker` PR10 + PR4 | fixed |
| PM1 | blocker | Following TESTING.md in order, the smoke check overwrote the seeded test kit | `ensure_synth` merges into the existing kit | `rc-seed-worker` PM1 | fixed |
| PM2 | high | The seeded Review tiles failed measurement | A type-only ground is painted (the exported PNG was transparent) | (the seeded tiles measure as passing) | fixed |
| PM4 | medium | The header chip showed the team budget, not the person's allowance | `/studio/status` carries `you`; the chip shows the smaller | - | fixed |
| PM5 | low | Measure again filed nothing when the worker agreed | Spent only once the composition is ready | - | fixed |
| PM6 | low | Each finished job reads the project twice | Not changed (measured as no storm) | - | open |
| PM7 | low | A worker 429 read as a provider limit; an internal error promised nothing was done | Worded by what happened | `studio-explain-test` | fixed |
| PM8 | low | TESTING.md said a reviewer can Measure; the guest-link docstring said full access | Corrected | - | fixed |
| PM9 | low | No way back while a project opened slowly | All projects is offered while it opens | - | fixed |
| UX1 | high | In the light appearance the colour picker, the Spacing box and the dock icons were close to invisible (1.2-2.3:1) | Theme tokens in place of hard-coded dark colours | `s29-browser` UX1 | fixed |
| UX2 | medium-high | The selection toolbar hid Lock, order, Delete and More behind an invisible scroll | It wraps, and is kept inside the stage | `s29-browser` UX2 | fixed |
| UX3 | medium | The header subline was cut mid-word; the read-only and mode chips never showed (U8) | Chips first; names give way with an ellipsis | `s29-browser` UX3 | fixed in part; completed in S30 (UX-8, s.56) |
| UX4 | medium | A class clash laid "Compared with what Axiom knows" out as the version-compare grid | The compare grid is `.st-vcmp` | `s29-browser` UX4 | fixed |
| UX5 | medium | Art direction ran out of its card; the resolution note was one word a line | Wraps inside the card | `s29-browser` UX5 | fixed |
| UX6 | medium | The library used the old status words and the wrong next step | `/studio/list` carries each guided project's step (`stListPhase`), named as the header names it | `s29-browser` UX6 | fixed in part; completed in S30 (QA6, s.56) |
| UX7 | medium | The review page scrolled sideways on a phone with a long address | Columns shrink; long words break | `s29-browser` UX7 | fixed |
| UX8 | low-medium | A locked step told a read key to act | It says a teammate with a full key completes it | `s29-browser` UX8 | fixed |
| UX9 | low | On a phone the dock hid the views | The dock wraps | - | fixed |
| UX10 | low | Format buttons drew 1:1 landscape and 4:5 near square | Square and upright | `s29-browser` UX10 | fixed |
| UX11 | low | The context panel listed six stages | Seven, Deliver included | `s29-browser` UX11 | fixed |
| UX12 | low | The "selected" badge covered the direction sketch's words | A band above the sketch | - | fixed |
| UX13 | low | The Creative Director's read-only note touched the panel edge | Padded | - | fixed |
| U6, U7 | medium | Dotted boxes on unselected layers; tall stage heads | Not changed | - | open |

### 55.2 Runs

- `tests/studio-s29-worker.mjs` (16) and `tests/studio-s29-browser.mjs` (7): 0 of 23 on `efa309e` (the new files copied onto a
  clean checkout of it), 23 of 23 with the fixes.
- The full gate (`node tests/run.mjs all`) in a clean checkout of the commit: see the commit's report.
- The first full gate on the fixes (`node tests/run.mjs all`, 165 suites) found what the new rules changed in older harnesses,
  each settled on its merits: older fixtures used invented keys such as `studio/x/y.png`, so the image rule was narrowed to what
  matters (a key in another existing project's folder, or outside `studio/`, is refused; review links serve only the project's
  own folder); three harnesses read the Studio anonymously in public mode and now expect `sign_in_required` (`auth-policy`,
  `studio-rc-security`, `studio-ready`); `s16` and `s24` accept the labelled knowledge lines and the earlier `not_worker_url`
  refusal; `s23g` compares the stage filter by its label. Two real defects were found and fixed: an expired link that is still
  on the roster counted toward the wrong-key lockout (the page's role check made it trip; `access-link-browser`), and a second
  Fix layout press that changed nothing dropped the first fix's Undo (`studio-editor-browser`).
- Nothing was deployed: the worker ships from the Mac with `tools/deploy-worker.sh` once this is merged.

## 56. S30 - the p46 audit's findings fixed, the Minerals Council first (build `2026-11-09.studio-p47`, page `?v=r31`)

Asked for on 4 November 2026: "Okay let's fix everything and we should focus on minerals council but do not remove the seed
client just in case." The audit of `263f043` (build p46, page r30; providers mocked, nothing live, no key sent to the worker)
found two critical campaign-wall defects for MCA and HOOF, and that several S29 rows were fixed only in part (marked in s.55).
Each fix below was reproduced by a failing test first: on `263f043` the new cases fail (`tests/studio-s30-worker.mjs` 0 of 11,
`tests/studio-s30-browser.mjs` 0 of 15, the RM-8 case of `tests/studio-p22-worker.mjs`, `tests/index-handlers-test.mjs`), and
pass with the fixes. The synthetic client (`synthdemo`) and the test kit are unchanged.

### 56.1 Findings ledger

| Id | Sev | Finding | Fix | Test | Status |
| --- | --- | --- | --- | --- | --- |
| RM-1 | critical | A standing rule the Content Desk learned on a HOOF set was saved client-wide and reached national and standalone prompts | `contentRevise` saves it as `content:<set>:campaign:<id>`; `ensureEngine` scopes the rules saved before once (idempotent); the Desk says "campaign X only" | `s30-worker` RM-1 (two cases) | fixed |
| RM-2 | critical | Voice-pack documents with no campaign field (`pack:<ns>:<campaign>:<file>`) reached every campaign | `contentExemplars` reads the campaign from the tag; a platform segment is client-wide; a campaign the kit does not hold is used nowhere | `s30-worker` RM-2 | fixed |
| RM-3 | high | Standalone work read one campaign's guide as background | `stContext` reads client-wide background only (`campaignOnly`) | `s30-worker` RM-3 | fixed |
| SEC-01 | high | Job and project idempotency keys were global: a guest could take, in its own test project, the key a staff action on a live project would use | Keys are scoped `<project>|<key>` (jobs) and `<person>|<key>` (projects); reads accept the old form | `s30-worker` SEC-01 | fixed |
| SEC-02 | high | The per-person daily cap did not hold for model calls made outside a job (brief suggestions, reference analysis) | `stClaude`'s direct path reserves against the person (`env.__pid` on Studio and brand routes) and refunds on refusal | `s30-worker` SEC-02 | fixed |
| QA1 | high | A Copy draft restored after a reload, or typed in a second tab, was saved over a teammate's newer words | Drafts keep the words they were typed over; a move asks Keep mine / Take theirs; the queue checks before posting | `s30-browser` QA1 (two cases) | fixed |
| QA2 | high | Deliver drew the package from the page's last copy of the project and ignored the worker's excluded list | It reloads first; a moved or excluded piece stops the bundle with its name | `s30-browser` QA2 | fixed |
| SEC-03 | medium | Ended open access or an ended guest key cleared the wrong-key count | Only a matched roster key clears it | `s30-worker` SEC-03 | fixed |
| SEC-04 | medium | Inline handlers in the legacy views put data (an outlet's name, a topic word) in single-quoted JS through HTML escaping only | `jsAttr()` escapes for JS then HTML; every such handler uses it | `index-handlers-test` | fixed |
| RM-4 | medium | The measured text box ignored ink above and below the line (Arabic harakat, Thai tone marks), so collisions there went unseen | `layoutText` measures each line's ink (`actualBoundingBox*`) into the occupied box | `s30-browser` RM-4 | fixed |
| RM-5 | medium | The worker's line plausibility counted combining marks as letters and could refuse a truthful report | Counts spacing characters | `s30-worker` RM-5 | fixed |
| RM-6 | medium | A free picture layer could carry the client logo (past HOOF's mark policy), another client's logo or another project's file | Refused (`brand_mark_as_image`, `image_not_owned`); mark layers still go through the mark policy | `s30-worker` RM-6 | fixed |
| UX-1 | medium | The wrapped selection toolbar rose under the canvas bar near the stage's top | Kept inside the stage top to bottom | `s30-browser` UX-2 + UX-1 | fixed |
| UX-2 | medium | Enter on a toolbar or Style-panel button opened the words for typing | Enter and Space press the button | `s30-browser` UX-2 + UX-1 | fixed |
| UX-3 | medium | The closed inspector drawer stayed in the Tab order; Escape lost the focus | Inert when closed; focus in when opened, back to its button on Escape | `s30-browser` UX-3 | fixed |
| UX-4 | medium | A direction card said "words at the bottom" when the direction never said where | "placed by default (the direction does not say where)" | `s30-browser` UX-4 | fixed |
| UX-5 | medium | The font picker and the wizard left the focus on the page; the wizard ignored Escape with the focus outside it | Focus returned to the opener; the wizard focuses its question and leaves on Escape | `s30-browser` UX-9 + UX-5, UX-5 | fixed |
| QA3 | medium | Generate imagery after a failed render answered with the failed job and queued nothing | The next attempt is taken by itself | `s30-browser` QA3 | fixed |
| QA4 | medium | The loading shimmer swallowed clicks | `pointer-events: none` | `s30-browser` QA6 + QA4 + QA9 | fixed |
| SEC-05 | low | A guest could archive or rename a test project someone else made (the seeded walk-through) | Refused (`not_your_project`); working in it is still allowed | `s30-worker` SEC-05 | fixed |
| SEC-06 | low | Logo, wordmark and artwork uploads trusted the declared type | Stored with the type the bytes say; anything else is `bad_image` | `s30-worker` SEC-06 | fixed |
| RM-7 | low | Arabic was set left to right (the full stop at the wrong end) | The direction follows the first strong character | `s30-browser` RM-4 + RM-7 | fixed |
| RM-8 | low | An inspection score of 0 (or 7) was moved onto the 1-5 scale | Not scored | `p22-worker` RM-8 | fixed |
| UX-6 | low | A counted share read 100% while the job was still filing | Capped at 99 until done | `studio-progress-test` | fixed |
| UX-7 | low | From 701 to 1100 px the other stages showed numbers only | Names kept, numbers aside | `s30-browser` UX-7 + UX-8 | fixed |
| UX-8 | low | On a phone a read key saw no read-only cue | A short read-only marker in the header | `s30-browser` UX-7 + UX-8 | fixed |
| UX-9 | low | A delete question started on Delete; Help did not close on Escape | Starts on Cancel; Escape closes Help | `s30-browser` UX-9 + UX-5 | fixed |
| QA5 | low | Back did not return to the previous piece in Copy | A history entry per piece | `s30-browser` QA5 | fixed |
| QA6 | low | The library showed a classic project's bare status word | Named as the header names the stage | `s30-browser` QA6 + QA4 + QA9 | fixed |
| QA7 | low | A strategy confirm naming an unknown campaign confirmed the strategy, then answered 400 | Refused first; nothing confirmed | `s30-browser` QA7 | fixed |
| QA8 | low | Full AI production on a "No imagery" brief was accepted | `finished_needs_imagery` before anything changes | `s30-browser` QA8 | fixed |
| QA9 | low | The wrong-key lockout read as "the worker asked to slow down" and was retried | Named as the lockout; not retried | `studio-explain-test` | fixed |
| AUD-1 | low | `ax-ui.js` changed without a new `?v=` | Bumped; `tests/asset-versions.mjs` (in `run.mjs check`) fails when bytes change and the query does not | `run.mjs check` | fixed |
| PM6, U6, U7 | low | Two project reads per finished job; dotted boxes; tall stage heads | Not changed | - | open |

### 56.2 Notes

- RM-1's migration runs once per worker start inside `ensureEngine`; it only appends `:campaign:<id>` to `content:<set>` rules
  whose set names a campaign, so it is safe to run again.
- RM-4 makes the measurement stricter: a 3 px gap between blocks that the ink of tone marks or harakat reaches into is now a
  collision. Latin text is unchanged (`studio-layout-browser` 211 of 211, `studio-marks-browser` 50 of 50).
- Deploy order: the worker first (`tools/deploy-worker.sh`, then check the deploy token on the public `/`), then the page; the
  page names a worker older than p47.

### 56.3 After the release (page `?v=r32`, worker unchanged at p47)

CI failed on the branch from the slice 4-5 commit, which the local gate did not show; the page was merged before CI was read.
Three causes, each reproduced:

- `studio-s24-browser` U9: from 701 to 1100 px the stage names (UX-7) squeezed the project block below its 210 px basis
  (186 px at 834), and CI's font metrics cut the name. The other stages show their names from 1000 px only; the s30 case
  checks the block keeps its room at 834.
- `studio-journey-browser` 8 (the keyboard journey): the wizard moved the focus to each step's question on a 30 ms timer
  (UX-5); on a slow machine it fired after the test had tabbed into the brief, the typing was lost, the figure was missing
  from the source, the copy was flagged and "mark ready" asked a question the journey does not answer. Reproduced here by
  stretching the timer to 400 ms (journey 8 fails exactly as in CI). The focus now moves at once and never off a field
  inside the wizard.
- `studio-editor-browser` (intermittent before S30 too): not a Studio defect. The test read the headline's handle while the
  artboard was still settling after its scroll (the box 20% larger and offset), then pressed there once it had settled: the
  press landed on the panel behind the headline, which the drag moved the full 10% (6 to 16). Logged pointer events, the
  layers and the element under the press point showed it; the drag itself always moved the pressed layer exactly. The test
  now reads the handle once it stops moving and checks the press point is on the headline. (A first attempt that kept the
  canvas's ink measurement through image reloads changed nothing and was taken out.)


## 57. S31 - the p47 audit's findings (build `2026-11-04.studio-p48`, page `?v=r33`)

An external audit of p47 (run on `1d9009f`) named five findings. The owner chose, on 4 November 2026: guest keys may be
scoped to named clients, unscoped keys keep decision D2; a mark the worker cannot read is flagged, never passed by the worker,
and approval stays possible. Each fix was reproduced by a failing test first: `tests/studio-s31-worker.mjs` (7) and
`tests/studio-s31-browser.mjs` (2) fail 9 of 9 on `ac22dd1` and pass now.

### 57.1 Findings ledger

| # | Finding | Fix | Test | State |
|---|---|---|---|---|
| 1 | Guest links read every client (D2) | Optional `"ns"` on an `AXIOM_GUEST_KEYS` entry (a client id or a list; anything else closes the guest list, never the roster). `axScopeGuard` runs before the guest write guard: a scoped key reaches `/studio/`, `/brand/`, `/engine/` and `/mind/` only, every request must say which client it is for (address, body, or the stored project, asset, job, share, reference, rule, artwork or file it names), and a client outside the scope is `403 guest_client_scope`; `stProject` answers nothing for an out-of-scope project as a backstop. `/auth/me` and `/studio/status` carry `scope`; the Studio lists only those clients and moves onto one. `tools/guest-link.py --ns` | SC (3 worker, 1 browser), `guest-link-test.py` scoped | fixed |
| 2 | Mark readability trusted from the browser | `stPngDecode` reads every legal PNG (1, 2, 4, 8, 16 bits; grey, RGB, palette, grey-alpha, RGBA; Adam7), keeping the exact-size inflate guard. `stServerMark` maps the file through the renderer's own transform (contain, or cover with focus and zoom; the turn about the box centre; the layer's opacity composited over the ground), so faded, turned and cropped marks are measured by the worker. What it still cannot read (an opaque file, a JPEG or WebP mark, a flip, mask, adjustment or effect, too few strokes) answers why; the judge files `server: {skipped, why}`; readiness lists them as `browserOnly` (unless stale); Checks and the approval dialog say "checked in the browser only"; the design approval's stored reason records it. Approval stays possible | MK (3 worker, 1 browser) | fixed |
| 3 | JPEG and WebP checked by signature or length | `stJpegWalk` (segments inside the file; a frame with real size and 1-4 components; Huffman tables unless lossless or arithmetic; a scan with entropy data) and `stWebpWalk` (chunks inside the file; a VP8 frame with its start code and size, a VP8L header, or an animation) run inside `stImageBytesCheck`; `brImageType` (logo, wordmark, artwork uploads) now checks the whole file, so a PNG mark is decoded end to end. A refused kit upload is `422 bad_image` (it was a 500); an artwork upload keeps its `400` | IMG | fixed |
| 4 | TESTING.md stale (p46 / r30, s.54-55) | Brought to p48 / r33 and s.54-57, the scope option, the new known limits; the build date question answered (below) | - | fixed |
| 5 | Open UI debt (PM6, U6, U7, project-open reads) | Not changed in this release; PM6, U6 and U7 closed in s.58 | - | PM6, U6, U7 fixed (s.58); project-open reads open |

### 57.2 Notes

- Build dates: p46 and p47 carried dates ahead of their commits (11-08, 11-09). From p48 the date is the commit's; only the
  `pNN` number orders builds (`buildN` in the page, the deploy verifier's exact match).
- Fixtures that uploaded a signature over padding as a logo or wordmark (`studio-p10`, `studio-p19`, `studio-s6`,
  `studio-s23i`) now send whole PNGs from `tests/png.mjs`; nothing in the product changed for them.
- A scoped guest sees the Studio of its clients only; the newsroom, narratives, sentiment and the daily brief answer
  `guest_client_scope`, by design (they mix every client).
- A scoped guest is refused direct reads of the shared `cmm` memory (`/mind/docs?namespace=cmm` names a client outside its
  scope), but an analysis it runs for its own client still retrieves `cmm` passages beside the client's, as every analysis does
  (decision D5: the daily brief covers every client). A link meant for someone outside the agency needs D5 revisited first.
- The page asks for worker p48 (`PAGE_NEEDS_BUILD`). Deploy order: the worker first, then the page.

## 58. S32 - the UI debt closed (page `?v=r34`, worker unchanged at p48)

The three items open since p45 (PM6, U6, U7), each measured first and reproduced by `tests/studio-s32-browser.mjs` (0 of 3 on
`5dccf1c`, 3 of 3 now).

| # | Finding | Measured before | Fix | After |
|---|---|---|---|---|
| PM6 | Each finished job read the project twice | one inspect job: step, then `GET /studio/get` twice back to back (`runJob` reloads after its last step and nearly every caller reloads again) | `AXUI.writes()` counts every write sent through `call()`; `runJob` remembers the project its last step loaded, and the next `reload()` takes that snapshot instead of reading again - once, within 1.5 s, only when no write went out and no other read landed in between | one read per finished job |
| U6 | Every movable layer showed a resize handle and a dotted box, selected or not | with nothing selected, 5 of 5 layers showed the corner handle and 4 dotted ink boxes; hovering anywhere on the artboard outlined every layer | the corner handle is drawn on the selection only; the dotted ink box shows for the selected layer or the one under the pointer; the artboard no longer outlines every layer on hover | no handle or box with nothing selected; the hovered layer alone outlined; a selected layer keeps its eight handles |
| U7 | Stage heads took 208-306 px at 1366 x 768 | Brief 250, Message 250, Direction 225, Copy 306, Review 225, Deliver 210 | the four status answers sit on one row with Missing and Accepted wide and Main action and Next to one line (each cell's full words in its title and under the help toggle); the phase line no longer repeats "nothing waiting" or the decision when the cells say it; the head's top row does not wrap from 1100 px (the views scroll sideways if they must); the "Changing a choice here" note is one line | every head 163-180 px; the earlier-work note, when shown, one line (29 px) |

## 59. R2 - the production redesign of the journey and the workspace (page `?v=r35`, worker unchanged at p48)

Concept C, made the running product. No route, table, job, approval rule, validation, scope or export changed; the renderer is
still the one renderer for preview and export.

- **The journey names**: Brief, **Plan** (was Message: Objectives and Strategy), Direction, Copy, **Create** (was Design),
  Review, Deliver (`PHASES`, `STAGES.design.label`); internal ids (`message`, `design`) are unchanged, so saved places,
  `AXUI.goto` params and the worker's workflow steps still resolve. Alt+1..7 as before.
- **The wizard is quick**: three steps - Brief (client, the material, and the type of work Axiom infers from it with
  `inferType()`, shown as "Axiom reads this as ..." with chips to correct it; a correction sticks), Campaign, Deliverables
  (title, channels and a recap of what will be created). Enter on a button or a select inside the wizard activates that control;
  it no longer jumps to the next step (a keyboard user could not pick a type).
- **The brief form** (`BriefFields`, exported on `STKit`): Objective, Audience, Message, Action, Deliverables (channels with a
  format each, quantities as words in the existing `deliverables` field) and the design requirements bands (mandatory,
  preferred, open). Every field takes free typing or a suggestion from `/studio/brief/suggest` with its source (approved fact,
  previous brief, AI); AI-filled fields carry "AI suggestion" and "confirm". Only the changed keys are saved, through the
  existing brief patch; nothing is written to client memory.
- **The Creative Partner** (was the Creative Director, everywhere in the interface): one glass panel tinted by the client
  accent (`--st-client-accent`; plain under `prefers-reduced-transparency`), an intro that says it advises and never approves,
  and three stacked sections - Latest review, Suggestions, Conversation - with a section bar that scrolls to each (no nested
  tabs). Scores, verdict, round and composed status come from the inspection as before. "Edit instruction" is now **Use
  suggestion** (puts it in the composer to read and edit first; Apply still sends it as it stands). The composer stays at the
  foot; on narrow screens the panel is the inspector drawer.
- **Review** opens with **What the checks found** (`reviewIssues`, `ReviewIssues`): blocking, warnings and info from the
  measured validation, the browser-only marks, the copy checks, alt text and a finished creative's painted words; each names
  the piece and element, says why it matters, and offers the next action (measure, open the copy, show on the tile, open in
  Create). These are measurements, kept apart from the Creative Partner's opinion. Deliver still lists what is in the package
  and what is left out, with the reason.
- Harnesses: every browser suite follows the new names (`tests/studio-flow.mjs` maps Design -> Create and Message -> Plan;
  `place(page, 'creative partner')`); the wizard case in `tests/studio-s17-browser.mjs`; before / after captures with
  `tests/studio-r2-shots.mjs <label> [1440,390]` into the ignored `tests/shots/r2/`.
- Not done here: the art-direction action names ("Explore variations") are unchanged; deliverable quantities have no
  structured field; Firefox and WebKit were not installed in this sandbox (the cross-browser harnesses skip them).

## 60. P49 - the production-readiness audit of R2 and the worker (build `2026-11-04.studio-p49`, page `?v=r36`)

An audit of the latest page (r35) and worker (p48) on 4 November 2026: the S27 sweep (102 view / width / role combinations:
no horizontal scroll, no serious or critical axe finding, no page error), a read of the R2 code, and a pass over the worker's
D1 queries and the project-open path. The Claude Code prompt that states these findings and the checks still to run is
`prompts/studio-production-ready.md`. Each fix was reproduced by a failing test first (all ten fail on `0e1590f`).

| id | severity | what | fix | test |
|---|---|---|---|---|
| F1 | medium | Review's checks labelled each piece `v<number of versions>`, not the version judged | `vnum(a, current(a))` | `studio-r3-browser` F1 |
| F2 | high | Copy checks (`differs`, `banned`, `url_mismatch`) were listed as blocking though the worker approves over them; the approval dialog and record said nothing | Warnings, the serious ones said as such ("a person decides"); the copy approval dialog names them; the worker appends "(approved with unresolved copy checks: ...)" to the reason (`ST_COPY_OPEN`) | `studio-r3-browser` F2, `studio-p49-worker` F2 |
| F3 | high | The brief form held edits in component state: leaving the step or reloading lost them | Field-by-field edits over the saved brief, kept in localStorage `ax_studio_bf_<project>` as typed, cleared when saved | `studio-r3-browser` F3 |
| F4 | high | Saving the brief always sent the revision, so any job or rename meanwhile refused it | On 409 the form re-reads, sets aside a field someone else changed (named, the person's words kept, Keep mine / Take theirs) and sends the rest once more | `studio-r3-browser` F4 |
| F5 | medium | The wizard's "One visual" was always Instagram, the choice hidden; the recap named neither | One channel chosen for one visual; the recap names the deliverable and channels | `studio-r3-browser` F5 |
| F6 | medium | `stBriefNorm` stored `channels` and `formats` as sent | Known channels once each; known formats for chosen channels only | `studio-p49-worker` F6 |
| F7 | medium | The library read the current versions of the 24 recent projects in one capped query of 90: busy clients lost leads and piece counts | Read in parts of 90 (up to 1200) | `studio-p49-worker` F7 |
| F8 | medium | `sourceSweep` bound up to 150 ids in one `IN`, past D1's 100 variables | Read in parts of 90 | `studio-p49-worker` F8 |
| F9 | medium | Opening a project built each asset's view after the one before (P1, open since p45) | Six at a time, in order; reads only | `studio-p49-worker` F9 |

`tests/d1lite.mjs` takes `maxVars` (D1 refuses a statement with more than 100 bound variables) so a harness can hold the
fixture to that limit. U8 (the subline without an ellipsis) was found already fixed. Not done: the evaluation of live model
quality, which needs an owner-approved allowance (the prompt states the plan to write).

## 61. P50 - the engines release (build `2026-11-05.studio-p50`, page `?v=r37`; `prompts/studio-engines-and-canvas.md`)

The owner asked for the open issues closed, each engine (copywriting, client knowledge, client relevance, client memory,
design) measurably better with evidence, a Create step that works like a first-class design editor (held to the standard of
Canva's editor, matching its public conventions and copying nothing of its own), and a production-quality visual interface.
Desktop first (1366 x 768 upwards, 1440 x 900 the reference); phone and tablet are out of scope by the owner's decision.
Providers MOCKED throughout; nothing live was called.

### 61.0 Baseline (commit `4587190`, no edits)

- `node tests/run.mjs all`: **174 of 174** (the Firefox and WebKit parts of the two cross-browser harnesses skipped: not
  installed in this sandbox).
- `tests/studio-s27-sweep.mjs before` (in a worktree of `4587190`): 102 view / width / role combinations, **0 problems** (no
  horizontal scroll, no serious or critical axe finding, no page error).
- `tests/studio-s19-perf-browser.mjs` (a 50-layer composition): drag frames p50 16.7 ms, p95 16.7 ms, worst 33.3 ms, no long
  tasks; pointer-to-frame p50 9.7 ms, p95 18.5 ms; keyboard nudge input-to-paint p95 40 ms; renderer draw 3.8 ms, measure
  0.5 ms, validate 28.7 ms (medians).
- Before screenshots of every step at 1440 x 900, 1920 x 1080 and 1366 x 768: `tests/shots/r2/before50-*.png` (ignored by
  git; `tests/studio-r2-shots.mjs` gained the two desktop sizes).

**The Create step against the editor conventions (Phase 5), before this release:**

| capability | state | where |
|---|---|---|
| Object panel to click or drag from (layouts, typography, shapes, lines, frames, brand colours, marks, media, icons) | built | `studio-canvas.js` `ElementsPanel` |
| Desktop drop and clipboard (image files and plain text only) | built | `studio-canvas.js` `readTransfer` |
| Floating contextual toolbar | built | `studio-editor.js` `ContextToolbar` |
| Font picker with brand faces first, recent, catalogue | built | `studio-editor.js` `FontPicker` |
| Effects (shadow, outline, glow, blend, blur, opacity) | built; no named presets | `studio-editor.js` `EffectsPanel` |
| Text effect presets (lift, hollow, neon, splice...) | missing | - |
| Curved text | missing | - |
| Bulleted and numbered lists | missing | - |
| Auto-fit words to the box | built (bounded) | `studio-canvas.js` `fitText` |
| Tables, charts | missing | - |
| Image frames (rect, circle, rounded) | built | `studio-canvas.js` `FRAMES` |
| Photo grids | missing | - |
| Stickers and illustrations | missing | - |
| Image adjustments, flip, crop and framing | built | `studio-editor.js` `ImagePanel`, framing (S4) |
| Background removal | partial: area edits exist (`stAreaPrompt` remove), no one-click cut-out | worker `stAreaPrompt` |
| Replace image | built | `ImagePanel` `onReplace` |
| Align, distribute, order, group, lock | built | `LayoutEditor` Arrange menu |
| Position panel with px size and aspect lock | built in the Style panel (Spacing, Size) | `studio-style.js` |
| Tidy-up spacing | partial: distribute evenly | `LayoutEditor` |
| Snapping, spacing hints, rulers, guides | built | `snapMove`, `spacingHints`, `Rulers` |
| Resize to other formats | built; no preview grid before creating | `studio-editor.js` `ResizePanel` |
| Templates library | missing (layout and style variations exist) | `STRender.variants` / `styles` |
| Pages: add, duplicate, reorder, grid | partial: the page strip and families; no reorder or duplicate page | `studio.js` page strip |
| Brand colours, fonts and marks first in pickers | built | `Swatches`, `FontPicker`, `ElementsPanel` |
| Brand-control warnings for off-kit colour or font | missing | - |
| Internal comments pinned on the canvas | missing (client review pins exist) | - |
| Presence (who else is editing) | missing | - |
| Shortcuts sheet | built | `STEditor.ShortcutsSheet` |
| Undo with a named history | built | `HistoryList` |

### 61.1 Phase 1 - what was open

| id | severity | what | fix | test | status |
|---|---|---|---|---|---|
| P1-1 | medium | `tools/deploy-worker.sh` gave up on the first non-200/401 from `/engine/status`, which a rollout can answer for seconds (4 November: the owner deployed twice) | `deploy-verify.mjs reach`: 6 tries 5 s apart, says it is retrying, stops on a 404 (the old code); the script uses it | `deploy-verify-test` P50 | fixed |
| P1-2c | medium | 60 refusal codes were sent without words, so the page showed a code | `AX_ERROR_DETAIL`: `jsonResp` adds the words to any refusal sent without its own; the page's 404 explanation keeps its reload advice | `studio-p50-worker` E1 | fixed |
| P1-2b | info | D1 queries per route | opening a project: 9 + 10 an asset, independent of versions and notes (measured: 2 assets 29, 8 assets 89); `/studio/list` 9, `/studio/status` 13, `/studio/budget` 5; `/studio/workflow` reads the whole project (89 for 8 assets) - correct, wasteful, left | `studio-p50-worker` Q1 (bounded) | measured |
| P1-2d | medium | editors saving without what they started from: direction edits (silent overwrite of the same field) and brand-kit saves (last write wins) | `/studio/direction/update {base}` refuses a field changed since (409 `direction_changed`); `/brand/kit {ifUpdated}` refuses a kit saved since (409 `kit_changed`); the page sends both | `studio-p50-worker` D1, K1 | fixed |
| P1-2f | medium | paid buttons that did not state their cost: Analyse brief, Draft the strategy | the cost on the button and in its title | `studio-r4-browser` C1 (every paid button in every step) | fixed |
| P1-2a | - | the live evaluation plan | `tools/copy-eval.mjs` (Phase 2) and the relevance scorer (Phase 4) run on the mocked engine in CI; the live runs are the owner's (61.9) | - | planned |
| P1-2e | - | the accessibility gate | `tests/studio-a11y-browser.mjs` in the gate, passing | gate | holds |
| P1-3 | - | earlier open items | per-key guest scope: built in S31; PM6, U6, U7: S32; U8: found fixed (P49); P1 (project open): P49 F9; Q2 (a guest in the browser): S31 SC; S7 (`innerHTML` in the legacy page, 154 sinks): hostile archive rows rendered by Command, Newsroom, Sentinel, Signals, Narratives and the Studio run no script (`studio-r4-browser` S7) - closed by test, not by inventory; 53.3 (overflow modes, picker opacity, estimate history): design decisions, stand; live model quality: open (the owner's allowance) | - | closed / stated |

### 61.2 Phase 2 - the copywriting engine

| id | what | measured before | after | test |
|---|---|---|---|---|
| W | one writing core | the Studio and the Content Desk built different client blocks (the Desk quoted every approved fact, another campaign's included, and never the brand items the team kept) | `stWritingCore` is the one builder for the copy, revise, kit and sequence stages (through `stContext`) and the Content Desk; marked `=== CLIENT WRITING CORE ===`; another campaign's facts reach neither | `studio-p50-worker` W1 (the two cores equal word for word); `content-worker` (the HOOF set no longer treats the national campaign's fact as evidence) |
| M | channel craft, measured | headline fit and limits only, inside the checks | `stCraft`: headline fit per format, reading grade (Flesch-Kincaid), the first characters before the feed folds them, hashtag policy (the kit's own platform notes first), the call to action against the brief's action, one message (figures), the campaign sign-off and address - each with its target and source; shown in Copy as **Measured**, said to block nothing | `studio-p50-worker` M1; `studio-r4-browser` P2a |
| V | voice adherence | none | `stVoice`: banned and preferred terms (the kit), sentence length (a kit rule or the house 20), person and tense (kit rules, else informational), exclamation marks, jargon (the house list and the kit's avoid list); a score with each signal's source | M1, P2a |
| O | options, then a choice | three headlines, unmeasured | each option names its approach (fact-led, question, contrast, voice-of-person), carries its measures, and a near-copy (content-word overlap 0.6 or more) is named "close to option N" | `studio-p50-worker` A1 |
| R | rewrite in place | the Creative Partner only | the canvas toolbar's **Rewrite** on a text layer: Shorter, Plainer, More urgent, Fix to the facts, In the campaign's tone - each one revise call scoped to that layer, landing as a version with the checks recomputed | `studio-r4-browser` P2b |
| G | golden set | none | `tests/fixtures/copy-golden/cases.json` (synthetic client only) and `tools/copy-eval.mjs` (facts, banned terms, the call to action, limits, sign-off, exclamation; a score per piece and case); CI runs it through the copy stage on the mocked engine; live with `--approve-calls N` only | `studio-p50-worker` G1 |

### 61.3 Phase 3 - client knowledge (build `studio-p51`)

| id | what | measured before | after | test |
|---|---|---|---|---|
| KV | one knowledge view | the Brand workspace listed kinds in separate sections; nothing said how often an item was used or when it was last confirmed | `GET /brand/knowledge?ns=&campaign=` (`brKnowledge`): every fact, banned term, voice and standing rule, campaign wording, kept brand item, learned correction and mark, each with `authority` (rule / preference / observation / decision), `scope` (client or `campaign:<id>`), `status` (active, pending, proposed, expired, retired, off), `source`, `lastConfirmed` and `uses` (how many current versions it informed, read from `informed`); another campaign's facts are in the client view, never in this campaign's; the Brand workspace's **What the Studio knows** table with a filter per kind | `studio-p51-worker` KN1, `studio-r5-browser` KV1 |
| KD | duplicates, merged by a person | none found | content-word similarity >= 0.75 across the kit facts, brand items and corrections (`brKnowSim`) is listed as a possible duplicate; `POST /brand/knowledge/merge {keep, drop, reason}` (full; a reason of eight characters or more) retires the brand item, switches off the correction or removes the kit fact through `brandSave` (a kit revision); nothing merges by itself | KN2, KV1 |
| KF | freshness | a fact stood forever | a kit fact may carry `reviewBy`; past it (`brFactExpired`) it is `expired`: left out of the writing core and the Studio's context, and a figure only in it is `unsupported` with the note to confirm it; `POST /brand/knowledge/confirm {id, reviewBy, reason}` (a future date and a reason) records `confirmedAt` / `confirmedBy` and puts it back | KN3, KV1 |
| KG | gaps that block work, first | the guided Brief said nothing until a stage refused | the guided Brief opens with **Before anything is spent**: the brief check's blocking and mandatory gaps, the brand workspace's blocking items and the expired facts in scope (`facts_expired`, this campaign's and client-wide only), each with its one action (choose the campaign, open Brand, fill in the brief) | KN5, KV2 |
| KR | ingest that says what it learned | a kit save answered the kit; `engine-ingest.py` printed counts | `/brand/kit` answers `receipt {added, proposed, removed, refused}` (`brKitReceipt`); Teach this brand answers one (a term already held is refused with the reason); `tools/engine-ingest.py` ends each run with **What the Studio learned this run** - added, waiting for review (used nowhere until approved), already held, removed by the kit file, refused with the reason, artworks stored but not described | KN4, `engine-ingest-test.py` (23) |

### 61.4 Phase 4 - relevance and memory (build `studio-p51`, page `?v=r38`)

| id | what | measured before | after | test |
|---|---|---|---|---|
| RL | relevance you can audit | kept / set aside on the reading's word alone; topics judged with no evidence | a deterministic pre-pass (`stRelevancePrepass`) names, per paragraph, the `CLIENT_ISSUES` matcher that fired (the tight trigger or the wide matcher, with the words), the register entities, the campaign terms (the campaign's name and the places and names in its own approved facts) and the client's name; the reading sees it as PRE-PASS EVIDENCE with the rule that a NO ANCHOR paragraph is kept only with a stated reason; `stRelevanceAudit` sets aside an unanchored paragraph kept with no reason (twenty characters or more), saying so; every kept and set-aside paragraph carries `evidence` (and the facts its claims matched), every topic on an issue names the paragraphs that fire its matcher or says it was judged on the reading alone; the record counts `relevance {anchored, unanchored, demoted, keptByReason}`; the Brief analysis tables gained an Evidence column | `studio-p51-worker` RL1, `studio-r5-browser` KV4 |
| RS | a labelled set and a scorer | none | `tests/fixtures/relevance/synthdemo.json` (synthetic client: eight paragraphs, a person's labels, four labelled topics, a mocked reading with the mistakes readings make) and `tools/relevance-eval.mjs` (precision and recall of kept paragraphs, topic accuracy; `scorePrepass` for the floor); on the mocked engine: audited reading precision 1.0 / recall 1.0, raw reading precision 0.83 (kept "Interest rates" on "context"), pre-pass alone 1.0 / 0.6, topics 0.75; live runs are `--approve-calls N` only | RL2 |
| RR | retrieval that ranks for the task | Mind passages by vector score alone (a busier campaign's closer captions led); decisions newest first regardless of campaign | `stRankKnowledge`: the project's campaign, then client-wide, then another campaign's (labelled); approved work, then unrecorded, then background, then rejected (marked AVOID in the prompt); then the score - twelve retrieved, six kept; `stRankDecisions`: this campaign first, newest first, a rejection marked AVOID | MR1 |
| MM | memory that stays true | a hit count only; nothing said when a rule was last used; observation conflicts only | `engine_fixes.last_hit` (stamped when a rule is written into a prompt), `reviewed` / `reviewed_by`; `GET /engine/memory?ns=&campaign=` (read): every rule with hits, last applied, state; a rule not applied or reviewed for 90 days is proposed for review (`POST /engine/fix/review {id, decision keep|off, reason}`, full: kept with who and why, or switched off - never deleted); contradictions from `stRuleConflicts` plus `stRuleTextConflicts` (the same wording corrected two ways; one rule asking for what another corrects away); the learning summary (approved and killed by surface and part, the reasons, the words the reasons share; withdrawn verdicts and test projects left out; said as a reading, not a rule); the Brand workspace's **What the Studio has learned** | ME1, ME2, KV3 |
| MI | what informed this creative | facts, corrections and an example count | `informed.memory {examples [{id, title, kind, campaign, use example/avoid/background}], kept [{id, title, authority, campaign}]}`; facts carry their campaign; the panel lists each memory item by id | ME3 |
| MX | retraction stays exact (defect) | a withdrawn approval still reached the reading twice: the `approve` row stayed in `studio_approvals` and its `approved` entry stayed in `studio_intel_log`, so it was read back as a recorded decision and an earlier choice | only the latest decision per asset and part is read (`NOT EXISTS` a later row); a withdrawal or a new decision marks the earlier log entry `withdrawn:`, which the readers leave out; entries are now keyed by part and asset | ME4 (failed on P50: "[H1] approved ... KEEPSAKE-REASON") |
| IS | isolation in CI | the audit read rules, references and marks | `stIsolationAudit` also reads each version's `informed`: a fact, correction or example of another campaign, or a context compiled for another client, is a violation; IS1 produces for HOOF, national and the synthetic client and requires every audit clean, and catches a planted leak of each kind | IS1 |

### 61.5 Phase 5 - the design engine and the Create workspace (build `studio-p52`, page `?v=r39`)

What the editor already had is in the 61.0 matrix; this release adds what was missing or partial, each a layer property or a
layout the renderer draws, validates and exports - no overlay that only the editor sees. Nothing of another product was copied:
the templates, presets and names are the Studio's own.

| id | what | before | after | test |
|---|---|---|---|---|
| TP | templates | missing (layout and style variations only) | `ST_LIB_TEMPLATES` - myth and fact, stat card, quote, announcement, carousel opener, event, petition, explainer - each an original plan (`stTemplatePlan`) on `ST_PLAN_SCHEMA`: filled from the piece's words (the stat card takes the figure from them, the explainer its steps from the support), coloured from the kit (the campaign accent first), carrying the campaign's mark by policy (HOOF its wordmark, never the MCA logo), laid out by `stPlanNormalise` like any plan; a type-led template draws its own ground (`noImagery`, the photograph stays on file). `GET /studio/templates?asset=&q=` (read; searchable; nothing written), `POST /studio/template/apply {asset, template, base}` (a layout version "template: <name> (no render)"; `version_moved`, `locked`, a painted bitmap refused). In the Design tool: **Templates**, each card drawn by the renderer with the piece's words and measured (passes / to fix, the design score) | `studio-p52-worker` TP1, TP2; `studio-r6-browser` DE1 |
| TV | templates and plans one vocabulary | - | a plan may say `{"template": "stat_card", "elements": [{id, ...changes}, {id, remove: true}]}`; `stPlanExpandTemplate` builds it from the template and the changes by id; the layout records `fromTemplate`; the schema the planner reads lists the templates | TP3 |
| DS | a measured design-quality score | none | `STRender.designScore(val, layout)`: alignment (elements sharing an edge or centre), margins (one left edge, both sides alike), the type scale (each step 1.15 to 2.6 times), contrast (AA per block, worst named), hierarchy (headline against support), whitespace (coverage and the weight's distance from centre), the mark against its rule - each 0-100 with its value and why, a measure that does not apply left out; shown in Checks as **Design quality, measured** beside the Creative Partner, "not a model's opinion, and never an approval" | DE2 |
| RZ | resize with a preview | "no preview grid before creating" | `POST /studio/resize {preview: true}` lays out every chosen format and returns it, creating nothing; the Resize panel's **Preview N formats first** draws each with the renderer and measures it before **Make** | TP4, DE3 |
| BC | brand control | missing | **Brand control** in Checks names every colour (text, fill, plate, ground) and typeface off the kit, layer by layer, near-matches allowed; a warning, never a block | DE2 |
| TX | text effect presets | none (effects only one by one) | None, Shadow, Lift, Hollow, Outline, Neon, Plate, Splice - each one patch of the shadow, outline, glow and plate the renderer already draws (one undo step), measured like any edit | DE4 |
| CO | internal comments and presence | missing (client review pins only) | `studio_comments`: `POST /studio/comment {asset, version, text, pin}` (mentions as plain `@Name`), `/studio/comment/resolve {id, reopen}`, `GET /studio/comments?asset=` (read); a `team_comment` event on the thread; `GET /studio/presence?asset=` names who else has unsaved work on the asset in the last ten minutes (from drafts, which now carry the display name). In History: **Team notes** (pinned to the selected layer) and "<name> is editing this too" | CO1, PR1, DE5 |
| PG | pages | the 61.0 row said "no reorder or duplicate page": wrong - add, duplicate, move, delete (archive) and restore exist since S23 (`/studio/page`); there was no drag | a page is dragged to its place in its own set on the page strip: the same `move` action (page numbers renumbered as layout versions; a renumber that drops a design approval is asked about first) | DE6 |

Not built in this release (named, not hidden): curved text, bulleted and numbered lists, tables, charts, photo grids, stickers,
one-click background removal and tidy-up spacing beyond distribute. Each needs a new layer property the renderer, the RULES
block and the worker's judge must all accept (the judge re-derives displayed characters, so a list marker or a chart label the
worker does not know would be refused as `report_mismatch`); that is a change to the shared RULES block and the validation
contract, scoped for the next release rather than done halfway.

### 61.6 Phase 6 - the visible UI

| id | what | before | after | test |
|---|---|---|---|---|
| TK | one design system | 68 hex colours and 98 pixel radii in Studio stylesheets outside the token files | the canvas chrome's colours (handles, guides, snap marks, checkerboard, hue spectrum, logo plate) and a radius scale (`--st-r-hair` 2 to `--st-r-pill`) are tokens in `studio-skin.css`; every other Studio stylesheet reads them (radii mapped to the nearest step, a pixel at most); `--sk-r-md`, which was never defined and lived on a fallback, is defined | `studio-tokens-test` TK1, TK2 |
| CP | contrast on every token pair | untested | every text token on every surface token at AA in the dark theme and the light one (quiet ink 3:1), the status inks on the panel | TK3 |
| RM | motion off under reduced motion | per file, unchecked | every Studio stylesheet that animates carries the reduced-motion rule | TK4 |

## 62. Two ways to build: Express and Detailed (build `2026-11-23.studio-p74`, page `?v=r46`; 23 November 2026)

### 62.0 The complaint, and what was counted

The owner, 23 November 2026: "Nobody likes it as it takes you through a lot of steps." Counted from the code, not from watching
anyone: a guided project asked for about a dozen required decisions across eight screens, with three model waits and a render,
before one tile could be downloaded (the wizard; the reading confirmed; the objective and message confirmed; the strategy
confirmed; directions asked for and one selected; channels chosen and each piece marked ready; a production mode and a confirmed
render; copy and design approved apart, a reason each; the package). The worker enforced that order (`workflow_locked`) and the
wizard had no quicker route. Three options were put to the owner (an express route, three stages, the same steps with less
friction); the owner chose **three stages, with the seven steps kept, and the choice asked first**.

### 62.1 What was built

- **The question.** The wizard's first screen asks *How do you want to build this?* before the client and the brief:
  **Express build** (three stages) or **Detailed build** (seven steps). Nothing is assumed for a first project (Next waits,
  and the foot says "Choose Express or Detailed"); afterwards the last answer is offered already selected (localStorage
  `ax_studio_build`) and one click changes it. The answer is stored on the project as `brief.build` (`stBriefNorm`: `express`
  or `detailed`; an unknown value is detailed; a project made before the question carries none and is read as detailed), and
  travels on `workflow.build` and on each `/studio/list` row.
- **A detailed project is unchanged**: the seven stages, each confirmed, exactly as before.
- **An express project keeps the same record and the same seven worker steps** (so every rule that reads them holds) and groups
  them in three stages (`PHASES_X` in `docs/studio.js`; Alt+1..3):
  - **Brief** - the material, the reading and **the plan confirmed once**. `ExpressPlan` (`docs/studio-guided.js`) shows the
    objective, the key message, the response strategy and the campaign on one page, Axiom's recommendation selected and marked
    "Axiom's pick" (a changed part reads "your choice"). One button confirms them in ONE request -
    `POST /studio/workflow/confirm {step: 'plan', objective?, message?, strategy?, campaign?, topics?, upto?, acknowledge?}`
    (`stWfConfirmPlan`) - and then asks for the creative directions (one model call, stated on the button). What the person did
    not choose is the reading's own recommendation. Every part is checked before any part is written, so a refusal confirms
    nothing: an unknown pick, a campaign still undecided with two or more in the kit (`campaign_required`), a strategy that is
    "do not respond" (`use_decision`), work downstream on an earlier plan (`affects_downstream`, asked as before).
    `upto: 'objectives'` stops before the strategy for the team recording a decision not to respond, which is still a decision
    with its reason.
  - **Make** - Direction, Words and Canvas as three steps of one stage. **Use this and write the copy** selects a direction and
    writes each channel's words and layout from it (one model call, no image), then opens the canvas on the result, because that
    is what the button said. There is **no "ready for design" tick**: the worker opens the canvas as soon as the copy exists,
    and `/studio/imagery` and `/studio/production` do not answer `copy_not_ready` (a render is still asked for by a person, with
    its cost). A change of direction over written pieces asks first and rewrites nothing by itself.
  - **Ship** - Approve and Deliver. Review opens on a piece that passes its checks; **one approval** covers the words and the
    design of exactly that version (the copy approval is recorded first with the short reason `with design`, so the person's
    reason is filed once, on the design; both name the version). A piece with no passing measurement cannot be approved and
    says why.
- **What an express project does not relax**: approval is a person's, of the exact version; the campaign is asked for when the
  kit leaves it open; not responding needs a reason; a paid render states its cost and is pressed by a person; the technical
  validation, the mark policy, the campaign walls and the per-person caps are untouched.
- The express page moves the person forward only where the button they pressed said it would (to Direction after "Confirm and
  propose directions"; to the canvas after "Use this and write the copy"), and not when they have moved elsewhere meanwhile. The
  detailed flow's rule (the page never moves on its own) is unchanged.
- `PAGE_NEEDS_BUILD` was 74 (75 since s.63): on an older worker an express project would be shown as detailed, and the banner says the worker
  is older than the page.

### 62.2 Evidence

- `tests/studio-express-worker.mjs` (8; 0 of 8 on `316b2a0`): the build kept and reported; one confirmation with the
  recommendation; the person's picks over it, and a refusal that writes nothing; the campaign decision; not responding; the
  canvas and imagery without the tick in express and with it in detailed; Review without a prior copy approval; the step
  refused for a project made before the guided workflow.
- `tests/studio-express-browser.mjs` (6, Chromium): the question asked first with nothing assumed and the answer remembered;
  Brief / Make / Ship with one confirmation request and one directions job; a direction choice that writes the copy and opens
  the canvas with nothing approved and no image asked for; one approval recorded as copy then design for the version seen, with
  an unmeasured piece blocked in words; Make locked until the plan is confirmed, the lock leading to the Brief; "Confirm only"
  confirming with no model call asked for and the directions then one press away; a detailed project still seven stages.
- The harnesses written for the seven steps start as a person who chose Detailed last time (`tests/studio-fixture.mjs`,
  `tests/studio-browser.mjs` seed `ax_studio_build`; `wizardCreate(page, {build})` in `tests/studio-flow.mjs`).
- Providers mocked throughout. **Not measured with people**: whether three stages feel short enough is for the team's next round
  (`TESTING.md`).

### 62.3 Left as it is, on purpose

- The Copy step still offers "Mark this copy ready for design" in an express project; it is optional there and nothing waits
  for it.
- The production-mode chooser (Editable or Full AI) stays on the Board for an express project; the canvas is where express lands.
- The legacy Intake (`createProject`, projects without `workflow: 2`) is not asked the question: it is not reachable from the
  wizard.

## 63. Typesetting the Studio measures and repairs (build `2026-11-24.studio-p75`, page `?v=r47`; 24 November 2026)

The owner's screenshot of a HOOF tile on the canvas showed four separate faults, all in how words were set, not in the words:
a headline tracked so tight its letters collided and its word spaces closed; a mixed-case label tracked so wide (about +300
thousandths of an em) it ran to two lines in a box sized for one, which the canvas reported as "text overflow (label)"; a
headline that started about 20 px right of the label, the support and the sign-off; and the selection frame drawn exactly on
the words, so its left handle hid the T of "Tractors" and the layer tags stacked on the subject estimates' tags. The tile itself
was not readable from the sandbox; the cases below are reconstructed from the screenshot, labelled synthetic in the harnesses.

### 63.1 What changed

- **Tracking is judged** (the shared RULES block, byte-identical in `docs/studio-render.js` and the worker). `measure()` reports
  each text box's tracking (`ls`, from the layer), whether its words are all capitals (`caps`, after the layer's case) and where
  its ink starts (`inkL`, the first glyph's side bearing included); `report()` carries `inkL`. `tracking_tight`: under -50
  thousandths blocking ("its letters collide and the words run together"), under -25 a warning. `tracking_loose`: lower case over
  +200 blocking, over +100 a warning; capitals get twice the room (over +400 blocking, over +200 a warning), since spaced capitals
  are a convention. The house values (-10 on display type, +80 to +200 on capitals) pass.
- **Near-miss left edges** (`edges_ragged`, warning): left-set, unturned text blocks stacked in one column (within 8% of the stage
  of each other vertically) whose ink starts within 3% of the stage but not on one edge; the edge most of them share is the
  column's, and a block more than 0.6% off it is named with the distance and the edge it misses (`to` on the finding). A
  deliberate indent (wider than 3%), a centred or right-set block, and a block well below the column are not judged.
- **Fix layout** (`repair()`): tracking out of range is set back (a tight block to -15, spaced lower case to +30, spaced
  capitals to +120) - blocking findings always, warnings when the person pressed Fix; a near-miss edge is moved onto the
  column's edge at the ink (when asked). Never a word, a size or a locked layer; each change is a named step.
- **The worker judges the same**: `stValidationJudge` reads tracking, case and alignment from the version's own layout (a report
  that claims no tracking hides nothing) and believes a reported ink edge only within a side bearing of the layer's box.
- **Planners cannot crush or space type**: `stTracking()` holds a planned text element to -25..+100 thousandths (+200 for words
  in capitals) in `stPlanNormalise`, and a model's layer edits are bounded to -25..+200 (`ST_LAYER_OPS`). A person can still set
  more in the editor (its field runs -50..+300); the rules then say so.
- **A text box grows to its words** in the editor: a change to the words or their setting (tracking, size, weight, face, case,
  width, line height, paragraph spacing, plate) through the Style panel, the toolbar or typing on the canvas grows the box's
  height to the lines the renderer measures (`growToWords` in `docs/studio.js`), in the same undo step; it never shrinks a box
  drawn taller and leaves locked, hidden and turned layers alone. An edit no longer ends in "text overflow" by itself; a box that
  grows into the block below is a collision the measurement names, and Fix layout restacks.
- **The frame stays off the words**: a selected layer's frame is an outline 5 px outside its ink, with the eight handles, the
  corner handle, the name tag and the rotation handle moved out with it (`studio-editor.css`); the box the rules measure is
  unchanged. While a layer is selected the photograph's subject estimates keep their outline and drop their "subject?" tags
  (`.st-le.has-sel`).

### 63.2 Evidence

- `tests/studio-typeset-browser.mjs` (27, Chromium with the renderer): 16 of the first 26 failed before the change; the 27th, a button on the column edge judged by its plate, was added when the gate caught that case. The reported tile
  reconstructed (a -90 headline, a +300 mixed-case label in a one-line box, the headline 1.7% right of the column) validates as
  `tracking_tight` blocking, `tracking_loose` blocking, `text_overflow` blocking and `edges_ragged`; Fix layout ends `complete` with
  four named steps and nothing left.
- `tests/studio-typeset-worker.mjs` (3): the planner's bound, the worker's own judgement whatever the report says, and an ink edge
  reported outside the layer not believed.
- `tests/studio-typeset-editor-browser.mjs` (3, the Studio in Chromium, providers mocked): all three failed on the code before the
  change (the handles over the words, the overflow after widening the tracking, the subject tags shown over a selection).

### 63.3 Not done, and why

- Existing compositions keep the tracking they were saved with; the rules now name it and Fix layout sets it back.
- The MCA logo appears on the reported tile beside "Hands Off Our Fuel." HOOF carries its own wordmark and never the MCA logo:
  if that tile belongs to the HOOF campaign, its mark policy is the thing to check. The sandbox could not read the project.
- Word spacing itself is not measured from the font: the rules judge the tracking value, which is what a person or a model set.


## 64. A review that does the work (build `2026-11-25.studio-p76`, page `?v=r48`; 25 November 2026)

From the owner's screenshot of the Creative Partner on an AEP Instagram portrait: "Measured: passes", "AI advice: verdict fix",
a blocking top issue "Three unapproved caption paragraphs are rendered on the tile in the lower band on band", scores cut off
under the composer, and a correction the team had to read, edit and carry out. "These reviews do not do the work."

### 64.1 What was wrong

- **The reviewer was misled by its own prompt.** The inventory listed a caption layer drawn on the tile as `caption "..."` and
  the next line said "The caption is posted beside the tile, not on it", so the team's own words on the tile read as
  unapproved. Reproduced in `tests/studio-review-worker.mjs` RV1 before the fix.
- **A correction was a sentence, not an action.** Applying it ran a revise with no scope (the layer the review named was not
  passed), then the page stopped; nothing reviewed the result, so nobody knew whether it worked.
- **The card was a report.** The status was spread across chips, the work sat under three judgement boxes and the scores, the
  element was appended to the text ("in the lower band on band"), and a "ship" over a failing measurement fell through to
  "Needs work: no issue named".

### 64.2 What changed

- **Worker.** `stInspectStage` lists what is ON THE TILE layer by layer with each layer's id (`headline (layer hl): "..."`), the
  post caption apart (`POST CAPTION ... not on the tile`), and asks for the layer id in `element`. `/studio/inspection/apply`
  scopes a design or copy correction to the layers it names (`input.layers`, the same scope as an edit made with the layer
  selected) and answers `asset` and `from` (the version it started from).
- **Page (`CDReview` in `docs/studio.js`, styles in `docs/studio-shell.css`).** One status line (`.st-cd-status`, `role=status`)
  says where the piece stands, including a failing measurement and a ship verdict over one. Under it, **What to fix**: every
  finding a row, most serious first, naming its layer once, with **Select it on the canvas** and, for a layer that carries none
  of the approved words (not headline, support, CTA, a mark, locked or hidden), **Hide it (free)**: a layout version, no render,
  no model call. Then **the correction it offers**: editable, its changes, keeps and cost, and **Apply the correction and review
  the result** (on by default, one more call, stated): the correction lands as a new version, the composed tile is reviewed by
  itself, and a correction answered with a question or options is said to have changed nothing (with a link to the
  conversation). A second review reads against the first (`.st-cd-delta`: before, now, Compare). The three judgements, the
  verdict chips, scores (in view), the words it read, the note and the diagnostics follow. A render's own review, queued by the
  worker, is not run twice.

### 64.3 Evidence

`tests/studio-review-worker.mjs` (3) and `tests/studio-cdreview-browser.mjs` (4) fail on `1d05835` (0 of 3, 1 of 4) and pass
now. The suites that read the card pass: `studio-browser` (26), `studio-journey-browser` (9), `studio-s9`, `-s10`, `-s18` (14),
`-s19` (16, the element now reads "layer support"), `-s23g` (8), `-s25` (6).

### 64.4 Not done, and why

- Not seen against the live worker or a real model: whether the reviewer now names layer ids reliably is a model behaviour the
  mocks cannot prove. An element it names that the version does not have is still dropped (S19).
- A finding about the approved words' own layers offers no free fix: hiding them would hide approved copy. The correction, Fix
  layout or the canvas are the routes.

## 65. Fix layout that does the work (page `?v=r49`, worker unchanged at p76; 25 November 2026)

From the owner's screenshot of an AEP Instagram portrait: the call to action and the source line collided in the lower band;
Fix layout (and Fix automatically in Checks, the same function) answered "Geometry alone cannot fit the words without going
under the readable minimum (collision (cta, source)). Shorter copy for the headline (about 27 characters instead of 36) would
fit ... Nothing was saved", while the same strip said Layout variations, 9 of 9 pass.

### 65.1 What was wrong

- **The advice named the wrong words.** The copy to shorten was the longest text anywhere on the tile, not one of the layers that
  still blocked, so a collision in the band was blamed on the headline.
- **The repair had no move for a block that cannot be restacked where it is.** Its steps fit boxes, restack a column, lift
  blocks off the safe area and refit panels; a small block (a button) in a full band had nowhere to go inside that column.
- **The island stopped at the repair's verdict** although passing arrangements of the same words were already computed.
  Reproduced in `tests/studio-fixlayout-browser.mjs` (a band holding the source paragraphs, a large headline, a button in the
  band) and `tests/studio-fixlayout-island-browser.mjs` before the fix.

### 65.2 What changed

- **`repair()`** (`docs/studio-render.js`): the copy it suggests shortening is one of the layers that still block. A new last
  step moves the smaller block of a remaining collision, whole (words, size and width unchanged), to the nearest free place on
  the stage - its own column first, then anywhere inside the safe area, clear of every other word and mark by a margin - and
  keeps the move only when the complete validation then has less blocking and nothing new; never a locked or hidden layer, never
  a mark. The step is named on the version ("moved the cta out of the way of the caption, to the nearest free place ...").
- **`STRender.nearestVariant(layout, list)`**: the passing arrangement nearest to a layout (how far each shared layer moved and
  resized, a large step for a layer shown or hidden differently or missing); never the type-only arrangement on a tile with a
  photograph, never one that moves a locked layer; null when none passes.
- **Fix layout in the Studio** (`repairLayout` in `docs/studio.js`): when the repair still leaves a layout blocker (not imagery
  still to come or a mark that did not load) and the layout is not locked, it uses the nearest passing arrangement - validated
  again on the page's images and fonts - saved as a layout version "layout variation: <name>, chosen by Fix layout: no move inside
  the arrangement cleared <what>", no render, the words unchanged, with Undo fix and the measured check that follows every fix.
  With nothing passing, nothing is saved and the panel says so.

### 65.3 Evidence

`tests/studio-fixlayout-browser.mjs` (17) and `tests/studio-fixlayout-island-browser.mjs` (3) fail on `371abfd` and pass now. The
suites that exercise the repair pass: `studio-layout-browser` (211), `studio-marks-browser` (50), `studio-typeset-browser` (27),
`studio-scene-browser` (20), `studio-framing-browser` (17), `studio-s24-browser` (15), `studio-compose-test` (14),
`studio-s21-browser` (12), `studio-s11-browser` (11), `studio-editor-browser` (6).

### 65.4 Not done, and why

- The live tile's own layout was not read from this sandbox; the reconstruction reproduces the same verdict and the same 9 of 9.
- When a block outgrows the band it sits on, the older restack still lifts it above the band with a backing plate rather than
  growing the band; a designer may prefer the band grown. Not changed here.
- The nearest arrangement can still be a large change to a tile (every variation draws its own panel); it is used only when no
  move inside the current arrangement clears what blocks, and Undo fix and Compare are one press away.

## 66. The testing feedback of 18 November (page `?v=r53`, worker unchanged at p76; 25 November 2026)

Laura tested the Studio on 18 November and filed eight tasks in ClickUp ("Axiom Bug and Change Request Tracking"). On
25 November she asked for an ETA in the testers' Slack group. Each item, what it was, and what was done. Every fix is in the page
only; `tests/studio-laura-browser.mjs` (8) failed on `a4d053b` (seven of eight) and passes now.

| Task | What she saw | Cause | Done |
|---|---|---|---|
| New Project - correct the formatting | campaign names ran out of the client card into the next | the chips are `nowrap` and the card did not clip | the card clips, each campaign chip is cut short with an ellipsis, the full name on hover (LF1) |
| (same task) clients should not see other clients | every client listed | an agency key sees every client by design | not a code change: give a client a scoped guest link (`tools/guest-link.py add NAME --ns <client>`, S31); it lists only that client |
| New Project > Brief types | "Start With Axiom" unclear; too many fields | eight starting points, three of them (brief, situation, article) were the same text box | five: Paste or type, Add a link, Upload a file or screenshot, From a campaign, From Axiom's monitoring (LF2); the Express build (s.62) is the shorter path |
| New project > Scrolling | Add on a monitoring row did nothing visible | the tray it filled is below the list | the row reads Added (disabled), the new tray item scrolls into view, the status line says "Added to the brief: ..." (LF3) |
| Production | the language, and "Gemini" named | the cards described the mechanism | plain words, no model named, half the length; the intake and direction chips say "Full AI creative" (LF4) |
| Create > Navigation | after the image landed, the next action was at the top | the Board carried no action | every Board card names its next step ("Next: ..."); a sticky bar at the foot of the Board carries the action (Continue to Review, or open the piece that blocks); a Full AI piece reads "words not read back", never "not validated" (LF5) |
| Creative Partner | "do we have to review all of these to make one tile?" | - | it is optional: its introduction now says so (LF7); a piece is approved without it unless it is a Full AI creative, whose painted words must be read back |
| Can't move on to finalise the tile | after Regenerate, Review sent her to Copy, where nothing was left to do | Review's lock pointed at the first earlier step not complete (Copy, while other pieces were not ready), not at what blocks (the read-back, in Create) | the lock goes to Create whenever Create is open, and for a Full AI creative says how: Review in the Creative Partner, or regenerate, or make an editable copy (free) to fix the words (LF6). A Full AI creative's words stay not editable as layers by design; the editable copy is the way |
| Need a quicker function | too many steps for one tile | - | the Express build (p74, s.62): Brief, Make, Ship |

The full gate on this work: 242 of 245 harnesses passed (Firefox and WebKit parts skipped where not installed); the three that
failed (`studio-modes-browser`, `studio-s15-browser`, `studio-s23i-browser`) asserted the old wording - "editable", "Gemini
finished", "redraws what it is shown" - and were brought to the plain wording in r51 to r53 (the Editable card keeps "the exact
words, the logo from its file"), each passing when run again. r50 went live before the gate finished, at the owner's word.

Not verified: the live worker and real rows; the wording was not shown to Laura before it shipped.

### 66.1 Express asks Editable or Full AI (page `?v=r54`, worker unchanged at p76; 25 November 2026)

Laura, after r50: an Express project never offered the choice between an editable creative and a full AI one. Choosing a
direction wrote the copy and opened the canvas directly, and the route to Create skipped the Board where the detailed build asks.
Now an Express project whose pieces have no mode chosen and no imagery lands on the Board with the two production modes
(`chooseExpress`, `goStage('design')` in `docs/studio.js`); nothing is generated until the person presses, and a piece still
opens on the canvas from the Board. `tests/studio-express-browser.mjs` EB3 failed on `4133506` and passes now (6 of 6).

### 66.2 The canvas asks too (page `?v=r55`; 25 November 2026)

After r54 Laura still saw no choice: the canvas can be reached by routes that skip the Board (a direction chosen on a project
that already had copy, the Make steps, a piece opened from the rail). Now the canvas itself shows the two production modes above
the artwork while a guided project has no mode chosen, no imagery, and no render running (`modeAsk` in `docs/studio.js`); the
Board's chooser no longer hides after a failed or cancelled render. `tests/studio-express-browser.mjs` EB3 checks the canvas.

### 66.3 Five options a press (build `2026-11-25.studio-p77`, page `?v=r55`; 25 November 2026)

The team: "we need more than 4 options ... 5". A Full AI creative can be painted five ways in one press (`POST
/studio/finished/regenerate {variations: 2-5}`, `stFinishedVariations`; each painting told a different visual approach; the first to
land is current and read back, the others filed beside it as versions, picked in the Finished panel as a free restore). Directions
default to five (one to eight), the art direction stage and the brief analysis propose five, and the answer budgets scale with the
count. After a high-effort review of the change: a run whose every painting failed is not handed back on the next press (the next
attempt gets its own keys); only a change of the image, or a restore, after the run was queued makes the remaining paintings
branches, so a caption edit no longer hides them all and a restored pick is never painted over; the replanning call and the small
asks keep the earlier token floors (7,000 for directions, 14,000 for concepts); the Studio's and the action registry's words say
five. Harnesses: `tests/studio-variations-worker.mjs` (11), `tests/studio-analyse-five-worker.mjs` (2),
`tests/studio-variations-browser.mjs` (not run in the build sandbox, which refuses local ports).

## 67. Images always from Nano Banana Pro (build `2026-11-26.studio-p78`, page unchanged; 26 November 2026)

The owner's instruction, 26 November 2026: "let's always use pro". Every image the Studio and Ad Lab ask for comes from
`gemini-3-pro-image` (Nano Banana Pro), the model Google positions for professional assets and exact text. Until p77 a busy
or refusing Pro was quietly replaced by `gemini-3.1-flash-image`, then `gemini-2.5-flash-image`, and a tile could be painted by
a weaker model (the version's History named it, but nothing stopped it).

- `ST_IMAGE_CHAIN` is `['gemini-3-pro-image']`. With one model in the chain it may use every request the job has
  (`stImagePolicy`: `triesPerModel` defaults to `requestsPerJob`, 4; `perAttempt` 2): two at once, two more on the job's next
  attempt, which gives a busy spell time to pass. The vars `STUDIO_IMAGE_REQUESTS`, `STUDIO_IMAGE_TRIES_PER_MODEL` and
  `STUDIO_IMAGE_PER_ATTEMPT` still bound it.
- A render that still has no image fails with the reason and says that images come from Pro only and no other model was used;
  a refusal (400, 403, 404) fails at once. A job or a request body naming another model gets Pro (`modelRefused`, as before).
- `GET /studio/capabilities` lists `fallbacks: []` for `render` and `finished`; `/studio/budget` publishes `chain: [Pro]`.
- An edit of an image another model made before p78 still attaches the current image instead of replaying that model's
  conversation to Pro.
- Considered and not taken: Nano Banana 2.1 (`gemini-nano-banana-2.1`, October 2026) as the fallback. It is faster and cheaper,
  but Pro remains the stronger model for dense text and brand marks, and the owner chose Pro every time.

Cost: Pro is the dearest image model; with no fallback, a busy Pro now costs time (and a failed render to retry), never a
cheaper image. Harness: `tests/studio-pro-only-worker.mjs` (5; four failed on `bd6703b`). The tests that assumed a fallback
(`studio-p7`, `-p8`, `-s23`, `-s24`, `-rc-security`, `studio-worker`) now hold the new rule.

## 68. A large render is reviewed from a smaller copy (build `2026-11-26.studio-p79`, page unchanged; 26 November 2026)

The owner's report, 26 November 2026, on a Full AI creative painted by Nano Banana Pro: "The inspect step failed no_image:
nothing rendered to inspect (not retried)" - "got this error but the image rendered". The image was on file. The review shows a
model at most 4.5 MB, and Pro's 2K and 4K PNGs are often larger, so `stVersionImage` dropped the file as if nothing had
rendered; the decoder also refused anything over six million pixels.

- `stModelImage(buf, side)` makes a copy for the model only: box-averaged while it is decoded to at most 1024 px on its long
  side (`stPngDecode(buf, {box, maxPx})`; a plain PNG is read row by row as it is inflated, so a 4K raster is never held whole,
  and the bomb guard still stops at the stated size), flattened onto white and written as an RGB PNG (`stPngEncodeRgb`). The
  file on record is never changed; the job's log says a smaller copy was shown and its size.
- Used by `stVersionImage` (the review's imagery, and the current image an edit attaches) and by the review's read of the
  composed export. A JPEG over the limit is still described, not shown, and says so.

Harness: `tests/studio-bigimage-worker.mjs` (3; BI1 and BI2 failed on p78).

## 69. No LIKE pattern past D1's 50 bytes (build `2026-11-26.studio-p79`, page unchanged; 26 November 2026)

The owner's report, 26 November 2026, pressing Generate 5 variations on a Full AI creative: "The regeneration did not start
D1_ERROR: LIKE or GLOB pattern too complex: SQLITE_ERROR". D1 refuses a LIKE or GLOB pattern longer than 50 bytes. The run's
check for earlier attempts matched job keys by prefix (`<project>|vars:<asset>:<version>:<run>:<attempt>:%`, 71 bytes), and the
same shape was in Generate imagery's attempt check and the withdrawal of a recorded verdict by title. SQLite's own limit is
50,000 bytes, so no harness saw it.

- Key and text prefixes are compared whole (`substr(col, 1, ?) = ?`), never with LIKE.
- A search phrase is cut to what fits (`likeFit`, inside `arcLike` and the MP, desk-term and term-preview searches): it finds
  every row the whole phrase would, and a few more.
- `tests/d1lite.mjs` refuses a bound or literal LIKE or GLOB pattern over 50 bytes (`likeMax`), as D1 does, so every harness
  now holds the worker to it. `tests/d1-like-limit-worker.mjs` (2); `studio-variations-worker` failed seven cases on the
  stricter fixture before the fix.

## 70. Full AI from a plan with no text elements, and Full AI in Client review (build `2026-12-09.studio-p81`, page `?v=r56`; 9 December 2026)

Two reports from the owner on the day of the team's first walkthrough, both on a Full AI creative in an Express project on MCA.

### 70.1 A full-artwork plan that places no text elements is still painted

"0 pieces in production (full AI creative) 0 renders queued at 2K. Not queued: Instagram portrait (it has no composition to brief
the painting from)." The copy step accepts a plan whose approach is `artwork` and whose elements hold no text (the words are
painted), and files a version with mode `artwork` and no text layer. `stProduction` in finished mode refused any piece with no
text layer, though the painting is briefed from the version's words and the plan's concept (`stFinishedPromptParts`), not from
where text layers sit. Both builds shared the gap.

- A piece whose layout approach is `artwork` and which has a headline, a support line or a call to action is queued. A piece
  with no text layer and no words is still refused with the same sentence.
- Harness: `tests/studio-express-worker.mjs` X9 (failed with the owner's exact sentence before the fix). The owner deployed this
  part the same morning from the working tree (revision `b018e8abd1ec-dirty`, build still stamped p80; commit `cc541e6`).

### 70.2 A Full AI creative can go in front of a client

"I cannot click on share with the client generate link." In Client review the piece read "not validated yet - open it so the
Studio measures it" and its box could not be ticked, so Create the link stayed off. The page asked for a passing technical
validation and so did the worker (`stReviewable`), and a finished creative never has one: its validation is `not_applicable`.
Approval and delivery already used the reading back of the painted words and mark (`readiness.production`); Client review had
not been given that rule, so no Full AI piece could ever be shared.

- `stReviewable`: a version with mode `finished` is reviewable when its bitmap is on file, the inspection has read every
  painted word and the mark back (`readiness.production`, the rule the export uses) and the file is one this project owns. The
  client is served that bitmap (`kind: 'finished'`). Not painted yet, or not read back, is refused with that reason; an open
  link shows the piece as being revised when a new painting has not been read back.
- The page's Client review form follows the same rule. A Full AI piece that cannot be chosen says "not generated yet" or
  "painted words and mark not read back yet - open it and press Review in the Creative Partner (1 model call)".
- `PAGE_NEEDS_BUILD` is 81: on an older worker the page would offer a piece the worker refuses.
- A client's approval through the link still needs the agency's copy and design approvals standing on that version, as before.

Harness: `tests/studio-s2-worker.mjs` (9; the client-review case failed with "not validated" before the fix),
`tests/studio-express-worker.mjs` X9 (the not-painted-yet refusal), `tests/studio-express-browser.mjs` EB7 (failed on the old
hint before the page fix). **Not verified:** the live worker and a real painting; the moment before a painting lands is held
in the worker harness only, because an open page runs the queued render itself.

### 70.3 Editable means live words

Found reading the code before the team's second walkthrough. In an Express project whose plan is a full artwork, pressing
Editable creative queued a render with `approach: 'artwork'`: the words were painted into the bitmap and marked baked, so the
"editable" piece had nothing to edit. The canvas's own Generate the imagery did the same through a bare render job.

- `stEditableFromArtwork`: before any render, an unpainted `artwork` version of a guided project is filed again as a
  `composition` from the same plan with the approach set to `editable` (the house composition when the plan places no text):
  live type, the mark from its file, `context.convertedFrom` naming the version it came from. Only the background is rendered.
- All three routes go through it: `/studio/production` in editable mode, `/studio/imagery`, and a bare `render` on
  `/studio/job` (answered with `relaid: true`). A failure answers `relayout_failed` (409) and queues nothing.
- A painted artwork version is left as it is: nothing a person has already seen is replaced.

Harness: `tests/studio-express-worker.mjs` X10, X11.

### 70.4 A Full AI creative is approved only once it has been read

Three dead ends on one piece: Approve design could be pressed while the painting was still queued; a Review could be asked of
a painting that did not exist; and after a failed read-back the page offered "Approve anyway", which recorded an approval the
export then refused.

- `/studio/approve` (design) on a `finished` version with no bitmap answers `not_painted` (409). With a bitmap whose words and
  mark have not been read back as approved, `acknowledgeInspection` no longer stands in for the reading: it answers
  `finished_unverified` (409) and names the three ways on: Review again, Regenerate, or Switch to Editable. Nothing is recorded.
- An `inspect` job on an unpainted finished version answers `not_painted` (409) and queues nothing.
- The page's Approve design button is off with the reason in its title until the reading stands (`finWaits`), and the
  "Approve anyway" offer is not shown for a finished creative.
- **A product decision the owner can reverse:** a person can no longer approve a Full AI creative over a failed reading. The
  export has always refused such a piece, so the old approval led nowhere.

Harness: `tests/studio-s2-worker.mjs`, `tests/studio-modes-browser.mjs`.

### 70.5 Several people in the Studio at once: who is here, and their changes arriving

Asked for by the owner for the team's testing: separate sign-ins, and a way to see who is using the Studio now.

- **Sign-ins are the ones that exist.** A roster key (`AXIOM_KEYS`) or a tester link (`AXIOM_GUEST_KEYS`, made with
  `tools/guest-link.py`) is one person. `/auth/me` and `/studio/status` now answer the name on the sign-in, and the header
  shows it.
- **Who is here.** D1 `studio_presence`, one row per sign-in (`pid`), written by `GET /studio/here?ns=&project=&stage=&asset=`.
  The page calls it every 25 seconds while its tab is on screen, on focus, and with `leave=1` when the tab closes. A row older
  than 90 seconds (`ST_HERE_WINDOW`) is not answered. The answer lists the other people: name, role, whether a tester link,
  client, project title, stage, and an opaque id (never the key or its hash). A tester link scoped to a client is told only
  about people in that client; a sign-in with no key is not recorded.
- **The header** shows your own initials and, beside them, the people here: faces in the library, only the people in the open
  project inside a project (ringed), the rest as a count; a laptop-width header (under 1340 px) keeps the count alone, a project header under 1100 px your
  initials with a dot when someone else is here, and under 900 px a project header leaves it to the library (S30: the
  project's name keeps its room). The list under it names
  each person, what their sign-in may do, and where they are, with Open for a colleague's project in the same client. A library
  row shows who has that project open.
- **Their changes arrive.** `stStamp(project)` is one string from one statement: the project's revision, its assets, events
  and sources (what a person changes), then its jobs (which move by themselves while a render runs). `/studio/get` carries it
  and `/studio/here` answers the current one for the project named; when it differs from the one the page holds, the page
  reads the project again (once per stamp). It says "Updated · also here: names" only when the person parts moved and this
  page wrote nothing since its last heartbeat: your own save, and a running render, are read again quietly. Nothing is
  merged: a save over a colleague's newer revision is still refused by the revision check, as before.
- Opening a project is one query dearer for the stamp: the budget in `tests/studio-p50-worker.mjs` Q1 is 10 plus 10 an asset.
- The stage navigator shares the header by what each name needs (`flex: 1 1 auto` above 1180px): with equal shares
  "03 Direction" ran into "04 Copy" once anything else took room. Under 1340px a project header drops the "left today" suffix.
- `PAGE_NEEDS_BUILD` stays 81: the page needs `/studio/here`.
- **Capacity is unchanged and is the owner's to set:** the team's day is `STUDIO_DAILY_CALLS` (200) and
  `STUDIO_DAILY_IMAGES` (60); a person's is 120 calls and 40 images, a tester link's 40 and 12.

Harness: `tests/studio-here-worker.mjs` (8), `tests/studio-here-browser.mjs` (HB1 to HB5, HB4b). **Not verified:** two real browsers
against the live worker; the timing of the 25-second heartbeat under a real network.

### 70.6 Smaller fixes of the same day

- **One painting at a time.** `/studio/finished/regenerate` while a render of that piece is queued or running answers
  `render_in_flight` (409) unless it is the same request again, which is answered with the same job. Two people regenerating
  one piece no longer paint it twice.
- **Express speaks its own stages.** The reason Ship is locked on an unread Full AI piece names Make and asks for no copy
  approval; the page's "open it in Create" wording says Make in an Express project (`createWord`).

Harness: `tests/studio-s2-worker.mjs`, `tests/studio-express-worker.mjs` X9, `tests/studio-express-browser.mjs` EB7.

### 70.7 What a click-through of both builds found

A subagent walked five paths in the browser fixture (Express Editable, Express Full AI, Detailed, a read-only key, and
light/dark at two widths; providers mocked). No page error and no failed Studio request. Fixed from its list:

- **The stage head never cuts a step or a view off.** With the Creative Partner open at 1440 wide, Make's steps read
  "Direction / Word", its views "Board 3 / Rec", and Deliver's Approve/Deliver switch was 8 pixels wide beside the download
  link, so there was no visible way back to Approve. The steps and views now keep the width their words need and the actions
  move to a second line when the row is short (`studio-shell.css`, the last rule). EB8, at 1440, 1280 and 1120.
  The head's gaps and view tabs are a little tighter so a head a few pixels short stays one line (S32: at most 180 px tall
  at 1366 x 768).
- **Review waits for the painting.** The Creative Partner's Review button is off, with the reason, while a Full AI creative
  has not been painted (`unpainted`); the worker refuses the job as well (s.70.4). Before, it failed with "no_image" and left
  a failed job on the project. `tests/studio-modes-browser.mjs`, with the render held.
- **While renders run the Board says so**: "1 piece is being painted. Each painting lands here when it is ready..." instead of
  "1 composition waiting for imagery ... copy marked ready".
- **What the client writes shows in Ship without leaving it.** Client review reads its links and comments again when the
  project's stamp moves (a client comment or decision is an event), so it arrives with the next heartbeat or when the window
  is looked at again. EB7b.
- **Express names its own stages on the Board too**: "Ready for Ship", "Continue to Ship", "Next: approve it in Ship",
  "check the words in Words", "only a person approves, in Ship" (`reviewWord`, `copyWord`).

Left as found, none of them blocking: the notice "n pieces in production ... renders queued" stays until dismissed; Undo is off
after a Text-panel headline edit or "Use this layout"; after Generate 5 variations the Creative Partner names the newest
version while the canvas shows the one in use; Switch to Editable adds a piece whose imagery is still to be generated, so the
counts read one more; a Detailed project's locked Review says "in Design" where the stage is called Create; the read-only
view explains itself thinly; Light/Dark is offered in the library only.

### 70.8 An image provider that stays down is called an outage, with a Retry

Images come from one model. When it answers 503 (or 429, or nothing) until the policy is used up, the render ends with its
last status and "it has refused or been tried as often as the policy allows (not retried)". The page read "refus" and "not
retried" in that sentence, so it said **"The model declined this request. Reword the instruction or brief"** and offered no
Retry: wrong on both counts, and what a team would see on a day the provider is overloaded. It now says "The image provider
kept failing ... Your work is kept" with **Retry render** (`explain` and the job notice in `studio.js`; the worker's message is
unchanged). `tests/studio-journey-browser.mjs` step 6 had been failing on this since images moved to one model (it failed the
same way on `cc541e6`); its attempt count now follows the one-model policy (two attempts of two requests, as
`tests/studio-worker.mjs` has it).

## 71. Client review tells the team: Slack, the client's Google Sheet, and a one-press share (build `2026-12-14.studio-p82`, page `?v=r57`; 14 December 2026)

The owner, after the team's first week: "go through the creative studio client sharing process and create a system to send
notifications on slack regarding the changes requested by the client. Also make the sharing with clients much easier with
better U.I. Also connect it to a google sheet in this format" (the MCA content calendar: a tab a phase, a column a post, rows
for the copy, the client's approval, their suggested changes, the updated copy, the imagery and its approval).

Three decisions were the owner's: the Studio fills the sheet and the client still reviews through the link (one-way; the sheet
is the running record); a new spreadsheet per client, connected once (the live MCA calendar is not touched); Slack hears every
change request, comment and approval, not a link being opened.

### 71.1 What was there

Client review (s.11, build p11) made a private link per review and showed the client's comments in the project. The team learned
of a reply only by opening that project. The form sat behind a button, started with nothing ticked, and the made link was a bare
field. Nothing left the Studio.

### 71.2 Slack

- A comment, a change request or an approval through a link sends one message: what happened, the name the client gave, the
  client and project, the piece with its channel and version, the link's label, whether a point on the image was marked, the
  client's words quoted, and a link that opens the project at Client review (`stReviewTell`). The client's words are escaped
  (`stSlackEsc`), so a reply cannot inject a mention or a link.
- It is sent after the answer (`ctx.waitUntil`), so Slack being slow or down never slows or fails what the client did. A message
  that is not delivered leaves a `notify_failed` line in the project's thread.
- Nothing is sent until a hook is connected for the Studio: KV `slack_webhooks` key `studio:<ns>` (one client) or `studio`
  (every client), or env `STUDIO_SLACK_WEBHOOK`. The Den's channels (`<ns>`, `_default`, `SLACK_WEBHOOK_URL`) are never used:
  deploying this build sends nothing anywhere.
- Opening a link, and a reply the worker refuses (a stale version, no name), send nothing.

### 71.3 The client's Google Sheet

- One spreadsheet per client, one tab per Studio project, one column per shared piece, the calendar's row labels down column A
  from row 3 (`ST_SHEET_ROWS`): Creative, Status, Platform, Post Copy - Suggestion, Link:, Copy approved/Not approved - Client:,
  Suggested changes if not approved - Client:, Updated Copy - Curious Minds:, Content Link, Updated copy approved/Not approved -
  Client:, Imagery - Curious Minds, Imagery approved/Not approved - Client:, Comments or Suggested changes if not approved -
  Client:, Studio reference.
- "Post Copy - Suggestion" is the copy of the version first shared (D1 `studio_sheet_first`); "Updated Copy" is the current
  version's once it differs. A decision reads APPROVED, NOT APPROVED or PENDING APPROVAL. A client decides on a version (words
  and picture together), so the copy and imagery approval rows carry the same decision. "Content Link" opens the piece in the
  Studio. Imagery is described in words: the picture itself sits behind the review link and is not embedded.
- `Status` (LIVE / OFF) and `Link:` (the destination) are the team's rows: the Studio never writes them. The calendar's Approval
  Chain, Political Party and Targeting rows are not reproduced; the team may add them below, or add columns of their own, and a
  write leaves both alone (a new piece takes the column after the last one used).
- The worker cannot hold a Google sign-in, so the write goes through a small Apps Script bound to the client's spreadsheet
  (`tools/studio-sheet.gs`, deployed as a web app; its four steps are in its header). The worker posts the project's columns
  (`stSheetPayload`); the script finds the project's tab by a stored id (a renamed tab is still found), writes, and answers the
  tab's address. An optional shared key (`STUDIO_SHEET_KEY` on the worker, script property `STUDIO_KEY`) refuses anyone else's
  post.
- Written when a link is made, when the client replies, when a comment is resolved, when the client opens the link and
  something changed since the last write (`stSheetSig`), and on **Update the sheet now** (`POST /studio/sheet/sync`). The last
  write, its outcome and the tab's address are kept (D1 `studio_sheet_sync`) and shown in Client review. A failed write fails
  nothing else and says the script's own words.
- One-way. The Studio never reads the sheet: a client who types in it changes nothing in the Studio, and the next write
  restores the Studio's cells.

### 71.4 Connecting them

`GET /studio/connections?ns=`, `POST /studio/connections {ns, slack?, sheet?}` (an empty string disconnects),
`POST /studio/connections/test {ns}`. A member of staff does it in Client review, **Connections**; a tester (guest) link is
answered `staff_only` and is not shown the button. An address must be Slack's or Apps Script's own host and shape
(`bad_slack_address`, `bad_sheet_address`), is kept in KV without a TTL, and is never returned or shown again.

### 71.5 Sharing, in the page

Client review reads as one guided round (`ReviewView`, styles in the `p82` block of `studio-shell.css`).

- **The head and the track.** Four steps, Shared, Opened, Feedback, Approved (`reviewRound`): each says what it has to say
  (pieces with the client, views and the last one, how many replies wait for an answer, how many pieces are approved); the one
  the round is at is marked (`aria-current="step"`), and Feedback turns amber while something waits on the team. Under it, three
  counts (approved, need your answer or with changes requested, waiting on the client) and, when something is open, **Answer N
  comments**, which brings the first open comment into view.
- **Nothing shared yet.** An invitation with the three steps of the flow and **Share for review**.
- **The composer** (`aria-label="Share for review"`). A tile per piece: its picture, or for a copy-only piece its opening words
  (`PieceTile`). The ready pieces are ticked; one that is not ready is dashed, says why and opens. **All ready** and **None**.
  The terms are in plain controls: the round's name, how long the link works (7, 14 or 30 days, a radio group) and a switch for
  whether the client may approve. A sentence says what the client will get, with the last whole day the link works, beside
  **Create the link**: the one press.
- **The made link** (`aria-label="New review link"`). The address with **Copy link**, the message that can be sent as it is
  with **Copy message**, **Email it** and **Preview as the client**, and "What happens next": they open it, you hear at once
  (and whether Slack and the sheet are on), you answer here. Preview opens the client page with `&p=1`: the worker reads it with
  `?peek=1` (not counted as an opening, nothing written) and the page turns every reply control off.
- **With the client.** A card per shared piece: its tile, where it stands on its current version (`clientStanding`: not opened
  yet, seen with no reply, comments to answer, changes requested, approved by name, or a new version with no reply yet), a
  four-step history (Shared, Opened, Replied or Changes, Approved) with the time of the latest, and **Answer** when something
  is open.
- **Client replies go to.** A card each for Slack and the Google Sheet: on or off, what it does, the sheet's last write,
  **Open the sheet**, **Update the sheet now**; **Connections** for staff.
- **Links.** A row per link: what it shares, who made it and when, its state and expiry, views, **Withdraw**.
- The panel reads again when the window is looked at. A link `#v=studio&sn=<ns>&sp=<project>[&sa=<piece>]` (what Slack and the
  sheet carry) opens that project at Client review once and leaves the address clean.
- **The client page** (`docs/review.html`). A bar that stays in view with the project and how many pieces are approved; a head
  with the counts (pieces, approved, with changes requested, waiting for you); a card per piece with its number, where it stands
  in its head, the words as a panel, the conversation as a numbered thread, and replies at least 44px tall; "Your comment was
  sent to the agency" (or change request, or approval) once it was; a line of thanks when every piece is approved. It fetches no
  font or script from anywhere, follows the reader's light or dark setting, and keeps to reduced motion.

### 71.6 Test projects

A tester's project is included, so the team can try the whole loop on MCA: its Slack message starts `[TEST]` and its tab is
named `TEST ...`. `STUDIO_NOTIFY_TESTS=0` leaves test projects out of both.

### 71.7 Not verified here, and the owner's steps

(From p84 the sheet side of s.71.4 to s.71.7 is replaced by s.73: one shared script, a sheet's ordinary link, the artwork shown.)

Slack and Google are mocked in every harness: no message has been sent to a real channel and no real spreadsheet has been
written. The Apps Script runs here against a stand-in spreadsheet (`tests/studio-sheet-script-test.mjs`), not in Google. A
Google Workspace that does not allow a web app open to "Anyone" would refuse the worker; the route then needs a service account
instead. The owner's steps, per client: make the spreadsheet, install and deploy the script, make a Slack incoming webhook for
the channel, paste both under Connections, press Send a test.

Harness: `tests/studio-clientnotify-worker.mjs` (9), `tests/studio-sheet-script-test.mjs` (4),
`tests/studio-share-browser.mjs` (7; `SHOT=<folder>` keeps a picture of each state).

---

## 72. Hands Off Our Fuel is its own client; no wind turbines (build `2026-12-14.studio-p82`, 14 December 2026)

Asked by the owner on 14 December 2026: Hands Off Our Fuel and the Minerals Council are two campaigns, Hands Off Our Fuel must
not use the Minerals Council's logo, and no image shows wind turbines.

### 72.1 A campaign becomes a client: `POST /brand/split`

`{from, campaign, to, name?, projects?, carry?, take?, keep?, match?, confirm, reason}` (`brSplit`). A member of staff with a
full key (a guest or tester link gets 403 `staff_only`). A dry run unless `confirm:true` with a `reason`; the dry run answers a
`plan` and writes nothing. Refusals: `missing`, `bad_target`, `unknown_campaign` (404), `target_exists` (409),
`unknown_project`, `unknown_rule`, `reason_required`.

Confirmed, in this order:

1. The campaign's mark files are copied to the new client (`brand/<from>/wordmark/<campaign>...` to `brand/<to>/...`); the first
   client's copies stay.
2. The new kit is written (KV `brand_<to>`): the campaign's name without a trailing bracket, the campaign itself with the same
   id and mark policy, its facts, the banned terms, palette, fonts and platforms. The campaign's wordmark becomes the new
   client's **logo**. The first client's logo, name, voice and rules are not copied (voice and rules only when they do not name
   the first client). The kit records `splitFrom {ns, campaign, at, by, reason}`.
3. The campaign's projects move, ten at a time: mark addresses in every version and draft are rewritten (`stSplitLayout`: the
   wordmark's client becomes the new one; a layer that drew the first client's logo draws the new client's), a design approval
   is re-signed when only the address changed (and lapses when a logo was replaced), then the project, its texts, share links,
   thread, presence and outcomes move, and a `client_moved` event is written. Review links keep working: the client page then
   names the new client.
4. Memory moves: the campaign's reference items, its campaign rules, and client-wide rules that name the campaign and not the
   first client (or are named in `take`). A rule named in `carry` is copied, with why. Everything else stays with the first
   client: its talking points are not the new client's. Recipes, content sets and artworks of the campaign move.
5. The campaign and its facts leave the first client's kit.

It is safe to run again: when the new kit already records this split, the second run only sweeps what was made since. The Mind's
documents are not moved (a Mind is one index per client, and there is no route that re-files a document): they stay in the first
client's Mind. The Den's desks, the Newsroom's topics and the watched sources are not touched.

The owner's tool is `tools/studio-split.py` (`--from --campaign --to`, `--carry`, `--take`, `--keep`, `--match`, `--project`,
then `--confirm --reason`): it prints the plan, with each rule's id under moving, carrying or staying.

### 72.2 The page's client list

`CC_SEED` in `docs/index.html` (`CC_SEED_V=4`) has **Hands Off Our Fuel** (`hoof`) as a client of its own, with the campaign
under it, and the Minerals Council without it. The Studio's own fallback list (`FALLBACK_CLIENTS`) has it too. The page must be
live before the split runs, or the moved projects have no client to be listed under.

### 72.3 No wind turbines

A rule in the client's memory, task `any`, so it reaches the planner, the inspection and all three image prompts
(`stArtPrompt`, `stRegionPrompt`, `stFinishedPrompt`) through `stContext`: "Imagery: never show or suggest wind turbines or wind
farms in any image, photograph, illustration, background or visual direction. Writing about wind energy in copy is not
affected." Written to the Minerals Council's memory on 14 December 2026 (`fmxnch5bayyv7`); the split carries it to Hands Off Our
Fuel when it is named in `--carry`. `tools/studio-teach.py` (`--ns --rule --task --campaign`, `--list`, then
`--confirm --reason`) writes a rule through `/brand/teach` and refuses one already in force.

### 72.4 Not verified here

`/brand/split` has run only in the harness: not against live data, where the number of versions, the file listing's paging and
the database's limits are larger than any test. Run the dry run first and read the plan. Harness:
`tests/studio-clientsplit-worker.mjs` (6), `tests/studio-imagery-rule-worker.mjs` (4).

### 72.5 The split on live, and a wrong line in its dry run (build `2026-12-14.studio-p83`, 14 December 2026)

The owner ran the split on live on 14 December 2026 after p82 and page r57 were live: 14 projects moved (92 versions had a mark
address moved, 2 approvals kept, 3 drafts), 6 mark files copied, 2 brand items, 4 campaign rules, 4 client-wide rules carried.
Five versions carried the first client's logo and lost their design approval, as designed. `tools/studio-identity.py --ns hoof`
then answered a client logo on file and the wordmark policy; `--ns mca` no longer listed the campaign. That closes the first
half of 72.4: the split has now run once against live data.

- **Symptom.** A dry run made after the split printed "NO wordmark on file - the new client would have no logo".
- **Root cause.** The plan's `marks.becomesLogo` is read from the campaign on the first client's kit. After the split that kit
  no longer holds the campaign, so the answer was false although the new client had its logo. Only the plan's words were
  wrong: a confirmed second run never rewrites the new kit (`if (!ours)`) and copies a mark file only when it is missing.
- **Fix.** The plan carries `marks.hasLogo`, read from the new client's own kit once it exists. `tools/studio-split.py` prints,
  for a client that already exists, "Mark files: copied only if one is missing; the client keeps its own logo" (or that it has
  no logo on file).
- **Test.** `tests/studio-clientsplit-worker.mjs` CS7 (7 in all), which failed before the fix: a dry run after the split
  answers `already` and `marks.hasLogo`, and after three confirmed runs the client's mark is still the wordmark.
- **No page change**: the page stays `?v=r57` and still needs build 82.

---

## 73. The client's review sheet, rebuilt: one shared script, a sheet's ordinary link, the artwork shown (build `2026-12-15.studio-p84`, page `?v=r58`, 15 December 2026)

The owner, 15 December 2026, on connecting MCA's sheet the p82 way (a script pasted into each client's spreadsheet): "no i
don't wanna connect it there connect the sheet in the background and also the sheet is empty create a template ... look at
the errors or faults and frustrations regarding the current sheet and create the perfect sheet for us", and then: "i want to
include the artwork that has been created in the creative studio to be shown on Google sheet.. add a link as well as the
actual creative". This section replaces what s.71.4 to s.71.7 say about the sheet. Slack is unchanged.

### 73.1 What was wrong with the content calendar as a review record

Read from the live "MCA x VIC Election - Content Calendar" (read only; it is not touched): no frozen labels or header, so the
row names scroll away; no colour on a decision; five fonts and sizes; merges that differ by tab; labels with stray spaces and
punctuation; empty columns between used ones; a decision with no name or date on it; no view across tabs; an approval-chain
row of tick boxes nobody ticks; "PENDING APPROVAL" printed for copy that does not exist yet; and the artwork pasted in by
hand, or absent. The p82 sheet copied that layout and its labels, so it inherited most of these.

### 73.2 The sheet now

Three kinds of tab, laid out by the script on a blank sheet (`ensure`), one font, frozen panes, hidden gridlines:

- **Overview**: one row for every piece shared with the client, across projects. Columns: Project (links to its tab),
  Artwork (a thumbnail), Creative, Platform, Version, Client decision, Waiting on, Last client reply, By, Latest client
  comment, Shared on, Open (opens the piece in the Studio), then the team's four (Status, Go-live date, Owner, Notes), then
  the Studio reference. Counts across the top: pieces shared, awaiting client, changes to make, approved, live, and when the
  Studio last wrote. A filter on the header row. **Waiting on** says who has the next move: `Client`, `Curious Minds` or
  `No one`, by the decision on the current version.
- **A tab a project**, a copy of that sheet's own **Project template** tab: labels down column A, one column a piece. Sections
  and rows are the worker's `ST_SHEET_LAYOUT`, sent with every write: The piece (Creative, Platform, Shared with the client,
  Status*, Go-live date*), The artwork (Artwork, Artwork version, Client decision on the artwork, Client comments on the
  artwork), Copy (Copy first shown, Client decision on the copy, Changes the client asked for, Updated copy, Client decision
  on the updated copy), Links (Open the artwork, Open in the Creative Studio, Live post link*), Client sign-off (Client lead*,
  Final sign-off*), For the Studio (Studio reference). Rows marked * are the team's (`team: 1`): never sent, never written.
  The team may rename or add sign-off rows in Project template; new projects follow it (MCA's has its own four rows, from the content calendar's approval chain).
- **Guide**: how to read it.

A decision reads `Approved (<name as given>, 12 Dec)`, `Changes requested (<name as given>, 12 Dec)` or `Awaiting client`, coloured green, red
and amber. A row is found by its label in column A, a piece's column by the Studio reference row, a project's tab by stored
metadata (a renamed tab is still found). No section may be named as a row is: the heading is "The artwork", the row "Artwork"
(caught on 15 December before any write: both were "Artwork" and the picture would have gone into the heading row).
The first real piece removes the example tab and rows (`Example - ...`, references `example-...`).

### 73.3 The artwork in the sheet

- The Artwork cell is `=IMAGE("<address>")`, and "Open the artwork" is the same address as a link; the Overview shows it small.
- The address is the worker's own: `GET /sheet/art?a=<piece>&v=<version>&s=<signature>` (`stArtUrl`, `stArtServe`). It needs
  no AXIOM key and no review token, because Google fetches it: the signature (HMAC-SHA256 over piece and version, keyed with
  the sheet connection's key) is the permission. It serves only the export `stReviewable` would show the client, only for the
  version it was signed for (a later version answers 404 through the old address; the next write puts the new one in the
  sheet), and only for a piece that has been in a share. Route policy `token`. The worker learns its own origin from the
  request (`ST_SELF`; `AXIOM_SELF` overrides).
- A copy-only piece says `Copy only: no artwork` and has no artwork link. A piece whose export is not ready says so.
- Not established: whether `IMAGE()` has a size limit that a 1080 x 1350 export meets. Web search found none documented.

### 73.4 Connecting: once for the agency, then a link per client

- **One script for every client** (`tools/studio-sheet.gs`, v2), deployed once as a web app by the Google account that can
  edit the clients' sheets (Execute as: Me; Anyone). Its three steps are in its header. It opens a spreadsheet by id
  (`SpreadsheetApp.openById`), so nothing is installed in a client's sheet.
- **Pairing.** Staff paste the script's `/exec` address once under Connections, "Sheet connection" (`POST
  /studio/connections {ns, hub}`). The worker makes a 48-character key and posts `{v:2, claim}`; an unpaired script keeps it
  (script property `STUDIO_KEY`) and from then on refuses any write without it (`wrong key`), and any other claim (`already
  paired`). To pair again: delete the script property, save the connection again. KV `studio_sheets._hub = {url, key}`.
- **A client** is its sheet's ordinary address (`{ns, sheet: "https://docs.google.com/spreadsheets/d/<id>/..."}`). Before it
  is kept the script opens the sheet and lays it out (`{setup: true}`), so a sheet the script's account cannot edit is said
  at once (`sheet_not_reachable`, 502, "share the sheet ... as someone who can edit"). KV `studio_sheets[<ns>] = <id>`,
  `_titles[<ns>]` its name. `/studio/connections` answers `{slack, sheet, hub, sheetUrl, sheetTitle}`: never the script's
  address or the key. Errors: `bad_hub_address`, `hub_not_paired`, `bad_sheet_address`, `sheet_hub_missing`.
- A value kept by p82 (a per-sheet script address) no longer reads as connected. None was connected on live.
- `STUDIO_SHEET_KEY` is no longer read.

### 73.5 Safety of what is written

Everything the Studio or a client supplies is written as rich text (`setRichTextValue`), never `setValue`: a client comment
that begins with `=` stays words. p82's script used `setValue`, so such a comment could have become a formula in the team's
sheet (no sheet was connected on live). Only an `https://` address with no quote or space becomes a picture or a link.

### 73.6 The page

The client's page (`docs/review.html`) no longer suggests a real person's first name in its name box: the placeholder is "Your name".

Connections: **Google Sheet** takes the sheet's address (a text field; disabled until the sheet connection is set), names
the connected sheet, and offers **Open the sheet** before anything is written; **Sheet connection** is asked once, then shown
as "on, every client" with Replace. The server's own explanation is shown when a save or a test fails.

### 73.7 MCA's sheet

"MCA - Creative Studio review" (the owner's Drive) was laid out by hand through the Sheets connector to this design on 15
December 2026, with four example pieces from the Golden Opportunity calendar, MCA's sign-off rows in its Project
template (from the content calendar's approval chain; the owner had one name taken off the same day), locale en-AU and Sydney time. It is not connected: that waits on the owner's one-time script step. "Hands Off Our
Fuel - Creative Studio review" is blank; the script lays it out when it is connected.

### 73.8 Not verified here, and the owner's steps

- Google is mocked in every harness. `tools/studio-sheet.gs` has run only against the stand-in spreadsheet of
  `tests/studio-sheet-script-test.mjs`: never in Google, so `IMAGE()` showing the worker's artwork, `copyTo` keeping the
  template's formatting and validation, and the script's own layout of a blank sheet are all unseen.
- A Google Workspace that does not allow a web app open to "Anyone" would refuse the worker; the route then needs a service
  account instead.
- The owner's steps, once: deploy the worker (p84) and push the page (r58); make the script and deploy it (header of
  `tools/studio-sheet.gs`); paste its address under Sheet connection. Then per client: paste the sheet's address, press Send
  a test, press Update the sheet now.

Harness: `tests/studio-sheet-script-test.mjs` (7), `tests/studio-clientnotify-worker.mjs` (9),
`tests/studio-s2-worker.mjs` (the artwork address, in its client-review case), `tests/studio-share-browser.mjs` (7; SB5).

---

## 74. House reference pictures: the client's own published work stands in when a project has none (build `2026-12-15.studio-p84`, no page change; 15 December 2026)

Asked by the owner on 15 December 2026: every new creative for a client should look like that client's live work without
anyone adding references to each project, and the words "new AI concept" in a brief switch that off. References belong to one
project (`studio_references`); the artwork memory (`engine_art`) belongs to the client but reached the models as descriptions
only. An artwork flagged as a **house reference** is now also a picture. It ships in build `2026-12-15.studio-p84` with the
review sheet of s.73 (merged on main the same day); the page does not change for it.

### 74.1 The flag

`engine_art.meta.house` is `true` or absent, with `meta.houseSet {by, at}`. No new table or column.

- **At filing.** `POST /engine/artwork {..., meta: {house: true}}`; the answer carries `house: true`. Any other value is not
  stored. `tools/engine-ingest.py <folder> --ns <ns> --kinds artwork --house` files a folder of images flagged.
- **On artwork already on file.** `POST /engine/artwork/house {ns, id | ids[], house: true|false}` (`engineArtworkHouse`), full
  role. Every id is checked before anything is written: `unknown_artwork` (404), `artwork_not_owned` (403, the artwork is
  another client's), `missing_ns`, `missing_id`, `too_many` (over 60), `bad_house`. The answer lists each artwork with
  `changed`, and a `warning` when a flagged artwork is not described yet. A guest link is refused for a live client
  (`guest_live_memory`, `axGuestGuard`), a link scoped to named clients for any other client's artwork (`axScopeGuard`).
- **Reading.** `GET /engine/artworks?ns=&house=1` lists only the house references.
- **Tool.** `tools/studio-house.py --ns <ns> --match "<words in the title>" [--campaign <id>] [--id <artwork id>] [--off]`
  previews, and writes with `--confirm`; `--list` reads the house references now.

### 74.2 What a project is given

In `stRefBundle`, after the project's own references: while a picture slot is free (the stage's limit, 2 at the brief stages,
unchanged), the slot is filled from `stHouseArt` - flagged and described artwork of **this campaign first, then artwork filed
without a campaign, never another campaign's**, newest first. A project with no campaign is offered only the client-wide ones.
Each picture is read from R2 by `stRefImage`, under the same 4.5 MB limit as every reference picture; one that is missing or
too large is skipped and the next stands in. An artwork whose description starts `[not yet described]` is not used.

- A project's own references always come first and are never displaced: two of its own means no house picture.
- A house picture is a reference row of purpose `house` (stance respect, never a constraint), so it is not placement
  evidence and is not read as an approved design. Its text is the catalogue description.
- **The pack** (`stReferencePack`) lists them under "HOUSE REFERENCES - THE CLIENT'S OWN PUBLISHED WORK ...", after the
  project's groups and before "AVOID", each as `[artwork id] title (house; from the client's artwork memory, campaign x) -
  description [attached as an image]`. The record gains `house: [{id, name, campaign}]` and `groups.house`.
- **The manifest** ("What informed this creative?") names them in `references.attached` (purpose `house`) and in
  `references.house`; `stUsed` names them from the pack record.
- **The image model.** A plan may name a house reference's artwork id on a region. `stRefsForGemini` resolves an id that is
  not one of the project's references through `stHouseRef`: this client's flagged artwork only, of this campaign or none
  (another campaign's is listed among the excluded references with the reason), sent with the role "house reference ... start
  from its look, never copy its words, figures or claims".
- The team's choice still decides: reference mode `none` or `chosen` leaves the house pictures out, and the manifest's omitted
  list says so, as for any reference.
- `stSuggestFingerprint` includes which house references are on offer, so suggestions go stale when they change.

**A client with no flagged artwork is unchanged**: the same text, the same pack record (no `house` key, no `groups.house`), the
same manifest and the same fingerprint as before this change.

### 74.3 A new AI concept gets none

`stNewConcept(project)` answers `field` when the brief has `look: 'new'`, `words` when the project title or the brief's text
(the five brief fields, the requirement items, the topics) says "new AI concept", "new creative direction" / "fresh creative
direction", or "totally | completely | entirely | wholly new | fresh creative | concept | direction | look | design | idea".
`look: 'house'` answers the question whatever the words say. `stBriefNorm` keeps `look` only as `new` or `house`. **The page
has no control for `look` yet**: only the brief's words set it from the page.

When it applies, no house picture is attached to any model call, the pack ends with "NEW CONCEPT: the brief asks for a new
creative direction, so the client's house reference pictures (n on file) are not attached ...", the manifest's `omitted` list
carries `house reference pictures` with the reason (set on the brief, or in its words), and `stRefsForGemini` refuses a house
reference a plan names. The project's own references are not affected.

### 74.4 Readiness

`brandWorkspace` answers `house {n, items}` for the scope (the campaign's and the client-wide ones; described only) and marks
those artworks `house: true`. In `brReadiness`, when the scope has no brand or approved reference on any project but has house
references, `no_approved_reference` is not raised as a gap: it is answered under a new `covered` list, `{code, by: 'house', n,
text}`, which says the house references stand in as the pictures. `GET /brand/inventory` carries `covered`, and its `artwork`
entry says how many are house references. `placement_unobserved` still stands: where the mark sits is learned only from
approved references.

### 74.5 Not verified here

- Nothing here has run on live: not the flag route, not D1's `json_extract(meta,'$.house')=1` against a JSON `true` (it holds
  in the harness's SQLite), and no real model has been shown a house picture.
- What the pictures do to the output is not measured. Two pictures at the brief stages is the existing limit, not a tested
  choice for this use.
- The page shows none of this: no badge on a house reference in Brand memory, no `covered` line, no `look` control.
- The describer was mocked; the 4.5 MB limit is exercised by the existing reference tests, not again here.

Harness: `tests/studio-house-refs-worker.mjs` (9), `tests/studio-house-test.py` (10), `tests/engine-ingest-test.py` (25).

### 74.6 After the deploy

1. `python3 tools/studio-house.py --ns mca --match "Live Meta ad" --key $AXIOM_KEY` and read the preview, then `--confirm`.
   Run `--list` afterwards. Artwork still `[not yet described]` is flagged but not attached until
   `POST /engine/artwork/describe` has filled it in.
2. Where a full-size copy of a published piece exists, file it (`engine-ingest.py ... --house`) and take the flag off the
   small Ad Library copy (`--id <id> --off`): the newest of a campaign is attached first, but both would be on offer.
3. Check one project: `GET /studio/get?id=` then a brief run, and read "What informed this creative?" for the house ids.

---

## 75. The Connections boxes are not password boxes; the sheet's first live run (page `?v=r59`, no worker change; 15 December 2026)

### 75.1 The sheet script in real Google

On 15 December 2026 the shared script of s.73 was set up for the first time: a project "Creative Studio sheets" in the owner's
Google account, deployed as a web app (Execute as: Me, Who has access: Anyone; the Workspace offered "Anyone"), authorised by
the owner. Pairing from Connections worked ("Sheet connection on, every client"), MCA's sheet connected by its ordinary
address and was named back, "Send a test" answered "the connection opened the sheet", and "Update the sheet now" on a project
with one shared piece made that project's tab from the template and its Overview row, and removed the hand-made examples.

Not seen yet:
- **The artwork as a picture.** The one piece written was not reviewable (its current version had not passed its checks), so
  its cell reads "The artwork is not ready to show yet". Whether `IMAGE()` loads `/sheet/art` is still unproven.
- **"Shared with the client"** was blank for that piece although its link was made on 5 October (and has since expired). Not
  looked into.
- Test projects are skipped by `stSheetSync`, so a tester's shared piece cannot be used to try the sheet.

### 75.2 The fault

The Slack and Sheet connection boxes were `type="password"` so an address would not sit readable on a shared screen. Chrome's
password manager treats any password box as somewhere to put a saved password: it filled the Slack box when the panel opened,
and again when the Google Sheet box beside it was typed in. A Save then sent that saved password to the worker as the Slack
address. The worker refused it (`bad_slack_address`) and stored nothing, but it should never have left the page, and the Save
it rode on was lost.

### 75.3 The change (page only)

- Both boxes are `type="text"` with class `st-secret`, masked by `-webkit-text-security: disc` while they hold anything, and
  marked for password managers to skip (`autocomplete="off"`, `data-1p-ignore`, `data-lpignore`, `data-bwignore`,
  `data-form-type="other"`).
- `connNotAddress` in `docs/studio.js`: before Save sends anything, a Slack value that does not start
  `https://hooks.slack.com/`, a sheet connection that does not start `https://script.google.com/`, or a sheet that is neither
  a `https://docs.google.com/` address nor a bare sheet id, is refused in the page with the usual explanation ending "Nothing
  was sent." The worker still decides whether an address of the right kind is a good one.
- The page moves to `?v=r59`; it still needs build 84.

Harness: `tests/studio-share-browser.mjs` SB4 (not a password box, marked to be skipped, still masked, what is not an address
is never sent) and SB5 (the sheet connection box).

---

## 76. A Full AI piece is drawn as the picture that was painted; a picture's correction stays with that picture (build `2026-12-15.studio-p85`, page `?v=r60`; 15 December 2026)

### 76.1 The report

A Full AI, Express build piece (MCA, Careers in mining, Facebook 1:1) showed in the Studio with its headline cut off at the top,
a teal band across the bottom, and no logo: on the canvas and on all five variation thumbnails. The Creative Partner "did not
really do anything to fix it".

### 76.2 What was found

- **The painting was whole and correct.** The file on storage was 2048 x 2048 with the headline, the figure pill, the white
  footer band, the address and the logo all in it. The export, the client's review page and the Partner's review read that
  file, which is why the review said "ship".
- **The Studio drew it wrong.** The plan the painting was briefed from had a photograph region over the top 84% of the tile
  and a white footer band below it. When a Full AI render lands the version keeps the plan (`layers: []`, `baked`, `finished`)
  including that region as `layout.image`. `draw` in `docs/studio-render.js` fitted the whole painting into the region: a
  square picture in a 100 x 84 box loses 8% at the top and 8% at the bottom, and the last 16% of the tile is filled with the
  palette's primary colour. A plan whose photograph fills the tile (most of them) never showed it.
- **The Partner applied a correction written for another picture.** Five variations were painted; the review read the first to
  land and offered "Remove the CAT badge ... on the haul truck". With variation 3 chosen (another painting, no truck) the card
  still offered it under "Apply the correction to the current version anyway", and `/studio/inspection/apply` with `force`
  sent it to the image model as an edit of variation 3: one paid render for a fault that picture never had. The review of the
  result then said "ship", of a picture the Studio was still drawing cropped.

### 76.3 The change

- **Renderer (page).** `paintedWhole(layout)`: `finished`, `baked` named, no live layers. Such a piece is drawn whole over the
  stage (`contain`, so a painting of another shape is shown whole on plain ground, never cropped), and `layout.image` and
  `layout.imageFocus` are not applied to it. A Full AI plan not yet painted still has its layers and is drawn as the plan. The
  stored layout is not changed, so every existing version is drawn correctly without a migration, and the plan stays on record
  for a later switch to editable. The Framing field is not shown for a painted piece.
- **Worker.** `/studio/inspection/apply`: when the review judged another version and its correction is to the picture (`edit`,
  or `render` on a Full AI piece), the picture on the judged version is compared with the current one by its storage key. If
  they differ the answer is `409 other_picture`, forced or not; nothing is queued and nothing is recorded as applied. The same
  picture on a later version (a variation picked, a caption edited) still takes the correction when forced, and corrections to
  the layout or the words are forced as before.
- **Partner card (page).** A review that read another picture of a Full AI piece says so in its one sentence, does not list
  that picture's findings as work to do, and offers no correction; a review of the current picture is the one button above,
  its cost stated. On an editable piece whose photograph was replaced, the layout findings stay and only the picture's
  correction is withheld.

### 76.4 Evidence and limits

- `tests/studio-finished-draw-browser.mjs` (13): top and bottom edges on the tile, no ground band, framing ignored, another
  shape shown whole, editable compositions and unpainted plans unchanged.
- `tests/studio-otherpicture-worker.mjs` (3) and `tests/studio-otherpicture-browser.mjs` (2, the second sees the real page
  draw a painted piece with the 84% region whole).
- Not done: the shape of a landed painting is not compared with the format (a square painting for a 4:5 slot would be shown
  whole with ground beside it and would export as it is); only the first variation to land is reviewed, so a picked variation
  still needs one press of Review before it can be approved.
- The one render spent on the wrong correction (version 12 of the piece in the report) is in its History; nothing was removed.

## 77. The Creative Partner on a painted piece, twenty templates, every MCA segment, and a story that becomes drafts (build `2026-12-16.studio-p86`, page `?v=r61`; 16 December 2026)

Heshan, 15 December 2026: find the defects in the Creative Partner and make it production grade; more variation in designs and
templates; widen the MCA search to every segment; and make a news story open straight in the Studio for its caption, words and
artwork. Deploy the worker before pushing the page: r61 needs build 86.

### 77.1 The Creative Partner

A Full AI piece is one painted picture with no layers. The Partner did not know that, and nine defects followed. Each has a test
that failed first (`tests/studio-partner-worker.mjs` PT1 to PT9, `tests/studio-partner-browser.mjs` PB1 to PB5):

- A new headline was filed as words over the old painting; a layout direction laid live type on top of it; a confirmed render
  replaced the whole piece with a bare background. Words on the tile and the look are now **proposed as one painting**, with the
  old words beside the new and the cost; one press paints it. The caption still changes at once.
- A proposal made for a picture the piece no longer holds is refused; one that could not start stays open to press again.
- An adaptation to another channel was handed the other shape's bitmap. It is planned for its own shape.
- A piece painted again lost the other words painted on it. They are carried.
- A correction is painted as the whole piece with its mark, and is recorded only if it started.
- After two corrections a piece could never be read again. The automatic review still stops at two; a person's request is always read.
- The Partner never saw its own conversation. It is told what was said before, in order.
- The review and the suggestions know the piece is painted, so neither calls a paid change free.

### 77.2 Templates and variations

Twenty templates (there were eight) in six purposes, each in four colourways (`ST_TPL_SCHEMES`: brand, light, accent, dark) and
three alignments, laid out for every shape with the piece's own words. `stTplFlow` sizes the headline to its words;
`stTplMarkGround` puts a kit-colour ground under a mark that would not read. A template states nothing the piece does not say.
The panel has a search, purposes with counts, colourways and alignments. Full AI variations: twelve named approaches
(`GET /studio/approaches`), up to five chosen by the person, the cost following the choice.

### 77.3 Every segment

- `CLIENT_SEGMENTS.mca` holds 23 segments, from fuel tax credits to MCA in the news. It is for reading only: `CLIENT_ISSUES`,
  which the Den, the Sentinel and the narratives file under, is not touched, so no count or baseline moves. A client with no map
  reads its own issues.
- `GET /studio/news?ns=&days=` (1 to 7) merges the archive with the open news index on each segment, each story once, newest
  first. No model call. One KV entry per client, asked again after half an hour, or five minutes when some searches failed; what
  was kept is shown and the failure is said.
- The filters were tuned on the live index on 16 December 2026, not only on made-up headlines: without them mine disasters abroad
  and share tips on small companies filled the list. On the last look 532 headlines came back and 210 were kept; company notices
  and share-price pieces (`SEG_SHARES`) are dropped whatever they touch. A story set abroad counts only when it names Australia too; a share tip only
  where it is about policy, people, tax, safety or approvals. Word lists will miss some stories and let some through.
- The Newsroom on a client shows the segments as chips. The Studio's "From Axiom" feed is widened the same way.

### 77.4 A story becomes drafts

"Make a creative" on a Newsroom story, or a card under "From the news" in the Studio's library, opens one page (`StoryDesk`):
the story, the campaign, the channels, what to make, and the cost. Two ways on:

- **Make the drafts.** The answer travels on the job (`input.auto`), and `stAutoNext` queues each next step as one ends: the
  reading, the plan Axiom recommends, three directions with the first taken, the words, then the artwork in the mode asked for. It
  goes through the Express build's own gates. The tick carries it on with the tab closed. `brief.auto` says where it stands.
- **Step by step.** An ordinary Express project that waits at the plan.

It stops, with the reason, where a person must decide: Axiom recommends not responding, the campaign is not chosen, or the artwork
cannot start. Nothing is approved for anyone, and the history says the plan and the direction were taken in advance. A story whose
page cannot be read is written from its headline only when the person says so, and the source is marked as such.

### 77.5 Evidence and limits

- `tests/studio-segnews-worker.mjs` (10), `tests/studio-story-browser.mjs` (7), `tests/studio-designs-worker.mjs` (6),
  `tests/studio-designs-browser.mjs` (2), and the Partner's 9 and 5. All with mocked models.
- Not done: no real model or image call has been made with any of this, so the quality of real drafts from a story is unseen. The
  first direction is taken because none is marked as recommended. Only the first Full AI variation to land is reviewed by itself.

## 78. A Full AI piece that can be approved (build `2026-12-17.studio-p87`, page `?v=r62`; 17 December 2026)

Reported by the Brisbane team on 17 December 2026 (Express build, Full AI, MCA): the design could not be approved, regenerating
did not move it on, and the screen said too much. Two faults, and the wording.

### 78.1 Words from our own brief were painted on the tile

The copywriter's brief said "Instagram with the human consequence". The model set THE HUMAN CONSEQUENCE above the headline as a
kicker and it was painted. Under p85 a regeneration dropped it from the record, so every later reading called it an unapproved
word and the piece could never pass. Under p86 it was carried and passed, but it was still printed for the public.

- The brief now says how to write for each channel in plain terms, and the plan rules say a kicker or label is written for the
  public, never the name of the angle, direction, channel's job or element's role.
- `stIsBriefWords` (list `ST_BRIEF_WORDS`, plus the chosen direction's title) drops such an element from a model's plan in
  `stPlanNormalise`, with the reason in `unsupported`. A layout the team made (`keepStyle`) keeps every word they set.
- A piece painted before this build: such words are left out of the painter's brief and of the reading's list of the team's own
  words, so the reading calls them stray rather than waving them through.
- `POST /studio/finished/regenerate` takes `remove: [...]`: words the last reading of this picture found unapproved, or that the
  record says were painted beyond the copy. The same picture is edited to paint them out (one render) and they leave
  `bakedText`. Any other word is refused with `not_on_picture` and nothing is spent.

### 78.2 A logo that is lettering was "not seen"

MCA's logo is lettering. The reader answered "wordmark", or the client's name, and the piece was held for a missing logo.

- The reader is told which word to use when one mark is expected, and not to list its lettering as unapproved words.
- Where one mark is expected and the campaign has no separate wordmark file (or, for a wordmark, the client no logo), `logo`,
  `wordmark` and the client's or mark's name count as that one mark. The client's name read as words is not an unapproved word
  when the mark was seen.
- Still held: a mark the reader says is missing, a mark it says is wrong, and something else read in its place.

### 78.3 One line, one button

The Finished panel under the picture now says what the piece needs in one line and offers the one button that does it: Check it
(1 model call), Remove "..." (1 render), Paint them in (1 render), Check again, or Switch to Editable when the mark is drawn
wrongly. Regenerate, variations and the approaches stay as quiet buttons beside it. The long explanations under the canvas, in
Quality and in the Creative Partner's introduction are cut to a line; "Human approval" is "Approval", and the reason the design
cannot yet be approved is shown beside the button rather than only on hover. The rest of the Studio says "checked" where it said
"read back". The client-replies box says to ask the Automation team when it is not connected and the person cannot connect it.

### 78.4 Evidence and limits

- `tests/studio-approval-worker.mjs` (5, new): the brief's words never reach a tile and real labels do; the brief no longer hands
  over a label; a piece already painted is read as having a stray word and one press paints it out and can then be approved; a
  lettering logo passes under any of its names while a missing or wrong mark still holds; the client's name is not a stray word.
- Backend 134 of 134; browser 95 of 95 (`studio-variations-browser` rerun alone after a port clash, `studio-modes-browser` rerun after its
  wording check was updated); check 33 of 33. Mocked models only: no real model or image call was made, so
  whether the image model removes the words cleanly in one pass is unseen.
- Not changed, waiting on the owner: one review sheet per campaign rather than per client, keeping client approvals out of Slack,
  and a company web address for review links.

---

## 79. A review sheet per campaign, only the Studio's own sheets, no Slack for clients, and a branded sheet (build `2026-12-17.studio-p88`, page `?v=r63`; 17 December 2026)

From Laura's feedback of 17 December 2026 and Heshan's decisions the same day: one sheet per campaign (else the client's);
a full tester link may connect its campaign's sheet; Slack hears nothing from a client; the review-link address stays as it
is until CMM has a domain for it. His words on the sheets: "Make sure no changes will happen to current MCA content
calendar. You can only read it and no edits.. Everything should happen inside the sheets we have created". He then asked
for the sheet template itself to be improved, with MCA branding and a clean look.

### 79.1 A sheet per campaign

- The store `studio_sheets` keeps `"<client>/<campaign>"` beside `"<client>"`. A project writes to its campaign's sheet,
  else to its client's (`stSheetHook(hooks, ns, campaign, env)`). Connections answers `sheetFor` (`campaign`|`client`),
  `campaign` and `campaignName`; `POST /studio/connections` takes `campaign` (it must be in the brand kit).
- Client review's box names the sheet ("The Hands Off Our Fuel campaign sheet", or the client's sheet with "has no sheet of
  its own yet"); Connections reads "Set once per campaign" with a box for the campaign's sheet, and, for staff, the client's
  sheet and the shared script.

### 79.2 Only the Studio's own sheets

- `ST_SHEETS_NEVER` names the live "MCA x VIC Election - Content Calendar" (`1ZzYVKt0...`); `STUDIO_SHEETS_NEVER` may add
  more. Such a sheet is refused when connected (`sheet_off_limits`, the script is never asked) and passed over wherever it
  is kept, so it is never written.
- `tools/studio-sheet.gs` (p88) writes only a blank sheet or one it laid out (an Overview whose row 7 ends "Studio
  reference" beside a "Project template" tab). Anything else is answered `not a studio sheet` and left untouched. Every
  answer after the sheet opens carries `guarded: true`; the worker keeps a sheet only when the script says it checked
  (`sheet_script_update` otherwise), so nothing new is connected until the script is updated. Checked read-only on 17 Dec:
  the MCA review sheet has the Studio's layout (Q7 "Studio reference"); the HOOF review sheet is blank; the content
  calendar has neither.

### 79.3 Tester links connect a campaign's sheet

A full tester link may `POST /studio/connections` with `ns`, `campaign` and `sheet` and nothing else; the client's sheet,
the shared script and Slack stay a member of staff's. The page shows such a link "Connect a sheet" with the campaign box
only (`canSheet`).

### 79.4 Slack hears nothing from a client

`stReviewTell` answers `off`; the connection test posts nothing; a new Slack address is refused (`slack_off`, 410); an
address kept from before is not used. The Slack card and box are gone from Client review.

### 79.5 The sheet in the client's brand

Every set-up and write carries `brand` (`stSheetBrand`): the campaign's accent or the palette's primary, the secondary
colour, a font Google Sheets has (else Inter) and a signed `GET /sheet/logo` address (a campaign's own mark when it has
one, else the client's logo; the signature is the permission, like `/sheet/art`). The script builds a white header with the
logo, the campaign as the title and the client under it, a bar of the brand colour, tinted tiles with the counts in the
brand's dark shade, a brand-coloured header row (the team's columns in the accent), banded rows and tinted section bands.
It is built once per sheet: MCA's existing sheet keeps its current look; a new or blank sheet gets this one. An
approximate drawing (not Google) was shown to the owner.

### 79.6 Evidence, and what is not done

- New: `tests/studio-campaign-sheet-worker.mjs` (CS1-CS6), GS8-GS9 in `tests/studio-sheet-script-test.mjs`, SB4 and SB8 in
  `tests/studio-share-browser.mjs`; CN2-CN4, CN7-CN8 rewritten for no Slack. Backend 135/135, browser 95/95 (studio-variations-browser
  rerun alone: its port clashes in the parallel run), check 33/33.
- Not done: nothing ran in real Google; the script must be updated once by the owner (paste the file, Deploy > Manage
  deployments > edit > New version: the address stays the same) before any sheet can be connected; the review-link
  address waits on a CMM domain.

### 79.7 First real sheet, and Google's "Allow access" (page `?v=r64`, sheet script `studio-p88.1`; 18 December 2026)

- Live on 18 December 2026: the p88 sheet script was deployed as Version 2 of the same web app, and the blank "Hands Off
  Our Fuel - Creative Studio review" sheet was connected to client `hoof`, campaign `hoof`. The layout came out as
  designed (Overview, locked Project template, Guide; frozen header and first columns; tiles; banded rows). HOOF's
  brand kit has no palette or fonts yet, so the sheet wears the Studio's teal and Inter.
- Found: every `IMAGE()` cell (the logo, and later the artwork) shows `#REF!` until someone opens the sheet in a desktop
  browser and clicks Google's "Allow access" once for that spreadsheet. Nothing can do this for them: it is Google's
  per-sheet consent.
- So the page now says it when a sheet is connected ("Open it once in Google Sheets and click "Allow access" in the
  yellow bar, so the logo and the artwork pictures show."), and the Guide tab of a newly laid-out sheet has a row
  "Pictures show #REF!" saying the same. Sheets laid out before this keep their Guide as it is.
- Tests: GS10 in `tests/studio-sheet-script-test.mjs`; SB8 in `tests/studio-share-browser.mjs` checks the connect
  message (both seen failing before the change). The worker is unchanged (still p88).


## 80. Speed: room for the answer, pictures and reviews together, fast mode as a switch (build `2026-12-23.studio-p89`, page `?v=r65`; 23 December 2026)

Heshan asked on 23 December 2026 for the Studio to be faster, with known bugs fixed, as the first of four pieces of work
(speed and bugs; the MCA creative engine; starting from anywhere; analysis and the Creative Partner). He chose "fix the
waste, fast mode as a switch". Design: `design/specs/2026-12-23-studio-speed-design.md`; plan:
`design/plans/2026-12-23-studio-speed.md`. No prompt, model or effort changed: what the model is asked is the same.

### 80.1 What was measured (read-only, the last 14 MCA projects, 23 December 2026)

| Step | Typical time | Tokens written | Note |
|---|---|---|---|
| Opening read (`analyse`) | 190 s for the run that counts | 21,000 (12,000 to 28,000) | 11 of 13 were cut off at 16,000 first and run again |
| Directions (`direct`) | 68 s | 6,600 (up to 9,000) | 2 of 18 cut off first |
| Copy and layout (`copy`) | 57 s | 6,000 (up to 12,500) | none cut off |
| Picture (`render`) | 30 s | | one at a time |
| Review (`inspect`) | 20 to 26 s | 2,000 | one at a time |

The opening read asked for 16,000 tokens at high effort; thinking and a 32,000-character answer need about 21,000. The
first answer was cut off, thrown away, and the whole call asked again with 32,000: about 145 s and 16,000 billed tokens
lost each time, and only the second run's time was recorded (`/studio/status` showed 284 s for the step).

### 80.2 Room for the answer

`stRoom(effort, asked)`: the floors are low 8,000, medium 20,000, high 40,000, max 64,000 (were 4,000, 8,000, 16,000,
32,000). Only tokens written are billed. A cut-off answer is still asked for once more with double, never above
`ST_ROOM_MAX` (64,000); a call already at 64,000 that is cut off fails at once (the same room again proves nothing).
`stCapMs` keeps the longest one request may run at 1,280 s, as before.

### 80.3 Every attempt on the record

A call's record keeps `attempts` (room, seconds, tokens written, how it ended, speed), `ms` for the last and `totalMs`
for all. The list of model calls behind a version says "ran twice: the first was cut off at 40,000 tokens after 145 s".

### 80.4 Fast mode, off until the owner turns it on

- `STUDIO_FAST` in `wrangler.toml` `[vars]` names the steps: `"analyse"`, `"analyse,direct,copy"`, `"all"`; empty or
  absent is off. It is read loosely (spaces, case, unknown names ignored). Then deploy the worker as usual.
- Asked only for a job's call on the creative model, and only for models in `ST_FAST_MODELS` (`claude-opus-5-5` today).
  The request gains `speed: "fast"` and nothing else.
- A fast request the API refuses (429, 529, or a 4xx that names the speed) is sent again at normal speed inside the same
  call: one counted call, no failed attempt of the job, a line in the job's log, and its own entry in `attempts`
  (`fast_refused`). A 400 that is not about speed is handled exactly as before.
- Fast output costs double per token (Opus 5.5: $8 / $40 per million against $4 / $20). The Studio records calls and
  tokens, never money, so fast use is counted apart: `studio_fast_usage` (calls, tokens in and out, refusals, per day),
  shown with the steps in `GET /studio/status` under `budget.fast`. The page marks a fast call "fast".
  The day's ordinary call and token counts include the fast ones: `budget.fast` is a part of the total, not an addition.
- Not verified: that this account has fast mode enabled. If it does not, every fast request is refused and runs at
  normal speed, and `budget.fast.today.refused` counts them.
- Known limit: a fast call that fails after its stream began (an overload event mid-answer) fails that attempt as any
  overload does; the job's retry asks again.

### 80.5 Pictures and reviews together

The page's queue (`pump`) runs `render` and `inspect` jobs side by side, never two for the same piece; every other queued
step runs alone and in order, as before. A review's export is still composed just before that review. One job failing
does not stop the others; leaving the project starts nothing new. The half-hourly tick in the worker is unchanged (one at
a time).

There is room for four (`PUMP_MAX`), and a larger picture takes more of it (`pumpWeight`): a review or a 1K picture one
place, a 2K picture two, a 4K picture all four. So four reviews or 1K pictures, two 2K pictures, or one 4K picture at a
time; a job is never overtaken by a lighter one behind it. The design said four whatever the size. The review of the
build pointed out that the worker holds a picture several times over while it lands, inside the 128 MB it has for
everything in flight, and that nothing was measured; a step that dies there can lose a picture already paid for. 2K is
the default size, so it starts at two. Raise it only with numbers from live.

A job's own read of the project after its step is always a real one. The 1.5 s snapshot of S32 (`jobFresh`) was safe
when jobs ended one at a time; with two ending close together the later one was handed the earlier one's view, without
its new version or the review it had queued, and that review started a round late (or waited for the tick).

### 80.6 A brief's files read together

`stAnalyseStage` reads unread files through `stPool`. Each reading writes only its own source's row, so this is safe;
paragraphs (P1..Pn) and the pictures shown to the reading keep the order of the sources. A failure reports the earliest
failed file. How many are read together follows their sizes (`stReadLanes`): as many as keep the files in flight within
8 MB (`ST_READ_TOGETHER`), four at most, so small screenshots go four at a time, 3 MB files two at a time and a 5 MB
file alone; a size storage will not give counts as large. Only the three pictures the reading is shown are kept in
memory. The four client-context loads (entity register, kit, compiled context, matched knowledge) start together.

### 80.7 Two bugs

- At 1180 px or less the right-hand panel is a drawer on every view past the early steps, not only on the canvas: the
  edge tab reads "Creative Partner" off the canvas, brings the Partner back when it was switched off, and the open
  drawer has a close button. Before, the Partner was off the screen with no way to open it.
- A suggestion's Scope line names selected layers as the person sees them ("selected: headline"), never an internal id.

### 80.8 Evidence, and what is not done

- New: `tests/studio-speed-worker.mjs` (21: room, attempts, fast mode, the pool, files together and by size, context
  loads) and `tests/studio-speed-browser.mjs` (17: the record on the page, the queue, the narrow-window Partner, layer
  names). Each was seen failing before its change, except guards that describe behaviour kept: one refused picture does
  not stop the others; no drawer button on a wide window; a step told to wait for another waits; four picture steps
  answered at once by the worker leave each piece its own version and review; leaving the project starts nothing new
  (this one was checked by removing the line it guards and seeing it fail). The queue tests fail when `PUMP_MAX` is 1.
- `tests/studio-p22-worker.mjs`: the doubled-room assertion follows the new floor and ceiling. Test hooks added to the
  fixtures, all off unless a suite sets them: `geminiFail`, `geminiMs`, `fastRefuse`, `claudeCut`, and `head` on the
  storage mock.
- The page does not need the new worker (`PAGE_NEEDS_BUILD` stays 88): either can go live first.
- Not done, by decision: splitting the opening read, prompt caching, lower effort or another model, the worker's tick.
  They belong to the analysis and Creative Partner work.
- Not measured live yet. After release, the read-only timing is run again: opening reads cut off first time (was 11 of
  13, expected 0), the opening read's typical time in `/studio/status` (was 284 s, expected about 190 s), and pictures
  plus reviews for one four-channel project at 2K (was about 3.5 minutes, expected about 1.5; about 1 at 1K).

### 80.9 The review of the build, and what was left

One fresh reviewer read the whole change before it was committed. Nothing critical. Fixed in one pass, each with a test
seen failing first: the snapshot race in the queue (80.5), large files read together and every picture kept (80.6), and
the tests the plan's review list asked for (one refused picture with reviews on; leaving the project; a step that waits).
Its warning about four pictures landing in one worker at once became the room-by-size rule (80.5).

Left for later, none of them changing what a person gets today:

- "Never two jobs for one piece" holds inside one run of the queue; a second run started by another action (deciding a
  proposal, say) does not know what the first has in flight. This was so before p89.
- A fast answer that fails after its stream began is not counted in `studio_fast_usage`.
- `stBudget` asks for the fast counts on every model call, switch on or off (one `CREATE TABLE IF NOT EXISTS` and one
  read each time).
- Fast is chosen by model id, not role: if `EXTRACT_MODEL` were set to the creative model, file readings would go fast too.
- An ordinary 429 while fast is asked is counted as a fast refusal and costs one extra request.
- With the Partner switched off, the drawer button's `aria-controls` names a panel that is not on the page; at 700 px or
  less the button is a bar at the foot of the window and was not looked at off the canvas.
- In a round, steps that run alone go before pictures and reviews whatever their order; two failures at once show one
  notice; a log line of the opening read can come before its phase line; a context load that fails leaves the others to
  finish in the background.
