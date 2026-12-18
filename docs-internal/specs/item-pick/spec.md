# Spec: Item Pick

Status: done
Status note: 2026-12-18, tickets 01–03, last landing 5075a5a44 (server 72fa1ed8db). Review: spec text corrected; one comment fixed in ea10d7781. Closed red: src/App.screenFocus.shell.test.tsx (2 tests fail under full-suite load and pass alone; not Item Pick code). 10 mutant gaps deferred to the backlog.
Spec session: item-pick — spec

Before the Inventory pass, a short call names the item and money changes the turn made. An empty pick skips the Inventory pass. Any other outcome sends today's Inventory pass unchanged. The goal is fewer Formamorph AI tokens per turn, so a player's weekly allowance goes further. This is the Stat Pick pattern applied to items.

Probe evidence: `testing/baseline/harness/item-pick-probe.cli.ts` (sampled) and `item-pick-lik.cli.ts` (P(skip)), which read the app's prompt. They started as a scratch probe; ticket 02 moved them into the harness. The case file stays untracked. The cases come from private and community worlds, so the case file stays out of the repo, as the Stat Pick community cases did.

## Problem Statement

A world with items, item instances or settling currencies sends the Inventory pass on every turn. That call carries about 950 tokens of operation rules, the Items Here block, the action and the narration, plus a JSON schema. On the probe's cases it averaged about 2,200 input tokens. Most turns move no item and no money, and the player pays for the call anyway.

## Solution

A new pass, **Item Pick**, runs after the narration and before the Inventory pass. It reads the player action and the narration, without the Items Here block or the world, and lists each change as who did what to which item.

- An empty pick sends no Inventory pass that turn.
- A pick with any entry sends today's Inventory pass, unchanged.
- A pick reply the app can't read, or a failed pick call, sends today's Inventory pass.

The player sees the same item and money changes as today, and no Inventory pass on idle turns.

## Rulings

- **Q1.** Item Pick only decides whether the Inventory pass runs. The Inventory pass's prompt, readings and schema stay the shipped ones. Nothing the pick names reaches the Inventory pass.
- **Q2.** Item Pick mirrors Stat Pick. It is on by default on every endpoint, with no setting. It fails open (Stat Pick Q5). An endpoint whose Inventory pass runs as text gets no pick (Stat Pick Q7). Worlds can't author an Inventory prompt today (only system, choices and stat prompts), so Stat Pick Q8 has nothing to apply to here.
- **Q3.** Landing needs two numbers, both from ticket 01. The first is the share of real Inventory calls that come on idle turns. The second is the end-to-end probe. It lands only if tokens per turn drop on the hosted 31B. The probe's break-even is about 34% idle turns; the case set is 50% idle.
- **Q4.** The extra serial call on changed turns is accepted. The probe reports the added time.
- **Q5.** The reply form is verb-act: a `changes` array of `{who, did, item}` entries. `did` comes from a closed list of deeds. `item` is free text, or "money". The pick reads the player action as well as the narration: without the action, the pick missed a gift whose narration starts after the handoff.
- **Q6.** Item Pick gets the same four surfaces as Stat Pick: an editable prompt in Settings, its own request type and endpoint row (following the Inventory endpoint), a request-line glyph and a hosted breakdown row.
- **Q7.** The name is **Item Pick**.
- **Q8 (ticket 02).** The deed list gains "broke or destroyed" if it holds. Ticket 02 adds 3–4 yes cases where `lose` or `change` is the only op, ranks with and without the deed by P(skip) on the 31B, confirms sampled, and ships the deed only if no case regresses.
- **Q9 (ticket 02).** No re-roll sends the Inventory pass alone today; the turn runner covers re-rolls, so no re-roll code. The user prompt keeps the probed wording and the raw player action.
- **Q10 (ticket 02, user).** The Inventory prompt's label becomes "Inventory Updates", mirroring "Stat Pick" and "Stat Updates". Item Pick joins the breakdown's Inventory group, which keeps its "Inventory" label, so no group shares a name with one of its prompts.
- **Seam.** One seam: the turn runner with a fake request adapter, as Stat Pick Q1.

## User Stories

