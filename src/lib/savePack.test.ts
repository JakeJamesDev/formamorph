import { serialize } from 'node:v8';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { withStoredFormat } from './contentFormat';
import { buildLongSave } from './devFixtures/longSave';
import whiteRoomSave from './devFixtures/whiteRoomSave.json';
import { appendLogEntry } from './playLog';
import { SAVE_FORMAT, detectSaveFormat } from './saveFormat';
import { DamagedSaveError, packSave, saveFileContent, unpackSave, unpackSaveOrKeep } from './savePack';
import { importedSaveShape } from './saveCodec';
import { withoutStamp } from './contentStamp';
import { APP_VERSION } from './version';
import { NESTED_RECORD, NUMERIC_ENVELOPE_RECORD } from '@/test/saveFixtures/records';
import { decode, storedText } from '@/test/saveFixtures/stored';
import type { GameState, LogEntry, SaveObject, SaveRecord } from '@/types';

/** The highest save format Formamorph 3.10 to 3.12 read. */
const RELEASED_FORMAT = 15;

type Packed = Record<string, unknown> & { format: number; packedHistory: unknown[] };

const text = (value: unknown): string => JSON.stringify(value);
/** `value` as a file gives it back. */
const throughFile = <T,>(value: T): T => JSON.parse(text(value)) as T;
const packed = (record: object): Packed => throughFile(packSave(record)) as Packed;
const packedSize = (record: object): number => text(packSave(record)).length;

/** A stored save whose states are `history`, oldest first, then `current`. */
const saveOf = (history: unknown[], current: unknown, extra: object = {}): object =>
  withStoredFormat('save', { id: 's1', name: 'Harbor Night', currentState: current, stateHistory: history, ...extra });

/** The save comes back the same, each key in its place, and its packed form is the marked one older apps refuse. */
const expectRoundTrip = (record: object) => {
  const file = packed(record);
  expect(file.stateHistory).toBeNull();
  expect(file.packedHistory).toHaveLength((record as SaveObject).stateHistory.length);
  expect(text(file.currentState)).toBe(text((record as SaveObject).currentState));
  expect(file.format).toBeGreaterThan(RELEASED_FORMAT);
  expect(text(unpackSave(file))).toBe(text(record));
};

const logs = (...turns: string[][]): LogEntry[][] => {
  let log: LogEntry[] = [];
  return turns.map((lines, turn) => {
    for (const line of lines) log = appendLogEntry(log, line, turn * 15, 'world');
    return log;
  });
};

/** One more turn each time, as `states`, with the last one current. */
const turns = (...states: unknown[]) => saveOf(states.slice(0, -1), states[states.length - 1]);

