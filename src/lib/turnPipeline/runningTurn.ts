/**
 * The Running Turn: what one turn in flight keeps for its runs, from send until its Turn Landing ends or it is
 * discarded. Between turns there is none, and runs read the live game. A stat re-roll runs as one of its own.
 */
import type { OutputRun } from '@/lib/outputRun';
import type { SandboxMemory, SandboxTurn } from '@/lib/statCodeExecutor';
import type { WorldToolTurn } from '@/lib/tools/worldToolTurn';
import type { PlaythroughState } from '@/lib/playthroughState';
import type { SliceAccess, WrittenSlices } from '@/lib/sliceStore';
import type { Choice, GameLocation, WorldOptionValues } from '@/types';
import type { LandStep, LandTarget } from './landTarget';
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
  /** The story hours the turn's clock advances reached (Q45). */
  clock: number | null;
  /** The Options the turn was sent with, read while the game holds `over`: the value at the send or the turn's own
   *  latest Option write (Q44). */
  options: { over: WorldOptionValues; sent: WorldOptionValues; latest?: boolean } | null;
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
    reads: { location: null, book: null, scene: null, turn: null, memories: null, clock: null, options: null, ...reads },
    carried: { beforeBox: null, onCall: null, output: null, worldTools: null },
  };
}

/** Ends `turn` with nothing put back. A record that already ended keeps its first end. */
export function endRunningTurn(turn: RunningTurn, how: RunningTurnEnd): void {
  if (!ends.has(turn)) ends.set(turn, how);
}

/** Adds one land step's written-slice record to `turn`'s; a slice keeps the value from before its first write. */
export function recordTurnWrites(turn: RunningTurn, written: WrittenSlices<PlaythroughState>): void {
  const mine = writes.get(turn) ?? {};
  writes.set(turn, { ...written, ...mine });
}

/** What `turn`'s runs wrote so far. */
export const turnWrites = (turn: RunningTurn): TurnWrites => writes.get(turn) ?? {};

/** Moves `turn`'s `over` with an Option write of its own runs, so its runs keep reading the sent Options; a write
 *  from outside the turn leaves `over` behind, and runs read the game's (Q44). */
export function followOwnOptions(turn: RunningTurn, step: LandStep): void {
  const { options } = turn.reads;
  const written = step.written();
  if (options && 'worldOptionValues' in written && written.worldOptionValues === options.over) {
    turn.reads.options = { ...options, over: step.state.worldOptionValues };
  }
}

/** `target` for runs of `turn` that land outside its record: their Option writes still move `over`. */
export const optionFollowingTarget = (target: LandTarget, turn: RunningTurn): LandTarget => ({
  ...target, land: (fn) => target.land((step) => { fn(step); followOwnOptions(turn, step); }),
});

/** Points the runs that start next at the game's latest Options, or back at the sent ones (Q44). */
export function readLatestOptions(reads: TurnScriptReads | null, latest: boolean): void {
  if (reads?.options) reads.options = { ...reads.options, latest };
}

/** `target` for `turn`'s own runs: each land step's written slices join the turn's record. */
export function turnLandTarget(target: LandTarget, turn: RunningTurn): LandTarget {
  return {
    state: target.state,
    afterLand: target.afterLand,
    land: (fn) => target.land((step) => {
      fn(step);
      recordTurnWrites(turn, step.written());
      followOwnOptions(turn, step);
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
