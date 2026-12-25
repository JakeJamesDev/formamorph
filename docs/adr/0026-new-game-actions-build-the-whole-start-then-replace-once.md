# ADR-0026 — New Game Actions build the whole start, then replace the store once

**Date:** 2026-12-22
**Extends:** ADR-0023, ADR-0025

## Context

ADR-0023 gave each playthrough one store with a `replace`, and ADR-0025 made the load use it. The new-game start stayed in the game view. One effect of about 230 lines called about 35 setters, one at a time, and a second effect wrote the Avatar data.

- **Order carried meaning.** The start folds the setup twice: once under the world's default weather and time, to place the cast and draw the Opening, and once under the drawn row. Nothing in the code said which writes came from which fold.
- **A new slice could be missed.** The start reset slices by hand, so a slice it did not name kept its old value.
- **A test needed a mounted view.** The start ran only inside an effect.
- **The redraw repeated part of the start.** A page-one regenerate draws an Opening, sets its time and weather, and settles the start again. That code was also in the view, with its own Opening pool.
- **The two ways in shared one write.** The Avatar effect also ran before a cold load. The app keeps the last game's setup picks, so a load that failed left an empty game wearing the earlier game's Avatar.

## Decision

**New Game Actions** are the seventh Game Actions family. They own how a playthrough opens. The game view keeps one effect: it waits for the loaded world, runs once, and either loads the save or starts a new game.

- **Build first.** The start reads the stores and the play context, runs both folds, places the cast, draws the Opening and builds the whole state. It writes nothing until the state is complete, so a throw changes nothing.
- **Start from the empty playthrough.** The state is every slice at its empty value, then what the second fold gives, then the values only a new game has. A slice nobody names is empty.
- **Name the fold.** The starting location, the opening pins, the cast's places and the log lines come from the first fold. The slices of `openingSlices` come from the second, which replays the first one's ids.
  - **Note, 2026-12-22 (Opening Setup, ticket 02):** this no longer holds. The first fold, under the world's defaults, only picks the starting location. Each pool row is then judged under the start of that row. The opening pins, the cast's places, the log lines and the `openingSlices` all come from the drawn row's start. Rows that read the same Time, Weather and Drawn Opening share one fold, and every fold replays the first one's ids.
- **Replace once, in one task with the rest.** Once the state is whole, the start rebases the change dots and ends the background pass session, so the started state is the dots' baseline. It then replaces the store, draws the library rolls, sets the run-control handles and calls the rest of the port. Nothing waits in between. The library rolls come after the replace because the placeholder session is outside the store and a throw must not touch it.
- **The playthrough keeps what the game started from.** The start writes the setup picks and the first fold's ids to the **Opening Record**. A settle under another drawn row reads both.
- **The redraw is two steps.** It draws from the game as it stands and writes nothing. The turn actions then restore the pre-game state, and the redraw's second step applies the row. That step writes the slices of `openingSlices`, the hour, the weather and the Drawn Opening. It never replaces the store, because the restored state is the game. A save that recorded no setup settles nothing again, so it keeps its traits, items and Bodies.
  - **Amended 2026-12-22: a loaded save settles too.** Run control held the picks and the ids, and a load cleared them, so no loaded save could settle its start again. The save now keeps them in the Opening Record, with the state and the persona from before page one was sent. A page-one regenerate settles under that persona and runs the At Game Start scripts again, live or loaded. A load takes the save's record, or none, so nothing of the game before it stays.
  - **Amended 2026-12-22 (Opening Setup, ticket 03): the redraw reads the Opening Record, not the game as it stands.** It builds each pool row's start over the state from before page one, with the ids the start minted and the persona it ends with. It draws one row, and its second step also writes that start's log lines in place of the old ones. A save with no recorded setup, or with a persona that nothing can read, still settles nothing.
  - **Amended 2026-12-22 (Opening Setup, ticket 04): the redraw places the cast again.** Its second step also writes the positions, the Unique and Generic states and the opening placement, from an empty book at the drawn row's hour. The player's Hides stay.
  - **Amended 2026-12-22 (Opening Setup, ticket 08): the redraw keeps the start of each persona played before the first send.** A persona the player switched away from keeps its items, traits and stats from the state before page one. A persona that stays because page one's persona is gone gets its start once. The second step then also writes the owners that had their start.
- **Two Opening pools, one set of rules.** The start draws from the world as it stands before the setup is written. The redraw reads the game with its setup, the stored opening placement and the picked characters. Without Enabled rows or locks the two are the same. The family also draws the Opening Action that the stand-in in the history stands for, from the redraw's pool.
  - **Note, 2026-12-22 (Opening Setup, ticket 02):** the start now judges each row under that row's setup. It no longer reads the world as it stands before the setup is written.
  - **Note, 2026-12-22 (Opening Setup, ticket 03):** this no longer holds. The start, the redraw, the cue and the Test Bench use one pool and one judgment per row. Only a game whose start cannot be built again judges its rows over its own state.
- **The port holds effects only:** the start-weather mark, the Weather Change clear, the change-dots rebase, the end of the background pass session, and the send of an Opening Narration after the render with the new rolls.
- **The random source is a dependency.** It draws the Opening, the redraw, the cast's places and the starting location. Wildcard rolls belong to the placeholder session and keep their own source.
  - **Note, 2026-12-22 (Opening Setup, ticket 04):** the random source no longer places the cast. The start places it from the Playthrough Seed, which it now makes first, so a regenerate gives the same places.

## Consequences

- A subscriber sees the empty playthrough or the whole start, never a part of one.
- A new slice needs no line in the start unless a new game gives it a value.
- A test starts a game or redraws page one without mounting the view, over real stores and a recording port.
- ADR-0023 says that the send's port hands over "the opening redraw from the view". That no longer holds: the view points that port member at this family.
- A failed cold load leaves the Avatar on its default look.
- The start places the cast once. The move to the starting location placed it a first time, and the start then wrote over that.

## Alternatives rejected

**Move the effect's body as it was, setter by setter.** It needs no new order, but a reader could still see half a start, and each new slice would still need its own reset.

**Write the start in a store draft and commit it.** A commit notifies once too, but a draft lies over the old state. A slice the start does not name would survive.

**Fold once, after the draw.** The draw needs the cast's places, and the places need the gates of a first fold.

**Add the start to the save actions.** Both replace the play, but a start reads no storage, ends no running turn and draws at random. They share only the replace.
