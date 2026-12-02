# 03: Stop Restores The Re-Rolled Turn

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

## What to build

A player who presses Stop during a stat re-roll gets the turn back exactly as it was before the re-roll (Q9).

Read from source, not reproduced: when no before-box script wrote, the stopped re-roll restores nothing, so entity stats, traits and items stay at pre-turn while player stats stay post-turn. The Stop can also place a page snapshot of that mid-re-roll state, and the turn's bar deltas stay cleared.

- Start with a mounted test that reproduces each part. If a part does not reproduce, record what the runtime state showed and close that part as a finding.
- A stopped or failed re-roll restores the whole turn: player stats, entity stats, traits, pins, lore, media, items, tells and the bar deltas.
- The page snapshot after a stopped re-roll holds the turn as it was.
- **Stored-turn patch point (Q26).** The re-roll patches the stat changes onto the stored turn before the wait for stat code, and a Stop after that patch restores nothing today. This ticket decides where the patch goes so that a Stop at any point restores the whole turn; writing the stored turn once, after the wait, as the live mode does, is the default. Remove this named mode difference from the module.
- **A stopped re-roll that keeps landing (Q27).** Read from source by ticket 02's review, not run: a Stop after the stat patch unlocks the input while the re-roll still lands. The player can send a new turn, and the old re-roll then finishes over it. After this ticket, a stopped re-roll lands nothing more once the Stop is taken, so it cannot write over a newer turn. Ticket 02's Landed section holds the case.
- The restore stays in the game view (Q19). It restores from one captured state, so a field added later cannot be missed; ticket 09 extends that state with memory.

## Acceptance criteria

- [x] A mounted test stops a stat re-roll in a world with no before-box script and finds every part of the turn as it was before the re-roll. It fails on the code before this ticket, or the Landed section says it did not reproduce and shows the state read. (`GameViewer.rerollStop.test.tsx`, "with no before-box script"; every part failed on the code before this ticket.)
- [x] The same test in a world whose before-box script writes still passes. (`GameViewer.rerollStop.test.tsx`, "with a before-box script that writes".)
- [x] A mounted test stops the re-roll while stat code runs, after the stat request answered: the stored turn's stat changes and every part of the turn are as before the re-roll. (`GameViewer.rerollStop.test.tsx`, "while stat code runs, after the stat request answered".)
- [x] A mounted test stops the re-roll while stat code runs, then sends a new turn: the old re-roll writes nothing over the new turn, and a Stop of the new turn restores it. (`GameViewer.rerollStop.test.tsx`, "writes nothing over a turn sent after it, and that turn stops whole".)
- [x] The stat bars show the turn's deltas again after the Stop. (`GameViewer.rerollStop.test.tsx`, "brings the bar bands and chips back".)
- [x] Paging back and forward after the Stop shows the turn as it was. (`GameViewer.rerollStop.test.tsx`, "pages back and forward".)
- [x] A re-roll that completes is unchanged: the parity test from 02 still passes untouched. (`turnLanding.test.ts`: the parity test changed only where it names the stored-turn difference, per Q30; the mounted re-roll tests are untouched.)
- [x] Changelog fragment written, under Fixed. (`docs-internal/changelog.d/turn-landing-03.md`.)
- [x] World and save `.json` shape unchanged. (`src/types` has no diff.)

For you: start a stat re-roll and press Stop while the stat request runs; check the bars, traits and items match the turn before the re-roll.

## Landed

**Findings**

- The whole fault reproduced, in the mounted tests: no restore without a before-box write, a restore that missed player stats, entity stats, items, tells and bars, a page snapshot of mid-re-roll state, and a re-roll that landed over a newer turn.
- Each restored field and each stop guard was removed in turn, and a test failed. The bar baseline of hand-edited entity stats and the Effect clock of the next turn are among them. Not removed in turn: the trait-cascade banner, the before box's bar share and the turn reading.
- A timed chip takes a fresh 10 seconds at the restore (Q30).
- A save loaded while a re-roll runs abandons it: nothing lands and nothing goes back. The review found that the restore could otherwise hit the loaded save.
- Choices re-roll Stop, read from source, not run (Q30): `abortGeneration` in `GameViewer.tsx` still takes its `userTurnAddedRef` branch for a choices re-roll, so it snapshots the page with the choices cleared, or flags the turn's AI context entry as aborted on a loaded save. The `finally` of `handleRegenerateChoices` then sets the old choices, also over a newer turn. Its quiet replay takes no signal, so it can patch `turnReadRef` of a newer turn.
- Each Turn scripts, reproduced in jsdom only: in a turn where an Each Turn script ticks, the turn's stat and trait changes can be lost. The second turn's Vigor stayed at 46 where the AI's -9, regen and scripts make 42. `runEffectTicks` reads `liveTraitStateRef` before React renders the turn's queued writes, and its landing commits that older state. Both modes have it. Not fixed here; not checked in a browser.
- A script run that a panel action started before a re-roll and that lands during it is dropped by a Stop. `partialRegenTarget` does not check `listBusy`. Read from source, not run.

**Not verified**

- Nothing in the live game was played: the feel of the bars is the For-you step.
- Media and Body writes have no case of their own: the test world has no media list or Bodies. They go back through the same two calls as pins and items.

**For you**

- Start a stat re-roll and press Stop while the stat request runs; check the bars, traits and items match the turn before the re-roll.
