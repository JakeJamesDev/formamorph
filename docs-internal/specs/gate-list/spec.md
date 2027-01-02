# Spec: Gate List

Status: done
Status note: Closed on 2026-12-26. Tickets 01–08 landed; the last landing is a726fa76b. The first review found three gaps, and ticket 08 fixed them. 1 gap deferred to the backlog. Gates green on 2026-12-26, after a fix to a shared test cache that turned `scripts/selectionReplay.test.mjs` red in full runs.
Spec session: gate-list — spec

One list names every Gate: every place in a world that holds Requirements. World Doctor, the move checks, and the code that duplicates, imports and exports a character all read it, so none of them misses a Gate.

This spec comes from the architecture review of 2026-12-25, candidate 1.

## Problem Statement

A world holds Requirements in 17 kinds of place. About ten places in the code list them by hand, and the lists differ. Each case below was run on the real code on 2026-12-25, at 29075271b, unless it says otherwise.

- **World Doctor misses a weather that the world does not allow.** The warning never comes for a world stat's Enabled or a Skill's Requirements. The other 15 kinds get it. The world stat fault is in v3.12.0. Skills are not released yet.
- **World Doctor misses a percent of a stat with no range.** It warns for 4 kinds: a world trait, a character's own trait, a trait Link and a character's image. It says nothing for the other 13.
- **A trait moves into Blueprints while a Condition still reads it.** Only 3 kinds stop the move: a world trait, a character's own trait and a trait Link. After the move, World Doctor says nothing about the other 14.
- **A stat moves into Blueprints while a Condition still reads it.** No Condition stops it. Six Gates were tried, and each one lost the stat.
- **A stat moves to a character in the same way.** A world trait, a world stat, a location and a Condition on "You" each lost the stat.
- **A trait moves to a character with no check at all.** A world trait that another world trait requires was dragged to a character, and the move went through. World Doctor then says nothing when a stat, location, Skill, item or another character's Enabled reads that trait.
- **A duplicated character can still read the original.** Albus's trait requires "Albus's Honor". The copy's trait still asks the first Albus, so it never unlocks.
- **Detach loses the trait.** A character links a Blueprint trait, and her Enabled requires it. After Detach, her Enabled still looks for the Blueprint, so she leaves the game. A Condition elsewhere that names her as the owner loses the trait too.

Apart from the Duplicate fault above, duplicate, import and export are correct on every kind of Gate a character has. They still keep lists of their own. New kinds of Gate arrive often: the stat gate came on 2026-11-30 and Skills on 2026-12-21, and both were missed by at least one list.

The words differ too. The app calls one alternative a requirement and one check a condition. The code calls them a requirement row and a requirement.

## Solution

- World Doctor gives the same warnings for every Gate.
- The editor refuses a move that would make a Condition lose its trait or stat, and it names what reads it.
- World Doctor reports a Condition on a trait that its reader can never have, so worlds that are already broken get a message.
- A duplicated character reads its own traits and stats, and Detach keeps Conditions working. Import and export work as they do today.
- The code uses the app's words: a Gate holds Requirements, and a Requirement holds Conditions.

A new kind of Gate is added in one place, and every reader and rewriter in this spec gets it.

## Rulings

| # | Ruling |
|---|---|
| Q1 | One list serves World Doctor, the move checks, and the code that duplicates, imports and exports. The code that checks Conditions during play stays outside. |
| Q2 | A Condition in any Gate stops a trait's move into Blueprints. |
| Q3 | A Condition in any Gate stops a stat's move into Blueprints. |
| Q4 | The warning for a percent of a stat with no range covers every Gate. |
| Q5 | Conditions also stop a move between owners, for stats and traits. A Condition stops a move only when it can read the item before the move and not after. |
| Q6 | The words match the app. A **Gate** holds **Requirements**, and a Requirement holds **Conditions**. "Requirement Row" goes away. An image's Visibility Rule keeps its name and is a Gate. |
| Q7 | World Doctor reports a Condition on a trait that its reader can never have, as it does for a stat. |
| Q8 | The list and World Doctor land first, then the move checks, then duplicate, import and export. |
| Q9 | The code takes these words in the whole type family and its helpers, not only in the two main types. |
| Q10 | The rename lands before everything else, on its own. |
| Q11 | A move is refused when anyone who could read the item before cannot after, even when others still can. |
| Q12 | This work also fixes the Duplicate fault and the Detach fault. |

