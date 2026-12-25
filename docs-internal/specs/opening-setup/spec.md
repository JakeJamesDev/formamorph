# Spec: The Opening Follows the Setup

Status: done
Status note: Closed 2026-12-22. Tickets 01 to 08, last landing b586f3883. Review: spec text corrected; persona items on a regenerate fixed in 58e9dca33 and the Test Bench's cast in f8c178b61; 4 gaps and 147 mutant survivors deferred to the backlog. Lint green; the full test run was red on 4 files outside this spec, and none of them reproduced alone.
Spec session: opening-setup — spec

The first Opening of a new game, its text, its log lines and the cast's places all follow the player's setup and the Opening that was drawn. Regenerate on page one gives the same result, also after a load.

This spec takes up follow-ups F1, F2 and F3 of the [New Game Actions spec](../new-game-actions/spec.md).

## Problem Statement

A new game draws its Opening before the player's setup counts. Each case below was run on 2026-12-22 at 1ba80f042.

- **Wrong owners draw.** An entity that the setup turned off can still open the game. An entity, a location or a persona that the setup turned on is skipped. A played persona with a gate loses its own Self Opening.
- **An Opening can contradict itself.** At the default morning, an entity that is on only at night never draws its Night Opening. An entity that is on only in the morning does draw a Night Opening, and is then off on page one.
- **Regenerate draws from a different list.** It reads the game as page one left it. When page one lowers a stat, an entity that needs that stat drops off the list. An entity that needs Opening 1 joins the list only when the player regenerates from Opening 1.
- **The text can be wrong.** An Opening can turn on a trait that pins a Wildcard. The start showed "Sea calm" and every later page read "stormy". Regenerate shows the value of the Opening it replaced.
- **The log can be wrong.** It lists the traits the setup gave. It misses a trait the Opening turns on, and lists one the Opening turns off. Regenerate never writes these lines again.
- **Everyone stands where they are at 8 AM.** The start ignores the world's Default Time and the Opening's Time. A patron who comes to the harbor at night never greets the player there, even in a Night world. A guard who leaves the harbor at night still does. A regenerate into a Night Opening moves the clock to 20:00 and moves nobody.
- **A trait switch is lost.** The player switches a trait off before the first send, then regenerates page one. The trait is on again.
- **A loaded game behaves differently.** A regenerate on a loaded page one never settles the traits again.

The Test Bench already applies the setup, so its Opening Pool can differ from what a new game draws.

## Solution

The player sets up a game, and the setup counts from the first moment.

- Each Opening is judged as if it had been drawn. Its owner must be on, and at the starting location, under the setup and that Opening's own Time and Weather.
- Page one, the log, the traits and the cast's places all match the Opening that was drawn.
- Regenerate on page one uses the same list and gives the result a first draw of that Opening would give. It keeps the traits, persona, World Options and location that the player changed before the first send.
- A saved game remembers its setup, so a loaded page one regenerates like a live one.
- The Test Bench and the editor's Openings tab show the same rules to the author.

## Rulings

| # | Ruling |
|---|---|
| Q1 | The setup counts in the first draw. Each Opening is judged as if it was drawn, with its own Time, Weather and Opening Conditions. The Test Bench's Opening Pool follows the same rule. |
| Q2 | Regenerate uses the same list as the first draw. Nothing page one did changes the list. |
| Q3 | The Opening's text reads the traits that the drawn Opening leaves on, at the start and on a regenerate. |
| Q4 | The starting log lines come from the final traits. A regenerate writes them again. |
| Q5 | The start places everyone by the hour the story starts at, not by 8 AM. |
| Q6 | The save stores the setup picks. A save without them uses its current state. |
| Q7 | A trait the player switched before the first send stays switched on a regenerate, for the traits and for the list. |
| Q8 | A regenerate places everyone again for the new Opening's hour. Each entity keeps the Start already rolled. |
| Q9 | A loaded save with stored picks regenerates exactly like a live game: traits, stats, items, text, places and starting log lines. This replaces the part of Q4 that kept a loaded save's log. |
| Q10 | The Openings tab's badge and chances read the schedule at each Opening's start hour. They do not read Enabled gates, which depend on the setup. |
| Q11 | Tests use existing seams only. |
| Q12 | A page-one regenerate brings back the persona that page one was sent with, also when the player switched after it. |
| Q13 | A starting location that is on only at another hour is not picked. This is a documented limit of D1. |
| Q14 | The Test Bench keeps the first Start of an entity with several, and says so. Its chances can differ from the game's for such an entity, and for one that wanders at the start. |
| Q15 | Test Code's clock starts at the world's Default Time, like the places. |

