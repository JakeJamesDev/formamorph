# 05: Move The Saved-To-Live Conversions

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Medium: a clear-scope move of pure conversions. The ticket 03 fixtures and the mounted rewind tests show a miss.

## What to build

The Save Codec turns a saved state into live values, and the state restore uses it. The player sees no change.

- One pure codec function takes a saved state and returns the live values the state restore converts today: stat bases recovered from the traits in force, applied trait values, the Modifier ledger without trait copies, visible entities, weather, and the notes recovery from nested states (Q21).
- The state restore calls it in both modes. The `keepLiveHistory` flag and its four forks stay as they are (Q6).
- The location lookup stays in the state restore.

## Acceptance criteria

- [x] The state restore holds no saved-to-live conversion of its own for the values named above. `loadGameState` reads all six from `liveValuesOf`; diff read by the spec review.
- [x] A codec test writes a playthrough that sets every state field, then converts the snapshot back, and reads the live values it started with. `saveCodec.test.ts`: "a playthrough with every field set", plus "every field empty" (spec-session ruling).
- [x] A codec test covers each conversion's old-save case: a save with no stat bases, no weather, and notes only in a nested state. Three named tests, plus bare-name visible entities.
- [x] The ticket 03 fixture tests and the mounted rewind and rollback tests pass unedited. No test file outside `saveCodec.test.ts` changed; the gates' affected tests and prepare's full gates run them.
- [x] One guard is proved to bite: with one conversion removed once, a codec test is red. Seven mutations, one at a time (stat bases, traits in force, applied values, trait copies, visible entities, weather, notes recovery): each turned its named test red; source restored and checked.

## Landed

**Not verified**
- (none)

**For you**
- (none: no player-visible change)

**Notes for the next tickets**
- `liveValuesOf` in `src/lib/saveCodec.ts` returns the six converted values; `NO_MODIFIERS` now lives there too.
- Review findings left as they are: the other `?? default` passthroughs stay in the state restore (ruling 1), and the other `NO_*` empties stay in the provider.
