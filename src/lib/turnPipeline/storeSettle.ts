/**
 * The item, Effect and Body settle over the store (Q9): each call settles over the state its land step reads and
 * writes the result into that step, so the next step reads it with no render between.
 */
import { settleInventory, type ItemScriptEvent, type ItemUse } from '@/lib/inventory';
import type { InventorySettleResult } from '@/lib/inventory/settle';
import { sumDeltas } from '@/lib/statChanges';
import { deltasAdded } from '@/lib/statDeltaState';
import type { EffectCodeWrite } from '@/lib/modifierSettle';
import { withOwnedRecorded, type RecordOwned } from '@/lib/ownedTraitState';
import type { PlaythroughState } from '@/lib/playthroughState';
import type { PlayState } from '@/lib/playReads';
import type { SliceAccess } from '@/lib/sliceStore';
import type { CascadeReason } from '@/lib/cascadeReason';
import type { GatedTraitResult, TraitRuntimeState, TraitWorld } from '@/lib/traitRuntime';
import type { BodyPick, ItemInstance } from '@/types';
import type { LandStep } from './landTarget';
import type { LandReads, PlayEffects } from './playEffects';

/** A commit of Item Instances: the settle's automatic unequips, and the trait states the switch scripts fire over. */
export interface ItemCommit {
  events: readonly ItemScriptEvent[];
  from: TraitRuntimeState;
  to: TraitRuntimeState;
  /** The world `to` holds under. */
  world: TraitWorld;
}

/** Writes `next`'s slices, its owned traits recorded. */
export function writeTraitState(step: SliceAccess<PlaythroughState>, recordOwned: RecordOwned, next: TraitRuntimeState): void {
  const recorded = withOwnedRecorded(next, recordOwned);
  step.set('globalStats', recorded.stats);
  step.set('globalTraits', recorded.traits);
  step.set('disabledTraitIds', recorded.disabledTraitIds);
  step.set('appliedTraitValues', recorded.appliedValues);
  step.set('cascadeOffTraitIds', recorded.cascadeOffTraitIds ?? {});
  step.set('ownedTraits', recorded.ownedTraits ?? {});
  step.set('entityStats', recorded.entityStats ?? {});
}

/** The story time a settle over `state` reads. */
export const settleNow = (state: PlayState) => state.effectTime ?? state.gameTime;

/** `instances` settled over `live` (absent ⇒ the step's trait state) and written, `previous` naming the items whose
 *  grants leave. The caller fires the switch scripts the commit settled. */
export function commitItemInstances(
  step: LandStep, reads: LandReads, effects: PlayEffects,
  instances: readonly ItemInstance[], previous: readonly ItemInstance[], lines: readonly string[], itemUses: readonly ItemUse[],
  live: TraitRuntimeState = reads.traitState(), baseWrites?: Record<string, BodyPick>, chainOff?: readonly ItemInstance[],
  effectWrites?: readonly EffectCodeWrite[], keepMisfits?: boolean, because: CascadeReason = { kind: 'itemChange' },
): ItemCommit {
  const world = reads.gatedWorld();
  const held = reads.liveItems();
  const settled = settleInventory(
    {
      instances, runtimeItems: step.state.runtimeItems, previous, traits: live, ledger: held.effects, modifiers: held.modifierCopies, itemUses,
      now: settleNow(step.state), bodies: held.bodies,
      ...(baseWrites && { baseWrites }), ...(chainOff && { chainOff }), ...(effectWrites && { effectWrites }),
    },
    { ...reads.settleWorldOf(world), keepMisfits },
  );
  if (settled.traits !== live) writeTraitState(step, reads.recordOwned, settled.traits);
  step.set('itemInstances', [...settled.instances]);
  step.set('itemEffects', settled.ledger);
  step.set('modifiers', settled.modifiers);
  step.set('bodies', settled.bodies);
  for (const line of [...lines, ...settled.log, ...settled.bodyLog]) effects.log(line);
  effects.callouts(settled.changes);
  step.set('traitCascade', settled.cascadeNames.length ? { off: settled.cascadeNames, because } : null);
  return { events: settled.events, from: live, to: settled.traits, world };
}

