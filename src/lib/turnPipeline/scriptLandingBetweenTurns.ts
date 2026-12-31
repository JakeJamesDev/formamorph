/**
 * The Script Landing's between-turns mode (ADR-0020, Q9; `SCRIPT_MODE_STEPS.betweenTurns` names how it differs):
 * switch, item and Effect runs, their nested runs and the land helpers. Each run lands through its own land step,
 * onto the latest state; this module decides which runs fire next, which wait and which run detached.
 */
import { deltasAdded } from '@/lib/statDeltaState';
import type { ItemScriptEvent } from '@/lib/inventory';
import { callsAppliedAgain, hasItemOrEffectCalls, opsOf, type ScriptCall } from '@/lib/inventory/scriptCalls';
import {
  callsOf, runEffectTick, runItemScripts, runSkillUse, runSwitchScripts, withoutBodies, withoutInventory, withPinWrites,
  type ActionTotals, type ChainedItems, type ItemRunsResult, type StatCodeTurn, type StatCodeTurnResult,
} from '@/lib/statCodeTurn';
import {
  causedSwitches, requirementOffNames, traitSwitchEvents, type CausedSwitch, type TraitRuntimeState, type TraitSwitchEvent, type TraitWorld,
} from '@/lib/traitRuntime';
import { landSwitchRun } from '@/lib/switchRunLanding';
import { filledScriptsAt, hasCode } from '@/lib/scripts';
import { switchedTraitOf } from '@/lib/sandboxSnapshot';
import { baseWritesOf, mergeWorldWrites, withoutEffects, withoutMinutes, withoutWeather } from '@/lib/worldWrites';
import { appliedStatDeltas } from '@/lib/statChanges';
import { resolveStatNames } from '@/lib/resolveWorldNames';
import { withLoreWrites } from '@/lib/loreToggles';
import { withMediaWrites } from '@/lib/mediaOverrides';
import { withOptionWrites } from '@/lib/worldOptions';
import { calendarOf, type PlayState } from '@/lib/playReads';
import type { SlotOwner } from '@/lib/bodies';
import type { RunTiming } from '@/lib/statCodeTiming';
import type { SandboxTurn, StatClock, WorldWrites } from '@/lib/statCodeExecutor';
import { remadeVerbs, type PlayerChanges } from '@/lib/scriptMemory';
import type { EffectTickCopy } from './turnEffects';
import { captureRun, carryWeather, runDropped, type RunningTurn } from './runningTurn';
import { applyScriptOps, landStatEvents } from './scriptOps';
import type { PreTurnCodeState, ScriptAssembly, ScriptLanding } from './scriptLanding';
import { commitGatedTraits, commitItemInstances, settleLive, writeTraitState } from './storeSettle';
import { landed, type LandStep } from './landTarget';
import { landLatestWeather, landOnLatestTurn } from './latestTurnLanding';
import { chainedTurn, holdingActions } from './landingChain';
import { landsNothingOn, reportChainFailure } from '@/lib/chainFailure';
import type { MemoryRowChange } from '@/lib/memoryUndo';
import type { WeatherChange } from '@/lib/weather';
import type { TriggerCause } from '@/lib/triggerArgs';
import type { BodyPick, Effect, Item, ItemInstance, PlayerStat, Skill, TurnSkillUse } from '@/types';

/** A stat re-roll a run started in: its signal stops the run, and its changes shape what lands on the latest turn. */
export interface RerollRun {
  readonly signal: { readonly aborted: boolean };
  changes?: PlayerChanges;
  /** Takes memory rows a write changed during the re-roll, so that its put-back covers them. */
  takeRows?: (changes: readonly MemoryRowChange[]) => void;
}

