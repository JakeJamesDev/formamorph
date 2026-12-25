/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { statReroll, type StatRerollHandle } from './turnReplay';
import { landMemoryVerbs } from './latestTurnLanding';
import { fakeStatRerollPort } from '@/test/statRerollFakePort';
import { fakeTurnLandingPort, type FakePortOptions } from '@/test/turnLandingFakePort';
import { call, fakeReplayPort, mark, nerve, preTurnState, trace, turnWith, WORLD } from '@/test/turnReplayFixture';
import { scoped } from '@/lib/scope';
import type { PlaythroughState } from '@/lib/playthroughState';
import type { StatResponse } from '@/lib/statRequest';
import type { AITurnResult, ChatMessage, GameState, PlayerStat } from '@/types';

const TURN_ID = 't1';
const PIN = { id: 'pin-1', text: 'The bell rang.', anchorTurn: 1 };
const NO_ASKS: StatResponse = { requestId: 'req-1', updates: [], diagnostics: [] };

const historyOf = (turn: AITurnResult): ChatMessage[] => [
  { role: 'user', content: 'wait' }, { role: 'assistant', content: JSON.stringify(turn) },
];

/** The playthrough as the latest turn left it, which the re-roll replaces. */
const liveAtStart = (prev: AITurnResult): Partial<PlaythroughState> => ({
  globalStats: [trace(9), nerve(9), mark(9)],
  codePins: { place: 'dock' },
  entityStats: { mara: [trace(2)] },
  entityStatBaseline: { mara: [trace(1)] },
  worldOptionValues: { lantern: true },
  itemRedos: { sword: [] },
  beforeBoxShare: { trace: 1 },
  choices: ['Wait', 'Run'],
  metEntities: ['mara'],
  memoryPins: { 'row-1': 'keep' },
  memoryNotes: [PIN],
  gameTime: 10,
  fullMessageHistory: historyOf(prev),
});

const values = (stats: readonly PlayerStat[] | undefined) => (stats ?? []).map((row) => row.value).join(' ');

interface Setup {
  page?: number;
  prev?: Partial<AITurnResult>;
  preTurn?: GameState;
  landing?: FakePortOptions;
  /** Each run's assembly, by count from 1. */
  onRead?: (count: number) => void;
  statRequest?: () => Promise<StatResponse>;
  onLanding?: (name: string, state: PlaythroughState) => void;
}

/** A stat re-roll of the latest turn over the replay fake, on one real store. */
function setup({ page = 1, prev: over = {}, preTurn = preTurnState, landing: landingOptions = {}, onRead, statRequest, onLanding }: Setup = {}) {
  const order: string[] = [];
  const prev = turnWith({ turnId: TURN_ID, scriptMemory: { edits: [] }, ...over });
  const { port, landing: script } = fakeReplayPort(WORLD, { history: () => historyOf(prev), preTurnState: () => preTurn });
  const { store } = script;
  store.replace({ ...store.snapshot(), ...liveAtStart(prev) });
  const landing = fakeTurnLandingPort({ statRun: { gateStats: scoped({}) }, store, ...landingOptions });
  const reroll = fakeStatRerollPort(store, { landing, order, ...(statRequest && { statRequest }), ...(onLanding && { onLanding }) });
  port.reroll = reroll.port;
  port.heldMemory = reroll.heldMemory;
  const read = port.read;
  let reads = 0;
  port.read = (...args) => {
    reads += 1;
    onRead?.(reads);
    return read(...args);
  };
  const before = store.snapshot();
  const start = () => statReroll(port, { prev, action: 'wait', page, controller: new AbortController() });
  /** The Stop button: drops whatever re-roll runs. */
  const stop = () => reroll.port.current()?.restore();
  return { store, before, order, reroll, start, stop, prev };
}

