/**
 * The Running Turn: what one turn in flight keeps for its runs, from send until its Turn Landing ends or it is
 * discarded. Between turns there is none, and runs read the live game. A stat re-roll runs as one of its own.
 */
import type { Named } from '@/lib/characterIds';
import { advancedStatClock, clockHours } from '@/lib/gameClock';
import type { CastNames } from '@/lib/castNames';
import type { LatestValues } from '@/lib/gateWorld';
import type { OutputRun } from '@/lib/outputRun';
import type { SandboxMemory, SandboxTurn, StatClock } from '@/lib/statCodeExecutor';
import type { WorldToolTurn } from '@/lib/tools/worldToolTurn';
import type { PlaythroughState } from '@/lib/playthroughState';
import type { SliceAccess, WrittenSlices } from '@/lib/sliceStore';
import type { Choice, GameLocation, ModifierLedger, SceneEntity, WeatherKind, WorldOptionValues } from '@/types';
import type { LandTarget } from './landTarget';
import type { ScriptAssembly, TurnCodeState } from './scriptLanding';
import type { ScriptBook } from './turnLanding';

export type RunningTurnKind = 'live' | 'reroll';

/** How a record ends without putting anything back (R10). */
export type RunningTurnEnd = 'landed' | 'kept' | 'dropped';

/** What the turn's scripts read in place of the live game. Null reads the live value. */
export interface TurnScriptReads {
  /** Where the turn stands, ahead of the render that commits a move. */
  location: GameLocation | null;
  /** The cast, ahead of the write that commits it: the followers once the move settles (Q220), then the moves and
   *  pulls for the After batch (Q218), with the story minute it was placed at. */
  book: ScriptBook | null;
  /** Who a replayed turn's scripts read as in scene. */
  scene: string[] | null;
  /** The turn as `turn` reads it. */
  turn: SandboxTurn | null;
  /** The memories every run reads, taken once as the turn starts (Q40). */
  memories: SandboxMemory[] | null;
  /** The latest story hours of the turn: what its clock advances reached (Q45), and its end once its replies land. Null
   *  when the state's holds. */
  clock: number | null;
  /** The Effect Copies held as the Turn Landing began. A copy it starts or refreshes moves with the turn's end. */
  copiesBefore: ModifierLedger | null;
  /** The latest Options the turn's store or draft holds, read in place of the Options in the state the turn was sent from. */
  options: (() => WorldOptionValues) | null;
  /** The turn's latest weather, read in place of the state's until the commit. Null when the state's holds. */
  weather: WeatherKind | null;
  /** The names that the turn this one re-rolls gave its characters. */
  replaced?: readonly Named[];
  /** The commit landed the turn's weather, so a later run's weather waits for the turn's end. */
  weatherLanded: boolean;
  /** The names of the cast and the places, which the turn's Scripts can change. Null when no turn follows them. */
  names: CastNames | null;
}

/** Each slice the turn's runs wrote, with its value from before their first write (Q17). */
export type TurnWrites = Readonly<Partial<PlaythroughState>>;

/** The During AI Output run, held until the Turn Landing lands its writes. */
export interface HeldOutputRun {
  run: OutputRun;
  assembly: ScriptAssembly;
}

/** What the turn carries between its runs. */
export interface TurnRunState {
  /** The state the Before the AI runs left, which the turn's later runs read. */
  beforeBox: TurnCodeState | null;
  /** The state the On Call runs left, which the output run and the After batch land over. */
  onCall: TurnCodeState | null;
  output: HeldOutputRun | null;
  /** The World Tool calls, whose After triggers the commit fires. */
  worldTools: WorldToolTurn | null;
  /** The on-screen list the send found, under the names the turn before stored. Null until the turn takes the list over. */
  sceneBefore: readonly SceneEntity[] | null;
}

export interface RunningTurn {
  readonly kind: RunningTurnKind;
  readonly reads: TurnScriptReads;
  readonly carried: TurnRunState;
}

/** What a discard hands back: the slices to put back, and whether the turn's runs wrote any slice. */
export interface TurnPutBack {
  slices: TurnWrites;
  wrote: boolean;
}

export const NOTHING_BACK: TurnPutBack = { slices: {}, wrote: false };

type SliceSet = Partial<Record<keyof PlaythroughState, true>>;

/** The slices a discard clears instead of putting back: the view drops the bar deltas whole. */
const CLEARED_SLICES: SliceSet = { statDeltas: true };

/** The item slices whose put-back drops runs in flight. */
const ITEM_SLICES: SliceSet = { itemInstances: true, itemEffects: true, modifiers: true, bodies: true };

/** How each record ended; absent while it runs. */
const ends = new WeakMap<RunningTurn, RunningTurnEnd | 'discarded'>();

/** What each record's runs wrote, kept apart from the record so only this module writes it. */
const writes = new WeakMap<RunningTurn, Partial<PlaythroughState>>();

/** How many discards put back an item slice so far; one count for the one game view. */
let itemPutBacks = 0;

