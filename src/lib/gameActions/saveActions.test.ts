import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi, onTestFinished } from 'vitest';
import { failWritesWith } from '@/test/quotaAbort';
import { getAllSaveRecords, deleteSaveRecord, putSaveRecord, STORE_NAME } from '@/components/modals/dbUtils';
import { createGameViewStore } from '@/lib/gameViewState';
import { getGameplayText, setGameplayText } from '@/lib/gameplayTextStore';
import { createPlaythroughStore, emptyPlaythrough, NO_EARLY_GO, type PlaythroughState } from '@/lib/playthroughState';
import type { PlayState, PlayWorld } from '@/lib/playReads';
import { flattenNestedGameStates, type NestedState } from '@/lib/saveConversion';
import { openingBeforeOf, type FlattenSave } from '@/lib/saveCodec';
import type { LoadToasts } from '@/lib/saveRead';
import { storeLandTarget } from '@/lib/turnPipeline/landTarget';
import type { RunningTurn } from '@/lib/turnPipeline/runningTurn';
import EntityStorageService from '@/services/EntityStorageService';
import WorldStorageService from '@/services/WorldStorageService';
import { oneRoutine } from '@/test/routines';
import { activeTraits } from '@/lib/traitRuntime';
import { autosaveName } from '@/lib/autosave';
import { parseTurnContent } from '@/lib/turnDigest';
import type { ChatMessage, Entity, GameLocation, GameState, PlayerStat, SaveRecord, Trait, World } from '@/types';
import { crossWorldSaveWorld, libraryPersonaIn, playWorldOfStored } from './crossWorldLoad';
import { createPlayContext, type PlayInputs } from './playContext';
import { playReadsFrom } from './playReadsFrom';
import { stopCommandPreviewOver } from './narrationToolActions';
import { createRunControl, newOpeningSession, type RunControl } from './runControl';
import { saveActionsOver, type SaveActionsPort } from './saveActions';
import { clockPanelOver } from './clockPanelActions';
import { expectEnded, fillGame } from '@/test/viewLifetimeMap';
import { NUMERIC_ENVELOPE_RECORD } from '@/test/saveFixtures/records';
import { waitSoon } from '@/test/waitSoon';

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

