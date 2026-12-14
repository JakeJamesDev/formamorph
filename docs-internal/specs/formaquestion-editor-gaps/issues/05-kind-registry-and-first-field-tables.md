# 05: Kind Registry And First Field Tables

Status: ready-for-human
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

- [x] The focus, the pin, the pick list and the source links read the registry, and the old mappings are gone. `worldKinds/index.ts` holds the registry and `focusKinds.ts` is deleted. `registry.test.ts`, `WorldEditor.helpFocus.test.tsx` and `WorldEditor.worldSourceOpen.test.tsx` have one case per kind
- [x] Item and stat pages come from their tables, with exact-text tests from filled fixtures, and lose no fact they had. `fieldTables.test.ts` pins the exact text. A field test changes each field and checks that the page prints it or the table skips it. A review compared the facts with the old builder
- [x] Each tab with facts has a heading from the editor's tab definitions, in the editor's order. A test compares the headings with each panel's tab list
- [x] A page under the size limit is one section. An oversized page splits at its tabs, and the open tab's part is the one that is sent. `helpSession.openItem.test.ts` reads the request body for long items on several tabs, with and without headings in the authored text
- [x] Each of these fails a gate, proved once by making the change and undoing it: a new field on an item or stat, a new world list, a new kind, a panel that does not state its open item, a renamed tab, a field under the wrong tab. Each was broken once and restored: typecheck fails for a new field, list, kind or silent panel, and the table tests fail for a renamed tab or a wrong tab. A new field on a nested row, a descriptor, a placeholder or a placeholder value fails too
- [x] One search finds every temporary skip, and each skip names its ticket. Search `temporarySkip(`. The ticket argument is a closed union, so a ticket removed from it fails typecheck at each skip it left

## Landed

**For the next tickets**

- A new kind's page: give it a `FieldTable`, build the body with `tabbedFacts`, and pass a `kindLine`. `statKind.ts` and `statFields.ts` are the smallest example.
- A ticket that lands removes its skips, then removes its number from `GapTicket` in `worldKinds/skips.ts`.
- Kinds with no table yet keep their old layout. `entityKind.ts` adds its own Placeholders heading until ticket 06 gives it a table.
- The focus kind `entry` is now `dictionary`, the same word as the source kind.
- A page with text outside its tabs always starts at the top. When some is left out, the last line says "the rest of the page".

**Reading of a ruling**

- On a page that is too long, a tab that does not fit is left out, and a later, smaller tab that fits is still sent. The last line names each tab left out.

**Found, not fixed**

- One paragraph longer than 6,000 characters reaches the AI as only the "Cut for length" marker. `cutToLimit` in `src/lib/docs/sectionParts.ts` cuts at the last line break, which is the one above the paragraph. That marker also names the wiki page, which is wrong for world text. Both are older than this ticket, and a fix also changes game requests.

**Not verified**

- No live AI answered from the new item and stat layout. The tests read the request body only.

**For you**

- In the World Editor, open an item with long descriptions and a script. On its **Scripts** tab, ask Formaquestion "What does this do?". Judge whether the answer explains the script.
