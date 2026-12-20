// Real in-memory storage for saves; must load before anything touches `indexedDB`.
import 'fake-indexeddb/auto';
import type { ReactNode } from 'react';
import { act, cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { copySaveRecord, deleteSaveRecord, getAllSaveRecords, getSaveRecord } from '@/components/modals/dbUtils';
import { withStoredFormat } from '@/lib/contentFormat';
import { flattenNestedGameStates, type NestedState } from '@/lib/saveConversion';
import { setGameplayText } from '@/lib/gameplayTextStore';
import { APP_VERSION } from '@/lib/version';
import { mapLiveSnapshots, mapSentSnapshots, type ActionSnapshot } from '@/lib/actionList';
import type { GameState, SaveRecord, World } from '@/types';
import {
  CAPTURING, captureLoad, decode, encode, loadStored, mountGameplay, openWorld, play, storedText, writeStored,
  type LoadedState, type ShownToast,
} from '@/test/saveFixtures/harness';
import { FULL_PLAYTHROUGH, ILLUSTRATED_PLAYTHROUGH, type Playthrough } from '@/test/saveFixtures/playthroughs';
import {
  NESTED_RECORD, NUMERIC_ENVELOPE_RECORD, RAW_RECORD, SHIPPED_RECORD, SUPPORTER_COPY, WORLD_FIT_CASES,
} from '@/test/saveFixtures/records';
import { BASE_WORLD, SHIPPED_WORLD } from '@/test/saveFixtures/worlds';

vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));
// Record ids count up from the start of each test, so a written record is the same on every run.
const ids = vi.hoisted(() => ({ next: 0 }));
vi.mock('@/lib/uuid', () => ({ randomUUID: () => `id-${++ids.next}` }));
// jsdom has no module workers. The stub does what the worker does, through the real flatten function.
const conversion = vi.hoisted(() => ({ fails: false }));
vi.mock('@/lib/saveConversionWorkerUtils', () => ({
  convertSaveFile: async (savedData: NestedState) => {
    if (conversion.fails) throw new Error('conversion failed');
    return { convertedData: savedData, flattenedStates: flattenNestedGameStates(savedData) };
  },
  terminateWorker: () => {},
}));
// The toasts a load shows, by level and text, and each dismissal.
const shown = vi.hoisted(() => ({ toasts: [] as ShownToast[] }));
vi.mock('react-toastify', async () => {
  const textOf = (node: unknown): string => {
    if (typeof node === 'string' || typeof node === 'number') return String(node);
    if (Array.isArray(node)) return node.map(textOf).filter(Boolean).join(' ');
    const children = (node as { props?: { children?: ReactNode } } | null)?.props?.children;
    return children === undefined ? '' : textOf(children);
  };
  const showAt = (level: string) => (content: unknown) => { shown.toasts.push({ level, text: textOf(content) }); return `${level}-${shown.toasts.length}`; };
  const dismiss = (id: unknown) => { shown.toasts.push({ level: 'dismiss', text: String(id) }); };
  return {
    toast: Object.assign(showAt('default'), { info: showAt('info'), success: showAt('success'), error: showAt('error'), warn: showAt('warn'), warning: showAt('warning'), dismiss, isActive: () => false }),
    ToastContainer: () => null,
  };
});
// The record the provider hands storage, before storage stamps its format.
const writes = vi.hoisted(() => ({ records: [] as SaveRecord[] }));
vi.mock('@/components/modals/dbUtils', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/components/modals/dbUtils')>();
  return { ...real, putSaveRecord: (record: SaveRecord) => { writes.records.push(record); return real.putSaveRecord(record); } };
});

/** The written records' clock. */
const WRITTEN_AT = new Date('2026-06-01T12:00:00.000Z');
/** How a written record's app version is stored, so a version bump leaves the fixtures as they are. */
const VERSION_MARK = '<APP_VERSION>';

beforeAll(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(WRITTEN_AT); });
afterAll(() => { vi.useRealTimers(); });
beforeEach(async () => {
  for (const { id } of await getAllSaveRecords()) await deleteSaveRecord(id);
  ids.next = 0;
  conversion.fails = false;
  shown.toasts = [];
  writes.records = [];
  setGameplayText('');
  localStorage.clear();
});
afterEach(() => { cleanup(); });

/** A written record as stored: its app version marked. */
const asStored = (record: SaveRecord): SaveRecord => ({ ...record, version: record.version === APP_VERSION ? VERSION_MARK : record.version });

