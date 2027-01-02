# 08: Start the Long List

Status: done
Blocked by: 07 — Compare the Two Machines
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: medium, the default: it enters approved numbers and reads the result.
Spec: `docs-internal/specs/server-test-timing/spec.md` (R3, R4, Q1, "Build order" step 7)

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly, stages by name, and deploys to server-pc what it changes. It then writes this ticket's `Status:` and `## Landed` here, and leaves that edit uncommitted.

The approved limits go in, and the worker starts on formamorph's likely slow files. When that group is done, the user gets the first list of tests that are slow by a solo time.

Start only with the user's approved limits in the spec. The user approved them on 2026-12-28 (ticket 07); its `## Landed` has the table to enter.

An old `over` of the main PC can be out of date although the file did not change: 7 of 10 were fine when timed again. Time such a file again before the list calls it slow.

The group needs 2 to 4 hours of idle time. The session may end and come back to it. Groups 3 to 5 go on by themselves afterwards.

## Acceptance criteria

- [x] The server's limits equal the ones that the user approved. The main PC's limits did not change.
- [x] The worker goes on after calibration without another step, in the order of the spec.
- [x] Every file of the likely slow group has a settled time or is listed as failed.
- [x] The list of its slow tests is in `## Landed`, worst first, with the count of suspects that turned out fine and the failed files.
- [x] Gate runs that used the server lane during this time are not slower than before. The numbers are in `## Landed`.

For you: choose from the list what is worth fixing. Each fix is work of its own.

## Landed

2026-12-28. `~/.claude` `e8fc3ee`: the approved limits are in `MACHINE_LIMITS`, and no main PC limit changed. The send put them on server-pc. The worker left Needs Approval and started `likely-slow` with no other step. It went on to `untimed`.

The commit also changes `test_timing_merged.py`. The server limits leaked into its made-up fixture and reordered one list. The test now clears the server table, and its assertions did not change. 5 timing test files pass: 110 tests, 354 s.

**Result of the likely slow group**

- 327 files have a settled server time, in about 2 hours. **0 failed.**
- **316 files are over a limit**, with 1,188 tests. **11 suspects turned out fine.**
- All times are solo server times, so no old main PC time needed a new run.
- The time over the limits is 330 s in total. The worst 20 files hold 53% of it, and the worst 100 hold 87%.
- Almost all kinds come from the folder, because the files have no expectation. A file can then be judged by the wrong kind. For example, the `App.*.shell.test.tsx` files render the whole app and are judged as `component` (300 ms).

Fine: `electron/llamaServer.test.mjs`, `site/bundleBoundary.test.ts`, `src/components/formaquestion/Formaquestion.answerReveal.test.tsx`, `src/components/formaquestion/Formaquestion.reasoning.test.tsx`, `src/components/prompt/ChipOptionsDialog.test.tsx`, `src/lib/tts/g2pModel.test.ts`, `src/managers/LocationManager.lockGate.test.tsx`, `src/managers/StatManager.enabledGate.test.tsx`, `src/managers/TraitManager.requires.test.tsx`, `src/views/GameViewer.hides.test.tsx`, `src/views/GameViewer.tellNarrator.test.tsx`.

**Gate runs on the server lane, 15:12 to 17:11 local**

Median seconds of green gates. "Before" is the last 30 server runs before the window. The worker logged 12 cuts for a gate.

| Repo, gate | During (runs) | Before |
|---|---|---|
| formamorph typecheck | 7.0 (1) | 6.8 |
| formamorph affected tests | 58.0 (1) | 46.1, different selections |
| StandAndFight build | 8.8 (12) | 8.0 |
| StandAndFight format | 20.9 (12) | 20.4 |
| StandAndFight rules tests | 43.8 (12) | 49.5 |
| StandAndFight Godot tests | 93.8 (8) | 75.4 |

The Godot difference comes from a larger suite. Its `[TestCase` count grew from 1,144 to 1,302 on the day. The median per test case is 0.077 s during the window, and 0.077 s in 4 runs from before timing was on. So no gate got slower because of timing. 4 of 12 Godot runs in the window were red, against 9 of the 30 before. The failed test names were not read.

**20 worst tests** (ms / limit)

