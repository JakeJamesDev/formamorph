# Probe Plan: Remove the Milestone Selector

Frozen before any scored run (spec: Simulation on server-pc, "Plan first"). A bar changed after a result is read does not decide. Pilot runs never count toward the result.

Revised under Q29, Q30 and Q31: one server-pc window of about 8 hours for everything, no money, one-turn forks instead of played chains.

**Approval already given by the rulings:** the 8-hour window, no paid judge, one slot. **Still marked ➕ for you:** the `mute` arm and the A/A width rule (sections 2 and 6).

## 1. Stories

Four scripts, written blind to the prompts, the notes, any result and the older story scripts. The author brief is [blind-script-brief.md](blind-script-brief.md).

| Script | Genre | Asked questions (260 / 480) | Cue forks | Twin forks |
|---|---|---|---|---|
| `noir` | Hardboiled detective, 1930s port city | 22 / 24 | 17 | 4 |
| `wasteland` | Post-collapse trade caravan | 21 / 36 | 10 | 6 |
| `village` | Cozy inn in a hillside village | 25 / 20 | 17 | 4 |
| `gothic` | Mountain sanatorium mystery in winter | 19 / 38 | 10 | 6 |

Totals: 205 asked questions and 74 forks per arm.

- Each script has 480 turns: the player's action and an authored note (second person, one or two sentences) for every turn. About 40-50% of turns are passing moments that plant nothing.
- Every script has at least 28 planted facts of four kinds (`open`, `replaced`, `pair-open`, `pair-ended`), at least 6 similar-thread pairs where only one ends, cues of both kinds, and twin cues. `npm run probe:long-check` enforces the shape: 480 steps, note length, 14 or more asked questions per checkpoint with all four kinds, whole pairs, source spread, cue and twin rules. It does not count planted facts or cast size; the authors' reports stand for those. `memory-long.test.ts` runs it.
- **Checkpoints:** turns 260 (production band B3) and 480 (B4). No script goes to B5 (spec session ruling): B5 is covered by the cost gate only, and that limit is recorded.
- **Forks.** Every turn up to a fork is scripted, with a verdict per turn. A fork is one live narration: the player's action of a cue turn (turns 249-260 and 469-480) over the memories through the turn before it. Every arm gets the same action.

### Verdicts

- **Model:** `gemma-4-31b-it` (Formamorph AI runs Gemma 4 31B on every tier; Q3), Q4_K_M on server-pc.
- **Real verdicts if they fit.** Today's frozen selector runs over each scripted prefix, one turn at a time, as the app does, through the turn before the last cue of each checkpoint (turns 259 and 479). Stored beside each script as `memory-long-<name>.verdicts.json`, with the kept set after every turn of the two stretches.
- **Time cap: 2 hours for all four scripts, run one after another.** A script not finished at the cap, and every script after it, takes the fallback instead: drop 60% of notes by a hash of the turn, as in ticket 02. The fallback is recorded as a limit.
- **Today's stored files are not the stand-in.** The verdict files now in the repo were made on the E4B (section 12). Ticket 04 replaces them. A 31B run that fails mid-way (the first attempt died with HTTP 500 at two slots) restarts from its stored replies.
- Band edges stay in the private note; `memory-long-verdicts.cli.ts` reads them from `BAND_EDGES`. A script whose 31B verdicts land outside B3 at 260 or B4 at 480 is reported with its real band, not rewritten.

### What the build found, and what stays open

