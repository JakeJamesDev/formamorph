/**
 * The Script Landing's between-turns mode (ADR-0020, Q9; `SCRIPT_MODE_STEPS.betweenTurns` names how it differs):
 * switch, item and Effect runs, their nested runs and the land helpers. The port commits; this module decides
 * which runs fire next, which wait and which run detached.
 */
import type { InventoryOp, ItemScriptEvent, ItemUse } from '@/lib/inventory';
import {
  runEffectTick, runItemScripts, runSwitchScripts, withoutBodies, withoutInventory, withPinWrites,
  type ActionTotals, type ChainedItems, type ItemRunsResult, type StatCodeTurn, type StatCodeTurnResult,
} from '@/lib/statCodeTurn';
import { causedSwitches, traitSwitchEvents, type CausedSwitch, type GatedTraitResult, type TraitRuntimeState, type TraitWorld } from '@/lib/traitRuntime';
import { landSwitchRun } from '@/lib/switchRunLanding';
import { hasCode } from '@/lib/scripts';
import { baseWritesOf, withoutEffects } from '@/lib/worldWrites';
import type { EffectCodeWrite } from '@/lib/modifierSettle';
import { appliedStatDeltas } from '@/lib/statChanges';
import { resolveStatNames } from '@/lib/resolveWorldNames';
import { withLoreWrites } from '@/lib/loreToggles';
import { withMediaWrites } from '@/lib/mediaOverrides';
import { withOptionWrites } from '@/lib/worldOptions';
import type { SlotOwner } from '@/lib/bodies';
import type { RunTiming } from '@/lib/statCodeTiming';
import type { SandboxTurn, StatClock, WorldWrites } from '@/lib/statCodeExecutor';
import type { PlayerChanges } from '@/lib/scriptMemory';
import type { EffectTickCopy } from './turnEffects';
import { captureRun, runDropped, type RunningTurn } from './runningTurn';
import { landStatEvents, type applyScriptOps, type HeldItems, type PreTurnCodeState, type ScriptAssembly, type ScriptLandingPort } from './scriptLanding';
import type { BodyPick, Effect, Item, ItemInstance, PlayerStat } from '@/types';
import type { CascadeReason } from '@/lib/cascadeReason';

/** A stat re-roll a run started in: its signal stops the run, and its changes shape what lands on the latest turn. */
export interface RerollRun {
  readonly signal: { readonly aborted: boolean };
  changes?: PlayerChanges;
}

/** What a switch run reads and commits through. */
export interface SwitchRunPort extends Pick<
  ScriptLandingPort, 'readTraitState' | 'log' | 'callouts' | 'codePins' | 'loreToggles' | 'mediaOverrides' | 'optionValues' | 'barDeltas' | 'mounted' | 'playSignal'
> {
  /** The live Code Pins, lore toggles and media a run between turns starts over. */
  readCode: () => Pick<PreTurnCodeState, 'codePins' | 'loreToggles' | 'mediaOverrides'>;
  /** The story clock a run between turns reads. */
  clock: () => Pick<StatClock, 'elapsedHours' | 'calendar'>;
  /** The turn as a run reads it now: the turn in progress, else the between-turns read. */
  turnRead: () => SandboxTurn;
  /** One run's assembly over `stats` and the live state `base`; null when its set-up failed. `world` is the one its
   *  traits hold under when the render that holds it has not committed yet. */
  assemble: (stats: PlayerStat[], base: PreTurnCodeState, timing: RunTiming, clock: StatClock, world?: TraitWorld) => ScriptAssembly | null;
  commitTraitState: (state: TraitRuntimeState) => void;
  /** A turn runs, which settles at its commit. */
  turnRunning: () => boolean;
  /** The stat re-roll running now, if any. */
  reroll: () => RerollRun | null;
  /** A run's held writes (weather, memory, pins), landed on the latest turn. */
  landOnLatestTurn: (writes: WorldWrites | undefined, reroll: RerollRun | null) => void;
  /** The port of the latest render, which the land helpers and a commit's item events go through. */
  latest: () => BetweenTurnsPort | null;
}

/** A commit of Item Instances: the settle's automatic unequips, and the trait states the switch scripts fire over. */
export interface ItemCommit {
  events: readonly ItemScriptEvent[];
  from: TraitRuntimeState;
  to: TraitRuntimeState;
  /** The world `to` holds under. */
  world: TraitWorld;
}

