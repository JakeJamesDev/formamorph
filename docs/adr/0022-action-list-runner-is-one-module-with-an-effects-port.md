# ADR-0022 — The Action List Runner is one module with an effects port

**Date:** 2026-12-16
**Extends:** ADR-0019. It also records the Action List's re-land after a stat re-roll, which ADR-0021 does not name.

**Amended 2026-12-16:** The Runner will write the Playthrough Store directly, and its port will hold only effects outside the playthrough. The list moves into the store with the rest of the playthrough state (see "The Runner holds the list" below), and the handler table and restore move out of the view. See [ADR-0023](0023-playthrough-store-with-draft-landings.md).

**Amended 2026-12-22:** A queued Skill has no handler. It joins the list through the Runner's `queue` and leaves through `cancel`, and nothing lands until the send lands it.

## Context

A panel action between turns runs one sequence: refuse while busy, undo the newest entry when the action reverses it, take a snapshot, land the action, add the **Listed Action**. The pure list operations live in their own module. The sequence does not.

- Eight sites build the sequence. The game view copies it in five handlers: clock, trait, Option, persona and travel. The stat edit, the inventory panel and the item edit form build it a sixth, seventh and eighth time. The item edit form also keeps the item redo list.
- The copies drift.
  - Only the clock's handler checks for a past page. The other controls block there themselves, except persona, which blocks nowhere.
  - Persona's row sets the new persona before the view hears of it.
  - Kinds disagree on when nothing lists. An inventory op runs its scripts and lists nothing when no instance changed, so a use of an item with no Uses cannot be undone.
- A stat re-roll lands the live list again. That re-land is a second, hand-kept copy of each kind's landing, and it differs from the first land for stat, Option, travel, inventory and persona.
- The busy count, the library-persona wait and the list reads live in render closures. Only tests that mount the whole game view reach any of it.

## Decision

The **Action List Runner** is one module outside React. It owns the panel side of the **Action List** and the re-land after a stat re-roll.

- **Every listed panel action enters through it,** at all eight sites. A panel write that never lists (an inventory gain, several ops at once) goes through the same guard and busy count and adds no entry.
- **One guard, no exceptions.** It refuses every kind while the AI runs, while a past page is open, or while it is busy. The Runner sets the persona after the snapshot, so persona is refused like any kind.
- **One handler per kind.** The view passes a table. Each handler lands its kind and answers "unlanded" or the facts as landed with the runs it started. A library persona's first land answers a wait in place of runs; the Runner settles it once the persona loads. A re-land passes the handler a re-land argument, so each kind keeps its own re-land rules. "Unlanded" means the action was skipped, decided before any run; a use that fires scripts lands and lists. A kind may add an undo extra and an act-only extra that runs on a first land, never on a reverse or a re-land. The first land and the re-land call the same handler.
- **The entry joins at once.** The Runner stays busy until the entry's runs finish. It waits for a library persona's entity on a first land only; a re-land calls the persona handler at once.
- **The list stays in GameplayContext.** The Runner reads it through a port getter and writes it through a setter that takes an updater, so two writes in one tick both land. It takes the snapshot in the same tick as the action.
- **One Runner per mounted view.** Disposing it abandons its waits and ignores runs that finish later.
- **The send side stays in the view.** Closing the list at send, recording the sent list, giving it back on a failed turn and reopening it on regenerate keep the pure helpers they use today.
- **The Turn Replay calls the Runner's re-land.** The re-land runs after the re-roll's landing stands, outside the Turn Replay's put-back. A Stop during the re-land stops it and leaves the list unset; nothing puts back the entries already re-landed. That stays as today.
- **One effects port.** The view passes trusted callbacks; the Runner decides when each runs.

## Consequences

- A test drives every kind's protocol with a recording port, with no mount.
- One handler per kind removes the drift between the first land and the re-land.
- Persona refuses on a past page, as every other kind already does. A use of an item with no Uses joins the list and can be undone.
- The port is wide, like the landings' ports. It is trusted code with one production adapter.
- Restore is a module over the Playthrough Store (amended 2026-12-16). Unmounted tests prove what restore brings back for each kind, with one mounted smoke test.

## Alternatives rejected

**Own the whole lifecycle, the send side included.** The most locality, but it pulls the turn's failure path (the unsent list, the box text, the attachments) into the module.

**Panel side only.** The smallest change, but the re-land keeps its own copy of each kind's landing.

**The Runner holds the list.** It front-runs a move of all playthrough state out of React for one field.

**Two handlers per kind, first land and re-land.** It keeps today's differences, and with them the drift.

**An in-view helper with a shared handler table.** The list rules are already pure and tested, so the remaining sequence is short. A helper inside the view would share the handlers with the re-land at less cost. It leaves the guard, the busy count, the persona wait and the lifetime in render closures, reachable only by a mount, which is where the persona and unmount faults this decision fixes were found.

**Wait for any library persona's entity on both lands.** It needs a way to load a persona that is not the live one.
