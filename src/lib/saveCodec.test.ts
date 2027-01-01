import { NO_STAT_DELTAS } from '@/lib/statDeltaState';
import { scoped } from '@/lib/scope';
import { serializeTurnContent, parseTurnContent } from '@/lib/turnDigest';
import type { AITurnResult } from '@/types';
import { describe, expect, it } from 'vitest';
import { mapLiveSnapshots, mapSentSnapshots, type ActionSnapshot, type ItemEditFacts } from '@/lib/actionList';
import { autosaveName } from '@/lib/autosave';
import { READABLE_FORMATS, withStoredFormat } from '@/lib/contentFormat';
import { entityStatDeltas } from '@/lib/entityStats';
import {
  buildSaveRecord, buildStateSnapshot, decodeSave, importedSaveShape, KEPT_ON_LOAD, liveValuesOf, loadedStoreState, SNAPSHOT_SLICES, stateAtSend, stateSlicesOf,
  type DecodedSave, type FlattenSave, type LiveStateValues, type PerSaveValues, type SaveWorld, type SaveWrite,
} from '@/lib/saveCodec';
import { DamagedSaveError, packSave } from '@/lib/savePack';
import { emptyPlaythrough, type PlaythroughState } from '@/lib/playthroughState';
import { flattenNestedGameStates, type NestedState } from '@/lib/saveConversion';
import { OPENING_STAND_IN } from '@/lib/turnPipeline/turnPasses';
import { APP_VERSION, migrateLegacySaveState, migrateWorld, stripSnapshotHistory } from '@/lib/version';
import type { LoadedState } from '@/test/saveFixtures/harness';
import { FULL_PLAYTHROUGH, ILLUSTRATED_PLAYTHROUGH, playedStates, type Playthrough } from '@/test/saveFixtures/playthroughs';
import { NESTED_RECORD, NUMERIC_ENVELOPE_RECORD, RAW_RECORD, SUPPORTER_COPY, WORLD_FIT_CASES, type WorldFitCase } from '@/test/saveFixtures/records';
import { decode, encode, storedText } from '@/test/saveFixtures/stored';
import { readIn, STATE_FIELDS, type ProviderValue } from '@/test/saveFixtures/valueList';
import { BASE_WORLD, loadArgsOf } from '@/test/saveFixtures/worlds';
import { traitRows } from '@/test/traitRows';
import type { GameState, LogEntry, PlayerStat, RuntimeItem, SaveRecord, World } from '@/types';
import { scriptMemoriesFrom } from '@/lib/playReads';

/** The written records' clock. */
const WRITTEN_AT = '2026-06-01T12:00:00.000Z';

/** `p`'s store state, each absent slice at a new playthrough's value. */
function liveValues(p: Playthrough): PlaythroughState {
  const given = Object.fromEntries(SNAPSHOT_SLICES.filter((slice) => p[slice as keyof Playthrough] !== undefined)
    .map((slice) => [slice, p[slice as keyof Playthrough]]));
  return {
    ...emptyPlaythrough(), ...given,
    entityStats: p.entityStats ?? p.entityStatBaseline ?? {}, entityStatBaseline: p.entityStatBaseline ?? {},
  };
}

/** `p` written as a save: its snapshot, its rollback states and its per-save values, all from plain values. */
function written(p: Playthrough, write: Omit<SaveWrite, 'worldName' | 'worldId'>): SaveRecord {
  return writtenParts(p, write).record;
}

/** `p` written as a save, with the snapshot, rollback states and per-save values the record was built from. */
function writtenParts(p: Playthrough, write: Omit<SaveWrite, 'worldName' | 'worldId'>) {
  const history = p.fullMessageHistory ?? [];
  // The latest page is on show: two messages to a page.
  const currentPage = Math.max(1, Math.ceil(history.length / 2));
  const snapshot = buildStateSnapshot(liveValues(p), { timestamp: WRITTEN_AT, gameplayText: p.gameplayText ?? '', currentPage });
  const { rollbackStates, actionList, sentActions, openingRecord } = playedStates(p, snapshot);
  const perSave: PerSaveValues = {
    runtimeDictionaries: p.runtimeDictionaries ?? [],
    placeholderRolls: p.placeholderRolls ?? {},
    memoryPins: p.memoryPins ?? {},
    entityVisualPreference: p.entityVisualPreference ?? {},
    personaRef: p.personaRef,
    turnTextEdits: p.turnTextEdits ?? {},
    memoryNotes: p.memoryNotes ?? [],
    sceneImages: p.sceneImages ?? {},
    actionAttachments: p.actionAttachments ?? {},
    scriptTells: p.scriptTells ?? {},
    mentionReadings: p.mentionReadings ?? {},
    mentionCorrections: p.mentionCorrections ?? {},
    sentActions,
    actionList,
    openingAction: p.openingAction ?? null,
    drawnOpening: p.drawnOpening ?? null,
    playthroughSeed: p.playthroughSeed ?? null,
    openingRecord,
  };
  const record = buildSaveRecord(snapshot, rollbackStates, perSave, { ...write, worldName: 'Sedge Landing', worldId: 'fixture-world' });
  return { record, snapshot, rollbackStates, perSave };
}

