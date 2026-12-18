# 07: Protected Trimming

Status: ready-for-agent
Blocked by: 06
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: changes trimming inside the history band builder with its own test suite as prior art; no prompt, save or world shape change.

## What to build

One rule for which memories ride when they do not all fit, read by every consumer (spec: The build — One decision for what leaves, Trimming; Q13, Q28).

**Go check first.** Read 05's and 06's `## Verdict`. Unless each says pass, change nothing, set this ticket back to `ready-for-agent`, and report to the spec session.

- One function answers which memories are out: forgotten by the player. The narration band, the planner band, Scene Recall, Formaquestion's story so far and the memory ledger read it. Today's selector still runs; its drops still apply until 08.
- The history band builder takes the protected ids and trims: unpinned oldest first, then the oldest pins, then the opening, the newest two last. Notes never leave.
- Oldest first applies only without relevance scores. With Semantic Memory on, its ranking, Memory Cap and recent protection work as today, and pinned ids join the protected ones.

## Acceptance criteria

- [ ] Band builder cases: everything fits; unpinned oldest leaves first; newest two protected; oldest pin leaves only after every unpinned memory; opening leaves before the newest two; notes never leave; forgotten memories never ride; with relevance scores, pinned ids never rank out before unprotected ones
- [ ] One test feeds the same state to narration, planner and Formaquestion and gets the same eligible memories
- [ ] The band really overflows in every trim case