/** What item and Effect runs read and commit through, beside a switch run's port. */
export interface BetweenTurnsPort extends SwitchRunPort {
  readItems: () => HeldItems;
  /** The world's items, whose scripts item events fire. */
  items: readonly Item[] | undefined;
  /** The world's Effects, whose Each Turn scripts tick. */
  effects: readonly Effect[] | undefined;
  /** Who holds an Effect copy, as its run reads it. */
  holderOf: (holderId: string) => SlotOwner;
  resolvePH: (text: string) => string;
  /** The world the latest render gates traits under. */
  latestGatedWorld: () => TraitWorld;
  /** Bumped when a listed action is undone, so the runs it started land nothing. */
  itemRunGeneration: () => number;
  /** The turn in flight, which a run captures at its start. */
  runningTurn: () => RunningTurn | null;
  /** Waits until state holds every write landed so far. */
  awaitLandedWrites: () => Promise<void>;
  applyScriptOps: (
    instances: readonly ItemInstance[], ops: readonly InventoryOp[], over?: TraitRuntimeState, baseWrites?: Record<string, BodyPick>,
  ) => ReturnType<typeof applyScriptOps>;
  /** `instances` settled over `live` (absent ⇒ the live trait state) and committed, `previous` naming the items whose grants leave. */
  commitItemInstances: (
    instances: readonly ItemInstance[], previous: readonly ItemInstance[], lines: readonly string[], itemUses: readonly ItemUse[],
    live?: TraitRuntimeState, baseWrites?: Record<string, BodyPick>, chainOff?: readonly ItemInstance[], effectWrites?: readonly EffectCodeWrite[],
  ) => ItemCommit;
  /** Commits a trait and item settle with its banner; hands back the item events it settled. */
  commitGatedTraits: (result: GatedTraitResult, because: CascadeReason) => readonly ItemScriptEvent[];
  /** The live traits and Item Instances settled with the base Bodies a script wrote; null when nothing moved. */
  settleLive: (baseWrites?: Record<string, BodyPick>) => { result: GatedTraitResult; from: TraitRuntimeState; world: TraitWorld } | null;
}

/** The live state a run between turns starts over: the live pins, lore and media, and `state`'s traits. */
const liveBaseOf = (code: Pick<PreTurnCodeState, 'codePins' | 'loreToggles' | 'mediaOverrides'>, state: TraitRuntimeState): PreTurnCodeState => ({
  codePins: code.codePins, loreToggles: code.loreToggles, mediaOverrides: code.mediaOverrides,
  globalTraits: state.traits, disabledTraitIds: state.disabledTraitIds,
  appliedTraitValues: state.appliedValues, cascadeOffTraitIds: state.cascadeOffTraitIds ?? {}, ownedTraits: state.ownedTraits ?? {},
  entityStats: state.entityStats ?? {},
});

/** `run`'s turn with no action, as the mode reads it (`readsAction`). */
const uncausedTurn = (port: SwitchRunPort, run: ScriptAssembly): StatCodeTurn => (
  { ...run.turn, state: { ...run.turn.state, turn: { ...port.turnRead(), action: "" } } }
);

/** Lands a run between turns (`landsWhole` off): only what it changed lands on the state play reached meanwhile.
 *  Hands back its held writes (`writesLatestTurn`), the inventory, Effect and Body writes it landed taken out. */