/** Matches `record` against the stored written record `name` as text, so key order counts. */
function expectStored(name: string, record: SaveRecord) {
  expect(record.version).toBe(APP_VERSION);
  expect(encode({ ...record, version: '<APP_VERSION>' })).toBe(storedText(`written/${name}.json`));
}

const manual = { isAutosave: false, includeSceneImages: false };

describe('the Save Codec writes the records the provider wrote', () => {
  it('a playthrough with every field set, saved with its scene images', () => {
    expectStored('full', written(FULL_PLAYTHROUGH, { ...manual, id: 'full', name: 'Full', includeSceneImages: true }));
  });

  it('a playthrough with every field empty', () => {
    expectStored('empty', written({}, { ...manual, id: 'empty', name: 'Empty' }));
  });

  it('an autosave, which drops the scene images even when they are asked for', () => {
    // The stored autosave took the provider's second counted id.
    const write = { id: 'id-2', name: autosaveName(2), isAutosave: true };
    expectStored('autosave', written(FULL_PLAYTHROUGH, { ...write, includeSceneImages: false }));
    expectStored('autosave', written(FULL_PLAYTHROUGH, { ...write, includeSceneImages: true }));
  });

  it('a manual save with its scene images', () => {
    expectStored('with-images', written(ILLUSTRATED_PLAYTHROUGH, { ...manual, id: 'with-images', name: 'Illustrated', includeSceneImages: true }));
  });

  it('a manual save without its scene images', () => {
    expectStored('without-images', written(ILLUSTRATED_PLAYTHROUGH, { ...manual, id: 'without-images', name: 'Illustrated' }));
  });
});

/** The live values `liveValuesOf` returns, as `p` holds them. */
function expectedLiveValues(p: Playthrough): LiveStateValues {
  const v = liveValues(p);
  return {
    globalStats: v.globalStats, appliedTraitValues: v.appliedTraitValues, modifiers: v.modifiers,
    visibleEntities: v.visibleEntities, weather: v.weather, playerNotes: v.playerNotes,
  };
}

const snapshotOf = (p: Playthrough): GameState =>
  buildStateSnapshot(liveValues(p), { timestamp: WRITTEN_AT, gameplayText: p.gameplayText ?? '', currentPage: 1 });

describe('the Save Codec turns a saved state back into live values', () => {
  it('a playthrough with every field set', () => {
    expect(liveValuesOf(snapshotOf(FULL_PLAYTHROUGH))).toEqual(expectedLiveValues(FULL_PLAYTHROUGH));
  });

  it('a playthrough with every field empty', () => {
    expect(liveValuesOf(snapshotOf({}))).toEqual(expectedLiveValues({}));
  });

  // The old-save cases cast: their shapes predate `GameState`.
  const saved = snapshotOf({});

  it('recovers the stat bases of a save written before them, from the traits in force', () => {
    const held = { id: 'held', name: 'Held', modifiers: traitRows([{ statId: 'grit', value: 25, type: 'max' }, { statId: 'grit', value: 3, type: 'regen' }]) };
    const off = { id: 'off', name: 'Off', modifiers: traitRows([{ statId: 'grit', value: 40, type: 'max' }]) };
    const legacy: PlayerStat = {
      id: 'grit', name: 'Grit', type: 'number', description: '', min: 0, max: 125, regen: 3, descriptors: [], value: 60,
    };
    const live = liveValuesOf({ ...saved, globalStats: [legacy], globalTraits: [held, off], disabledTraitIds: ['off'] });
    expect(live.globalStats).toEqual([{ ...legacy, baseMin: 0, baseMax: 100, baseRegen: 0 }]);
  });

  it('reads a save with no weather as clear', () => {
    expect(liveValuesOf({ ...saved, weather: undefined }).weather).toBe('clear');
  });

  it('recovers the notes of a save that keeps them only in its nested states', () => {
    const nested = (playerNotes?: string) => ({ ...saved, playerNotes }) as GameState;
    const legacy = { ...saved, playerNotes: undefined, gameStates: [nested('Older.'), nested('Newest.'), nested(undefined)] } as unknown as GameState;
    expect(liveValuesOf(legacy).playerNotes).toBe('Newest.');
    const noNotes = { ...saved, playerNotes: undefined, gameStates: [nested(undefined)] } as unknown as GameState;
    expect(liveValuesOf(noNotes).playerNotes).toBe('');
    expect(liveValuesOf({ ...saved, playerNotes: undefined } as unknown as GameState).playerNotes).toBe('');
  });

  it('reads a save whose visible entities are bare names as shown entities', () => {
    const legacy = { ...saved, visibleEntities: ['Wren'] } as unknown as GameState;
    expect(liveValuesOf(legacy).visibleEntities).toEqual([{ name: 'Wren', revealed: true }]);
  });
});

