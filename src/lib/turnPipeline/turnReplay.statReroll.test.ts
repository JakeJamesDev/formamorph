/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { statReroll, type StatRerollHandle } from './turnReplay';
import { fakeStatRerollPort, type RerollLive } from '@/test/statRerollFakePort';
import { fakeTurnLandingPort, type FakePortOptions } from '@/test/turnLandingFakePort';
import { call, fakeReplayPort, mark, nerve, preTurnState, trace, turnWith, WORLD } from '@/test/turnReplayFixture';
import { writeMemory } from '@/lib/memoryUndo';
import { scoped } from '@/lib/scope';
import type { StatResponse } from '@/lib/statRequest';
import type { AITurnResult, ChatMessage, GameState, PlayerStat } from '@/types';

const TURN_ID = 't1';
const PIN = { id: 'pin-1', text: 'The bell rang.', anchorTurn: 1 };
const NO_ASKS: StatResponse = { requestId: 'req-1', updates: [], diagnostics: [] };

/** The stored turn's fields a re-roll writes, as the history holds them. */
const storedOf = ({ stat_changes, statAsks, choices, aiChoices, codeMemory, codeDiaries, scriptMemory, scriptBook }: AITurnResult) =>
  ({ stat_changes, statAsks, choices, aiChoices, codeMemory, codeDiaries, scriptMemory, scriptBook });

// The opaque fields stand for values the module only carries from capture to put-back.
const liveAtStart = (prev: AITurnResult): RerollLive => ({
  stats: [trace(9), nerve(9), mark(9)],
  code: {
    codePins: { place: 'dock' }, loreToggles: {}, mediaOverrides: {}, globalTraits: [], disabledTraitIds: [], appliedTraitValues: {},
    cascadeOffTraitIds: {}, ownedTraits: {},
  },
  ownerStats: { mara: [trace(2)] },
  ownerBaseline: { mara: [trace(1)] },
  optionValues: { lantern: true } as never,
  items: { at: 'start' } as never,
  runtimeItems: [],
  redos: { sword: [] },
  tells: { [TURN_ID]: [{ at: 'start' } as never] },
  bars: { at: 'start' } as never,
  boxBars: { trace: 1 },
  choices: ['Wait', 'Run'],
  cascade: null,
  heldWrites: undefined,
  heldChanges: undefined,
  met: ['mara'],
  memory: { pins: { 'row-1': 'keep' }, textEdits: {}, notes: [PIN] },
  clock: 10,
  stored: storedOf(prev),
  effectTime: null,
});

const historyOf = (turn: AITurnResult): ChatMessage[] => [
  { role: 'user', content: 'wait' }, { role: 'assistant', content: JSON.stringify(turn) },
];

const values = (stats: readonly PlayerStat[] | undefined) => (stats ?? []).map((row) => row.value).join(' ');

interface Setup {
  page?: number;
  prev?: Partial<AITurnResult>;
  preTurn?: GameState;
  landing?: FakePortOptions;
  /** Each run's assembly, by count from 1. */
  onRead?: (count: number) => void;
  /** Each wait on the landed writes. */
  whileRunsWait?: () => void;
  statRequest?: () => Promise<StatResponse>;
}