/** A new record of `kind`, reading `reads` and live for the rest. */
export function startRunningTurn(kind: RunningTurnKind, reads: Partial<TurnScriptReads> = {}): RunningTurn {
  return {
    kind,
    reads: { location: null, book: null, scene: null, turn: null, memories: null, clock: null, copiesBefore: null, options: null, weather: null, weatherLanded: false, names: null, ...reads },
    carried: { beforeBox: null, onCall: null, output: null, worldTools: null, sceneBefore: null },
  };
}

/** Ends `turn` with nothing put back. A record that already ended keeps its first end. */
export function endRunningTurn(turn: RunningTurn, how: RunningTurnEnd): void {
  if (!ends.has(turn)) ends.set(turn, how);
}

/** The latest values `turn`'s gates and runs read in place of the state's. */
export const latestOf = (turn: RunningTurn | null): LatestValues => (turn ? {
  optionValues: turn.reads.options?.(), weather: turn.reads.weather ?? undefined,
  ...(turn.reads.clock !== null && { clock: { elapsedHours: turn.reads.clock } }),
} : {});

/** Carries the weather a run of `turn` set to the turn's later runs and settles, until the commit. */
export function carryWeather(turn: RunningTurn | null, weather: WeatherKind | undefined): void {
  if (turn && weather && !turn.reads.weatherLanded) turn.reads.weather = weather;
}

/** Carries the `minutes` a run of `turn` that started at `clock` advanced to the turn's later runs and settles. */
export function carryClock(turn: RunningTurn | null, clock: StatClock, minutes: number | undefined): void {
  if (!turn || minutes === undefined) return;
  // Onto the latest time: a held run opened ahead of the On Call runs that landed since.
  turn.reads.clock = clockHours(advancedStatClock({ ...clock, elapsedHours: turn.reads.clock ?? clockHours(clock) }, minutes));
}

/** Adds one land step's written-slice record to `turn`'s; a slice keeps the value from before its first write. */
export function recordTurnWrites(turn: RunningTurn, written: WrittenSlices<PlaythroughState>): void {
  const mine = writes.get(turn) ?? {};
  writes.set(turn, { ...written, ...mine });
}

/** What `turn`'s runs wrote so far. */
export const turnWrites = (turn: RunningTurn): TurnWrites => writes.get(turn) ?? {};

/** `target` for `turn`'s own runs: each land step's written slices join the turn's record. */
export function turnLandTarget(target: LandTarget, turn: RunningTurn): LandTarget {
  return {
    state: target.state,
    afterLand: target.afterLand,
    land: (fn) => target.land((step) => {
      fn(step);
      recordTurnWrites(turn, step.written());
    }),
  };
}

/** Discards `turn` and hands back the slices its runs wrote, at their values from before; nothing when it already ended. */
export function discardRunningTurn(turn: RunningTurn): TurnPutBack {
  if (ends.has(turn)) return NOTHING_BACK;
  ends.set(turn, 'discarded');
  const written = turnWrites(turn);
  const keys = Object.keys(written) as (keyof PlaythroughState)[];
  if (keys.some((key) => ITEM_SLICES[key])) itemPutBacks += 1;
  const slices = Object.fromEntries(keys.filter((key) => !CLEARED_SLICES[key]).map((key) => [key, written[key]]));
  return { slices, wrote: keys.length > 0 };
}

/** Lands a discard in `step`: the turn's slices go back, a lone user message goes, and `choices` show again. A
 *  partly streamed reply stays. */
export function landDiscard(step: SliceAccess<PlaythroughState>, back: TurnPutBack, choices: Choice[]): void {
  // Each key comes from the record itself, so its value is present.
  const putBack = <K extends keyof PlaythroughState>(key: K) => step.set(key, back.slices[key] as PlaythroughState[K]);
  for (const key of Object.keys(back.slices) as (keyof PlaythroughState)[]) putBack(key);
  step.set('fullMessageHistory', (prev) => (prev.at(-1)?.role === 'user' ? prev.slice(0, -1) : prev));
  step.set('choices', choices);
}

/** Whether a run's captured record was discarded, so the run writes nothing. */
export function isDiscarded(turn: RunningTurn | null): boolean {
  return !!turn && ends.get(turn) === 'discarded';
}

/** What a run captures at its start: the record it runs under, or none, and the item put-backs so far. */
export interface RunCapture {
  readonly turn: RunningTurn | null;
  readonly itemPutBacks: number;
}

export const captureRun = (turn: RunningTurn | null): RunCapture => ({ turn, itemPutBacks });

/** Whether a captured run writes nothing: its record was discarded, or a discard put an item slice back since it started. */
export const runDropped = (run: RunCapture): boolean => isDiscarded(run.turn) || run.itemPutBacks !== itemPutBacks;

/** The state a run over the turn's start reads: what the On Call runs left, else what the Before the AI runs left. */
export const turnCodeBase = (turn: RunningTurn): TurnCodeState | null => turn.carried.onCall ?? turn.carried.beforeBox;