Q12 to Q15 come from the review of 2026-12-22.

Q1 replaces the World Options ticket 07 note that the opening draw reads gates "against the state before the seed". Q5 and Q1 replace the ticket 08 note that an entity whose start is off at the opening stands there unseen.

**Derived, not asked.** These follow from the rulings. The spec session told the user about each one.

- **D1.** The start still picks the starting location first, from the setup and the world's Default Time and Default Weather. No Opening is drawn at that point. So a night market in a morning world is never picked, even when it has a Night Opening (Q13). A world whose only starting location is off still starts there, as today.
- **D2.** When neither the Opening nor the world sets a Time, the hour is 8 AM. The AI can then set the hour on page one, and the step that places the cast again for it stays as it is.
- **D3.** Q7 covers a persona switch and a World Option change before the first send too. A location change already stays.
- **D4.** The Sample Placement reads the world's Default Time. Without this, Q5 would make the Test Bench disagree with the game.
- **D5.** At Game Start scripts run again when a loaded page one regenerates. Q9 requires it, because a live game runs them again. A script that asks the player a question asks it again.

## User Stories

### Setup and the first draw

1. As a player, I want a character that my setup turned off to never open the game, so that the story starts with someone who is in it.
2. As a player, I want a character that my setup turned on to be able to open the game, so that my choice shows from page one.
3. As a player, I want a location that my setup turned on to bring its own Openings when I start there, so that the start fits the place.
4. As a player who plays a persona with Self Openings, I want one of them to draw every time, so that a gate on my persona never hides its start.
5. As a player, I want an Opening to draw only if its owner is still on after it starts, so that the character who greets me does not vanish.
6. As a player, I want a night-only character to open the game with a Night Opening, so that I can meet them first.
7. As a player who added library characters, I want their Openings to follow the same rules, so that no draw works in a special way.
8. As a player, I want the default Opening when nothing else can draw, so that a game always starts.

### Text and log

9. As a player, I want page one to show the same Wildcard values as every later page, so that names and details stay the same.
10. As a player, I want the log to list the traits I really start with, so that I can trust it.
11. As a player, I want the log to leave out a trait that the Opening turned off, so that it does not contradict my trait list.

### Places

12. As a player who starts at night, I want people to be where they are at night, so that the first scene fits the hour.
13. As a player, I want a character to greet me only if the schedule puts them there at that hour, so that the scene makes sense.
14. As a player, I want a character who follows me from the start to stand with me, so that a new rule for hours does not separate us.

### Regenerate on page one

15. As a player, I want Regenerate to offer every Opening the first draw could give, so that I can see them all.
16. As a player, I want the list to ignore what page one changed, so that it does not depend on luck.
17. As a player, I want the traits, stats and items to match the new Opening, so that nothing is left from the replaced one.
18. As a player, I want the text to read the new Opening's values, so that page one is right after a regenerate too.
19. As a player, I want the starting log lines to match the new Opening, so that the log stays right.
20. As a player, I want everyone to move to their place for the new hour, so that a Night Opening shows a night scene.
21. As a player, I want a character with several Starts to keep the one already rolled, so that a regenerate does not change who they are in this game.
22. As a player, I want a trait I switched off before my first action to stay off, so that a regenerate respects my choice.
23. As a player, I want the persona, World Option and location I changed before my first action to stay changed, for the same reason.
24. As a player, I want log lines from before my first action to stay, so that a regenerate does not erase what I did.
25. As a player, I want my own edit of an Opening Action back when the same Opening returns, as today.
26. As a player, I want a world with one Opening Narration to keep its page one on a regenerate, as today.
27. As a player who switched persona after page one, I want a regenerate to bring back the persona I started with, so that page one fits together.
28. As a player, I want to regenerate, switch a trait, send and regenerate again, and keep that switch too, so that it works every time.

### Saves

