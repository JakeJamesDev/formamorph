# 08: Prove Steam Payments in the Test Environment

Status: ready-for-agent
Blocked by: 05 — Choose the Steam Library With a Working Spike; 07 — Sign In With Steam on the Server
Repo: FormamorphServer
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. Steam's test environment gives the verdict.
Spec: `docs-internal/specs/steam-build/spec.md` (Payment in "Formamorph AI on Steam"; Q36 and Q37)

## What to build

We know whether Steam's recurring billing can carry our two levels before anyone builds a screen for them.

- A small test route and a script run each step in Steam's test environment: subscribe, renew, upgrade with a reduced first payment, downgrade, and cancel.
- Run subscribe through the overlay and through Steam's payment page in the browser.
- Read the transaction report after each step, and record what it says.
- Settle these points:
  - whether Steam or our server charges each period
  - how a downgrade is requested. One route to try: a new agreement starts now, and its first payment covers only the time between the old paid end and the next charge.
  - whether a player with an agreement can start a second one. Valve documents an error for it.
  - whether a game refund ends the agreement, as far as the test environment can show
- The owner creates a publisher key that allows payments, and approves the payments on the Steam client.
- The test routes can't run on the live server.

**If subscribe, renew or cancel fails, stop.** The levels become fixed-time passes, and the spec session rewrites tickets 22 to 24. If only a level change fails, the player cancels first and picks the new level when the paid time ends.

The result is a note in the spec folder with no price, key or personal data.

## Acceptance criteria

- [ ] The note has a result for each step, with Steam's answer.
- [ ] Both payment routes have a result.
- [ ] Each point to settle has an answer, or says what could not be shown.
- [ ] The note states one verdict: recurring billing, recurring billing without direct level changes, or passes.
- [ ] A test proves that the test routes refuse to run on the live server.

For you: create the publisher key and approve the test payments on your Steam client.