/** The written record of `name`, ready to store: its version back to this app's. */
const writtenRecord = (name: string): SaveRecord => {
  const record = decode<SaveRecord>(storedText(`written/${name}.json`));
  return { ...record, version: record.version === VERSION_MARK ? APP_VERSION : record.version };
};

/** Plays `playthrough` and writes it with `write`; returns the one record the provider handed storage. */
async function recordWritten(playthrough: Playthrough | null, write: (gameplay: ReturnType<ReturnType<typeof mountGameplay>>['gameplay']) => Promise<unknown>) {
  const live = mountGameplay();
  await openWorld(live, BASE_WORLD);
  if (playthrough) await play(live, playthrough);
  await act(async () => { await write(live().gameplay); });
  expect(writes.records).toHaveLength(1);
  return writes.records[0];
}

/** Matches `record` against the stored written record `name`, key order included; a capture run stores it. */
async function expectWritten(name: string, record: SaveRecord) {
  const text = encode(asStored(record));
  if (CAPTURING) await writeStored(`written/${name}.json`, text);
  expect(text).toBe(storedText(`written/${name}.json`));
}

/** The goldens of a load through the save actions, which settle the world's gates; the Save Codec test reads its own. */
const goldenPath = (dir: 'expected' | 'written', name: string) => `${dir}/family/${name}.json`;

/** Matches a load's state against the stored expected state `name`; a capture run stores it. */
async function expectLoaded(name: string, state: LoadedState) {
  const text = encode(state);
  const path = goldenPath('expected', name);
  if (CAPTURING) await writeStored(path, text);
  expect(decode<LoadedState>(text)).toEqual(decode<LoadedState>(storedText(path)));
}

const toasts = (): ShownToast[] => [...shown.toasts];
/** The playthrough every load replaces, so a value a load fails to reset shows in its state. */
const BEFORE = FULL_PLAYTHROUGH;

// Written first: the flat envelope record is the full playthrough's written record.
describe('the records the provider writes', () => {
  it('a playthrough with every field set, saved with its scene images', async () => {
    const record = await recordWritten(FULL_PLAYTHROUGH, (g) => g.saveGame('Full', { overwriteId: 'full', includeSceneImages: true }));
    await expectWritten('full', record);
  });

  it('a playthrough with every field empty', async () => {
    const record = await recordWritten(null, (g) => g.saveGame('Empty', { overwriteId: 'empty' }));
    await expectWritten('empty', record);
  });

  it('an autosave, which drops the scene images', async () => {
    const record = await recordWritten(FULL_PLAYTHROUGH, (g) => g.autosaveGame());
    await expectWritten('autosave', record);
  });

  it('a manual save with its scene images', async () => {
    const record = await recordWritten(ILLUSTRATED_PLAYTHROUGH, (g) => g.saveGame('Illustrated', { overwriteId: 'with-images', includeSceneImages: true }));
    await expectWritten('with-images', record);
  });

  it('a manual save without its scene images', async () => {
    const record = await recordWritten(ILLUSTRATED_PLAYTHROUGH, (g) => g.saveGame('Illustrated', { overwriteId: 'without-images' }));
    await expectWritten('without-images', record);
  });
});

describe('each stored form, loaded through the provider', () => {
  it('a flat envelope of a Supporter Copy', async () => {
    const record = withStoredFormat('save', { ...writtenRecord('full'), supporterCopy: SUPPORTER_COPY });
    await expectLoaded('envelope', await captureLoad(record, BASE_WORLD, toasts, BEFORE));
  });

  it('a flat envelope stamped with the numeric version 2', async () => {
    await expectLoaded('numericEnvelope', await captureLoad(NUMERIC_ENVELOPE_RECORD, BASE_WORLD, toasts, BEFORE));
  });

  it('a nested legacy record, through the real flatten function', async () => {
    await expectLoaded('nested', await captureLoad(NESTED_RECORD, BASE_WORLD, toasts, BEFORE));
  });

  it('a legacy record whose conversion fails, through the raw best-effort load', async () => {
    conversion.fails = true;
    await expectLoaded('raw', await captureLoad(RAW_RECORD, BASE_WORLD, toasts, BEFORE));
  });
});

describe('each world fit, loaded through the provider', () => {
  // A load with only the locations is the Save Codec's own case (saveCodec.test.ts); the family always loads the whole world.
  it.each(Object.entries(WORLD_FIT_CASES).filter(([, fit]) => !fit.locationsOnly))('%s', async (name, { record, world }) => {
    await expectLoaded(name, await captureLoad(record, world, toasts, BEFORE));
  });
});

