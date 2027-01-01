# Spec: Script Names

Status: done
Status note: Closed on 2026-12-31. Tickets 01–13 landed; the last landing is bc975f510. The review found gaps in `args` and `opening.owner`, which ticket 13 closed; 2 gaps deferred to the backlog. Gates green on 2026-12-31.
Spec session: script-names — spec

One module decides which part of the world each **Script Name** means. Suggestions, warnings, renames, Find All Uses and World Doctor all ask it.

## Problem Statement

An author renames a trait from Brave to Bold. The editor offers to update the scripts, and the author accepts. A script on a character's own stat still says `traits.Brave`. Nobody told the author, and the script now reads nothing.

Scripts reach the world by name. Each reader of script code decides alone which words are names, and each one misses a different set. Tests on 2026-12-31 gave these results:

| What the author does | Result today |
|---|---|
| Renames a trait, placeholder, Effect, Skill or World Option | Scripts on a character's own stats and traits keep the old name. No offer names them |
| Renames a trait that code reads as `owner.traits.Brave` | No offer |
| Renames a location that code reads as `locations.Cellar`, `entities.Mira.move("Cellar")` or `items.Torch.give("Cellar")` | No offer |
| Renames an item, a Currency, a Body or a Slot | No offer in any case |
| Renames a trait that code reads through a variable, as in `const traits = owner.traits` | No offer. Four bundled worlds use this line |
| Puts a **Placeholder Chip** in a location's name, then writes `location.move("Town Gate")` | Test Code accepts it. In play the location is "Oakham Gate", so the script fails |
| Writes `effects.Poisned.apply(persona)` | No mark in the editor. The script fails in play |
| Types inside `effects[""]` or `location.move("")` | The editor suggests stat names |
| Types after `items.` | No suggestions |
| Writes `location.name === "Cellar"`, an example from the Scripts Reference | World Doctor reports an error: "looks up the unknown stat name “Cellar”" |

v3.12.0 has the World Doctor false error, the short script list for renames and the location name fault.

## Solution

The code editor knows every name that a script can use, in every form. It suggests the right names, marks the wrong ones, and updates them after a rename. World Doctor reports a wrong name in any script, also in one that the author has not opened.

## Rulings

All from the user, 2026-12-31.

- **Q1.** One spec. Its first ticket makes every rename read the full script list, and it can land alone.
- **Q2.** Trait and placeholder renames follow `owner.` by the rule that stat renames have. The reference changes when the owner is certain. Otherwise the dialog lists it for the author to check.
- **Q3.** Items, Currencies, Bodies and Slots get the **Update Code References** dialog.
- **Q4.** A rename follows a name compared as text, such as `location.name === "Cellar"`, where the kind is certain. A variable of the author's own stays as written, unless the editor can tell what it holds.
- **Q5.** An unknown Effect, item, Skill, Currency, Body or Slot is an error. An unknown location is a warning, because play can rename one. (Q14 replaces the part about locations.)
- **Q6.** Suggestions fit the place: maps, calls and comparisons each suggest their own kind. Text of an unknown kind still suggests stat names.
- **Q7.** Hover cards for the kinds that have none are a separate effort with its own session (`script-name-cards`).
- **Q8.** When two entries of a kind share a name, a rename lists the references for the author to check. Locations change from silence to a list.
- **Q9.** World Doctor reports unknown names in every script, item, Effect and Skill scripts included. This is the last ticket.
- **Q10.** A comparison with a name that the world does not have gets a warning, never an error.
- **Q11.** The tests are one shared table over the four existing entry points. World Doctor and the dialog keep their own test files.
- **Q12.** The World Doctor false error goes away with the World Doctor ticket. It gets no earlier fix.
- **Q13.** Scripts reach a location by its fixed name in play too, as in the editor and in Test Code. Today a location with a Placeholder Chip in its name has its rolled name in play. (After the review)
- **Q14.** An unknown location is an error as a map key and in a call. Q13 removes the reason for a warning. A comparison keeps the warning of Q10. (After the review)
- **Q15.** Unclear `owner.` references in Blueprint scripts are listed too. Stat renames skip them today, so stats change as well. (After the review)
- **Q16.** Tickets 10, 11 and 12 fix the nine gaps that the check after ticket 09 found. The user chose all nine. The spec session wrote the rules for them, which the sections below hold. (After the landings)

