# 06: Move the State-Only Tests

Status: ready-for-human
Blocked by: 05
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: a mechanical test move under a fixed contract (Q8), with the family's own tests as the example.

**What to build:** mounted cases that check only the state a start or a redraw leaves now run in the family's unmounted tests, with the same assertions (Q8; spec, Moved cases). A case that plays a turn, saves, loads or reads the screen stays mounted.

- [x] Every suite that passes setup picks is read. The Landed section lists which cases moved and which stayed, with the reason in a few words. (Read by suite; see Landed.)
- [x] Each moved case keeps its assertions and its setup. No case is dropped or merged into a weaker one. (130 tests before and after; a broken guard fails each moved case.)
- [x] At least one mounted case stays for each of: a start with an Opening Action, a start with an Opening Narration, and a cold load. (`GameViewer.openingAction.test.tsx` for both Openings; `GameViewer.failedColdLoad.test.tsx` and the item seed load cases.)
- [x] The Landed section states the run time of the touched suites before and after.

For you: nothing to judge in play; behavior stays the same.

## Landed

### Moved (11 cases)

To `newGameActions.test.ts`, except the In-Play World pair, which is in `newGameActions.inPlayGates.test.ts` with the same forced-off mock.

| From `GameViewer.*.test.tsx` | Cases |
|---|---|
| `itemSeed` | the new game's seeded Item Instances |
| `routineGates` | both opening placement cases |
| `inPlayWorld` | both start pick cases |
| `optionStatRows` | the default Option value's stat rows |
| `locationEnabledGate` | both start pick cases |
| `lockedLocation` | both start pick cases |
| `playthroughSeed` | its one case; the file is gone |

Shared worlds are now in `src/test/`.

### Stayed

| Suites | Reason |
|---|---|
| `avatarLook` (state-only trait cases) | read derived view values, which the family does not build |
| `newGameRecording` | stays until the spec closes (spec session ruling) |
| `failedColdLoad`, `helpWorld`, `loadSteps`, `departedLibraryPersona`, loaded-save cases elsewhere | load a save |
| `emberwatchItems`, `unpickedPersona`, and the turn, re-roll, script, tool and pay suites | play a turn |
| `actionList`, `actionListMoves`, `personaHandOver`, `personaSwitchScript`, `betweenTurnLoop`, `itemRedo`, `effects`, `panelRenders`, `switchScript` | act on a panel or read the screen |

### Run time

The same machine, one vitest run for each side, over the eight old files and the eight new ones.

| | Tests | Wall time | `itemSeed` | `routineGates` | `inPlayWorld` | `optionStatRows` | `locationEnabledGate` | `lockedLocation` | `playthroughSeed` |
|---|---|---|---|---|---|---|---|---|---|
| Before | 130 | 17.97 s | 3.8 s | 6.2 s | 8.9 s | 6.9 s | 7.6 s | 9.7 s | 2.2 s |
| After | 130 | 17.94 s | 2.9 s | 4.6 s | 9.3 s | 6.9 s | 6.9 s | 9.7 s | gone |

Wall time did not change, because the slowest mounted files set it.

**Not verified:** nothing.

**For you:** nothing to judge in play; behavior stays the same.
