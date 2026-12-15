/**
 * A recording fake of the Turn Landing's effects port and of the Script Landing it calls, for tests at the
 * module's interface. Every call to either is recorded in one order with its arguments; reads answer from the
 * options.
 */
import { positionWorld } from '@/lib/positionPlay';
import { EMPTY_BOOK } from '@/lib/positionEngine';
import { NO_ENTITY_MOVES } from '@/lib/entityFollowing';
import type { LandingFacts, LiveLandingInput, StatRerollLandingInput, StatRerollLandingPort } from './turnLanding';
import type { StatCodeLanding, TurnScripts } from './scriptLandingTurn';
import type { TurnCommit } from './computeTurnCommit';
import type { TurnEffects } from './turnEffects';
import type { WorldWrites } from '@/lib/statCodeExecutor';
import { actionTotals, type ActionTotals, type ReplayedTrigger, type ScriptTrigger } from '@/lib/statCodeTurn';
import type { ItemScriptEvent } from '@/lib/inventory';
import type { TurnStatGates } from '@/lib/statGates';
import type { StatResponse } from '@/lib/statRequest';
import type { GameLocation, InventoryPassOp, ModifierLedger, WeatherKind } from '@/types';

/** The code state the fake passes along: a label, so a test can follow which state reached which call. */
export interface FakeCodeState {
  label: string;
}

export interface RecordedCall {
  name: keyof StatRerollLandingPort<FakeCodeState> | keyof TurnScripts<FakeCodeState> | 'statCode:wait';
  args: unknown[];
}

export interface FakePortOptions {
  /** The Effect copies the port holds when the landing starts. */
  copies?: ModifierLedger;
  /** The rest of what the Effect step reads. */
  effects?: Omit<TurnEffects, 'ledger'>;
  /** The copies the port holds once the output run lands. */
  copiesAfterOutput?: ModifierLedger;
  /** The copies the port holds once the Inventory pass lands. */
  copiesAfterPass?: ModifierLedger;
  /** The copies the port holds once stat code runs. */
  copiesDuringStatCode?: ModifierLedger;
  holdForScripts?: boolean;
  output?: { written: FakeCodeState | null; world?: WorldWrites; writes?: readonly ReplayedTrigger[] };
  /** Runs while the output run lands. */
  whileOutputLands?: () => void;
  afterTriggers?: readonly ScriptTrigger[];
  inventory?: { kept: InventoryPassOp[]; landed: { state: FakeCodeState; events: ItemScriptEvent[] } | null };
  /** A stat re-roll's response, and what runs while it is asked for. */
  statResponse?: StatResponse;
  whileStatsRequested?: () => void;
  met?: readonly string[];
  choicesEnabled?: boolean;
  statRun?: StatCodeLanding | null;
  /** Runs when the landing starts waiting for stat code. */
  whileStatCodeRuns?: () => void;
  weather?: WeatherKind;
  earlyGo?: GameLocation;
  /** The stat gates the port reads when the stats land, and once stat code ran. The landing reads them once (Q40). */
  gates?: TurnStatGates;
  gatesAfterStatCode?: TurnStatGates;
  /** Answers each `hasLeft` read. */
  hasLeft?: () => boolean;
  /** A newer turn started while this one landed. */
  supersededDuringStatCode?: boolean;
}

export interface FakePort {
  port: StatRerollLandingPort<FakeCodeState>;
  /** A Script Landing that answers with a canned landing. */
  scripts: TurnScripts<FakeCodeState>;
  calls: RecordedCall[];
  /** The step names in call order, geometry reads left out. */
  steps(): string[];
  /** The arguments of the first call to `name`. */
  argsOf(name: RecordedCall['name']): unknown[] | undefined;
}

/** Every gate holds. */
export const OPEN_GATES: TurnStatGates = { player: new Set(), sent: { global: new Set(), owners: {} } };

const TOTALS: ActionTotals = actionTotals(() => {});

