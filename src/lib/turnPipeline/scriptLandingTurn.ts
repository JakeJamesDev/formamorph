/**
 * The Script Landing's calls for the Turn Landing (ADR-0020): the During AI Output landing, the stat changes and
 * their After the AI batch, the Effect ticks and the item events. The Turn Landing takes them as one injected value.
 */
import { applyEntityStatResponse } from '@/lib/entityStats';
import type { PlayedSideStats } from '@/lib/starvation';
import { effectLog } from '@/lib/modifierSettle';
import { resolveStatNames } from '@/lib/resolveWorldNames';
import { appliedStatDeltas } from '@/lib/statChanges';
import { deltasShown } from '@/lib/statDeltaState';
import { applyStatResponse, type StatResponse, type StatUpdateDiagnostic } from '@/lib/statRequest';
import { activeStatEnabled, enabledStats, statsOffFor } from '@/lib/traitEffects';
import type { OwnerId } from '@/lib/scope';
import type { ScriptPromptHost } from '@/lib/scriptPrompts';
import type { StatClock, WorldWrites } from '@/lib/statCodeExecutor';
import type { ActionTotals, ReplayedTrigger, ScriptTrigger, StatCodeTurn, StatCodeTurnResult } from '@/lib/statCodeTurn';
import type { TurnStatGates } from '@/lib/statGates';
import type { GateStats } from '@/lib/traitGates';
import type { TraitRuntimeState, TraitWorld } from '@/lib/traitRuntime';
import type { ItemScriptEvent } from '@/lib/inventory';
import type { EffectTickCopy } from './turnEffects';
import { runEffectTickRuns, runItemEventRuns, runSkillUseRuns, runTurnSettleRuns } from './scriptLandingBetweenTurns';
import type { PlayLanding } from './playEffects';
import type { LandTarget } from './landTarget';
import {
  codeStateOf, executeReplayRun, landScriptRun, runScriptRun, type LandedScriptRun, type ScriptAssembly, type ScriptLanding, type ScriptLandingMode,
  type ScriptLandingPort, type ScriptRunInput, type ScriptLandingContext, type TurnCodeState,
} from './scriptLanding';
import type { EntityStatValues, PlayerStat, TurnSkillUse } from '@/types';
import { landsNothing } from '@/lib/chainFailure';

/** What one stat-code run left for the Turn Landing. */
export interface StatCodeLanding {
  gateStats: GateStats;
  world?: WorldWrites;
  /** The choices an After the AI batch's scripts left; absent when none changed them. */
  choices?: readonly string[];
}

/** What the During AI Output landing left: the state the After batch starts from, its world writes, and the writes the
 *  turn saves. */
export interface OutputLanding<S> {
  written: S | null;
  world?: WorldWrites;
  writes?: readonly ReplayedTrigger[];
}

/** The script runs the Turn Landing calls, in its order. `S` is the code state the runs pass along. */
export interface TurnScripts<S> {
  /** Lands the During AI Output run: the live one, or a saved turn's writes over `base`. */
  landOutputRun(saved?: { base: S; writes: readonly ReplayedTrigger[] }): Promise<OutputLanding<S>>;
  /** Lays the stat response on the stats, then runs the After the AI batch. `thresholdStats` are the played side's pre-turn
   *  stats the starvation check reads. */
  applyStatChanges(
    response: StatResponse, clock: StatClock, base: S | null, triggers: readonly ScriptTrigger[], thresholdStats: PlayedSideStats,
    gates: TurnStatGates,
  ): PromiseLike<StatCodeLanding | null>;
  /** The After the AI batch over zero asks. */
  runStatCode(
    clock: StatClock, base: S | null, triggers: readonly ScriptTrigger[], thresholdStats: PlayedSideStats, gates: TurnStatGates,
  ): PromiseLike<StatCodeLanding | null>;
  runEffectTicks(ticks: readonly EffectTickCopy[], hours: number, now: number, totals: ActionTotals): Promise<void>;
  runItemEvents(events: readonly ItemScriptEvent[], totals: ActionTotals): Promise<void>;
  /** The When Used scripts of the Skill Uses the turn landed. */
  runSkillUses(uses: readonly TurnSkillUse[], totals: ActionTotals): Promise<void>;
  /** The switch runs a settle fired from `from` to `to`, then the committed item events. */
  runSettleRuns(
    events: readonly ItemScriptEvent[], from: TraitRuntimeState, to: TraitRuntimeState, world: TraitWorld, totals: ActionTotals,
  ): Promise<void>;
}

