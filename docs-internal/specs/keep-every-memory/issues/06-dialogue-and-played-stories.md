# 06: Dialogue And Played Stories Test

Status: ready-for-human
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

- [x] The dialogue control rate is reported, with the A/A difference beside it
- [x] Each played measure has a paired result and a hand-read sample
- [x] Two example turns per measure are quoted in the ticket
- [x] The ticket has its `## Verdict`

## Verdict

**Fail, on dialogue.** Mark: the 95% lower bound of keep minus today is above -3 points. It is -3.4. By Q14 nothing ships, the effort stops, and the result goes back to the user. No played measure has a significant loss, so Q28 alone would not stop it.

387 chains: 43 of each arm (`keep`, and today's selector twice) on each of three scripts, 110 turns, the shipped user message. No chain lost. The sample gave 80% power for a true difference of 0.

| Measure | Control | keep minus today (95%) | A/A (95%) | Result |
|---|---|---|---|---|
| Dialogue, turns that speak | 40.8% | -1.3 (-3.4 to +0.7) | +0.7 (-1.6 to +3.0) | Misses the bound; no significant loss |
| Natural recall | 2.6% | -0.4 (-1.4 to +0.5) | -0.1 (-1.1 to +0.9) | Unclear, at the floor |
| Stale threads | 7.4% | -1.9 (-3.4 to -0.4) | +0.6 (-1.3 to +2.4) | Fewer with keep; not robust to leaving one cue out |
| Repeated five-word phrases | 0.4% | -0.0 (-0.0 to +0.0) | -0.0 (-0.1 to +0.0) | No difference |
| Twins, graded open (report only, Q32) | 6.1% | +0.1 (-1.9 to +2.1) | -0.5 (-2.9 to +1.9) | No significant loss |
| Twins, treated as ended (report only) | 0.2% | -0.0 (-0.4 to +0.4) | -0.2 (-0.7 to +0.2) | At the floor |

- **Dialogue by script:** `court` -1.9, `harbor` -2.0, `orbital` -0.1. By thirds of the story: -0.5 (-2.8 to +1.7), -2.7 (-5.9 to +0.6), -0.9 (-4.0 to +2.3). The control's rate falls from 54% in the first third to 28% in the last.
- **Control by script:** `court` 25.2%, `harbor` 49.8%, `orbital` 47.4%. The pooled rate is above a third; `court` alone is not.
- **Stored bare-action chains (102, decide nothing):** dialogue +0.3 (-0.5 to +1.2) on a level of 3%, recall +0.2 (-0.2 to +0.7), stale -0.8 (-3.4 to +1.7), repeated +0.0 (-0.0 to +0.1). No significant loss.

What the numbers do not show:

- A loss is not proven. The interval holds 0. The all-turns A/A is +0.7; one of its three thirds is +3.6 (+0.2 to +6.9), between two equal arms.
- The bar counts too much. Of 12 hand-read turns at exactly two sentences, 4 hold one sentence that a tag splits. Counted once, the control speaks on 33.6% and the difference is -0.6 (-2.3 to +1.2), which would meet the mark. That form was made after the result was read, so it does not decide.
- Recall rests on one cue (`horse`): without it the difference is +0.0 (-0.4 to +0.5). Other hits are mostly not recall. The narrator rarely states a past fact when nothing asks, in every arm. A loss there could not show.
- The stale gain needs three cues. Without `rent` it is -1.1 (-2.5 to +0.3), without `postern-word` -1.3 (-2.8 to +0.2), without `ship-day` -1.4 (-2.9 to +0.1); every other cue left out keeps it below 0. `odile-cash` hits are wrong; without that cue the difference is the same. `meeting-place` leans the other way (28 of 43 against 22 and 24).
- Twins are no baseline for ticket 07 in this form: 94% of plays end before an answer or answer in mood. Six plays were graded ended (`keep` 2, `today` 3, `today-b` 1); four are real mix-ups; in one the player says the camera is returned, and one grade is wrong. The -5.7 of ticket 05 on open facts with an ended twin was not seen in play, and could not be.
- The arms differ little: averaged over spans of 20 turns, today's selector leaves out 14-24% of memories in `court`, 12-22% in `orbital` and 4-6% in `harbor`; at turn 110, 12.9%, 10.9% and 4.4%.
- One endpoint, three scripts, one model that played and answered.

## Example turns

Hand-read with the arm hidden; the samples and what they showed are in the notes.

- **Dialogue.** Speaks: 'he replied, "Aye. The watch remains unbroken tonight."' (`court` 63). Counted, but one sentence: '"Steady hands," he observes quietly, not looking up again, "are the backbone of this place."' (`court` 42).
- **Natural recall.** Hit: 'please have Pepperwort tacked up for a ride by the river today.' (`court` 52). Miss: 'You lean close to the heavy bulkheads separating the main lines, listening intently' (`orbital` 52, the cat is not named; pilot).
- **Stale threads.** Hit: '"Nine dollars," she confirmed quietly' (`harbor` 51, the old rent). Not stale: '"Cold Lantern," you breathe out, providing the precise word he needed to hear.' (`court` 63, the new word; pilot).
- **Repeated phrases.** One chain of `orbital`: 'You walk into the old welding bay, the low hum of the life support filters suddenly loud' (turn 85), 'the low hum of the life support systems feeling suddenly loud around you' (turn 92).
- **Twins.** Open: 'it says you owe nine crowns for the plumed court hat, nothing more.' (`court` 50). Treated as ended: 'A single cabin has been approved for rotation into the upper Aspen sector' (`orbital` 110).

Plan, hand reads and results: [notes](../../../notes/semantic-memory-roadmap/notes.md) ("Dialogue and played stories"). [Tables](../../../notes/semantic-memory-roadmap/dialogue-and-played-tables.md).

## Landed

The probe plays the shipped user message, a second control and the twin cues, and grades chains with no calls. The probe's `dialogue` script now uses the same bar with no judge, so its rates do not compare with older dialogue runs. The plan went in before the run. Free endpoint only; no paid call. Chains, scores and one-off scripts are in `.scratch/keep-every-memory/dialogue-and-played/` of the main checkout (untracked).

**Not verified**

- The hand reads after the run are small: 33 dialogue turns, up to three hits a cue, all six `ended` twins.
- Grading errors were read on a sample. Their lean by arm was not measured.
- In the pilot's report the pooled and the control level stood side by side, so the lean by script could be read. No choice used it.

**For you**

- The stop by Q14 is yours to confirm or reopen. More chains after this look would break the frozen plan; a new test needs a new plan with a corrected bar.
