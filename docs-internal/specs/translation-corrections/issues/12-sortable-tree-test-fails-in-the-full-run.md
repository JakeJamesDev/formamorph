# 12: Sortable Tree Test Fails In The Full Run

Status: ready-for-human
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

- [x] The failure is reproduced, and the ticket records the command that reproduces it. Fails 5 of 5 on main's code (26 s for 5 runs), same assertion; command in Landed.
- [x] The cause is named, with the evidence. See Landed: probe logs of the document's click listeners.
- [x] With the fix, the reproduction passes 20 times in a row. 20 of 20, 119 s for 20 runs.
- [x] With the fix removed, the reproduction fails again. The `afterEach` taken out: 3 of 3 fail at the Longbow assertion (line 353 after the new import line), 17 s.
- [x] No assertion of the test is weakened or removed. `git diff` adds one import and two `afterEach` lines; no `expect` changes.

## Landed

**Cause:** test state that one test leaves for the next, not a fault in the tree. dnd-kit 6.3.1's `PointerSensor` adds a capture-phase click stopper on the document when a drag starts, and removes it 50 ms after the drop (`detach`, `@dnd-kit/core/dist/core.esm.js:1479`). jsdom keeps one document per test file. When "fills a selected nested row" clicks less than 50 ms after the drop of "indents the dragged row", the stopper swallows the click, and the row stays unselected.

**Why only under load:** the stopper is one shared function, and jsdom dedupes a listener added twice. When the second drag test starts its drag within 50 ms of the first test's drop, the first test's timer removes the shared stopper early, and the later click goes through. Under load the second drag starts more than 50 ms later, its stopper stays live through the next click, and the test fails.

**Evidence:** a probe copy of the file logged each `click` listener added to and removed from the document. In passing runs: first stopper added, second added (deduped), first timer removes it, release, click at 17–25 ms, row selected. In the failing run: first stopper removed before the second drag starts, click at 24 ms with `cancelBubble true`, row not selected.

**Reproduce** (skips the first drag test, so the second stopper is live):

```
npx vitest run src/managers/SortableTree.test.tsx --project dom -t "^(?!.*leaves the rows alone)"
```

**Fix:** `src/test/dropClickGuard.ts` exports `letDropClickGuardEnd`, which waits 50 ms. Its timer starts after dnd-kit's, so it always fires after the stopper is gone. Each drag group uses it in an `afterEach`: "a drag move in the tree" (2 tests, both drag) and "a long tree" (6 tests, 1 drags). Added time: about 50 ms for each of the 8 tests, 400 ms in all.

**Where the helper bites:**

- "a drag move in the tree": a real exposure. The "group guides" click tests follow it. Removing the `afterEach` brings the failure back.
- "a long tree": a real exposure that did not reproduce. "keeps focus on a chevron" presses Enter on the chevron, which user-event turns into a click, and the chevron toggles on click. With the `afterEach` removed, 6 runs passed, because the 400-row tree renders for more than 50 ms after the drop.
- `PlaceholderPaletteBar.test.tsx` and `LocationManager.lockGate.test.tsx`: not changed. Their press and release on a palette chip start no dnd-kit drag (the palette uses no sensor), so no stopper exists there.

**Player impact:** none. A click within 50 ms of a drop is ignored on purpose by dnd-kit.

**Not verified:** a full-suite run under load; the reproduction above stands in for it.

**For you:** nothing to check by hand.