/** The draft dropped, the Running Turn ended as dropped, and the store reads as it stood before the re-roll. */
function expectPutBack({ store, before, reroll }: ReturnType<typeof setup>) {
  expect(store.snapshot()).toEqual(before);
  expect(reroll.draftOpen()).toBe(false);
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
  it('lays the pre-turn stats, lands the start scripts, the before box and each On Call write, then the Turn Landing once', async () => {
    const at = setup();
    expect(await at.start()).toBe(true);
    const landingAt = at.order.findIndex((entry) => entry.startsWith('landing:'));
    expect(at.order.slice(0, landingAt)).toEqual(['run 1 0 0', 'run 12 7 0', 'run 123 9 3', 'run 123 1 4', 'run 123 2 5']);
    // No replay run lands once the Turn Landing starts; its own stat commit lands in the draft after the stat changes.
    const changesAt = at.order.indexOf('landing:applyStatChanges');
    expect(at.order.slice(landingAt).filter((entry) => entry.startsWith('run'))).toEqual(['run 123 2 5']);
    expect(at.order[changesAt + 1]).toBe('run 123 2 5');
    expect(at.order.filter((entry) => entry === 'landing:landOutputRun')).toHaveLength(1);
    expect(at.order.filter((entry) => entry === 'landing:applyStatChanges')).toHaveLength(1);
    expect(values(at.store.get('globalStats'))).toBe('123 2 5');
  });

  it('puts the Skill cooldowns back to those from before the turn', async () => {
    const at = setup({ preTurn: { ...preTurnState, skillCooldowns: { hero: { mend: 500 } } } });
    at.store.set('skillCooldowns', { hero: { mend: 500, strike: 900 } });
    expect(await at.start()).toBe(true);
    expect(at.store.get('skillCooldowns')).toEqual({ hero: { mend: 500 } });
  });

  it('lands no start scripts past page one', async () => {
    const at = setup({ page: 2 });
    await at.start();
    // The last is the Turn Landing's own stat commit.
    expect(at.order.filter((entry) => entry.startsWith('run'))).toEqual(['run 1 0 0', 'run 13 9 3', 'run 13 1 4', 'run 13 2 5', 'run 13 2 5']);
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

  it("joins the After the AI batch's pins and named writes to the notes the player kept, which the runs after it read at once", async () => {
    const notesAtTicks: string[][] = [];
    const at = setup({
      landing: { statRun: { gateStats: scoped({}), world: { pins: ['The tide turned.'], namedWrites: [{ name: 'Tide', text: 'Out.' }] } } as never },
      onLanding: (name, state) => { if (name === 'runEffectTicks') notesAtTicks.push(state.memoryNotes.map(({ text }) => text)); },
    });
    expect(await at.start()).toBe(true);
    const notes = at.store.get('memoryNotes').map(({ text, anchorTurn }) => [text, anchorTurn]);
    expect(notes).toEqual([[PIN.text, 1], ['The tide turned.', 2], ['Out.', 2]]);
    expect(notesAtTicks).toEqual([[PIN.text, 'The tide turned.', 'Out.']]);
  });

  it('starts a reroll Running Turn whose reads the replay fills', async () => {
    const at = setup();
    await at.start();
    const [record] = at.reroll.runs.started;
    expect(record.kind).toBe('reroll');
    expect(record.reads.turn).toMatchObject({ action: 'wait', choices: ['Wait'] });
    // `over` is the laid draft's Options, the sent ones, which the runs read while it holds them (Q44).
    expect(record.reads.options).toEqual({ over: {}, sent: {} });
    expect(at.reroll.runs.ended.map(([, how]) => how)).toEqual(['landed']);
  });

  it('leaves the store as it stood until the re-roll commits, then lands it at once', async () => {
    let during: PlaythroughState | null = null;
    const at = setup({ statRequest: async () => { during = at.store.snapshot(); return NO_ASKS; } });
    expect(await at.start()).toBe(true);
    expect(during).toEqual(at.before);
    expect(values(at.store.get('globalStats'))).toBe('123 2 5');
  });

  it('lands the live list again after the commit, outside the draft', async () => {
    const at = setup();
    expect(await at.start()).toBe(true);
    expect(at.reroll.relands).toHaveLength(1);
    const [reland] = at.reroll.relands;
    expect(reland.draftOpen).toBe(false);
    expect(values(reland.state.globalStats)).toBe('123 2 5');
  });
});

describe('statReroll Stop', () => {
  type At = ReturnType<typeof setup>;
  const stages: [string, (stopAt: () => At) => Setup][] = [
    ['the first run', (at) => ({ onRead: (count) => { if (count === 1) at().stop(); } })],
    ['a later run', (at) => ({ onRead: (count) => { if (count === 3) at().stop(); } })],
    ['the stat request', (at) => ({ statRequest: async () => { at().stop(); return NO_ASKS; } })],
    ['the output writes', (at) => ({ landing: { whileOutputLands: () => at().stop() } })],
    ['the stat code', (at) => ({ landing: { whileStatCodeRuns: () => at().stop() } })],
  ];

  it.each(stages)('leaves the store as it stood before the re-roll on a Stop during %s', async (_stage, stopDuring) => {
    const at: At = setup(stopDuring(() => at));
    expect(await at.start()).toBe(false);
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
    const landed = at.store.snapshot();
    at.stop();
    expect(at.store.snapshot()).toBe(landed);
    expect(at.reroll.port.current()).toBeNull();
  });

  it("leaves a newer turn's state when the stopped re-roll ends after it", async () => {
    const newer = { restore: () => {} } as StatRerollHandle;
    const at = setup({
      statRequest: async () => {
        at.stop();
        at.reroll.port.hold(newer);
        at.store.set('gameTime', 30);
        return NO_ASKS;
      },
    });
    expect(await at.start()).toBe(false);
    expect(at.store.get('gameTime')).toBe(30);
    expect(at.reroll.port.current()).toBe(newer);
  });

  it('puts back a memory row a run changed during the re-roll', async () => {
    let changed: string | undefined;
    const at = setup({
      statRequest: async () => {
        const [draft] = at.reroll.drafts;
        draft.target.land((step) => landMemoryVerbs(step, [{ id: 'row-1', kind: 'forget' }]));
        changed = draft.target.state().memoryPins['row-1'];
        at.stop();
        return NO_ASKS;
      },
    });
    expect(await at.start()).toBe(false);
    expect(changed).not.toBe('keep');
    expectPutBack(at);
  });
});

describe('statReroll and writes from outside it (Q31)', () => {
  const REDOS = { axe: [] };

  it('holds a write to a slice the re-roll wrote until the commit, then lands it over the re-roll', async () => {
    let queued: unknown;
    const at = setup({
      statRequest: async () => {
        at.store.set('itemRedos', REDOS);
        queued = at.store.get('itemRedos');
        return NO_ASKS;
      },
    });
    expect(await at.start()).toBe(true);
    expect(queued).toEqual({ sword: [] });
    expect(at.store.get('itemRedos')).toEqual(REDOS);
    expect(values(at.store.get('globalStats'))).toBe('123 2 5');
  });

  it('holds a write to a slice the re-roll wrote until a Stop, then lands it on the state from before', async () => {
    let atPress: unknown;
    const at = setup({
      statRequest: async () => {
        at.store.set('itemRedos', REDOS);
        at.stop();
        atPress = at.store.get('itemRedos');
        return NO_ASKS;
      },
    });
    expect(await at.start()).toBe(false);
    // The Stop drops the draft at the press, so the held write lands then.
    expect(atPress).toEqual(REDOS);
    expect(at.store.snapshot()).toEqual({ ...at.before, itemRedos: REDOS });
  });

  it('keeps every character typed into Notes during the re-roll, each one at once', async () => {
    const typed: string[] = [];
    const type = (at: ReturnType<typeof setup>, key: string) => {
      at.store.set('playerNotes', (prev) => prev + key);
      typed.push(at.store.get('playerNotes'));
    };
    const at = setup({
      onRead: () => type(at, 'a'),
      statRequest: async () => { type(at, 'b'); return NO_ASKS; },
      landing: { whileOutputLands: () => type(at, 'c') },
    });
    expect(await at.start()).toBe(true);
    const text = typed.at(-1)!;
    // Each run typed an a; the output writes land before the stat request.
    expect(text).toMatch(/^a+cb$/);
    expect(typed).toEqual([...text].map((_key, n) => text.slice(0, n + 1)));
    expect(at.store.get('playerNotes')).toBe(text);
  });

  it('leaves the replaced state when a load abandons the re-roll and replaces the store', async () => {
    let replaced: PlaythroughState | null = null;
    const at = setup({
      statRequest: async () => {
        replaced = { ...at.before, choices: [], gameTime: 99, globalStats: [trace(5)] };
        at.reroll.port.current()?.abandon();
        at.store.replace(replaced);
        return NO_ASKS;
      },
    });
    expect(await at.start()).toBe(false);
    expect(at.store.snapshot()).toEqual(replaced);
    expect(at.reroll.relands).toEqual([]);
  });

  it('lands nothing of the re-roll when a `replace` closes its draft under it', async () => {
    let replaced: PlaythroughState | null = null;
    const at = setup({
      statRequest: async () => {
        replaced = { ...at.before, gameTime: 99 };
        at.store.replace(replaced);
        return NO_ASKS;
      },
    });
    expect(await at.start()).toBe(false);
    expect(at.store.snapshot()).toEqual(replaced);
    expect(at.reroll.relands).toEqual([]);
  });
});

describe('statReroll failure', () => {
  it('drops the draft when the re-roll fails after another holder took over', async () => {
    const newer = { restore: () => {} } as StatRerollHandle;
    const at = setup({
      statRequest: async () => {
        at.reroll.port.hold(newer);
        throw new Error('server error');
      },
    });
    await expect(at.start()).rejects.toThrow('server error');
    expect(at.reroll.draftOpen()).toBe(false);
    expect(at.store.snapshot()).toEqual(at.before);
    expect(at.reroll.port.current()).toBe(newer);
  });

  it('leaves the store as it stood when the player leaves during the landing', async () => {
    const at = setup({ landing: { hasLeft: () => true } });
    expect(await at.start()).toBe(false);
    expectPutBack(at);
  });

  it('leaves the store as it stood when the request throws', async () => {
    const at = setup({ statRequest: async () => { throw new Error('server error'); } });
    await expect(at.start()).rejects.toThrow('server error');
    expectPutBack(at);
  });
});