/** The view's side of the runs between turns. */
export interface BetweenTurnsContext {
  /** The turn as a run reads it now: the turn in progress, else the between-turns read. */
  turnRead: () => SandboxTurn;
  /** One run's assembly over `stats` and the live state `base`; null when its set-up failed. `world` is the one its
   *  traits hold under when it differs from the state's own. */
  assemble: (stats: PlayerStat[], base: PreTurnCodeState, timing: RunTiming, clock: StatClock, world?: TraitWorld) => ScriptAssembly | null;
  /** A turn runs, which settles at its commit and takes the held writes. */
  turnRunning: () => boolean;
  /** The stat re-roll running now, if any. */
  reroll: () => RerollRun | null;
  /** The world's items, whose scripts item events fire. */
  items: readonly Item[] | undefined;
  /** The world's Effects, whose Each Turn scripts tick. */
  effects: readonly Effect[] | undefined;
  /** The world's Skills, whose When Used scripts a Skill Use fires. */
  skills: readonly Skill[] | undefined;
  /** Who holds an Effect copy, as its run reads it. */
  holderOf: (holderId: string) => SlotOwner;
  resolvePH: (text: string) => string;
  /** Bumped when a listed action is undone, so the runs it started land nothing. */
  itemRunGeneration: () => number;
  /** The turn in flight, which a run captures at its start. */
  runningTurn: () => RunningTurn | null;
  /** The names a script's diary lines land under, by entity id. */
  diaryNames: Readonly<Record<string, string>>;
}

/** The between-turns half's own effect. */
export interface BetweenTurnsEffects {
  /** Reports a Weather Change when what the player experiences differs. */
  weatherChange: (change: WeatherChange | null) => void;
}

/** The arguments of an Item Instance commit, after its step, reads and effects. */
export type ItemCommitArgs = Parameters<typeof commitItemInstances> extends [unknown, unknown, unknown, ...infer Rest] ? Rest : never;

/** The live state a run between turns starts over: `state`'s pins, lore and media, and `traits`. */
const liveBaseOf = (state: PlayState, traits: TraitRuntimeState): PreTurnCodeState => ({
  codePins: state.codePins, loreToggles: state.loreToggles, mediaOverrides: state.mediaOverrides,
  globalTraits: traits.traits, disabledTraitIds: traits.disabledTraitIds,
  appliedTraitValues: traits.appliedValues, cascadeOffTraitIds: traits.cascadeOffTraitIds ?? {}, ownedTraits: traits.ownedTraits ?? {},
  entityStats: traits.entityStats ?? {},
});

/** The story clock a run outside a turn's own batches reads: a Running Turn's latest, else the state's. */
const clockOf = ({ context }: ScriptLanding, state: PlayState): Pick<StatClock, 'elapsedHours' | 'calendar'> => ({
  elapsedHours: context.runningTurn()?.reads.clock ?? state.gameTime, calendar: calendarOf(state.startHour),
});

/** `run`'s turn with no action, as the mode reads it (`readsAction`). */
const uncausedTurn = (at: ScriptLanding, run: ScriptAssembly, stopped: () => boolean): StatCodeTurn => chainedTurn(
  at.context, { ...run.turn, state: { ...run.turn.state, turn: { ...at.context.turnRead(), action: "" } } }, stopped,
);

/** A run's held writes on the latest turn: held for the running turn's stream and commit, else written now. */
function landOnLatest(at: ScriptLanding, step: LandStep, ran: WorldWrites | undefined, reroll: RerollRun | null): void {
  const writes = reroll ? remadeVerbs(ran, reroll.changes) : ran;
  if (!at.context.turnRunning()) {
    landOnLatestTurn(at, step, writes, reroll?.changes);
    return;
  }
  step.set('heldWrites', (prev) => mergeWorldWrites(prev, writes));
  if (reroll?.changes) step.set('heldChanges', reroll.changes);
}

/** Lands a run between turns (`landsWhole` off): only what it changed lands on the state play reached meanwhile.
 *  `itemRun` is an item or Effect run's item writes and calls. Returns its held writes (`writesLatestTurn`), the inventory,
 *  Effect, Body and weather writes it landed taken out, and the automatic unequips its settle found. */
