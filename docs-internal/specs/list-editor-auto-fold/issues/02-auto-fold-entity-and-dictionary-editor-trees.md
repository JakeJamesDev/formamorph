# 02: Auto-Fold Entity And Dictionary Editor Trees

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Sonnet medium: it copies ticket 01's List Editor wiring into two modals that already share the same collapse store, and the tests check the result.

## What to build

The trees in the Entity Editor modal (traits, stats, placeholders) and the Dictionary Editor modal (entries, placeholders) fit on open by the same rule as the World Editor tabs. Switching the modal to another entity or dictionary fits its trees fresh, through the store's `reset`.

- Use the store modes and the List Editor measure from ticket 01; add no second fit path.
- Changelog: extend ticket 01's fragment to name both modals; add no second entry.

## Acceptance criteria

- [x] An Entity Editor modal tree that overflows opens fitted, and one that fits opens fully expanded; a test covers it. (`EntityEditorModal.autoFold.test.tsx`: Traits fits and overflows, Stats overflows.)
- [x] A Dictionary Editor modal tree that overflows opens fitted; a test covers it. (`DictionaryEditorModal.autoFold.test.tsx`: the zone without the selection folds.)
- [x] Switching either modal to another record fits its trees fresh, even after a manual toggle on the last record; a test covers it. (Both suites: a draft switch after a toggle, and a stored record that loads async.)
- [x] The separate Collapse All lists that are not trees (bodies, connections, openings, placeholder values) open as before. (Read: the diff passes `rows` only to the tree adapters; those lists keep no `rows`.)

## Landed

**Not verified**
- The modals' Placeholders trees get `rows` the same way but have no test of their own. They share `LibraryPlaceholdersEditor` with the same TreeFit path.
- No browser check: jsdom tests only, with mocked row and viewport heights.

Changelog: handled by the spec session after landing (ruling).

**For you**
- Open a library entity with many trait groups in the Entity Editor modal, Traits tab: it should open folded to fit, with no expanded flash.
- Open a long library dictionary: the zone without the selected entry should open folded.