29. As a player, I want a loaded page one to regenerate like a live one, so that saving costs me nothing.
30. As a player, I want what a world's At Game Start script gave me to be there after a loaded page one regenerates, so that I lose nothing.
31. As a player, I want this to work after I close the game, and after I roll a longer story back to page one, so that it does not depend on the session.
32. As a player with an older save, I want it to load and regenerate without an error, so that an update never breaks my story.
33. As a player with an older save, I want its traits, items, places and log left alone on a regenerate, so that the game does not guess.
34. As a player whose world was edited after I saved, I want page one to regenerate without an error, so that an edit does not break my save.
35. As a player, I want a save to stay about the same size, so that storage does not fill up.

### Authors

36. As an author, I want an Opening to follow its owner's Enabled gate, so that I can tie a start to a World Option or a trait.
37. As an author, I want to give a night character a Night Opening and know that it draws, so that I do not need a workaround.
38. As an author, I want the Test Bench's Opening Pool to list what a new game draws for the placement it shows, so that I can check my Openings.
39. As an author, I want the Test Bench to say that it uses the first Start, so that I know when its chances differ from the game's.
40. As an author, I want the Test Bench to show an Opening's text with the traits that Opening turns on, so that I can check my Pins.
41. As an author, I want the **No Starting Location** badge only on Openings that can never draw, so that I do not fix something that works.
42. As an author of a world with one starting location, I want a chance to show a dash when the schedule takes the entity away at that hour, so that I notice it.
43. As an author, I want previews and Test Code to place the cast by the world's Default Time, so that they match the game.
44. As an author, I want Test Code's clock to start at the same hour as the places, so that a script reads night when the cast is in its night places.
45. As an author of a world with no gates, no schedules and no set times, I want nothing to change, so that my world plays as before.

### Us

46. As a developer, I want one function to build the start under a given Opening, so that the start and the regenerate cannot drift apart.
47. As a developer, I want one Opening pool in place of two, so that a rule changes in one place.
48. As a developer, I want a loaded page one and a live one to run the same code, so that one test covers both.

## Implementation Decisions

### The start under a row

The New Game Actions family gets one internal builder: **the start under a row**. It gives the opening fold, the cast's places, the opening pins, the resolved text and the starting log lines. All of them come from that one row's state. It takes:

- the setup and the persona
- the player's switches from before the first send, which a new game does not have
- the Playthrough Seed
- the starting location, and the location the player is at now
- an Opening, or no Opening

**The trait lines of the starting log** (Q4) list the traits that are on at the end of the fold, in authored order. First come the global traits: picked, Always On, or turned on by a gate. Then come the played entity's own traits that change a global stat. A Hidden trait gets no line. The played entity's other traits, and every trait of another entity, stay out, as today. When a starting item switched the trait on, the item's own line names it, and the trait gets no second line. An item's trait line stays only when it matches the state at the end of the fold. A gate's own switch lines stay out. (Ticket 02 questions.)

The start then runs in this order:

1. Make the Playthrough Seed. Today the start makes it last.
2. Fold the setup under the world's defaults, with no Opening drawn. Pick the starting location from it (D1).
3. Build the Opening pool. Judge each row under the start of that row.
4. Draw one row by weight.
5. Build the state from the start under the drawn row. Replace the store once, as today.

Every fold replays the ids of the first one, so items keep one id across folds. The build still writes nothing until the state is whole. A throw still changes nothing.

### Judging a row

One pool serves the start, the regenerate, the cue and the Test Bench. The two pools of ADR-0026 become one. A row joins when its owner passes, under the start of that row:

| Owner | Passes when |
|---|---|
| The world | Always |
| The starting location | It is on |
| An entity, Others Opening | It is on, and stands at the starting location at the row's hour |
| The played persona or the Custom Persona entity, Self Opening | Always. No gate turns the played entity off. |
| An added library character | It is on |

