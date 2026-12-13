# Spec: Story Planning

Status: ready-for-agent
Status note: Parked by the user on 2026-12-12 (Q29). Do not start tickets 05 or 06. No planner met the bar, and the app is unchanged. Resume from "Where this is parked".
Spec session: story-planning — spec

## Problem Statement

A player who turns on Planning pays for an extra AI call and gets little from it. The planner lists the cast and writes two to four sentences of beats. It sees the people and places around the player, but no lore, and nothing tells it what else the world holds. It tends to carry on with what the story already mentioned.

Narration then gets the plan and the whole world context. The plan does not decide what narration reads, so a small local model still works through blocks the turn does not use.

Context Selection tried to cut that context from the player's action and the last turn. We rejected that for narration without a plan (context-selection Q54). It hides things the narrator may want to bring in. It cannot predict the next turn, so it pulls the story toward what was already mentioned.

## Solution

The planner decides what happens next, and the plan decides what narration reads.

- The planner reads an **index** of the world: every place, entity and enabled lore entry, one line each. It can bring in something the story has not used yet.
- It writes concrete beats: who does what, and the facts from the records each beat relies on. It names the records the turn uses.
- App code adds those records to narration in full.

Today's Planning mode does this work. There is no new mode.

The work has two stages, and the first one gates the second:

1. **Probe.** Measure the new planner outside the app against Thinking off and today's Planning. Cheaper versions run beside it, so the probe also shows whether a new planner is needed at all. It then measures whole runs of turns, and how much context narration still needs beside the plan.
2. **App.** Ship the cheapest version that beats both controls. If nothing does, the app stays as it is.

## Rulings

Q1–Q16 were settled with the user in the grill, 2026-12-11. Q17–Q24 were settled the same day, after an adversarial review of this spec. Where a later ruling changes an earlier one, the later one holds.

| # | Ruling |
|---|---|
| Q1 | The plan covers one turn. It reacts to the player's action and may bring in a world record the story has not used yet |
| Q2 | Planning mode is reworked in place. No new mode. Staged is not part of this effort |
| Q3 | The planner reads an index of every place, entity and enabled lore entry: name and one line each |
| Q4 | The probe compares one planning call with two. Two calls ship only if they clearly beat one. Three or more steps are not tested |
| Q5 | How much context narration needs depends on the plan's quality. A plan that covers what the turn needs leaves nothing to add. Bland beats need more context to fill the blanks. Q9 measures it |
| Q6 | New material enters when the scene has room. The planner decides: it adds when the moment is settled or slow, and stays on the scene in a tense exchange. The probe checks both cases |
| Q7 | When a planning call fails or its reply can't be read, narration runs without a plan and with the full context |
| Q8 | The ship bar is blind preference over today's Planning on the same turns, plus two guards: more unused world records used, and no increase in continuity or cast errors |
| Q9 | The probe chooses narration's context, and a release fixes it. The same plans are narrated with (a) planned records only, (b) planned records in full and the rest as one line each, (c) everything in full. The smallest whose scenes are not worse ships |
| Q10 | Beats are concrete: who does what, with the record facts each beat relies on. The planner's 256-token reply cap rises to fit |
| Q11 | The app hides every character name the player has not heard, in the cast or not. Places and lore keep their names |
| Q12 | A player's edited Planning prompt stays in use. If its reply names no records, narration gets its full context, as today. The player can reset to the new default |
| Q13 | Code always adds in full any record the player names in the action, and everyone in the plan's cast |
| Q14 | When the index does not fit, far records the story already used go first. Here and nearby records always stay, and unused material stays on offer |
| Q15 | AI judges compare every pair blind. The user then reads a small blind sample, which settles a close or conflicting result |
| Q16 | Context Selection ticket 04 closes: a separate Experimental Thinking Mode is no longer needed. The inspector work of its ticket 05 moves here |
| Q17 | The winner must beat Thinking off as well as today's Planning. This widens the Q8 bar |
| Q18 | The probe also tests two cheaper versions: Thinking off with one or two unused records that code picks, and today's Planning with the index. If code-picked records do as well as the planner, they are preferred. Shipping them would change Thinking off, so Q2 goes back to the user first |
| Q19 | The best two versions and Thinking off also run as chains of 10–15 turns. Single turns can't show stale storytelling |
| Q20 | Tense turns get no more new material than today's Planning gives them. A record counts as used only when the scene uses a fact from it. This tightens the Q8 guard |
| Q21 | The two-call planner (Q4) runs only if the one-call planner picks good directions but writes weak beats. The smaller contexts (Q9) run last |
| Q22 | The winner must also hold on Cydonia, locally, before it ships |
| Q23 | A name the player typed counts as heard. This changes Q11 |
| Q24 | A turn in Planning mode carries what a Thinking off turn carries in its last message: the item actions taken in the panel, the player's active effects, and the out-of-character instruction. Today it leaves all three out |
| Q25 | A name that a character says aloud in the plan counts as heard, unless that character is in the plan's cast. A planned record hides only the characters that the plan itself hides. This changes Q11 |
| Q26 | The win numbers are ticket 03's proposal, with a stricter tense-turn limit: at most 0.10 more unused records per scene than today's Planning. One sentence of a scene counts as one used record. The "Bar" table holds every number |
| Q27 | Opus 5.5 judges and labels the scored runs |
| Q28 | The two-call planner is built and scored before the chains. Ticket 04 met the Q21 trigger |
| Q29 | The effort is parked after the prompt test of 2026-12-12 (user). The rewritten Planning prompt is kept as the candidate to replace today's, and it does not ship as it is |
| Q30 | Judging needs the user's approval before each run (user, 2026-12-12). The request gives the number of subagents, their model and the expected share of weekly usage. A go-ahead for the test does not cover it |

