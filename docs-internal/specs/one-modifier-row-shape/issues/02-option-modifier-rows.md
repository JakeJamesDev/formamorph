# 02: Option Modifier Rows

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

Model rationale: a released shape with a real migration, behind an editor that already draws the sentences.

## What to build

An Option value stores `modifiers`: stat Modifier rows with an optional owner entity. A Boolean Option stores `onModifiers` and `offModifiers`. The old stat change fields and type leave the Option shape, and the editor hands its rows to the sentence directly, keyed by row id, with no mapping. The editor, the Enter World dialog and the World Options tab look and act as before.

Worlds from 3.9.0 and earlier convert on import and on load. The rules are in the spec's "Options" section: types map to facets, the owner stays, `interval` and `target` drop, an untyped change drops, row ids are stable.

## Acceptance criteria

- [x] Option sentences read, add, edit and remove as before, with the Starting Value label and "Owner: Stat"; write-back is in the new shape. (`WorldEditor.optionStatRows.test.tsx`)
- [x] The adapter between stat changes and sentence rows, and the stored field name overrides, are gone. (`toRow`, `fromRow`, `STORED_FIELDS` and the `fields` prop removed)
- [x] Migration table tests: each type, an owner, an untyped change, a choice value, both Boolean states, idempotence. (`optionRowMigration.test.ts`)
- [x] A 3.9.0 world's Options give the same starting values, bounds and regen after conversion; a switch during play still never moves a starting value. (`optionRowMigration.test.ts` "a 3.9.0 world’s Options in play", and the unchanged outcomes in `traitRuntime.optionRows.test.ts`)
- [x] The player's row lists read as before, except an untyped change, which is gone. (`optionRowMigration.test.ts`, `EnterWorldWorkspace.test.tsx`, `GameViewer.optionStatRows.test.tsx`, and a DOM read of Enter World on the `enterOptions` fixture)
- [x] Undo, search and Find All Uses land on the right Option row. (undo: `WorldEditor.historyFieldPulse.test.tsx` "pulses the edited Option row's token" and the frame paths in `WorldEditor.optionStatRows.test.tsx`. Search and Find All Uses have no Option row targets, before or after)
- [x] Format 15 gains an Option Modifier rows signal, and the world type decision record covers it. (`worldFormat.test.ts`, `worldTypeSnapshot.test.ts`; world-only in `componentFormat.ts`)
- [x] Dev fixtures and test fixtures hold the new shape; the old one stays only in migration inputs. (`devFixtures.ts`, and the `optionRows` helper in `src/test/traitRows.ts`)
- [x] World-Editor-Options and WorldFormat, with its list of older forms, follow; the wiki pages are re-embedded or named in Landed. (both pages and GLOSSARY.md; vectors re-embedded with `npm run build:help-vectors`)
- [x] New guards proved to bite. (19 mutations, each red on its own test)
- [x] A changelog fragment covers the world conversion. (`docs-internal/changelog.d/one-modifier-row-shape-02.md`)
- [x] The final message states the world export-shape change. (stated)

For you: pick another difficulty in a world made before this change and check that its stats move as they did.

## Landed

**Not verified**

- None.

**Changed expectations**

- `WorldEditor.optionStatRows.test.tsx`: the untyped row's sentence and the `interval` write-back are gone, as the new shape holds neither. No played outcome changed.

**For you**

- Pick another difficulty in a world made before this change and check that its stats move as they did.