Q4 replaces the sentence in the Skills guide that says `skill.name === "Mend"` stays as written.

## User Stories

1. As an author, I want a rename to update scripts on a character's own stats and traits, so that no script keeps the old name.
2. As an author, I want a rename to update the scripts of stat and trait links, so that a character's own version of a script also works.
3. As an author, I want a trait rename to update `owner.traits.Brave`, so that scripts written for the owner keep working.
4. As an author, I want a placeholder rename to update `owner.placeholders.Hair`, for the same reason.
5. As an author, I want a placeholder rename to update `items.Sword.placeholders.Edge`, so that an item's own placeholders are safe to rename.
6. As an author, I want unclear `owner.` references in item, Effect and Skill scripts listed, so that I decide which owner I meant.
7. As an author, I want an item rename to offer script updates, so that `items.Lantern.give(persona)` does not fail.
8. As an author, I want the same offer for a Currency, so that a shop script does not fail.
9. As an author, I want the same offer for a Body, so that `persona.body = "Wolf"` does not fail.
10. As an author, I want the same offer for a Slot, so that `entry.equip("Left Hand")` still equips.
11. As an author, I want a location rename to update every form that names it, so that I do not have to know which forms the editor reads.
12. As an author, I want a rename to update `location.name === "Cellar"`, so that my condition does not become false without an error.
13. As an author, I want a rename to update a name in a `switch` case, so that both ways to compare work the same.
14. As an author, I want a rename to leave my own variables and plain text alone, so that a sentence with the word "Cellar" does not change.
15. As an author, I want a rename to list the references when two entries share the name, so that the wrong one does not change.
16. As an author, I want a rename of a placeholder to update the names built from it, so that `items["Iron Sword"]` follows its **Placeholder Chip**.
17. As an author, I want Find and Replace to make the same offer when it changes a name, so that both ways to rename are safe.
18. As an author, I want an error on an Effect, item, Skill, Currency, Body or Slot that my world does not have, so that I see the typo before I play.
19. As an author, I want a close name suggested in that message, so that I can fix the typo in one click.
20. As an author, I want an error on a location that my world does not have, as a map key or in a call, so that I see the typo before the script fails.
21. As an author, I want a warning on a comparison with a name that my world does not have, so that a typo in it is visible.
22. As an author, I want no mark on a name that a script can create, such as in `discover("Mira")`, so that correct code stays clean.
23. As an author, I want `items.` to suggest my items, so that I do not have to remember exact names.
24. As an author, I want `effects[""]`, `items[""]`, `skills[""]`, `currencies[""]` and `options[""]` to suggest their own names, so that I do not insert a stat by mistake.
25. As an author, I want `location.move("")` to suggest my locations, so that I can pick a place.
26. As an author, I want `entry.equip("")` to suggest my Slots and `persona.body = ""` to suggest my Bodies.
27. As an author, I want `location.name === ""` to suggest my locations, so that comparisons are as easy as map keys.
28. As an author, I want text of an unknown kind to suggest stat names, as today, so that I lose no help.
29. As an author, I want Find All Uses on a location to list every form that names it, so that I trust the list before I delete it.
30. As an author, I want Find All Uses to list comparisons for the kinds that have it, so that the list matches what a rename changes.
31. As an author, I want World Doctor to report an unknown name in any script, so that a world that broke in an old rename tells me.
32. As an author, I want World Doctor to read item, Effect and Skill scripts, so that no script is left out.
33. As an author, I want World Doctor to accept `location.name === "Cellar"` when Cellar exists, so that correct code gives no error.
34. As an author, I want World Doctor and the editor to agree about a name, so that I do not have to guess which one is right.
35. As an author of a World Tool, I want the same help in its script, so that Tools and Scripts work alike.
36. As a maintainer, I want one place to add a new kind of name, so that a new feature cannot miss a reader.
37. As a maintainer, I want a test that fails when one reader misses a kind, so that the gap cannot come back.
38. As an author, I want a location with a Placeholder Chip in its name to have one name in scripts, so that code that passes Test Code also works in play.
39. As an author, I want a rename to follow a variable that I set to a map or a name, so that shorter code is as safe as long code.
40. As an author, I want unclear `owner.` references in Blueprint scripts listed, so that no Blueprint keeps the old name without a notice.
41. As an author, I want a dismissed World Doctor finding to stay dismissed and to hide no other typo, so that I can trust the list.
42. As an author, I want no false error in the editor of a library character, so that I can write its scripts without an open world.

