# 08: Full Paid Run On Formamorph AI

Status: wontfix
Status note: superseded by [Remove the Milestone Selector](../../remove-milestone-selector/spec.md) (2026-12-18).
Blocked by: 07
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

Uses built tools; careful with money.

## What to build

**Go check first.** Read the `## Verdict` of 05 and 06. Unless each says pass, change nothing, set this ticket back to `ready-for-agent`, and report to the spec session. Ticket 07 may have failed; then leave "settles" out.

The last proof, inside what remains of the shared $2 (Q17, Q19, Q23, Q25).

- Net cost at checkpoints up to 50 and 100 turns, as in ticket 03, over the sample that ticket chose.
- Facts: the stored stories' questions for keep all and today's selector, plus "settles" if it won, each asked once. Send a request once when both arms build the same one.
- Ask the user before the first paid call, with the projection.

Mark: Q23. A significant fact loss also fails. The ticket ends with a `## Verdict` section: pass or fail against its mark, the numbers, and what they do not show. On a fail, the landing message to the spec session says so in its first words. Figures that describe production stay out of the repo; results are percentages.

From ticket 03: the provider bills only streamed replies with a cost. A non-streamed row is `computed`. Stream every body, the 1-token ones too, and stop if one is sent twice. Reuse ticket 03's smoke CLI. If ticket 03's verdict is "not shown", this run must answer it.

## Acceptance criteria

- [ ] The user approved the projected spend before the first paid call
- [ ] The ledger total is under $2
- [ ] Net saving at 50 and 100 turns is reported with cached share and both caching bounds
- [ ] The fact result names its sample and what it cannot show
- [ ] The ticket has its `## Verdict`