export function landBetweenTurnsRun(
  at: ScriptLanding, step: LandStep, run: ScriptAssembly, result: StatCodeTurnResult, totals: ActionTotals,
  itemRun?: Pick<RunWrites, 'items' | 'calls'>,
): { left: WorldWrites | undefined; unequips: readonly ItemScriptEvent[] } {
  const { port, context } = at;
  const { stats, held, entityPrevious, world, resolvePH } = run;
  const reads = at.reads(step.state);
  landStatEvents(port, result.statEvents, resolvePH);
  const latest = reads.traitState();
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
  writeTraitState(step, reads.recordOwned, landed);
  // Options and the weather apply before any settle reads them. During a turn the commit lands the weather, and one
  // set after the commit waits for the turn's end.
  step.set('worldOptionValues', (prev) => withOptionWrites(prev, result.optionWrites));
  const weatherLands = !context.turnRunning();
  if (weatherLands) landLatestWeather(at, step, result.worldWrites?.weather);
  else carryWeather(context.runningTurn(), result.worldWrites?.weather);
  step.set('codePins', (prev) => withPinWrites(prev, result.pinWrites));
  step.set('loreToggles', (prev) => withLoreWrites(prev, result.loreWrites));
  step.set('mediaOverrides', (prev) => withMediaWrites(prev, result.mediaWrites));
  ranTraits?.log.forEach((line, i) => {
    const trait = ranTraits.logTraits?.[i];
    if (!trait || !dropped.has(trait)) port.log(line);
  });
  step.set('statDeltas', (prev) => deltasAdded(prev, null, appliedStatDeltas(resolveStatNames(latest.stats, resolvePH), resolveStatNames(landed.stats, resolvePH))));
  const writes = { ...runWritesOf(result), ...itemRun };
  // A trait or Body change settles at once between turns, as a Traits tab toggle does (Q56). A running turn settles at its commit.
  const unequips = settleRunWrites(at, step, writes, totals, latest, landed !== latest && !context.turnRunning());
  // A run between turns moves no story time, so the reply's Scripts do not hear its minutes. An item run's Body writes
  // landed with its items.
  const heard = itemRun ? withoutBodies(result.worldWrites) : result.worldWrites;
  at.heard?.({ ...result, worldWrites: withoutMinutes(heard) });
  const left = withoutEffects(withoutBodies(withoutInventory(result.worldWrites)));
  return { left: weatherLands ? withoutWeather(left) : left, unequips };
}

/** What a commit switched: the traits before and after, the world the later ones hold under, and the action's totals.
 *  A persona change passes the world the earlier ones held under as `fromWorld`. `toggled` is the trait the player
 *  switched, which reads `'player'`. */
type SwitchCommit = [
  from: TraitRuntimeState, to: TraitRuntimeState, world: TraitWorld, totals: ActionTotals,
  switched?: { fromWorld?: TraitWorld; toggled?: CausedSwitch },
];

/** The When a Trait Switches runs of every trait an in-play action switched, over the state the action left; their
 *  writes land at once (Q12, Q47). */
export const fireSwitchRuns = async (at: ScriptLanding, ...commit: SwitchCommit): Promise<void> => startSwitchRuns(at, ...commit);

/** Whether `events` have a Script to run over `turn`: a switched trait's own, the world's or a stat's. */
const firesScript = ({ worldScripts, state }: StatCodeTurn, events: readonly TraitSwitchEvent[], worlds: readonly TraitWorld[]): boolean =>
  [
    { scripts: worldScripts }, ...state.stats, ...(state.owners ?? []).flatMap((owner) => owner.stats),
    ...events.flatMap((event) => worlds.flatMap((world) => switchedTraitOf(event, world) ?? [])),
  ].some((home) => filledScriptsAt(home, 'switch').length > 0);

