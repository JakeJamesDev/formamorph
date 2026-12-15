# 21: Library Pages Skip World Tabs

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Sonnet, because no named risk. The editor already marks the tabs it hides, and an exact-text test shows the page.

## What to build

In a library editor, Formaquestion's page for an item holds only what the editor shows, tabs and fields.

- Today a library entity's page prints the Items and Presence tabs, such as "Starting Items: none" and "On Map: Always". The library entity editor hides both tabs, because starting items and presence belong to a world. The page then claims a "none" that the author cannot set.
- In a library editor's one-item world, the entity page leaves out every tab that the editor marks world-only. Read the editor's own mark, so a tab that becomes world-only later drops from the page with no second list (Q12).
- Leave out each hidden field too, from a mark that the editor also reads (Q2).
- Check the library dictionary editor the same way.
- World Editor pages do not change: byte-equal.

Spec: Library editors (ticket 16's notes); Q2; Q12.

## Acceptance criteria

- [x] A library entity's page has no Items or Presence heading and none of their facts, in an exact-text test. `libraryWorld.test.ts` "leaves the world-only tabs and fields off a library entity page"
- [x] The same entity in a World Editor world prints both tabs as before. "prints them for the same entity in a world"
- [x] The page reads the editor's world-only mark. Marking Placeholders world-only dropped it from the library page and failed the exact-text test, then was undone
- [x] The ticket says what the library dictionary editor hides, and the book page matches it. See below; "says a book is off only in a world, on its page and on its entries"
- [x] The library cases of the AI test run on the default cloud model with the control arm, and the numbers are in the ticket. See below
- [x] A changelog fragment with the topic Formaquestion, or a line in the ticket saying why none is needed. None: library reading (ticket 16) is unreleased, so no player saw the wrong pages

## Hidden in a library editor

| Where | Hidden | Mark |
|---|---|---|
| Entity | Items and Presence tabs | `worldOnly` on the tab |
| Entity | Stranger Name, Stranger Description, Relationships | `LIBRARY_EDITOR_SHOWS` |
| Entity | A world's Persona role (Persona-Only, Custom Persona) | `LIBRARY_PERSONA_ROLES` |
| Entity | Self openings without the Persona mark | `libraryOpenings` |
| Dictionary | The book's Enabled checkbox, so "Off" and each entry's "Book off" | `LIBRARY_EDITOR_SHOWS` |

The spec session ruled the fields in. The review found the last two entity rows. Opening weather needed nothing: the library world allows no weather change.

## AI test

`npm run probe:world-open -- --only library --runs 5`, default cloud model, 2026-12-15, run `testing/baseline/runs/world-question-open/2026-12-15T02-49-06-489Z`.

| Case | Shipped | Control |
|---|---|---|
| library-father | 5/5 | 0/5 |
| library-vice | 5/5 | 0/5 |
| library-entry | 4/5 | 0/5 |
| Group | 14/15 (93%) | 0/15 |

No request failed. The run came before the Persona role and Self opening changes, which touch only world-marked entities.

## Notes

- The review ran both agents. Kept as is: the Relationships list in the library editor renders only if its mark turns on, so that the editor reads the mark.

## Landed

**Not verified**

- No Browser-pane check. The library editor renders the same controls as before.

**For you**

- Open a character in your library, and ask Formaquestion "what items does this character start with?".