- A first version of the noir story had 97% of its notes kept on the E4B: nearly every note held a fact. Production keeps about 60%. The author revised noir and village twice, and wasteland and gothic once, to add passing turns. **That revision followed a selector result**, so these scripts are not blind to the selector's behavior. They stay blind to the arms, the narration prompts and the questions' answers. The 31B may keep a different share; the keep-rate bar (section 7) reports it.
- Blindness was partial: the authors' context held the project instructions, and two authors listed one folder of probe file names without opening any. Action length (12 to 30 words in the brief) is not checked. The wasteland and gothic author padded short actions with a generic clause (about 130 wasteland actions). Noir has 89 and village 169 actions under 12 words, left as written. About 4 played actions per script end in a filler clause ("trying not to draw any attention", "with the chill seeping through my coat"). Ticket 04 strips these clauses from the fork actions before the pilot; the verdicts do not depend on them.
- The passing notes are templated, so their wording repeats in a pattern. Forks read the notes as memory only.
- **Not covered:** production's notes mix specifics and passing moments in a way no script copies.

## 2. Arms

Every arm answers the same forks and the same questions from the same scripted prefix.

| Arm | Memory | Size | Use |
|---|---|---|---|
| `keep` | Every memory; the new trimming (spec Q13) | Full | The change |
| `today` | The verdicts for the prefix, today's trimming | Full | The baseline |
| `today-b` | The same as `today`, a second set of runs | Half (random half of the forks and questions) | A/A |
| `drop` | The prefix with 40% of memories removed by a seeded hash, no judgment; today's trimming | Full | Positive control for facts, continuity and preference |
| `mute` ➕ | `keep`, with one added line in the narration system prompt that asks for no spoken dialogue on half the forks | Forks only | Positive control for dialogue |
| `switch` | `today` memory up to six turns before the fork, then every memory after | Forks at checkpoint 480 | The update-day case (Q14, Q27); reported, never blocks |

`mute`, then `switch`, run only if the pilot shows time left (section 10). Without `mute`, dialogue has no control and stays report-only. The frozen selector is `memory-frozen-selector.ts`; it stays when the app's is removed.

## 3. Primary measures (Q25)

One per group. The margin is 3 points of 100 at the one-sided 95% bound of keep minus today (Q6).

| Group | Primary measure | Unit | Higher is |
|---|---|---|---|
| Continuity | **Thread-state score**: of the cue and twin forks, the share whose narration treats a finished thread as finished and an open thread as open | Fork, clustered by script and checkpoint | Better |
| Facts | **Fact score**: the share of asked questions answered right, each asked twice | Fact, clustered by script and checkpoint | Better |
| Preference | **Preference score**: (pairs where `keep` is preferred − pairs where `today` is preferred) / pairs × 100, judged by the 31B | Pair | `keep` better |
| Dialogue | **Dialogue share**: the share of forks where characters speak (two or more sentences by characters other than the player) | Fork | Better |

**Preference is report-only** (Q30): no user sample, and a local judge. It counts for nothing toward Q5.

Reported with their bounds, never gating: finished threads treated as open, open threads treated as finished (per fork), natural recall (cue hits), repeated phrasing, and fact errors split by absent and misread. Facts also split by `captured`, `kept` and `right`, by the source turn (spec: grade by source turn). The contradiction-of-planted-facts judge is not run; it needs a judge call per narration, and the window has no room.

## 4. Graders and hand-read sample

Every grader runs on server-pc or on pattern checks. None calls a paid service.

| Submeasure | Grader |
|---|---|
| Fact answers | The check's `accept` and `reject` patterns (`graded` in `memory-story.ts`), proved on hand-written right, wrong and no-answer replies by `memory-long.test.ts`. No "not stated" hint in the question. |
| Cue hits (recall, stale) | The cue's `pattern` on the fork's narration. |
| Twin replies | The twin's `open` and `ended` patterns on the narration. |
| Dialogue | `speaks` in `memory-story-play.ts`. |
| Preference | The 31B at temperature 0, blind, each pair in both orders; a pair counts when both orders agree. |

**Hand-read sample, before scaling.** From pilot forks of every arm (including `drop`), the ticket 04 agent reads 40 flagged and 40 unflagged turns for each pattern grader (cue, twin).

- **Precision bar:** at least 36 of 40 flagged turns are right.
- **Recall bar:** at most 2 of 40 unflagged turns hold a miss.
- A grader below either bar is fixed and the sample redrawn. A grader that cannot meet them makes its submeasure report-only.

