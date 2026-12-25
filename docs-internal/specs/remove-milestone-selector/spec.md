# Spec: Remove the Milestone Selector

Status: done
Status note: 2026-12-19. Tickets 01–10 closed (06 wontfix). Last landing a471597bb. Review: spec text corrected. 2 gaps deferred to the backlog. Gates green on 2026-12-19.
Spec session: remove-milestone-selector — spec

The game stops asking the AI which turn summaries to remember. Every summary stays a memory until the player forgets it or the prompt has no room. **What this effort verifies first:** removal lowers the cost of a turn on long saves on Formamorph AI, and no quality measure loses more than 3 points. Probes run on server-pc before any paid call; the build follows only if they pass.

Supersedes [Keep Every Memory](../keep-every-memory/spec.md). Its evidence stays on record; its definition of "better" (direct fact questions only) and its cost bar do not carry over. Evidence: the [semantic memory notes](../../notes/semantic-memory-roadmap/notes.md) (2026-12-02 onward) and that spec's ticket verdicts.

## Problem Statement

After each turn the game sends the Milestone selector request: it judges which new summaries join long-term memory. On Formamorph AI it is the third most expensive request, and its cost grows with the save. Its prompt resends every kept memory on every turn, with no size limit, so on long saves it becomes a large share of each turn's cost. Long saves are where players run out of their weekly allowance.

What the selector buys is measured only in part. On Formamorph AI, in one story (Keep Every Memory ticket 03), it lost no quizzed fact, and its only forgets were the two threads that had ended. In a stored-story replay, keeping everything answered more direct fact questions. Neither measured what players feel in play: continuity and the quality of the narration.

Removal may not save money. On the larger-window tiers, where long saves are, narration rarely fills its window, so every memory the selector lets go today would ride in narration instead. The selector request is mostly cached; narration is mostly not.

## Solution

A story remembers every turn. The player decides what to forget and what to protect. When memories no longer fit, the oldest unprotected one leaves first and the story's opening stays.

Before anything is built, a cost model that generates no text checks whether removal saves money at all. Only if it does, probes on server-pc compare keeping every memory with today's selector on four measures, at the save lengths where players spend most. A short paid run on the testing key confirms the cost result last.

## Rulings

Q1-Q11 come from the 2026-12-18 grill. Q12-Q22 carry the build rulings of Keep Every Memory unchanged (old number in brackets); they were not reopened.

### What "better" means

- **Q1.** Four measures count: continuity in play, direct fact questions, blind narration preference, and cost per turn.
- **Q2.** Only a missing net cost saving blocks outright. Ended-thread mix-ups, long-session fact loss and less dialogue block only through Q5.
- **Q3.** Formamorph AI's model decides. A small local model run is reported and cannot block.
- **Q4.** New, varied scripts, written blind to the arms and the prompts.
- **Q5.** Each quality measure must hold within the Q6 margin. A smaller loss ships as a recorded known issue.
- **Q6.** The margin is 3 points of 100, at the 95% bound of the paired difference (keep all minus today). Applies to primary measures only (Q25).
- **Q7.** Long saves decide cost: net cost per turn must fall on the save lengths where production spend concentrates among players who reach their weekly limit. Refined by Q23 and Q24.
- **Q8.** Simulate on server-pc first. Pay only to confirm a saving that the simulation already shows.
- **Q9.** A judge model rates every preference pair blind. The user rates a small blind sample; the judge counts only if it agrees with the user.
- **Q10.** On short saves, net cost per turn may rise by at most 2%.
- **Q11.** This spec supersedes Keep Every Memory, which is marked `wontfix` and keeps its evidence.

### After the review (2026-12-18)

New evidence from an adversarial review and a verified production check: long saves sit on the larger-window tiers, where narration rarely fills its window; only three players have reached the weekly limit; the margin on every measure needs weeks of GPU; server-pc splits its context across two slots.

