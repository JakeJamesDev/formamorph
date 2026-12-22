# Spec: New Game Actions

Status: done
Status note: Closed 2026-12-22. Tickets 01 to 06 done, last landing 3a8946ba2. Review clean; house-rule fixes and the recording test removal are b91c41548. 4 gaps deferred to the backlog, all mutant survivors. Gates green on 2026-12-22: lint 0 errors, test 47,699 passed in 654 s.
Spec session: new-game-actions — spec

Starting a new game and redrawing page one's Opening move out of the game view into a seventh Game Actions family. Players see no change.

## Problem Statement

Loading a save has one owner since ADR-0025. Starting a new game does not. Measured on 2026-12-21 at 44cc8a2d3:

- One effect in the game view starts a new game. It is about 230 lines long, calls about 35 different setters, and lists about 60 dependencies. Since 2026-10-15, 75 commits changed it.
- Many of its lines only reset a value to empty. Each new kind of play state needs its own line there.
- The second settle, which reads the starting traits again under the drawn Opening, keeps a second list of the values the opening fold gives. The turn-one read, which the Test Bench and Test Code run on, keeps a third.
- A page-one regenerate repeats part of the start: the draw, the authored time and weather, and the second settle. That code also lives in the game view, and it builds the Opening pool in a different way from the start.
- Only suites that mount the whole game view reach any of this.
- The player's setup picks travel from Enter World to the game as nine positional arguments, then eight pieces of App state, then eight props. One of the nine is never read. A new pick needs an edit at every step.

## Solution

A new game starts through one action, as a load does. The action builds the complete opening state, then puts it in the Playthrough Store in one step. The page-one redraw and the Opening pool sit beside it. The setup picks travel as one value.

Players see no change.

## Rulings

| # | Ruling |
|---|---|
| Q1 | The module owns the whole opening: the start, the second settle, the Opening pool, the Opening Action the stand-in reads, and the page-one redraw. This amends ADR-0021, which left the redraw in the view. |
| Q2 | It is a seventh Game Actions family, built like the save actions. |
| Q3 | A new game builds its complete state first, then replaces the Playthrough Store once. |
| Q4 | One shared mapping turns the opening fold into play state. The start, the second settle and the turn-one read use it. |
| Q5 | No visible change. A difference found on the way goes to the user as its own question, and today's behavior stays until they rule. |
| Q6 | Done bar: unmounted tests over real stores with a recording port. The mounted GameViewer suites stay unchanged as the parity net while the code moves. |
| Q7 | The family is called **New Game Actions**. "Opening Action" and "Start" already name other things in the glossary. |
| Q8 | After the refactor lands, a mounted case moves to the family's tests when it checks only the state a start or a redraw leaves. A case that plays a turn, saves, loads or reads the screen stays mounted. A suite can split. |
| Q9 | The setup picks become one value from Enter World, through App and the game view, to the start. This is its own ticket. |
| Q10 | A new ADR records the design and extends ADR-0023 and ADR-0025. ADR-0021 gets a dated amendment for the redraw. |

## User Stories

1. As a player, I want a new game to open exactly as today, so that the refactor changes nothing I see.
2. As a player, I want my trait picks, each character's trait picks and my World Option values to apply at the start, so that my setup counts.
3. As a player, I want the game to begin at the location I chose, or at an open starting location when mine is off or locked, so that I never start somewhere closed.
4. As a player, I want my persona, my library characters and my chosen books in the game from page one, so that the story knows them.
5. As a player, I want the Avatar I customized to show from the start, so that my look carries over.
6. As a player, I want starting items with their effects and Body changes applied, so that my character begins equipped.
7. As a player, I want an Opening Action to fill my input box and wait, so that I can edit it before I send it.
8. As a player, I want an Opening Narration to become page one at once, so that the story starts without a send.
9. As a player, I want the drawn Opening's time and weather to apply before page one, so that the first page matches them.
10. As a player, I want traits that depend on the drawn Opening, its time or its weather to be right at the start, so that the right ones are on.
11. As a player, I want the opening text to show the same Wildcard values as every later turn, so that names stay the same. The one exception today is a trait that the drawn Opening itself turns on or off (F2).
12. As a player, I want the log to list my starting traits, item effects and starting location in today's order, so that it reads the same.
13. As a player, I want no change dots when a game starts, so that dots mean something changed.
14. As a player, I want a page-one regenerate to draw an Opening I have not seen, so that I get variety.
15. As a player, I want an edit I made to the Opening Action to come back when the same one is drawn again, so that I do not lose it.
16. As a player, I want a page-one regenerate on a loaded save to work as today, so that old games can redo their opening.
17. As a player, I want a world with no locations, no Openings or no id to start as today, so that small worlds play.
18. As a player, I want Quick Start and the full Enter World steps to begin the same kind of game, so that both ways are safe.
19. As an author, I want the Test Bench and Test Code to read turn one as play does, so that I can trust what they show.
20. As a developer, I want a new kind of play state to start empty with no line in the start, so that nobody can forget its reset.
21. As a developer, I want one mapping from the opening fold to play state, so that the start, the second settle and the turn-one read cannot drift apart.
22. As a developer, I want to test a new game and a redraw without mounting the game view, so that the tests are fast and focused.
23. As a developer, I want the steps of a start in one module, so that I can read their order in one place.
24. As a developer, I want a new setup pick to be one field on one type, so that typecheck shows me every place that must handle it.

