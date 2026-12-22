# 03: Regenerate Follows the Setup

Status: ready-for-agent
Blocked by: 01, 02
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The record comes from ticket 01 and the builder from ticket 02, and the parity test compares the whole state.

**What to build:** Regenerate on page one offers the list that the first draw had, whatever page one changed. Its text and its starting log lines match the new Opening. It works the same after a load (Q2, Q3, Q4, Q9; spec, The regenerate). One Opening pool is left in place of two.

- [ ] A page-one regenerate judges and draws from the opening record through ticket 02's builder. It reads nothing from the live state. A stat, a trait and a clock that page one changed do not change the list, and neither does the Opening that was drawn before.
- [ ] The list is judged at the starting location the game began in, also after a move.
- [ ] The start, the regenerate, the cue and the Test Bench use one pool. The pool that read the live game is gone, except as the source for a save without `setup`.
- [ ] The text comes from the start under the new row. The redraw still answers it before anything is written.
- [ ] A regenerate replaces the start's own log lines, live and loaded, and updates the record's line count. Lines that came after them and before the send stay, also over two regenerates that write different numbers of lines.
- [ ] **The parity test.** For each setup in the shared table, each row that can draw is drawn as the first draw and by a regenerate from another row, with one Playthrough Seed. The states are equal, apart from the list of Openings already shown and the places. It runs live, and through a save and a load with the real codec. It then sends page one in both and compares again. Ticket 04 takes the places off the exception.
- [ ] A rollback to page one after several turns, then a regenerate, gives the same result.
- [ ] A save without `setup` reads its current state and its stored opening placement for the list. Each row is still judged by its own Time, Weather and Opening Conditions. It loads, regenerates, and keeps its traits, items, places and log.
- [ ] A world with one Opening Narration keeps its page one. An edited Opening Action comes back when the same Opening returns. Every Opening still shows before one repeats.
- [ ] The gated table no longer records a difference between the start and the regenerate. The case that a loaded save changes no trait, and the case that lists the slices a redraw writes, state the new rule.
- [ ] Docs in this ticket: ADR-0026, with dated notes at its paragraphs on the two pools and on the redraw; the glossary's *New Game Actions*; the regenerate sections of the World Editor Openings and Entities pages. One changelog fragment.

For you: start a game, let page one change something, and regenerate until every Opening has come up. The list is complete, and the log fits each one.
