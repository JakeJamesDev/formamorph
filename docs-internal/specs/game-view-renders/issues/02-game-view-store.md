# 02: Game View Store

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: a wide but mechanical move of UI state with no save-shape change; the Playthrough Store is the in-repo example.

**What to build:** GameplayContext's state fields and the read-aloud values move into the Game View Store, one per mounted game, read through per-value hooks (spec, Game View Store; Q2). GameplayContext keeps only stable calls and refs. The read-aloud engine keeps its own small context with stable calls. The Test Bench makes its own store.

- [x] Every GameplayContext state field listed in the spec reads from the Game View Store through a per-value hook; an optional hook returns nothing outside a game. (`useGameView`; test "returns nothing from the optional hook outside a game"; typecheck over every reader)
- [x] GameplayContext's value keeps one identity across every state write; the save, load and autosave calls keep one identity for the game's life. (`GameplayContext.gameView.test.tsx`, both identity tests; proved by unwrapping `saveGame`)
- [x] Read-aloud position, duration, paused, ended, active sentence and sentence texts are Game View Store fields; the engine's context exposes stable calls only. (`useTtsPlayback.test.tsx`; proved by returning a fresh calls object)
- [x] Test helpers and mock declarations change per seam 3, and the ticket's Landed section lists each one; no test step or assertion changes. (one reader line differs; see Landed)
- [x] ADR-0023's UI-state and GameplayContext lines are amended, and the glossary gains Game View Store with the Playthrough Store entry's last sentence updated (spec, Records). (ADR amendment section; GLOSSARY.md)

For you: Nothing a player sees changes; play a turn with read-aloud on and check the follow-along still tracks the voice.

## Landed

Reviewed by the two code-review agents against `Base:`; findings folded in.

**Not verified**
- [ ] The mounted parity suites (GamePanels, GameViewer, about 150 files) ran only in prepare's gates, not by hand in this worktree.
- [ ] No frame or DOM read of a live game: nothing a player sees should change, and the dev preview was not started.

**Test helpers changed (member names kept)**
- `src/test/testGameplay.ts`: the probe reads the Game View Store fields and setters, and `ttsPlayback` as calls plus live values.
- `src/test/stubs/ttsPlayback.ts`: `useTtsPlayback(store)` seeds the staged values into the store when the provider mounts, so `setTtsPlayback` must run before the render.

**Mock declarations changed**
- `TTSModal.test.tsx`: mocks `useTtsEngine` instead of `useGameplay().ttsPlayback`.
- `MenuModal.downloads.test.tsx`, `useEntityGallery.test.ts`, `useEntityStatMorphs.test.tsx`, `useLocationBackdrop.test.ts`: the UI fields come from a mock of `@/contexts/useGameViewSlice`.

**One test line that is not a helper or a mock**
- `usePlaythroughSlice.test.tsx`, "leave a GameplayContext reader alone on every slice write": the reader reads `activeTab` through `useGameView('activeTab')`, because `useGameplay()` no longer holds it. Steps and assertions are unchanged.

**For you**
- Play a turn with read-aloud on and check the follow-along still tracks the voice.
- The active sentence now updates in the same store write as the position, one commit sooner than the old effect; the highlight may lead by a frame.

