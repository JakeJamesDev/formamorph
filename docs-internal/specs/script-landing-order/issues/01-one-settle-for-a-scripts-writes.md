# 01: Land a Script's Writes in One Settle

Status: ready-for-human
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

- [x] One table at the Script Landing's interface crosses the mixes of writes (stat, trait, item use, equip, Effect, Body) with a turn, a stat re-roll's replay, between turns and the quiet replay. Each row asserts one expected state for every mode, through the real sandbox. A quiet replay row leaves out only what a settle-fired switch Script writes, and names G3.
  - `scriptLanding.order.test.ts`, `ROWS`: 8 rows in turn, replay, between turns and the quiet replay, through the real sandbox. Quiet rows name G3.
- [x] The four Scripts of the spec's Problem Statement are rows. The ticket shows that those rows and the log-order rows fail on the base code.
  - The four Scripts are rows. On the base code (e5604ff34, 2026-12-30) 33 of 61 tests failed: the potion and Effect, Body, ring, item-requirement and item-Body rows in turn and replay, plus the banner tests. Ring and item-requirement rows also failed between turns. The two-potion row passed.
- [x] Each row asserts how often each When a Trait Switches Script ran, in every mode but the quiet replay. The landing logs no switch twice. The one exception is the chain's own lines when a Script turns on a trait and gives the item it requires (gap 1 in the spec).
  - Each row asserts Strength, which counts the switch Script runs, and the exact log.
- [x] A turn, a stat re-roll's replay and between turns give one expected log per row, compared without the name of the Script that made a switch. Quiet replay rows assert state only.
  - One `log` per row for turn, replay and between turns. Quiet rows assert state only.
- [x] A Script with two uses and no Effect call or Body write leaves the state it leaves on the base code.
  - Row "two potions and no Effect or Body" passes on the base code and here.
- [x] A Script turns on a trait whose required item arrives in the same Script. The trait stays on, in every mode.
  - Row "an item that brings the trait's requirement".
- [x] An item whose use sets a Body wins over the Script's own Body write, in every mode.
  - Row "an item whose use sets a Body, under the Script's own Body write".
- [x] Between turns, a trait-only run with a Body row still settles in full, and an item that no longer fits the Body comes off.
  - "runs in full between turns for a trait-only run with a Body row".
- [x] While a turn runs, a run with no item, Effect or Body write leaves a misfit item on, as today. A settle whose only change is a Requirements unequip leaves the misfit to the commit.
  - "waits for the commit while a turn runs" and "stays on for a run between turns that only switches a trait".
- [x] The banner names a script for a Script's equip, and an item change for the player's own equip. It names each trait that a Script's item or stat write turned off through a requirement and that is still off, in a turn, a stat re-roll's replay and between turns. A trait that comes back in the same run is not named.
  - The "the Traits banner" tests.
- [x] A changelog fragment has the Fixed lines.
  - `docs-internal/changelog.d/script-landing-order-01.md`.
- [x] World and save `.json` shape unchanged.
  - No type, export or save field changed.

## Landed

One settle now lands a Script's writes (`settleRunWrites`). The Traits banner reads the traits a requirement holds off after the run against those before it (`requirementOffNames`).

**Not verified**

- No run in the app. The evidence is the tests at the Script Landing's interface.
- Test timing is not stamped. The machine was busy. The first table row took 77 ms (limit 60 ms) at the lowest load, because it warms up the sandbox. Misses stay open in `time_test.py`.

**For you**

- A later When a Trait Switches run can clear the banner at once. This happens today too, so the player may not see the banner.
- A Hidden trait cannot reach the banner's lists, so no test covers its filter.

**Mutation check**

51 lines checked, 42 caught, 8 findings. Seven lines below predate this ticket or only moved.

- M1 known-debt: no test moves Item Instances during a run between turns (lines 426-427). The reapply moved here unchanged.
- M2 known-debt: the chain's pre-settle `previous` list predates this ticket.
- M3 known-debt: the owners in force fallback predates this ticket.
- M5 known-debt: no test reads an item run's held world writes between turns.
- M7 known-debt: no test reads an item run's lines when no item moved.
- M8 known-debt: no test runs a turn commit after the landing, so a second Effect write goes unseen.
- M9 same-behavior: the chain's own settle already takes off a misfit item before the landing. A test for this case passed with the fault in place.
- M11 known-debt: no test reads what the reply's Scripts hear from a run between turns.
