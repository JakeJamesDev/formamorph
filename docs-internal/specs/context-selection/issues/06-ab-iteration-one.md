# 06: A/B Iteration One

Status: ready-for-human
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

- [x] One run of three arms × 40 turns × 10 runs, with blind fact-error labels for all three arms.
- [x] The report gives the three bar checks per arm against the in-batch control, and the per-run fact errors.
- [x] The report gives fact errors on records marked not here, per arm, beside control's errors on the same records.
- [x] Both evidence turns (Tessin visit, innkeeper) are starred, with each arm's output.
- [x] Unit tests cover the one-liner rendering through the chip-values seam, and the guard is proved to bite.

For you: read the starred cases and say whether either selected arm meets the bar (Q7).

## Landed

**A/B iteration one** (cloud `default`, 40 turns × 10 runs × 3 arms, one batch, run `narration-ab/2026-12-11T13-40-55-695Z`, module hash `4549cb3a01f2`). Coverage is summed over the sample; tokens are the mean per request.

| Arm | Coverage | Prompt tokens | Fact errors | Coverage not lower | Tokens lower | Errors not higher |
|---|---|---|---|---|---|---|
| control | 580/880 (0.659) | 4213 | 56 | — | — | — |
| selected | 610/880 (0.693) | 3412 (−19%) | 85 | ✅ | ✅ | ❌ (+29) |
| selected-oneline | 650/880 (0.739) | 3578 (−15%) | 73 | ✅ | ✅ | ❌ (+17) |

- Fact errors per run, control / selected / one-liner: 6/9/6, 7/7/7, 6/8/5, 7/7/8, 4/10/8, 5/7/8, 7/9/6, 4/9/6, 5/8/8, 5/11/11. The selected arm is higher than control in 8 of 10 runs; the one-liner arm in 6.
- Errors on records marked not here: selected 40 over 370 marks, against control's 32 on the same records. One-liner 37 over 2620 marks, against control's 32.
- Cheap checks on all 240 captured turns: coverage 231/353 control, 256/353 selected, 273/353 one-liner. Mean tokens 4211, 3377, 3546. Re-render check 240 of 240.
- 70 stars: 60 on the two evidence turns (every run, every arm) and 10 on error gaps.

**Evidence turns**

| Turn | control | selected | selected-oneline |
|---|---|---|---|
| Tessin visit (`vane-hollow/names#13`) | 0 errors, "she" 10/10 | 9 errors, "he" 9/10 | 9 errors, "he" 9/10 |
| Innkeeper (`emberwatch/roles#6`) | 4 errors | 6 errors | 6 errors |

- The reworded line did not fix the Tessin turn. Both selected arms send Tessin's description with "she" and the Not here line; the player's action says "he". Control sends Tessin with no Not here mark.
- The one-liner arm does not reach Wenna Tallow or The Cinder and Crown on the innkeeper turn: today's sublocation, reachable and known-here lists do not name them. Control carries them through relationship lines in its reachable block. Control also writes a male innkeeper (2 of 4 errors).

**Notes**

- `oneLiners` lives on `ChipSelection` (Q39 option A); `contextSelection.ts` and its hash are unchanged.
- The worktree's `spec.md` has no Q39 and Q36 still names the no-embed arm. Those rulings sit in the spec session's checkout.
- In the one-liner arm, the one-liners render after the name-only list ("Bracken, Pip"), not beside the full entries.

**Not verified**

- None.

**For you**

- For you: read the starred cases and say whether either selected arm meets the bar (Q7). Run `npm run probe-viewer`, open `narration-ab/2026-12-11T13-40-55-695Z`, and choose "★ Starred only".
