# 02: AI Names a Slot at Creation

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Opus at high: it changes Inventory pass prompt text, and it ships with probe numbers.

## What to build

When the AI creates a new item by a gain or a buy, it names the slot the item fits, and the item can be worn (spec Q1, Q2, Q3, C1, C2, Q12, Q13, Q14, and Modules "Inventory pass gain and buy" and "Pass prompt").

- A gain or buy that makes a new runtime item and names a world slot gives the item an Either of rule with that slot. Matching uses the equip path's slot-name rules. The item is not equipped.
- An unknown slot name makes a slot-less item. A slot on an item that already exists (authored or runtime) is ignored.
- One reply can gain or buy an item and then equip it. The equip sees the new rule.
- The pass prompt widens the `slot` contract for gain and buy, and the equip line covers an item gained earlier in the same reply. The world's slot names go in the pass prompt only, never in the shared inventory chip. The list is left out when the world has no Bodies. Read the prompt-writing guide first. Use positive contracts and no example values.
- Probe (`probe` skill), cloud model, with an in-batch control. Measure before the prompt lands. Each category gets at least 20 events: wearable, non-wearable, ambiguous slot, no-Bodies world, receive-and-wear in one reply, and buys of new wearables.
- If the probe misses the bar, run the agreed fallback arm: a separate field on gain and buy (C5). Switch to it without a new grill.

## Acceptance criteria

- [x] Pass tests: a gain naming a world slot makes a slotted, unequipped runtime item; a buy does the same; gain then equip in one reply equips it; an unknown slot gives a slot-less item; a slot on an existing item is ignored. (`pass.test.ts`, `pass.buy.test.ts`; 16 mutations each turned a test red.)
- [x] The narration prompt's inventory chip text does not change. The pass prompt has no slot list in a world with no Bodies. (The slot text is added outside the chip. `turnPasses.test.ts` and `bodies.test.ts` check the no-Bodies request.)
- [ ] Probe numbers meet Q12: spurious slots 5% or less, sensible slots 80% or more, receive-and-wear 80% or more, and no regression on the existing pass metrics. Record them in the ticket's Landed section. (Not met on every count. The user accepted the misses listed in Landed on 2026-12-12.)
- [x] Changelog fragment. (`docs-internal/changelog.d/runtime-item-slots-02.md`)

For you: play a world with Bodies, get handed gloves or a hat, and check that the item can be worn and lands in a sensible slot.

## Landed

The model names the slot in its own field, `fits_slot` (fallback C5), with a second field, `use`, that the engine does not read. The slot text is added to the schema request only, in a world with Bodies. The editable prompt is unchanged.

**User's decision, 2026-12-12 ("Add slot rule, land"):** when an equip names a world slot the item can't go in, and the item has exactly one slot, the item takes its own slot. A name no slot has is still skipped. An item with two or more slots is still refused for a slot outside its rule. The rule covers every equip the Inventory pass makes, authored items included. The other misses below ship as they are.

**Probe numbers** (final text; a reply that does not parse counts as a miss)

| Q12 bar | Cloud | MeroMero 31B v2 |
|---|---|---|
| Fair slot, wearable (80%) | 116/126, 92% | 75/75, 100% |
| Fair slot, bought wearable (80%) | 111/123, 90% | 75/75, 100% |
| Fair slot, ambiguous (80%) | 123/140, 88% | 79/79, 100% |
| Slot on a non-wearable (5% or less) | 6/214, 3% | **20/129, 16%: miss** |
| Received and worn in one reply (80%) | 113/140, 81% | 84/84, 100% |
| Slot where the world lacks one (no bar) | 30/40, 75% | 12/21, 57% |
| Equipped though only carried (no bar) | 6/389, 2% | 13/229, 6% |