## Implementation Decisions

**The family.** New Game Actions is built like the save actions: a builder over the Playthrough Store, the Game View Store, run control, the play context and an effects port. It is built once for the mounted game. The Game Actions object and the family shape list gain it. It has three members:

- **Start** takes the setup value and starts the game.
- **Redraw** draws an unseen Opening for page one. It always returns the drawn row's kind and text with the step that applies it. An empty pool gives the default Opening, as today. The turn actions call it before they restore the pre-game state and apply it after, as today.
- **Cue** answers the Opening Action text that the stand-in in the history stands for.

The turn actions and the turn reads keep their port members for the redraw and the cue. The game view points those members at the family.

**What stays in the game view.** One effect waits until the world is loaded, runs once, and picks between a cold load and a start. It keeps today's gate: the world is loaded, not "the world has locations".

**The start order (Q3).**

1. Take the play reads from the store and the play context as they stand before any write.
2. Fold the opening under the world's defaults, with an id log.
3. From the first fold, pick the starting location, resolve the opening pins, place the cast and write the log lines. Draw the Opening from the reads of step 1.
4. Fold again under the drawn row, with the same ids.
5. Build the whole playthrough state: the empty playthrough, the shared mapping of the second fold, and what only a new game sets (persona, starting location, positions, picked characters, books, Option values, Drawn Opening, authored hour and weather, log lines, avatar data, and the Playthrough Seed that Skill Uses added while this effort was open). Only the mapped slices come from the second fold. The log lines, the opening pins, the opening text and the placement gates come from the first fold, as today.
6. Replace the store once. Then draw the placeholder rolls and write the Game View Store, the run-control handles and the port effects, with no wait between them.
7. Resolve the opening text. Fill the input box with an Opening Action, or hand an Opening Narration to the port to send.

- A throw in steps 1 to 5 leaves the store as it was.
- The placeholder session draws the rolls of the persona, the picked characters and the library books in step 6, through the play context. Nothing in the built state reads them. The opening text resolves under the rolls that draw returns, as today.
- The implementing ticket lists every store write that runs before the start today and shows that the replace loses none.
- Today the move to the starting location places the cast once, and the start then places it again and keeps only the second result. The family places it once. This changes how many random numbers a start uses, and nothing else.
- The game view's separate avatar write goes away. The start writes the avatar data, and a load takes it from the save. The ticket lists this write among those that run before the start today, and checks a cold load that fails. The user ruled on that case on 2026-12-22 (Q5): after a failed load from the main menu, the Avatar shows its default look. Today it wears the look of the game played before, which is a leak.
- The persona is made None only where today's code does it. The start location gate and the opening pins still read an absent persona as absent.
- The change dots rebase runs before the replace, as today, so the started state is the baseline.

**The second settle on a redraw.** It needs the setup value and the ids of the first fold. Run control keeps both in one handle, in place of today's opening ids. Ending the old play clears it, so on a loaded save the second settle does nothing. The restore before it belongs to the turn actions and is not part of this family. The redraw writes only the mapped slices, the hour, the weather and the Drawn Opening. It never replaces the store.

