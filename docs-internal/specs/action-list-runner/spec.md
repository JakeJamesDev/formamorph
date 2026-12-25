# Spec: Action List Runner

Status: done
Status note: 2026-12-16 · tickets 01–05 · last landing 163f6a74b · Review: spec text corrected. 2 gaps deferred to the backlog. Gates green on 2026-12-16.
Spec session: action-list-runner — spec

## Problem Statement

A panel action between turns (a clock edit, a trait switch, an Option change, a persona change, travel, a stat edit, an inventory op, an item edit) runs one sequence: refuse while busy, undo the newest entry when the action reverses it, take a snapshot, land the action, add the **Listed Action**. The pure list operations have their own module. The sequence does not.

- The game view copies the sequence in five handlers. The stat edit in the panels, the inventory panel and the item edit form build it a sixth, seventh and eighth time. The item edit form mounts in two places and also keeps the item redo list.
- The copies drift.
  - Only the clock's handler checks for a past page. The trait, Option, travel, stat, inventory and item edit controls block there themselves. Persona blocks nowhere: a player can change persona while a past page is open.
  - Persona has no guard of its own. Its row sets the new persona before the view hears of it.
  - Kinds disagree on when nothing lists. A trait lists nothing when its switch changes nothing. A stat or Option edit with equal ends and an item edit with no net change list nothing. An inventory op lists nothing when no instance changed, yet its scripts still run.
- After a stat re-roll the view lands the live list again. That re-land keeps a second, hand-kept copy of each kind's landing, and the copies differ (see "Differences the shared handler settles").
- The busy count, the library-persona wait and the list reads live in render closures.

About 39 tests in five mounted files (`actionList`, `actionListMoves`, `panelActions`, `rerollList`, `stoppedTurnList`) cover this code. Each one mounts the whole game view. Five more files touch it: the inventory hook's list tests (7), the two item edit files (23 and 2), the item redo file (11) and the view's Options file (5).

## Solution

An **Action List Runner** module outside React owns the panel side of the **Action List** and the re-land after a stat re-roll. Every listed panel action enters through it. The view passes one effects port with a handler for each kind, like the **Turn Landing**, the **Script Landing** and the **Turn Replay**. Tests drive it with a recording port, with no mount.

Players see two changes. Persona can no longer change while a past page is open (Q4). A use of an item with no Uses now joins the list and can be undone (Q6). Trait, Option and travel see none: their controls already refuse on a past page.

## Rulings