1. As a Formamorph AI player, I want idle turns to skip the Inventory pass, so that my weekly allowance lasts longer.
2. As a player, I want every item change the story shows to still land, so that the pick never costs me an item.
3. As a player, I want every payment the story shows to still settle, so that the pick never costs me money or gives it away.
4. As a player, I want gear I put on or take off to still update my slots, so that my equipment matches the story.
5. As a player, I want an item I eat, drink or use up to still leave my inventory, so that my stock matches the story.
6. As a player, I want a hidden item the story uncovers to still be revealed, so that searching pays off.
7. As a player, I want a pick reply the app can't read to fall back to the full Inventory pass, so that a bad reply never drops a change.
8. As a player, I want a failed pick call to fall back to the full Inventory pass, so that a network error never drops a change.
9. As a player on the cloud default, I want item changes as good as today, so that the change costs me nothing.
10. As a player on a local endpoint, I want the pick to work the same way, so that behavior doesn't depend on where I play.
11. As a player on an endpoint that refuses schemas, I want today's Inventory pass every turn, so that a weak text pick never drops a change.
12. As a player in a world with no items and no settling currencies, I want no Item Pick, so that I don't pay for a call with nothing to pick.
13. As a player who turned the Inventory prompt off, I want no Item Pick either, so that turning off the feature turns off its calls.
14. As a player who reads the AI context line, I want Item Pick to show as its own call with its own glyph, so that I can see what each call cost.
15. As a Formamorph AI player, I want Item Pick to show as its own row in the hosted usage breakdown, so that I can see where my allowance went.
16. As a player who edits prompts, I want Item Pick's prompt editable in Settings beside the Inventory prompt, so that I can tune it like the others.
17. As a player who routes prompts to different endpoints, I want Item Pick to follow the Inventory endpoint, so that the pick and the pass agree on schema support.
18. As a player with Concurrent Requests on, I want the pick to delay only the Inventory pass, so that other post-narration passes don't wait on it.
19. As a player re-rolling a turn, I want a re-roll that sends the Inventory pass to run the pick first, so that a re-roll behaves like the live turn.
20. As a player whose stats depend on currencies, I want stat-backed money to keep settling through the Inventory pass, so that Stat Pick and Item Pick don't drop it between them.
21. As a world author, I want my items and placements to keep working with no new authoring, so that the pick costs me nothing.
22. As a developer, I want the pick's samplers pinned in the per-prompt samplers, so that every endpoint gets the same deterministic pick.
23. As a developer, I want the pick to carry its own request type, so that probes, telemetry and the AI context line can tell it apart from the Inventory pass.
24. As a developer, I want the turn runner to own the skip, so that the live turn, the re-roll and the parity harness share one behavior.
25. As a maintainer, I want the real idle share and the end-to-end probe numbers before landing, so that the saving is measured, not assumed.
26. As the server operator, I want the server to book Item Pick as its own prompt type, so that hosted usage and billing stay itemized.

## Implementation Decisions

- **A new turn pass, `itemPick`.** It runs in the post-narration stage, due when the Inventory pass is due and that pass runs as a schema request. Its request carries the player action and the narration. It carries no Items Here block, no persona and no world block.
- **The Inventory pass depends on the pick.** Its readiness waits for the pick's result. A readable pick with no entries marks the Inventory pass not due for the turn. Every other outcome (entries, unreadable reply, failed call) leaves the Inventory pass exactly as today.
- **Reply schema.** A strict JSON schema: an object with a `changes` array, at most 8 entries, each `{who: string, did: enum, item: string}`. The deeds list is closed. The probe's list: gained, found, took, gave, bought, sold, paid, was paid, ate or drank, used, put on, took off, dropped, uncovered. The app reads only whether the array is empty.
- **Prompt.** The probe's wording is the starting point: an item-spotter role, short "what counts" and "what to name" rules, and the format line last. It lives in the prompts module as an editable system prompt and user prompt in the Trackers group beside Inventory. The reply format line rides on the system prompt, out of the author's reach, as Stat Pick's does.
- **Request type and samplers.** `itemPick` is its own request type, with its own sampler row (temperature 0.2, no penalty), its own reasoning row, and an output cap of about 160 tokens. Its endpoint always follows the Inventory endpoint.
- **Surfaces.** The request-line glyph, the request status label, and the hosted breakdown's inventory group gain `itemPick`. The prompt preset gains the two pick prompts (additive shape change).
- **Concurrent requests.** With Concurrent Requests on, the Inventory pass waits for the pick inside the post-narration batch, and every other pass goes out at once. Serial: the pick goes right before the Inventory pass.
- **Not a Tool target.** The pick is not in the Tools tab's Offered To list.
- **Stat-backed currencies.** The Stat Pick's currency omit is unchanged. An idle turn skips both passes; a turn that pays names money, so the Inventory pass runs and settles it.
- **Out of the save.** The pick result is a per-turn request detail. It doesn't join the stored turn or the save envelope. No world or save export-shape change.
- **Server.** FormamorphServer adds `itemPick` to its prompt types. It deploys before the client release that sends it.

