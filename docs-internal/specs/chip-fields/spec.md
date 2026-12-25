# Spec: Chip Fields

Status: done
Status note: 2026-12-24, tickets 01-10 done, last landing d7c2cec533. Review: one import gap fixed by ticket 10, small fixes in aefe0d2a4, spec text corrected. 1 gap deferred to the backlog. Gates green on 2026-12-24.
Spec session: chip-fields — spec

One list names every authored text field that accepts Placeholder Chips. World Doctor, the play rolls, the Test Bench, the letters, the Blueprints check, Find, import, export and duplicate all use it, so none of them misses a field.

This spec comes from the architecture review of 2026-12-24, candidate 1.

## Problem Statement

About ten places in the code list the fields that hold Chips. Each list is written by hand, and they differ. Each case below was run with a script or read in the source on 2026-12-24, at 9b165b4f2.

- **World Doctor deletes Placeholders that are in use.** Its Fix for unused Placeholders misses eleven fields. *(Run.)*
  - A location's Openings and Locked Text.
  - An item's Unidentified Name and Unidentified Description.
  - A stat group's name and AI description.
  - An entity's own stat names, stat descriptions and stat bands, and its stat group names and AI descriptions.
- **It also misses Chips in Overrides.** A Chip in a Copy's reworded value or in a stat Link's description does not count. *(Run.)*
- **It deletes Placeholders that a Pin holds.** Only a trait's Pin protects one. A Pin on a location, a stat band or another Placeholder's value does not. *(Run. World Option Pins read in source.)*
- **It deletes Placeholders that a script reads.** The rule never looks at scripts. *(Run.)*
- **Fix does nothing for an unused Placeholder that an item owns.** The finding stays after Fix. *(Run.)*
- **Play makes no Roll for some fields.** The play list misses the eleven fields above. A Chip with no stored Roll draws again on each read: 60 reads of one Chip gave both of its values. Locked Text can then change while the player looks at it. *(The draw was run, the play list was read. Not checked in the running game.)*
- **The Test Bench makes no Roll for the same fields.** *(Run.)*
- **A copied or imported entity keeps Chips to the old Placeholder.** This happens in Stranger Name, Stranger Description, its own stats and stat groups, and stat Link Overrides. A duplicate also misses its own traits. *(Run.)*
- **A duplicated item has the same fault** in Unidentified Name and Unidentified Description. *(Run.)*
- **An exported character leaves a Placeholder behind.** A shared Placeholder used only in the character's own traits, stats or stat groups is not in the card. *(Run.)*
- **Pins are missed too.** A duplicated or imported character keeps Pins to the old Placeholder, and its card leaves out a Placeholder that only a Pin uses. Play makes no Roll for a Chip that a World Option or a stat Link's band pins, so its value changes on each read. *(Run.)*
- **The Blueprints check allows moves it should refuse.** A world Placeholder moves into Blueprints while an item, a Travel Hint or one of the eleven fields uses it, except an Opening. A Pin in an entity's own stat band or in a World Option does not stop the move either. Blueprints Q54 already says that this move is refused. *(Run.)*
- **Some Unique Chips have no letter.** This covers the eleven fields except Openings, and an entity's own traits. *(Run.)*
- **Find and Replace refuses a field that takes Chips.** It skips Image Tags, and the Image Tags box accepts them. *(Read.)*

The v3.12.0 release has the World Doctor fault for Openings, and its field lists have the item and Stranger gaps. New fields make the drift worse: Stranger Name reached some lists and not others, and Locked Text reached none.

## Solution

Where the editor lets an author place a Chip, the Chip works everywhere.

- World Doctor's Fix deletes a Placeholder only when no Chip Field, Pin or script uses it.
- Every Chip in play keeps one value for the whole playthrough.
- An imported, exported or duplicated entity or item keeps all of its Chips and Pins.
- The editor's letters, its Blueprints check and Find agree with the boxes the author types in.

A new Chip Field is added in one place, and every reader and rewriter in this spec gets it.

## Rulings

