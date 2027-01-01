# 23: Change Levels and End Lost Subscriptions

Status: ready-for-agent
Blocked by: 22 — Sell the Two Levels Through Steam
Repo: FormamorphServer
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: concurrency between a level change, a renewal and the daily check, with a player's money.
Spec: `docs-internal/specs/steam-build/spec.md` ("Formamorph AI on Steam"; Q37 and Q42; story 55)

## What to build

A subscriber can change level fairly, and a player who loses the game stops paying.

- An upgrade starts at once. Its first payment is reduced by the unused part of the current period.
- A downgrade starts when the paid time ends, by the route that ticket 08 proved. If it proved none, the player cancels first and picks the new level later.
- Once a day, the server checks that each subscriber still owns the game for good. When Steam clearly says the copy is gone, the server cancels the agreement. A failed check cancels nothing.
- A change that is declined or fails leaves the old level in place.

## Acceptance criteria

- [ ] The reduced payment is right at the start, middle and end of a period. It is never negative or above the full price.
- [ ] After an upgrade, only one agreement is active, and the new level works at once.
- [ ] A downgrade keeps the old level until the paid time ends.
- [ ] A declined or failed change keeps the old level and agreement.
- [ ] The daily check cancels for a lost copy. It cancels nothing on an error, a timeout or an unclear answer.
