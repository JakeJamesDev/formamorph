/**
 * The Action List Runner over the Playthrough Store (ADR-0022, ADR-0023): its handler table, its restore and its
 * port, built from the store and the play reads, not from the view. Runs land through the Script Landing.
 */

import type { ActionSnapshot } from '@/lib/actionList';
import type { ActionHandlers, ActionListRunnerPort } from '@/lib/actionListRunner';
import { inventoryHandlers, itemEditHandler, personaHandler, statEditHandler, type InventoryOpPort } from '@/lib/actionListHandlers';
import { cascadeReason, type CascadeReason } from '@/lib/cascadeReason';
import type { FollowerState } from '@/lib/entityFollowing';
import { hidesAfterUndo, withStateHides } from '@/lib/entityHides';
import { storyMinute } from '@/lib/gameClock';
import { applyInventoryOps } from '@/lib/inventory';
import { NO_ITEM_REDOS, withRuntimeItem, withUndoneEdit } from '@/lib/inventory/edit';
import { equipRequirement, settleTraitsWithItems } from '@/lib/inventory/settle';
import { revertManualStatPage, writeManualEntityStat, writeManualGlobalStats } from '@/lib/manualStatEdit';
import { withPlayedLibraryPersonas } from '@/lib/ownedTraitState';
import { fallbackSeededOwners, handOverPersona } from '@/lib/personaHandOver';
import { samePersonaRef } from '@/lib/personaPick';
import { inSceneIdsOf } from '@/lib/playScene';
import type { PlayReads, PlayState, PlayWorld } from '@/lib/playReads';
import { followerIds, type PositionWorld } from '@/lib/positionPlay';
import { sceneAfterMove } from '@/lib/presence';
import { KEPT_ON_TURN_RESTORE, buildStateSnapshot, stateSlicesOf, writeSlices } from '@/lib/saveCodec';
import { getGameplayText } from '@/lib/gameplayTextStore';
import type { SoundValue } from '@/lib/mediaSounds';
import type { PlaythroughState } from '@/lib/playthroughState';
import { playedSideOf } from '@/lib/starvation';
import { resolveStatNames } from '@/lib/resolveWorldNames';
import type { ActionTotals } from '@/lib/statCodeTurn';
import {
  switchPersonaStats, switchPlayerTrait, traitGateInput, type CausedSwitch, type GatedTraitResult, type TraitRuntimeState, type TraitWorld,
} from '@/lib/traitRuntime';
import { pageCount } from '@/lib/turnHistory';
import { snapshotBook } from '@/lib/turnPipeline/scriptBook';
import { landed, type LandStep, type LandTarget } from '@/lib/turnPipeline/landTarget';
import { commitGatedTraits } from '@/lib/turnPipeline/storeSettle';
import type { ScriptLanding, TurnCodeState } from '@/lib/turnPipeline/scriptLanding';
import { fireSwitchRuns, runCommittedEvents, runPanelCommit, runTurnSettleRuns } from '@/lib/turnPipeline/scriptLandingBetweenTurns';
import { landClockEdit, type TurnLanding } from '@/lib/turnPipeline/turnLanding';
import { landedWeatherChange } from '@/lib/weather';
import { midGameOptions, optionValue, optionValueOfRef, optionValueRef } from '@/lib/worldOptions';
import type { OwnerId } from '@/lib/scope';
import type { GameLocation, GameState, ItemInstance, PersonaRef, ValuedWorldOption, WorldOptionValueOf } from '@/types';

/** The list's own effects outside the playthrough; the shared ones come with the Script Landing's port. */
export interface ActionListEffects {
  /** An app line with no story time: a re-land's drop. */
  systemLog(line: string): void;
  /** The place's ambient sound starts, or stops at null. */
  ambientSound(sound: SoundValue): void;
  /** A restore could not read its snapshot. */
  restoreFailed(error: unknown): void;
  /** An undo ends the item runs still in flight, which belong to the undone action. */
  itemRunsEnded(): void;
  newId(): string;
}

/** The play inputs outside the playthrough the list reads. */
export interface ActionListContext {
  world: PlayWorld;
  /** The player pages through the past, where the list refuses. */
  viewingPast(): boolean;
  /** GameplayContext's follower-book writers over the store. */
  followers: { apply(book: FollowerState): void; placeCast(world: PositionWorld): void };
  /** The Turn Landing a clock edit lands through, under `play` when given. */
  clockLanding(play?: AbortSignal): TurnLanding<TurnCodeState>;
}

