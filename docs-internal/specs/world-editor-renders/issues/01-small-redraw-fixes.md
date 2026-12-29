# 01: Small Redraw Fixes

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: the spec fixes the form of each change (D1, D2), and the Translation Notice test is the in-repo example for the held clock.

**What to build:** A click into a field, the end of a mount and the tour offer's anchor no longer redraw the whole World Editor (spec, D1). The two slow tour test files hold the clock instead of waiting out the real tip delay (D2). The author sees no change.

- [x] The opened world's id is set while the editor renders; no second full redraw follows a mount. — `WorldEditor.tsx` sets the id during render. Root runs at a mount fell from 8 to 5 in the new test's mock.
- [x] The tour offer's anchor state lives in a small part around the offer. — `components/authoringTour/TourOffer.tsx` owns `useTourAnchor`.
- [x] The focused field and the history place live in a small part of their own, with React state and a passive effect and no delay (D1). — `views/HistoryPlaceRecorder.tsx` owns the focused field and publishes the place from a passive effect.
- [x] A test shows that a click into another field does not run the editor root's function again. — `WorldEditor.focusRenders.test.tsx`, red on the base (9 runs against 6).
- [x] A test types in one field, clicks into another so the first one writes on blur, then undoes: the undo returns to the field that was left. It passes before the move and after it. — Same file. It passes on the base and the branch. It fails when the recorder's effect becomes a layout effect.
- [x] The two tour test files fake the timers and the date, show that no tip is there one millisecond early, then let it appear. The product's delay is unchanged. — `authoringTour` and `tourStart` tests. A delay one millisecond short failed 11 `tourStart` tests.
- [x] Every existing World Editor and panel test passes with its steps and assertions unchanged; the Landed section lists each test helper and mock that changed. — All ten files pass. One wait changed form, below.
- [x] The Landed section gives each of the ten test files' times on server-pc for the base and the branch (spec, Reports). — Below.

## Landed

**Test helpers and mocks that changed**

- `test/fakeClock.ts`: new `holdClock`. It shares one list of faked timers with `useMovingClock`.
- `test/worldEditorBench.tsx`: new `renderOnHeldClock` and `findFirstTip`.
- `authoringTour` test: `findOffer` now uses `findFirstTip`; new `findModeNote`; `afterEach` cleans up and restores real timers.
- `tourStart` test: first tips use `findFirstTip`; `findNote`'s comment changed; the same `afterEach`.
- No mock changed in an existing file.
- One step changed form: "does not offer the tour on a world loaded over the new one" reads `ctx().worldId` without `waitFor`, which hangs on a held clock. The assertion is the same.

**Ten files on server-pc** (base `2ca5edc31`, both runs at once, two workers each)

| File (`WorldEditor.*`) | Base ms | Branch ms |
|---|---|---|
| authoringTour | 30162 | 15317 |
| autoSave | 13365 | 13091 |
| fieldIdentity | 35631 | 28690 |
| findFocus | 8178 | 6743 |
| history | 10495 | 9030 |
| historyFieldPulse | 14041 | 12177 |
| openingsTab | 14901 | 12227 |
| scriptSurfaces | 12168 | 11092 |
| scriptsTab | 27218 | 23727 |
| tourStart | 12301 | 4449 |
| **Sum** | **178458** | **136544** |
| **Run duration** | **110 s** | **86 s** |

Review: two agents (standards, spec). Findings folded in.

**Not verified**

- The new tests press a field with `focus` and `pointerup`. `react-resizable-panels` cancels each `pointerdown` in jsdom.
- In the browser preview, real clicks and undo returned to the right tab and value. The landing ring did not run there, because the pane draws no frames.

**For you**

- No export-shape change.
- No changelog entry. The author sees no change.
- The server timing copies are in `/srv/trash/world-editor-renders-01-timing`.