| # | Ruling |
|---|---|
| Q1 | The Runner owns the panel protocol (guard, reverse, snapshot, land, add, undo, busy count) and the re-land after a stat re-roll, with the page reads that leave the live list out. The send side stays with the live turn: closing the list at send, recording the sent list, giving it back on a failed turn, reopening it on regenerate. |
| Q2 | The list stays in GameplayContext and in the save. The Runner reads it through a port getter, never a render closure, and writes it through a setter. The Runner owns the busy count and reports it to the view. |
| Q3 | All eight sites enter through the Runner: clock, trait, Option, persona and travel in the game view, the stat edit in the panels, the inventory panel, and the item edit form (corrected from seven after review). The inventory panel's reverse/snapshot/add trio, the panels' stat-edit lister and the item edit form's snapshot and add become calls into the Runner. |
| Q4 | (revised after review) One guard for every kind: the AI runs, a past page is open, or the Runner is busy. The Runner sets the persona: PersonaRow hands its choice over, and the persona handler sets it after the snapshot. PersonaRow's button reads the same guard. No kind is exempt. |
| Q5 | One handler per kind, used by the first land and the re-land. A handler answers "unlanded" or the facts as landed plus the runs it started. An optional undo extra does a kind's undo work (the stat page revert, the item redo list). An optional act-only extra runs on a first land only. An unlanded action lists nothing. |
| Q6 | (revised after review) An entry joins the list at once. The Runner stays busy until the runs its handler started finish. The handler decides "unlanded" before any run starts. "Unlanded" means the op was skipped, not that no Item Instance changed: a use that fires scripts or effects lands and lists. |
| Q7 | (revised after review) Protocol tests move to the Runner with a recording port. One mounted test stays for each kind, plus every mounted case that proves a port-side effect of restore. A restore module with unmounted tests is a later spec. |
| Q8 | ADR-0022 records Q1–Q6 and Q9. The module is named **Action List Runner** in GLOSSARY.md. The pure list module stays as the Runner's internal seam. ADR-0022 records the in-view helper as a rejected alternative. |
| Q9 | (revised after review) The Runner waits for a library persona's entity on a first land only, then calls the persona handler. A re-land calls the handler at once, as today. The view's wait state goes; its effect shrinks to one notify into the Runner. The busy count covers the wait. |
| Q10 | (ticket 01 question) Until 05, the Runner has an interim `track(run)` that counts busy with no guard. Sites not yet moved (inventory commits, the persona settle, the re-land) call it. Ticket 03 and 04 move their callers off it; ticket 05 deletes it with the last caller. |
| Q11 | (ticket 01 question) Until 04, the port has an interim guard read, "the view waits for a persona". The Runner's guard and the view's busy read both use it. Ticket 04 removes it. |
| Q12 | (ticket 01 question) The handler table is partial during the chain. The Runner's undo returns the undone entry's facts. In 01 only, the view runs the stat page revert and the item redo push from those facts. Ticket 02 moves them into the handler extras. |
| Q13 | (ticket 01 question) Stat, item edit, inventory and persona keep the view's reverse/snapshot/add until 02–04 move them. In 01 only their busy read moves onto the Runner. |
| Q14 | (ticket 01 question) The production list getter reads a ref. The adapter's setter applies the updater to that ref at once, then calls the context setter with the same updater. Each render syncs the ref from context, in render, not in an effect. The send side keeps writing context directly (Q1). |
| Q15 | (ticket 02 question) `act` takes facts only; no options argument. A save and a redo of an item edit give the same facts, so the form keeps its redo-stack step (a save clears that item's stack, a redo pops it) and runs it from `act`'s outcome, as today's behavior is for each outcome. The re-land never reaches the form, so the step stays first-land only. The persona's redo clear stays an act-only extra (Q5). |
| Q16 | (ticket 02 question) A redo whose target equals the current item pops the stack and lists nothing. The form keeps that rule and never calls the Runner for it. The re-land's stat and edit cases stay in the view until ticket 05. |
| Q17 | (ticket 03 question) The inventory facts that enter `act` carry the exact panel op as a transient field. The handler runs that op and returns clean facts; the listed entry never holds the field, so the save shape does not change. The re-land derives the op from the facts, as today. |
| Q18 | (ticket 03 question) The inventory handler uses the panel's In Scene set on both lands. After a re-roll, a give to an entity that is no longer In Scene drops with the log line, like any entry that no longer lands. No changelog line. |
| Q19 | (ticket 04 question; sharpens Q9) The persona handler's land captures the world under the old persona, sets the persona, and returns its facts. For a library target it returns a wait (the persona key and a `settle` that settles through the newest render and answers the runs) instead of runs. The Runner counts the wait as busy; the view's one effect notifies the loaded key; a match runs `settle`; dispose drops the wait. A library entity that never loads keeps busy on, as today. |
| Q20 | (ticket 04 question) The persona input carries a transient persona ref, as Q17's op does; the listed entry never holds it. PersonaRow's button reads the same three inputs as the Runner's guard. The re-land's persona case stays in the view until 05; `track` keeps only the re-land caller. |
| Q21 | (ticket 05 question) A handler's land takes an optional re-land argument. On a re-land the stat handler commits only when the value differs, as today. The persona handler sets nothing, returns no wait and runs no act-only extra; it settles from the first snapshot onto the persona after the entry. The stopped-turn and reroll mounted cases all stay: none is protocol-only (Q7). |

## User Stories

1. As a player, I want every panel action between turns to join the Action List the same way, so that the tray behaves alike for each kind.
2. As a player, I want an action that exactly reverses the newest entry to undo it, for every kind that has a reverse, so that a round trip leaves no entry.
3. As a player, I want undo to put the game back to the state before the newest entry, so that undo is exact.
4. As a player, I want undo to keep what I wrote by hand since the entry, so that my own text survives.
5. As a player, I want a stat edit undo to revert the stat on the page, so that the bar shows the old value.
6. As a player, I want an item edit undo to go on the item redo list, so that I can redo it.
7. As a player, I want a trait switch that changes nothing to list nothing, so that the tray holds only real actions.
8. As a player, I want any action that lands nothing to list nothing, so that every kind follows that rule. An inventory op lands nothing only when it is skipped (Q6).
9. As a player, I want panel actions refused while the AI writes, so that a turn never races my edits.
10. As a player, I want panel actions refused while I view a past page, so that I never change the live game from history. Persona included (Q4).
11. As a player, I want a new panel action and undo refused until the scripts of the last one finish, so that actions never overlap.
12. As a player, I want a change to a library persona to wait for that persona to load before it settles, as it does today.
13. As a player, I want a use of an item with no Uses to join the list, so that I can undo it like any other use.
14. As a player, I want the entry to show in the tray at once when I act, so that the tray never lags behind my click.
15. As a player, I want back-to-back stat edits, clock edits, Option changes and item edits to merge as they do today, so that the tray stays short.
16. As a player, I want repeats of one inventory op to collapse into one entry with a count, as they do today.
17. As a player, I want a stat re-roll to land my live list again on the re-rolled turn, so that my between-turn actions survive.
18. As a player, I want an entry that cannot land after a stat re-roll to drop with a log line, as it does today.
19. As a player, I want a Stop during the re-land to leave the list as the re-roll left it, as it does today.
20. As a player, I want sending, regenerating and a failed turn to treat the list as they do today.
21. As a player, I want a save or redo of an item edit to treat the item redo list as it does today, and a persona switch to clear it only when the switch is new, not when the list lands again.
22. As a player, I want a stat re-roll to finish when my list holds a library persona I have since switched away from.
23. As a developer, I want one place that holds the panel action protocol, so that a fix to it lands for every kind.
24. As a developer, I want one handler per kind for the first land and the re-land, so that the two cannot drift.
25. As a developer, I want to test the protocol for every kind without a mount, so that a change to it fails a fast test.
26. As a developer, I want a new listed kind to need one handler and no new protocol code, so that adding a kind is cheap.
27. As a developer, I want the game view to lose the protocol closures, the busy state and the persona wait, so that the view gets smaller.
28. As a developer, I want a Runner that dies with its view, so that a closed game leaves no busy count or wait behind.
29. As a reviewer, I want the mounted tests that prove real effects to stay green, so that each view handler and the restore are proved to land.

## Implementation Decisions

- **New module: Action List Runner.** Its interface:
  - **act** on a kind's facts: guard, reverse check, snapshot, land through the kind's handler, add. It answers whether the action listed, reversed or was refused. The snapshot is taken in the same tick as the call, before anything is awaited.
  - **run unlisted**: the same guard and busy count for a panel write that never lists (an inventory gain, several ops at once, losing a carried item). No reverse, no snapshot, no entry.
  - **undo** the newest entry: restore its snapshot, then call the kind's undo extra.
  - **re-land** the live list after a stat re-roll: lay the world from before the list, then land each entry again through its handler, with the stop signal. It drops entries that answer "unlanded", with the log line.
  - **busy**: whether runs from an earlier action still go on. The view subscribes to show disabled controls. The send side can read it too; today it does not (Adjacent findings).
  - **page reads** that leave the live list out: the state a stat re-roll's page keeps (no list world) and the state a choices re-roll's page keeps (no live clock entries). The Turn Replay and the choices re-roll read these.
  - **dispose**: end the Runner with its view.
- **Lifetime.** One Runner for each mounted game view. Dispose abandons its waits and ignores runs that finish later. No Runner state outlives the view.
- **Internal, not on the interface:** the reverse and merge rules, the repeat collapse, the snapshot order, the busy count, the per-entry persona during a re-land, the drop log.
- **Effects port.** Trusted callbacks:
  - the list getter and a setter that takes an updater. Two writes in one tick both land; the Runner never computes a write from a list read before the tick's earlier write;
  - the guard reads: the AI runs, a past page is open;
  - whether the view has left, beside the stop signal;
  - take and restore an Action Snapshot (restore keeps hand-written text and the hides rules, and invalidates item runs in flight, as today);
  - the handler table, one handler per Listed Action kind: clock, trait, Option, persona, travel, stat, item edit, and one handler for every inventory op kind;
  - lay a pre-list world (location, weather, followers);
  - the wait for a landing's writes to render, used between re-land steps, as in ADR-0020;
  - the notify that the live persona has loaded (Q9);
  - a system log line.
  - One production adapter in the view; one recording adapter in tests.
- **Handler contract.** A handler takes the facts and, on a re-land, the entry's snapshots and the persona after it. It answers "unlanded", or the facts as they landed now and the runs it started. It decides "unlanded" before it starts a run. A kind may add two extras: one called on undo (the stat page revert, the item redo list) and one called on a first land only, never on a reverse or a re-land (persona clears every item redo; an item edit save clears that item's redo; a redo pops it). The clock handler lands through the Turn Landing's clock edit mode (ADR-0019).
- **Eight sites enter.** The five view handlers, the panels' stat edit, the inventory panel and the item edit form. The item edit form calls the Runner from both places it mounts.
- **Inventory.** The op is applied inside the view's handler, so the first land and the re-land use one apply, one world and one presence set. The panel keeps planning the facts and sends them to the Runner. Which presence set the handler uses is the one the player sees in the panel; the ticket compares the two sets first. "Unlanded" means the op was skipped (Q6).
- **Persona.** The handler sets the persona after the snapshot (Q4). The Runner waits for a library persona on a first land only, and the busy count covers the wait (Q9).
- **Differences the shared handler settles:**

  | Kind | First land today | Re-land today | The shared handler |
  |---|---|---|---|
  | Stat | The old value comes from the panel | The old value is the held one; a stat already at the target keeps its entry | Reads the held value. Act lists through the merge rule, which drops equal ends. Re-land keeps the entry, as today. |
  | Option | Refuses an equal value | An Option already at the target keeps its entry | Lands or finds nothing to do. Act's merge rule drops equal ends. Re-land keeps the entry, as today. |
  | Travel | The handler checks nothing; the map checks the gate | Refuses a missing place, the same place and a closed gate | Refuses all three. No change for a player. |
  | Trait | Lists nothing when the switch changes nothing | The same | The same. |
  | Item edit | Edits through the form's rules, slot lock included | Sets the entry's fields; keeps the entry when nothing differs | Sets fields. The form keeps its own rules before it calls. |
  | Inventory | Runs always; lists on an instance change | "Unlanded" before any run when nothing would change | "Unlanded" only when the op is skipped. A use that fires scripts or effects lands and lists. |
  | Persona | Row sets the persona first; clears redos; waits for a library persona | Does none of these | The handler sets the persona. Clearing redos is the act-only extra. The wait is first-land only (Q9). |

