# Spec: Script Name Cards

Status: done
Spec session: script-name-cards — spec
Status note: 2026-12-31. Tickets 01–06 done; last landing 9539800fc. Review: spec text corrected, findings fixed in 3076774f3, 3 gaps deferred to the backlog. Closed red: src/lib/statCodeTurn.slices.test.ts failed once in the full test run, then passed alone and in the later gate run. Ticket 07 is open for it. Lint green.

Every **Script Name** explains itself. Effects, items, Skills, Currencies, World Options, Bodies and Slots get the hover card and Find All Uses that stats and traits have.

## Problem Statement

An author points at `stats.Fatigue` in a script. A card shows its range and owner, with links to open it and to find its uses. The author then points at `effects.Poisoned` in the next line, and nothing shows.

Seven kinds of name have no card: Effects, items, Skills, Currencies, World Options, Bodies and Slots. The author has to leave the script to learn what each one is.

- They can't see how long Poisoned lasts, which values `options["Reply Length"]` can have, or which Slots `equip()` accepts for a Torch.
- They can't list the scripts that use an item before they delete it.
- They can't see that two items share the name Torch, so `items.Torch` reads only one of them.

Names written as text explain nothing for any kind. `location.name === "Cellar"` has no card, although `locations.Cellar` has one.

## Solution

Every name that a script can use has a card. The card shows what an author needs while writing the script: the description, the settings that change what the script does, and where the thing comes from. **Open** goes to it in the World Editor, and **Find All Uses** lists every script line that names it.

Text gets the same card where the editor is certain what the text names. When two entries share a name, the card says so.

## Rulings

All from the user, 2026-12-31.

- **Q1.** All seven kinds get a card. Bodies and Slots get small ones.
- **Q2.** Text gets a card wherever its kind is certain, for the old kinds and the new ones. The same text gets a card, a rename and a Find All Uses row. Text of an unknown kind gets none.
- **Q3.** When two entries share a name, the card shows the one that the script reads. One more row says how many entries have the name.
- **Q4.** Open on a Currency, Body or Slot opens its page and shows its row.
- **Q5.** The shared-name row goes on every kind, the six old ones included. Two owners' stats with one name are no clash, because each owner has its own list.
- **Q6.** In an item's, Effect's or Skill's own script, the `self` card shows that record's details. Its `self` lines count as uses.
- **Q7.** Text that fits two entries at once shows only the clash. It has no details and no Open. Find All Uses on either entry lists the line.
- **Q8.** Effects, items and Skills get a row that says where they come from.
- **Q9.** An Effect card shows Duration, When Applied Again, Separate by Source, Changes, Tags and Hidden.
- **Q10.** An item card shows Value, Slots, Uses with When Empty, State, Stackable, Bound, Requires and Changes.
- **Q11.** A Skill card shows Target, Cost, Cooldown, Where, Success Chance, Requires and Results. A scaled result is shortened.
- **Q12.** A World Option card shows its type, default and Allowed Values, and the Writable badge. It leaves out what each value does.
- **Q13.** A Currency card shows its type, what backs it, and Default. It leaves out the items priced in it.
- **Q14.** A Body card shows its Slots with their capacity, and Default. It leaves out the entities that pick it.
- **Q15.** A Slot card shows the Bodies that have it and the items that fit it.
- **Q16.** For a map key with a shared name, Find All Uses lists the line only for the entry that the script reads. A rename still lists it for both.
- **Q17.** Tests fill the Find All Uses cells of the shared `script-names` table. Card tests cover each kind, form and clash. Each of the two pages gets a test that Open lands on the row.
- **Q18.** The user confirmed the shared understanding, with the points under "Follows from the rulings".
- **Q19.** Sometimes only play can decide which of two entries a map key reads. The card then shows only the clash, as in Q7. Find All Uses lists the line for each entry. (After the review)

**Follows from the rulings (confirmed in Q18)**

- A name that the world does not have gets no card. Its error or warning explains it.
- The row for where a thing comes from lists what the author set up. It leaves out scripts, because Find All Uses lists those.
- Where Open is hidden today, it stays hidden for the new kinds. These places are the editor of a user Tool, the library editor and the template dialog. The script of a World Tool shows both links, as today.

Q2 replaces one decision of the `code-hover-cards` spec: a string that is not a map key got no card there. The other rulings of that spec hold for the new cards.

## User Stories

