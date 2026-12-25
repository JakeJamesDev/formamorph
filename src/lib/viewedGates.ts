/**
 * Viewed Gates: what the gates of one turn read. Pure over that turn's state, so a past page and the current turn
 * differ only in the state they pass.
 */
import { daypartAt } from '@/lib/gameClock';
import { laterDiscovered } from '@/lib/ownedTraitsInPlay';
import type { GateMemo } from '@/lib/gateMemo';
import type { InPlayWorld } from '@/lib/inPlayWorld';
import {
  calendarOf, gatedWorldFrom, gateLibraryOf, gateReachIn, playOpeningOf, presentEntitiesUnderOf, traitEntitiesOf,
  type InPlayReadState, type InPlayWorldInput, type PlayState,
} from '@/lib/playReads';
import { resolvePersona } from '@/lib/persona';
import { refreshChosenTraits } from '@/lib/traitEffects';
import { traitGateInput, type TraitWorld } from '@/lib/traitRuntime';
import type { GateInput } from '@/lib/traitGates';
import type { Entity } from '@/types';

/** Every slice a gate can read. All keys are required, so no caller can leave one out. */
export type ViewedGateState = InPlayReadState & Pick<PlayState, 'appliedTraitValues'>;

export interface ViewedGates {
  gateInput: GateInput;
  world: TraitWorld;
  offStats: InPlayWorld['offStats'];
  inPlay: InPlayWorld;
}

export function viewedGatesOf(
  state: ViewedGateState, world: InPlayWorldInput, libraryPersona: Entity | null, gates: GateMemo | undefined,
): ViewedGates {
  // The evaluation says who is on and which stats are off. Its own gate input keeps both, so no reader takes it.
  const inPlay = gateReachIn(gates, state, world, libraryPersona).world;
  const { personaRef, ownedTraits, discoveredEntities } = state;
  const libraryEntities = libraryPersona ? [libraryPersona] : [];
  const { persona, cast } = resolvePersona(personaRef, inPlay.entities, libraryEntities);
  const gated = gatedWorldFrom({
    ref: personaRef, personaRef, world, traitGroups: world.traitGroups,
    daypart: daypartAt(state.gameTime, calendarOf(state.startHour)), weather: state.weather,
    opening: playOpeningOf(state.drawnOpening, discoveredEntities, libraryPersona, world),
    itemInstances: state.itemInstances, optionValues: state.worldOptionValues, offStats: inPlay.offStats,
    // Play's gates hold the characters met in play too, so their stats have an owner.
    entities: [...cast, ...inPlay.entitiesOn(laterDiscovered(discoveredEntities))], persona,
    presentEntitiesUnder: (ref) => presentEntitiesUnderOf(ref, inPlay.entities, libraryEntities),
    // Only names differ under pins, and no gate reads a name.
    traitEntities: traitEntitiesOf(inPlay.entities, personaRef, libraryPersona?.name, (entities) => entities),
    traitLibrary: inPlay.entitiesOn(gateLibraryOf(world, libraryPersona, discoveredEntities)),
    ownedTraits,
  });
  // The save froze each chosen trait as the world stood on turn 1; its gate is read from the world.
  const gateInput = traitGateInput({
    traits: refreshChosenTraits(state.globalTraits, world.traits), disabledTraitIds: state.disabledTraitIds, ownedTraits,
    appliedValues: state.appliedTraitValues, stats: state.globalStats, entityStats: state.entityStats,
  }, gated);
  return { gateInput, world: gated, offStats: inPlay.offStats, inPlay };
}