- **The send side stays.** The live turn keeps closing the list, recording the sent list, giving it back on a failed turn, and reopening it on regenerate, with the pure list helpers it uses now. Its restore differs from the Runner's restore; that difference is recorded under Adjacent findings, not changed here.
- **Turn Replay calls the Runner's re-land.** Its port's re-land callback becomes a call into the Runner. The Turn Replay interface does not change. The re-land runs after the re-roll's landing stands, so the Turn Replay's put-back does not cover it. ADR-0022 states who owns a Stop during the re-land; today nobody puts the game back and the list is left unset.
- **No export-shape change.** The list and its snapshots save as today.

## Testing Decisions

- A good test drives the Runner through act, undo and re-land and reads the calls on the recording port and the list it set. It never inspects internal state.
- **Seam:** the Runner interface, with a recording fake port and fake handlers. Prior art: the Turn Landing, Script Landing and Turn Replay fake ports and their tests.
- **Module tests cover:**
  - each kind: guard refusals (AI runs, past page, busy), reverse on the newest single entry, snapshot before land, add after land;
  - an unlanded action lists nothing;
  - the entry joins at once and busy holds until its runs finish; a second act and an undo are refused meanwhile;
  - two acts in one tick both list;
  - the snapshot is taken before the handler is called and before any wait;
  - undo restores the newest snapshot and calls the kind's undo extra;
  - the act-only extra runs on a first land and not on a reverse or a re-land;
  - an unlisted run is guarded, counts as busy and adds no entry;
  - merges and repeat collapse through act, per kind;
  - the persona wait counts as busy, and a re-land of a persona entry that is not the live persona finishes;
  - re-land lays the pre-list world, lands each entry in order with the persona after it, drops an unlanded entry with one log line, and stops at the stop signal or when the view has left;
  - after dispose, a late run changes neither busy nor the list;
  - the two page reads.
