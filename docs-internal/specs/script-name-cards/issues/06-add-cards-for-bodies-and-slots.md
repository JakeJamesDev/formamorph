# 06: Add Cards for Bodies and Slots

Status: ready-for-agent
Blocked by: 05 — Show Cards on Names in Text
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. 05 gives text its card, and 02 shows the landing on a row that this ticket copies.
Spec: `docs-internal/specs/script-name-cards/spec.md` (The rows; Which card a name gets; Open; Q1, Q4, Q14, Q15; stories 20, 21, 30, 31 and 33)

## What to build

Pointing at `"Wolf"` in `persona.body = "Wolf"` shows the Slots of that Body. Pointing at `"Left Hand"` in `entry.equip("Left Hand")` shows the Bodies that have the Slot and the items that fit it.

- The rows come from the spec's table. A capacity of 1 shows no number.
- An assigned Body name reads the first Body with that name. Compared text fits every one.
- A Slot name in `equip` fits every Slot with that name, because the item decides which one counts.
- An equipment Slot and a template slot are two kinds in the code. The card reads "(Slot)" and "(slot)".
- Open goes to the Items tab, selects Equipment Settings, scrolls to the row and shows the Landing Pulse. A Body row expands. A Slot row has nothing to expand.
- A second Open on the same row lands again.
- Find All Uses lists both kinds in every script home.

The Design System page names both kinds.

## Acceptance criteria

- [ ] A Body shows its Slots with their capacity. The world's first Body has **Default**.
- [ ] A Slot shows the Bodies that have it, with the capacity in each, and the items that fit it. A list of more than 12 items ends with "and N more".
- [ ] With two Bodies named Wolf, `persona.body = "Wolf"` shows the first one with the **Same Name** row, and `body.name === "Wolf"` shows only the clash. A test compares the first case with the sandbox.
- [ ] With two Slots named "Left Hand", `equip` shows only the clash.
- [ ] A test mounts the World Editor and opens a Body and a Slot from their cards. The list is long enough to start collapsed. The Body row is expanded and has focus, and the Slot row has focus.
- [ ] Find All Uses on a Slot lists each script line that equips into it.
- [ ] In the shared table, no Find All Uses cell of the seven kinds is "not yet" or says that the kind has none.
- [ ] Every new label is in all four language catalogs.
- [ ] Frames of both cards: `.scratch/frames/body-card-dark.png`, `.scratch/frames/body-card-light.png` and `.scratch/frames/slot-card-dark.png`, desktop width.
