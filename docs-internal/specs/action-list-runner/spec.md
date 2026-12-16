# Spec: Action List Runner

Status: ready-for-agent

## Problem Statement

A panel action between turns (a clock edit, a trait switch, an Option change, a persona change, travel, a stat edit, an inventory op) runs one sequence: refuse while busy, undo the newest entry when the action reverses it, take a snapshot, land the action, add the **Listed Action**. The pure list operations have their own module. The sequence does not.

- The game view copies the sequence in five handlers. The stat edit in the panels and the inventory panel build it a sixth and seventh time.
- The copies drift. Only the clock refuses on a past page. A trait lists nothing when its switch changes nothing; the other kinds list at once. Persona has no guard of its own.
- After a stat re-roll the view lands the live list again (ADR-0021). That re-land keeps a second, hand-kept copy of each kind's landing.
- The busy count, the library-persona wait and the list reads live in render closures.

About 39 tests in five mounted files (`actionList`, `actionListMoves`, `panelActions`, `rerollList`, `stoppedTurnList`) cover this code. Each one mounts the whole game view.

## Solution

An **Action List Runner** module outside React owns the panel side of the **Action List** and the re-land after a stat re-roll. Every listed panel action enters through it. The view passes one effects port with a handler for each kind, like the **Turn Landing**, the **Script Landing** and the **Turn Replay**. Tests drive it with a recording port, with no mount.

Players see one change: trait, Option and travel refuse while a past page is open, as the clock does today.

## Rulings

| # | Ruling |
|---|---|
| Q1 | The Runner owns the panel protocol (guard, reverse, snapshot, land, add, undo, busy count) and the re-land after a stat re-roll, with the page reads that leave the live list out. The send side stays with the live turn: closing the list at send, recording the sent list, giving it back on a failed turn, reopening it on regenerate. |
| Q2 | The list stays in GameplayContext and in the save. The Runner reads it through a port getter, never a render closure, and writes it through a setter. The Runner owns the busy count and reports it to the view. |
| Q3 | All seven sites enter through the Runner: clock, trait, Option, persona and travel in the game view, the stat edit in the panels, and the inventory panel. The inventory panel's reverse/snapshot/add trio and the panels' stat-edit lister become calls into the Runner. |
| Q4 | One guard for every kind: the AI runs, a past page is open, or the Runner is busy. PersonaRow keeps its own block too, since it sets the new persona before the Runner hears of it. |
| Q5 | One handler per kind, used by the first land and the re-land. A handler answers "unlanded" or the facts as landed plus the runs it started. An optional undo call does a kind's extra work (the stat page revert, the item redo list). An unlanded action lists nothing. |
| Q6 | An entry joins the list at once. The Runner stays busy until the runs its handler started finish. The handler decides "unlanded" before any run starts. |
| Q7 | Protocol tests move to the Runner with a recording port. One mounted test stays for each kind, to check the view's handler. |
| Q8 | ADR-0022 records Q1–Q6 and Q9. The module is named **Action List Runner** in GLOSSARY.md. The pure list module stays as the Runner's internal seam. |
| Q9 | The persona handler's run includes the wait for a library persona's entity, then the settle. The view's separate wait state and its effect go away; the busy count covers the wait. |

## User Stories

1. As a player, I want every panel action between turns to join the Action List the same way, so that the tray behaves alike for each kind.
2. As a player, I want an action that exactly reverses the newest entry to undo it, for every kind that has a reverse, so that a round trip leaves no entry.
3. As a player, I want undo to put the game back to the state before the newest entry, so that undo is exact.
4. As a player, I want undo to keep what I wrote by hand since the entry, so that my own text survives.
5. As a player, I want a stat edit undo to revert the stat on the page, so that the bar shows the old value.
6. As a player, I want an item edit undo to go on the item redo list, so that I can redo it.
7. As a player, I want a trait switch that changes nothing to list nothing, so that the tray holds only real actions.
8. As a player, I want any action that lands nothing to list nothing, so that every kind follows that rule.
9. As a player, I want panel actions refused while the AI writes, so that a turn never races my edits.
10. As a player, I want panel actions refused while I view a past page, so that I never change the live game from history.
11. As a player, I want a new panel action and undo refused until the scripts of the last one finish, so that actions never overlap.
12. As a player, I want a change to a library persona to wait for that persona to load before it settles, as it does today.
13. As a player, I want the entry to show in the tray at once when I act, so that the tray never lags behind my click.
14. As a player, I want back-to-back stat edits, clock edits, Option changes and item edits to merge as they do today, so that the tray stays short.
15. As a player, I want repeats of one inventory op to collapse into one entry with a count, as they do today.
16. As a player, I want a stat re-roll to land my live list again on the re-rolled turn, so that my between-turn actions survive.
17. As a player, I want an entry that cannot land after a stat re-roll to drop with a log line, as it does today.
18. As a player, I want a Stop during the re-land to leave the list as the re-roll left it, as it does today.
19. As a player, I want sending, regenerating and a failed turn to treat the list as they do today.
20. As a developer, I want one place that holds the panel action protocol, so that a fix to it lands for every kind.
21. As a developer, I want one handler per kind for the first land and the re-land, so that the two cannot drift.
22. As a developer, I want to test the protocol for every kind without a mount, so that a change to it fails a fast test.
23. As a developer, I want a new listed kind to need one handler and no new protocol code, so that adding a kind is cheap.
24. As a developer, I want the game view to lose the protocol closures, the busy state and the persona wait, so that the view gets smaller.
25. As a reviewer, I want one mounted test per kind to stay green, so that each view handler is proved to land.

