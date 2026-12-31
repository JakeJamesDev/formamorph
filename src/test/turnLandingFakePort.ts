/**
 * A Turn Landing over its own Playthrough Store, for tests at the module's interface: the real land steps over the
 * fixture reads, and a context, effects port and Script Landing that record every call in one order with its
 * arguments. The turn read's page and cast writes record too, and so do the store writes of a move; reads answer from
 * the options.
 */
import { positionWorld, type PositionWorld } from '@/lib/positionPlay';
import { EMPTY_BOOK } from '@/lib/positionEngine';
import { NO_ENTITY_MOVES } from '@/lib/entityFollowing';
import { createPlaythroughStore, emptyPlaythrough, type PlaythroughState, type PlaythroughStore } from '@/lib/playthroughState';
import { parseTurnContent } from '@/lib/turnDigest';
import { namesAsStored } from '@/lib/turnParticipants';
import { asMira, fixtureLandReads } from '@/test/scriptLandingFixture';
import { storeLandTarget, type LandTarget } from '@/lib/turnPipeline/landTarget';
import type {
  LandingFacts, LiveLandingInput, ScriptBook, StatRerollEffects, StatRerollLandingInput, TurnLanding, TurnLandingContext,
} from '@/lib/turnPipeline/turnLanding';
import type { LandedSkillUses } from '@/lib/turnPipeline/skillUseLanding';
import type { StatCodeLanding, TurnScripts } from '@/lib/turnPipeline/scriptLandingTurn';
import type { TurnCommit } from '@/lib/turnPipeline/computeTurnCommit';
import type { TurnScriptReads } from '@/lib/turnPipeline/runningTurn';
import type { SandboxTurn, WorldWrites } from '@/lib/statCodeExecutor';
import { actionTotals, type ActionTotals, type ReplayedTrigger, type ScriptTrigger } from '@/lib/statCodeTurn';
import type { ItemScriptEvent } from '@/lib/inventory';
import type { TurnStatGates } from '@/lib/statGates';
import type { StatResponse } from '@/lib/statRequest';
import type { AITurnResult, Effect, GameLocation, InventoryPassOp, ModifierLedger, PlayerStat, Trait, WeatherKind } from '@/types';

/** The code state the fake passes along: a label, so a test can follow which state reached which call. */
export interface FakeCodeState {
  label: string;
}

export interface RecordedCall {
  name:
    | keyof StatRerollEffects<FakeCodeState> | keyof TurnLandingContext<FakeCodeState> | keyof TurnScripts<FakeCodeState>
    | 'statCode:wait' | 'patchTurnRead' | 'setScriptBook' | 'positionWorld' | `set:${MoveSlice}`;
  args: unknown[];
}

export interface FakePortOptions {
  /** The Effect copies the store holds when the landing starts. */
  copies?: ModifierLedger;
  /** The world's Effects. */
  effects?: readonly Effect[];
  /** The ledger the output run, the Inventory pass and stat code each leave on the store. */
  copiesAfterOutput?: ModifierLedger;
  copiesAfterPass?: ModifierLedger;
  copiesDuringStatCode?: ModifierLedger;
  /** The store's starting slices, over an empty playthrough at hour 10 with the turn stored. */
  state?: Partial<PlaythroughState>;
  stats?: PlayerStat[];
  traits?: Trait[];
  holdForScripts?: boolean;
  output?: { written: FakeCodeState | null; world?: WorldWrites; writes?: readonly ReplayedTrigger[] };
  /** Runs while the output run lands. */
  whileOutputLands?: () => void;
  afterTriggers?: readonly ScriptTrigger[];
  inventory?: { kept: InventoryPassOp[]; landed: { state: FakeCodeState; events: ItemScriptEvent[] } | null };
  /** What the turn's Skill Uses did. */
  skillUses?: LandedSkillUses<FakeCodeState>;
  /** The switch runs the passes fired, and the state they left. Absent, none started. */
  switchRuns?: (store: PlaythroughStore) => Promise<FakeCodeState>;
  /** A stat re-roll's response, and what runs while it is asked for. */
  statResponse?: StatResponse;
  whileStatsRequested?: () => void;
  met?: readonly string[];
  choicesEnabled?: boolean;
  statRun?: StatCodeLanding | null;
  /** Runs when the landing starts waiting for stat code. */
  whileStatCodeRuns?: (store: PlaythroughStore) => void;
  weather?: WeatherKind;
  /** The Go the player took while the turn committed. */
  earlyGo?: GameLocation;
  /** Where the cast stands at a story minute; absent, nobody has a course. */
  positionWorld?: (now: number, playerAt: string | undefined) => PositionWorld;
  /** The stat gates the context reads when the stats land, and once stat code ran. The landing reads them once (Q40). */
  gates?: TurnStatGates;
  gatesAfterStatCode?: TurnStatGates;
  /** Answers each `hasLeft` read. */
  hasLeft?: () => boolean;
  /** A newer turn started while this one landed. */
  supersededDuringStatCode?: boolean;
  /** The before box's share of the bar deltas. */
  beforeBoxShare?: Record<string, number>;
  /** A store to land on in place of the fake's own, which `state` and `stats` then leave alone. */
  store?: PlaythroughStore;
}