/** `fireSwitchRuns` for a caller that waits only for a run that started: undefined when no Script runs. */
export function startSwitchRuns(
  at: ScriptLanding, ...[from, to, world, totals, { fromWorld = world, toggled } = {}]: SwitchCommit
): Promise<void> | undefined {
  const events = causedSwitches(traitSwitchEvents(from, to, world, fromWorld), 'player', toggled ? [toggled] : []);
  if (!events.length) return undefined;
  const state = at.target.state();
  // The run reads `world`, which a persona change's gates differ from the state's in.
  const run = at.context.assemble(to.stats, liveBaseOf(state, to), 'switch', { deltaHours: 0, ...clockOf(at, state) }, world);
  if (!run || !firesScript(run.turn, events, [world, fromWorld])) return undefined;
  return runSwitches(at, run, events, fromWorld === world ? undefined : fromWorld, totals);
}

async function runSwitches(
  at: ScriptLanding, run: ScriptAssembly, events: readonly TraitSwitchEvent[], switchedFrom: TraitWorld | undefined, totals: ActionTotals,
): Promise<void> {
  const { context } = at;
  const reroll = context.reroll();
  const play = context.playSignal();
  const stopped = () => !context.mounted() || play.aborted || !!reroll?.signal.aborted;
  await holdingActions(context, [play, reroll?.signal], async () => {
    try {
      // No action caused a player's switch, so it reads none, even while a turn runs.
      const played = uncausedTurn(at, run, stopped);
      const turn = switchedFrom ? { ...played, switchedFrom } : played;
      const result = await runSwitchScripts(turn, events, totals);
      if (!result || stopped()) return;
      at.target.land((step) => {
        const { left, unequips } = landBetweenTurnsRun(at, step, run, result, totals);
        if (unequips.length) startOnceLanded(at, () => runItemEventRuns(at, unequips, totals));
        landOnLatest(at, step, left, reroll);
      });
    } catch (error) {
      reportChainFailure("Error processing stat code:", error);
    }
  });
}

/** Starts the runs `step` fires once it landed, detached unless the landing follows them. */
export function startOnceLanded(at: ScriptLanding, start: () => Promise<void> | undefined): void {
  at.target.afterLand(() => {
    const run = start();
    if (run) at.follow?.(run);
  });
}

/** A commit of Item Instances in `step`; its switch scripts fire once the step landed. Hands back its item events. */
export function commitItems(at: ScriptLanding, step: LandStep, totals: ActionTotals, ...commit: ItemCommitArgs): readonly ItemScriptEvent[] {
  const committed = commitItemInstances(step, at.reads(step.state), at.port, ...commit);
  startOnceLanded(at, () => startSwitchRuns(at, committed.from, committed.to, committed.world, totals));
  return committed.events;
}

/** An item or Effect run's writes landed in one land step; resolves with the automatic unequips its settle found. */
function landItemRun(
  at: ScriptLanding, run: ScriptAssembly, ran: ItemRunsResult, start: readonly ItemInstance[], totals: ActionTotals, reroll: RerollRun | null,
): Promise<readonly ItemScriptEvent[]> {
  return landed(at.target, (step) => {
    // Body writes apply with the runs' item writes, which the chain checked under them.
    const lands = ran.instances !== start || hasItemOrEffectCalls(ran.calls);
    const items: RunItems | undefined = lands
      ? { from: start, instances: ran.instances, log: ran.diagnostics, offByBody: ran.offByBody }
      : undefined;
    let unequips: readonly ItemScriptEvent[];
    if (ran.result) {
      const landedRun = landBetweenTurnsRun(at, step, run, ran.result, totals, items && { items, calls: ran.calls });
      landOnLatest(at, step, landedRun.left, reroll);
      unequips = landedRun.unequips;
    } else unequips = settleRunWrites(at, step, { items, calls: ran.calls }, totals, at.reads(step.state).traitState());
    if (!lands) for (const line of ran.diagnostics) at.port.log(line);
    return unequips;
  });
}