| # | Ruling |
|---|---|
| Q1 | A field is a Chip Field when the editor lets an author place a Chip in it. Every Chip Field is on the list, for every reader. |
| Q2 | The same list serves reading and rewriting. |
| Q3 | The editor refuses to move a Placeholder into Blueprints while a world-side Chip Field uses it. This completes Blueprints Q54. |
| Q4 | Letters count the added fields in editor order. Some existing letters shift. |
| Q5 | Any Pin protects a Placeholder from Fix. The "pinned but in no text" warning names the source, whatever its kind. |
| Q6 | A Placeholder that a script names counts as used. |
| Q7 | Find and Replace reads the list, so it can place Chips in Image Tags. |
| Q8 | World Doctor and the play and Test Bench rolls land first. The rewriters, the Blueprints check, letters and Find follow. |
| Q9 | The term is **Chip Field**. |
| Q10 | When a script builds a Placeholder's name while it runs, World Doctor still lists unused Placeholders and does not offer Fix. |
| Q11 | One shared test world has a Chip in every Chip Field, and every reader and rewriter runs on it. A second test fails when a Chip box in the editor edits a field that is not on the list. |
| Q12 | The code that turns Chips into text in play stays as it is, outside this spec. This limits Q1. |

**Derived, not asked.** These follow from the rulings, from earlier rulings, or from what the code does today.

- **D1.** An Override of a Chip Field is a Chip Field: a Copy's reworded value, and a stat Link's description and stat bands. The Blueprint value stored beside an Override is a snapshot. It is not a use, but a rewrite still moves it together with the Override.
- **D2.** World Doctor still counts a Chip in a place that takes none, as today: the world's player description, old stat updates, and the keywords of a regex entry. It now also counts a Chip in a Pin's own text. Such a Chip protects its Placeholder. Regex keywords and Pin texts get Rolls, and a rewrite moves their Chips. Play does not roll the other two.
- **D3.** A location's old description field stays on the list. It has no box in the editor, but play still shows it when the newer one is empty.
- **D4.** Script names count from every script box in the world: world, stat, trait, item, Effect, Skill, World Tool, and the own scripts of a stat Link and a trait Link. The script list that World Doctor's rules use today has only the world, stat and trait ones. A script counts even when its stat, trait or entity is gated off, or its Tool is switched off. The own scripts of a stat Link or trait Link count even when the Link's original is gone. Scripts are read by name: a literal name taken from any Placeholder map counts, whoever owns the map and however the script reached that owner. It protects every Placeholder with that name.
- **D5.** Q10 covers each use of a Placeholder map that no literal name follows: a computed key, a loop over the map, or the map stored, unpacked or passed on. It also covers a script that declares its own variable with the map's name, and a script that does not parse. A computed key on another map does not count. A test of the map itself and a method called on the map withhold Fix too. Any member named `placeholders` is read as a Placeholder map, whatever object holds it. A template literal with no inserted part is a literal name. When a literal Placeholder name follows such a key, D4 protects that name.
- **D6.** Import still drops Blueprint Chips only from the places that Blueprints Q78 names. An owned trait keeps its own, because the copies step turns them into Copy Chips. Sharing the list does not widen what is dropped, except for the entity's own Stranger Name and Stranger Description, which Q78 already covers. Pins follow Blueprints Q85 and Q86 on every record of the entity, own stat bands and stat Link Overrides included: a Pin that can't bind is dropped.
- **D7.** A save made before this change gets its missing Rolls when it loads, as saves do today. Existing Rolls never change.
- **D8.** A Placeholder that Fix already deleted does not come back. World Doctor's rule for a Chip that points at a missing Placeholder now also reads the added fields, so the author can find those Chips. A dead Chip in an entity's own stat, own stat group or stat Link Override goes on the entity's row, merged with its other fields. Own traits and trait groups keep their own rows. A character or item that was already duplicated keeps its Chips to the original's Placeholder. World Doctor does not report those, because that Placeholder still exists.
- **D9.** The Blueprints check keeps its present sides (Blueprints Q24, Q72). World trait text, Blueprint values and Copy values are Blueprint-side, and so are a Copy's reworded values. Every other Chip Field is world-side, an entity's own traits and stats included. A Pin takes the side that the Pin rules already give its source, and every kind of Pin counts (Blueprints Q54). A Pin on a trait Link or stat Link whose original is gone is Blueprint-side, because each such original was a Blueprint-side record. The Copies step makes a Copy for the sources that make one today: a Pin on a stat band makes none. It also follows a Placeholder that a needed Blueprint owns, so a Blueprint that only such a Placeholder's values name gets its Copy too. A Chip or Pin that names the owner's own Copy keeps that Copy, in every Chip Field and Pin of the entity, own stats and stat Link Overrides included. A Pin that names the Blueprint itself keeps no Copy.
- **D10.** An entity's own traits and stats take their letters after the entity's other fields, in the order its panel lists them. Fields that already have a place keep their order among themselves. Stat bands stay in threshold order (Placeholder Scopes), and Travel Hints stay after locations (Placeholder Text Fields Q9). Stat groups come after stats, as trait groups come after traits. An Override takes its letter where its Link or Copy is listed. The library editors also letter the values of the shared Placeholders that a card or book carries, after its own. Carried Blueprints are read-only and get no letters.
- **D11.** A drop in the Placeholders tree still nests the row, as today. When a Chip Field outside the Placeholder list names the dragged Placeholder, the new parent shares it and does not take it as its own. Placeholder values do not count here, because the drop already checks them. That check now treats a Copy's reworded value like a plain value: one that names the dragged Placeholder keeps it shared. The one exception is also the same: the new parent's own value that is only that Chip. The library editors for characters and dictionaries read the list for this too.
- **D12.** A rewrite moves a Pin wherever it moves a Chip, and an export carries what a Pin holds. This covers own traits, own stat bands, and trait Link and stat Link Overrides with their snapshots. A Chip that only a snapshot's text names does not make its Placeholder travel (D1). A Chip in a Pin's own text does. A Blueprint that a Pin names travels as a Blueprint, and so does each Blueprint that its values or their Pins reach (ticket 10). A shared Placeholder that only such a Blueprint uses, one with no Copy, travels in the card but is not added on import. The rolls cover the text of every kind of Pin, as play reads it for each owner.