export interface FakePort {
  landing: TurnLanding<FakeCodeState, StatRerollEffects<FakeCodeState>>;
  store: PlaythroughStore;
  /** A Script Landing that answers with a canned landing. */
  scripts: TurnScripts<FakeCodeState>;
  calls: RecordedCall[];
  /** The step names in call order, geometry reads left out. */
  steps(): string[];
  /** The arguments of the first call to `name`. */
  argsOf(name: RecordedCall['name']): unknown[] | undefined;
  state(): PlaythroughState;
  /** The latest stored turn. */
  storedTurn(): AITurnResult | null;
  /** The story log lines in order. */
  log: string[];
  /** Each value the Effect time took, in order. */
  effectTimes: (number | null)[];
  /** The land steps run so far. */
  lands(): number;
  /** Each value `key` took during the landing, with how many calls were recorded when it did. */
  changesOf<K extends TrackedSlice>(key: K): { at: number; value: PlaythroughState[K] }[];
}

/** The slices a move writes, which record as a `set:` step when they change. */
export type MoveSlice = 'currentLocation' | 'earlyGo' | 'uniqueStates';
const MOVE_SLICES: readonly MoveSlice[] = ['currentLocation', 'earlyGo', 'uniqueStates'];

/** The slices a test can follow the writes of. */
export type TrackedSlice = 'choices' | 'fullMessageHistory' | 'statDeltas' | 'gameTime' | 'globalStats';
const TRACKED: readonly TrackedSlice[] = ['choices', 'fullMessageHistory', 'statDeltas', 'gameTime', 'globalStats'];

/** Every gate holds. */
export const OPEN_GATES: TurnStatGates = { player: new Set(), sent: { global: new Set(), owners: {} } };

const TOTALS: ActionTotals = actionTotals(() => {});

/** The turn the store holds when a landing starts. */
export const STORED_TURN: AITurnResult = { narration: 'The gulls scatter.', choices: ['Wave', 'Walk on'], stat_changes: [], turnId: 'turn-1' };

const TURN_READ: SandboxTurn = { action: 'wait', number: 1, narration: '', choices: [] };

