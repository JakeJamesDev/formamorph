# 06: Human Check on a Real GPU

Status: ready-for-agent
Blocked by: 01, 02, 04, 05
Recommended model: N/A — a human check on real hardware
Reasoning effort: N/A
Model rationale: Only a player on real hardware can judge it.

**What to build:** The user plays both world shapes on a real GPU after Stage 1 and the gate memo, and judges the freeze and the turn length (Q9).

- [ ] Fantasy Futanari: three turns played with the avatar showing.
- [ ] The large community world: three turns played.

For you: on Fantasy Futanari, the page keeps drawing on send and when choices show, and the avatar never snaps.
For you: on both worlds, a turn's added length feels acceptable (Q9).
For you: ticket 01 added no spring-bone sub-step and took no per-frame sample. If hair or skirt still flings after a long stall, the 0.1 s step needs sub-stepping (a follow-up to ticket 01).
For you: on the large community world, send the first action right after the game opens. Ticket 05 saw a 7.2 s first Before the AI chain on the second fixture when a send beat the Asyncify engine preload; check whether the page keeps drawing during that wait.
For you: ticket 11 moved Scripts into a Worker. On the large community world, narration streams without a stall from its During AI Output Script.
For you: from ticket 11, play once in the desktop app, since Electron is not verified with the Worker.
