# 07: Two-Call Planner

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: The ticket writes two prompts and has a `For you:` line, and its result decides whether two calls ship.

## What to build

A sixth arm for the planning probe: the two-call planner (Q4, Q21). It runs before the story runs of ticket 05.

1. **Direction call.** It reads the recent story, the action and the index. It returns what happens next in one or two sentences, and one line with the records it uses, or an explicit "none".
2. **Code** matches the names and fetches the full text of those records, with the code that the one-call planner uses.
3. **Scene call.** It reads the direction, the full text of its records, and the story, action and blocks around the player that the one-call planner reads. It returns cast and beats.
4. **Narration** gets the cast, the beats and the records, the same way as for the one-call planner. It does not get the direction.

Both calls keep the planner settings in the spec and the 1024-token cap. If either call fails or can't be read, the turn runs as Thinking off and counts as a format failure of that step.

## What the prompts must fix

Ticket 04 gives the evidence. More than better beats is needed: the one-call planner's plans with a good direction and good beats won only 53% ± 20 against Off.

| Step | Problem in the one-call planner | What to show |
|---|---|---|
| Direction | It follows the action on 0.74 of the turns. On `names#21` someone else answers for the person the player asked | A higher rate |
| Direction | It adds unused records on tense turns: +0.27 per scene over today's Planning | At most +0.10 |
| Direction | It lists records that the beats leave out: 55 of 100 on slow turns, 62 of 84 on tense turns | A lower rate |
| Scene | 42 of 89 plans with a good direction break a record fact. The planner had only the index line for 53 of 55 broken facts | A lower rate, now that it reads the full text |
| Scene | 19 of those 53 facts are invented | The invented facts, counted apart |

Follow the prompt-writing guide. Do not name a probe world, person or turn in a prompt.

## The run

- **Smoke run.** Five turns first: slow, tense and named, with `names#21` as one of them. Read every direction and plan. Change the prompts here, not after the scored run.
- **Arms.** Thinking off, today's Planning, the one-call planner and the two-call planner, all in the same batch. The cloud model drifts, so do not reuse scenes from ticket 04. The code-picked and index arms do not run again.
- **Size and judging.** The 40 main turns, 3 runs per arm, and the scores, judge model and bar in the spec.
- **Pairs.** Each planner arm against Off, each new planner against today's Planning, and the two-call planner against the one-call planner.
- **Plan labels.** Label the Scene call's plan blind, by the same rules as the one-call plans, so that the two compare. Do not show the Direction reply there, because it names the arm. Label the Direction replies on their own.
- **Held-out turns.** They run only if an arm meets the bar, with that arm and both controls.
- **No second scored run without asking.** If a new prompt looks worth it, ask the spec session first.

## The result

Two calls ship only if they meet the bar and clearly beat one call (Q4). The report says which of these holds:

- **The two-call planner wins.** It and the next best arm go to ticket 05. The next best arm is the one with the highest preference against Off, from this run or ticket 04's.
- **The one-call planner meets the bar in this run, and two calls do not clearly beat it.** The one-call planner goes to ticket 05 with the next best arm. Name the conflict with ticket 04's result.
- **No arm meets the bar.** Ticket 05 does not start. The decision goes back to the user.

## Acceptance criteria

- [x] The smoke run passed and every direction and plan in it was read before the scored run. The Landed section says what it showed and what changed.
- [x] Every planner arm uses the same record matching, name filter and narration placement, so that only the planning calls differ.
- [x] The report gives every score in the spec's bar for the four arms, with its range, and the two-call against one-call preference.
- [x] The report gives each row of the problem table for both new planners, and the preference split by good and weak directions and beats.
- [x] The report splits record errors into those the plan already breaks and those that start in narration, for each planner arm.
- [x] The report gives prompt tokens, reply tokens and time per turn, with the extra call apart, and the longest reply of each call.
- [x] A sample of the labels is checked by hand, and the report gives the number that is wrong.
- [x] Tests cover the two-call requests, the fetched records in the Scene request, and a failure of each call. Each guard is proved to bite.
- [x] The types of the probe code are checked by hand, because the typecheck gate does not cover it.
- [x] The run opens in the Probe Viewer with both steps of each two-call turn, and the result goes to the spec session in the landing message.