Q2, Q3 and Q5 extend the Entity Stats rulings Q80 and Q81, and replace the list of trait readers in its Q82. They also replace the line in Q82 that nothing inside Blueprints is a reader (D9). Q11 and Q12 come from the review of this spec on the same day.

**Derived, not asked.** The user saw D1 to D6 before confirming. The rest follow from the rulings or from what the code does today.

- **D1.** An Override of a Gate is a Gate. The Blueprint value stored beside it is a snapshot. It is not a use, but a rewrite still updates it. Chip Fields D1 works the same way. An Override for an item that its Link no longer brings is read by nobody. It stops no move and gets no World Doctor finding, but it stays stored and a rewrite still updates it.
- **D2.** A Condition that already reads nothing does not stop a move. The trait check of today is stricter, because it stops on any Condition that names the trait. A few moves that are refused today become possible.
- **D3.** A Condition that moves along with the item does not stop the move. The moved item's own Gates don't stop it either. World Doctor reports what they lose.
- **D4.** The refusal names the first thing that reads the item, as today. A group drag is refused when anything inside it is read (Entity Stats Q80).
- **D5.** Each check and each rewriter runs on one shared test world with a Condition in every Gate. A Gate that is missing from the list fails a check.
- **D6.** The file format page, the Design System page and ADR 0018 drop "Requirement Row". Past changelog entries keep it.
- **D7.** The move checks and World Doctor use one test for "can read". A Condition can read a trait or stat when an owner it reads holds it, as its own or through a Link. When none does, it reads the world's own one outside Blueprints, if there is one. A trait group counts while it holds at least one trait. A row that gives a trait picks from what its holder already has, so it adds no case.
- **D8.** A Condition with Not follows the same rules. On a trait that nobody can have, it always holds and does nothing, so World Doctor reports it.
- **D9.** Several owners can read one Gate: the users of a Skill, the holders of an item, and each playable character for "You". World Doctor reports a lost target only when none of them can read it. The move checks judge each of them (Q11). A Blueprint's Gate is judged for each entity that links it, and a Layered Image's for each entity that uses it, as today. A Blueprint's Gate that no entity links stops no move and gets no Q7 report. The percent warning comes only when every stat the Condition can read has no range.
- **D9a.** The users of a Skill are the owners that can get it. An entity can get a Skill from its own list, or from its own or linked trait that grants it. The player can get it from a world trait outside Blueprints. When an item or an Effect grants the Skill, everyone can. A Skill that nobody can get yet is read as everyone's, and there a loss counts only when nobody can read the item afterwards. Anyone can hold an item.
- **D10.** World traits, own traits and trait Links keep the World Doctor rules they have. The percent warning is the exception, because Q4 covers Blueprint traits too. A Condition on one also gets the Q7 report, unless a present rule reports that Condition or says that its trait can never unlock. A rule that reports a whole Requirement as one that can never be met counts for each Condition in it.
- **D11.** The code that keeps a library item's lost targets pairs two versions of one character. It takes the Gates from the list and keeps its own way to pair them. A Layered Image in a gallery pairs by its files, which are the pictures of all its Variants. When two stored images have the same files, the name decides between them. When none has the same files, the one stored image with the same name is used, unless another entry already matches it by its files. Inside a Layered Image, a Layer pairs by id, then by name, and a Variant by its picture. When two candidates still match, the one in the same place is used, but only when the pictures of that list are the same and in the same order as the stored ones. Otherwise none is used. A stored image goes to one entry only. An entry with the same files and the same name takes it first. When two of the other entries could take it, neither does. Variants follow the same rule.
- **D12.** Migrations of old files keep their own lists. They read old shapes, and a shipped migration does not change. The code that parses a card from a file also reads its fields by hand, because it checks data that nobody has checked. A test sends each Gate of an entity through export and parse, so a new Gate that the parser misses fails.
- **D13.** The rename changes no stored key, no script name, no text in the app and no dev route. One exception: the Design System showcase's tab `requirement-rows` becomes `requirements`, because only the Design System page names it.
- **D14.** A duplicate's Condition that names the source as its owner names the copy, for traits and stats. A Condition on any other character keeps its target, also when the same folder copy duplicates that character. "Playing as" follows the same rule.
- **D15.** Detach rewrites the ids of the traits and groups it copies in every Gate of that entity, and in every Condition elsewhere that names the entity as its owner. Inside the entity's own Gates, only a Condition with no owner or with the entity as its owner is rewritten. One that names "You" or another entity keeps its target. A Condition that several owners can read, such as a Skill's, keeps its target, because the others still need it. World Doctor gives no warning while one of them can still read it. That is a known limit. A detached stat keeps its id, so it needs no rewrite. When another Link of the entity brings a Gate that reads a detached item, Detach stores an Override on that Link that names the copy. The Blueprint value stored beside any Override keeps its ids on a Detach, because the Blueprint itself does not change. The exception is a Blueprint's Condition that names the entity as its owner: Detach rewrites it on the Blueprint, and the stored value follows. When the rewritten Blueprint already gives the entity the right Gate, Detach stores no new Override. An Override that the Link held before the Detach stays, even when it now equals the Blueprint. A library entity can store trait ids that the world does not have. There, Detach finds the trait by its name, when exactly one world trait has that name.

