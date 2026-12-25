# 10: Remove The Selector Request

Status: wontfix
Status note: superseded by [Remove the Milestone Selector](../../remove-milestone-selector/spec.md) (2026-12-18).
Blocked by: 09
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Touches many consumers; saves change shape.

## What to build

**Go check first.** Read the `## Verdict` of 05, 06 and 08. Unless each says pass, change nothing, set this ticket back to `ready-for-agent`, and report to the spec session.

No request judges memories. A memory is out only when the player forgot it (Q1, Q5, Q10).

- The Background Pass Queue loses the milestone pass and the selection it stores. Other passes keep their order.
- One function answers which memories are out. Narration, planner, Scene Recall, Formaquestion and the Memory list read it.
- Loading a save drops the stored verdicts and keeps pins, notes, edits and deletions. ⚠️ Save export shape: say so in the landing message.
- New turns get no weights. Stored weights and the player-rewrite weight keep working.
- The Formamorph AI Breakdown still maps the old request type to Memory. The server keeps accepting it.
- Scripts: `kept` stays and means not forgotten. Its description follows.
- Docs, help topics, the changelog line and the glossary's pass list say how memories work now. Replace the Memory page's line about pruning on purpose.
- The milestone prompt stays editable until ticket 12; it is not sent.

## Acceptance criteria

- [ ] The queue starts no memory request after a digest, and the other passes keep their order
- [ ] An old save with verdicts loads, loses the field, and keeps pins, notes, edits and deletions
- [ ] One test gives narration, planner, Scene Recall and Formaquestion the same eligible memories from one state
- [ ] Let-go memories from an old save return, and forgotten ones stay out
- [ ] Script `memories` tests pass with the new meaning of `kept`
- [ ] Docs, help topics and the changelog fragment are updated
