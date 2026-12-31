/**
 * The reader options of each kind of script box, built as its editor builds them, for a reader that walks every box of
 * a world with no editor open: Find All Uses and World Doctor.
 */

import { boxOwnerOf, codeBoxOwnerOf } from './codeBoxOwner';
import { heldRefOf, traitBoxSelf, type CodeBox, type CodeCardWorld, type CodeWorldLookup } from './codeWorldLookup';
import { openingNamesOf } from './openingNameCode';
import type { SurfaceAnalysisOptions } from './statCodeAnalysis';
import { cardWorldNames, statBoxAnalysisOptions } from './statCodeBoxOptions';
import {
  EFFECT_SCRIPT_SURFACE, ITEM_SCRIPT_SURFACE, scriptSurface, SKILL_SCRIPT_SURFACE, STAT_CODE_SURFACE, TRAIT_SCRIPT_SURFACE, WORLD_SCRIPT_SURFACE,
} from './statCodeSurface';
import type {
  CodeOwners, HeldScriptBox, StatCodeBox, TraitCodeBox, WorldScriptBox, WorldToolBox,
} from './statCodeTargets';
import { worldToolSurface } from './tools/worldToolSurface';
import { toolTimingOf } from './tools/worldTools';

const SURFACE_BY_HOME = { item: ITEM_SCRIPT_SURFACE, effect: EFFECT_SCRIPT_SURFACE, skill: SKILL_SCRIPT_SURFACE };

const heldEntry = (box: HeldScriptBox) => ('item' in box ? box.item : 'effect' in box ? box.effect : box.skill);

export function scriptBoxOptions(owners: CodeOwners, world: CodeCardWorld, lookupOf: (box: CodeBox) => CodeWorldLookup) {
  const openingNames = openingNamesOf({
    worldOpenings: world.worldOverview?.openings, entities: [...world.entities], locations: [...world.locations ?? []],
  });
  const names = { ...cardWorldNames(world), openingNames: [...openingNames] };
  return {
    // A world script's box reads with no `self` and no owner, as the Scripts tab reads it.
    world: (box: WorldScriptBox): SurfaceAnalysisOptions => statBoxAnalysisOptions(names, {
      selfName: '', surface: scriptSurface(WORLD_SCRIPT_SURFACE, box.timing),
      // A lookup takes a stat as `self`; a blank one stands in for the empty `self`.
      lookup: lookupOf({ owner: null, timing: box.timing, self: traitBoxSelf('', '') }),
    }),
    stat: (box: StatCodeBox): SurfaceAnalysisOptions => {
      const owner = codeBoxOwnerOf(boxOwnerOf(box, world.placeholders));
      const selfName = owners.codeName(box.stat.name);
      return statBoxAnalysisOptions(names, {
        selfName, surface: scriptSurface(STAT_CODE_SURFACE, box.timing),
        ...(owner && { owner: { kind: owner.kind, statNames: box.owner?.stats.map((stat) => owners.codeName(stat.name)) ?? [] } }),
        lookup: lookupOf({ owner, timing: box.timing, self: { ...box.stat, name: selfName } }),
      });
    },
    // A trait's box reads as its editor reads it: `self` is the trait, and a Blueprint trait's owner names go unchecked.
    trait: (box: TraitCodeBox): SurfaceAnalysisOptions => {
      const derived = boxOwnerOf(box, world.placeholders);
      const owner = codeBoxOwnerOf(derived);
      const selfName = owners.codeName(box.trait.name);
      return statBoxAnalysisOptions(names, {
        selfName, surface: scriptSurface(TRAIT_SCRIPT_SURFACE, box.timing),
        ...(owner && { owner: { kind: owner.kind, ...(derived.kind !== 'blueprintTrait' && { statNames: box.owner?.stats.map((stat) => owners.codeName(stat.name)) ?? [] }) } }),
        lookup: lookupOf({ owner, timing: box.timing, self: traitBoxSelf(box.trait.id, selfName), traitId: box.trait.id }),
      });
    },
    // A World Tool's box reads as its editor reads it: no `self` or owner, and `args` from its parameters.
    tool: (box: WorldToolBox): SurfaceAnalysisOptions => statBoxAnalysisOptions(names, {
      selfName: '', surface: worldToolSurface(box.tool.params, toolTimingOf(box.tool)),
      lookup: lookupOf({ owner: null, timing: box.timing, self: traitBoxSelf('', '') }),
    }),
    // An item's, Effect's or Skill's box reads as its editor reads it: no owner, and `self` the record.
    held: (box: HeldScriptBox): SurfaceAnalysisOptions => statBoxAnalysisOptions(names, {
      selfName: '', selfEntry: heldEntry(box), surface: scriptSurface(SURFACE_BY_HOME[box.home.kind], box.timing),
      lookup: lookupOf({ owner: null, timing: box.timing, self: traitBoxSelf('', ''), held: heldRefOf(box.home) }),
    }),
  };
}
