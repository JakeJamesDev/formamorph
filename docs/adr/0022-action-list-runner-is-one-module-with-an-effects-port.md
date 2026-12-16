# ADR-0022 — The Action List Runner is one module with an effects port

**Date:** 2026-12-16
**Extends:** ADR-0019, ADR-0021

## Context

A panel action between turns runs one sequence: refuse while busy, undo the newest entry when the action reverses it, take a snapshot, land the action, add the **Listed Action**. The pure list operations live in their own module. The sequence does not.

- The game view copies the sequence in five handlers: clock, trait, Option, persona and travel. The stat edit and the inventory panel each build it a sixth and seventh time.
- The copies drift. Only the clock refuses on a past page. A trait lists nothing when the switch changes nothing; the others list at once.
- A stat re-roll lands the live list again (ADR-0021). That re-land is a second, hand-kept copy of each kind's landing.
- The busy count, the persona wait and the list reads live in render closures. Only tests that mount the whole game view reach any of it.

## Decision

The **Action List Runner** is one module outside React. It owns the panel side of the **Action List** and the re-land after a stat re-roll.

- **Every listed panel action enters through it.** The clock, trait, Option, persona and travel handlers, the stat edit and the inventory panel all call it.
- **One guard.** It refuses every kind while the AI runs, while a past page is open, or while it is busy. PersonaRow keeps its own block too, because the row sets the new persona before the Runner hears of it.
- **One handler per kind.** The view passes a table. Each handler lands its kind and answers "unlanded" or the facts as landed with the runs it started. An optional second call does a kind's extra work on undo. The first land and the re-land call the same handler. An unlanded action lists nothing.
- **The entry joins at once.** The Runner stays busy until the entry's runs finish. The persona's run includes the wait for a library entity.
- **The list stays in GameplayContext.** The Runner reads it through a port getter and writes it through a setter. It owns the busy count.
- **The send side stays in the view.** Closing the list at send, recording the sent list, giving it back on a failed turn and reopening it on regenerate keep the pure helpers they use today.
- **One effects port.** The view passes trusted callbacks; the Runner decides when each runs.

## Consequences

- A test drives every kind's protocol with a recording port, with no mount.
- One handler per kind removes the drift between the first land and the re-land.
- Trait, Option and travel now refuse on a past page, as the clock does.
- The port is wide, like the landings' ports. It is trusted code with one production adapter.
- A fault inside one view handler is still found only by a mounted test. One mounted test stays for each kind.

## Alternatives rejected

**Own the whole lifecycle, the send side included.** The most locality, but it pulls the turn's failure path (the unsent list, the box text, the attachments) into the module.

**Panel side only.** The smallest change, but the re-land keeps its own copy of each kind's landing.

**The Runner holds the list.** It front-runs a move of all playthrough state out of React for one field.

**Two handlers per kind, first land and re-land.** It keeps today's small differences, and with them the drift.
