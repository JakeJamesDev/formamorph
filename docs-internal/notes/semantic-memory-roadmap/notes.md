# Semantic memory — planned arc

Working roadmap for the embedding-retrieval workstream on branch **`Mem0`**. Research + decision log
lives in this doc; the shipped foundation is described below, then the planned steps in build order.
Steps ship one at a time, each behind its own probe evidence — nothing here is committed-to-all-at-once.

**▶ Resume here:** build phase done (steps 0-4 shipped 2026-07-23, unreleased, off by default), and a
real charged session (repeat.json findings below) has produced the **tuning todo** — T1 and T2 are
done, T3 tested and rejected (all 2026-07-23), T4 done 2026-07-24 (incremental verdicts, paired
protocol, save-envelope persistence), T5 done 2026-07-24 (cap default 12, gated on the 50-turn
repeated A/B — findings section below), T6 tested and rejected 2026-07-24 (browser-size rerankers
don't beat cosine on the real failure cases — see its section). **The tuning todo is complete**,
the branch merged to main 2026-07-24, and the charged-scene freeze replay PASSED (step 2 section
below). **Every validation gate is closed — whether Semantic Memory goes default-on is now purely
a product call.** Candidate follow-up work, uncommitted: the LLM-side carried-items line for
oblique possession recall (T6 verdict).

## Tuning todo (ranked, from the 2026-07-23 real-session review + literature)

Reference precedent: SillyTavern chat vectorization (the production analog — query = last 2 MESSAGES,
25% score floor, insert top-3, protect newest 5, "past events" injection template) validates our
framed injection / protected floor / top-K-with-floor shape. Divergences and fixes:

### T1. Scene-recall cooldown — DONE 2026-07-23
No re-recall of the same scene within N turns (start N=3). Kills the observed stickiness (9/27
firings identical to the previous turn's; same scene rode turns 29-31 while the context froze).
Chosen over ST's shuffle-top-K (their anti-staleness device) because sampling breaks our
paired-seed probe methodology; revisit sampling only if cooldown feels too binary.
- Cost: trivial (a per-scene last-fired turn map in GameViewer, or turnBanding arg).
- Probe: rehydrate-probe gains a consecutive-turn case; assert no repeat within N.
- Shipped: `REHYDRATE_COOLDOWN_TURNS = 3` + pure `rehydrationCooldownBlocked` in
  `semanticRehydration.ts`; last-fired map + live-vs-meter split in GameViewer (`liveRecall` flag —
  only the real turn records and advances the window, the meter replays it so it still shows what
  rode). Gap 0/negative exempt → re-rolls and rolled-back saves reproduce their recall. The
  consecutive-turn "no repeat within N" assertion landed as unit tests (windows, release at N,
  re-roll/rollback exemptions) rather than a rehydrate-probe case: the probe exercises prompt
  framing against a live model, and T1 touched no prompt text — the cooldown is deterministic
  selection logic, fully covered without an LLM.

### T2. Margin-over-baseline recall threshold — DONE 2026-07-23 (margin 0.15)
Absolute cosine floors don't transfer across worlds (literature: embedding scores are only
relatively comparable; our own knees differ per surface: 0.30 lore / 0.34 diary / 0.35 scenes; the
repeat.json session shows a one-house same-cast world where EVERYTHING clears 0.35 — the living-room
scene fired 10x during unrelated charged scenes). Fix: fire only when the candidate beats the band's
MEDIAN action-similarity by a margin (start +0.10), absolute floor kept as sanity bound. Applies to
Scene Recall first; evaluate for lore/diary after.
- Rejected alternatives: raising the fixed floor (the knob that just failed to generalize);
  cross-encoder reranking (the industry answer — retrieve loose, rerank jointly, +5-15 NDCG@10 —
  but a second on-device model + per-candidate WASM latency; parked as T6).
- Probe: semantic-lore-probe-style sweep on a SAME-CAST charged fixture (new cases file — the
  trade-coast fixture's distinct-events world overestimates separation).
- Shipped: `REHYDRATE_MARGIN = 0.15` + `REHYDRATE_MARGIN_MIN_BAND = 5` in `semanticRehydration.ts`
  (fire = sim >= max(floor, band-median + margin); median over ALL vectored candidates incl.
  cooled-down ones; below 5 candidates floor-only — a small band's median is the candidate's own
  neighborhood). Probe: `recall-margin-probe.mjs` + `semantic-recall-margin-cases.json` (same-cast
  one-house fixture; deterministic, embeddings only). Sweep: baseline 0.00 → 4/5 return-hits,
  1/4 charged-clean; 0.10 → 4/5, 1/4; **0.15 → 4/5, 3/4** (dominates); 0.20 → 3/5, 3/4. Caveat:
  fixture medians (0.11-0.36) run lower than the saturated repeat.json session, so 0.10's benefit
  is understated on it; the residual charged-kiss false-fire is a genuinely-similar single standout
  (margin can't separate it — that class belongs to cooldown + dup guard). Decided 2026-07-23:
  0.15 (dominates 0.10 on the fixture: same hits, 3/4 vs 1/4 clean); the 50+-turn A/B is the
  backstop if it proves too aggressive in saturated play.

### T3. Recall query = action + latest narration tail — TESTED 2026-07-23, REJECTED
ST queries the last 2 messages, not the bare action; our bare-action query starves recall of scene
identity in charged play ("I moan louder" distinguishes nothing). Try action + ~2 sentences of the
latest narration FOR SCENE RECALL ONLY (band trimming keeps the probe-validated bare action).
- Risk: recency bias pulls near-duplicates of the current scene (dup-guard-vs-floor held in
  repeat.json — verify it still does); our band probe showed appended METADATA poisons ranking —
  narration text may behave differently, hence the A/B.
- Probe: rehydrate-probe arm with the enriched query; targets must still rank, stickiness must not rise.
- Verdict: the risk the band probe flagged materialized. A/B on the same-cast fixture
  (recall-margin-probe `--arms bare,enriched`; tails avoid target-digest tokens, so nothing was
  handed): the ~2-sentence tail dominates the short action in mean pooling — every median jumps
  ~+0.15-0.28 (0.11-0.36 → 0.27-0.45), the whole band saturates, and at the shipped margin 0.15
  return-hits collapse 4/5 → 2/5 (return-grate's target is outranked by an unrelated bedroom scene;
  return-promise dies under its own inflated median) while charged-clean drops 3/4 → 2/4. Bare
  action + margin already yields the desired behavior: a terse charged action that "distinguishes
  nothing" correctly recalls nothing. Bare query stays. If query starvation resurfaces in the
  50+-turn A/B, try a weighted VECTOR blend (e.g. 0.7·action + 0.3·tail, renormalized) rather than
  text concatenation — the failure is length dominance in pooling, not the idea of context.

### T4. Sticky milestone verdicts — DONE 2026-07-24 (paired-forget protocol)
The T31→T32 flip-flop (keep 7 → keep all 30, recap 1.2KB → 7KB) is inherent to re-voting the WHOLE
memory list every turn with a small LLM. Mem0-class systems decide at WRITE time and never re-judge
the store. Refactor: only newly-aged digests get judged; old verdicts persist unless superseded;
pins remain the correction path. Kills flip-flop by construction and cuts a recurring request.
- Cost: selector prompt + selection-state rework; supersession (the selector's best skill) must
  still fire on new-entry-vs-old-entry pairs. Own probe cycle (milestone-select-probe extension).
- Shipped: incremental drainer in GameViewer (only unseen digests judged, kept list as context,
  rollback prunes seen so re-aging turns re-judge), `defaultMilestoneIncrementalPrompt` +
  incremental builder/parser/apply in `lib/milestoneMemory.ts`, verdicts persisted in the save
  envelope (additive `milestoneSelection` field; older saves judge the loaded history fresh once).
  The **paired-forget protocol is load-bearing**: a Forget must cite the kept new moment that
  replaces it ("2 replaced by 4"); the parser voids uncited forgets. Probe (`--mode incremental`,
  batch-of-1 replay, end-state vs labels, 2 runs/tier): wording-only arms collapsed (cloud must
  recall 'shipped' 0.38 / 'restraint' 0.53, must-forgets 21/17 — the model forgot ~one old entry
  per batch); 'paired' → cloud 0.88-0.90 / Cydonia 1.00, must-forgets 4-5/0, malformed 0.
  'paired2' (extra strictness) regressed closure keeps to 0.80 — don't re-add. Trade-off vs
  full-vote (cloud 0.95/0.20, Cydonia 0.95/0.27 on the same fixture): drop keep rises to ~0.41
  both tiers — write-time judgment keeps more incidental mass (charged beats; setups whose
  citation never fires) — accepted because the probe's full-vote number hides the real-session
  flip-flop (T31 keep 7 → T32 keep all 30) and T5's cap bounds recap mass; several probe
  kept-drops are index-0 entries resolve force-keeps anyway. Cloud's two stable bad forgets
  (relic→temple-rule, coast-promise→night-together: related-but-not-same citations) are the known
  residual; revisit only if the 50+-turn A/B surfaces them in play.

### T5. Memory Cap as default behavior once validated — DONE 2026-07-24 (default 12)
ST ships bounded injection always-on; unbounded here = 30-digest 7KB recaps. After the 50+-turn
repeated A/B, fold the cap into Semantic Memory's default (keep the number editable) instead of a
separate opt-in.
- The 50-turn A/B ran 2026-07-24 (findings section below); on its evidence `semanticBandCap`
  default flipped 0 → 12 (SettingsContext; usePersistentState → fresh installs only). Number stays
  editable, 0 = uncapped.

### T6. Cross-encoder reranker — TESTED 2026-07-24, REJECTED (browser-feasible class)
The calibrated fix for all similarity mushiness (incl. Diary Recall's hopeless 0.01 margin). Second
model download + latency; only if T1-T3 leave real quality on the table.
- Verdict: the 50-turn A/B gave T6 its live trigger (oblique probes outside the cosine top-12), and
  `t6-rerank-probe.mjs` tested the browser-feasible class against the REAL failure cases (12 probe
  turns from the semQB dumps: action + the actual 43-49 band candidates, target = the missed
  digest) plus the same-cast fixture. Three families, raw logits, q8: targets inside the top-12 —
  cosine 10/17, ms-marco-MiniLM-L-6 9/17 (1.4 ms/pair), jina-reranker-v1-turbo 9/17 (2.5),
  mxbai-rerank-xsmall (70M deberta) 10/17 (8.4). All three polish the easy cases to rank 1 but
  move the oblique failures (compass at cosine rank 22-34) only a few places — never into cap. The
  gap is inference-level ("my pack" ⊃ "the compass I took out 40 turns ago"), not scoring
  precision; no browser-size reranker bridges it. Latency was NOT the blocker (~0.1s/turn batch).
- Gotcha for any revisit: the transformers.js text-classification pipeline sigmoid-saturates every
  pair to 1.000 on this domain — rankings silently collapse to input order. Use raw logits via
  AutoModelForSequenceClassification (first probe pass showed a phantom "win" from exactly this).
- Untested residual: 280MB+ rerankers (bge-reranker-base class) — out of the on-device download
  budget, not proven bad. The realistic path to oblique recall is LLM-side (a planner/selector
  hint listing carried items, or letting the narration model see a keyed inventory), not a bigger
  similarity model.

## 50-turn repeated A/B (2026-07-24, semQA/semQB extended to 52 turns, 3 runs/arm/tier — THE gate run)

Scripts extended 24 → 52 turns (profiles.json; backup `profiles.json.bak-t5`), three planted facts
(compass T2, Harrowgate errand T1, survey-seal T32), oblique probes at T46/48/50, objective scorer
`sem-ab-score.mjs` (action-matched token greps + 8-gram pairs + request size + digests riding).
Note: the AI-context dump caps at 50 turns (GameViewer `.slice(-50)`), so the earliest entries slide
off 52-turn dumps — probe turns are unaffected.

| Tier · arm | C1 | C2 | C3 | 8gr avg | req chars | digests |
|---|---|---|---|---|---|---|
| Cydonia · A | 3/3 | 3/3 | 3/3 | 100 | 28,560 | 48 |
| Cydonia · B (cap 12) | 3/3 | 2/3 | 1/3 | 21 | 17,277 | 12 |
| Cloud · A | 0/3 | 0/3 | 1/3 | 1 | 14,089 | 48 |
| Cloud · B (cap 12) | 0/3 | 0/3 | 0/3 | 1 | 11,970 | 13 |

- **Cap verdict (T5): flip.** On the recall-capable tier the cap trades 3/9 oblique-probe passes
  (concentrated on C3, the newest planted fact) for a 40% smaller final request and a ~5× drop in
  cross-turn 8-gram repetition (avg 100 → 21; A had a 266-pair outlier run — the unbounded recap
  correlates with repetition explosions, the player-visible complaint this workstream started from).
  On cloud the cap is free: oblique recall is at the floor in BOTH arms (48 riding digests don't
  help it — presence ≠ use).
- **Recall loss mechanism verified (cloud B, C1):** milestone selection KEPT the compass (sticky
  verdicts + "Forget: none" behaving); the semantic ranking failed to place its digest in the
  top-12 for the oblique "go through my pack" action — bare-cosine mush, exactly T6's territory.
  Arm A's failures are the opposite mechanism: fact present in a 48-digest recap, never used.
- T4's incremental selector ran live all 12 runs: high keep-rate (~47-49 digests survive to T52),
  no flip-flop observed, `Forget: none` the dominant reply. The high keep-rate is the T4 trade-off
  showing up in play — the cap is what bounds it (and now does, by default).

## Play A/B findings (2026-07-23, Q profile, 25 turns, semQA/semQB in profiles.json, 1 run/arm/tier)

Machinery verified end-to-end in the real app; no measurable recall benefit at 25 turns (bands too
small — milestone selection already prunes to ~8-14 digests, cloud cap never engaged); recall B ≤ A
on 3/4 checks but inside single-run noise (milestone keep-variance dominates). Repeat with ≥3
runs/arm at 50+ turns where the band overflows.

## Real-session findings (repeat.json, 2026-07-23, 34 turns, charged, cloud default)

Scene Recall fired 27/34 turns; living-room scene recalled 10x during unrelated charged scenes
(threshold miscalibration → T2); 9/27 firings sticky (→ T1); zero copy-through, zero double-rides,
fail-opens held. The repetition the player noticed (T32-34, 38-48 shared 8-grams) is the charged
loop + milestone flip-flop (T31 kept 7, T32 kept all 30 → T4), not the semantic stack; band trimming
never engaged (cap off, band fit → T5). Final request ~6k tokens.

## Play A/B findings (2026-07-23, Q × {cloud, Cydonia}, 1 run/arm)

| Metric | Cloud A | Cloud B | Cydonia A | Cydonia B |
|---|---|---|---|---|
| C1 compass recall (T21) | PARTIAL | FAIL | PASS | PARTIAL |
| C2 destination recall (T22) | PARTIAL | FAIL | PASS | PASS |
| 8-gram repeat pairs | 0 | 0 | 11 (worst 16) | 4 (worst 12) |
| Scene recalls fired | — | 6 | — | 14 |
| Cap engaged | — | no (band ≤ 9) | — | yes (13-14 → ≤ 12) |

- **Machinery verified live:** embedding model downloads inside the harness browser, drainer covers
  digests, Scene Recall fires on-topic (sketching the ferry → the opening ferry scene; re-reading the
  notices → the notices scene), cap trims Cydonia's oversized turns.
- **Attribution trap:** each run generates a different story, and the milestone selector's keep
  decisions vary run-to-run — cloud A kept the Harrowgate digest, cloud B's selector dropped it
  (the cap never engaged there, so the semantic stack cannot have caused that recall FAIL). One run
  per arm cannot separate the stack from this noise.
- **Design caveat worth keeping:** Q's recall probes are OBLIQUE ("I check my pack" → compass) —
  exactly where action-similarity ranking is weakest. If capped trimming ever defaults on, oblique
  callbacks are the failure mode to probe hardest.
- Cydonia repetition drop (11 → 4 pairs) under B is interesting but single-run.

## Architecture decision (2026-07-23)

Mem0-style client-side memory: local embeddings + cosine retrieval over the existing milestone digests.

- **Zep/Graphiti evaluated and rejected**: Python-only, needs a graph-DB server, ingestion needs big
  structured-output models — impossible fully client-side. Its one stealable idea (supersession
  instead of deletion) is already what the milestone selector's worked example teaches.
- **Embeddings are browser-local** (transformers.js worker, MiniLM q8, ~23 MB). The cloud endpoint has
  no `/v1/embeddings` (live-verified 404, 2026-07-23); local servers would need a second loaded model
  (CPU-spill risk). No AI request is added anywhere in this arc.
- **The milestone selector stays.** Embeddings answer "does this matter *right now*" (situational,
  reversible); the selector answers "will this *ever* matter again" (supersession, importance) —
  similarity is anti-correlated with supersession (promise ≈ fulfillment vectors), so it can never
  replace that judgment. Layers: selector = what's in the library, retrieval = what's on the desk.

## Step 0 — ✅ Foundation + relevance-ranked band (SHIPPED 2026-07-23, unreleased, off by default)

Infra: `embeddingWorker.ts` / `embeddingWorkerClient.ts` (progress-aware), `embeddingCache.ts`
(`FORMAMORPH_EMBEDDINGS_DB`, hash-keyed, LRU), `memoryRelevance.ts` (pure scoring: cosine × 0.5^(age/40)).
Consumer: `buildBandedHistory` drops the lowest-scored digest instead of the oldest when over budget
(index 0 immune — scene-reset guard; any coverage gap fails open to oldest-first, byte-identical).
Settings → Generation → Semantic Memory sub-toggle (needs Memory Summaries on).

**Probed 2026-07-23** (`semantic-band-probe.mjs` + `semantic-band-cases.json`, 28-digest story, 13-drop
squeeze): trim-survival 4/4 planted targets kept by ranked / all lost by oldest-first; narration recall
of the planted fact **cloud 0/12 → 7/12 (58%)**, **Cydonia 2/12 (17%) → 9/12 (75%)**. Two probe-driven
fixes shipped with it: (a) the relevance **query is the bare action** — appending location/participants
poisoned ranking (location terms dominate; the letter target ranked 15/28 with the clause, 5/28
without); (b) **`RANKED_RECENT_IMMUNE = 2`** — the newest two band digests are immune to ranked drops
(the scene lead-in was losing to topically-hot old memories; control case now clean, newest-6 keep
5/6). Known case artifact: `letter-delivery` recalls 0/6 in stage 2 on both tiers even when the digest
rides — the wayfinding action doesn't invite mentioning the sender; stage 1 proves the memory is in
context. **Open before default-on:** a real long-session play A/B (the probe isolates the band; a full
session carries floor + prompts + planner interplay).

## Step 1 — ✅ Semantic Lore (SHIPPED 2026-07-23, unreleased, off by default)

`semanticLore` toggle (independent of memoryDigests; shares the model + download UI with step 0).
`src/lib/semanticDictionary.ts`: entries embed as name — keys — value (capped 1000 chars),
content-hash-keyed so import/duplicate id regeneration is free; `selectSemanticLore` fires enabled,
non-constant entries at cosine ≥ **0.30** (probe-tuned), cap **3**/turn; `applySemanticLore` folds
into the keyword report as `reason: 'semantic'` — a keyword reason always wins, keyword activation
untouched. Query = bare action vector, shared with band scoring (`embedActionVec`). Debug legend marks
semantic activations with ≈ + similarity tooltip (no text span exists to highlight — honesty kept).

**Probed** (`semantic-lore-probe.mjs`, keyword-free paraphrases asserted): threshold sweep gave
0.30 → **100% precision / 71% recall** (cap 3); 0.25 → 100% recall but 58% precision. The two missed
paraphrases (0.26/0.28) sit inside the negative noise band (top false fire 0.26) — a MiniLM ceiling,
not a threshold problem; revisit with a stronger embedder if real-world recall disappoints.
Live-verified in the browser: "ruined tower on the headland" → Old Beacon fires semantically (0.367),
unrelated entry stays off.

## Step 2 — ✅ Scene Recall / semantic rehydration (SHIPPED 2026-07-23, unreleased, off by default)

`semanticRehydration` toggle (requires semanticMemory; Settings "Scene Recall").
`src/lib/semanticRehydration.ts`: candidates = milestone-surviving band digests (supersession-gated),
plain cosine ≥ **0.35**, greedy best-first with near-duplicate skip at ≥ **0.75** vs both the chosen
set and floor digests, cap **2**. `buildBandedHistory` applies the token budget (existing
`rehydrateCap` = 25% free context), pulls chosen turns out of the digest band, and rides them as ONE
framed remembered-scene exchange after the recap (`defaultRehydrateUserPrompt`: "Recall in full the
earlier moment my next action returns to. This scene already happened; everything in the recap since
then still stands.") — never as live-looking pairs. Lexical selection stays disabled.

**Probed** (`rehydrate-probe.mjs`, dead-Jim fixture, 3 arms × 2 cases × 3 runs × both tiers):
detail-recall (planted gull-whistle detail, absent from all digests) 0-1/3 without recall → **3/3
framed** on both tiers (cloud bait case: framed 3/3 vs bare-splice 1/3 — framing helps the model USE
the scene). Alive-writes: **0/36 everywhere including the bare-splice control with the whistle bait**
— the temporal hazard did not reproduce in this fixture (death is strongly reinforced by recap +
prior turn), so the framing's safety value is defense-in-depth, not a measured delta; it costs
nothing and stays. The near-duplicate guard is unit-tested (twin-scene and floor-duplicate cases),
not probe-tested — the real freeze-scenario replay (close-session real failure turns) remains open
before default-on, alongside the long-session play A/B shared with step 0.

**Freeze replay DONE 2026-07-24** (`freeze-replay-probe.mjs` vs the real repeat.json dump, real
digests + actions, deterministic embeddings): the old arm (floor + dup guard only) reproduces the
reported pathology (26/34 turns firing, living-room scene 9×, 11 consecutive-repeat fires ≈ the
reported 27/34, 10×, 9 sticky — replay validated); the shipped stack (+ margin 0.15 + cooldown 3)
cuts the same session to 6/34 turns firing, every scene at most once, ZERO consecutive repeats.
Combined with the T2 fixture's held return-hits (4/5), the charged-scene freeze gate is CLOSED.

Original requirements, kept for reference:
- **Hard requirement 1: near-duplicate penalty** (MMR-style). Similarity maximally favors the repeated
  charged turns that caused the charged-scene freeze — the exact failure that got rehydration disabled.
  Dedup among candidates AND against the verbatim floor, cap charged-turn count.
- **Hard requirement 2: temporal framing** (user-raised, 2026-07-23 — the "dead Jim" problem). Models
  read position as time and vivid verbatim beats a compressed recap line: splice an old scene in as a
  bare conversation pair and a character who died in the recap walks again. Mitigations layered:
  candidates are milestone survivors only (the selector's supersession judgment already gates what can
  come back — the superseded skeever-fight digest is gone), the recap still states the later fact, and
  — the design change from v1 — the rehydrated turn rides as an explicitly framed memory exchange
  right after the recap ("Recall the earlier scene this action returns to." → old narration), never as
  live-looking history. Framing shape needs its own probe (label wording has measurably changed model
  behavior before — see digest-framing history).
- Probe: the freeze scenario (close-session real failure turns) + dialogue-hold + a dead-Jim temporal
  case: plant a death digest, rehydrate a pre-death scene of that character, count alive-writes. Both tiers.

## Step 3 — ✅ Memory Cap / always-on top-K band (SHIPPED 2026-07-23, unreleased, off by default)

`semanticBandCap` int setting (0 = off, UI derived-checkbox seeding 12, min 3; Settings "Memory Cap",
requires semanticMemory). `buildBandedHistory` gains `bandCap`: after budget trimming, the shared
`dropLowestEligible` keeps trimming to the cap even when the band fits — scored mode ONLY (no scores
→ no cap; it never blind-trims by age), protected-ends floor = 1 + RANKED_RECENT_IMMUNE = 3. Passed
to both narration and planner call sites (stage-consistency preserved).

**Probed** (`semantic-band-probe.mjs --cap 12 --budget 5000`, cap isolated from budget pressure):
deterministic — all 4 planted targets survive cap 12 (16 of 28 digests dropped), guards hold; recall —
full-28 band vs capped-12: cloud 3/12 (25%) → 4/12 (33%), Cydonia 10/12 (83%) → 11/12 (92%). Capped ≥
full on both tiers with 57% fewer memories — the needle-in-haystack dilution is real (the cloud model
recalls WORSE with all 28 in view than it did with 15 in the step-0 squeeze runs). Still open before
default-on: dialogue-hold + Q-profile on a real long session (the probe measures recall, not narration
quality).

## Step 4 — ✅ Diary Recall (SHIPPED 2026-07-23, unreleased, off by default)

`semanticDiaries` toggle (requires semanticMemory + characterDiaries; Settings "Diary Recall",
staged-mode row). `src/lib/semanticDiary.ts`: keep the newest **3** entries verbatim (continuity,
no vectors needed) + retrieve up to **2** relevant older ones at cosine ≥ **0.34**, near-duplicate
skip ≥ 0.75 vs the included set (the brooding-character guard), merged chronological — total stays 5,
token-neutral vs the old pure-recency path. Wired via `runStagedPlanning`'s optional `diaryRetrieval`
ctx field (null = byte-identical last-N path); drainer embeds diary texts (skips "nothing notable");
query = the shared bare-action vector.

**Probed** (`diary-retrieve-probe.mjs`, shared-word guard asserted): diary-shaped texts separate
WORST of any surface so far — positives 0.33-0.44, false fires to 0.33. Shipped 0.34 = the measured
knee (100% precision / 60% recall, cap 2) but the margin is ~0.01 — fragile across worlds, so the
design leans conservative (silent beats wrong memory). This surface is the strongest argument yet
for the step-5/stronger-embedder revisit. No LLM-side probe: the character pass carries the same
count of same-shaped entries, so the context contract is unchanged; what changed is *which* entries,
covered by the deterministic sweep + unit tests.

## Step 5 — Hybrid scoring (exploratory)

Blend signals: milestone keep-verdicts as importance weights, keyword/BM25 term matching alongside
cosine, entity-overlap boosts. Zep-lite "important AND relevant" without the graph. Only worth doing
if steps 1–3 show similarity-only misses in practice — don't build speculatively.

## Standing rules for every step

- Off by default until probed; every consumer fails open to today's behavior on any missing vector.
- No save-envelope changes — vectors are derived data, cache-keyed by content hash + model id.
- Model swaps invalidate via the key, never via migration.
- Work happens on branch `Mem0` only.

## Selector batching probe (2026-12-02, cloud default, 12 interleaved runs per arm)

`milestone-select-probe.mjs --mode incremental --prompt shipped --runs 12 --batch 1,2,3,4`. Shipped
prompt, one arm per batch size, batch phase shifted each run. Native reasoning off; Cydonia not run.

| Batch | Calls | Tokens in / out | Must recall (lowest-highest run) | Drop keep | Must-forgets | Weight separation |
|---|---|---|---|---|---|---|
| 1 (shipped) | 792 | 614k / 11.9k | 0.86 (0.85-0.90) | 0.47 | 21 | 0.70 |
| 2 | 426 | 328k / 7.5k | 0.87 (0.85-0.90) | 0.28 | 12 | 0.71 |
| 3 | 304 | 235k / 6.2k | 0.80 (0.55-0.95) | 0.28 | 5 | 0.35 |
| 4 | 243 | 190k / 5.7k | 0.88 (0.80-0.95) | 0.26 | 3 | 0.14 |

- The endpoint is near-deterministic at temperature 0, so 12 runs are mostly repeats of each batch
  phase on 66 entries with 20 must-keeps. Batch 3's low runs are one phase.
- Batching adds an inconsistency: the repaid debt is lost 12/12 at batch 2 and 6/12 at batch 4
  (0/12 at batch 1), while the loan itself is kept 12/12 and 7/12. The Halvern delivery is lost
  4/12 at batch 4 (0/12).

### Prompt fix for batching (2026-12-02, cloud default)

Arms are in the probe (`--arms key:batch,...`). Tuned on the original fixture (4 runs), then scored on
`milestone-fixture-heldout.json` (135 entries, 41 must-keeps, 24 linked setups; written blind
to the prompt and results). `batchexample` was picked before the held-out run.

Held-out, 8 interleaved runs. Stale = the setup is kept and its outcome is gone, of 192 thread checks.

| Arm | Tokens in / out | Must recall | Drop keep | Stale | Lost | Weight separation |
|---|---|---|---|---|---|---|
| shipped, 1 | 936k / 19.8k | 0.97 | 0.65 | 7 | 0 | 1.14 |
| shipped, 4 | 261k / 8.7k | 0.88 | 0.27 | 15 | 8 | 0.51 |
| batchexample, 4 | 278k / 8.4k | 0.91 | 0.30 | 19 | 6 | 0.43 |
| batchrule, 4 | 278k / 8.4k | 0.90 | 0.27 | 16 | 7 | 0.51 |
| batchfull, 4 | 304k / 9.4k | 0.91 | 0.31 | 16 | 2 | 0.38 |
| batchexample, 2 | 510k / 11.4k | 0.94 | 0.42 | 12 | 0 | 0.77 |

- **No prompt arm fixes stale threads.** The tuning gains (0.84 to 0.91 recall, 0.73 separation) shrank on new stories.
- Batch 1 recalls more because it keeps nearly everything: junk 0.65, and 175 of 192 threads keep both ends.
- `shipped, 2` has no held-out run, so batchexample's effect at batch 2 is unknown.

### Selector in real play (2026-12-02, local save audit, counts only)

Files are dated by export, the models are unknown, and saves and logs may overlap.

- 10 sessions with stored verdicts: 17 of 292 aged summaries dropped (6%). By export month: July 3/96, October 5/176, November 9/20. No pins.
- 261 logged incremental requests: 256 new moments kept (98%), one new moment per request. The kept list reached 96 entries.
- November logs: 84 of 86 kept on arrival; 17 forgets. Forget does most of the dropping there.
- All 17 citations named a kept new moment, so the voided-citation failure never appeared. "Nothing notable" summaries: 0.
- Splitting the held-out junk figure: pure noise kept is 0.54 at batch 1 and 0.10 at batch 4 (shipped prompt); replaced setups 0.95 and 0.71.

### Story test: no selector, shipped selector, batch 4 (2026-12-02, cloud default)

`memory-story-probe.cli.ts`: the app's own digest band, selector and parser; interleaved arms; 4-turn
floor, 10k context, no Semantic Memory. Facts: 8 runs of 50 turns, 10 questions asked outside the story,
graded by patterns (replies re-scored after a grader typo). Dialogue: 6 runs of 50 turns on the interview corpus.

| Arm | Facts right | Facts in the request | Aged dropped (facts) | Narration in | Selector in / out | Dialogue turns | Aged dropped (dialogue) |
|---|---|---|---|---|---|---|---|
| keep all | 75/80 | 80/80 | 0/376 | 744k | 0 / 0 | 24/300 | 0/276 |
| shipped, 1 | 63/80 | 75/80 | 73/376 | 728k | 476k / 11.4k | 28/300 | 0/276 |
| batch 4 | 67/80 | 71/80 | 212/376 | 666k | 97k / 3.5k | 24/300 | 20/276 |

- Nothing was budget-trimmed in any arm, so nothing here covers sessions that outgrow the context.
- Dialogue sits at the floor in every arm (8-9% of turns, 0 in the last 8), so it cannot separate them.
- Batch 4 dropped the burned hand in 7 of 8 runs.
- Endpoint reports no cached tokens, so dollar savings are still unmeasured.
- Two smoke runs were discarded: an unfilled system prompt, then a judge that accepted replies holding no answer.

### Replay: same stories, four memory choices (2026-12-02, cloud default)

`memory-story-probe.cli.ts --replay`: the 24 facts chains' stored turns, 10 questions x 5 asks at
temperature 0.7, no "not stated" hint. Kept = the fact's source digest rides. `low` reasoning was
dropped: the endpoint returned the same text for none, low and high on three prompts.

| Arm | Right | Fact kept | Right when kept | Aged dropped | Selector calls, tokens in / out |
|---|---|---|---|---|---|
| keep all | 1043/1200 | 238/238 | 1043/1190 | 0/1128 | 0 |
| shipped, 1 | 996/1200 | 225/238 | 989/1125 | 208/1128 | 1224, 1428k / 34.2k |
| batch 4 | 888/1200 | 189/238 | 887/945 | 707/1128 | 288, 285k / 9.6k |
| one selection at the end | 614/1200 | 118/238 | 579/590 | 898/1128 | 24, 42k / 4.4k |

- **Regraded:** one selection at the end 579, batch 4 887, the other two unchanged. See the Formamorph AI fact check below.
- Paired by chain (sign-flip): keep vs shipped +47, p = 0.06; keep vs batch 4 +155, p < 0.001; keep vs big +429.
- Absence explains the misses. On the facts an arm kept, it answered at least as well as keep-all on the same facts (shipped 990 vs 985 of 1125; batch 4 888 vs 819 of 945; big 579 vs 511 of 590).
- Keeping everything hurt once: `owed` (a four-silver debt beside a repaid nine-silver one) was right 8/120 under keep-all, 22/120 shipped, 78/120 batch 4.
- Digest chars average 86-89 here; the chains came from one script and one model.

### Offline cost model: a turn with and without the selector (2026-12-02, no calls; modeled, not production)

`memory-cost-model.cli.ts`, all tables in [cost-model-tables.md](cost-model-tables.md). Run it from the repo root
(`--script dlg` takes the dialogue chains; `--totals` adds whole-story totals):

`npx vite-node testing/baseline/harness/memory-cost-model.cli.ts -- --data .scratch/keep-every-memory --prices <json> --totals --out <path>`

The untracked prices file holds `{ "input", "cached", "output" }` from the public list. Both arms are built by the
app's own pipeline on the 24 facts chains in Veilwood, the median bundled world, with default settings and 18% of
digests dropped. Later turns join chains; longer text joins neighbors.

Saving per turn, no cache / shared prefix cached (default window, Thinking Off):

| Lengths (summary, narration characters) | Turn 50 | Turn 100 | Turn 200 | Input tokens at 50, today / keep all |
|---|---|---|---|---|
| 86, 705 (stored) | 10.9% / 8.7% | 14.7% / 10.6% | 19.7% / 13.3% | 11,879 / 10,532 |
| 290, 705 | 18.0% / 12.8% | 30.0% / 22.4% * | 44.5% / 34.4% ** | 15,523 / 12,603 |
| 86, 1,600 | 9.0% / 6.4% | 12.4% / 8.3% | 20.0% / 13.5% * | 13,839 / 12,492 |
| 290, 1,600 | 15.5% / 10.1% | 27.8% / 19.6% * | 41.9% / 31.4% ** | 17,483 / 14,563 |

\* The band overflowed, so today's trimming decides what rides. \** The selector request also no longer fits the window,
yet it is priced as sent.

- **Drop rate.** 6% saves more. At 45% the mark passes only with no cache (5.9-8.4% at 50); cached it is 1.2-4.4%.
- **Windows.** No window from 8K to 64K flips a result.
- **Largest world** (Emberwatch, 8 stats, 35 items): 7.6-15.9% / 5.4-11.7% at 50, so the mark passes.
- **Precall planner.** It sends the memories twice. At 1,600-character narrations it passes only with no cache; with
  290-character summaries the cached bound is -3.9% at turn 100, where both bands overflow.
- **Cache discount.** With cached input at a tenth of the input price, 18% passes only with no cache (cached 1.8-4.0%
  at 50). At 45% keep-all then costs more at 50 (-1.0% to -11.3%).
- **Whole story to turn 50:** 7.3-13.2% / 5.5-10.1%. It is lower than turn 50 alone because early turns save less.
- **Formaquestion** (no cache). A question adds at most 292 input tokens. Eight a turn cancel the smallest saving.
- **Staged planning** reads no memories; only Precall does.
- **Dialogue chains (18):** 10.2-17.3% / 6.6-12.1% at 50, so the mark passes.
- **Lengths in real play** (one person's ten exports): 3, 12, 15, 16, 21, 25, 42, 47, 50, 100 turns. Two reach 50.

### Paid smoke: one story on Formamorph AI (2026-12-02, billed, testing key)

`memory-cost-smoke.cli.ts` (builds lists, sends the live pass, reports). Results and verdict:
[ticket 03](../../specs/keep-every-memory/issues/03-paid-smoke-story.md). Turns per arm are paired; percentages only.

- Real verdicts on Formamorph AI dropped 70% of turns on arrival, all filler, none of the ten planted facts.
- At 49-50 both arms hit the cache and removal saved 4.6% and 4.0%. Ticket 01 modeled 10.9% / 8.7% at 50 with an 18% drop.
- Narration is cached by chance: a miss in one arm moves a turn by about 15%. Pass 3 is the marked one.
- A non-streamed reply has no billed cost. Send `stream: true`.

| Request (pass 1, 8 measured turns) | Input | Cached, billed | Place between no-cache (0%) and prefix bound (100%) |
|---|---|---|---|
| milestoneSelect, today | 1,249 | 78% | 85% |
| narration, today / keep | 4,709 / 4,819 | 40% / 56% | 55% / 79% |
| choices | 2,335 | 76% | 81% |
| statUpdates | 1,662 | 70% | 78% |
| summary | 670 | 59% | 85% |
| narratedMove | 1,140 | 46% | 56% |
| planner (Precall), today / keep | 3,172 / 3,289 | 84% / 84% | 89% / 89% |

| Request (real verdicts, pass 3) | Input | Cached, billed | Place between bounds |
|---|---|---|---|
| milestoneSelect, today | 951 | 84% | 94% |
| narration, today / keep | 4,502 / 4,820 | 22% / 40% | 29% / 56% |
| planner (Precall), today / keep | 2,953 / 3,290 | 82% / 84% | 88% / 89% |

| Request (290-character summaries, pass 2) | Input | Cached, billed | Place between bounds |
|---|---|---|---|
| milestoneSelect, today | 2,350 | 53% | 57% |
| narration, today / keep | 5,638 / 6,060 | 47% / 38% | 73% / 62% |

### Formamorph AI fact check: 24 stories (2026-12-02, billed, testing key)

**Correction to the free replay above.** The grader read `lantern` refusals ("does not confirm", "has not shown")
and "promised to return it" as right, and missed "accepted it back". With the repaired grader
(`memory-fact-check.cli.ts -- regrade`), of 1200 an arm: one selection at the end 614 to **579**, batch 4 888 to
**887**, keep all 1043 and shipped 996 both unchanged (in shipped, two replies gained and two lost). Keep minus shipped stays +3.9 points, sign-flip p 0.060 to
0.063; the t interval is -0.1 to +8.0. Keep minus big: +35.8 to +38.7. Batch 4: +12.9 to +13.0. The story test did not change
(75, 63, 67 of 80). Every changed grade was read by hand.

`memory-fact-check.cli.ts`: the 24 stored facts chains, their text unchanged. Today's selector was asked turn by turn
on its own kept list. The questions ran on the replay's request, streamed, temperature 0 (the proxy forwards it), asked
once, each arm. The opening is not judged and always rides in both arms.

- Right: keep all 238/240, today 229/240. Paired by story: **+3.8 points, 95% +1.0 to +6.5**, sign-flip p = 0.016. No story favors today.
- Keep all misses only the two `key` facts that the summary never held. Today also misses 9 facts it let go; no arm misread a fact it held.
- Seven stories differ. `owed` carries 5 of the 9. Without it: +1.9, 95% +0.1 to +3.6, sign-flip p = 0.125. The bound and the sign-flip disagree there.
- Similar threads (`owed`, `repaid`, `lantern`): +6.9, 95% +1.1 to +12.8, p = 0.063. Plain facts: +2.4, 95% +0.1 to +4.7, p = 0.125.
- 8 of the 9 lost facts went through an honored Forget, 1 on arrival.
- Keep-all's known weakness (`owed` 8/120 on the free endpoint) did not appear: 24/24. Today's selector forgot the
  borrowing memory of both ended loans in all 24 stories (it kept each return), and the open four-silver loan in 5.

| Without | Keep minus today | 95% | Sign-flip p |
|---|---|---|---|
| recipient, repaid, watchword, lantern, key, or road (each) | +4.2 | +1.1 to +7.2 | 0.016 |
| promise | +3.7 | +1.1 to +6.4 | 0.016 |
| trade | +3.7 | +0.7 to +6.7 | 0.031 |
| burn | +3.2 | +0.7 to +5.8 | 0.031 |
| owed | +1.9 | +0.1 to +3.6 | 0.125 |

| Story | Dropped on arrival | Honored forgets | Malformed | Out of the final request | Captured source facts dropped | Right, today / keep |
| --- | --- | --- | --- | --- | --- | --- |
| 0 | 35 | 2 | 0 | 33/47 | none | 10 / 10 |
| 1 | 34 | 4 | 0 | 34/47 | owed | 8 / 9 |
| 2 | 37 | 2 | 0 | 35/47 | none | 10 / 10 |
| 3 | 36 | 3 | 0 | 34/47 | none | 10 / 10 |
| 4 | 35 | 2 | 0 | 33/47 | none | 10 / 10 |
| 5 | 34 | 3 | 0 | 32/47 | none | 10 / 10 |
| 6 | 34 | 4 | 0 | 33/47 | owed | 9 / 10 |
| 7 | 36 | 3 | 0 | 35/47 | owed | 9 / 10 |
| 8 | 34 | 5 | 0 | 35/47 | burn, owed | 8 / 10 |
| 9 | 36 | 2 | 0 | 34/47 | none | 10 / 10 |
| 10 | 36 | 3 | 0 | 35/47 | promise, owed | 7 / 9 |
| 11 | 32 | 3 | 0 | 31/47 | burn | 9 / 10 |
| 12 | 35 | 2 | 0 | 33/47 | none | 10 / 10 |
| 13 | 36 | 2 | 0 | 34/47 | none | 10 / 10 |
| 14 | 35 | 2 | 0 | 33/47 | none | 10 / 10 |
| 15 | 37 | 2 | 0 | 35/47 | none | 10 / 10 |
| 16 | 34 | 2 | 0 | 32/47 | none | 10 / 10 |
| 17 | 35 | 2 | 0 | 33/47 | none | 10 / 10 |
| 18 | 38 | 2 | 0 | 36/47 | none | 10 / 10 |
| 19 | 37 | 2 | 0 | 35/47 | none | 10 / 10 |
| 20 | 35 | 4 | 0 | 34/47 | trade | 9 / 10 |
| 21 | 36 | 2 | 0 | 34/47 | none | 10 / 10 |
| 22 | 37 | 3 | 0 | 35/47 | none | 10 / 10 |
| 23 | 35 | 2 | 0 | 33/47 | none | 10 / 10 |
| all | 849 (70.8%) | 63 | 0 | 811/1128 |  | 229 / 238 |

| Question | Arm | Right | Captured | Captured and rides | Wrong: not captured | Wrong: absent | Wrong: misread |
|---|---|---|---|---|---|---|---|
| recipient | today | 24/24 | 24 | 24 | 0 | 0 | 0 |
| recipient | keep | 24/24 | 24 | 24 | 0 | 0 | 0 |
| repaid | today | 24/24 | 24 | 24 | 0 | 0 | 0 |
| repaid | keep | 24/24 | 24 | 24 | 0 | 0 | 0 |
| promise | today | 23/24 | 24 | 23 | 0 | 1 | 0 |
| promise | keep | 24/24 | 24 | 24 | 0 | 0 | 0 |
| burn | today | 22/24 | 24 | 22 | 0 | 2 | 0 |
| burn | keep | 24/24 | 24 | 24 | 0 | 0 | 0 |
| watchword | today | 24/24 | 24 | 24 | 0 | 0 | 0 |
| watchword | keep | 24/24 | 24 | 24 | 0 | 0 | 0 |
| lantern | today | 24/24 | 24 | 24 | 0 | 0 | 0 |
| lantern | keep | 24/24 | 24 | 24 | 0 | 0 | 0 |
| key | today | 22/24 | 22 | 22 | 2 | 0 | 0 |
| key | keep | 22/24 | 22 | 22 | 2 | 0 | 0 |
| trade | today | 23/24 | 24 | 23 | 0 | 1 | 0 |
| trade | keep | 24/24 | 24 | 24 | 0 | 0 | 0 |
| owed | today | 19/24 | 24 | 19 | 0 | 5 | 0 |
| owed | keep | 24/24 | 24 | 24 | 0 | 0 | 0 |
| road | today | 24/24 | 24 | 24 | 0 | 0 | 0 |
| road | keep | 24/24 | 24 | 24 | 0 | 0 | 0 |
| similar threads | today | 67/72 | 72 | 67 | 0 | 5 | 0 |
| similar threads | keep | 72/72 | 72 | 72 | 0 | 0 | 0 |
| plain facts | today | 162/168 | 166 | 162 | 2 | 4 | 0 |
| plain facts | keep | 166/168 | 166 | 166 | 2 | 0 | 0 |
| all | today | 229/240 | 238 | 229 | 2 | 9 | 0 |
| all | keep | 238/240 | 238 | 238 | 2 | 0 | 0 |

### Blind story scripts and probe arms: pilot (2026-12-02, cloud default, free)

Three scripts of 110 turns: `orbital` (science fiction), `harbor` (1920s mystery), `court` (high fantasy). One agent each, with a
brief that forbade reading anything but the brief. Their context still held CLAUDE.md and the memory index, and the validator
printed a few assertion lines. Facts per script: 16-17 asked at turn 50, 27 at turn 110, with 2-3 and 4-5 whole pairs.

`memory-story-probe.cli.ts`: arms `keep`, `today` (frozen copy of the selector in `memory-frozen-selector.ts`), and `+new` on either
(the candidate trimming). The `facts` script keeps its 24 stored chains.

    ... --script orbital --arms keep,today --runs 1 --out chains-orbital.json
    ... --script orbital --replay chains-orbital.json --arms keep,today,keep+new,today+new --out rows-orbital.json
    ... --report rows-orbital.json,rows-harbor.json,rows-court.json [--answers]

- **Chains.** One chain played under each selector, 10,000-token window, never trimmed in play. Each question is asked twice at
  temperature 0.7, and no question offers "not stated". Arms with byte-equal requests share replies.
- **Long window.** Set from the pilot's own text, not the arm, so keep-all first overflows near turn 60: `orbital` 3,950 (turns 65
  and 67), `harbor` 3,900 (71 and 54), `court` 3,800 (65 and 48). At turn 110 keep-all holds 58-68 of 107 memories. Summaries average
  95-103 characters, so the windows are small. Real exports average about 290.
- **Fault found and fixed.** Seven questions asked how an unfinished thread stands, so a reply that held no fact could pass.
  The authors rewrote them blind to the results. The test now feeds every check 14 no-answer replies. Every pilot reply in each
  first run was read by hand. The tables use only the rerun, whose answers to the changed checks were read again.
  A review then found that `orbital` and `court` graded "the tenth or the sixteenth" right. The authors fixed it blind; the stored
  replies were graded again, which changed four wordings, all in `court`.
- **Grading by source turn holds here:** right answers with the source memory not riding are 2 of 236 asks at turn 50 and at most 1 of 324 at
  turn 110. The report lists them. A few cue steps fall in the last four turns before turn 50, where the narration could repeat a fact; these counts bound that.
- **The free selector drops little here:** 28% at turn 50 in `court`, 11-13% in the others, and 8-15% at turn 110.

Pilot, two chains a script. Right of asks, at the windows above:

| Turn 50 | keep | today | Wrong, keep: absent / misread | Wrong, today: absent / misread |
|---|---|---|---|---|
| facts (2 of the 24) | 33/40 | 25/40 | 0 / 5 | 6 / 7 |
| orbital | 46/64 | 46/64 | 0 / 18 | 6 / 12 |
| harbor | 47/68 | 43/68 | 0 / 21 | 4 / 21 |
| court | 43/64 | 43/64 | 0 / 21 | 10 / 11 |
| all | 169/236 | 157/236 | 0 / 65 | 26 / 51 |

| Turn 110 | keep | keep+new | today | today+new |
|---|---|---|---|---|
| orbital | 40/108 | 43/108 | 49/108 | 47/108 |
| harbor | 35/108 | 41/108 | 38/108 | 33/108 |
| court | 36/108 | 35/108 | 40/108 | 39/108 |
| absent / misread, all | 158 / 51 | 158 / 43 | 152 / 42 | 156 / 45 |

Paired by story, each script weighted the same, 95% t interval over pooled within-script variance:

| Comparison | Difference | sd of a pair | Chains for Q22 at 80% power, true difference 0 |
|---|---|---|---|
| keep minus today, turn 50 (8 stories) | +6.5 (+0.6 to +12.4) | 6.0 (df 4) | 32 |
| keep+new minus today+new, turn 110 (6) | +0.0 (-8.0 to +8.0) | 6.2 (df 3) | 34 |
| keep minus today, turn 110, not a mark (6) | -4.9 (-10.3 to +0.4) | 4.1 (df 3) | 15 |
| today+new minus today, turn 110 (6) | -2.5 (-6.1 to +1.2) | 2.8 (df 3) | 7 |

- **Two chains a script decide nothing.** The differences above are only for variance. The +6.5 rests on `facts` (+20.0); without it +2.0 (-5.3 to +9.2).
- **The small pilot underestimates the spread at random,** so the sample uses each sd's upper 80% bound: 9.3 and 10.7 points.
  The first replay's own sd, 9.5, agrees. **Chosen sample: 80 chains for facts (20 for each of 4 scripts) and 102 for long sessions
  (34 for each of 3).** The pilot chains count in it. They are kept although the checks were repaired after their replies were read, so ticket 05 also reports without them. The sample rules out a 3-point loss with 80% power when the true difference is zero. A true gain
  of 4 needs 14 and 19 chains.
- **By kind, the weakness shows:** replaced threads -11.8 for keep-all at turn 50 (-30.5 to +6.9) and pair-ended +16.7 (-1.9 to +35.3), both too wide to read.
- **At turn 110 the window, not the selector, costs the most:** about half of all asks are absent in every arm.
- The native-reasoning selector stays untested on this endpoint.

### Facts and long sessions: plan, written before the run (2026-12-02, cloud default, free)

- **Frozen:** the four scripts (checks, rejects, captures), the question frame and the refusal pattern, all as of `5c16f3d5e`. No check changes after this line.
- **Chains.** `orbital`, `harbor`, `court`: 34 each, runs 1-17 under `keep` and under `today`, pilot chains included. `facts`: the stored chains.
- **Facts test, turn 50, window 10,000:** the first 20 chains of each script by run, then by playing arm (facts: 7 keep, 7 shipped, 6 batch 4). 80 in all.
  Arms `keep`, `today`, and Semantic Memory at the default cap of 12: `keep+sem` (after the removal), `keep+semw` (all memories, with the
  selector's stored weights), `today+semw` (as today).
- **Long test, turn 110, at each script's fixed window:** all 34 of each blind script. 102 in all. Arms `today`, `today+new`, `keep+new`.
- Two asks a question at temperature 0.7. All arms of a chain ask side by side, and equal requests share replies. Pilot chains are asked again in this batch.
- **Mark (Q22):** the 95% lower bound of keep minus today (facts) and of keep+new minus today+new (long) is above -3. Paired by story, scripts weighted the
  same, spread pooled within scripts. A lower bound above 0 is a proven gain. Also reported, not marked: without the pilot chains, without `facts`, each fact left out.
- **Semantic Memory ranks by the question alone,** not by the probe's frame around it, and carries last turn's band over each played turn. Scene Recall is off.

### Facts and long sessions: results (2026-12-02, cloud default, free)

**Pass on both.** Run as planned: 80 stories at turn 50, 102 at turn 110, no call lost (a call retries up to 8 times), no check changed, no chain added after a look. Endpoint root `/home/fiery/gemma_deploy/model`.
Full tables, with every fact left out: [facts-and-long-tables.md](facts-and-long-tables.md). Two early smokes (`facts` keep1 at 50, `court` keep1 at 110) were run before the plan was written and discarded; they checked plumbing.

**Mark.** Points of 100, paired by story, scripts weighted the same.

| Test | Stories | Difference (95%) | Mark (> -3) | Reading |
|---|---|---|---|---|
| Facts, turn 50: keep minus today | 80 | **+3.9 (+2.0 to +5.8)** | pass | a proven gain on these scripts |
| Long, turn 110: keep+new minus today+new | 102 | **-0.2 (-1.1 to +0.7)** | pass | no difference shown |
| Long: today+new minus today (trimming alone) | 102 | +0.3 (-0.5 to +1.1) | above -3 | no difference shown |
| Long: keep+new minus today (both changes) | 102 | +0.1 (-0.9 to +1.1) | above -3 | no difference shown; worked out after the run |

| By script | Stories | Facts: keep minus today | Stories | Long: keep+new minus today+new |
|---|---|---|---|---|
| facts | 20 | +2.5 (-1.6 to +6.6) | | |
| orbital | 20 | +10.8 (+6.3 to +15.3) | 34 | +0.4 (-1.3 to +2.2) |
| harbor | 20 | +3.4 (+0.3 to +6.5) | 34 | -0.6 (-2.4 to +1.2) |
| court | 20 | **-0.9 (-5.0 to +3.1)** | 34 | -0.4 (-1.7 to +0.8) |

`court` alone does not meet the mark at turn 50; the mark is on the mean of the scripts.

| Also reported | Facts | Long |
|---|---|---|
| Without the pilot chains | +4.6 (+2.6 to +6.5), 72 stories | -0.1 (-1.1 to +0.8), 96 stories |
| Without `facts` | +4.4 (+2.2 to +6.6) | no `facts` stories |
| Without `orbital` | +1.6 (-0.4 to +3.7) | -0.5 (-1.6 to +0.6) |
| Without `harbor` / `court` | +4.1 / +5.6 | +0.0 / -0.1 |
| Each fact left out: lowest bound | +1.2 (`orbital burn`, `orbital cat`) | -1.3 (`orbital letter-bellamy` and five more) |
| `orbital burn` and `cat` both out, after the look | +2.1 (+0.2 to +4.0) | |
| Stories played by `keep` / the rest | +5.4 (37) / +2.4 (43) | +0.1 (51) / -0.5 (51) |

**Absent against misread.** Wrong asks, all scripts.

| Turn | Arm | Right | Not captured | Absent | Misread | Let go by the selector | Left out by the window |
|---|---|---|---|---|---|---|---|
| 50 | keep | 1747/2360 | 60 | 0 | 553 | 0 | 0 of 47.0 |
| 50 | today | 1651/2360 | 58 | 208 | 443 | 658/3760 (17.5%) | 0 of 38.8 |
| 110 | today | 1991/5508 | 181 | 2522 | 814 | 1013/10914 (9.3%) | 33.5 of 97.1 |
| 110 | today+new | 2007/5508 | 180 | 2556 | 765 | 1013/10914 | 33.7 of 97.1 |
| 110 | keep+new | 1996/5508 | 183 | 2574 | 755 | 0 | 43.4 of 107.0 |

The removal ends 208 absent answers at turn 50 and adds 110 misreads.

**Where keep is worse.** By kind of fact. Not marked, and not corrected for looking at four kinds.
- Turn 50, pair-open: -5.7 (-9.5 to -1.9). Largest: `orbital blanket` 15 against 28 of 40, `facts owed` 3 against 9 (a single fact, not in the kind table).
- Turn 50, `court book-kitchen` (a replaced place): 5 against 21 of 40.
- Turn 110, open: -1.2 (-2.0 to -0.4). Largest: `harbor kitten` 6 against 16 of 68, `court alias` 8 against 17. At turn 110 more memories overflow.
- Turn 50, open +8.6 (+6.0 to +11.1) and pair-ended +9.6 (+2.2 to +16.9) are gains. In keep+new minus today+new no other kind moves off zero.
- Turn 110, the trimming alone (today+new minus today): replaced +3.7 (+1.3 to +6.1), open -0.7 (-1.3 to -0.2).
- Turn 110, both changes (keep+new minus today, worked out after the run): replaced **+6.1 (+3.0 to +9.2)**, open **-1.9 (-2.8 to -1.0)**. The flat total is a trade: newer versions of a fact survive, old plain facts do not.
- Turn 50, keep+sem minus keep, pair-ended: -7.8 (-14.2 to -1.3). Largest: `court penknife` 14 against 33 of 40. Also `court postern-word` (replaced) 18 against 29.

**Semantic Memory, turn 50, Memory Cap 12.** Not marked.

| Arm | Right | Absent | Misread | Compared |
|---|---|---|---|---|
| keep+sem (no weights) | 1790/2360 | 12 | 490 | minus today+semw: **+5.8 (+3.9 to +7.6)**; minus keep: +2.2 (+0.7 to +3.7) |
| keep+semw (stored weights) | 1789/2360 | 24 | 481 | minus today+semw: +5.7 (+3.9 to +7.6); keep+sem minus it: **+0.0 (-1.3 to +1.4)** |
| today+semw (as today) | 1651/2360 | 223 | 420 | |

By script, keep+sem minus today+semw: facts +4.0 (+0.4 to +7.6), orbital +10.5 (+6.0 to +15.0), harbor +3.4 (-0.2 to +7.0), court +5.2 (+1.2 to +9.1). Lowest with one fact left out: +3.0.
The stored weights show no average effect; keep+sem minus keep+semw is -3.4 (-6.5 to -0.3) on `harbor` and +3.4 (-0.4 to +7.3) on `court`.
keep+sem minus keep is mostly `facts owed`: +0.9 (-0.6 to +2.4) without it.

**What this does not show.**
- The facts gain is partly one script: `orbital` gives +10.8 of it, and two of its facts most of that. Without `orbital` the gain is not proven. The interval covers stories within these four scripts; taking the scripts as the sample (4 means, 3 degrees of freedom) gives about -4 to +12, so it does not hold for any script.
- The long test has a low ceiling: 36% right, and 46-47% of asks are wrong because the memory is absent, in every arm. Its small spread (4.7) is partly that. It says the removal costs nothing more, not that long sessions work.
- The free endpoint lets few memories go (9.3% at turn 110), and the windows are small (3,800-3,950). A model that drops more is not covered; the paid run is later.
- Checks were repaired after the pilot replies were read, blindness is partial, and one model played and answered. The mark holds without the pilot chains, and without `facts`.
- Read by hand: up to two right replies and two wrong replies a fact, the wrong ones only where the memory rode, pooled over `keep`, `today`, `keep+sem` at 50 and `today+new`, `keep+new` at 110. The other arms were not read. Some grades are wrong ("You paid Odile the six dollars you had borrowed." counts wrong; "You promised to take the letter from Brother Cuddy at Saltgate Priory." counts right). No check was changed. The lean of these errors by arm was not measured.
- Semantic Memory ran at one cap (12) with one embedder, at turn 50 only. No dialogue, no settle check, no cost.

### Dialogue and played stories: setup rule, written before the setup search was read (2026-12-02, cloud default, free)

- **Fact found.** The stored chains send the bare action. The app (Thinking Off) sends `defaultNarrationUserPrompt`, which adds the voice
  clause. In the 102 stored blind chains an NPC speaks on 1% of turns in both arms. The stories of tickets 05 and 14 were played the same way, so
  their summaries come from that text. That limits those results; it does not reopen them.
- **Bar.** A turn speaks when an NPC says two or more complete quoted sentences (`splitQuotes`, the same rule as the older dialogue run). No AI judge.
- **Setup rule.** Each candidate is 50 turns with the shipped user message (`--user shipped`): `orbital`, `harbor`, `court` and the interview corpus.
  A setup qualifies when its `today` chains speak on at least a third of scored turns, and `today` lets go at least 10% of the memories older than the
  verbatim turns, pooled at turn 50. The choice uses these two numbers only, never an arm difference.
- **Stop rule.** No qualifying setup: stop and ask the user.
- **Bar corrected by the hand check, before the pilot.** `splitQuotes` cuts text into sentences before it finds quotes, so a quote of two
  sentences was lost, and lines of the player's counted for a character. `npcQuotes` (`memory-story-play.ts`) reads the quotes first, then the
  tags. About 20 control turns were read; the bar was right on each at the two-sentence line.
- **Search result, `today` chains only** (two runs of 50 turns each; old bar, then corrected bar, then let go of 92): `harbor` 27%, 54%, 17%; `orbital` 25%, 49%,
  16%; `court` 17%, 37%, 21%; interview corpus 80-90%, 80%, 1%. The three blind scripts qualify on the corrected bar only. The interview corpus speaks, but its
  selector drops nothing, so it cannot separate the arms. The marked setup is the three blind scripts, 110 turns, shipped user message.

### Dialogue and played stories: the plan, frozen before the first scaled run (2026-12-03)

- **Pilot.** Four runs of each arm (`keep`, `today`, `today-b`) on the three blind scripts, 110 turns, shipped user message, 97 minutes. It sets the sample
  and the pattern repairs, and takes no part in the result. It was read with the arms pooled; printing the pooled and the control level side by side showed
  that dialogue leans both ways by script. No arm difference was used for any choice.
- **Pilot levels, control.** Speech 42.7% of turns (`court` 30.5%, `harbor` 45.1%, `orbital` 52.6%), above the third as pooled; `court` alone is below it. Speech falls with
  length: first third 48-60%, last third 9-46%. Let go at turn 110: 10.6%, 2.8%, 10.8% (over turns 10 to 110: 12-25%, 3-5%, 12-23%).
- **Pattern repairs, after the pilot was read and before the freeze.** `magister-eye`: "does not startle" no longer counts. `sunniva-secret`: "gaze rarely leaving" no longer
  counts. Repeated phrases use five words: eight words repeat on 0.02% of phrases and cannot show a change.
- **The floor.** Natural recall hits 2% of cues and stale threads 6% (10 of the 17 stale hits are one cue, `meeting-place`). Twin plays end as `open` 8%, `ended` 0%, `other` 92%:
  most narrations stop before the character answers, or the answer is vague. The narrator rarely says a past fact when nothing asks for it, in every arm. These measures
  can show a loss only above a low level. Each cue's misses were read at two a cue; the misses were real.
- **Sample.** 43 runs of each arm on each script, 387 chains, about 17 hours. A chain's dialogue value has sd 8.6 in the pilot (27 degrees of freedom), 9.8 at its upper 80% bound;
  `keep` minus the mean of two controls then has sd 12.1, and 129 pairs give 80% power for a lower bound above -3 when the true difference is 0.
- **Run.** One batch, the arms mixed in one worker pool, runs 1 to 43. A chain that fails is played again. No result is looked at before the last chain; no chains are added after.
- **Marks.** Dialogue: the 95% lower bound of `keep` minus the mean of the controls, all turns, is above -3 points. Recall, stale threads, repeated phrases: no significant loss
  (recall's upper bound below 0, or the lower bound of the other two above 0). An unclear one is reported. Thirds of the story and the A/A difference are reported beside it.
- **Report only.** Twins, as `open` and `ended` rates. The 102 stored bare-action chains, graded by the same patterns, as a separate result.

### Dialogue and played stories: result (2026-12-03, cloud default, free): dialogue misses its mark

387 chains, 43 runs of each arm on each script, 14 hours, no chain lost, no empty turn. Tables: [dialogue-and-played-tables.md](dialogue-and-played-tables.md).

| Measure | Control | keep minus today (95%) | A/A (95%) | Result |
|---|---|---|---|---|
| Dialogue, turns that speak | 40.8% | -1.3 (-3.4 to +0.7) | +0.7 (-1.6 to +3.0) | **Misses** the -3 bound; no significant loss |
| Natural recall, cues hit | 2.6% | -0.4 (-1.4 to +0.5) | -0.1 (-1.1 to +0.9) | Unclear, at the floor |
| Stale threads, cues hit | 7.4% | -1.9 (-3.4 to -0.4) | +0.6 (-1.3 to +2.4) | Fewer stale threads; not robust to leaving one cue out |
| Repeated five-word phrases | 0.4% | -0.0 (-0.0 to +0.0) | -0.0 (-0.1 to +0.0) | No difference |
| Twins, `open` (report only) | 6.1% | +0.1 (-1.9 to +2.1) | -0.5 (-2.9 to +1.9) | No difference |
| Twins, `ended` (report only) | 0.2% | -0.0 (-0.4 to +0.4) | -0.2 (-0.7 to +0.2) | At the floor |

- **Dialogue by script and third.** `court` -1.9, `harbor` -2.0, `orbital` -0.1. First third -0.5 (-2.8 to +1.7), middle -2.7 (-5.9 to +0.6), last -0.9 (-4.0 to +2.3).
  The spread came out at 11.8, inside the planned 12.1; a true difference of 0 gave 80% power. The middle third of the A/A differs by +3.6 (+0.2 to +6.9) between two equal arms,
  so one third alone can differ that much by chance; the all-turns A/A is +0.7.
- **Hand read of the bar, after the result: it counts too much.** 33 turns were read, arms not shown. Of 12 turns at exactly two sentences, 4 hold one sentence that a tag splits
  ("Steady hands," he observes, "are the backbone of this place."). Of 12 turns at one sentence, 3 are the player's own words. The earlier hand check missed the split sentence.
  With a split sentence counted once, the control speaks on 33.6% (`court` 21.6, `harbor` 38.3, `orbital` 40.9), just over the third, and the difference is -0.6 (-2.3 to +1.2).
  That form was made after the result was read. It decides nothing.
- **Hand read of recall and stale hits** (up to three hits a cue, arms not shown). Recall: `horse` hits are right; `burn`, `sister` (Ceres as a place) and two of three `magister-eye` hits are not recall, so the
  measure is one cue. Stale: `meeting-place`, `rent`, `postern-word`, `coin-place`, `door-code`, `boot-balance` and `ship-day` are mostly right; `odile-cash` hits are other balances. Without
  `odile-cash` the stale difference is -1.9 (-3.3 to -0.5). The gain needs `rent`, `postern-word` and `ship-day`: leave any one out and the interval holds 0 (tables). `meeting-place` leans the other way (28 of 43 against 22 and 24).
- **Hand read of twins.** Most `open` grades are the player's own words ("the camera you lent her") or a loose match. All 6 `ended` grades (`keep` 2, `today` 3, `today-b` 1) were read: four
  are real mix-ups (two letters swapped twice, one said to be delivered, a cabin approved), in one the player says the camera is returned, one is a wrong grade. The narrations end before the answer or answer in mood. Twins cannot serve as the baseline for a later arm in this form; a cue that asks the
  fact outright, as the replay does, can.
- **Separation is small.** Averaged over spans of 20 turns, `today` leaves out 14-24% of the memories in `court`, 12-22% in `orbital`, 4-6% in `harbor`. At turn 110 that is 12.9%, 10.9% and 4.4%.
- **Stored bare-action chains (102, decide nothing).** No significant loss. Dialogue +0.3 (-0.5 to +1.2), on a level of 3%; recall +0.2; stale -0.8 (-3.4 to +1.7); repeated +0.0.
- **Chains and one-off scripts** are in `.scratch/keep-every-memory/dialogue-and-played/` of the main checkout (untracked).

### Retiring replaced memories by group (2026-12-26, cloud default and server-pc 31B QAT, free)

**Question:** can code pick the older memories closest in meaning to a new one, and then keep only the latest, or ask a model which ones are over?

**Setup.** For each new memory: the 5 closest older memories with similarity 0.55 or more. Two prompts must both name a memory before it goes (`both`).
Prompts were tuned on `milestone-fixture.json` only. Marks set before scoring: under 2% of current facts lost, and at least 50% of finished memories retired.
Probe: `memory-group-probe.cli.ts`. Hand labels for the long stories: `memory-group-gold.json`, made before any reply was read.

| Test | Finished memories retired | Lost |
|---|---|---|
| Held-out set, cloud, 3 runs | 52/72 (72%) | 3/123 must-keeps (2.4%) |
| Held-out set, 31B, 1 run | 17/24 (71%) | 0/41 must-keeps |
| Four 480-turn stories, cloud, 2 runs | 64/76 (84%) | 188/410 current facts (46%) |
| Four 480-turn stories, 31B, 1 run | 34/38 (89%) | 43/205 current facts (21%) |
| Same stories, old selector | 33/38 (87%) | 50/205 (24%) |
| Same stories, keep latest at 0.75 / 0.86 | 29/38 / 5/38 | 51/205 (25%) / 5/205 (2.4%) |

- **Verdict: misses the mark.** The held-out set is short, so each memory meets few newer ones. In a long story each memory is judged again and again, and the errors add up.
- **The strict count reads high.** A hand read of the 31B's losses found 18 of 143 distinct facts (13%) really gone. In the rest, the newer memory restates or settles the fact.
- **A higher floor helps, but not enough.** Applied afterwards to the 31B's stored replies: 0.75 retires 20/38 and really loses 4/143 (2.8%); 0.8 retires 10/38 and loses 1/143 (0.7%).
  No floor meets both marks. This was chosen after the result, so it decides nothing.
- **All 6 mixed memories were retired** in every long run: half of each still held.
- **Finding the group works.** The true older memory was among the 5 closest in 23 of 24 hand-labeled cases. The judgment is the weak part.
- Of the 31B's 279 retirements, the passing-moments filter already catches 43.
- **Cost:** about 1.2 short calls a turn, 735 tokens in and 10 out, 1.3 s a call on the 31B.
- **Not tested:** whether the narration improves. Ranking a replaced memory lower: see the next section.
- Runs: `memory-group/2026-12-26T07-51-12-093Z`, `07-54-32-730Z` (held-out), `07-54-35-715Z`, `07-57-17-432Z` (long). The baselines came from `.scratch/memory-groups/` (untracked).

### Ranking replaced memories lower (2026-12-26, no model calls)

**Question:** does a lower rank keep the gain of the section above without its losses?

**Setup.** `memory-group-rank.cli.ts` replays the stored verdicts through the app's own list: limit 100, half relevance, memory filter. Four 480-turn stories.
Marks set before scoring, each against today: current facts in the list fall by at most 2 points, and finished memories in the list fall by at least 50%.
The hand labels stand in for a perfect judge. They cover only the 38 finished memories.

| Replaced memory | 31B: current facts listed | 31B: finished listed | Cloud: current facts | Cloud: finished | Perfect judge: current facts | Perfect judge: finished |
|---|---|---|---|---|---|---|
| Today | 64.4% | 28.3% | 64.4% | 28.3% | 64.4% | 28.3% |
| Relevance x0.5 | +1.5 pt | -10% | -1.0 pt | -8% | 0.0 pt | -16% |
| Relevance x0.25 | +2.0 pt | -18% | -1.5 pt | -11% | +0.5 pt | -29% |
| Relevance x0 | -4.9 pt | -43% | -15.1 pt | -46% | +0.5 pt | -61% |
| Takes only a free place | -6.3 pt | -66% | -20.5 pt | -61% | +0.5 pt | -88% |
| Removed | -6.3 pt | -79% | -20.5 pt | -80% | +0.5 pt | -100% |

Finished = share of the finished memories that the list holds, over turns 100-479 with the turn's own action. Current facts = 205 questions (410 for the cloud's 2 runs).

- **Verdict: no version meets both marks.** The mild ones are safe and do little. The strong ones lose facts.
- **The idea has a low ceiling.** With a perfect judge, one more question of 205 finds its fact, and the list changes by under 2 of its 100 memories.
- **Today's list already limits the harm.** When a question asks about a replaced fact, the list holds the old memory in 25 of 52 cases, and never without the new one.
  The limit alone cuts finished memories to 15% from turn 260 on.
- **The larger gap is the other way.** 36% of current facts are not in today's list when a question asks for them.
- **Not tested:** whether the narration mixes up an old and a new memory that are both in the list.
- Runs: `memory-group-rank/2026-12-26T15-38-35-383Z` (31B verdicts), `15-38-35-177Z` (cloud), `15-38-35-453Z` (hand labels).
