# Spec: Stat Pick

Status: done
Status note: 2026-12-16 · tickets 01–03 landed, last landing f6fe1a002 · Review: spec text corrected. 2 gaps deferred to the backlog. · Closed red: eslint.rules.test.ts, src/lib/coref/characterMentions.test.ts, src/lib/formaquestion/worldIndex.test.ts (none in this effort's files).
Spec session: stat-pick — spec

Before the stat pass, a short call names the stats the turn moved. An empty pick skips the stat pass. A pick sends the stat pass with only the picked stats. The goal is fewer Formamorph AI tokens per turn, so a player's weekly allowance goes further; the cloud default must stay about as good as today.

Probe evidence: `testing/baseline/harness/stat-pick-probe.cli.ts` (the pick alone), plus a scratch script that ran the pick and the narrowed stat pass end to end (`.scratch/prompt-rewrite/newcases/subset.cli.ts`, with its community-world cases beside it).

## Problem Statement

Every turn with a live stat sends the full stat pass: the whole world block and every stat's reading and description, for every owner. Most turns move nothing. On Formamorph AI that call is a sizable share of each turn's billed tokens, and it is paid on idle turns too.

The full call also invents changes. Given 15 to 20 stats to answer for, the model moves stats the turn never touched. Worst case seen: Glowing Forest's bookkeeping stats say "always give its current value", and the change schema reads that value as a +1 on every turn. Locked stats drop the change, but scripts still see the ask through `delta.ai`.

## Solution

A new pass, the **Stat Pick**, runs after the narration and before the stat pass. It reads the narration and the same stat readings the stat pass reads, without the Game World block, and names the stats the turn moved.

- An empty pick sends no stat pass that turn.
- A pick sends the stat pass with only the picked stats, through the stat request's existing `omit` set.
- A pick reply the app can't read, or a failed pick call, sends today's full stat pass.

The player sees the same stat changes as today on turns that move stats, fewer invented ones, and no stat pass on idle turns.

## Rulings

- **Q1.** Test seam: one seam, the turn runner with a fake request adapter (ADR 0001). It asserts: an empty pick sends no stat request; a pick sends a stat request holding only the picked stats; an unreadable or failed pick sends the full stat request. Prompt quality is proven by probe numbers, not unit tests.
- **Q2.** The Stat Pick runs on every endpoint, on by default. One behavior everywhere.
- **Q7 (ticket 01 evidence).** An endpoint whose stat pass runs as text gets no pick: it keeps today's full stat pass every turn. On cloud the text-form pick let through only 78.1% of changed turns. This narrows Q2.
- **Q8 (ticket 01 evidence).** A world with its own Stats prompt gets no pick: it keeps today's full stat pass every turn. The pick can't see an authored rule such as a stat that moves every turn.
- **Q9 (ticket 01 evidence).** The bar holds with one small loss per model. Against the shipped full pass: cloud lost Vigor −1 on look-vane-57 (3/5 runs); the 31B lost Faith +2 on roles-emberwatch-31 (3/3). Every other changed turn matched.
- **Q10 (ticket 02 evidence).** The narrowed stat pass lands on every endpoint. End to end against the full pass: the 31B gains (exact +2.4 points, invented 18 → 0, input tokens per turn 2,214 → 1,496 with the pick); cloud loses entity stats the pick doesn't name (exact −5.3 points, gold cells 185 → 152 of 270). Standing rule: no endpoint-based prompts or behavior; a result that works best on Formamorph AI is a win. Overturn only on new evidence.
- **Q3.** A pick that names only fully locked stats still sends the stat pass. Scripts read the AI's raw ask through `delta.ai`; Glowing Forest's curses advance that way.
- **Q4.** The pick omits the Game World block. Probed: no world text let every changed turn through on the bundled cases (98.1%) and on the community cases (33/33), at about 70% of the with-world request.
- **Q5.** The pick fails open. Anything other than a readable pick sends the full stat pass, so a pick problem can cost tokens but never a stat change.
- **Q6.** The stat pass's prompt does not change. It sees fewer stats; its wording stays the shipped one.

## User Stories

1. As a Formamorph AI player, I want idle turns to skip the stat pass, so that my weekly allowance lasts longer.
2. As a Formamorph AI player, I want a turn that moves one stat to send a small stat request, so that I pay for one stat, not twenty.
3. As a player, I want every stat change the story shows to still land, so that the pick never costs me progress.
4. As a player, I want fewer stats moving on turns where nothing happened to them, so that my sheet matches the story.
5. As a player on the cloud default, I want stat changes about as good as today, so that the change costs me nothing.
6. As a player on a local endpoint, I want the pick to work the same way, so that behavior doesn't depend on where I play.
7. As a player, I want a pick reply the app can't read to fall back to the full stat pass, so that a bad reply never drops a change.
8. As a player, I want a failed pick call to fall back to the full stat pass, so that a network error never drops a change.
9. As a player in a world with stats on other characters, I want the pick to cover every owner the stat pass covers, so that a character's stat still moves when the story moves it.
10. As a world author, I want my stat descriptions to keep deciding what moves, so that I don't have to write anything new for the pick.
11. As a world author whose scripts read `delta.ai` on a locked stat, I want the AI's ask to still reach my script when the pick names that stat, so that my world's mechanics keep working.
12. As a world author with long stat descriptions, I want the pick to read them as the stat pass does, so that my triggers still count.
13. As a world author, I want an idle turn to leave my bookkeeping stats untouched, so that "always give its current value" can't turn into a +1.
14. As a player who reads the AI context line, I want the Stat Pick to show as its own call, so that I can see what each call cost.
15. As a player who turned stat updates off, I want no Stat Pick either, so that turning off the feature turns off its calls.
16. As a player in a world with no live stats, I want no Stat Pick, so that I don't pay for a call with nothing to pick.
17. As a player using the text stat pass (an endpoint that refuses schemas), I want the pick to still narrow it, so that the saving reaches every endpoint.
18. As a player re-rolling a turn's stats, I want the re-roll to run the pick again, so that a re-roll behaves like the live turn.
19. As a player with Concurrent Requests on, I want the pick to delay only the stat pass, so that other post-narration passes don't wait on it.
20. As a player, I want the Inventory pass's currency handling unchanged, so that money still settles through the Inventory pass.
21. As a developer, I want the pick's samplers pinned in `promptSamplers.ts`, so that every endpoint gets the same deterministic pick.
22. As a developer, I want the pick to carry its own request type, so that probes, telemetry and the AI context line can tell it apart from the stat pass.
23. As a developer, I want the turn runner to own the skip, so that the live turn, the re-roll and the parity harness share one behavior.
24. As a maintainer, I want probe numbers on the cloud default and on the hosted 31B before landing, so that the cloud stays similar and the hosted saving is measured.

## Implementation Decisions

- **A new turn pass, `statPick`.** It runs in the post-narration stage, due when the stat pass is due. Its request carries the narration and the stat request's readings (the same snapshot the stat pass builds), without the Game World block. It replies with a JSON object holding a `stats` array of `Owner/Stat` ids, as a schema request only; an endpoint whose stat pass runs as text gets no pick (Q7).
- **The stat pass depends on the pick.** Its readiness waits for the pick's result. Its request builds with `omit` holding every stat the pick didn't name. An empty pick marks the stat pass not due for the turn. Every pick outcome other than a readable list (unreadable, unknown stat names, failed call) leaves the stat pass as today.
- **Pick ids resolve against the stat request snapshot.** An id names an owner key and a stat key as the snapshot exposes them, so numbered keys and owner keys stay unique as they are today.
- **The stat pass prompt and its response schema don't change.** The schema narrows because the snapshot narrows.
- **Samplers.** The pick gets its own row in the per-prompt samplers, pinned like the other classification calls (low temperature, no penalty), and a short output cap.
- **Worlds with a Script Tool for stats.** An empty pick skips the whole stat pass, tool offer included. A narrowed stat pass still offers the world's tools exactly as today. Probed: tool-earning turns were let through 30/30 on cloud and 12/12 on the 31B.
- **Pick reply reader.** The reader accepts `Owner/Stat`, `Owner - Stat` and `Owner: Stat`. On cloud, 10% of text-form replies used the last two, and a fail-open reply pays for both calls.
- **Reply form.** The pick names moved stats as a list. A yes/no field per stat is out: on cloud it padded whitespace to the output cap in 4% of replies under a strict schema.
- **Narrowed readings (ticket 02 ruling).** A narrowed stat pass holds only the picked stats in every owner's readings: global, Player Character and in-scene entities. Narrowing is owner-scoped. The Inventory pass's currency omit keeps today's global-only scope. The re-roll's stat pass narrows too. The text stat pass never narrows, because a text-pass endpoint gets no pick (Q7).
- **Prompt home.** The pick prompt lives with the other prompts in `GamePrompts.ts`, as an editable default like the stat pass's, with its own prompt group entry.
- **Pick readings (ticket 01 ruling).** The pick carries every reading the stat pass's system prompt carries except the Game World block: stat descriptions, traits, persona, in-scene entities with stats, and notes. That matches the probed arm. The wording is the probe's list form. While the Inventory pass is due, the pick's system prompt also carries the item-effects line, as the stat pass's does.
- **Editable parts (ticket 01 ruling).** A system prompt and a user prompt, each an editable default, in the Trackers prompt group beside Stats. The reply format line rides on the system prompt, out of the author's reach.
- **Endpoint and reasoning (ticket 01 ruling).** `statPick` is its own request type with its own sampler row (temperature 0.2, no penalty) and its own reasoning row. Its endpoint always follows the Stats endpoint, so the schema-or-text choice matches the stat pass.
- **Concurrent requests (ticket 01 ruling).** With Concurrent Requests on, the stat pass waits for the pick inside the post-narration batch and every other pass goes out at once. Serial: the pick goes right before the stat pass.
- **Not a Tool target (ticket 01 ruling).** The pick is not in the Tools tab's Offered To list, and `offeredTo` parsing does not accept it. Tools stay on the stat pass. The prompt preset gains the two pick prompts (additive shape change).
- **Out of the save.** The pick result is a per-turn request detail. It doesn't join the stored turn or the save envelope. No export-shape change.

## Testing Decisions

- A good test drives the turn runner through the request adapter and asserts on the requests it sent and the stat changes it landed. It never reaches into the pass internals.
- **The one seam (Q1):** the turn runner with a fake request adapter, as the existing runner and parity tests do. Cases: empty pick → no stat request; one pick → a stat request whose schema and readings hold that stat only; unreadable reply → full stat request; failed pick call → full stat request; stat updates off → no pick request; a locked stat picked → stat request still sent.
- **Prior art:** `planTurn.test.ts` and `runningTurn.test.ts` for runner behavior with fake adapters; the parity fixture tests for request shape stability.
- **Probe numbers gate the prompt**, per the probe skill: the pick alone on the bundled cases and on the community cases (Glowing Forest, Fantasy Futanari), and the pick plus the narrowed stat pass end to end. Both the cloud default and the hosted 31B (`npm run live:hosted-ai` in FormamorphServer, testing key only). Bar: no changed turn lost against the full stat pass, and on cloud an exact-match rate within the cloud's batch noise of today's.

## Out of Scope

- Skipping the Weather or Inventory passes. The same pattern may apply; it gets its own spec after this one lands.
- A player-facing setting for the pick (Q2: on everywhere).
- Leaving locked stats out of the pick or the stat pass (Q3).
- Fixing Glowing Forest's "always give its current value" wording. That's the author's world; the pick avoids the symptom.
- Changing the stat pass prompt (Q6).

## Further Notes

Measured on the hosted 31B, 3 runs each:

| Case set | Arm | Changed turns let through | Idle turns skipped | Pick input tokens |
|---|---|---|---|---|
| Bundled worlds (129 cases) | pick, with world | 96.2% | 94.4% | ~1,070 |
| Bundled worlds | pick, no world | 98.1% | 98.6% | ~740 |
| Community (32 cases) | pick, with world | 33/33 | 49/63 | ~2,960 |
| Community | pick, no world | 33/33 | 48/63 | ~2,330 |

End to end on the community cases (3 runs): the full stat pass found 36/36 gold changes and invented 84. The pick plus the narrowed stat pass found 36/36 and invented 3. Stat-pass output fell from about 237 to 30 tokens per call. Counting the pick on every turn, the pair cost 0.82× the full stat pass in billed tokens on these long-description worlds; on the bundled worlds the pick request is about a third the size, so the saving there should be larger (not yet measured end to end).

**Cloud evidence is still to come for the shipped arm (no world).** The one cloud run so far (with world, 5 runs) let 98.9% of changed turns through, named 69.6% of gold cells (188/270) against the full pass's 65.6% in the same batch, and skipped 48% of idle turns. A cell the pick misses is lost for that turn, so the probe bar above must hold on cloud before landing. The cloud saving is small: half its idle turns still send the full pass, plus a pick call on every turn.

The pick costs one extra serial call before the stat pass, about 2.6 s median on the 31B.

### Ticket 01 probe rows (shipped wording, JSON pick, no world text)

| Case set | Model | Changed turns let through | Idle turns skipped | Pick input tokens |
|---|---|---|---|---|
| Bundled (129) | cloud, 5 runs | 100% (265/265) | 55.2% (196/355) | ~767 |
| Bundled | cloud, with-world control | 97.0% (257/265) | 31.0% (110/355) | ~1,096 |
| Community (32) | cloud, 5 runs | 55/55 | 45/105 | ~2,352 |
| Community | cloud, with-world control | 55/55 | 47/105 | ~3,016 |
| Bundled (129) | hosted 31B, 3 runs | 96.9% (154/159) | 97.2% (207/213) | ~745 |
| Community (32) | hosted 31B, 3 runs | 33/33 | 51/63 | ~2,328 |

- Tool turns: 30/30 cloud, 18/18 31B. Unreadable replies: 0.
- Losses against the shipped full stat pass (Q9): cloud none with the reworded opening (look-vane-57 Vigor −1 was lost 3/5 before it). 31B: roles-emberwatch-31 Faith +2 lost 3/3; cap2-slime-13 Assimilation +1/+2 lost 1/3.
- The 31B pick probe sent `promptType: "statUpdates"` through live:hosted-ai until ticket 03 deploys.

### Ticket 02 end-to-end rows (pick plus narrowed stat pass against the full pass, one batch per model)

| Set | Model | Arm | Exact | Gold cells | Invented | In tok/turn | Out tok/turn | Stat calls |
|---|---|---|---|---|---|---|---|---|
| Bundled (124) | cloud, 5 runs | full | 82.1% | 185/270 | 13 | 2245 | 64 | 100% |
| Bundled | cloud | picked | 76.8% | 152/270 | 29 | 2097 | 37 | 69.4% |
| Community (32) | cloud, 5 runs | full | 68.1% | 25/60 | 113 | 3548 | 254 | 100% |
| Community | cloud | picked | 63.1% | 15/60 | 37 | 4019 | 56 | 71.9% |
| Bundled (124) | hosted 31B, 3 runs | full | 95.2% | 159/162 | 18 | 2214 | 84 | 100% |
| Bundled | hosted 31B | picked | 97.6% | 156/162 | 0 | 1496 | 33 | 42.5% |
| Community (32) | hosted 31B, 3 runs | full | 79.2% | 25/36 | 3 | 3491 | 249 | 100% |
| Community | hosted 31B | picked | 87.5% | 36/36 | 0 | 3291 | 25 | 46.9% |

- Tokens per turn count every call, the pick included. Paired exact, picked − full: cloud bundled −5.3 [−9.3, −1.4], 31B bundled +2.4 [−0.1, +4.9].
- Cloud losses are mostly entity stats the pick never names (Bram Vigor, Odette Stock, Wick Trust). Landed per Q10.
- On the turn an endpoint first refuses the schema, the stat pass's text fallback goes out narrowed. When the pick names only entity stats, which the text pass skips, the fallback is the full text pass instead (Q5). Later turns take the text pass with no pick (Q7).
