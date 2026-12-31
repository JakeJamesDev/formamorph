# 03: Fill In Ids When an Older Save Loads

Status: ready-for-agent
Blocked by: 02 — Record Character Ids on Each Turn
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: a migration of old saves, and concurrency. The Background Pass Queue, a new turn, a re-roll and an edit must wait for a step that can be canceled or can fail.
Spec: `docs-internal/specs/turn-participants/spec.md` (The load; Q5, Q6, Q9; Known gap)

## What to build

A player loads a save from an older version and gets the same protection. A later rename or delete in the World Editor does no harm to its old turns. The load itself adds no duplicates from old turns.

- The fill is the last step of the load, on every load path and for legacy saves, in the order the spec gives.
- It looks a name up in the turn's page snapshots, then through the module's full lookup, old names included. A name that matches nobody gets null, except on the last turn of the loaded save.
- The rule that gives an id to a name with no id in the cast also runs here, on every load.
- The **Background Pass Queue**, a new turn, a re-roll and an edit of a story wait for the fill. A later load cancels it. A failed fill logs and ends the wait.
- The snapshot lookup on each read goes away with its cache and its unit tests. Each behavior those tests cover moves to one of the spec's seams, or the ticket names why it no longer exists.

Do not change how a reply is read. Ticket 04 can run at the same time and owns that.

## Acceptance criteria

- [ ] An older save gets its ids on load. The test then renames a character in the world and finds its diary and its place In Scene.
- [ ] A rename by an Option that only the page snapshots show still gives the right id.
- [ ] A name that matches nobody gets null on an older turn and is not described. On the last turn it is described.
- [ ] A turn that has a map is not filled again.
- [ ] A gone id and a name with no id each take the id of the character with the same name. The test then renames that character and checks the diary.
- [ ] Turns from an older app version beside turns with maps get the right ids after a rename. After a delete, nobody is described for them, also on the last turn.
- [ ] A legacy save loads and gets its maps. So does a load from another world.
- [ ] With the load's render held back, the queue describes nobody from the loaded turns. A turn sent in that time waits, and the loaded save's real last turn keeps its new character due.
- [ ] A second load during the fill leaves only the second save's turns. A fill that throws logs the error, and the queue and a new turn then run.
- [ ] A save in a world with no placeholder in a character's name reads no page snapshot.
- [ ] The fill's time on a long save is measured and stated in the ticket, with and without a placeholder in a name.
