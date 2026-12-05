# 12: Sortable Tree Test Fails In The Full Run

Status: ready-for-agent
Source: close gates 2026-12-05: `src/managers/SortableTree.test.tsx` failed in the full test run on main
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: A failure with no reproduction outside the full run. The rule for a bug with no reproduction sets the effort to high.

## What to build

One test of the editor tree fails in the full test run and passes alone. Find the cause and fix it, so that the full run is green for the right reason.

**The failure** (full run on main at `5b1b60dc0`, 2026-12-05, 559 s, 2,351 files):

- File: `src/managers/SortableTree.test.tsx`, group "group guides", test "fills a selected nested row from its own indent, clear of the guides".
- Line 352: `expect(row).toHaveAttribute('data-editor-row-selected')` received `null`. The test clicks the row named Longbow first, so the click did not select the row, or the read came before the selection drew.
- The test took 26 ms in that run.
- Alone, the file passes: 27 tests in 5 s.
- The same run printed about 80 "idle" warnings of 2 to 4 times the usual time, and 11 "Timeout terminating forks worker" lines. So the machine was under load.

**What is known:**

- No commit of the Translation Corrections effort touches the file or `SortableTree.tsx`. Their last commits are "Add Scripts Tab Views", "Move Trait Rows onto Modifiers" and "Draw Group Guides in Editor Trees".
- This ticket sits in this effort only because its close run found the failure.

**What to do:**

- Reproduce first. Try the file under load (the full run, or the file many times beside a CPU-heavy job), and the file after the files that ran before it on the same worker. Do not start a CPU stress run without asking the user.
- Decide what the cause is: a test that reads before the selection settles, state that another test file leaves behind, or a real fault in the tree's selection under a slow frame.
- Fix the cause. A longer timeout or a retry is not a fix. Never make the test pass by removing what triggered the failure.
- If the cause is a real fault in the tree, say what a person would see in the World Editor.

## Acceptance criteria

- [ ] The failure is reproduced, and the ticket records the command that reproduces it.
- [ ] The cause is named, with the evidence.
- [ ] With the fix, the reproduction passes 20 times in a row.
- [ ] With the fix removed, the reproduction fails again.
- [ ] No assertion of the test is weakened or removed.
