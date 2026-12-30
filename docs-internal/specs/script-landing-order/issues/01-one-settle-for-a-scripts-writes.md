# 01: Land a Script's Writes in One Settle

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The four state faults were reproduced on 2026-12-30 (the spec's table), and the spec settles every rule. The save shape does not change.
Spec: `docs-internal/specs/script-landing-order/spec.md` (The landing step; Q1, Q2, Q3, Q9; Seam 1)

## What to build

A Script leaves the same state in After the AI, in a re-roll and between turns.

Today a Script that sets Health to 15, drinks a +20 tonic and applies an Effect leaves 15 in a turn and 35 between turns. The turn settles up to three times, and each settle can undo what the one before it moved.

- Build the one landing step as the spec's "The landing step" describes it. The live turn, the replay and the runs between turns call it. The separate item, Effect and Body settles leave the landing.
- The quiet replay takes its settle input from the same place as the step.
- The log shows the stats and the traits the Script switched, then the settle's lines, then the Body line. The order inside the settle's lines is ticket 02's.
- The Traits banner says "because of a script" for every Script write. The settle's caller names the cause. The panels and the Inventory Pass keep "item change".
- An item whose use sets a Body wins over the Script's own Body write (Q9). One settle gives this result with no extra rule.

**Known gap until ticket 02.** With one settle and no call order, "end Poisoned, then drink the vial" between turns leaves the wrong state. That order works between turns today, because the Effect call settles first. Do not add a rule for it here. Ticket 02 blocks the release. If a test that exists today fails for this reason, ask the spec session before you change it.

This ticket owns the landing step and the write × mode table test. Tickets 02 and 03 extend both.

The throwaway test that compared the modes is in the main checkout, in `.scratch/landorder/`. Its Scripts are the start of the table.

## Acceptance criteria

- [ ] One table at the Script Landing's interface crosses the mixes of writes (stat, trait, item use, equip, Effect, Body) with a turn, a replay and between turns. Each row asserts one expected state for every mode, through the real sandbox.
- [ ] The four Scripts of the spec's Problem Statement are rows. The ticket shows that those rows and the log-order rows fail on the base code.
- [ ] Each row asserts how often each When a Trait Switches Script ran, and no switch shows twice in the log.
- [ ] A turn and between turns give one expected log per row, compared without the name of the Script that made a switch. Replay rows assert state only.
- [ ] A Script with two uses and no Effect call or Body write leaves the state it leaves on the base code.
- [ ] A Script turns on a trait whose required item arrives in the same Script. The trait stays on, in every mode.
- [ ] An item whose use sets a Body wins over the Script's own Body write, in every mode.
- [ ] Between turns, a trait-only run with a Body row still settles in full, and an item that no longer fits the Body comes off.
- [ ] While a turn runs, a run with no item, Effect or Body write leaves a misfit item on, as today. A settle whose only change is a Requirements unequip leaves the misfit to the commit.
- [ ] The banner names a script for a Script's equip, and an item change for the player's own equip.
- [ ] A changelog fragment has the Fixed lines.
- [ ] World and save `.json` shape unchanged.
