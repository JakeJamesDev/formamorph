# 01: Starting Items Count at Setup

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec fixes the module's questions and inputs, each fault was reproduced, and the new-game table checks the result.

**What to build:** a Starting Location, character or trait that needs a starting item is open at setup when the player starts with that item. Enter World lists the start, preselects the default trait, and the new game starts where the player asked. Both read the new Setup Gates module (Q1, Q2, Q7, Q8, D1, D2, D4; spec, The module).

This ticket owns two things that later tickets use: the module, and every new row of the new-game setup table.

- [ ] Setup Gates takes the world and the setup, and answers what the gates read for a set of picks, what each owner's default picks are, what the In-Play World is, and which starts are open. Each world input that a gate can read is a required key.
- [ ] The setup stats sit behind the module. A stat's Enabled gate that needs a starting item is on at setup. The stat effects and granted traits of starting items still do not count (D1).
- [ ] Enter World's trait gates, default picks and start list, Quick Start's default picks, and Preset checks all ask the module. Enter World no longer builds a gate input of its own.
- [ ] A new game asks the module which starts are open and which Routine applies at the start. The random pick and the fallback rule do not change.
- [ ] Start and Quick Start get their first draft from one pure function, which a test calls without mounting the screen.
- [ ] The table holds every row that the spec's Testing Decisions list. Each row states its default picks, open starts and cast by hand. Enter World and a new game are compared to them. A row where D7 makes the game differ states the game's own result.
- [ ] The new rows stay out of the Test Bench's Opening Pool comparison until ticket 03. Say so in one comment where they are left out.
- [ ] A row with an added library character reads a changed copy of that character, not a kept answer.
- [ ] The Enter World screen has mounted cases for a starting item that opens a default trait and a start, and for Quick Start with the same world.
- [ ] The recorded results of the existing setups do not change.
- [ ] A world with no gates builds no starting items and no setup stats.
- [ ] The Landed section gives the time of one trait click in Enter World on a large world, before and after.
- [ ] Docs: the Starting Location section of the Locations page and the default-trait text of the Traits page say that starting items count. One changelog fragment.

Callers that this ticket does not move keep the old entry points: the Test Bench, previews and code hover cards (ticket 03), World Doctor (05) and the Opening fold (06). Each ticket deletes an entry point that it leaves with no caller.

For you: give the player a starting item, make a location need it, and start there from Enter World.