export function landBetweenTurnsRun(port: SwitchRunPort, run: ScriptAssembly, result: StatCodeTurnResult, totals: ActionTotals): WorldWrites | undefined {
  const { stats, held, entityPrevious, world, resolvePH } = run;
  landStatEvents(port, result.statEvents, resolvePH);
  const latest = port.readTraitState();
  const start: TraitRuntimeState = {
    stats, traits: [...held.acquired], disabledTraitIds: [...held.disabledTraitIds], appliedValues: held.appliedValues,
    cascadeOffTraitIds: held.cascadeOffTraitIds, ownedTraits: held.ownedTraits, entityStats: entityPrevious,
  };
  const ranTraits = result.traits;
  const ran: TraitRuntimeState = {
    stats: [...result.stats],
    traits: ranTraits?.acquired ?? start.traits, disabledTraitIds: ranTraits?.disabledTraitIds ?? start.disabledTraitIds,
    appliedValues: ranTraits?.appliedValues ?? start.appliedValues,
    cascadeOffTraitIds: ranTraits?.cascadeOffTraitIds ?? start.cascadeOffTraitIds, ownedTraits: ranTraits?.ownedTraits ?? start.ownedTraits,
    entityStats: { ...entityPrevious, ...Object.fromEntries(Object.entries(result.owners ?? {}).map(([id, owner]) => [id, [...owner.stats]])) },
  };
  const { state: landed, dropped } = landSwitchRun(start, ran, latest, world);
  port.commitTraitState(landed);
  // An item run hands its inventory writes back apart, so only a switch run still holds any.
  const inventory = result.worldWrites?.inventory;
  const baseWrites = baseWritesOf(result.worldWrites);
  const helpers = port.latest();
  if (inventory?.length && result.items && helpers) landInventoryWrites(helpers, inventory, result.items, totals, undefined, baseWrites);
  const effectWrites = result.worldWrites?.effects;
  if (effectWrites?.length && helpers) landEffectWrites(helpers, effectWrites, totals);
  port.codePins((prev) => withPinWrites(prev, result.pinWrites));
  port.loreToggles((prev) => withLoreWrites(prev, result.loreWrites));
  port.mediaOverrides((prev) => withMediaWrites(prev, result.mediaWrites));
  port.optionValues((prev) => withOptionWrites(prev, result.optionWrites));
  ranTraits?.log.forEach((line, i) => {
    const trait = ranTraits.logTraits?.[i];
    if (!trait || !dropped.has(trait)) port.log(line);
  });
  port.barDeltas(appliedStatDeltas(resolveStatNames(latest.stats, resolvePH), resolveStatNames(landed.stats, resolvePH)));
  // A trait or Body change settles at once between turns, as a Traits tab toggle does (Q56). A running turn settles at its commit.
  if ((baseWrites || (landed !== latest && !port.turnRunning())) && helpers) settleBodyWrites(helpers, totals, baseWrites);
  return withoutEffects(withoutBodies(withoutInventory(result.worldWrites)));
}

/** The When a Trait Switches runs of every trait an in-play action switched from `from` to `to`, over the state the
 *  action left; their writes land at once (Q12, Q47). `world` is the one `to` holds under; a persona change passes
 *  the one `from` held under as `fromWorld`. `toggled` is the trait the player switched, which reads `'player'`. */
export async function fireSwitchRuns(
  port: SwitchRunPort, from: TraitRuntimeState, to: TraitRuntimeState, world: TraitWorld, totals: ActionTotals,
  { fromWorld = world, toggled }: { fromWorld?: TraitWorld; toggled?: CausedSwitch } = {},
): Promise<void> {
  const events = causedSwitches(traitSwitchEvents(from, to, world, fromWorld), 'player', toggled ? [toggled] : []);
  if (!events.length) return;
  // The render that committed `to` has not run yet, so the run reads `world` rather than the live one.
  const run = port.assemble(to.stats, liveBaseOf(port.readCode(), to), 'switch', { deltaHours: 0, ...port.clock() }, world);
  if (!run) return;
  const reroll = port.reroll();
  const play = port.playSignal();
  try {
    // No action caused a player's switch, so it reads none, even while a turn runs.
    const played = uncausedTurn(port, run);
    const turn = fromWorld === world ? played : { ...played, switchedFrom: fromWorld };
    const result = await runSwitchScripts(turn, events, totals);
    if (result && port.mounted() && !play.aborted && !reroll?.signal.aborted) port.landOnLatestTurn(landBetweenTurnsRun(port, run, result, totals), reroll);
  } catch (error) {
    console.error("Error processing stat code:", error);
  }
}

/** A commit of Item Instances through the port; its switch scripts fire detached. Hands back its item events. */
export function commitItems(port: BetweenTurnsPort, totals: ActionTotals, ...commit: Parameters<BetweenTurnsPort['commitItemInstances']>): readonly ItemScriptEvent[] {
  const committed = port.commitItemInstances(...commit);
  void fireSwitchRuns(port, committed.from, committed.to, committed.world, totals);
  return committed.events;
}

/** A run's Item Instances landed: the run's own writes when nothing moved them meanwhile, else its writes again on top. */
function landRunItems(port: BetweenTurnsPort, ran: ItemRunsResult, start: readonly ItemInstance[], totals: ActionTotals, baseWrites: Record<string, BodyPick> | undefined) {
  const liveInstances = port.readItems().instances;
  const landed = sameInstances(liveInstances, start) ? ran : { ...ran, ...port.applyScriptOps(liveInstances, ran.ops, undefined, baseWrites) };
  return commitItems(port, totals, landed.instances, liveInstances, landed.diagnostics, landed.itemUses, undefined, baseWrites, ran.offByBody);
}

