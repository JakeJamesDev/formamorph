# 04: Computed Style Measurement

Status: ready-for-human
Blocked by: 02, 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: The ticket has a `For you:` line. Its result is a recommendation the gates cannot check, so a wrong number passes unseen.

## What to build

A measurement of what computed style costs in the view tests after tickets 02 and 03. It builds nothing.

Role queries read the computed style of many elements, and the test setup wraps that read so each property takes a new snapshot. Before ticket 02, a stub in place of computed style cut 14% of test time in one file. Most of that query time was inside the turn-end wait, which ticket 02 removes.

The measurement answers three things.

1. How much query time is left, in `GameViewer` and in `WorldEditor` test files.
2. What share of it the setup's wrapper adds.
3. What each cheaper option would save: the setup without its wrapper, a cache per render, and a narrower read for the role queries. Say for each what it would break or stop testing.

A profile needs one file alone. A saving is stated from the loaded method in the spec's Testing Decisions. The measurement code is temporary and stays out of the commit.

The result is a new section in the existing view test cost note, with a recommendation: build one option, or build none.

## Acceptance criteria

- [x] The note has a section with the three answers, each with its numbers and how they were measured. "Computed style after the reveal and stack changes", parts 1 to 3.
- [ ] Each saving has two pairs from the loaded method, with wall time, test time and exit code per arm. Four of six option-group savings have two kept pairs; all 33 pairs are listed with wall time, test time, exit code and peer CPU.
- [x] Each option names what it would break or stop testing. From the runs: (a) 3 red tests, (b) none in 11 arms, (c) 8 red tests; each list was the same in every arm of its option.
- [x] The section ends with one recommendation and the saving it expects per median green test gate. Build (b), about 10 s.
- [x] The landing commit holds the note and this ticket file only. `git diff --name-only` on the branch.

For you: read the new section's recommendation in `docs-internal/notes/view-test-cost/notes.md` and decide whether a build ticket starts.

## Landed

### Result

- **Query time left:** computed style is about 20% of profiled CPU time in `GameViewer.rerollOptions` (17.5 of 86.5 s) and `WorldEditor.scriptsTab` (6.9 of 32.4 s).
- **The wrapper's share:** 43% and 38% of that computed style time.
- **Savings (kept pairs, `GameViewer` / `WorldEditor`):** (a) no wrapper 10.1% (one pair) / 5.0%, (b) cache per render 8.9% / 6.7%, (c) no hidden check 15.3% / 4.6% (one pair).
- Only (c) on `GameViewer` is clear of noise. By Q17 the rest is no saving measured.
- **Recommendation:** build (b). It broke no test. Its estimate is about 10 s per median green test gate, from the means of pairs that are within noise. A build ticket measures it again.
- Q17 and Q18 are the spec session's rulings. Q17 is in the main checkout's uncommitted spec edit; Q18 came by message.

### Not verified

- **Two pairs for (a) on `GameViewer` and (c) on `WorldEditor`.** Each has one kept pair. Two reruns of each overlapped peer test, typecheck or lint runs, so the discard rule took them. Neither option is the recommendation.
- The per-query `display`/`visibility` read, the variant of (c) that keeps the hidden check, was not measured. Q18 asks for it only when (c) is recommended.

### For you

- For you: read the new section's recommendation in `docs-internal/notes/view-test-cost/notes.md` and decide whether a build ticket starts.