export function fakeTurnLandingPort(options: FakePortOptions = {}): FakePort {
  const calls: RecordedCall[] = [];
  let copies = options.copies;
  let turnSeq = 1;
  let gates = options.gates ?? OPEN_GATES;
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
        if (options.copiesDuringStatCode) copies = options.copiesDuringStatCode;
        options.whileStatCodeRuns?.();
        if (options.supersededDuringStatCode) turnSeq += 1;
        return Promise.resolve(options.statRun ?? null).then(resolve, reject);
      },
    };
  };
  const port: StatRerollLandingPort<FakeCodeState> = {
    setEffectTime: (...args) => record('setEffectTime', args, undefined),
    readEffects: () => record('readEffects', [], { authored: [], entityStats: {}, traitsOf: () => [], ...options.effects, ledger: copies }),
    readEffectCopies: () => record('readEffectCopies', [], copies),
    choicesHeldForScripts: () => record('choicesHeldForScripts', [], options.holdForScripts ?? false),
    readTurnSeq: () => record('readTurnSeq', [], turnSeq),
    showChoices: (...args) => record('showChoices', args, undefined),
    patchTurnRead: (...args) => record('patchTurnRead', args, undefined),
    seedOpeningHour: (...args) => record('seedOpeningHour', args, undefined),
    readAfterTriggers: () => record('readAfterTriggers', [], options.afterTriggers ?? []),
    positionWorldAt: (...args) => record('positionWorldAt', args, positionWorld([], args[0], args[1], [], [], () => 0)),
    inventoryOwnersAt: (...args) => record('inventoryOwnersAt', args, []),
    setScriptBook: (...args) => record('setScriptBook', args, undefined),
    startActionTotals: () => record('startActionTotals', [], TOTALS),
    landInventoryPass: (...args) => {
      if (options.copiesAfterPass) copies = options.copiesAfterPass;
      return record('landInventoryPass', args, options.inventory ?? { kept: [], landed: null });
    },
    resetBarDeltas: (...args) => record('resetBarDeltas', args, undefined),
    requestStats: async (...args) => {
      record('requestStats', args, undefined);
      options.whileStatsRequested?.();
      return options.statResponse ?? { requestId: 'req-1', updates: [], diagnostics: [] };
    },
    readStatGates: () => record('readStatGates', [], gates),
    passTime: (...args) => record('passTime', args, undefined),
    tickRegen: (...args) => record('tickRegen', args, undefined),
    choicesEnabled: () => record('choicesEnabled', [], options.choicesEnabled ?? true),
    moveClock: (...args) => record('moveClock', args, undefined),
    setClock: (...args) => record('setClock', args, undefined),
    releaseHeldChoices: (...args) => record('releaseHeldChoices', args, undefined),
    clearMoveOffer: (...args) => record('clearMoveOffer', args, undefined),
    setEffectCopies: (...args) => {
      copies = args[0];
      record('setEffectCopies', args, undefined);
    },
    moveByCode: (...args) => record('moveByCode', args, undefined),
    takeEarlyGo: () => record('takeEarlyGo', [], options.earlyGo),
    readWeather: () => record('readWeather', [], options.weather ?? 'clear'),
    landWeather: (...args) => record('landWeather', args, undefined),
    readMet: () => record('readMet', [], options.met ?? []),
    landMeets: (...args) => record('landMeets', args, undefined),
    offerEntityMoves: (...args) => record('offerEntityMoves', args, undefined),
    placeFollowers: (...args) => record('placeFollowers', args, undefined),
    writeStoredTurn: (...args) => record('writeStoredTurn', args, undefined),
    landScriptPins: (...args) => record('landScriptPins', args, undefined),
    landNamedWrites: (...args) => record('landNamedWrites', args, undefined),
    landMemoryWrites: (...args) => record('landMemoryWrites', args, undefined),
    landDiscoveries: (...args) => record('landDiscoveries', args, undefined),
    landEffectExpiry: (...args) => record('landEffectExpiry', args, undefined),
    awaitLandedWrites: async () => record('awaitLandedWrites', [], undefined),
    settle: async (...args) => record('settle', args, undefined),
    armSnapshot: (...args) => record('armSnapshot', args, undefined),
    // Not recorded: it changes nothing and the landing reads it at every await.
    hasLeft: () => options.hasLeft?.() ?? false,
    clearBeforeBoxUndo: (...args) => record('clearBeforeBoxUndo', args, undefined),
  };
  const scripts: TurnScripts<FakeCodeState> = {
    landOutputRun: async (...args) => {
      if (options.copiesAfterOutput) copies = options.copiesAfterOutput;
      options.whileOutputLands?.();
      return record('landOutputRun', args, options.output ?? { written: args[0]?.base ?? null });
    },
    applyStatChanges: (...args) => statCode('applyStatChanges', args),
    runStatCode: (...args) => statCode('runStatCode', args),
    runEffectTicks: async (...args) => record('runEffectTicks', args, undefined),
    runItemEvents: async (...args) => record('runItemEvents', args, undefined),
  };
  return {
    port,
    scripts,
    calls,
    steps: () => calls.filter((call) => call.name !== 'positionWorldAt').map((call) => call.name),
    argsOf: (name) => calls.find((call) => call.name === name)?.args,
  };
}

/** A Turn Commit with nothing to land beyond the narration and its choices. */
export const landingCommit = (over: Partial<TurnCommit> = {}): TurnCommit => ({
  statResponse: null,
  turn: { narration: 'The gulls scatter.', choices: ['Wave', 'Walk on'], stat_changes: [], turnId: 'turn-1' },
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
  context: { participants: [], knownDiscoveredNames: [], notes: '', reasoning: { text: '', ms: 0 }, gameTime: 10, newEntityId: () => 'entity-1' },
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