**The shared mapping (Q4).** A pure function takes an opening fold and returns these slices: the global stats and traits, the off trait ids, the applied trait values, the cascade record, the owned traits, the entity stats and their baseline, the Item Instances, the item effect ledger, the modifier ledger and the Bodies. It sits beside the opening fold.

- The start also records the owned traits through the play reads today, after the fold has already recorded them. The ticket proves that the second record changes nothing, or keeps it and says why.
- The turn-one read gains the entity stat baseline, which it leaves empty today. No script reads the baseline, so Test Code and the Test Bench report the same results.
- The turn-one read keeps its own values for the rest: weather, met entities, the sample location and the persona.

**The Opening pool.** The start and the redraw build different pools today, and both stay. The start reads the cast and the locations as they stand before any write, so Enabled rows and locks do not see the player's setup. The redraw reads the game as it stands before the restore, with the stored opening placement and the picked characters in the save. The family holds both beside each other and shares the pool rules. F1 records the difference.

**The port** holds only effects outside the stores: the start-weather mark and the Weather Change clear, the change dots rebase, the background pass session bump (at a start only; a load that succeeds bumps it itself), and sending an Opening Narration after the render that carries the new rolls. The random source is a builder dependency. It reaches the Opening draw, the cast placement and the starting location, also when every starting location is closed. The redraw and the cue draw from it too. Wildcard rolls keep the global source, so a test that needs a fixed roll stubs it.

**The setup value (Q9).** One type holds the global trait picks, each owner's trait picks, the World Option values, the starting location, the books, the library characters, the persona and the avatar data. An absent field means what an absent argument means today: absent books read the world's own, and absent Option values read the defaults. The unread "is new game" argument goes. Enter World's three call sites build the value. The development fixture loader is a fourth builder: it sets only the picked characters. App holds the value as one piece of state, and the game view takes it as one prop. A start accepts an absent value. Only a save id selects a cold load.

**Kept as is.** The opening fold, the draw rules, the save shape, the export shape and the version do not change. The turn actions still own the restore and the resend around a redraw.

**Docs.** They land with the code they describe.

- The new ADR and the ADR-0021 amendment (Q10). The new ADR also names the sentence in ADR-0023 that gives the opening redraw to the view, and says it no longer holds.
- The glossary's Game Actions entry and the Game Actions object's comment name seven families. A **New Game Actions** entry is added. It says that the family also redraws page one's Opening on a loaded save.

**Changelog.** One internal (⚙️) entry. Nothing is player-facing.

## Testing Decisions

A good test drives the family's interface over real stores and asserts on store state, the Game View Store, run control and the recorded port effects. It does not assert on the order of internal calls, except where a ruling fixes it.

**One seam: the New Game Actions family (unmounted).** Each test builds the family over a real Playthrough Store, a real Game View Store, run control, a test play context, a recording port and a chosen random source. This is the seam the save actions tests use.

**Record first, then move.** Before any code moves, a mounted recording captures what today's start leaves: the whole Playthrough Store and the Game View Store values the start sets. It covers a table of setups. The family must leave the same state for the same table. The recording is taken after the start effect and before an Opening Narration is sent. The log is part of the compare.

- An Opening Narration's resolved text is in no store before the send. The recorder stubs the send itself and records its action and its written narration. The wait for the render before the send still runs. The family's side compares what the port was given to send.
- Each setup with more than one possible Opening is recorded under three constant random values: 0, 0.5 and 0.99. One constant always draws the same row and hides a missing one.
- Ids are renumbered by first appearance before the compare, since other parts of the mounted app also mint ids.
- Two writes belong to the provider and not to the start: the list of runtime characters, and the stats of a library persona that load late. The family's tests attach the first and leave out the second.
- The first ticket adds World Option values, the chosen location, library characters and avatar data to the test render helper before it records.

The table holds at least:

- no picks at all, and a world with no locations
- global, owner and World Option picks, with stat rows and gates that read them
- a world persona, a library persona and a Custom Persona
- library characters and library books that hold Wildcards
- starting items with effects and Body changes
- a chosen location that is locked or off
- an Opening Action, an Opening Narration and the shipped default opening
- an Opening whose time, weather or key turns a starting trait on, and one that turns a picked trait off, each with a Wildcard pin
- an Opening owner whose Enabled rows hold only under a picked trait, one that a picked trait turns off, and one that needs a picked World Option
- a chosen location with its own Opening that only a picked trait turns on
- a persona with a Self Opening whose Enabled rows need that persona to be played

