# Spec: Library Migration

Status: done
Status note: Closed 2026-12-06. Tickets 01–09, last landing 2aaff2cdb. Review: spec text corrected; fixes in 5dfadd863. 3 gaps deferred to the backlog. Closed red: electron/modelDownload.test.mjs and src/components/menu/EventFormDialog.test.tsx, which pass when run alone.
Spec session: library-migration — spec

A Library entity and a Library dictionary each get one migration entry, beside `migrateWorld`. Every path that reads one alone calls that entry. `migrateWorld` becomes an ordered list of classified steps, so a new step that changes entities cannot miss the entry without a failed test.

This is a consolidation. Two fixes came out of it that a player or an author can see: old placeholders in a 2.2.2 to 2.15.2 save resolve again (Q26), and a character file keeps its trait fields through an export and import (Q17).

## Problem Statement

A world passes through `migrateWorld`, one entry that runs every step in one order. A Library entity or dictionary never does. Each path that reads one alone builds its own chain by hand.

- The stored read orders ten entity steps in one nested call.
- The file import runs a different subset, mixed into the code that reads the file's fields.
- A character copy inside a save gets two steps.
- The carried placeholder conversion is called at thirteen sites in six files.

A new world migration that changes entities needs an edit in up to three caller chains. Nothing fails when one is missed. The stored read's doc comment restates the whole chain in prose, because the code cannot say it in one place.

## Solution

The migration module exports one entry for each Library kind: an old record in, the record in its current shape out. The step list and its order are private to the module.

- `migrateWorld`'s body becomes an ordered array of steps, the same steps in the same order. Each step declares its entity class: a lone counterpart, world-only with a reason, or not an entity step.
- The entity entry runs the lone counterparts in the world's order.
- The stored read and the file import call the entry. The save load calls a save form of it.
- A test fails when a step has no class. The compiler and a lint rule stop a caller from building its own chain.

## Rulings

- **Q1.** Entities and dictionaries each get one entry. Carried placeholders and shared placeholders convert inside it. Amended by Q18: Blueprints pass through without conversion.
- **Q2.** The stored Library read and the file import call the entry. Amended by Q16 for saves.
- **Q3.** Gaps are fixed in this effort, each with a test. Amended after review: a gap counts only when a released build could have written the old shape. The proof is `git merge-base --is-ancestor <commit> <release tag>`, quoted in the ticket.
- **Q4.** The entries live in the migration module, next to `migrateWorld`.
- **Q5.** Replaced by Q15.
- **Q6.** Amended after review. The entry adds one step a lone record lacked: the start-location drop. The Pick Count fix, the toggle-order fix and the Blueprint conversion are dropped: no release wrote those shapes (Q14). The lone merge of duplicate stat links is dropped: with no world it can only merge two links to one original, and the editor that first shipped stat links refuses the second.
- **Q7.** Amended after review. The Body row on a link is closed: the bind restores it, and that fix shipped in the same release as the step. The diary-id check stays and runs first. The user rules on its result.
- **Q8.** Replaced by Q17.
- **Q9.** Amended after review. Steps inside the migration module lose their export, so the compiler holds the rule. Steps in their own files get a lint rule that restricts their import, with a named allowlist. Location galleries are on the allowlist for the image step. The dictionary steps are covered too. The ticket proves the rule fails with a planted import.
- **Q10.** Amended after review. A character file is not an entity record. The file reader keeps its field validators and its reader for extra images in the old string form, which is a released shape that only the file has. The entry runs on the raw file object after the kind check and the format gate, with the stamp intact. Only the step calls and the legacy branches that the entry covers are removed from the reader.
- **Q11.** Library grid rows keep reading raw stored data. Their placeholders go through the module's placeholder conversion.
- **Q12.** Test seams: the step table, the entries, the existing read seams. See Testing Decisions.
- **Q13.** The effort is named Library Migration.
- **Q14.** No tester build went out between 2026-09-26 and 09-29, or between 10-10 and 10-14. Owned trait groups with the exclusive flag, and the `player` row target, are unreleased shapes.
- **Q15.** `migrateWorld`'s body becomes an ordered step array, same steps, same order. Each step carries a typed entity class. No step moves and no behavior changes. A parity fixture stays as a second check.
- **Q16.** Character copies inside a save run the entry without the routine step. The lone routine step invents a kind where the others reshape, and a save copy is bound to a world. The save form returns the same object when nothing changes.
- **Q17.** The trait round trip through the character file is a confirmed fault and is fixed in ticket 09 of this spec, by the user's ruling. It is a reader fault, not a migration, and it does not depend on the entry: the import must keep a trait's mode, scripts, morph pins and color pins, and a link's scripts override.
- **Q18.** This effort deletes the compatibility code for unreleased shapes that it meets: the entity branch of the exclusive group step, the readers of the `player` row target, and the Blueprint conversion in the file import. Each deletion needs the Q3 proof. A test that pins a deleted branch is named in chat before it is removed.
- **Q19.** The first ticket checks if a 2.x world can hold placeholders on its entities and dictionaries in the old string form. `migrateWorld` converts only the world's own. If it is real, the step array gets the missing step, with a changelog line.
- **Q22.** Ticket 02 rulings, from Q15, Q14 and Out of Scope.
  - A step with a lone counterpart that also does work that needs the world carries a second reason for that part. The test asserts it is present on those steps.
  - The start-location drop is world-only in ticket 02, with a reason that names ticket 03. Ticket 03 builds the per-record function and changes the class.
  - The exclusive group step is world-only, because owned exclusive groups never shipped. Ticket 07 removes its entity branch and the step then is not an entity step.
  - The content-link guard is world-only: a Library item has no link field.
  - The fold of the flat dictionary into books is not an entity step. The entry-key step's counterpart works on one entry; ticket 06 wraps it for a whole book.
  - A characterization case exists only for a shape with its release proof. A shape that fails the proof gets no case and is reported to the spec session as a candidate for ticket 07. The `player` row target is such a shape. No case asserts the start-location field, because ticket 03 changes it.
