/**
 * A recording fake of the stat re-roll's port group over one held playthrough. Reads answer from it, put-back
 * setters write it and record their step, and the Running Turn calls go through the real record.
 */
import { fieldsWith, type MemoryFields } from '@/lib/memoryUndo';
import { withTurnMemoryBack, type PlayerChanges } from '@/lib/scriptMemory';
import type { ItemRedos } from '@/lib/inventory/edit';
import type { ScriptTell } from '@/lib/scriptTells';
import type { StatDeltasCapture } from '@/lib/useStatDeltas';
import type { WorldWrites } from '@/lib/statCodeExecutor';
import type { TraitCascade } from '@/components/game/SetupTraitList';
import type { AITurnResult, EntityStatValues, PlayerStat, RuntimeItem, WorldOptionValues } from '@/types';
import { discardRunningTurn, endRunningTurn, startRunningTurn, type RunningTurn, type RunningTurnEnd } from './runningTurn';
import type { HeldItems } from './scriptLanding';
import type { RerollCode, StatRerollHandle, StatRerollPort } from './turnReplay';

/** The playthrough the fake holds: every field a stat re-roll captures, and the stored turn it patches. */
export interface RerollLive {
  stats: PlayerStat[];
  code: RerollCode;
  ownerStats: EntityStatValues;
  ownerBaseline: EntityStatValues;
  optionValues: WorldOptionValues;
  items: HeldItems;
  runtimeItems: readonly RuntimeItem[];
  redos: ItemRedos;
  tells: Record<string, readonly ScriptTell[]>;
  bars: StatDeltasCapture;
  boxBars: Record<string, number>;
  choices: string[];
  cascade: TraitCascade | null;
  heldWrites: WorldWrites | undefined;
  heldChanges: PlayerChanges | undefined;
  met: readonly string[];
  memory: MemoryFields;
  clock: number;
  stored: Partial<AITurnResult>;
  effectTime: number | null;
}

type Back = StatRerollPort['back'];

export function fakeStatRerollPort(live: RerollLive) {
  const steps: (keyof Back)[] = [];
  const runs = { started: [] as RunningTurn[], ended: [] as [RunningTurn, RunningTurnEnd][], discarded: [] as RunningTurn[] };
  let slot: StatRerollHandle | null = null;
  const step = <K extends keyof Back>(name: K, set: Back[K]): Back[K] => ((...args: unknown[]) => {
    steps.push(name);
    (set as (...values: unknown[]) => void)(...args);
  }) as Back[K];
  const port: StatRerollPort = {
    read: {
      stats: () => live.stats, code: () => live.code, ownerStats: () => live.ownerStats, ownerBaseline: () => live.ownerBaseline,
      optionValues: () => live.optionValues, items: () => live.items, runtimeItems: () => live.runtimeItems, redos: () => live.redos,
      tells: (turnId) => (turnId && live.tells[turnId]) || [], bars: () => live.bars, boxBars: () => live.boxBars,
      choices: () => live.choices, cascade: () => live.cascade, heldWrites: () => live.heldWrites, met: () => live.met,
      notes: () => live.memory.notes, clock: () => live.clock,
    },
    back: {
      clock: step('clock', (value) => { live.clock = value; }),
      stats: step('stats', (value) => { live.stats = value; }),
      code: step('code', (value) => { live.code = value; }),
      ownerStats: step('ownerStats', (value) => { live.ownerStats = value; }),
      ownerBaseline: step('ownerBaseline', (value) => { live.ownerBaseline = value; }),
      optionValues: step('optionValues', (value) => { live.optionValues = value; }),
      items: step('items', (items, runtime) => { live.items = items; live.runtimeItems = runtime; }),
      redos: step('redos', (value) => { live.redos = value; }),
      tells: step('tells', (turnId, tells) => { live.tells = { ...live.tells, [turnId]: tells }; }),
      bars: step('bars', (value) => { live.bars = value; }),
      boxBars: step('boxBars', (value) => { live.boxBars = value; }),
      choices: step('choices', (value) => { live.choices = value; }),
      cascade: step('cascade', (value) => { live.cascade = value; }),
      heldWrites: step('heldWrites', (value) => { live.heldWrites = value; live.heldChanges = undefined; }),
      met: step('met', (value) => { live.met = value; }),
      memoryRows: step('memoryRows', (rows) => { live.memory = fieldsWith(live.memory, rows); }),
      turnNotes: step('turnNotes', (then, reset, turnId) => {
        live.memory = { ...live.memory, notes: withTurnMemoryBack(live.memory.notes, then, reset, turnId) };
      }),
      storedTurn: step('storedTurn', (patch) => { live.stored = { ...live.stored, ...patch }; }),
      clearEffectTime: step('clearEffectTime', () => { live.effectTime = null; }),
    },
    startRunningTurn: () => {
      const running = startRunningTurn('reroll');
      runs.started.push(running);
      return running;
    },
    endTurn: (turn, how) => {
      endRunningTurn(turn, how);
      runs.ended.push([turn, how]);
    },
    discardTurn: (turn) => {
      discardRunningTurn(turn);
      runs.discarded.push(turn);
    },
    current: () => slot,
    hold: (handle) => { slot = handle; },
  };
  return { port, steps, runs, heldMemory: () => live.memory };
}
