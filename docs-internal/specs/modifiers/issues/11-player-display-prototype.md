# 11: Player Display Prototype

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Spec: `docs-internal/specs/modifiers/spec.md` (Player display)

Model rationale: design-heavy, iterative work with the user across four new visual patterns; it needs no back end.

## What to build

The in-game display changes, built as presentational components that read fixture data only: the stat breakdown (hover and tap), the trait expansion's source list, the body view's source line, the Effects tab and the on-apply callout, for the player and an entity. A dev-route showcase shows each one in its states. The user reviews them and approves the designs before tickets 08 and 09 wire them to real data. No settle or view-model code is written here.

## Acceptance criteria

- [x] Each component takes plain props shaped like the spec's breakdown view-model (source name, amount, time left, copies, hidden marking) and reads no game state. Props in `src/components/game/modifiers/types.ts`; no context reads.
- [x] The showcase covers: a stat with several sources, an "Unknown source" line, a hidden item's log name, a trait with a granting item and an Effect, a Body set by an Effect, an Effects tab with a stacked and a Permanent Effect and an empty state, a callout for an item use and for a script change. Seven states on `#dev?modal=modifierDisplay`, checked in DOM reads and frames.
- [x] Opening a stat breakdown moves no other row (positions measured across every state). A trait's sources show inside its inline expansion, so rows below it move as they do today. `e2e/modifier-display.spec.ts` measures every row in the three Stats states, desktop and mobile; it fails when an open row gains a margin.
- [x] Mobile tap works at 375 wide. e2e mobile project (375 × 812, touch) taps open and closed.
- [x] Each screen state has a dev-route entry. `DEV_MODAL_TABS.modifierDisplay`, kept in step by `devRouter.test.ts`.
- [x] Frames for each component in light and dark at 1280 wide and at 375 wide, in `.scratch/frames/`. 42 frames: `<state>-<theme>-desktop.png` and `<state>-<theme>-mobile-player|entity.png`.
- [x] The user approved each pattern; the approvals and any design rulings are folded into the spec through the spec session. Approved 2026-11-30; the spec's Player display section holds the rulings.
- [x] The design system showcase lists the approved patterns. `tab=modifier-display`, and "Pattern: Modifier Display" in `docs/Design-System.md`.
- [x] Changelog fragment written (developer bucket). Plus a 👤 fragment for the trait change lines, which players see now.

## Landed

**Not verified**

- The entity modal (story 37) is not in the showcase: the components take no holder, so ticket 08 places them in the modal.

**For you**

- For you: approve the stat breakdown, trait sources, body source line, Effects tab and callout in the showcase. (Approved 2026-11-30.)
- The new trait change lines in a real game: expand a trait in the Traits tab. Frames: `.scratch/modifiers-11/frames/traitSources-light-desktop.png`.

**Notes for tickets 08 and 09**

- `StatRow` always wraps in the callout, so a callout never remounts the row; the breakdown trigger still changes element when `breakdown` goes from absent to present, so pass it for every shown stat.
- The pointer pass-through rule lives in `src/index.css` (`data-pass-through`).
- The breakdown's quick hand-off between rows uses module-level state in `StatBreakdown.tsx`, shared by every breakdown on screen.
- Old-style change lines remain on the pre-game trait and Option lists (`StatChangeItem`), and `EntityEquipped` keeps its uppercase "EQUIPPED" heading.
