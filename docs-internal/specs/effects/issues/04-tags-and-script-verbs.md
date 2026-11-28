# 04: Tags And Script Verbs

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Spec: `docs-internal/specs/effects/spec.md` (Script surface, Q12)

Model rationale: widens the stat code surface with writes that must route through the settle; the drift guard and rename code are wide.

## What to build

Effects carry author tags. Scripts can apply an Effect to any holder (with an optional duration override), remove an Effect by name, remove every Effect with a tag, and read a holder's active Effects (name, tags, time left, copies). Every write goes through the Effect settle. This ticket owns the sandbox shape of an Effect, which ticket 05 reuses for `self`.

## Acceptance criteria

- [ ] The editor edits an Effect's tags.
- [ ] Executor tests cover each verb on the player and on an entity, including remove by tag across several Effects.
- [ ] Writes land through the settle: a script-applied Effect follows its stack mode and expires like an item-applied one.
- [ ] The surface list, completions and quick reference name the new verbs; the drift guard passes, and fails when a verb is removed from the executor.
- [ ] Renaming an Effect updates scripts that name it.
- [ ] Test Code runs a script that applies an Effect and shows the result.
- [ ] Changelog fragment written.
