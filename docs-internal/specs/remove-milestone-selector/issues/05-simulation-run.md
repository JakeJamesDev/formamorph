# 05: Simulation Run

Status: in-progress
Base: cfdac0a6e
Blocked by: 04
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: runs and reports the frozen plan; no prompt, save or world change.

## What to build

The scored comparison on server-pc (spec: Simulation on server-pc; Q5, Q6, Q25, Q27).

- Arms: keep all, today, A/A, positive control, switch mid-save. The local model runs keep and today, reported only (Q3).
- Score every primary and submeasure per the plan: one-sided 95% by hierarchical bootstrap; leave-one-script-out and leave-one-fact-out reported only.
- The A/A interval must contain 0 and be narrower than the margin, or the run is void.
- Hand-read at most 10 graded items per measure (Q31).
- Run at 04's sizes: `R = 4`, about 3.9 h, on `gemma-4-31b-it` with one 17,408 slot; restore the preset after. Spend no money (Q30). Start each run in the background and never poll it.
- Facts and continuity gate only if they detect `drop` at full size (04). Preference stays report-only: the judge failed its sanity bar (04).

## Acceptance criteria

- [ ] Every primary against Q6's margin, with its bound
- [ ] Every submeasure reported with its bound, ended-thread submeasures included
- [ ] A/A result against its rule
- [ ] Switch-mid-save arm reported against the margin (Q27)
- [ ] Local model result reported
- [ ] A `## Verdict`: pass or fail against Q5/Q25, the numbers, and what they do not show. A fail stops the effort (Q22); a switch-arm loss goes to the user as a Q14 question (Q27). The landing message to the spec session says either in its first words.

