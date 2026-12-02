# 08: Replayed Scripts Read The Turn's Cast And Location

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

## What to build

A script that checks who is present, or where the player is, takes the same branch in a stat re-roll as it took in the turn (Q13).

Today the live turn gives each timing its own view: the before box reads the location the turn started at, and the After the AI batch and item scripts read the cast as placed for the Inventory pass. In a stat re-roll neither is set, so replayed scripts read the end-of-turn cast and the location after the turn's move.

- The replayed before box reads the turn-start location. The replayed After the AI batch and item scripts read the cast and the minute the live turn gave them.
- **Save shape (Q20).** Use what the pre-turn snapshot and the stored turn already hold wherever that gives the live turn's view. Add a saved-turn field only for what cannot be derived. Before adding one, send the spec session its name, shape, size on a busy world and the reason it cannot be derived, and wait for the user's ruling.
- **Evidence from ticket 05, read from source.** The pre-turn snapshot's location is not always the turn-start location: the player can travel between turns. Check that first; if it holds, the turn-start location needs its own source, and that is a field question for the user. The same gap reaches stat name chips that a location pin sets: every placeholder pin read resolves under the current location, so a re-roll of a turn that moved the player resolves them under the destination. Say in your first message to the spec session whether this ticket can close that gap with the same turn-start location.
- A turn saved without any new field re-rolls as it does today for that part.
- Remove this named mode difference from the module.

## Acceptance criteria

- [x] An interface test lands a commit in both modes on a turn that moved the player; the before box reads the turn-start location in both. It fails on the code before this ticket. Verified: the before box runs in the view, so the interface half asserts the stored `startLocationId` and the minute it gives both modes (`turnLanding.test.ts`, "stores only where the turn began when its scripts moved nobody"), and the before box read is mounted (`GameViewer.rerollPlaces.test.tsx`). Reinstating the live place turns both mounted cases red.
- [x] An interface test lands a commit in both modes on a turn where a character joined or left; the After the AI batch reads the same cast and minute in both. It fails on the code before this ticket. Verified: `turnLanding.test.ts`, "gives both modes the cast and the minute of the Inventory pass, ...". A re-roll with another book turns it red.
- [x] Item scripts from the Inventory pass read the same cast in both modes. Verified: same test: the book is set before the pass and let go after the item events, in both modes.
- [x] The parity test from 02 no longer lists this difference. Verified: the Q13 entry is gone, and the parity test compares the `setScriptBook` arguments.
- [x] Any saved-turn field was ruled on by the user first; the Landed section states the field, or states that none was needed. Verified: Q32 and Q33; listed in Landed.
- [x] Changelog fragment written, under Fixed. Verified: `docs-internal/changelog.d/turn-landing-08.md`.

For you: in a world with a script that branches on who is present, play a turn where a character leaves with the player's move, re-roll the stats, and check the script's result matches the turn.

## Landed

**Save shape.** Three optional fields join the saved turn (Q32), with no migration and no version step:

| Field | Meaning | Absent when |
|---|---|---|
| `startLocationId` | Where the player stood when the turn was sent | It equals `locationId`; older saves |
| `scriptLocationId` | Where the After the AI scripts stood | It equals `locationId`, as in every turn no After the AI or output script moved; older saves |
| `scriptBook` | The cast those scripts read, as its difference from the page snapshot's cast (null for a missing entry, engine clocks left out) | Nothing differs; older saves |

Both re-rolls rewrite `scriptBook` when the live cast moved since, because both re-arm the page's snapshot.

**Changed by Q33:** the one mounted expectation (`GameViewer.afterScriptPlaces.test.tsx`, renamed), the two Scripts Reference lines, the note under NPC Schedules Q219, and a changelog fragment that names the old behavior.

**Guards.** Sixteen reinstated bugs each turn a test red: both places, the pins, the threshold names, both stored places, the book, its difference, its base and both rewrites, the before-box book and its carry after a Go, the choices re-roll's book, in-scene and the minute.

**Findings**

- The After the AI batch's location pins are a live-turn inconsistency and are not changed here. In `prepareStatCode` (`runPins`), the live batch resolves under the turn-start place when an earlier run of the turn wrote code state, and under the destination when none did. A re-roll's batch resolves under the place the player stands at, so a Go since the turn still moves its pins.
- Accepted (Q32): the before box's cast is not stored. Who accepted "come along" on a Go between two turns is not beside the player in the re-rolled before box.
- A turn that began with no location cannot say so in `startLocationId`. Its re-roll reads `locationId` and the turn's end minute.
- Page one: the live start scripts and before box read the clock before the measured opening hour landed, and a re-roll reads it after. This was there before.
- An older save's moved turn reads the pre-turn cast placed at its `locationId`, where it read the live cast before. Nothing in the save tells it from a newer turn that did not move. After a Go, its After the AI batch reads the page snapshot's cast.
- A Go in the moment between the landing's follower placement and its snapshot is in the snapshot and not in the difference.
- A choices re-roll's replay now ends at a Stop, so it never sets a newer turn's script place.

**Not verified**

- That a Stop after the stored turn's write puts `scriptBook` back. Read from source (`captureTurn`), not run.
- Nothing was played in the running game.

**For you**

- In a world with a script that branches on who is present, play a turn where a character leaves with the player's move, re-roll the stats, and check the script's result matches the turn.