## Where this is parked

No planner met the bar in tickets 04 and 07. The user then asked for one more probe: can a new prompt alone, with today's context, improve Planning mode?

The run is `planning/2026-12-12T23-47-56-618Z`: five arms, 40 main turns, 3 runs per arm, 600 scenes, cloud default model, judged blind by Opus 5.5. ± is half the 95% range over turns. Run data is local and not in git. The prompts and arms are in the planning probe (commit `02a6a0ab1`).

| Arm | Beats Off | Beats today's Planning | Errors per scene | Time per turn |
|---|---|---|---|---|
| Thinking off | – | – | 0.42 | 7.2 s |
| Today's Planning | 33% ± 10 | – | 0.34 | 11.3 s |
| Today's + first-beat line | 37% ± 11 | 54% ± 9 | 0.28 | 11.6 s |
| **Rewritten prompt** | 54% ± 11 | **62% ± 11** | 0.57 | 14.0 s |
| Rewritten + first-beat line | 47% ± 9 | 63% ± 10 | 0.47 | 14.8 s |

- **The rewrite beats today's Planning and ties Thinking off.** Its gain over today's is on slow turns (72% ± 17). Tense turns are level (52% ± 13).
- **The result does not depend on the five turns the prompt was tuned on.** Without them it wins 56% ± 12 against Off and 64% ± 11 against today's.
- **It misses the error limit.** It adds +0.16 ± 0.14 over Off and +0.23 ± 0.14 over today's, and the limit is +0.15. 14 of its 16 record errors were already in the plan.
- **It misses the unused-records goal.** It is −0.02 against Off and +0.03 against today's.
- **The first-beat line shows no clear gain.** Drop it.
- **Seen by hand in a few scenes:** one speaker can take all three beats, and a reply can miss what the player asked.

**To resume:**

1. Cut the rewrite's errors. Most start in the plan, so start there.
2. Run the single turns again, then check Cydonia (Q22). Ask before each judging run (Q30). The last one used 11 Opus subagents.
3. Ask the user whether a prompt that beats today's Planning but only ties Off may ship. That relaxes Q17.

**Open for the user:** whether the Q24 fix (item actions, active effects and the out-of-character instruction in Planning mode) ships on its own. It does not depend on a planner.

**Not tested:** the rewrite on any other model, on stories longer than one turn, or against the user's own taste.

