# ADR-0020 — The Script Landing is one module with an effects port

**Date:** 2026-12-05
**Extends:** ADR-0019

**Amended 2026-12-16:** Each run will land through a short draft of the Playthrough Store, and the port will hold only effects outside the playthrough. This takes up the pure landing rejected below. See [ADR-0023](0023-playthrough-store-with-draft-landings.md).

**Amended 2026-12-30:** "Share one order" will mean one settle. In every mode, a run's stats and traits will land once, then one settle will land its items, Effects and Body. Item and Effect calls will take effect in the order the Script made them. The live turn settles up to three times, and a later settle can undo what an earlier one moved. The chain will keep one list of item and Effect calls, so runs that merge keep their order.

## Context

[ADR-0019](0019-turn-landing-is-one-module-with-an-effects-port.md) moved the turn's landing order out of the view. The script half stayed behind. The view still builds the state a Script Chain reads, and it still orders the writes a run leaves.

Three costs follow.

- The Test Bench and the bundled-world tests cannot reach the view, so each builds a thinner state and skips the inventory settle. They run a different chain than play.
- Replay sets up the same run by hand, the kind of second copy ADR-0019 removed for the turn.
- A landing fires nested runs that land again. Each level passes through the view, so only a mounted test can follow one.

## Decision

The **Script Landing** is one module outside React. It builds the state for one Timing's Script Chain, runs it, and lands the writes.

- **One playthrough read for each run.** The caller passes the live playthrough, a pre-turn state, or what the run before left. The module makes every read through it. Each field keeps its read point, a ref or the sending render, and the module names each read that has no pre-turn form.
- **One effects port.** The view passes trusted callbacks for the commits and for the two waits that need a render. The module decides when each runs.
- **Named modes.** The live turn, the replay and the runs between turns share one order. The module names each step a mode skips.
- **The module owns the nesting.** Switch scripts, item events and Effect ticks run and land inside it, under one depth cap.
- **The Turn Landing calls it directly.** The Turn Landing's port loses its script-run keys and keeps the per-turn settle and the Inventory pass.
- **The Test Bench shares the assembly.** It passes a turn-one read and takes the module's assembly and inventory step. It keeps its own walk of one script at a time and lands nothing.

## Consequences

- A test lands a run with a recording port and the real sandbox, with no mount.
- The Test Bench reports what play does. Findings can change for a world whose scripts write inventory.
- The playthrough read is wide: about forty fields. It replaces the same number of closure reads.
- A new script global needs no edit in the view.
- A fault inside one view effect is still found only by a mounted test. One mounted test stays for each mode.

## Alternatives rejected

**Pure landing: return the landed state, apply it once.** Still the best test surface. Writes must land on the latest state, because regen can apply while a run waits, and the settle reads state the same landing just wrote. It stays open as a later step.

**Landing only; the view keeps assembly.** Smaller, but the Test Bench would keep its own assembly and replay its hand-kept set-up.

**The view keeps the nested runs.** The module would call the view, which would call the module again. No unmounted test could follow one nested run.
