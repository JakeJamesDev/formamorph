# 13: Know the Entities in `args` and `opening.owner`

Status: ready-for-agent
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

- [ ] In the drone world, a rename of the Blueprint stat Health lists Cannon Shot, Barrage and Siege Shell, and **Update Code** changes both names in each.
- [ ] The shared table has a row for a stat and a trait through `args.targets`, `args.from`, `args.to` and `opening.owner`. Each row passes in suggestions, warnings, rename and Find All Uses, or says why the kind has none.
- [ ] A loop, a callback, an index and a variable over `args.targets` all give the same answer.
- [ ] A trait rename lists `t.traits.Brave` for a `t` from `args.targets`, for a world trait and for an entity's own trait, as it does for `location.present`.
- [ ] A move of an entity's stat is refused when an item or Skill script reads it through `args.from` or `args.targets` and no entity has it afterwards. The note names the item or Skill.
- [ ] The `args` of a World Tool give no name.
- [ ] A typo such as `args.from.stats.Helth` gets the same result as `location.present[0].stats.Helth`.
- [ ] No bundled world gets a new mark or a new World Doctor finding.
- [ ] A rename of an unlinked Blueprint stat offers a script that compares its name in `owner.stats`.
- [ ] A rename to a name with `${` in it writes backtick text that a run reads as that name.
- [ ] Both documents name all seven kinds that **Find and Replace** asks for.
