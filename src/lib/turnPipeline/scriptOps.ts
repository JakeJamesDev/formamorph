/** The inventory writes and stat events a run lands. It takes only types from the turn pipeline, so both halves of
 *  the Script Landing import it. */
import { randomUUID } from '@/lib/uuid';
import { applyInventoryOps, bodyPicksInPlay, equipRequirement, type InventoryOp } from '@/lib/inventory';
import { effectLog, type EffectEvent } from '@/lib/modifierSettle';
import type { TraitRuntimeState, TraitWorld } from '@/lib/traitRuntime';
import type { BodyPick, ItemInstance, WeatherKind, WorldOptionValues } from '@/types';
import type { HeldItems, InventoryOpsReads, QuietReplay } from './scriptLanding';
import type { PlayEffects } from './playEffects';

/** `world` with its gates reading the `items`, Option values and weather a run holds. */
export const worldHolding = (
  world: TraitWorld, items: HeldItems | undefined, optionValues?: WorldOptionValues, weather?: WeatherKind,
): TraitWorld => (items || optionValues || weather ? {
  ...world, ...(items && { itemInstances: items.instances }), ...(optionValues && { optionValues }), ...(weather && { weather }),
} : world);

/** Script inventory writes through the Inventory module, checked against `over`, else the live state, and the
 *  Bodies in force under it with `baseWrites` on top (Q41, Q58). The render's Bodies can be behind a write.
 *  A chain's write gates under `gate`, its Gate World. */
export function applyScriptOps(
  at: InventoryOpsReads, instances: readonly ItemInstance[], ops: readonly InventoryOp[], over: TraitRuntimeState = at.liveTraits(),
  replay?: Pick<QuietReplay, 'items' | 'optionValues'>, baseWrites?: Record<string, BodyPick>, gate?: TraitWorld,
) {
  const { effects, modifierCopies: copies, bodies: heldBodies } = replay?.items ?? at.liveItems();
  const gateWorld = gate ?? worldHolding(at.gatedWorld(), replay?.items, replay?.optionValues);
  return applyInventoryOps(instances, ops, {
    world: {
      ...at.world, modifierPicks: bodyPicksInPlay(heldBodies, over, gateWorld, { items: at.items, effects: at.effects }),
      basePicks: { ...heldBodies.base, ...baseWrites },
    },
    source: 'script', newId: randomUUID, persona: at.persona, runtimeItems: at.liveRuntimeItems(),
    requirement: equipRequirement({ traits: over, ledger: effects, modifiers: copies, now: at.gameTime }, at.settleWorldOf(gateWorld)),
  });
}

/** The log lines and callouts of a run's stat events. */
export function landStatEvents(port: Pick<PlayEffects, 'log' | 'callouts'>, events: readonly EffectEvent[] | undefined, resolvePH: (text: string) => string): void {
  for (const line of effectLog({ events: events ?? [], playerDiagnostics: [] }, resolvePH)) port.log(line);
  port.callouts(events ?? []);
}
