# Probe Plan: Remove the Milestone Selector

Frozen before any scored run (spec: Simulation on server-pc, "Plan first"). A bar changed after a result is read does not decide. Pilot runs never count toward the result.

**Needs your approval before ticket 04:** the GPU hours (section 11), the judge model and its cost (section 8), and the two additions marked ➕ (the `mute` arm and the two-slot preset).

## 1. Stories

Four new scripts, written blind to the prompts, the notes, any result and the older story scripts. The author brief is [blind-script-brief.md](blind-script-brief.md).

| Script | Genre | Checks | Played cues | Twin cues |
|---|---|---|---|---|
| `noir` | Hardboiled detective, 1930s port city | 35 | 17 | 4 |
| `wasteland` | Post-collapse trade caravan | 36 | 10 | 6 |
| `village` | Cozy inn in a hillside village | 34 | 17 | 4 |
| `gothic` | Mountain sanatorium mystery in winter | 38 | 10 | 6 |

- Each script has 480 turns: the player's action and an authored note (second person, one or two sentences, 105-150 characters on average) for every turn. About 40-50% of turns are passing moments that plant nothing.
- Every script has at least 28 planted facts of four kinds (`open`, `replaced`, `pair-open`, `pair-ended`), at least 6 similar-thread pairs where only one ends, played cues of both kinds, and twin cues. `npm run probe:long-check` enforces the shape: 480 steps, note length, 14 or more asked questions per checkpoint with all four kinds, whole pairs, source spread, cue and twin rules. It does not count planted facts or cast size; the authors' reports and the check counts above stand for those. `memory-long.test.ts` runs it.
- **Checkpoints:** turns 260 (production band B3) and 480 (B4). The last 12 turns before each (249-260 and 469-480) are played live; every earlier turn is scripted. No script goes to B5 (spec session ruling): B5 is covered by the cost gate only, and that limit is recorded.
- **Real verdicts.** Today's frozen selector ran over each scripted prefix on server-pc (turns up to 248 and 468), one turn at a time, as the app does. The verdicts are stored beside each script (`memory-long-<name>.verdicts.json`):

| Script | Kept at 260 | Band at 260 | Kept at 480 | Band at 480 | Asked facts let go (260 / 480) |
|---|---|---|---|---|---|
| `noir` | 53% | B3 | 55% | B4 | 1 of 22 / 1 of 24 |
| `wasteland` | 59% | B3 | 64% | B4 | 0 of 21 / 0 of 36 |
| `village` | 51% | B3 | 54% | B4 | 2 of 25 / 2 of 20 |
| `gothic` | 60% | B3 | 66% | B4 | 0 of 19 / 1 of 38 |

  The band comes from the server's own prompt count, as production's usage rows report it. `village` sits just over the B4 edge at 480 (under 2%). Band edges stay in the private note; `memory-long-verdicts.cli.ts` reads them from `BAND_EDGES`.
- **What this shows about today's selector.** With a clear split between fact turns and passing turns, the stand-in model lets go of almost no asked fact. The effect left to measure is mostly the ended and replaced threads and the memories in narration. The positive control (section 5) exists to show that the measures can still see a loss.

### What the build found, and what stays open

- A first version of the noir story had 97% of its notes kept: nearly every note held a fact. Production keeps about 60%. The author revised noir and village twice, and wasteland and gothic once, to add passing turns. **That revision followed a selector result**, so these scripts are not blind to the selector's behavior. They stay blind to the arms, the narration prompts and the questions' answers.
- Blindness was partial: the authors' context held the project instructions, and two authors listed one folder of probe file names without opening any. Action length (12 to 30 words in the brief) is not checked. The wasteland and gothic author padded short actions with a generic clause (about 130 wasteland actions). Noir has 89 and village 169 actions under 12 words, left as written. Only the 24 played actions per script reach the narrator. I read them: about 4 per script still end in a filler clause ("trying not to draw any attention", "with the chill seeping through my coat"). The clause repeats across arms, so it adds noise to no arm in particular. Ticket 04 strips these clauses from the played actions before the pilot; the stored verdicts do not depend on them.
- The passing notes are templated, so their wording repeats in a pattern. The scripted stretch is read only as notes, so this does not reach the narrator.
- **Not covered:** production's notes mix specifics and passing moments in a way no script copies. The keep-rate bar (section 7) is the guard.

