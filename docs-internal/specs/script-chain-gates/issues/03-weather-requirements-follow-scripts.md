# 03: Weather Requirements Follow Scripts

Status: ready-for-human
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

- [x] The table test from ticket 01 gains the weather rows, live and replay, with their controls.
  - `scriptLanding.gates.test.ts`, the weather row, live and replay, with the control. It failed on the old source in both modes.
- [x] Turn Landing tests: weather set in Before the AI, On Call and During AI Output each reaches After the AI, for `world.weather` and for a requirement.
  - "reaches After the AI and stays for both re-rolls, from …" (four cases). The tests sit on the mounted view: the Turn Landing's fake port has no real play reads, and those reads hold the carrier.
- [x] Before the AI sets Storm, turns on a trait and equips an item that both require it. Both survive an Inventory pass, and in a separate case a Skill Use, with no extra switch run.
  - "stay on through an Inventory pass / a Skill Use, with one switch run". Both also hold through both re-rolls, and when the turn ended in other weather.
- [x] Between turns, an item Script sets Storm and turns on a trait that requires it. The trait stays on.
  - "keeps a trait on that an item Script's weather allows between turns".
- [x] Mounted tests: weather set by an On Call Tool, and by a During AI Output Script that writes nothing else, gives the turn's traits in both re-rolls.
  - The On Call and During AI Output cases of "reaches After the AI and stays for both re-rolls". The output Script writes nothing else.
- [x] A mounted test: a turn saved without the new field re-rolls from the turn's start weather, with no error.
  - "starts from the weather before the turn when the save lacks the one from …" (On Call and During AI Output).
- [x] A mounted test: a During AI Output Script sets weather and an Option in the middle of the reply. An On Call Tool that runs later in the same reply reads the old values, and After the AI reads the new ones. Ticket 02 left the Option half unverified.
  - "waits for the end of the reply when a During AI Output Script sets it, as an Option does". The reply calls the Tool only after the output Script ran.
- [x] A mounted test: a re-rolled Script sets a different weather. The trait turns off at the commit, and the log says so.
  - "turns off a trait that only the re-rolled weather allows, with a log line".
- [x] A kept Stop leaves the trait on and the weather unchanged. The next settle turns the trait off.
  - "drops the weather of a stopped turn, and the next settle turns its trait off".
- [x] Bright Sun set in a turn that ends at night lands as Clear, and a trait that requires it turns off with a log line.
  - "lands Bright Sun as Clear at night, and turns off a trait that needs it, with a log line".
- [x] The Scripts Reference replaces the text that says weather reads "as the turn began", and names three exceptions: weather set after the commit, the stat re-roll, and Bright Sun at night.
  - Weather section of `docs/Scripts-Reference.md`.
- [x] A changelog fragment names the behavior change.
  - `docs-internal/changelog.d/script-chain-gates-03.md`.
- [x] The save round trip keeps the new field. Landed and the reply to the user both name the export-shape change.
  - "reads the weather from … out of a loaded save" (On Call and During AI Output): save, unmount, load, then both re-rolls. Landed names the change below.
- [x] A mounted test: a Skill queued before Send sets Storm. Before the AI, After the AI and a trait that requires Storm all read it, the turn ends in Storm with the trait on, and both re-rolls match. (Spec session ruling during the build.)
  - "gives the turn and both re-rolls the weather a queued Skill set", with exactly one Weather Change. Before the AI turns the trait on only when it reads Storm.

## Landed

**Export shape:** the save `.json` changes. The saved writes of an On Call or During AI Output Script gain an optional `weather`. An older save has none and re-rolls from the turn's start weather. No migration. World `.json` is unchanged.

Changed old-rule expectations: none. No present test stated the old weather rule.

Found in review and fixed: weather from a run that a turn lands before its commit, a queued Skill or a nested switch Script, waited until after the turn. The turn ended in Storm with the Storm trait off. The turn now carries that weather, and the commit lands it.

**Proof:** the new mounted file has 24 tests (13.7 s). 23 mutations of the new code each turn a test red, over six test files (106 tests).

**Not verified**

- No run in a browser and no real model.

**Known gaps**

- Regenerate Choices does not run a switch Script that a landing fires, for example from a trait that an equipped item grants. Its weather is missing there. An Option it sets is missing too, so the gap is older than this ticket.
- A switch Script that a landing fires runs beside the turn. When During AI Output fires it, After the AI can start first and read the old weather.
- When the player switches a trait during a turn and its Script sets a weather, the turn reads it, but re-rolls start without it. No save field holds it.
- An Automatic trait that a mid-turn weather allows turns on at the next settle (ticket 05).

**For ticket 04:** Options and weather travel side by side through `worldHolding`, `withGateWrites` and the Running Turn's reads. Time is the third value, so consider one type for the three.

**For you:** in a world with a trait that requires Storm, let a Tool set Storm and turn the trait on. Check that the trait stays on through the turn and both re-rolls.