## Implementation Decisions

- **New module: Action List Runner.** Its interface:
  - **act** on a kind's facts: guard, reverse check, snapshot, land through the kind's handler, add. It answers whether the action listed, reversed or was refused.
  - **undo** the newest entry: restore its snapshot, then call the kind's undo extra.
  - **re-land** the live list after a stat re-roll: lay the world from before the list, then land each entry again through its handler, with the stop signal. It drops entries that answer "unlanded", with the log line.
  - **busy**: whether runs from an earlier action still go on. The view subscribes to show disabled controls.
  - **page reads** that leave the live list out: the state a stat re-roll's page keeps (no list world) and the state a choices re-roll's page keeps (no live clock entries). The Turn Replay and the choices re-roll read these.
- **Internal, not on the interface:** the reverse and merge rules, the repeat collapse, the snapshot order, the busy count, the per-entry persona during a re-land, the drop log.
- **Effects port.** Trusted callbacks:
  - the list getter and setter;
  - the guard reads: the AI runs, a past page is open;
  - take and restore an Action Snapshot (restore keeps hand-written text and the hides rules, and invalidates item runs in flight, as today);
  - the handler table, one handler per Listed Action kind: clock, trait, Option, persona, travel, stat, item edit, and one handler for every inventory op kind;
  - lay a pre-list world (location, weather, followers);
  - the wait for a landing's writes to render, used between re-land steps, as in ADR-0020;
  - a system log line.
  - One production adapter in the view; one recording adapter in tests.
- **Handler contract.** A handler takes the facts and, on a re-land, the entry's snapshots and the persona after it. It answers "unlanded", or the facts as they landed now and the runs it started. It decides "unlanded" before it starts a run. The clock handler lands through the Turn Landing's clock edit mode (ADR-0019).
- **Persona.** The persona handler's run waits for a library persona's entity, then settles the traits under it. The Runner's busy count covers the wait.
- **The send side stays.** The live turn keeps closing the list, recording the sent list, giving it back on a failed turn, and reopening it on regenerate, with the pure list helpers it uses now.
- **Turn Replay calls the Runner's re-land.** Its port's re-land callback becomes a call into the Runner. The Turn Replay interface does not change.
- **No export-shape change.** The list and its snapshots save as today.

## Testing Decisions

- A good test drives the Runner through act, undo and re-land and reads the calls on the recording port and the list it set. It never inspects internal state.
- **Seam:** the Runner interface, with a recording fake port and fake handlers. Prior art: the Turn Landing, Script Landing and Turn Replay fake ports and their tests.
- **Module tests cover:**
  - each kind: guard refusals (AI runs, past page, busy), reverse on the newest single entry, snapshot before land, add after land;
  - an unlanded action lists nothing;
  - the entry joins at once and busy holds until its runs finish; a second act and an undo are refused meanwhile;
  - undo restores the newest snapshot and calls the kind's undo extra;
  - merges and repeat collapse through act, per kind;
  - the persona wait counts as busy;
  - re-land lays the pre-list world, lands each entry in order with the persona after it, drops an unlanded entry with one log line, and stops at the stop signal;
  - the two page reads.
- **Mounted tests:** the five mounted files stay green during the move. Their protocol cases then move to the Runner's tests. One mounted test stays for each kind, as ADR-0020 kept one per mode.
- **Turn Replay tests** stay green unchanged; their fake re-land callback still stands in for the Runner.

## Out of Scope

- The send side of the list (Q1).
- Moving the list or other playthrough state out of React.
- New listed kinds, and changes to the merge, reverse or collapse rules.
- The settle commits the handlers call, and the Inventory pass.
- Changes to the tray's look or copy.

## Further Notes

- ADR-0022 records this decision. It extends ADR-0019 and ADR-0021.
- The past-page refusal for trait, Option and travel is the one player-visible change; its changelog entry goes with the ticket that adds the guard.
