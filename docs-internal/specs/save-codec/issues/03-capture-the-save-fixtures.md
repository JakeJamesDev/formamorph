# 03: Capture The Save Fixtures

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: these fixtures are the proof for every later ticket, and a value the capture misses hides from the gates for the rest of the effort.

## What to build

The effort gets its reference: what today's provider writes and what it loads, stored as data. Tests and fixtures only; no production code changes.

- **Stored records.** At least one for each stored form: a flat envelope, a nested legacy record with real state, and a legacy record that takes the raw best-effort load. The nested and raw records are built by hand; the existing bundled-save and long-save fixtures are prior art for the envelope.
- **World-fit records.** A record with an orphan item, a stat the world added later, a deleted entity that owned trait state, a legacy follower list, and an older chosen Avatar, each with the world it loads against.
- **Capture harness.** One mounted run of the provider for each record gives the expected loaded state, stored as data. The nested record's run calls the real flatten function, not a canned answer. The harness reads the provider's values through one list.
- **Written records.** The records the provider writes for: a playthrough with every field set, one with every field empty, an autosave, and a manual save with and without scene images.
- A test replays each record through the provider and compares with the stored data, so the fixtures are proved against the code they came from.

## Acceptance criteria

- [x] Each of the three stored forms has a record and a stored expected state, and a test that loads the record through the provider and matches the state. *`GameplayContext.saveFixtures.test.tsx`, "each stored form": envelope (the full playthrough's written record, with a Supporter Copy marker), a numeric-version-2 envelope, nested (real flatten), raw (throwing worker stub). Each load replaces a played full playthrough, so a missed reset shows.*
- [x] Each world-fit case has a record, a world and a stored expected state, with the same test. *"each world fit": orphanItem, addedStat, deletedEntity (with an Action List snapshot under a library persona), legacyFollowers, olderAvatar, and withoutWorldValues (the orphan record with only locations, so each step skips). The base world holds a gated entity, so the held set shows.*
- [x] The five written records are stored, and a test matches what the provider writes against them. *"the records the provider writes": the record handed to `putSaveRecord`, compared as text, so key order counts.*
- [x] The ticket shows the harness's value list against the save types and the provider's values, and names each provider value the list leaves out with the reason. *Table below; `valueList.ts` holds it as exhaustive maps, and dropping an entry fails the typecheck (TS2741, checked once).*
- [x] One guard is proved to bite: with the Q15 fix reverted once (ticket 02 closed as wontfix, Q26), the nested fixture's test is red. *Converted states set before the state restore: only the nested test red. Also: one legacy per-save reset dropped turns nested and raw red; one omit-when-empty rule flipped turns three written-record tests red.*
- [x] The stored records hold no personal data and no image data. *Invented names only; every data URL is a header with an empty payload, which "the stored records" test asserts.*

## Value list

`src/test/saveFixtures/valueList.ts` maps every provider value and every save field. The harness reads the "read" rows; the stored expected state groups them as below.

| Group | Provider values read |
|---|---|
| state | characterData, visibleEntities, discoveredEntities, suppressedCharacterNames, logEntries, gameTime, startHour, weather, playerStartLocationId, openingPlacement, currentLocation, globalStats, globalTraits, disabledTraitIds, appliedTraitValues, cascadeOffTraitIds, ownedTraits, entityStats, entityStatBaseline, entityPositions, uniqueStates, genericStates, metEntities, seededOwnerIds, playedLibraryPersonaIds, strangerAliases, codePins, loreToggles, mediaOverrides, worldOptionValues, itemInstances, itemEffects, modifiers, bodies, runtimeItems, statDeltas, selectedEntityId, choices, isGameStarted, fullMessageHistory, gameStates, playerNotes; plus the gameplay text store beside the list |
| perSave | runtimeDictionaries, placeholderRolls, sceneImages, actionAttachments, scriptTells, mentionReadings, mentionCorrections, openingAction, drawnOpening, pendingAttachments, actionList, sentActions, memoryPins, entityVisualPreference, carriedSupporterCopy, entityImageIndex, personaRef, milestoneSelection, turnTextEdits, memoryNotes |
| provider | saveLoads, lastSaveName; plus the load's result and its toasts, dismissals included |

| Left out | Reason |
|---|---|
| Every function value (setters, saveGame, loadGame, the snapshot callback) | an action, not a value (excluded by type) |
| calendar, entityFollowers, entityWaiting, viewEntityFollowers, libraryDictionaries, playthroughDictionaries, correctedReadings, runtimeDictionary, currentPage, totalPages, isViewingPast, every `view*` value | derived from read values |
| playerLookStats, viewEntityStatEnabled, viewEntityLookTraits, contextMemoryIds, rehydratedMemoryIds, activeTab, traitsView, isFlashing, isEditMode, playerInput, isWaitingForAI, isRevealingNarration, narrationSettled, displayedMessages | runtime only: no load writes it |
| libraryPersona, personaPending | read live from the library, not from the save |
| logsEndRef, ttsPlayback | handles, not save data |

| Save field with no provider value | Why |
|---|---|
| `id`, `worldId`, `version` | the record key, the world folder, the migration pick |
| `currentState` | restored field by field |
| state `entityStatChanges`, `timestamp`, `worldName`, `previousStateIndex`, `stateVersion` | written, not restored (the spec's five) |
| state `gameplayText` | the module text store, read beside the list |

Every other `SaveRecord` and `GameState` field maps to one read value.

## Landed

**Not verified**
- (none)

**For you**
- (none: tests and fixtures only)

**Notes for the next tickets**
- `CAPTURE_SAVE_FIXTURES=1 npx vitest run src/contexts/GameplayContext.saveFixtures.test.tsx` rewrites every fixture; a normal run only compares. A parity fault is never fixed by a capture run.
- Written records store `<APP_VERSION>` for the app version, so a release bump leaves them as they are. Record ids come from a counting `randomUUID` stub; the clock is frozen at 2026-06-01T12:00Z.
- Ticket 04 can build its records from `playthroughs.ts`; tickets 06 and 07 can decode `records.ts` against `worlds.ts` (`loadArgsOf` gives the provider's ten load arguments).
- Stored JSON marks `undefined` as `{"$undefined": true}`; `decode` in the harness reads it back.
- Every load replaces `FULL_PLAYTHROUGH`, so an expected state shows what a load keeps: the nested, raw and numeric records hold no dictionaries and keep the played set.
- Not captured, for the codec tickets to add if they need them: a locked-format record, a world with stat groups and linked stats, and a non-default entity filter. `loadArgsOf` gives a reduced form of the game view's owner traits (no weather, World Options, stat gates or library).
