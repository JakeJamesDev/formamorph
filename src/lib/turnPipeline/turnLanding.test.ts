import { describe, expect, it } from 'vitest';
import { landTurn, statRerollInput } from './turnLanding';
import { fakeTurnLandingPort, landingCommit, landingInput, OPEN_GATES, rerollLandingInput, type FakeCodeState, type FakePort, type FakePortOptions } from './turnLandingFakePort';
import { scoped } from '@/lib/scope';
import { EMPTY_BOOK } from '@/lib/positionEngine';
import { positionWorld } from '@/lib/positionPlay';
import { castCourses, ungatedPick } from '@/lib/entityKind';
import { oneRoutine } from '@/test/routines';
import { withScriptBook } from './scriptBook';
import type { FollowerState } from '@/lib/entityFollowing';
import type { LiveLandingInput, ScriptBook } from './turnLanding';
import type { StatCodeLanding } from './scriptLandingTurn';
import type { TurnCommit } from './computeTurnCommit';
import type { ReplayedTrigger } from '@/lib/statCodeTurn';
import type { TurnStatGates } from '@/lib/statGates';
import type { StatResponse } from '@/lib/statRequest';
import type { PlayedSideStats } from '@/lib/starvation';
import type { AITurnResult, Effect, Entity, GameLocation, ModifierLedger, PlayerStat } from '@/types';

const PIER: GameLocation = { id: 'loc-pier', name: 'The Long Pier' };
const HALL: GameLocation = { id: 'loc-hall', name: 'Guild Hall' };

/** After the AI code that moves the player, takes two hours, sets the weather, discovers, pins, names and meets. */
const STAT_RUN: StatCodeLanding = {
  gateStats: scoped({}),
  world: {
    location: HALL.id, minutes: 120, weather: 'storm', discover: [{ name: 'Oriel', description: 'A clerk.' }],
    pins: ['The ledger is open.'], namedWrites: [{ name: 'Ledger', text: 'Open.' }], entities: [{ kind: 'meet', entity: 'ent-9' }],
  },
  choices: ['Run for the hall'],
};

/** A copy the output run applied at the turn's first end, which the final end retimes. */
const APPLIED: ModifierLedger = {
  player: [{ copyId: 'copy-1', origin: { kind: 'effect', effectId: 'fx-1' }, startedAt: 11, endsAt: 14, values: {} }],
};

/** A copy the turn outlasts. */
const HELD: ModifierLedger = {
  player: [{ copyId: 'copy-0', origin: { kind: 'effect', effectId: 'fx-0' }, startedAt: 8, endsAt: 10.5, values: {} }],
};

/** An opening turn where every live step has something to land. */
const fullCommit = (): TurnCommit => landingCommit({
  statResponse: { requestId: 'req-1', updates: [], diagnostics: [] },
  isOpeningTurn: true,
  openingHour: 8,
  suggestedLocation: HALL.name,
  inventoryOps: [{ op: 'gain', item: 'Rope', quantity: 1, owner: 'player', to: 'player' }],
  weather: 'rain',
  passWeather: 'rain',
});

const fullOptions = (over: FakePortOptions = {}): FakePortOptions => ({
  copies: HELD, copiesAfterOutput: APPLIED, statRun: STAT_RUN, ...over,
});

const hungerAt = (value: number): PlayerStat[] => [
  { id: 'stat-hunger', name: 'Hunger', type: 'number', description: '', min: 0, max: 100, value, regen: 0, descriptors: [] },
];
/** Hunger at the starvation threshold when the turn began. */
const PRE_TURN_STATS: PlayedSideStats = { global: hungerAt(20), played: [] };

/** A live landing that the player stayed for. */
const landLive = async (...args: [LiveLandingInput, FakePort['port'], FakePort['scripts']]) => {
  const landed = await landTurn(...args);
  if (!landed) throw new Error('the landing ended early');
  return landed;
};

const fullInput = (commit: TurnCommit, signal?: AbortSignal) => landingInput(commit, {
  location: PIER,
  thresholdStats: PRE_TURN_STATS,
  locations: [PIER, HALL],
  entityMove: { start: EMPTY_BOOK, from: PIER.id, applied: EMPTY_BOOK },
  ...(signal ? { signal } : {}),
});

const storedTurnOf = (args: unknown[] | undefined) => args?.[0] as AITurnResult;

