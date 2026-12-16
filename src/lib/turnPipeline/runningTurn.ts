/**
 * The Running Turn: what one turn in flight keeps for its runs, from send until its Turn Landing ends or it is
 * discarded. Between turns there is none, and runs read the live game. A stat re-roll runs as one of its own.
 */
import type { OutputRun } from '@/lib/outputRun';
import type { SandboxMemory, SandboxTurn } from '@/lib/statCodeExecutor';
import type { WorldToolTurn } from '@/lib/tools/worldToolTurn';
import type { GameLocation, ItemInstance, WorldOptionValues } from '@/types';
import type { HeldItems, ScriptAssembly, TurnCodeState } from './scriptLanding';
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
  /** A stat re-roll's Options: the ones its turn was sent with, and the `over` its render holds in their place. */
  options: { over: WorldOptionValues; sent: WorldOptionValues } | null;
}

/** The Item Instances and item effects a turn started with. */
export type TurnStartItems = HeldItems & { instances: ItemInstance[] };

/** What a discard can put back, and the before box's two states the undo is taken from. */
export interface TurnUndo {
  startItems: TurnStartItems | null;
  /** Stats, Code Pins and traits before the before box, held once a run moved something. Undoing the box alone
   *  spares a trait the player switched by hand while the AI was thinking. */
  beforeBoxUndo: TurnCodeState | null;
  /** The state before and after the before box, which the turn's later runs read and undo against. */
  preBox: TurnCodeState | null;
  beforeBox: TurnCodeState | null;
}

/** The During AI Output run, held until the Turn Landing lands its writes. */
export interface HeldOutputRun {
  run: OutputRun;
  assembly: ScriptAssembly;
}

/** What the turn carries between its runs. */
export interface TurnRunState {
  /** The state the On Call runs left, which the output run and the After batch land over. */
  onCall: TurnCodeState | null;
  output: HeldOutputRun | null;
  /** The World Tool calls, whose After triggers the commit fires. */
  worldTools: WorldToolTurn | null;
}

export interface RunningTurn {
  readonly kind: RunningTurnKind;
  readonly reads: TurnScriptReads;
  readonly undo: TurnUndo;
  readonly carried: TurnRunState;
}

/** What a discard hands back for the view to apply. */
export interface TurnPutBack {
  items: TurnStartItems | null;
  code: TurnCodeState | null;
}

export const NOTHING_BACK: TurnPutBack = { items: null, code: null };

/** How each record ended; absent while it runs. */
const ends = new WeakMap<RunningTurn, RunningTurnEnd | 'discarded'>();

/** How many discards put back Item Instances so far; one count for the one game view. */
let itemPutBacks = 0;

/** A new record of `kind`, reading `reads` and live for the rest. */
export function startRunningTurn(kind: RunningTurnKind, reads: Partial<TurnScriptReads> = {}): RunningTurn {
  return {
    kind,
    reads: { location: null, book: null, scene: null, turn: null, memories: null, clock: null, options: null, ...reads },
    undo: { startItems: null, beforeBoxUndo: null, preBox: null, beforeBox: null },
    carried: { onCall: null, output: null, worldTools: null },
  };
}

/** Ends `turn` with nothing put back. A record that already ended keeps its first end. */
export function endRunningTurn(turn: RunningTurn, how: RunningTurnEnd): void {
  if (!ends.has(turn)) ends.set(turn, how);
}

/** Discards `turn` and hands back what it still holds to put back; nothing when it already ended. */
export function discardRunningTurn(turn: RunningTurn): TurnPutBack {
  if (ends.has(turn)) return NOTHING_BACK;
  ends.set(turn, 'discarded');
  if (turn.undo.startItems) itemPutBacks += 1;
  return { items: turn.undo.startItems, code: turn.undo.beforeBoxUndo };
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

/** Whether a captured run writes nothing: its record was discarded, or a discard put Item Instances back since it started. */
export const runDropped = (run: RunCapture): boolean => isDiscarded(run.turn) || run.itemPutBacks !== itemPutBacks;

/** The state a run over the turn's start reads: what the On Call runs left, else what the before box left. */
export const turnCodeBase = (turn: RunningTurn): TurnCodeState | null => turn.carried.onCall ?? turn.undo.beforeBox;

/** A run moved something, so a discard puts back the state from before the before box. */
export function holdBeforeBoxUndo(turn: RunningTurn): void {
  turn.undo.beforeBoxUndo ??= turn.undo.preBox;
}
