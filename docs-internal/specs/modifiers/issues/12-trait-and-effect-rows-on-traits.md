# 12: Trait and Effect Rows on Traits

Status: ready-for-agent
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Spec: `docs-internal/specs/modifiers/spec.md` (Model, Authoring UI, Ticket 04 rulings)

Model rationale: new engine paths in the trait switch for traits that hold other traits and Effect Copies, with cycle and reversal cases.

## What to build

A trait's row list gains trait rows and Apply Effect rows, beside ticket 04's stat rows. A trait row grants another trait while the trait holds. An Apply Effect row holds an Effect Copy while the trait holds; the copy ignores duration and ends with the trait, as an Equipped item's Apply Effect row does. Both reverse exactly when the trait goes off.

## Acceptance criteria

- [ ] The trait editor offers Add Trait and Add Effect beside Add Stat, through the shared row editor.
- [ ] A trait row grants its trait while the source trait holds and removes it when the source goes off, unless another source still grants it.
- [ ] An Apply Effect row holds an Effect Copy while the source trait holds; the copy ends with the trait.
- [ ] A trait that grants itself, directly or through a chain, does not loop. Tested.
- [ ] Works for the player, an entity and `target: 'global'` where it applies. Settle tests on each case.
- [ ] A Link can override the new rows.
- [ ] The traits user doc describes the new rows.
- [ ] Changelog fragment written.
- [ ] Response carries the export-shape reminder.

For you: a trait that grants another trait and one that holds an Effect, toggled on and off in play.
