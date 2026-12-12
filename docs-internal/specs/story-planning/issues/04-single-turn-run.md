# 04: Single-Turn Run

Status: ready-for-agent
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

- [ ] The run started after the numbers were in the spec, and the report cites them.
- [ ] The report gives every score per arm, with its spread, and slow and tense turns apart.
- [ ] The report says how many of the hand-checked labels were wrong.
- [ ] The held-out result stands beside the main result, and any disagreement is named.
- [ ] The report states the best two arms, the result against each control, and yes or no on the two-call trigger.
- [ ] The runs open in the Probe Viewer.
- [ ] The result goes to the spec session in the landing message.

For you: choose between the scene pairs on the blind sample page. The Landed section gives the command that opens it. Your choices are compared with the AI judges before anything ships.
