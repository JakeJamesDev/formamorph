# 11: Check Every Script Before a Stat Moves

Status: ready-for-human
Blocked by: 10 — Know the Names That Readers Still Miss
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec settles when a move is refused, and the check has tests to extend.
Spec: `docs-internal/specs/script-names/spec.md` (Stat moves; Q16)

## What to build

The editor refuses to move a stat to another owner, or into Blueprints, when a script would stop reading it. The note above the tree names the first script. That check misses many scripts today, so the move breaks them without a word:

- A map in a variable: `const o = owner; return o.stats.Trust.value;`. The same for `owner.stats`, `entities.Mara`, `stats` and `persona`.
- Compared text: `Object.values(entities.Mara.stats).some((s) => s.name === "Trust")`.
- Text in backticks: `` stats[`Vigor`] ``.
- Every item, Effect, Skill and World Tool script, also with a plain `stats.Vigor`.

The check now reads every script in the world through the Script Name module. The spec has the rules for a reference that more than one entry can answer. The note names the item, Effect, Skill or World Tool.

The stats guide says which scripts refuse a drag.

## Acceptance criteria

- [x] Each form above refuses the move, and the note names the script's owner. (`src/lib/statMoveReaders.test.ts`.)
- [x] A plain `stats.Vigor` in an item, Effect, Skill and World Tool script refuses a move of Vigor to an entity and into Blueprints. (`src/lib/statMoveReaders.test.ts`.)
- [x] `location.present.some((e) => e.stats.Trust)` and `owner.stats.Trust` in an item script let Trust move from Mara to Ann. They refuse its move to the world when no other entity has a stat of that name. (`src/lib/statMoveReaders.test.ts`. A World Tool script has no `owner`, so only its `location.present` form is tested.)
- [x] Compared text whose list the code does not show lets the move through. (`src/lib/statMoveReaders.test.ts`.)
- [x] Every move that is refused today is still refused, with the same note. (review ran old and new checks side by side. One exception is under **For you**.)
- [x] A move that no script reads still goes through in a world that has all these script homes. (`src/lib/statMoveReaders.test.ts`.)
- [x] The move check has no list of maps or members of its own. `routesIn` is gone, or only code outside this check uses it and `## Landed` says which. (see **For you**.)
- [x] The notes for the four new script homes exist in every language that the other notes have. (de, es and ru are drafts; `src/managers/WorldStatTree.test.tsx` checks the English lines.)
- [x] A script of a Blueprint stat or trait that no entity links refuses a move for `stats.Vigor` and `entities.Mara.stats.Trust`. Its `owner.stats.Trust` lets the move through. (`src/lib/statMoveReaders.test.ts`.)

## Landed

**Not verified**

- No drag was run in the app. The tests call the move check and the refusal note directly.
- No test drags in the editor, so the list of world parts that the Stats tab passes to the check rests on the typecheck.
- The German, Spanish and Russian notes have no native review.

**For you**

- One move now goes through that was refused before: `const { stats } = owner; return stats.Vigor.value;` with the world's Vigor. That `stats` is the owner's list, so the old refusal was wrong.
- `routesIn` stays. Only `boxReferences` in `statCodeTargets.ts` uses it, for Find All Uses of stats (`codeStatUses.ts`).
- Not read by the check: `Object.entries` over a stat list, and destructured names (the spec puts destructuring out of scope). The old check missed both too.
- A compared name of one named stat, such as `stats.Nerve.name === "Trust"`, refuses a move of Trust. It is safe but not needed.
- The list of item, Effect, Skill and World Tool script boxes is now written in five files. One shared list would stop a new script home from being missed.

**Mutation check**

- M1 test: lets a move through for a compared list the code does not show (the `previous.name` case)
- M2 test: says why the stat stays, for each reason
- M3 test: refuses a world list read through `for in`.
- M4 test: lets a move through for a compared list the code does not show (the `Object.values({ a: 1 })` case)
- M5 tested-elsewhere: src/lib/statCodeResolver.test.ts
- M6 same-behavior: only stat lists give a compared text an owner, so each such text is already a stat name.
- M7 same-behavior: without the case the function returns nothing, which the caller reads as null.
- M8 known-debt: no test moves a stat whose name holds a placeholder. The line is as before the ticket.
- M9 same-behavior: a script with no reads runs the loops over an empty list.
- M10 test: lets two stats move together when one reads the other through its owner
- M11 same-behavior: the world script lines do not show the other name.
- M12 bar-forbids: only a real drag runs it, and jsdom has no layout. The typecheck checks the field names.
- M13 test: lets a move through for a compared list the code does not show (the `self` case)
- M14 test: lets a move through for a compared list the code does not show (the `in { Vigor: 1 }` case)
- M15 known-debt: no test renames a name compared on a turn-start copy.