## User Stories

### World authors

1. As a world author, I want World Doctor's Fix to keep a Placeholder that only an Opening uses, so that my new games start with the right text.
2. As a world author, I want Fix to keep a Placeholder that only Locked Text uses, so that a locked place still reads correctly.
3. As a world author, I want Fix to keep a Placeholder that only an unidentified item's name or description uses, so that the item still hides what it is.
4. As a world author, I want Fix to keep a Placeholder that only a stat group uses, so that the AI still reads the group.
5. As a world author, I want Fix to keep a Placeholder that only a character's own stat uses, so that the character is not damaged.
6. As a world author, I want Fix to keep a Placeholder that only a Copy's reworded value uses, so that my Override survives.
7. As a world author, I want Fix to keep a Placeholder that only a stat Link's Override uses, so that my Override survives.
8. As a world author, I want Fix to keep a Placeholder that a location, stat band, World Option or another value pins, so that my Pins are not removed.
9. As a world author, I want a warning when a Placeholder is pinned but in no text, naming what pins it, so that I know where to look.
10. As a world author, I want Fix to keep a Placeholder that only a script reads, so that the script keeps working.
11. As a world author, I want Fix withheld when a script builds Placeholder names while it runs, so that nothing it may need is deleted.
12. As a world author, I want unused Placeholders still listed in that world, so that I can check and delete them myself.
13. As a world author, I want Fix to still delete a Placeholder that nothing uses, so that the tool stays useful.
14. As a world author, I want a Chip that points at a deleted Placeholder reported in every Chip Field, so that I can repair a world an earlier Fix damaged.
15. As a world author, I want the Test Bench to show rolled values in Openings, Locked Text and the other added fields, so that it matches a new game.
16. As a world author, I want every Unique Chip to show its letter, so that I can tell two Chips apart.
17. As a world author, I want letters to run in the order I see the fields, so that (A) is above (B).
18. As a world author, I want the editor to refuse a move into Blueprints while an item, Travel Hint or stat group uses the Placeholder, so that no Chip breaks.
19. As a world author, I want that notice to name the item, connection or stat group, so that I can go and change it.
20. As a world author, I want Find and Replace to put a Chip in Image Tags, so that Find and the box agree.
21. As a world author, I want a duplicated character to use its own Placeholders in every field, so that a change to the copy leaves the original alone.
22. As a world author, I want a duplicated item to do the same, so that its unidentified name follows the copy.
23. As a world author, I want an imported character's Chips and Pins to point at the imported Placeholders, so that no field shows a missing one.
24. As a world author, I want an exported character to carry every Placeholder its traits, stats and Pins use, so that it works in another world.
25. As a library user, I want a Placeholder that any field of my character uses to stay shared when I drag it under another, so that my card stays whole.

### Players

26. As a player, I want a locked place's text to keep one value, so that it does not change while I read it.
27. As a player, I want an unidentified item to keep one name for the whole game, so that I recognize it.
28. As a player, I want a character's own stats to keep their wording, so that the panel and the AI agree.
29. As a player, I want my old save to gain the missing Rolls on load and keep its other values, so that nothing I know changes.

### Developers

