# 01: Save the Setup With the Game

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: save shape and migration. A save gains a field that holds a stored state, and that state must pass the migration and the world fit in the right order (spec, The save).

**What to build:** a save holds the **opening record**, so a loaded page one regenerates like a live one. Its traits, stats and items settle again. Its At Game Start scripts run again. The persona that page one was sent with comes back (Q6, Q9, Q12, D5; spec, The save and The regenerate). The list of Openings, the text, the log lines and the places stay as they are today until tickets 03 and 04.

- [ ] The opening record is one per-save slice of the Playthrough Store with the parts `setup` and `before`, as the spec's table lists them. It replaces the three run handles: the new game's picks and ids, the state before the opening turn, and the new-playthrough flag.
- [ ] A new game's start writes `setup`, with the count of log lines it wrote. Ticket 03 is the first reader of that count.
- [ ] Every send from an empty history writes `before`, before the At Game Start scripts run. A later send, a rollback, an undo and a regenerate do not change `setup`.
- [ ] `before` leaves out the slices that a turn restore never brings back. A save with a large character image and an Avatar holds no second copy of either in the record.
- [ ] A load runs `before` through the save migration, then fills the left-out slices from the current state, then fits it to the world. A record from before an item, a trait or a Start left the world loads and regenerates without an error.
- [ ] A regenerate of page one restores `before` with its persona, live and loaded, and settles the start under that persona. It holds for a switch after page one, and for a switch on page three before a rollback.
- [ ] A library persona that is not loaded is read from the library first, and the regenerate waits for it. When the library no longer has it, the current persona stays. An unmount or a load during the wait ends the regenerate with no write.
- [ ] At Game Start scripts run on an opening turn whenever the save has a `setup`. A script that adds 10 to a stat applies once after a regenerate, live and loaded, once after a stat re-roll of page one, and once in a save made before the first send. The start script suite's loaded-save case still gives 60.
- [ ] A save without `setup` keeps its traits, items, places and log on a regenerate, and runs no At Game Start script. It never gains a `setup`. A `before` that it gains on a later send changes neither rule.
- [ ] The rule that a load keeps the session's own copy of the pre-game state is gone. A load from inside another game still never brings back that game's state.
- [ ] The save keeps writing the opening placement. The save type decision list has its entry, marked additive, and the types snapshot changes only by the new field.
- [ ] The turn-actions fixture can run the real New Game Actions redraw over its own stores, in place of its stub. The cases for the send, the persona and the scripts use it, in a suite of their own.
- [ ] The Landed section and the landing message say that the exported save `.json` gains one optional field.
- [ ] Docs in this ticket: the glossary's *At Game Start* and a new entry for the opening record; ADR-0026, with a dated note at its paragraph on loaded saves; the Scripts Guide's At Game Start section; the Entities page's section on regenerating page one, for the persona; Saves and Backup if it lists what a save keeps. One changelog fragment.

Ticket 02 can run at the same time. Both change the stored new-game recordings. The one that lands second records again after its rebase, and checks that each difference belongs to its own rulings.

For you: in a world with an At Game Start script, save on page one, load it and regenerate. What the script gives you is there once.
