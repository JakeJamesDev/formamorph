# 04: Time Requirements Follow The Clock

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: the save shape changes. An On Call or During AI Output Script's saved writes gain optional minutes (Q14).

## What to build

Every time read in a Script agrees with `clock` (Q4, Q6, Q14, Q16): time requirements, Skill cooldowns and Effect hours.

Today a Script advances the clock past a Skill's cooldown, and the next Script still reads 8 hours left.

- A time Condition reads the chain's clock. In After the AI that is the turn's end, even when no Script advances time.
- Remove the split that ticket 01 left: trait and image Gates read the turn's start, while Skill `usable`, equip requirements and the item settles lay the turn's end on top.
- A turn's first `clock.advance` replaces the measured time, or the Time Per Turn. Later advances add to it. A short advance can move the clock back from the measured end, and Gates follow it.
- After the AI starts from every minute that earlier Timings advanced, During AI Output included. The running total carries over: 60 minutes in Before the AI and 60 in After the AI give two hours in the chain, as at the commit.
- Skill `usable` and `hoursLeft` read that clock.
- An Effect held from before the turn loses hours to an advance. An Effect that starts or refreshes at this turn's end moves with that end and keeps its full hours (Effects R32).
- Mid-turn settles read this time through the turn's latest Gate World, as ticket 03 built it.
- Options and weather travel side by side through the same calls today. Time is the third value. Give the three one shared type first, with no behavior change, then add time to it.
- **Save shape:** the same saved writes gain optional minutes. A Script that only advances time saves a record too. A turn saved without the field re-rolls as today. No migration. The user approved this field (Q14). Any other field: stop and ask.
- The saved minutes serve Gates and later Scripts in the replay. Do not count them twice: the turn's saved hours already include them once After the AI starts. A stat re-roll keeps the turn's own time (Script Run Order Q33).
- A Skill the player queued before Send runs inside the turn. Check what its `clock.advance` does today, and tell the spec session before you change it. Ticket 03 made its weather reach the rest of the turn.
- `clock.advance` in a run between turns moves no story time today. Gates, cooldowns and Effect hours do not follow it after that run.
- A kept Stop loses the advance, as today (Q16).

## Acceptance criteria

- [x] The table test gains the time rows, live and replay, with their controls. No Condition kind is pending any more. (`scriptLanding.gates.test.ts`: the `time` row, live and replay, and the turn from 18:00. The `pending` row type is gone.)
- [x] The table gains the readers Skill `hoursLeft`, Effect hours for an older Effect, and Effect hours for one that started this turn. (`scriptLanding.gates.test.ts`, "the hours a Script reads after an advance", for the player and an entity.)
- [x] A Skill with a 20-hour cooldown is usable for the next Script after an advance past it. (Same describe: 25 hours pass a cooldown that has 24 left, and `usable` turns true. The number is 24, not 20.)
- [x] A 2-hour Effect used in this turn still reads 2 hours after `clock.advance(480)`, and holds 2 hours after the commit. (`GameViewer.scriptTime.test.tsx`, live and both re-rolls, for an Effect from During AI Output, an item and a Skill.)
- [x] An 8-hour turn from 22:00, then `clock.advance(30)`: the next Script's clock, its time requirements and its cooldowns all read 22:30. (`scriptLanding.gates.test.ts`: the clock, the cooldowns and a night requirement each read 22:30. Without the advance the turn ends at dawn and the requirement fails.)
- [x] Turn Landing tests: advances in Before the AI and After the AI add up, and so do advances in During AI Output and After the AI. The chain's clock equals the time the commit lands. (`turnLanding.test.ts`, and the same sums through a mounted game.)
- [x] After the AI with no advance: a time requirement matches `clock.daypart` when the turn crosses into night. (A turn from 18:00 with no advance, live and replay.)
- [x] Before the AI advances into night and turns on a trait that requires it. The trait survives an Inventory pass. (Mounted, with an equipped item too, and with the night set in During AI Output.)
- [x] Mounted tests: minutes from an On Call Tool, and from a During AI Output Script that writes nothing else, give the turn's traits in both re-rolls. The turn's length does not change. (Mounted, both re-rolls, for all four earlier timings.)
- [x] A mounted test: a turn saved without the new field re-rolls as today. (Mounted, one test each for On Call and During AI Output.)
- [x] The Scripts Reference says that requirements, cooldowns and Effect hours follow `clock`, and that an advance between turns moves no story time.
- [x] A changelog fragment names the changes: time requirements in After the AI, cooldowns and Effect hours, and After the AI's clock after an advance made during the reply.
- [x] The save round trip keeps the new field. Landed and the reply to the user both name the export-shape change. (Mounted: both fields read out of a loaded save.)
- [x] At Game Start advances 60 minutes. Before the AI's clock and a time requirement both include them, live and in a stat re-roll. (Mounted, from At Game Start to Before the AI.)
- [x] An 8-hour measured turn with a 10-minute advance in During AI Output lands 10 minutes, and ticks regen and starvation for 10 minutes, live and in a stat re-roll. The same advance in After the AI still ticks 8 hours. (`turnLanding.test.ts`.)
- [x] A queued Skill's `clock.advance` leaves the turn's time as it is today, and the Scripts Reference says so. (Mounted.)

## Landed

**Export shape:** the save `.json` changes. The saved writes of an On Call or During AI Output Script gain an optional `minutes`. A Script that only advances time now saves a record. An older save has none and re-rolls as before. No migration. World `.json` is unchanged.

**The rule now:** the Running Turn holds one latest time, beside the Options and the weather. Gates, Skill cooldowns, Effect hours and the mid-turn settles all read it. During AI Output minutes join the turn's length before the landing.

Changed old-rule expectations:

- `scriptLanding.gates.test.ts`: when a turn crossed into night, trait and image Gates read the evening. Every reader reads night now.
- `turnLanding.test.ts`: `timeDeltaBeforeCode` left the During AI Output minutes out. It holds them now.
- `outputRun.test.ts` and `statCodeTurn.worldChain.test.ts`: a saved Tool or output write left the clock out. It holds the minutes now.

**Proof:** the new mounted file has 19 tests (16.4 s). 21 of 22 mutations of the new code turn a test red. The last one keeps the Running Turn's clock after the landing. It changes nothing, because the state holds the same hour by then.

**Not verified**

- No run in a browser and no real model.

**Known gaps, for triage**

- A queued Skill's `clock.advance` never reaches the turn, though its weather does. This is ruling 1 of this ticket.
- A **When a Trait Switches** Script that a landing fires in the middle of a turn loses its `clock.advance`. An example is a trait that an equipped item grants. The gap is older than this ticket.
- `clock.advance` in Each Turn Scripts, item Scripts and story Skill Scripts moves no story time, because they run after the turn lands. The Scripts Reference says so now.
- After a Stop, a trait that only the lost time allowed stays on until the next turn ends.
- After the AI advances the clock, and an entity's `action`, `held` and routine place still show the old end. The Scripts Reference says so.

**For you**

- **Regen and starvation change.** A During AI Output `clock.advance` now sets the hours for both. An eight-hour turn that a Script cuts to 10 minutes during the reply ticks 10 minutes. The same call in After the AI still ticks eight hours.
- A re-rolled On Call Script now reads the turn's start plus the advances, not the turn's end.
- To try it: let a Before the AI Script advance from morning to night and turn on a trait that requires night. The trait stays on through the turn and both re-rolls.
