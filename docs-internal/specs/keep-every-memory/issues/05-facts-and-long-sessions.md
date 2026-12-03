# 05: Facts And Long Sessions Test

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Statistics and a long run; mostly reading.

## What to build

**Go check first.** Read the `## Verdict` of 01 and 03. Unless one says pass, change nothing, set this ticket back to `ready-for-agent`, and report to the spec session.

The free-endpoint memory tests (Q4, Q22, Q29).

- **Facts:** the replay over every script, at the sample ticket 04 set. Arms: keep all, today's selector. Also Semantic Memory at its default cap, with and without the stored weights.
- **Long sessions:** the overflow scripts. Arms: today's selector with today's trimming; today's selector with the new trimming; keep all with the new trimming. Q22's mark applies to the last two.
- Interleave arms, smoke first, and log a line per chain. Run in the background.

Mark: the 95% bound on the paired difference rules out a loss over 3 points of 100, for facts and for long sessions. A proven gain is stated as a gain. The ticket ends with a `## Verdict` section: pass or fail against its mark, the numbers, and what they do not show. On a fail, the landing message to the spec session says so in its first words.

## Acceptance criteria

- [x] Both tests ran at the planned sample: 80 stories at turn 50 and 102 at turn 110, no call lost
- [x] The table has runs, scripts, the paired bound by script, and absent against misread facts
- [x] Results with each fact left out are listed
- [x] The Semantic Memory arm is reported on its own
- [x] The ticket has its `## Verdict`

## Verdict

**Pass, facts and long sessions.** Mark: the 95% lower bound is above -3 points.

- **Facts, turn 50, keep minus today: +3.9 (95% +2.0 to +5.8)**, 80 stories over 4 scripts. A proven gain on these scripts. Every fact left out: lower bound at least +1.2. Without the pilot chains +4.6 (+2.6 to +6.5); without `facts` +4.4 (+2.2 to +6.6).
- **Long, turn 110, keep+new minus today+new: -0.2 (95% -1.1 to +0.7)**, 102 stories over 3 scripts. No gain and no loss shown. Every fact left out: lower bound at least -1.3. Without the pilot chains -0.1 (-1.1 to +0.8). The new trimming alone: +0.3 (-0.5 to +1.1).
- **Absent against misread, turn 50:** 208 wrong answers for an absent memory become 0; misreads rise from 443 to 553.
- **Semantic Memory, its own arm:** after the removal minus as today +5.8 (+3.9 to +7.6). The stored weights: +0.0 (-1.3 to +1.4) on average, but -3.4 (-6.5 to -0.3) on `harbor` and +3.4 (-0.4 to +7.3) on `court`. Ranked minus all memories: +2.2 (+0.7 to +3.7), mostly one fact (`facts owed`; +0.9 without it), and -7.8 (-14.2 to -1.3) on ended pairs.

What the numbers do not show:

- The gain leans on one script. `orbital` gives +10.8, the others +2.5, +3.4 and -0.9. Without `orbital` it is +1.6 (-0.4 to +3.7): the mark still holds, the gain does not. `court` alone (-5.0 to +3.1) does not meet the mark.
- It does not hold for any script: with the four scripts as the sample the interval is about -4 to +12.
- Keep is worse on open facts with an ended twin at turn 50: -5.7 (-9.5 to -1.9). Also on plain open facts at turn 110: -1.2 (-2.0 to -0.4).
- The flat long total hides a trade. Both changes together against today: replaced facts +6.1 (+3.0 to +9.2), plain open facts -1.9 (-2.8 to -1.0). The trimming alone gives +3.7 and -0.7 of that.
- Long sessions are 36% right in every arm, and nearly half of the asks are wrong because the memory is absent. The test shows no extra cost, not a good long session.
- One endpoint that lets few memories go (9.3% at turn 110), small windows, one Memory Cap. No dialogue, settle check or cost.
- Some grades are wrong on a hand read of a sample. No check was changed.

Plan, results by script and all fact rows: [notes](../../../notes/semantic-memory-roadmap/notes.md) ("Facts and long sessions"), [tables](../../../notes/semantic-memory-roadmap/facts-and-long-tables.md).

## Landed

The replay arms for Semantic Memory, per-script bounds in the report, the plan (committed before the run) and the results. Free endpoint only; no paid call. The chains and rows are in `.scratch/keep-every-memory/facts-and-long/` of the main checkout (untracked).

**Not verified**

- Grading errors were read on a sample. Their lean by arm was not measured.

**For you**

- None.