## Implementation Decisions

**The module**

- The existing resolver is the module. It answers one question: which Script Names does this code hold, and what does each mean? An answer has the kind, the name, its place in the code, the form it is written in and the route it is reached by.
- It gains these kinds: World Option, Effect, item, Skill, Currency, Body and Slot. It also gains Opening, Media Entry and Layer, which have their own readers today.
- It reads the code, and it knows which globals the script's home has. It does not know the world's lists. Each caller compares the answer with the names it has.
- Its answer for one position covers every form in the table below, not only map keys. It gives the same facts as the answer for the whole code, and all possible kinds. Suggestions and hover cards need it.
- It gains an answer for the whole code, which warnings, renames, Find All Uses and World Doctor need.
- The form matters when two entries share a name. A map key reads one entry. Compared text fits every entry with that name.
- The answer for the whole code also has a Layer key whose owner is not proven, such as `rig.layers.Hat`, and it says so. A Layer rename needs that key. It gets no suggestion, card or warning.
- No reader keeps its own list of maps, calls or members that hold a name. The separate readers for `location.move`, media names, Opening names, Body writes and compared stat names go away as their callers move.

**The forms of a Script Name**

| Form | Examples |
|---|---|
| Map key | `effects.Poisoned`, `items["Iron Sword"]`, `locations.Cellar`, `owner.traits.Brave`, `items.Sword.placeholders.Edge` |
| Text in a call | `location.move("Cellar")`, `entities.Mira.move("Cellar")`, `items.Torch.give("Cellar")`, `entry.moveTo("Mira")`, `entry.equip("Left Hand")`, `effects.Poisoned.apply("Mira", { from: "Viper" })`, `effects.Poisoned.remove("Mira")`, `currencies.Coin.balance("Mira")`, `currencies.Coin.pay(persona, "Gatekeeper", 5)`, `player.show("Harbor")` |
| Assigned text | `persona.body = "Wolf"`, `entities.Mira.image = "Mira Wounded"` |
| Compared text | `location.name === "Cellar"`, `trait.name === "Wounded"`, `entry.item === "Wand"`, `entry.slot === "Left Hand"`, `entry.owner === "Mira"`, `guard.location === "Gate"`, `persona.body?.name === "Wolf"`, `"Lantern" in items` |

- Compared text covers `===`, `!==`, `==` and `!=` in either order, and `switch` cases, as Openings have today. It also covers a name before `in` and a map.
- A call that takes an entity or a location accepts both kinds. The module gives both possible kinds, and the caller looks in both lists.
- Only four places accept an id: the two `move` calls, `equip`, and the entity key before `.diary`. There, the id of an entry of the right kind is known, and a rename leaves it alone. Everywhere else an id is an unknown name.
- `discover("<name>")` can create a character. Its name gets no warning.
- Text with a `${}` in it is not a Script Name. Text in backticks without one is, and so is text with an escaped quote. A rename keeps the quote style. This holds for media, Opening and Layer renames too, which leave backtick text alone today.
- Empty text in a comparison gets no warning, because many members read `""` for none. It still gets suggestions. Openings keep their current warning.

**When a kind is certain (Q4)**

