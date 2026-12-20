import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAllSaveRecords, deleteSaveRecord, putSaveRecord } from '@/components/modals/dbUtils';
import { createGameViewStore } from '@/lib/gameViewState';
import { createPlaythroughStore, emptyPlaythrough, type PlaythroughState } from '@/lib/playthroughState';
import type { PlayWorld } from '@/lib/playReads';
import { flattenNestedGameStates, type NestedState } from '@/lib/saveConversion';
import type { FlattenSave } from '@/lib/saveCodec';
import type { LoadToasts } from '@/lib/saveRead';
import type { RunningTurn } from '@/lib/turnPipeline/runningTurn';
import EntityStorageService from '@/services/EntityStorageService';
import WorldStorageService from '@/services/WorldStorageService';
import { oneRoutine } from '@/test/routines';
import type { ChatMessage, Entity, GameLocation, GameState, SaveRecord, Trait, World } from '@/types';
import { crossWorldSaveWorld, libraryPersonaIn, playWorldOfStored } from './crossWorldLoad';
import { createPlayContext, type PlayInputs } from './playContext';
import { createRunControl, newOpeningSession, type RunControl } from './runControl';
import { saveActionsOver, type SaveActionsPort } from './saveActions';

// A throw while the loaded state builds is a failed load; the flag makes the real build throw.
const build = vi.hoisted(() => ({ fails: false }));
vi.mock('@/lib/saveCodec', async (importOriginal) => {
  const codec = await importOriginal<typeof import('@/lib/saveCodec')>();
  return {
    ...codec,
    loadedStoreState: (...args: Parameters<typeof codec.loadedStoreState>) => {
      if (build.fails) throw new Error('unreadable state');
      return codec.loadedStoreState(...args);
    },
  };
});

const turns = (count: number, tag = 'm'): ChatMessage[] =>
  Array.from({ length: count * 2 }, (_, i) => ({ role: i % 2 === 0 ? 'user' : 'assistant', content: `${tag}${i}` }) as ChatMessage);

const harbor: GameLocation = { id: 'harbor', name: 'Harbor', isStarting: true };
const mira: Entity = { id: 'mira', name: 'Mira', locations: ['harbor'], persona: true };
const openWorld: PlayWorld = {
  traits: [], traitGroups: [], locations: [harbor], connections: [], playEntities: [mira], playStats: [], statGroups: [], options: [], items: [],
  worldOverview: null, stats: [], worldPlaceholders: [], placeholderGroups: [], placeholders: [], placeholderOwners: new Map(), dictionaries: [],
};

/** A Unique entity only the other world holds, behind a gate nothing in the save meets. */
const wenna: Entity = {
  id: 'wenna', name: 'Wenna', kind: 'unique', locations: ['dock'], enabledWhen: [{ all: [{ kind: 'trait', id: 'never' }] }],
  routines: oneRoutine([{ id: 's', place: 'dock', weight: 1, schedule: [] }], 'anywhere'),
};
const otherWorld = {
  id: 'world-2', worldOverview: { name: 'Far Shore' }, locations: [{ id: 'dock', name: 'Dock', isStarting: true }], connections: [], entities: [wenna],
  stats: [], statGroups: [{ id: 'far-group', name: 'Far' }], traits: [], traitGroups: [], items: [], effects: [], statUpdates: [],
} as unknown as World;

/** Stores `world` in the world library, where a cross-world load reads it. */
const storeWorld = (world: World) => WorldStorageService.storeWorld({ id: world.id, name: world.id, data: world as never });

/** An old nested record the legacy path converts. */
const legacyRecord = (id: string) => ({
  id, name: 'Old Slot', gameStates: [], gameTime: 5, fullMessageHistory: turns(1, 'old'), messageHistory: turns(1, 'old'),
} as unknown as SaveRecord);

/** A legacy record neither the flatten nor the raw load can read. */
const brokenRecord = { id: 'broken', name: 'Broken', gameStates: 5, entityStats: 'x' } as unknown as SaveRecord;

interface Setup {
  /** Runs as the load ends the running turn. */
  onEndTurn?: () => void;
  autosave?: { autosaveEnabled: boolean; autosaveSlots: number };
  flatten?: FlattenSave;
}

