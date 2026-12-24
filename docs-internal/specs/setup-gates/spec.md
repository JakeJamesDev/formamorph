# Spec: Setup Gates

Status: done
Status note: closed 2026-12-23. Tickets 01 to 07, last landing `15e77eee02`. Review clean after ticket 07 closed the one blocking gap. 2 gaps deferred to the backlog. Closed red: `src/components/modals/TextEndpointEditor.test.tsx`, 3 tests that fail only where `.env.local` sets its own endpoint, and that this effort did not touch.
Spec session: setup-gates — spec

One module answers what every gate reads before turn one. Enter World, a new game, the Test Bench, World Doctor and the editor previews all ask it, so they agree on which traits, characters and Starting Locations are open.

This spec comes from the architecture review of 2026-12-23, candidate 1.

## Problem Statement

Seven places work out what a new game starts with. Each one lists the inputs by hand, and the lists differ. A script or a read of the source showed each case below on 2026-12-23, at 72bbd4784.

- **A start that needs a starting item is never offered.** The player starts with a Lantern. The Cellar is a Starting Location that needs the Lantern. Enter World does not list the Cellar, and a new game that asks for it starts somewhere else. A start that needs the player to *not* own the Lantern is never offered either, even to a player without one. *(Run.)*
- **A default trait that needs a starting item is never preselected.** Enter World and Quick Start read no starting items when they pick the defaults. This holds for "owns" and "does not own". A snapshot Preset does read them, so it picks a trait that a fresh setup leaves off. *(Run.)*
- **A persona's own start is judged under the previous persona.** A start that only Mira can use is not preselected when the player picks Mira. A start that is closed only to Mira is preselected, and the game then starts somewhere else. *(Run.)*
- **A picked start can close without a word.** The player picks a start, then changes a trait or an Option that closes it. The start leaves the list, no row is selected, and the game starts somewhere else. *(Run at the function level, read in the screen.)*
- **A library character's trait that needs an item or a World Option stays off.** The player holds the item, and the trait is still off when the game starts and in play. The library character joins the world without the world's items and Options, so the Condition loses its target. *(Run for the join, reported by ticket 01's new row for the game.)*
- **The Test Bench does not check the gates of world default traits.** It keeps every one on, whatever the trait needs. In Emberwatch it keeps Lucky Step on for both world personas, and Enter World does not. *(Run.)*
- **The Test Bench ignores Default Time and Default Weather for a character's own default traits.** The world starts at Night and the trait needs Night. Enter World picks it. The Test Bench does not. *(Run for time, read for weather.)*
- **The Test Bench ignores starting items when it builds the cast.** A character that needs a starting item is on in the game and off in the Test Bench. *(Run.)*
- **The Test Bench offers starts that no player can get.** It lists a locked Starting Location and opens on it when picked. The game skips it. *(Run.)*
- **The Test Bench hides a start that is off, with no reason.** *(Run.)*
- **The AI Context tab shows gated stats as on.** A stat that needs a starting item or a time of day is on there, also when the Condition fails. The game and the Opening tab turn it off. *(Run.)*
- **World Doctor reads no starting items or Default Time.** It reports a default trait as off when one of these opens it, and misses one that they close. Its finding for a trait group that starts below its minimum has the same fault. *(Run. Ticket 05 showed that it already read Default Weather.)*

The source of the v3.12.0 release has the starting-item, default-trait and start-list faults. The lists keep drifting: a fix of 2026-12-14 added time and weather to one list and missed another.

## Solution

The player and the author see one answer.

- A Starting Location, character or trait that needs a starting item is open when the player starts with that item.
- The Test Bench starts from the same traits, characters and starts as a new game.
- A start the player picked is never replaced without a word.
- The Test Bench lists every flagged start. One that the game skips is disabled and says why.
- World Doctor's report on default traits matches what a new game does.

The next input that a gate can read is added in one place, and every reader gets it.

## Rulings

| # | Ruling |
|---|---|
| Q1 | All seven readers use one module: the Opening fold, the setup stats, the start gates for locations, characters and Routines, Enter World's trait gates, Enter World's placeholder pins, the Test Bench's default picks, and World Doctor's check for default traits that are off. |
| Q2 | An equipped starting item counts as worn at setup, also when the player fails the item's own requirement and the game then starts with it carried. Bodies and Equipment Q51 stands. |
| Q3 | The Test Bench shows a locked Starting Location as locked. It does not leave it out. |
| Q4 | The module and the concept are called **Setup Gates**. |
| Q5 | A locked start is listed but disabled in the Test Bench, with its lock line. The "one of N starts" count leaves it out. |
| Q6 | A Starting Location that its Enabled gate turns off gets the same row as a locked one. |
| Q7 | The faults are fixed as each reader moves to the module. There is no separate patch first. |
| Q8 | The tests extend the existing table of new-game setups. Each row must agree across Enter World, a new game and the Test Bench. |
| Q9 | A persona pick reads the open starts under the new persona and that persona's default picks. This holds for a click, Quick Start and a Preset. |
| Q10 | When a picked start closes, Enter World shows Random as selected and the game starts at random. The pick returns if the start opens again. |
| Q11 | The Test Bench answers item, time and weather Conditions on stats from Setup Gates, so its AI Context tab follows the game. This narrows the Modifier Sentences rule that a Condition a lens cannot answer holds. The rule stays for readers that still cannot answer. |

Q9 to Q11 come from the review of 2026-12-23.

**Derived, not asked.** These follow from the rulings, from earlier rulings, or from what the code does today.

- **D1.** The stat effects of starting items do not count at setup (Option Stat Rows Q31). Traits that a starting item grants do not count either, as today. The *gates* inside the setup stats do read the starting items, such as a stat whose Enabled gate needs one.
- **D2.** The start picks the Starting Location first, under the world's Default Time and Default Weather. The Opening is drawn after that (Opening Setup D1). Setup Gates read no Drawn Opening in a new game. The Test Bench can give the one the author picked, as today. World Doctor reads none, because its report is about the world and not about a Bench pick.
- **D3.** Enter World still hides locked starts (World Options Q55).
- **D4.** When every flagged start is closed, the game still starts somewhere (World Options Q52, Q55). The Test Bench shows what the game would use as usable. See "The Test Bench start list".
- **D5.** Editor previews and the Present row of a code hover card place characters by the same Setup Gates, so they read starting items too. This narrows Option Stat Rows Q31, which kept authored starts for code hover cards. The Requires text keeps them.
- **D6.** A game whose setup was not recorded redraws page one from its current picks, as today. Its Routine picks read the starting items, because they describe the start.
- **D7.** The Opening fold keeps its own later steps: it checks equip requirements, settles item effects, applies the player's early switches, and settles again for the Drawn Opening. It takes only its starting facts from Setup Gates. So the cast on page one can differ from Setup Gates when an equip fails, an item changes a stat or grants a trait, or the Drawn Opening sets another time or weather.
- **D8.** When a persona pick meets a start the player picked by hand (Q9, Q10):
  - The new persona lists the start and it is open: it stays, as today.
  - The new persona lists the start but a gate closes it: Enter World shows Random and keeps the pick, also when the pick was already closed. The persona's own start does not replace it.
  - The new persona does not list the start at all, because it belonged to the previous persona: the persona's own open start replaces it, else Random. The pick is forgotten, as today.
  - A start that was only preselected gives way to the new persona's own open start. An own start that is closed counts as none. A trait or Option that closes a preselected start shows Random, and the start returns when it opens.
  - Enter World lists the Starting Location category only when more than one start is open. When a picked start closes and leaves fewer, the category stays, with Random selected. It then stays until the player leaves Enter World, so a click in it or beside it never removes it.
  - A Preset's persona row follows the same rule. Its match and its notice compare the start that the screen shows.
- **D9.** The Authoring Tour's picked trait stays on, also when its own requirement fails, because the step shows that trait. The other default picks are those that Enter World leaves after a player switches that trait on.
- **D10.** An editor preview takes its default traits and stats from Setup Gates as well as its cast, under the persona and Option values its caller gives. A caller that passes its own traits, stats or placement keeps them. A code hover card changes only its Present row (D5).
- **D11.** A library persona loads after the pick. Q9 holds for it too, so the start preselection runs again when that persona joins the cast, once per pick. D8 still decides what happens to a hand pick. From the close review of 2026-12-23, ticket 07.

## User Stories

### Players

1. As a player, I want a Starting Location that needs an item I start with to be listed, so that I can begin there.
2. As a player, I want the game to start at the location I picked, so that my pick is not replaced without a word.
3. As a player, I want a Starting Location that needs me to not own something I start with to stay hidden, so that the list is true.
4. As a player, I want a Random start to include starts that my starting items open, so that Random covers every real start.
5. As a player, I want a start that needs a worn item to be open when I start with it equipped, so that the setup matches what I see on my character.
6. As a player, I want my persona's own starting items to count, so that changing persona changes the starts and traits I am offered.
7. As a player, I want starting items that a World Option changes to count, so that my Options and my starts agree.
8. As a player who adds a library character, I want that character's traits and items to count the same way everywhere, so that the setup does not contradict the game.
9. As a player, I want a Preset to apply its location row when my starting items open that location, so that the Preset does what it says.
10. As a player, I want the placeholder text on Enter World to match page one, so that a name does not change when the game starts, unless a starting item's effect, the Drawn Opening or a Random start changes it.
11. As a player, I want Quick Start and Enter World to reach the same start for the same setup, so that the shortcut is safe.
12. As a player, I want Enter World to answer each click as fast as it does now, so that a large world stays usable.
13. As a player, I want a default trait that my starting items open to be preselected, so that I start as the author intended.
14. As a player, I want a persona's own start to be preselected when it is open to that persona, so that picking the persona is enough.
15. As a player whose picked start closes after a later change, I want to see Random selected, so that I know the pick is off, and I want the pick back if the start opens again.

### Authors

16. As an author, I want the Test Bench to pick the same default traits as a new game at my Default Time, so that I can trust its Opening.
17. As an author, I want the Test Bench to read my starting items, so that a character who needs one is in the cast I test.
18. As an author, I want the Test Bench to list a locked Starting Location as disabled, so that I know it exists and cannot be used.
19. As an author, I want the disabled row to show the Condition that fails, so that I know which one to fix.
20. As an author, I want a Starting Location that is off to show the same kind of row, so that I do not search for a start that vanished.
21. As an author, I want the count of starts to include only the usable ones, so that it matches the real odds.
22. As an author, I want a start to become usable in the Test Bench when I change the lens persona or a World Option that opens it, so that I can test each setup.
23. As an author, I want the Test Bench to move to a usable start when the one I picked closes, so that it never shows an opening no player can get.
24. As an author whose only start is closed, I want the Test Bench to show the start the game falls back to, so that I see what players get.
25. As an author, I want World Doctor to stay quiet about a default trait that a starting item opens, so that I do not fix something that works.
26. As an author, I want World Doctor to report a default trait that a starting item closes, so that I find a trait no player starts with.
27. As an author, I want the AI Context, Skills and Opening tabs to agree on default traits, stats, open starts and cast for the same picks, so that they do not contradict each other.
28. As an author, I want previews and code hover cards to place characters as the game does, so that a character who needs a starting item appears.
29. As an author, I want a stat whose Enabled gate needs a starting item to be on at setup, so that a trait that reads the stat behaves as in the game.

### Maintainers

30. As a maintainer, I want one place that lists what a gate reads at setup, so that a new input reaches every reader at once.
31. As a maintainer, I want a test that fails when two readers disagree, so that drift is found before a release.
32. As a maintainer, I want a caller that leaves out a needed input to fail the typecheck, so that no reader silently reads less.

## Implementation Decisions

### The module

- **Setup Gates** is one pure module. It is in-process and needs no adapter.
- A caller gives it two things: the **world**, and the **setup**. The setup holds the persona, the World Option values, the library cast and, for the Test Bench only, the picked Opening.
- It answers four questions about them:
  1. what the gates read under a given set of trait picks;
  2. which picks each owner starts with by default;
  3. what the In-Play World is at the start: who is on, where, under which Routine, and which places can be entered;
  4. for each Starting Location, whether it is open, and why not when it is closed.
- Every world input that a gate can read is a required key, including the ones that may be empty. A caller that leaves one out fails the typecheck. The overview key already works this way. A shared helper may fill an absent list with an empty one, but its source type must still declare every key.
- The world keeps one shape for all callers. The current differences between callers in the name of the overview and in how the library cast is passed go away.
- The gates read absent picks as the default picks. The Opening fold still reads absent picks as none. Both are as today.
- The setup stats move inside the module. Nothing else imports them.
- Answers are kept per world object and setup, with the same small limit as Enter World's today. The library cast counts by object identity, so an edited copy with the same id gets a new answer. Enter World and the Test Bench put the world into the shared shape once per world change, with empty lists for what the world leaves out. A new game asks once per start and needs no kept answer.
- A library persona or character joins the world with the world's items and Options, in Enter World, at the start and in play. Both are required keys of that join. Play is included because a trait that is on at setup must not turn off on the next page. This does not change what else play reads.
- A world with no gates keeps its cheap path: no stats and no starting items are built.

### The readers

- **Enter World** keeps what a pick, a cascade, a Preset and a short group do to the draft. It asks Setup Gates for the gates and the defaults, and no longer builds its own gate input. Its open starts and its placeholder pins ask the same setup. Start and Quick Start get their first draft from one pure function, so a test can call it without mounting the screen. That function applies Q9 from the first ticket on, because it cannot read the screen's previous draft.
- **New Game Actions** ask Setup Gates which starts are open and which Routine applies. The random pick and the fallback rule stay where they are.
- **The Opening fold** takes its starting facts from the module: the setup's owners, items, Options, time and weather. See D7. It makes and seats its own starting Item Instances, as today, and passes them in. An answer for passed-in items is not kept. A second settle for a Drawn Opening replaces only the time, the weather and the Drawn Opening.
- **The Test Bench** asks for its default picks, its In-Play World and its start list. All its tabs build the setup from the lens in the same way, and take every default pick from the module, the world's own included. The Opening tab still leaves out the shared Opening pick (Drawn Opening Q22) and keeps its own Starting Location. The Bench has no library cast.
- **World Doctor** settles default traits under the module's setup, once per persona choice and for each of the two sets of gate targets it checks today. The finding for a group below its minimum uses the same result. Its other gate checks keep the authored starts.
- **Preset checks, previews and code hover cards** use the same module with the setup they already have.
- The old entry points are deleted with their last reader. No pass-through stays behind.

### The Test Bench start list

- The list shows every Starting Location, plus the persona's own starts, as Enter World does. When no location is flagged and the persona has no start of its own, it shows every location.
- A row is usable when it is open. If no row is open, the list follows the game's fallback. When some location is flagged, the first open location joins as an extra usable row. When none is flagged, every open location joins, because the game then draws from all of them. When no location is open at all, every start the game draws from is usable.
- The count is the number of usable rows. It says how many places a new game can start at, and makes no claim about chance. A new game does not draw a persona's own start at random unless that start is flagged, and a player can pick a start.
- The select shows when the list has more than one row, also when only one row is usable, so that each reason can be read.
- A closed row uses the disabled state that the select control already has. This adds no new visual pattern.
- The reason is the Condition that fails, not the author's Locked text. It shows Conditions that are hidden from players, because the reader is the author. If the failing gate is on a parent location, the line names the parent. A start that is both off and locked shows why it is off, also when the off gate is on a parent. Within each kind, the start's own gate comes first, then the nearest parent's.
- The Bench opens on the author's pick if it is usable, then on the persona's own start if it is usable, then on the first usable row. A pick that closes is kept, and it returns when the start opens again.
- The words on the row are written from the Writing Guide in the ticket that builds it.

### Order of work

- The module lands first, with Enter World and the start gates on it. This fixes the player faults, Q9 and Q10 included.
- A reader that has not moved yet keeps its behavior exactly, also where it shares code with the module.
- The Test Bench, with Q11, World Doctor and the Opening fold can follow in any order after that.
- No world or save file changes shape. The version does not change.

## Testing Decisions

- A good test here sets up a world and asks what the player or the author gets. It does not check which function was called or what a gate input object holds.
- **The one seam is the existing table of new-game setups.** It runs a real new game over real stores with nothing mounted. New rows cover:
  - a start, a character and a trait that each need an owned starting item, and the "does not own" form of each, both with and without the item;
  - a start that needs a worn item, with the item's own requirement met and not met (Q2);
  - a Default Time and a Default Weather that open a default trait;
  - a locked start, a start that is off, a start under a locked parent and under a parent that is off, and worlds where every flagged start is closed, every location is closed, and no location is flagged;
  - a persona whose own start is open only to them, and one whose own start is closed only to them;
  - a persona and a World Option that each change the starting items;
  - a library persona and an added library character with a gated trait, for Enter World and the game only;
  - a stat whose Enabled gate needs a starting item.
- Each row states its expected default picks, open starts and cast by hand. Enter World and the Test Bench are each compared to them. A new game is then started with those picks at each open start. It must keep the picks, start there and have that cast. A row where D7 makes the game differ states the game's own result.
- The Enter World screen gets mounted cases for a starting item that opens a default trait, a start and a placeholder pin, for Quick Start with the same world, and for a picked start that a later change closes and then opens again.
- Prior art: the test that compares the Test Bench's Opening Pool to a new game over the same table. It must loop over usable starts only, and pass a row's Options to both sides.
- Direct tests on Setup Gates cover only what that seam cannot reach, such as the reason for a closed start.
- World Doctor's default-trait check gets a case for a starting item, and one for Default Time, that opens a trait and one that closes it. The group finding gets one case.
- The AI Context tab gets a case for a stat that needs a starting item and one that needs a time of day.
- The Test Bench's start list gets a rendered test: a closed row is disabled, shows its reason, and is not counted.
- Each fault in the Problem Statement gets a test that was seen to fail before its fix.
- The recorded results of the existing setups must not change. A change in one is a finding, not a new recording.
- Tests that check only a deleted list are removed. Tests that check behavior through an old entry point move to the module.
- The ticket that moves Enter World measures one trait click in a large world before and after, and reports both numbers.

## Out of Scope

- The gate read for the turn on screen, in play and on a past page (candidate 2 of the review).
- Counting the stat effects or granted traits of starting items at setup (D1).
- Checking equip requirements at setup (Q2).
- Drawing the Opening before the Starting Location is picked (D2).
- Enter World's own display of locked starts (D3).
- Library characters in the Test Bench.
- The random start of an editor preview that has no start given, and the sample start of an authoring run. Both ignore gates today.
- Script test runs, which start with no default traits.
- The Test Bench's lens location in the tabs other than Opening. The author picks it, and it ignores gates.
- Adding a library entity to a world in the editor or from the library. That join also leaves out the world's items and Options, so the world stores the Condition without its target. Ticket 01 found it. The triage confirmed it by a run, and found that a library update also blanks a copy that was correct. Commit `99df565b8` fixed it outside this spec.
- Restored autosaves that Autosaves Kept deletes. The same review found this, and it needs its own ruling.

## Further Notes

- `GLOSSARY.md` holds the term **Setup Gates**.
- No bundled world has an item gate, so the item fixes change none of them. Emberwatch does change in the Test Bench: Lucky Step goes off for its two world personas, as it already does in Enter World.
- The Opening code changed often in December 2026. A ticket that touches it checks for parallel sessions first.
