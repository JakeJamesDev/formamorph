# 03: Item Rows as Modifiers

Status: ready-for-agent
Blocked by: 01, 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Spec: `docs-internal/specs/modifiers/spec.md` (Model, Authoring UI, Migration)

Model rationale: migrates shipped world and save shapes and rebuilds an editor section; owns the shared row editor ticket 04 reuses.

## What to build

An item's Stat Effects, Trait Effects and After Use Effects become one list of rows grouped under Equipped, Owned, First Obtain and After Use. Each row is a stat change, a trait or an Apply Effect (Body arrives in ticket 05). First Obtain and After Use rows can be Instant or timed; a timed plain row applied again runs as a separate copy. Items settle through the Modifier settle. Shipped worlds migrate their item rows, and shipped saves convert the item ledger, with no change in behavior.

## Acceptance criteria

- [ ] The item editor shows one list grouped by When; each group adds stat, trait or Apply Effect rows. The row editor is a shared component ticket 04 reuses.
- [ ] `migrateWorld` turns item stat rows, trait rows and After Use Effect rows into Modifier rows; twice gives the same result.
- [ ] A shipped save's item ledger converts into the Modifier ledger; a turn later every stat is where it would have been.
- [ ] Equipped and Owned rows hold while their source holds and reverse exactly on unequip or loss.
- [ ] First Obtain and After Use stat rows are Instant by default; an Instant bound change writes into the stat's base.
- [ ] A timed plain row stacks on reapplication with no cap and reverses each copy alone.
- [ ] The emberwatch bundled world plays the same before and after (stats after a fixed sequence of item uses and turns match).
- [ ] `docs/World-Editor-Items.md` describes the new list.
- [ ] Changelog fragment written.
- [ ] Response carries the export-shape reminder.