/** The Script Landing's port with the stat response's effects. */
export interface TurnScriptsPort extends ScriptLandingPort {
  statDiagnostics: (requestId: string, diagnostics: readonly StatUpdateDiagnostic[]) => void;
  /** The response's changes show on the stat chips, which start their clear timer. */
  chipsShown: () => void;
}

/** What the live turn's runs land through. */
export type TurnScriptsLanding = PlayLanding<TurnScriptsPort, ScriptLandingContext>;

/** The live turn's During AI Output run, held until the reply landed. */
export interface HeldOutputRun {
  /** What the run left once the reply landed; null when it failed. */
  landing: () => Promise<StatCodeTurnResult | null>;
  assembly: ScriptAssembly;
}

/** The view's side of the live During AI Output landing. */
export interface LiveOutputSource {
  /** Takes the held run and ends its live shows; null when none opened. */
  takeOutputRun: () => HeldOutputRun | null;
  /** The state the On Call runs left during the reply, which the run's writes go on over. */
  readOnCallState: () => TurnCodeState | null;
  /** The output run over `base`. */
  assembleOutput: (base: TurnCodeState) => ScriptAssembly | null;
  /** The turn's own target, so a turn that never commits puts the run's writes back with its other runs'. */
  target: LandTarget;
}

/** A stat re-roll's side of the replayed During AI Output landing. */
export interface ReplayedOutputSource {
  assembleOutput: () => ScriptAssembly | null;
  prompts: ScriptPromptHost;
  /** What the replayed writes left over the saved base, their settle included. */
  landed: (left: TurnCodeState) => void;
}

/** One After the AI run of the turn. */
export interface TurnRunInput extends ScriptRunInput {
  base: TurnCodeState | null;
  gates: TurnStatGates;
}

/** The live turn's runs, or a stat re-roll's replay of them, with the output run each lands. */
export type TurnScriptsInput = {
  landing: TurnScriptsLanding;
  /** Takes this landing's reads over `base` as a call starts, and hands back what assembles its run; that answers null
   *  when the assembly failed. */
  assemblerOver: (base: TurnCodeState | null) => (run: TurnRunInput) => ScriptAssembly | null;
  /** A stat re-roll's: aborted while a run executes, the run lands nothing. */
  signal?: AbortSignal;
  resolvePH: (text: string) => string;
} & ({ mode: 'live'; live: LiveOutputSource } | { mode: 'replay'; replayed: ReplayedOutputSource });

/** A stat response laid over a turn's stats and its entities' stats, with the asks the After batch reads, by owner. */
export function askedOver(response: StatResponse, baseStats: PlayerStat[], entityBase: EntityStatValues, gates: TurnStatGates) {
  const live = new Set(enabledStats(baseStats, activeStatEnabled(baseStats, gates.player)).map((s) => s.id));
  const applied = applyStatResponse(baseStats, response, live, null);
  const entityApplied = applyEntityStatResponse(entityBase, response, (ownerId) => statsOffFor(gates.sent, ownerId));
  const asksOf = (ownerId: OwnerId) => response.updates.filter((update) => update.ownerId === ownerId);
  const entityTurn = {
    values: entityApplied.values,
    asks: Object.fromEntries(Object.keys(entityApplied.values).map((id) => [id, asksOf(id)])),
  };
  return { applied, entityApplied, asks: asksOf(null), entityTurn };
}