- **Q23** (refines Q7). Cost per turn must fall on the spend-weighted total across tiers. A single tier may rise a little; each tier is reported.
- **Q24** (refines Q7). Long saves are the top save-length bands by all players' spend. Players who reached the limit are reported beside them.
- **Q25** (refines Q5, Q6). One primary measure per group holds the 3-point margin. The other submeasures are reported with their bounds.
- **Q26** (refines Q8). Quality runs at a 16K window on server-pc, with its preset edited to one slot for the run. The larger tiers are covered by the cost gate only, and that limit is recorded.
- **Q27** (about Q14). A loss beyond the margin on the switch-mid-save arm reopens Q14 for the user. It does not block removal.
- **Q28** (corrects Q13). The newest two memories outlast the opening, as today.
- **Q29** (2026-12-19, refines Q8). The simulation gets one server-pc window of about 8 hours, verdicts included. Nothing runs past it.
- **Q30** (2026-12-19). This test spends no money: no Formamorph AI testing key, no paid judge. Grading runs on server-pc. Preference is report-only, so no user sample is needed.
- **Q31** (2026-12-19, ticket 03 ruling). Samples are one-turn forks from each checkpoint, not played chains. Q6's 3-point margin stays the bar. Where the sample size cannot resolve it, the verdict says which bound was reached. A primary whose bound falls short of -3 only because of the sample width reads "unresolved", not fail, and goes to the user. The A/A arm runs at half size, and its void rule is "contains 0". The pilot runs noir only, with keep, today, drop and `mute`. Grader checks hand-read 10 items per measure, to keep Claude usage low (ticket 04 ruling).
- **Q32** (2026-12-19, ticket 04 ruling). The keep-rate stand-in bar checks model fidelity. When the stand-in is production's own model, a miss comes from the script material and does not void the verdict. `today` uses the real 31B verdicts, which kept 23-41%, and the verdict records the gap and the lower bands as limits.
- **Q33** (2026-12-19, user). The build goes ahead on 05's result: facts pass, continuity and dialogue unresolved. Example pairs showed the flagged losses as grader artifacts. The paid confirmation (06) is skipped.

### The build (carried)

- **Q12 [Q1].** Remove the selector request for everyone, on every endpoint.
- **Q13 [Q3, Q21].** When memories don't fit, unpinned memories leave first, oldest first, then the oldest pins, then the opening, and the newest two last of all (Q28). Player notes are never trimmed. The Memory tab shows a pin that left as held.
- **Q14 [Q5].** Existing saves: stored verdicts are ignored. Let-go memories return unless the player forgot them. Loading drops the old field.
- **Q15 [Q6].** The Memory tab and Manage Memories show the player's choices only.
- **Q16 [Q9].** The Milestone prompt tab goes, with its reasoning, sampler and output settings. Older presets load without error and drop the two prompt fields.
- **Q17 [Q10].** Nothing replaces the selector's weights. A player's own rewrite keeps its high weight. Weights already stored stay stored.
- **Q18 [Q15].** Every turn memory shows Pin and Forget in fixed places. Clear Pin has its own fixed slot. Using one never moves the others. **Replaced by the user through the ticket 09 prototype (2026-12-19):** one pin button opens a Pin / Default / Forget menu, and Manage Memories adds a More menu. Default replaces Clear the Pin.
- **Q19 [Q17].** Formamorph AI tests never use the production key or the production API.
- **Q20 [Q20].** App test seams: the history band builder, the memory ledger, the Background Pass Queue, and save and preset loading. Probes stay outside the test suite.
- **Q21.** The "settles" line from Keep Every Memory (its Q2, Q13, Q26) is not part of this effort. Ended-thread mix-ups are measured under continuity (Q1) and held by Q5.
- **Q22 [Q14].** If a probe fails its mark, nothing ships and the result comes back to the user.

## User Stories