describe('packing a save and unpacking it', () => {
  it.each<[string, object]>([
    ['a log that grows', turns(...logs(['Rain starts.'], ['A door opens.', 'Mara waves.'], ['Night falls.']).map((logEntries) => ({ logEntries })))],
    ['a last line that repeats', turns(...logs(['Rain starts.'], ['Rain starts.'], ['Rain starts.', 'Night falls.']).map((logEntries) => ({ logEntries })))],
    ['a log that gets shorter', turns({ logEntries: ['a', 'b', 'c'] }, { logEntries: ['a'] }, { logEntries: [] }, { logEntries: ['a', 'b'] })],
    ['a list that loses an entry in the middle', turns({ items: [{ id: 1 }, { id: 2 }, { id: 3 }] }, { items: [{ id: 1 }, { id: 3 }] })],
    ['a value that goes away', turns({ gameTime: 1, mood: 'calm' }, { gameTime: 2 })],
    ['a value that appears', turns({ gameTime: 1 }, { gameTime: 2, mood: 'calm' })],
    ['a value that changes and changes back', turns({ at: 'inn' }, { at: 'dock' }, { at: 'inn' })],
    ['a value that changes its kind', turns({ v: [1] }, { v: { 0: 1 } }, { v: null }, { v: 'x' }, { v: [1] })],
    ['a value written as undefined', turns({ gameTime: 1, mood: undefined }, { gameTime: 1, mood: 'calm' }, { gameTime: 1, mood: undefined })],
    ['keys in another order', turns({ a: 1, b: 2, c: { x: 1, y: 2 } }, { b: 2, a: 1, c: { y: 2, x: 1 } })],
    ['a key that appears between two others', turns({ a: 1, b: 2, c: 3 }, { a: 1, c: 3 })],
    ['a player\'s text as a key', turns(JSON.parse('{"names":{"__proto__":{"v":1},"constructor":2}}'), JSON.parse('{"names":{"__proto__":{"v":2}}}'))],
    ['a state field this app does not know', turns({ gameTime: 1, moonPhase: { day: 3 } }, { gameTime: 2, moonPhase: { day: 4 } })],
    ['turns with no change', turns({ gameTime: 1 }, { gameTime: 1 }, { gameTime: 1 })],
    ['no history', turns({ gameTime: 1 })],
  ])('keeps %s', (_name, record) => {
    expectRoundTrip(record);
  });

  // `full` holds an Action List, a sent Action List with the state after it, and an Opening Record with the state before it.
  it.each(['full', 'autosave', 'empty', 'resaved-current'])('keeps the written save "%s"', (name) => {
    const fixture = decode<Record<string, unknown>>(storedText(`written/${name}.json`));
    expectRoundTrip(withStoredFormat('save', fixture));
  });

  it('keeps sent actions with the states before and after them', () => {
    const state = (gameTime: number) => ({ gameTime, logEntries: ['Rain starts.'] });
    const sent = { told: true, entries: [{ id: 'a', snapshots: [state(1)] }], after: state(2), before: state(1) };
    expectRoundTrip(saveOf([state(1)], state(2), { actionList: [{ id: 'b', snapshots: [state(2)] }], sentActions: { t1: sent } }));
  });

  it('packs states that share no object as small as states that do', () => {
    const shared = longSave(40);
    const apart = { ...shared, stateHistory: shared.stateHistory.map(throughFile) };
    expectRoundTrip(apart);
    expect(packedSize(apart)).toBe(packedSize(shared));
  });

  it('keeps any state JSON can hold', () => {
    const key = fc.constantFrom('a', 'b', 'c', '1', '2', '__proto__');
    const value = fc.constantFrom<unknown>(0, 1, '', 'x', null, undefined, true);
    const state = fc.object({ key, maxDepth: 3, maxKeys: 4, values: [fc.constant(0), fc.constant('x'), fc.constant(null), fc.constant(undefined), value] });
    fc.assert(fc.property(fc.array(state, { maxLength: 5 }), state, (history, current) => {
      const record = throughFile(saveOf(history, current));
      expect(text(unpackSave(packed(record)))).toBe(text(record));
    }), { numRuns: 300 });
  });
});

const longSave = (count: number, options: Partial<Parameters<typeof buildLongSave>[1]> = {}): SaveObject =>
  withStoredFormat('save', buildLongSave(whiteRoomSave as unknown as SaveObject, {
    turns: count, narrations: ['Rain taps on the tin roof.', 'A lamp burns low.'], images: ['x'], imageEvery: 1e9, logLines: 6, ...options,
  }));

const picture = `data:image/png;base64,${'A'.repeat(10_000)}`;
const withCast = (state: GameState, turn: number): GameState => ({
  ...state,
  discoveredEntities: state.discoveredEntities?.length ? state.discoveredEntities
    : ['mara', 'wren', 'sable'].map((id) => ({ entity: { id, name: id, images: [{ src: picture }] } })) as unknown as GameState['discoveredEntities'],
  entityPositions: { mara: { locationId: `room-${turn % 7}` }, wren: { locationId: `room-${turn % 3}` }, sable: { locationId: 'dock' } } as unknown as GameState['entityPositions'],
});
const withStats = (state: GameState, turn: number): GameState => ({
  ...state,
  globalStats: (state.globalStats?.length ? state.globalStats
    : Array.from({ length: 60 }, (_, i) => ({ id: `stat-${i}`, name: `Stat ${i}`, type: 'number', description: 'How steady you are. '.repeat(10), value: 0 })) as unknown as GameState['globalStats'])
    .map((stat, i) => (i === turn % 60 ? { ...stat, value: turn + 1 } : stat)),
});

