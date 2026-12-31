# 07: Follow Names in Text in Renames and Find All Uses

Status: ready-for-human
Blocked by: 03, 06, script-name-cards/01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. 06 sets the owner rule and the check list, and 03 names the text. This ticket joins them.
Spec: `docs-internal/specs/script-names/spec.md` (The forms of a Script Name; Renames; Find All Uses; Q4, Q8; stories 11 to 14, 17, 29 and 30)

## What to build

Renaming a location updates every form that names it: `entities.Mira.move("Cellar")`, `items.Torch.give("Cellar")`, `location.name === "Cellar"` and a `switch` case. Find All Uses lists the same lines.

- Renames read text in calls, assignments and comparisons from the module, for every kind that has a rename today.
- Compared text changes when only the renamed entry has that name. Otherwise it goes on the check list. A Blueprint and its links count as one entry.
- A name that an entity and a location share is a shared name in a call that accepts both.
- A rename leaves an id, text of an unknown kind and plain text alone.
- Find All Uses reads the module for the kinds that have it today, in every form. It gains the text forms in this same ticket, so that its list and a rename agree.
- One difference is the user's ruling in `script-name-cards` (its Q16): with a shared name, Find All Uses lists a map key only for the entry that the script reads. When only play can decide which entry a map key reads, the line counts for each entry (its Q19). The lookup of `script-name-cards/01` says when that is so. The cases are in that spec, under "Which card a name gets". Compared text counts for every entry it fits. A rename lists the line for both.
- Find All Uses also gives no answer yet for `self.placeholders` in an item, Effect or Skill script, or for `e.traits.Brave` with an entity that the code does not name. 06 taught renames both. Add them, for stats, traits and placeholders. An unnamed entity counts for each entry of that name.
- **This ticket owns the lookup from a name in text to the entries it fits.** It takes every kind in the spec, Items, Currencies, Bodies and Slots included. Their renames stay in 08. The cards on text in `script-name-cards` use it.
- The lookup from a map key to the entry that a script reads belongs to ticket 01 of `script-name-cards`. It is on main before this ticket starts. Use it here.
- The old rename readers for `location.move`, media, Layer and Opening names go away.

The Skills guide loses the sentence that `skill.name === "Mend"` stays as written. The Scripts Reference gains the comparisons.

## Acceptance criteria

- [x] A location rename updates each form of the spec's table that can name a location.
- [x] A rename updates `persona.skills.some((skill) => skill.name === "Mend")`, and a comparison through a variable set once.
- [x] A rename leaves these alone: "Cellar" in a sentence, `args.x === "Cellar"` in a World Tool, the author's own variable, and an id.
- [x] With an entity and a location both named "Vault", a rename of one lists `items.Lantern.give("Vault")` to check.
- [x] Backtick text and text with an escaped quote keep their quotes after a rename.
- [x] Find All Uses on a location lists every line that a rename of it changes or lists, except a map key that reads another entry of that name.
- [x] Find All Uses lists `self.placeholders.Edge` for that item's placeholder, and `e.traits.Brave` for every trait of that name on an entity.
- [x] When only play can decide which of two entries a map key reads, Find All Uses lists the line for each.
- [x] The lookup from a name in text returns every entry it fits, for every kind in the spec, Items, Currencies, Bodies and Slots included.
- [x] Media, Layer and Opening renames follow the spec's table of forms. A rename also updates backtick text and text with an escaped quote. Every line that a script can run and that a rename updated before is still updated.
- [x] Renames and Find All Uses have no "not yet" row left. A kind without Find All Uses says so in its row.

## Landed

**Evidence, by criterion**

1. `statCodeRename.locations.test.ts`, `statCodeRename.text.test.ts`, `scriptNames.rename.test.ts`.
2. `statCodeRename.text.test.ts`: "changes for a Skill read in a callback and through a variable".
3. `statCodeRename.text.test.ts`: "leaves %s as written". The World Tool `args.x` row is in the shared table.
4. `statCodeRename.text.test.ts`: "lists a name that an entity shares".
5. `statCodeRename.text.test.ts`, `statCodeRename.media.test.ts`.
6. to 8. `scriptNames.uses.test.ts`, `codeNameUses.test.ts`, `codeCards.sameName.test.ts`.
9. `codeNameUses.test.ts`: "the lookup from a name in text".
10. `statCodeRename.media.test.ts`: "a media member whose owner the code does not name". The spec session approved the new text.
11. `scriptNames.rename.test.ts` and `scriptNames.uses.test.ts` have no `NOT_YET` list.

**For script-name-cards/05**

- Call `nameEntries(world, owners?)(kinds, name)` from `@/lib/scriptNameEntries`. It returns every entry of those kinds that reads as `name`.
- A Blueprint, its links and its Copies count once, under the Blueprint's id.
- It is not on `CodeWorldLookup`.

**Behavior to know**

- A rename no longer updates `items.Torch.image`, `location.music` or `world.image`. A script cannot set them.
- `locations[x]` now reads as a location.
- `entities.Mara.stats.Health` reads the later Mara, also where only play decides which Mara it is.

**Not verified**

- Nothing was checked in the running app. The change has no new UI.

**For you**

- World Doctor (`testBench/rules.ts`, `mediaNameKeys`) and the warnings (`statCodeAnalysis.ts`, `openingNameReferences`) still read only plain string literals. They do not see backtick names.

**Mutation check**

- M3 same-behavior: `codeDictionaries` gives every dictionary an `entries` list.
- M7 known-debt: no test renames a placeholder nested two levels down that compared text names.
- M8 known-debt: the Copy test reaches its node through the claims too.
- M9 same-behavior: the Copy test's nodes all hold a placeholder.
- M11 same-behavior: the general map lookup finds the same trait entries in the tested cases.
- M12 known-debt: no test reads the order of Layer references.
- M13 same-behavior: a Layer key always has a member and an object.
- M14 same-behavior: a member expression always has an object.
- M15 same-behavior: line 50 has a persona test now. Line 53 serves routes that no stat name takes.
- M18 test: lists no trait for another trait’s name
- M21 known-debt: no text slot takes a World Option beside another kind in the tests.
- M22 known-debt: no test writes an unreadable `owner` stat key in a non-held box.
- M27 same-behavior: a search for another kind finds no placeholder id to match.
- M30 same-behavior: a node without a new name maps to its own name.
- M31 known-debt: no test reads the text of a compared Layer reference.
- M32 test: lists compared text for a linked stat from the entity that links it