export function fakeTurnLandingPort(options: FakePortOptions = {}): FakePort {
  const calls: RecordedCall[] = [];
  const log: string[] = [];
  let turnSeq = 1;
  let gates = options.gates ?? OPEN_GATES;
  let lands = 0;
  const store = options.store ?? createPlaythroughStore({
    ...emptyPlaythrough(), personaRef: asMira, gameTime: 10, modifiers: options.copies ?? {}, weather: options.weather ?? 'clear',
    metEntities: [...(options.met ?? [])], globalStats: options.stats ?? [], beforeBoxShare: options.beforeBoxShare ?? {},
    fullMessageHistory: [{ role: 'user', content: 'Wave.' }, { role: 'assistant', content: JSON.stringify(STORED_TURN) }],
    ...(options.earlyGo && { earlyGo: { pending: true, to: options.earlyGo } }),
    ...options.state,
  });
  const effectTimes: (number | null)[] = [];
  const changes = new Map<TrackedSlice, { at: number; value: unknown }[]>(TRACKED.map((key) => [key, []]));
  let seen = store.snapshot();
  store.subscribe(() => {
    const now = store.snapshot();
    for (const key of TRACKED) if (now[key] !== seen[key]) changes.get(key)!.push({ at: calls.length, value: now[key] });
    for (const key of MOVE_SLICES) if (now[key] !== seen[key]) calls.push({ name: `set:${key}`, args: [now[key]] });
    seen = now;
  });
  store.subscribe(() => {
    const now = store.get('effectTime');
    if (effectTimes.at(-1) !== now && !(effectTimes.length === 0 && now === null)) effectTimes.push(now);
  });
  const base = storeLandTarget(store);
  const target: LandTarget = { ...base, land: (fn) => { lands += 1; return base.land(fn); } };
  const record = <T>(name: RecordedCall['name'], args: unknown[], value: T): T => {
    calls.push({ name, args });
    return value;
  };
  /** A stat-code run whose wait the landing's await records. */
  const statCode = (name: 'applyStatChanges' | 'runStatCode', args: unknown[]): PromiseLike<StatCodeLanding | null> => {
    record(name, args, undefined);
    return {
      then: (resolve, reject) => {
        record('statCode:wait', [], undefined);
        if (options.gatesAfterStatCode) gates = options.gatesAfterStatCode;
        if (options.copiesDuringStatCode) store.set('modifiers', options.copiesDuringStatCode);
        options.whileStatCodeRuns?.(store);
        if (options.supersededDuringStatCode) turnSeq += 1;
        return Promise.resolve(options.statRun ?? null).then(resolve, reject);
      },
    };
  };
  // The turn read records its page and cast writes, as the old port's calls did.
  let turn: SandboxTurn | null = TURN_READ;
  let book: ScriptBook | null = null;
  const turnReads: TurnScriptReads = {
    location: null, scene: null, memories: null, clock: null, copiesBefore: null, options: null, weather: null, weatherLanded: false, names: null,
    get turn() { return turn; },
    set turn(value) { turn = record('patchTurnRead', [value], value); },
    get book() { return book; },
    set book(value) { book = record('setScriptBook', [value], value); },
  };
  const context: TurnLandingContext<FakeCodeState> = {
    turnReads,
    effects: options.effects ?? [],
    items: [],
    choicesHeldForScripts: () => record('choicesHeldForScripts', [], options.holdForScripts ?? false),
    turnSeq: () => record('turnSeq', [], turnSeq),
    choicesEnabled: () => record('choicesEnabled', [], options.choicesEnabled ?? true),
    afterTriggers: () => record('afterTriggers', [], options.afterTriggers ?? []),
    inventoryOwnersAt: (...args) => record('inventoryOwnersAt', args, []),
    landInventoryPass: (...args) => {
      if (options.copiesAfterPass) store.set('modifiers', options.copiesAfterPass);
      return record('landInventoryPass', args, options.inventory ?? { kept: [], landed: null });
    },
    landSkillUses: (...args) => record('landSkillUses', args, options.skillUses ?? { kept: [], cooldowns: [], landed: null }),
    // Recorded only when a run started, which is when the landing waits.
    switchRuns: () => (options.switchRuns ? record('switchRuns', [], options.switchRuns(store)) : null),
    statGates: () => record('statGates', [], gates),
    resolvePH: (text) => text,
    // Not recorded: it changes nothing and the landing reads it at every await.
    hasLeft: () => options.hasLeft?.() ?? false,
  };
  const port: StatRerollEffects<FakeCodeState> = {
    log: (line) => { log.push(line); },
    callouts: (...args) => record('callouts', args, undefined),
    startTotals: () => record('startTotals', [], TOTALS),
    weatherChange: (...args) => record('weatherChange', args, undefined),
    releaseHeldChoices: (...args) => record('releaseHeldChoices', args, undefined),
    clearMoveOffer: (...args) => record('clearMoveOffer', args, undefined),
    offerEntityMoves: (...args) => record('offerEntityMoves', args, undefined),
    armSnapshot: (...args) => record('armSnapshot', args, undefined),
    turnLanded: (...args) => record('turnLanded', args, undefined),
    requestStats: async (...args) => {
      record('requestStats', args, undefined);
      options.whileStatsRequested?.();
      return options.statResponse ?? { requestId: 'req-1', updates: [], diagnostics: [] };
    },
  };
  const scripts: TurnScripts<FakeCodeState> = {
    landOutputRun: async (...args) => {
      if (options.copiesAfterOutput) store.set('modifiers', options.copiesAfterOutput);
      options.whileOutputLands?.();
      return record('landOutputRun', args, options.output ?? { written: args[0]?.base ?? null });
    },
    applyStatChanges: (...args) => statCode('applyStatChanges', args),
    runStatCode: (...args) => statCode('runStatCode', args),
    runEffectTicks: async (...args) => record('runEffectTicks', args, undefined),
    runItemEvents: async (...args) => record('runItemEvents', args, undefined),
    runSkillUses: async (...args) => record('runSkillUses', args, undefined),
    runSettleRuns: async (...args) => record('runSettleRuns', args, undefined),
  };
  return {
    landing: {
      target,
      reads: (state) => ({
        ...fixtureLandReads(state, { traits: options.traits }),
        positionWorld: (now, playerAt) => record(
          'positionWorld', [now, playerAt], options.positionWorld?.(now, playerAt) ?? positionWorld([], now, playerAt, [], [], () => 0),
        ),
        allEntities: () => [],
        participants: () => namesAsStored,
      }),
      context,
      port,
    },
    store,
    scripts,
    calls,
    steps: () => calls.filter((call) => call.name !== 'positionWorld').map((call) => call.name),
    argsOf: (name) => calls.find((call) => call.name === name)?.args,
    state: () => store.snapshot() as PlaythroughState,
    storedTurn: () => {
      const last = store.get('fullMessageHistory').at(-1);
      return last?.role === 'assistant' ? parseTurnContent(last.content) : null;
    },
    log,
    effectTimes,
    lands: () => lands,
    changesOf: <K extends TrackedSlice>(key: K) => changes.get(key) as { at: number; value: PlaythroughState[K] }[],
  };
}

