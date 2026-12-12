# Spec: Context Selection

Status: ready-for-agent
Spec session: context-selection — spec

## Problem Statement

The narration request carries the world by location, not by need. Everyone here gets a full block. Everyone in sublocations, reachable places and the "known here" list gets a summary, whether the turn touches them or not. Small local models lose instruction-following as context grows, so idle blocks cost quality as well as tokens.

At the same time, what the turn does need is often missing. On two 60-turn playthroughs, the prompt held only 2 of the 16 locations the turns needed. It held 37 of 48 needed lore entries with names, and 26 of 48 when the player used role words and pronouns. Local models cannot use tool calls to look the rest up.

Focused Thinking tried to fix the first half with an AI Focus Classifier. The classifier missed its bar (ticket 01), and tickets 02 to 04 were never built.

## Solution

**Context Selection** decides, in code and before narration, which records the narration gets and at what detail. It runs keys over the player's action and the previous narration:

- **Names:** a word-bounded scan for record names, aliases and keys.
- **Pronoun:** the entities named in the previous action and narration.
- **Meaning:** an entity or location whose "name — description" is close in meaning to the action.
- **Semantic Lore:** the existing semantic lore match.
- **Recall:** the existing lexical recall over earlier turns.

Each selected record gets a **tier** (Full, Summary, Name Only) and a **here mark** (here or not here). Narration renders through new `selected` scopes on the existing Entities, Location and Dictionary chips.

The work runs in two stages:

1. **Iterate outside the app.** A pure module does the selection. A narration A/B probe replays captured turns with today's context against the selected context. The runs show in the Probe Viewer.
2. **Ship last, moved (Q54, Q55).** Narration without a plan keeps its full context, so the selection does not ship in front of it. The Story Planning spec ships it behind a plan.

Beats that drive selection are in the Story Planning spec, `docs-internal/specs/story-planning/spec.md` (Q15, Q55).

## Rulings