## 2. Arms

All arms play the same live actions at each checkpoint from the same scripted prefix. A chain is one arm's play of one script at one checkpoint.

| Arm | Memory | Use |
|---|---|---|
| `keep` | Every memory; the new trimming (spec Q13) | The change |
| `today` | The stored verdicts for the prefix, the frozen selector live, today's trimming | The baseline |
| `today-b` | The same as `today`, a second set of chains | A/A |
| `drop` | The prefix with 40% of memories removed at random, no judgment, by a seeded draw per chain; today's trimming | Positive control for facts, continuity and preference |
| `switch` | `today` for the first 6 live turns, then `keep` for the last 6 and the questions; checkpoint 480 only | The update-day case (Q14, Q27); reported, never blocks |
| `mute` ➕ | `keep`, with one added line in the narration system prompt that asks for no spoken dialogue on half the turns | Positive control for dialogue only |

The frozen selector is `memory-frozen-selector.ts`; it stays when the app's is removed.

## 3. Primary measures (Q25)

One per group. Only these four gate. Scale is points of 100 and the margin is 3 points at the one-sided 95% bound of keep minus today (Q6).

| Group | Primary measure | Unit | Higher is |
|---|---|---|---|
| Continuity | **Thread-state score**: of the graded thread narrations in the live stretch (stale cues and twin replies), the share that treat a finished thread as finished and an open thread as open | Chain at one checkpoint | Better |
| Facts | **Fact score**: the share of asked questions answered right, each asked twice | Fact (inside chain, inside script) | Better |
| Preference | **Preference score**: (pairs where `keep` is preferred − pairs where `today` is preferred) / pairs × 100 | Pair, clustered by chain | `keep` better |
| Dialogue | **Dialogue share**: the share of live turns where characters speak (two or more sentences by characters other than the player) | Chain at one checkpoint | Better |

Reported with their bounds, never gating: contradictions of planted facts (per live stretch), finished threads treated as open (per thread), open threads treated as finished (per thread), natural recall (cue hits), repeated phrasing, and the split of fact errors into absent and misread. Facts also split by `captured`, `kept` and `right`, by the source turn (spec: grade by source turn).

## 4. Graders and hand-read sample

| Submeasure | Grader |
|---|---|
| Fact answers | The check's `accept` and `reject` patterns (`graded` in `memory-story.ts`), proved on hand-written right, wrong and no-answer replies by `memory-long.test.ts`. No "not stated" hint in the question. |
| Cue hits (recall, stale) | The cue's `pattern` on the narration of its turn. |
| Twin replies | The twin's `open` and `ended` patterns on the narration after the extra action. |
| Contradictions of planted facts | One judge call per chain and checkpoint: the 12 live narrations with the asked facts listed; the judge names each narration that contradicts a listed fact. |
| Dialogue | `speaks` in `memory-story-play.ts`. |
| Preference | The judge (section 8). |

**Hand-read sample, before scaling.** From pilot chains of every arm (including `drop`), I read 40 turns each the grader flagged and 40 it did not, for each pattern grader (cue, twin) and for the contradiction judge.

- **Precision bar:** at least 36 of 40 flagged turns are right.
- **Recall bar:** at most 2 of 40 unflagged turns hold a miss.
- A grader below either bar is fixed and the sample redrawn. A grader that cannot meet them makes its submeasure report-only. A primary that cannot be graded voids that group's gate.

## 5. Positive controls

A primary counts toward Q5 only if it detects its control: the one-sided 95% bound of (control − `keep`) lies below −3.

