# Spec: Keep Every Memory

Status: wontfix
Status note: superseded by [Remove the Milestone Selector](../remove-milestone-selector/spec.md) (2026-12-18). Evidence below stays on record.
Spec session: keep-every-memory — spec

The game stops asking the AI which turn summaries to remember. Every summary stays a memory until the player forgets it, a later summary settles it (if that probe wins), or the prompt has no room. **What this effort verifies:** removing the selector improves memory, or leaves it equal, and reduces the cost of a turn on Formamorph AI. Probes decide first; the build follows only if they pass.

Evidence: [semantic memory notes](../../notes/semantic-memory-roadmap/notes.md), the 2026-12-02 sections. Original design: [milestone memory](../../designs/milestone-memory/design.md).

## Problem Statement

After each turn the game sends a request that judges which memories to keep. Players on Formamorph AI spend part of their allowance on it.

The request returns little. In a local audit it dropped 17 of 292 aged summaries (9 of 20 in the newest exports, 208 of 1128 in the replay). On identical stories, keeping every memory answered 1043 of 1200 fact questions and today's selector 996 (paired by story, p = 0.06; one script, and one question supplies 37 of the 47).

Cheaper forms of the same request lose facts: 887 of 1200 with four turns per request, and 579 with one selection at the end of a story.