30. As a developer, I want to add a Chip Field in one place, so that every reader and rewriter in this spec gets it.
31. As a developer, I want a test to fail when a Chip box edits an unlisted field, so that the list cannot go stale.

## Implementation Decisions

### The Chip Field module

- One module holds the fields of each record kind once: entity, item, location, connection, trait, trait group, stat, stat group, dictionary entry, overview, Placeholder value, and the Overrides of Copies and stat Links.

  | Record | Fields, in order |
  |---|---|
  | Entity | Name, Stranger Name, aliases, Stranger Description, player description, AI description, AI Summary, Image Tags, pronouns, relationship labels, Openings, then its own traits, trait groups, stats and stat groups |
  | Item | Name, Unidentified Name, player description, Unidentified Description, AI description, AI Summary, Image Tags |
  | Location | Name, player description, AI description, AI Summary, old description (D3), Locked Text, Image Tags, Openings |
  | Connection | The Travel Hint of each direction |
  | Trait, trait group | Name, player description, AI description |
  | Stat | Name, description, stat band descriptions |
  | Stat group | Name, AI description |
  | Dictionary entry | Name, keywords, secondary keywords, value |
  | Overview | AI description, both readmes, Openings, custom prompts |
  | Placeholder | Each value's text |
  | Copy | Each reworded value |
  | Stat Link | The Override of the description and of the stat bands |

- A reader can leave out Placeholder values and reworded values. World Doctor's rules that read text do, because its rule for a missing Placeholder inside a value already covers values. That rule now reads reworded values too.
- World Doctor's rules for a Blueprint Chip in the wrong field, a dead path and a missing slot read the same list, so they cover the added fields too. Values of Blueprints and Copies still accept Blueprint Chips.
- For a record the module does two things: it reads the texts in editor order, and it returns the record with a function applied to each text. A rewrite that changes nothing returns the same object, because callers and memos depend on that.
- For a whole world it gives every record's texts in document order, each with its owner. The owner is enough for World Doctor's finding, the Blueprints side and the refusal's name. Catalog text is read only when a finding is shown, because the walk also runs outside the editor.
- An entity's texts can be read with or without its own traits and stats. Most readers need all of them. Play already rolls owned trait text once per owner through that owner's Copies, and that step stays.
- The letters keep their per-record memo, so a keystroke re-reads one record and not the world.
- The present helper for each kind becomes part of the module or goes away. No reader keeps a field list of its own, except the code that turns Chips into text in play (Q12).
- World data and saves do not change shape.

### Who moves onto it

| Landing | Callers |
|---|---|
| First | World Doctor's unused, pinned and unknown-Chip rules, and its other rules that read the same list; the play rolls, with those for a library persona, characters and books at Enter World; the Test Bench rolls; the World Editor's drop check in the Placeholders tree |
| After | Import, duplicate and Blueprint travel of entities; a library copy's connection repair; card replacement; item duplicate; dictionary rewrite; export of cards and dictionaries; library update review; the Copies step; the Blueprints check; letters; Find; the drop checks in the two library editors |

The first landing also holds the Pin rolls, the item Fix and the editor guard. The item Fix never lands before the script test: Fix could then delete an item's Placeholder that a script uses.

### World Doctor

- A Placeholder is in use when a Chip Field names it, a field from D2 names it, another Placeholder's value names it, a Pin holds it, or a script names it. A Blueprint is in use when a Copy of it is, as today.
- The Pin test reads the Pin rows that the other Pin rules already share.
- A Placeholder that only a Pin holds goes to the "pinned but in no text" warning. Its text now covers every kind of Pin source, and the finding opens on that source. The new text is in all UI languages. The summary reads "{count} placeholders are pinned but placed in no text". The message reads "“{name}” is pinned by {sources} but placed in no text, so the pinned value never shows". A source is named the way the Values tab names it, such as "Trait: Sworn". A Pin on a stat Link or trait Link whose original is gone counts too. Its source is named with the entity and the Link's stored original name, and it opens the entity. A Pin on a Copy counts for its Blueprint, and the warning is on the Blueprint. A Pin row with no Placeholder chosen counts for nothing. A row that names a Placeholder counts even when its value is empty.
- A Placeholder that a script names is in use for both rules. A pinned one that a script reads raises no warning.
- The script test works on parsed code, never on a text search. It does not use the rename offer's reader. That reader skips each path it cannot resolve, which is safe for a rename and not for a delete.
- Fix removes an unused Placeholder from whichever list holds it: the world's, an entity's, an item's or a dictionary's.
- When Q10 applies, the finding stays and has no Fix. The finding says why in one short line, because the reason differs from world to world. The line reads "Fix is off because {scripts} can read any placeholder", with the scripts' names. The line sits under the row's headline, for one finding or many. It names each script as World Doctor's other findings do. It names three at most, then counts the rest. It is in all UI languages. Fix All leaves the rule out too.

