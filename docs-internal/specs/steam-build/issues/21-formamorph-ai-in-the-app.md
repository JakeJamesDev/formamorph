# 21: Play With Formamorph AI Through Steam

Status: ready-for-agent
Blocked by: 06 — Write the Steam Terms and Privacy Policy; 13 — Set the Steam Starting Content; 15 — Connect the App to Steam; 19 — Give Steam Players Free Turns
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: medium
Model rationale: Judgment on copy: the 18+ step and the refusal texts are what a new player reads first.
Spec: `docs-internal/specs/steam-build/spec.md` ("Formamorph AI on Steam"; Q10, Q12 and Q33; stories 17, 18, 26, 27 and 53)

## What to build

A new Steam player confirms once and plays with free turns in the first minute.

- The app gets a Steam ticket, signs in and renews the short session by itself. There is no account screen.
- Setup offers Formamorph AI first, and the built-in engine where the PC can run it. The player can add their own service later.
- Ticket 01 made the built-in engine the fallback when nothing is chosen, and left the old "sign in" status texts of Formamorph AI as they were. Replace those texts here, and make Formamorph AI the fallback for a player who confirmed the 18+ step.
- The 18+ check and the terms of use are one step, before the first Formamorph AI request. The check gives the AI provider's terms as the reason and never mentions adult content. Both pages from ticket 06 open from it.
- A player who declines goes to the built-in engine or their own AI service, and can confirm later. Neither needs the check.
- Changed terms follow the "ask again" rule of our existing policies.
- The app shows the free turns left and when they return.
- Each refusal has a clear text and a next step: no turns left, the free ceiling, a free weekend, Steam closed, no ownership.
- With Steam closed or offline, the built-in engine and the player's own AI work as normal.

Tickets 19 and 24 share the turn and level data shape. Use the server's answer as it is.

## Acceptance criteria

- [ ] A new player with the fake goes from setup to a first turn with one confirmation.
- [ ] No Formamorph AI request leaves the app before the confirmation.
- [ ] Declining leads to the two other choices, and the player can confirm later.
- [ ] The turns left and the reset time match the server's answer after each turn.
- [ ] Each refusal shows its own text. None names Patreon, a Formamorph account or adult content.
- [ ] With Steam closed, a turn on the built-in engine works.
- [ ] Frames are in `.scratch/frames/steam-setup.png`, `steam-18-check.png` and `steam-free-turns.png`, both themes, 1280 and 400 wide.

For you: approve the words of the 18+ step.