/** An item or Effect run's result landed between turns, its Body writes left to its Item Instances' commit. */
function landRunResult(port: BetweenTurnsPort, run: ScriptAssembly, ran: ItemRunsResult, moved: boolean, totals: ActionTotals, reroll: RerollRun | null) {
  const baseWrites = moved ? baseWritesOf(ran.result?.worldWrites) : undefined;
  if (ran.result) {
    const result = baseWrites ? { ...ran.result, worldWrites: withoutBodies(ran.result.worldWrites) } : ran.result;
    port.landOnLatestTurn(landBetweenTurnsRun(port, run, result, totals), reroll);
  }
  return baseWrites;
}

/** The item scripts of `events`, fired at `depth`, over the committed state; their writes land at once (Q66). The
 *  automatic unequips of their commit fire one level deeper, awaited; past the cap a write lands and fires nothing. */
export async function runItemEventRuns(port: BetweenTurnsPort, events: readonly ItemScriptEvent[], totals: ActionTotals, depth = 1): Promise<void> {
  const scripted = new Set((port.items ?? []).filter((item) => item.scripts?.some(hasCode)).map((item) => item.id));
  if (!events.some((event) => scripted.has(event.itemId))) return;
  const live = port.readTraitState();
  const run = port.assemble(live.stats, liveBaseOf(port.readCode(), live), events[0].timing, { deltaHours: 0, ...port.clock() });
  if (!run) return;
  try {
    const turn = uncausedTurn(port, run);
    const start = turn.state.itemInstances ?? [];
    const generation = port.itemRunGeneration();
    const captured = captureRun(port.runningTurn());
    const reroll = port.reroll();
    const play = port.playSignal();
    const ran = await runItemScripts(turn, events, turn.inventory, { depth, totals });
    // A discarded own turn, a discard that puts items back, or a stopped re-roll drops the run.
    if (!port.mounted() || play.aborted || generation !== port.itemRunGeneration() || runDropped(captured) || reroll?.signal.aborted) return;
    // Body writes apply with the runs' inventory writes, which the chain checked under them.
    const moved = ran.instances !== start;
    const baseWrites = landRunResult(port, run, ran, moved, totals, reroll);
    if (!moved) {
      for (const line of ran.diagnostics) port.log(line);
      return;
    }
    const unequips = landRunItems(port, ran, start, totals, baseWrites);
    if (unequips.length) await runItemEventRuns(port, unequips, totals, depth + 1);
  } catch (error) {
    console.error("Error running item scripts:", error);
  }
}

/** The item events a commit settled, run on the latest render's port; undefined when there are none. */
export const runCommittedEvents = (port: Pick<SwitchRunPort, 'latest'>, events: readonly ItemScriptEvent[], totals: ActionTotals): Promise<void> | undefined => {
  const latest = port.latest();
  return events.length && latest ? runItemEventRuns(latest, events, totals) : undefined;
};

/**
 * The Each Turn scripts of `ticks`, in order, over the committed state, at `now`, the turn's end, after a turn of
 * `hours`. A copy no longer held when its tick comes is skipped. Each tick's writes land before the next runs (R29).
 */