## User Stories

### World authors

1. As a world author, I want a warning when a stat's Enabled names a weather my world does not allow, so that the stat does not stay off without a reason.
2. As a world author, I want the same warning for a Skill, so that the Skill can be used.
3. As a world author, I want a warning when any Gate compares a percent of a stat whose min equals its max, so that I can use a raw number.
4. As a world author, I want each warning to open the stat, Skill, location, item or character that holds the Gate, so that I can fix it at once.
5. As a world author, I want the editor to refuse a trait's move into Blueprints while a stat's Enabled reads it, so that the stat keeps working.
6. As a world author, I want the same refusal when a Skill, a Routine, a location, an item, an image, a Layered Image or a character's Enabled reads the trait, so that nothing breaks without a message.
7. As a world author, I want the editor to refuse a stat's move into Blueprints while a Condition reads it, so that stats and traits follow one rule.
8. As a world author, I want the editor to refuse a move from the world to a character when a Condition would lose the trait or stat, so that the drag is safe.
9. As a world author, I want the same check when I drag from one character to another, or from a character to the world.
10. As a world author, I want the refusal to name what reads the item, so that I know which Requirement to change first.
11. As a world author, I want a move to go through when every Condition can still read the item, so that the check does not stop good moves.
12. As a world author, I want a Condition that is already broken not to stop a move, so that I can repair the world in any order.
13. As a world author, I want a group drag refused when something inside it is read, and the note to name that item.
14. As a world author, I want World Doctor to report a Condition on a trait that its reader can never have, so that I can repair a world where the trait already moved.
15. As a world author, I want no report when a Link brings the trait to the reader, so that good worlds stay clean.
16. As a world author, I want no report when at least one possible user of a Skill has the trait, so that shared Skills stay clean.
17. As a world author, I want one finding per broken Condition, so that the list stays short.
18. As a world author, I want a duplicated character's Conditions to read the copy's own traits and stats, so that the copy works without the original.
19. As a world author, I want an imported character's Conditions to find the traits of my world by name, as today.
20. As a world author, I want an exported character to carry the names its Conditions need, as today.
21. As a world author, I want an update from my library to keep targets that my world lost, as today.
22. As a world author, I want a character's Conditions to follow a trait I detach, so that the character stays in play.
23. As a world author, I want a move refused when only some characters would lose the trait, so that no character's Skill stops without a message.

### Players

24. As a player, I want stats, Skills and places to turn on when their requirements are met, so that a world plays as its author planned.

### Developers

25. As a developer, I want to add a kind of Gate in one place, so that every reader and rewriter in this spec gets it.
26. As a developer, I want a check to fail when I add a Gate field and do not list it, so that the list cannot go stale.
27. As a developer, I want the code to say Gate, Requirement and Condition as the app does, so that one word has one meaning.

## Implementation Decisions

### The rename

- The type for one alternative becomes `Requirement`. The type for one check becomes `Condition`. The types for the kinds of check follow: Stat, Item, Time, Weather, Opening and World Option Condition. The owner type and the helpers follow too.
- A bare "row" that means a Requirement changes too, in exported and local names, comments and test titles. So does a "requirement" or "req" that means a Condition. A row of a list, a table, a Pin or an effect stays, and so do the slot names in catalog texts.
- About 150 files use the family. The landing has no change in behavior and touches no stored key (D13).
- A name that means something else stays, such as an avatar license requirement.
- Check for open ticket branches that edit these files right before the ticket starts. On 2026-12-25 there were none.

### The Gate module

- One module holds the Gates of each record kind once.

  | Record | Gates |
  |---|---|
  | Trait, world or own | Requires |
  | Trait Link | The Override of Requires |
  | Stat, world or own | Enabled |
  | Stat Link | The Override of Enabled |
  | Entity | Enabled, each Routine's Requires, each image's Visibility Rule, then its own traits, trait Links, stats and stat Links |
  | Location | Enabled, Unlocked, each image's Visibility Rule |
  | Item | Equip Requirements, each image's Visibility Rule |
  | Skill | Requirements |
  | Map Background | Each image's Visibility Rule |
  | Layered Image | Each Variant's Visibility Rule, in the Media List and embedded in a gallery |

