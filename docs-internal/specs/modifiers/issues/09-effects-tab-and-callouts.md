# 09: Effects Tab and Callouts

Status: ready-for-human
Blocked by: 08
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Spec: `docs-internal/specs/modifiers/spec.md` (Player display)

Model rationale: wires two approved patterns into player and entity panels and the apply flow.

## What to build

A new Effects tab lists held named Effects with description, time left and copies. Plain Modifiers and Hidden Effects do not appear. Inventory no longer shows Effects. When an Effect or Modifier applies, the touched panel shows a short callout naming the cause and the change. Entity panels and the entity modal get the same tab and callouts.

## Acceptance criteria

- [x] The Effects tab and the callout use ticket 11's approved components, wired to real data. `EffectsTab`/`EffectRows` read `effectRowsOf`; `StatRow`'s `callout` reads the host in `modifierCallouts.ts`; `e2e/effects-tab.spec.ts` in the real game.
- [x] The Effects tab lists named Effects only, with name, description, time left and copies; an Effect that touches no panel appears there. `modifierBreakdown.effectRows.test.ts` (Hidden Effects and plain rows out; "Omen" with no rows listed); `GamePanels.effects.test.tsx`.
- [x] Each Effects tab row's collapsed changes list comes from a `changes` list in the view-model: stat amounts summed over copies and scaled by power, traits granted, Body set. `effectRows` tests (Poison at power 2 plus 1 → -6; trait once; Body); panel expand test.
- [x] Inventory shows no Effects, for the player and entities. `GamePanels.effects.test.tsx` "shows no Effects in Inventory"; e2e asserts no Effects list after a use.
- [x] Applying an item, Effect or script change shows a callout on the touched panel naming the cause; hidden sources follow the breakdown's naming. `modifierCallouts.test.ts` (Effect, held item, Hidden Effect → Unknown source, script owner, world-level script unnamed, no Narration/Regen/ends); e2e: a Healing Tonic used in play calls out on Vigor.
- [x] Every screen and modal touched has a dev-route entry. `gameViewer` tab `effects` (`devRouter.test.ts`); the entity popup's route is unchanged.
- [x] Frames `.scratch/frames/effects-tab-light.png`, `.scratch/frames/effects-tab-dark.png` and `.scratch/frames/stat-callout-light.png` at 1280 wide. Written by `e2e/effects-tab.spec.ts`.
- [x] Changelog fragment written. `docs-internal/changelog.d/modifiers-09.md`.

For you: the callout's timing and noise level during a few turns of play with potions and an Effect-applying script.

## Landed

**Not verified**

- GameViewer's commit points (inventory pass, script landings, trait settles) announce callouts by inspection; only the panel Use path runs end to end (e2e). The turn's own script runs are not driven in a test.
- An entity's Effect name or description that reads the Entity Name resolves against that entity by inspection (`useEntityTextResolver`); no test sets such a placeholder.

**For you**

- For you: the callout's timing and noise level during a few turns of play with potions and an Effect-applying script. Frame: `.scratch/modifiers-09/frames/stat-callout-light.png`.
- The Effects tab in play, for you and a companion. Frames: `.scratch/modifiers-09/frames/effects-tab-light.png`, `effects-tab-dark.png`.
- A potion used from Inventory calls out when you switch to Stats within 4 s (spec session ruling B on ruling 6). Check that this reads well.
- Timed plain item rows (a potion row with a duration, not a named Effect) no longer list anywhere but the stat breakdown, as the spec rules. Earlier unreleased changelog entries under Effects still say the Inventory tab lists Effects; close-spec or the release should reword them.