/** The name both generations save under, unlike either input's, so a reload's log line never merges. */
const RESAVED = 'Resaved';

/** Loads `record` into a fresh provider, saves it over itself, and returns what storage holds. */
async function loadAndSave(record: SaveRecord, world: World): Promise<SaveRecord> {
  cleanup();
  setGameplayText('');
  const live = mountGameplay();
  await openWorld(live, world);
  await copySaveRecord(record);
  expect(await loadStored(live, record.id)).toBe(true);
  let saved = false;
  await act(async () => {
    saved = await live().gameplay.saveGame(RESAVED, { overwriteId: record.id, includeSceneImages: true });
  });
  expect(saved).toBe(true);
  return (await getSaveRecord(record.id))!;
}

/** `again` without the log line its load added, which must be the one thing its log has beyond `first`'s. */
function withoutLoadLine(again: SaveRecord, first: SaveRecord): SaveRecord {
  const log = again.currentState.logEntries;
  expect(log).toHaveLength(first.currentState.logEntries.length + 1);
  expect(log.at(-1)?.text).toBe(`Game loaded from "${RESAVED}"`);
  return { ...again, currentState: { ...again.currentState, logEntries: log.slice(0, -1) } };
}

/** `record` as the text an export writes, its app version marked. An `undefined` property is not in it. */
const exportText = (record: SaveRecord): string => `${JSON.stringify(asStored(record), null, 2)}\n`;

/** Every key path `value` holds, sorted, the `undefined`-valued ones included. */
const keyPaths = (value: unknown, at = ''): string[] => (value && typeof value === 'object'
  ? Object.entries(value).flatMap(([key, child]) => [`${at}/${key}`, ...keyPaths(child, `${at}/${key}`)]).sort()
  : []);

describe('a save, loaded and saved again, keeps its bytes', () => {
  it.each([
    ['a 3.9.0 save', 'resaved-3.9.0', () => SHIPPED_RECORD, SHIPPED_WORLD],
    ['a current save with Listed Actions and sent actions', 'resaved-current', () => writtenRecord('full'), BASE_WORLD],
  ] as const)('%s', async (_case, golden, input, world) => {
    const first = await loadAndSave(input(), world);
    const path = goldenPath('written', golden);
    if (CAPTURING) await writeStored(path, exportText(first));
    expect(exportText(first)).toBe(storedText(path));
    const again = withoutLoadLine(await loadAndSave(first, world), first);
    expect(exportText(again)).toBe(exportText(first));
    expect(keyPaths(again)).toEqual(keyPaths(first));
  });
});

describe('a loaded Listed Action or sent action snapshot (Q18)', () => {
  it('is written back as loaded, not rebuilt from the store', async () => {
    const stored = writtenRecord('resaved-current');
    // No slice holds this field, so a snapshot rebuilt from the store would drop it.
    const marked = (s: ActionSnapshot): ActionSnapshot => ({ ...s, state: { ...s.state, notAStoreSlice: 'as loaded' } as GameState });
    const input = { ...stored, actionList: mapLiveSnapshots(stored.actionList!, marked), sentActions: mapSentSnapshots(stored.sentActions!, marked) };
    // The load fit orders a snapshot's keys, so the stored record is one a load and save already wrote.
    const record = await loadAndSave(input, BASE_WORLD);
    const listed = JSON.stringify(record.actionList);
    const sent = JSON.stringify(record.sentActions);
    expect(listed).toContain('notAStoreSlice');
    expect(sent).toContain('notAStoreSlice');

    const resaved = await loadAndSave(record, BASE_WORLD);
    expect(JSON.stringify(resaved.actionList)).toBe(listed);
    expect(JSON.stringify(resaved.sentActions)).toBe(sent);
  });
});

describe('the stored records', () => {
  const all = (): unknown[] => [
    ...['full', 'empty', 'autosave', 'with-images', 'without-images', 'resaved-3.9.0', 'resaved-current'].map(writtenRecord),
    SHIPPED_RECORD,
    NESTED_RECORD, RAW_RECORD, NUMERIC_ENVELOPE_RECORD, ...Object.values(WORLD_FIT_CASES).map(({ record, world }) => [record, world]),
  ];

  it('hold no image bytes: every data URL is a header with an empty payload', () => {
    const dataUrls = JSON.stringify(all()).match(/data:[^"]*/g) ?? [];
    expect(dataUrls.length).toBeGreaterThan(0);
    for (const url of dataUrls) expect(url).toMatch(/^data:[\w/+.-]+;base64,$/);
  });
});
