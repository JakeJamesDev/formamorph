# 06: Follow Owners and Shared Names in a Rename

Status: ready-for-human
Blocked by: 01, 02, 04
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. Stat renames hold the owner rule and the check list that this ticket copies to the other kinds.
Spec: `docs-internal/specs/script-names/spec.md` (Renames; When a kind is certain; Q2, Q8, Q15; stories 3 to 6, 15, 16, 39 and 40)

## What to build

Renaming a trait updates `owner.traits.Brave`, and `traits.Brave` after `const traits = owner.traits`. When the editor cannot tell which entry a script means, the **Update Code References** dialog lists the reference for the author to check.

- Renames read map keys from the module, for every kind that has a rename today. Locations gain `locations.Cellar`.
- One owner rule serves stats, traits and placeholders. An unclear `owner.` reference goes on the check list in every script, Blueprint scripts included. Stats change here too.
- An entity that the code does not name is an unclear owner. `e.traits.Brave`, where `e` is one element of a list, has no answer from the module after 02. Add it, so that the check list gets the reference. Stats and placeholders follow the same rule.
- In an item, Effect or Skill script, `self.placeholders.Edge` is the placeholder of the entry that has the script. It has no answer after 02, because the box does not know that entry. Add it.
- The shared table gains rows for a script on an entity's own trait and for a link override.
- A name that two entries of a kind share puts each reference on the check list. Locations gave no offer before, and Effects, Skills, World Options, entities, dictionaries and traits changed them all.
- The check list has text that fits every kind.
- A placeholder rename also updates code that uses the names of items, Effects, Skills, Currencies, World Options and locations that hold its Placeholder Chip. It updates `items.Sword.placeholders.Edge` too. 08 adds Bodies and Slots.
- The `persona.` rules, and the rules of Openings and Layers, stay.

Names in calls, assignments and comparisons wait for 07. `location.move` keeps its current rename until then.

The Scripts Reference says what a rename updates and when it asks.

## Acceptance criteria

- [x] A trait rename updates `owner.traits.Brave` where the owner is certain, and lists it where it is not. The same holds for `owner.placeholders.Hair`.
- [x] An `owner.` reference in an item, Effect or Skill script, and an unclear one in a Blueprint script, is on the check list for stats, traits and placeholders. A reference that only the renamed entry can answer changes, as stat renames do today.
- [x] When two entities have a trait Brave, a rename of one lists `e.traits.Brave` in `location.present.some((e) => e.traits.Brave)` to check. When only one has it, the rename changes it. The same holds for a stat and a placeholder.
- [x] A rename of an item's placeholder updates `self.placeholders.Edge` in that item's script, and leaves it alone in another item's script.
- [x] A rename updates a name that code reaches through a variable set once, and leaves the same name in another function alone.
- [x] With two locations, Effects, Skills or World Options of one name, a rename of one lists every reference and changes none until the author picks it.
- [x] A placeholder rename updates `items["Iron Sword"]` when "Iron" comes from its chip.
- [x] A rename to a name that another entry has raises no dialog, as today.
- [x] The check list reads correctly for a stat, a trait, a location and an Effect. A frame of the trait list is stored: `.scratch/frames/check-list-trait.png`, dark theme, desktop width.
- [x] This reader has no "not yet" row for a map key left.

## Landed

- `src/lib/scriptRenameNames.ts` reads every map key a script holds and decides: change it, or list it.
- Two children of one name under one owner or parent now list the reference (Q8).
- A script of a Blueprint trait or stat that nothing links follows its own Blueprint's names.
- `spliced`, `rewrittenKey` and `statCodeChains` moved to `codeRenameChains`, to break an import cycle.
- Frame: [check-list-trait.png](../../../../.scratch/script-names/frames/check-list-trait.png)

**Not verified:** the dialog in the running app with a real rename. The frame uses the dev fixture.

**For you:**
- Suggestions, warnings and Find All Uses give no answer yet for `self.placeholders` or for an entity the code does not name.
- `Object.values(entities).some((e) => e.traits.Brave)` gets no offer. Only a location's `present` and `entities[x]` read as an entity.
- A chip rename that changes a shared name, such as two items “Iron Sword”, names the placeholder in the dialog text, not the shared name.

**Mutation check:**
- M1 same-behavior: no script reads a stat or trait through a dictionary, item or `self` owner.
- M2 known-debt: no test reaches the `self` case of the hover path.
- M3 known-debt: no test separates the script surfaces for a rename.
- M4 known-debt: as M3.
- M5 known-debt: as M3.
- M6 known-debt: as M3.
- M7 test: changes a persona path that only one entity can read in full
- M8 test: changes a persona path that only one entity can read in full
- M10 test: lists persona.traits where one playable entity holds two traits of the name
- M11 test: changes a persona path that only one entity can read in full
- M13 known-debt: no persona path has two longer chains that differ.
- M14 test: changes a persona path that only one entity can read in full
- M15 known-debt: no test separates the trim of other names.
- M17 same-behavior: every entity id asked for comes from the same entity list.
- M18 known-debt: as M3.
- M19 test: follows a rename of a stat of its own group that its script reads under owner
- M20 test: keeps its optional chaining where the new name needs brackets
- M21 test: is listed in code order, a move call included
- M22 same-behavior: a map set under no kind is never read.
- M23 test: changes self.placeholders in that item’s script, and leaves another item’s script alone
- M24 test: changes self.placeholders in that item’s script, and leaves another item’s script alone
- M25 bar-forbids: a dev-only dialog fixture.
- M26 known-debt: no card test for a `self` or unnamed route.
- M27 tested-elsewhere: src/lib/traitTree.test.ts
- M28 known-debt: no card test for a box whose entity is gone.
- M29 known-debt: no view test passes World Options through the offer.