/** The decode input for `world` as the world store hands it over. With `locationsOnly`, the provider's load
 *  defaults for every value the caller left out. */
function saveWorldOf(world: World, locationsOnly = false): SaveWorld {
  const loaded = migrateWorld(world);
  const args = loadArgsOf(loaded);
  const statGroups = loaded.statGroups ?? [];
  const entityOn = () => true;
  if (locationsOnly) return { locations: args.locations, worldStats: [], connections: [], entityOn, effects: [], statGroups };
  return { ...args, connections: args.connections ?? [], entityOn, statGroups };
}

const noFlatten: FlattenSave = () => Promise.reject(new Error('an envelope never flattens'));

/** The stored record and the world of each envelope fixture, by its expected-state name. */
const ENVELOPE_FIXTURES: Record<string, WorldFitCase> = {
  envelope: {
    world: BASE_WORLD,
    record: (() => {
      const stored = decode<SaveRecord>(storedText('written/full.json'));
      return withStoredFormat('save', { ...stored, version: APP_VERSION, supporterCopy: SUPPORTER_COPY });
    })(),
  },
  numericEnvelope: { world: BASE_WORLD, record: NUMERIC_ENVELOPE_RECORD },
  ...WORLD_FIT_CASES,
};

/** `value` as a stored fixture reads it back: `undefined` properties absent. */
const asStored = <T,>(value: T): T => decode<T>(encode(value));

const isEmpty = (value: unknown) => value === undefined || value === null
  || (Array.isArray(value) && value.length === 0)
  || (typeof value === 'object' && Object.keys(value).length === 0);

/** The saved state field each provider value restores from. */
const SAVED_FIELD_OF = new Map(
  Object.entries(STATE_FIELDS).flatMap(([field, value]) => (typeof value === 'string' ? [[value, field as keyof GameState]] : [])),
);

const savedFieldOf = (value: ProviderValue): keyof GameState => {
  const field = SAVED_FIELD_OF.get(value);
  if (!field) throw new Error(`No saved field restores ${value}`);
  return field;
};

/** The provider values the state restore and the load write beside the decoded state, checked elsewhere or not decode's. */
const PROVIDER_WRITTEN = new Set<string>(['logEntries', 'statDeltas', 'selectedEntityId']);

/** Matches a decoded save against the state the provider loaded for the fixture `name`; returns that state. */
function expectDecodedAs(name: string, { playthrough, notices }: DecodedSave, saveWorld: SaveWorld): LoadedState {
  const expected = decode<LoadedState>(storedText(`expected/${name}.json`));
  if (!playthrough) throw new Error(`${name} did not decode`);
  const { state, rollbackStates, perSave } = asStored(playthrough);
  const live = asStored(liveValuesOf(playthrough.state));

  for (const value of readIn('state')) {
    if (PROVIDER_WRITTEN.has(value)) continue;
    const decoded = value in live ? live[value as keyof LiveStateValues]
      // A location the world lacks leaves the one before the load.
      : value === 'currentLocation' ? saveWorld.locations.find((l) => l.id === state.locationId) ?? FULL_PLAYTHROUGH.currentLocation
        : value === 'entityStatBaseline' ? state.entityStats
          : value === 'gameStates' ? rollbackStates
            : state[savedFieldOf(value)];
    if (decoded === undefined) expect(isEmpty(expected.state[value]), value).toBe(true);
    else expect(expected.state[value], value).toEqual(decoded);
  }
  expect(expected.gameplayText).toBe(state.gameplayText);

  // The provider writes the loaded line after the save's log, then one line per log notice.
  const savedLog = state.logEntries;
  expect((expected.state.logEntries as LogEntry[]).slice(0, savedLog.length)).toEqual(savedLog);
  const orphans = notices.find((n) => n.kind === 'orphansRemoved');
  const addedLines = (expected.state.logEntries as LogEntry[]).slice(savedLog.length);
  expect(addedLines).toHaveLength(orphans ? 2 : 1);
  if (orphans) expect(addedLines[1].text).toContain(String(orphans.count));

  expect(Object.keys(playthrough.perSave).sort()).toEqual(readIn('perSave').sort());
  for (const [value, decoded] of Object.entries(perSave)) {
    // A save with no dictionaries leaves the playthrough before it its own.
    const want = value === 'runtimeDictionaries' && decoded === null ? FULL_PLAYTHROUGH.runtimeDictionaries : decoded;
    expect(expected.perSave[value as ProviderValue], value).toEqual(asStored(want));
  }
  return expected;
}

