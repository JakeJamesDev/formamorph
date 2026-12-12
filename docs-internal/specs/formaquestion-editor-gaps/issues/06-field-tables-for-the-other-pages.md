# 06: Field Tables For The Other Pages

Status: ready-for-agent
Blocked by: 05
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: medium, because long pattern work that copies ticket 05's item and stat tables. The union types need care, so it stays on Opus.

## What to build

Every other page the index has today moves to the field tables: entity, location, connection, trait, dictionary entry, World Option, World Tool, scripts and prompts.

- A type with variants has one table per variant: World Options, modifier rows, Conditions, Routine actions and Preset rows. A table over the whole union sees only the shared fields.
- Nested rows have tables too.
- Known gaps become temporary skips that name the ticket that removes them. Permanent skips give the reason from the inventory's Skips section.

Spec: Q2, Q4, Q12; It cannot go stale; Page layout.

## Acceptance criteria

- [ ] Every page comes from a field table, with exact-text tests from filled fixtures, one per type and variant
- [ ] No page loses a fact it had before this ticket
- [ ] A new field on one variant of each union, and on a nested row, fails typecheck. Proved once each, then undone
- [ ] Each tab with facts has a heading with the editor's tab name
- [ ] Every gap in the inventory is printed, or is a temporary skip with its ticket, or is a permanent skip with its reason