/** A Turn Commit with nothing to land beyond the narration and its choices. */
export const landingCommit = (over: Partial<TurnCommit> = {}): TurnCommit => ({
  statResponse: null,
  turn: { ...STORED_TURN },
  statChanges: [],
  statMaxChanges: {},
  suggestedLocation: null,
  turnHours: 1,
  clock: { deltaHours: 1, elapsedHours: 11 },
  isOpeningTurn: false,
  openingHour: null,
  discoveries: [],
  codeMove: null,
  codeWrites: null,
  entityMoves: NO_ENTITY_MOVES,
  inventoryOps: [],
  weather: null,
  passWeather: null,
  nightfall: false,
  ...over,
});

/** The landing's input for `commit`, live mode, at game time 10. */
export const landingInput = (commit: TurnCommit, over: Partial<LandingFacts> = {}): LiveLandingInput => ({
  mode: 'live',
  commit,
  signal: new AbortController().signal,
  location: null,
  thresholdStats: { global: [], played: [] },
  context: { participants: [], cast: [], knownDiscoveredNames: [], notes: '', reasoning: { text: '', ms: 0 }, gameTime: 10, newEntityId: () => 'entity-1' },
  entityMove: { start: EMPTY_BOOK, from: undefined, applied: EMPTY_BOOK },
  prose: '',
  told: [],
  entities: [],
  allEntities: [],
  locations: [],
  ...over,
});

/** The same landing as `facts`, as a stat re-roll of a turn that ended on the commit's own hours. */
export const rerollLandingInput = (
  facts: LiveLandingInput, saved: Partial<StatRerollLandingInput<FakeCodeState>['saved']> = {},
): StatRerollLandingInput<FakeCodeState> => ({
  ...facts,
  mode: 'statReroll',
  saved: {
    base: { label: 'replayed' },
    outputWrites: [],
    owners: [],
    gates: OPEN_GATES,
    book: facts.entityMove.applied,
    bookDifference: undefined,
    landed: { turnHours: facts.commit.turnHours, clock: facts.commit.clock },
    playerChanges: { pins: [], untouched: [], names: [], rows: [] },
    ...saved,
  },
});
