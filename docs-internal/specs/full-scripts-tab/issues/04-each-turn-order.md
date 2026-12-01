# 04: Each Turn Order

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Model rationale: changes the order of Effect ticks in the turn commit, where Effect Copies, stacking and per-source chains meet.

## What to build

An author drags an Effect's Each Turn script above another in the Each Turn view, and each entity then ticks its Effects in that order (Q7). Copies of one Effect stay together. With no `order`, ticks run in today's order.

## Acceptance criteria

- [ ] In Each Turn, a drag writes `order` across the Effects' Each Turn scripts, as one undo Step.
- [ ] The turn commit's Effect ticks for one holder sort by their Effect's Each Turn `order`, stable, with today's order as the tiebreak.
- [ ] Copies of one Effect (Stack mode, per-source chains) stay together in the sort.
- [ ] Holders keep their own order; the sort never moves a tick to another holder.
- [ ] A world without `order` on Effect Scripts ticks exactly as before.
- [ ] Turn commit and bench tests cover each line above, and the sort guard is proved to bite.
- [ ] World-Editor-Effects and Scripts-Reference mention Each Turn order.
- [ ] Changelog fragment written.

Export shape: Effect Scripts start to carry `order` after a drag. Additive; remind the user in the landing.

For you: a poison and a regeneration Effect on one entity, ordered both ways, in a short play.