1. As an author, I want a card on `effects.Poisoned`, so that I know how long it lasts without leaving the script.
2. As an author, I want an Effect card to show what happens when it is applied again, so that I know what a second `apply` does.
3. As an author, I want an Effect card to show its Tags, so that I can write `removeEffects("poison")` correctly.
4. As an author, I want an Effect card to show its Changes, so that I do not write a script that repeats them.
5. As an author, I want an Effect card to show which items, Skills and traits give it, so that I know who can have it.
6. As an author, I want a card on `items["Venom Vial"]`, so that I can check the item while I write about it.
7. As an author, I want an item card to show its Slots, so that I know which names `equip()` accepts.
8. As an author, I want an item card to show its Uses and what happens when they run out, so that my script handles an empty item.
9. As an author, I want an item card to show its State, so that I compare with the right word.
10. As an author, I want an item card to show who starts with it, so that I know where to find it in play.
11. As an author, I want a card on `skills.Bite`, so that I know its target, cost and cooldown.
12. As an author, I want a Skill card to show its Results in short form, so that the card stays small.
13. As an author, I want a Skill card to show who has it, so that I know whose turn can use it.
14. As an author, I want a card on `options["Reply Length"]` with its values, so that I compare with a value that exists.
15. As an author, I want a World Option card to show its type, so that I know if I get a word, a number or true and false.
16. As an author, I want a World Option card to say that it is Writable, so that I know a script can change it.
17. As an author, I want a number Option's card to show its range and step, so that I write a value it accepts.
18. As an author, I want a card on `currencies.Coin`, so that I know if it is a stat, items or only a name.
19. As an author, I want a Currency card to name the items that back it with their worth, so that I can work out a price.
20. As an author, I want a card on `"Wolf"` in `persona.body = "Wolf"`, so that I see which Slots the change gives.
21. As an author, I want a card on `"Left Hand"` in `entry.equip("Left Hand")`, so that I can find out why an equip fails.
22. As an author, I want a card on `"Cellar"` in `location.name === "Cellar"`, so that text explains itself as a map key does.
23. As an author, I want a card on a name in a `switch` case, so that both ways to compare work the same.
24. As an author, I want no card on text that the editor can't place, so that a card is never a guess.
25. As an author, I want a card to say that two items are named Torch, so that I find out before a script gives the wrong one.
26. As an author, I want that note on stats, traits and locations too, so that every card works the same.
27. As an author, I want text that fits two entries to show only the clash, so that the card never describes the wrong one.
28. As an author, I want Open on an Effect, item, Skill or World Option to select it on its tab, so that I can edit it at once.
29. As an author, I want Open on a Currency to show me its row in Currencies, so that I do not have to look for it.
30. As an author, I want Open on a Body or Slot to show me its row in Equipment Settings, for the same reason.
31. As an author, I want Open to expand a collapsed row, so that I see its fields.
32. As an author, I want Find All Uses on an item, so that I know what breaks before I delete it.
33. As an author, I want Find All Uses on a Slot, so that I know which scripts equip into it.
34. As an author, I want Find All Uses to include text, so that the list matches what a rename changes.
35. As an author, I want Find All Uses on one of two Torches to list only the lines that read it, so that the list is true.
36. As an author, I want the `self` card in an item's script to show that item, so that I see the item that the script belongs to.
37. As an author, I want the `self` lines in an item's script to count as uses, so that items work as stats and traits do.
38. As an author, I want the suggestion list to show the same card beside each new kind, so that I can choose between two names.
39. As an author on mobile, I want a tap on a name to open the same card, so that I lose nothing on a small screen.
40. As an author with a screen reader, I want the new rows read out like the old ones, so that the card is useful to me.
41. As an author who uses the editor in another language, I want the new rows in my language.
42. As an author of a World Tool, I want these cards in its script too, so that Tools and Scripts work alike.
43. As a maintainer, I want a new kind without a card to fail the typecheck, so that this gap cannot come back.

## Implementation Decisions

**Where a name comes from**