1. As a player on a long save on Formamorph AI, I want each turn to cost less, so that my weekly allowance lasts longer.
2. As a player who reaches the weekly limit, I want the requests that grow with my save to stop growing, so that an old save is not punished for its age.
3. As a player on a short save, I want my cost per turn to stay about the same, so that the change does not trade my allowance for someone else's.
4. As a player on my own endpoint, I want one fewer request between turns, so that the background work after a turn finishes sooner.
5. As a player, I want the narrator to keep using old facts correctly without being asked, so that the story stays consistent.
6. As a player, I want a finished thread to stay finished, so that a repaid debt is not demanded again.
7. As a player, I want an open thread to stay open, so that a promise is not treated as kept before it is.
8. As a player, I want the narration to read at least as well as today, so that more memory does not make the prose duller or quieter.
9. As a player, I want characters to keep speaking as often as today, so that the story does not turn into summary.
10. As a player in a long story, I want the opening to stay remembered, so that the story does not restart its scene.
11. As a player in a long story, I want to protect an old fact, so that it survives when the prompt is full.
12. As a player, I want to forget a memory, so that the story stops bringing it up.
13. As a player, I want to undo a forget, so that a wrong click costs nothing.
14. As a player, I want to clear a pin, so that the memory returns to the default.
15. As a player, I want Pin and Forget to stay in the same place on every memory, so that repeated clicks do what I mean.
16. As a player, I want memories I wrote to stay as they are today, so that my own notes are unaffected.
17. As a player who rewrote a memory, I want my version to stay protected, so that my edit is not lost.
18. As a player with an existing save, I want it to load without a warning, so that an update does not interrupt my story.
19. As a player with an existing save, I want memories I forgot to stay forgotten, so that the update respects my choice.
20. As a player with an existing save, I want memories the story let go to return, so that every turn follows one rule.
21. As a player, I want to see which memories the AI received last turn, so that I understand what it knows.
22. As a player, I want to see which memories are held back for room, so that I know when to pin one.
23. As a player with Memory Summaries off, I want no change, so that my setup behaves as before.
24. As a player with Semantic Memory on, I want relevance ranking and the Memory Cap to keep working, so that my setting still means something.
25. As a player using staged planning, I want the planner to choose from the same memories as the narration, so that plans match the story.
26. As a player asking Formaquestion about my story, I want it to choose from the same memories as the narration, so that its answers match.
27. As a player with a custom selector prompt, I want my preset to load, so that my other prompts survive the update.
28. As a player who shares presets, I want an older preset to import without error, so that I can still use it.
29. As a player on an older version, I want Formamorph AI to keep accepting my requests, so that I am not forced to update.
30. As a player on a small local model, I want to know how the change behaves there, so that I can judge it for my setup.
31. As a player reading the wiki, I want the Memory page to describe how memories work now, so that I am not told the story judges them.
32. As a script author, I want `kept`, `pinned` and `forgotten` to stay true to the Memory list, and to be told that `kept` now means "not forgotten", so that I can update a script that read it as "in the AI's memory".
33. As a script author, I want `memories` verbs to behave as before, so that pinned lines stay pinned.
34. As the maintainer, I want "better" measured on what players feel, so that a quiz score does not decide the product.
35. As the maintainer, I want every quality loss bounded and named, so that I know what ships as a known issue.
36. As the maintainer, I want cost measured at the save lengths where players run out, on every tier window, so that the saving lands where it matters.37. As the maintainer, I want the probes to run on server-pc first, so that no money is spent before there is reason to.
38. As the maintainer, I want the judge model checked against my own blind ratings, so that a judge's taste does not decide alone.
39. As the maintainer, I want scripts written blind to the arms, so that one script or one question does not carry the result.
40. As the maintainer, I want one place that decides which memories leave, so that the narration, planner, Formaquestion and Memory list never disagree.
41. As the maintainer, I want a cost gate that generates no text to run first, so that no GPU time or money goes to quality probes for a change that saves nothing.
42. As the maintainer, I want each quality measure proved able to see a known loss, so that a pass means something.
43. As a player with a long save on the update day, I want the switch to keeping every memory measured, so that the change is judged on the saves it actually reaches.

## Implementation Decisions

### Order

