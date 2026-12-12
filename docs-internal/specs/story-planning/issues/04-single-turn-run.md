# 04: Single-Turn Run

Status: ready-for-human
Blocked by: 02, 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: The ticket has a `For you:` line, and its reading of the scores decides which versions go on.

## What to build

The scored cloud run of all five arms on the fixed turns, and a result that names the best two.

- **Numbers first.** The win numbers and the runs per arm are in the spec before the first scored call. If they are not, ask the spec session and wait.
- **Run.** All five arms on every fixed turn, in the same batches, on the cloud default model. Check in after the first five turns and at half. Stop when an arm does not do what its row in the arm table says.
- **Check the labels.** Ticket 03 labeled no real plan, and nobody checked its labeled errors against the scenes. Read the first batch of plan labels and about 20 labeled errors against their text before the rest is labeled. Report how many were wrong.
- **Labeling cost.** A labeler costs about 65,000 tokens before it reads a batch. Use `--pairs-per-batch 40` for the pairs.
- **Held-out turns.** After the result on the fixed turns, the best arm and both controls run on the held-out turns. No prompt changes after that run starts.
- **Prompt changes.** If arm 5 needs a new prompt after a scored run, the new prompt is a new run with all controls. Keep both runs in the report.
- **Result.** Apply the spec's bar. Name the best two arms, or say that nothing beats the controls.
- **Two-call trigger (Q21).** Say whether arm 5 picks good directions and writes weak beats, with the step scores as evidence.

## Acceptance criteria

- [x] The run started after the numbers were in the spec, and the report cites them. *The spec held Q26 and the bar table before the run began at 11:29 UTC. The report names both.*
- [x] The report gives every score per arm, with its spread, and slow and tense turns apart. *The tables below. The scores that decide nothing are in `score.json` in the run folder, which git ignores.*
- [x] The report says how many of the hand-checked labels were wrong. *See the hand check: 8 of 228 labels.*
- [ ] The held-out result stands beside the main result, and any disagreement is named. *Open: no arm won, and the spec runs only the winner on the held-out turns. The spec session ruled to keep them.*
- [x] The report states the best two arms, the result against each control, and yes or no on the two-call trigger. *No best two, because no arm meets the bar. Each arm's result against each control is below. Two-call trigger: yes.*
- [x] The runs open in the Probe Viewer. *Opened `/run/planning%2F2026-12-12T11-29-17-701Z` in the Probe Viewer. The five arms and the first turn show.*
- [x] The result goes to the spec session in the landing message. *Sent with the landing.*

For you: choose between the scene pairs on the blind sample page. The Landed section gives the command that opens it. Your choices are compared with the AI judges before anything ships.

## Landed

**Result.** No arm meets the bar, so nothing beats the controls and no best two are named. The new planner clearly beats today's Planning and only draws with Off. The two-call trigger (Q21) fires: **yes**. Off also beats today's Planning.

The bar is the spec's table for Q26, fixed before the first scored call. The run is `planning/2026-12-12T11-29-17-701Z`: five arms, 40 main turns, 3 runs per arm, 600 scenes, judged blind by Opus 5.5. ± is half the 95% range over turns. I read the plans and scenes after the first five turns and at half. Every arm did what its row says, so the run went on.

**Against the bar**

| Arm | Beats Off (60%, low end over 50%) | Beats today's Planning | Unused, slow (+0.10 over each, low end over 0) | Unused, tense (at most +0.10 over today's) | Errors, all turns (at most +0.15 over each) | Meets it |
|---|---|---|---|---|---|---|
| Code-picked | ❌ 48% ± 9 | ✅ 63% ± 11 | ❌ +0.05 Off, +0.03 today's | ✅ +0.03 | ✅ -0.02 Off, +0.11 today's | No |
| Planning with index | ❌ 38% ± 11 | ❌ 53% ± 9 | ❌ +0.03, +0.02 | ✅ +0.02 | ✅ -0.18, -0.05 | No |
| New planner | ❌ 47% ± 11 | ✅ 68% ± 10 | ✅ +0.40 ± 0.21, +0.38 ± 0.18 | ❌ +0.27 ± 0.16 | ❌ +0.09 Off, +0.23 ± 0.18 today's | No |

