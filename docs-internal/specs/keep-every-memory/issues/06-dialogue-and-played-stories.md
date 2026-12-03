# 06: Dialogue And Played Stories Test

Status: in-progress
Base: 40b99a7d7
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

The measures are noisy; hand reading is part of the work.

## What to build

**Go check first.** Read the `## Verdict` of 01 and 03. Unless one says pass, change nothing, set this ticket back to `ready-for-agent`, and report to the spec session.

What memory does in play (Q4, Q27, Q28).

- **Dialogue:** first find a setup where the control speaks on at least a third of turns. The interview corpus does not. If no such setup exists on the free endpoint, stop and ask the user. Then compare keep all with today's selector, with a run-to-run A/A control.
- **Played stories:** each arm plays its own chains. Score stale threads, natural recall and repeated phrases. Read a sample by hand before scaling, and change nothing about the patterns after the first scaled run starts.

Mark: dialogue meets Q22. No significant loss on any played measure; an unclear one is reported. The ticket ends with a `## Verdict` section: pass or fail against its mark, the numbers, and what they do not show. On a fail, the landing message to the spec session says so in its first words.

## Acceptance criteria

- [ ] The dialogue control rate is reported, with the A/A difference beside it
- [ ] Each played measure has a paired result and a hand-read sample
- [ ] Two example turns per measure are quoted in the ticket
- [ ] The ticket has its `## Verdict`