describe('a long save', () => {
  it.each([
    ['its Logs grow', undefined],
    ['its cast moves beside large pictures', withCast],
    ['one of many stats changes each turn', withStats],
  ])('packs to a size in line with its turns when %s', (_name, change) => {
    const [once, twice] = [30, 60].map((count) => longSave(count, { change }));
    // Twice the turns is at most twice the size; plain JSON of the growing log is far more.
    expect(packedSize(twice)).toBeLessThan(2.1 * packedSize(once));
    expect(packedSize(twice)).toBeLessThan(text(twice).length / 5);
    expectRoundTrip(twice);
  });

  it.each([['growing Logs', undefined], ['a moving cast', withCast], ['changing stats', withStats]])('shares equal values between its turns after unpacking, with %s', (_name, change) => {
    const save = longSave(60, { change });
    const stored = (value: unknown) => serialize(value).length;
    expect(stored(unpackSave(packed(save)))).toBeLessThan(1.1 * stored(save));
  });
});

describe('the format of a packed save', () => {
  it('goes back to the one the unpacked content needs', () => {
    const plain = saveOf([{ gameTime: 1 }], { gameTime: 2 });
    const edited = saveOf([{ gameTime: 1 }], { gameTime: 2 }, { turnTextEdits: {} });
    for (const record of [plain, edited]) {
      const back = unpackSave(packed(record)) as Record<string, unknown>;
      expect(back.format).toBe(detectSaveFormat(record));
      expect(back.format).toBeLessThan(RELEASED_FORMAT);
      expect('packedHistory' in back).toBe(false);
    }
  });

  it('is there for a record stored before saves had one', () => {
    const file = packed({ id: 's1', currentState: { gameTime: 2 }, stateHistory: [{ gameTime: 1 }] });
    expect(file.format).toBeGreaterThan(RELEASED_FORMAT);
  });
});

describe('records the pack leaves alone', () => {
  const locked = { ...saveOf([{ gameTime: 1 }], { gameTime: 2 }), format: SAVE_FORMAT + 1 };
  const lockedPacked = { ...packed(saveOf([{ gameTime: 1 }], { gameTime: 2 })), format: SAVE_FORMAT + 1 };

  it.each<[string, object]>([
    ['a locked save', locked],
    ['a packed save', packed(saveOf([{ gameTime: 1 }], { gameTime: 2 }))],
    ['a locked packed save', lockedPacked],
    ['a nested legacy save', NESTED_RECORD],
    ['a save with no history list', { id: 's1', currentState: { gameTime: 1 } }],
    ['a save with no current state', { id: 's1', currentState: null, stateHistory: [{ gameTime: 1 }] }],
    ['a save with a broken turn', { id: 's1', currentState: { gameTime: 1 }, stateHistory: [{ gameTime: 1 }, null] }],
  ])('does not pack %s', (_name, record) => {
    const before = text(record);
    expect(packSave(record)).toBe(record);
    expect(text(record)).toBe(before);
  });

  it.each<[string, object]>([
    ['a save that is not packed', saveOf([{ gameTime: 1 }], { gameTime: 2 })],
    ['a nested legacy save', NESTED_RECORD],
    ['a locked packed save', lockedPacked],
  ])('does not unpack %s', (_name, record) => {
    expect(unpackSave(record)).toBe(record);
  });
});