## User Stories

1. As a player, I want the story to bring in people, places and lore I haven't met yet, so that the world feels larger than what I already mentioned.
2. As a player, I want new material to arrive when the moment is slow, so that a quiet turn leads somewhere.
3. As a player, I want a tense exchange to stay on the exchange, so that a new arrival doesn't break the scene.
4. As a player, I want the planned turn to react to my action first, so that the plan never ignores what I did.
5. As a player, I want the plan to leave the outcome of my own action to the narration, so that I don't lose control of my character.
6. As a player, I want characters to act and speak from their own records, so that they stay who the author wrote.
7. As a player, I want lore to shape what happens, so that the world's rules show in the story.
8. As a player on a small local model, I want narration to read only what the turn needs, so that the model follows its instructions better.
9. As a player, I want anyone or anything I name to reach narration in full, so that a plan that missed it can't hide it.
10. As a player, I want everyone in the planned scene described correctly, so that the prose matches their records.
11. As a player, I want a character's name kept back until I hear it or type it myself, so that a plan never spoils who someone is.
12. As a player, I want an absent character to keep their real place, so that a plan doesn't put them in the room by mistake.
13. As a player, I want a turn to go on when planning fails, so that one bad reply never costs me the turn.
14. As a player, I want a turn without a usable plan to get the full context, so that the worst turn equals narration without planning.
15. As a player who already uses Planning, I want the same mode to get better, so that I don't have to learn a new setting.
16. As a player with Thinking off, Inline or Staged, I want my turns unchanged, so that this work can't make them worse.
17. As a player who edited the Planning prompt, I want my text to keep working, so that an update doesn't undo my changes.
18. As a player who edited the Planning prompt, I want to reset to the new default, so that I can try the new planner.
19. As a player with a large world, I want planning to fit my model's context window, so that the turn doesn't fail.
20. As a player with a large world, I want unused material to stay on offer when the index is cut, so that the planner can still bring something new.
21. As a player who pays per token or waits on a local GPU, I want a second planning call only if it clearly helps, so that I don't pay for nothing.
22. As a player, I want the request inspector to show which records the plan brought in, so that I can see why narration knew them.
23. As a player, I want the inspector to show why each record is there (planned, in the cast, or named by me), so that I can tell a planner choice from an app rule.
24. As an author, I want my places, entities and lore used as written, so that the new planner needs no new authoring.
25. As an author, I want lore that is turned off to stay out of the index, so that the planner can't reveal it.
26. As an author, I want to see my unused records reach the story, so that the work I put into them shows.
27. As the developer, I want the probe to run before any app change, so that a weak idea costs no app code.
28. As the developer, I want Thinking off and today's Planning as controls in every batch, so that cloud model drift doesn't decide the result.
29. As the developer, I want every arm to run on the same turns, so that the planner is the only difference.
30. As the developer, I want slow turns and tense turns in the sample, so that I can measure when new material enters.
31. As the developer, I want each step of the two-call planner scored on its own, so that I can see which step fails.
32. As the developer, I want the context comparison to reuse the same plans, so that plan quality doesn't hide the effect of context.
33. As the developer, I want plans and scenes side by side in the Probe Viewer, so that I can read the difference.
34. As the developer, I want judges that don't know the arm, so that the result isn't my own opinion.
35. As the developer, I want a small blind sample to read myself, so that a close result gets a human answer.
36. As the developer, I want the probe and the app to share the code that picks the records, so that what I measure is what ships.
37. As a player with Planning on, I want my item actions, active effects and out-of-character notes to reach narration, so that Planning never costs me something Thinking off gives.
38. As a player in a long session, I want new material to arrive without crowding out open threads, so that the story stays fresh and still holds together.
39. As the developer, I want cheaper versions tested beside the planner, so that I don't build a planner the story doesn't need.

## Implementation Decisions

### The probe (stage 1)

**The arms (Q17, Q18).** All arms replay the same turns, and all narrate with context (c).

