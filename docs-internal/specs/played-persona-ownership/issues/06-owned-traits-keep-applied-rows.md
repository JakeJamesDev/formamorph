# 06: Owned Traits Keep Their Applied Stat Rows

Status: ready-for-agent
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

- [ ] An author edits an owned trait's stat row between save and load; the loaded bounds stay as applied.
- [ ] The edited trait's name and description do reach the loaded save.
- [ ] Switching the owned trait off after the edit restores the pre-trait bounds exactly.
- [ ] A save without stored rows loads, plays and saves with rows captured.
- [ ] Each new test fails with the fix reverted.