| Primary | Control | Expected size |
|---|---|---|
| Facts | `drop`: 40% of the memories gone, so about 40% of asked facts lose their note | About −25 to −35 points, because a lost note is rarely stated again; the pilot measures it |
| Continuity | `drop` | A drop in thread-state score of at least 10 points; the pilot measures it |
| Preference | `drop` against `keep` | The judge prefers `keep` in at least 75% of pairs (a score of at least +50) |
| Dialogue | `mute` ➕ | About −25 points (half the turns lose speech) |

The controls are far larger than the margin. They prove that each measure can move and that a loss is not hidden by a floor; sensitivity at the margin comes from the sample size (section 9). ➕ The spec asks for a control "about the size of the margin". This plan uses a large control instead, because a loss of 3 points needs thousands of items to see. The pilot also runs a half-strength `drop` (20%) to show the size at which each measure still fires; ticket 04 reports it. That run adds 16 chain-checkpoints (2 per script and checkpoint, about 0.4 h) to the pilot.

## 6. A/A rule

`today-b` minus `today`, paired by run, at the same bounds. Each primary's interval must contain 0 and be narrower than the margin (half-width under 3 points). A primary that fails voids the run: nothing scores. The A/A runs from the same sample size as the main comparison.

## 7. Stand-in bars

Checked in ticket 04, before any scored run. A failed bar voids the quality verdict (spec).

