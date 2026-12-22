# ADR-0021 — The Turn Replay is one module with an effects port

**Date:** 2026-12-16
**Extends:** ADR-0019, ADR-0020

**Amended 2026-12-16:** The stat re-roll will hold one draft of the Playthrough Store, and a Stop will drop it in place of the put-back. The port will hold only effects outside the playthrough. This takes up the pure replay rejected below. See [ADR-0023](0023-playthrough-store-with-draft-landings.md).

**Amended 2026-12-22:** The page-one Opening redraw left the view for the New Game Actions family, so **Edges stay in the view** no longer covers it. The turn actions still own the restore before it and the resend after it. See [ADR-0026](0026-new-game-actions-build-the-whole-start-then-replace-once.md).

## Context

ADR-0019 and ADR-0020 moved the turn's landing order and each script run out of the view. The order a re-roll re-makes those runs stayed behind: the start scripts on a fresh game's first page, the before box, then each On Call write. The choices rerun also re-makes the During AI Output writes. In a stat re-roll the Turn Landing lands them (ADR-0019).

That order is a hand-kept second copy of the live turn's order, and it can drift. The stat re-roll also saves the live state at its start and puts it back on Stop, in an order that matters. Only tests that mount the whole game view reach either one.

## Decision

The **Turn Replay** is one module outside React, beside the Turn Landing and the Script Landing.

- **It owns the run order.** Each run goes through the Script Landing, the start scripts and the before box included. The Script Landing does not take the order.
- **Two entry points.** The stat re-roll, which replays and then calls the Turn Landing in its stat re-roll mode, and the scripted choices rerun, a quiet replay that writes nothing to the game. The land and quiet modes are internal. Only the quiet mode runs the During AI Output writes.
- **It owns the stat re-roll's capture and put-back.** It reads the live playthrough at start and, on Stop or failure, puts it back through the port. Its handle also gives the stop signal and the player's changes to runs that start during the re-roll, and it takes the memory rows that change meanwhile.
- **It owns the stat re-roll's changes to the Turn Landing's port.** The view supplies the base port and plain callbacks.
- **One effects port.** The view passes trusted callbacks; the module decides when each runs.
- **One read shape.** It takes the Script Landing's playthrough read and adds only what a re-roll needs. The port gives a fresh read for each run.
- **Edges stay in the view.** The choices re-roll's short flow (ADR-0019), the turn re-roll and the page-one Opening redraw.
- **The stat re-roll runs inside a Running Turn.** It fills one through the port, not loose refs. The scripted choices rerun starts none.

## Consequences

- A test reads the land replay's run order with a recording port and the real sandbox, with no mount.
- The quiet replay writes nothing through the port. A test reads its order from what the scripts read and return.
- A Stop at any stage can be tested for a complete put-back without a mount.
- The port is wide, like the landings' ports. It is trusted code with one production adapter.
- A fault inside one view effect is still found only by a mounted test.
- The live turn's order stays in the view. Only a mounted test compares the replay with it.

## Alternatives rejected

**Widen the Script Landing's replay mode to own the order.** One fewer module, but it grows an already large module and mixes one run with the order of many.

**Pure replay: return the replayed state.** The best test surface. It waits on the same change ADR-0019 names: state must stop landing through setters first.

**The view keeps capture and put-back.** A smaller port, but the put-back order stays out of reach of unmounted tests.

**Move all three re-rolls.** The turn re-roll is a rewind plus a normal send, and the choices re-roll is presentation timing. Moving them widens the port for little logic.