/** The Script Landing as the Turn Landing calls it. */
export function turnScripts(input: TurnScriptsInput): TurnScripts<TurnCodeState> {
  const { landing, assemblerOver, mode, signal, resolvePH } = input;
  const { port, target, context } = landing;
  /** A run's stats before its asks: the base's, else the player's as they stand. */
  const statsOf = (base: TurnCodeState | null) => base?.globalStats ?? target.state().globalStats;

  const runAfterBatch = (
    assemble: ReturnType<typeof assemblerOver>, before: PlayerStat[], afterAsks: PlayerStat[], asks: StatCodeTurn['asks'], clock: StatClock, base: TurnCodeState | null,
    reads: Pick<TurnRunInput, 'triggers' | 'thresholdStats' | 'gates' | 'entityTurn'>,
  ): Promise<LandedScriptRun | null> => {
    const run = assemble({ before, afterAsks, asks, clock, base, timing: 'after', ...reads });
    return run ? runScriptRun(landing, run, { mode, signal }) : Promise.resolve(null);
  };

  /** Lands an output run and waits for the runs its land fires, which After the AI reads. `followed` is the state
   *  they left; absent when none fired. */
  const landOutput = async (at: ScriptLanding, run: ScriptAssembly, result: StatCodeTurnResult, how: ScriptLandingMode) => {
    const runs: Promise<void>[] = [];
    const landed = landScriptRun({ ...at, follow: (started) => { runs.push(started); } }, run, result, { mode: how });
    if (!runs.length) return { landed };
    // A run waited for here can fire more, which join the list.
    for (let i = 0; i < runs.length; i += 1) await runs[i];
    const state = at.target.state();
    return { landed, followed: codeStateOf(at.reads(state).traitState(), state) };
  };

  const landLiveOutput = async (live: LiveOutputSource): Promise<OutputLanding<TurnCodeState>> => {
    const held = live.takeOutputRun();
    const play = context.playSignal();
    const result = await held?.landing();
    // The On Call runs landed after the run opened, so the run's writes go on over theirs.
    const onCalled = live.readOnCallState();
    if (!held || !result || !context.mounted() || play.aborted) return { written: onCalled };
    const run = onCalled ? live.assembleOutput(onCalled) : held.assembly;
    if (!run) return { written: onCalled };
    const { landed, followed } = await landOutput({ ...landing, target: live.target }, run, result, 'live');
    return { written: followed ?? landed.written ?? onCalled, world: landed.world, writes: result.outputWrites };
  };

  const landReplayedOutput = async (replayed: ReplayedOutputSource, saved: { base: TurnCodeState; writes: readonly ReplayedTrigger[] }) => {
    const run = replayed.assembleOutput();
    if (!run || signal?.aborted) return { written: saved.base };
    const play = context.playSignal();
    const stop = () => !!signal?.aborted || !context.mounted() || play.aborted;
    const result = await executeReplayRun(run, { prompts: replayed.prompts, outputWrites: saved.writes, stop })
      .catch(landsNothing('Error processing stat code:'));
    if (!result || signal?.aborted) return { written: saved.base };
    const { landed, followed } = await landOutput(landing, run, result, mode);
    // The After batch starts from the run's Effect settle too, as the live batch reads it from the store (Q29).
    const left = followed ?? landed.settled ?? landed.written ?? saved.base;
    replayed.landed(left);
    return { written: left };
  };

  return {
    landOutputRun: async (saved) => {
      if (input.mode === 'live') return landLiveOutput(input.live);
      return saved ? landReplayedOutput(input.replayed, saved) : { written: null };
    },
    applyStatChanges: async (response, clock, base, triggers, thresholdStats, gates) => {
      const assemble = assemblerOver(base);
      // A base is the pre-turn state a re-roll starts from, so repeated re-rolls never stack.
      const baseStats = statsOf(base);
      const entityBase = base ? base.entityStats ?? {} : target.state().entityStats;
      const { applied, entityApplied, asks, entityTurn } = askedOver(response, baseStats, entityBase, gates);
      const directApplied = applied.stats;
      port.statDiagnostics(response.requestId, [...applied.diagnostics, ...entityApplied.diagnostics]);
      for (const line of effectLog({ events: [...applied.events, ...entityApplied.events], playerDiagnostics: [] }, resolvePH)) port.log(line);
      // The chips show the applied change, clamped and gated, so they match the history view's diff.
      const shown = appliedStatDeltas(resolveStatNames(baseStats, resolvePH), resolveStatNames(directApplied, resolvePH));
      target.land((step) => {
        step.set('statDeltas', (prev) => deltasShown(prev, null, shown));
        target.afterLand(() => port.chipsShown());
        // Onto the latest values, owner by owner: regen and code land on these the same way.
        if (entityApplied.values !== entityBase) {
          step.set('entityStats', (prev) => ({ ...prev, ...Object.fromEntries(
            Object.entries(entityApplied.values).filter(([id, stats]) => stats !== entityBase[id] && prev[id]),
          ) }));
        }
        step.set('globalStats', directApplied);
      });
      return runAfterBatch(assemble, baseStats, directApplied, asks, clock, base, { entityTurn, thresholdStats, gates, triggers });
    },
    runStatCode: (clock, base, triggers, thresholdStats, gates) => {
      const assemble = assemblerOver(base);
      const stats = statsOf(base);
      return runAfterBatch(assemble, stats, stats, [], clock, base, { thresholdStats, gates, triggers });
    },
    runEffectTicks: (...args) => runEffectTickRuns(landing, ...args),
    runItemEvents: (...args) => runItemEventRuns(landing, ...args),
    runSkillUses: (uses, totals) => runSkillUseRuns(landing, uses, 'story', totals),
    runSettleRuns: (...args) => runTurnSettleRuns(landing, ...args),
  };
}