// The steps after a load, recorded in the order they run; each wraps the real step.
const steps = vi.hoisted(() => ({ ran: [] as string[], settledStats: [] as number[][] }));
vi.mock('@/lib/settleOnLoad', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/settleOnLoad')>();
  return {
    ...real,
    settleOnLoad: (...args: Parameters<typeof real.settleOnLoad>) => {
      steps.ran.push('settle');
      steps.settledStats.push(args[0].stats.map((stat) => stat.value as number));
      return real.settleOnLoad(...args);
    },
  };
});
vi.mock('@/lib/useLibraryAvatars', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/useLibraryAvatars')>();
  return {
    ...real,
    seedAvatarOnLoad: (...args: Parameters<typeof real.seedAvatarOnLoad>) => {
      steps.ran.push('seed');
      return real.seedAvatarOnLoad(...args);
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
  /** The port's wait for the render carrying the load; resolves at once by default. */
  rendered?: (loads: number) => Promise<boolean>;
}

const setup = ({ autosave = { autosaveEnabled: true, autosaveSlots: 3 }, flatten, onEndTurn, rendered }: Setup = {}) => {
  const playStore = createPlaythroughStore({ ...emptyPlaythrough(), fullMessageHistory: turns(2), currentLocation: harbor, gameTime: 30 });
  const viewStore = createGameViewStore();
  const run = createRunControl();
  const { play, set } = createPlayContext();
  const setRolls = vi.fn();
  set({
    gameData: {
      worldOverview: { name: 'Sedge Landing' }, worldId: 'world-1', supporterCopy: null, locations: [harbor], playStats: [], playEntities: [mira], entities: [mira],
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
    stopCommandPreview: () => effects.push('stopCommandPreview'),
    resetReveal: () => {
      effects.push('resetReveal');
      setGameplayText('');
    },
    stopReadAloud: () => effects.push('stopReadAloud'),
    clearStatDeltas: () => effects.push('clearStatDeltas'),
    rebaseDots: () => {
      effects.push('rebaseDots');
      steps.ran.push('rebaseDots');
    },
    placeCast: () => effects.push('placeCast'),
    loadRendered: rendered ?? (async () => true),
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
  const scriptLanding = {
    target: storeLandTarget(playStore), reads: (state: PlayState) => playReadsFrom(state, play, run),
    port: { log: () => {}, callouts: () => {}, startTotals: () => { throw new Error('The load settle reports no action totals'); } },
  };
  const actions = saveActionsOver({ playStore, viewStore, play, run, port, flatten: flatten ?? inProcess, endTurn, scriptLanding });
  return { playStore, viewStore, run, port, effects, actions, setRolls, play, set, unmount: () => { mounted = false; } };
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
  run.tellTurn.current = 't';
  run.pendingSceneImage.current = { turnId: 't' };
  const heldAction = run.outsideActions.hold();
  return { ended, heldAction };
};

/** The run-control handles a load ends, as one comparable record. */
const handlesOf = (run: RunControl) => ({
  playController: run.playController.current, abortController: run.abortController.current, landingController: run.landingController.current,
  runningTurn: run.runningTurn.current, unlandedList: run.unlandedList.current, openingSession: run.openingSession.current,
  tellTurn: run.tellTurn.current, pendingSceneImage: run.pendingSceneImage.current,
});

const logOf = (state: PlaythroughState) => state.logEntries.map((entry) => entry.text);

describe('save actions', () => {
  beforeEach(async () => {
    build.fails = false;
    for (const record of await getAllSaveRecords()) await deleteSaveRecord(record.id);
  });

  it('waits for outside actions to go idle, then saves the world as it stands', async () => {
    const { actions, run, viewStore, port, playStore } = setup();
    const release = run.outsideActions.hold();
    const saved = actions.save('Slot A');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(await getAllSaveRecords()).toEqual([]);
    // The script the save waits for moves the clock from 30.
    playStore.set('gameTime', 45);
    release();
    expect(await saved).toBe(true);
    const [record] = await getAllSaveRecords();
    expect(record.currentState?.gameTime).toBe(45);
    expect(record).toMatchObject({ name: 'Slot A', worldId: 'world-1', currentState: { worldName: 'Sedge Landing' } });
    expect(record.isAutosave).toBeFalsy();
    expect(viewStore.get('lastSaveName')).toBe('Slot A');
    expect(port.log).toHaveBeenCalledTimes(1);
  });

  it('records the state after the cleanup of a Stop that ends its wait', async () => {
    const { actions, run, playStore } = setup();
    const turn = new AbortController();
    run.outsideActions.hold([turn.signal]);
    const saved = actions.save('Slot A');
    // The turn's Stop aborts first and puts its half turn back in the same block.
    playStore.set('gameTime', 45);
    turn.abort();
    playStore.set('gameTime', 30);
    expect(await saved).toBe(true);
    expect((await getAllSaveRecords())[0].currentState?.gameTime).toBe(30);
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

  it('autosaves the turn that called it when another turn lands during its wait', async () => {
    const { actions, run, playStore } = setup();
    const release = run.outsideActions.hold();
    const saving = actions.autosave();
    playStore.set('fullMessageHistory', turns(3, 'next'));
    release();
    expect(await saving).toBe(true);
    const records = await getAllSaveRecords();
    expect(records.map((record) => record.name)).toEqual([autosaveName(2)]);
    expect(records[0].messageHistory?.map((m) => m.content)).toEqual(turns(2).map((m) => m.content));
  });

  it('writes no autosave while autosave is off', async () => {
    const { actions } = setup({ autosave: { autosaveEnabled: false, autosaveSlots: 3 } });
    expect(await actions.autosave()).toBe(false);
    expect(await getAllSaveRecords()).toEqual([]);
  });
});

/** A Script Landing holds the panel actions until its play ends, as the real one does. */
const holdForPlay = (run: RunControl) => {
  run.playController.current = new AbortController();
  return run.outsideActions.hold([run.playController.current.signal]);
};

describe('work that waits when a save loads', () => {
  beforeEach(async () => {
    build.fails = false;
    await storeWorld(otherWorld);
    for (const record of await getAllSaveRecords()) await deleteSaveRecord(record.id);
  });

  const contentsOf = async (id: string) => {
    const record = (await getAllSaveRecords()).find((r) => r.id === id);
    return record && { turns: record.messageHistory?.map((m) => m.content), time: record.currentState?.gameTime, world: record.worldId };
  };
  const later = { turns: turns(3, 'later').map((m) => m.content), time: 99, world: 'world-1' };

  it.each([['the open world', undefined], ['another world', 'world-2']])('writes a waiting save with the story of its press when a save of %s loads', async (_name, target) => {
    const s = setup();
    // The play context follows the swap, as the game's next render makes it.
    s.port.swapWorld = (world) => {
      const inputs = s.play.read();
      s.set({ ...inputs, gameData: { ...inputs.gameData, worldId: world.id, worldOverview: world.worldOverview } } as unknown as PlayInputs);
      return 0;
    };
    const id = await savedThenMoved(s);
    s.port.log.mockClear();
    holdForPlay(s.run);
    const saving = s.actions.save('Slot B', { overwriteId: 'slot-b' });
    expect(await s.actions.load(id, target)).toBe(true);
    expect(await saving).toBe(true);
    expect(await contentsOf('slot-b')).toEqual(later);
    // Neither the Save box nor the log of the loaded game names it.
    expect(s.viewStore.get('lastSaveName')).toBe('Slot A');
    expect(s.port.log).not.toHaveBeenCalled();
  });

  it('writes the story of its press when the load applies right as the wait ends', async () => {
    const s = setup();
    await savedThenMoved(s);
    const release = s.run.outsideActions.hold();
    const saving = s.actions.save('Slot B', { overwriteId: 'slot-b' });
    release();
    // The load's block, before the save hears that its wait ended.
    s.playStore.set('fullMessageHistory', turns(1, 'loaded'));
    s.run.outsideActions.clear();
    s.viewStore.set('lastSaveName', 'Slot A');
    expect(await saving).toBe(true);
    expect(await contentsOf('slot-b')).toEqual(later);
    expect(s.viewStore.get('lastSaveName')).toBe('Slot A');
  });

  it('shows the toast when a waiting save fails to write, and leaves the loaded log alone', async () => {
    const s = setup();
    const id = await savedThenMoved(s);
    s.port.log.mockClear();
    holdForPlay(s.run);
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    onTestFinished(failWritesWith(STORE_NAME, new Error('disk gone')));
    const saving = s.actions.save('Slot B');
    expect(await s.actions.load(id)).toBe(true);
    expect(await saving).toBe(false);
    logged.mockRestore();
    expect(s.port.saveFailed).toHaveBeenCalledOnce();
    expect(s.port.log).not.toHaveBeenCalled();
    expect(s.viewStore.get('lastSaveName')).toBe('Slot A');
  });

  it('writes the turn a waiting autosave captured', async () => {
    const s = setup();
    const id = await savedThenMoved(s);
    holdForPlay(s.run);
    const saving = s.actions.autosave();
    expect(await s.actions.load(id)).toBe(true);
    expect(await saving).toBe(true);
    const autosave = (await getAllSaveRecords()).find((r) => r.isAutosave)!;
    expect(autosave.name).toBe(autosaveName(3));
    expect(await contentsOf(autosave.id)).toEqual(later);
  });

  it('never runs a waiting panel action', async () => {
    const s = setup();
    const id = await savedThenMoved(s);
    holdForPlay(s.run);
    const ran = vi.fn();
    s.run.outsideActions.run(ran);
    expect(await s.actions.load(id)).toBe(true);
    expect(ran).not.toHaveBeenCalled();
    expect(s.run.outsideActions.waiting()).toBe(false);
  });

  it('still runs the waiting panel actions, and saves what they left, after a load that fails', async () => {
    const s = setup();
    await savedThenMoved(s);
    const release = holdForPlay(s.run);
    s.run.outsideActions.run(() => { s.playStore.set('gameTime', 120); });
    const saving = s.actions.save('Slot B', { overwriteId: 'slot-b' });
    s.effects.length = 0;
    expect(await s.actions.load('missing')).toBe(false);
    // The story, its reveal and its voice go on.
    expect(s.effects).toEqual([]);
    expect(s.run.playController.current?.signal.aborted).toBe(false);
    release();
    expect(await saving).toBe(true);
    expect(await contentsOf('slot-b')).toEqual({ ...later, time: 120 });
    expect(s.viewStore.get('lastSaveName')).toBe('Slot B');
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
    // The steps after the load follow the load's own promise.
    await waitSoon(() => expect(s.effects).toEqual([
      'clearWeatherChange', 'cancelSceneImage', 'abortPasses', 'endTurn dropped', 'stopCommandPreview', 'resetReveal', 'stopReadAloud',
      'clearStatDeltas', 'rebaseDots',
    ]));
    expect(s.setRolls).toHaveBeenCalledTimes(1);
  });

  it('clears the waiting panel actions right after the loaded state is in, before it aborts anything', async () => {
    const s = setup();
    const id = await savedThenMoved(s);
    const order: string[] = [];
    const record = (name: string) => () => { order.push(name); };
    const { outsideActions } = s.run;
    const clear = outsideActions.clear.bind(outsideActions);
    vi.spyOn(outsideActions, 'clear').mockImplementation(() => {
      order.push(`clear at ${s.playStore.get('gameTime')}`);
      clear();
    });
    for (const handle of [s.run.playController, s.run.abortController, s.run.landingController]) {
      handle.current = new AbortController();
      handle.current.signal.addEventListener('abort', record('abort'));
    }
    s.port.abortPasses = () => order.push('abort');
    s.port.cancelSceneImage = () => order.push('abort');
    expect(await s.actions.load(id)).toBe(true);
    // The save's clock; the game stood at 99.
    expect(order).toEqual(['clear at 30', 'abort', 'abort', 'abort', 'abort', 'abort']);
  });

  it("shows the save's narration after it stops the reveal, and drops the choices the old turn held", async () => {
    const s = setup();
    setGameplayText('The harbor wakes.');
    s.playStore.set('choices', ['Board the boat']);
    const id = await savedThenMoved(s);
    setGameplayText('A half-shown line');
    s.playStore.set('choices', []);
    s.run.choicesHeld.current = true;
    s.run.heldChoices.current = ['Old choice'];
    expect(await s.actions.load(id)).toBe(true);
    expect(getGameplayText()).toBe('The harbor wakes.');
    expect(s.playStore.get('choices')).toEqual(['Board the boat']);
    expect(s.run.choicesHeld.current).toBe(false);
    expect(s.run.heldChoices.current).toBeNull();
  });

  it('stops a command preview with its quotes and its timer', async () => {
    const s = setup();
    const id = await savedThenMoved(s);
    const quotes = { begin: vi.fn(), update: vi.fn(), cancel: vi.fn() };
    s.port.stopCommandPreview = () => stopCommandPreviewOver({ viewStore: s.viewStore, run: s.run, port: { quotes } as never }) as never;
    s.run.commandTimer.current = setTimeout(() => {}, 0);
    s.viewStore.set('commandPreview', true);
    s.viewStore.set('commandChoices', { list: [], settled: false });
    expect(await s.actions.load(id)).toBe(true);
    expect(s.viewStore.get('commandPreview')).toBe(false);
    expect(s.viewStore.get('commandChoices')).toBeNull();
    expect(s.run.commandTimer.current).toBeNull();
    expect(quotes.cancel).toHaveBeenCalledOnce();
  });

  it('takes the save\'s Playthrough Seed, and makes one for a save without it', async () => {
    const s = setup();
    s.playStore.set('playthroughSeed', 'seed-a');
    const id = await savedThenMoved(s);
    s.playStore.set('playthroughSeed', 'seed-b');
    expect(await s.actions.load(id)).toBe(true);
    expect(s.playStore.get('playthroughSeed')).toBe('seed-a');

    const { playthroughSeed: _seed, ...older } = (await getAllSaveRecords()).find((record) => record.id === id)!;
    await putSaveRecord({ ...older, id: 'older' });
    expect(await s.actions.load('older')).toBe(true);
    const made = s.playStore.get('playthroughSeed');
    expect(made).toMatch(/\S/);
    expect(made).not.toBe('seed-a');
  });

  // A failed load leaves the game as it was: the store, run control, the opening session, the passes, the world and the Save box.
  const failures: [string, string | undefined, (s: ReturnType<typeof setup>) => Promise<string>][] = [
    ['a missing record', undefined, async () => 'missing'],
    ['a storage read that throws', undefined, async (s) => {
      const id = await savedThenMoved(s);
      const read = vi.spyOn(IDBObjectStore.prototype, 'get').mockImplementationOnce(() => { throw new Error('no storage'); });
      onTestFinished(() => read.mockRestore());
      return id;
    }],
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
    // An earlier load still waits for the ids of its turns.
    s.viewStore.set('idsPending', true);
    const before = { state: s.playStore.snapshot(), handles: handlesOf(s.run), saveBox: s.viewStore.get('lastSaveName') };
    expect(await s.actions.load(id, target)).toBe(false);
    const after = s.playStore.snapshot();
    expect({ ...after, logEntries: before.state.logEntries }).toEqual(before.state);
    expect(handlesOf(s.run)).toEqual(before.handles);
    expect(ended).toEqual([]);
    expect(s.viewStore.get('lastSaveName')).toBe(before.saveBox);
    expect(s.viewStore.get('saveLoads')).toBe(0);
    expect(s.viewStore.get('idsPending')).toBe(true);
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
    // As the real re-roll does, an abandon lets go of its handle.
    s.run.choicesReroll.current = {
      abandon: () => { calls.push('abandon'); s.run.choicesReroll.current = null; },
      restore: () => calls.push('restore'),
    };
    expect(await s.actions.load(id)).toBe(true);
    expect(calls).toEqual(['abandon']);
  });

  it("takes the save's opening record, and none from a save that holds none", async () => {
    const picked = { traits: ['keen'], ownedTraits: {}, options: {}, mintedIds: ['i1'], startLogLines: 2 };
    const s = setup();
    s.playStore.set('openingRecord', { setup: picked, before: openingBeforeOf({ ...s.playStore.snapshot(), gameTime: 1 } as unknown as GameState, null) });
    const id = await savedThenMoved(s);
    const { openingRecord: _record, ...older } = (await getAllSaveRecords()).find((record) => record.id === id)!;
    await putSaveRecord({ ...older, id: 'older' });

    // The game under the load is of the same page one, and later in its play.
    s.playStore.set('openingRecord', { setup: { ...picked, traits: ['later'] } });
    expect(await s.actions.load(id)).toBe(true);
    const { setup: loaded, before } = s.playStore.get('openingRecord');
    expect(loaded).toEqual(picked);
    expect(before?.state.gameTime).toBe(1);

    expect(await s.actions.load('older')).toBe(true);
    expect(s.playStore.get('openingRecord')).toEqual({});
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
      openingSession: newOpeningSession(), tellTurn: null, pendingSceneImage: null,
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

describe('the steps after the load', () => {
  beforeEach(async () => {
    build.fails = false;
    steps.ran.length = 0;
    steps.settledStats.length = 0;
    for (const record of await getAllSaveRecords()) await deleteSaveRecord(record.id);
  });

  const health = (value: number): PlayerStat => ({
    id: 'h', name: 'Health', type: 'number', description: '', min: 0, max: 100, value, regen: 0, descriptors: [], baseMin: 0, baseMax: 100, baseRegen: 0,
  });

  /** A port wait the test resolves by hand. */
  const heldRender = () => {
    const wait = { resolve: (_rendered: boolean) => {}, asked: [] as number[] };
    const rendered = (loads: number) => new Promise<boolean>((resolve) => {
      wait.asked.push(loads);
      wait.resolve = resolve;
    });
    return { wait, rendered };
  };

  it("runs the settle and the Avatar seed only after the port's wait, and rebases the dots after them", async () => {
    const { wait, rendered } = heldRender();
    const s = setup({ rendered });
    const id = await savedThenMoved(s);
    const loading = s.actions.load(id);
    await waitSoon(() => expect(wait.asked).toEqual([1]));
    expect(steps.ran).toEqual([]);
    wait.resolve(true);
    expect(await loading).toBe(true);
    await waitSoon(() => expect(steps.ran).toEqual(['settle', 'seed', 'rebaseDots']));
  });

  it("runs only the later load's steps when a second load comes before the first one's render", async () => {
    const resolvers: ((rendered: boolean) => void)[] = [];
    const s = setup({ rendered: () => new Promise<boolean>((resolve) => { resolvers.push(resolve); }) });
    s.playStore.set('globalStats', [health(50)]);
    await s.actions.save('Fifty');
    s.playStore.set('globalStats', [health(70)]);
    await s.actions.save('Seventy');
    const byName = new Map((await getAllSaveRecords()).map((record) => [record.name, record.id]));
    expect(await s.actions.load(byName.get('Fifty')!)).toBe(true);
    expect(await s.actions.load(byName.get('Seventy')!)).toBe(true);
    await waitSoon(() => expect(resolvers).toHaveLength(2));
    // A fake port answers both; only the load the store now holds may run its steps.
    resolvers.forEach((resolve) => resolve(true));
    await waitSoon(() => expect(steps.ran).toContain('rebaseDots'));
    expect(steps.ran).toEqual(['settle', 'seed', 'rebaseDots']);
    expect(steps.settledStats).toEqual([[70]]);
  });

  it('waits for a pending persona, then settles against the world it brings', async () => {
    // Until the library persona lands, the world is missing the Always On trait it carries.
    const sworn: Trait = { id: 'sworn', name: 'Sworn', mode: 'alwaysOn', modifiers: [] };
    const { wait, rendered } = heldRender();
    const s = setup({ rendered });
    const id = await savedThenMoved(s);
    const loading = s.actions.load(id);
    await waitSoon(() => expect(wait.asked).toEqual([1]));
    expect(activeTraits(s.playStore.get('globalTraits'), s.playStore.get('disabledTraitIds')).map((t) => t.id)).toEqual([]);
    s.set({ ...s.play.read(), playWorld: { ...openWorld, traits: [sworn] } });
    wait.resolve(true);
    expect(await loading).toBe(true);
    expect(activeTraits(s.playStore.get('globalTraits'), s.playStore.get('disabledTraitIds')).map((t) => t.id)).toEqual(['sworn']);
  });

  it('ends the steps when a later load comes while the settle waits to land', async () => {
    const sworn: Trait = { id: 'sworn', name: 'Sworn', mode: 'alwaysOn', modifiers: [] };
    let draft: ReturnType<ReturnType<typeof setup>['playStore']['draft']> | null = null;
    const s = setup({
      // A re-roll's draft opens as the render lands, so the settle queues behind it.
      rendered: async () => {
        draft = s.playStore.draft();
        return true;
      },
    });
    const id = await savedThenMoved(s);
    s.set({ ...s.play.read(), playWorld: { ...openWorld, traits: [sworn] } });
    const loading = s.actions.load(id);
    await waitSoon(() => expect(steps.ran).toEqual(['settle']));
    s.viewStore.set('saveLoads', (n) => n + 1);
    draft!.drop();
    expect(await loading).toBe(true);
    // The steps run after the load's promise; give the landing and what follows it time to run.
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(steps.ran).toEqual(['settle']);
  });

  it('hold back the work that needs the turns\' ids from before the loaded turns are in until they end', async () => {
    const { wait, rendered } = heldRender();
    const s = setup({ rendered });
    const id = await savedThenMoved(s);
    const pendingAt: boolean[] = [];
    s.playStore.subscribe(() => { pendingAt.push(s.viewStore.get('idsPending')); });
    expect(await s.actions.load(id)).toBe(true);
    expect(pendingAt.length).toBeGreaterThan(0);
    expect(pendingAt).not.toContain(false);
    wait.resolve(true);
    await waitSoon(() => expect(s.viewStore.get('idsPending')).toBe(false));
    expect(steps.ran).toEqual(['settle', 'seed', 'rebaseDots']);
  });

  it('hold the work back until the later load has its render, when a second load comes first', async () => {
    const resolvers: ((rendered: boolean) => void)[] = [];
    const s = setup({ rendered: () => new Promise<boolean>((resolve) => { resolvers.push(resolve); }) });
    const id = await savedThenMoved(s);
    expect(await s.actions.load(id)).toBe(true);
    expect(await s.actions.load(id)).toBe(true);
    await waitSoon(() => expect(resolvers).toHaveLength(2));
    resolvers[0](false);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(s.viewStore.get('idsPending')).toBe(true);
    resolvers[1](true);
    await waitSoon(() => expect(s.viewStore.get('idsPending')).toBe(false));
  });

  const turnsNaming = (name: string): ChatMessage[] => [1, 2].flatMap(() => [
    { role: 'user', content: 'I wait.' }, { role: 'assistant', content: JSON.stringify({ narration: 'Text.', entities: [name] }) },
  ] as ChatMessage[]);
  const idsAfter = async (load: (s: ReturnType<typeof setup>) => Promise<boolean>, options?: Setup) => {
    const s = setup(options);
    expect(await load(s)).toBe(true);
    await waitSoon(() => expect(s.viewStore.get('idsPending')).toBe(false));
    return s.playStore.get('fullMessageHistory').flatMap(({ role, content }) => (role === 'assistant' ? [parseTurnContent(content)?.characterIds] : []));
  };

  it.each([['this world', 'world-1', 'mira'], ['another world', 'world-2', 'far-mira']])('give the turns of a save of %s its own ids', async (_name, target, mirasId) => {
    const farMira = { ...mira, id: 'far-mira', locations: ['dock'] };
    await storeWorld({ ...otherWorld, entities: [farMira] } as unknown as World);
    let render = () => {};
    expect(await idsAfter(async (s) => {
      // The play context follows the swap in the render that carries the load.
      s.port.swapWorld = () => {
        render = () => {
          const inputs = s.play.read();
          s.set({ ...inputs, playWorld: { ...inputs.playWorld, playEntities: [farMira] } });
        };
        return 0;
      };
      s.playStore.set('fullMessageHistory', turnsNaming('Mira'));
      return s.actions.load(await savedThenMoved(s), target);
    }, { rendered: async () => { render(); return true; } })).toEqual([{ Mira: mirasId }, { Mira: mirasId }]);
  });

  it('give the turns of a save from before v2.0 a map', async () => {
    const id = NUMERIC_ENVELOPE_RECORD.id;
    await putSaveRecord(NUMERIC_ENVELOPE_RECORD);
    // The last turn keeps a name that matches nobody out of its map.
    expect(await idsAfter((s) => s.actions.load(id))).toEqual([{ 'The User': null }, {}, {}]);
  });

  it('hold nothing back when the load fails after its state is in', async () => {
    const s = setup();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    onTestFinished(() => error.mockRestore());
    const id = await savedThenMoved(s);
    s.port.abortPasses = () => { throw new Error('no abort'); };
    expect(await s.actions.load(id)).toBe(false);
    expect(s.playStore.get('gameTime')).toBe(30);
    expect(s.viewStore.get('idsPending')).toBe(false);
  });

  it('hold nothing back for good when one of them throws', async () => {
    const s = setup();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    onTestFinished(() => error.mockRestore());
    s.port.rebaseDots = () => { throw new Error('no dots'); };
    const id = await savedThenMoved(s);
    expect(await s.actions.load(id)).toBe(true);
    await waitSoon(() => expect(error).toHaveBeenCalledWith('The steps after a load failed:', expect.any(Error)));
    await waitSoon(() => expect(s.viewStore.get('idsPending')).toBe(false));
  });

  it('stops when the game unmounts or a later load passes it, and the load still succeeds', async () => {
    const s = setup({ rendered: async () => false });
    const id = await savedThenMoved(s);
    expect(await s.actions.load(id)).toBe(true);
    expect(steps.ran).toEqual([]);
  });

  it('settles once per load, over the store as that load left it', async () => {
    const s = setup();
    s.playStore.set('globalStats', [health(50)]);
    await s.actions.save('Fifty');
    s.playStore.set('globalStats', [health(70)]);
    await s.actions.save('Seventy');
    const byName = new Map((await getAllSaveRecords()).map((record) => [record.name, record.id]));
    s.playStore.set('globalStats', [health(10)]);
    expect(await s.actions.load(byName.get('Fifty')!)).toBe(true);
    expect(await s.actions.load(byName.get('Seventy')!)).toBe(true);
    expect(steps.settledStats).toEqual([[50], [70]]);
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

describe('view lifetimes at a load', () => {
  beforeEach(async () => {
    build.fails = false;
    await storeWorld(otherWorld);
    for (const record of await getAllSaveRecords()) await deleteSaveRecord(record.id);
  });

  it.each([
    ['a cold load or the dev fixture', undefined], ['a menu load', 'world-1'], ['a cross-world load', 'world-2'],
  ])('keeps the session and opens %s on the defaults and the save', async (_name, target) => {
    const s = setup();
    const id = await savedThenMoved(s);
    s.port.stopCommandPreview = () => stopCommandPreviewOver({ viewStore: s.viewStore, run: s.run, port: { quotes: { cancel: () => {} } } as never }) as never;
    const filled = fillGame(s.viewStore, s.run);

    expect(await s.actions.load(id, target)).toBe(true);

    // A save holds no picture index and no waiting image, so those stand at their defaults. The load writes the save's
    // name, counts itself and waits for its turns' ids, and stopping the preview counts a command run.
    expectEnded(s, filled, ['play', 'turn'], ['lastSaveName', 'saveLoads', 'idsPending', 'commandRun']);
    expect(s.viewStore.get('lastSaveName')).toBe('Slot A');
    expect(s.viewStore.get('saveLoads')).toBe(filled.view.saveLoads[1] + 1);
    expect(s.run.commandRun.current).toBe((filled.handles.commandRun[1] as number) + 1);
  });

  const goOf = (s: ReturnType<typeof setup>) =>
    clockPanelOver({ playStore: s.playStore, viewStore: s.viewStore, port: { reportWeather: () => {} }, play: s.play, run: s.run });

  it('leaves the player in place when Go is pressed after a load into another world', async () => {
    const s = setup();
    const id = await savedThenMoved(s);
    s.viewStore.set('suggestedLocation', harbor);
    expect(await s.actions.load(id, 'world-2')).toBe(true);
    const before = s.playStore.get('currentLocation');

    goOf(s).goToSuggestedLocation();

    expect(s.playStore.get('currentLocation')).toBe(before);
  });

  it('keeps no Go taken before the load', async () => {
    const s = setup();
    const id = await savedThenMoved(s);
    s.playStore.set('earlyGo', { pending: true, to: harbor });

    expect(await s.actions.load(id)).toBe(true);

    expect(s.playStore.get('earlyGo')).toEqual(NO_EARLY_GO);
  });
});