/** The item scripts of `events`, fired at `depth`, over the committed state; their writes land at once (Q66). The
 *  automatic unequips of their commit fire one level deeper, awaited; past the cap a write lands and fires nothing. */
export async function runItemEventRuns(at: ScriptLanding, events: readonly ItemScriptEvent[], totals: ActionTotals, depth = 1): Promise<void> {
  const { context } = at;
  const scripted = new Set((context.items ?? []).filter((item) => item.scripts?.some(hasCode)).map((item) => item.id));
  if (!events.some((event) => scripted.has(event.itemId))) return;
  const state = at.target.state();
  const live = at.reads(state).traitState();
  const run = context.assemble(live.stats, liveBaseOf(state, live), events[0].timing, { deltaHours: 0, ...clockOf(at, state) });
  if (!run) return;
  const generation = context.itemRunGeneration();
  const captured = captureRun(context.runningTurn());
  const reroll = context.reroll();
  const play = context.playSignal();
  // A discarded own turn, a discard that puts items back, or a stopped re-roll drops the run.
  const stopped = () => !context.mounted() || play.aborted || generation !== context.itemRunGeneration() || runDropped(captured) || !!reroll?.signal.aborted;
  await holdingActions(context, [play, reroll?.signal], async () => {
    try {
      const turn = uncausedTurn(at, run, stopped);
      const start = turn.state.itemInstances ?? [];
      const ran = await runItemScripts(turn, events, turn.inventory, { depth, totals });
      if (stopped()) return;
      const unequips = await landItemRun(at, run, ran, start, totals, reroll);
      if (unequips.length) await runItemEventRuns(at, unequips, totals, depth + 1);
    } catch (error) {
      reportChainFailure("Error running item scripts:", error);
    }
  });
}

/** The item events a commit settled, run over the latest state; undefined when there are none. */
export const runCommittedEvents = (at: ScriptLanding, events: readonly ItemScriptEvent[], totals: ActionTotals): Promise<void> | undefined => (
  events.length ? runItemEventRuns(at, events, totals) : undefined
);

/**
 * The Each Turn scripts of `ticks`, in order, over the committed state, at `now`, the turn's end, after a turn of
 * `hours`. A copy no longer held when its tick comes is skipped. Each tick's writes land before the next runs (R29).
 */
export function runEffectTickRuns(at: ScriptLanding, ticks: readonly EffectTickCopy[], hours: number, now: number, totals: ActionTotals): Promise<void> {
  const { context } = at;
  const byId = new Map((context.effects ?? []).map((effect) => [effect.id, effect]));
  return landEachRun(at, ticks, totals, (error) => reportChainFailure("Error running Each Turn scripts:", error), (tick) => {
    const effect = byId.get(tick.effectId);
    const state = at.target.state();
    const held = state.modifiers[tick.holderId]?.some((copy) => copy.copyId === tick.copyId);
    if (!effect || !held) return null;
    const reads = at.reads(state);
    const live = reads.traitState();
    const run = context.assemble(
      live.stats, liveBaseOf(state, live), 'eachTurn', { deltaHours: hours, elapsedHours: now, calendar: calendarOf(state.startHour) }, reads.gatedWorld(),
    );
    const tickRun = { effect, effectName: context.resolvePH(effect.name), holder: context.holderOf(tick.holderId), minutes: Math.round(hours * 60) };
    return run && { run, execute: (turn) => runEffectTick(turn, tickRun, turn.inventory, totals) };
  });
}

/** The When Used scripts of `uses`, in landing order, over the committed state. Each use's writes land before the next
 *  runs. A Skill the world lost since runs nothing. */