- The `script-names` module says which Script Name stands at a position. Its answer has the kind, the name, the place in the code, the form and the route. The cards read that answer.
- The card model adds no second reader. It keeps no list of maps, calls or members of its own.
- For text, script-names/07 owns the lookup from a name to the entries it fits. The cards use that lookup and build no second one. If it lacks a kind, this effort adds the kind to it.
- The module does not know the world. The world lookup of the cards finds the entry behind a name, as it does for the old kinds.
- The lookup finds the entry that play reads, and the form decides that. For a map key it is the later of two entries, but an enabled dictionary entry wins over a disabled one. Calls differ: `location.move("Cellar")` takes the first, and `items.Torch.give("Cellar")` takes the later. So the lookup needs the form. Placeholders inside an owner or another placeholder follow the same rule, in the path walk that they share with warnings and renames. A test compares the lookup with the sandbox for each map and call, so the two cannot drift.
- World Option names are the raw names, without Placeholder Chips. A Preset is not in `options`, so it has no card and does not count in a clash.

**Which card a name gets**

| The name | Card | Open and Find All Uses |
|---|---|---|
| Reads one entry, and no other has its name | Details | Yes |
| Reads one entry, and others share its name | Details and the shared-name row | Yes, for the entry it reads |
| Fits two or more entries, or play decides which one it reads | Signature and the shared-name row only | No |
| Is not in the world | None | No |

- A map key reads one entry. Compared text fits every entry with that name, and so does a name before `in`, as in `"Lantern" in items`. An assigned Body name reads the first Body with that name.
- Play decides when the world's own setup can leave out the later entry, or can put an earlier one first. Find All Uses then lists the line for each entry. These are the cases:
  - The later stat, entity or location has an Enabled requirement. For a location, one on a location above it counts too.
  - The later entity is in play only when the player picks it as the persona.
  - An earlier entity can be the persona, because the played persona keeps its name.
- Text in `give` or `moveTo` has one more case: an entity and a location share the name, and the location has an Enabled requirement. The card then shows only the clash.
- A dictionary is no such case, although the player or a script can switch it on or off. The card reads its authored setting.
- Text in a call reads one entry where play picks one. A Slot name in `equip` fits every Slot with that name, because the item decides which one counts.
- Text that can name an entity or a location looks in both lists. Where play picks one, the card shows that one, and the shared-name row names both kinds. `entry.moveTo("Harbor")` picks the location. Compared text that matches both shows only the clash.
- An id gets a card only where play accepts one. `script-names` lists those places. Everywhere else an id is an unknown name, so it has no card.
- The shared-name row's label is **Same Name**. Its value is the count with the kind, such as "2 items", or "1 entity, 1 location". It counts entries of one kind inside one list. Text that can name an entity or a location counts both lists and gives one number for each kind. A stat of Mara and a stat of Tom are in two lists. A disabled dictionary entry counts too.
- A route that reaches several owners keeps its current card. The row does not count across owners. Compared text that fits the entries of several owners, such as `trait.name === "Brave"`, gets that same card with its Owners row. A Blueprint and its links count as one entry.
  - A global stat or trait is "You" in that row, and it comes first. A world placeholder is "World".
  - When one of those owners has two entries of that name, the card shows only the clash. Its count is that of the largest list, such as "2 stats".
  - A linked Blueprint stat is in the list of each entity that links it, and not in the list of You. With two such entities, the row names both.
  - Dictionaries are not owners. Compared text that fits an entry in each of two dictionaries shows only the clash, with "2 entries".
- When compared text fits an entity and a location, the signature names both kinds: "(entity or location) Harbor".
- An editor without the lists of a kind, such as the one for a library character, shows the signature only. This is what it does today.

**The rows**

A row at its default or without content is left out, except where the table says "always". The name lists stop at 12 with "and N more". A description shows at most 3 lines. The table gives the labels. A row without one takes the editor's word for the same field.