**Family cases.**

- A start replaces the store once. A subscriber sees no half-started state.
- A slice that holds a leftover value before the start is at its empty value after it.
- A throw while the state is built leaves the stores, run control, the placeholder session and the port untouched.
- An Opening Narration goes to the port with its resolved text, and the input box stays empty. An Opening Action fills the box, and nothing is sent.
- A redraw settles again with the ids of the start and mints none. On a loaded save it changes no trait, item or Body.
- A redraw of the same row gives back the player's own edit. A save from before the stand-in keeps its real text.
- With no Enabled rows or locks in the world, the start and the redraw build the same pool. With them, each builds the pool that today's code builds.

**The shared mapping.** One type-checked list names the slices it gives, so a fold field with no slice fails typecheck or a test. The existing turn-one read, Test Bench, Test Code and bundled-world suites stay green, unchanged.

**Guards must bite.** Put each bug back and watch its case fail: replace before the second fold, mint new ids on a redraw, drop one mapped slice, leave one slice out of the replace, take the log lines from the second fold, drop the location's Openings from the pool.

**Parity (mounted).** The GameViewer suites keep every step and assertion while the code moves. The test render helper keeps its option names and builds the setup value from them. The recording port cannot prove that an Opening Narration waits for the render with the new rolls. The mounted suites prove that.

**Moved cases (Q8).** This is the last step. Each moved case keeps its assertions. Likely ones are the new-game case of the item seed suite, the opening placement cases of the routine gates suite and the start pick cases of the In-Play World suite. The ticket reads every suite that passes setup picks and lists what moved and what stayed. A state-only case found in a suite that passes no picks moves too, such as the start picks of the location gate and lock suites and the Playthrough Seed case. At least one mounted case stays for each of: a start with an Opening Action, a start with an Opening Narration, and a cold load. The mounted recording test stays through this step. The close removes it, and the unmounted table test then writes the recordings as well as reads them. Written that way, all 33 recordings came out byte for byte as before.

**The setup value's tests (Q9).** The Enter World and main menu suites read the start call by argument position today. They change to read fields. They check the same values as before.

**Prior art.** The save actions tests and their shared harness, the turn re-roll actions tests, and the save fixture recordings.

## Differences Found (Q5)

The 2026-12-21 review found these in today's code, each with a test run. The user ruled that the refactor keeps today's behavior for all three. Each is a follow-up after the refactor lands. The [Opening Setup spec](../opening-setup/spec.md) takes up all three.

| # | What the player sees today | Follow-up |
|---|---|---|
| F1 | The first draw does not respect the setup. It can use the Opening of a character whom the setup turned off. It can skip one of a character, location or persona that the setup turned on. A regenerate uses the right list. | Make the start read the setup, as the redraw does. This reopens a choice in World Options ticket 07. Decide then whether the Test Bench follows. |
| F2 | When the drawn Opening turns a trait on or off, the log and the opening text do not show it. A Wildcard value in the opening text can differ from later pages. | Take the log and the text from the final state, together with F1. |
| F3 | The player switches a trait before the first send, then regenerates page one. The switch is undone, while a location change stays. | Keep the switch. Low priority. |

A fourth one was fixed on its own before this effort: a page-one regenerate after a load from inside another game brought back that game's state. Run control now keeps the state before the opening turn only when the loaded save has the same page one. The family must not change that.

## Out of Scope

- The follow-ups F1 to F3.
- The two bugs from the 2026-12-21 review: Test Code leaves some writes out of its report, and the character card reader drops a trait's Body rows.
- The memory follow-up (digests, diaries, embeddings) that still runs in the game view.
- Any change to the draw rules, the opening fold or what the Test Bench shows.
- The save shape, the export shape and the version.

## Further Notes

- Source: the 2026-12-21 architecture review, candidate "New Game start", and its grill (Q1 to Q10).
- The Save Actions spec left this work out by name, as the "New Game Seed" candidate, and moved the opening session and ids into run control ahead of it.
- Line counts come from 44cc8a2d3 and drift as work lands.
