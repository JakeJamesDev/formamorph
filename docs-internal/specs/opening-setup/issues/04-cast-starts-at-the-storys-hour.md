# 04: The Cast Starts at the Story's Hour

Status: ready-for-agent
Blocked by: 03
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec gives the seed keys, the empty book and the write list, and the Skill Use roll is the in-repo example of a seeded roll.

**What to build:** a new game places everyone by the hour the story starts at. An entity can open the game only when the schedule puts it at the starting location at that hour. A regenerate places everyone again for the new Opening's hour, and each entity keeps its rolled Start (Q5, Q8, D2; spec, Places).

- [ ] The start hour is the row's, else the world's Default Time, else 8 AM. A patron who comes to the harbor at night can greet the player in a Night world and with a Night Opening. A guard who leaves at night cannot.
- [ ] The start makes the Playthrough Seed first. A Unique entity's Start comes from the seed by weight, for each Routine. A check over many seeds matches the weights.
- [ ] A rolled Start whose location is off under one row gives its place to the next best one, and returns under a row where the location is on.
- [ ] A Wander row's first place comes from the seed, the entity, the Routine, the Start and the hour. It is the same in the first draw and in a regenerate. A Generic crowd with several Starts on one Wander row does not all stand in one place.
- [ ] Every placement of the start and the regenerate begins from an empty book. A follower still follows after a regenerate. An entity at the player's place leaves when the new hour sends it away.
- [ ] Rows are judged with the player at the starting location. The places that are written have the player where they are now.
- [ ] A regenerate writes the positions, the Unique and Generic states and the opening placement. The player's Hides stay as they were before the send.
- [ ] The parity test covers the places too, live and loaded. The setup table gains a Unique entity with several Starts, a gated Routine, a Wander row, a follower, and a world with a Default Time.
- [ ] Play after the start keeps its random source and its kept rolls. The step that places the cast again after the AI sets the hour does not change.
- [ ] A save without `setup` moves nobody on a regenerate.
- [ ] Recordings of setups with no schedule and no set time do not change. The case that read the cast from the random source fixes the seed. Each changed recording is listed in the Landed section with its ruling.
- [ ] Docs in this ticket: the start time part of the World Editor Openings page; the World Editor Entities page where it says how an entity opens a game; the glossary's *Starting Location*. One changelog fragment, which tells authors that some Openings in worlds that start at another hour will start to draw and others will stop.

Ticket 05 can run at the same time. This ticket puts its cases in the setup table and the New Game Actions suite. Ticket 05 puts its cases in the suite that ticket 01 made.

For you: in a world where someone visits the starting location only at night, start with a Night Opening. The people there fit the night.
