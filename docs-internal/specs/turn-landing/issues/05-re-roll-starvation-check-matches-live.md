# 05: Re-Roll Starvation Check Matches Live

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

## What to build

A stat re-roll applies the starvation penalty exactly when the turn applied it (Q11).

Today the live turn reads the threshold stats from before the before box. The stat re-roll reads them after the before box, the On Call writes and the Inventory pass, so a write or a payment that moves a stat across the threshold changes the penalty in the re-roll only.

- In both modes the Turn Landing reads the threshold from the pre-turn stats. The re-roll moves; the live turn does not change.
- Remove this named mode difference from the module.

## Acceptance criteria

- [x] An interface test lands a commit in both modes where a before-box write moves a stat across the starvation threshold; both modes pass the same threshold stats to the stat step. It fails on the code before this ticket. Verified: `turnLanding.test.ts`, 'the starvation threshold'. The old module passed null in live mode and the re-roll's base in the re-roll, so the test fails on it.
- [x] The same holds for an On Call write and for an Inventory pass payment. Verified: same test. The payment is its own row. An On Call write shares the before-box row, because both reach the landing as the replay's base.
- [x] The parity test from 02 no longer lists this difference. Verified: the Q11 test and the 'bar Q11' wording are gone, and the parity test compares the threshold argument.
- [x] Reinstating the old read fails the new test. Verified: five mutations, each restored: old read in `applyStatChanges` and in `tickRegen` (interface tests red), old stat re-roll read, raw names, and live pins in the view (mounted tests red).
- [x] Changelog fragment written, under Fixed. Verified: `docs-internal/changelog.d/turn-landing-05.md`.
- [x] World and save `.json` shape unchanged. Verified: read from the diff: `thresholdStats` is landing input and is never stored.

For you: none.

## Landed

Q28 also brought the choices re-roll's read into this ticket. `GameViewer.rerollStarvation.test.tsx` has a choice script whose list differs on the old read; reinstating it turns that test red. A script sees the loss through a trait gate, and not through a direct Health read.

**Not verified**

- The Stat Enabled gates in a re-roll (Q28, left open). Read from source, not run: `statEnabledRef.current` is set from the latest render (`GameViewer.tsx`, the `statEnabledRef` assignment) and read by `applyRegenTick` for both regen and `starvationLoss`, and by `prepareStatCode`. In a re-roll it holds the post-turn gates, so a turn that switched Hunger, Health or a regenerating stat off or on can still change the penalty and the regen.
- Location pins. Read from source, not run: `pinsFor` in `useResolvedWorld.ts` has no location override. When the turn moved the player, a Hunger or Health name chip that a location pin sets resolves under the destination. Every `pinsFor` caller shares this. The pre-turn snapshot's location cannot stand in for it, because the player can travel between turns.

**For you**

- None.