/** A stat re-roll of the latest turn over the replay fake: its runs commit onto the held playthrough. */
function setup({ page = 1, prev: over = {}, preTurn = preTurnState, landing: landingOptions = {}, onRead, whileRunsWait, statRequest }: Setup = {}) {
  const order: string[] = [];
  const prev = turnWith({ turnId: TURN_ID, scriptMemory: { edits: [] }, ...over });
  const live = liveAtStart(prev);
  const landing = fakeTurnLandingPort({ statRun: { gateStats: scoped({}) }, ...landingOptions });
  const reroll = fakeStatRerollPort(live, { landing, order, ...(statRequest && { statRequest }) });
  const { port, landing: script } = fakeReplayPort(WORLD, {
    heldMemory: reroll.heldMemory, history: () => historyOf(prev), preTurnState: () => preTurn, reroll: reroll.port,
  });
  const read = port.read;
  let reads = 0;
  port.read = (...args) => {
    reads += 1;
    onRead?.(reads);
    return read(...args);
  };
  // The held playthrough's stats are the landing store's, so each run lands onto what the re-roll laid.
  Object.defineProperty(live, 'stats', {
    get: () => script.store.get('globalStats'), set: (value: PlayerStat[]) => script.store.set('globalStats', value), enumerable: true,
  });
  live.stats = liveAtStart(prev).stats;
  const target = script.landing.target;
  port.script = {
    ...script.landing,
    target: {
      ...target,
      // Each land that writes the stats joins the order.
      land: (fn) => {
        const written = target.land(fn);
        if (written && 'globalStats' in written) order.push(`run ${values(live.stats)}`);
        return written;
      },
    },
  };
  port.awaitLandedWrites = async () => { whileRunsWait?.(); };
  const start = () => statReroll(port, { prev, action: 'wait', page, controller: new AbortController() });
  /** The Stop button: puts back whatever re-roll runs. */
  const stop = () => reroll.port.current()?.restore();
  return { live, order, reroll, start, stop, prev };
}