- **Q23.** Ticket 09 rulings, from Q17.
  - The reader validates the new list fields at the grain it uses for pins: a bad element is dropped, and the field is dropped when nothing is left.
  - A validator carries every field of the type it reads. The round trip is equal for a valid record.
  - The trait scripts and the link scripts override get the script text rewrite on import, as the stats do. Ticket 09 adds that call in the reader. Ticket 04 removes it with the other inline step calls, because the entry then does it.
  - The list of fields the reader does not carry covers traits, link overrides and trait groups. It is a list; ticket 09 fixes only the five fields of Q17.
- **Q24.** Ticket 01 rulings, from Q7 and Q19.
  - The diary check reports one verdict for each bind case: the home world that holds the named entity under that id, and a world that holds it only by name.
  - A test that describes correct behavior stays in the suite. A test that pins a fault does not land; its code and output go in the report.
  - The placeholder check also covers a save. A 2.15 play start could put a Library character copy and a Library book into a save with carried placeholders in the string form. The ticket reports what each reads as today. The user rules on the result with the rest of Q19.
- **Q25.** Closed by the user with no code change. A diary call that names another entity by id fails in a world where that entity has a different id. A probe showed the same result for the retired form at v3.3.3, for the lone rewrite, and for a world load: the lookup tries the id, then the name, and a literal id matches neither. A lone record holds no map from ids to names. It is a limit of a script that names an entity by id, not a migration gap. The step list notes that the lone rewrite keeps a foreign id.
- **Q26.** Ruled by the user on ticket 01's evidence. A 2.2.2 to 2.15.2 save can hold a Library character copy and a Library book with carried placeholders in the string form, and they read as empty text. Ticket 05 fixes both: the save form converts the copy's placeholders, and the save load runs the dictionary entry on the save's books. Ticket 05 is blocked by 06 as well as 03 and carries a changelog line under Fixed. This replaces "the dictionary copies inside a save keep their current conversion". Worlds are clean: no release wrote the string form on an entity or dictionary inside a world, so the step array gets no new step.
- **Q27.** Carried from ticket 02's landing.
  - Ticket 03: the steps carry no name string, and a build mangles function names. The parity transforms key on the step function, not on its name.
  - Ticket 07: the fixture for the global-target counterpart uses the unreleased `player` target. When ticket 07 empties that counterpart, it gives the global scope step its new class and edits that fixture. This is a named exception to "tests pass unedited".
  - Ticket 08: the step array is exported as the test seam, and its entries reach every step function. The guard covers the array: production code outside the migration module does not import it.
- **Q28.** Ticket 03 rulings, from Q1, Q15 and Q12.
  - The lone class says which record its counterpart takes: an entity, or one dictionary entry. Ticket 03 owns that field; ticket 06 uses it.
  - A step that becomes lone gets a new old-shape fixture in the step-table test. Adding that entry is the test's purpose, not an edit of a case.
  - A parity transform exists only for a world-only step, or a world part, that changes the fixture's entity in the world result. A test asserts each transform changes that result, so none is dead. The compare itself proves the rest leave the fixture equal.
  - The module's placeholder conversion keeps its name. The entry converts carried and shared placeholders when present. Blueprints pass through.
  - The entry runs in the world's order, so the stored read's order changes to it. The stat-list guard comes before every step that reads a stat link in that order. The characterization tests are the check that the new order gives the same result.
  - A counterpart that spreads without need is changed to keep the reference when nothing changes. Its output stays equal, so no world result changes.
