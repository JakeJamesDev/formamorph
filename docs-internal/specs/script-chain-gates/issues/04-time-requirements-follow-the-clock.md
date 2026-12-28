# 04: Time Requirements Follow The Clock

Status: ready-for-agent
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
- **Save shape:** the same saved writes gain optional minutes. A Script that only advances time saves a record too. A turn saved without the field re-rolls as today. No migration. The user approved this field (Q14). Any other field: stop and ask.
- The saved minutes serve Gates and later Scripts in the replay. Do not count them twice: the turn's saved hours already include them once After the AI starts. A stat re-roll keeps the turn's own time (Script Run Order Q33).
- A Skill the player queued before Send runs inside the turn. Check what its `clock.advance` does today, and tell the spec session before you change it. Ticket 03 made its weather reach the rest of the turn.
- `clock.advance` in a run between turns moves no story time today. Gates, cooldowns and Effect hours do not follow it after that run.
- A kept Stop loses the advance, as today (Q16).

## Acceptance criteria

- [ ] The table test gains the time rows, live and replay, with their controls. No Condition kind is pending any more.
- [ ] The table gains the readers Skill `hoursLeft`, Effect hours for an older Effect, and Effect hours for one that started this turn.
- [ ] A Skill with a 20-hour cooldown is usable for the next Script after an advance past it.
- [ ] A 2-hour Effect used in this turn still reads 2 hours after `clock.advance(480)`, and holds 2 hours after the commit.
- [ ] An 8-hour turn from 22:00, then `clock.advance(30)`: the next Script's clock, its time requirements and its cooldowns all read 22:30.
- [ ] Turn Landing tests: advances in Before the AI and After the AI add up, and so do advances in During AI Output and After the AI. The chain's clock equals the time the commit lands.
- [ ] After the AI with no advance: a time requirement matches `clock.daypart` when the turn crosses into night.
- [ ] Before the AI advances into night and turns on a trait that requires it. The trait survives an Inventory pass.
- [ ] Mounted tests: minutes from an On Call Tool, and from a During AI Output Script that writes nothing else, give the turn's traits in both re-rolls. The turn's length does not change.
- [ ] A mounted test: a turn saved without the new field re-rolls as today.
- [ ] The Scripts Reference says that requirements, cooldowns and Effect hours follow `clock`, and that an advance between turns moves no story time.
- [ ] A changelog fragment names the changes: time requirements in After the AI, cooldowns and Effect hours, and After the AI's clock after an advance made during the reply.
- [ ] The save round trip keeps the new field. Landed and the reply to the user both name the export-shape change.
