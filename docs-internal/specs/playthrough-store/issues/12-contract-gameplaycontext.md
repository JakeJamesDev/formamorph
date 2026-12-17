# 12: Contract GameplayContext

Status: ready-for-human
Blocked by: 06, 08, 09, 10, 11
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: User ruling: the contract gained real moves (derived values and calls, Q24; runtime ids, follower writers and the Turn Landing helpers, Q33).

**What to build:** the contract step. GameplayContext loses its playthrough setters and values; it keeps UI state only. The game view's remaining ref mirrors of playthrough state go. One mounted smoke test stays for each landing mode and each Listed Action kind (Q7); other mounted tests whose subject moved are gone or moved. ADR-0023 and GLOSSARY.md match the code as built.

- [x] GameplayContext holds no playthrough state and no playthrough setters.
- [x] The derived values and playthrough calls that tickets 10 and 11 left on GameplayContext (Q24) read from the store through hooks, so no game panel re-renders on a slice it does not read. Met for the hooks and the context; not met at panel level (see Landed).
- [x] The game view holds no ref mirror of a store slice.
- [x] The runtime character ids are an unsaved slice. The follower book writers (`applyFollowerState`, `placeMoved`) live in a store module, not GameplayContext. The Action List landing takes them from there (Q33).
- [x] The Turn Landing's context holds no view helpers that close over render state (`positionWorldAt`, `moveByCode`, `takeEarlyGo`, the Inventory pass). They read the store, so the Action List's `clockLanding` dependency needs nothing from the view (Q33).
- [x] One mounted smoke test exists for each landing mode and each Listed Action kind.
- [x] ADR-0023 and the Playthrough Store glossary entry match the built code.

For you: Nothing a player sees changes.

## Landed

- **GameplayContext** keeps UI state and the save and load calls (`saveGame`, `autosaveGame`, `loadGame`, `saveCurrentGameState`, `loadGameState`, `restoreFailed`). Slice values and setters left it. Panels read the store through per-value hooks (`useViewed`, `usePlaythroughSelector`, `useStoreSlice`). Three owners stay as providers: the library persona, the stat deltas, and read-aloud with the log scroll anchor.
- **Re-renders:** a hook reader re-renders only on the slices it reads. `addSystemLogEntry` is a stable callback now, so a clock write no longer re-renders every `useGameplay` reader.
- ⚠️ **Not met at panel level (spec-session ruling A):** `GameViewer` reads about 50 slices through `usePlaythroughState()` and renders the three panels unmemoized. So every panel still re-renders on every write through its parent, as before the ticket. The spec session takes panel memoization to the user as a separate effort.
- **Runtime character ids** are a slice in `KEPT_ON_LOAD`. The follower writers live in `src/lib/followerBook.ts`; the Action List takes them from there.
- **Turn Landing helpers (Q33):** where the cast stands comes from the reads. The code move runs `movePlayer` (`src/lib/playerMove.ts`). The early Go is an unsaved slice in `KEPT_ON_LOAD` (a load never touched the old ref), which the landing takes and clears. The Inventory pass is `src/lib/turnPipeline/inventoryPassLanding.ts`; its log, callouts and switch runs stay on its port. The landing hands it the turn's sent gates, so an entity still pays under them (Q36).
- **Run control kept in the view:** `turnSeq`, `choicesHeldForScripts`, `choicesEnabled`, `statGates`, `resolvePH`, `hasLeft`.
- **Ref mirrors removed:** every plain slice mirror, the stranger aliases ref included (a review found it mirrored a store write). Non-mirror refs kept: `settledHistoryRef`, `correctionsRef`, `statEnabledRef`, `statsOffRef`, `contextValuesRef`, `memoryNarrationRef`, `memoryStatsRef`, `choicesEnabledRef`.
- **Duplicates left:** `settleWithItems`, `landGatedTraits`, and the view's `positionWorldAt` for the turn replay port and the load re-place.
- **Small differences, none visible:** the code move places the cast at the store's clock, and the placement step overwrites it as before. Its ambient sound still follows the view-location effect. Log lines still take the render's clock.
- **Mounted sweep (ruling 8):** no case deleted; each mixed case asserts more than the unmounted ones. Smoke tests exist per landing mode (live, re-roll, clock edit) and per Listed Action kind. Added: pick up, drop and delete in `GameViewer.actionList.test.tsx`.
- **Tests added:** `playerMove.test.ts`, `followerBook.test.ts`, the early Go and code-move landing cases, the sent-gates case, and three re-render cases in `usePlaythroughSlice.test.tsx`. Mutations of the runtime-id slice, the early Go take and clear, the cast placement and the sent gates each turn a test red.
- **Coverage** (lines / branches): `inventoryPassLanding.ts` 98% / 88%, `followerBook.ts` 100% / 96%, `usePlayView.ts` 91% / 66%, `playerMove.ts` and `usePlaythroughSlice.ts` full. `playthroughWrites.ts` gained a unit test for the past-page notes edit.
- No changelog fragment: nothing a player sees changes.

**Not verified**

- `usePlayView.ts` branches at 66%: the per-slice snapshot fallbacks for an older page are mostly unexercised.
- Review smells left as named: the Inventory pass takes ten positional arguments; `movePlayer` has a flag argument; `Book`/`Play` alias the same store access type.

**For you**

- Nothing a player sees changes.