describe('landTurn — live mode', () => {
  it('lands every step in the live order', async () => {
    const fake = fakeTurnLandingPort(fullOptions());
    await landTurn(fullInput(fullCommit()), fake.port, fake.scripts);
    expect(fake.steps()).toEqual([
      // What the Effect step reads, and the Effect time set to the turn's first end.
      'readEffects', 'setEffectTime',
      // The AI's choices, the turn read and the opening hour (Q25).
      'choicesHeldForScripts', 'readTurnSeq', 'showChoices', 'patchTurnRead', 'seedOpeningHour',
      // Output-run writes, then the cast book for the pass and the Inventory pass.
      'landOutputRun', 'readAfterTriggers', 'inventoryOwnersAt', 'setScriptBook', 'startActionTotals', 'landInventoryPass',
      'resetBarDeltas',
      // Stat changes with the After the AI batch, time passes, then the wait for stat code.
      'readStatGates', 'applyStatChanges', 'passTime', 'statCode:wait',
      // Scripted choices.
      'patchTurnRead', 'readTurnSeq', 'showChoices', 'clearMoveOffer',
      // Extra hours, then the final end and the retimed copies.
      'passTime', 'setEffectTime', 'readEffectCopies', 'setEffectCopies',
      // Code move, early Go, World Weather.
      'moveByCode', 'takeEarlyGo', 'readWeather', 'landWeather',
      // Meets, follower placement, the stored turn and memory.
      'readMet', 'landMeets', 'offerEntityMoves', 'placeFollowers', 'writeStoredTurn', 'landScriptPins', 'landNamedWrites', 'landMemoryWrites',
      'landDiscoveries',
      // Effect expiry, Each Turn, settle, item events.
      'landEffectExpiry', 'runEffectTicks', 'settle', 'runItemEvents',
      'setScriptBook', 'armSnapshot', 'clearBeforeBoxUndo',
    ]);
  });

  it('passes each step what the turn landed', async () => {
    const fake = fakeTurnLandingPort(fullOptions());
    const landed = await landLive(fullInput(fullCommit()), fake.port, fake.scripts);
    expect(landed.location).toBe(HALL);
    expect(fake.argsOf('seedOpeningHour')).toEqual([8]);
    expect(fake.calls.filter((call) => call.name === 'passTime').map((call) => call.args)).toEqual([
      [1, PRE_TURN_STATS, OPEN_GATES], [1, PRE_TURN_STATS, OPEN_GATES],
    ]);
    expect(fake.calls.filter((call) => call.name === 'setEffectTime').map((call) => call.args)).toEqual([[11], [12]]);
    expect(fake.argsOf('setEffectCopies')?.[0]).toEqual({ player: [{ ...APPLIED.player[0], startedAt: 12, endsAt: 15 }] });
    expect(fake.argsOf('moveByCode')).toEqual([HALL]);
    expect(fake.argsOf('landWeather')?.[1]).toBe('storm');
    expect(fake.argsOf('landMeets')).toEqual([['ent-9']]);
    expect(fake.argsOf('landScriptPins')).toEqual(['turn-1', ['The ledger is open.']]);
    expect(storedTurnOf(fake.argsOf('writeStoredTurn'))).toMatchObject({
      choices: ['Run for the hall'], aiChoices: ['Wave', 'Walk on'], locationId: HALL.id, timeDelta: 2,
      inventoryOps: [], inventoryOwners: [], inventoryLocationId: PIER.id,
    });
  });

  it('skips the steps a plain turn has nothing for', async () => {
    const fake = fakeTurnLandingPort();
    await landTurn(landingInput(landingCommit()), fake.port, fake.scripts);
    expect(fake.steps()).toEqual([
      'readEffects', 'setEffectTime', 'choicesHeldForScripts', 'readTurnSeq', 'showChoices', 'patchTurnRead',
      'landOutputRun', 'readAfterTriggers', 'setScriptBook', 'startActionTotals', 'landInventoryPass', 'resetBarDeltas',
      'readStatGates', 'runStatCode', 'passTime', 'statCode:wait', 'readTurnSeq', 'setEffectTime', 'readEffectCopies',
      'takeEarlyGo', 'placeFollowers', 'writeStoredTurn', 'landMemoryWrites',
      'landEffectExpiry', 'runEffectTicks', 'settle', 'runItemEvents', 'setScriptBook', 'armSnapshot', 'clearBeforeBoxUndo',
    ]);
  });

  it('waits for stat code after time passes and before the code writes merge', async () => {
    const fake = fakeTurnLandingPort(fullOptions());
    await landTurn(fullInput(fullCommit()), fake.port, fake.scripts);
    const steps = fake.steps();
    const wait = steps.indexOf('statCode:wait');
    expect(steps.indexOf('passTime')).toBeLessThan(wait);
    expect(wait).toBeLessThan(steps.indexOf('clearMoveOffer'));
    // The merged code writes reach the later steps: the move, the extra hours and the stored turn.
    expect(fake.argsOf('moveByCode')).toEqual([HALL]);
    expect(storedTurnOf(fake.argsOf('writeStoredTurn')).timeDelta).toBe(2);
  });

  it('lands every step when Stop is raised during the landing, and only gates the held choices', async () => {
    const plain = fakeTurnLandingPort(fullOptions({ holdForScripts: true }));
    await landTurn(fullInput(fullCommit()), plain.port, plain.scripts);

    const controller = new AbortController();
    const stopped = fakeTurnLandingPort(fullOptions({ holdForScripts: true, whileStatCodeRuns: () => controller.abort() }));
    await landTurn(fullInput(fullCommit(), controller.signal), stopped.port, stopped.scripts);

    // The scripted list never reaches the turn read; every other step lands as it would.
    const scriptedRead = plain.steps().indexOf('patchTurnRead', plain.steps().indexOf('statCode:wait'));
    expect(stopped.steps()).toEqual(plain.steps().filter((_, index) => index !== scriptedRead));
    expect(plain.argsOf('releaseHeldChoices')).toEqual([['Run for the hall'], true]);
    expect(stopped.argsOf('releaseHeldChoices')).toEqual([['Wave', 'Walk on'], false]);
    expect(storedTurnOf(stopped.argsOf('writeStoredTurn'))).toMatchObject({ choices: ['Wave', 'Walk on'], aiChoices: undefined });
  });

  it('shows the scripted choices of a turn that held none, even after a Stop', async () => {
    const controller = new AbortController();
    const fake = fakeTurnLandingPort(fullOptions({ whileStatCodeRuns: () => controller.abort() }));
    await landTurn(fullInput(fullCommit(), controller.signal), fake.port, fake.scripts);
    expect(fake.calls.filter((call) => call.name === 'showChoices').map((call) => call.args[0])).toEqual([['Wave', 'Walk on'], ['Run for the hall']]);
    expect(fake.steps()).toContain('armSnapshot');
  });

  it('leaves the choices to a newer turn that started during the landing', async () => {
    const fake = fakeTurnLandingPort(fullOptions({ holdForScripts: true, supersededDuringStatCode: true }));
    await landTurn(fullInput(fullCommit()), fake.port, fake.scripts);
    expect(fake.steps()).not.toContain('releaseHeldChoices');
    expect(fake.steps()).toContain('clearBeforeBoxUndo');
  });
});

/** What a stat re-roll's request answers. */
const REROLLED: StatResponse = {
  requestId: 'req-2', diagnostics: [],
  updates: [{ ownerId: null, id: 'stat-nerve', name: 'Nerve', value: -2, max: 0 }],
};
/** What that answer writes on the stored turn. */
const REROLLED_FIELDS = { stat_changes: [{ nerve: -2 }], statAsks: [{ ownerId: null, id: 'stat-nerve', value: -2, max: 0 }] };
/** What `STAT_RUN`'s memory writes on it. */
const REROLLED_MEMORY = { scriptMemory: { edits: [], pins: [{ place: 0, call: 0, text: 'The ledger is open.' }], meets: ['ent-9'] } };
/** What a replay with no script memory writes on it. */
const NO_MEMORY = { scriptMemory: { edits: [] } };
/** The hours and clock `STAT_RUN` left the turn on. */
const LANDED = { turnHours: 2, clock: { deltaHours: 2, elapsedHours: 12 } };

/** A saved During AI Output run's writes to a stat, a trait and a pin. */
const OUTPUT_WRITES: readonly ReplayedTrigger[] = [
  { name: 'Ink', writes: { stats: [{ owner: null, writes: [{ id: 'nerve', value: 5 }] }], placeholders: [{ id: 'tone', path: [], value: 'bright' }] } },
  { name: 'Nerve', owner: 'ent-9', writes: { traits: { world: [{ name: 'Brave', enabled: true }], entities: [] } } },
];