### Blueprints check and Find

- The refusal gains the use kinds it does not have yet: item, connection, stat group and World Option. Their names are in all UI languages.
- Find keeps its own labels and its own set of searched fields. For each field it searches, the module says whether the field takes Chips. Find places a Chip only where the box would take it. This adds Image Tags, Placeholder values, and the name and value of a regex entry. It refuses regex keywords, a Blueprint Chip where it is refused today, and a Chip that would make a Placeholder contain itself. For that last case the message reads "Skipped: {item} can't contain itself". It is in all UI languages. Replace All counts it with the matches it skips because the new text isn't valid.

## Testing Decisions

- A good test here calls a function the app already calls and checks what the author or player would see: the Placeholder is still there, the text has one value, the copy points at its own Placeholder. No test asserts the list itself.
- **One shared world.** It has a Chip in every Chip Field, each with a Placeholder of its own. Each test loops over the fields, so a miss names the field.
  - World Doctor: Fix keeps every Placeholder, and still deletes an unused one from each list that can hold it.
  - Play: the mounted session holds a Roll for every Chip, also after an old save loads. Existing Rolls stay the same. One row for each kind of Pin: a pinned Chip keeps one value.
  - Test Bench: the opening rolls cover every Chip, with the same rows for Pins.
  - Letters, the Blueprints check and Find each cover every field they apply to.
  - Import, duplicate and export: no Chip and no Pin points at an old id. Every shared Placeholder that a field or Pin in the card uses travels. An untouched record comes back as the same object.
- **The editor guard.** It opens the shared world in the World Editor and visits every panel and tab, as the field identity test does today. The world shows each box that needs a state: a location with a Lock, an entity with its own traits and stats, a linked stat, a Copy, and a regex entry. The guard puts a Chip in each text box. A Chip box is one where the author can insert a Chip, and its frame names the field. A box that can only show a stored Chip is not one, such as a Pin's value box or a regex entry's keywords. The guard still tries each of those, so a box that starts to take Chips fails. A read-only box takes no Chip from a palette. The guard found one that did, a linked trait's Name, and ticket 05 fixes it. It does not open a Chip's own popover, because that edits values that have a box of their own. The found set must match the field table in both directions, so an unlisted box fails and so does a listed field with no box. D3's old description is the one exception.
- **World Doctor's other uses.** One row for each kind of Pin and each kind of script box. For D4: one row for each way to reach a map, which are the world, an entity, the owner, the persona, an item, a dictionary, an entity in a variable, a loop element, and a computed entity. For Q10: a computed key, a loop, a stored map, an unpacked map and a variable with the map's name each withhold Fix. A computed key on stats does not.
- **Kept behavior.** The rows for D2, D6 and D9 pin what must not change.
- Each guard is proved: take a field off the list and watch its tests fail.
- Prior art: the tests of World Doctor's rules, the Placeholder session, the letters, the Blueprints check, the Placeholder homes, Blueprint Chips and the world search.
- Dictionaries, entities, items and locations in bundled worlds run through World Doctor before and after. Each change in the findings is listed and explained in the ticket.

## Out of Scope

- The code that turns Chips into text in play (Q12). It keeps its own field lists, so a new Chip Field still needs its display step.
- New Chip Fields. Skills, Effects, Slots, World Options, Currencies and group folders keep plain boxes.
- A tool that restores Placeholders an earlier Fix deleted.
- Which fields Find searches. It does not search Locked Text or an entity's own traits and stats today, and that stays.
- The rename tools' handling of names a script builds while it runs.
- A Placeholder map whose key is spelled with a string escape in a script. The script test does not read it as the map.
- A Copy for a Blueprint that only a stat band pins (D9).
- Candidates 2 to 8 of the architecture review.

## Further Notes

- The Chip Field term is in the glossary.
- The changelog needs a player entry for the values that no longer change, and author entries for World Doctor, import and export, Blueprints, and Find.
- An exported card can now carry more shared Placeholders than before. The format does not change, but the landing that does this reminds the user, as for any change to exported content.
- If a 3.12 hotfix is planned, the first landing is the one to take.
