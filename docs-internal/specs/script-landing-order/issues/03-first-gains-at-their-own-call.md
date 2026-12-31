# 03: Start First Gains at Their Own Call

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The fault reproduced in a turn on 2026-12-30, the spec settles every rule, and ticket 02's groups and table are in place. The save shape does not change.
Spec: `docs-internal/specs/script-landing-order/spec.md` (Call order; Q6, Q8; Seam 1)

## What to build

An item can start an Effect On First Obtain. That Effect now starts at the call that brought the item. So "end Poisoned, then give the cursed idol" leaves Poisoned, and "give the idol, then end Poisoned" does not.

- A first gain belongs to the group of the item call that first brought the item to that owner. The call can be `give`, `moveTo`, or a use whose item becomes another.
- A first gain that no call brought starts with the first group.
- An item that leaves again in the same run starts none, as today.
- Inside a group, uses start before first gains, as today.
- The list of calls gives the group, in play and in a replay. The save needs no new field. If you find that it does, stop and ask the spec session.

Reproduce each fault first. Send a fault that does not reproduce to the spec session.

## Acceptance criteria

Rows go in the table of tickets 01 and 02 and run in every mode.

- [x] `remove` against `give`, in both orders, with the Effect held from the start and without it.
  - Rows "give, then remove" and "remove, then give", each with and without "with the Effect held".
- [x] `remove` against `moveTo`, in both orders, with the Effect held from the start and without it.
  - The same four rows for `moveTo`.
- [x] `remove` against a use whose item becomes another, in both orders, with the Effect held from the start and without it.
  - The same four rows for "a use that turns into it".
- [x] Two calls bring the same item, with a `remove` between them. The first gain starts at the first call, so the `remove` ends its Effect.
  - Row "two gives of one item around remove".
- [x] An item that one call brings and a later call takes away starts no first gain.
  - Row "an item that one call brings and a later call takes away".
- [x] A first gain that no call brought starts with the first group.
  - Rows "a first gain that no call brought, before remove" and "remove, then a second copy of an item held with no first gain yet".
- [x] A first gain's stat and trait rows land with its group, before the next Effect call.
  - The "a first gain with stat and trait rows" rows, "a first gain whose trait holds an Effect" and "a trait from a first gain of an owner with no stats".
- [x] A changelog fragment has the Fixed line.
  - `docs-internal/changelog.d/script-landing-order-03.md`.
- [x] World and save `.json` shape unchanged from ticket 02.
  - No type, export or save field changed. A call's gains live in memory.

## Landed

The inventory result says which operation brought each item. The call keeps that, and the settle gives each first gain the group of the call that first brought it. Its trait rows wait for that group too.

The rows named above are in `scriptLanding.order.test.ts`. "Item Instances that move while a run waits" covers a first gain with `give`, in a turn, a replay and between turns.

**Not verified**

- No run in the app. The evidence is the tests at the Script Landing's interface.

**For you**

- A payment's coins move after the Script's own calls, so a coin's On First Obtain does too. The Scripts reference does not name this.

**Mutation check**

18 lines checked, 17 caught, 1 finding.

- M1 same-behavior: the default predicate serves only reads after the gains are recorded in `firstObtainTraits`.
