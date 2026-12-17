/**
 * The Inventory pass (Q53): a turn's item operations through the validator and the inventory settle, landed on the
 * store before the stat deltas. It reads the store through the play reads; the log, callouts and switch runs are effects.
 */
import { applyInventoryPass, bodyPicksInPlay, equipRequirement, passOwners, settleInventory, type ItemScriptEvent } from '@/lib/inventory';
import { inventoryOwnersIn } from '@/lib/chipValues/liveScene';
import { activeStatEnabled, enabledStats, statsOffFor, type StatGatesOff } from '@/lib/traitEffects';
import { appliedStatDeltas, sumDeltas } from '@/lib/statChanges';
import { deltasAdded } from '@/lib/statDeltaState';
import { resolveStatNames } from '@/lib/resolveWorldNames';
import { playedNames } from '@/lib/persona';
import type { PlayReads, PlayState, PlayWorld } from '@/lib/playReads';
import type { TraitRuntimeState, TraitWorld } from '@/lib/traitRuntime';
import type { ActionTotals } from '@/lib/statCodeTurn';
import type { TurnStatGates } from '@/lib/statGates';
import type { ToldAction } from '@/lib/actionList';
import type { TurnStory } from '@/lib/currency/storyPrice';
import type { FollowerState } from '@/lib/entityFollowing';
import { codeStateOf, codeStateOver, type HeldItems, type TurnCodeState } from './scriptLanding';
import { sameInstances } from './scriptLandingBetweenTurns';
import { settleNow, writeTraitState } from './storeSettle';
import type { LandTarget } from './landTarget';
import type { PlayEffects } from './playEffects';
import type { GameLocation, InventoryOwner, InventoryPassOp, PlayerStat, RuntimeItem } from '@/types';

/** What an Inventory pass applies over. */
export type InventoryPassFrom = HeldItems & { runtimeItems: readonly RuntimeItem[] };

/** The pass's effects outside the playthrough. */
export interface InventoryPassEffects extends Pick<PlayEffects, 'log' | 'callouts'> {
  /** An app line with no story time: a diagnostic of the validator. */
  systemLog(line: string): void;
  /** The switch runs of the traits the settle turned on or off. */
  switchRuns(before: TraitRuntimeState, after: TraitRuntimeState, world: TraitWorld, totals: ActionTotals): void;
}

/** What the pass reads beside the store. */
export interface InventoryPassInputs {
  /** The stranger aliases the turn handed out, which a stored owner matches by too (Q18). */
  strangerAliases(): Readonly<Record<string, string>>;
  newId(): string;
}