- The kind is certain when the tree shows what the expression is. It can be a global, a map, a map entry, a documented member or one element of a known list.
- A member counts when the Scripts Reference says it holds a code name, an entry or a list of one kind. Examples are `instance.location`, `args.target`, `location.items` and `body.slots`.
- A variable that the code sets once to such an expression is certain too. After `const traits = owner.traits`, `traits.Brave` is a trait of the owner. After `const place = instance.location`, `place === "Cellar"` names a location. The bundled worlds use both.
- `args.from`, `args.to` and `opening.owner` can be an entity or a location, so the answer gives both kinds.
- `args.targets` holds entities that the code does not name, as `location.present` does. So does `args.from`, `args.to` or `opening.owner` where the code reads a member that only an entity has, such as `stats`. This holds for map keys and for text (ticket 13).
- The `args` of a World Tool are the author's own, so their kind is unknown.
- A variable has its meaning only inside its own function. A variable that the code sets twice is unknown.
- A variable that starts empty and gets one value later is set once: `let m; m = owner.traits;`. A start value of `null` or `undefined` counts as empty.
- `Object.values(entities)` and `Object.entries(entities)` hold entities that the code does not name, as `location.present` does. Their callbacks, `for...of` loops and `find` results are certain. The second part of an `Object.entries` pair is the entity.
- Proof wins over a guess. Today, a callback that also reads `self` or `stats` turns its variable into a stat. Such a guess can still give suggestions, but it is never certain.
- So `persona.skills.some((skill) => skill.name === "Mend")` is certain. A `skill` that the author declares from an unknown value is not.
- A rename never changes text of an unknown kind. The dialog does not list it either.

**Location names in play (Q13)**

- Play gives scripts the fixed name of every location: as a map key, in `location.name`, in the members that hold a location's name, and in the calls that take one.
- What the player and the AI read does not change. A location's description keeps its rolled text.
- A script that uses the rolled name stops matching. A script that shows `location.name` to the player shows the fixed name. The changelog says both. The placeholder's own `text` still gives the rolled value.
- Formaquestion Tools and its code test keep the player's names in play. ADR-0014 gives them player text only, and the fixed name holds the placeholder's own name.
- No bundled world has such a location.

**Renames**

- Every kind reads the one full script list: world, World Tool, item, Effect, Skill, stat, trait, entity-owned stat, entity-owned trait, and both kinds of link override. The short second list goes away.
- The owner rule (Q2) is one function for stats, traits and placeholders. It decides "certain", "check" or "leave". A reference is certain when only the renamed entry can answer it, as in stat renames today. An entity that the code does not name, such as `e` in `e.traits.Brave`, follows the same rule.
- An unclear `owner.` reference goes on the check list in every script, Blueprint scripts included (Q15).
- Compared text can mean any owner's entry. It changes when only the renamed entry has that name. Otherwise it goes on the check list. A Blueprint and its links count as one entry.
- The persona rules stay. A `persona.` path that two playable entities can answer keeps its current result.
- A shared name (Q8) makes each reference an entry on the check list, for every kind. Effects, Skills, World Options, entities, dictionaries and traits change from "all at once" to this list. Openings and Layers keep their own rules. For two locations of one name, the list has their `location.move` calls too.
- A name that an entity and a location share counts as shared in a call that accepts both.
- A rename to a name that another entry has raises no dialog, as today. The old references then get the mark for an unknown name.
- A placeholder rename also moves the code names that its Placeholder Chip is part of. Today it does this for stats, traits, entities and dictionaries. It gains items, Effects, Skills, Currencies, World Options, locations, Bodies and Slots, where the name can hold a chip.
- A Copy is always named after its Blueprint. So a rename of a Blueprint placeholder renames its Copies too, and scripts that name a Copy follow. Today a Copy keeps its old name in play, and the rename changes compared text only, which breaks the script. A Copy whose name differs already changes with the next rename. No world changes when it loads.
- In the dialog, each row names what the code names. After a rename of Metal, the row for `items["Metal Sword"]` says "Metal Sword" and its new name, never "Metal". The lead sentence names the shared name when all rows share one. Otherwise it says that other things share these names.
- Items, Currencies, Bodies and Slots raise the dialog from their name fields, with the timing the other name fields have. A Slot is refused in play today when its name is unknown, so its old name breaks the script as well.
- Find and Replace raises the same dialog for each kind whose name it can change. It gains items, Effects and Skills, and with ticket 12 also Currencies, Bodies, Slots and World Options.
- The check list has text for stats only. Ticket 06 gives it text that fits every kind.

