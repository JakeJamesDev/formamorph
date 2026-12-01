# 04: Trait Modifiers Tab

Status: ready-for-human
Blocked by: 01, 03
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium

Model rationale: plugs ticket 01's sentence row into the trait panel.

## What to build

A trait panel's Stats tab becomes Modifiers, with the TrendingUpDown icon. Its rows read as ticket 01's sentences with no When token and a capitalized verb ("Modify Vigor by +2."). "Add a modifier…" opens the kind list directly. The trait list stays limited to the owner's tree, and no row shows a duration.

## Acceptance criteria

- [x] The tab reads Modifiers with the TrendingUpDown icon; old deep links, dev-routes and search still open it. DOM read (tab label, `lucide-trending-up-down`); the value stays `stats`; `traitNavigation`, `traitBodyRowReveal` and `devRouter` tests.
- [x] Each kind reads as a sentence with no When token; "Add a modifier…" opens the kinds directly. `TraitModifiersField.test.tsx`; frame `.scratch/modifier-sentences-04/frames/trait-modifiers.png`.
- [x] The trait token lists only the owner's tree on an entity's trait, and every owner on a world trait. `TraitModifiersField.test.tsx`.
- [x] Trait rows tests cover the above, with a guard proved to bite. Without `traitOwnerId`, the owner's-tree test failed.
- [x] The old boxed rows editor (`ModifierRowsEditor`), which ticket 01 left only for the trait panel, is deleted with its tests moved to the sentence form. Both files are deleted.
- [x] World-Editor-Traits follows. Doc diff.
- [x] Changelog fragment written. `docs-internal/changelog.d/modifier-sentences-04.md`.

## Landed

**Not verified**

- Nothing. Token popovers were checked in jsdom only, not clicked in the preview.

**For you**

- Read a trait's **Modifiers** tab in the World Editor, and change one token of each kind.
- In `docs/Changelog.md` under In Progress, two older entries still say a trait's rows are on its Stats tab. Fix them at spec close.