For you: read about 20 blind pairs, balanced over slow and tense turns, and pick A, B or "No difference". The Landed section gives the command.

## Landed

**Result.** No arm meets the bar. Two calls do not beat one call: the two-call scene wins 45% ± 10 of the pairs. Ticket 05 does not start, and the decision goes back to the user.

The two-call planner writes better plans than the one-call planner, but readers do not like its scenes more. Against Off it wins only 37% ± 9.

The bar is the spec's table for Q26 and the Q4 rule. The run is `planning/2026-12-12T15-33-35-668Z`: four arms, 40 main turns, 3 runs per arm, 480 scenes, judged blind by Opus 5.5. ± is half the 95% range over turns. I read plans and scenes after the first five turns and at half.

**Against the bar**

| Arm | Beats Off (60%, low end over 50%) | Beats today's Planning | Unused, slow (+0.10 over each, low end over 0) | Unused, tense (at most +0.10 over today's) | Errors, all turns (at most +0.15 over each) | Meets it |
|---|---|---|---|---|---|---|
| One call | ❌ 50% ± 11 | ✅ 73% ± 9 | ✅ +0.47 ± 0.19 Off, +0.47 ± 0.22 today's | ❌ +0.22 ± 0.16 | ❌ +0.22 ± 0.19 Off, +0.23 ± 0.19 today's | No |
| Two calls | ❌ 37% ± 9 | ✅ 64% ± 9 | ✅ +0.32 ± 0.22, +0.32 ± 0.22 | ❌ +0.12 ± 0.12 | ✅ +0.10 ± 0.19, +0.12 ± 0.18 | No |

- **Two calls against one call (Q4):** 45% ± 10. The rule asks for 65% with the low end over 55%.
- On slow turns alone, two calls make +0.22 ± 0.22 more errors than Off.
- The one-call result repeats ticket 04: 50% ± 11 against Off now, 47% ± 11 then.