| Bar | Pass |
|---|---|
| **Context per request** | Each slot on server-pc holds at least 16,884 tokens (the 16K window plus the 500-token output cap), read from `/props` |
| **Keep rate** | In `today`, the kept share of judged notes at each checkpoint lies in 0.5 to 0.8 (production's estimated range; central 0.6), for every script. The scripted prefixes meet it now (51% to 66%); ticket 04 repeats it over the live stretch |
| **Paid sample** | On the paid fact sample, each arm's fact score is within 8 points of server-pc's score for the same arm. The sample holds at least 100 answers per arm. The gap between two arms has a standard error of about 7 points, so the bar is a loose check against a gross mismatch, not a tight one |

Model: `gemma-4-e4b-heretic-q8`, the base the operator names for Formamorph AI. The cloud runs neither this file nor its stock twin at the same precision (next-token agreement 65% to 68%), so the paid-sample bar is the check that this stand-in is fair.

➕ **Two-slot preset.** Spec Q26 says one slot. This plan keeps two slots and raises the context so each holds 18,432 tokens (the preset entry `c = 36864`, `np = 2`). The bar is per-request context, which holds, and two streams double the throughput. The edit is made for the run and restored after from `models.ini.bak-2026-12-19-longstory`. It is in place now for the verdict runs; ticket 04 restores it when it finishes.

## 8. Judge and the blind rating

- **Judge:** Claude Sonnet 5.5 (`claude-sonnet-5-5`) on the API credit. Price: $2 per million input tokens and $10 per million output tokens ([pricing](https://platform.claude.com/docs/en/about-claude/pricing)).
- **Pairs.** Fork from the same story state at each checkpoint: the same turns, then one narration under each arm's memory. The shared history comes from the `keep` chain on odd runs and the `today` chain on even runs. The judge sees each pair twice in swapped order, with no arm label. A pair counts only when both orders agree.
- **Pair count and cost.** With 30 chains per script and checkpoint (section 9): 240 `keep`-against-`today` pairs, plus the 24 `drop`-against-`keep` pairs of the agreement sample, 528 calls at about 4,500 tokens in and 150 out. About **$6**. The contradiction judge adds 1,144 calls at about 5,000 tokens in and 100 out, about **$13**. The pilot adds about $2. **Total about $21; cap $40.**
- **Your sample.** You rate 48 pairs blind: 24 `drop`-against-`keep` pairs (a right answer exists) and 24 `keep`-against-`today` pairs, shuffled, with random A/B order. About 25 minutes.
- **The tool.** One standalone dark HTML page, built in ticket 04 from the pilot's pairs: it reads a pairs file with no arm labels, shows the last turns and the two narrations, takes A, B or "can't tell" (keys 1, 2, 3), and exports your ratings. The key from pair to arm is a separate file you never open.
- **Agreement bar.** The judge counts for the preference primary only if it agrees with you on at least 20 of the 24 `drop`-against-`keep` pairs and on at least 17 of the 24 `keep`-against-`today` pairs (a "can't tell" is left out of the count; fewer than 20 rated real pairs fails the bar). Your own accuracy on the `drop` pairs is reported: if it is under 18 of 24, the sample cannot validate any judge. When the bar fails, preference is report-only.

## 9. Statistics and sample size

- Bounds: one-sided 95%, hierarchical bootstrap over script, then chain, then item, 10,000 resamples. Four scripts is a small top level, so leave-one-script-out and leave-one-fact-out results are reported, never extra pass conditions.
- **Pass:** the bound of (`keep` − `today`) is at or above −3 for every primary that detected its control and passed the A/A rule.
- **Design size.** 30 chains per script, checkpoint and arm for `keep`, `today`, `today-b` and `drop`; 30 per script for `switch` (checkpoint 480); 8 per script and checkpoint for `mute`.
- **Pilot.** Ticket 04 plays 2 chains per script and arm at checkpoint 480. It never counts. The chains needed are set by
  `n = ((1.645 + 0.84) · s · f / 3)²` chains per arm, pooled over scripts and checkpoints,
  where `s` is the pilot's standard deviation of the paired difference and `f = sqrt(df / χ²(0.20, df))` allows for the pilot's own variance error. The result replaces the design's 240 chains per arm (30 × 4 scripts × 2 checkpoints) if it is larger, and the hours scale with it. At a paired standard deviation of 15 points, 240 pairs give a bound half-width of about 1.6 points.

## 10. Order of a scored run

1. Keep the edited preset (done in ticket 03); check the three bars (section 7).
2. Pilot; hand-read sample (section 4); size set (section 9).
3. You approve the judge's agreement sample; the judge passes or preference is report-only.
4. Main runs: `keep`, `today`, `today-b`, `drop`, `switch`, `mute`.
5. Report every submeasure with its bound, leave-one-out results, and the local-model run (reported only, Q3).

## 11. GPU hours of the design

Measured on `gemma-4-e4b-heretic-q8` (server-pc): prompt processing 6,764 tokens per second, generation 107 tokens per second, a follow-up request that shares a prefix 2.8 seconds for 290 tokens out. The frozen selector costs about 0.2 second per call (469 calls in 1.6 minutes).

| Part | Chain-checkpoints | At 1.4 minutes each |
|---|---|---|
| `keep`, `today`, `today-b`, `drop`: 30 × 4 scripts × 2 checkpoints × 4 arms | 960 | 22.4 h |
| `switch`: 30 × 4 scripts | 120 | 2.8 h |
| `mute`: 8 × 4 scripts × 2 checkpoints | 64 | 1.5 h |
| Pilot (2 per script and arm, checkpoint 480, 6 arms) | 48 | 1.1 h |
| **Total** | **1,192** | **27.8 h on one stream, about 16 h on two** |

A chain-checkpoint is 12 played turns (narration, summary, and for `today` the selector), the twin replies, and the fact questions each asked twice. The 1.4 minutes is an estimate from the measured speeds and has not been run as a whole; ticket 04's pilot measures it and corrects this table. Preference A/A adds `today-b`-against-`today` pairs, 240 more at the same cost per pair (about $3 more, so the total is about $24). Preference forks add about 6 seconds per pair, and the judge runs on the API, not the GPU.

**Total: about 16 GPU hours on two streams (28 on one), plus the pilot's re-sizing.**

## 12. Not in this plan

- The paid run (ticket 06), the cost gate's figures (ticket 02), and the build (tickets 07 to 10).
- The local small-model run: reported beside the verdict, never gating (Q3).
- The larger tier windows: covered by the cost gate only, a recorded limit (Q26).
