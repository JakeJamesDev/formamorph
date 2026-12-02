# 05: Facts And Long Sessions Test

Status: ready-for-agent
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

- [ ] Both tests ran at the planned sample, or the ticket says why not
- [ ] The table has runs, scripts, the paired bound by script, and absent against misread facts
- [ ] Results with each fact left out are listed
- [ ] The Semantic Memory arm is reported on its own
- [ ] The ticket has its `## Verdict`
