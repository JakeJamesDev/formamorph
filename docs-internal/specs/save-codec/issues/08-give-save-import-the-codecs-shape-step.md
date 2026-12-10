# 08: Give Save Import The Codec's Shape Step

Status: ready-for-human
Blocked by: 07
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Sonnet at medium: the step is one expression that exists today in the Load Game dialog, and the legacy import tests check the stored result.

## What to build

Save file import calls the Save Codec for its shape step (Q11, Q22). The player sees no change: an imported file is stored exactly as before.

- The codec exports the step: a flat envelope is migrated and stamped with the app version, with its name kept; any other form passes through unchanged.
- The Load Game dialog calls it. The parse, the readable check, the world rebind and the store call stay in the dialog.
- The envelope migration then has one production caller, the codec.

## Acceptance criteria

- [x] The Load Game dialog holds no envelope check and no migration call of its own. The dialog calls `importedSaveShape`; `isSaveEnvelope`, `migrateSave` and `APP_VERSION` left its imports.
- [x] A codec test gives the step a flat envelope and a nested legacy record and reads the migrated envelope and the unchanged record. `the Save Codec shapes an imported save file` in `saveCodec.test.ts`, plus a string-version envelope case; both guards went red under a mutation.
- [x] The existing save import tests pass unedited. `saveImport.legacy.test.ts` is unchanged and passes, and the affected-tests gate is green.
- [x] A search shows the envelope migration has no production caller outside the codec. A grep finds non-test `migrateSave(` calls only in `saveCodec.ts`, apart from its definition in `version.ts`.

## Landed

**Not verified**
- None.

**For you**
- Import an exported save from the Load Game dialog and load it. It should behave as before; nothing the player sees changed.