export function runSkillUseRuns(at: ScriptLanding, uses: readonly TurnSkillUse[], by: TriggerCause, totals: ActionTotals): Promise<void> {
  const { context } = at;
  const byId = new Map((context.skills ?? []).map((skill) => [skill.id, skill]));
  const scripted = uses.filter(({ skillId }) => byId.get(skillId)?.scripts?.some(hasCode));
  if (!scripted.length) return Promise.resolve();
  return landEachRun(at, scripted, totals, (error) => reportChainFailure("Error running When Used scripts:", error), ({ user, skillId, targets, hit }) => {
    const skill = byId.get(skillId)!;
    const state = at.target.state();
    const live = at.reads(state).traitState();
    const run = context.assemble(live.stats, liveBaseOf(state, live), 'used', { deltaHours: 0, ...clockOf(at, state) });
    const use = { skill, skillName: context.resolvePH(skill.name), user, args: { by, targets, hit } };
    return run && { run, execute: (turn) => runSkillUse(turn, use, turn.inventory, totals) };
  });
}

/** One run per item of `list`, each over the state the one before landed; `open` assembles it, or skips it with null. */
async function landEachRun<T>(
  at: ScriptLanding, list: readonly T[], totals: ActionTotals, onFailure: (error: unknown) => void,
  open: (one: T) => { run: ScriptAssembly; execute: (turn: StatCodeTurn) => Promise<ItemRunsResult> } | null,
): Promise<void> {
  const { context } = at;
  const generation = context.itemRunGeneration();
  const captured = captureRun(context.runningTurn());
  const reroll = context.reroll();
  const play = context.playSignal();
  // A discarded own turn, a discard that puts items back, or a stopped re-roll drops the runs left.
  const dropped = () => !context.mounted() || play.aborted || generation !== context.itemRunGeneration() || runDropped(captured) || !!reroll?.signal.aborted;
  await holdingActions(context, [play, reroll?.signal], async () => {
    for (const one of list) {
      if (dropped()) return;
      const opened = open(one);
      if (!opened) continue;
      try {
        const turn = uncausedTurn(at, opened.run, dropped);
        const start = turn.state.itemInstances ?? [];
        const ran = await opened.execute(turn);
        if (dropped()) return;
        const unequips = await landItemRun(at, opened.run, ran, start, totals, reroll);
        if (unequips.length) await runItemEventRuns(at, unequips, totals);
      } catch (error) {
        onFailure(error);
        // A stop or a failed sandbox lands no later run.
        if (landsNothingOn(error)) return;
      }
    }
  });
}

/** What a run's item writes left. */
export type RunItems = Pick<ChainedItems, 'from' | 'instances' | 'log' | 'offByBody' | 'requirementsOnly'>;

/** The item, Effect and Body writes one settle lands for a run. */
export interface RunWrites {
  items?: RunItems;
  /** Its item and Effect calls in call order. Absent ⇒ none. */
  calls?: readonly ScriptCall[];
  baseWrites?: Record<string, BodyPick>;
}

/** The writes `result` still holds for a settle. An item or Effect run returns its item writes apart. */
export function runWritesOf(result: StatCodeTurnResult): RunWrites {
  const baseWrites = baseWritesOf(result.worldWrites);
  const calls = callsOf(result);
  return {
    ...(result.worldWrites?.inventory?.length && result.items ? { items: result.items } : {}),
    ...(hasItemOrEffectCalls(calls) ? { calls } : {}),
    ...(baseWrites ? { baseWrites } : {}),
  };
}

/** Whether a settle of `writes` leaves a misfit Body to the commit: a Requirements unequip is its only change. */
export const keepsMisfits = ({ items, calls, baseWrites }: RunWrites): boolean =>
  !!items?.requirementsOnly && !calls?.some((call) => call.kind === 'effect') && !baseWrites;

/** Shows every trait the run turned off through a requirement, the chain's own and the settle's, as a Script's. */
function showScriptCascade(at: ScriptLanding, step: LandStep, before: TraitRuntimeState, shownBefore: PlayState['traitCascade']): void {
  const reads = at.reads(step.state);
  const off = requirementOffNames(before, reads.traitState(), reads.gatedWorld(), (trait) => at.context.resolvePH(trait.name));
  if (off.length) step.set('traitCascade', { off, because: { kind: 'script' } });
  // This step's settle named a trait that a later pass brought back.
  else if (step.state.traitCascade !== shownBefore) step.set('traitCascade', null);
}

