# 07: Settles Probe

Status: wontfix
Status note: superseded by [Remove the Milestone Selector](../../remove-milestone-selector/spec.md) (2026-12-18).
Blocked by: 05, 06
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Prompt work with a strict win bar.

## What to build

**Go check first.** Read the `## Verdict` of 05 and 06. Unless each says pass, change nothing, set this ticket back to `ready-for-agent`, and report to the spec session.

Whether the summary request can name a finished memory (Q2, Q13, Q26). A prompt change: follow the `probe` skill and the prompt writing guide.

- The request may see the memory list, or a short part of it, and may name one memory its turn settled. The stored summary never holds that line.
- Arms: summaries as shipped with keep all; one or more "settles" wordings; today's selector. Same stories, controls in the same batch.
- Win needs all of: similar-thread answers improve significantly over keep all; the upper 95% bound on open facts retired by mistake is under 2%, over at least 150 open facts; summaries keep as many facts as the control; and at least 75% of the net saving stays, priced with ticket 01's model.

The ticket ends with a `## Verdict` section: pass or fail against its mark, the numbers, and what they do not show. On a fail, the landing message to the spec session says so in its first words. A loss here drops only "settles" (Q8): ticket 08 still starts. The notes then record the weakness as a known issue.

## Acceptance criteria

- [ ] Each condition has a number and a result
- [ ] No stored summary contains the settles line, over every run
- [ ] The winning prompt text, if any, is recorded word for word in the ticket
- [ ] The ticket has its `## Verdict`
