# 06: Owned Traits Keep Their Applied Stat Rows

Status: ready-for-human
Blocked by: 05
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: save-shape change with a load migration for older saves; blocked by 05, which also changes owned-trait state and the save-shape snapshot.

## What to build

Owned traits keep the stat rows the save applied, as global traits do (Q7; trait-acquisition, lines 82-83). Authoring fields (name, description and the rest) still refresh from the world by id.

- Owned trait state stores each acquired trait's applied stat rows; the trait runtime derives owned-trait bounds from them.
- The default picks ticket 05 seeds record their rows the same way.
- A save from before this change has no stored rows: its load captures the world's current rows once as the applied record.
- Switching an owned trait off reverses exactly what switching it on applied.
- **Save-shape change** (additive): name it in the landing notes.
- Changelog: one 👤 Fixed fragment, In Game surface.

## Acceptance criteria

- [x] An author edits an owned trait's stat row between save and load; the loaded bounds stay as applied. `ownedTraitRows.test.tsx` "keeps the applied bounds…" (own and global rows, re-derived by a later switch).
- [x] The edited trait's name and description do reach the loaded save. `ownedTraitRows.test.tsx` "reads the edited trait's name and description…".
- [x] Switching the owned trait off after the edit restores the pre-trait bounds exactly. `ownedTraitRows.test.tsx` "switching the trait off…", compared with a game started without the trait.
- [x] A save without stored rows loads, plays and saves with rows captured. `ownedTraitRows.test.tsx` "a save written before…" through `useSettleOnSaveLoad`, live state and history.
- [x] Each new test fails with the fix reverted. Reverted in turn: the `inPlayOwners` overlay (4 red), the new-game capture (4 red), the load capture (2 red), the history capture (1 red), the `commitTraitState` capture (`GameViewer.personaHandOver.test.tsx` red).

## Landed

- **Save-shape change (additive):** `OwnedTraitState.modifiers`, trait id → the rows that trait applied, for each chosen or granted owned trait. A shipped save without it captures the world's rows on load.
- Records are taken at new game, at each trait commit in play, and on load (live state and history pages); play worlds read them through `inPlayOwners(…, ownedTraits)`.
- A reader of another state than the live one (a loading save's orphan settle, script landings, a re-roll's replay, a past page) overlays that state's records with `worldWithRecords`. The orphan-settle path has no test of its own; it goes through `entityInForceUnder`.
- Action-list snapshots in a shipped save stay unrecorded: restoring one records the current world's rows at the next commit, the same rows its load would capture.

**Not verified:** none.

**For you:**
- Load a save with a persona trait, edit that trait's numbers in the World Editor, reload: the persona's stats and Stat Breakdown keep the old numbers; the new name shows.
