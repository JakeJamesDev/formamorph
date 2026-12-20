# 07: Protected Trimming

Status: ready-for-human
Blocked by: 05
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: changes trimming inside the history band builder with its own test suite as prior art; no prompt, save or world shape change.

## What to build

One rule for which memories ride when they do not all fit, read by every consumer (spec: The build — One decision for what leaves, Trimming; Q13, Q28).

**Gate settled.** 05 read unresolved, and the user approved the build after reading example pairs; 06 is skipped (spec Q33).

- One function answers which memories are out: forgotten by the player. The narration band, the planner band, Scene Recall, Formaquestion's story so far and the memory ledger read it. Today's selector still runs; its drops still apply until 08.
- The history band builder takes the protected ids and trims: unpinned oldest first, then the oldest pins, then the opening, the newest two last. Notes never leave.
- Oldest first applies only without relevance scores. With Semantic Memory on, its ranking, Memory Cap and recent protection work as today, and pinned ids join the protected ones.

## Acceptance criteria

- [x] Band builder cases: everything fits; unpinned oldest leaves first; newest two protected; oldest pin leaves only after every unpinned memory; opening leaves before the newest two; notes never leave; forgotten memories never ride; with relevance scores, pinned ids never rank out before unprotected ones (`turnBanding.protectedTrimming.test.ts`, 9 tests; removing the pin argument failed 4)
- [x] One test feeds the same state to narration, planner and Formaquestion and gets the same eligible memories (`memoryEligibility.agreement.test.ts`; removing Formaquestion's pins failed its trim test)
- [x] The band really overflows in every trim case (each case uses a window that holds fewer memories than the 7 offered, except the "everything fits" case)

## Landed

**Not verified**
- None. The ledger now reads `memoryEligibility`; its rows are unchanged, checked by the existing memory view suites passing in the gates.

**For you**
- Nothing for a player to judge: no screen changed.

Review: my own read, not the two agents (non-test diff under 100 lines, effort medium).