/** `fullInput` and its fake, landed as a stat re-roll of a turn with output writes. */
const landReroll = async (over: FakePortOptions = {}, commit = fullCommit()): Promise<FakePort> => {
  const fake = fakeTurnLandingPort(fullOptions({ statResponse: REROLLED, copiesDuringStatCode: APPLIED, ...over }));
  await landTurn(rerollLandingInput(fullInput(commit), { landed: LANDED, outputWrites: OUTPUT_WRITES }), fake.port, fake.scripts);
  return fake;
};

const argsOfEvery = (fake: FakePort, name: FakePort['calls'][number]['name']) => fake.calls.filter((call) => call.name === name).map((call) => call.args);

describe('landTurn — stat re-roll mode', () => {
  it('lands its steps in the live order, and makes no call for a skipped step', async () => {
    const fake = await landReroll();
    expect(fake.steps()).toEqual([
      'setClock', 'readEffects', 'setEffectTime', 'landOutputRun', 'readAfterTriggers', 'setScriptBook', 'startActionTotals', 'landInventoryPass', 'resetBarDeltas',
      'requestStats', 'applyStatChanges', 'tickRegen', 'statCode:wait',
      'patchTurnRead', 'choicesEnabled', 'showChoices',
      'tickRegen', 'setEffectTime', 'readEffectCopies', 'setEffectCopies',
      'readMet', 'landMeets', 'writeStoredTurn', 'landScriptPins', 'landNamedWrites', 'landMemoryWrites',
      'landEffectExpiry', 'runEffectTicks', 'settle', 'runItemEvents', 'setScriptBook', 'armSnapshot',
    ]);
  });

  it('makes no call for any named skip, over a commit where the live turn makes each', async () => {
    const discovery = { entity: { id: 'ent-7', name: 'Oriel' }, sourceTurnId: 'turn-1' } as TurnCommit['discoveries'][number];
    const commit = { ...fullCommit(), discoveries: [discovery], codeMove: HALL.id, codeWrites: { weather: 'storm' as const, entities: [{ kind: 'meet' as const, entity: 'ent-9' }] } };
    const live = fakeTurnLandingPort(fullOptions({ earlyGo: HALL }));
    await landTurn(fullInput(commit), live.port, live.scripts);
    const reroll = await landReroll({ earlyGo: HALL }, commit);
    for (const step of [
      'moveByCode', 'takeEarlyGo', 'passTime', 'readWeather', 'landWeather', 'landDiscoveries', 'offerEntityMoves', 'placeFollowers', 'clearMoveOffer',
      'clearBeforeBoxUndo',
    ] as const) {
      expect(live.steps(), step).toContain(step);
      expect(reroll.steps(), step).not.toContain(step);
    }
    // Code that shortens the turn moves the live clock back.
    const shorter: FakePortOptions = { statRun: { gateStats: scoped({}), world: { minutes: 30 } } };
    const shortLive = fakeTurnLandingPort(fullOptions(shorter));
    await landTurn(fullInput(fullCommit()), shortLive.port, shortLive.scripts);
    expect(shortLive.steps()).toContain('moveClock');
    const shortened = fakeTurnLandingPort(fullOptions(shorter));
    const halfHour = { turnHours: 0.5, clock: { deltaHours: 0.5, elapsedHours: 10.5 } };
    await landTurn(rerollLandingInput(fullInput(fullCommit()), { landed: halfHour }), shortened.port, shortened.scripts);
    expect(shortened.steps()).not.toContain('moveClock');
  });

  it('lands nothing past the request when a Stop ends it', async () => {
    const controller = new AbortController();
    const fake = fakeTurnLandingPort(fullOptions({ whileStatsRequested: () => controller.abort() }));
    const landed = await landTurn(rerollLandingInput(fullInput(fullCommit(), controller.signal)), fake.port, fake.scripts);
    expect(landed).toBeNull();
    expect(fake.steps().at(-1)).toBe('requestStats');
  });

  it('lands nothing more when a Stop comes during stat code', async () => {
    const controller = new AbortController();
    const fake = fakeTurnLandingPort(fullOptions({ whileStatCodeRuns: () => controller.abort() }));
    const landed = await landTurn(rerollLandingInput(fullInput(fullCommit(), controller.signal)), fake.port, fake.scripts);
    expect(landed).toBeNull();
    expect(fake.steps().at(-1)).toBe('statCode:wait');
  });

  it.each(['runEffectTicks', 'settle', 'runItemEvents'] as const)('lands nothing past %s when a Stop comes during it, where the live turn lands on', async (step) => {
    const stopAt = (controller: AbortController) => {
      const fake = fakeTurnLandingPort(fullOptions({ statResponse: REROLLED }));
      const owner = step === 'settle' ? fake.port : fake.scripts;
      const run = (owner as unknown as Record<typeof step, (...args: unknown[]) => Promise<void>>)[step];
      Object.assign(owner, { [step]: async (...args: unknown[]) => { await run(...args); controller.abort(); } });
      return fake;
    };
    const rerollStop = new AbortController();
    const reroll = stopAt(rerollStop);
    expect(await landTurn(rerollLandingInput(fullInput(fullCommit(), rerollStop.signal)), reroll.port, reroll.scripts)).toBeNull();
    expect(reroll.steps().at(-1)).toBe(step);
    const liveStop = new AbortController();
    const live = stopAt(liveStop);
    await landTurn(fullInput(fullCommit(), liveStop.signal), live.port, live.scripts);
    expect(live.steps()).toContain('armSnapshot');
  });

  it('gives the Inventory pass the live action and narration to check prices against, and a re-roll none', async () => {
    const commit = fullCommit();
    const live = fakeTurnLandingPort(fullOptions());
    await landTurn({ ...fullInput(commit), action: 'I buy the lantern.' }, live.port, live.scripts);
    expect(commit.turn.narration).toBeTruthy();
    expect(live.argsOf('landInventoryPass')?.[7]).toEqual({ action: 'I buy the lantern.', narration: commit.turn.narration });
    const fake = await landReroll({});
    expect(fake.argsOf('landInventoryPass')).toBeDefined();
    expect(fake.argsOf('landInventoryPass')?.[7]).toBeUndefined();
  });

  it('asks and lands over the state the Inventory pass left', async () => {
    const moved = { label: 'after the pass' };
    const fake = await landReroll({ inventory: { kept: [], landed: { state: moved, events: [] } } });
    expect(fake.argsOf('landInventoryPass')?.[3]).toEqual({ label: 'replayed' });
    expect(fake.argsOf('requestStats')).toEqual([moved]);
    expect(fake.argsOf('applyStatChanges')?.slice(0, 3)).toEqual([REROLLED, { deltaHours: 1, elapsedHours: 11 }, moved]);
  });

  it('puts the AI list back over a saved scripted one, and leaves choices alone otherwise', async () => {
    const statRun = { gateStats: scoped({}) };
    const scripted = { ...fullCommit(), turn: { ...fullCommit().turn, aiChoices: ['Wave', 'Walk on'] } };
    const back = await landReroll({ statRun }, scripted);
    expect(back.argsOf('showChoices')).toEqual([['Wave', 'Walk on']]);
    expect(back.argsOf('writeStoredTurn')).toEqual([{ ...REROLLED_FIELDS, ...NO_MEMORY, choices: ['Wave', 'Walk on'], aiChoices: undefined }]);
    const kept = await landReroll({ statRun });
    expect(kept.steps()).not.toContain('showChoices');
    expect(kept.argsOf('writeStoredTurn')).toEqual([{ ...REROLLED_FIELDS, ...NO_MEMORY }]);
    expect((await landReroll({ choicesEnabled: false }, scripted)).steps()).not.toContain('showChoices');
  });
});

