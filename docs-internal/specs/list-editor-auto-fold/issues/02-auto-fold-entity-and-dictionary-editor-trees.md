# 02: Auto-Fold Entity And Dictionary Editor Trees

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Sonnet medium: it copies ticket 01's List Editor wiring into two modals that already share the same collapse store, and the tests check the result.

## What to build

The trees in the Entity Editor modal (traits, stats, placeholders) and the Dictionary Editor modal (entries, placeholders) fit on open by the same rule as the World Editor tabs. Switching the modal to another entity or dictionary fits its trees fresh, through the store's `reset`.

- Use the store modes and the List Editor measure from ticket 01; add no second fit path.
- Changelog: extend ticket 01's fragment to name both modals; add no second entry.

## Acceptance criteria

- [ ] An Entity Editor modal tree that overflows opens fitted, and one that fits opens fully expanded; a test covers it.
- [ ] A Dictionary Editor modal tree that overflows opens fitted; a test covers it.
- [ ] Switching either modal to another record fits its trees fresh, even after a manual toggle on the last record; a test covers it.
- [ ] The separate Collapse All lists that are not trees (bodies, connections, openings, placeholder values) open as before.