| Arm | Planning calls | What changes |
|---|---|---|
| 1. Off | 0 | Control. Thinking off as it is today |
| 2. Today's Planning | 1 | Control. Today's Planning prompt and context, which return cast and beats |
| 3. Code-picked records | 0 | Arm 1, plus one or two unused records beside the action. They are linked to the place or the people present, and offered as optional |
| 4. Today's Planning and the index | 1 | Arm 2, plus the index. It shows what the index adds alone |
| 5. New planner | 1 | Recent story, action, index, and today's blocks for the records around the player. It returns the records it uses, cast and concrete beats |

In a chain, arm 3 waits a few turns before it offers a record again.

**Details of the arms.**

- **Arm 3's picks:** a record is linked when it is a nearby place, stands at one, has a relationship with someone present, or one record's text names the other. Only unused records are offered. A record that the action names, or that narration already holds in full, is never offered. An Away character ranks last. Names print as they do in Off.
- **Arm 4:** its prompt asks for no record line, so narration gets no added records. Arms 2 and 4 keep the 256-token cap.
- **Arm 5:** planned records are repeated in full beside the plan, also when the system prompt holds them. The report counts the repeated tokens apart. The cap is 1024 tokens, and the longest reply sets the real one (Q10).
- **The two-call planner, Direction call:** it reads the recent story that arm 5 reads, the action, the location name and the index with its here and nearby marks. It gets no other block. A failed call, or a reply with no complete direction sentence, runs the turn as Thinking off. A direction without a usable record line, or cut at the cap, keeps the turn and counts as a format fault.
- **The two-call planner, Scene call:** it gets the Direction's records and the records that the action names, in full and with real names. The name filter runs only on the way to narration. Narration gets the same records and everyone in the Scene's cast. A failed call, or a reply with neither cast nor beats, runs the turn as Thinking off. A cut reply keeps its complete lines.
- **The index:** it does not mark used records. If arm 5 keeps picking used ones, this is decided again with that evidence.

**Before ticket 04's first scored call.** The scoring code counts a record per label today. Change it so that labels whose quotes come from the same sentence of a scene count as one used record (Q26), with a test that fails on the old count. Then score ticket 03's Off against Off run again from its saved labels, and report the new tense-turn spread.