**Warnings**

| Name | Severity |
|---|---|
| Effect, item, Skill, Currency, Body, Slot, location | Error |
| Any kind in compared text | Warning |
| Stat, trait, World Option, entity, dictionary, placeholder, Opening, Media Entry, Layer | As today |

- A call that takes an entity or a location gives a warning when neither list has the name. An unknown character is a warning, and the call accepts one. Where the box has no list for one of the two kinds, the name gets no mark.
- `options.hasOwnProperty("Gore")` works in play, so a built-in object method on `options` gets no mark. The other maps do not have these methods in play, so `stats.hasOwnProperty` keeps its error.
- An item's, Effect's or Skill's own placeholder is a warning, as an entity's is. So is a dictionary entry.
- Items are an error because scripts can name only authored items. The `items` map leaves out items made in play.
- A key on `owner.traits` is checked against the traits of the same owners that `owner.stats` uses today. It is always a warning. Where those owners are unknown, it gets no mark.
- A stat or trait of an entity that the code does not name, such as `e.traits.Brvae` in a loop over `location.present` or `Object.values(entities)`, gets no mark, as today.
- An item, Effect or Skill script does not know its holder. There, `owner.stats` and `owner.traits` are checked against every stat and trait that an entity of the world can hold, and a typo is a warning, as in a Blueprint script. Today the editor marks every such stat name as an error, also a correct one.
- A known Slot is any Slot of the world, not only one on the holder's Body.
- A message offers the closest name, as the current messages do.
- A caller that has no list for a kind gives no warning for it. A user Tool has no open world, so its script stays clean.
- The editor of a library entity has no open world either. There, the lists for Effects, items, Skills, Currencies, Bodies, Slots and locations are absent, not empty. A library character cannot bring its own.
- The editor gets these lists from the same place as its current ones, under their code names. Bodies and Slots are new there.
- A warning on a character's name says that a library or discovered character can have it.

**Suggestions**

- Inside quotes, the module says which kind fits the place, and the list holds that kind. A place that accepts an entity or a location suggests both.
- A certain kind that has no list in the editor suggests nothing, and never stat names. Media Entries and Layers have none. Openings have one, so `opening.name === ""` suggests them.
- A Layer's variant is named as a Media Entry, as renames read it today.
- Text that names a placeholder suggests the placeholders of every owner, as text for a stat or a trait does. Today it suggests only the world's.
- After the dot of a map, the list holds the map's own names. A name that needs brackets keeps its current handling.
- After the dot of an entry, such as `items.Torch.`, the list holds that entry's members, as it does for a stat or a location. Those members get their hover card too. The name itself gets its card from `script-name-cards`.

**Find All Uses**

- It keeps its current kinds. For them it lists every form in the table above.
- With a shared name, a map key counts only for the entry that the script reads. Compared text counts for every entry it fits. This is Q16 of `script-name-cards`. When only play can decide which entry a map key reads, the line counts for each entry (Q19 there). A rename lists the line for both (Q8).
- One lookup gives the entries that a name in text fits, for every kind in this spec. Items, Currencies, Bodies and Slots are in it before their renames come. The cards use it too.

**World Doctor**

- World Doctor asks the module. Its rules for names read every script in the world, World Tools included. Its other rules keep their current scripts.
- Its rules for unknown stats, Bodies and media keep their ids and their severities, so a dismissed finding stays dismissed. In a few stat cases World Doctor gives an error where the editor warns, as today.
- All other kinds share one new rule for errors and one for warnings, with the editor's severities. Unknown compared text of any kind goes to the warning rule (Q10). Media is the exception: its own rule is a warning already, so compared media text stays there. A dismissed finding for a compared stat name can come back once, as a warning.
- A finding of a new rule is identified by its kind and name too. So a dismissed typo does not hide a later one in the same script.
- Each finding opens the row that holds the script.
- `location.name === "Cellar"` is a location, so it no longer counts as a stat. A `.name` comparison of an unknown kind gives no finding. Today it does, so a typo in `s.name === "Helth"` with an unknown `s` is no longer reported.
- The rule for a script that overrides a trait reads compared stat names today. It moves to the module.
- Worlds that look clean today can show new findings. The changelog says so.

