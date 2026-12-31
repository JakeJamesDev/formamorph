# 11: Check Every Script Before a Stat Moves

Status: ready-for-agent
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

- [ ] Each form above refuses the move, and the note names the script's owner.
- [ ] A plain `stats.Vigor` in an item, Effect, Skill and World Tool script refuses a move of Vigor to an entity and into Blueprints.
- [ ] `location.present.some((e) => e.stats.Trust)` and `owner.stats.Trust` in an item script let Trust move from Mara to Ann. They refuse its move to the world when no other entity has a stat of that name.
- [ ] Compared text whose list the code does not show lets the move through.
- [ ] Every move that is refused today is still refused, with the same note.
- [ ] A move that no script reads still goes through in a world that has all these script homes.
- [ ] The move check has no list of maps or members of its own. `routesIn` is gone, or only code outside this check uses it and `## Landed` says which.
- [ ] The notes for the four new script homes exist in every language that the other notes have.