describe('the Save Codec decodes each envelope fixture to the state the provider loaded', () => {
  it.each(Object.entries(ENVELOPE_FIXTURES))('%s', async (name, { record, world, locationsOnly }) => {
    const saveWorld = saveWorldOf(world, locationsOnly);
    const expected = expectDecodedAs(name, await decodeSave(record, saveWorld, noFlatten), saveWorld);
    expect(expected.toasts).toEqual([]);
  });
});

/** The worker's flatten function, called directly. Every record it reads here holds nested states. */
const directFlatten: FlattenSave = (record) => Promise.resolve({
  convertedData: record as GameState,
  // The flattened states keep the pre-flat shape, which GameState does not type.
  flattenedStates: flattenNestedGameStates(record as NestedState) as unknown as GameState[],
});

const failedFlatten = new Error('conversion failed');
const throwingFlatten: FlattenSave = () => Promise.reject(failedFlatten);

describe('the Save Codec decodes each legacy fixture to the state the provider loaded', () => {
  it('a nested record, through the direct flatten function', async () => {
    const saveWorld = saveWorldOf(BASE_WORLD);
    const decoded = await decodeSave(NESTED_RECORD, saveWorld, directFlatten);
    expectDecodedAs('nested', decoded, saveWorld);
    expect(decoded.notices).toEqual([{ kind: 'legacyConverted' }]);
    expect(decoded.playthrough?.rollbackStates).toHaveLength(3);
  });

  it('a record whose flatten throws, through the raw best-effort load', async () => {
    const saveWorld = saveWorldOf(BASE_WORLD);
    const decoded = await decodeSave(RAW_RECORD, saveWorld, throwingFlatten);
    expectDecodedAs('raw', decoded, saveWorld);
    expect(decoded.notices).toEqual([{ kind: 'conversionFailed', error: failedFlatten }]);
  });

  it('takes the raw load when the migration throws after a good flatten', async () => {
    const saveWorld = saveWorldOf(BASE_WORLD);
    // A rollback state whose stat list holds a hole fails the legacy migration; the raw chain never reads it.
    const broken = { ...(RAW_RECORD as unknown as GameState), gameStates: undefined, playerStats: [null] } as unknown as GameState;
    expect(() => migrateLegacySaveState(broken)).toThrow();
    const unmigratable: FlattenSave = async (record) => ({ ...(await directFlatten(record)), flattenedStates: [broken] });
    const decoded = await decodeSave(RAW_RECORD, saveWorld, unmigratable);
    expectDecodedAs('raw', decoded, saveWorld);
    expect(decoded.notices.map((n) => n.kind)).toEqual(['conversionFailed']);
  });

  it('loads nothing when the raw load throws too, and reports both failures', async () => {
    // A flat legacy record whose stat list holds a hole fails the raw chain's migration too.
    const unloadable = { ...(RAW_RECORD as unknown as GameState), gameStates: undefined, playerStats: [null] };
    const decoded = await decodeSave(unloadable, saveWorldOf(BASE_WORLD), throwingFlatten);
    expect(decoded.playthrough).toBeNull();
    expect(decoded.notices.map((n) => n.kind)).toEqual(['conversionFailed', 'rawLoadFailed']);
  });
});

describe('the Save Codec fits each Action List snapshot under its persona', () => {
  it('holds the owners of a snapshot with no persona of its own under the save\'s persona', async () => {
    const { record } = WORLD_FIT_CASES.deletedEntity;
    const [listed] = record.actionList!;
    const snapshotState = listed.snapshots[0].state;
    const stored: SaveRecord = {
      ...record,
      persona: { source: 'library', entityId: 'heron' },
      actionList: [{ ...listed, snapshots: [{ persona: null, state: snapshotState }] }],
    };
    const { playthrough } = await decodeSave(stored, saveWorldOf(BASE_WORLD), noFlatten);
    expect(Object.keys(playthrough?.perSave.actionList[0].snapshots[0].state.ownedTraits ?? {})).toEqual(['heron']);
  });
});

