# 04: Trait Modifiers Tab

Status: ready-for-agent
Blocked by: 01, 03
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium

Model rationale: plugs ticket 01's sentence row into the trait panel.

## What to build

A trait panel's Stats tab becomes Modifiers, with the TrendingUpDown icon. Its rows read as ticket 01's sentences with no When token and a capitalized verb ("Modify Vigor by +2."). "Add a modifier…" opens the kind list directly. The trait list stays limited to the owner's tree, and no row shows a duration.

## Acceptance criteria

- [ ] The tab reads Modifiers with the TrendingUpDown icon; old deep links, dev-routes and search still open it.
- [ ] Each kind reads as a sentence with no When token; "Add a modifier…" opens the kinds directly.
- [ ] The trait token lists only the owner's tree on an entity's trait, and every owner on a world trait.
- [ ] Trait rows tests cover the above, with a guard proved to bite.
- [ ] The old boxed rows editor (`ModifierRowsEditor`), which ticket 01 left only for the trait panel, is deleted with its tests moved to the sentence form.
- [ ] World-Editor-Traits follows.
- [ ] Changelog fragment written.