const setup = ({ autosave = { autosaveEnabled: true, autosaveSlots: 3 }, flatten, onEndTurn }: Setup = {}) => {
  const playStore = createPlaythroughStore({ ...emptyPlaythrough(), fullMessageHistory: turns(2), currentLocation: harbor, gameTime: 30 });
  const viewStore = createGameViewStore();
  const run = createRunControl();
  const { play, set } = createPlayContext();
  const setRolls = vi.fn();
  set({
    gameData: {
      worldOverview: { name: 'Sedge Landing' }, worldId: 'world-1', supporterCopy: null, locations: [harbor], playStats: [], playEntities: [mira],
      items: [], connections: [], effects: [], statGroups: [{ id: 'open-group', name: 'Open' }],
    },
    libraryPersona: { libraryPersona: null, personaPending: false },
    placeholderSession: { rolls: {}, setRolls },
    playWorld: openWorld, playSession: { placeholders: [], rolls: {} }, narrationVerbatimTurns: 1, characterMentions: false,
    sceneSwitches: { timeContext: false, aiClock: false, startWeatherSet: false },
  } as unknown as PlayInputs);
  const effects: string[] = [];
  let mounted = true;
  const toasts: LoadToasts = {
    processing: () => { effects.push('toast:processing'); return () => effects.push('toast:dismiss'); },
    converted: () => effects.push('toast:converted'),
    error: (_error, headline) => effects.push(`toast:error ${headline}`),
    contentUpdate: () => effects.push('toast:contentUpdate'),
  };
  const port = {
    settings: () => autosave,
    log: vi.fn(),
    saveFailed: vi.fn(),
    autosaveFailed: vi.fn(),
    toasts,
    worldReadFailed: () => effects.push('worldReadFailed'),
    mounted: () => mounted,
    swapWorld: (world: World) => effects.push(`swapWorld ${world.id}`),
    clearWeatherChange: () => effects.push('clearWeatherChange'),
    cancelSceneImage: () => effects.push('cancelSceneImage'),
    abortPasses: () => effects.push('abortPasses'),
    clearStatDeltas: () => effects.push('clearStatDeltas'),
    rebaseDots: () => effects.push('rebaseDots'),
  } satisfies SaveActionsPort;
  const endTurn = (turn: RunningTurn | null, how: string) => {
    if (!turn) return;
    onEndTurn?.();
    effects.push(`endTurn ${how}`);
    if (run.runningTurn.current === turn) run.runningTurn.current = null;
  };
  // The worker's job, in process, through the real flatten function.
  const inProcess: FlattenSave = async (record) => ({
    convertedData: record as never, flattenedStates: flattenNestedGameStates(record as NestedState) as unknown as GameState[],
  });
  const actions = saveActionsOver({ playStore, viewStore, play, run, port, flatten: flatten ?? inProcess, endTurn });
  return { playStore, viewStore, run, port, effects, actions, setRolls, unmount: () => { mounted = false; } };
};

/** Saves the store as it stands as "Slot A", then turns the open game into another one, and answers the record id. */
const savedThenMoved = async (s: ReturnType<typeof setup>): Promise<string> => {
  await s.actions.save('Slot A');
  const [record] = await getAllSaveRecords();
  s.playStore.set('fullMessageHistory', turns(3, 'later'));
  s.playStore.set('gameTime', 99);
  s.viewStore.set('lastSaveName', 'Open Slot');
  s.effects.length = 0;
  return record.id;
};

/** Every run handle a running game holds, each recording whether the load ended it. */
const busy = (run: RunControl) => {
  const ended: string[] = [];
  const controller = (name: string) => {
    const c = new AbortController();
    c.signal.addEventListener('abort', () => ended.push(name));
    return c;
  };
  run.playController.current = controller('play');
  run.abortController.current = controller('turn');
  run.landingController.current = controller('landing');
  run.reroll.current = { signal: new AbortController().signal, abandon: () => ended.push('reroll'), restore: () => {} };
  run.choicesReroll.current = { abandon: () => ended.push('choicesReroll'), restore: () => {} };
  run.runningTurn.current = { id: 'running' } as unknown as RunningTurn;
  run.unlandedList.current = { turnId: 't', list: [], sent: {}, box: null };
  run.openingSession.current = { ...newOpeningSession(), shown: ['seen'] };
  run.openingIds.current = { newId: () => 'x', replay: () => () => 'x' };
  run.tellTurn.current = 't';
  run.pendingSceneImage.current = { turnId: 't' };
  const heldAction = run.outsideActions.hold();
  return { ended, heldAction };
};