| Times | Time | Test |
|---|---|---|
| 95.9x | 3,643 / 38 | `src/lib/statCodeExecutor.prompts.test.ts` > executeStatCode on the async engine > does not time out while a prompt is held open past one second, and still times out a loop after the answer |
| 81.1x | 3,083 / 38 | `src/lib/chipValues/originReport.test.ts` > origin report: placement and honesty > reports every Entities, Persona and Stats spelling the sample can render |
| 53.8x | 16,142 / 300 | `src/App.surfaceRoutes.shell.test.tsx` > a surface request on gameViewer > opens what it opened before the App answered requests, for every route in the table |
| 45.1x | 1,713 / 38 | `src/lib/locationGraphNeighbors.test.ts` > neighbor lookup parity with the pair enumeration > matches on a world shaped like the editor-speed bench world |
| 38.6x | 1,467 / 38 | `src/lib/statCodeExecutor.preludeCost.test.ts` > the prelude cost (Q37, Q48) > keeps a run that reads no entry near the empty world’s cost |
| 34.4x | 1,307 / 38 | `src/lib/promptTokenGrammar.test.ts` > shipped spellings > reads every token the app ships today with a key the value lookup accepts |
| 34x | 1,292 / 38 | `src/lib/placeholderArt.test.ts` > generateMorphArt > spreads random ids evenly across all 8 hues |
| 32.4x | 1,231 / 38 | `src/lib/testBench/pinConflictLoad.test.ts` > placeholder-pin-conflict on the pin world > grows with the square of Mood's pins, not faster |
| 28.4x | 1,079 / 38 | `src/services/WorldStorageService.strippedSeed.test.ts` > loadDefaultWorlds (stripped seed) > skips a bundled world the player deleted |
| 26.8x | 1,020 / 38 | `src/lib/aiRequest/toolLoop.test.ts` > streamAiToolLoop: Stop > bounds a spinning script by the sandbox deadline, then stops without a further round once Stop has landed |
| 26.5x | 1,007 / 38 | `src/lib/statCodeTurn.output.test.ts` > runStatCodeTurn at During AI Output > passes the sentence unchanged when a script times out |
| 26.4x | 1,002 / 38 | `src/lib/statCodeExecutor.test.ts` > executeStatCode > kills a runaway loop via the interrupt handler instead of hanging |
| 26.4x | 1,002 / 38 | `src/lib/statCodeTurn.test.ts` > runStatCodeTurn > discards a write when the code times out after making it |
| 26.3x | 18,443 / 700 | `src/App.surfaceRoutes.shell.test.tsx` > a surface request on mainMenu > opens what it opened before the App answered requests, for every route in the table |
| 26.3x | 1,001 / 38 | `src/lib/tools/toolRunner.test.ts` > runToolCall: Script > stops a script that runs too long |
| 26x | 988 / 38 | `src/lib/statCodeTurn.nestedSwitch.test.ts` > the total of switch runs in one action > counts every depth, which keeps switch scripts that each flip a trait from branching |
| 23.8x | 906 / 38 | `src/lib/windowChrome.test.ts` > installWindowChrome > dimming > runs no corner check while narration streams into the page |
| 20.5x | 780 / 38 | `src/lib/formaquestion/helpPicks.test.ts` > pickList > gives the bundled guide lines that each name one section, so an exact copy of any line reads as its own section |
| 19.7x | 748 / 38 | `src/lib/shippedWorld.test.ts` > nodeImageCodec > fits the long edge within the cap as lossy WebP, the same bytes every run |
| 19.2x | 729 / 38 | `src/lib/entityVrmCarry.test.ts` > publish size > counts the embedded Avatar against the entity limit and refuses before sending |

**All slow files of the group**, most time over the limits first. `python ~/.claude/hooks/time_test.py --slow --lines 2000` lists every test.