export async function runEffectTickRuns(port: BetweenTurnsPort, ticks: readonly EffectTickCopy[], hours: number, now: number, totals: ActionTotals): Promise<void> {
  const byId = new Map((port.effects ?? []).map((effect) => [effect.id, effect]));
  const generation = port.itemRunGeneration();
  const captured = captureRun(port.runningTurn());
  const reroll = port.reroll();
  const play = port.playSignal();
  const dropped = () => !port.mounted() || play.aborted || generation !== port.itemRunGeneration() || runDropped(captured) || !!reroll?.signal.aborted;
  for (const [index, tick] of ticks.entries()) {
    if (index > 0) await port.awaitLandedWrites();
    // A discarded own turn, a discard that puts items back, or a stopped re-roll drops the ticks.
    if (dropped()) return;
    const effect = byId.get(tick.effectId);
    const held = port.readItems().modifierCopies?.[tick.holderId]?.some((copy) => copy.copyId === tick.copyId);
    if (!effect || !held) continue;
    const live = port.readTraitState();
    const run = port.assemble(
      live.stats, liveBaseOf(port.readCode(), live), 'eachTurn', { deltaHours: hours, elapsedHours: now, calendar: port.clock().calendar }, port.latestGatedWorld(),
    );
    if (!run) continue;
    try {
      const turn = uncausedTurn(port, run);
      const start = turn.state.itemInstances ?? [];
      const tickRun = { effect, effectName: port.resolvePH(effect.name), holder: port.holderOf(tick.holderId), minutes: Math.round(hours * 60) };
      const ran = await runEffectTick(turn, tickRun, turn.inventory, totals);
      if (dropped()) return;
      const moved = ran.instances !== start;
      const baseWrites = landRunResult(port, run, ran, moved, totals, reroll);
      if (!moved) {
        for (const line of ran.diagnostics) port.log(line);
        continue;
      }
      const unequips = landRunItems(port, ran, start, totals, baseWrites);
      if (unequips.length) await runItemEventRuns(port, unequips, totals);
    } catch (error) {
      console.error("Error running Each Turn scripts:", error);
    }
  }
}

/** What a run's inventory writes left, committed once. Its item events ran in the chain; Item Instances that moved during
 *  the run take the writes again, on top. Only the commit's own settle can still fire one, detached. */
export function landInventoryWrites(
  port: BetweenTurnsPort, ops: readonly InventoryOp[], items: ChainedItems, totals: ActionTotals, over?: TraitRuntimeState, baseWrites?: Record<string, BodyPick>,
): void {
  const live = port.readItems().instances;
  const landed = sameInstances(live, items.from)
    ? { instances: items.instances, diagnostics: items.log, itemUses: items.itemUses }
    : port.applyScriptOps(live, ops, over, baseWrites);
  const unequips = commitItems(port, totals, landed.instances, live, landed.diagnostics, landed.itemUses, over, baseWrites, items.offByBody);
  if (unequips.length) void runItemEventRuns(port, unequips, totals);
}

/** A run's Effect writes, settled over the live state and committed once; `over` is the state the run wrote. */
export function landEffectWrites(port: BetweenTurnsPort, writes: readonly EffectCodeWrite[], totals: ActionTotals, over?: TraitRuntimeState): void {
  const live = port.readItems().instances;
  const unequips = commitItems(port, totals, live, live, [], [], over, undefined, undefined, writes);
  if (unequips.length) void runItemEventRuns(port, unequips, totals);
}

/** The live Item Instances and traits settled at once, with the base Bodies a script wrote: a Body or trait change
 *  unequips, fires When Unequipped and writes the Body line now, as a Traits tab toggle does (Q56). */
export function settleBodyWrites(port: BetweenTurnsPort, totals: ActionTotals, baseWrites?: Record<string, BodyPick>): void {
  const settled = port.settleLive(baseWrites);
  if (!settled) return;
  void runCommittedEvents(port, port.commitGatedTraits(settled.result, { kind: 'script' }), totals);
  if (settled.result.state !== settled.from) void fireSwitchRuns(port, settled.from, settled.result.state, settled.world, totals);
}

/** A panel write committed: the panel's own events and the commit's automatic unequips run in one batch. */
export function runPanelCommit(
  port: BetweenTurnsPort, totals: ActionTotals, events: readonly ItemScriptEvent[], ...commit: Parameters<BetweenTurnsPort['commitItemInstances']>
): Promise<void> {
  return runItemEventRuns(port, [...events, ...commitItems(port, totals, ...commit)], totals);
}

/** The runs a turn's settle fires, awaited so the turn's snapshot holds their writes: its switch scripts, then its
 *  item events unless play stopped meanwhile. */
export function runTurnSettleRuns(
  port: SwitchRunPort, events: readonly ItemScriptEvent[], from: TraitRuntimeState, to: TraitRuntimeState, world: TraitWorld, totals: ActionTotals,
): Promise<void> {
  const reroll = port.reroll()?.signal;
  const play = port.playSignal();
  return fireSwitchRuns(port, from, to, world, totals)
    .then(() => (events.length && !play.aborted && !reroll?.aborted ? runCommittedEvents(port, events, totals) : undefined));
}

/** Whether two lists hold the same Item Instances. */
export function sameInstances(a: readonly ItemInstance[], b: readonly ItemInstance[]): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}