describe('landTurn — parity of the two modes', () => {
  /** The port calls only one mode makes over one commit, by the reason the module names. */
  const ONLY_IN_ONE_MODE: Record<string, { live?: string[]; reroll?: string[] }> = {
    'opening steps (Q26)': { live: ['choicesHeldForScripts', 'readTurnSeq', 'showChoices', 'patchTurnRead', 'seedOpeningHour'] },
    'stat request (Q26)': { reroll: ['requestStats'] },
    'live clock to the turn\'s end': { reroll: ['setClock'] },
    'choices landing (Q26, Script Run Order Q18)': { live: ['readTurnSeq', 'showChoices'], reroll: ['choicesEnabled', 'showChoices'] },
    'saved owners (Q53, Q62)': { live: ['inventoryOwnersAt'] },
    'clock advance': { live: ['passTime', 'passTime'], reroll: ['tickRegen', 'tickRegen'] },
    'move offer clear': { live: ['clearMoveOffer'] },
    'code move': { live: ['moveByCode'] },
    'early Go': { live: ['takeEarlyGo'] },
    'World Weather': { live: ['readWeather', 'landWeather'] },
    'follower placement': { live: ['offerEntityMoves', 'placeFollowers'] },
    discoveries: { live: ['landDiscoveries'] },
    'stat gates read as they stand (Q36)': { live: ['readStatGates'] },
    'before-box undo clear (Q27)': { live: ['clearBeforeBoxUndo'] },
  };

  const bothModes = async () => {
    const live = fakeTurnLandingPort(fullOptions());
    await landTurn(fullInput(fullCommit()), live.port, live.scripts);
    return { live, reroll: await landReroll() };
  };

  it('makes the same calls, and the steps no difference names in the same order', async () => {
    const { live, reroll } = await bothModes();
    const onlyIn = (mode: 'live' | 'reroll') => Object.values(ONLY_IN_ONE_MODE).flatMap((difference) => difference[mode] ?? []);
    /** How many calls of each step `fake` makes that `named` does not claim. */
    const shared = (fake: FakePort, named: string[]) => {
      const left = new Map<string, number>();
      for (const step of fake.steps()) left.set(step, (left.get(step) ?? 0) + 1);
      for (const step of named) left.set(step, (left.get(step) ?? 0) - 1);
      return Object.fromEntries([...left].filter(([, count]) => count !== 0).sort());
    };
    expect(shared(live, onlyIn('live'))).toEqual(shared(reroll, onlyIn('reroll')));
    const named = new Set([...onlyIn('live'), ...onlyIn('reroll')]);
    const common = (fake: FakePort) => fake.steps().filter((step) => !named.has(step));
    expect(common(live)).toEqual(common(reroll));
  });

  it('Q26: both modes reset the bar deltas once, straight after the Inventory pass and before the stat request or changes', async () => {
    const { live, reroll } = await bothModes();
    for (const [mode, fake] of [['live', live], ['reroll', reroll]] as const) {
      const steps = fake.steps();
      expect(steps.filter((step) => step === 'resetBarDeltas'), mode).toHaveLength(1);
      const reset = steps.indexOf('resetBarDeltas');
      expect(steps[reset - 1], mode).toBe('landInventoryPass');
      expect(reset, mode).toBeLessThan(steps.indexOf('applyStatChanges'));
    }
  });

  it('gives the shared steps the same arguments', async () => {
    const { live, reroll } = await bothModes();
    for (const step of ['readAfterTriggers', 'setScriptBook', 'startActionTotals', 'landEffectExpiry', 'runEffectTicks', 'settle', 'runItemEvents', 'armSnapshot'] as const) {
      expect(reroll.argsOf(step), step).toEqual(live.argsOf(step));
    }
    // The clock, the triggers and the threshold stats match; the base state has its own tests.
    expect(reroll.argsOf('applyStatChanges')?.[1]).toEqual(live.argsOf('applyStatChanges')?.[1]);
    expect(reroll.argsOf('applyStatChanges')?.[3]).toEqual(live.argsOf('applyStatChanges')?.[3]);
    expect(reroll.argsOf('applyStatChanges')?.[4]).toEqual(live.argsOf('applyStatChanges')?.[4]);
  });

  it('Q9: both modes write the stored turn once, after the wait, the re-roll only the fields it changes', async () => {
    const { live, reroll } = await bothModes();
    for (const fake of [live, reroll]) {
      expect(argsOfEvery(fake, 'writeStoredTurn')).toHaveLength(1);
      expect(fake.steps().indexOf('writeStoredTurn')).toBeGreaterThan(fake.steps().indexOf('statCode:wait'));
    }
    expect(storedTurnOf(live.argsOf('writeStoredTurn')).narration).toBe('The gulls scatter.');
    expect(reroll.argsOf('writeStoredTurn')).toEqual([{ ...REROLLED_FIELDS, ...REROLLED_MEMORY, choices: ['Run for the hall'], aiChoices: ['Wave', 'Walk on'] }]);
  });

  it('Q10: both modes start the rest of the landing from the state the output run left', async () => {
    const output = { written: { label: 'after the output run' } };
    const live = fakeTurnLandingPort(fullOptions({ output }));
    await landTurn(fullInput(fullCommit()), live.port, live.scripts);
    for (const fake of [live, await landReroll({ output })]) {
      expect(fake.argsOf('landInventoryPass')?.[3]).toEqual(output.written);
      expect(fake.argsOf('applyStatChanges')?.[2]).toEqual(output.written);
    }
  });

  /** `fullInput` landed live with `statRun`, and its stored turn landed again through the saved-turn input. */
  const landedThenRerolled = async (
    statRun: StatCodeLanding, strip = (turn: AITurnResult) => turn, rerun = statRun, output?: FakePortOptions['output'],
  ) => {
    const live = fakeTurnLandingPort(fullOptions({ statRun, ...(output && { output }) }));
    await landLive(fullInput(fullCommit()), live.port, live.scripts);
    const stored = storedTurnOf(live.argsOf('writeStoredTurn'));
    const reroll = fakeTurnLandingPort(fullOptions({ statResponse: REROLLED, statRun: rerun, copiesDuringStatCode: APPLIED }));
    const rerolled = await landTurn(statRerollInput(strip(stored), {
      signal: new AbortController().signal, location: PIER, sentAt: 10, calendar: undefined, thresholdStats: PRE_TURN_STATS,
      startLocationId: PIER.id,
      saved: {
        base: { label: 'replayed' }, owners: stored.inventoryOwners ?? [], gates: OPEN_GATES, book: EMPTY_BOOK,
        bookDifference: undefined, playerChanges: { pins: [], untouched: [], names: [], rows: [] },
      },
    }), reroll.port, reroll.scripts);
    return { live, reroll, stored, rerolled };
  };

  it('Q10: lands the stored turn\'s output writes through the port again, over the replayed state', async () => {
    const { live, reroll, stored } = await landedThenRerolled(STAT_RUN, undefined, undefined, { written: { label: 'live' }, writes: OUTPUT_WRITES });
    expect(live.argsOf('landOutputRun')).toEqual([]);
    expect(stored.outputWrites).toEqual(OUTPUT_WRITES);
    expect(reroll.argsOf('landOutputRun')).toEqual([{ base: { label: 'replayed' }, writes: OUTPUT_WRITES }]);
  });

  it('stores no output writes for a run that wrote none, and its re-roll lands none', async () => {
    for (const writes of [undefined, []]) {
      const { reroll, stored, rerolled } = await landedThenRerolled(STAT_RUN, undefined, undefined, { written: null, writes });
      expect(stored).not.toHaveProperty('outputWrites');
      expect(reroll.steps()).not.toContain('landOutputRun');
      expect(reroll.argsOf('landInventoryPass')?.[3]).toEqual({ label: 'replayed' });
      expect(rerolled).not.toBeNull();
    }
  });

  it('lands nothing past the output writes when a Stop comes during them, where the live turn lands on', async () => {
    const stop = new AbortController();
    const reroll = fakeTurnLandingPort(fullOptions({ whileOutputLands: () => stop.abort() }));
    expect(await landTurn(rerollLandingInput(fullInput(fullCommit(), stop.signal), { outputWrites: OUTPUT_WRITES }), reroll.port, reroll.scripts)).toBeNull();
    expect(reroll.steps().at(-1)).toBe('landOutputRun');
    const liveStop = new AbortController();
    const live = fakeTurnLandingPort(fullOptions({ whileOutputLands: () => liveStop.abort() }));
    await landTurn(fullInput(fullCommit(), liveStop.signal), live.port, live.scripts);
    expect(live.steps()).toContain('armSnapshot');
  });

  const hoursOf = (fake: FakePort, name: 'passTime' | 'tickRegen') => argsOfEvery(fake, name).map(([hours]) => hours);

  it('sets a re-roll\'s live clock to the turn\'s start plus its stored hours, ahead of its stat code', async () => {
    const { live, reroll } = await landedThenRerolled(STAT_RUN);
    // Sent at 10, stored at 2 hours: the live clock lands at 12, whatever it read before.
    expect(argsOfEvery(reroll, 'setClock')).toEqual([[12]]);
    expect(reroll.steps().indexOf('setClock')).toBeLessThan(reroll.steps().indexOf('applyStatChanges'));
    expect(live.steps()).not.toContain('setClock');
  });

  it('charges a re-roll of a turn whose script added time the live hours, in the same steps', async () => {
    const { live, reroll, stored, rerolled } = await landedThenRerolled(STAT_RUN);
    expect(stored).toMatchObject({ timeDelta: 2, timeDeltaBeforeCode: 1 });
    expect(live.argsOf('applyStatChanges')?.[1]).toEqual({ deltaHours: 1, elapsedHours: 11 });
    expect(reroll.argsOf('applyStatChanges')?.[1]).toEqual({ deltaHours: 1, elapsedHours: 11, calendar: undefined });
    expect(hoursOf(live, 'passTime')).toEqual([1, 1]);
    expect(hoursOf(reroll, 'tickRegen')).toEqual([1, 1]);
    // One tick before the wait for stat code and one after it, in both modes.
    for (const [fake, tick] of [[live, 'passTime'], [reroll, 'tickRegen']] as const) {
      const wait = fake.steps().indexOf('statCode:wait');
      expect(fake.steps().indexOf(tick)).toBeLessThan(wait);
      expect(fake.steps().lastIndexOf(tick)).toBeGreaterThan(wait);
    }
    for (const step of ['passTime', 'moveClock'] as const) expect(reroll.steps()).not.toContain(step);
    expect(argsOfEvery(live, 'setEffectTime')).toEqual([[11], [12]]);
    expect(argsOfEvery(reroll, 'setEffectTime')).toEqual([[11], [12]]);
    expect(reroll.argsOf('setEffectCopies')).toEqual(live.argsOf('setEffectCopies'));
    expect(rerolled?.final).toMatchObject({ turnHours: 2, clock: { deltaHours: 2, elapsedHours: 12 } });
    // The rest of the landing matches: the saved pass, the hours and end of the Effect step.
    expect(reroll.argsOf('landInventoryPass')?.slice(0, 3)).toEqual([[], PIER, []]);
    // The pass pays under the gates the stats land under; a live one reads its own.
    expect(reroll.argsOf('landInventoryPass')?.[6]).toBeDefined();
    expect(reroll.argsOf('landInventoryPass')?.[6]).toBe(reroll.argsOf('applyStatChanges')?.[5]);
    expect(live.argsOf('landInventoryPass')?.[6]).toBeUndefined();
    expect(reroll.steps()).not.toContain('inventoryOwnersAt');
    expect(reroll.argsOf('runEffectTicks')?.slice(1, 3)).toEqual(live.argsOf('runEffectTicks')?.slice(1, 3));
    expect(reroll.argsOf('applyStatChanges')?.[4]).toEqual(PRE_TURN_STATS);
    expect(reroll.argsOf('showChoices')).toEqual([['Run for the hall']]);
    expect(reroll.argsOf('writeStoredTurn')).toEqual([{ ...REROLLED_FIELDS, ...REROLLED_MEMORY, choices: ['Run for the hall'], aiChoices: ['Wave', 'Walk on'] }]);
  });

  it('ticks no extra regen in either mode when the script shortened the turn', async () => {
    const { live, reroll, stored } = await landedThenRerolled({ gateStats: scoped({}), world: { minutes: 30 } });
    expect(stored).toMatchObject({ timeDelta: 0.5, timeDeltaBeforeCode: 1 });
    expect(reroll.argsOf('applyStatChanges')?.[1]).toMatchObject({ deltaHours: 1, elapsedHours: 11 });
    expect(hoursOf(live, 'passTime')).toEqual([1]);
    expect(hoursOf(reroll, 'tickRegen')).toEqual([1]);
    expect(argsOfEvery(live, 'moveClock')).toEqual([[-0.5]]);
    expect(reroll.steps()).not.toContain('moveClock');
    expect(argsOfEvery(reroll, 'setEffectTime')).toEqual(argsOfEvery(live, 'setEffectTime'));
  });

  it('stores the pre-code hours only when a script changed the hours', async () => {
    for (const world of [undefined, { pins: ['A note.'] }, { minutes: 60 }]) {
      const { stored } = await landedThenRerolled({ gateStats: scoped({}), world });
      expect(stored).not.toHaveProperty('timeDeltaBeforeCode');
    }
  });

  it('stores the hours from after On Call and before During AI Output clock writes', async () => {
    const fake = fakeTurnLandingPort(fullOptions({ output: { written: null, world: { minutes: 180 } }, statRun: { gateStats: scoped({}) } }));
    // An On Call write already set the commit to two hours.
    const onCall = { turnHours: 2, clock: { deltaHours: 2, elapsedHours: 12 }, codeWrites: { minutes: 120 } };
    await landTurn(fullInput({ ...fullCommit(), ...onCall }), fake.port, fake.scripts);
    const stored = storedTurnOf(fake.argsOf('writeStoredTurn'));
    expect(stored.timeDeltaBeforeCode).toBe(2);
    expect(stored.timeDelta).toBeGreaterThan(2);
    expect(fake.argsOf('applyStatChanges')?.[1]).toEqual({ deltaHours: 2, elapsedHours: 12 });
  });

  it('re-rolls a turn stored without the pre-code hours over its stored hours', async () => {
    const { reroll } = await landedThenRerolled(STAT_RUN, ({ timeDeltaBeforeCode: _, ...turn }) => turn);
    expect(reroll.argsOf('applyStatChanges')?.[1]).toMatchObject({ deltaHours: 2, elapsedHours: 12 });
    expect(hoursOf(reroll, 'tickRegen')).toEqual([2]);
    expect(argsOfEvery(reroll, 'setEffectTime')).toEqual([[12], [12]]);
    expect(reroll.steps()).not.toContain('setEffectCopies');
    expect(reroll.steps()).toContain('armSnapshot');
  });

  it('keeps the turn\'s hours when the replayed script writes others', async () => {
    const { reroll } = await landedThenRerolled(STAT_RUN, (turn) => turn, { gateStats: scoped({}), world: { minutes: 600 } });
    expect(hoursOf(reroll, 'tickRegen')).toEqual([1, 1]);
    expect(argsOfEvery(reroll, 'setEffectTime')).toEqual([[11], [12]]);
  });
});

