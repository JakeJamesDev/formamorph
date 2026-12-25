import { avatarLookTraits, playedLook, type LookStats, type LookTraits } from '@/lib/avatarLook';
import { activeUnderTraits } from '@/lib/playScene';
import type { PlayReads, PlayState, PlayWorld } from '@/lib/playReads';
import { resolveStatNames } from '@/lib/resolveWorldNames';
import { statsInTreeOrder } from '@/lib/statGroupTree';
import { activeStatEnabled, inAuthoredOrder, refreshChosenTraits, statsOffFor, traitOrderIndex } from '@/lib/traitEffects';
import { traitForceScope } from '@/lib/traitRuntime';
import { worldWithRecords } from '@/lib/ownedTraitState';
import { traitSourcesOn } from '@/lib/bodySources';

/** What the Avatars read for the turn on screen: the played look, and each entity's own switches and traits by id. */
export interface ViewedLook {
  player: LookStats;
  entityStatEnabled: Readonly<Record<string, Record<string, boolean>>>;
  entityLookTraits: Readonly<Record<string, LookTraits>>;
}

/**
 * The look of the turn on screen, from the store state with its viewed slices in place (`viewed`) and the live
 * reads (`live`) that the trait world is gated under. Pure, so a store write can derive it before any render.
 */
export function viewedLookOf(live: PlayReads, viewed: PlayReads, state: PlayState, world: PlayWorld): ViewedLook {
  // Names, and who is played, read as the live game has them, as the render-time derivation did.
  const names = live.names();
  const traits = names.traits(world.traits);
  const viewStats = resolveStatNames(state.globalStats, names.text);
  const chosen = refreshChosenTraits(state.globalTraits, traits);
  const statsOff = viewed.inPlay().offStats;
  const traitOrder = traitOrderIndex(world.traits, world.traitGroups);
  const activeStats = activeUnderTraits(viewStats, chosen, state.disabledTraitIds, traitOrder, statsOffFor(statsOff, null)).activeStats;
  const scope = traitForceScope({
    traits: chosen, disabledTraitIds: state.disabledTraitIds, ownedTraits: state.ownedTraits, entityStats: state.entityStats,
  }, worldWithRecords(live.gatedWorld(), state.ownedTraits));
  const lookTraits = avatarLookTraits({ ...scope, global: inAuthoredOrder(scope.global, traitOrder) }, traitSourcesOn(state.bodies.sourcesOn ?? []));
  const authored = statsInTreeOrder(world.statGroups, resolveStatNames(world.playStats, names.text));
  const owners = live.playedEntities().map((entity) => {
    const held = state.entityStats[entity.id] ?? [];
    return {
      id: entity.id, held,
      authored: statsInTreeOrder(entity.statGroups ?? [], entity.stats ?? []),
      enabled: activeStatEnabled(held, statsOffFor(statsOff, entity.id)),
    };
  });
  // Authored stats anchor the slider scale, so a max the AI raised grows the slider rather than shrinking it.
  // The traits in force already chose the global stats, so each one is on whatever its authored flag says.
  const enabled = Object.fromEntries(activeStats.map((s) => [s.id, true]));
  const player: LookStats = { ...playedLook({ stats: activeStats, authored, enabled }, owners), traits: lookTraits.player };
  const entityStatEnabled = Object.fromEntries(Object.entries(state.entityStats)
    .map(([id, held]) => [id, activeStatEnabled(held, statsOffFor(statsOff, id))]));
  return { player, entityStatEnabled, entityLookTraits: lookTraits.owners };
}
