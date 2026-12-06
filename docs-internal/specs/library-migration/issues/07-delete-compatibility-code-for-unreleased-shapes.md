# 07: Delete Compatibility Code For Unreleased Shapes

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: it deletes migration branches. A branch that a release did write is a silent data loss for that release's files, and no gate shows it.

## What to build

The migration holds only steps for shapes that a release wrote (Q3, Q18). This ticket removes the branches for shapes that existed only between releases.

Candidates, each to prove before it goes:

- The entity branch of the exclusive group step. Owned trait groups and Pick Counts first ship in the same release.
- The readers of the `player` row target, in the migration module and in the character file reader. The row target and its rename first ship in the same release.
- The Blueprint conversion in the character file import. Carried Blueprints first ship after value records.
- In the character file reader: the owner-key rename call and the bare-Condition branch, for rules outside traits and trait links.

The world-level `player` to `global` scope rewrite is a different thing. Check it by itself. It stays if a release wrote the old form.

## Acceptance criteria

- [x] Each deleted branch has its proof in the Landed section: the commit that introduced the old shape, the commit that replaced it, and the `git merge-base --is-ancestor` result against the release tags that shows no release holds the first without the second.
- [x] A candidate that a release did write stays, and the Landed section says which release. No candidate failed the proof, so none stays.
- [x] Each test that pinned a deleted branch was named in chat before its removal. The Landed section lists them. Named to the spec session; the user approved the list.
- [x] Ticket 02's characterization tests pass unedited. They hold released shapes only, so a red one means a live branch was deleted. `libraryMigration.characterization.test.ts` untouched, green in the affected-test gate.
- [x] The step array's classes still cover every step; a step whose only work was a deleted branch is removed from the array. Exclusive groups is now not an entity step, global scope is world-only; both keep work, so no step left the array. `version.steps.test.ts` green.
- [x] A wrong comment that says an unreleased shape shipped is corrected or removed. `migrateExclusiveGroups`, `migrateGlobalScope`, the global-scope header, `traitRowMigration.ts`, and the `docs/WorldFormat.md` callout (Q32).
- [x] World, save and entity file `.json` shape unchanged. Only read branches were deleted; no writer changed.
- [x] No changelog fragment.

## Landed

Proofs: `git merge-base --is-ancestor` over every `v*` tag. "First in" is the first tag that holds the commit.

| Deleted branch | Old shape introduced | Replaced or preceded by | Tags with the first but not the second |
|---|---|---|---|
| Entity branch of the exclusive group step | Owned trait groups 027c50018 (first in v3.1.0) | Pick Counts d11094f9d (first in v3.1.0) | none |
| `player` row target: world traits, entity traits, links (`migrateGlobalScope`, `migrateEntityGlobalTargets`), the trait-row step, the file reader | `target: 'player'` cd03c3332 (first in v3.3.0) | `global` 74c8b92c3 (first in v3.3.0) | none |
| Blueprint conversion in the file import | Carried Blueprints df2356917 (first in v3.1.0) | Value records 9a28f72fb (first in v2.16.0), an ancestor of df2356917 | none |
| File reader owner-key rename and bare-Condition branch, rules outside traits and links | Image rules f4d4a9da1 (v3.3.0), layered variants 4793e231a (v3.9.0), entity Enabled 6f8865d8b (v3.8.0), stat Enabled 6981d0690 (v3.10.0) | Requirement Rows 48b0313bc (v3.2.3) and the owner rename 6bf9a8265 (v3.3.0) | none |

- The world-level rewrite (Q31): no tag's `src/types/world.ts` holds a `'player'` literal on any field, so no release wrote `player` on a row, Condition, requirement or image rule.
- Traits and trait links keep both conversions: v3.2.3 wrote rows with `bearer`, and the entry still runs `migrateEntityRequirementRows` before the reader.

Tests removed or trimmed (approved through the spec session):
- `version.test.ts`: "turns an exclusive entity-owned group into a max of one" (removed).
- `version.test.ts`: "loads a `player` row target as `global` on world traits, owned traits and link overrides" (removed); the global-scope fixture lost its `player` rows.
- `EntityStorageService.test.ts`: "reads a character stored with `player` row targets as `global`, and keeps a stored owner" (removed).
- `entityFile.test.ts`: the `player` case is now "keeps a `global` row target and a stored owner", with the `player` rows dropped.
- `version.steps.test.ts`: the `migrateEntityGlobalTargets` fixture and the `migrateGlobalScope` world-part entry (Q27).

**Not verified**
- None.

**For you**
- None: no player-visible change.
