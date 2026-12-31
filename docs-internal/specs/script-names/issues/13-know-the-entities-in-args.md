# 13: Know the Entities in `args` and `opening.owner`

Status: ready-for-human
Source: close review 2026-12-31: renames and stat moves miss stats and traits that a script reaches through `args` or `opening.owner`
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. Each fault has a reproduction, and `location.present` is the in-repo example.
Spec: `docs-internal/specs/script-names/spec.md` (When a kind is certain; Renames; Stat moves)

## What to build

Rename the Blueprint stat Health to Vitality in the bundled drone world. The dialog lists two stat scripts. It misses the Skills Cannon Shot, Barrage and Siege Shell, which read `target.stats.Health` from `args.targets`. The editor puts no mark on them either. With `location.present` in place of `args.targets`, the dialog lists all three.

The module knows that `args.targets` holds entities, but only for text such as `t.name === "Mira"`. It does not know it for a map key such as `t.stats.Health`.

- A stat, trait or placeholder key on an element of `args.targets`, on `args.from`, on `args.to` and on `opening.owner` is a name of an entity that the code does not name. It follows the rules that `location.present` has today, in every reader.
- `args.from`, `args.to` and `opening.owner` can be a location too. A key that only an entity has, such as `stats`, is the entity's. A key that both have gives both.
- The `args` of a World Tool stay unknown.

**A Blueprint stat that no entity links.** Its script compares `s.name === "Trust"` in `owner.stats`. A rename of Trust gives no offer until an entity links the stat. It must give one, as `owner.stats.Trust` does. Check a Blueprint trait too.

**Small fixes from the same review**

- A rename writes a name into backtick text without an escape for `${`. The quick fix for an unknown name does escape it. Use one function for both.
- An open script box keeps its old marks when the world's items, Currencies, Effects, Skills, Bodies, Slots or locations change. The other lists refresh the marks. This comes from reading the code, so reproduce it in a test first. When it does not reproduce, say so and leave the code.
- The Scripts Reference and the changelog say that **Find and Replace** asks for items, Effects and Skills. It also asks for Currencies, Bodies, Slots and World Options.
- Comments in the rename, resolver and script box files that no longer match the code: the head of the rename file says comparisons and escaped keys stay as written. The comments on its map roots and its pick boxes name too few kinds. The comment on the code session's records leaves out Bodies, Slots and the checks. Four comments use "hand back" or "stands for", which the Writing Guide forbids.
- The kinds of surface whose `self` is an item, Effect or Skill are listed twice. The surface for each script home is written out twice beside the shared list. Use the shared ones.
- The resolver has a local copy of a function that it also imports. Use the import.
- Two exported rename functions have only tests as callers. Delete them, and keep each case that no other test covers by moving it to the function that the app calls.

## Acceptance criteria

- [x] In the drone world, a rename of the Blueprint stat Health lists Cannon Shot, Barrage and Siege Shell, and **Update Code** changes both names in each.
- [x] The shared table has a row for a stat and a trait through `args.targets`, `args.from`, `args.to` and `opening.owner`. Each row passes in suggestions, warnings, rename and Find All Uses, or says why the kind has none.
- [x] A loop, a callback, an index and a variable over `args.targets` all give the same answer.
- [x] A trait rename lists `t.traits.Brave` for a `t` from `args.targets`, for a world trait and for an entity's own trait, as it does for `location.present`.
- [x] A move of an entity's stat is refused when an item or Skill script reads it through `args.from` or `args.targets` and no entity has it afterwards. The note names the item or Skill.
- [x] The `args` of a World Tool give no name.
- [x] A typo such as `args.from.stats.Helth` gets the same result as `location.present[0].stats.Helth`.
- [x] No bundled world gets a new mark or a new World Doctor finding.
- [x] A rename of an unlinked Blueprint stat offers a script that compares its name in `owner.stats`.
- [x] A rename to a name with `${` in it writes backtick text that a run reads as that name.
- [x] Both documents name all seven kinds that **Find and Replace** asks for.

## Landed

**Evidence, by criterion**

1. `statCodeRename.test.ts`: "rewrites both reads of a target’s Health in each Skill that hits", on the bundled drone world.
2. `scriptNameTable.ts` has the stat and trait rows. The suggestions, warnings, rename and uses tests run each row. A key on these entries takes no warning, as on `location.present`. A compared name does.
3. `scriptNameTable.ts`: rows for the index, callback, loop and variable forms.
4. `scriptNames.rename.test.ts`: "rewrites %s on a target as on a present entity", for a world trait and an entity's own trait.
5. `statMoveReaders.test.ts`: "lets %s follow the stat to another entity, but not off the last one", item and Skill homes.
6. `scriptNameTable.ts`: the two `args` rows of a World Tool in the rows that name nothing.
7. `scriptNames.warnings.test.ts`: "marks a typo through %s like an unnamed entry". `Helth` gets no mark in either form.
8. A one-time run over each world in `src/defaultworlds/`: no editor mark and no `script-` finding.
9. `statCodeRename.test.ts`: "a Blueprint that no entity links", stat and trait.
10. `statCodeRename.test.ts`: the `${x}` backtick case in "the keys a rename rewrites".
11. Changelog: commit `afb6ca7fe` on main. `docs/Scripts-Reference.md`: the **Replace** sentence.

The open box did keep its old marks. `CodeArea.test.tsx` failed for all seven lists before the fix. v3.12.0 has none of the fixed faults, so there is no changelog fragment.

**Not verified**

- Nobody ran the rename dialog or the editor marks in the running app.

**For you**

- After `args.from.`, `args.to.` and `opening.owner.` the editor suggests no members, and `stats` there has no card. It gave nothing before this ticket too.
- A key that only a location has gives no name there. `args.to.present[0].stats.Trust` is such a read, so a rename misses it.

**Mutation check**

- M1 test: leaves a named entity's read of the same stat name alone
- M2 test: reads no placeholder map off self where self is a stat
- M3 test: names no member of a value that is an entity or a location
- M4 known-debt: the member table answers each written form first, so no code reaches the `entityOrPlace` case of `fromValue`
- M5 tested-elsewhere: src/lib/statCodeRename.test.ts