- **Q29.** Ticket 04 rulings, from Q10 and Q18.
  - Ticket 04 removes the inline step calls and the placeholder conversion of carried and shared placeholders from the file reader. The Blueprint conversion, the owner-key rename and the legacy row-target read stay in the reader for ticket 07, which needs the release proof for each.
  - The file takes the entry's world order. Steps that find no key on a file are no-ops there. A test proves it: a current-shape file imports to the same result as before, and the entry adds no key to the file object that the file did not have.
- **Q30.** Ticket 05 rulings, from Q16 and Q26.
  - The save function replaces the two-step call on a save's character copies, so every load path gets it. It is exported only if a caller outside the migration module needs it.
  - "Imports no single entity step" means the copy path calls only the save function. The migration module itself still holds the steps.
  - The routine step is the only one left out. Steps with a world part run their lone part, as trait rows and stat toggles already do on a copy today. A test shows a current-form copy that came from a world entity, with Media List links, a kind and a routine, comes back as the same object.
  - The dictionary entry replaces the per-book conversion. The book list keeps its reference when no book changes.
- **Q31.** Ruled by the user on ticket 07's proofs. Every candidate of Q18 is unreleased and goes. The same `player` target shape in the world-level global scope step and in the trait-row step goes too; the global scope step keeps its owner strip and becomes world-only. Three tests that assert only a dead shape are removed: the exclusive entity-owned group case and the `player` row target case for worlds, and the `player` target case of the stored read. The character file test and the shared global-scope fixture lose their `player` rows and keep their `global` and owner assertions.
- **Q32.** Ruled by the user. Ticket 07 removes the world format page's callout that says older files write `player`.
- **Q33.** Ticket 08 ruling, from Q9. A step in the migration module loses its export when no test and no other module imports it. A step that a test imports keeps its export and goes under the lint rule with the steps in their own files and the step array. The rule skips test files, so no test is edited. The placeholder conversion is not a step and stays open to callers.
- **Q20.** The review's other amendments are applied as recommended. They are folded into the rulings above and the sections below.

## User Stories

1. As an author, I want a character file to pass through the same migration as the same character read from my Library, so that the route I use does not change the result.
2. As an author, I want an old Library dictionary to read with current keys and placeholders, as it does today.
3. As an author, I want an old character file with extra images in the old form to keep them, as it does today.
4. As a player, I want a character copy in an old save to load in the current form, so that an old save keeps working after an update.
5. As a player, I want a follower copy in an old save to keep its place in the world, so that a load does not give it a made-up routine.
6. As a player, I want an old save to load as fast as it does today, so that a load does not rebuild every stored turn.
7. As a developer, I want to add an entity migration step in the migration module only, so that no reader keeps its own chain.
8. As a developer, I want a test to fail when a world step has no entity class, so that a new step cannot skip the Library entry without a decision.
9. As a developer, I want each world-only step to carry its reason in the step list, so that the difference is a decision and not an omission.
10. As a developer, I want the compiler and the linter to refuse a caller that imports a single step, so that a hand-made chain cannot return.
11. As a developer, I want the file reader to hold only what a file needs, so that old entity shapes are handled in one module.
12. As a developer, I want compatibility code for shapes that no release wrote to be gone, so that the entry holds only live steps.
13. As a developer, I want to know if a diary call that keeps another entity's id still resolves in play, so that the user can rule on it with evidence.
14. As an author with a 2.x world, I want placeholders held by my entities and dictionaries to convert, if that old form exists.

## Implementation Decisions

**The step list**

- `migrateWorld` runs an ordered array of named steps. The order is today's order.
- Each step's entity class is one of three: it has a lone counterpart (and names it), it is world-only (with a reason in a few words), or it does not touch entity or dictionary data.
- The class is typed, so a step cannot be added without one.
- The version-gated tail of `migrateWorld` stays as it is, after the array.

**The entity entry**

- It takes an untyped record and returns the record in its current shape. For a stored record that is the entity type. For a character file it is the file object with its entity fields current.
- It runs the lone counterparts in the world's order. The stat-list guard runs before any step that reads a link.
- It adds the start-location drop.
- It converts carried and shared placeholders. Blueprints pass through.
- It is idempotent. It returns the same object when nothing changes. A read mints new placeholder value ids until something stores the result, as today; the doc comment says so.
- It never writes.
- Steps that take world context run without it, as they do today on a lone record: the routine, stat lists, trait rows, stat scripts on a link, the script text rewrite, and stat toggles. The step list holds the reason for each.

**The save form**

- A function in the migration module runs the entry without the routine step on each character copy in a save.
- It keeps the reference when nothing changes, so a snapshot that needs no migration is returned as it is.
- The Library books inside a save run the dictionary entry (Q26).

**The dictionary entry**

- It runs the entry-key conversion and the placeholder conversion. It adds no behavior.

**Callers**

