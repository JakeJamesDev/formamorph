import { settleTraitsWithItems } from '@/lib/inventory/settle';
import type { PlayReads } from '@/lib/playReads';
import type { PlaythroughStore } from '@/lib/playthroughState';
import type { GatedTraitResult, TraitRuntimeState, TraitWorld } from '@/lib/traitRuntime';
import type { ItemInstance, PersonaRef, Trait } from '@/types';
import type { SettleHistory } from '@/lib/useSettleOnSaveLoad';
import type { PlayContext } from './playContext';
import { playReadsFrom } from './playReadsFrom';
import type { RunControl } from './runControl';

/** What the load settle reads. */
export interface LoadSettleDeps {
  playStore: PlaythroughStore;
  play: PlayContext;
  run: Pick<RunControl, 'runningTurn'>;
}

/** The inputs of the settle after a loaded save, each read from the stores when the settle runs. */
export interface LoadSettleInputs {
  state: () => TraitRuntimeState;
  world: () => TraitWorld;
  nameOf: (trait: Trait) => string;
  history: () => SettleHistory;
  settle: (
    state: TraitRuntimeState, world: TraitWorld, nameOf: (trait: Trait) => string, previousPersona?: PersonaRef,
    instances?: readonly ItemInstance[],
  ) => GatedTraitResult;
  recordOwned: PlayReads['recordOwned'];
}

/** The settle's inputs over the stores. One set of reads serves every call while the store holds one state. */
export const loadSettleOver = (deps: LoadSettleDeps): LoadSettleInputs => {
  const { playStore, play, run } = deps;
  // One set of reads serves every call while neither the store nor the play inputs changed.
  let kept: { state: ReturnType<PlaythroughStore['getSnapshot']>; inputs: ReturnType<PlayContext['read']>; reads: PlayReads } | null = null;
  const reads = (): PlayReads => {
    const state = playStore.getSnapshot();
    const inputs = play.read();
    if (!kept || kept.state !== state || kept.inputs !== inputs) kept = { state, inputs, reads: playReadsFrom(state, play, run) };
    return kept.reads;
  };
  return {
    state: () => reads().traitState(),
    world: () => reads().gatedWorld(),
    nameOf: (trait) => reads().names().traitName(trait),
    history: () => ({ states: playStore.get('gameStates'), commit: playStore.setters.gameStates }),
    settle: (traits, world, nameOf, previousPersona, instances) => {
      const snapshot = playStore.getSnapshot();
      return settleTraitsWithItems(
        traits,
        {
          instances: instances ?? snapshot.itemInstances, runtimeItems: snapshot.runtimeItems, ledger: snapshot.itemEffects,
          modifiers: snapshot.modifiers, now: snapshot.effectTime ?? snapshot.gameTime, bodies: snapshot.bodies,
        },
        reads().settleWorldOf(world, nameOf, previousPersona),
      );
    },
    recordOwned: (owned) => reads().recordOwned(owned),
  };
};