**Stat moves (ticket 11)**

- The editor refuses to move a stat when a script would read nothing afterwards. That check asks the module, so it sees the names that a rename sees.
- It reads every script in the world. Item, Effect, Skill and World Tool scripts are new there.
- The move goes through when another entry still answers the reference. For an entity that the code does not name, and for `owner` in an item, Effect or Skill script, any entity that has a stat of that name afterwards is enough.
- Compared text stops a move only when the code shows which owner's list it reads, and that list loses the name. In `Object.values(entities.Mara.stats).some((s) => s.name === "Trust")` the list is Mara's. Where the code does not show it, the move goes through.
- The same holds for the moved stat's own script. Text that it compares in its owner's list stops the move when that stat stays behind, as `owner.stats.Nerve` does today.
- A script of a Blueprint stat or trait that no entity links counts for `stats.` and `entities.<name>.`. Its `owner.` names do not stop a move, because it has no owner yet.
- The module gives the owner of the list that compared text reads, where the code shows it. Only the move check uses it. Suggestions, warnings and renames keep their rules.
- The note names the item, Effect, Skill or World Tool whose script reads the stat.

**Find and Replace (ticket 12)**

- It also searches the names of Currencies, Bodies, Slots and World Options, and the other text that a World Option holds.
- A replace that changes one of those names raises the rename dialog.
- A replace that would leave a script with a syntax error leaves that script as it is, and the notice says so. The rename dialog can then offer the correct form. A script that had a syntax error before can still change.
- A replace still changes any matching text in a script, such as a comment. The author asked for that.

**Files**

- The world and save export shapes do not change.

**Documents**

- The Scripts Reference lists what a rename updates. It gains the new kinds and the comparisons.
- The Skills guide loses "stays as written" (Q4). The Items guide, which also covers Currencies, gains the rename offer.
- The changelog gets one entry per ticket that a player or author can see. The World Doctor false error gets a Fixed line, because v3.12.0 has it.
- The glossary has **Script Name**.

**Build order**

| Ticket | Work | Needs |
|---|---|---|
| 01 | Every rename reads the full script list (Q1) | — |
| 02 | The module names every map key, for one position and for the whole code. Suggestions for map keys move to it (Q6). In `script-name-cards`, the cards on map keys and their Find All Uses wait for this ticket | — |
| 03 | The module names every text form. Suggestions in quotes move to it. | 02 |
| 04 | Play gives scripts the fixed location names (Q13) | — |
| 05 | Warnings move to the module (Q5, Q10, Q14) | 03, 04 |
| 06 | Renames read map keys from the module: `owner.` routes, shared names and chips. The check list gets its text for every kind (Q2, Q8, Q15) | 01, 02, 04 |
| 07 | Renames and Find All Uses follow names in text, together, so that both agree (Q4). In `script-name-cards`, the cards on text, the Body and Slot cards, and Find All Uses for text wait for this ticket. It uses their lookup for map keys | 03, 06, `script-name-cards/01` |
| 08 | The dialog for items, Currencies, Bodies and Slots, and for Find and Replace (Q3) | 07 |
| 09 | World Doctor (Q9, Q12) | 05 |
| 10 | Names that the readers still miss, Copies included (Q16) | — |
| 11 | Stat moves read every script through the module (Q16) | 10 |
| 12 | Find and Replace: four more kinds, and no broken script (Q16) | — |
| 13 | The gaps of the close review: entities in `args` and `opening.owner`, an unlinked Blueprint stat in compared text, and small fixes | — |

## Testing Decisions

A good test gives code and a world, and asserts what the author gets: the suggestions, the marks, the changed code or the listed uses. It does not assert the module's calls.

**The shared table (Q11).** Each row is one way to write a name: its kind, its form and its route. Each row runs through the four entry points that the editor calls: suggestions, warnings, rename and Find All Uses.