**Preference, slow and tense apart** (the first side's win rate)

| Pair | All | Slow | Tense | Slow captured | Slow scripted | Similar length | Longer wins | Orders disagree |
|---|---|---|---|---|---|---|---|---|
| Two calls vs one call | 45% ± 10 | 39% ± 15 | 51% ± 14 | 43% ± 19 | 31% ± 32 | 50% ± 16 | 57% | 8% |
| Two calls vs Off | 37% ± 9 | 37% ± 17 | 37% ± 10 | 40% ± 23 | 28% ± 21 | 31% ± 15 | 50% | 12% |
| One call vs Off | 50% ± 11 | 58% ± 17 | 41% ± 15 | 61% ± 23 | 53% ± 32 | 45% ± 15 | 52% | 13% |
| Today's Planning vs Off | 27% ± 10 | 26% ± 15 | 27% ± 13 | 26% ± 21 | 25% ± 31 | 24% ± 11 | 58% | 12% |
| Two calls vs today's | 64% ± 9 | 72% ± 15 | 56% ± 10 | 82% ± 15 | 47% ± 32 | 61% ± 16 | 58% | 6% |
| One call vs today's | 73% ± 9 | 85% ± 9 | 62% ± 15 | 90% ± 8 | 72% ± 24 | 65% ± 17 | 64% | 8% |

**Scores per scene**

| Score | Turns | Off | Today's | One call | Two calls |
|---|---|---|---|---|---|
| Unused records used | Slow | 0.05 ± 0.08 | 0.05 ± 0.06 | 0.52 ± 0.19 | 0.37 ± 0.20 |
| | Tense | 0.05 ± 0.06 | 0.02 ± 0.03 | 0.23 ± 0.17 | 0.13 ± 0.13 |
| Unused records the action names, used (5 turns) | Slow | 0.47 ± 0.55 | 0.40 ± 0.18 | 0.60 ± 0.45 | 0.87 ± 0.37 |
| Continuity and cast errors | All | 0.43 ± 0.17 | 0.42 ± 0.17 | 0.65 ± 0.21 | 0.53 ± 0.17 |
| | Slow | 0.13 ± 0.11 | 0.20 ± 0.14 | 0.33 ± 0.16 | 0.35 ± 0.24 |
| | Tense | 0.73 ± 0.28 | 0.63 ± 0.28 | 0.97 ± 0.34 | 0.72 ± 0.23 |
| Unused records used, slow | Captured | 0.02 ± 0.05 | 0.02 ± 0.05 | 0.52 ± 0.25 | 0.38 ± 0.28 |
| | Scripted | 0.11 ± 0.29 | 0.11 ± 0.18 | 0.50 ± 0.43 | 0.33 ± 0.31 |
| Continuity and cast errors, slow | Captured | 0.05 ± 0.07 | 0.17 ± 0.15 | 0.26 ± 0.20 | 0.26 ± 0.26 |
| | Scripted | 0.33 ± 0.31 | 0.28 ± 0.41 | 0.50 ± 0.29 | 0.56 ± 0.65 |
| Scene words | Slow | 153 ± 23 | 161 ± 15 | 215 ± 17 | 215 ± 21 |
| | Tense | 152 ± 15 | 143 ± 11 | 162 ± 12 | 158 ± 16 |

**The problem table**

| Step | Problem | One call | Two calls | Better |
|---|---|---|---|---|
| Direction | The direction in the plan follows the action | 0.71 ± 0.12 | 0.82 ± 0.11 | ✅ +0.12 ± 0.11 |
| Direction | Unused records on tense turns, over today's Planning | +0.22 ± 0.16 | +0.12 ± 0.12 | ❌ The limit is +0.10 |
| Direction | Listed unused records that the beats leave out, slow | 51 of 106 | 10 of 56 | ✅ |
| | The same, tense | 64 of 83 | 8 of 16 | ✅ |
| Scene | Plans with a good direction that break a record fact | 38 of 85 | 32 of 99 | Slightly |
| | Record facts broken per plan, all plans | 0.53 ± 0.14 | 0.33 ± 0.12 | ✅ -0.20 ± 0.17 |
| Scene | Of the facts those plans break, contradicted and invented | 28 and 19 | 24 and 12 | Slightly |
| | Of those facts, the planner had the record's full text | 0 of 47 | 30 of 36 | |

- **The Direction reply on its own** follows the action on 0.82 ± 0.10 of turns (slow 0.87 ± 0.14, tense 0.77 ± 0.15). Do not compare this row with ticket 04's 0.74, because that label reads a whole plan.
- **The direction follows the action and the Scene plan does not:** 10 plans on 7 turns. `silent-bird#4` does it in all 3 runs. The opposite happens in 11 plans on 7 turns.
- **`names#21`:** Sylvie answers in all 3 two-call runs. Captain Blackwell answers for Sylvie in all 3 one-call runs.
- **Full text helps only in part.** Two calls break fewer facts. But the planner had the full text for 30 of the 36 facts that its good-direction plans still break.

| Per plan | Turns | Today's | One call | Two calls |
|---|---|---|---|---|
| Direction follows the action | All | 0.49 ± 0.13 | 0.71 ± 0.12 | 0.82 ± 0.11 |
| | Slow | 0.43 ± 0.19 | 0.75 ± 0.19 | 0.90 ± 0.11 |
| | Tense | 0.55 ± 0.18 | 0.67 ± 0.16 | 0.75 ± 0.18 |
| Beats carry out the direction | All | 0.97 ± 0.04 | 0.64 ± 0.11 | 0.76 ± 0.09 |
| | Slow | 0.98 ± 0.03 | 0.58 ± 0.18 | 0.72 ± 0.15 |
| | Tense | 0.95 ± 0.08 | 0.70 ± 0.15 | 0.80 ± 0.11 |
| Beats are concrete | All | 0.84 ± 0.10 | 0.82 ± 0.09 | 0.92 ± 0.06 |
| | Slow | 0.82 ± 0.16 | 0.80 ± 0.16 | 0.95 ± 0.06 |
| | Tense | 0.87 ± 0.12 | 0.85 ± 0.09 | 0.88 ± 0.10 |
| Record facts the beats break | All | 0.07 ± 0.06 | 0.53 ± 0.14 | 0.33 ± 0.12 |
| | Slow | 0.05 ± 0.06 | 0.60 ± 0.22 | 0.42 ± 0.20 |
| | Tense | 0.10 ± 0.11 | 0.47 ± 0.20 | 0.25 ± 0.15 |
| Named records that do not exist | All | | 0.02 ± 0.02 | 0.10 ± 0.07 |

**Better plans did not give better scenes.** This split was made after the run. It is not a test, and the groups hold different turns.

| Against Off | Plans | Pairs | Won, split, lost | Win rate | Slow | Tense |
|---|---|---|---|---|---|---|
| Two calls | Good direction, good beats | 53 | 21, 3, 29 | 47% ± 16 | 35% ± 23 | 63% ± 23 |
| | Good direction, weak beats | 46 | 11, 6, 29 | 30% ± 14 | 34% ± 24 | 24% ± 16 |
| | Direction misses the action | 21 | 5, 5, 11 | 31% ± 20 | 38% ± 76 | 27% ± 17 |
| One call | Good direction, good beats | 27 | 19, 3, 5 | 68% ± 20 | 67% ± 33 | 70% ± 30 |
| | Good direction, weak beats | 58 | 23, 10, 25 | 45% ± 15 | 55% ± 23 | 35% ± 21 |
| | Direction misses the action | 35 | 10, 2, 23 | 31% ± 20 | 31% ± 36 | 31% ± 28 |
| Today's | Good direction, good beats | 44 | 8, 8, 28 | 29% ± 16 | 27% ± 26 | 31% ± 22 |
| | Good direction, weak beats | 15 | 4, 4, 7 | 45% ± 28 | 46% ± 53 | 44% ± 20 |
| | Direction misses the action | 61 | 13, 2, 46 | 23% ± 13 | 21% ± 20 | 25% ± 20 |

- The one-call group with good plans won 53% ± 20 in ticket 04, so its 68% is not a stable result.
- **Why good two-call plans lose** (my reading of 7 of the 29 lost pairs, not a measurement). The plan gives the character a plain answer, and the scene repeats it or recites the record. On `roles#5` the scene ends with the record's own sentence. Off has no answer to repeat, so it writes one strong spoken line and stops there.

**Where the record errors come from**

| Errors in the 120 scenes of each arm | Today's | One call | Two calls |
|---|---|---|---|
| Against the story or who is here | 41 | 40 | 40 |
| Against a record | 9 | 38 | 24 |
| of those, the plan already breaks the record | 3 | 21 | 14 |
| of those, the error starts in narration | 6 | 17 | 10 |

Narration had the record's full text for 7 of the 9, 31 of the 38 and 23 of the 24.

**The smoke runs.** I read every direction and plan of both new planners in each one.

| Run | What it showed | What changed |
|---|---|---|
| `planning/2026-12-12T15-14-43-310Z` | No format failure. Blackwell answered for Sylvie on `names#21`. Slow turns rarely used a new record. The Scene call only cut the direction into three beats | Direction: the event comes before the record line, and begins with the person the action addresses. Scene: the direction comes before the records, beats ask for quoted words, and beat 1 belongs to the person the direction starts with |
| `planning/2026-12-12T15-25-59-448Z` | Both faults were fixed. Beats now copied lines from the recent story: 7 of 60 | Scene: one rule against repeating words that the story already has. 3 of 60 after it, and 4 of 72 in a second batch |
| `planning/2026-12-12T15-32-23-426Z` | The final prompts: no failure, no fault, no cut reply | Nothing. The scored run used these prompts |

Two limits stayed: danger moves little on tense turns, and a direction can invent an object.

**Hand check of the labels**

| What I read | Labels | Wrong |
|---|---|---|
| Directions, three batches, before the rest was labeled | 51 | 3 |
| Plans, three batches, before the rest | 189 | 4 |
| Plans, two batches from the rest | 116 | 3 |
| Scenes, six batches, before the rest: records used and errors | 46 | 5 |
| Scenes, three batches from the rest | 31 | 2 |
| Pairs, my choice before I saw the label | 10 | 1 |

All 7 wrong scene labels are weak "used" labels, and all 44 errors hold. Code checks each quote against its scene, and it rejected none. The first scene shown won 736 of 1440 judgments.

Two labelers listed the file names in the label folder once. They did not open a label file.

**What the spec asked to report**

- **Hidden names** (plans with a label, labels, labels for a creature or group; of 120 plans): today's 21, 27, 10. One call 9, 10, 6. Two calls 6, 7, 0.
- **Format:** no call failed, and no reply or scene was cut or empty. One one-call reply had a fault: it wrote "Bates:" for "Beats:".
- **Records that do not exist:** 2 names from one call and 12 from two calls, such as "The man" and "Room Rates". The code drops them.
- **Longest reply** (tokens; the cap is 1024): Direction 99, Scene 233, one call 225, today's 145.

**Cost per turn**

| | Turns | Off | Today's | One call | Two calls |
|---|---|---|---|---|---|
| Prompt tokens | All | 3568 ± 490 | 5822 ± 781 | 7653 ± 895 | 8626 ± 1008 |
| | Slow | 3904 ± 882 | 6363 ± 1410 | 8204 ± 1600 | 9443 ± 1821 |
| | Tense | 3233 ± 474 | 5282 ± 748 | 7101 ± 905 | 7809 ± 918 |
| Reply tokens | All | 190 ± 16 | 281 ± 13 | 380 ± 21 | 424 ± 28 |
| | Slow | 191 ± 29 | 288 ± 21 | 414 ± 31 | 474 ± 34 |
| | Tense | 190 ± 19 | 274 ± 16 | 347 ± 22 | 374 ± 34 |
| Time, seconds | All | 7.4 ± 0.6 | 10.1 ± 0.7 | 12.4 ± 0.9 | 13.5 ± 1.0 |
| | Slow | 7.6 ± 0.9 | 10.7 ± 1.1 | 13.6 ± 1.2 | 15.0 ± 1.4 |
| | Tense | 7.2 ± 0.9 | 9.5 ± 0.9 | 11.2 ± 1.1 | 12.1 ± 1.3 |

| Each planner call | Prompt | Reply | Seconds |
|---|---|---|---|
| Today's plan | 2126 | 97 | 4.8 |
| One call | 3507 | 148 | 6.2 |
| Two calls: Direction | 2222 | 57 | 3.4 |
| Two calls: Scene, the extra call | 2351, of which 263 are record text | 138 | 4.5 |

**Held-out turns: not run.** The ticket runs them only for an arm that meets the bar.

**Checks on the code**

- 213 probe and planner tests pass in 2.6 s. I put 43 bugs back one at a time, and each one turned the right test red.
- The types of the probe code are clean in a hand check with its own `tsconfig`.
- No test covers the file reading in `blindFiles.ts`. The scored run used it.

**Not verified**

- Any model but the cloud default, and any story longer than one turn.
- The held-out turns, as above.
- Whether your choices agree with the judges.

**For you:** read about 20 blind pairs, balanced over slow and tense turns, and pick A, B or "No difference". The page shows 20 pairs and saves each choice.

```powershell
npm run probe:planning -- page --run 2026-12-12T15-33-35-668Z
```

Then open http://localhost:5340/. Press Ctrl+C in the terminal when you finish.