- The stored entity read and the stored dictionary read call their entry.
- The file imports call their entry after the kind check and the format gate.
- The grid rows and a stored world's card blurb call the module's placeholder conversion.

**The character file reader**

- Stays: every field validator, the requirement-row and row readers as validators, the reader for extra images in the old string form.
- Goes: the inline step calls, the owner-key rename call, the bare-Condition branch, and the legacy row-target read. The last three are unreleased shapes outside traits and trait links (Q18).

**Dead compatibility code (Q18)**

- Candidates: the entity branch of the exclusive group step, the `player` row target readers in the migration module and the file reader, the Blueprint conversion in the file import.
- A branch is deleted only with the Q3 proof in the ticket. The world-level `player` to `global` scope rewrite was checked on its own and removed: no release wrote it (Q31).

**Investigations**

- Diary id (Q7): build a script that names another entity by id, migrate it alone, bind it, and report if the call resolves in play.
- Owner-held placeholders in 2.x worlds (Q19): read the editor at the last 2.x release that had them and report if it could write them in the string form.
- Each ends with a report to the spec session. No ticket changes behavior for either before the user's ruling.

**Shapes**

> ⚠️ **Export-shape reminder.** No file shape that export writes changes. One stored result does: an old save that is loaded and saved again now writes its character copies in the current form. The save's stamped format is computed from the entities inside it, so it can rise on that write.

**Changelog**

- Two lines under Fixed: the old placeholders in a save (ticket 05, Q26) and the trait fields through the character file (ticket 09, Q17).

## Testing Decisions

A good test here passes an old-shape record through a public seam and reads the current-shape result. It does not assert which steps ran.

- **Characterization first.** Before any caller moves, tests record what today's stored read and file import return for old shapes that a release wrote. They stay green through every later ticket without edits.
- **Step table.** A test walks the step array. A step with a lone counterpart must change a fixture record when its counterpart runs alone on it, so a fixture that lacks the step's old shape fails. The world-only reasons are asserted as present, not as text.
- **Entry.** The start-location drop, the reference kept on a no-op, and a malformed stat-link list (a null or a string in the list) that must not throw.
- **Parity fixture.** One old-shape entity is migrated inside a small world and alone. The world result passes through named transforms for each world-only step before the compare, and placeholder value ids are normalized. A whole field is never skipped.
- **Existing seams.** The current tests of the stored reads, the file imports and the save migration stay green. A test that pins a branch deleted under Q18 is the one exception, and it is named in chat first.
- **Save form.** A snapshot that needs nothing returns the same object. A follower copy with several locations and no kind keeps them.
- **Lint rule.** Proved to bite with a planted import, then removed.
- **Prior art.** The per-step migration tests, the stored-read tests that pass one old shape per case, the file-shape compatibility test, and the lint rule that holds the routine decision.

## Out of Scope

- A change to the steps of `migrateWorld` or their order.
- A full migration of Library grid rows (Q11).
- Backup export, restore, profile merge and the device download. They copy raw records by design; the read migrates them later.
- A write-back of the migrated form on read.
- The content-link guard on lone records. A Library item made by this app has no link field.
- The other candidates of the architecture review.

## Further Notes

**Order of work**

1. The two investigations, then the rulings.
2. The net: the classified step array, with no behavior change, and the characterization tests.
3. The entity entry and the stored read on it, with the start-location drop and the reference guarantee.
4. The file import on the entry, with the reader's removals.
5. The save form.
6. The dictionary entry and its callers. After step 3, not in parallel: both edit the migration module and the callers of the placeholder conversion.
7. The dead compatibility code (Q18).
8. The compiler and lint guard. Last, because it passes only when every caller has moved.

**Facts this spec rests on** (checked 2026-12-06 with `git merge-base` against the release tags)

- Owned trait groups, Pick Counts and carried Blueprints all first ship in v3.1.0.
- The row target and its `player` to `global` rename both first ship in v3.3.0.
- The lone trait-row step and the bind's Body row restore both first ship in v3.10.0.
- Follower copies in a save first ship in v3.4.0; the routine step in v3.7.0. A 3.4 to 3.6 save can hold a follower copy with several locations and no kind.
- Extra images as strings in a character file are a released shape.
- Cards have carried placeholders since v2.2.2; value ids arrive in v2.16.0. The carried placeholder conversion is live.
- A stored Library entity is a whole record as written. A character file is read field by field.
- One path adds a file import straight to a world: the add-from-file flow when the author declines the Library link.

**Not verified**

- If any released path can write two stat links to one original.
- If a real 3.4 to 3.6 save holds such a follower copy. Ancestry says it can.

**Review record**

An adversarial review and a mediator checked the first form of this spec on 2026-12-06. Three of its five claimed fixes were for shapes no release wrote, and one was not reachable. Rulings Q14 to Q20 and the amendments above are the result.