/** Writes a turn-end settle that lands ahead of the stat deltas. `moved` is what it did to the global stats, which joins
 *  the turn's held bar deltas as the runs before the AI do. */
export function writeHeldSettle(
  step: LandStep, reads: LandReads, settled: Pick<InventorySettleResult, 'traits' | 'instances' | 'ledger' | 'modifiers' | 'bodies'>,
  moved: Record<string, number>,
): void {
  step.set('statDeltas', (prev) => deltasAdded(prev, null, moved));
  step.set('beforeBoxShare', (prev) => sumDeltas(prev, moved));
  writeTraitState(step, reads.recordOwned, settled.traits);
  step.set('itemInstances', [...settled.instances]);
  step.set('itemEffects', settled.ledger);
  step.set('modifiers', settled.modifiers);
  step.set('bodies', settled.bodies);
}

/** The live Item Instances and traits of `state` settled with the base Bodies a script wrote; null when nothing moved. */
export function settleLive(
  state: PlayState, reads: LandReads, baseWrites?: Record<string, BodyPick>,
): { result: GatedTraitResult; from: TraitRuntimeState; world: TraitWorld } | null {
  const live = reads.traitState();
  const held = reads.liveItems();
  const world = reads.gatedWorld();
  const settled = settleInventory(
    {
      instances: held.instances, runtimeItems: state.runtimeItems, traits: live, ledger: held.effects, modifiers: held.modifierCopies,
      now: settleNow(state), bodies: held.bodies, ...(baseWrites && { baseWrites }),
    },
    reads.settleWorldOf(world),
  );
  const moved = settled.instances !== held.instances || JSON.stringify(settled.ledger) !== JSON.stringify(held.effects ?? {})
    || JSON.stringify(settled.modifiers) !== JSON.stringify(held.modifierCopies ?? {}) || JSON.stringify(settled.bodies) !== JSON.stringify(held.bodies)
    || settled.bodyLog.length > 0;
  if (settled.traits === live && !moved) return null;
  const result: GatedTraitResult = {
    state: settled.traits, log: settled.log, cascade: settled.cascade, cascadeNames: settled.cascadeNames,
    items: {
      instances: settled.instances, ledger: settled.ledger, modifiers: settled.modifiers, bodies: settled.bodies, bodyLog: settled.bodyLog,
      bodyUnequipped: settled.bodyUnequipped, events: settled.events, changes: settled.changes,
    },
  };
  return { result, from: live, world };
}

/** Writes a settle's items, when it ran the inventory settle. */
export function writeSettledItems(step: LandStep, result: GatedTraitResult): void {
  if (!result.items) return;
  if (result.items.instances !== step.state.itemInstances) step.set('itemInstances', [...result.items.instances]);
  step.set('itemEffects', result.items.ledger);
  step.set('modifiers', result.items.modifiers);
  step.set('bodies', result.items.bodies);
}

/** Writes a settle's trait state and items, and reports its log lines and callouts. */
export function commitSettled(step: LandStep, reads: LandReads, effects: PlayEffects, result: GatedTraitResult, from: TraitRuntimeState): void {
  if (result.state !== from) writeTraitState(step, reads.recordOwned, result.state);
  writeSettledItems(step, result);
  for (const line of [...result.log, ...(result.items?.bodyLog ?? [])]) effects.log(line);
  effects.callouts(result.items?.changes ?? []);
}

/** Writes a trait and item settle with its banner; hands back the item events it settled, which the caller fires.
 *  `from` is the trait state the settle started from: an unchanged one writes no trait slice. */
export function commitGatedTraits(
  step: LandStep, reads: LandReads, effects: PlayEffects, result: GatedTraitResult, because: CascadeReason, from: TraitRuntimeState,
): readonly ItemScriptEvent[] {
  commitSettled(step, reads, effects, result, from);
  step.set('traitCascade', result.cascadeNames.length ? { off: result.cascadeNames, because } : null);
  return result.items?.events ?? [];
}
