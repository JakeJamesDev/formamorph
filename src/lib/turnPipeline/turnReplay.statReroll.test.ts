/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { statReroll, type StatRerollHandle, type TurnMemoryStart } from './turnReplay';
import { fakeStatRerollPort, type RerollLive } from './statRerollFakePort';
import { writeMemory } from '@/lib/memoryUndo';
import { stat } from '@/test/scriptLandingFixture';
import type { AITurnResult } from '@/types';

const TURN_ID = 't1';
const PIN = { id: 'pin-1', text: 'The bell rang.', anchorTurn: 1 };

// The re-roll reads only the stored fields it puts back.
const prev = {
  narration: 'The bell rings.', choices: ['Wait'], aiChoices: ['Wait'], stat_changes: [{ name: 'HP', change: 1 }],
} as unknown as AITurnResult;

// The opaque fields stand for values the module only carries from capture to put-back.
const liveAtStart = (): RerollLive => ({
  stats: [stat({ id: 'hp', name: 'HP', value: 5 })],
  code: {
    codePins: { place: 'dock' }, loreToggles: {}, mediaOverrides: {}, globalTraits: [], disabledTraitIds: [], appliedTraitValues: {},
    cascadeOffTraitIds: {}, ownedTraits: {},
  },
  ownerStats: { mara: [stat({ id: 'trust', name: 'Trust', value: 2 })] },
  ownerBaseline: { mara: [stat({ id: 'trust', name: 'Trust', value: 1 })] },
  optionValues: { lantern: true } as never,
  items: { at: 'start' } as never,
  runtimeItems: [],
  redos: { sword: [] },
  tells: { [TURN_ID]: [{ at: 'start' } as never] },
  bars: { at: 'start' } as never,
  boxBars: { hp: 1 },
  choices: ['Wait', 'Run'],
  cascade: null,
  heldWrites: undefined,
  heldChanges: undefined,
  met: ['mara'],
  memory: { pins: { 'row-1': 'keep' }, textEdits: {}, notes: [PIN] },
  clock: 10,
  stored: { stat_changes: prev.stat_changes, choices: prev.choices, aiChoices: prev.aiChoices },
  effectTime: null,
});

/** What the turn's memory was at its start: its pin taken away for the replay to make again. The put-back reads only
 *  its notes, rows and changes. */
const remade = { fields: { pins: {}, textEdits: {}, notes: [] }, rows: [], met: ['mara'], memories: [] } as unknown as TurnMemoryStart;

/** Every captured field as the re-roll's runs leave it, the turn's pin taken by the reset. */
function moveEverything(live: RerollLive) {
  live.stats = [stat({ id: 'hp', name: 'HP', value: 9 })];
  live.code = { ...live.code, codePins: { place: 'hill' } };
  live.ownerStats = { mara: [stat({ id: 'trust', name: 'Trust', value: 7 })] };
  live.ownerBaseline = {};
  live.optionValues = { lantern: false } as never;
  live.items = { at: 'later' } as never;
  live.runtimeItems = [{ at: 'later' } as never];
  live.redos = {};
  live.tells = { [TURN_ID]: [] };
  live.bars = { at: 'later' } as never;
  live.boxBars = {};
  live.choices = ['Swim'];
  live.cascade = { at: 'later' } as never;
  live.heldWrites = { minutes: 5 } as never;
  live.heldChanges = { at: 'later' } as never;
  live.met = [];
  live.memory = { ...live.memory, notes: [] };
  live.clock = 12;
  live.stored = { ...live.stored, stat_changes: [], choices: ['Swim'] };
  live.effectTime = 11;
}

function setup() {
  const live = liveAtStart();
  const fake = fakeStatRerollPort(live);
  const port = { heldMemory: fake.heldMemory, reroll: fake.port };
  const start = (body: (handle: StatRerollHandle) => Promise<boolean>) =>
    statReroll(port, { prev, turnId: TURN_ID, controller: new AbortController(), remade }, body);
  /** The Stop button: puts back whatever re-roll runs. */
  const stop = () => fake.port.current()?.restore();
  return { live, fake, start, stop };
}

/** Every put-back step ran once, and the playthrough reads as it stood at the start. */
function expectPutBack({ live, fake }: ReturnType<typeof setup>) {
  expect(live).toEqual(liveAtStart());
  expect([...fake.steps].sort()).toEqual(Object.keys(fake.port.back).sort());
  expect(fake.runs.discarded).toEqual(fake.runs.started);
  expect(fake.runs.ended.map(([, how]) => how)).toEqual(['dropped']);
  expect(fake.port.current()).toBeNull();
}

describe('statReroll Stop', () => {
  it('puts every captured field back on a Stop right after the start', async () => {
    const at = setup();
    await at.start(async (handle) => {
      at.stop();
      expect(handle.signal.aborted).toBe(true);
      return false;
    });
    expectPutBack(at);
  });

  it('puts every captured field back on a Stop while the runs wait', async () => {
    const at = setup();
    let resume = () => {};
    const waited = new Promise<void>((resolve) => { resume = resolve; });
    const rerolled = at.start(async () => {
      moveEverything(at.live);
      await waited;
      return false;
    });
    at.stop();
    expectPutBack(at);
    resume();
    await rerolled;
    // The body's end puts nothing back a second time.
    expectPutBack(at);
  });

  it('puts back once when the body fails after a Stop', async () => {
    const at = setup();
    await expect(at.start(async () => {
      moveEverything(at.live);
      at.stop();
      throw new Error('server error');
    })).rejects.toThrow('server error');
    expectPutBack(at);
  });

  it('leaves the landed turn on a Stop after the landing', async () => {
    const at = setup();
    const landed = await at.start(async () => {
      moveEverything(at.live);
      return true;
    });
    expect(landed).toBe(true);
    at.stop();
    expect(at.fake.steps).toEqual([]);
    expect(at.live.clock).toBe(12);
    expect(at.fake.runs.ended.map(([, how]) => how)).toEqual(['landed']);
    expect(at.fake.port.current()).toBeNull();
  });

  it("leaves a newer turn's state when the stopped re-roll ends after it", async () => {
    const at = setup();
    const newer = { restore: () => {} } as StatRerollHandle;
    await at.start(async () => {
      at.stop();
      at.fake.port.hold(newer);
      at.live.clock = 30;
      return false;
    });
    expect(at.fake.steps).toHaveLength(Object.keys(at.fake.port.back).length);
    expect(at.live.clock).toBe(30);
    expect(at.fake.port.current()).toBe(newer);
  });
});

describe('statReroll memory rows', () => {
  it('puts a memory row a run changed during the re-roll back on Stop', async () => {
    const at = setup();
    await at.start(async (handle) => {
      const { fields, changes } = writeMemory(at.live.memory, [{ id: 'row-1', kind: 'forget' }]);
      at.live.memory = fields;
      handle.takeRows(changes);
      expect(at.live.memory.pins['row-1']).not.toBe('keep');
      at.stop();
      return false;
    });
    expect(at.live.memory.pins['row-1']).toBe('keep');
  });
});

describe('statReroll failure', () => {
  it('puts the turn back when the request fails', async () => {
    const at = setup();
    const landed = await at.start(async () => {
      moveEverything(at.live);
      return false;
    });
    expect(landed).toBe(false);
    expectPutBack(at);
  });

  it('puts the turn back when the request throws', async () => {
    const at = setup();
    await expect(at.start(async () => {
      moveEverything(at.live);
      throw new Error('server error');
    })).rejects.toThrow('server error');
    expectPutBack(at);
  });
});