/** The run-control handles a load ends, as one comparable record. */
const handlesOf = (run: RunControl) => ({
  playController: run.playController.current, abortController: run.abortController.current, landingController: run.landingController.current,
  runningTurn: run.runningTurn.current, unlandedList: run.unlandedList.current, openingSession: run.openingSession.current,
  openingIds: run.openingIds.current, tellTurn: run.tellTurn.current, pendingSceneImage: run.pendingSceneImage.current,
});

const logOf = (state: PlaythroughState) => state.logEntries.map((entry) => entry.text);

describe('save actions', () => {
  beforeEach(async () => {
    build.fails = false;
    for (const record of await getAllSaveRecords()) await deleteSaveRecord(record.id);
  });

  it('waits for outside actions to go idle, then saves the world as it stands', async () => {
    const { actions, run, viewStore, port } = setup();
    const release = run.outsideActions.hold();
    const saved = actions.save('Slot A');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(await getAllSaveRecords()).toEqual([]);
    release();
    expect(await saved).toBe(true);
    const [record] = await getAllSaveRecords();
    expect(record).toMatchObject({ name: 'Slot A', worldId: 'world-1', currentState: { worldName: 'Sedge Landing' } });
    expect(record.isAutosave).toBeFalsy();
    expect(viewStore.get('lastSaveName')).toBe('Slot A');
    expect(port.log).toHaveBeenCalledTimes(1);
  });

  it('writes nothing when a loaded save clears the waiting actions', async () => {
    const { actions, run } = setup();
    run.outsideActions.hold();
    const saved = actions.save('Slot A');
    run.outsideActions.clear();
    expect(await saved).toBe(false);
    expect(await getAllSaveRecords()).toEqual([]);
  });

  it('overwrites the record the menu names', async () => {
    const { actions } = setup();
    await actions.save('Slot A');
    const [first] = await getAllSaveRecords();
    await actions.save('Slot A again', { overwriteId: first.id });
    const records = await getAllSaveRecords();
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ id: first.id, name: 'Slot A again' });
  });

  it('writes the autosave slot for the turn on show, without touching the Save box', async () => {
    const { actions, viewStore, port } = setup();
    expect(await actions.autosave()).toBe(true);
    const [record] = await getAllSaveRecords();
    expect(record).toMatchObject({ isAutosave: true, worldId: 'world-1', currentState: { worldName: 'Sedge Landing' } });
    expect(viewStore.get('lastSaveName')).toBe('');
    expect(port.log).not.toHaveBeenCalled();
  });

  it('writes no autosave while autosave is off', async () => {
    const { actions } = setup({ autosave: { autosaveEnabled: false, autosaveSlots: 3 } });
    expect(await actions.autosave()).toBe(false);
    expect(await getAllSaveRecords()).toEqual([]);
  });
});

