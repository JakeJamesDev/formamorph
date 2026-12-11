# 06: A/B Iteration One

Status: ready-for-agent
Blocked by: 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Opus at high: it changes prompt text (the not-here line) and carries a For you line. Ticket 03's probe and run are the example.

## What to build

The first A/B missed the fact-error check: selected 50, control 46 (Q38). This ticket tests the three changes the user picked and reruns the bar.

- **Reword the not-here line.** Drop "it stays out of the scene". A record the action goes to or calls for may enter the scene. Write it per the prompt-writing guide, with no example values. Evidence: "I visit Tessin at the forge" marked Tessin not here, and the narrator wrote her as "he" in 4 of 5 runs.
- **One-liner arm.** A new arm: each record that today's broad blocks list (sublocations, reachable, known here) and the selection leaves out keeps a one-line summary, marked not here. Evidence: "ask the innkeeper" dropped Wenna and the Cinder and Crown, which control sent as one-line summaries. The narrator invented a male innkeeper (5 errors).
- **Arms in one batch:** control, selected (reworded line), selected plus one-liners. 10 runs per arm on the same 40-turn sample, cloud default model.
- The selection module and the chip scopes change only as these arms need. The run header records each arm's settings and the module hash (Q13).

## Acceptance criteria

- [ ] One run of three arms × 40 turns × 10 runs, with blind fact-error labels for all three arms.
- [ ] The report gives the three bar checks per arm against the in-batch control, and the per-run fact errors.
- [ ] The report gives fact errors on records marked not here, per arm, beside control's errors on the same records.
- [ ] Both evidence turns (Tessin visit, innkeeper) are starred, with each arm's output.
- [ ] Unit tests cover the one-liner rendering through the chip-values seam, and the guard is proved to bite.

For you: read the starred cases and say whether either selected arm meets the bar (Q7).