| Kind | Description | Rows, in order |
|---|---|---|
| Effect | Its description | Duration (always) · When Applied Again, with the copy limit (left out at Refresh) · Separate by Source · Changes · Tags · Hidden · source row |
| Item | The player's description | Value, in its Currency · Slots, as "Either of" or "All of" · Uses, with When Empty · State · Stackable (only when off) · Bound · Requires · Changes, each with when it acts · source row |
| Skill | The player's description, else the AI's | Target (always) · Cost · Cooldown · Where (left out at Both) · Success Chance (left out at 100%) · Requires · Results · source row |
| World Option | The player's description | Type (always) · Default (always) · Range and Step for a number · Shown to Player (only when off) · Changeable During Play (only when off) · Allowed Values |
| Currency | None | Type (always) · the stat, or each item with its worth · Default (only on the world's first Currency) |
| Body | None | Slots with their capacity (always) · Default (only on the world's first Body) |
| Slot | None | Bodies with the capacity in each (always) · Items that fit (always) |

- Allowed Values of a choice are its value names. Those of an on/off Option are `true` and `false`, since a script reads those.
- A number Option has the row Range, such as "0 – 10", and the row Step, which is left out at 1. The Default row shows what a script reads: the value name, `true` or `false`, or the number. A choice without values has no Default row and no Allowed Values.
- A Currency that a stat backs has the row Stat. A persona's own stat reads "Grit (Tom)", and a linked Blueprint stat reads "Grit (Blueprint stat)". A Currency that items back has the row Items, as one list: "Copper Coin: 1, Silver Coin: 10". A backing that no longer exists leaves its row out. So does a Skill's deleted cost stat.
- The card of a World Option has the Writable badge. In the script of a user Tool it has the Read-Only badge.
- A scaled result reads as its base amount and the word "scaled", such as "Health −20, scaled". The full formula stays in the editor.
- A Skill result on the user reads "On the user: Health −5". When the Skill's Target is the user, no result has that lead.
- An Effect in a Skill's Results or an item's Changes reads "Effect Poisoned", without power or duration. A removal reads "Remove Effect Poisoned" or "Remove every Effect tagged “poison”". An item's change starts with when it acts, such as "After Use: Effect Poisoned".
- An item with one Slot shows its name alone. An item without a Currency has no price, so it shows no Value.
- An item's source row reads "You", "Entity Mara", "Location Cellar" or "Entity Mara (World Option Kit: Full)". An on/off Option reads `true` or `false`, as on its own card.
- An unnamed holder or giver reads as its kind alone, such as "Entity". An unnamed Slot is left out of Slots, and an unnamed Body or item is left out of a Slot card's lists. A Link that overrides a deleted trait reads "Deleted trait of Mara".
- A capacity of 1 shows no number.
- A Body without Slots, a Slot that no Body has and a Slot that no item fits read "None" in that row. An item fits a Slot when its slot rule names the Slot, under Either of or All of.
- The source row works as follows. An Effect lists the items, Skills and traits that give it. A Skill lists the entities that have it, and the items, Effects and traits that give it. An item lists the player, the entities and the locations that have it in a new game. Where a World Option places the item, the row names the Option and its value. Each name carries its kind, such as "Item Venom Vial". A trait that a character owns names the character too. So does a trait whose Link on a character replaces the rows that give the entry. A Link without that change adds no name, because the trait itself is the source. A source with two such rows shows once.
- The source row's label is **Comes From**, for all three kinds.
- The in-app help already works out who gives an Effect, who has a Skill and who starts with an item. The cards use the same facts, so the two agree. The help text is fixed English, and the card text is translated, so they share the facts and not the sentences.
- Names on a card have their Placeholder Chips filled in the way that the old cards fill them.
- Every new label and row value goes in all four language catalogs.

**The signature**

- The kind reads "(Effect)", "(item)", "(Skill)", "(Currency)", "(World Option)", "(Body)" or "(Slot)", with the capitals of the glossary.
- The type is the word that the surface uses for the value. A World Option shows `string`, `number` or `boolean`, since `options.X` is the value itself.
- An equipment Slot and a template slot are two kinds in the code, although both read "slot".

**`self`**

- In an item's, Effect's or Skill's script, the `self` card keeps its general line and gains the record's description, rows, Open and Find All Uses. The editor and Find All Uses both have to know which record a script belongs to.

**Open**

- Effects, items, Skills and World Options open on their own tabs with the entry selected, through the path that the old kinds use.
- Currencies, Bodies and Slots have no tab of their own. Open goes to the Items tab, selects Currencies or Equipment Settings, expands the row if it can expand, scrolls to it and shows the **Landing Pulse**. This is the ring that Take Me There uses, so it needs no new pattern.
- A second Open on the same row lands again.

**Find All Uses**

- It keeps its method: a line is a use when the card of its name reaches the searched entry. The new kinds join through the same path.
- Text that fits several entries has no single one, so it reports each entry it fits. Several owners on one route work this way today.
- Every script home is read: world, World Tool, item, Effect, Skill, stat, trait, and the scripts that entities own.
- The list, its heading and "No uses in scripts" stay as they are.

**Order of work**

The tickets form one chain, because each one edits the same card code and the same language catalogs.

| Ticket | What it does | Waits for |
|---|---|---|
| 01 | The shared-name row, the clash card and the entry that a map key reads, for the six kinds that have cards | script-names/02 |
| 02 | Cards for World Options and Currencies. Currencies learns to land on a row | 01 |
| 03 | Cards for Effects, with the source row and `self` | 02 |
| 04 | Cards for items and Skills, with the source row and `self` | 03 |
| 05 | Cards on text for every kind except Bodies and Slots, with their Find All Uses | 04, script-names/07 |
| 06 | Cards for Bodies and Slots, with their Find All Uses. Equipment Settings learns to land on a row | 05 |

- Each card comes with Open and Find All Uses, and it shows a shared name from its first ticket.
- script-names/07 owns the lookup from a name in text to the entries it fits. It also moves Find All Uses to the module.
- Ticket 01 owns the lookup for map keys. script-names/07 waits for ticket 01 and uses it.
- Before ticket 05, Find All Uses of the new kinds can miss lines with text. A release waits for ticket 06 and for script-names/08. That ticket brings the renames that Q2 promises for items, Currencies, Bodies and Slots.

**Files and documents**

- The world and save export shapes do not change.
- The changelog gets one entry per ticket that an author can see.
- The Design System page of the code card gains the shared-name row and one of the new kinds in its showcase. Its text follows each ticket that makes it stale.
- The Scripts Reference already has a heading for each of the seven kinds, and the cards link there where a global links today.
- The glossary needs no new term.

## Testing Decisions

A good test gives code, a position and a world, and asserts what the author sees: the card's rows and links, or the listed uses. It does not assert the lookup's calls.

- **The shared table of `script-names`.** Each row of a new kind gets its Find All Uses cell. No cell of the seven kinds says that the kind has no Find All Uses after the last ticket. This covers map keys, calls, assigned text and compared text.
- **The card model.** One case per kind with every row set, and one with every row at its default. One case per form of text. One case per row of the "Which card a name gets" table, for a new kind and for an old one. The current card tests are the prior art. A list typed by kind makes a kind without a case fail the typecheck.
- **The entry play reads.** One test runs each map with two entries of one name in the sandbox. It asserts that the card describes the entry that the script reads. The maps include an owner's placeholders, and a dictionary with a disabled entry. It does the same for each call that picks one, `location.move` and `moveTo` included. Where play decides, the card shows only the clash.
- **`self`.** One case each for an item, Effect and Skill script: the card's details, and the `self` lines in Find All Uses.
- **Find All Uses with a shared name.** `items.Torch` is listed for the entry it reads and not for the other. `entry.item === "Torch"` is listed for both.
- **Open.** One test per page mounts the editor, opens a card's link and asserts that the row is expanded and has focus. The Equipment Settings test opens a Body and a Slot. A Slot row does not expand, so the test asserts only its focus. The list is long enough to start collapsed. The current navigation tests are the prior art.
- **Hosts.** The current test for hosts without navigation gains one new kind.
- **The catalogs.** The current parity check covers the new keys.

The look of the new cards, in both themes and at mobile width, is checked in the dev router.

## Out of Scope

- Effect tags, such as `removeEffects("poison")`.
- A clash card for a name behind an entity that only play can decide, such as `entities.Mara.stats.Health` with two Maras. The card of `Mara` shows the clash. The card of `Health` reads the later Mara.
- The text of a World Option's value, such as `options["Reply Length"] === "Long"`.
- Item States, and money text such as `"1 Gold, 5 Copper"`.
- Cards for Openings, media and Layers in text. The `script-names` module names them, but this effort adds no card.
- Placements and the other rows of Equipment Settings.
- Names in a list test, names from destructuring, group names and names with a `${}`. `script-names` leaves them out too.
- Reading names, suggestions, warnings, renames and World Doctor. The `script-names` effort has them.
- Links from World Doctor or from search to a Currency, Body or Slot row. They can use the new landing later.
- Read-only code previews. They have no cards today.

## Further Notes

- The `script-names` spec keeps "Hover cards and Find All Uses" for these kinds out of its scope and names this effort (its Q7).
- That spec adds the missing location forms and the comparisons to Find All Uses for the kinds that have it. This effort adds only the seven new kinds.
- An unknown name can be an error in one place and a warning in another. Neither has a card, so this effort does not depend on the severities.
- Skills are unreleased. Their card reaches authors in the same release if these tickets land before it.
