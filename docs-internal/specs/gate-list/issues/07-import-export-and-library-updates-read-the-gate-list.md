# 07: Import, Export and Library Updates Read the Gate List

Status: ready-for-human
Blocked by: 06
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. Behavior stays the same, and the present tests and the shared world check it.

**What to build:** The last places that list Gates by hand read the Gate module. Two gaps for Layered Images inside a gallery close (Q1, D1, D11, D12; spec, Who moves onto it).

- [x] Import, export, the library update review, and the code that keeps lost targets take their Gates from the module. The code that keeps lost targets keeps its own way to pair two versions.
- [x] An exported entity carries the current name of every trait and stat its Conditions name, one row per Gate, stored Blueprint values included.
- [x] An imported entity's Conditions find the world's traits by name, one row per Gate.
- [x] A library update keeps a target that the world lost, one row per Gate.
- [x] A record with nothing to rewrite comes back as the same object.
- [x] Detach on a library entity whose stored trait ids differ from the world's: a Condition with no owner follows the copy. Ticket 06 did not verify this. Write the row first, and fix the fault if the row fails. The changelog entry of ticket 06 covers the fix.
- [x] Formaquestion's list of what uses a trait reads the module. Its answers stay the same, except that a rule in a Layered Image inside a gallery is now a use. A Condition on a trait's group is still not a use.
- [x] Every helper that this effort leaves with no caller is gone. Outside migrations, the card parser and the code that checks Conditions during play, no code lists Gates by hand. A row per entity Gate goes through export and parse. The Landed section says how this was checked.
- [x] The shape of an exported file does not change.
- [x] One author changelog fragment for the library update fix.

## Landed

Export, import, the update review, `keepLostTargets`, Detach and Formaquestion's "Used by" list take their Gates from `gates.ts`. `entityRules.ts` is gone.

- **Detach row:** it failed first, on all 8 entity Gates. Detach now matches an unknown id by its unique name.
- **Lost targets:** gallery Layered Images and their Variants now keep them. A blank gallery entry does not shift the pairing.
- **Routines:** a character card carries no Routine. The Routine Gate is tested through the library item, not the card.
- **Hand lists:** checked by a search for `.enabledWhen` and `.requires` outside migrations, the card parser and play code. The other hits read one field. The unused-export search compared the files that changed since the spec commit, and found no helper that lost its last caller.

**Not verified**

- No check in the running app.
- Rows for "same object" use a `time` Condition. A Condition that already holds the current name still returns a new object, as before.

**For you**

- Detach also matches a world entity's broken Condition by name, when exactly one world trait has that name.
- Two Layered Images with the same files and different rules can pair wrongly after a reorder. Plain images already had this limit.
