// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteSaveRecord, getAllSaveRecords, getSaveRecord, putSaveRecord } from '@/components/modals/dbUtils';
import type { NewGamePicks } from '@/lib/newGamePicks';
import type { SaveActionsPort } from '@/lib/gameActions/saveActions';
import { saveActionsOver } from '@/lib/gameActions/saveActions';
import type { SendOptions } from '@/lib/gameActions/turnActions';
import { setTurnChromeEnterMsForTests, TURN_CHROME_ENTER_MS } from '@/lib/turnChrome';
import { parseTurnContent } from '@/lib/turnDigest';
import EntityStorageService from '@/services/EntityStorageService';
import { harborWorld } from '@/test/harborWorld';
import { lantern } from '@/test/itemSeedWorld';
import { newGameHost } from '@/test/newGameStart/harness';
import { setupTurnActions } from '@/test/turnActionsFixture';
import type { CharacterData, Entity, Opening, PersonaRef, PlayerStat, SaveRecord, Script, Trait, World } from '@/types';

// The opening record over a whole game: the start writes it, page one's send completes it, and a regenerate and a load
// read it. The new-game start, the redraw, the save and the load are the app's own.

beforeAll(() => setTurnChromeEnterMsForTests(0));
afterAll(() => setTurnChromeEnterMsForTests(TURN_CHROME_ENTER_MS));
beforeEach(async () => {
  for (const { id } of await getAllSaveRecords()) await deleteSaveRecord(id);
  await EntityStorageService.storeEntity({ id: WREN.id, name: WREN.name, data: WREN });
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const stat = (id: string, name: string, value: number): PlayerStat =>
  ({ id, name, type: 'number', description: '', min: 0, max: 100, value, regen: 0, descriptors: [] });
const moves = (statId: string, amount: number) => [{ id: `${statId}-${amount}`, kind: 'stat' as const, statId, facet: 'value' as const, amount }];
// eslint-disable-next-line formamorph/no-raw-entity-places -- an authored fixture, written as a world file holds it
const person = (id: string, nerve: number, traits: Trait[] = []): Entity => ({
  id, name: id, persona: true, locations: ['harbor'], knownIn: ['harbor'], stats: [stat('nerve', 'Nerve', nerve)], traits,
});
const MIRA = person('mira', 40, [{ id: 'bold', name: 'Bold', modifiers: moves('nerve', 5) }]);
const ODILE = person('odile', 60);
/** A persona only the entity library holds. */
const WREN = person('wren', 80);

/** The world with a lantern the player starts with. */
const lanternWorld = (over: Partial<World> = {}): World => pierWorld({
  items: [lantern], placements: [{ id: 'p-you', where: { kind: 'you' }, quantity: 1, source: { kind: 'item', itemId: 'lantern' } }], ...over,
});
/** Adds ten, so a script that ran twice reads as a different number. */
const START_SCRIPT: Script = { id: 'start', timing: 'start', code: 'stats.Vigor.value = stats.Vigor.value + 10;' };
const openings: Opening[] = [{ id: 'dawn', text: 'I walk the pier.', kind: 'action' }, { id: 'dusk', text: 'I ring the bell.', kind: 'action' }];

const pierWorld = (over: Partial<World> = {}): World => {
  const world = harborWorld({ stats: [stat('vigor', 'Vigor', 50)], entities: [MIRA, ODILE] });
  return {
    ...world,
    worldOverview: { ...world.worldOverview, openings },
    traits: [{ id: 'steady', name: 'Steady', modifiers: moves('vigor', 5) }],
    scripts: [START_SCRIPT],
    ...over,
  };
};

const asMira: PersonaRef = { source: 'world', entityId: 'mira' };
const asOdile: PersonaRef = { source: 'world', entityId: 'odile' };
const asWren: PersonaRef = { source: 'library', entityId: 'wren' };

/** One game over `world`: its stores, its new-game start, its turns and its saves. */
const gameOn = (world: World = pierWorld()) => {
  const host = newGameHost(world);
  const t = setupTurnActions({ game: host });
  const { playStore, viewStore, play, run } = host;
  const gate = { mounted: true };
  /** The render after a change: the persona's entity comes from the library, as the app reads it. */
  const render = async () => {
    const ref = playStore.get('personaRef');
    const stored = ref?.source === 'library' ? await EntityStorageService.getEntityData(ref.entityId).catch(() => null) : null;
    host.holdPersona(stored);
  };
  const saves = saveActionsOver({
    playStore, viewStore, play, run,
    port: {
      settings: () => ({ autosaveEnabled: true, autosaveSlots: 3 }), log: () => {}, saveFailed: (error) => { throw error; }, autosaveFailed: () => {},
      toasts: { processing: () => () => {}, converted: () => {}, error: (error) => { throw error; }, contentUpdate: () => {} },
      worldReadFailed: () => {}, mounted: () => gate.mounted, swapWorld: () => {}, clearWeatherChange: () => {}, cancelSceneImage: () => {},
      abortPasses: () => {}, clearStatDeltas: () => {}, rebaseDots: () => {}, placeCast: () => {},
      loadRendered: async () => { await render(); return true; },
    } satisfies SaveActionsPort,
    flatten: () => Promise.reject(new Error('No save here is a legacy one')),
    endTurn: () => {},
    scriptLanding: t.landing.scriptLanding,
  });
  const settled = () => vi.waitFor(() => {
    expect(playStore.get('isWaitingForAI')).toBe(false);
    expect(run.abortController.current).toBeNull();
  });
  const game = {
    ...t, host, render,
    start: (picks: NewGamePicks) => { host.newGame.start(picks); host.rendered(); },
    /** Sends what the action box holds, as the Send button does. */
    send: async (text = viewStore.get('playerInput')) => {
      viewStore.set('playerInput', text);
      const pages = playStore.get('fullMessageHistory').length;
      t.actions.handleSendAction();
      await settled();
      expect(playStore.get('fullMessageHistory')).toHaveLength(pages + 2);
    },
    /** Sends what waited for a render, as the game view does once it committed. */
    sendDeferred: async (action: string, options: SendOptions) => {
      await render();
      void t.actions.send(action, options);
      await settled();
    },
    switchTo: async (ref: PersonaRef) => { playStore.set('personaRef', ref); await render(); },
    save: async (name = 'Slot'): Promise<SaveRecord> => {
      await saves.save(name);
      return (await getAllSaveRecords()).find((record) => record.name === name)!;
    },
    load: async (id: string) => { expect(await saves.load(id)).toBe(true); await render(); },
    settled,
    unmount: () => { gate.mounted = false; t.unmount(); },
    record: () => playStore.get('openingRecord'),
    vigor: () => playStore.get('globalStats').find((s) => s.id === 'vigor')?.value,
    nerve: (id: string) => playStore.get('entityStats')[id]?.find((s) => s.id === 'nerve')?.value,
    traits: () => playStore.get('globalTraits').map((trait) => trait.id),
  };
  return game;
};
type Game = ReturnType<typeof gameOn>;

/** A game on page one, opened as Mira with picks. */
const onPageOne = async (picks: NewGamePicks = {}, world?: World): Promise<Game> => {
  const game = gameOn(world);
  game.start({ persona: { ref: asMira }, traits: ['steady'], ownedTraits: { mira: ['bold'] }, ...picks });
  await game.render();
  await game.send();
  return game;
};
/** `record` opened in a game of its own, as a fresh launch of the app does. */
const reloaded = async (record: SaveRecord, world?: World): Promise<Game> => {
  const game = gameOn(world);
  await game.load(record.id);
  return game;
};

describe('what a send writes', () => {
  it('writes the state before the start scripts at each send from an empty history, and leaves the setup alone', async () => {
    const game = await onPageOne();
    const { setup, before } = game.record();
    expect(game.vigor()).toBe(65);
    expect(before?.state.globalStats.find((s) => s.id === 'vigor')?.value).toBe(55);
    expect(before?.persona).toEqual(asMira);

    await game.send('I wait.');
    await game.send('I wait again.');
    expect(game.record().before).toBe(before);
    game.actions.handleRollback(1);
    expect(game.record().before).toBe(before);

    // Page one goes out again from an emptied history, so its own state replaces the old one.
    game.actions.handleRegenerate(1);
    game.playStore.set('gameTime', 30);
    await game.send();
    expect(game.record().before).not.toBe(before);
    expect(game.record().before?.state.gameTime).toBe(30);
    expect(game.record().setup).toBe(setup);
  });

  it('saves no second copy of the Avatar or of a character image', async () => {
    const avatarImage = 'data:image/webp;base64,AVATAR';
    const characterImage = 'data:image/webp;base64,CHARACTER';
    // Only the image fields matter here, so both fixtures are partial.
    const added: Entity = { ...person('rook', 10), persona: false, images: [{ id: 'i', dataUrl: characterImage }] } as unknown as Entity;
    const game = await onPageOne({ avatar: { image: avatarImage } as unknown as CharacterData, characters: [added] });
    const { openingRecord, ...rest } = await game.save();
    expect(openingRecord?.before).toBeDefined();
    expect(JSON.stringify(rest)).toContain(avatarImage);
    expect(JSON.stringify(rest)).toContain(characterImage);
    expect(JSON.stringify(openingRecord)).not.toContain(avatarImage);
    expect(JSON.stringify(openingRecord)).not.toContain(characterImage);
    // The load gives the kept values back from the save's own state.
    const loaded = await reloaded(openingRecord ? { ...rest, openingRecord } : rest);
    loaded.actions.handleRegenerate(1);
    expect(loaded.playStore.get('characterData')).toMatchObject({ image: avatarImage });
    expect(loaded.playStore.get('discoveredEntities').map((d) => d.entity.id)).toEqual(['rook']);
  });
});

describe('a page-one regenerate and its start scripts', () => {
  it.each([['live', false], ['loaded', true]])('applies the script once, %s', async (_case, load) => {
    let game = await onPageOne();
    // Page one took an hour and a half.
    game.playStore.set('gameTime', 90);
    if (load) game = await reloaded(await game.save());
    expect(game.vigor()).toBe(65);
    game.actions.handleRegenerate(1);
    expect(game.vigor()).toBe(55);
    expect(game.playStore.get('gameTime')).toBe(0);
    await game.send();
    expect(game.vigor()).toBe(65);
    expect(game.traits()).toEqual(['steady']);
  });

  it.each([['live', false], ['loaded', true]])('applies it once on a stat re-roll of page one, %s', async (_case, load) => {
    let game = await onPageOne();
    if (load) game = await reloaded(await game.save());
    game.actions.handleRegenerateStats(1);
    await game.settled();
    expect(game.sent.filter((s) => s.kind === 'stats').length).toBeGreaterThan(0);
    expect(game.vigor()).toBe(65);
  });

  it.each([['live', false], ['loaded', true]])('hides a character page one discovered from the script of a stat re-roll, %s', async (_case, load) => {
    const countsRook: Script = { ...START_SCRIPT, code: 'stats.Vigor.value = stats.Vigor.value + (Object.keys(entities).includes("rook") ? 1 : 10);' };
    const world = pierWorld({ scripts: [countsRook] });
    let game = await onPageOne({}, world);
    expect(game.vigor()).toBe(65);
    const { turnId } = parseTurnContent(game.playStore.get('fullMessageHistory')[1].content)!;
    game.playStore.set('discoveredEntities', [{ entity: { ...person('rook', 10), persona: false }, locationId: 'harbor', sourceTurnId: turnId! }]);
    if (load) game = await reloaded(await game.save(), world);
    game.actions.handleRegenerateStats(1);
    await game.settled();
    expect(game.vigor()).toBe(65);
  });

  it('applies it once in a save made before the first send', async () => {
    const opened = gameOn();
    opened.start({ persona: { ref: asMira }, traits: ['steady'] });
    const game = await reloaded(await opened.save());
    expect(game.record().before).toBeUndefined();
    await game.send('I walk the pier.');
    expect(game.vigor()).toBe(65);
  });
});

describe('a page-one regenerate and its persona', () => {
  it.each([['live', false], ['loaded', true]])('settles the start as the persona page one was sent as, after a switch, %s', async (_case, load) => {
    let game = await onPageOne();
    await game.switchTo(asOdile);
    if (load) game = await reloaded(await game.save());
    game.actions.handleRegenerate(1);
    expect(game.playStore.get('personaRef')).toEqual(asMira);
    expect(game.nerve('mira')).toBe(45);
    expect(game.record().before?.persona).toEqual(asMira);
  });

  it.each([['live', false], ['loaded', true]])('restores it for a switch on page three before a rollback, %s', async (_case, load) => {
    let game = await onPageOne();
    await game.send('I wait.');
    await game.send('I wait again.');
    await game.switchTo(asOdile);
    game.actions.handleRollback(1);
    if (load) game = await reloaded(await game.save());
    game.actions.handleRegenerate(1);
    expect(game.playStore.get('personaRef')).toEqual(asMira);
    expect(game.nerve('mira')).toBe(45);
  });

  it('holds the send of a redrawn Opening Narration for the render that reads the restored persona', async () => {
    const world = pierWorld();
    world.worldOverview = { ...world.worldOverview, openings: [{ id: 'a', text: 'Rain falls.', kind: 'narration' }, { id: 'b', text: 'Fog rolls in.', kind: 'narration' }] };
    const game = gameOn(world);
    game.start({ persona: { ref: asMira } });
    const { action, writtenNarration } = game.host.recording().send!;
    await game.sendDeferred(action, { writtenNarration });
    await game.switchTo(asOdile);
    game.actions.handleRegenerate(1);
    expect(game.playStore.get('isWaitingForAI')).toBe(false);
    expect(game.deferred).toHaveLength(1);
    expect(game.playStore.get('personaRef')).toEqual(asMira);

    // With no switch between, the send starts in the same call.
    const waiting = game.deferred.pop()!;
    await game.sendDeferred(waiting.action, waiting.options);
    game.actions.handleRegenerate(1);
    expect(game.playStore.get('isWaitingForAI')).toBe(true);
    expect(game.deferred).toEqual([]);
    await game.settled();
  });

  /** A game whose page one went out as the library's Wren, now played as Odile. */
  const sentAsWren = async () => {
    const game = await onPageOne({ persona: { ref: asWren, libraryEntity: WREN }, ownedTraits: {} });
    expect(game.nerve('wren')).toBe(80);
    await game.switchTo(asOdile);
    return game;
  };

  it('reads a library persona that is not loaded before it restores anything', async () => {
    const game = await sentAsWren();
    const read = vi.spyOn(EntityStorageService, 'getEntityData');
    const before = game.playStore.getSnapshot();
    game.actions.handleRegenerate(1);
    expect(game.playStore.getSnapshot()).toBe(before);
    await vi.waitFor(() => expect(game.playStore.get('fullMessageHistory')).toEqual([]));
    expect(read).toHaveBeenCalledWith('wren');
    expect(game.playStore.get('personaRef')).toEqual(asWren);
    expect(game.nerve('wren')).toBe(80);
  });

  it('keeps the current persona when the library no longer has it', async () => {
    const game = await sentAsWren();
    await EntityStorageService.deleteEntity('wren');
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    game.actions.handleRegenerate(1);
    await vi.waitFor(() => expect(game.playStore.get('fullMessageHistory')).toEqual([]));
    expect(game.playStore.get('personaRef')).toEqual(asOdile);
    expect(game.nerve('odile')).toBe(60);
  });

  it('keeps the current persona when the world no longer has the one page one was sent as', async () => {
    const played = await onPageOne();
    await played.switchTo(asOdile);
    const game = await reloaded(await played.save(), pierWorld({ entities: [ODILE] }));
    game.actions.handleRegenerate(1);
    await vi.waitFor(() => expect(game.playStore.get('fullMessageHistory')).toEqual([]));
    expect(game.playStore.get('personaRef')).toEqual(asOdile);
    expect(game.nerve('odile')).toBe(60);
  });

  describe('while it waits for the library', () => {
    const waiting = async () => {
      const game = await sentAsWren();
      const saved = await game.save();
      let release = () => {};
      vi.spyOn(EntityStorageService, 'getEntityData').mockImplementationOnce(() => new Promise((resolve) => { release = () => resolve(WREN); }));
      game.actions.handleRegenerate(1);
      return { game, saved, answer: async () => { release(); await new Promise((resolve) => setTimeout(resolve, 0)); } };
    };

    it('ends with no write on an unmount', async () => {
      const { game, answer } = await waiting();
      const before = game.playStore.getSnapshot();
      game.unmount();
      await answer();
      expect(game.playStore.getSnapshot()).toBe(before);
    });

    it('ends with no write on a load, of the same save too', async () => {
      const { game, saved, answer } = await waiting();
      await game.load(saved.id);
      const before = game.playStore.getSnapshot();
      await answer();
      expect(game.playStore.getSnapshot()).toBe(before);
    });
  });
});

describe('a save without a setup', () => {
  it('keeps its traits, items, places and log on a regenerate, and runs no start script, before and after a new send', async () => {
    const played = await onPageOne({}, lanternWorld());
    const { openingRecord: _record, ...older } = await played.save();
    await putSaveRecord({ ...older, id: 'older' });
    const game = await reloaded((await getSaveRecord('older'))!, lanternWorld());
    expect(game.record()).toEqual({});
    const held = () => {
      const { globalTraits, ownedTraits, itemInstances, entityPositions, logEntries } = game.playStore.snapshot();
      return structuredClone({ globalTraits, ownedTraits, itemInstances, entityPositions, logEntries });
    };
    const before = held();
    expect(before.itemInstances).toHaveLength(1);

    game.actions.handleRegenerate(1);
    expect(held()).toEqual(before);
    await game.send();
    // The save holds the vigor the first start script left, and no script adds to it.
    expect(game.vigor()).toBe(65);
    expect(game.record().setup).toBeUndefined();
    expect(game.record().before).toBeDefined();

    // The state it gained changes neither rule, live or loaded.
    const again = await reloaded(await game.save('Older again'), lanternWorld());
    for (const next of [game, again]) {
      next.actions.handleRegenerate(1);
      await next.send();
      expect(next.vigor()).toBe(65);
      expect(next.record().setup).toBeUndefined();
      expect(next.playStore.get('globalTraits')).toEqual(before.globalTraits);
      expect(next.playStore.get('itemInstances')).toEqual(before.itemInstances);
    }
  });
});

describe('a load of the state before page one', () => {
  it('fits it to a world that lost an item, a trait and the Start, and regenerates', async () => {
    const played = await onPageOne({}, lanternWorld({ locations: [{ id: 'harbor', name: 'Harbor', isStarting: true }] }));
    const saved = await played.save();
    expect(saved.openingRecord?.before?.state.itemInstances).toHaveLength(1);

    const lesser = pierWorld({ items: [], traits: [], locations: [{ id: 'quay', name: 'Quay', isStarting: true }] });
    const game = await reloaded(saved, lesser);
    expect(game.record().before?.state.itemInstances).toEqual([]);
    game.actions.handleRegenerate(1);
    expect(game.traits()).toEqual([]);
    expect(game.playStore.get('itemInstances')).toEqual([]);
    await game.send();
    expect(game.vigor()).toBe(60);
  });

  it('settles the picks from the world as it is now', async () => {
    const saved = await (await onPageOne()).save();
    const game = await reloaded(saved, pierWorld({ stats: [stat('vigor', 'Vigor', 20)] }));
    game.actions.handleRegenerate(1);
    expect(game.vigor()).toBe(25);
  });

  it('runs the save migration over it', async () => {
    const world = lanternWorld();
    const saved = await (await onPageOne({}, world)).save();
    // A save from before Items held them under another name.
    const aged = <S extends object,>(state: S) => {
      const { itemInstances, ...rest } = state as { itemInstances: unknown };
      return { ...rest, itemCopies: itemInstances };
    };
    const before = saved.openingRecord!.before!;
    const old = {
      ...saved, id: 'aged', currentState: aged(saved.currentState), openingRecord: { ...saved.openingRecord, before: { ...before, state: aged(before.state) } },
    } as unknown as SaveRecord;
    await putSaveRecord(old);
    const game = await reloaded(old, world);
    const { itemInstances } = game.record().before!.state;
    expect(itemInstances).toHaveLength(1);
    expect(itemInstances).toEqual(before.state.itemInstances);
  });
});

describe('a load from inside another game', () => {
  it("never brings back that game's state, with a record or without one", async () => {
    const world = pierWorld();
    const first = await onPageOne({ traits: [] });
    const saved = await first.save('First');
    const { openingRecord: _record, ...older } = saved;
    await putSaveRecord({ ...older, id: 'older' });

    for (const [id, stats] of [[saved.id, 50], ['older', 60]] as const) {
      const other = await onPageOne({ traits: ['steady'] }, world);
      expect(other.vigor()).toBe(65);
      await other.load(id);
      other.actions.handleRegenerate(1);
      expect(other.vigor()).toBe(stats);
      expect(other.traits()).toEqual([]);
    }
  });
});
