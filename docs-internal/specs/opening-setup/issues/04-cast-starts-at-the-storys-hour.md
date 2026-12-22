# 04: The Cast Starts at the Story's Hour

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec gives the seed keys, the empty book and the write list, and the Skill Use roll is the in-repo example of a seeded roll.

**What to build:** a new game places everyone by the hour the story starts at. An entity can open the game only when the schedule puts it at the starting location at that hour. A regenerate places everyone again for the new Opening's hour, and each entity keeps its rolled Start (Q5, Q8, D2; spec, Places).

- [x] The start hour is the row's, else the world's Default Time, else 8 AM. A patron who comes to the harbor at night can greet the player in a Night world and with a Night Opening. A guard who leaves at night cannot. *Verified: "lets only whoever is at the harbor at that hour greet the player".*
- [x] The start makes the Playthrough Seed first. A Unique entity's Start comes from the seed by weight, for each Routine. A check over many seeds matches the weights. *Verified: `startPlacement.test.ts`, weights over 4,000 seeds.*
- [x] A rolled Start whose location is off under one row gives its place to the next best one, and returns under a row where the location is on. *Verified: "gives its place to the next best one".*
- [x] A Wander row's first place comes from the seed, the entity, the Routine, the Start and the hour. It is the same in the first draw and in a regenerate. A Generic crowd with several Starts on one Wander row does not all stand in one place. *Verified: "spreads a Generic crowd"; parity on `castByTheStartHour`.*
- [x] Every placement of the start and the regenerate begins from an empty book. A follower still follows after a regenerate. An entity at the player's place leaves when the new hour sends it away. *Verified: "places everyone again for the new row's hour".*
- [x] Rows are judged with the player at the starting location. The places that are written have the player where they are now. *Verified: "writes the places with the player where they are now".*
- [x] A regenerate writes the positions, the Unique and Generic states and the opening placement. The player's Hides stay as they were before the send. *Verified: "reads the player and the Hides from before page one", live and loaded.*
- [x] The parity test covers the places too, live and loaded. The setup table gains a Unique entity with several Starts, a gated Routine, a Wander row, a follower, and a world with a Default Time. *Verified: `heldBy` no longer leaves places out.*
- [x] Play after the start keeps its random source and its kept rolls. The step that places the cast again after the AI sets the hour does not change. *Verified: only `startPlacement` passes the new engine argument; `turnLanding` is unchanged.*
- [x] A save without `setup` moves nobody on a regenerate. *Verified: "moves nobody on a save that recorded no setup".*
- [x] Recordings of setups with no schedule and no set time do not change. The case that read the cast from the random source fixes the seed. Each changed recording is listed in the Landed section with its ruling. *Verified: the recording suite passes with no re-capture of old files.*
- [x] Docs in this ticket: the start time part of the World Editor Openings page; the World Editor Entities page where it says how an entity opens a game; the glossary's *Starting Location*. One changelog fragment, which tells authors that some Openings in worlds that start at another hour will start to draw and others will stop. *Verified: the three pages and `opening-setup-04.md`.*

Ticket 05 can run at the same time. This ticket puts its cases in the setup table and the New Game Actions suite. Ticket 05 puts its cases in the suite that ticket 01 made.

For you: in a world where someone visits the starting location only at night, start with a Night Opening. The people there fit the night.

## Landed

The start and the page-one regenerate place the cast at the drawn row's hour, from an empty book (`startPlacement`). The Playthrough Seed gives each Unique entity's Start and each first Wander pick. No change to the export shape.

**Rulings added during the build** (spec session): a body whose Start's place is in the Wander row's list stays there. The seed only replaces the random source where a pick happens.

**Changed recordings:** none of the old ones. `castByTheStartHour` is new, at three random values (Q5, Q8, D2).

**Changed tests:**

- "Draws the starting location, the cast and the Opening" now fixes the seed for the cast (spec, Testing Decisions).
- `heldBy` compares the places (ticket 03 left them to this ticket).

**Review:** two reviewer agents (standards and spec). Fixed: a Player's Starting Location Start at an off location still took a body after the player moved.

**Not verified:**

- No browser check. No component changed.
- A real endpoint.
- The review fixes had no reviewer.

**Left as is:** play after the start still lets a Player's Starting Location Start use an off location (`routinesOf`). This ticket does not change play.

**For you:** in a world where someone visits the starting location only at night, start with a Night Opening. The people there fit the night.