## Testing Decisions

- A good test drives the turn runner through the request adapter and asserts on the requests it sent and the item changes it landed. It never reaches into the pass internals.
- **The one seam:** the turn runner with a fake request adapter. Cases: empty pick → no Inventory request; a pick with entries → the shipped Inventory request; unreadable reply → the Inventory request; failed pick call → the Inventory request; Inventory pass not due → no pick request; text-pass endpoint → no pick request and the text Inventory pass.
- **Prior art:** the Stat Pick runner tests, `planTurn.test.ts` and `runningTurn.test.ts` for runner behavior with fake adapters; the parity fixture tests for request shape stability.
- **Probe numbers gate the prompt**, per the probe skill. The pick alone and the pick plus the Inventory pass end to end, on the 81-case set, against today's Inventory pass in the same batch. Both the cloud default (5+ runs) and the hosted 31B (`npm run live:hosted-ai` in FormamorphServer, testing key only; server-pc's 31B for the pick-only rows). Bar: no changed turn lost against the full pass on the 31B, and tokens per turn below today's on the 31B. A cloud dip is reported, not a veto. Any wording change is ranked first by gold likelihood (P(skip)) on the 31B, then confirmed sampled.
- **Idle share.** Ticket 01 reads the share of real Inventory calls that recorded no operations, from what the hosted server logs. If the logs don't hold it, the ticket reports that and stops for a ruling.

## Out of Scope

- Narrowing the Inventory pass to the items the pick names (Q1).
- A player-facing setting for the pick (Q2).
- Changing the Inventory pass prompt or schema.
- A text-form pick for endpoints that refuse schemas.
- Skipping the Weather pass. The pattern may apply; it gets its own spec.

## Further Notes

Probe rows, scratch probe, 81 cases (39 changed, 40 idle, 2 either, excluded), full Inventory pass as the in-batch control. Tokens per turn count every call: the pick on every turn, plus the Inventory pass when the pick lets the turn through.

| Model | Arm | Changed turns let through | Idle turns skipped | Pick input tokens | Tokens per turn vs today |
|---|---|---|---|---|---|
| 31B (server-pc), 3 runs | full pass | 100% (117/117) | 87.5% | ~2,156 (pass) | 2,234 |
| 31B | item list, no Items Here | 97.4% | 80.8% | ~585 | 86% |
| 31B | item list, with Items Here | 99.1% | 87.5% | ~859 | 96% |
| 31B | **verb-act** | **100%** | **92.5%** | ~643 | **85%** |
| cloud, 5 runs | full pass | 95.9% (187/195) | 91.0% | ~2,186 (pass) | 2,245 |
| cloud | item list, no Items Here | 100% | 16.0% | ~601 | 121% |
| cloud | verb, no action | 97.4% | 82.5% | ~638 | 89% |
| cloud | **verb-act** | **100%** | **74.0%** | ~659 | **95%** |

- On the 31B, an idle turn drops from ~2,220 to ~870 tokens and a changed turn rises from ~2,260 to ~2,960.
- The item-list forms list every item the narration mentions, so they skip few idle turns on cloud. The closed deed list is what makes the pick skip.
- verb-act's idle let-throughs on the 31B: an NPC using an item on the player (consecrated oil), an NPC serving tea, an NPC handing over a board. The full pass let 15 idle turns through on the same cases.
- Billed cost is not yet measured. Cached prompt tokens cost less, and the Inventory pass's system prefix is stable, so the billed saving may be smaller than the raw count.
- Run times: 31B main run 27m52s (729 requests), verb-act 7m19s (243 requests); cloud verb-act 1m43s (405 requests).

### Real idle share (ticket 01)

Of 28,040 hosted Inventory calls from 2026-11-18 to 2026-12-18 (Gemma 4 31B, 117 subjects, ok and not retried), **about 88% were idle**, far above the ~34% break-even.