describe('the Save Codec reports what a load did as notices', () => {
  it('counts the orphan items it removed across the state and its history', async () => {
    const { record, world } = WORLD_FIT_CASES.orphanItem;
    const { notices } = await decodeSave(record, saveWorldOf(world), noFlatten);
    expect(notices).toEqual([{ kind: 'orphansRemoved', count: 3 }]);
  });

  it('removes nothing and reports nothing when the world values are absent', async () => {
    const { record, world } = WORLD_FIT_CASES.orphanItem;
    const { playthrough, notices } = await decodeSave(record, saveWorldOf(world, true), noFlatten);
    expect(notices).toEqual([]);
    expect(playthrough?.state.itemInstances).toHaveLength(3);
  });

  it('loads nothing from a format this app cannot read, and names the format', async () => {
    const format = READABLE_FORMATS.save + 1;
    for (const record of [{ ...WORLD_FIT_CASES.orphanItem.record, format }, { ...NESTED_RECORD, format }]) {
      expect(await decodeSave(record, saveWorldOf(BASE_WORLD), noFlatten)).toEqual({ playthrough: null, notices: [{ kind: 'lockedFormat', format }] });
    }
  });
});

describe('the Save Codec loads a packed record', () => {
  const { record, world } = ENVELOPE_FIXTURES.envelope;

  it('as the save it was packed from', async () => {
    const saveWorld = saveWorldOf(world);
    expectDecodedAs('envelope', await decodeSave(packSave(record), saveWorld, noFlatten), saveWorld);
  });

  it('only when its history is whole', async () => {
    const damaged = { ...packSave(record), packedHistory: [{ n: 3 }] };
    await expect(decodeSave(damaged, saveWorldOf(world), noFlatten)).rejects.toThrow(DamagedSaveError);
  });
});

