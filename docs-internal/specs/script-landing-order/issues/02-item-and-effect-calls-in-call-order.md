# 02: Land Item and Effect Calls in Call Order

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: the save shape changes. Each saved Effect write gets an optional position, and a wrong position gives a re-roll a different state from its turn.
Spec: `docs-internal/specs/script-landing-order/spec.md` (Call order; Saved turns; Documents; Q4, Q7; Seams 1 and 2)

## What to build

An author's item and Effect calls take effect in the order the Script made them. "Drink the vial, then end Poisoned" leaves no Poisoned. "End Poisoned, then drink the vial" leaves Poisoned. This holds in a turn, in both re-rolls and between turns.

- Each Effect call records how many item calls its own Script made before it. Skipped calls count.
- The chain keeps one ordered list of item and Effect calls. Automatic unequips and a payment's items are entries in it. When runs merge, their lists join end to end.
- The settle walks the list in groups, and each group lands in full before the next. Trait gates, Requirements and Bodies settle once, after the last group.
- The settle between Scripts takes the same list, and so does a landing that applies the list again because Item Instances moved.
- The settle's log follows call order (Q7).
- Every first gain starts with the first group in this ticket. Ticket 03 gives it the group of its own call. Do not start that here.

Reproduce each fault first. Send a fault that does not reproduce to the spec session.

⚠️ **This changes the save's export shape.** The position is one optional field on a saved Effect write, and it is additive. Name it in the landing message.

## Acceptance criteria

Rows go in ticket 01's table and run in every mode.

- [x] Use against `remove`, in both orders, with the Effect held from the start and without it.
  - Rows "a vial, then remove" and "remove, then a vial", each with and without "with the Effect held".
- [x] Use against `removeEffects` with a tag, in both orders.
  - The same four rows for `removeEffects("toxin")`.
- [x] Use against `apply`, in both orders, under each When Applied Again setting.
  - Rows "a use, then apply, under …" and "apply, then a use, under …" for Refresh, Extend and Stack, plus "an equal-power apply, then a longer use, under Refresh".
- [x] Two Scripts in one Timing, where the second ends what the first started.
  - Rows "a vial in one Script and remove in the next" and "remove in one Script and a vial in the next".
- [x] A skipped item call before an Effect call moves nothing.
  - Row "a skipped use before an Effect call and a vial". The count itself: `statCodeExecutor.effects.test.ts`, "counts the item calls made before each Effect call…".
- [x] A payment that moves items, in a Script that also makes Effect calls. The payment's items land after the Script's own calls.
  - Rows "a payment in Pennies between a vial and Effect calls" and "a payment in Pennies before a vial and remove".
- [x] A ring that raises a maximum, a potion and an Effect call. The maximum does not clamp the potion.
  - Row "a potion, an Effect and then the belt that makes room for it".
- [x] A potion before and after an Instant Effect that lowers the same stat.
  - Rows "a potion before an Instant Effect" and "a potion after an Instant Effect".
- [x] A Script starts and ends an Effect that lowers a stat an equipped item requires. The item stays on, with and without a next Script. A gated trait through the same dip does not switch and is not in the banner.
  - Row "an Effect that starts and ends under the Chain", with and without a next Script. The describe "a trait that an Effect call puts under its requirement and the next one brings back" covers a chosen trait, a granted trait and the banner.
- [x] A timed use and a first gain of the same Effect with no Effect call leave today's state.
  - Row "a timed use and a first gain of one Effect".
- [x] A Script that an item, an Effect or a switch fires lands its calls after all the calls of the Script that fired it, and before the next Script's.
  - Rows "an item's When Used Script …" (2), "a switch Script and a next Script" and "the switch Script of a trait that an Effect grants".
- [x] Item Instances that move while a run waits do not change the order.
  - The describes "Item Instances that move while a run waits" and "an automatic unequip before the Item Instances move".
- [x] The log of a turn and of a run between turns follows call order.
  - Each row asserts one exact log for turn, replay and between turns.
- [x] Mounted re-roll test: an On Call Tool and a During AI Output Script each end an Effect and then drink. The turn is saved, loaded and re-rolled, and the Effect stays.
  - `GameViewer.rerollSavedWrites.test.tsx`, describe "item and Effect calls in one script".
- [x] The same saved turn without the field loads, and each Script's Effect calls land after its own item calls.
  - The same describe loads the save with and without `itemCallsBefore`.
- [x] An After the AI Script's re-roll follows the turn's order. Regenerate Choices leaves the state the turn left.
  - The same describe covers After the AI, and "leave the turn’s state in a choices re-roll".
- [x] The Test Bench's Skills instrument shows the call order for a When Used Script.
  - `skillBenchScripts.test.ts`, "lands and lists its item and Effect calls in order".
- [x] The Scripts reference states the call order beside "A call lands when the script ends", with the two exceptions the spec names.
  - `docs/Scripts-Reference.md`, two bullets under the Effects section.
- [x] A changelog fragment has the Fixed line.
  - `docs-internal/changelog.d/script-landing-order-02.md`.

## Landed

The chain keeps one ordered list of item and Effect calls (`src/lib/inventory/scriptCalls.ts`). The settle applies it in groups. A saved Effect write gains one optional field, `itemCallsBefore`.

Between two groups the gates of granted traits hold still. The review found that a brief dip in a stat switched a granted trait off and on. The settle after the last group reads the gates live.

The rows named above are in `scriptLanding.order.test.ts` unless a file is named.

**Not verified**

- No run in the app. The evidence is the tests at the Script Landing's interface and the mounted re-roll tests.
- Two test files keep open timing misses, 30 to 34 ms against 30 ms. A different set of tests is over on each run, and other work loaded the CPU.
- The mutation check stopped at its 600 s limit. It did not reach `settle.ts` lines 363-364, 374, 469-470 and 495 of the first commit, or the gate fix that came after it. I broke each part of that fix by hand, and a test failed each time.

**For you**

- ⚠️ The save's export shape changes: the optional field `itemCallsBefore` on a saved Effect write. An older save has none, so its Effect calls come after the Script's own item calls.
- The Scripts reference names two exceptions to call order. A first gain still comes first until ticket 03.

**Mutation check**

88 lines checked, 75 caught, 1 timed out, 12 findings.

- M1 tested-elsewhere: `src/lib/testBench/scriptCheck.test.ts`, "settles item and Effect calls in call order".
- M2 test: "runs When Unequipped once for a reply whose Script also moves an item" in `scriptLanding.gates.test.ts`.
- M3 test: "an automatic unequip before the Item Instances move" in `scriptLanding.order.test.ts`.
- M4 same-behavior: `chainedResult` replaces a step's Item Instances with those of the final state, and nothing reads the step's own.
- M5 known-debt: this time only dates Effect copies in a settle whose copies are thrown away. It can matter when a held copy ends between the two times. The line predates this ticket.
- M6 same-behavior: the check only skips a full settle that would take nothing off. Both paths give the same items.
- M7 test: "logs the line of an event past the cap that writes nothing" in `scriptLandingBetweenTurns.test.ts`.
- M8 same-behavior: `applyScriptOps` reads `gameTime` and never the effect time.
- M9 same-behavior: with no calls there are no Effect writes to take out.
- M10 test: "writes a held row's diagnostic once for a run with calls in several groups" in `settle.effects.test.ts`.
- M11 test: "points each grant at its own line" in `settle.traitRows.test.ts`.
- M12 test: "writes a held row's diagnostic once for a run with calls in several groups" in `settle.effects.test.ts`.