- A correct name gives no mark. A typo gives the severity from the table above.
- The suggestions at that place hold the name and no name of another kind.
- A rename changes that name and nothing else. An `owner.` or shared-name row expects the check list.
- Find All Uses lists the place, for the kinds that have it. A kind without it says so in the row.
- A row for each script home proves that a rename reaches it.
- The table is typed by kind and form, so a new kind or form without a row fails the typecheck. The types come from the module's own kinds and forms. Ticket 02 has the map keys, and ticket 03 adds the text forms with their kinds and rows.
- Some rows expect no name: the author's own variable, plain text, a global that the code declares again, and `args` in a World Tool.
- Some rows guard certainty: a callback that also reads `self`, a variable set once, and a variable set twice.
- One row has backticks and one has an escaped quote.
- The rows stand in one file. Each of the four readers has its own test file with its own list of rows that are "not yet", each with the ticket that fills it. Ticket 07 leaves none.

The current files for suggestions, warnings, renames and Find All Uses are the prior art. Their cases stay, and a case that the table repeats goes away.

**World Doctor.** Its rule tests are the prior art. Add: a typo of each kind in a stat, item, Effect and Skill script, the correct `location.name === "Cellar"` with no finding, and a dismissed stat finding that stays dismissed. Add two typos in one script, where the author dismisses one and the other stays. Every bundled world gives no new finding, or the ticket fixes the world.

**Location names in play.** The tests of what play gives a script are the prior art. A location has a Placeholder Chip in its name. A script moves to it by the fixed name and reads that name back. The player still sees the rolled name.

**The dialog.** Its component test is the prior art. Add one rename from each new name field, and the check list for a trait.

**Speed.** The editor asks the module on each key press. Today a check of the largest bundled script takes about 1 ms. Ticket 02 measures the largest bundled script before and after.

## Out of Scope

- Hover cards for text forms, and hover cards and Find All Uses for Effects, items, Skills, Currencies, World Options, Bodies and Slots. The `script-name-cards` effort has them (Q7).
- Names in a list test or in a list of text, such as `location.children.includes("Cellar")` or `["Upper Half", "Lower Half"]`. Two Emberwatch items use the second form, so an item rename there needs a check by hand.
- Names from destructuring, such as `const { name } = location`.
- The false errors for stats and World Options that the editor of a library entity can give today.
- A World Option name in `options.hasOwnProperty("Gore")`. A rename leaves it as written, and nothing marks it. The app check found this, and the user keeps it (2026-12-31).
- The dialog's label for a world script, "World script 3", which leaves out the script's name. It is older than this effort, and the user keeps it (2026-12-31).
- A Copy whose stored name differs, when the author types a new Blueprint name and then types the old one back. The Copy takes the Blueprint's name with no dialog. Undo restores it.
- One shared list of item, Effect, Skill and World Tool script boxes. Five files keep their own.
- Group names, such as `traits.Brave.group === "Oaths"`, and Effect tags.
- Placeholder values, item States, weather and other fixed words.
- The script preload, which misses Skill scripts and characters' own trait scripts. It is a separate fix from the same architecture review.
- A repair of scripts that an earlier rename already broke. World Doctor reports them.
- Text written by the AI, and names in prompts and descriptions.

## Further Notes

- **Accepted gaps**, from the check after ticket 09. A Layer rename that two Layered Images share misses an image that the code writes in an unusual way, because `namedImageWrites` reads plain text only. It is the one reader outside the module that stays. `"" in owner.traits` suggests the names of every owner. With two characters named Mara, Find All Uses and the marks count the later one, also while the player plays the earlier one.
- **Known loss.** World Doctor no longer guesses that an unknown `.name` comparison means a stat. The old loop `stats.find(s => s.name === "X")` is rewritten to `stats.X` in a global stat's scripts when a world loads, so few scripts still have it.
- The backlog note in the `owner-route-open-stat-writes` spec about trait and placeholder renames is done by ticket 01.
- The world-tools ruling Q50 covers `location.move` only. Q4 and Q8 here extend it.
- When two entries share a name, the run does not always pick the same one. A `locations` key reads the last one, and `location.move` takes the first. The check list leaves the choice to the author.
- Skills are unreleased, so their rename gap reaches no player if ticket 01 lands before the next release.