- Fair-slot rates count the items made. Over every reply, cloud is 116/140 (83%) wearable, 111/125 (89%) bought and 123/140 (88%) ambiguous.
- Counting only items worn in a fair slot, cloud receive-and-wear is 108/140 (77%).
- World with no Bodies: none of the new items has a slot: 0 of 20 on cloud, 0 of 12 on MeroMero.
- Joined slot names: 0 of 850 on cloud, 0 of 510 on MeroMero.
- Cases the wording was not tuned on, cloud: wearable 36/36, bought 30/35, ambiguous 40/40, non-wearable 1/60.

| Existing metric | Cloud, old → new | MeroMero, old → new |
|---|---|---|
| Inventory pass probe | 93/108 → 96/108 | 42/54 → 42/54 |
| Slots probe | 96/165 → 120/165 | **56/88 → 48/88, −9.1 points: miss** |
| Buy probe, original 11 cases | 109/110 → 100/110, all `buy-value` | 44/44 → 44/44 |
| Buy probe, 11 no-price trades | 59/110 → 60/110 | 44/44 → 44/44 |
| Held-item equips, 10 cases | 70/100 → 86/100 | 40/40 → 40/40 |

- `buy-value` (9/10 → 0/10 on cloud): the model makes up a price the story does not state. The user accepted this miss. The made-up prices get their own fix.
- Seven of the no-price trades were added after the `buy-value` miss was seen.
- The MeroMero slots miss is one case, `slotless-given`: the reply equips a helm on a character with no Body. The game refuses it.
- The numbers above include the one-slot rule. The recorded replies were scored again through the new code, with no new model calls. Only the held-item cases changed: 77/100 → 86/100. The buy probe was not rescored, because the rule cannot change it: all 27 equips in it are of the Tin Lantern, which has no slot.
- The held-item cases were written before the last wording was picked. Two were worse on cloud. With a 5-batch rerun, `held-collar` went from 60/60 to 0/60, because 56 replies name Head for an item whose slot is Collar. The one-slot rule brings it to 56/60. The other 4 equip the helm instead. `held-sword` goes from 59/60 to 43/60, and the rule does not change it. **Accepted miss.**
- The broken-reply rule was added after a result was seen. The official run before the last wording line scored 102/165 → 78/165 the old way and 90/165 → 78/165 the new way. All 12 broken replies were the old request's, on `transformed`. The final run had 6 old, 0 new.
- Runs, cloud: `item-slot/2026-12-12T01-45-39-071Z`, `inventory-slots/2026-12-12T01-45-38-835Z`, `inventory-slots/2026-12-12T01-50-18-591Z` (held items), `inventory-pass/2026-12-12T01-52-24-435Z`, `buy/2026-12-12T01-45-38-841Z`.
- Runs, MeroMero: `item-slot/2026-12-12T01-45-39-156Z`, `inventory-slots/2026-12-12T02-29-26-944Z`, `inventory-slots/2026-12-12T02-51-13-883Z` (held items), `inventory-pass/2026-12-12T02-47-48-661Z`, `buy/2026-12-12T02-36-21-352Z`.

**Not verified**
- No play test in the app. The one-slot rule was checked on recorded replies, not on a new model run. The bundled llama-server was not run with this schema.
- An AI endpoint that refuses JSON schemas gets the old text request, so a new item there has no slot. Twelve text layouts scored 0–38% fair slots and 0% receive-and-wear on cloud.
- Ruling 2 (a transfer from "here" that creates an item): the engine applies a slot, but the schema has no slot field on a transfer, so the model cannot send one.

**For you**
- Play a world with Bodies, get handed gloves or a hat, and check that the item can be worn and lands in a sensible slot.
- The reply cap is 800 tokens with slots, up from 320. A turn that handed over six items hit 320 and lost every change.
- Saves gain the optional `fitsSlot` on stored inventory operations.
- Follow-ups: made-up prices, and a two-item buy at no stated price, which both requests undercharge; a gain whose giver is also its receiver is skipped; a buy from yourself is refused; a transfer of an unlisted item from someone who does not hold it is dropped.