describe('the Save Codec round-trips a playthrough', () => {
  it('keeps the hidden ids of a stored turn, and reads a turn without them as nobody hidden', async () => {
    const turn = (turnId: string, extra: Partial<AITurnResult>) =>
      ({ role: 'assistant' as const, content: serializeTurnContent({ narration: 'Tide.', choices: [], stat_changes: [], turnId, ...extra }) });
    const fullMessageHistory = [turn('t-old', {}), turn('t-new', { hiddenEntityIds: ['keeper'] })];
    const { record } = writtenParts({ ...FULL_PLAYTHROUGH, fullMessageHistory }, { ...manual, id: 'full', name: 'Full' });
    const { playthrough } = await decodeSave(record, saveWorldOf(BASE_WORLD, true), noFlatten);
    const read = playthrough?.state.fullMessageHistory?.map((message) => parseTurnContent(message.content)?.hiddenEntityIds);
    expect(read).toEqual([undefined, ['keeper']]);
  });

  it("drops a save's stored selection: its let-go memories return, and its pins, notes and edits survive", async () => {
    const turn = (turnId: string) => [
      { role: 'user' as const, content: 'I wait.' },
      { role: 'assistant' as const, content: serializeTurnContent({ narration: 'Tide.', choices: [], stat_changes: [], turnId, summary: `Digest ${turnId}.` }) },
    ];
    const fullMessageHistory = ['t1', 't2', 't3', 't4'].flatMap(turn);
    const { record } = writtenParts({ ...FULL_PLAYTHROUGH, fullMessageHistory }, { ...manual, id: 'old', name: 'Old' });
    const pins = { t1: 'keep', t3: 'drop' } as const;
    const textEdits = { t2: { memory: { text: 'The tide turned.', source: 'player' as const } } };
    const notes = [{ id: 'note-1', text: 'Wren owes a favor.', anchorTurn: 2 }];
    const old = {
      ...record, memoryPins: pins, turnTextEdits: textEdits, memoryNotes: notes,
      milestoneSelection: { seen: ['t1', 't2', 't3', 't4'], selected: ['t1'] },
    } as SaveRecord;

    const { playthrough } = await decodeSave(old, saveWorldOf(BASE_WORLD, true), noFlatten);
    if (!playthrough) throw new Error('the record did not decode');
    expect(playthrough.perSave).not.toHaveProperty('milestoneSelection');
    expect(playthrough.perSave).toMatchObject({ memoryPins: pins, turnTextEdits: textEdits, memoryNotes: notes });

    const memories = scriptMemoriesFrom(
      playthrough.state.fullMessageHistory ?? [],
      { pins: playthrough.perSave.memoryPins, textEdits: playthrough.perSave.turnTextEdits, notes: playthrough.perSave.memoryNotes },
      { contextMemoryIds: [], rehydratedMemoryIds: [] }, 0, undefined,
    );
    const kept = Object.fromEntries(memories.filter((m) => !m.custom).map((m) => [m.id, m.kept]));
    expect(kept).toEqual({ t1: true, t2: true, t3: false, t4: true });
    expect(memories.find((m) => m.id === 't2')?.text).toBe('The tide turned.');
  });

  it('writes a playthrough that sets every field, decodes it, and reads back what it wrote', async () => {
    const { record, snapshot, rollbackStates, perSave } = writtenParts(FULL_PLAYTHROUGH, { ...manual, id: 'full', name: 'Full', includeSceneImages: true });
    const saveWorld = saveWorldOf(BASE_WORLD, true);
    const { playthrough, notices } = await decodeSave(record, saveWorld, noFlatten);
    if (!playthrough) throw new Error('the record did not decode');
    expect(notices).toEqual([]);

    const { state } = playthrough;
    const readBack = { ...emptyPlaythrough(), ...stateSlicesOf(state, saveWorld.locations) };
    const expected = liveValues(FULL_PLAYTHROUGH);
    // A load starts the turn's entity deltas over; the snapshot keeps the deltas it was saved with.
    expect(readBack).toEqual({ ...expected, entityStatBaseline: expected.entityStats });
    expect(state.entityStatChanges).toEqual(entityStatDeltas(expected.entityStats, expected.entityStatBaseline));
    expect(state.gameplayText).toBe(snapshot.gameplayText);
    expect(playthrough.rollbackStates).toEqual(rollbackStates.map(stripSnapshotHistory));

    const historyFree = (s: ActionSnapshot) => ({ ...s, state: stripSnapshotHistory(s.state) });
    const { runtimeDictionaries, carriedSupporterCopy, entityImageIndex, locationImageIndex, pendingAttachments, ...rest } = playthrough.perSave;
    expect(rest).toEqual({
      ...perSave, runtimeDictionaries: undefined,
      sentActions: mapSentSnapshots(perSave.sentActions, historyFree), actionList: mapLiveSnapshots(perSave.actionList, historyFree),
    });
    expect(runtimeDictionaries).toEqual(FULL_PLAYTHROUGH.runtimeDictionaries);
    expect({ carriedSupporterCopy, entityImageIndex, locationImageIndex, pendingAttachments }).toEqual({ carriedSupporterCopy: null, entityImageIndex: {}, locationImageIndex: {}, pendingAttachments: [] });
  });

  it('loads each whole part of the opening record, and none that lost its shape', async () => {
    const { record } = writtenParts(FULL_PLAYTHROUGH, { ...manual, id: 'full', name: 'Full' });
    const { setup, before } = record.openingRecord!;
    const partsFrom = async (openingRecord: unknown) => {
      const { playthrough } = await decodeSave({ ...record, openingRecord } as SaveRecord, saveWorldOf(BASE_WORLD, true), noFlatten);
      return Object.keys(playthrough!.perSave.openingRecord).sort();
    };
    expect(await partsFrom({ setup, before })).toEqual(['before', 'setup']);
    expect(await partsFrom({ setup })).toEqual(['setup']);
    expect(await partsFrom({ before })).toEqual(['before']);
    expect(await partsFrom({ setup: { ...setup, traits: 'steady' }, before })).toEqual(['before']);
    expect(await partsFrom({ setup: { ...setup, mintedIds: undefined }, before: { ...before, state: { globalStats: 4 } } })).toEqual([]);
    expect(await partsFrom('setup')).toEqual([]);
    expect(await partsFrom(undefined)).toEqual([]);
  });

  it('loads a save without its opening action as the stand-in once the game has started, and as none before', async () => {
    const decodedOpening = async (p: Playthrough) => {
      const { record } = writtenParts({ ...p, openingAction: undefined }, { ...manual, id: 'old', name: 'Old' });
      expect(record).not.toHaveProperty('openingAction');
      const { playthrough } = await decodeSave(decode<SaveRecord>(encode(record)), saveWorldOf(BASE_WORLD, true), noFlatten);
      return playthrough?.perSave.openingAction;
    };
    expect(await decodedOpening(FULL_PLAYTHROUGH)).toBe(OPENING_STAND_IN);
    expect(await decodedOpening({ ...FULL_PLAYTHROUGH, fullMessageHistory: [] })).toBeNull();

    // A legacy record never kept it.
    const started = { ...NESTED_RECORD, fullMessageHistory: FULL_PLAYTHROUGH.fullMessageHistory } as unknown as SaveRecord;
    expect((await decodeSave(started, saveWorldOf(BASE_WORLD), directFlatten)).playthrough?.perSave.openingAction).toBe(OPENING_STAND_IN);
    expect((await decodeSave(NESTED_RECORD, saveWorldOf(BASE_WORLD), directFlatten)).playthrough?.perSave.openingAction).toBeNull();
  });

  it("keeps a runtime item's Either of Slot Rule, and loads one with a malformed rule as slot-less", async () => {
    const buckler: RuntimeItem = { id: 'buckler', name: 'Buckler', slotRule: { mode: 'either', slotIds: ['off', 'lost-slot'] } };
    // Hand-edited saves: rules play never writes.
    const malformed = [
      { id: 'tusk', name: 'Tusk', slotRule: { mode: 'all', slotIds: ['main', 'off'] } },
      { id: 'reed', name: 'Reed', slotRule: { mode: 'either', slotIds: 'main' } },
      { id: 'shell', name: 'Shell', slotRule: { mode: 'either', slotIds: [] } },
      { id: 'bead', name: 'Bead', slotRule: 'main' },
    ] as unknown as RuntimeItem[];
    const played = { ...FULL_PLAYTHROUGH, runtimeItems: [buckler, ...malformed] };
    const { record } = writtenParts(played, { ...manual, id: 'slots', name: 'Slots' });
    const { playthrough } = await decodeSave(decode<SaveRecord>(encode(record)), saveWorldOf(BASE_WORLD, true), noFlatten);
    const loaded = [buckler, ...malformed.map(({ id, name }) => ({ id, name }))];
    expect(playthrough?.state.runtimeItems).toEqual(loaded);
    expect(playthrough?.rollbackStates.map((s) => s.runtimeItems)).toEqual([loaded, loaded]);
  });
});