describe('the load', () => {
  beforeEach(async () => {
    build.fails = false;
    await storeWorld(otherWorld);
    for (const record of await getAllSaveRecords()) await deleteSaveRecord(record.id);
  });

  it('restores the save, ends the old play and writes the Save box, the log line and the counter', async () => {
    const s = setup();
    const id = await savedThenMoved(s);
    const { ended } = busy(s.run);
    expect(await s.actions.load(id)).toBe(true);
    const state = s.playStore.snapshot();
    expect(state.fullMessageHistory.map((m) => m.content)).toEqual(turns(2).map((m) => m.content));
    expect(logOf(state).at(-1)).toMatch(/Slot A/);
    expect(s.viewStore.get('lastSaveName')).toBe('Slot A');
    expect(s.viewStore.get('saveLoads')).toBe(1);
    expect(ended).toEqual(expect.arrayContaining(['play', 'turn', 'landing', 'reroll', 'choicesReroll']));
    expect(s.effects).toEqual([
      'clearWeatherChange', 'cancelSceneImage', 'abortPasses', 'endTurn dropped', 'clearStatDeltas', 'rebaseDots',
    ]);
    expect(s.setRolls).toHaveBeenCalledTimes(1);
  });

  // A failed load leaves the game as it was: the store, run control, the opening session, the passes, the world and the Save box.
  const failures: [string, string | undefined, (s: ReturnType<typeof setup>) => Promise<string>][] = [
    ['a missing record', undefined, async () => 'missing'],
    ['a decode failure', undefined, async () => {
      await putSaveRecord(brokenRecord);
      return brokenRecord.id;
    }],
    ['a failed cross-world world read', 'world-gone', async (s) => savedThenMoved(s)],
    ['a throw while building the loaded state', undefined, async (s) => {
      const id = await savedThenMoved(s);
      build.fails = true;
      return id;
    }],
  ];
  it.each(failures)('changes nothing on %s', async (_name, target, arrange) => {
    const s = setup();
    const id = await arrange(s);
    const { ended, heldAction } = busy(s.run);
    s.run.outsideActions.run(() => {});
    const before = { state: s.playStore.snapshot(), handles: handlesOf(s.run), saveBox: s.viewStore.get('lastSaveName') };
    expect(await s.actions.load(id, target)).toBe(false);
    const after = s.playStore.snapshot();
    expect({ ...after, logEntries: before.state.logEntries }).toEqual(before.state);
    expect(handlesOf(s.run)).toEqual(before.handles);
    expect(ended).toEqual([]);
    expect(s.viewStore.get('lastSaveName')).toBe(before.saveBox);
    expect(s.viewStore.get('saveLoads')).toBe(0);
    expect(s.effects.filter((e) => !e.startsWith('toast') && e !== 'worldReadFailed')).toEqual([]);
    // A panel action queued before the load still waits.
    expect(s.run.outsideActions.waiting()).toBe(true);
    heldAction();
  });

  it('ends the running turn in the block that applies the save, so nothing of it lands afterwards', async () => {
    const order: string[] = [];
    const s = setup({ onEndTurn: () => order.push('end') });
    const id = await savedThenMoved(s);
    busy(s.run);
    const playSignal = s.run.playController.current!.signal;
    const stop = s.playStore.subscribe(() => {
      if (order.length) return;
      order.push('replace');
      queueMicrotask(() => order.push('next task'));
    });
    s.run.runningTurn.current = { id: 'running' } as unknown as RunningTurn;
    const watched = s.run.runningTurn.current;
    expect(await s.actions.load(id)).toBe(true);
    stop();
    expect(order.slice(0, 3)).toEqual(['replace', 'end', 'next task']);
    expect(s.run.runningTurn.current).not.toBe(watched);
    // A step of the old turn checks its play signal before it writes: it is aborted.
    expect(playSignal.aborted).toBe(true);
  });

  it('leaves nothing of a stat re-roll in the loaded state: not its draft, its queued write or its land step', async () => {
    const s = setup();
    const id = await savedThenMoved(s);
    // The re-roll's draft wrote two slices a load keeps; an outside write and a land step wait behind it.
    const draft = s.playStore.draft();
    draft.set('traitCascade', { kind: 'reroll-draft' } as unknown as PlaythroughState['traitCascade']);
    draft.set('contextMemoryIds', ['draft-memory']);
    s.playStore.set('traitCascade', { kind: 'queued-write' } as unknown as PlaythroughState['traitCascade']);
    s.playStore.land((step) => { step.set('contextMemoryIds', ['queued-land']); });
    s.run.reroll.current = { signal: new AbortController().signal, abandon: () => { draft.drop(); }, restore: () => {} };
    const keptBefore = { traitCascade: s.playStore.get('traitCascade'), contextMemoryIds: s.playStore.get('contextMemoryIds') };
    expect(await s.actions.load(id)).toBe(true);
    expect(draft.isOpen()).toBe(false);
    expect(s.playStore.get('traitCascade')).toEqual(keptBefore.traitCascade);
    expect(s.playStore.get('contextMemoryIds')).toEqual(keptBefore.contextMemoryIds);
  });

  it('abandons a running choices re-roll, and nothing puts back', async () => {
    const s = setup();
    const id = await savedThenMoved(s);
    const calls: string[] = [];
    s.run.choicesReroll.current = { abandon: () => calls.push('abandon'), restore: () => calls.push('restore') };
    expect(await s.actions.load(id)).toBe(true);
    expect(calls).toEqual(['abandon']);
  });

  it('ends the same handles on all four paths', async () => {
    const paths: [string, (load: ReturnType<typeof setup>['actions']['load'], id: string) => Promise<boolean>][] = [
      ['dev fixture', (load, id) => load(id)],
      ['cold load', (load, id) => load(id)],
      ['menu load', (load, id) => load(id, 'world-1')],
      ['cross-world load', (load, id) => load(id, 'world-2')],
    ];
    const outcomes = [];
    for (const [name, load] of paths) {
      for (const record of await getAllSaveRecords()) await deleteSaveRecord(record.id);
      const s = setup();
      const id = await savedThenMoved(s);
      const { ended } = name === 'cold load' ? { ended: [] as string[] } : busy(s.run);
      expect(await load(s.actions.load, id)).toBe(true);
      outcomes.push({
        name, handles: handlesOf(s.run), ended: name === 'cold load' ? 'nothing running' : [...ended].sort(),
        effects: s.effects.filter((e) => !e.startsWith('swapWorld') && e !== 'endTurn dropped'),
      });
    }
    const [first, ...rest] = outcomes;
    expect(first.handles).toEqual({
      playController: null, abortController: null, landingController: null, runningTurn: null, unlandedList: null,
      openingSession: newOpeningSession(), openingIds: null, tellTurn: null, pendingSceneImage: null,
    });
    for (const outcome of rest) {
      expect(outcome.handles).toEqual(first.handles);
      expect(outcome.effects).toEqual(first.effects);
      if (outcome.ended !== 'nothing running') expect(outcome.ended).toEqual(first.ended);
    }
  });

  it('decodes a cross-world save against the target world, every entity placed, and swaps only after the decode', async () => {
    const s = setup();
    const id = await savedThenMoved(s);
    expect(await s.actions.load(id, 'world-2')).toBe(true);
    // Wenna is the target world's and her gate is off: the decode places her anyway.
    expect(s.playStore.get('entityPositions')).toMatchObject({ wenna: 'dock' });
    expect(s.effects).toContain('swapWorld world-2');
    expect(s.effects.indexOf('swapWorld world-2')).toBeGreaterThan(s.effects.indexOf('endTurn dropped') === -1
      ? s.effects.indexOf('abortPasses') : s.effects.indexOf('endTurn dropped'));
  });

  it('swaps no world when the cross-world decode fails', async () => {
    const s = setup();
    await putSaveRecord(brokenRecord);
    expect(await s.actions.load(brokenRecord.id, 'world-2')).toBe(false);
    expect(s.effects).toContain('toast:processing');
    expect(s.effects).not.toContain('swapWorld world-2');
  });

  it('changes nothing when the game unmounts during the read', async () => {
    const s = setup();
    const id = await savedThenMoved(s);
    const before = s.playStore.snapshot();
    const loading = s.actions.load(id, 'world-2');
    s.unmount();
    expect(await loading).toBe(false);
    expect(s.playStore.snapshot()).toEqual(before);
    expect(s.effects).toEqual([]);
  });

  it('changes nothing when the game unmounts during the cross-world world read', async () => {
    const s = setup();
    const id = await savedThenMoved(s);
    const read = WorldStorageService.getWorldData.bind(WorldStorageService);
    const spy = vi.spyOn(WorldStorageService, 'getWorldData').mockImplementation((worldId) => {
      s.unmount();
      return read(worldId);
    });
    const before = s.playStore.snapshot();
    expect(await s.actions.load(id, 'world-2')).toBe(false);
    spy.mockRestore();
    expect(s.playStore.snapshot()).toEqual(before);
    expect(s.effects).toEqual([]);
  });

  it('reads the save’s own library persona for a cross-world load, and loads without it when the library lost it', async () => {
    const s = setup();
    s.playStore.set('personaRef', { source: 'library', entityId: 'rook' });
    const id = await savedThenMoved(s);
    const spy = vi.spyOn(EntityStorageService, 'getEntityData');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await s.actions.load(id, 'world-2')).toBe(true);
    expect(spy).toHaveBeenCalledWith('rook');
    expect(warn).toHaveBeenCalledTimes(1);
    spy.mockRestore();
    warn.mockRestore();
  });

  it('reads no library entity for a save that plays as a world entity', async () => {
    const s = setup();
    s.playStore.set('personaRef', { source: 'world', entityId: 'mira' });
    const id = await savedThenMoved(s);
    const spy = vi.spyOn(EntityStorageService, 'getEntityData');
    expect(await s.actions.load(id, 'world-2')).toBe(true);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('changes nothing when the game unmounts during a legacy decode', async () => {
    let unmount = () => {};
    const s = setup({
      flatten: async (record) => {
        unmount();
        return { convertedData: record as never, flattenedStates: flattenNestedGameStates(record as NestedState) as unknown as GameState[] };
      },
    });
    unmount = s.unmount;
    await putSaveRecord(legacyRecord('old'));
    const before = s.playStore.snapshot();
    expect(await s.actions.load('old')).toBe(false);
    expect(s.playStore.snapshot()).toEqual(before);
    expect(s.effects).toEqual(['toast:processing', 'toast:dismiss']);
  });
});

describe('the cross-world codec world', () => {
  const tough: Trait = { id: 'tough', name: 'Tough', modifiers: [{ id: 'r', kind: 'stat', statId: 'health', amount: 2 }] } as unknown as Trait;
  const wolf = { id: 'wolf', name: 'Wolf', traits: [tough], traitGroups: [] } as unknown as Entity;
  const world = { ...otherWorld, entities: [wolf] } as unknown as World;

  it('takes the target world’s stat groups and places every entity', () => {
    const codec = crossWorldSaveWorld(playWorldOfStored(world), null, { timeContext: false, aiClock: false, startWeatherSet: false });
    expect(codec.statGroups.map((g) => g.id)).toEqual(['far-group']);
    expect(codec.worldEntities?.map((e) => e.id)).toEqual(['wolf']);
    expect(codec.entityOn({ id: 'anyone' })).toBe(true);
  });

  it('reads an owner’s traits in force from the target world over the saved state', () => {
    const codec = crossWorldSaveWorld(playWorldOfStored(world), null, { timeContext: false, aiClock: false, startWeatherSet: false });
    const saved = { ...emptyPlaythrough(), ownedTraits: { wolf: { chosen: ['tough'] } } } as never;
    expect(codec.ownerStatTraits?.(saved)('wolf').map((t) => t.id)).toEqual(['tough']);
  });

  const rook = { id: 'rook', name: 'Rook', persona: true, traits: [tough], traitGroups: [] } as unknown as Entity;
  const asRook = { source: 'library', entityId: 'rook' } as const;
  const savedRook = { ...emptyPlaythrough(), personaRef: asRook, ownedTraits: { rook: { chosen: ['tough'] } } } as never;

  it('reads the save’s library persona traits through the persona it binds to the target world', () => {
    const target = playWorldOfStored(world);
    const codec = crossWorldSaveWorld(target, libraryPersonaIn(rook, target), { timeContext: false, aiClock: false, startWeatherSet: false });
    expect(codec.ownerStatTraits?.(savedRook, asRook)('rook').map((t) => t.id)).toEqual(['tough']);
  });

  it('binds no library persona the save does not play as', () => {
    const target = playWorldOfStored(world);
    const crow = { ...rook, id: 'crow' } as Entity;
    const codec = crossWorldSaveWorld(target, libraryPersonaIn(crow, target), { timeContext: false, aiClock: false, startWeatherSet: false });
    // A rollback state that plays as Rook holds Crow's picks: Crow is not in that state's world.
    const saved = { ...emptyPlaythrough(), personaRef: asRook, ownedTraits: { crow: { chosen: ['tough'] } } } as never;
    expect(codec.ownerStatTraits?.(saved, asRook)('crow')).toEqual([]);
  });
});