describe('landTurn — the cast and the places a turn\'s scripts read', () => {
  // Bram follows the player from the Pier to the Hall; an After the AI script then sends Bram back and takes two hours.
  const bram: Entity = { id: 'bram', name: 'Bram', kind: 'unique', routines: oneRoutine([{ id: 'hall', place: HALL.id, weight: 1, schedule: [] }], 'anywhere') } as Entity;
  const courses = castCourses([bram], [], ungatedPick);
  const START: FollowerState = {
    positions: { bram: PIER.id }, uniques: { bram: { startId: 'hall', lastRun: 600, follow: { mode: 'following' } } }, generics: {}, hides: {},
  };
  const SENT_BACK: StatCodeLanding = {
    gateStats: scoped({}),
    world: { location: PIER.id, minutes: 120, entities: [{ kind: 'move', entity: 'bram', location: PIER.id }] },
  };

  const landBoth = async (statRun: StatCodeLanding) => {
    const withCast = (fake: FakePort) => ({
      ...fake, port: { ...fake.port, positionWorldAt: (now: number, at: string | undefined) => positionWorld(courses, now, at, [PIER, HALL], [], () => 0) },
    });
    const commit = landingCommit({
      statResponse: REROLLED, turn: { ...landingCommit().turn, locationId: HALL.id },
      inventoryOps: [{ op: 'gain', item: 'Rope', quantity: 1, owner: 'player', to: 'player' }],
    });
    const live = withCast(fakeTurnLandingPort({ statRun }));
    await landTurn(landingInput(commit, {
      location: HALL, locations: [PIER, HALL], thresholdStats: PRE_TURN_STATS, entityMove: { start: START, from: PIER.id, applied: START },
    }), live.port, live.scripts);
    const stored = storedTurnOf(live.argsOf('writeStoredTurn'));
    const landed = live.argsOf('placeFollowers')?.[0] as FollowerState;
    const reroll = withCast(fakeTurnLandingPort({ statRun, statResponse: REROLLED }));
    await landTurn(statRerollInput(stored, {
      signal: new AbortController().signal, location: HALL, sentAt: 10, calendar: undefined, thresholdStats: PRE_TURN_STATS,
      startLocationId: stored.startLocationId ?? stored.locationId,
      saved: {
        base: { label: 'replayed' }, owners: [], gates: OPEN_GATES,
        book: withScriptBook(landed, stored.scriptBook), bookDifference: stored.scriptBook,
      },
    }), reroll.port, reroll.scripts);
    return { live, reroll, stored, landed };
  };

  it('gives both modes the cast and the minute of the Inventory pass, when the script then moved the player, a character and the clock', async () => {
    const { live, reroll, stored, landed } = await landBoth(SENT_BACK);
    const [read] = live.argsOf('setScriptBook') as [ScriptBook];
    expect(read.book.positions).toEqual({ bram: HALL.id });
    expect(landed.positions).toEqual({ bram: PIER.id });
    expect(reroll.argsOf('setScriptBook')).toEqual([read]);
    // The pass, the batch and the item scripts all run before the book is let go.
    for (const fake of [live, reroll]) {
      const steps = fake.steps();
      expect(steps.indexOf('setScriptBook')).toBeLessThan(steps.indexOf('landInventoryPass'));
      expect(steps.lastIndexOf('setScriptBook')).toBeGreaterThan(steps.indexOf('runItemEvents'));
      expect(argsOfEvery(fake, 'setScriptBook').at(-1)).toEqual([null]);
    }
    expect(stored).toMatchObject({ locationId: PIER.id, scriptLocationId: HALL.id, scriptBook: { positions: { bram: HALL.id } } });
    // The script's move took the player back to where the turn began.
    expect(stored).not.toHaveProperty('startLocationId');
  });

  it('stores only where the turn began when its scripts moved nobody', async () => {
    const { live, reroll, stored } = await landBoth({ gateStats: scoped({}) });
    expect(reroll.argsOf('setScriptBook')).toEqual(live.argsOf('setScriptBook'));
    expect(stored.startLocationId).toBe(PIER.id);
    expect(stored).not.toHaveProperty('scriptLocationId');
    expect(stored).not.toHaveProperty('scriptBook');
  });

  it('stores no cast when a script moved the clock alone', async () => {
    const { live, reroll, stored } = await landBoth({ gateStats: scoped({}), world: { minutes: 120 } });
    expect(stored).not.toHaveProperty('scriptBook');
    expect((reroll.argsOf('setScriptBook')?.[0] as ScriptBook).now).toBe((live.argsOf('setScriptBook')?.[0] as ScriptBook).now);
  });

  it('keeps the difference a re-roll hands it on the stored turn', async () => {
    const fake = fakeTurnLandingPort({ statResponse: REROLLED });
    await landTurn(rerollLandingInput(landingInput(landingCommit()), { bookDifference: { positions: { bram: null } } }), fake.port, fake.scripts);
    expect(storedTurnOf(fake.argsOf('writeStoredTurn')).scriptBook).toEqual({ positions: { bram: null } });
  });
});

