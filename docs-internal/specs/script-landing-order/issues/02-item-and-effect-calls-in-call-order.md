# 02: Land Item and Effect Calls in Call Order

Status: ready-for-agent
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

- [ ] Use against `remove`, in both orders, with the Effect held from the start and without it.
- [ ] Use against `removeEffects` with a tag, in both orders.
- [ ] Use against `apply`, in both orders, under each When Applied Again setting.
- [ ] Two Scripts in one Timing, where the second ends what the first started.
- [ ] A skipped item call before an Effect call moves nothing.
- [ ] A payment that moves items, in a Script that also makes Effect calls. The payment's items land after the Script's own calls.
- [ ] A ring that raises a maximum, a potion and an Effect call. The maximum does not clamp the potion.
- [ ] A potion before and after an Instant Effect that lowers the same stat.
- [ ] A Script starts and ends an Effect that lowers a stat an equipped item requires. The item stays on, with and without a next Script. A gated trait through the same dip does not switch and is not in the banner.
- [ ] A timed use and a first gain of the same Effect with no Effect call leave today's state.
- [ ] A Script that an item, an Effect or a switch fires lands its calls after all the calls of the Script that fired it, and before the next Script's.
- [ ] Item Instances that move while a run waits do not change the order.
- [ ] The log of a turn and of a run between turns follows call order.
- [ ] Mounted re-roll test: an On Call Tool and a During AI Output Script each end an Effect and then drink. The turn is saved, loaded and re-rolled, and the Effect stays.
- [ ] The same saved turn without the field loads, and each Script's Effect calls land after its own item calls.
- [ ] An After the AI Script's re-roll follows the turn's order. Regenerate Choices leaves the state the turn left.
- [ ] The Test Bench's Skills instrument shows the call order for a When Used Script.
- [ ] The Scripts reference states the call order beside "A call lands when the script ends", with the two exceptions the spec names.
- [ ] A changelog fragment has the Fixed line.
