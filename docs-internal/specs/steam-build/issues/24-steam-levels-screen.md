# 24: Build the Steam Levels Screen

Status: ready-for-agent
Blocked by: 21 — Play With Formamorph AI Through Steam; 23 — Change Levels and End Lost Subscriptions
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: medium
Model rationale: Judgment: a new screen whose look and copy the owner approves.
Spec: `docs-internal/specs/steam-build/spec.md` ("Formamorph AI on Steam"; stories 19 to 25)

## What to build

A Steam player compares the two levels, pays through Steam and always sees where they stand.

- The screen takes the place of the Patreon offers. Those never appear.
- It compares the free turns and the two levels. Names, prices and allowances come from the server.
- Payment opens in the overlay. With the overlay off, it opens Steam's payment page in the browser. If the player never returns, the app offers to try again.
- Each state has a clear text: waiting for approval, declined, active, renewal failed, canceled with time left, refunded, and disputed.
- The player can upgrade, downgrade and cancel. The screen says when each change starts.
- A borrowed or free-weekend copy can't subscribe, and the screen says why.
- A player who hasn't confirmed the 18+ step does that first.
- The button that starts a payment is not replaced by another action in the same spot.

Use the design system. Show the owner a new visual pattern before you adopt it.

## Acceptance criteria

- [ ] Each state shows its own text. Frames are in `.scratch/frames/levels-<state>.png`, both themes, 1280 and 400 wide.
- [ ] Subscribe, upgrade, downgrade and cancel work against the fakes, and the screen follows the server's answer.
- [ ] The overlay-off route opens the payment page, and an abandoned payment offers a retry.
- [ ] A borrowed copy sees the reason and no buy button.
- [ ] No price or allowance is in the repo.

For you: look at the screen and approve its words.