describe('landTurn — the starvation threshold', () => {
  /** The turn's writes fed Hunger past the threshold it began at. */
  const fed: FakeCodeState & { globalStats: PlayerStat[] } = { label: 'fed', globalStats: hungerAt(60) };
  const crossings: [string, { base: FakeCodeState; pass: FakePortOptions['inventory'] }][] = [
    // Both reach the landing before it starts: live already, and in a re-roll as the replay's base.
    ['a before-box or On Call write', { base: fed, pass: undefined }],
    ['an Inventory pass payment', { base: { label: 'replayed' }, pass: { kept: [], landed: { state: fed, events: [] } } }],
  ];

  it.each(crossings)('reads the pre-turn stats in both modes when %s moves a stat across it', async (_name, { base, pass }) => {
    const options = fullOptions({ statResponse: REROLLED, inventory: pass });
    const live = fakeTurnLandingPort(options);
    await landTurn(fullInput(fullCommit()), live.port, live.scripts);
    const reroll = fakeTurnLandingPort(options);
    await landTurn(rerollLandingInput(fullInput(fullCommit()), { base }), reroll.port, reroll.scripts);
    // The re-roll lands its asks over the crossed stats, and still thresholds on the pre-turn ones.
    expect(reroll.argsOf('applyStatChanges')?.[2]).toBe(fed);
    for (const fake of [live, reroll]) expect(fake.argsOf('applyStatChanges')?.[4]).toBe(PRE_TURN_STATS);
    expect(argsOfEvery(live, 'passTime').map(([, stats]) => stats)).toEqual([PRE_TURN_STATS, PRE_TURN_STATS]);
    expect(argsOfEvery(reroll, 'tickRegen')).toEqual([[1, PRE_TURN_STATS, OPEN_GATES]]);
  });

  it('passes the pre-turn stats to stat code over zero asks', async () => {
    const fake = fakeTurnLandingPort();
    await landTurn(landingInput(landingCommit(), { thresholdStats: PRE_TURN_STATS }), fake.port, fake.scripts);
    expect(fake.argsOf('runStatCode')?.[3]).toBe(PRE_TURN_STATS);
  });
});

