# 02: AI Names a Slot at Creation

Status: ready-for-agent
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

- [ ] Pass tests: a gain naming a world slot makes a slotted, unequipped runtime item; a buy does the same; gain then equip in one reply equips it; an unknown slot gives a slot-less item; a slot on an existing item is ignored.
- [ ] The narration prompt's inventory chip text does not change. The pass prompt has no slot list in a world with no Bodies.
- [ ] Probe numbers meet Q12: spurious slots 5% or less, sensible slots 80% or more, receive-and-wear 80% or more, and no regression on the existing pass metrics. Record them in the ticket's Landed section.
- [ ] Changelog fragment.

For you: play a world with Bodies, get handed gloves or a hat, and check that the item can be worn and lands in a sensible slot.