export interface ActionListLanding {
  /** Where the runs land; the list's own writes land through its target too. */
  scripts: Omit<ScriptLanding, 'target' | 'reads'> & { target: LandTarget & { pinned(): LandTarget }; reads: (state: PlayState) => PlayReads };
  context: ActionListContext;
  port: ActionListEffects;
}

/** The Runner's port, handler table and panel inventory port over `at`. */
export function actionListOver(at: ActionListLanding): { port: ActionListRunnerPort<ActionSnapshot>; inventory: InventoryOpPort } {
  const { scripts, context, port } = at;
  const { target, reads } = scripts;
  const now = () => target.state();
  const readsNow = () => reads(now());
  const write = (fn: (step: LandStep) => void) => { target.land(fn); };
  /** The page a list edit patches: the latest, since the list refuses while the player pages back. */
  const latestPage = () => pageCount(now().fullMessageHistory.length);

  /** Item grants, item effects, trait gates and equip requirements settled together over `traits`. */
  const settleWithItems = (
    traits: TraitRuntimeState, world: TraitWorld, previousPersona?: PersonaRef, instances: readonly ItemInstance[] = now().itemInstances,
    r: PlayReads = readsNow(),
  ): GatedTraitResult => {
    const s = now();
    return settleTraitsWithItems(
      traits,
      { instances, runtimeItems: s.runtimeItems, ledger: s.itemEffects, modifiers: s.modifiers, now: s.effectTime ?? s.gameTime, bodies: s.bodies },
      r.settleWorldOf(world, r.names().traitName, previousPersona),
    );
  };
  /** Lands a settle with its banner, then fires its item events and the switch runs. The runs it started. */
  const landSettle = (
    result: GatedTraitResult, because: CascadeReason, from: TraitRuntimeState, world: TraitWorld,
    switched?: { fromWorld?: TraitWorld; toggled?: CausedSwitch },
  ) => {
    const totals: ActionTotals = scripts.port.startTotals();
    return Promise.all([
      landed(target, (step) => commitGatedTraits(step, reads(step.state), scripts.port, result, because, from))
        .then((events) => runCommittedEvents(scripts, events, totals)),
      // Pinned, so a run that ends after a re-roll's drop lands nothing (Q31).
      fireSwitchRuns({ ...scripts, target: target.pinned() }, from, result.state, world, totals, switched),
    ]);
  };

  const switchTrait = (traitId: string, enabled: boolean, ownerId: OwnerId, name: string) => {
    const r = readsNow();
    const world = r.gatedWorld();
    const traits = r.traitState();
    const nameOf = r.names().traitName;
    const switched = switchPlayerTrait(traits, traitId, enabled, world, nameOf, ownerId);
    if (!switched) return null;
    const items = settleWithItems(switched.state, world);
    const result = {
      ...items, log: [...switched.log, ...items.log], cascade: [...switched.cascade, ...items.cascade],
      cascadeNames: [...switched.cascadeNames, ...items.cascadeNames],
    };
    return landSettle(result, { kind: 'name', name }, traits, world, { toggled: { traitId, enabled, ownerId } });
  };

  const setOption = (option: ValuedWorldOption, value: WorldOptionValueOf) => {
    const r = readsNow();
    const values = { ...now().worldOptionValues, [option.id]: value };
    const traits = r.traitState();
    const world = { ...r.gatedWorld(), optionValues: values };
    write((step) => step.set('worldOptionValues', values));
    return landSettle(settleWithItems(traits, world), { kind: 'name', name: option.name }, traits, world);
  };

  /** Hands the possessions over, moves the stats onto `ref` and settles under it. `seeded` overrides the owners
   *  that had their start. The runs it started. */
  const settlePersona = (
    ref: PersonaRef, name: string | null, from: TraitWorld, seeded: readonly string[] | null = now().seededOwnerIds, asBefore = false,
  ) => {
    const s = now();
    const was = from.persona ?? { source: 'none' as const };
    // `asBefore` reads under the persona the change leaves, so its traits are still in scope.
    const r = reads(asBefore ? { ...s, personaRef: from.persona } : s);
    const traits = r.traitState();
    const gatesTo = r.gatedWorld(ref);
    const { world } = context;
    const handed = handOverPersona(
      { instances: s.itemInstances, ownedTraits: s.ownedTraits, seededOwnerIds: seeded ?? fallbackSeededOwners(world.playEntities, was, s.ownedTraits) },
      was, ref,
      {
        ...r.inventoryWorld(), entities: world.playEntities, locations: world.locations, placements: world.placements,
        options: world.options, optionValues: r.optionValues(), gates: traitGateInput(traits, gatesTo),
      },
      port.newId,
    );
    write((step) => {
      step.set('seededOwnerIds', handed.seededOwnerIds);
      step.set('playedLibraryPersonaIds', (ids) => withPlayedLibraryPersonas(ids, was, ref));
    });
    const to: TraitWorld = { ...gatesTo, itemInstances: handed.instances };
    const moved = switchPersonaStats({ ...traits, ownedTraits: handed.ownedTraits }, from, to, r.names().traitName);
    // The `you` Item Instances' effects and grants move onto the new played entity (Q107, Q117).
    const settled = settleWithItems(moved.state, to, from.persona, handed.instances, r);
    if (!settled.items && handed.instances !== s.itemInstances) write((step) => step.set('itemInstances', [...handed.instances]));
    return landSettle({ ...settled, log: [...moved.log, ...settled.log] }, cascadeReason(name, 'personaChange'), traits, to, { fromWorld: from });
  };

  /** Moves the player to `to`, as the map does. */
  const travelTo = (to: GameLocation) => {
    const s = now();
    const r = reads(s);
    scripts.port.weatherChange(landedWeatherChange({
      before: s.weather, after: s.weather, from: r.location(), to, isOpeningTurn: !s.isGameStarted, nightfall: false,
    }));
    write((step) => step.set('currentLocation', to));
    context.followers.placeCast(reads(now()).positionWorld(storyMinute(s.gameTime, r.calendar()), to.id));
    const followers = followerIds(now().uniqueStates);
    write((step) => step.set('visibleEntities', (rows) => sceneAfterMove(rows, followers, readsNow().allEntities())));
    port.ambientSound(to.ambientSound ?? null);
  };

  /** Lands a clock edit from `from` to `to` over the live game. */
  const landClockAt = (from: number, to: number, play?: AbortSignal) => {
    const s = now();
    const r = reads(s);
    const { resolvePH, resolveEntityText } = r.resolvers();
    const played = r.playedEntities();
    const thresholdStats = playedSideOf(resolveStatNames(s.globalStats, resolvePH), s.entityStats, played.map((e) => e.id), (id, stats) => {
      const entity = played.find((e) => e.id === id);
      return entity ? resolveStatNames(stats, (text) => resolveEntityText(entity, text)) : stats;
    });
    return landClockEdit(
      { from, to, calendar: r.calendar(), thresholdStats, location: r.location(), book: snapshotBook(s) },
      context.clockLanding(play), { runSettleRuns: (...args) => runTurnSettleRuns(scripts, ...args) },
    );
  };

  /** One apply, one world and one presence set for every panel inventory op, first land and re-land alike. */
  const inventory: InventoryOpPort = {
    instances: () => now().itemInstances,
    apply: (instances, ops) => {
      const s = now();
      const r = reads(s);
      return applyInventoryOps(instances, ops, {
        world: { ...r.inventoryWorld(), modifierPicks: r.bodyPicks(), basePicks: s.bodies.base }, source: 'panel', newId: port.newId,
        persona: s.personaRef, runtimeItems: s.runtimeItems,
        requirement: equipRequirement(
          { traits: r.traitState(), ledger: s.itemEffects, modifiers: s.modifiers, now: s.gameTime }, r.settleWorldOf(r.gatedWorld()),
        ),
        // The In Scene set the panel shows (Q18).
        presence: { locationId: s.currentLocation?.id, entityIds: new Set(inSceneIdsOf(r.presence())) },
      });
    },
    commit: (result, previous) => runPanelCommit(
      scripts, scripts.port.startTotals(), result.events, result.instances, previous, result.diagnostics, result.itemUses,
    ),
    log: (lines) => { for (const line of lines) scripts.port.log(line); },
  };

  const handlers: ActionHandlers<ActionSnapshot> = {
    ...inventoryHandlers(inventory),
    stat: statEditHandler({
      globalStats: () => now().globalStats,
      entityStats: () => now().entityStats,
      commitGlobal: (stats) => write((step) => writeManualGlobalStats(step, stats, latestPage())),
      commitEntity: (ownerId, statId, value) => write((step) => writeManualEntityStat(step, ownerId, statId, value, latestPage())),
      revertPage: (ownerId, statId, value) => write((step) => revertManualStatPage(step, ownerId, statId, value, latestPage())),
    }),
    edit: itemEditHandler({
      items: () => now().runtimeItems,
      replace: (next) => write((step) => step.set('runtimeItems', (items) => withRuntimeItem(items, next))),
      undone: (facts) => write((step) => step.set('itemRedos', (redos) => withUndoneEdit(redos, facts))),
    }),
    clock: { land: (facts, again) => ({ facts, runs: landClockAt(facts.from, facts.to, again?.signal) }) },
    trait: {
      land: (facts) => {
        const runs = switchTrait(facts.trait.id, facts.enabled, facts.owner?.id ?? null, facts.trait.name);
        return runs ? { facts, runs } : 'unlanded';
      },
    },
    option: {
      land: (facts) => {
        const option = midGameOptions(context.world.options).find((o) => o.id === facts.option.id);
        const value = option ? optionValueOfRef(option, facts.to.id) : null;
        if (!option || value === null) return 'unlanded';
        const from = optionValue(option, now().worldOptionValues);
        return { facts: { ...facts, from: optionValueRef(option, from) }, runs: from !== value ? setOption(option, value) : undefined };
      },
    },
    persona: personaHandler<TraitWorld, ActionSnapshot>({
      world: () => readsNow().gatedWorld(),
      worldBefore: ({ state, persona: held }) => ({ from: readsNow().gatedWorld(held ?? { source: 'none' }), seeded: state.seededOwnerIds ?? null }),
      set: (ref) => write((step) => step.set('personaRef', ref)),
      settle: (ref, name, from, seeded, asBefore) => settlePersona(ref, name, from, seeded, asBefore),
      clearRedos: () => write((step) => step.set('itemRedos', NO_ITEM_REDOS)),
    }),
    travel: {
      land: (facts) => {
        const r = readsNow();
        const here = now().currentLocation;
        const to = r.places().locations.find((loc) => loc.id === facts.to.id);
        if (!to || to.id === here?.id || !r.inPlay().canEnter(here?.id, to.id)) return 'unlanded';
        travelTo(to);
        return { facts: { ...facts, from: here && { id: here.id, name: r.resolvers().resolvePH(here.name) } } };
      },
    },
  };

  /** The state now as a snapshot, holding `persona` when given, else the live persona. */
  const takeSnapshot = (persona?: PersonaRef | null): ActionSnapshot => {
    const s = now();
    const moment = { timestamp: new Date().toISOString(), gameplayText: getGameplayText(), currentPage: latestPage() };
    return { state: buildStateSnapshot(s, moment), persona: persona === undefined ? s.personaRef ?? null : persona };
  };

  /** Restores the state from before a listed action (Q6). What the player wrote by hand since stays (Q29), and so do
   *  the kept slices of a turn restore and the bar deltas (Q14). */
  const restoreSnapshot = ({ state, persona: ref }: ActionSnapshot) => {
    const s = now();
    const r = reads(s);
    const live = takeSnapshot().state;
    const world = r.positionWorld(storyMinute(s.gameTime, r.calendar()), state.locationId);
    const hides = hidesAfterUndo(live, state, snapshotBook(state), world);
    let slices: Partial<PlaythroughState>;
    try {
      slices = stateSlicesOf(withStateHides(state, hides), r.places().locations);
    } catch (error) {
      port.restoreFailed(error);
      return;
    }
    write((step) => {
      writeSlices(step, slices, KEPT_ON_TURN_RESTORE);
      step.set('traitCascade', null);
      if (ref ? !(s.personaRef && samePersonaRef(ref, s.personaRef)) : s.personaRef) step.set('personaRef', ref ?? undefined);
    });
    port.itemRunsEnded();
  };

  const runnerPort: ActionListRunnerPort<ActionSnapshot> = {
    readList: () => now().actionList,
    writeList: (update) => write((step) => step.set('actionList', (list) => update(list))),
    aiRuns: () => now().isWaitingForAI,
    viewingPast: context.viewingPast,
    viewLeft: () => !scripts.context.mounted(),
    takeSnapshot,
    restoreSnapshot,
    stateOf: (snapshot) => snapshot.state,
    personaOf: (snapshot) => snapshot.persona,
    livePersona: () => now().personaRef ?? null,
    handlers: () => handlers,
    newId: port.newId,
    clockNow: () => now().gameTime,
    calendar: () => readsNow().calendar(),
    layWorld: (state: GameState) => {
      const location = readsNow().places().locations.find((loc) => loc.id === state.locationId);
      write((step) => {
        if (location) step.set('currentLocation', location);
        step.set('weather', state.weather ?? 'clear');
      });
      context.followers.apply(snapshotBook(state));
    },
    log: port.systemLog,
  };
  return { port: runnerPort, inventory };
}
