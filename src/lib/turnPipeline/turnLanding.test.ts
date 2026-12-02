import { describe, expect, it } from 'vitest';
import { landTurn } from './turnLanding';
import { fakeTurnLandingPort, landingCommit, landingInput, type FakePortOptions } from './turnLandingFakePort';
import { scoped } from '@/lib/scope';
import { EMPTY_BOOK } from '@/lib/positionEngine';
import type { StatCodeLanding } from './turnLanding';
import type { TurnCommit } from './computeTurnCommit';
import type { AITurnResult, GameLocation, ModifierLedger } from '@/types';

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
  copies: {}, copiesAfterOutput: APPLIED, statRun: STAT_RUN, ...over,
});

const fullInput = (commit: TurnCommit, signal?: AbortSignal) => landingInput(commit, {
  location: PIER,
  locations: [PIER, HALL],
  entityMove: { start: EMPTY_BOOK, from: PIER.id, applied: EMPTY_BOOK },
  ...(signal ? { signal } : {}),
});

const storedTurnOf = (args: unknown[] | undefined) => args?.[0] as AITurnResult;

describe('landTurn — live mode', () => {
  it('lands every step in the live order', async () => {
    const fake = fakeTurnLandingPort(fullOptions());
    await landTurn(fullInput(fullCommit()), fake.port);
    expect(fake.steps()).toEqual([
      // Effect copies read and the Effect time set to the turn's first end.
      'readEffectCopies', 'setEffectTime',
      // The AI's choices, the turn read and the opening hour (Q25).
      'choicesHeldForScripts', 'readTurnSeq', 'showChoices', 'patchTurnRead', 'seedOpeningHour',
      // Output-run writes, then the cast book for the pass and the Inventory pass.
      'landOutputRun', 'readAfterTriggers', 'inventoryOwnersAt', 'setScriptBook', 'startActionTotals', 'landInventoryPass',
      'resetBarDeltas',
      // Stat changes with the After the AI batch, time passes, then the wait for stat code.
      'applyStatChanges', 'passTime', 'statCode:wait',
      // Scripted choices.
      'patchTurnRead', 'readTurnSeq', 'showChoices', 'clearMoveOffer',
      // Extra hours, then the final end and the retimed copies.
      'passTime', 'setEffectTime', 'readEffectCopies', 'setEffectCopies',
      // Code move, early Go, World Weather.
      'moveByCode', 'takeEarlyGo', 'readWeather', 'landWeather',
      // Meets, follower placement, the stored turn and memory.
      'landMeets', 'offerEntityMoves', 'placeFollowers', 'writeStoredTurn', 'landScriptPins', 'landNamedWrites', 'landMemoryWrites',
      'landDiscoveries',
      // Effect expiry, Each Turn, settle, item events.
      'landEffectExpiry', 'runEffectTicks', 'settle', 'runItemEvents',
      'setScriptBook', 'armSnapshot', 'clearBeforeBoxUndo',
    ]);
  });

  it('passes each step what the turn landed', async () => {
    const fake = fakeTurnLandingPort(fullOptions());
    const landed = await landTurn(fullInput(fullCommit()), fake.port);
    expect(landed.location).toBe(HALL);
    expect(fake.argsOf('seedOpeningHour')).toEqual([8]);
    expect(fake.calls.filter((call) => call.name === 'passTime').map((call) => call.args)).toEqual([[1], [1]]);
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
    await landTurn(landingInput(landingCommit()), fake.port);
    expect(fake.steps()).toEqual([
      'readEffectCopies', 'setEffectTime', 'choicesHeldForScripts', 'readTurnSeq', 'showChoices', 'patchTurnRead',
      'landOutputRun', 'readAfterTriggers', 'setScriptBook', 'startActionTotals', 'landInventoryPass', 'resetBarDeltas',
      'runStatCode', 'passTime', 'statCode:wait', 'readTurnSeq', 'setEffectTime', 'readEffectCopies',
      'takeEarlyGo', 'placeFollowers', 'writeStoredTurn', 'landMemoryWrites',
      'landEffectExpiry', 'runEffectTicks', 'settle', 'runItemEvents', 'setScriptBook', 'armSnapshot', 'clearBeforeBoxUndo',
    ]);
  });

  it('waits for stat code after time passes and before the code writes merge', async () => {
    const fake = fakeTurnLandingPort(fullOptions());
    await landTurn(fullInput(fullCommit()), fake.port);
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
    await landTurn(fullInput(fullCommit()), plain.port);

    const controller = new AbortController();
    const stopped = fakeTurnLandingPort(fullOptions({ holdForScripts: true, whileStatCodeRuns: () => controller.abort() }));
    await landTurn(fullInput(fullCommit(), controller.signal), stopped.port);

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
    await landTurn(fullInput(fullCommit(), controller.signal), fake.port);
    expect(fake.calls.filter((call) => call.name === 'showChoices').map((call) => call.args[0])).toEqual([['Wave', 'Walk on'], ['Run for the hall']]);
    expect(fake.steps()).toContain('armSnapshot');
  });

  it('leaves the choices to a newer turn that started during the landing', async () => {
    const fake = fakeTurnLandingPort(fullOptions({ holdForScripts: true, supersededDuringStatCode: true }));
    await landTurn(fullInput(fullCommit()), fake.port);
    expect(fake.steps()).not.toContain('releaseHeldChoices');
    expect(fake.steps()).toContain('clearBeforeBoxUndo');
  });
});
