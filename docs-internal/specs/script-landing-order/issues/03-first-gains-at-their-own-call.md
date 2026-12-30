# 03: Start First Gains at Their Own Call

Status: ready-for-agent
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

- [ ] `remove` against `give`, in both orders, with the Effect held from the start and without it.
- [ ] `remove` against `moveTo`, in both orders, with the Effect held from the start and without it.
- [ ] `remove` against a use whose item becomes another, in both orders, with the Effect held from the start and without it.
- [ ] Two calls bring the same item, with a `remove` between them. The first gain starts at the first call, so the `remove` ends its Effect.
- [ ] An item that one call brings and a later call takes away starts no first gain.
- [ ] A first gain that no call brought starts with the first group.
- [ ] A first gain's stat and trait rows land with its group, before the next Effect call.
- [ ] A changelog fragment has the Fixed line.
- [ ] World and save `.json` shape unchanged from ticket 02.
