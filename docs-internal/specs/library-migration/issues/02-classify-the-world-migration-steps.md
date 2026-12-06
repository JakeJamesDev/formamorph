# 02: Classify The World Migration Steps

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: it restructures a shipped migration. A step that moves or drops passes the gates when no fixture holds its old shape.

## What to build

`migrateWorld` runs an ordered array of named steps: the same steps, in the same order, with the same result. Each step declares its entity class (Q15).

- **Lone counterpart:** the step changes entity or dictionary data, and a per-record function does the same for one record. The step names that function.
- **World-only:** the step changes entity or dictionary data and needs the world. The step carries its reason in a few words.
- **Not an entity step.**

The class is typed, so a step cannot join the array without one. The version-gated tail stays after the array.

This ticket also lays the net for the tickets after it. Characterization tests record what today's stored Library read and today's character file import return for old shapes that a release wrote. Later tickets keep them green without edits.

## Acceptance criteria

- [x] `migrateWorld` walks one ordered array. The step order equals the order before this ticket; the diff shows no step moved. `WORLD_STEPS` lists the 33 old calls one for one; the spec review checked it against `1d249988a`.
- [x] Every step has a typed class. A step added without one fails the type check; the ticket shows this with a planted step, then removes it. Planted `{ run: migrateItemRows }`: `version.ts(976,3): error TS2741: Property 'entity' is missing ... required in type 'WorldStep'`, typecheck exit 2. Removed.
- [x] A test walks the array: each step with a lone counterpart changes a fixture record when its counterpart runs alone on it. Removing that step's old shape from the fixture makes the test fail; shown once, then restored. `version.steps.test.ts`. With `image` replaced by `images` in the `migrateEntityImages` fixture, only "migrateEntityGalleries changes its old shape" went red. Restored.
- [x] Each world-only step has a reason. The test asserts a reason is present, not its text. "carries a reason", per step; the seven `worldPart` reasons too (Q22).
- [x] Characterization tests cover the stored entity read and the character file import, one old shape per case. Each old shape is one a release wrote; the ticket lists the `git merge-base --is-ancestor` proof for each. `libraryMigration.characterization.test.ts`; proofs below. Mutation: without `migrateEntityRequirementRows` in the stored read, both v3.2.2 read cases went red; without `migrateEntityStatToggles` in the card parser, the v3.9.0 toggle import case went red. Restored.
- [x] The existing world migration tests and bundled-world tests pass unedited. Gate run: 550 files, 14312 tests, among them `version.test.ts`, `version.property.test.ts`, `bundledWorlds.test.ts`, `defaultWorlds.test.ts`.
- [x] The doc comment of `migrateWorld` no longer lists the steps in prose; the array is the list.
- [x] World and save `.json` shape unchanged. No type or writer changed; same steps, same order.
- [x] No changelog fragment: nothing a player can see changed.

### Release proofs

Each shape's writer commit is in the release named, and the step that retires the shape first ships after it.

| Case | Proof (exit 0) | Retired in |
|---|---|---|
| Flat trait gates | `git merge-base --is-ancestor 5f456aa60 v3.2.2` | v3.2.3 (48b0313bc) |
| Condition `bearer` | `git merge-base --is-ancestor 61f5b6613 v3.2.2`; `TraitRequirement` there carries `bearer?: RequirementBearer` | v3.3.0 (6bf9a8265) |
| Stat code boxes | `git merge-base --is-ancestor 94c74ebd3 v3.3.0` | v3.3.1 (53cf7de8f) |
| Bare morph-binding names | `git merge-base --is-ancestor 347a7d3e1 v3.6.2` | v3.7.0 (acf661b9d) |
| Presence and movement (stored only) | `git merge-base --is-ancestor f98973b69 v3.6.2` | v3.7.0 (44f91aeeb) |
| Trait Stat Changes | `git merge-base --is-ancestor 4e9771221 v3.9.0` | v3.10.0 (f0784c8b3) |
| Trait stat toggles, stat `enabled` | `git merge-base --is-ancestor f4d59b718 v3.9.0` | v3.10.0 (5c48a5047) |
| Top-level `diary(who, line)` | `git merge-base --is-ancestor 3be5721ff v3.3.3` | v3.4.0 (94f2b19d5) |
| Placeholder values as text | `git merge-base --is-ancestor 4e8c484fa v2.15.2` | v2.16.0 (9a28f72fb) |
| Single `image` (stored only) | v2.9.2's `EntityStorageService` stores `image`; the gallery (ce14eeaba) first ships in v2.10.0 | v2.10.0 |
| Extra images as text (file only) | `git merge-base --is-ancestor ce14eeaba v2.10.0`; v2.10.0 writes `extraImages?: string[]` | still read |

Per Q22: no `player` row-target case, nothing asserted on `startingLocationId`, no Blueprint case.

## Landed

**Not verified**

- None.

**For you**

- Nothing a player can see changed.

**Notes for later tickets**

- `WORLD_STEPS` is exported as the test seam (Q12). Its entries reach every step function, so ticket 08's guard has to cover it.
- Steps carry no name string: the tests label them by `run.name`, which a minified build mangles. Ticket 03's parity transforms should key on the function, not its name.
- The `migrateEntityGlobalTargets` fixture uses the unreleased `player` target. Ticket 07 empties that counterpart and must reclassify `migrateGlobalScope` and edit that fixture.