| # | Ruling |
|---|---|
| Q1 | This spec supersedes Focused Thinking. Its spec closes `wontfix` with a pointer here. Its Q28 carries over: tiers follow what the turn needs, not where an entity is |
| Q2 | Phase 1 is the simple form only: code-side keys decide the context |
| Q3 | The here mark is its own field on every selected block, separate from the tier. A present, idle entity can get Name Only; an absent, central one can get Full |
| Q4 | Iteration happens in a narration A/B probe that replays captured turns. Both arms write run records to the Probe Viewer |
| Q5 | Tier by key strength. Names or Pronoun hit → Full. Meaning hit only → Summary. Here with no hit → Name Only. Not here with no hit → left out |
| Q6 | Lore is in or out: today's keyword activation plus Semantic Lore and Meaning hits, cap 3. The current location stays Full. A location a key finds gets Summary, marked not here |
| Q7 | The bar, each against the in-batch control arm: needed-record coverage not lower; prompt tokens lower; narration fact errors not higher. Fact errors are narration that contradicts or invents against a needed record, labeled blind by a subagent. The user's read of starred cases in the viewer breaks ties. No fixed token-saving target |
| Q8 | Iterate on the cloud default model, 5 or more runs per arm. One confirmation run on local MeroMero, in a window the user agrees to, before the mode is built |
| Q9 | The selection is a pure, unit-tested module under the app's library from the start. Both probes import it. It is not wired into any turn until the final step |
| Q10 | Tiers reach the prompt through a `selected` scope on the existing Entities, Location and Dictionary chips. A prompt places them like today's blocks |
| Q11 | The selected context replaces the broad blocks: entities in sublocations, in reachable locations and known here, and reachable locations. Only key-selected records, the current location and the here names list remain |
| Q12 | Phase 1 keeps the borrowed values: meaning cosine 0.39, cap 1 per kind; Semantic Lore 0.39, cap 3; no carry-over beyond the Pronoun key. A sweep runs only if the bar fails |
| Q13 | Each narration probe run records the selection settings (thresholds, caps, active keys) and a hash of the selection module in its run header |
| Q14 | Without the embedder, the Meaning and Semantic Lore keys are skipped. Names, Pronoun and Recall still run |
| Q15 | Beats are out of scope and get their own spec once phase 1 meets its bar. The selection's input leaves room for a beat key |
| Q16 | Phase 1 changes the narration request only. Choices, stat updates and the other passes keep today's blocks |
| Q17 | The Experimental Thinking Mode runs the selection; the prompt decides how it shows. Another preset without selected chips gets today's context |
| Q18 | The request inspector shows each selected record with its tier, here mark and the keys that found it. This replaces Focused Thinking ticket 04 |
| Q19 | The narration A/B uses a fixed, pre-registered sample of 40 turns over both worlds, mixing named, role-word and choice turns, 5 runs per arm. Coverage and tokens are scored on every captured turn with no narration call |
| Q20 | Phase 1 runs no planner. Both probe arms drop the captured plan directive. Planning returns with the beats spec |
| Q21 | Seams: one new seam, the selection function. Chip rendering is tested through the existing chip-values seam; the probes reuse the retrieval scorer's tests |
| Q22 | A selected chip with no selection (the Experimental preset under another mode, or a failed selection) renders the scope it replaces: here, sublocations, reachable, known, and keyword lore. The worst turn equals today's |
| Q23 | Meaning cap is 1 per kind: 1 entity and 1 location. Meaning runs over entities and locations only; lore's meaning key is Semantic Lore. The Lore row's "Meaning" means Semantic Lore |
| Q24 | Names is the word-bounded scan of name, aliases and keys over the action, for all three kinds. The module never runs the app's keyword activation. The caller may pass today's keyword-activated lore ids; they come out as lore with the key "keyword" |
| Q25 | Pronoun fires only when the action names no entity and holds he, she, him, her, they or them |
| Q26 | Only entity and location records carry a tier and a here mark. Lore and turn records are "in", with neither; the output type is a union by kind. Records carry world ids; Recall records carry the turn number |
| Q28 | Every key skips lore whose `enabled` is false; the caller passes runtime lore. The retrieval scorer, which sees only authored JSON, marks every authored entry enabled ("live at some point"). Ticket 03 replays runtime state, so its arms use real toggles |
| Q29 | Fallback shape (refines Q22): one `selected` token renders, with no selection, the replaced scopes' bodies in roster order (here, sublocations, reachable, known) inside its one placement, each at the token's own axes. Every record outside here carries the not-here mark, as a selection would. Each part equals today's scope render plus that mark. The Content axis stays offered and shapes only the fallback; every other Entities row applies to selected blocks as it does to Here |
| Q30 | Here mark form: only "not here" prints. Markdown: a "Not here" line under the block heading. Plain: "(not here)" after the name. XML: `here="false"`. Name Only records are always here and carry no mark |
| Q31 | Location `selected`: the current location in full, then each selected other location as a summary marked not here. Fallback: current, sublocations and reachable. The current location renders at the token's axes; the outer ones render as summaries marked not here (names under Name content), as today's prompts place them. For Location this overrides Q29's "each at the token's own axes"; Entities keeps Q29 |
| Q32 | Dictionary gets a second axis, `scope`, with `selected`: the selection's lore as resolved runtime entries, split Background / Foreground by each entry's position as today. No selection → today's keyword lore |
| Q33 | The selected arm splices: the captured body stays byte-for-byte except the blocks Q11 replaces and the lore sections, which become the `selected` chip renders at the first removed block's position. Runtime state comes from the captured prompt: current location, here names, keyword lore ids; a lore entry is enabled when authored enabled or present in that turn's prompt. Previous narration and digests come from the capture, not from A/B replies |
| Q34 | Probe headers: "Current Location", "Entities" and today's lore headers. The Entities block gets a pre line that explains the not-here mark, written per the prompt-writing guide; it is the draft ticket 04 places in the Experimental preset |
| Q35 | Coverage scores the labeled captured turns; tokens score every captured body. Tokens are real counts from the Probe Viewer's endpoint counter (cached by hash), never an estimator |
| Q36 | The no-embedder arm runs in the same batch as a third arm: control, selected, selected without embedder, sharing one in-batch control. Fact errors are labeled for all three |
| Q37 | The sample keeps about 12 choice turns (6 per world). Their needed records come from a blind subagent using the method of the committed retrieval choice labels (action and prior narration only), reused where that file already covers the turn. They live in the sample file, marked sample-only, committed before any A/B run |
| Q38 | The first A/B did not meet the bar (user, 2026-12-11): selected 50 fact errors vs control 46. Ticket 06 iterates: reword the not-here line, add an arm that keeps one-line summaries for broad-block records the selection leaves out (reopens Q11 for that arm only), and run 10 runs per arm. No meaning sweep yet |
| Q39 | Ticket 06 shapes (spec session, 2026-12-11). A one-liner is one line per left-out broad-block record: name, pronouns, summary (the description's first sentence when no summary), with the not-here mark. Left-out sublocations and reachable locations get one-liners too, after the selected places. The one-liner is a chip-side flag on the chip selection input (`oneLiners`), not a token axis, so it adds no Chip Options UI or copy; the module and its hash do not change, and the run header records the flag per arm. If the arm wins, a later ticket adds a token axis with copy. Entities order: Full, Summary, Name Only, one-liners. Three arms: control, selected, selected plus one-liners; no-embed is dropped this batch. The new Entities pre sentence: "An entry marked Not here is elsewhere when the turn starts. It joins the scene when the player's action goes to it or calls for it." The Location block keeps its mark with no pre line |
| Q41 | Q7 reopens (user, 2026-12-11): this effort measures what selection sends, not what the model writes. The bar, each against the in-batch control arm: needed-record coverage not lower; prompt tokens lower. Fact errors and precision (records sent but not needed) are reported, not gating; fact errors move to a later prompt effort. On this bar, both ticket 06 arms pass. Next: a miss breakdown of the 06 run sorts each needed record no arm sent by cause, to pick the next selection key |
| Q40 | Coref key (user, 2026-12-11; grilled in a side session). **Scope:** follow-up pronouns and role words only; no role-word key, so first mentions (the innkeeper turn) stay out of scope. **Read:** one read after submit, before the narration request, of the last narration with the action appended (the action alone yields nothing: the model never outputs singletons). **Naming:** the turn's stored Mention Reading and the player's corrections first; a fresh name vote only when they name nothing. **Tier:** same as Names. **Fallback:** the coref key replaces the Pronoun key only when Character Mentions is ready; off, non-English or not downloaded, the Pronoun key runs as today. **Locations:** the model already clusters places (LitBank labels all ACE types); map place clusters to location records by name and aliases, a bare "here" to the current location; hand-label a small place gold set, retrain only if it scores badly. **Saved readings:** place links are saved in each turn's reading (additive save-shape change); contributions stay people-only. **Harness:** an `onnxruntime-node` dev dependency runs the real TS host, small model. Facts (checked 2026-12-11): latency on the 4090 bench is 35–50 ms small WebGPU, 180–370 ms small WASM, 50–80 ms big WebGPU; other hardware and browsers unmeasured. Ticket 06's Tessin turn is not a coref gap: that record was selected and still flipped |
| Q42 | Iteration two (user, 2026-12-11), from the 06 miss breakdown (every miss repeats in all 10 runs: selection is deterministic per turn). **Scorer:** a needed record counts only when its own rendered entry is in the request at full or summary tier; Name Only does not count, and lore about a character does not cover the character. The 06 run is re-scored offline with it. **Recall:** the harness renders recall picks where the app does, through the same code path. **Carryover key:** when the action names no record, records (entities and lore) named in the previous action and narration join at summary tier. **Pronoun:** the Pronoun key drops its gate and runs on every action with a pronoun, named entity or not. **Cosines:** the run record logs the top 5 entity, lore and recall cosines per turn, below-threshold ones included. **Run:** requests only, no narration calls: every arm's request for all 40 turns, scored for coverage and tokens (Q41); fact errors are not measured. **Arms:** control; the 06 one-liner arm unchanged; a new arm with one-liners, carryover and the ungated Pronoun key. Recall renders in both selected arms. **Later:** here-state from the action's move (Tessin is marked Not here from the turn-start location); concept records below the meaning threshold, judged from the logged cosines |
| Q43 | Presence pivot (user, 2026-12-11). Bare narration needs more context, not less; the effort first makes presence consistent: a mentioned person keeps their real state, an absent one never arrives, a present one is never placed elsewhere. Ticket 07 is parked; selection resumes on the presence field and drops its own `here` flag and not-here line. **Values:** In scene, Here (quiet), Nearby (place), Elsewhere (true Position), Away; the Movement tag folds into the same line (Strict: stays there / stays here; following; waiting). **Detail:** In scene and Here full, Nearby summary, Elsewhere and Away one-liner (name, pronouns, summary) with the place. **Elsewhere set:** Known Here, relationship pulls, and anyone the action or the last narration mentions; never the whole cast. **Probe:** bare narration, cloud default model, arms control (today's layout), A (one block, a Presence line per entry) and C (blocks grouped by presence, place and tag on the entry). New scripted cases, one per rule: ask where someone is, mention an Away person, call over a Strict nearby person, a companion follows, a move turn, a quiet Here person. Smoke on ~5 cases, then 8 runs per arm. **Score:** blind-labeled presence errors (an Elsewhere or Away person arrives, a here person is placed elsewhere, a Strict person walks over or follows, a where-is answer contradicts the state) and prompt tokens. **Bar:** fewer presence errors than control; tokens at most 10% over control. **Chips not decided:** the probe renders both arms through a temporary probe-only renderer; whether the shipped form changes the old ENTITIES scopes or adds a roster scope is decided after the winner, from its shape. **08 build (spec session, 2026-12-11):** states scripted in each case's chip scene on Emberwatch; arms replace only the four entity blocks; mentioned = the Names key over the action and one scripted prior exchange; Away carries no place; control keeps today's tags and gets no mentioned entries; labelers never see the arm. **Later:** habits (the schedule row in words), its own probe; planning mode |
| Q44 | One Here value (user, 2026-12-11), reopening Q43's values on the 08 evidence. The narrator gets **Here** for everyone at the player's place; In scene and Here (quiet) are no longer separate values in the prompt. Taking part stays a player-side fact. Evidence: quiet-here had the most errors in every 08 arm (control 7, A 2, C 5), and each one placed Albus elsewhere: the model read "not yet taking part" as "not here". Arm H (A with one Here value) is rerun on quiet-here against control, A and C, 8 runs per arm. Local rerun (cloud down, HTTP 530), LM Studio gemma-4-e4b-it-heretic Abiray Q4_K_M, run `presence-layout/2026-12-11T19-01-08-550Z`: errors control 1, A 1, C 2, H 0, all whereIs on Albus; H tokens 1.8% under control. Caveat: the GGUF metadata names HauhauCS Aggressive, and a temperature-0 check shows it is not the cloud build. The base E4B (Q8_0) fails the same check. Cloud rerun (engine restarted after the outage; temp 1.0, top_k 64, top_p 0.95 read from `/render`), run `presence-layout/2026-12-11T19-17-30-962Z`: control 4, A 2, C 5, H 5, all whereIs on Albus. On cloud, one Here value did not cut the quiet-here errors; A stays the best arm. MeroMero 31B rerun (`g4-meromero-v2-31b-i1`, run `presence-layout/2026-12-11T19-24-11-870Z`): control 5, A 2, C 0, H 0. Gemma 4 31B rerun (the Formamorph AI model, Q4_K_M, run `presence-layout/2026-12-11T20-24-29-217Z`): 0 errors in every arm. Cloud noise rerun (same settings, run `presence-layout/2026-12-11T20-39-37-057Z`): control 6, A 5, C 3, H 3, all whereIs on Albus. Across the two cloud runs: control 10, A 7, C 8, H 8 of 16; the arms are within noise of each other on cloud. |
| Q45 | Layout H ships (user, 2026-12-11). The presence layout is H: one block, a Presence line per entry, one Here value (Q44). Evidence: 0 errors on MeroMero 31B and Gemma 4 31B, and the lowest tokens of every arm (1.8% under control). On the cloud model the arms are within noise: across two runs H had 8 quiet-here errors of 16, control 10. The chips question is settled in Q46–Q50. |
| Q46 | H reaches prompts through a new `roster` scope on the Entities chip and a new `presence` field: `<ENTITIES\|roster.presence.markdown>`. The old scopes stay as they are. Other scopes may use the `presence` field |
| Q47 | Only the default narrator prompt switches to `roster` in the first ticket. The choices, planner and director prompts keep today's four blocks until each has its own probe numbers |
| Q48 | `roster` sets each entry's detail by presence (Q43): Here full, Nearby summary, Elsewhere and Away a one-liner. A chip's detail axes only lower it, never raise it |
| Q49 | `selected` stays its own scope and builds on `roster`. With no selection it renders exactly what `roster` renders. With a selection it renders the picks at their tiers, each with the `presence` field, and drops its own here mark and not-here line |
| Q50 | No migration. A world's own prompt with the old four chips renders as today. Authors add `roster` from the chip picker. No export-shape change |
| Q51 | Ticket 09 shapes (spec session, 2026-12-11). The narrator chip is `<ENTITIES\|roster.presence.norange.nodescription.markdown>`, byte-equal to probe H. Mentioned people come from a per-turn `mention` (action, last narration) on the chip scene, filled only by the narration render; other prompts and previews list no mentioned people. `selected` prints the Presence line only when the chip carries `presence`, as `roster` does. Name content with `presence` prints `Name (Presence line)`, the way it folds Movement today. Open Chat keeps the old four entity chips until it has its own probe (Q47); its parity test accepts the four in place of `roster` |
| Q52 | Ticket 07 arms on Layout H (user go-ahead, 2026-12-11), replacing Q42's **Arms** text. Control: the captured request with the shipped `roster` chip in place of the four old entity blocks. Both selected arms: the same chip with scope `selected`, one-liners on; the second adds carryover and the ungated Pronoun key. Every arm's scene gets the turn's `mention` (Q51). The selection records drop their `here` flag (Q43); places keep the not-here line. Scorer: a one-liner that carries the record's text counts as summary tier, since Layout H sends Elsewhere and Away people that way; the report counts those separately. The 06 re-score uses 06's stored requests, and 06 and 07 numbers compare only against their own control |
| Q53 | Recall form (spec session, 2026-12-11), refining Q42. Recall picks render as digests in the recap exchange, in turn order, through the app's own recap code, because Q27 searches digests and the app sends digests there. The remembered-scene exchange stays for semantic picks. A pick the history already holds is skipped. The limit is 5 picks. Control gets none. The run reports the picks added and their tokens per arm |
| Q54 | Bare narration is never selected down (user, 2026-12-11), reopening Q11, Q16 and Q17 for it and applying Q43. Narration without a plan always gets Layout H in full; the selector removes nothing from it. Why: the keys only follow the action and the last turn, so selection hides what the narrator could bring in unprompted and pulls the story toward what was already mentioned. The Q41 bar cannot see this: it scores only records the action calls for. Evidence from the 07 run: the carryover arm cuts people who are here to a bare name about twice per turn (86 over 40 turns). Sublocations stay as one-liners, marked not here. Selection that replaces context waits for a plan to follow, in the planner spec (Q15). An add-only selector is not ruled out and not planned: Layout H plus the carryover picks would send 69 of 88 needed records against 63, token cost unmeasured. The MeroMero run (Q8) is not needed until a plan-driven selection exists |
| Q55 | The final step moves to the Story Planning spec (user, 2026-12-11; its Q16). Ticket 04 closes: that spec reworks the Planning mode in place, so a separate Experimental Thinking Mode is not needed. Ticket 05 closes: its inspector work moves there. User stories 10, 11 and 13 leave this spec with them. This spec ships the selection module, the `selected` scopes, Layout H and the probes |
| Q27 | Recall calls the lexical recall function over the earlier turns' digests, at its own limit (5). No meaning recall |

## User Stories

1. As a player on a small local model, I want narration to get only the records this turn needs, so that the model follows its instructions better.
2. As a player, I want the character I name to arrive in the prompt with full detail, so that the narration describes them correctly.
3. As a player, I want "she" or "the guard" to reach the entity the last turn was about, so that I don't have to repeat names.
4. As a player, I want a place I ask about to reach the narration even when I am not there, so that the narrator can describe it.
5. As a player, I want an absent character the turn talks about marked "not here", so that the narrator doesn't put them in the room.
6. As a player, I want an idle character here to stay in the scene as a name, so that the narrator doesn't forget they are present.
7. As a player, I want lore I refer to by meaning ("cast out", "winter") to reach the narration, so that the world stays consistent.
8. As a player without the embedder, I want selection to still work with names and pronouns, so that the mode never makes a turn worse than today.
9. As a player, I want a failed selection to fall back to today's context, so that one bad turn never loses the scene.
10. As a player, I want to pick an Experimental Thinking Mode, so that I can try the new context on my own model.
11. As a player, I want the Experimental preset to work under any Thinking Mode, so that switching modes never breaks my prompt.
12. As a player who edits prompts, I want selected chips I can place in my own preset, so that I control order and headers.
13. As a player, I want the request inspector to show why each record was sent, so that I can see what the narrator was given.
14. As the developer, I want the selection to be one pure function, so that I can test it without a model server.
15. As the developer, I want the probes to import the same selection code the app will run, so that what I measure is what ships.
16. As the developer, I want a narration A/B probe that replays captured turns, so that I can compare today's context with the selected one on real turns.
17. As the developer, I want both arms in the Probe Viewer side by side, with prompt diff and token counts, so that I can read the difference instead of trusting a summary.
18. As the developer, I want coverage and token numbers on every captured turn, so that the cheap checks use the whole corpus.
19. As the developer, I want fact errors labeled blind, so that the quality check isn't my own opinion.
20. As the developer, I want a fixed, pre-registered 40-turn sample, so that iterations compare the same turns.
21. As the developer, I want each run header to name the selection settings and module hash, so that I never compare runs from different code by mistake.
22. As the developer, I want each selected record to carry the keys that found it, so that I can see which key earns its tokens.
23. As the developer, I want the meaning and lore keys switchable in the probe, so that I can measure the no-embedder case.
24. As the developer, I want the planner out of both arms, so that selection is the only variable.
25. As the developer, I want a confirmation run on MeroMero before the mode is built, so that the result holds beyond the cloud model.
26. As the developer, I want stars on the cases I should read, so that ties go to a real read of the narration.
27. As an author, I want my world's entity, location and lore text used as written, so that selection needs no new authoring.
28. As an author, I want aliases and keys to count for the Names key, so that the names I already set up keep working.
29. As the developer, I want Focused Thinking closed with a pointer here, so that no one builds its tickets.
30. As the developer, I want the selection input to leave room for a beat key, so that the beats spec can add one without a rewrite.

## Implementation Decisions

**Context Selection module.** A pure function under the app library. Its input is:
- the player's action and the previous action and narration
- the world's entities, locations and lore entries
- who is here and the current location
- the earlier turns' digests, for Recall
- an optional embedder or precomputed vectors
- the settings: thresholds, caps and active keys

Its output is a list of selected records. Each one carries its kind (entity, location, lore, turn), its id, its tier, its here mark, and the keys that found it. It never calls a model. The input leaves room for a later beat key.

**Keys.** The module owns the five keys. It uses the app's existing lexical recall and semantic lore functions, not copies. The retrieval probe's key code moves out of the harness into this module, and the retrieval scorer scores against the module's output. The retrieval numbers must not move when the code moves.

**Tier rules (Q5, Q6).**

| Record | Found by | Tier | Here mark |
|---|---|---|---|
| Entity | Names or Pronoun | Full | its real place |
| Entity | Meaning only | Summary | its real place |
| Entity here | no key | Name Only | here |
| Entity not here | no key | left out | — |
| Current location | always | Full | here |
| Other location | any key | Summary | not here |
| Lore | keyword, Semantic Lore or Meaning | in (cap 3 for the meaning keys) | — |
| Earlier turn | Recall | in, as a digest in the recap (Q53) | — |

**Chips (Q10, Q22).** The Chip Scene gains an optional selection. The Entities, Location and Dictionary chips gain a `selected` scope. It renders the tiers with each block's here mark. With no selection, a `selected` scope renders the scope it replaces. The selection is a per-turn value, like activated lore, not scene-derived.

**Narration A/B probe (Q4, Q19, Q20).** A new probe replays the captured narration request bodies. The control arm sends today's context; the selected arm sends the selected chips in their place. Both arms drop the plan directive. The probe writes run records in the Probe Viewer's format, one arm each, with request, output, token counts and evidence spans. The run header records the selection settings and the module hash (Q13). Coverage and tokens score every captured turn without narration calls. Narration and fact-error labels run on the 40-turn sample.

**The sample.** 40 turns over Emberwatch and Vane Hollow, mixing named, role-word and choice turns. It is fixed before the first A/B run and does not change between iterations.

**Fact-error labels.** A blind subagent reads each narration with the turn's needed records. It marks claims that contradict or invent against them. It does not see which arm wrote the narration.

**The final step (Q17, Q18).** Not built here (Q54, Q55). The version below runs with no planner, which Q54 rules out. The Story Planning spec replaces it.
- A new Thinking Mode value, Experimental, runs the selection before narration, with no planner.
- The Experimental preset replaces its broad blocks with the selected chips.
- The request inspector lists each selected record with its tier, here mark and keys.
- Settings change only by the new mode value. The world and save export shapes do not change.

## Testing Decisions

- A good test drives the selection function with a small world and a turn, and asserts on the selected records: tier, here mark and keys. It never asserts on internal helpers.
- The selection module gets unit tests for every row of the tier table, the no-embedder case, and the caps.
- Each guard must bite: a test is proved by putting the bug back and watching it fail.
- Chip rendering is tested through the existing chip-values tests: a Chip Scene with a selection renders the tiers and here marks; one without renders today's scopes.
- The retrieval scorer's existing tests stay green after the key code moves. The retrieval probe re-run reproduces the earlier numbers.
- Prior art: the chip-values tests, the retrieval scorer tests, the turn-runner tests, and the Probe Viewer's run-loader tests.

## Out of Scope

- Planner or storyboard beats that drive selection (Q15, the Story Planning spec).
- Any pass other than narration (Q16).
- Tuning thresholds and caps, unless the bar fails (Q12).
- Carry-over of selected records across turns beyond the Pronoun key.
- The Focus Classifier and every Focused Thinking ticket.
- Changes to world or save export shape.
- Blind judging in the Probe Viewer.

## Further Notes

- Evidence so far, from the retrieval tests: names precision 88%, Pronoun 55%, Meaning 33–68% at 0.39 cap 1, Semantic Lore 62–71% on role-word turns. All keys together add under 1 record per turn.
- The captures in the scratch folder hold every narration request body. The probe replays those bodies, so no new playthrough is needed.
- The glossary already uses **Presence** for every place an entity can be. This spec uses "here mark" and "not here" for the field, and never "presence".
- The tier names Full, Summary and Name Only describe the rendering. They replace Focused Thinking's Focus, Mentionable and Unused.
