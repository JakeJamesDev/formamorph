# 03: Weather Requirements Follow Scripts

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: the save shape changes. An On Call or During AI Output Script's saved writes gain an optional weather field (Q14).

## What to build

A weather requirement and `world.weather` never disagree, from a turn's first Script to its commit (Q3, Q9, Q14, Q16).

Today a Script sets Storm, and the next Script's trait that requires Storm still reads as unavailable.

- A weather Condition follows an earlier Script's `world.weather`. With no write, both read the weather from the turn's start.
- Weather crosses Timings as Options do. The Weather Pass's new answer still waits for the commit.
- This ticket builds what carries the turn's latest weather from one Timing to the next. Ticket 02 needed no carrier, because Options land in the playthrough state at once. Ticket 04 adds time to it. A During AI Output write is held until the reply ends, as in ticket 02.
- From the turn's first Script to its commit, every settle reads the turn's latest Gate World. This includes the On Call and During AI Output landings, the Inventory pass and Skill Uses. The live weather is old until the commit.
- A run between turns settles against its own last Gate World, so a trait its weather write allowed stays on.
- **Save shape:** the saved writes of an On Call or During AI Output Script gain an optional weather. A Script that sets only weather saves a record too; today it saves nothing. A turn saved without the field re-rolls with the weather from the turn's start. No migration. The user approved this field (Q14). Any other field: stop and ask.
- A re-roll starts from the pre-turn weather and lays the writes on in order. A stat re-roll still keeps the turn's own weather afterwards (Script Run Order Q33). If a re-rolled Script sets a different weather, a trait that only that write allowed turns off at the commit, with a log line.
- Scripts that run after the commit read the weather the turn landed. A weather they set waits until the turn ends, as the Weather spec says.
- When the player stops a turn and keeps the text, the weather a Script set is lost, as today (Q16). Add no settle there.
- Out of scope: the weather that prompts and the Weather Pass read.

## Acceptance criteria

- [ ] The table test from ticket 01 gains the weather rows, live and replay, with their controls.
- [ ] Turn Landing tests: weather set in Before the AI, On Call and During AI Output each reaches After the AI, for `world.weather` and for a requirement.
- [ ] Before the AI sets Storm, turns on a trait and equips an item that both require it. Both survive an Inventory pass, and in a separate case a Skill Use, with no extra switch run.
- [ ] Between turns, an item Script sets Storm and turns on a trait that requires it. The trait stays on.
- [ ] Mounted tests: weather set by an On Call Tool, and by a During AI Output Script that writes nothing else, gives the turn's traits in both re-rolls.
- [ ] A mounted test: a turn saved without the new field re-rolls from the turn's start weather, with no error.
- [ ] A mounted test: a re-rolled Script sets a different weather. The trait turns off at the commit, and the log says so.
- [ ] A kept Stop leaves the trait on and the weather unchanged. The next settle turns the trait off.
- [ ] Bright Sun set in a turn that ends at night lands as Clear, and a trait that requires it turns off with a log line.
- [ ] The Scripts Reference replaces the text that says weather reads "as the turn began", and names three exceptions: weather set after the commit, the stat re-roll, and Bright Sun at night.
- [ ] A changelog fragment names the behavior change.
- [ ] The save round trip keeps the new field. Landed and the reply to the user both name the export-shape change.