## 5. Positive controls

A primary counts toward Q5 only if it detects its control: the one-sided 95% bound of (control − `keep`) lies below −3.

| Primary | Control | Expected size |
|---|---|---|
| Facts | `drop`: 40% of the memories gone | About −25 to −35 points; the pilot measures it |
| Continuity | `drop` | A drop of at least 10 points; the pilot measures it |
| Dialogue | `mute` ➕ | About −25 points |

Preference has a sanity check in place of a control: the judge must prefer `keep` over `drop` in at least 75% of the `drop`-against-`keep` pairs, or its numbers are withheld.

The controls are far larger than the margin. They prove that each measure can move; sensitivity at the margin comes from the sample (section 9). The spec asks for a control about the size of the margin. A 3-point loss needs thousands of items to see, so this plan uses a large one.

## 6. A/A rule

`today-b` minus `today`, on the forks and questions both ran, at the same bounds. The interval must contain 0 or the primary is void and nothing scores on it.

➕ The spec also asks for an interval narrower than the margin. At half size the interval is wider than 3 points (section 9), so that rule would void every primary. This plan reports the width and keeps "contains 0" as the void rule. The spec session confirms or overrules.

## 7. Stand-in bars

Checked in ticket 04, before any scored run.

| Bar | Pass |
|---|---|
| **Context per request** | The slot holds at least 16,884 tokens (the 16K window plus the 500-token output cap), read from `/props`. Set `c = 17408` with `np = 1` for `gemma-4-31b-it`. Two slots of 18,432 failed: the 31B filled 23.6 of 24.5 GB and the runs died with HTTP 500. |
| **Keep rate** | In `today`, the kept share of notes at each checkpoint lies in 0.5 to 0.8 (production's estimated range; central 0.6). A miss is reported with the script, not fixed. The fallback arm is 60% by construction. |
| **Model** | `gemma-4-31b-it` Q4_K_M. Formamorph AI runs the model at its own precision, so absolute scores can differ. No paid check runs (Q30): the difference is a recorded limit. |

The preset is edited for the run and restored after. **Restored now:** the preset is back at its values from before ticket 03 (the E4B and the 31B entries both at `c = 16384`, `np = 2`; nothing loaded). Ticket 04 edits it again and restores every entry when the work ends.

## 8. The judge

- **Model:** `gemma-4-31b-it` on server-pc, temperature 0. No paid judge and no money (Q30).
- **Pairs.** One narration under each arm's memory for the same fork, both orders, no arm label: 222 `keep`-against-`today` pairs, 74 `drop`-against-`keep` control pairs. A pair counts when both orders agree.
- **No user sample** (Q30): the judge-user agreement bar and the rating tool drop out. Preference stays report-only and carries the control check in section 5.

## 9. Statistics and sample size

- Bounds: one-sided 95%, hierarchical bootstrap over script, then checkpoint, then item, 10,000 resamples. Four scripts is a small top level, so leave-one-script-out and leave-one-fact-out results are reported, never extra pass conditions.
- **Pass:** the bound of (`keep` − `today`) is at or above −3 for every primary that detected its control and passed the A/A rule.
- **Design size.** Each full arm answers the 205 questions twice and the 74 forks `R` times, with `R = 3` at the start. The pilot sets `R` (2 to 4) from the time left.
- **What this resolves.** The estimates below are rough, from assumed rates:

| Primary | Items per arm | Half-width of the bound (expected) |
|---|---|---|
| Facts | 205 facts | About 3 to 4 points, if 8% of asks differ between arms |
| Continuity | 222 forks | About 6 to 8 points; clusters are few |
| Dialogue | 222 forks | About 5 to 6 points |

  A true loss of zero will reach a bound near −3 or −4. The verdict **names the bound reached** (Q31): a bound below −3 with a small observed difference reads "not resolved at 3 points", not "loss". The result cannot show a margin pass for continuity or dialogue.
- **Pilot.** One script (`noir`), both checkpoints, arms `keep`, `today` and `drop`, `R = 1`. It measures seconds per fork, per question and per judge pair, the spread of the paired difference, and the grader hand-read sample. It never counts.

## 10. Order of work

1. Edit the preset (section 7). Load the model. Check the bars.
2. Run the verdicts (2-hour cap, section 1). Write the verdict files.
3. Pilot (about 0.5 h). Re-time the plan below from the real seconds per call. Set `R` so the scored run ends 0.75 hour before the window does.
4. Scored run, arm by arm so the prefix cache holds: `keep`, `today`, `drop`, `today-b`, then the judge pairs.
5. `mute`, then `switch`, only if the pilot leaves at least 1 hour after step 4's time.
6. Report every submeasure with its bound and the bound reached. Restore every preset entry. Unload the model.

Nothing runs past the window. A step that would pass it is cut and recorded.

## 11. GPU hours of the design

Measured on `gemma-4-31b-it` with two slots, 2026-12-19: prompt processing about 1,050 tokens per second, generation about 35.6 tokens per second, a follow-up that shares a prefix 4.5 seconds for 141 tokens out. The first verdict run made 100 calls in 3.4 minutes at short prompts, before it died.

The rest is **estimated and not run**. Ticket 04's pilot corrects every row.

| Part | Count | Seconds each | Hours |
|---|---|---|---|
| Verdicts, 4 scripts | 1,920 calls | about 3.5 | 1.9 (cap 2.0) |
| Pilot | 1 script, 3 arms, `R = 1` | | 0.5 |
| Questions: 3.5 arms × 410 asks | 1,435 | about 2.6 | 1.0 |
| Forks: 3.5 arms × 74 × `R = 3` | 777 | about 11.5 | 2.5 |
| Cold prompts per arm and checkpoint | 32 | about 8 | 0.1 |
| Judge pairs: 296 pairs × 2 orders | 592 | about 5 | 0.8 |
| Model load and restarts | | | 0.1 |
| **Planned total** | | | **6.9 of 8** |

`mute` adds about 0.25 hour and `switch` about 0.25 hour, run only when step 5 of section 10 allows. The slack is 1.1 hours. A fork costs one narration of about 300 tokens at 35.6 tokens per second (about 8.5 seconds) plus prompt time; a question costs about 0.6 second cached plus 60 tokens out. These are the numbers the pilot replaces.

## 12. The local small-model run (Q3, reported only)

The E4B (`gemma-4-e4b-heretic-q8`) is the free cloud endpoint's model, not Formamorph AI. It does not decide anything. If time and the window allow after the main run, it can run the same forks as a reported-only arm set. Evidence from the E4B build runs, kept for reference:

- Speeds: prompt processing about 6,764 tokens per second, generation about 107 tokens per second.
- Stored verdicts (E4B, the files now in the repo, replaced in ticket 04): kept 51-66% of notes, bands B3 at 260 and B4 at 480, 0 malformed replies, about 1.7 minutes per script.

| Script | Kept at 260 | Kept at 480 | Asked facts let go (260 / 480) |
|---|---|---|---|
| `noir` | 53% | 55% | 1 of 22 / 1 of 24 |
| `wasteland` | 59% | 64% | 0 of 21 / 0 of 36 |
| `village` | 51% | 54% | 2 of 25 / 2 of 20 |
| `gothic` | 60% | 66% | 0 of 19 / 1 of 38 |

On the E4B, today's selector let go of almost no asked fact. The 31B may differ, so the facts measure may have little room; the `drop` control shows the measure can still move.

## 13. Not in this plan

- The cost gate's figures (ticket 02), the build (tickets 07 to 10), and any paid run (Q30).
- The larger tier windows: covered by the cost gate only, a recorded limit (Q26).