- **Mounted tests** (Q7). The five mounted files stay green during the move. One mounted test stays for each kind, plus every case that proves a port-side effect. Those are the undo of a use with its script write, the timed Effect, the hand-written text, the save and load, the two page-snapshot reverts, the trait undo with its switch script, and the reverse that runs no switch-off script. Protocol-only cases move to the Runner's tests.
- **The other files:**
  - the inventory hook's list tests cover the trio the Runner replaces. Their protocol cases move to the Runner's tests; what the hook still does (planning the facts) keeps tests there;
  - the two item edit files and the item redo file stay mounted and stay green. They prove the redo list, which is view state;
  - the view's Options file stays green unchanged.
- **Turn Replay tests** stay green unchanged; their fake re-land callback still stands in for the Runner.

## Out of Scope

- The send side of the list (Q1), its busy check and its restore.
- Moving the list or other playthrough state out of React.
- New listed kinds, and changes to the merge, reverse or collapse rules.
- The settle commits the handlers call, and the Inventory pass.
- Changes to the tray's look or copy.
- Everything under Adjacent findings.

## Adjacent findings

Not fixed by this spec. Each needs its own triage.

- **Send and regenerate ignore busy.** A send can close the list while a panel action's runs still write or a library persona still loads. Guards verified; no failing scenario shown.
- **The send-state restore is thinner than the action restore.** A regenerate that reopens the list does not invalidate item runs in flight, reset the live items or clear the trait cascade. Difference verified; the effect is unproven.
- **An Option merged back to its start keeps its scripts' effects.** The entry drops with no restore, and both changes ran switch scripts. Option has no reverse rule. The Runner is where one would live.
- **Losing a carried item never lists.** The panel plans no facts for it, so it cannot be undone.
- **A Stop during the re-land.** The list is left unset over a partly re-landed game, and no module puts the game back. Read from the code, not reproduced.
- **A re-land with an intermediate library persona.** Not checked whether that persona's entity is loaded when its entry settles again.
- **The dev route can open the map on a past page.** Dev only.

## Further Notes

- ADR-0022 records this decision. It extends ADR-0019. ADR-0021 does not record the list re-land; ADR-0022 does, with the Stop ownership.
- The past-page refusal for trait, Option and travel is not a player-visible change. The persona refusal (Q4) and the listed item use (Q6) each carry a changelog entry, in the ticket that lands the behavior.
- An adversarial review on 2026-12-16 checked this spec against the code. Its verified claims corrected the site count, the drift facts and the test counts, and revised Q4, Q6, Q7 and Q9.
