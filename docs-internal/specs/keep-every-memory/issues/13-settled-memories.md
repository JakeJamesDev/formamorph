# 13: Settled Memories

Status: wontfix
Status note: superseded by [Remove the Milestone Selector](../../remove-milestone-selector/spec.md) (2026-12-18).
Blocked by: 11
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Rollback and re-roll paths are the hard part.

## What to build

**Go check first.** Read the `## Verdict` of 05, 06, 07 and 08. Unless each says pass, change nothing, set this ticket back to `ready-for-agent`, and report to the spec session. If 07 did not win, set this ticket's status to `wontfix` and report; nothing is built.

A later summary can retire the memory it settled (Q2, Q7, Q11).

- The summary request uses the wording that won in ticket 07. The stored summary never holds the line.
- The mark belongs to the turn that made it and names the settled memory by turn id. Rollback, re-roll, regenerate, or a deletion or rewrite of the settling summary removes it. A pin makes it ineffective. Check the Turn Landing rulings first, because it owns landing and re-roll.
- The function that answers which memories are out also reads marks. The Memory list shows a settled memory under **Let Go**, and the player can pin it back. Scene Recall never brings back a settled scene.
- Scripts read a settled memory as not kept.
- ⚠️ Save export shape: one added mark. Say so in the landing message.
- Docs and help topics describe settled memories.

## Acceptance criteria

- [ ] Each removal path (rollback, re-roll, regenerate, delete, rewrite) clears the mark, with a test that fails when the clearing is removed
- [ ] A pinned memory ignores its mark, and pinning a settled one brings it back
- [ ] A save with marks round-trips, and an older save loads without them
- [ ] No stored summary holds the line
- [ ] The Memory list, Scene Recall and scripts agree on a settled memory
- [ ] Docs and the changelog fragment are updated

For you: whether settled memories are the right ones in a real session (Memory tab, Let Go filter)
