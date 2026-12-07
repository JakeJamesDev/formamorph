# 05: Can't-Fit Names Tokens and Opens the World Editor

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: high because it has a `For you:` line (the toast copy) and adds a navigation from play into the World Editor; Opus is the default.

## What to build

The can't-fit toast tells the player, at a glance, that this world can't run here on Formamorph AI and by how much, and leads an author to the place in the Test Bench that shows the same number. Spec rulings Q14–Q16.

- **Numbers in the message.** The can't-fit outcome carries the request's estimate and the window. On turn one the toast says the opening turn for this world needs ~N tokens and the Formamorph AI window holds M. On a later turn it names the player's current location instead. The ~N is the same estimate the pre-send check used.
- **Short.** One status sentence and one sentence with the window, nothing else. The ticket 02 lines about the allowance and own AI go. Wording follows the Writing Guide from a facts list; the spec's example lines are the facts, not final copy.
- **Open in World Editor.** A toast button opens this world in the World Editor with the Test Bench on the matching instrument: Opening for turn one, AI Context with the lens on that location later. Where the game has to be left first, it follows the existing leave-game path. Help and the World Editor's own passes show the numbers without this button.
- **Tier button.** "See Tiers on Patreon" stays when a larger tier exists.
- **Dev routes** for both forms (opening turn, a location), with and without the tier button.

## Acceptance criteria

- [ ] A can't-fit on turn one shows the opening-turn sentence with the estimate and the window.
- [ ] A can't-fit on a later turn names the current location with the estimate and the window.
- [ ] The estimate in the toast equals the one the pre-send check compared.
- [ ] Open in World Editor lands on this world's Test Bench: Opening on turn one, AI Context at that location later.
- [ ] The tier button shows only when a larger tier exists; there is still no Report button.
- [ ] Help and World Editor passes show the numbers without the World Editor button.
- [ ] Each guard bites: show the window minus margin, and the numbers test goes red; open AI Context on turn one, and the navigation test goes red.
- [ ] Frames `.scratch/frames/cant-fit-opening.png` and `.scratch/frames/cant-fit-location.png`, light and dark, at 1280 wide and 390 wide.

For you: read both toasts on the dev routes and check they say at a glance that the world won't run here, and that Open in World Editor lands where the number is.