describe('a load sets the store whole', () => {
  const storeSlices = Object.keys(emptyPlaythrough()).sort();
  /** A live state whose every slice is a value no load writes. */
  const live = Object.fromEntries(storeSlices.map((slice) => [slice, { live: slice }])) as unknown as PlaythroughState;
  const loadedFull = async () => {
    const saveWorld = saveWorldOf(BASE_WORLD, true);
    const { playthrough } = await decodeSave(written(FULL_PLAYTHROUGH, { ...manual, id: 'full', name: 'Full' }), saveWorld, noFlatten);
    if (!playthrough) throw new Error('the record did not decode');
    return { playthrough, locations: saveWorld.locations };
  };
  /** The slices `next` left at the live state's values. */
  const keptLive = (next: PlaythroughState) => storeSlices.filter((slice) => next[slice as keyof PlaythroughState] === live[slice as keyof PlaythroughState]);

  it('sets every slice, and keeps live only the unsaved state a turn sets', async () => {
    const { playthrough, locations } = await loadedFull();
    const next = loadedStoreState(live, playthrough, locations);
    // A new slice fails here until a save field, a per-save value, a load reset or KEPT_ON_LOAD classes it.
    expect(Object.keys(next).sort()).toEqual(storeSlices);
    expect(keptLive(next)).toEqual(['contextMemoryIds', 'isWaitingForAI', 'rehydratedMemoryIds', 'runtimeCharacterIds', 'traitCascade']);
  });

  it('clears the bar deltas and the Effect time, and keeps the trait cascade banner showing', async () => {
    const { playthrough, locations } = await loadedFull();
    const banner = { off: ['Night Vision'], because: { kind: 'itemChange' as const } };
    const turnOf: PlaythroughState = {
      ...emptyPlaythrough(), traitCascade: banner, effectTime: 14,
      statDeltas: { ...NO_STAT_DELTAS, recent: scoped({ health: 3 }), held: scoped({ health: 3 }), chipsOpen: true },
    };
    const next = loadedStoreState(turnOf, playthrough, locations);
    expect(next.statDeltas).toEqual(NO_STAT_DELTAS);
    expect(next.effectTime).toBeNull();
    expect(next.traitCascade).toBe(banner);
  });

  it('drops the writes a run held for the running turn, so none lands on the loaded game', async () => {
    const { playthrough, locations } = await loadedFull();
    const held: PlaythroughState = {
      ...emptyPlaythrough(), heldWrites: { pins: ['a pin from the old game'] }, heldChanges: { pins: [], untouched: [], names: ['oath'], rows: [] },
    };
    const next = loadedStoreState(held, playthrough, locations);
    expect(next.heldWrites).toBeUndefined();
    expect(next.heldChanges).toBeUndefined();
  });

  it('keeps the live dictionaries and location when the save holds no dictionaries and the world lacks its location', async () => {
    const { playthrough, locations } = await loadedFull();
    const bare = { ...playthrough, state: { ...playthrough.state, locationId: 'gone' }, perSave: { ...playthrough.perSave, runtimeDictionaries: null } };
    expect(keptLive(loadedStoreState(live, bare, locations))).toEqual([...KEPT_ON_LOAD].sort());
  });

  it('loads from a saved state exactly the slices the field list names', () => {
    const nested: GameState = { ...snapshotOf(FULL_PLAYTHROUGH), gameStates: [snapshotOf({})] };
    const locations = FULL_PLAYTHROUGH.currentLocation ? [FULL_PLAYTHROUGH.currentLocation] : [];
    expect(Object.keys(stateSlicesOf(nested, locations)).sort()).toEqual([...SNAPSHOT_SLICES].sort());
  });
});

