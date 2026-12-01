# 04: Each Turn Order

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Model rationale: changes the order of Effect ticks in the turn commit, where Effect Copies, stacking and per-source chains meet.

## What to build

An author drags an Effect's Each Turn script above another in the Each Turn view, and each entity then ticks its Effects in that order (Q7). Copies of one Effect stay together. With no `order`, ticks run in today's order.

## Acceptance criteria

- [x] In Each Turn, a drag writes `order` across the Effects' Each Turn scripts, as one undo Step. Bench: "moves an Effect’s scripts as one block above another Effect, writes order on every row, and undoes in one step", plus the below-move, in-Effect and blank-Effect cases.
- [x] The turn commit's Effect ticks for one holder sort by their Effect's Each Turn `order`, stable, with today's order as the tiebreak. computeTurnCommit "in Each Turn order (Q7)" cases.
- [x] Copies of one Effect (Stack mode, per-source chains) stay together in the sort. Same suite: interleaved Bleed copies group once ordered (T04-4: through the sort only).
- [x] Holders keep their own order; the sort never moves a tick to another holder. Same suite: hero before Mira in every case.
- [x] A world without `order` on Effect Scripts ticks exactly as before. "keeps the ledger order exactly when no Effect script has an order"; the existing Each Turn cases pass unchanged.
- [x] Turn commit and bench tests cover each line above, and the sort guard is proved to bite. With the tick sort, the in-tick order and the block move each reverted, 4 tests failed; restored, all pass.
- [x] World-Editor-Effects and Scripts-Reference mention Each Turn order. Also one sentence in ScriptsGuide's review steps.
- [x] Changelog fragment written. `docs-internal/changelog.d/full-scripts-tab-04.md`.

Export shape: Effect Scripts start to carry `order` after a drag. Additive; remind the user in the landing.

For you: a poison and a regeneration Effect on one entity, ordered both ways, in a short play.

## Landed

**Not verified**
- None. No live drag in the browser: jsdom drives the adapter's drop, as the earlier Scripts tab tickets do.

**For you**
- For you: a poison and a regeneration Effect on one entity, ordered both ways, in a short play.
- World Editor › Scripts › Each Turn: drag a row of an Effect with two scripts onto another Effect's row; both of its rows move as one block.