describe('a damaged packed save', () => {
  const current = { gameTime: 2, log: ['a', 'b'] };
  const damaged = (packedHistory: unknown, currentState: unknown = current) => ({ id: 's1', format: SAVE_FORMAT, currentState, stateHistory: null, packedHistory });

  it.each<[string, object]>([
    ['a history that is not a list', damaged({})],
    ['no current state', damaged([{}], null)],
    ['a turn that is not a difference', damaged(['x'])],
    ['a turn with two values', damaged([[{}, {}]])],
    ['a turn whose value is not a state', damaged([[7]])],
    ['changes that are not a record', damaged([{ at: [1] }])],
    ['changes that are a number', damaged([{ at: 7 }])],
    ['a field no difference has', damaged([{ changed: { gameTime: [1] } }])],
    ['a list with two entries for one place', damaged([{ at: { log: { n: 4, at: { 2: ['c'], '02': ['d'] } } } }])],
    ['a list with an entry for no place', damaged([{ at: { log: { n: 2, at: { '': ['c'] } } } }])],
    ['a removed key that is not there', damaged([{ gone: ['mood'] }])],
    ['removed keys that are not a list', damaged([{ gone: 'log' }])],
    ['a removed key that is not text', damaged([{ gone: [0] }])],
    ['a difference for a value that is not there', damaged([{ at: { mood: { at: { x: [1] } } } }])],
    ['a list difference for a record', damaged([{ n: 2 }])],
    ['a record difference for a list', damaged([{ at: { log: { at: { x: [1] } } } }])],
    ['a list with a missing entry', damaged([{ at: { log: { n: 4, at: { 2: ['c'] } } } }])],
    ['a list with an entry past its end', damaged([{ at: { log: { n: 2, at: { 2: ['c'] } } } }])],
    ['a list with a named entry', damaged([{ at: { log: { n: 2, at: { x: ['c'] } } } }])],
    ['a list with an entry before its start', damaged([{ at: { log: { n: 2, at: { '-1': ['c'] } } } }])],
    ['a list of negative length', damaged([{ at: { log: { n: -1 } } }])],
    ['a list of half an entry', damaged([{ at: { log: { n: 1.5 } } }])],
    ['a list whose length is text', damaged([{ at: { log: { n: '2' } } }])],
  ])('is refused for %s', (_name, record) => {
    expect(() => unpackSave(record)).toThrow(DamagedSaveError);
    expect(unpackSaveOrKeep(record)).toBe(record);
  });

  it('is kept by a store when it is too deep to read', () => {
    let delta: unknown = {};
    for (let i = 0; i < 100_000; i++) delta = { at: { a: delta } };
    const loop: Record<string, unknown> = {};
    loop.a = loop;
    const record = damaged([delta], loop);
    expect(() => unpackSave(record)).toThrow(RangeError);
    expect(unpackSaveOrKeep(record)).toBe(record);
  });

  it('unpacks where a store can keep it, when it is not damaged', () => {
    const record = saveOf([{ gameTime: 1 }], current);
    expect(text(unpackSaveOrKeep(packed(record)))).toBe(text(record));
  });
});

describe('the content of a save file', () => {
  it('starts with the three standard fields, holds the packed save, and has no stored version', () => {
    const file = saveFileContent({ ...saveOf([{ gameTime: 1 }], { gameTime: 2 }), version: '3.12.0' });
    expect(Object.keys(file).slice(0, 3)).toEqual(['formamorphKind', 'format', 'appVersion']);
    expect(file).toMatchObject({ formamorphKind: 'save', appVersion: APP_VERSION, name: 'Harbor Night', stateHistory: null });
    expect(file.format).toBeGreaterThan(RELEASED_FORMAT);
    expect('version' in file).toBe(false);
  });

  it('keeps the format a locked save needs, so it stays refused', () => {
    const locked = { ...saveOf([{ gameTime: 1 }], { gameTime: 2 }), format: SAVE_FORMAT + 1 };
    expect(saveFileContent(locked)).toMatchObject({ formamorphKind: 'save', format: SAVE_FORMAT + 1, stateHistory: [{ gameTime: 1 }] });
  });

  it('imports a stored v1.2 save as the file v1.2 wrote does, its newest page included', () => {
    const { id: _id, ...legacy } = NUMERIC_ENVELOPE_RECORD;
    const imported = importedSaveShape(withoutStamp(unpackSave(throughFile(saveFileContent(legacy)))) as object as SaveRecord);
    const direct = importedSaveShape(legacy as SaveRecord);
    expect(imported.stateHistory).toHaveLength(legacy.stateHistory.length + 1);
    expect(imported).toEqual(throughFile(direct));
  });

  it('gives a save that cannot be packed the format its shape needs', () => {
    expect(saveFileContent({ id: 's1', format: 9, currentState: { gameTime: 1 } })).toMatchObject({ formamorphKind: 'save', format: 1 });
  });
});
