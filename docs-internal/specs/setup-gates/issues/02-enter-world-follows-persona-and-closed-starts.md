# 02: Enter World Follows the Persona and Closed Starts

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. Q9 and Q10 fix the behavior, both faults were reproduced, and the screen has mounted tests to copy.

**What to build:** picking a persona preselects that persona's own start when it is open to them. A picked start that a later change closes shows as Random, and comes back when it opens again. Enter World's placeholder text reads the same setup as its gates (Q9, Q10).

- [ ] A persona pick reads the open starts under the new persona and that persona's default picks (Q9). Ticket 01 did this in the first draft for Start and Quick Start. This ticket adds the click and a Preset's persona row, with the same code.
- [ ] A start that is open only to the new persona is preselected. A start that is closed only to the new persona is not.
- [ ] When a trait, Option, persona or cast change closes the picked start, the list shows Random as selected and the game starts at random (Q10). The game never gets a start that the list hides.
- [ ] When the start opens again, the pick returns. A new pick by the player replaces it.
- [ ] A Preset reads the start as the screen shows it: a closed pick counts as Random when it matches a location row.
- [ ] The placeholder pins ask Setup Gates. A pin that depends on a gate with a starting item has a mounted case.
- [ ] The table's two persona-start rows run through the first draft, Quick Start and a Preset. The screen has a mounted case for a picked start that closes and then opens again.
- [ ] Docs: the Starting a Game page says what happens to a picked start that closes. One changelog fragment.

For you: pick a start, switch on a trait or Option that closes it, and check that Random reads clearly as the new choice.
