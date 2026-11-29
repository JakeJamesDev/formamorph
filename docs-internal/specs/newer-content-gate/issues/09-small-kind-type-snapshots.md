# 09: Small-Kind Type Snapshots

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium

Sonnet at medium: it extends the existing type-closure snapshot pattern to five more kinds.

## What to build

Mascot cards, prompt presets, Tool packs, help presets and stat template packs get the same type-closure snapshot as worlds, saves, entities and dictionaries. A change to any of their types fails the snapshot until the same change records a decision: a new format with its predicate, or "additive, no new format" (spec, Testing Decisions, Q29).

Found by the close review: the spec asks for a snapshot of each kind, and only the four big kinds have one.

## Acceptance criteria

- [ ] Each of the five kinds has a type-closure snapshot and a decisions record, like the world's
- [ ] Changing a field type in one of the five fails its snapshot until a decision is recorded
