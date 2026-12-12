# 05: Kind Registry And First Field Tables

Status: ready-for-agent
Blocked by: 02, 03, 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: high, because this ticket builds the guards. A guard that does not bite would pass every gate.

## What to build

A developer who adds a kind of item, a panel, an editor tab or a field gets a failing gate until Formaquestion covers it. Items and stats are the first two kinds on the new system.

- **Kind registry:** one record per item kind, with its name, editor tabs, page builder and opener. The focus, the pin, the pick list and the source links read it. Give each kind its own file, so later tickets do not edit the same lines.
- **Panels:** a panel with a tab ledger must state its open item, or state that it has none.
- **Field tables:** the spec's "It cannot go stale" section holds the rules. The table renders the page. Give each type's table its own file.
- **Lists:** each list on the world has a page or a skip.
- **Tab headings:** pages group facts under the editor's tab names, in the editor's order, below the level where the index splits. An oversized page splits at its tabs, and the pin then sends the open tab's part with the item's name.
- **Known gaps** on items and stats become temporary skips that name the ticket that removes them.

Spec: Q2, Q12, D1; It cannot go stale; Page layout; stories 5, 48, 49.

## Acceptance criteria

- [ ] The focus, the pin, the pick list and the source links read the registry, and the old mappings are gone
- [ ] Item and stat pages come from their tables, with exact-text tests from filled fixtures, and lose no fact they had
- [ ] Each tab with facts has a heading from the editor's tab definitions, in the editor's order
- [ ] A page under the size limit is one section. An oversized page splits at its tabs, and the open tab's part is the one that is sent
- [ ] Each of these fails a gate, proved once by making the change and undoing it: a new field on an item or stat, a new world list, a new kind, a panel that does not state its open item, a renamed tab, a field under the wrong tab
- [ ] One search finds every temporary skip, and each skip names its ticket
