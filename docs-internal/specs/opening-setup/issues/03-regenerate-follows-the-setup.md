# 03: Regenerate Follows the Setup

Status: ready-for-human
Blocked by: 01, 02
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The record comes from ticket 01 and the builder from ticket 02, and the parity test compares the whole state.

**What to build:** Regenerate on page one offers the list that the first draw had, whatever page one changed. Its text and its starting log lines match the new Opening. It works the same after a load (Q2, Q3, Q4, Q9; spec, The regenerate). One Opening pool is left in place of two.

- [x] A page-one regenerate judges and draws from the opening record through ticket 02's builder. It reads nothing from the live state. A stat, a trait and a clock that page one changed do not change the list, and neither does the Opening that was drawn before. *Verified: `openingRecord.test.tsx`, "is the first draw’s, whatever page one changed", live and loaded.*
- [x] The list is judged at the starting location the game began in, also after a move. *Verified: "is judged at the starting location after a move before the send".*
- [x] The list, the text and the log lines read the persona that the regenerate ends with. After ticket 01, the redraw still draws under the live persona, before the restore. A case switches the persona after page one, and the first persona's Self Openings make the list. *Verified: "holds the Self Openings of the persona page one was sent as", live and loaded.*
- [x] When that persona is gone and is also the current one, the list reads `before`, and `before`'s traits, items, places and log stay (spec, The regenerate). *Verified: "reads the state from before page one when the persona is gone and still played".*
- [x] The start, the regenerate, the cue and the Test Bench use one pool. The pool that read the live game is gone, except as the source for a save without `setup`. *Verified: one `newGamePool` judgment; the reader scans in `personaReaders.test.ts`; the cue case in `newGameActions.test.ts`.*
- [x] The text comes from the start under the new row. The redraw still answers it before anything is written. *Verified: parity test, box and narration text; "writes nothing until its start runs".*
- [x] A regenerate replaces the start's own log lines, live and loaded, and updates the record's line count. Lines that came after them and before the send stay, also over two regenerates that write different numbers of lines. *Verified: "are replaced each time, and a later line stays", live and loaded.*
- [x] **The parity test.** For each setup in the shared table, each row that can draw is drawn as the first draw and by a regenerate from another row, with one Playthrough Seed. The states are equal, apart from the list of Openings already shown and the places. It runs live, and through a save and a load with the real codec. It then sends page one in both and compares again. Ticket 04 takes the places off the exception. *Verified: "a regenerate and a first draw of the same row", every setup, live and loaded.*
- [x] A rollback to page one after several turns, then a regenerate, gives the same result. *Verified: "gives what a regenerate gives with no turns between".*
- [x] A save without `setup` reads its current state and its stored opening placement for the list. Each row is still judged by its own Time, Weather and Opening Conditions. It loads, regenerates, and keeps its traits, items, places and log. *Verified: `openingRecord.test.tsx`, "a save without a setup"; "judges each row of a save without a setup under the row's own Time and Drawn Opening".*
- [x] A world with one Opening Narration keeps its page one. An edited Opening Action comes back when the same Opening returns. Every Opening still shows before one repeats. *Verified: "keeps a lone Opening Narration when its persona is gone"; the existing edited-action and draws-every-row cases.*
- [x] The gated table no longer records a difference between the start and the regenerate. The case that a loaded save changes no trait, and the case that lists the slices a redraw writes, state the new rule. *Verified: the slice list case states the new rule; the gated table holds one pool for start, redraw and loaded save.*
- [x] Docs in this ticket: ADR-0026, with dated notes at its paragraphs on the two pools and on the redraw; the glossary's *New Game Actions*; the regenerate sections of the World Editor Openings and Entities pages. One changelog fragment. *Verified: the four pages and `opening-setup-03.md`.*

For you: start a game, let page one change something, and regenerate until every Opening has come up. The list is complete, and the log fits each one.

## Landed

A page-one regenerate builds each row's start from the opening record, over the state from before page one. It reads nothing from the live state. A save without `setup`, or with a persona nothing can read, judges its rows over its own state and settles nothing. No change to the export shape.

**Rulings added during the build** (spec session): World Options come from `before`. The cue is judged from the record. A missing persona that is also current reads `before`, the starting location and the text included.

**Changed behavior to know:** a lone Opening Narration now keeps page one whenever page one was drawn from it. An author's later edit to that row's text no longer replaces page one.

**Changed tests:**

- The case that lists the slices a redraw writes adds `logEntries` and `openingRecord`.
- "Reads the places page one was drawn in" no longer moves `playerStartLocationId`. Only a start and a load write it.
- The cases on a save with no opening placement now use a save with no record.
- The reader scans in `personaReaders.test.ts` follow the new call shapes.

**Review:** two reviewer agents (standards and spec). Both gaps are fixed: narration text in the parity test, and the lone narration with a gone persona.

**Not verified:**

- No browser check. No component changed.
- A real endpoint.
- The last review fixes had no reviewer.
- Places are not compared or written. Ticket 04 owns them.

**For you:** start a game, let page one change something, and regenerate until every Opening has come up. The list is complete, and the log fits each one.