describe('the state a turn was sent from', () => {
  const at = (gameTime: number) => ({ gameTime }) as GameState;
  const turns = ['t1', 't2'].flatMap((turnId) => [
    { role: 'user' as const, content: 'I wait.' }, { role: 'assistant' as const, content: serializeTurnContent({ narration: 'Text.', turnId } as AITurnResult) },
  ]);
  const state = { ...emptyPlaythrough(), fullMessageHistory: turns, gameStates: [at(1), at(2)] };

  it('is the end of the turn before it', () => {
    expect(stateAtSend(state, 2)).toEqual(at(1));
  });

  it('holds the listed actions the player sent with it', () => {
    const sentActions = { t2: { list: [], told: true, after: { state: at(5), persona: null } } } as unknown as PlaythroughState['sentActions'];
    expect(stateAtSend({ ...state, sentActions }, 2)).toEqual(at(5));
  });
});

describe('an item edit on the Action List of a save', () => {
  it('survives a save and a load, live and sent', async () => {
    const facts: ItemEditFacts = {
      kind: 'edit', item: { key: 'runtime:buckler', name: 'Buckler' }, description: { from: '', to: 'A dented disc.' }, slotIds: { from: [], to: ['off'] },
    };
    const { record } = writtenParts(FULL_PLAYTHROUGH, { ...manual, id: 'edit', name: 'Edit' });
    const listed = record.actionList!.map((entry) => ({ ...entry, facts }));
    const sentActions = Object.fromEntries(Object.entries(record.sentActions!).map(([id, sent]) => [id, { ...sent, entries: sent.entries.map((entry) => ({ ...entry, facts })) }]));
    const { playthrough } = await decodeSave(decode<SaveRecord>(encode({ ...record, actionList: listed, sentActions })), saveWorldOf(BASE_WORLD, true), noFlatten);
    expect(playthrough?.perSave.actionList.map((e) => [e.facts, e.snapshots.length])).toEqual([[facts, 1]]);
    expect(Object.values(playthrough?.perSave.sentActions ?? {}).flatMap((sent) => sent.entries.map((e) => e.facts))).toEqual([facts]);
  });
});

describe('a clock edit on the Action List of a save', () => {
  const clock = { kind: 'clock', from: 10, to: 18 } as const;
  const load = async (live: unknown, sent: unknown) => {
    const { record } = writtenParts(FULL_PLAYTHROUGH, { ...manual, id: 'clock', name: 'Clock' });
    const actionList = record.actionList!.map((entry) => ({ ...entry, facts: live }));
    const sentActions = Object.fromEntries(Object.entries(record.sentActions!).map(([id, s]) => [id, {
      ...s, entries: [...s.entries.map((entry) => ({ ...entry, facts: clock })), ...s.entries.map((entry) => ({ ...entry, id: `${entry.id}-bad`, facts: sent }))],
    }]));
    const { playthrough } = await decodeSave(decode<SaveRecord>(encode({ ...record, actionList, sentActions } as SaveRecord)), saveWorldOf(BASE_WORLD, true), noFlatten);
    return {
      live: playthrough?.perSave.actionList.map((e) => e.facts),
      sent: Object.values(playthrough?.perSave.sentActions ?? {}).flatMap((s) => s.entries.map((e) => e.facts)),
    };
  };

  it('survives a save and a load, live and sent', async () => {
    expect(await load(clock, clock)).toEqual({ live: [clock], sent: [clock, clock] });
  });

  it('drops a malformed clock entry alone from a sent list, and the whole live list (Q49)', async () => {
    const malformed = { kind: 'clock', from: 10, to: 'later' };
    expect(await load(malformed, malformed)).toEqual({ live: [], sent: [clock] });
  });
});

describe('the Save Codec shapes an imported save file', () => {
  it('migrates a flat envelope, keeps its name and stamps the app version', () => {
    const shaped = importedSaveShape(NUMERIC_ENVELOPE_RECORD);
    expect(shaped.name).toBe(NUMERIC_ENVELOPE_RECORD.name);
    expect(shaped.version).toBe(APP_VERSION);
    expect(shaped.messageHistory).toHaveLength(6);
    expect(shaped.currentState.fullMessageHistory).toBeUndefined();
    expect(shaped.stateHistory).toHaveLength(3);
  });

  it('migrates a string-version envelope too', () => {
    const shaped = importedSaveShape({ ...NUMERIC_ENVELOPE_RECORD, version: '3.0.0' });
    expect(shaped.version).toBe(APP_VERSION);
    expect(shaped.messageHistory).toHaveLength(6);
    expect(shaped.currentState.fullMessageHistory).toBeUndefined();
  });

  it('stores a nested legacy record as it is', () => {
    expect(importedSaveShape(NESTED_RECORD)).toBe(NESTED_RECORD);
  });
});
