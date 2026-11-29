# 06: Entity Effects And Hidden

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Spec: `docs-internal/specs/effects/spec.md` (UI, Q7, Q13)

Model rationale: display work over the ledger ticket 01 built, plus one flag checked at every surface.

## What to build

An entity's panel lists its visible Effects the same way the Inventory tab lists the player's. An Effect can be marked Hidden: it still works, but no panel, log line or tooltip names it. An Effect on an entity that left the scene keeps running.

## Acceptance criteria

- [x] The editor has a Hidden switch per Effect. `EffectsEditor.test.tsx` > marks an Effect Hidden.
- [x] An entity's panel shows its visible Effects with time left. Frames `.scratch/frames/entity-effects-light.png` and `.scratch/frames/entity-effects-dark.png` at 1280 wide, and `.scratch/frames/entity-effects-mobile.png` at 375. `GameViewer.effects.test.tsx` > an entity's Effects (Inventory card, popup, tab in a world with no items); Playwright frames on `#dev?view=gameViewer&fixture=entityEffects&tab=inventory`.
- [x] A Hidden Effect appears in no panel, log line or tooltip; a test covers each surface. `GameViewer.effects.test.tsx` (list, card, popup, tooltip, item popup, undo tray, log at start and end); `effectSettle.test.ts` > a Hidden Effect; `settle.effects.test.ts` (trait diagnostics). Each filter fails its test when removed.
- [x] An Effect on an entity out of scene ends on time. `GameViewer.effects.test.tsx` > an Effect on an entity out of the scene.
- [x] Changelog fragment written. `docs-internal/changelog.d/effects-06.md`.


## Landed

**Not verified**
- None.

**For you**
- The entity card's Effects list: `.scratch/effects-06/frames/entity-effects-light.png`, `.scratch/effects-06/frames/entity-effects-dark.png` and `.scratch/effects-06/frames/entity-effects-mobile.png`.
- The Entity popup's Effects section: `.scratch/effects-06/frames/entity-effects-popup.png`. The popup shows no stats, so the section sits under the description and equipped items.
- The editor's **Hidden** checkbox and its hint: `#dev?modal=worldEditor&tab=items&subtab=worldEffects&fixture=items`.