| # | File | Kind | Tests over | Seconds over | Worst test |
|---|---|---|---|---|---|
| 1 | `src/App.surfaceRoutes.shell.test.tsx` | component | 2 | 33.59 | 53.8x |
| 2 | `src/views/GameViewer.panelRenders.test.tsx` | screen | 5 | 21.51 | 4.8x |
| 3 | `src/views/GameViewer.betweenTurnLoop.test.tsx` | screen | 5 | 17.13 | 4.6x |
| 4 | `src/lib/gameActions/openingRecord.test.tsx` | component | 47 | 10.41 | 3.2x |
| 5 | `src/lib/coref/characterMentions.test.ts` | logic | 112 | 9.93 | 10.6x |
| 6 | `src/App.worldEditor.shell.test.tsx` | component | 13 | 9.69 | 9.9x |
| 7 | `src/App.accountDialogs.shell.test.tsx` | component | 15 | 8.23 | 8.2x |
| 8 | `src/components/formaquestion/FormaquestionMascotTab.test.tsx` | component | 50 | 7.60 | 3.1x |
| 9 | `src/lib/shippedWorld.test.ts` | logic | 18 | 6.21 | 19.7x |
| 10 | `src/components/FirstRunStep.test.tsx` | component | 12 | 6.06 | 2.9x |
| 11 | `src/App.entry.shell.test.tsx` | component | 15 | 5.88 | 4.3x |
| 12 | `src/App.screenFocus.shell.test.tsx` | component | 15 | 5.49 | 4.1x |
| 13 | `src/App.dialogHost.shell.test.tsx` | component | 13 | 5.35 | 4.2x |
| 14 | `src/components/menu/EventFormDialog.test.tsx` | component | 19 | 4.22 | 6.1x |
| 15 | `src/App.characterCustomization.shell.test.tsx` | component | 13 | 4.05 | 3.4x |
| 16 | `src/components/prompt/CodeArea.cards.test.tsx` | component | 17 | 4.02 | 3.5x |
| 17 | `src/components/modals/LicensesPanel.test.tsx` | component | 6 | 3.99 | 4.6x |
| 18 | `src/views/GameViewer.steadyNarration.test.tsx` | screen | 3 | 3.95 | 2.1x |
| 19 | `src/lib/bundledWorlds.test.ts` | logic | 16 | 3.91 | 12.6x |
| 20 | `src/views/GameViewer.uiLanguage.test.tsx` | screen | 3 | 3.88 | 2.2x |
| 21 | `src/lib/statCodeExecutor.prompts.test.ts` | logic | 3 | 3.65 | 95.9x |
| 22 | `src/components/menu/FeedbackPreview.test.tsx` | component | 9 | 3.36 | 3.9x |
| 23 | `src/lib/chipValues/originReport.test.ts` | logic | 1 | 3.04 | 81.1x |
| 24 | `src/App.toasts.shell.test.tsx` | component | 12 | 2.97 | 2.7x |
| 25 | `src/components/game/statusGlyphs/ourGlyphs.motion.test.tsx` | component | 3 | 2.94 | 4.7x |
| 26 | `src/lib/windowChrome.test.ts` | logic | 10 | 2.73 | 23.8x |
| 27 | `src/components/modals/SettingsModal.uiLanguage.test.tsx` | component | 5 | 2.34 | 2.7x |
| 28 | `src/lib/useLibraryDownload.test.ts` | logic | 18 | 2.23 | 13.8x |
| 29 | `src/views/MainMenu.semanticModelNotice.test.tsx` | screen | 3 | 2.21 | 2.2x |
| 30 | `src/lib/placeholderArt.test.ts` | logic | 6 | 2.20 | 34x |
| 31 | `src/App.restoreOffer.shell.test.tsx` | component | 2 | 2.19 | 4.1x |
| 32 | `src/lib/chipValues/relationships.test.ts` | logic | 12 | 2.18 | 9.7x |
| 33 | `src/lib/useLibraryLinking.arrival.test.tsx` | component | 9 | 2.14 | 2.9x |
| 34 | `src/services/WorldStorageService.strippedSeed.test.ts` | logic | 2 | 2.12 | 28.4x |
| 35 | `src/lib/statCodeTurn.nestedSwitch.test.ts` | logic | 6 | 2.11 | 26x |
| 36 | `src/App.library.shell.test.tsx` | component | 2 | 2.04 | 3.4x |
| 37 | `src/components/formaquestion/Formaquestion.mascot.test.tsx` | component | 7 | 2.03 | 2.7x |
| 38 | `src/lib/promptTokenGrammar.test.ts` | logic | 3 | 1.95 | 34.4x |
| 39 | `src/lib/locationGraphNeighbors.test.ts` | logic | 3 | 1.93 | 45.1x |
| 40 | `src/App.communityCreations.shell.test.tsx` | component | 11 | 1.85 | 2.6x |
| 41 | `src/lib/bundledTraitPlay.test.ts` | logic | 7 | 1.83 | 11.2x |
| 42 | `src/components/FirstRunStep.ai.test.tsx` | component | 12 | 1.82 | 2.8x |
| 43 | `src/lib/testBench/scriptCheck.test.ts` | script | 4 | 1.78 | 6.7x |
| 44 | `src/components/modals/SettingsModal.promptOptions.test.tsx` | component | 5 | 1.61 | 5.2x |
| 45 | `src/views/MainMenu.tourPlay.test.tsx` | screen | 1 | 1.55 | 2.2x |
| 46 | `src/lib/entityPlaces.castRecord.test.ts` | logic | 7 | 1.55 | 11.1x |
| 47 | `src/views/WorldEditor.tourLocations.test.tsx` | screen | 1 | 1.53 | 1.8x |
| 48 | `src/components/menu/BackupRestoreDialog.autoBackups.test.tsx` | component | 2 | 1.52 | 4.7x |
| 49 | `src/App.helpEscape.shell.test.tsx` | component | 6 | 1.52 | 2.6x |
| 50 | `src/lib/statCodeExecutor.preludeCost.test.ts` | logic | 2 | 1.52 | 38.6x |
| 51 | `src/lib/chipValues/chipValues.test.ts` | logic | 7 | 1.51 | 9.8x |
| 52 | `src/components/community/RemoteWorldDetailsModal.changelog.test.tsx` | component | 1 | 1.47 | 5.9x |
| 53 | `src/components/modals/SettingsModal.quoteColor.test.tsx` | component | 2 | 1.43 | 3.5x |
| 54 | `src/lib/testBench/rules.traitGateGrowth.test.ts` | logic | 1 | 1.34 | 18.9x |
| 55 | `src/components/game/LocationMap.test.tsx` | component | 10 | 1.33 | 2.9x |
| 56 | `src/views/WorldEditor.fieldIdentity.test.tsx` | screen | 5 | 1.32 | 1.6x |
| 57 | `src/components/community/ChangelogEntryDialog.test.tsx` | component | 1 | 1.31 | 5.4x |
| 58 | `src/lib/chipValues/corpusRendered.test.ts` | logic | 1 | 1.26 | 17.8x |
| 59 | `src/App.owners.test.tsx` | component | 5 | 1.21 | 2.3x |
| 60 | `src/components/menu/FeedbackDialog.similar.test.tsx` | component | 6 | 1.20 | 2.1x |
| 61 | `src/components/editor/PlaceholderPinsSection.test.tsx` | component | 2 | 1.19 | 4.6x |
| 62 | `src/lib/testBench/pinConflictLoad.test.ts` | logic | 1 | 1.19 | 32.4x |
| 63 | `src/components/ui/date-time-field.lazy.test.tsx` | component | 3 | 1.16 | 2.5x |
| 64 | `src/components/ui/date-time-field.test.tsx` | component | 1 | 1.11 | 4.7x |
| 65 | `testing/art-harness/artHarness.test.ts` | script | 5 | 1.08 | 4.2x |
| 66 | `src/views/GameViewer.outputScripts.test.tsx` | screen | 1 | 1.04 | 1.5x |
| 67 | `src/App.shell.test.tsx` | component | 4 | 0.99 | 2.4x |
| 68 | `src/components/modals/SettingsModal.tools.test.tsx` | component | 2 | 0.99 | 2.9x |
| 69 | `src/lib/aiRequest/toolLoop.test.ts` | logic | 1 | 0.98 | 26.8x |
| 70 | `src/components/formaquestion/CodeSnippet.test.tsx` | component | 1 | 0.98 | 4.3x |
| 71 | `src/lib/statCodeTurn.output.test.ts` | logic | 1 | 0.97 | 26.5x |
| 72 | `src/lib/statCodeExecutor.test.ts` | logic | 1 | 0.96 | 26.4x |
| 73 | `src/lib/statCodeTurn.test.ts` | logic | 1 | 0.96 | 26.4x |
| 74 | `src/lib/tools/toolRunner.test.ts` | logic | 1 | 0.96 | 26.3x |
| 75 | `testing/baseline/harness/world-question-open-cases.test.ts` | script | 6 | 0.94 | 2.7x |
| 76 | `src/components/modals/ToolsTab.edit.test.tsx` | component | 5 | 0.93 | 2.1x |
| 77 | `src/lib/droneSkills.test.ts` | logic | 12 | 0.91 | 6.4x |
| 78 | `testing/baseline/harness/help-code-score.test.ts` | script | 1 | 0.85 | 6.7x |
| 79 | `src/components/formaquestion/Formaquestion.semantic.test.tsx` | component | 8 | 0.84 | 1.7x |
| 80 | `src/components/formaquestion/Formaquestion.bubble.test.tsx` | component | 6 | 0.83 | 1.8x |
| 81 | `src/lib/useCatalogSync.test.ts` | logic | 31 | 0.82 | 3x |
| 82 | `src/lib/formaquestion/helpPicks.test.ts` | logic | 1 | 0.74 | 20.5x |
| 83 | `src/lib/formaquestion/mascotPublish.test.ts` | logic | 2 | 0.74 | 11.5x |
| 84 | `src/lib/workerBundles.test.ts` | logic | 3 | 0.73 | 6.9x |
| 85 | `testing/baseline/harness/planning/arms.test.ts` | script | 4 | 0.73 | 2.5x |
| 86 | `src/components/formaquestion/Formaquestion.ask.test.tsx` | component | 5 | 0.72 | 2.1x |
| 87 | `src/views/GameViewer.multiHopMoves.test.tsx` | screen | 1 | 0.72 | 1.6x |
| 88 | `src/components/game/GamePanels.chatBarrier.test.tsx` | component | 3 | 0.72 | 2.2x |
| 89 | `src/managers/SortableTree.test.tsx` | component | 3 | 0.72 | 2.6x |
| 90 | `src/lib/backupWrite.heap.test.ts` | logic | 1 | 0.70 | 10.3x |
| 91 | `src/lib/entityVrmCarry.test.ts` | logic | 2 | 0.70 | 19.2x |
| 92 | `src/components/modals/SettingsModal.mode.test.tsx` | component | 7 | 0.69 | 1.5x |
| 93 | `src/components/formaquestion/Formaquestion.answerWiring.test.tsx` | component | 5 | 0.69 | 1.9x |
| 94 | `src/lib/imageGen/invokeai.test.ts` | logic | 1 | 0.69 | 19x |
| 95 | `src/components/formaquestion/Formaquestion.landing.test.tsx` | component | 4 | 0.67 | 2.6x |
| 96 | `src/components/design-system/FindBarReference.test.tsx` | component | 3 | 0.66 | 2.1x |
| 97 | `src/components/formaquestion/Formaquestion.searchSemantic.test.tsx` | component | 3 | 0.65 | 2.5x |
| 98 | `src/lib/tts/arpabet.test.ts` | logic | 1 | 0.65 | 18x |
| 99 | `src/views/DesignSystemShowcase.test.tsx` | screen | 1 | 0.62 | 1.5x |
| 100 | `src/views/GameViewer.storyCard.test.tsx` | screen | 1 | 0.61 | 1.3x |
| 101 | `src/components/modals/SettingsModal.landing.test.tsx` | component | 2 | 0.61 | 2.1x |
| 102 | `src/components/formaquestion/Formaquestion.settings.test.tsx` | component | 8 | 0.60 | 1.7x |
| 103 | `src/lib/previewValuePool.test.ts` | logic | 2 | 0.60 | 9.3x |
| 104 | `src/lib/statCodeTurn.slices.test.ts` | logic | 2 | 0.60 | 16.8x |
| 105 | `src/views/GameViewer.rerollStop.test.tsx` | screen | 2 | 0.58 | 1.4x |
| 106 | `src/lib/bundledEffects.test.ts` | logic | 7 | 0.56 | 4x |
| 107 | `src/components/formaquestion/Formaquestion.prompts.test.tsx` | component | 1 | 0.55 | 2.8x |
| 108 | `src/lib/supporterContent/index.test.ts` | logic | 4 | 0.55 | 5.7x |
| 109 | `src/lib/tts/textToPhonemes.test.ts` | logic | 2 | 0.55 | 15.2x |
| 110 | `src/components/modals/SettingsModal.promptAttachments.test.tsx` | component | 3 | 0.54 | 1.8x |
| 111 | `src/components/modals/SettingsModal.prompts.test.tsx` | component | 4 | 0.54 | 2.7x |
| 112 | `src/views/GameViewer.bundledSaves.test.tsx` | screen | 2 | 0.52 | 1.4x |
| 113 | `scripts/moveReach.test.mjs` | script | 2 | 0.51 | 4x |
| 114 | `src/components/formaquestion/FormaquestionSettings.mascotOff.test.tsx` | component | 2 | 0.50 | 1.9x |
| 115 | `src/components/modals/StatCodeTemplateDialog.variableMenu.test.tsx` | component | 5 | 0.48 | 2x |
| 116 | `testing/baseline/harness/world-question-control.test.ts` | script | 1 | 0.48 | 4.2x |
| 117 | `src/lib/autoBackup/appAutoBackup.reminderPlace.test.ts` | logic | 2 | 0.46 | 7.1x |
| 118 | `src/views/GameViewer.lateLanding.test.tsx` | screen | 6 | 0.46 | 1.1x |
| 119 | `src/lib/preludeDiet.bundled.test.ts` | logic | 4 | 0.45 | 7.5x |
| 120 | `src/views/MainMenu.entry.test.tsx` | screen | 1 | 0.45 | 1.4x |
| 121 | `src/lib/embeddingWorker.test.ts` | logic | 1 | 0.42 | 6.6x |
| 122 | `src/lib/traitGates.test.ts` | logic | 1 | 0.41 | 11.8x |
| 123 | `src/lib/formaquestion/worldIndex.test.ts` | logic | 1 | 0.41 | 11.7x |
| 124 | `src/views/WorldEditor.autoSave.test.tsx` | screen | 1 | 0.41 | 1.3x |
| 125 | `src/components/modals/libraryEditor.noWorld.test.tsx` | component | 2 | 0.39 | 2x |
| 126 | `src/lib/surface/useLanding.test.tsx` | component | 2 | 0.38 | 2.2x |
| 127 | `src/components/editor/PlaceholderSectionList.test.tsx` | component | 1 | 0.38 | 2.3x |
| 128 | `src/hooks/useUpdateChecker.test.ts` | logic | 11 | 0.38 | 2.8x |
| 129 | `src/lib/usePresence.sceneTurns.test.tsx` | component | 1 | 0.38 | 2.3x |
| 130 | `src/lib/statCodeExecutor.preludeDiet.test.ts` | logic | 8 | 0.37 | 6.9x |
| 131 | `electron/modelDownload.test.mjs` | script | 1 | 0.36 | 3.4x |
| 132 | `src/components/formaquestion/Formaquestion.aiContext.test.tsx` | component | 3 | 0.34 | 1.6x |
| 133 | `src/lib/autoBackup/androidTarget.test.ts` | logic | 2 | 0.34 | 4.5x |
| 134 | `src/lib/useDanbooruTags.test.ts` | logic | 1 | 0.33 | 5.4x |
| 135 | `src/managers/EntityTraitsMirror.test.tsx` | component | 2 | 0.31 | 2x |
| 136 | `src/lib/useEndpointReachable.test.ts` | logic | 9 | 0.30 | 4.2x |
| 137 | `src/lib/formaquestion/sectionVectors.test.ts` | logic | 1 | 0.30 | 8.9x |
| 138 | `src/lib/chipValues/sampleScene.test.ts` | logic | 1 | 0.30 | 8.9x |
| 139 | `src/views/WorldEditor.authoringTourEnding.test.tsx` | screen | 1 | 0.29 | 1.2x |
| 140 | `src/lib/avatarPublish.praline.test.ts` | logic | 3 | 0.29 | 3.4x |
| 141 | `src/lib/gameActions/sceneImageActions.test.ts` | logic | 14 | 0.29 | 2.7x |
| 142 | `src/lib/embeddingWorkerClient.test.ts` | logic | 12 | 0.28 | 2.8x |
| 143 | `src/lib/useVrmSourceUrl.test.ts` | logic | 2 | 0.28 | 4.6x |
| 144 | `src/lib/devRouter.test.ts` | logic | 1 | 0.28 | 8.4x |
| 145 | `src/lib/worldChangeSignal.test.ts` | logic | 5 | 0.28 | 4.1x |
| 146 | `src/i18n/uiLanguageOverlap.test.ts` | logic | 1 | 0.27 | 4.6x |
| 147 | `src/components/editor/useSaveStatus.test.ts` | logic | 1 | 0.27 | 4.6x |
| 148 | `src/hooks/useLoopingAudio.test.ts` | logic | 1 | 0.26 | 4.4x |
| 149 | `electron/backupFiles.test.mjs` | logic | 6 | 0.25 | 4.5x |
| 150 | `src/components/menu/ManageUsersTab.test.tsx` | component | 3 | 0.25 | 1.5x |
| 151 | `src/test/typeClosure.test.ts` | logic | 3 | 0.25 | 3.6x |
| 152 | `src/lib/formaquestion/helpWorld.test.ts` | logic | 1 | 0.25 | 7.5x |
| 153 | `src/lib/useCommunityBrowserFilters.hiddenGems.test.ts` | logic | 1 | 0.24 | 4.3x |
| 154 | `src/lib/downloadBlob.test.ts` | logic | 9 | 0.24 | 4x |
| 155 | `src/lib/useCommunityBrowserFilters.models.test.ts` | logic | 1 | 0.24 | 4.2x |
| 156 | `src/i18n/languageSummary.test.ts` | logic | 2 | 0.24 | 4x |
| 157 | `src/components/screenFocus.test.ts` | logic | 1 | 0.24 | 4.2x |
| 158 | `src/lib/formaquestion/helpSession.focus.test.ts` | logic | 1 | 0.24 | 7.2x |
| 159 | `src/lib/useAiReachable.test.ts` | logic | 3 | 0.23 | 3.6x |
| 160 | `src/lib/useMorphFullscreen.test.ts` | logic | 1 | 0.23 | 4.1x |
| 161 | `src/lib/editorFieldFocus.test.ts` | logic | 1 | 0.23 | 4.1x |
| 162 | `src/lib/landingPulse.test.ts` | logic | 1 | 0.23 | 4.1x |
| 163 | `src/lib/surface/surfaceTargets.test.ts` | logic | 1 | 0.23 | 4.1x |
| 164 | `src/lib/useCommunityBrowserFilters.likes.test.ts` | logic | 1 | 0.23 | 4.1x |
| 165 | `src/lib/coref/streamingQuotes.reveal.test.ts` | logic | 1 | 0.23 | 4x |
| 166 | `src/lib/formaquestion/helpSession.codeTest.test.ts` | logic | 1 | 0.23 | 7x |
| 167 | `src/lib/updates/updateBridge.test.ts` | logic | 3 | 0.23 | 3.5x |
| 168 | `src/components/formaquestion/FormaquestionMascotTab.publish.test.tsx` | component | 2 | 0.23 | 1.7x |
| 169 | `src/lib/actionAttachments.test.ts` | logic | 1 | 0.22 | 3.9x |
| 170 | `src/lib/useCommunityBrowserFilters.status.test.ts` | logic | 1 | 0.22 | 4x |
| 171 | `src/lib/worldPrompt.test.ts` | logic | 1 | 0.22 | 3.9x |
| 172 | `src/components/modals/SettingsModal.alignment.test.tsx` | component | 2 | 0.22 | 1.4x |
| 173 | `src/lib/activeInstalls.test.ts` | logic | 1 | 0.22 | 3.9x |
| 174 | `src/lib/eventSeenStore.test.ts` | logic | 1 | 0.22 | 3.9x |
| 175 | `src/lib/historyField.test.ts` | logic | 1 | 0.22 | 3.9x |
| 176 | `src/lib/useCommunityBrowserFilters.pinned.test.ts` | logic | 1 | 0.22 | 3.9x |
| 177 | `src/lib/emberwatchWorld.test.ts` | logic | 2 | 0.22 | 5.1x |
| 178 | `src/lib/useSlidePresence.test.ts` | logic | 1 | 0.22 | 3.9x |
| 179 | `src/lib/promptLayout.test.ts` | logic | 1 | 0.22 | 3.9x |
| 180 | `src/components/ui/shielded-layer.test.ts` | logic | 1 | 0.22 | 3.9x |
| 181 | `src/lib/testBench/useBenchTab.test.ts` | logic | 1 | 0.21 | 3.9x |
| 182 | `src/lib/useSentenceReveal.test.ts` | logic | 1 | 0.21 | 3.8x |
| 183 | `src/lib/saveFailureToast.test.ts` | logic | 1 | 0.21 | 3.8x |
| 184 | `src/lib/tutorials.test.ts` | logic | 1 | 0.21 | 3.8x |
| 185 | `src/lib/useResetOnOpen.test.ts` | logic | 1 | 0.21 | 3.8x |
| 186 | `src/lib/docs/docsCoverage.test.ts` | logic | 1 | 0.21 | 6.5x |
| 187 | `src/lib/useStatDeltas.test.ts` | logic | 1 | 0.21 | 3.8x |
| 188 | `src/lib/supporterContent/scramble.test.ts` | logic | 1 | 0.21 | 3.8x |
| 189 | `src/components/ui/dialog-focus.test.ts` | logic | 1 | 0.21 | 3.8x |
| 190 | `src/lib/clipboard.test.ts` | logic | 1 | 0.21 | 3.8x |
| 191 | `src/lib/viewportHeight.test.ts` | logic | 1 | 0.21 | 3.8x |
| 192 | `src/lib/useReadmeVisibility.test.ts` | logic | 1 | 0.20 | 3.7x |
| 193 | `src/lib/embeddingIndex.test.ts` | logic | 3 | 0.20 | 5.5x |
| 194 | `src/lib/funnel.test.ts` | logic | 1 | 0.20 | 3.7x |
| 195 | `src/lib/useDebouncedValue.test.ts` | logic | 1 | 0.20 | 3.7x |
| 196 | `src/lib/likePromptStore.test.ts` | logic | 1 | 0.20 | 3.7x |
| 197 | `src/lib/useClosingSnapshot.test.ts` | logic | 1 | 0.20 | 3.7x |
| 198 | `src/lib/usePersistentState.test.ts` | logic | 1 | 0.20 | 3.7x |
| 199 | `src/lib/canvasPrefs.test.ts` | logic | 1 | 0.20 | 3.7x |
| 200 | `src/lib/keyedStorage.test.ts` | logic | 1 | 0.20 | 3.7x |
| 201 | `src/lib/useMediaQuery.test.ts` | logic | 1 | 0.20 | 3.7x |
| 202 | `src/lib/useLingeringMount.test.ts` | logic | 1 | 0.20 | 3.7x |
| 203 | `src/lib/useSortableIds.test.ts` | logic | 1 | 0.20 | 3.7x |
| 204 | `src/lib/vrmThumbnail.test.ts` | logic | 1 | 0.20 | 3.7x |
| 205 | `src/lib/sourceCheckStore.test.ts` | logic | 1 | 0.20 | 3.6x |
| 206 | `src/views/WorldEditor.tourEntities.test.tsx` | screen | 1 | 0.20 | 1.1x |
| 207 | `src/lib/anonymousLikes.test.ts` | logic | 1 | 0.20 | 3.6x |
| 208 | `src/lib/numberInputWheel.test.ts` | logic | 1 | 0.20 | 3.6x |
| 209 | `src/lib/promptEndpoints.test.ts` | logic | 1 | 0.20 | 3.6x |
| 210 | `src/lib/reasoningCatalog.test.ts` | logic | 1 | 0.20 | 3.6x |
| 211 | `src/lib/formaquestion/tabPlace.test.ts` | logic | 1 | 0.20 | 3.6x |
| 212 | `src/lib/imageGen/desktop.test.ts` | logic | 1 | 0.20 | 3.6x |
| 213 | `src/lib/devicePixelGrid.test.ts` | logic | 1 | 0.20 | 3.6x |
| 214 | `src/lib/refusalWatch.test.ts` | logic | 1 | 0.19 | 3.6x |
| 215 | `src/components/themeBootstrap.test.ts` | logic | 1 | 0.19 | 3.6x |
| 216 | `src/lib/letterMask.test.ts` | logic | 1 | 0.19 | 3.6x |
| 217 | `src/lib/ageGate.test.ts` | logic | 1 | 0.19 | 3.6x |
| 218 | `src/lib/aiSetup/modelReturn.test.ts` | logic | 1 | 0.19 | 3.6x |
| 219 | `src/lib/libraryOrganization/codec.test.ts` | logic | 1 | 0.19 | 3.6x |
| 220 | `src/lib/connectionError.test.ts` | logic | 1 | 0.19 | 3.6x |
| 221 | `src/lib/narrationRevealListener.test.ts` | logic | 1 | 0.19 | 3.5x |
| 222 | `src/lib/storyEmbeddingModel.test.ts` | logic | 1 | 0.19 | 3.5x |
| 223 | `src/managers/TraitManager.preview.test.tsx` | component | 6 | 0.19 | 1.2x |
| 224 | `src/lib/testBench/seenState.test.ts` | logic | 1 | 0.19 | 3.5x |
| 225 | `src/lib/textEndpointPresets.test.ts` | logic | 1 | 0.19 | 3.5x |
| 226 | `src/views/GameViewer.rerollSavedWrites.test.tsx` | screen | 3 | 0.19 | 1.1x |
| 227 | `scripts/catalog/exportCorrections.test.ts` | script | 2 | 0.19 | 2x |
| 228 | `src/components/design-system/CodeTemplatesReference.test.tsx` | component | 1 | 0.18 | 1.6x |
| 229 | `src/lib/formaquestion/windowBox.test.ts` | logic | 1 | 0.18 | 3.5x |
| 230 | `src/lib/formaquestion/worldKinds/ownerFacts.test.ts` | logic | 1 | 0.18 | 5.9x |
| 231 | `src/lib/ttsHighlight.test.ts` | logic | 1 | 0.18 | 3.5x |
| 232 | `src/lib/morphArtCanvas.test.ts` | logic | 1 | 0.18 | 3.4x |
| 233 | `src/lib/gameActions/newGameActions.test.ts` | logic | 12 | 0.18 | 2x |
| 234 | `src/lib/placeholderPins.names.test.ts` | logic | 1 | 0.18 | 5.7x |
| 235 | `src/lib/entityPlaces.authoring.test.ts` | logic | 7 | 0.18 | 3.1x |
| 236 | `src/lib/formaquestion/helpFocus.test.ts` | logic | 1 | 0.17 | 3.3x |
| 237 | `src/lib/formaquestion/helpCodeTest.lazy.test.ts` | logic | 1 | 0.17 | 3.3x |
| 238 | `src/lib/downloads/semanticModelDownload.test.ts` | logic | 16 | 0.16 | 2x |
| 239 | `src/lib/useEntityVisualPreference.test.ts` | logic | 1 | 0.16 | 3.1x |
| 240 | `src/lib/reasoningEffort.catalog.test.ts` | logic | 1 | 0.16 | 3.1x |
| 241 | `electron/shellLanguage.bridge.test.mjs` | script | 1 | 0.13 | 1.9x |
| 242 | `src/components/intro/popupBook/choreography.test.ts` | logic | 4 | 0.13 | 1.9x |
| 243 | `src/lib/testBench/skillBenchScripts.test.ts` | logic | 4 | 0.12 | 2.6x |
| 244 | `src/lib/outputRun.test.ts` | logic | 4 | 0.12 | 2.1x |
| 245 | `src/lib/version.property.test.ts` | logic | 2 | 0.11 | 2.3x |
| 246 | `src/managers/StatManager.preview.test.tsx` | component | 3 | 0.11 | 1.2x |
| 247 | `src/lib/testBench/rules.quotedStrings.test.ts` | logic | 1 | 0.10 | 3.8x |
| 248 | `src/lib/formaquestion/helpSession.surface.test.ts` | logic | 1 | 0.10 | 3.7x |
| 249 | `src/lib/downloads/downloads.test.ts` | logic | 4 | 0.10 | 2.1x |
| 250 | `src/components/design-system/PanelTabStripReference.test.tsx` | component | 1 | 0.10 | 1.3x |
| 251 | `src/lib/tts/homographs.wordTable.test.ts` | logic | 1 | 0.10 | 2.3x |
| 252 | `src/lib/formaquestion/helpSession.quickReference.test.ts` | logic | 1 | 0.10 | 3.6x |
| 253 | `src/components/setup/emberwatchCover.test.ts` | logic | 1 | 0.09 | 2.3x |
| 254 | `src/lib/droneWorld.test.ts` | logic | 3 | 0.09 | 2.5x |
| 255 | `src/lib/entityMatch.workerBundle.test.ts` | logic | 1 | 0.09 | 2.2x |
| 256 | `src/lib/vramClass.test.ts` | logic | 1 | 0.09 | 3.3x |
| 257 | `src/components/formaquestion/Formaquestion.openWiki.test.tsx` | component | 1 | 0.09 | 1.3x |
| 258 | `src/components/formaquestion/FormaquestionMascotTab.supporter.test.tsx` | component | 3 | 0.09 | 1.1x |
| 259 | `src/lib/emberwatchWorld.scripts.test.ts` | logic | 2 | 0.09 | 2.9x |
| 260 | `src/lib/tts/homographs.test.ts` | logic | 1 | 0.09 | 3.3x |
| 261 | `src/components/seasonal/SeasonalOverlay.clock.test.tsx` | component | 1 | 0.08 | 1.3x |
| 262 | `src/lib/skillUse.test.ts` | logic | 1 | 0.08 | 3.2x |
| 263 | `src/lib/testBench/opening.test.ts` | logic | 1 | 0.08 | 3.2x |
| 264 | `src/components/design-system/RichListReferences.test.tsx` | component | 1 | 0.08 | 1.3x |
| 265 | `src/lib/entityHides.test.ts` | logic | 4 | 0.08 | 2.4x |
| 266 | `src/lib/aiRequest/narrationRewrite.test.ts` | logic | 2 | 0.06 | 2.2x |
| 267 | `src/lib/autoBackup/autoBackup.damagedAvatar.test.ts` | logic | 3 | 0.06 | 1.7x |
| 268 | `src/lib/turnBanding.test.ts` | logic | 3 | 0.06 | 1.7x |
| 269 | `src/components/modals/EntityEditorModal.store.test.tsx` | component | 1 | 0.06 | 1.2x |
| 270 | `src/lib/docs/scriptSurfaceGuides.test.ts` | logic | 1 | 0.06 | 1.8x |
| 271 | `src/components/formaquestion/Formaquestion.takeMeThere.test.tsx` | component | 2 | 0.06 | 1.1x |
| 272 | `src/lib/rampageWorld.test.ts` | logic | 3 | 0.06 | 1.5x |
| 273 | `src/lib/testBench/benchWorker.language.test.ts` | logic | 1 | 0.05 | 2.4x |
| 274 | `src/lib/turnPipeline/scriptLandingBetweenTurns.test.ts` | logic | 2 | 0.05 | 1.7x |
| 275 | `src/components/game/weatherEffects.test.ts` | logic | 2 | 0.05 | 2.3x |
| 276 | `src/lib/vrmTextureFailure.test.ts` | logic | 1 | 0.05 | 1.7x |
| 277 | `src/lib/statCodeTurn.runOrder.test.ts` | logic | 2 | 0.05 | 1.6x |
| 278 | `src/lib/testBench/opening.newGame.test.ts` | logic | 7 | 0.05 | 1.3x |
| 279 | `src/lib/libraryMigration.diaryId.test.ts` | logic | 1 | 0.04 | 2.2x |
| 280 | `src/lib/turnPipeline/scriptLanding.test.ts` | logic | 1 | 0.04 | 2.1x |
| 281 | `src/lib/formaquestion/helpSession.roll.test.ts` | logic | 1 | 0.04 | 2.1x |
| 282 | `src/lib/scriptSandbox.test.ts` | logic | 1 | 0.04 | 2x |
| 283 | `src/lib/bundledPlayerStats.test.ts` | logic | 3 | 0.04 | 1.7x |
| 284 | `src/lib/sugarscapeWorld.test.ts` | logic | 1 | 0.04 | 2x |
| 285 | `src/lib/tools/toolTextMigration.test.ts` | logic | 1 | 0.04 | 2x |
| 286 | `src/lib/slimeWorld.test.ts` | logic | 1 | 0.03 | 1.4x |
| 287 | `src/lib/codeReport.test.ts` | logic | 1 | 0.03 | 1.8x |
| 288 | `src/lib/outputRun.pacer.test.ts` | logic | 1 | 0.03 | 1.4x |
| 289 | `src/lib/turnPipeline/scriptLanding.replay.test.ts` | logic | 1 | 0.03 | 1.4x |
| 290 | `src/lib/chipFields.test.ts` | logic | 1 | 0.03 | 1.7x |
| 291 | `src/lib/scripts.migration.test.ts` | logic | 1 | 0.03 | 1.7x |
| 292 | `src/lib/statCodeTurn.switchCause.test.ts` | logic | 2 | 0.03 | 1.4x |
| 293 | `src/lib/tools/rollTool.test.ts` | logic | 1 | 0.03 | 1.7x |
| 294 | `src/lib/statCodeRoutes.load.test.ts` | logic | 1 | 0.02 | 1.3x |
| 295 | `src/lib/statCodeRename.locations.test.ts` | logic | 1 | 0.02 | 1.6x |
| 296 | `src/lib/statCodeVariableTree.test.ts` | logic | 1 | 0.02 | 1.6x |
| 297 | `src/lib/statCodeTurn.switchScripts.test.ts` | logic | 1 | 0.02 | 1.6x |
| 298 | `src/lib/entityStats.test.ts` | logic | 1 | 0.02 | 1.6x |
| 299 | `src/lib/turnPipeline/scriptLanding.landing.test.ts` | logic | 1 | 0.02 | 1.3x |
| 300 | `src/lib/skillTestUse.test.ts` | logic | 1 | 0.02 | 1.5x |
| 301 | `src/lib/statCodeWriteScan.test.ts` | logic | 1 | 0.02 | 1.5x |
| 302 | `src/lib/seedRule.test.ts` | logic | 1 | 0.02 | 1.5x |
| 303 | `src/lib/emberwatchSkills.test.ts` | logic | 1 | 0.02 | 1.4x |
| 304 | `src/lib/mediaIndex.test.ts` | logic | 1 | 0.02 | 1.4x |
| 305 | `src/lib/conditionClauseWords.test.ts` | logic | 1 | 0.01 | 1.4x |
| 306 | `src/lib/statCodeTemplates.test.ts` | logic | 1 | 0.01 | 1.4x |
| 307 | `src/lib/tools/toolSnapshot.test.ts` | logic | 1 | 0.01 | 1.4x |
| 308 | `src/lib/statCodeTurn.prompts.test.ts` | logic | 2 | 0.01 | 1.2x |
| 309 | `src/lib/entityPlaces.startHour.test.ts` | logic | 1 | 0.01 | 1.3x |
| 310 | `src/lib/statCodeExecutor.parity.test.ts` | logic | 1 | 0.01 | 1.3x |
| 311 | `src/lib/testBench/useBenchPass.isolation.test.ts` | logic | 1 | 0.01 | 1.1x |
| 312 | `src/lib/turnPipeline/turnReplay.test.ts` | logic | 1 | 0.01 | 1.1x |
| 313 | `src/lib/usedByText.test.ts` | logic | 1 | 0.01 | 1.3x |
| 314 | `src/components/modals/SettingsModal.engineLanding.test.tsx` | component | 1 | 0.01 | 1x |
| 315 | `src/lib/statCodeTurn.loreWrite.test.ts` | logic | 1 | 0.01 | 1.1x |
| 316 | `src/lib/turnPipeline/turnReplay.statReroll.test.ts` | logic | 1 | 0.00 | 1x |