Keeping everything has one known weakness. When two threads look alike and one has ended, the model mixes them up (a repaid loan beside an open one: 8 of 120 right, against 22 with today's selector).

## Solution

A story remembers every turn. The player decides what to forget and what to protect. When memories no longer fit, the oldest unprotected one leaves first and the story's opening stays.

If a probe shows it works, the summary request also names the memory that its turn settled. That memory leaves the prompt and stays in the list, where the player can pin it back.

## Rulings

- **Q1.** Remove the selector request for everyone, on every endpoint.
- **Q2.** Probe a "settles" line in the summary request, which already runs each turn.
- **Q3.** When memories don't fit, drop the oldest first and keep the opening. Pinned memories and player notes stay (see Q21).
- **Q4.** Gates before shipping: long sessions, a second story set, dialogue at a usable baseline. A local model run was offered and not chosen.
- **Q5.** Ignore stored verdicts in existing saves. Let-go memories return unless the player forgot them. Loading drops the old field.
- **Q6.** The Memory tab and Manage Memories show the player's choices only, plus settled memories if Q2's probe wins.
- **Q7.** A pinned memory is never retired by a settled line, and is trimmed only under Q21.
- **Q8.** If "settles" does not win, the removal ships without it and the weakness is recorded as a known issue.
- **Q9.** The Milestone prompt tab goes, with its reasoning, sampler and output settings. Older presets load without error and drop the two prompt fields.
- **Q10.** Nothing replaces the selector's weights. A player's own rewrite keeps its high weight. Weights already stored stay stored.
- **Q11.** A settled memory leaves the prompt and stays in the list as let go. The player can pin it back.
- **Q12.** Replaced by Q22. The same mark covers dialogue.
- **Q13.** "Settles" wins only if all three hold: similar-thread answers improve significantly over keeping everything, under 2% of open facts are retired by mistake, and summaries keep as many facts as the control.
- **Q14.** If the long-session or dialogue test fails, nothing ships and the result comes back to the user.
- **Q15.** Every turn memory shows Pin and Forget in fixed places. Clear Pin has its own fixed slot. Using one never moves the others.
- **Q16.** Probes run first, while today's selector exists to compare with. Q24 sets where the cost checks run.
- **Q17.** Add a Formamorph AI run: replay at least 24 stored free-endpoint stories through `live:hosted-ai` in FormamorphServer, on the testing key. It plays no stories there. Never the production key or the production API.
- **Q18.** All paid work shares one hard cap of $2 (Q25). It stops by itself at the cap and reports what it has.
- **Q19.** The full paid run comes last, and only if the free tests pass. It must pass Q23. A significant loss of facts in it also stops the effort; Q22's full mark applies to the free endpoint (Q25).
- **Q20.** Test seams: the history band builder, the memory ledger, the Background Pass Queue, and save and preset loading. Story probes stay outside the test suite.
- **Q21.** When pinned memories alone don't fit, unpinned memories go first, then the oldest pins, and the opening last of all. The Memory tab shows a pin that left as held.
- **Q22.** The 95% bound on the paired difference must rule out a loss over 3 points of 100 against today's selector. A proven gain is reported as a gain. Without one, shipping rests on Q23's saving.
- **Q23.** Net cost per turn on Formamorph AI must fall by at least 5% at 50 turns and must not rise at 100. Net is the selector's cost minus the added cost of every request that carries more memories, after caching. Missing it blocks shipping.
- **Q24.** A free offline cost model runs first, then one paid story. If neither shows a saving, the effort stops before the long free tests.
- **Q25.** $2 is firm. If the projection does not fit, the run takes fewer stories or checkpoints and says what it could not show.
- **Q26.** "Settles" must also keep at least 75% of the net saving that removal alone gives.
- **Q27.** Stories played on the free endpoint measure stale threads, natural recall and repetition.
- **Q28.** A significant loss on any Q27 measure stops the effort. An unclear result is reported.
- **Q29.** One replay arm covers Semantic Memory with and without the selector's weights.
- **Q30.** New evidence from ticket 03 (the hosted selector drops 70% on arrival, keeps the planted facts and settles the repaid loans, in one story). A Formamorph AI fact check over all stored stories runs before ticket 04. This changes Q19 and Q24 for that check only: it is paid, small, and inside the $2 cap. A proven gain for removal continues the effort. A significant loss stops it. Anything else comes back to the user before ticket 04 starts. Result (ticket 14): continue. Keep-all answered 238 of 240 and today 229 (+3.8 points, 95% bound +1.0 to +6.5). The 24 stories are one script, and without `owed` the result reads ask. The questions ran at temperature 0; the grader repair ran before the first paid call and corrected two published free-replay totals. Q23 is not affected.
- **Q31.** If the played dialogue sample for Q22's bound is not reachable on the free endpoint, the session stops and asks the user. No weaker design passes the mark unasked.
- **Q32.** New evidence from ticket 05 (an open thread with an ended twin: -5.7 points). Ticket 06 adds a cue for each open twin and reports the result. It cannot stop the effort; it is the baseline for "settles". The played chains that decide use the shipped user message; stored bare-action chains are reported apart.

## User Stories

1. As a player on Formamorph AI, I want fewer requests per turn, so that my allowance lasts longer.
2. As a player on my own endpoint, I want the pause between turns to be shorter, so that I can keep playing.
3. As a player, I want the story to remember what happened, so that a fact from turn 7 still holds at turn 50.
4. As a player in a long story, I want the opening to stay remembered, so that the story does not restart its scene.
5. As a player in a long story, I want to protect an old fact, so that it survives when the prompt is full.
6. As a player, I want to forget a memory, so that the story stops bringing it up.
7. As a player, I want to undo a forget, so that a wrong click costs nothing.
8. As a player, I want to clear a pin, so that the memory returns to the default.
9. As a player, I want Pin and Forget to stay in the same place on every memory, so that repeated clicks do what I mean.
10. As a player, I want memories I wrote to stay as they are today, so that my own notes are unaffected.
11. As a player who rewrote a memory, I want my version to stay protected, so that my edit is not lost.
12. As a player with an existing save, I want it to load without a warning, so that an update does not interrupt my story.
13. As a player with an existing save, I want memories I forgot to stay forgotten, so that the update respects my choice.
14. As a player with an existing save, I want memories the story let go to return, so that every turn follows one rule.
15. As a player who deleted a memory, I want it to stay deleted, so that the update does not undo it.
16. As a player, I want to see which memories the AI received last turn, so that I understand what it knows.
17. As a player, I want to see which memories are held back for room, so that I know when to pin one.
18. As a player with two similar threads, I want the finished one to stop competing with the open one, so that the story does not mix them up.
19. As a player, I want a memory that was settled by mistake to be easy to pin back, so that a wrong match costs nothing lasting.
20. As a player who re-rolls or rolls back a turn, I want the settled marks from that turn to go with it, so that memory matches the story.
21. As a player who edits or rewrites a summary, I want any settled mark that came from the old text to go with it, so that memory matches the text I see.
22. As a player with Memory Summaries off, I want no change, so that my setup behaves as before.
23. As a player with Semantic Memory on, I want relevance ranking and the Memory Cap to keep working, so that my setting still means something.
24. As a player with Scene Recall on, I want a settled scene not to return as live, so that the story does not reopen it.
25. As a player using staged planning, I want the planner to choose from the same memories as the narration, so that plans match the story.
26. As a player asking Formaquestion about my story, I want it to choose from the same memories as the narration, so that its answers match.
27. As a player with a custom selector prompt, I want my preset to load, so that my other prompts survive the update.
28. As a player who shares presets, I want an older preset to import without error, so that I can still use it.
29. As a player on an older version, I want Formamorph AI to keep accepting my requests, so that I am not forced to update.
30. As a player reading the wiki, I want the Memory page to describe how memories work now, so that I am not told the story judges them.
31. As a script author, I want `kept`, `pinned` and `forgotten` to stay true to the Memory list, so that my scripts keep working.
32. As a script author, I want `memories` verbs to behave as before, so that pinned lines stay pinned.
33. As the maintainer, I want the removal proved against today's selector on stories that outgrow the context, so that the main risk is measured.
34. As the maintainer, I want a second story set written blind to the results, so that one script does not decide it.
35. As the maintainer, I want a dialogue test where characters do speak, so that the July warning about unfiltered memories is checked.
36. As the maintainer, I want billed cost per request type from Formamorph AI, so that the saving is a real figure, caching included.
37. As the maintainer, I want the net cost of a turn measured, with larger prompts counted, so that a saving on one request is not spent in another.
38. As the maintainer, I want the paid run to stop at a cap, so that a bug cannot spend money.
39. As the maintainer, I want one place that decides which memories leave, so that the narration, planner, Formaquestion and Memory list never disagree.

## Implementation Decisions

### Order

1. Offline cost model (no calls).
2. Paid smoke: one story on Formamorph AI. If neither step 1 nor step 2 shows a net saving, stop.
3. The Formamorph AI fact check (Q30).
4. Second story set and probe arms.
5. Free-endpoint tests: facts, long sessions, dialogue, played stories.
6. The "settles" probe.
7. The full Formamorph AI run.
8. The build.

Step 3 follows Q30. A failed mark at step 5 or 7 stops the effort (Q14). A failure at step 6 drops only "settles" (Q8). Today's selector stays in the app until step 8.

### Cost model

- From the stored stories, build every request a turn sends under each arm: narration, planner, Formaquestion where it reads the story, selector, and summary. Use the app's own builders and full prompts with an average authored world.
- Report tokens per turn at 50, 100 and 200 turns, for summaries of about 90 and about 290 characters. The two lengths cover the script and real exports.
- Price each request twice: with no caching, and with the shared prefix cached. Report both bounds.
- Session lengths, from the local audit (counts only): turns 3, 12, 15, 16, 21, 25, 42, 47, 50 and 100 over ten sessions.
- Ticket 01 rulings. Thinking Off is marked; a Precall profile is reported. The mark prices one turn at that length, averaged over the facts chains. Drops are simulated: 18% is marked, 6% and 45% are reported, and the verdict names any that flips it. The mark uses the app's default context window, with a sweep of generic sizes. Both arms use today's trimming. The mark must hold at the stored narration length and at the longer recorded one, because a longer narration makes the saving a smaller share. Selector thinking is priced at zero. Formaquestion is reported per question, outside the turn. Prices stay in an untracked file; tracked results are tokens and percentages.

### Probes

- The base is the memory story probe and its replay mode. Arms select over the same stored turns, so the memory choice is the only difference. Checks are graded by source turn: captured, kept, right.
- **Blind story set.** At least three new scripts in different genres, written by an agent that has not read the prompts, the notes or the results. Each has open facts, replaced threads and at least two pairs of similar threads where only one ends. Together with the existing script that makes at least four scripts.
- **Sample size.** Run a pilot of two chains per script. Set the number of chains from its paired variance, for Q22's bound at 80% power. From the first replay (paired standard deviation 9.5 points), a true difference of zero needs about 80 chains and a true gain of 4 needs far fewer. Chains within a script are not independent: analyze by script and by fact, and report the result with each fact left out. Ask each question twice: 92% of replay cells were all right or all wrong.
- **Known grading traps**, each already met once: an AI judge accepted replies that held no answer, so patterns grade. "Present" read from the request text matched the wrong digest, so grading uses the source turn. A "not stated" hint invites refusals, so questions do not offer one. A probe that fills prompt chips by an old name sends an empty world, so the probe fails when the world, trait, location or cast is missing.
- **Long sessions.** The window is set so the memory band overflows by about turn 60 of 100 or more. The summaries in the existing script average under 90 characters, and real exports average about 290, so scripts need denser facts or a smaller window. Arms: today's selector with today's trimming; today's selector with the new trimming; keep all with the new trimming. The middle arm separates removal from better trimming. Q22's mark applies to the last two. The candidate trimming lives behind a probe-side switch until the build.
- **Dialogue.** First find a corpus or prompt setup where the control speaks on at least a third of turns. The interview corpus sits at 8 to 9% in every arm, so it cannot decide. If no such setup exists on the free endpoint, stop and ask.
- **Played stories (Q27).** Each arm plays its own chains, so memory choice affects the narration. The scripts hold indirect cues for planted facts, actions that touch a finished thread, and a repeated-phrase count. Patterns grade the first two; a sample is read by hand before scaling, because this model often answers in prose that gives no fact.
- **Semantic Memory (Q29).** A replay arm runs its ranking at the default Memory Cap with the stored weights and without them.
- **Native reasoning.** The free endpoint returned identical text for `none`, `low` and `high` on three selector prompts. Record that the low-reasoning selector is untested there.
- **The "settles" probe.** The summary request receives the current memory list, or a short part of it, and may name one memory that its turn settled. The baseline for cost is the summary request as shipped, because a longer list costs more every turn. The line must never reach the stored summary. Batch the control in the same run. Report tokens and net saving beside accuracy (Q26). The 2% limit needs at least 150 open facts, with none lost, to rule out a higher rate at 95%.
- Every arm's table carries runs, stories, a paired test by story, and the split between absent and misread facts.

### The Formamorph AI run

- A FormamorphServer ticket builds it: a run on the live harness with a scratch database, on the testing key. The existing harness has no cap, keeps its database in memory, and reports no cost per prompt type, so the ticket adds what is below.
- **Ledger:** a saved total, kept across runs. Only a cost the provider billed counts as measured. A row without complete token counts, cut off or finished, counts at twice its worst case. A complete one without a cost counts at twice its computed cost, and a plain HTTP error at twice its estimate. Each class is reported apart.
- **Cap:** before each call, reserve four times its worst case: a retry gives two rows, and an unbilled row counts double. A row above its reserve stops the run. Stop if the reserve would pass $2. The seeded account's budgets must not end the run first.
- **Type:** send the prompt type header, so cost per request type is recorded. Refresh the local copy of the hosted settings first; the server's reasoning setting decides whether today's selector thinks.
- **Cost check:** at checkpoints in stored stories, send each arm's full narration and planner requests with a 1-token reply, and the real selector and summary requests. The arms differ in input, so the reply length is not under test.
- **Fact check:** replay the stored stories' questions for keep all and today's selector, plus "settles" if it won. When both arms build the same request, send it once.
- **Cost rules:** reuse stored narration. Write each story's summaries once and share them. Ask each question once.
- **Cache realism:** send requests in production order with realistic gaps, and report cached share. Report bounds for no cache and full prefix cache beside the billed figure.
- **Smoke first:** one story, then project the total. If it does not fit, use fewer stories or checkpoints (Q25).
- Numbers that describe the production service stay out of the repo, as in the hosted tier rules. Results from the testing key are reported as percentages.

### The build

- **Background Pass Queue.** The milestone pass, its request, its place in the order and the selection it stores all go. The rule that a milestone waits for every due digest goes with it. Discover, describe item, digest and diary keep their order.
- **One decision for what leaves.** A single function answers which memories are out: forgotten by the player, or settled and not pinned. The narration band, the planner band, Scene Recall, Formaquestion's story so far and the memory ledger all read it. Formaquestion also trims the first memory on its own; it follows the same protection. The force-keep of the opening moves from selection into trimming.
- **Trimming.** The history band builder takes the protected ids. It drops unprotected memories first, then the oldest pins, then the opening. Oldest first applies only without relevance scores. With Semantic Memory on, its ranking, Memory Cap and recent protection work as today, and pinned ids join the protected ones. Player notes keep their current rule: never trimmed.
- **Weights.** New turns get none, and ranking treats them as neutral. Stored weights and the player-rewrite weight keep working.
- **Pins.** The stored pin shape does not change: keep or drop. A player rewrite still sets a keep pin. The "Let the Story Decide" wording goes, because no decision remains.
- **Memory tab and Manage Memories.** Q15's layout on turn memories. Player-written memories keep their current controls. The **Let Go** filter holds forgotten and settled memories. The layout follows the Design System and its showcase; any new visual pattern needs the user's approval first.
- **Saves.** Loading ignores and drops the stored selection. Nothing writes it. ⚠️ Save export shape: a field is removed; with "settles", one mark is added. The version is the user's call.
- **Settled marks (only if Q2 wins).** A mark belongs to the turn that made it and names the memory it settles by turn id. Rollback, re-roll, regenerate and deletion of the settling turn remove it. A mark on a memory the player pinned has no effect.
- **Presets and settings.** The two selector prompts, their tab, defaults, reasoning, sampler pin, output cap and preview go. Import and stored settings tolerate the old fields and drop them. ⚠️ Preset export shape changes.
- **Formamorph AI.** The server keeps accepting the selector request type, because older clients send it. The client's Breakdown still maps that type to Memory for past use.
- **Scripts.** The `memories` surface keeps its fields. `kept` is true unless the memory is forgotten or settled. Its description loses any suggestion that the story judges.
- **Docs.** The Memory page, the settings reference, help topics and the AI context views describe the new rule. The line that says the story prunes memories on purpose goes. Copy follows the Writing Guide.
- **Parity.** The Turn Pipeline parity record and the selector's drainer entry lose the request.
- **Old code.** The full-vote and incremental parsers and prompts leave production. The probes need today's selector to compare with, so they read it from a recorded commit, or carry a frozen copy in the harness.

## Testing Decisions

A good test states what the player or the AI receives, not which function ran.

- **History band builder:** what rides for a given set of memories, window and protected ids. Cases: everything fits; unpinned oldest leaves first; opening stays; oldest pin leaves only after every unpinned memory; opening leaves last; notes never leave; forgotten and settled memories never ride; with relevance scores, pinned ids never rank out before unprotected ones. Prior art: the turn banding suites.
- **Memory ledger:** which rows are kept, let go or held, for each pin and mark, and that an old save's verdicts change nothing. Prior art: the memory view suites.
- **Background Pass Queue:** a finished digest starts no further memory pass, and the remaining passes keep their order. Prior art: the queue's own suite.
- **Save and preset loading:** an old save with verdicts loads, drops the field and keeps pins, notes and edits; an old preset with the two prompts loads and drops them. Prior art: the existing migration and preset suites.
- **Agreement:** one test feeds the same state to the narration, planner and Formaquestion and expects the same eligible memories. What fits can differ, because each has its own window and floor.
- **Layout:** Pin, Forget and Clear Pin positions on a row are measured in every state and do not move.
- Each guard is proved by putting the bug back once. A scenario is never shaped so that a trim cannot happen: the band really overflows.

## Out of Scope

- Training a memory model.
- Batching the selector, or keeping it as an option.
- Turning Semantic Memory on by default, changing its embedder, or adding keyword search.
- Rating memories in the summary request.
- Changing the summary prompt for any reason except the "settles" probe.
- Summarizing several memories into one.
- A local model run (offered in Q4, not chosen).
- Judging the quality of Formamorph AI's own narration or dialogue.
- Changes to character diaries.

## Further Notes

- Parallel work: the Turn Landing effort changes script memory and re-roll. Settled marks must follow the same landing and rollback path, so check its rulings before building them.
- The evidence so far comes from one story script, one model and stories of 50 turns that never overflowed. It also includes exports from one person. None of it alone justifies shipping, which is why the gates exist.
- Batch 4 stays on record as a tested alternative: it drops more noise, and loses facts.