- For a record, the module does two things. It reads each Gate, and it returns the record with a function applied to each Condition. A rewrite that changes nothing returns the same object, because callers and memos depend on that.
- For a whole world, it gives each Gate with the record that holds it and what a Condition with no owner reads there. That is enough for World Doctor's finding, for the move checks and for the refusal's name.
- An entity can be read with or without its own traits and stats.
- Text is read from the catalog only when a finding or a refusal is shown, because the module also runs outside the editor.
- The present helpers for one kind of Gate become part of the module or go away. No reader in this spec keeps a list of its own.
- World data, saves and cards do not change shape.
- Formaquestion's answers stay the same, with one addition: a rule in a Layered Image inside a gallery is a use of the trait. A Condition on a trait's group is not a use of the trait.
- A library update also keeps a lost target in a rule of a Layered Image inside a gallery. Today it clears that target.

### Who moves onto it

| Landing | Callers |
|---|---|
| First | World Doctor: the weather warning, the percent warning, the rules for a missing target, and the new report (Q7) |
| Second | The trait and stat checks for a move into Blueprints and for a move between owners |
| Third | Duplicate, import, export, the library update review, the code that keeps lost targets, Detach, and Formaquestion's list of what uses a trait |

### World Doctor

- The weather warning reads the typed list. The untyped search through whole records goes away. A weather that only the stored Blueprint value of an Override names is no longer reported (D1).
- The percent warning keeps its two rules: the image rule for every image, and the trait rule for every other Gate, Layers included. Each finding sits in the section of its record.
- The weather warning stays under Overview, beside the warning for an Opening's weather, because the list of allowed weathers is there. A click opens the record that holds the Gate. For the Map Background and a Layered Image, that is their record in the Media tab.
- A Blueprint's Gate, on a trait or a stat, gives the percent warning once, on the Blueprint. It comes when every stat that its linking entities read has no range. One that no entity links reads the Blueprint stats, then the world's. A Link reports only a Condition that its Override adds.
- The rule ids and the present messages stay. A finding opens on the record that holds the Gate, and names an image or a Layer as today.
- The report for Q7 is part of the rules for a missing target. Its message says that the reader does not have the trait, or any trait in the group. It does not say that the world has no such trait.
- A Blueprint's Gate gives one report for each entity that links it and cannot read the target, on that Link. A Condition that names its owner or "You" reads the same for every linking entity, so it gives one report, on the Blueprint.
- A Layered Image embedded in a gallery gets the missing-target rule too, with the present Layered Image texts. It sits on the record that holds the gallery, in that record's section.
- The user approved these texts. They are in all UI languages, and a Layered Image that an entity uses keeps its present texts. Any other Layered Image takes these texts for a trait or group that exists but is out of reach, with the Layer and the Variant as the subject.

  | Case | Text |
  |---|---|
  | A trait | "Smite" requires "Paladin", which names a trait its owner doesn't have |
  | A group | "Smite" requires "any Class", which names a group its owner has no trait from |
  | With Not | The text for a trait or a group, then ", so it always holds" |
  | Beside other Conditions | The text for a trait or a group, then ", so ... never holds" with the Requirement, as the stat text does today |

### The move checks

- Traits get a check between owners, which they do not have today. Stats keep Entity Stats Q80 and gain the Conditions.
- Each check compares what a Condition can read before and after the move, with the test in D7. Links are resolved on both sides, because a move into a linked Blueprint group can keep the item in reach.
- The checks run on a move into Blueprints and on a move between owners. A move between groups of one owner is not refused, even when it empties a group that a Condition reads. World Doctor reports that.
- The checks judge an owner only when it reads the Gate before and after the move. When a move also takes away the owner's Skill, or its Link to the Gate, the owner has nothing to lose. When nobody can get the Skill after the move, D9a decides: the move is refused when nobody can read the item.
- A Layered Image that nothing uses is read like a Skill that nobody can get (D9a). One that an item uses is read as everyone's.
- A Link that moves takes its traits or stats with it, as the stat check counts today.
- The present checks on stat changes and scripts stay as they are.
- The refusal gains the kinds it cannot name yet: a stat, a character, a Routine, a location, an item, a Skill, an image, the Map Background and a Layered Image. The names are in all UI languages.
- The user approved these notes, with "stat" in place of "trait" for a stat:
  - Paladin stays out of Blueprints, because Smite requires it. Remove that requirement first.
  - Paladin stays a world trait, because Smite requires it. Remove that requirement first.
  - Paladin stays Mira's trait, because Smite requires it. Remove that requirement first.
