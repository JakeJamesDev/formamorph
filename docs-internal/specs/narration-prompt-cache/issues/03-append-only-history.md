# 03: Append-Only History With Step Trim

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Model rationale: the banded history builder has many layers (floor, rehydration, recap, milestone and relevance drops), and the context meter must keep matching it.

## What to build

Between trims, the history part of the narration request grows only at its end, so the provider can reuse it from its cache:

- The now-line leaves the recap reply and renders in the tail, before the action. The Now template keeps its own authored surface.
- A turn that is rehydrated or recalled in full for this action rides in the tail, not inside the history.
- A digest in the recap exchange carries only the absolute reading of its time. The relative reading is gone from the band.
- A new digest joins the end of the recap reply. Milestone selection and relevance drops run only at a step trim.
- When the request would exceed the window, the trim cuts history to about 70% of the room history has, and keeps the verbatim floor. The same rule applies with Memory Digests on and off.
- The context meter re-trims with the same rule, so its counts match the turn.

Tail order, shared with 02: a recalled scene first, then the now-line, then the rendered User Message (its scene chips, then the action).

## Acceptance criteria

- [ ] For consecutive turns without a step trim, the recap exchange of turn N is a byte prefix of turn N+1's.
- [ ] A step trim cuts history to the target, keeps the verbatim floor, and leaves room for several turns before the next trim.
- [ ] With Memory Digests off, the plain history also trims in steps and stays a prefix between trims.
- [ ] The now-line and a recalled scene appear after history and before the action, and not in the recap reply.
- [ ] Digest stamps in the band hold no relative reading.
- [ ] The context meter's counts equal what the turn sends, before and after a step trim.
- [ ] Over a multi-turn fixture run with Memory Digests on that crosses one step trim, each turn's request starts with the previous turn's up to its tail, except on the trim turn, and the prefix holds again after it (prefix helper from 01).
- [ ] A probe with the time-order and scene-consistency cases from the earlier digest and now-line probes shows the new history matching the old one. Results are in the ticket.
- [ ] The memory docs describe the step trim and the stamps as they now work.

For you: play a long save past one trim, and judge whether the narrator still knows when remembered moments happened.
