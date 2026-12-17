# 04: Panels Read Their Own State

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: pattern work following the Playthrough Store hooks; no listed risk.

**What to build:** each panel reads its own slices and Game View Store fields, and the game view passes only layout props (spec, The game view; Q1, Q9). The state-dependent slots (story card, memory bar, progress bar, like prompt, location offer, Action List tray, badge lines) read their own state. The mention card rows and colors come from a component that wraps Middle; the stat callouts are a Game View Store field.

- [x] Left, Middle and Right take only placement, rail and drawer state and the tab request as props.
- [x] No slot prop carries state from the game view's render; each slot component reads its own sources.
- [x] The mention cards provider and the callouts provider take no value from the game view's render.
- [ ] Panel-only slices (the memory bar inputs, scene images, the Action List, the trait cascade and the rest in the slice map) leave the game view's reads.
- [x] The seven bound methods ticket 03 left without a reader (the location offer's Go and Dismiss, the Action List undo and hide, the slash commands, the mention pick and correct) reach their slots and the mention cards provider through the Game Actions context, not as raw functions.

For you: Nothing a player sees changes; check the memory bar, story card and Action List tray during a turn.

## Landed

Review: both agents ran against Base (Opus). Folded in: the story card and entry line state moved up into Middle so a layout switch or a Chat turn change keeps what a card earned, a guard that skips an unchanged memory reading, one store handle in the game view, and two comment fixes. Kept: slash commands run in Middle (AC5 asks for a reader); `emptySendHeld` repeats the Q11/Q32 rule in the panel.

**Not verified**
- AC4 is partial, so its box stays open. The game view still subscribes to `liveQuotes`, `voiceLoaded`, `lastPromptChars`, `suggestedLocation` and `sceneImageJob`, and still destructures `actionList`. Ticket 13 owns moving them to call-time reads.
- Middle takes the openers (`onTTSClick`, `onExportStory`, `onOpenDemoAI`, `onOpenRoadScene`) and the story width pair, all stable callbacks or values. Q23 allows the openers.
- The memory bar holds `contextWindow` and `reserveTokens` with the rest of its reading during a turn. They were live before.
- `useInventorySettle` returns nothing until the Action List Runner exists. Before, the panel always got a settle that refused. Parity for a panel write in that window is by reading only.
- No by-hand check of the memory bar, story card or Action List tray in a running game. Parity is by the GamePanels, GameViewer and one-render suites.
- `readCardTurnCounts` reads the three counts from storage on each snapshot call.

**For you**
- Nothing a player sees changes. Check the memory bar, story card and Action List tray during a turn.
- `gameViewState.ts` imports `CommandChoices` and a TTS type from components. Those imports are new here (`import type`); the types belong in lib or `@/types`.
- The Game View Store gained 24 runtime fields, all marked `RUNTIME` in `valueList.ts`. No save or export shape changed.
- `ModifierCalloutsProvider` is gone. Callouts live in the `statCallouts` field.
- Ticket 11 builds on `listLanding` in `PlayInputs`; this ticket added it.
- Touched test helpers and mock declarations:
  - `src/test/gamePanels.tsx`: `recordingHost`, `WithActions` (`settle`), `LegacyStaging`, `middleView`, `middlePanelProps` (now spies only, plus `runSlashCommand`), `RescanningMiddlePanel`, `renderLeftPanel` (stages `entities` and `narrationPrompt` into the world), `PersonaSettingRightPanel`.
  - `src/test/saveFixtures/valueList.ts`: 24 runtime rows.
  - Mock declarations: `GamePanels.allowanceRing.test.tsx` and `GamePanels.mobileInput.test.tsx` (`AgeGateContext` gains `useAgeAttested`), `GamePanels.chatLayout.test.tsx` (`./middleSlots` stubs `StoryCardSlot`).
  - Edited tests: `GamePanels.commandChoices` (asserts `runSlashCommand`), `GamePanels.scenePlate`, `GamePanels.effects` (callouts host), six `GamePanels.*` Left suites (props stripped), `personaReaders.test.ts` and `contributionNames.test.tsx` (source scans follow the moved code).