1. **Production bands** (no calls to the model). Map save length to production spend, by tier.
2. **Cost gate** (token counting only, no generation). If it shows no saving under Q7, the effort stops here.
3. **Blind scripts.** Write the new story set.
4. **Simulation on server-pc.** All four measures, the arms below, the local model reported.
5. **Paid confirmation.** The bill must fall between the cost gate's bounds, plus a small fact sample to check that server-pc stands in for Formamorph AI.
6. **The build.**

A failed mark at step 2, 4 or 5 stops the effort (Q22). Today's selector stays in the app until step 6.

### Production bands

- Read the Formamorph AI usage rows over SSH with the server's own code, read-only, printing no account ids.
- Usage rows carry no save id or turn number. Use the selector's prompt size per turn as the save-length proxy: it grows with the kept list. The selector request carries its turn's id, so it groups with that turn's other rows.
- The proxy tracks kept volume, not age: the same size means an older save at a lower keep rate. Estimate production's keep rate from selector prompt growth per consecutive call against mean summary length, and report the proxy's sensitivity to it.
- Band turns by tier and by proxy, and report each band's share of spend, overall and for players who reached the weekly limit. Report the count of players behind each band.
- **Long saves** are the top bands by all players' spend (Q24): counted from the highest band down until they carry about a quarter of all spend. **Short saves** are the lowest band. Every band is still reported.
- **Players who reached the limit:** allowance spend at 100% or more of their tier's weekly budget in any week. Players refused at the limit (the refusals table) are reported beside them. The band edges and every production number stay in a private note; tracked files carry band names and percentages only.
- Report per tier how often narration fills its window: the cost of keeping every memory depends on it.
- Explain, before the cost gate, why narration prompts in the longest band are about the size of the selector prompt: a player setting (Limit Memories, Semantic Memory) or something else.

### Cost gate

- Build every request a turn sends with the app's own builders, in both arms, at each band and at every tier window: narration, planner, Formaquestion, selector, summary. Count tokens only; nothing is generated, so the larger windows need no larger server.
- Today's arm drops summaries at production's estimated keep rate, with a sensitivity range. Run with Limit Memories off and on.
- Simulate prefix caching per arm over consecutive turns, as the existing turn cost model does: a band that changes every turn misses the cache from the change onward. Report the no-cache and the prefix-cached bound per band.
- Price with production's prices and each request type's own cached share, from the private note.
- Formaquestion enters at a fixed assumed rate of questions per turn; report the break-even rate.
- Net cost per turn = the selector's cost minus the added cost of every request that carries more memories. Q7 and Q10 are read from the bounds, per band, middle bands included.
- The verdict rests on the central keep rate with Memory Cap weighted by the flat-narration share. If any point in the keep-rate range turns the long-save total negative, the verdict is "pass with caveat", and the paid confirmation checks that point. The selector's output and reasoning tokens count as its cost. Fixed verdicts in today's arm favor its cache, so the gate is conservative for removal.

### Blind scripts

- Checkpoints sit in bands B3 and B4. No script reaches B5: at a 16K window, B4 already overfills the band in keep-all. B5 stays a limit that the cost gate covers (ticket 03 ruling).

- At least four new scripts in different genres, written by an agent that has not read the prompts, the notes or any result.
- Each holds planted open facts, threads that end, and at least two pairs of similar threads where only one ends.
- Summaries at realistic length, and stories long enough to reach the long-save bands of step 1 at production's keep rate.
- Long stretches are scripted prefixes with real selector verdicts on them (cheap: the selector writes a few tokens). Live play runs only over the stretch before each checkpoint.
- Each script carries cues for continuity grading: actions that touch a planted fact, and actions that touch a finished thread.

### Simulation on server-pc

- **Model:** the same model Formamorph AI serves, loaded on server-pc, with the probe in hosted mode so the hosted window fit and refit path run. Read `/models` first and ask before switching a model another session holds. The local arm is a small model on the same server, reported only (Q3).
- **Stand-in bars**, checked before any scored run; a failed bar voids the quality verdict:
  - Per-request context on server-pc is at least the 16K window plus the output cap (Q26). Today's preset splits its context across two slots; the run edits it to one slot and restores it after.
  - Today's arm lets go of summaries within a distance of production's estimated keep rate that the plan states.
  - On the paid sample, fact answers agree with server-pc's within a distance the plan states.
