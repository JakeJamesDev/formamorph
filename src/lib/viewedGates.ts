/**
 * Viewed Gates: what the gates of one turn read. Pure over that turn's state, so a past page and the current turn
 * differ only in the state they pass.
 */
import { daypartAt } from '@/lib/gameClock';
import { laterDiscovered } from '@/lib/ownedTraitsInPlay';
import type { GateMemo } from '@/lib/gateMemo';
import type { InPlayWorld } from '@/lib/inPlayWorld';
import {
  calendarOf, gatedWorldFrom, gateReachIn, playCastOf, playOpeningOf,
  type InPlayReadState, type InPlayWorldInput, type OwnedTraitWorld, type PlayNames, type PlayState,
} from '@/lib/playReads';
import { resolveStatNames } from '@/lib/resolveWorldNames';
import { withPart } from '@/lib/scope';
import { refreshChosenTraits } from '@/lib/traitEffects';
import { traitGateInput, type TraitRuntimeState, type TraitWorld } from '@/lib/traitRuntime';
import { gateStates, type GateInput, type GateStates } from '@/lib/traitGates';
import type { Entity } from '@/types';

/** Every slice a gate can read. All keys are required, so no caller can leave one out. */
export type ViewedGateState = InPlayReadState & Pick<PlayState, 'appliedTraitValues'>;

export interface ViewedGates {
  gateInput: GateInput;
  world: OwnedTraitWorld;
  /** The turn's trait state, which `gateInput` was built from over `world`. */
  traitState: TraitRuntimeState;
  offStats: InPlayWorld['offStats'];
  inPlay: InPlayWorld;
}

/** Names as authored, for a reader that shows none. */
const AS_AUTHORED: PlayNames = {
  cast: (list) => list, entities: (list) => list, ownedTraits: (list) => list, traits: (list) => list,
  traitGroups: (list) => list, traitName: (trait) => trait.name, text: (text) => text,
};

/** `names` resolves what the lock lines show, under today's pins; no gate reads a name. */
export function viewedGatesOf(
  state: ViewedGateState, world: InPlayWorldInput, libraryPersona: Entity | null, gates: GateMemo | undefined,
  names: PlayNames = AS_AUTHORED,
): ViewedGates {
  // The evaluation says who is on and which stats are off. Its own gate input keeps both, so no reader takes it.
  const inPlay = gateReachIn(gates, state, world, libraryPersona).world;
  const { personaRef, ownedTraits, discoveredEntities } = state;
  const cast = playCastOf(state, world, libraryPersona, names, inPlay);
  const gated = gatedWorldFrom({
    ref: personaRef, personaRef, world: { traits: names.traits(world.traits), items: world.items, options: world.options },
    traitGroups: names.traitGroups(world.traitGroups),
    daypart: daypartAt(state.gameTime, calendarOf(state.startHour)), weather: state.weather,
    opening: playOpeningOf(state.drawnOpening, discoveredEntities, libraryPersona, world),
    itemInstances: state.itemInstances, optionValues: state.worldOptionValues, offStats: inPlay.offStats,
    // Play's gates hold the characters met in play too, so their stats have an owner.
    entities: [...cast.entities, ...names.entities(inPlay.entitiesOn(laterDiscovered(discoveredEntities)))],
    persona: cast.persona, presentEntitiesUnder: cast.presentEntitiesUnder,
    traitEntities: cast.traitEntities, traitLibrary: cast.traitLibrary, ownedTraits,
  });
  const traitState: TraitRuntimeState = {
    // The save froze each chosen trait as the world stood on turn 1; its gate is read from the world.
    traits: refreshChosenTraits(state.globalTraits, gated.traits), disabledTraitIds: state.disabledTraitIds, ownedTraits,
    appliedValues: state.appliedTraitValues, stats: resolveStatNames(state.globalStats, names.text), entityStats: state.entityStats,
  };
  return { gateInput: traitGateInput(traitState, gated), world: gated, traitState, offStats: inPlay.offStats, inPlay };
}

/** The owner nodes a panel lists today, and their entities. */
export interface ListedOwners {
  owners: OwnedTraitWorld['owners'];
  entities: readonly Entity[];
}

/**
 * The turn's gates for a panel that lists today's cast. A listed owner who was off at that turn keeps the locks on
 * their own rows; the others' Conditions that read them still fail. `world` holds every listed owner.
 */
export function listedGatesOf(view: ViewedGates, listed: ListedOwners): { world: TraitWorld; states: GateStates } {
  const onThen = new Set(view.world.owners.map((owner) => owner.id));
  const offThen = listed.owners.filter((owner) => !onThen.has(owner.id));
  const worldWith = (added: ListedOwners['owners']): OwnedTraitWorld => {
    const ids = new Set(added.map((owner) => owner.id));
    return {
      ...view.world, owners: [...view.world.owners, ...added],
      entities: [...view.world.entities, ...listed.entities.filter((entity) => ids.has(entity.id))],
    };
  };
  // Each is added alone, so one who was off never reads another as on.
  const states = offThen.reduce((all, owner) => {
    const own = gateStates(traitGateInput(view.traitState, worldWith([owner])), 'ui').owners[owner.id];
    return own ? withPart(all, owner.id, own) : all;
  }, gateStates(view.gateInput, 'ui'));
  return { world: offThen.length ? worldWith(offThen) : view.world, states };
}