describe('landTurn — the stat gates (Q36)', () => {
  const TURNS: TurnStatGates = { player: new Set(['stat-hunger']), sent: { global: new Set(), owners: { 'ent-1': new Set(['stat-cracks']) } } };

  it('passes both modes the gates the turn landed under, to the stat step and every regen tick', async () => {
    const live = fakeTurnLandingPort(fullOptions({ gates: TURNS }));
    await landLive(fullInput(fullCommit()), live.port, live.scripts);
    const stored = storedTurnOf(live.argsOf('writeStoredTurn'));
    // The live gates moved with the turn.
    const reroll = fakeTurnLandingPort(fullOptions({ statResponse: REROLLED, gates: OPEN_GATES }));
    await landTurn(statRerollInput(stored, {
      signal: new AbortController().signal, location: PIER, sentAt: 10, calendar: undefined, thresholdStats: PRE_TURN_STATS,
      startLocationId: PIER.id,
      saved: { base: { label: 'replayed' }, owners: [], gates: TURNS, book: EMPTY_BOOK, bookDifference: undefined },
    }), reroll.port, reroll.scripts);
    for (const fake of [live, reroll]) expect(fake.argsOf('applyStatChanges')?.[5]).toBe(TURNS);
    expect(argsOfEvery(live, 'passTime')).toEqual([[1, PRE_TURN_STATS, TURNS], [1, PRE_TURN_STATS, TURNS]]);
    expect(argsOfEvery(reroll, 'tickRegen')).toEqual(argsOfEvery(live, 'passTime'));
  });

  it('passes them to stat code over zero asks', async () => {
    const fake = fakeTurnLandingPort({ gates: TURNS });
    await landTurn(landingInput(landingCommit()), fake.port, fake.scripts);
    expect(fake.argsOf('runStatCode')?.[4]).toBe(TURNS);
  });

  it('ticks the extra hours under the gates of the first tick when the rendered gates moved during stat code (Q40)', async () => {
    const fake = fakeTurnLandingPort(fullOptions({ gates: TURNS, gatesAfterStatCode: OPEN_GATES }));
    await landTurn(fullInput(fullCommit()), fake.port, fake.scripts);
    expect(argsOfEvery(fake, 'passTime').map(([, , gates]) => gates)).toEqual([TURNS, TURNS]);
  });
});