- **Arms:**
  - **Keep all** with the new trimming.
  - **Today:** the selector with today's trimming. The probe carries a frozen copy of today's selector request and parser, so it compares against the shipped behavior after the build removes it.
  - **A/A:** today's arm a second time.
  - **Positive control:** a known loss about the size of the margin (for example a random drop at production's rate, with no judgment).
  - **Switch mid-save:** today's arm to a long-save checkpoint, then keeping every memory from there, as an existing save does on the update day. It measures; Q14 stands unless the user reopens it.
- **Continuity in play.** Each arm plays its own chains, so memory choice affects the narration. Submeasures, each with its own unit and bound:
  - Contradictions of planted facts, per checkpoint stretch.
  - Finished threads treated as open, per thread.
  - Open threads treated as finished, per thread.
  - Natural recall, reported.
  - Patterns grade. A hand-read sample checks both the flagged turns (precision) and unflagged ones (recall) before scaling.
- **Direct fact questions.** At checkpoints that include the long-save bands, ask each planted fact's question in both arms. Grade by source turn: captured, kept, right. No "not stated" hint.
- **Blind preference.** Fork from the same story state: the same turns up to a checkpoint, then one narration under each arm's memory. Forks alternate between the two arms' chains, and pairs are clustered by chain. The judge sees each pair in random order with no arm label. Score = (keep preferred − today preferred) / pairs.
  - The user rates a blind sample in a small tool before the judge's full ratings are read, drawn partly from positive-control pairs, where a right answer exists.
  - The judge counts only if its agreement with the user clears a bar set in the plan. If it fails, preference is report-only.
  - The judge model and its cost go to the user before the run.
  - The judge is Claude Sonnet 5.5 on the API credit, independent of the narrator's family (ticket 03 ruling).
- **Dialogue** is a scored submeasure: the share of turns where a character speaks, counting one sentence once when a tag splits it, per chain.
- **Statistics:**
  - Each measure states its scale and primary unit (chain, thread or fact) in the plan.
  - Bounds are one-sided 95%, by a hierarchical bootstrap over script, then chain, then item.
  - The plan names one primary measure per group (continuity, facts, preference, dialogue); only primaries gate (Q25).
  - A primary counts toward Q5 only if it detects the positive control.
  - The A/A interval must contain 0 and be narrower than the margin, or the run is void.
  - Pilot runs set the sample size with an allowance for their own variance error, and never count toward the result.
  - Leave-one-script-out and leave-one-fact-out results are reported, never extra pass conditions.
- **Running time.** The plan states the GPU hours of the design and goes to the user before the first scored run.
- **Plan first.** The plan, the graders and the bars are committed before the first scored run. A bar changed after a result is read does not decide.
- **Known grading traps** (each already met once): an AI judge accepted replies that held no answer; "present" read from request text matched the wrong digest; a "not stated" hint invites refusals; a probe that fills prompt chips by an old name sends an empty world, so the probe fails when the world, location or cast is missing.

### Paid confirmation

- Runs on the testing key through the FormamorphServer live harness, never the production key or API.
- Sends both arms' real requests at long-save and short-save checkpoints in production order with realistic gaps, and reports billed net cost per turn by band and the cached share.
- Per-turn cache share swings too much to decide a small margin, so the paid run decides nothing about size: it passes when the bill falls between the cost gate's bounds.
- A small fact sample in both arms checks that server-pc's results stand in for Formamorph AI.
- Its spending cap is set by the user when step 3 passes. The run stops by itself at the cap.

### The build

- **Background Pass Queue.** The milestone pass, its request, its place in the order and the selection it stores all go. The rule that a milestone waits for every due digest goes with it. Discover, describe item, digest and diary keep their order.
- **One decision for what leaves.** A single function answers which memories are out: forgotten by the player. The narration band, the planner band, Scene Recall, Formaquestion's story so far and the memory ledger all read it. The selection-side force-keep of the opening goes; trimming already keeps it.
- **Trimming.** The history band builder takes the protected ids and trims by Q13. Oldest first applies only without relevance scores. With Semantic Memory on, its ranking, Memory Cap and recent protection work as today, and pinned ids join the protected ones. The Memory Cap stays a hard limit: past it, the oldest pins leave first and show as held (ticket 07 ruling).
- **Weights.** New turns get none, and ranking treats them as neutral (Q17).
- **Pins.** The stored pin shape does not change: keep or drop. A player rewrite still sets a keep pin. The "Let the Story Decide" wording goes.
- **Memory tab and Manage Memories.** Q18's layout on turn memories. The **Let Go** filter holds forgotten memories. The layout follows the Design System; a new visual pattern needs the user's approval first.
- **Saves.** Loading ignores and drops the stored selection. Nothing writes it. ⚠️ Save export shape: a field is removed. The version is the user's call.
- **Presets and settings.** The two selector prompts, their tab, defaults, reasoning, sampler pin, output cap and preview go. Import and stored settings tolerate the old fields and drop them. ⚠️ Preset export shape changes.
- **Formamorph AI.** The server keeps accepting the selector request type, because older clients send it. The Usage breakdown still maps that type to Memory for past use.
- **Scripts.** The `memories` surface keeps its fields. `kept` is true unless the memory is forgotten. The changelog and the scripting docs say so, because a trimmed memory now reads as kept.
- **Docs.** The Memory page, the settings reference, help topics and the AI context views describe the new rule. Copy follows the Writing Guide.
- **Parity.** The Turn Pipeline parity record loses the request.

## Testing Decisions

A good test states what the player or the AI receives, not which function ran.

- **History band builder:** what rides for a given set of memories, window and protected ids. Cases: everything fits; unpinned oldest leaves first; the newest two stay protected as today; the opening stays; the oldest pin leaves only after every unpinned memory; the opening leaves before the newest two (Q28); notes never leave; forgotten memories never ride; with relevance scores, pinned ids never rank out before unprotected ones. Prior art: the turn banding suites.
- **Memory ledger:** which rows are kept, let go or held, for each pin, and that an old save's verdicts change nothing. Prior art: the memory view suites.
- **Background Pass Queue:** a finished digest starts no further memory pass, and the remaining passes keep their order. Prior art: the queue's own suite.
- **Save and preset loading:** an old save with verdicts loads, drops the field and keeps pins, notes and edits; an old preset with the two prompts loads and drops them. Prior art: the save fixture and preset suites.
- **Agreement:** one test feeds the same state to the narration, planner and Formaquestion and expects the same eligible memories.
- **Layout:** the pin button and the More menu on a row are measured in every state and do not move.
- Each guard is proved by putting the bug back once. A scenario is never shaped so that a trim cannot happen: the band really overflows.
- Probes are not tests; their plans, results and verdicts live in the tickets and the notes.

## Out of Scope

- The "settles" line in the summary request (Q21).
- Batching the selector, keeping it as an option, or trimming it in place.
- A size limit on today's selector request. If removal does not ship, that limit is its own effort.
- Training a memory model.
- Turning Semantic Memory on by default, changing its embedder, or adding keyword search.
- Changing the summary prompt.
- Changes to character diaries.

## Further Notes

- The Turn Landing effort changes script memory and re-roll; check its rulings before the build touches either.
- Keep Every Memory's results stay on record as context, not as evidence for this spec's marks. Most runs used the free endpoint, which lets go of far fewer summaries than Formamorph AI, and direct questions only. Ticket 03 is the exception: one story on Formamorph AI with real verdicts, no quizzed fact lost, and a modeled cached saving near zero at turn 50. It is the prior this effort must beat; the cost gate's plan states what differs from it (three windows, production's keep rate rather than that story's).
- A size limit on today's selector request is out of scope. If the cost gate fails, it is the next option to name to the user.
- The local model result is reported beside the verdict; a loss there becomes a known issue, not a stop.
