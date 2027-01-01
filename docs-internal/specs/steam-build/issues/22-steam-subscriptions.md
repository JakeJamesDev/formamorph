# 22: Sell the Two Levels Through Steam

Status: ready-for-agent
Blocked by: 08 — Prove Steam Payments in the Test Environment; 19 — Give Steam Players Free Turns
Repo: FormamorphServer
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risks: a migration, and concurrency between Steam's report and the app's requests.
Spec: `docs-internal/specs/steam-build/spec.md` (Payment in "Formamorph AI on Steam"; Q9, Q17, Q25, Q36 and Q42)

## What to build

A Steam player can subscribe to one of two levels, and our server always knows the true state.

- Follow the verdict of ticket 08. If it says passes, stop until the spec session rewrites this ticket.
- Each level has its own model, context size and allowance. Every number is a server setting.
- The server starts, confirms and cancels agreements. Steam's answer is the truth.
- Only an account that owns the game for good, with the 18+ answer and the current terms, can start a payment.
- The browser route ends on a return page on our server, which checks the order and completes it. The page links to no store. If the player never returns, the order is dropped and nothing is charged.
- The server reads Steam's transaction report every few seconds for renewals, cancellations, refunds and chargebacks. After a stop, it continues where it was.
- The states: waiting for approval, declined, active, renewal failed, canceled with time left, refunded, and disputed.
- A canceled level stays until the paid time ends. Then the account returns to free turns. A cancellation in Steam's own settings looks the same.
- Confirming one order twice, or reading one report line twice, changes nothing.
- Deleting account data cancels a live subscription first.
- The IP address for a browser payment goes to Steam and is not stored with the payment. Payment records stay as long as the privacy policy of ticket 06 says, also after a deletion.

## Acceptance criteria

- [ ] Each state is reached in a test against the fake, and the entitlement matches it.
- [ ] A level works as soon as Steam confirms the payment.
- [ ] A borrowed copy, a free weekend and an account without the 18+ answer can't start a payment.
- [ ] The return page completes a good order, and refuses a wrong or repeated one. An order with no return is dropped.
- [ ] A repeated confirm and a repeated report line change nothing. A restart misses no line.
- [ ] Deleting an account cancels its agreement first. If the cancel fails, the data stays and the owner sees why.