describe('landTurn — scripted choices reach the later scripts (Q16)', () => {
  const landBoth = async (options: FakePortOptions) => {
    const live = fakeTurnLandingPort(fullOptions(options));
    await landTurn(fullInput(fullCommit()), live.port, live.scripts);
    return { live, reroll: await landReroll(options) };
  };

  it('hands the scripted list on before the settle and item-event steps, in both modes', async () => {
    const { live, reroll } = await landBoth({});
    for (const fake of [live, reroll]) {
      const steps = fake.calls.map((call) => call.name);
      const handed = steps.findIndex((step, i) => step === 'patchTurnRead' && i > steps.indexOf('statCode:wait'));
      expect(handed, 'patched after stat code').toBeGreaterThan(-1);
      expect(fake.calls[handed]?.args).toEqual([{ choices: ['Run for the hall'] }]);
      expect(handed).toBeLessThan(steps.indexOf('settle'));
      expect(handed).toBeLessThan(steps.indexOf('runItemEvents'));
    }
  });

  it('hands no list on when the scripts left none, as with choices off', async () => {
    const { live, reroll } = await landBoth({ statRun: { gateStats: scoped({}) }, choicesEnabled: false });
    for (const fake of [live, reroll]) {
      const afterCode = fake.calls.slice(fake.calls.findIndex((call) => call.name === 'statCode:wait')).filter((call) => call.name === 'patchTurnRead');
      expect(afterCode).toEqual([]);
    }
  });
});

describe('the Each Turn step of a landing', () => {
  const POISON: Effect = {
    id: 'fx-0', name: 'Poison', description: '', duration: { kind: 'permanent' }, modifiers: [], scripts: [{ id: 'tick', timing: 'eachTurn', code: 'stats.Vigor.value -= 1;' }],
  };
  const COPY: ModifierLedger = { player: [{ copyId: 'copy-0', origin: { kind: 'effect', effectId: 'fx-0' }, startedAt: 8, values: {} }] };
  const HELD_POISON: FakePortOptions = { copies: COPY, effects: { authored: [POISON], entityStats: {}, traitsOf: () => [] } };
  const inputOf = (mode: 'live' | 'statReroll', signal?: AbortSignal) => {
    const facts = landingInput(landingCommit(), signal && { signal });
    return mode === 'live' ? facts : rerollLandingInput(facts);
  };
  // The overloads take one mode each, so the union narrows first.
  const land = (input: ReturnType<typeof inputOf>, fake: FakePort) => (input.mode === 'live' ? landTurn(input, fake.port, fake.scripts) : landTurn(input, fake.port, fake.scripts));

  /** A port whose writes queue until the landing waits for them, as a view's do until it renders. The tick takes 1 and
   *  commits the whole state it read. */
  const queueingPort = () => {
    const fake = fakeTurnLandingPort(HELD_POISON);
    let state = { vigor: 50, brave: false };
    const queued: ((s: typeof state) => typeof state)[] = [];
    const flush = () => { for (const write of queued.splice(0)) state = write(state); };
    const regen = async () => { queued.push((s) => ({ ...s, vigor: s.vigor + 1 })); };
    Object.assign(fake.scripts, {
      applyStatChanges: async () => { queued.push((s) => ({ vigor: s.vigor - 9, brave: true })); return null; },
      runStatCode: async () => { queued.push((s) => ({ vigor: s.vigor - 9, brave: true })); return null; },
      runEffectTicks: async () => { const read = state; queued.push(() => ({ ...read, vigor: read.vigor - 1 })); },
    });
    Object.assign(fake.port, {
      passTime: regen,
      tickRegen: regen,
      awaitLandedWrites: async () => flush(),
    });
    return { fake, landed: () => { flush(); return state; } };
  };

  it.each(['live', 'statReroll'] as const)('lands over the stat and trait state the earlier steps left: %s', async (mode) => {
    const { fake, landed } = queueingPort();
    await land(inputOf(mode), fake);
    expect(landed()).toEqual({ vigor: 41, brave: true });
  });

  it.each(['live', 'statReroll'] as const)('waits after the expiry and before the scripts: %s', async (mode) => {
    const fake = fakeTurnLandingPort(HELD_POISON);
    await land(inputOf(mode), fake);
    const steps = fake.steps();
    expect(steps.slice(steps.indexOf('landEffectExpiry'), steps.indexOf('settle'))).toEqual(['landEffectExpiry', 'awaitLandedWrites', 'runEffectTicks']);
  });

  it('lands no script when a Stop ends a re-roll during the wait, where the live turn lands on', async () => {
    const stopAt = (stop: AbortController) => {
      const fake = fakeTurnLandingPort(HELD_POISON);
      const wait = fake.port.awaitLandedWrites;
      Object.assign(fake.port, { awaitLandedWrites: async () => { await wait(); stop.abort(); } });
      return fake;
    };
    const stop = new AbortController();
    const reroll = stopAt(stop);
    expect(await land(inputOf('statReroll', stop.signal), reroll)).toBeNull();
    expect(reroll.steps().at(-1)).toBe('awaitLandedWrites');
    const liveStop = new AbortController();
    const live = stopAt(liveStop);
    await land(inputOf('live', liveStop.signal), live);
    expect(live.steps()).toContain('runEffectTicks');
  });

  it.each(['landOutputRun', 'statCode:wait', 'awaitLandedWrites', 'runEffectTicks', 'settle', 'runItemEvents'] as const)(
    'ends a live landing when the player leaves during %s', async (step) => {
      const fake: FakePort = fakeTurnLandingPort({ ...HELD_POISON, hasLeft: () => fake.calls.some((call) => call.name === step) });
      expect(await land(inputOf('live'), fake)).toBeNull();
      expect(fake.steps().at(-1)).toBe(step);
    },
  );
});