**What the scored run must also report (from ticket 02's smoke run).**

- **Listed but unused records.** Arm 5 often lists records that its beats do not use, and it lists some on tense turns. Report both rates, and whether scenes use such a record anyway.
- **Turns where arm 3 offers nothing.** On `vane-hollow/names#32` to `#34` arm 3 sends the same request as Off. Name every such turn, and give arm 3's preference against Off with and without them.
- **Hidden names.** Count the plans per arm that hold a label, and how many labels stand for a creature or a group.
- **The probe's types.** The typecheck gate does not cover `testing/`, so check them by hand.

**Order of the steps.** Each step needs the result of the one before it.

1. **Single turns.** The five arms run on the fixed turns.
2. **Two calls, only if needed (Q21).** The trigger is an arm 5 that picks good directions and writes weak beats. The Direction call gets recent story, action and index. It returns what happens next in one or two sentences, and the records it uses. App code fetches those records. The Scene call gets the direction, the full text of its records, and the same story, action and blocks around the player as arm 5. It returns cast and beats. Narration gets the cast, beats and records, and not the direction. Ticket 04 met the trigger, and ticket 07 runs this arm beside Off, today's Planning and arm 5 (Q28).
3. **Chains (Q19).** The best two versions and Off play 10–15 turns in a row. Every chain of a set gets the same scripted player actions.
4. **Local (Q22).** The winner and both controls run on Cydonia.
5. **Smaller contexts (Q9, Q21).** The winning planner's plans are narrated with (a), (b) and (c). This step runs only if a planner won. Until it reports, (c) is the choice. A smaller context that wins also runs on Cydonia before it ships (Q22).

**The three contexts (Q9).** "Everything in full" means the context narration gets today without selection, with the planned records added in full. "The rest" in (b) means the records that context would have carried. The rule in Q13 applies to all three.

**Sample.** About 40 turns are fixed before the first run and do not change between iterations. They are balanced between slow turns, tense turns, and turns where the player names someone or something. About 10 more turns are held out, and only the winner and the controls run on them. When no arm meets the bar, the held-out turns stay unused for a later version. Each turn has world records the story has not used. No turn has item actions, active effects or an out-of-character note, so Q24 is not a second variable. Existing captures are reused where they fit, and scripted cases fill the gaps. A captured turn fits only when its recorded place and people match the story. Scripted stories supply both tense and slow turns, so that the tag does not follow the source. They never hint at an unused record. No story feeds both the main and the held-out turns. The captures held no tense turn that fits, so every tense turn is scripted, and slow turns come from both sources. Scores for slow turns are also split by source, so that a difference between slow and tense turns is not read as mood when it comes from the source.

**Scores.**

- **Preference:** blind judges compare each pair twice, once in each order. A result that follows scene length is reported apart, because judges favor longer text.
- **Unused records used (Q20):** records the story had not used before, counted when the scene uses a fact from the record. One sentence counts as one used record, also when it fits several (Q26). Records the action names have their own count, and each count applies this rule on its own. It is reported apart for slow and tense turns. A record that the current action names is also reported apart, because every arm is likely to use it.
- **Continuity and cast errors:** labeled blind against the story so far and the records.
- **For chains:** repeated material, new records per turn, and open threads that the story drops.
- **Per step, for the planner:** whether the direction follows the action, whether its named records exist, and whether the beats follow the direction and keep the record facts.
- **Format failures:** replies that can't be read. Small models fail here first.
- **Cost:** prompt tokens, reply tokens and time per turn. It decides between arms that do equally well.

Repeated runs of one turn are averaged first, so the turn is the unit that is counted.

**How the scores are made.**

- **Judges:** blind Claude subagents, one model per run, never the model that narrated. A judge reads the story so far, the action and two scenes, and must pick the better next scene. It does not see the records. The two orders of a pair go to different judges. When they disagree, each scene gets half a win.
- **Judge model (Q27):** Opus 5.5. In the noise measure it found three times the errors that Sonnet 5.5 found, and its two orders of a pair disagreed less.
- **Pairs:** every other arm against Off, and arms 3, 4 and 5 against today's Planning. When two of arms 3, 4 and 5 meet the bar, they are also compared with each other, because Q18 and the cheapest-arm rule need it.
- **Labels:** the labeler quotes the scene and the record fact, and code checks both quotes. Every arm's scene gets the same list of unused records.
- **Planner steps:** for a one-call planner, the direction is what the plan makes happen next. Weak beats (Q21) are beats that do not carry out the direction, are not concrete (Q10), or break a record fact. The labeler sees the plan without its records line, which would name the arm. For the two-call planner, this label scores the Scene plan by the same rule, and gives the comparison with one call. A separate label scores the Direction reply, in a row of its own. The report counts the turns where the Direction follows the action and the Scene plan does not.
- **The user's sample:** about 20 pairs, balanced over slow and tense, with A, B and "No difference".

**Bar (Q8, Q15, Q17, Q20, Q26).** The winner beats both controls on preference. It uses more unused records on slow turns than both controls, and no more on tense turns than today's Planning. Continuity and cast errors do not rise. The cheapest arm that meets the bar wins. The user fixed these numbers on 2026-12-12 for the single turns, with 3 runs per arm. "Low end" is the low end of the 95% range.

| Term | Number |
|---|---|
| A win | At least 60%, low end above 50% |
| Clearly beats (Q4) | At least 65%, low end above 55% |
| Equally well (Q18) | Between 40% and 60% head to head, and the range includes 50% |
| Not worse (Q9) | At least 45%, low end above 35% |
| More unused records, slow turns | At least 0.10 more per scene than each control, low end above 0 |
| No more unused records, tense turns | At most 0.10 more per scene than today's Planning |
| Errors do not rise | At most 0.15 more per scene than each control |

The numbers for the chains are fixed with the user before ticket 05's scored run.

**Targets and settings.** The cloud default model runs first, with both controls in every batch. The local run waits for a window the user agrees to. Planner calls keep the app's own planner settings (temperature 0.4, repetition penalty 1, the current reasoning default), so the probe measures what ships. A smoke run on about five turns comes first.

**Prompt text.** It follows the prompt-writing guide: positive contracts, no example values a small model can copy, the simplest format that can be read back.

### The app (stage 2, only after the bar is met)

This section describes the app if the new planner wins. If arm 3 or 4 wins, this section is rewritten first. Its tickets are written after the probe reports.

**The mode.** Planning keeps its name and its place in settings. Off, Inline and Staged send the same requests as today.

**The index (Q3, Q14).** A compact block with one line per record: its name and its summary, or the first sentence of its description when it has no summary. It groups places, entities and lore, and shows which ones are here or nearby. Lore that is turned off is left out. The probe also leaves out Vane Hollow's lore record *The Surveyor*, because it describes the player. It reaches the prompt through the existing chip system, so a player can place it in their own prompt. It shows each entity's Presence, so the planner can tell who is Away. When it does not fit the planner's window, a new fit step drops records in the Q14 order. When the far used records are gone and it still does not fit, far unused records drop, each time from the group that has the most left. Here and nearby records never drop. The existing step trims only the story turns, and only with Memory Digests on. A record counts as used when past narration names it. Past narration includes the opening. The player's own words do not count.

**The plan's records.** The default prompt asks for the records on one line of their own, and for an explicit "none" when the turn needs none. The line is not a bulleted list, because every bullet in a plan is read as a cast member. Code takes the line out before the cast is read and before narration gets the plan. It matches the names to records, aliases included. A name that matches nothing is dropped. A name that two records share brings in both.

| The planner's reply | What narration gets |
|---|---|
| Records named, and at least one matched | The context the probe chose, with the matched records in full |
| An explicit "none" | The context the probe chose, with the Q13 records in full |
| No record line (an edited prompt) | The plan, and the full context, with no added records, as today (Q12) |
| A record line where no name matches | The plan, and the full context, with the Q13 records in full |
| A reply cut off at the cap | The plan up to its last complete line. The records follow the rows above |
| A failed call, an empty reply, or a reply with neither cast nor beats | No plan, and the full context (Q7) |

Text without a "Beats" label still counts as beats, because an edited prompt can ask for plain prose and today's app uses it (Q12). "Neither cast nor beats" means that nothing is left after the record line and empty labels are removed. The probe still counts missing labels as a format failure.

A turn without a plan sends the same narration request as a Thinking off turn. If two calls ship and the Scene call fails, the turn runs without a plan.

**Selecting the records.** Context Selection gains a plan key, and its input gains a field for the plan's records. The plan key and the cast give a record Full. The existing name match over the action gives the records the player named (Q13). Each record keeps the keys that found it. Context Selection still calls no model.

**Rendering.** The planned records go in narration's last message, beside the plan. The `selected` scope can't do this: with picks, it renders only the picks. This placement leaves the narrator's system prompt alone, so it also works with an edited narration prompt. Each entity keeps its Presence line, so a planned absent character still shows their real place. A place elsewhere renders in full and keeps its "Not here" line. Contexts (a) and (b) would also change the system prompt. That work is designed only if one of them wins.

**The last message (Q24).** A turn in Planning mode carries the told item actions, the player's active effects and the out-of-character instruction, as a Thinking off turn does. The plan and its records come after them.

**When the message is built.** The planned records are added after planning. The turn pipeline keeps its seams (ADR 0001): the pass stays a record that builds a request and reads a reply.

**Hidden names (Q11, Q23, Q25).** The filter that rewrites unheard names covers every character the plan mentions, not only the cast. A name counts as heard when past narration or the player's own words contain it. An unheard character gets one label, and the plan and the planned record both use it. Two unheard characters never share a label. The label is the planner's own words in parentheses, else the author's Stranger Name, else the neutral phrase, with a number when two would match. A label never contains an unheard name. Record matching uses the raw reply, so a hidden name still finds its record. A name that is also a common word is replaced only where it is written as a name; a capital at the start of a sentence does not show that.

Two rules limit this, in the probe and in the app (Q25):

- **A name said aloud.** When quoted speech in the plan names a character who is not in the plan's cast, that character counts as heard for the turn. Otherwise the filter removes the new person that the planner brings in. An unheard character in the cast stays hidden, also inside quotes.
- **A planned record's text.** It hides only the characters that have a label in this turn's plan. Other names in it stay as written. Hiding all of them turned creatures and groups into numbered strangers and lost the record's facts.

**Known weakness:** the plan still hides an unheard creature or group as "someone", as today's Planning does. An entity's type is free text, so code does not use it to tell a creature from a person. The report counts the plans that this changes.

**Reply cap (Q10).** The new cap comes from the reply lengths the probe measures.

**Edited prompts (Q12).** An edited Planning prompt is left as it is and runs as one call, also if two calls ship.

**The inspector (Q16).** For a planned turn, the request inspector lists each record the plan brought in, with its Tier and the reason: planned, in the cast, or named in the action. Turns without a plan show nothing new. Copy follows the Writing Guide and layout follows the Design System.

**Shapes and docs.** The world and save export shapes do not change. The Thinking Modes docs page and a player-facing changelog entry ship with the app change.

## Testing Decisions

A good test drives a seam with plain values and checks what comes out: the request sent, the records chosen, the text rendered. It does not check internal helpers. Each guard is proved by putting the bug back and watching the test fail.

The tests use these five seams and add no new one (user, 2026-12-11). Each one exists today:

- **The turn runner, with a fake request adapter.** This is the main seam. It covers each row of the reply table above, the number of planning calls, the three parts of Q24, that a turn without a plan equals a Thinking off turn, and that Off, Inline and Staged requests stay byte-equal.
- **The selection function.** It covers the plan key, the cast, records named in the action, and names that match nothing.
- **Chip values.** They cover the index: one line per record, disabled lore left out, and the Q14 drop order.
- **The plan name filter.** It covers an unheard name in a beat, an unheard name outside the cast, a name the player typed, two unheard characters with different labels, a name that is a common word, a name said aloud by someone in the scene, an unlabeled name inside a planned record's text, and a place or lore entry that keeps its name.
- **The request inspector component.** It covers a planned turn and a turn without a plan. A dark-theme frame at 1280 wide backs it.

Model behavior is measured by the probe, never by a unit test. The probe's own scoring code gets tests.

Prior art: the turn-runner, selection, chip-values and plan-filter tests, the narration A/B probe with its blind batches, the planner replay probe, and the Probe Viewer run records.

## Out of Scope

- Plans that cover more than one turn (Q1).
- Staged, Inline and Thinking off (Q2). Arm 3 is measured, and shipping it needs a new ruling (Q18). Inline and Staged also leave out the three parts of Q24, and that stays as it is here.
- Three or more planning steps (Q4).
- Selecting context for narration without a plan (context-selection Q54).
- A new Thinking Mode, or a setting for narration's context amount.
- The choices, director and stat prompts.
- Changes to the world or save export shape.

## Further Notes

- The published result closest to this work is Agents' Room: a judge model preferred its planned stories 80% of the time with Gemma 2 9B. Those were whole stories, not interactive turns, so it does not predict our result.
- HoLLMwood measured format failures of 38–85% on small Llama 2 models with staged formats. That is why format failures are scored and three steps are not tested.
- Our Focus Classifier cost more tokens than its trim saved. The planner's extra cost is reported for the same reason.
- Bundled worlds hold 11–15 places and 15–21 entities, so their index is short. The Q14 drop order matters only for larger worlds, and needs a larger test world.
- The glossary uses **Turn Plan** for which passes run. This spec says "the plan" for the planner's reply, and never "Turn Plan".
- AI judges favor one position and longer text ([position bias](https://arxiv.org/abs/2406.07791), [length bias](https://arxiv.org/abs/2404.04475)). That is why each pair is judged in both orders.
- The survey behind the planning choice is in the narration-architectures notes.
