# Spec: The Opening Follows the Setup

Status: ready-for-agent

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
- Regenerate on page one uses the same list and gives the result a first draw of that Opening would give. It keeps what the player changed before the first send.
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

Q1 replaces the World Options ticket 07 note that the opening draw reads gates "against the state before the seed". Q5 and Q1 replace the ticket 08 note that an entity whose start is off at the opening stands there unseen.

**Derived, not asked.** These follow from the rulings. The spec session told the user about each one.

- **D1.** The start still picks the starting location first, from the setup and the world's Default Time and Default Weather. No Opening is drawn at that point.
- **D2.** When neither the Opening nor the world sets a Time, the hour is 8 AM. The AI can then set the hour on page one, and the step that places the cast again for it stays as it is.
- **D3.** Q7 covers a persona switch and a World Option change before the first send too. A location change already stays.
- **D4.** The Sample Placement reads the world's Default Time. Without this, Q5 would make the Test Bench disagree with the game.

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

### Saves

27. As a player, I want a loaded page one to regenerate like a live one, so that saving costs me nothing.
28. As a player, I want this to work after I close the game, and after I roll a longer story back to page one, so that it does not depend on the session.
29. As a player with an older save, I want it to load and regenerate without an error, so that an update never breaks my story.
30. As a player with an older save, I want its traits, items, places and log left alone on a regenerate, so that the game does not guess.
31. As a player, I want a save to stay about the same size, so that storage does not fill up.

### Authors

32. As an author, I want an Opening to follow its owner's Enabled gate, so that I can tie a start to a World Option or a trait.
33. As an author, I want to give a night character a Night Opening and know that it draws, so that I do not need a workaround.
34. As an author, I want the Test Bench's Opening Pool to list what a new game draws, so that I can trust its chances.
35. As an author, I want the Test Bench to show an Opening's text with the traits that Opening turns on, so that I can check my Pins.
36. As an author, I want the **No Starting Location** badge only on Openings that can never draw, so that I do not fix something that works.
37. As an author, I want a chance to show a dash when the schedule takes the entity away from the start at that hour, so that I notice it.
38. As an author, I want previews and Test Code to place the cast by the world's Default Time, so that they match the game.
39. As an author of a world with no gates, no schedules and no set times, I want nothing to change, so that my world plays as before.

### Us

40. As a developer, I want one function to build the start under a given Opening, so that the start and the regenerate cannot drift apart.
41. As a developer, I want one Opening pool in place of two, so that a rule changes in one place.
42. As a developer, I want a loaded page one and a live one to run the same code, so that one test covers both.

## Implementation Decisions

### The start under a row

The New Game Actions family gets one internal builder: **the start under a row**. It takes the setup, the rolled Starts and an Opening, or no Opening. It gives the opening fold, the cast's places, the opening pins, the resolved text and the starting log lines. All of them come from that one row's state.

The start then runs in this order:

1. Fold the setup under the world's defaults, with no Opening drawn. Pick the starting location from it (D1).
2. Roll each Unique entity's Starts, once for every Routine, from the random source.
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

**Cost.** Rows with the same start hour, Weather and Drawn Opening reading share one fold. The Drawn Opening counts only in a world that has an Opening Condition. On the bundled worlds one fold takes 0.2 to 9 ms, and a whole start 3 to 29 ms, so no cache outlives the draw.

### Places

- The start hour comes from the drawn row, else the world's Default Time, else 8 AM (D2).
- Placement reads the gates of the same start: the applying Routine, the entities that are off, and the locations that are off.
- The rolled Starts stay for the whole playthrough. The position state in the save already keeps them, for every Routine.
- A Wander row picks a place by weight. At the start, that pick must come out the same each time for one playthrough, entity and hour. If it did not, the regenerate's list could differ from the first draw's. It reads the Playthrough Seed, not the random source.
- A follower stands where the player stands.
- The step that places the cast again after the AI sets the hour does not change.
- The Sample Placement takes the start hour as an input (D4). The Test Bench gives it the row's hour. Every other reader gives it the Default Time.

### The regenerate

The turn actions still restore the pre-game state first. The family then applies the start under the new row over it.

- It writes the settled slices, the hour, the Weather and the Drawn Opening, as today. It now also writes the places and the starting log lines.
- **The setup it reads** is the player's picks with every change the player made before the first send: traits, persona and World Options (Q7, D3). A trait that a gate turned off is not a player's switch. The gates decide it again under the new row.
- **The log.** The start's own lines are replaced. Lines that came after them, before the first send, stay.
- **The list** is judged at the starting location the game began in, also when the player moved before the first send.
- The redraw still answers its text before anything is written. The text comes from the start under the new row, so it no longer needs the live state.

### The save

A save gains one optional field, the **opening record**. It holds what a page-one regenerate needs:

