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
import { traitGateInput, type TraitRuntimeState } from '@/lib/traitRuntime';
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

export interface ListedReads {
  /** The turn's world with every listed owner in it, for what no gate decides. */
  listedWorld: OwnedTraitWorld;
  /** The turn's world and gate input for every row but an off owner's own. */
  gateWorld: OwnedTraitWorld;
  gateInput: GateInput;
  /** The listed owners who were off at that turn. */
  offThen: ListedOwners['owners'];
  /** The gate input the Conditions on `ownerId`'s own rows read. */
  inputOf: (ownerId: string) => GateInput;
}

/**
 * The turn's gates for a panel that lists today's cast. A listed owner who was off at that turn reads themselves on
 * their own rows; the others' Conditions that read them still fail, and name them.
 */
export function listedReadsOf(view: ViewedGates, listed: ListedOwners): ListedReads {
  const onThen = new Set(view.world.owners.map((owner) => owner.id));
  const offThen = listed.owners.filter((owner) => !onThen.has(owner.id));
  const named: OwnedTraitWorld = {
    // An entity with no traits is no owner, so it is known by its name alone.
    ...view.world, knownOwners: [...listed.entities.map(({ id, name }) => ({ id, name, traits: [], groups: [] })), ...listed.owners],
  };
  const gateInput = traitGateInput(view.traitState, named);
  const entitiesThen = new Set(view.world.entities.map((entity) => entity.id));
  const worldWith = (added: ListedOwners['owners'], ids: readonly string[] = added.map((owner) => owner.id)): OwnedTraitWorld => ({
    ...named, owners: [...named.owners, ...added],
    entities: [...named.entities, ...listed.entities.filter((entity) => ids.includes(entity.id) && !entitiesThen.has(entity.id))],
  });
  return {
    listedWorld: offThen.length ? worldWith(offThen) : named,
    gateWorld: named,
    gateInput,
    offThen,
    // Each is added alone, so one who was off never reads another as on.
    inputOf: (ownerId) => {
      const owner = offThen.find((one) => one.id === ownerId);
      // A listed entity with no traits is no owner, and reads itself all the same.
      const wasOff = owner || (!entitiesThen.has(ownerId) && listed.entities.some((entity) => entity.id === ownerId));
      return wasOff ? traitGateInput(view.traitState, worldWith(owner ? [owner] : [], [ownerId])) : gateInput;
    },
  };
}

/** {@link listedReadsOf} as the lock lines take it, with every listed owner's states. */
export function listedGatesOf(view: ViewedGates, listed: ListedOwners): Pick<ListedReads, 'listedWorld' | 'gateWorld'> & { states: GateStates } {
  const { listedWorld, gateWorld, offThen, gateInput, inputOf } = listedReadsOf(view, listed);
  const states = offThen.reduce((all, owner) => {
    const own = gateStates(inputOf(owner.id), 'ui').owners[owner.id];
    return own ? withPart(all, owner.id, own) : all;
  }, gateStates(gateInput, 'ui'));
  return { listedWorld, gateWorld, states };
}