/** Every put-back step ran once, and the playthrough reads as it stood at the start. */
function expectPutBack({ live, reroll, prev }: ReturnType<typeof setup>) {
  expect(live).toEqual(liveAtStart(prev));
  expect([...reroll.steps].sort()).toEqual(Object.keys(reroll.port.back).sort());
  expect(reroll.runs.discarded).toEqual(reroll.runs.started);
  expect(reroll.runs.ended.map(([, how]) => how)).toEqual(['dropped']);
  expect(reroll.port.current()).toBeNull();
  expect(reroll.relands).toEqual([]);
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('the stat re-roll land replay', () => {
  it('lands the start scripts, the before box and each On Call write, then the Turn Landing once', async () => {
    const at = setup();
    expect(await at.start()).toBe(true);
    const landingAt = at.order.findIndex((entry) => entry.startsWith('landing:'));
    expect(at.order.slice(0, landingAt)).toEqual(['run 12 7 0', 'run 123 9 3', 'run 123 1 4', 'run 123 2 5']);
    expect(at.order.slice(landingAt).filter((entry) => entry.startsWith('run'))).toEqual([]);
    expect(at.order.filter((entry) => entry === 'landing:landOutputRun')).toHaveLength(1);
    expect(at.order.filter((entry) => entry === 'landing:applyStatChanges')).toHaveLength(1);
    expect(at.reroll.relands).toHaveLength(1);
  });

  it('lands no start scripts past page one', async () => {
    const at = setup({ page: 2 });
    await at.start();
    expect(at.order.filter((entry) => entry.startsWith('run'))).toEqual(['run 13 9 3', 'run 13 1 4', 'run 13 2 5']);
  });

  it("asks for the stats over the state ahead of the output writes, under the Options the turn's runs left", async () => {
    const lit = { ...call({ nerve: 2, mark: 5 }), writes: { ...call({ nerve: 2, mark: 5 }).writes, options: [{ id: 'lit', value: true }] } };
    const at = setup({
      prev: { toolCalls: [call({ nerve: 1, mark: 4 }), lit] },
      preTurn: { ...preTurnState, worldOptionValues: { lit: false } } as GameState,
      // The output writes land Mark 6 before the request.
      landing: { output: { written: { globalStats: [trace(123), nerve(2), mark(6)] } } as never },
    });
    await at.start();
    const [request] = at.reroll.requests;
    expect(at.reroll.requests).toHaveLength(1);
    expect(values(request.asked.globalStats)).toBe('123 2 5');
    expect(request.optionValues).toEqual({ lit: true });
    expect(request.clock).toBe(0);
  });

  it('asks under the live Options for a turn saved before the script memory record', async () => {
    const at = setup({ prev: { scriptMemory: undefined } });
    await at.start();
    expect(at.reroll.requests[0]).not.toHaveProperty('optionValues');
  });

  it("joins the After the AI batch's pins and named writes to the notes the player kept", async () => {
    const at = setup({
      landing: { statRun: { gateStats: scoped({}), world: { pins: ['The tide turned.'], namedWrites: [{ name: 'Tide', text: 'Out.' }] } } as never },
    });
    expect(await at.start()).toBe(true);
    const notes = at.live.memory.notes.map(({ text, anchorTurn }) => [text, anchorTurn]);
    expect(notes).toEqual([[PIN.text, 1], ['The tide turned.', 2], ['Out.', 2]]);
    // The runs after the landing read the pin ahead of the render.
    expect(at.reroll.heldNotes.at(-1)?.map(({ text }) => text)).toEqual([PIN.text, 'The tide turned.']);
  });

  it('starts a reroll Running Turn whose reads the replay fills', async () => {
    const at = setup();
    await at.start();
    const [record] = at.reroll.runs.started;
    expect(record.kind).toBe('reroll');
    expect(record.reads.turn).toMatchObject({ action: 'wait', choices: ['Wait'] });
    expect(record.reads.options).toEqual({ over: { lantern: true }, sent: {} });
    expect(at.reroll.runs.ended.map(([, how]) => how)).toEqual(['landed']);
  });
});

describe('statReroll Stop', () => {
  it('puts every captured field back on a Stop at the first run', async () => {
    const at = setup({ onRead: (count) => { if (count === 1) at.stop(); } });
    expect(await at.start()).toBe(false);
    expectPutBack(at);
  });

  it('puts every captured field back on a Stop while the runs wait', async () => {
    const at = setup({ whileRunsWait: () => at.stop() });
    expect(await at.start()).toBe(false);
    expect(at.order).toEqual(['run 12 7 0', 'run 123 9 3']);
    expectPutBack(at);
  });

  it('puts back once when the request fails after a Stop', async () => {
    const at = setup({ statRequest: async () => { at.stop(); throw new Error('server error'); } });
    await expect(at.start()).rejects.toThrow('server error');
    expectPutBack(at);
  });

  it('leaves the landed turn on a Stop after the landing', async () => {
    const at = setup();
    expect(await at.start()).toBe(true);
    const steps = [...at.reroll.steps];
    at.stop();
    expect(at.reroll.steps).toEqual(steps);
    expect(values(at.live.stats)).toBe('123 2 5');
    expect(at.reroll.port.current()).toBeNull();
  });

  it("leaves a newer turn's state when the stopped re-roll ends after it", async () => {
    const newer = { restore: () => {} } as StatRerollHandle;
    const at = setup({
      statRequest: async () => {
        at.stop();
        at.reroll.port.hold(newer);
        at.live.clock = 30;
        return NO_ASKS;
      },
    });
    expect(await at.start()).toBe(false);
    expect(at.live.clock).toBe(30);
    expect(at.reroll.port.current()).toBe(newer);
  });
});

describe('statReroll memory rows', () => {
  it('puts a memory row a run changed during the re-roll back on Stop', async () => {
    let changed: string | undefined;
    const at = setup({
      whileRunsWait: () => {
        const { fields, changes } = writeMemory(at.live.memory, [{ id: 'row-1', kind: 'forget' }]);
        at.live.memory = fields;
        at.reroll.port.current()?.takeRows(changes);
        changed = at.live.memory.pins['row-1'];
        at.stop();
      },
    });
    await at.start();
    expect(changed).not.toBe('keep');
    expect(at.live.memory.pins['row-1']).toBe('keep');
  });
});

describe('statReroll failure', () => {
  it('puts the turn back when the player leaves during the landing', async () => {
    const at = setup({ landing: { hasLeft: () => true } });
    expect(await at.start()).toBe(false);
    expectPutBack(at);
  });

  it('puts the turn back when the request throws', async () => {
    const at = setup({ statRequest: async () => { throw new Error('server error'); } });
    await expect(at.start()).rejects.toThrow('server error');
    expectPutBack(at);
  });
});