On slow turns alone, the new planner makes +0.28 ± 0.22 more errors than Off. It passes against Off only because it makes fewer on tense turns.

No two arms meet the bar, so arms 3, 4 and 5 were not judged against each other.

**Preference, slow and tense apart** (the first side's win rate)

| Pair | All | Slow | Tense | Slow captured | Slow scripted | Similar length | Longer wins | Orders disagree |
|---|---|---|---|---|---|---|---|---|
| Today's Planning vs Off | 32% ± 11 | 21% ± 16 | 43% ± 16 | 24% ± 22 | 14% ± 23 | 25% ± 15 | 50% | 9% |
| Code-picked vs Off | 48% ± 9 | 52% ± 12 | 45% ± 13 | 55% ± 14 | 44% ± 31 | 46% ± 12 | 52% | 12% |
| Planning with index vs Off | 38% ± 11 | 28% ± 17 | 49% ± 14 | 27% ± 21 | 28% ± 39 | 35% ± 14 | 57% | 10% |
| New planner vs Off | 47% ± 11 | 55% ± 18 | 40% ± 15 | 57% ± 22 | 50% ± 44 | 42% ± 17 | 56% | 12% |
| Code-picked vs today's | 63% ± 11 | 73% ± 15 | 52% ± 15 | 75% ± 16 | 69% ± 42 | 68% ± 15 | 59% | 8% |
| Planning with index vs today's | 53% ± 9 | 57% ± 15 | 48% ± 12 | 56% ± 19 | 58% ± 31 | 55% ± 14 | 54% | 13% |
| New planner vs today's | 68% ± 10 | 88% ± 9 | 47% ± 14 | 93% ± 7 | 78% ± 29 | 63% ± 15 | 64% | 7% |

The new planner's gain is all on slow turns. On tense turns no arm beats either control.

**Scores per scene**

| Score | Turns | Off | Today's | Code-picked | With index | New planner |
|---|---|---|---|---|---|---|
| Unused records used | Slow | 0.00 ± 0.00 | 0.02 ± 0.03 | 0.05 ± 0.06 | 0.03 ± 0.05 | 0.40 ± 0.21 |
| | Tense | 0.07 ± 0.08 | 0.00 ± 0.00 | 0.03 ± 0.05 | 0.02 ± 0.03 | 0.27 ± 0.16 |
| Unused records the action names, used (5 turns) | Slow | 0.67 ± 0.58 | 0.33 ± 0.41 | 0.53 ± 0.55 | 0.60 ± 0.54 | 0.80 ± 0.23 |
| Continuity and cast errors | Slow | 0.13 ± 0.08 | 0.20 ± 0.14 | 0.18 ± 0.13 | 0.18 ± 0.09 | 0.42 ± 0.21 |
| | Tense | 0.82 ± 0.33 | 0.48 ± 0.23 | 0.72 ± 0.23 | 0.40 ± 0.21 | 0.72 ± 0.27 |
| Unused records used, slow | Captured | 0.00 ± 0.00 | 0.00 ± 0.00 | 0.05 ± 0.07 | 0.05 ± 0.07 | 0.36 ± 0.18 |
| | Scripted | 0.00 ± 0.00 | 0.06 ± 0.14 | 0.06 ± 0.14 | 0.00 ± 0.00 | 0.50 ± 0.72 |
| Continuity and cast errors, slow | Captured | 0.12 ± 0.10 | 0.21 ± 0.19 | 0.19 ± 0.18 | 0.21 ± 0.12 | 0.45 ± 0.28 |
| | Scripted | 0.17 ± 0.19 | 0.17 ± 0.19 | 0.17 ± 0.19 | 0.11 ± 0.18 | 0.33 ± 0.38 |
| Scene words | Slow | 148 ± 23 | 164 ± 14 | 167 ± 18 | 170 ± 12 | 201 ± 16 |
| | Tense | 157 ± 13 | 140 ± 9 | 158 ± 12 | 147 ± 12 | 165 ± 13 |

**Two calls (Q21): yes.** The new planner picks directions well and then writes weak beats.

| Per plan | Turns | Today's | With index | New planner |
|---|---|---|---|---|
| Direction follows the action | All | 0.50 ± 0.13 | 0.53 ± 0.14 | 0.74 ± 0.11 |
| | Slow | 0.48 ± 0.21 | 0.47 ± 0.22 | 0.80 ± 0.17 |
| | Tense | 0.52 ± 0.16 | 0.60 ± 0.21 | 0.68 ± 0.16 |
| Beats carry out the direction | All | 0.99 ± 0.02 | 0.98 ± 0.02 | 0.70 ± 0.09 |
| | Slow | 1.00 ± 0.00 | 0.98 ± 0.03 | 0.67 ± 0.13 |
| | Tense | 0.98 ± 0.03 | 0.98 ± 0.03 | 0.73 ± 0.14 |
| Beats are concrete | All | 0.90 ± 0.08 | 0.90 ± 0.06 | 0.89 ± 0.06 |
| | Slow | 0.88 ± 0.13 | 0.90 ± 0.07 | 0.83 ± 0.11 |
| | Tense | 0.92 ± 0.10 | 0.90 ± 0.10 | 0.95 ± 0.06 |
| Record facts the beats break | All | 0.09 ± 0.07 | 0.04 ± 0.04 | 0.53 ± 0.18 |
| | Slow | 0.07 ± 0.08 | 0.02 ± 0.03 | 0.65 ± 0.30 |
| | Tense | 0.12 ± 0.13 | 0.07 ± 0.08 | 0.42 ± 0.23 |
| Named records that do not exist | All | | | 0.04 ± 0.04 |
| Good direction, weak beats (plans of 120) | All | 6 of 60 | 8 of 64 | 57 of 89 |

- **Tests the 57 plans fail** (a plan can fail more than one): 42 break a record fact, 25 drop the direction, 10 are vague. 29 fail only on a broken fact.
- **The planner had only the index line.** The 42 plans break 55 facts. For 53 of them, the request held the record's index line or summary and not its full text. The other 2 are about one-sentence records, where the line is the whole record. No planner request holds the full text of a longer record. 19 of the 53 invent a fact instead of contradicting one, and nothing here shows that full text stops that.
- **Records that do not exist:** 5 of the 350 names on the record lines. All 5 are "Company Surveyor".
- The label names the record and says what is wrong. It does not say whether the index line already held that fact.
- 31 directions still miss the action. On `names#21` the plan lets Captain Blackwell answer when the player asks Sylvie.

**Better beats alone would probably not beat Off.** This split was made after the run. It is not a test, and the groups hold different turns.

| New planner against Off | Pairs | Won, split, lost | Win rate |
|---|---|---|---|
| Good direction, good beats | 32 | 15, 4, 13 | 53% ± 20 |
| Good direction, weak beats | 57 | 27, 7, 23 | 55% ± 17 |
| Direction misses the action | 31 | 8, 3, 20 | 31% ± 20 |

Plans with good beats do no better against Off than plans with weak beats. The losses gather where the direction misses the action. The two-call planner's Direction call must fix that too.

**Where the new planner's extra errors come from: the plan.** It has 68 scene errors, and today's Planning has 41.

| Errors in the 120 scenes of each arm | Off | Today's | Code-picked | With index | New planner |
|---|---|---|---|---|---|
| Against a record | 21 | 11 | 19 | 7 | 38 |
| Against who is here | 0 | 3 | 3 | 0 | 1 |
| Against the story | 36 | 27 | 32 | 28 | 29 |

- The new planner makes 27 more record errors than today's Planning, which is the whole rise. In 25 of its 38 record errors, its plan already breaks the same record. I read those 25, and in 24 the scene repeats the plan's claim.
- In the other 13 the plan breaks no fact of that record, so narration added the error.
- **Full text does not prevent these errors.** Narration had the record's full text for 32 of the 38, and for 20 of the 25 that the plan started. The two-call planner must show that its Beats call uses the text better.
- Scenes have 0.78 ± 0.32 errors when the plan breaks a fact, and 0.39 ± 0.15 when it does not.
- The plan labels cover record facts only. They cannot show where the 29 errors against the story started.

**Hand check of the labels**

| What I read | Labels | Wrong |
|---|---|---|
| Two whole batches of plans, before the rest was labeled (54 plans) | 178 | 5 |
| Labeled scene errors from two batches, before the rest | 24 | 2 |
| New planner plans with weak beats, after scoring | 12 | 1 |
| New planner scene errors, after scoring | 14 | 0 |

Three of the five wrong plan labels mark a new planner direction as missing the action when it follows it. Correcting them makes the Q21 answer stronger.

**What the spec asked to report**

- **Listed, not in the beats.** The new planner lists an unused record in 46 of 60 plans on slow turns, and in 46 of 60 on tense turns. The beats do not name 55 of the 100 listed on slow turns and 62 of the 84 on tense turns. The scene uses such a record anyway 8 and 3 times. The count goes by name, so a beat that uses a fact without the name counts as leaving the record out. On slow turns, 7 of the 100 are records the action names.
- **Code-picked with nothing to offer:** `vane-hollow/names#32`, `#33` and `#34`. Against Off it is 48% ± 9 with them and 48% ± 9 without them.
- **Hidden names** (plans with a label, labels, labels for a creature or group; of 120 plans): today's 21, 25, 7. With index 17, 18, 0. New planner 13, 13, 8. The neutral phrase can break a beat: `wall-climb#1` says "someone the player has not yet identified are drifting further".
- **Format failures:** 2 of 360 planner replies, both from the new planner, which wrote "Bates:" for "Beats:". The name filter then read two beats as cast names. No reply and no scene was cut, and no scene was empty.
- **Reply cap (Q10):** the longest new planner reply is 237 tokens.
- **Ticket 03's Off against Off, counted by sentence:** unused records on tense turns 0.00 ± 0.15 at 1 run, which is ± 0.09 at 3 runs. It was ± 0.19.

**Cost per turn**

| | Turns | Off | Today's | Code-picked | With index | New planner |
|---|---|---|---|---|---|---|
| Prompt tokens | All | 3568 ± 490 | 5821 ± 781 | 3881 ± 532 | 7137 ± 811 | 7662 ± 898 |
|  | Slow | 3904 ± 882 | 6359 ± 1410 | 4177 ± 942 | 7658 ± 1455 | 8211 ± 1607 |
|  | Tense | 3233 ± 474 | 5284 ± 749 | 3586 ± 564 | 6617 ± 805 | 7114 ± 906 |
| of those, repeated | All |  |  |  |  | 277 ± 65 |
|  | Slow |  |  |  |  | 291 ± 108 |
|  | Tense |  |  |  |  | 264 ± 83 |
| Reply tokens | All | 189 ± 16 | 280 ± 12 | 202 ± 13 | 293 ± 13 | 375 ± 18 |
|  | Slow | 184 ± 29 | 287 ± 21 | 208 ± 23 | 301 ± 20 | 397 ± 26 |
|  | Tense | 195 ± 17 | 273 ± 12 | 195 ± 15 | 285 ± 18 | 354 ± 24 |
| Time, seconds | All | 6.6 ± 0.5 | 9.0 ± 0.4 | 6.9 ± 0.4 | 9.3 ± 0.4 | 11.1 ± 0.6 |
|  | Slow | 6.5 ± 0.7 | 9.3 ± 0.7 | 7.2 ± 0.7 | 9.7 ± 0.6 | 11.8 ± 0.8 |
|  | Tense | 6.7 ± 0.6 | 8.6 ± 0.5 | 6.6 ± 0.5 | 8.9 ± 0.7 | 10.4 ± 0.8 |

**Held-out turns: not run.** The spec runs only the winner on them, and no arm won. The spec session ruled to keep them for the version that meets the bar. Every arm 5 prompt can still change.

**Not verified**

- Any model but the cloud default, and any story longer than one turn.
- The held-out turns, as above.
- Whether your choices agree with the judges.

**For you:** choose between the scene pairs on the blind sample page. It shows 20 pairs and saves each choice. Your choices are compared with the AI judges before anything ships.

```powershell
npm run probe:planning -- page --run 2026-12-12T11-29-17-701Z
```

Then open http://localhost:5340/. Press Ctrl+C in the terminal when you finish.