/** The pass over `target`. `readsOf` gives the play reads over a state. */
export function inventoryPassOf(
  target: LandTarget, readsOf: (state: PlayState) => PlayReads, world: Pick<PlayWorld, 'items' | 'effects' | 'currencies' | 'placements' | 'traits'>,
  inputs: InventoryPassInputs, port: InventoryPassEffects,
) {
  const reads = () => readsOf(target.state());

  /** Q62: the owners at `location` after the turn's moves (live positions when none are given), and who the turn discovered. */
  const ownersAt = (location: GameLocation | null, discovered: readonly InventoryOwner[], standings?: FollowerState): InventoryOwner[] =>
    inventoryOwnersIn(reads().chipScene(location, null), location, discovered, standings);

  /**
   * The operations through the validator and the inventory settle, with nothing committed. `owners` are the entities
   * present (Q62); `from` holds what it applies over, under `gated`'s gates. A re-roll's payments read the turn's Stat
   * Enabled `gates` (Q40). Absent, the player's read the live gates and an entity's the `sent` ones (Q36). `moved` is
   * what the pass left, null when nothing moved. Answers null with no operations.
   */
  const over = (
    ops: readonly InventoryPassOp[], location: GameLocation | null, owners: readonly InventoryOwner[], base: TurnCodeState | null,
    from: InventoryPassFrom, gated?: TraitWorld, told: readonly ToldAction[] = [], gates?: TurnStatGates, story?: TurnStory,
    sent?: StatGatesOff,
  ) => {
    if (!ops.length) return null;
    const r = reads();
    const gatedNow = gated ?? r.gatedWorld();
    const traitsBefore = codeStateOver(base, r.traitState(), r.names().traits(world.traits));
    const settleWorld = r.settleWorldOf(gatedNow);
    const entityStatsBefore = traitsBefore.entityStats ?? {};
    const entityGates = gates?.sent ?? sent;
    const entityStatsOff = entityGates ? (ownerId: string) => statsOffFor(entityGates, ownerId) : r.entityStatsOffIn();
    const enabledOf = (ownerId: string | null, stats: readonly PlayerStat[]) => {
      if (ownerId !== null) return activeStatEnabled(stats, entityStatsOff(ownerId));
      return gates ? activeStatEnabled(stats, gates.player) : r.statEnabled();
    };
    const cast = r.cast();
    const played = r.playedEntities();
    const resolver = r.resolvers();
    const result = applyInventoryPass(from.instances, ops, {
      items: world.items, runtimeItems: from.runtimeItems, playerNames: [...new Set([...cast.playerNames, ...playedNames(played)])],
      // Rebuilt live from the ids, so a re-roll's stored owners match by Alias too (Q18).
      owners: passOwners(owners, r.allEntities(), inputs.strangerAliases()),
      location: location && { id: location.id, name: location.name }, resolve: resolver.resolvePH, told, story,
      money: {
        currencies: world.currencies ?? [], placements: world.placements ?? [],
        stats: { globalStats: traitsBefore.stats, entityStats: entityStatsBefore },
        playedIds: played.map((entity) => entity.id),
        statsOn: (ownerId, stats) => enabledStats([...stats], enabledOf(ownerId, stats)),
      },
    }, {
      // The Bodies it applies over: a script can have written one since the turn began.
      world: {
        ...r.inventoryWorld(cast),
        modifierPicks: bodyPicksInPlay(from.bodies, traitsBefore, gatedNow, { items: world.items, effects: world.effects }),
        basePicks: from.bodies.base,
      },
      newId: inputs.newId, persona: target.state().personaRef,
      requirement: equipRequirement({ traits: traitsBefore, ledger: from.effects, modifiers: from.modifierCopies, now: settleNow(target.state()) }, settleWorld),
    });
    const paid = !!result.stats && (result.stats.globalStats !== traitsBefore.stats || result.stats.entityStats !== entityStatsBefore);
    if (!paid && sameInstances(result.instances, from.instances)) return { result, moved: null };
    const traitsPaid = paid && result.stats
      ? { ...traitsBefore, stats: [...result.stats.globalStats], entityStats: result.stats.entityStats } : traitsBefore;
    const settled = settleInventory(
      {
        instances: result.instances, runtimeItems: result.runtimeItems, previous: from.instances, traits: traitsPaid, ledger: from.effects,
        modifiers: from.modifierCopies, itemUses: result.itemUses, now: settleNow(target.state()), bodies: from.bodies,
      },
      settleWorld,
    );
    const left = base ?? liveCode(r, target.state());
    return { result, moved: { traitsBefore, traitsPaid, settled, state: codeStateOf(settled.traits, left), world: gatedNow } };
  };

  /**
   * The pass committed before the stat deltas (Q53). `landed` holds the state the stat commit then starts from and the
   * item events the caller fires once the turn settles, and is null when nothing moved. `kept` holds the operations left
   * after the `told` guard (Q50) and the check of prices against `story`. `sent` are the gates the live turn was sent with.
   */
  const land = (
    ops: readonly InventoryPassOp[], location: GameLocation | null, owners: readonly InventoryOwner[], base: TurnCodeState | null,
    from: InventoryPassFrom, totals: ActionTotals, told: readonly ToldAction[] = [], gates?: TurnStatGates, story?: TurnStory,
    sent?: StatGatesOff,
  ): { kept: InventoryPassOp[]; landed: { state: TurnCodeState; events: ItemScriptEvent[] } | null } => {
    const pass = over(ops, location, owners, base, from, undefined, told, gates, story, sent);
    if (!pass) return { kept: [], landed: null };
    const { result, moved } = pass;
    for (const line of result.diagnostics) port.systemLog(line);
    if (result.runtimeItems.length !== from.runtimeItems.length) target.land((step) => step.set('runtimeItems', result.runtimeItems));
    if (!moved) return { kept: result.ops, landed: null };
    const { traitsBefore, traitsPaid, settled, state, world: gated } = moved;
    const { resolvePH } = reads().resolvers();
    // A paid stat joins the turn's held bar deltas, as the runs before the AI do.
    const paidDeltas = appliedStatDeltas(resolveStatNames(traitsBefore.stats, resolvePH), resolveStatNames(traitsPaid.stats, resolvePH));
    target.land((step) => {
      step.set('statDeltas', (prev) => deltasAdded(prev, null, paidDeltas));
      step.set('beforeBoxShare', (prev) => sumDeltas(prev, paidDeltas));
      writeTraitState(step, readsOf(step.state).recordOwned, settled.traits);
      step.set('itemInstances', [...settled.instances]);
      step.set('itemEffects', settled.ledger);
      step.set('modifiers', settled.modifiers);
      step.set('bodies', settled.bodies);
    });
    for (const line of [...settled.log, ...settled.bodyLog]) port.log(line);
    port.callouts(settled.changes);
    port.switchRuns(traitsBefore, settled.traits, gated, totals);
    return { kept: result.ops, landed: { state, events: [...result.events, ...settled.events] } };
  };

  return { ownersAt, over, land };
}

/** The trait state and code writes `state` holds. */
const liveCode = (r: PlayReads, state: PlayState): TurnCodeState =>
  codeStateOf(r.traitState(), { codePins: state.codePins, loreToggles: state.loreToggles, mediaOverrides: state.mediaOverrides });
