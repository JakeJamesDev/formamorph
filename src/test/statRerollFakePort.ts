/**
 * A recording fake of the stat re-roll's port group over one held playthrough. Reads answer from it, put-back
 * setters write it and record their step, lay setters write it, and the Running Turn calls go through the real record.
 * The Turn Landing it hands out is the recording fake, whose calls join one order with the replay's runs.
 */
import { fieldsWith, type MemoryFields } from '@/lib/memoryUndo';
import { withTurnMemoryBack, type PlayerChanges } from '@/lib/scriptMemory';
import { silentPrompts } from '@/lib/scriptPrompts';
import type { ItemRedos } from '@/lib/inventory/edit';
import type { ScriptTell, TellMap } from '@/lib/scriptTells';
import type { StatDeltasCapture } from '@/lib/useStatDeltas';
import type { WorldWrites } from '@/lib/statCodeExecutor';
import type { StatResponse } from '@/lib/statRequest';
import type { TraitCascade } from '@/lib/cascadeReason';
import type { AITurnResult, EntityStatValues, PlayerStat, RuntimeItem, WorldOptionValues } from '@/types';
import { discardRunningTurn, endRunningTurn, startRunningTurn, type RunningTurn, type RunningTurnEnd } from '@/lib/turnPipeline/runningTurn';
import type { HeldItems, TurnCodeState } from '@/lib/turnPipeline/scriptLanding';
import type { FakePort } from './turnLandingFakePort';
import type { RerollCode, RerollStatRequest, StatRerollHandle, StatRerollPort } from '@/lib/turnPipeline/turnReplay';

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

/** What the fake's landing reaches: the recording Turn Landing, the shared order and the stat request's answer. */
export interface FakeLandOptions {
  /** The recording Turn Landing the re-roll lands through. */
  landing: FakePort;
  /** One list of what ran, in order: the Turn Landing's calls join it as `landing:<name>`. */
  order: string[];
  /** Answers the stat request after it is recorded. */
  statRequest?: (reads: RerollStatRequest) => Promise<StatResponse>;
}

type Back = StatRerollPort['back'];

const NO_ASKS: StatResponse = { requestId: 'req-1', updates: [], diagnostics: [] };

/** `target` with each call recorded in `order` as `landing:<name>`. */
function logged<T extends object>(target: T, order: string[]): T {
  return new Proxy(target, {
    get: (held, key) => {
      const value: unknown = Reflect.get(held, key);
      if (typeof value !== 'function') return value;
      return (...args: unknown[]) => {
        order.push(`landing:${String(key)}`);
        return (value as (...values: unknown[]) => unknown).apply(held, args);
      };
    },
  });
}

export function fakeStatRerollPort(live: RerollLive, land: FakeLandOptions) {
  const steps: (keyof Back)[] = [];
  const runs = { started: [] as RunningTurn[], ended: [] as [RunningTurn, RunningTurnEnd][], discarded: [] as RunningTurn[] };
  const requests: RerollStatRequest[] = [];
  const relands: number[] = [];
  // The notes the runs read ahead of the render, which the next render replaces with the state's.
  const heldNotes: MemoryFields['notes'][] = [];
  let slot: StatRerollHandle | null = null;
  let running: RunningTurn | null = null;
  const step = <K extends keyof Back>(name: K, set: Back[K]): Back[K] => ((...args: unknown[]) => {
    steps.push(name);
    (set as (...values: unknown[]) => void)(...args);
  }) as Back[K];
  const setNotes = (notes: MemoryFields['notes']) => { live.memory = { ...live.memory, notes }; };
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
    lay: {
      // The capture holds no entity stats with the code state.
      code: ({ entityStats: _owned, ...code }) => { live.code = code; },
      stats: (value) => { live.stats = value; },
      ownerStats: (value) => { live.ownerStats = value; live.ownerBaseline = value; },
      items: (items, runtime) => { live.items = items; live.runtimeItems = runtime; },
      redos: (value) => { live.redos = value; },
      optionValues: (value) => { live.optionValues = value; },
      // A marker the put-back must replace; the module only carries the capture.
      emptyBars: () => { live.bars = { laid: 'empty' } as never; },
      boxBars: (value) => { live.boxBars = value; },
      tells: (update) => { live.tells = update(live.tells as TellMap); },
      notes: setNotes,
      memoryRows: (rows) => { live.memory = fieldsWith(live.memory, rows); },
      heldMemory: (fields) => { live.memory = fields; },
      met: (value) => { live.met = value; },
    },
    land: {
      liveCode: (): TurnCodeState => ({ ...live.code, globalStats: live.stats }),
      callPrompts: silentPrompts,
      marks: { runningTurn: () => running, effectTime: (value) => { live.effectTime = value; } },
      // The recording landing passes labels where the module passes code states; the module only hands them on.
      turnLanding: () => {
        const { landing } = land.landing;
        return { ...landing, context: logged(landing.context, land.order), port: logged(landing.port, land.order) } as never;
      },
      turnScripts: () => logged(land.landing.scripts, land.order) as never,
      statRequest: async (reads) => {
        requests.push(reads);
        land.order.push('statRequest');
        return land.statRequest ? land.statRequest(reads) : NO_ASKS;
      },
      landMemoryWrites: () => land.order.push('landMemoryWrites'),
      setClock: (value) => { live.clock = value; },
      armSnapshot: () => land.order.push('armSnapshot'),
      holdNotes: (notes) => { heldNotes.push(notes); },
      notes: (update) => setNotes(update(live.memory.notes)),
      deletedIds: () => [],
      diaryNames: () => undefined,
      relandLiveList: async () => { relands.push(relands.length); },
    },
    startRunningTurn: () => {
      running = startRunningTurn('reroll');
      runs.started.push(running);
      return running;
    },
    endTurn: (turn, how) => {
      endRunningTurn(turn, how);
      runs.ended.push([turn, how]);
      if (running === turn) running = null;
    },
    discardTurn: (turn) => {
      discardRunningTurn(turn);
      runs.discarded.push(turn);
      if (running === turn) running = null;
    },
    current: () => slot,
    hold: (handle) => { slot = handle; },
  };
  return { port, steps, runs, requests, relands, heldNotes, heldMemory: () => live.memory };
}