/**
 * The one settle of a run's item, Effect and Body writes, over a state that already holds its stats and traits.
 * `full` also settles a run of only traits or stats (Q56). The caller fires the returned unequips.
 */
export function settleRunWrites(
  at: ScriptLanding, step: LandStep, writes: RunWrites, totals: ActionTotals, before: TraitRuntimeState, full = false,
): readonly ItemScriptEvent[] {
  const shown = step.state.traitCascade;
  const unequips = settleOnce(at, step, writes, totals, full);
  showScriptCascade(at, step, before, shown);
  return unequips;
}

function settleOnce(at: ScriptLanding, step: LandStep, writes: RunWrites, totals: ActionTotals, full: boolean): readonly ItemScriptEvent[] {
  const { items, calls = [], baseWrites } = writes;
  if (!items && !calls.length) {
    if (baseWrites || full) settleBodyWrites(at, step, totals, baseWrites);
    return [];
  }
  const live = step.state.itemInstances;
  let landed: { instances: readonly ItemInstance[]; lines: readonly string[]; calls: readonly ScriptCall[] };
  if (!items) landed = { instances: live, lines: [], calls };
  else if (sameInstances(live, items.from)) landed = { instances: items.instances, lines: items.log, calls };
  else {
    const again = applyScriptOps(at.reads(step.state).inventoryReads(() => step.state.effectTime), live, opsOf(calls), undefined, undefined, baseWrites);
    landed = { instances: again.instances, lines: again.diagnostics, calls: callsAppliedAgain(calls, again) };
  }
  return commitItems(
    at, step, totals, landed.instances, live, landed.lines, [], undefined, baseWrites, items?.offByBody, landed.calls,
    !full && keepsMisfits(writes), { kind: 'script' },
  );
}

/** The step's Item Instances and traits settled at once, with the base Bodies a script wrote: a Body or trait change
 *  unequips, fires When Unequipped and writes the Body line now, as a Traits tab toggle does (Q56). */
export function settleBodyWrites(at: ScriptLanding, step: LandStep, totals: ActionTotals, baseWrites?: Record<string, BodyPick>): void {
  const reads = at.reads(step.state);
  const settled = settleLive(step.state, reads, baseWrites);
  if (!settled) return;
  const events = commitGatedTraits(step, reads, at.port, settled.result, { kind: 'script' }, settled.from);
  startOnceLanded(at, () => runCommittedEvents(at, events, totals));
  if (settled.result.state !== settled.from) startOnceLanded(at, () => startSwitchRuns(at, settled.from, settled.result.state, settled.world, totals));
}

/** A panel write committed: the panel's own events and the commit's automatic unequips run in one batch. */
export async function runPanelCommit(at: ScriptLanding, totals: ActionTotals, events: readonly ItemScriptEvent[], ...commit: ItemCommitArgs): Promise<void> {
  const unequips = await landed(at.target, (step) => commitItems(at, step, totals, ...commit));
  return runItemEventRuns(at, [...events, ...unequips], totals);
}

/** The runs a turn's settle fires, awaited so the turn's snapshot holds their writes: its switch scripts, then its
 *  item events unless play stopped meanwhile. */
export function runTurnSettleRuns(
  at: ScriptLanding, events: readonly ItemScriptEvent[], from: TraitRuntimeState, to: TraitRuntimeState, world: TraitWorld, totals: ActionTotals,
): Promise<void> {
  const reroll = at.context.reroll()?.signal;
  const play = at.context.playSignal();
  return fireSwitchRuns(at, from, to, world, totals)
    .then(() => (events.length && !play.aborted && !reroll?.aborted ? runCommittedEvents(at, events, totals) : undefined));
}

/** Whether two lists hold the same Item Instances. */
export function sameInstances(a: readonly ItemInstance[], b: readonly ItemInstance[]): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}
