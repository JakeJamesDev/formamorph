# 09: Split-Owner Save Conversion

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Spec: `docs-internal/specs/effects/spec.md` (Save shape, R18)

Model rationale: a small change to shipped-save conversion; the hard part is proving which saves reach it.

## What to build

A 3.9.0 save stored the player's timed stat rows under the entity that holds stats, and timed trait rows under the trait tree's owner. When those differ, the save conversion makes one Effect Copy per holder, so one boost becomes two copies on two holders. R18 says the whole group goes on the stat owner. The conversion maps each player entry to the stat owner first, then groups.

## Acceptance criteria

- [ ] A test with a save whose player stat owner and tree owner differ: one group of timed stat and trait rows becomes one copy on the stat owner, with the latest end time and merged deltas.
- [ ] The trait still holds on the tree owner while the copy runs, and ends with it.
- [ ] The test fails with the old grouping reinstated.
- [ ] The Landed section says whether any bundled world reaches this case (a persona whose stat owner differs from its tree owner, with a timed trait row).
- [ ] Changelog fragment written, folded into the Effects migration entry.