- The order of the pool does not change: Self Openings, then added characters, then the rest. Each step looks at the rows that passed.
- "No authored Opening anywhere plays the default" reads the authored world, not the gates. A gate that turns every owner off must not change that rule.
- An empty pool plays the default Opening, under the world's defaults and with no Drawn Opening.
- **A starting location that is off** (the D1 fallback, or a gate under the row's hour) fails its own rows. The rule that keeps the player's location on in play does not count here. It does count for placement, because the player stands there. So the world's rows and the rows of an entity that stands there can still draw. (Ticket 02 question.)

**Cost.** Rows with the same start hour, Weather and Drawn Opening reading share one fold. The Drawn Opening counts only in a world that has an Opening Condition. On the bundled worlds one fold takes 0.2 to 9 ms, and a whole start 3 to 29 ms, so no cache outlives the draw. In a world with an Opening Condition, each Opening needs its own fold. On Emberwatch, 40 folds take about 170 to 200 ms.

### Places

- The start hour comes from the drawn row, else the world's Default Time, else 8 AM (D2).
- Placement reads the gates of the same start: the applying Routine, the entities that are off, and the locations that are off.
- **A Unique entity's Start comes from the Playthrough Seed** (Q8). For each entity and Routine, every authored Start gets a score. The score comes from the seed, the entity, the Routine, the Start and the Start's weight. The best score wins, so each Start wins as often as its weight says.
  - When the winner's location is off under a row, the next best Start stands in. The winner returns when its location is on again.
  - The position state cannot do this. It drops a roll whose location is off, and the engine then rolls again.
- **A Wander row's first place comes from the seed too.** Its key is the seed, the entity, the Routine, the Start and the hour. Without the Start in the key, a whole Generic crowd would pick one place. As in play today, a pick happens only when the row's list does not hold the Start's place. A body whose Start is on the list stays there. (Ticket 04 question.)
- **Every placement at the start and on a regenerate begins from an empty book.** The engine reads any kept position as "not a new game". Begins Following then does not start, and an entity at the player's place stays there when the hour changes.
- Rows are judged with the player at the starting location. The places that are written have the player at the location they are at now.
- A follower stands where the player stands.
- Play after the start keeps its own random source and its kept rolls, as today. So does the step that places the cast again after the AI sets the hour.
- The Sample Placement takes the start hour and the locations that are off (D4). It leaves those locations out, as play does. The Test Bench gives it the row's hour. Every other reader gives it the Default Time, with one exception: the fallback for a save with no stored opening placement stays at 8 AM, because that game opened at 8 AM.
- Test Code's clock on turn one starts at the Default Time (Q15). So does every other authored run that places with the Sample Placement. A run over a live playthrough keeps the live clock. (Ticket 06 question.) When such a playthrough has nobody placed, the run places the cast at the Default Time and still keeps the live clock. (Ticket 06 landing.)

### The regenerate

A regenerate of page one has three steps. A live game and a loaded one run the same code.

1. Judge and draw from the opening record. Nothing reads the live state, which is still page one's.
2. Restore `before`: the state and its persona (Q12).
3. Write the start under the new row over it.

- **It writes** the settled slices, the hour, the Weather and the Drawn Opening, as today. It now also writes the positions, the Unique and Generic states, the opening placement and the starting log lines. The player's Hides stay as `before` has them.
- **The setup it reads** is `setup` with every change the player made before the send: traits, persona and World Options (Q7, D3). The persona and the World Options come from `before`.
- **The player's trait switches** are the difference between `before` and the start under the row that was drawn then, which the save's Drawn Opening names. When that Opening is gone from the world, the start under no Opening stands in. A trait the player disabled is switched off. A held trait that the start did not give is switched on. Owned traits work the same way. A trait that a gate turned off is not a player's switch when the start holds it too. The gates decide it again under the new row. When the start does not hold it at all, the player switched it on and a gate then turned it off, so it is a switch-on. (Ticket 05 question.)
- **How the switches apply.** They run no scripts and write no log lines. The line that the switch wrote in play stays, so a switched-on trait gets no starting line. A switch-on joins the new start as a held trait and retires its exclusive siblings. The settle then decides it, as for a setup pick: a closed gate leaves it held and off, and it returns when the gate opens. A switch-off stays off, also when a gate opens later. (Ticket 05 question.)
- A trait without Player Can Toggle that a script switched before the send is not kept, like a stat that such a script wrote. (Ticket 05 question.)
- **The default traits of a switched persona** are part of the start. In play, the switch gave them to a persona played for the first time, and `setup` has no picks for that owner. The start takes the authored defaults that `before` holds, with or without Player Can Toggle. It does not pick the defaults again, because that could bring back one that the player removed at setup. (Ticket 05 question.)
- **Each persona's start is given once,** and a regenerate neither loses nor repeats it. The start is the starting items and the default traits. A persona that had its start before the first send keeps it, also when the player has switched away from it. Its items stay with its entity, as the switch left them, and its traits are the ones that `before` holds. A current persona that stays because page one's persona is gone gets its start as a first switch gives it, unless `before` lists it. (Close review 2026-12-22; ticket 08.)
- **Which items a persona switch keeps apart.** Only the items that the setup gives the player or a persona. Each of them exists once after the regenerate. When a switch before the first send left such an item with a persona who is no longer played, it stays with that persona. This includes an item that the world gives the player at the start. Every other item is settled from the setup: one that starts at a location or with a cast entity goes back there, and one that the player gained is gone. An item's effects follow its holder. One limit: the state cannot say whether a cast entity that can be a persona was ever played. So an item that the world gives the player stays with such an entity when `before` shows it there, also when the player moved it by hand. On an entity that cannot be a persona, it goes back to the player. A second limit: when a persona played in between picked up an item that the start also gives another persona, one unit can go to the wrong one of the two. The count stays right. (Ticket 08 questions; close review 2026-12-22.)
- **When page one's persona is gone,** the items that the world gives the player go to the persona that stays. The state from before page one has no trace of the later switch, and nothing is kept on the persona that left. (Ticket 08 question.)
- **The log.** The start's own lines are replaced. Lines that came after them, before the send, stay. The record's line count follows each redraw.
- **The list** is judged at the starting location the game began in, also when the player moved before the send.
- **The persona.** A library persona may need a read from the library first, and the regenerate waits for it. When the library no longer has that persona, the current persona stays. A world persona that left the world follows the same rule. The list, the text and the log lines read the persona that the regenerate ends with, never the live one.
- **The missing persona is also the current one.** Nothing can settle, because its traits and stats cannot be read. The regenerate restores `before` and keeps its traits, items, places and log. The list and the text then read `before`, as a save without `setup` reads its current state. At Game Start scripts still run. (Ticket 01 landing.)
- **The cue** is judged from the opening record too, once per session. It cannot wait for a library read, so it takes `before`'s persona only when play holds it, else the current one. Before the first send there is no `before`, and `setup` stands in with the current persona and World Options. (Ticket 03 question.)
- **One Opening Narration that can draw** keeps page one (story 26), so the regenerate restores nothing, a switched persona included. (Ticket 01 landing.) Page one stays whenever it was drawn from that Opening, so an author's later edit of its text does not replace it. (Ticket 03 landing.)
- The settle reads the world as it is now, so an author's later edit applies on a regenerate.
- **At Game Start scripts** run on an opening turn whenever the save has a `setup`, live or loaded (D5). A stat re-roll of page one follows the same rule. A save made before the first send now runs them after a load. Today it never does.
- **A new game that opens on a narration as a library persona** waits for the library read before it runs its first scripts, as a regenerate does. (Ticket 01 landing.)
- The redraw still answers its text before anything is written. The text comes from the start under the new row.

### The save

A save gains one optional field, the **opening record**. In play it is one slice of the Playthrough Store that belongs to the whole save. It replaces three run handles: the new game's picks and ids, the state before the opening turn, and the new-playthrough flag. A run handle could not work, because the save writer never reads run control.

| Part | Holds | Written |
|---|---|---|
| `setup` | Global trait ids, owned trait ids by entity, World Option values, the ids the first fold minted, and how many log lines the start wrote | By a new game's start. A page-one redraw changes only the line count. |
| `before` | The state just before page one was sent, and the persona reference of that moment | At **every** send from an empty history, before the At Game Start scripts |

Rules for the record:

- A rollback, an undo and a regenerate keep both parts. A later send does not change `setup`. A load of an older save never makes one.
- `before` has the shape that an Action List entry already restores from: one state and one persona reference.
- `before` leaves out what a turn restore never brings back: the discovered characters, the suppressed character names, the message history, the player's notes and the Avatar data. The record then holds no copy of a character or an image.
- The added characters, the starting location and the Playthrough Seed come from their own places in the save.
- **On a load,** `before` goes through three steps in this order:
  1. The save migration, with the same state steps as every stored state.
  2. The slices it leaves out are filled from the save's current state.
  3. The fit to the current world, as for every stored state. The fill comes first, because the fit drops the owned traits of a character it cannot see.
- `setup` holds ids only. An id that the world no longer has is skipped.
- The rule that a load keeps the session's own copy of the pre-game state goes away.
- The save keeps writing the opening placement. Version 3.12.0 reads it, and would guess the places without it.
- The record is additive. An older app version ignores it. Saving there drops it, and the save then behaves like an older one. The save type decision list gets its entry.
- **This changes the exported save `.json`.** The world file does not change.

**A save without `setup`** keeps its traits, items, places and log on a regenerate, and runs no At Game Start script. Its list reads its current state and its stored opening placement. Each row is still judged by its own Time, Weather and Opening Conditions. A send from an empty history can give it a `before`, and that does not change these rules.

### The Test Bench

- The Opening Pool uses the family's pool and its per-row judgment, under the bench's persona and World Option values.
- Each row's text reads the state that row leaves (Q3).
- It places the cast with the Sample Placement at the row's hour, without the locations that are off.
- It keeps the first Start and the first Wander place (Q14). Its help and the wiki say that the chances can differ from the game's for an entity with several Starts or a wandering start. The help shows only when the game can place an entity with an Others Opening where the bench does not. That is a Unique entity that can roll a later Start, or a Wander pick between several places at the hour of one of its own Openings. (Ticket 06 question.)

### The Openings tab

- For each Others Opening of an entity, the tab asks whether the entity can be at a start at that row's hour. It looks at every Routine and every Start, because gates and rolls depend on the game. For a Unique entity, a Start with weight 0 does not count when another Start in its Routine has weight, because the game never rolls it. (Ticket 07 question.)
- **No Starting Location** shows on an entity when none of its Others Openings can pass. The badge keeps its name. Its hint on an entity now names the start of the openings, because the entity can be at a starting location at another hour. (Ticket 07 question.)
- With one starting location, a row that cannot pass shows a dash and leaves the pool. The other chances add up to 100%.
- With several starting locations, every Others row already shows a dash, and that stays. No badge per row is added.
- The note that a start plays the default Opening uses the same pool, judged at each row's hour.
- Location and Self Openings do not change.

### Documents that change with the code

- **ADR-0026** gets a dated amendment: one pool, the start under a row, and the opening record. Its points on naming the fold, on two Opening pools and on a loaded save that settles nothing again no longer hold.
- **Glossary:** *Sample Placement* (reads the Default Time), *Starting Location* (at the start hour), *New Game Actions*, *At Game Start* (it no longer says that a loaded save never runs it). The opening record gets an entry.
- **Wiki:** Openings (who draws, start time, chances, regenerate, the limit in Q13), Entities (how a game opens, regenerating page one), World Editor Entities (give an entity an Opening), Test Bench (the placement lines, Opening and Q14), Scripts Guide (At Game Start after a load, and Test Code's clock if it is named), Saves and Backup if it lists what a save keeps.
- **Changelog:** one entry per visible change, written for players and authors.

## Testing Decisions

A good test starts a game or regenerates one, then reads what the player would see: the stores, the box and the send. It does not read the builder's parts. No production mechanic is switched off to make a case pass.

**Seams (Q11).** All exist today.

| Seam | What it proves |
|---|---|
| The New Game Actions over real stores, with no view | The first draw, the text, the log, the places, the regenerate |
| The same, with a save and a load through the real codec between start and regenerate | Q6 and Q9 |
| The unmounted turn-actions fixture, with its stub redraw replaced by the real one over the same stores | The send, `before`, its restore, the persona, At Game Start, and the changes from before the send (Q7, Q12, D3, D5) |
| The Test Bench's opening build | Q1 for the author |
| The Openings tab's view function | Q10 |
| The existing mounted page-one regenerate suites | The wiring. No new mounted suite. |

**The main test: parity.** For each setup in the shared table, draw each row that can draw in two ways: as the first draw, and by a regenerate from another row. The two states must be equal, apart from the list of Openings already shown. Run it live, and through a save and a load. Both ways use one Playthrough Seed. Then send page one in both, and compare again. Without the send, a lost script write or persona passes. This one test covers Q2, Q3, Q4, Q8 and Q9.

**Cases with expected values,** because parity alone passes when both sides are wrong:

- An entity, a location and a persona that the setup turns on, and the same three turned off.
- The night-only owner with a Night Opening draws. The morning-only one does not.
- An owner whose gate reads its own Opening.
- A trait that the row turns on, one it turns off, and the pinned Wildcard in the text of each.
- The patron and the guard, in a Night world and with a Night Opening.
- A Unique entity with several Starts, a gated Routine, a Wander row and a follower.
- A stat, a trait and a clock that page one changed, then a regenerate. The list does not change.
- A trait, a persona, a World Option and a location changed before the first send, then a regenerate. Each stays.
- A log line written before the first send stays, and the start's lines change.
- An older save: it loads, regenerates, and keeps its traits, items, places and log.
- A rollback to page one after several turns, then a regenerate.
- An At Game Start script that adds 10 to a stat: once after a regenerate, live and loaded, and once in a save made before the first send.
- A persona switched after page one, and on page three before a rollback. A regenerate brings the first one back.
- Send, regenerate, switch a trait, send, regenerate. The switch stays, and so does a log line from between.
- A rolled Start whose location goes off under one row and comes back under the next.
- A Generic crowd with several Starts on one Wander row does not all stand in one place.
- A follower still follows after a regenerate. An entity at the player's place leaves when the new hour sends it away.
- A record from before an item or a Start was removed from the world loads and regenerates.
- A save with a large character image holds no second copy of it in the record.
- A Sample Placement leaves out a location that is off.
- Test Code in a Night world reads night on turn one.

**The tests that record today's difference** change: the table of gated setups in the New Game Actions suite, the case that a loaded save changes no trait, and the case that lists which slices a redraw writes. The case that reads the cast from the random source now fixes the seed. Each new value traces to a ruling. The stored recordings of setups with no gate, no schedule and no set time must stay byte-identical, apart from the new field.

**The bench and the game agree.** For each world in the setup table that needs no library, the bench's Opening Pool equals the rows a new game can draw. This holds only where every Unique entity has one Start and none wanders at the start (Q14). A separate case shows the known difference for an entity with two Starts.

**Guards must bite.** Put each bug back and watch its case fail: judge rows under the world's defaults, read the live state in the regenerate, take the pins from the first fold, place by 8 AM, roll the Starts from the random source, leave the Start out of the Wander key, place from the kept book, write `before` only once, leave out its persona, skip its migration, drop the record on a load.

**Prior art:** the New Game Actions suite with its host, setup table and recordings; the save codec round trips; the bench opening suites; the openings editor view tests.

## Out of Scope

- The Test Bench's **Stats at Game Start** and **Active Traits** for the selected Opening. They keep showing the start before an Opening is drawn.
- Item changes before the first send. A regenerate settles the items from the setup, as today. A persona switch is not an item change: each persona keeps its starting items. (User ruling 2026-12-22; ticket 08.)
- Stats that a When a Trait Switches script wrote before the first send. A regenerate keeps the switch and settles the stats, as today.
- A roll that play loses later, when a Start's location goes off after page one. The engine rolls again, as today.
- A Start set to the Player's Starting Location that uses an off location in play. The start and the regenerate leave it out. Play after the start still allows it, as today. (Ticket 04 landing.)
- Test Bench chances over every Start and Wander place (Q14), and picking a starting location by its own Openings (Q13).
- The draw rules: weights, priority, and showing every Opening before one repeats. A load still forgets which Openings were shown.
- How the AI picks the hour or the Weather when neither is set.
- Bringing older saves up to the new behavior.
- Gates in the editor's Openings tab.
- Any change to prompts, the world format or the version.

## Further Notes

- **Bundled worlds do not change.** None has an Enabled gate, an Unlocked gate, a Default Time or an Opening with a Time (checked 2026-12-22). Community worlds can. In a world that starts at another hour, some Openings will start to draw and others will stop.
- Source: the grill of 2026-12-22, rulings Q1 to Q11, on follow-ups F1 to F3. An adversarial review and a mediation on the same day added Q12 to Q15, D5, the seeded Starts and the shape of the opening record.
- Emberwatch has one entity with two Starts. It has no Openings, so the draw does not change there.
- The seeded roll is tried only in a probe: over 20,000 seeds, three Starts with weights 1, 2 and 7 won 1,994, 4,046 and 13,960 times.
- The Playthrough Seed is part of the Skills effort and is not released yet. This spec needs it in place, which it is on main.
