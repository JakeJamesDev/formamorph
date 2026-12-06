# 08: Give Save Import The Codec's Shape Step

Status: ready-for-agent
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

- [ ] The Load Game dialog holds no envelope check and no migration call of its own.
- [ ] A codec test gives the step a flat envelope and a nested legacy record and reads the migrated envelope and the unchanged record.
- [ ] The existing save import tests pass unedited.
- [ ] A search shows the envelope migration has no production caller outside the codec.
