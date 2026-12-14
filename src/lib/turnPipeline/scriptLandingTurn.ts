/**
 * The Script Landing's calls for the Turn Landing (ADR-0020): the During AI Output landing, the stat changes and
 * their After the AI batch, the Effect ticks and the item events. The Turn Landing takes them as one injected value.
 */
import { applyEntityStatResponse } from '@/lib/entityStats';
import type { PlayedSideStats } from '@/lib/starvation';
import { effectLog } from '@/lib/modifierSettle';
import { resolveStatNames } from '@/lib/resolveWorldNames';
import { appliedStatDeltas } from '@/lib/statChanges';
import { applyStatResponse, type StatResponse, type StatUpdateDiagnostic } from '@/lib/statRequest';
import { activeStatEnabled, enabledStats, statsOffFor } from '@/lib/traitEffects';
import type { OwnerId } from '@/lib/scope';
import type { ScriptPromptHost } from '@/lib/scriptPrompts';
import type { StatClock, WorldWrites } from '@/lib/statCodeExecutor';
import type { ActionTotals, ReplayedTrigger, ScriptTrigger, StatCodeTurn, StatCodeTurnResult } from '@/lib/statCodeTurn';
import type { TurnStatGates } from '@/lib/statGates';
import type { GateStats } from '@/lib/traitGates';
import type { ItemScriptEvent } from '@/lib/inventory';
import type { EffectTickCopy } from './turnEffects';
import { runEffectTickRuns, runItemEventRuns, type BetweenTurnsPort } from './scriptLandingBetweenTurns';
import {
  awaitSettleBase, executeReplayRun, landScriptRun, runScriptRun, type LandedScriptRun, type ScriptAssembly, type ScriptLandingPort, type ScriptRunInput,
  type TurnCodeState,
} from './scriptLanding';
import type { EntityStatValues, PlayerStat } from '@/types';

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
}

/** The Script Landing's port with what the stat response's landing reads and commits. */
export interface TurnScriptsPort extends ScriptLandingPort {
  /** The player's stats as they stand, which a run with no base starts from. */
  readStats: () => PlayerStat[];
  readEntityStats: () => EntityStatValues;
  statDiagnostics: (requestId: string, diagnostics: readonly StatUpdateDiagnostic[]) => void;
  /** Shows the response's applied changes on the stat chips. */
  showStatDeltas: (changes: Record<string, number>) => void;
}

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
  /** A turn that never commits puts the output writes back with the before box's. */
  holdBeforeBoxUndo: () => void;
}

/** A stat re-roll's side of the replayed During AI Output landing. */
export interface ReplayedOutputSource {
  /** Resolves once the run's settles can read what the re-roll queued. */
  awaitLandedWrites: () => Promise<void>;
  assembleOutput: () => ScriptAssembly | null;
  prompts: ScriptPromptHost;
  /** What the replayed writes landed, over the saved base. */
  landed: (run: LandedScriptRun, base: TurnCodeState) => void;
}

/** One After the AI run of the turn. */
export interface TurnRunInput extends ScriptRunInput {
  base: TurnCodeState | null;
  gates: TurnStatGates;
}

/** The live turn's runs, or a stat re-roll's replay of them, with the output run each lands. */
export type TurnScriptsInput = {
  port: TurnScriptsPort;
  betweenTurns: BetweenTurnsPort;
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
  const { port, betweenTurns, assemblerOver, mode, signal, resolvePH } = input;
  /** A run's stats before its asks: the base's, else the player's as they stand. */
  const statsOf = (base: TurnCodeState | null) => base?.globalStats ?? port.readStats();

  const runAfterBatch = (
    assemble: ReturnType<typeof assemblerOver>, before: PlayerStat[], afterAsks: PlayerStat[], asks: StatCodeTurn['asks'], clock: StatClock, base: TurnCodeState | null,
    reads: Pick<TurnRunInput, 'triggers' | 'thresholdStats' | 'gates' | 'entityTurn'>,
  ): Promise<LandedScriptRun | null> => {
    const run = assemble({ before, afterAsks, asks, clock, base, timing: 'after', ...reads });
    return run ? runScriptRun(port, run, { mode, signal }) : Promise.resolve(null);
  };

  const landLiveOutput = async (live: LiveOutputSource): Promise<OutputLanding<TurnCodeState>> => {
    const held = live.takeOutputRun();
    const play = port.playSignal();
    const result = await held?.landing();
    if (result) await awaitSettleBase(port, result);
    // The On Call runs landed after the run opened, so the run's writes go on over theirs.
    const onCalled = live.readOnCallState();
    if (!held || !result || !port.mounted() || play.aborted) return { written: onCalled };
    const run = onCalled ? live.assembleOutput(onCalled) : held.assembly;
    if (!run) return { written: onCalled };
    const { written, world } = landScriptRun(port, run, result, { mode: 'live' });
    if (written) live.holdBeforeBoxUndo();
    return { written: written ?? onCalled, world, writes: result.outputWrites };
  };

  const landReplayedOutput = async (replayed: ReplayedOutputSource, saved: { base: TurnCodeState; writes: readonly ReplayedTrigger[] }) => {
    // The writes' settles read the live state, so it must hold what the reset and the replay queued.
    await replayed.awaitLandedWrites();
    const run = signal?.aborted ? null : replayed.assembleOutput();
    if (!run) return { written: saved.base };
    const result = await executeReplayRun(run, { prompts: replayed.prompts, outputWrites: saved.writes });
    if (signal?.aborted) return { written: saved.base };
    const landed = landScriptRun(port, run, result, { mode });
    replayed.landed(landed, saved.base);
    return { written: landed.written ?? saved.base };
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
      const entityBase = base ? base.entityStats ?? {} : port.readEntityStats();
      const { applied, entityApplied, asks, entityTurn } = askedOver(response, baseStats, entityBase, gates);
      const directApplied = applied.stats;
      port.statDiagnostics(response.requestId, [...applied.diagnostics, ...entityApplied.diagnostics]);
      for (const line of effectLog({ events: [...applied.events, ...entityApplied.events], playerDiagnostics: [] }, resolvePH)) port.log(line);
      // Onto the latest values, owner by owner: regen and code land on these the same way.
      if (entityApplied.values !== entityBase) {
        port.entityStats((prev) => ({ ...prev, ...Object.fromEntries(
          Object.entries(entityApplied.values).filter(([id, stats]) => stats !== entityBase[id] && prev[id]),
        ) }));
      }
      // The chips show the applied change, clamped and gated, so they match the history view's diff.
      port.showStatDeltas(appliedStatDeltas(resolveStatNames(baseStats, resolvePH), resolveStatNames(directApplied, resolvePH)));
      port.stats(() => directApplied);
      return runAfterBatch(assemble, baseStats, directApplied, asks, clock, base, { entityTurn, thresholdStats, gates, triggers });
    },
    runStatCode: (clock, base, triggers, thresholdStats, gates) => {
      const assemble = assemblerOver(base);
      const stats = statsOf(base);
      return runAfterBatch(assemble, stats, stats, [], clock, base, { thresholdStats, gates, triggers });
    },
    runEffectTicks: (...args) => runEffectTickRuns(betweenTurns, ...args),
    runItemEvents: (...args) => runItemEventRuns(betweenTurns, ...args),
  };
}