- A Condition on a group needs its own notes. The spec session wrote them from the approved ones:
  - When the group moves, the note names the group: "Class stays out of Blueprints", "Class stays a world group" or "Class stays Mira's group", then ", because Smite requires it. Remove that requirement first."
  - When the group's last trait moves out, the note names the trait: "Paladin stays a world trait, because Smite requires a trait from Class. Remove that requirement first." The other two starts work the same way.
  - When a Blueprint trait moves to an entity, the note starts "Paladin stays in Blueprints", with the same reason after it. A Blueprint stat cannot move to an entity, so it needs no such note.
- A reader inside another record is named with it: "Mira's Smite" for a trait or stat, "Mira's Patrol" for a Routine, "Mira's image 2" for an image. A location, an item, a Skill and an entity are named alone. So are a Blueprint and a Layered Image in the Media List. A Link's Override is named as the entity's: "Mira's Smite". A Layered Image in a gallery is named with its record: "Mira's Armor". The map's are "Map Background image 2" and "Map Background's Armor".

## Testing Decisions

- A good test here calls a function the app already calls and checks what the author would see: a finding, a refusal with a name, or a copy that points at the right trait. No test asserts the list itself.
- No new seam is needed. The tests use World Doctor's rule run, the two tree drops, and the present calls for duplicate, import, export and Detach.
- **One shared world.** It has a Condition in every Gate. Each test loops over the Gates, so a miss names the Gate.
  - World Doctor: each Gate gives the weather warning, the percent warning, the missing target and the Q7 report. The same world with good Conditions gives none of them. A trait's Gate also runs with a Not Condition and with one dead Requirement beside a good one.
  - Move checks: each Gate stops a move into Blueprints and a move between owners, for a trait and for a stat, when it would lose the item. Each refusal names the reader. One row has two Skill users, and only one of them keeps the item.
  - Duplicate, import and export: no Gate keeps an old id or an old name, snapshots included. An untouched record comes back as the same object. The shared world has a Condition that names its own character.
  - Detach: no old id stays in the entity's Gates or in a Condition that names the entity.
- **Moves that must go through.** One row each: the Condition can still read the item, the Condition was already broken, the Condition moves along, the moved item's own Gate, and a Blueprint's Gate that no entity links.
- **Reports that must not come.** One row each: a Link brings the trait, a character reads a world trait, one possible Skill user holds it, a playable character holds it for a Condition on "You", a Blueprint's Gate that no entity links, and a bad weather only in an Override's stored Blueprint value.
- **The guard.** The test of Formaquestion's trait list already walks the World type to every place that holds Requirements, nested lists and new record kinds included. The Gate module takes over that walk. A new Gate fails the typecheck until the list names it or skips it with a reason. A Body's backdrop image is skipped, because the editor offers no rule there.
- Each guard is proved: take a Gate off the list and watch its tests fail.
- The rename needs no new test. The typecheck and the full suite prove it. The type snapshots of a world, a save and an entity change by name only. Each gets an `additive` decision and no new format.
- The bundled worlds run through World Doctor before and after. Each change in the findings is listed and explained in the ticket.
- Prior art: the shared Chip Field world and its tests, the tests of World Doctor's rules, and the tests of the trait tree, the stat tree, own traits and portable traits.

## Out of Scope

- What happens when an author deletes a trait, stat, item or Skill. This is candidate 2 of the review.
- The code that checks Conditions during play (Q1).
- New kinds of Gate or Condition.
- Moves of items, Skills and Placeholders.
- A Condition that a script reads or builds.
- Stat code that reads a trait, when the trait moves between owners. It still stops a move into Blueprints.
- A row that gives a trait that moves.
- A repair for worlds where a trait or stat already moved. World Doctor reports them, and the author fixes them.
- The other candidates of the architecture review.

## Further Notes

- Gate, Requirement and Condition are in the glossary, changed with this spec.
- The changelog needs author entries for World Doctor's wider warnings, the new report and the move checks. The third landing needs an author entry for the Duplicate and Detach fixes. The rename changes nothing that a user sees.
- Existing worlds can show new warnings after the first landing.
- If a 3.12 hotfix is planned, the weather warning on world stats is the released fault. It needs no rename to fix.