- The setup picks as references: global trait ids, owned trait ids by entity, and World Option values.
- The ids that the first fold minted, and how many log lines the start wrote.
- The pre-game state: the state as it stood at the first send. It has the shape of one page's stored state. It is absent until that send.

Rules for the record:

- It holds no entity, persona, Avatar or dictionary data. The save already keeps the persona reference, the added characters and the starting location.
- It belongs to the playthrough, not to a page. A rollback, an undo and a regenerate keep it.
- A load puts it back into run control, in place of clearing it. The start, the live regenerate and the loaded regenerate then run the same code.
- The regenerate reads the pre-game state from the record. The rule that a load keeps the session's own copy applies only to saves without the record.
- It is additive. An older app version ignores it. Saving there drops it, and the save then behaves like an older one. The save type decision list gets its entry.
- **This changes the exported save `.json`.** The world file does not change.

**A save without the record** keeps its traits, items, places and log on a regenerate. Its list reads its current state and its stored opening placement. Each row is still judged by its own Time, Weather and Opening Conditions. Released versions wrote the stored opening placement, so the code keeps reading it. A new save with the record does not need it.

### The Test Bench

- The Opening Pool uses the family's pool and its per-row judgment, under the bench's persona and World Option values.
- Each row's text reads the state that row leaves (Q3).
- It places the cast with the Sample Placement at the row's hour.

### The Openings tab

- For each Others Opening of an entity, the tab asks whether the entity can be at a start at that row's hour. It looks at every Routine and every Start, because gates and rolls depend on the game.
- **No Starting Location** shows on an entity when none of its Others Openings can pass.
- With one starting location, a row that cannot pass shows a dash and leaves the pool. The other chances add up to 100%.
- Location and Self Openings do not change.

### Documents that change with the code

- **ADR-0026** gets a dated amendment: one pool, the start under a row, and the opening record. Its "name the fold" and "two Opening pools" points no longer hold.
- **Glossary:** *Sample Placement* (reads the Default Time), *Starting Location* (at the start hour), *New Game Actions*. The opening record gets an entry.
- **Wiki:** Openings (who draws, start time, chances, regenerate), Entities (how a game opens, regenerating page one), World Editor Entities (give an entity an Opening), Test Bench (the placement lines and Opening), Saves and Backup if it lists what a save keeps.
- **Changelog:** one entry per visible change, written for players and authors.

## Testing Decisions

A good test starts a game or regenerates one, then reads what the player would see: the stores, the box and the send. It does not read the builder's parts. No production mechanic is switched off to make a case pass.

**Seams (Q11).** All exist today.

| Seam | What it proves |
|---|---|
| The New Game Actions over real stores, with no view | The first draw, the text, the log, the places, the regenerate |
| The same, with a save and a load through the real codec between start and regenerate | Q6 and Q9 |
| The Test Bench's opening build | Q1 for the author |
| The Openings tab's view function | Q10 |
| The existing mounted page-one regenerate suites | The wiring. No new mounted suite. |

**The main test: parity.** For each setup in the shared table, draw each row that can draw in two ways: as the first draw, and by a regenerate from another row. The two states must be equal, apart from the list of Openings already shown. Run it live, and through a save and a load. This one test covers Q2, Q3, Q4, Q8 and Q9.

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

**The tests that record today's difference** change: the table of gated setups in the New Game Actions suite, the case that a loaded save changes no trait, and the case that lists which slices a redraw writes. Each new value traces to a ruling. The stored recordings of setups with no gate, no schedule and no set time must stay byte-identical, apart from the new field.

**The bench and the game agree.** For each world in the setup table that needs no library, the bench's Opening Pool equals the rows a new game can draw.

**Guards must bite.** Put each bug back and watch its case fail: judge rows under the world's defaults, read the live state in the regenerate, take the pins from the first fold, place by 8 AM, roll the Starts again, drop the record on a load.

**Prior art:** the New Game Actions suite with its host, setup table and recordings; the save codec round trips; the bench opening suites; the openings editor view tests.

## Out of Scope

- The Test Bench's **Stats at Game Start** and **Active Traits** for the selected Opening. They keep showing the start before an Opening is drawn.
- Item changes before the first send. A regenerate settles the items from the setup, as today.
- The draw rules: weights, priority, and showing every Opening before one repeats. A load still forgets which Openings were shown.
- How the AI picks the hour or the Weather when neither is set.
- Bringing older saves up to the new behavior.
- Gates in the editor's Openings tab.
- Any change to prompts, the world format or the version.

## Further Notes

- **Bundled worlds do not change.** None has an Enabled gate, an Unlocked gate, a Default Time or an Opening with a Time (checked 2026-12-22). Community worlds can. In a world that starts at another hour, some Openings will start to draw and others will stop.
- Source: the grill of 2026-12-22, rulings Q1 to Q11, on follow-ups F1 to F3.
- The Playthrough Seed is part of the Skills effort and is not released yet. This spec needs it in place, which it is on main.
