# 06: Field Tables For The Other Pages

Status: ready-for-human
Blocked by: 05
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Sonnet, because no named risk. It copies ticket 05's item and stat tables. The union types are the hard part, and the typecheck proofs and exact-text tests show a miss.

## What to build

Every other page the index has today moves to the field tables: entity, location, connection, trait, dictionary entry, World Option, World Tool, scripts and prompts.

- A type with variants has one table per variant: World Options, modifier rows, Conditions, Routine actions and Preset rows. A table over the whole union sees only the shared fields.
- Nested rows have tables too.
- Known gaps become temporary skips that name the ticket that removes them. Permanent skips give the reason from the inventory's Skips section.

Spec: Q2, Q4, Q12; It cannot go stale; Page layout.

## Acceptance criteria

- [x] Every page comes from a field table, with exact-text tests from filled fixtures, one per type and variant. `tablePages.test.ts` and `fieldTables.test.ts`
- [x] No page loses a fact it had before this ticket. The old tests pass with only the kind line and tab headings added, and the Spec review compared the old builders
- [x] A new field on one variant of each union, and on a nested row, fails typecheck. Proved once each, then undone. Ten proofs: World Option, item and trait modifier rows, Condition, Routine action, Preset row, Tool handler, Start, Connection leg, Option value and Tool parameter
- [x] Each tab with facts has a heading with the editor's tab name. `has facts or a reason for every editor tab` in `tablePages.test.ts`
- [x] Every gap in the inventory is printed, or is a temporary skip with its ticket, or is a permanent skip with its reason. Each table entry is one of the three, or typecheck fails

## Landed

**For the next tickets**

- `conditionFields.ts` has one table per Condition kind, all skipped to 07. Nothing reads it yet.
- Ticket 07 also owns each Routine after the first. No page prints them, as before this ticket.
- Ticket 13 joined `GapTicket`.

**Fields the inventory does not name**

- Printed: a World Tool script's Reply and Stack Calls, an enum parameter's allowed values, Quote Color, Wander weights and idle time, Patrol idle times.
- Temporary skips: persona role also covers `personaOnly` and `customPersona` (10), an entity's own trait and stat groups (11), a number Option's step (13).
- Permanent skips: `WorldOverview.author` and `legacyVrmFallback`, dictionary `priority`, `tokenBudget` and `extensions`, `Tool.intents`, a trait row's duration (the game ignores it), script run order (out of scope), the off-world carry fields of an entity, and media, layout, folder, order and id fields.

**Changed behavior**

- A trait row marked global now names the world stat, not the owner's stat of the same id.
- A Tool parameter with no description no longer ends in ": ".
- The page-cut test that used an entity now uses a World Tool, because no entity text sits outside a tab.

**Not verified**

- No live AI answered from the new layouts. The tests read the page text and the request body only.

**For you**

- In the World Editor, open an entity with a Routine. Ask Formaquestion "Where is this character at night?". Judge whether the answer matches the Presence tab.
