# 03: Startup Test Tells Tutorial Notes Apart

Status: ready-for-human
Source: close review 2026-12-10: the App-shell startup test marks the main menu's tutorial notes seen, so it no longer runs with them on
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Sonnet medium: test-only changes with one right answer each; the tests themselves show the result.

## What to build

The App-shell test "opens on the main menu with the stored library, and no startup dialog in front" runs with the main menu's tutorial notes left on, as a player would see them. It still fails when a real startup dialog (What's New, the age gate, or any other modal) opens in front of the main menu. A tutorial note opening on its timer is allowed and does not fail it. Ticket 02 marked the notes seen to stop a timing failure under the full run; this ticket removes that and makes the check tell the two apart.

Two test cleanups from the same review ride along:

- The TreeFit component test builds its own viewport and row-layout mock. The shared tree-fit layout helper added in this effort provides the same thing; use it.
- That shared helper hard-codes the 4 px row gap. Import the virtual list's exported row gap instead.

## Acceptance criteria

- [x] The startup test no longer marks any tutorial note seen. `markTutorialSeen` is gone from `src/App.shell.test.tsx`.
- [x] It passes when the Ask Morphie note opens before the check; a test case, or a fake-timer advance past the note delay, shows it. The test waits for the "Ask Morphie!" dialog (real timers), then checks; green in the App-shell run.
- [x] It fails when a startup dialog opens in front; prove it by forcing What's New to show and seeing the test fail. A temporary, uncommitted `vi.stubEnv('DEV', false)` made What's New due: the registry read `dialog: 'whatsNew'` and the test failed.
- [x] The TreeFit component test uses the shared layout helper and has no copy of it. `TreeFit.test.tsx` imports `mockTreeLayout`, `treeLayout` and `shownTreeRows`; heights shift by the helper's 40 px fixed part (100 → 140, 200 → 240), same fold outcomes.
- [x] The shared helper reads the row gap from the virtual list, not a literal. `src/test/treeFitLayout.ts` imports `ROW_GAP` from `VirtualRowList`.

## Landed

**Not verified**

- None.

**For you**

- Nothing to judge in the app: the change is test-only.
