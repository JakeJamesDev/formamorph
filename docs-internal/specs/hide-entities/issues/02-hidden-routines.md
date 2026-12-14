# 02: Hidden Routines

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: default. The spec settles each engine rule, and the position engine tests check the whole result.

## What to build

A hidden entity keeps to its Routine, so it can walk off while the player stays. Once it has left, it is a normal entity at its new place.

- The rule that nobody moves while standing at the player's location does not apply to a hidden entity, Unique or Generic.
- The replay runs through the player's location until the entity first leaves. If it comes back within the same step, it stops there and is visible.
- An overdue move happens on the next engine step. Idle times, holds and Patrol stops keep their meaning.
- The hide ends through 01's function once no body of the entity is left there.
- A script that moves the entity to the player's location, or makes it follow the player, ends the hide. A script that moves it elsewhere ends it as any departure does.
- Keep the docs that 01 wrote true. Changelog fragment with the topic 01 used.

Spec: Q1 (entity leaves), D1, D2; "The position engine", "Ending a hide".

## Acceptance criteria

- [x] A hidden entity on Wander, on Patrol and on a timed Stay row leaves when its move is due; the same entity, not hidden, stays (`entityHides.routines.test.ts`)
- [x] A hidden entity whose row turns Away leaves, and its hide ends (same test)
- [x] A hidden entity on an all-day Stay row stays hidden over several days (`entityHides.routines.test.ts`)
- [x] An entity that leaves and returns within one step is visible (`entityHides.routines.test.ts`)
- [x] One of two Generic copies leaves and the hide stays; both leave and it ends (D11 cases)
- [x] A hidden entity that narration had called over goes back to its Schedule on the first step after its hold ends, and on the very next step on a Stay row (D12, Stay and Wander cases)
- [x] A script move to the player's location and a script follow end the hide; a script move elsewhere ends it (`entityFollowing.test.ts`)
- [x] With nobody hidden, the existing position engine and position play tests pass unchanged

## Landed

**Not verified**

- Nothing is unticked. No screen changed, so no UI check ran.

**For you**

- Hide a wandering or patrolling character, then send turns until its move is due. It walks off, and it shows at its new place.