- Method: the server keeps no reply text, only output tokens. An empty reply is 6–10 tokens on the server; probe replies with operations start at 41.
- Split: ≤15 tokens 24,168 · 16–34 tokens 526 · ≥35 tokens 3,346. Idle share is 86.2% at a ≤15 cutoff and 88.1% at ≤34.
- Stable: daily 82–93%, by client version 85–89%, by tier 87–88%.
- Per world: not available. The usage table has no world field.
- 102 calls hit the output cap and count as changed.

At 88% idle, the 31B probe's per-turn figures (idle ~2,220 → ~870, changed ~2,260 → ~2,960) give about 0.88 × 870 + 0.12 × 2,960 ≈ 1,120 tokens per turn against ~2,230 today, roughly half.

### Wording review (2026-12-18)

A review proposed three variants of the verb-act wording. None beat it, so the probe wording stays.

| Arm | Change | 31B sampled, idle skipped | 31B E[idle skipped] | Cloud idle skipped (same batch) |
|---|---|---|---|---|
| verb-act | none | 92.5% | 36.7/40 | 81.0% |
| tight deeds | "put on/took off" → "started/stopped wearing or wielding"; "was paid", "uncovered" dropped | 92.5% | 37.1/40 | 77.0% |
| end-state | the non-change list replaced by "name an item when the turn ends with it in new hands, in a new place, worn differently, or used" | 90.0% | 36.9/40 | 74.5% |
| both | tight deeds + end-state | 90.0% | 36.8/40 | 80.5% |

- Every arm let 100% of changed turns through on both models. E[changed let through] was 39.0/39 on each arm.
- The same verb-act wording skipped 74% and 81% of idle turns on cloud in two batches, so cloud noise is about 7 points.
- The 31B's remaining idle let-throughs are NPCs handling scene props (consecrated oil, tea, a contract board). A player-scope wording would drop them but would also skip NPC-only item changes, which the Inventory pass records today. That is a scope decision, not wording, and the case set has no NPC-only changes to measure it.
- Gap: the deed list has nothing for an item changing state or being destroyed (the Inventory pass's `change` and `lose` ops). No case tests either one alone.

**Gold likelihood fits this pass on the 31B.** The scorer reads P(skip), the probability that the `changes` array closes empty, from one greedy decode with `n_probs` plus a forced step after `[`. It agreed with the sampled 3-run majority on 321 of 324 case-arms. Only 6 values fell between 0.05 and 0.95. Two of the three disagreements were on `emberwatch-q-haggle` (P 0.82–0.89, sampled 0/3 skips), and the third was an "either" case. It took 12m49s for four arms, against about 35 min sampled. Use it to rank wordings on the 31B, then confirm the winner with a sampled run. Cloud stays sampled. Scorer: `testing/baseline/harness/item-pick-lik.cli.ts`.

### Ticket 02 probe rows (app wording, 84 cases: 42 changed, 40 idle, 2 either)

The 84 cases are the 81 plus 3 where only `lose` or `change` happens (Q8).

**Deed check (P(skip), 31B).** With "broke or destroyed", 42.0/42 changed turns were let through and 36.0/40 idle turns skipped. Without it, 42.0/42 and 37.0/40. The deed flipped `emberwatch-q-haggle` (P(skip) 1.00 → 0.00), so it is not shipped. The 3 new cases scored P(skip) ≈ 0 both ways.

**Sampled, full pass vs pick in the same batch:**

| Model | Arm | Changed let through | Idle skipped | Unreadable | Tokens per turn |
|---|---|---|---|---|---|
| 31B (server-pc), 3 runs | full | 126/126 | 105/120 | 0 | 2,248 |
| 31B (server-pc) | pick | 126/126 | 111/120 | 3 | 1,952 (87%) |
| hosted 31B (live:hosted-ai, testing key), 3 runs | full | 126/126 | 116/120 | 0 | 2,214 |
| hosted 31B | pick | 126/126 | 113/120 | 3 | 1,894 (86%) |
| cloud, 5 runs | full | 202/210 | 184/200 | 0 | 2,260 |
| cloud | pick | 210/210 | 148/200 | 2 | 2,170 (96%) |

- No run lost a changed turn that the full pass caught. On cloud, the full pass missed 8 changed turns that the pick let through.
- The case set is about half idle. At the real 88% idle share (ticket 01), the saving is much larger than the table's 86–87%.
- Cloud skips 74% of idle turns, so its saving is small. That is a report, not a veto.

