# 04: Computed Style Measurement

Status: ready-for-agent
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

- [ ] The note has a section with the three answers, each with its numbers and how they were measured.
- [ ] Each saving has two pairs from the loaded method, with wall time, test time and exit code per arm.
- [ ] Each option names what it would break or stop testing.
- [ ] The section ends with one recommendation and the saving it expects per median green test gate.
- [ ] The landing commit holds the note and this ticket file only.

For you: read the new section's recommendation in `docs-internal/notes/view-test-cost/notes.md` and decide whether a build ticket starts.
