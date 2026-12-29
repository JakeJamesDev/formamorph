// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteSaveRecord, getAllSaveRecords, getSaveRecord, putSaveRecord } from '@/components/modals/dbUtils';
import { createActionListRunner } from '@/lib/actionListRunner';
import { personaKey } from '@/lib/personaPick';
import { BOOLEAN_OFF, BOOLEAN_ON } from '@/lib/worldOptions';
import type { NewGamePicks } from '@/lib/newGamePicks';
import type { SaveActionsPort } from '@/lib/gameActions/saveActions';
import { saveActionsOver } from '@/lib/gameActions/saveActions';
import type { SendOptions } from '@/lib/gameActions/turnActions';
import { setTurnChromeEnterMsForTests, TURN_CHROME_ENTER_MS } from '@/lib/turnChrome';
import { pageOneNarration, parseTurnContent } from '@/lib/turnDigest';
import EntityStorageService from '@/services/EntityStorageService';
import { bodyFixture } from '@/test/bodyFixture';
import { harborWorld } from '@/test/harborWorld';
import { lantern } from '@/test/itemSeedWorld';
import { waitSoon } from '@/test/waitSoon';
import { newGameHost } from '@/test/newGameStart/harness';
import { NEW_GAME_SETUPS, type NewGameSetup } from '@/test/newGameStart/setups';
import { setupTurnActions } from '@/test/turnActionsFixture';
import type { CharacterData, Entity, Item, ItemInstanceWhere, Opening, PersonaRef, Placement, PlayerStat, SaveRecord, Script, Trait, World } from '@/types';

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
const gameOn = (world: World = pierWorld(), options: Parameters<typeof newGameHost>[1] = {}) => {
  const host = newGameHost(world, options);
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
      abortPasses: () => {}, stopCommandPreview: () => {}, resetReveal: () => {}, stopReadAloud: () => {}, clearStatDeltas: () => {}, rebaseDots: () => {}, placeCast: () => {},
      loadRendered: async () => { await render(); return true; },
    } satisfies SaveActionsPort,
    flatten: () => Promise.reject(new Error('No save here is a legacy one')),
    endTurn: () => {},
    scriptLanding: t.landing.scriptLanding,
  });
  const settled = () => waitSoon(() => {
    expect(playStore.get('isWaitingForAI')).toBe(false);
    expect(run.abortController.current).toBeNull();
  });
  const runner = createActionListRunner(() => t.landing.listLanding.port);
  /** Waits out an action's runs: the list takes no other action while it is busy. */
  const listIdle = () => waitSoon(() => expect(runner.busy()).toBeFalsy());
  const game = {
    ...t, host, render,
    /** Flips a trait as the trait panel does; `owner` is null for a global trait. */
    toggle: async (id: string, enabled: boolean, owner: string | null = null) => {
      await runner.act({ kind: 'trait', trait: { id, name: id }, owner: owner ? { id: owner, name: owner } : null, enabled });
      await listIdle();
    },
    /** Switches persona as the sidebar does, which hands over the new one's default traits. */
    playAs: async (ref: PersonaRef) => {
      const fact = (of: PersonaRef) => ({ id: personaKey(of), name: of.source === 'none' ? null : of.entityId });
      await runner.act({ kind: 'persona', from: fact(playStore.get('personaRef')!), to: fact(ref), ref });
      await render();
      // A library persona settles once it has loaded, as the game view reports it.
      runner.personaLoaded(personaKey(ref));
      await listIdle();
    },
    /** Sets the story clock to `to` elapsed hours. */
    setClock: async (to: number) => { await runner.act({ kind: 'clock', from: playStore.get('gameTime') / 60, to }); await listIdle(); },
    setOption: async (id: string, from: string, to: string) => {
      await runner.act({ kind: 'option', option: { id, name: id }, from: { id: from, name: from }, to: { id: to, name: to } });
      await listIdle();
    },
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
    await waitSoon(() => expect(game.playStore.get('fullMessageHistory')).toEqual([]));
    expect(read).toHaveBeenCalledWith('wren');
    expect(game.playStore.get('personaRef')).toEqual(asWren);
    expect(game.nerve('wren')).toBe(80);
  });

  it('keeps the current persona when the library no longer has it', async () => {
    const game = await sentAsWren();
    await EntityStorageService.deleteEntity('wren');
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    game.actions.handleRegenerate(1);
    await waitSoon(() => expect(game.playStore.get('fullMessageHistory')).toEqual([]));
    expect(game.playStore.get('personaRef')).toEqual(asOdile);
    expect(game.nerve('odile')).toBe(60);
  });

  it('keeps the current persona when the world no longer has the one page one was sent as', async () => {
    const played = await onPageOne();
    await played.switchTo(asOdile);
    const game = await reloaded(await played.save(), pierWorld({ entities: [ODILE] }));
    game.actions.handleRegenerate(1);
    await waitSoon(() => expect(game.playStore.get('fullMessageHistory')).toEqual([]));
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

/** Random values spread over [0, 1), so draws over them reach every row of a small pool. */
const GRID = Array.from({ length: 20 }, (_, i) => (i + 0.5) / 20);
const rowOf = (game: Game) => JSON.stringify(game.playStore.get('drawnOpening'));
/** Each row a new game can draw, with a draw that gets it and the key the session records it under. */
const rowsDrawnIn = ({ world, picks }: NewGameSetup) => {
  const rows = new Map<string, { draw: number; key: string | undefined }>();
  for (const draw of GRID) {
    const game = gameOn(world, { random: () => draw });
    game.host.newGame.start(picks);
    if (!rows.has(rowOf(game))) rows.set(rowOf(game), { draw, key: game.host.run.openingSession.current.shown[0] });
    game.unmount();
  }
  return [...rows.values()];
};

/** Sends page one as the game view does: the box for an Opening Action, the held send for an Opening Narration. */
const sendPageOne = async (game: Game) => {
  const held = game.host.recording().send;
  if (held) await game.sendDeferred(held.action, held);
  else await game.send();
};
/** Sends what a regenerate held for a render, or waits for the one it began. */
const landed = async (game: Game) => {
  const waiting = game.deferred.pop();
  if (waiting) await game.sendDeferred(waiting.action, waiting.options);
  else await game.settled();
};

/** Everything a game holds but the turns behind it and the state recorded before page one. Each
 *  minted id is numbered by where it first appears, so two games compare. */
const heldBy = (game: Game) => {
  const {
    gameStates: _s,
    openingRecord, ...rest
  } = game.playStore.snapshot();
  const ids = new Map<string, string>();
  // By key, so ids are numbered in one order whether the state was loaded or not.
  const sorted = Object.fromEntries(Object.entries({ ...rest, setup: openingRecord.setup, box: game.viewStore.get('playerInput') }).sort(([a], [b]) => a.localeCompare(b)));
  const text = JSON.stringify(sorted)
    .replace(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g, (id) => ids.get(id) ?? ids.set(id, `id${ids.size}`).get(id)!);
  return JSON.parse(text) as Record<string, unknown>;
};

describe('a regenerate and a first draw of the same row', () => {
  const runs = NEW_GAME_SETUPS.flatMap((setup) => [['live', false], ['loaded', true]].map(([how, load]) => [setup.name, how as string, setup, load as boolean] as const));

  it.each(runs)('give one state: %s, %s', async (_name, _how, setup, load) => {
    const { world, picks } = setup;
    // A Wildcard no roll holds draws at each read; one playthrough reads one value.
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const stored = picks.persona?.libraryEntity;
    if (stored) await EntityStorageService.storeEntity({ id: stored.id, name: stored.name, data: stored });
    const rows = rowsDrawnIn(setup);
    for (const [at, target] of rows.entries()) {
      const other = rows[(at + 1) % rows.length];
      const first = gameOn(world, { random: () => target.draw });
      first.start(picks);
      await first.render();
      const seed = first.playStore.get('playthroughSeed');

      // The Wildcards of one playthrough, which the two games would otherwise roll apart.
      const rolls = first.host.sessionRolls();
      let again = gameOn(world, { random: () => other.draw, rolls });
      again.start(picks);
      await again.render();
      again.playStore.set('playthroughSeed', seed);
      await sendPageOne(again);
      if (load) {
        const record = await again.save(`Row ${at}`);
        again.unmount();
        again = gameOn(world, { random: () => other.draw, rolls });
        await again.load(record.id);
      }
      // Every other row has shown, so the draw takes the target.
      again.host.run.openingSession.current = {
        ...again.host.run.openingSession.current, shown: rows.filter((row) => row !== target).flatMap((row) => row.key ?? []),
      };
      const sent = again.playStore.getSnapshot();
      again.actions.handleRegenerate(1);
      // An Opening Narration is page one at once, so the first draw sends its own to compare.
      const narrated = first.host.recording().send !== null;
      // One Opening Narration that can draw keeps its page one (story 26).
      if (narrated && rows.length === 1) {
        expect(again.playStore.getSnapshot()).toBe(sent);
        first.unmount();
        again.unmount();
        continue;
      }
      if (narrated) {
        await landed(again);
        await sendPageOne(first);
      }
      const onPage = (game: Game) => {
        const { fullMessageHistory: _history, ...state } = heldBy(game);
        return state;
      };
      // Before page one is sent again, the send the regenerate undid has left its action and its stat chips.
      const unsent = (game: Game) => {
        const { openingAction: _action, statDeltas: _chips, ...state } = onPage(game);
        return state;
      };
      if (narrated) {
        expect(onPage(again), rowOf(first)).toEqual(onPage(first));
        const pageOne = (game: Game) => pageOneNarration(game.playStore.get('fullMessageHistory'));
        expect(pageOne(again), rowOf(first)).toBe(pageOne(first));
      }
      else expect(unsent(again), rowOf(first)).toEqual(unsent(first));
      if (!narrated) {
        await again.send();
        await first.send();
        expect(onPage(again), rowOf(first)).toEqual(onPage(first));
      }
      first.unmount();
      again.unmount();
    }
  });
});

describe('the places a page-one regenerate writes', () => {
  it.each([['live', false], ['loaded', true]])('reads the player and the Hides from before page one, %s', async (_case, load) => {
    const { world } = NEW_GAME_SETUPS.find((setup) => setup.name === 'castByTheStartHour')!;
    let game = gameOn(world);
    game.start({});
    await game.render();
    // A Hide is at the player's place, on the follower that stands there.
    game.playStore.set('entityHides', { hound: 'harbor' });
    await sendPageOne(game);
    game.playStore.set('currentLocation', { id: 'yard', name: 'Yard' });
    game.playStore.set('entityHides', {});
    if (load) game = await reloaded(await game.save(), world);

    game.actions.handleRegenerate(1);
    await waitSoon(() => expect(game.playStore.get('fullMessageHistory')).toEqual([]));

    expect(game.playStore.get('entityHides')).toEqual({ hound: 'harbor' });
    // The follower stands with the player, who is back where the page was sent from.
    expect(game.playStore.get('entityPositions').hound).toBe('harbor');
  });
});

/** A pier whose Openings each have an owner the setup, the hour or the persona decides. */
const gatedWorld = (): World => {
  const world = pierWorld();
  const keeper = (id: string, over: Partial<Entity>): Entity => ({ id, name: id, locations: ['harbor'], knownIn: ['harbor'], ...over }) as Entity;
  const act = (id: string, over: Partial<Opening> = {}): Opening => ({ id, text: `${id}.`, kind: 'action', ...over });
  return {
    ...world,
    worldOverview: { ...world.worldOverview, openings: [act('dawn')] },
    options: [{ id: 'calm', name: 'Calm', type: 'boolean', default: true, shownToPlayer: true, midGame: true }],
    locations: [
      { id: 'harbor', name: 'Harbor', isStarting: true, openings: [act('dock')] },
      { id: 'loft', name: 'Loft', openings: [act('loft-only')] },
    ],
    entities: [
      { ...MIRA, openings: [act('mira-a', { self: true }), act('mira-b', { self: true })] },
      ODILE,
      keeper('diver', { enabledWhen: [{ all: [{ kind: 'option', id: 'calm' }] }], openings: [act('net')] }),
      keeper('ringer', { enabledWhen: [{ all: [{ kind: 'trait', id: 'steady' }] }], openings: [act('bell')] }),
      keeper('watch', { enabledWhen: [{ all: [{ kind: 'time', dayparts: ['night'] }] }], openings: [act('lamp', { time: 'night' })] }),
      keeper('rower', { enabledWhen: [{ all: [{ kind: 'time', dayparts: ['morning'] }] }], openings: [act('oars', { time: 'night' })] }),
    ],
  };
};
const rowId = (game: Game) => game.playStore.get('drawnOpening')?.openingId;
/** Every Opening a page-one regenerate brings up, one send and regenerate at a time. `play` changes what each page one
 *  leaves before the next regenerate. */
const listedBy = async (game: Game, times = 6, play: (game: Game) => void = () => {}) => {
  const seen = new Set([rowId(game)]);
  for (let i = 0; i < times; i++) {
    play(game);
    game.actions.handleRegenerate(1);
    await waitSoon(() => expect(game.playStore.get('fullMessageHistory')).toEqual([]));
    seen.add(rowId(game));
    await game.send();
  }
  return [...seen].sort();
};
const everyone = ['bell', 'dawn', 'dock', 'lamp', 'net'];
/** Page one turns a trait, an Option, the hour and the stats against the owners. */
const spoil = (game: Game) => {
  game.playStore.set('disabledTraitIds', ['steady']);
  game.playStore.set('worldOptionValues', { calm: false });
  game.playStore.set('gameTime', 18 * 60);
  game.playStore.set('globalStats', (stats) => stats.map((s) => ({ ...s, value: 0 })));
};
const noPersona: NewGamePicks = { persona: undefined, ownedTraits: {} };

describe('the list a page-one regenerate draws from', () => {
  it.each([['live', false], ['loaded', true]])('is the first draw’s, whatever page one changed, %s', async (_case, load) => {
    let game = await onPageOne(noPersona, gatedWorld());
    spoil(game);
    game.playStore.set('currentLocation', { id: 'loft', name: 'Loft' });
    if (load) game = await reloaded(await game.save(), gatedWorld());
    expect(await listedBy(game, 8, spoil)).toEqual(everyone);
  });

  it('is judged at the starting location after a move before the send', async () => {
    const game = gameOn(gatedWorld());
    game.start({ traits: ['steady'] });
    game.playStore.set('currentLocation', { id: 'loft', name: 'Loft' });
    await game.send();
    expect(await listedBy(game, 8)).toEqual(everyone);
    expect(game.playStore.get('currentLocation')?.id).toBe('loft');
  });

  it.each([['live', false], ['loaded', true]])('holds the Self Openings of the persona page one was sent as, after a switch, %s', async (_case, load) => {
    let game = await onPageOne({ ownedTraits: {} }, gatedWorld());
    await game.switchTo(asOdile);
    if (load) game = await reloaded(await game.save(), gatedWorld());
    expect(await listedBy(game, 3)).toEqual(['mira-a', 'mira-b']);
  });

  it('keeps a lone Opening Narration when its persona is gone', async () => {
    const world = pierWorld();
    world.worldOverview = { ...world.worldOverview, openings: [{ id: 'a', text: '{{user}} wakes.', kind: 'narration' }] };
    const game = gameOn(world);
    game.start({ persona: { ref: asWren, libraryEntity: WREN } });
    await sendPageOne(game);
    await EntityStorageService.deleteEntity('wren');
    await game.switchTo(asOdile);
    game.host.holdPersona(null);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const page = game.playStore.get('fullMessageHistory');
    const read = vi.spyOn(EntityStorageService, 'getEntityData');
    game.actions.handleRegenerate(1);
    expect(read).toHaveBeenCalledWith('wren');
    // The regenerate goes on in the task after its library read answers.
    await read.mock.results[0].value.catch(() => {});
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(game.playStore.get('fullMessageHistory')).toBe(page);
    expect(game.playStore.get('personaRef')).toEqual(asOdile);
    expect(game.deferred).toEqual([]);
  });

  it('reads the state from before page one when the persona is gone and still played', async () => {
    const game = await onPageOne({ persona: { ref: asWren, libraryEntity: WREN }, ownedTraits: {} }, gatedWorld());
    await EntityStorageService.deleteEntity('wren');
    game.host.holdPersona(null);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await listedBy(game, 8, spoil)).toEqual(everyone);
    expect(game.traits()).toEqual(['steady']);
    expect(game.playStore.get('disabledTraitIds')).toEqual([]);
  });
});

/** A pier where one Opening turns a trait on, so the two starts write different numbers of log lines. */
const loggedWorld = (): World => {
  const world = pierWorld();
  return {
    ...world,
    traits: [...world.traits, { id: 'keen', name: 'Keen', mode: 'alwaysOn', modifiers: [], requires: [{ all: [{ kind: 'opening', openings: [{ ownerId: null, openingId: 'dusk' }] }] }] }],
  };
};

describe('the start’s log lines on a regenerate', () => {
  const lines = (game: Game) => game.playStore.get('logEntries').map((entry) => entry.text);

  it.each([['live', false], ['loaded', true]])('are replaced each time, and a later line stays, %s', async (_case, load) => {
    let game = gameOn(loggedWorld(), { random: () => 0 });
    game.start({});
    game.playStore.set('logEntries', (prior) => [...prior, { text: 'I tie the boat.', gameTime: 0, repeat: 0, kind: 'world' }]);
    await game.send();
    if (load) game = await reloaded(await game.save(), loggedWorld());
    const plain = ['Starting in location: Harbor', 'I tie the boat.'];
    for (const [row, expected] of [['dusk', ['Applied trait: Keen', ...plain]], ['dawn', plain], ['dusk', ['Applied trait: Keen', ...plain]]] as const) {
      game.actions.handleRegenerate(1);
      expect(rowId(game)).toBe(row);
      expect(lines(game)).toEqual(expected);
      expect(game.record().setup?.startLogLines).toBe(expected.length - 1);
      await game.send();
    }
  });
});

describe('a rollback to page one, then a regenerate', () => {
  it('gives what a regenerate gives with no turns between', async () => {
    const straight = await onPageOne();
    const rolled = await onPageOne();
    await rolled.send('I wait.');
    await rolled.send('I wait again.');
    rolled.playStore.set('globalStats', (stats) => stats.map((s) => ({ ...s, value: 0 })));
    rolled.actions.handleRollback(1);
    for (const game of [straight, rolled]) game.actions.handleRegenerate(1);
    const state = (game: Game) => {
      const { globalTraits, ownedTraits, globalStats, logEntries, drawnOpening, gameTime, personaRef } = game.playStore.snapshot();
      return { globalTraits, ownedTraits, globalStats, logEntries, drawnOpening, gameTime, personaRef, box: game.viewStore.get('playerInput') };
    };
    expect(state(rolled)).toEqual(state(straight));
  });
});

/** The gated pier with traits the player can toggle: `steady` holds the ringer on, `keen` the lookout. */
const togglingWorld = (): World => {
  const world = gatedWorld();
  return {
    ...world,
    traits: [
      { id: 'steady', name: 'Steady', playerToggle: true, modifiers: moves('vigor', 5) },
      { id: 'keen', name: 'Keen', playerToggle: true, modifiers: moves('vigor', 2) },
      { id: 'tide', name: 'Tide', playerToggle: true, modifiers: [], requires: [{ all: [{ kind: 'time', dayparts: ['morning'] }] }] },
    ],
    entities: [
      ...world.entities!.map((e) => (e.id === 'mira' ? { ...e, traits: [{ id: 'bold', name: 'Bold', playerToggle: true, modifiers: moves('nerve', 5) }] } : e)),
      { id: 'lookout', name: 'lookout', locations: ['harbor'], knownIn: ['harbor'], enabledWhen: [{ all: [{ kind: 'trait', id: 'keen' }] }], openings: [{ id: 'spy', text: 'spy.', kind: 'action' }] } as Entity,
    ],
  };
};

/** A game on the toggling world, with `change` made before page one is sent. */
const changedBeforeSend = async (change: (game: Game) => Promise<unknown>, world = togglingWorld(), picks: NewGamePicks = {}) => {
  const game = gameOn(world);
  game.start({ persona: { ref: asMira }, traits: ['steady'], ownedTraits: { mira: ['bold'] }, ...picks });
  await game.render();
  await change(game);
  await game.send();
  return game;
};
const afterRegenerate = async (game: Game, load: boolean, world = togglingWorld()) => {
  // A name of its own, so a second save in one case is not mistaken for the first.
  const played = load ? await reloaded(await game.save(`Slot ${(await getAllSaveRecords()).length}`), world) : game;
  played.actions.handleRegenerate(1);
  await waitSoon(() => expect(played.playStore.get('fullMessageHistory')).toEqual([]));
  return played;
};
const bold = (game: Game) => game.playStore.get('ownedTraits').mira;
const HOWS = [['live', false], ['loaded', true]] as const;
/** A persona with no Self Opening, so the list holds every other owner. */
const sentAsOdile: NewGamePicks = { persona: { ref: asOdile }, ownedTraits: {} };

describe('a change before the first send, on a page-one regenerate', () => {
  it.each(HOWS)('keeps a trait switched off, and takes its gated owner off the list, %s', async (_case, load) => {
    const before = await changedBeforeSend((game) => game.toggle('steady', false), togglingWorld(), sentAsOdile);
    const game = await afterRegenerate(before, load);
    expect(game.playStore.get('disabledTraitIds')).toEqual(['steady']);
    expect(game.vigor()).toBe(50);
    expect(game.playStore.get('logEntries').map((e) => e.text)).not.toContain('Applied trait: Steady');
    await game.send();
    expect(await listedBy(game, 8)).not.toContain('bell');
  });

  it.each(HOWS)('keeps a trait switched on, and lists its gated owner, %s', async (_case, load) => {
    const before = await changedBeforeSend((game) => game.toggle('keen', true), togglingWorld(), sentAsOdile);
    const game = await afterRegenerate(before, load);
    expect(game.traits()).toContain('keen');
    expect(game.vigor()).toBe(57);
    await game.send();
    expect(await listedBy(game, 8)).toContain('spy');
  });

  it.each(HOWS)('keeps an owned trait switched off, %s', async (_case, load) => {
    const before = await changedBeforeSend((game) => game.toggle('bold', false, 'mira'));
    const game = await afterRegenerate(before, load);
    expect(bold(game)?.disabled).toEqual(['bold']);
    expect(game.nerve('mira')).toBe(40);
  });

  it.each(HOWS)('keeps an owned trait switched on, %s', async (_case, load) => {
    const before = await changedBeforeSend((game) => game.toggle('bold', true, 'mira'), togglingWorld(), { ownedTraits: {} });
    const game = await afterRegenerate(before, load);
    expect(bold(game)?.chosen).toEqual(['bold']);
    expect(game.nerve('mira')).toBe(45);
  });

  it.each(HOWS)('leaves a trait a gate turned off to the gates, %s', async (_case, load) => {
    const before = await changedBeforeSend((game) => game.setClock(14), togglingWorld(), { traits: ['steady', 'tide'] });
    expect(before.playStore.get('disabledTraitIds')).toEqual(['tide']);
    const game = await afterRegenerate(before, load);
    expect(game.traits()).toContain('tide');
    expect(game.playStore.get('disabledTraitIds')).toEqual([]);
  });

  it.each(HOWS)('keeps a World Option and the location, and lists by the starting location, %s', async (_case, load) => {
    const before = await changedBeforeSend(async (game) => {
      await game.setOption('calm', BOOLEAN_ON, BOOLEAN_OFF);
      game.playStore.set('currentLocation', { id: 'loft', name: 'Loft' });
    }, togglingWorld(), sentAsOdile);
    const game = await afterRegenerate(before, load);
    expect(game.playStore.get('worldOptionValues')).toEqual({ calm: false });
    expect(game.playStore.get('currentLocation')?.id).toBe('loft');
    await game.send();
    const listed = await listedBy(game, 8);
    expect(listed).not.toContain('net');
    expect(listed).toContain('dock');
  });

  it.each(HOWS)('keeps a persona switched before the send, with its own Self Openings, %s', async (_case, load) => {
    const before = await changedBeforeSend(async (game) => { await game.switchTo(asOdile); }, togglingWorld(), { ownedTraits: {} });
    const game = await afterRegenerate(before, load);
    expect(game.playStore.get('personaRef')).toEqual(asOdile);
    expect(game.nerve('odile')).toBe(60);
    await game.send();
    expect(await listedBy(game, 8)).not.toContain('mira-a');
  });

  it.each(HOWS)('keeps a switch made after a regenerate, and the log line between, %s', async (_case, load) => {
    let game = await changedBeforeSend(async () => {});
    game = await afterRegenerate(game, load);
    await game.toggle('steady', false);
    game.playStore.set('logEntries', (prior) => [...prior, { text: 'I tie the boat.', gameTime: 0, repeat: 0, kind: 'world' }]);
    await game.send();
    game = await afterRegenerate(game, load);
    expect(game.playStore.get('disabledTraitIds')).toEqual(['steady']);
    expect(game.playStore.get('logEntries').map((e) => e.text)).toContain('I tie the boat.');
  });

  it.each(HOWS)('keeps a switch that waits on another the player made, %s', async (_case, load) => {
    const world = togglingWorld();
    world.traits = world.traits!.map((t) => (t.id === 'keen' ? { ...t, requires: [{ all: [{ kind: 'trait', id: 'bold', owner: { kind: 'entity', id: 'mira' } }] }] } : t));
    const before = await changedBeforeSend(async (game) => {
      await game.toggle('bold', true, 'mira');
      await game.toggle('keen', true);
    }, world, { ownedTraits: {} });
    const game = await afterRegenerate(before, load, world);
    expect(game.traits()).toContain('keen');
  });

  /** Two rows the start draws in turn, by morning and by night. */
  const dayAndNight = (): World => {
    const world = togglingWorld();
    const rows: Opening[] = [{ id: 'dawn', text: 'dawn.', kind: 'action' }, { id: 'dusk', text: 'dusk.', kind: 'action', time: 'night' }];
    world.worldOverview = { ...world.worldOverview, openings: rows };
    world.locations = world.locations!.map((l) => ({ ...l, openings: [] }));
    world.entities = world.entities!.map((e) => ({ ...e, openings: [] }));
    return world;
  };
  const onDawn = async (picks: NewGamePicks, change: (game: Game) => Promise<unknown>) => {
    const game = gameOn(dayAndNight(), { random: () => 0 });
    game.start(picks);
    await game.render();
    await change(game);
    await game.send();
    return game;
  };
  const loadedIf = async (game: Game, load: boolean) => (load ? reloaded(await game.save(), dayAndNight()) : game);
  const redrawn = async (game: Game, row: string) => {
    game.actions.handleRegenerate(1);
    expect(rowId(game)).toBe(row);
    await game.send();
  };
  const logged = (game: Game, line: string) => game.playStore.get('logEntries').filter((e) => e.text.includes(line)).map((e) => e.text);

  it.each(HOWS)('keeps a switch-on whose gate the new row holds closed, and names it once in the log, %s', async (_case, load) => {
    const game = await loadedIf(await onDawn({}, (g) => g.toggle('tide', true)), load);
    await redrawn(game, 'dusk');
    expect(game.playStore.get('disabledTraitIds')).toEqual(['tide']);
    await redrawn(game, 'dawn');
    expect(game.traits()).toContain('tide');
    expect(game.playStore.get('disabledTraitIds')).toEqual([]);
    expect(logged(game, 'Tide').filter((l) => /(Acquired|Applied) trait/.test(l))).toHaveLength(1);
  });

  it.each(HOWS)('keeps a switch-on a gate turned off again before the send, %s', async (_case, load) => {
    const game = await loadedIf(await onDawn({}, async (g) => {
      await g.toggle('tide', true);
      await g.setClock(14);
    }), load);
    expect(game.playStore.get('disabledTraitIds')).toEqual(['tide']);
    await redrawn(game, 'dusk');
    // Read before page one goes out again: its send settles under whatever hour it carries.
    game.actions.handleRegenerate(1);
    expect(rowId(game)).toBe('dawn');
    expect(game.traits()).toContain('tide');
    expect(game.playStore.get('disabledTraitIds')).toEqual([]);
  });

  it.each(HOWS)('keeps a trait switched off whose gate the new row holds closed, %s', async (_case, load) => {
    const game = await loadedIf(await onDawn({ traits: ['tide'] }, (g) => g.toggle('tide', false)), load);
    await redrawn(game, 'dusk');
    // Twelve hours past a night start: the gate opens again.
    await game.setClock(12);
    expect(game.playStore.get('disabledTraitIds')).toEqual(['tide']);
  });

  /** Two default traits, one the player cannot toggle. */
  const DEFAULTS: Trait[] = [
    { id: 'bold', name: 'Bold', isDefault: true, playerToggle: true, modifiers: moves('nerve', 5) },
    { id: 'born', name: 'Born', isDefault: true, modifiers: moves('nerve', 1) },
  ];
  /** The toggling world, with those traits on Mira and on the library's Wren, whom no setup picks for. */
  const defaultsWorld = async (): Promise<World> => {
    await EntityStorageService.storeEntity({ id: WREN.id, name: WREN.name, data: { ...WREN, traits: DEFAULTS } });
    const world = togglingWorld();
    world.entities = world.entities!.map((e) => (e.id === 'mira' ? { ...e, traits: DEFAULTS } : e));
    return world;
  };
  const wren = (game: Game) => game.playStore.get('ownedTraits').wren;

  it.each(HOWS)('gives a persona switched to before the send its default traits, %s', async (_case, load) => {
    const world = await defaultsWorld();
    const before = await changedBeforeSend((game) => game.playAs(asWren), world, sentAsOdile);
    const game = await afterRegenerate(before, load, world);
    expect(wren(game)?.chosen).toEqual(['bold', 'born']);
    expect(game.nerve('wren')).toBe(86);
  });

  it.each(HOWS)('keeps a default off that the player switched off after that persona switch, %s', async (_case, load) => {
    const world = await defaultsWorld();
    const before = await changedBeforeSend(async (game) => {
      await game.playAs(asWren);
      await game.toggle('bold', false, 'wren');
    }, world, sentAsOdile);
    const game = await afterRegenerate(before, load, world);
    expect(wren(game)?.disabled).toEqual(['bold']);
    expect(game.nerve('wren')).toBe(81);
  });

  it.each(HOWS)('does not bring back a default the player removed at setup, %s', async (_case, load) => {
    const world = await defaultsWorld();
    const before = await changedBeforeSend(async () => {}, world, { ownedTraits: {} });
    const game = await afterRegenerate(before, load, world);
    expect(bold(game)?.chosen ?? []).toEqual([]);
    expect(game.nerve('mira')).toBe(40);
  });

  it('uses the start with no Opening when the drawn one left the world', async () => {
    const before = await changedBeforeSend((game) => game.toggle('steady', false));
    const drawn = before.playStore.get('drawnOpening')!.openingId;
    const world = togglingWorld();
    const without = (openings?: Opening[]) => openings?.filter((o) => o.id !== drawn);
    const edited: World = {
      ...world,
      worldOverview: { ...world.worldOverview, openings: without(world.worldOverview.openings) },
      locations: world.locations!.map((l) => ({ ...l, openings: without(l.openings) })),
      entities: world.entities!.map((e) => ({ ...e, openings: without(e.openings) })),
    };
    const game = await reloaded(await before.save(), edited);
    game.actions.handleRegenerate(1);
    await waitSoon(() => expect(game.playStore.get('fullMessageHistory')).toEqual([]));
    expect(game.playStore.get('disabledTraitIds')).toEqual(['steady']);
  });

  it.each(HOWS)('settles a stat a switch script wrote, and decides again a trait it switched without Player Can Toggle, %s', async (_case, load) => {
    const world = togglingWorld();
    world.traits = [...world.traits, { id: 'soaked', name: 'Soaked', modifiers: [] }, { id: 'salted', name: 'Salted', modifiers: [] }];
    world.scripts = [{
      id: 'onSwitch', timing: 'switch', code: 'stats.Vigor.value = 3; traits.Soaked.enabled = true; traits.Salted.enabled = false;',
    }];
    const before = await changedBeforeSend(async (game) => {
      await game.toggle('keen', true);
      // The switch run is a script of its own, so page one must not go out before it lands.
      await waitSoon(() => expect(game.vigor()).toBe(3));
    }, world, { traits: ['steady', 'salted'] });
    expect(before.vigor()).toBe(3);
    expect(before.traits()).toContain('soaked');
    expect(before.playStore.get('disabledTraitIds')).toEqual(['salted']);
    const game = await afterRegenerate(before, load, world);
    expect(game.vigor()).toBe(57);
    expect(game.traits()).toContain('keen');
    expect(game.traits()).not.toContain('soaked');
    expect(game.playStore.get('disabledTraitIds')).toEqual([]);
  });
});

/** A pier where each persona has its own start: two that play only when picked, the Custom Persona entity, one in the
 *  cast, a cast entity that cannot be a persona, and an item on the ground. */
const startsWorld = (over: Partial<World> = {}): World => {
  const item = (id: string, over: Partial<Item> = {}): Item => ({ id, name: id, modifiers: [], equipRequires: [], ...over });
  const place = (id: string, itemId: string, where: Placement['where'], over: Partial<Placement> = {}): Placement =>
    ({ id, where, quantity: 1, source: { kind: 'item', itemId }, ...over });
  const at = (id: string) => ({ kind: 'entity' as const, id });
  const openings: Opening[] = [
    { id: 'dawn', text: 'dawn {{ph:flag:world:a}}.', kind: 'action' }, { id: 'dusk', text: 'dusk {{ph:flag:world:a}}.', kind: 'action' },
  ];
  const traitsOf = (id: string): Trait[] => [
    { id: `${id}-bold`, name: `Bold ${id}`, isDefault: true, playerToggle: true, modifiers: [...moves('nerve', 5), ...moves('vigor', 1)], placeholderPins: [{ placeholderId: 'flag', value: id }] },
    { id: `${id}-born`, name: `Born ${id}`, isDefault: true, modifiers: moves('nerve', 1) },
  ];
  const mira = { ...MIRA, personaOnly: true, traits: traitsOf('mira') };
  return pierWorld({
    worldOverview: { ...pierWorld().worldOverview, openings },
    placeholders: [{ id: 'flag', name: 'Flag', values: [{ id: 'flag-plain', text: 'plain' }] }] as World['placeholders'],
    slots: [{ id: 'belt', name: 'Belt' }, { id: 'neck', name: 'Neck' }],
    bodies: [bodyFixture({ id: 'humanoid', name: 'Humanoid', entries: [{ slotId: 'belt' }, { slotId: 'neck' }] })],
    items: [
      item('lantern', { slotRule: { mode: 'either', slotIds: ['belt'] } }), item('rope'), item('charm', { slotRule: { mode: 'either', slotIds: ['neck'] } }),
      item('net'), item('pole'), item('oar', { stackable: false }), item('hook'),
    ],
    placements: [
      place('p-lantern', 'lantern', { kind: 'you' }, { equipped: true }), place('p-rope', 'rope', { kind: 'you' }, { quantity: 2 }),
      place('m-rope', 'rope', at('mira'), { quantity: 3 }), place('s-charm', 'charm', at('self'), { equipped: true }),
      place('o-net', 'net', at('odile')), place('v-pole', 'pole', at('vera')), place('f-hook', 'hook', at('ferry')),
      place('h-oar', 'oar', { kind: 'location', id: 'harbor' }),
    ],
    entities: [
      mira,
      { ...ODILE, personaOnly: true, traits: traitsOf('odile') },
      { ...person('self', 50), persona: false, customPersona: true },
      person('vera', 70),
      { ...person('ferry', 30), persona: false },
      { id: 'lookout', name: 'lookout', locations: ['harbor'], knownIn: ['harbor'], openings: [{ id: 'spy', text: 'spy {{ph:flag:world:a}}.', kind: 'action' }],
        enabledWhen: [{ all: [{ kind: 'trait', id: 'mira-bold', owner: { kind: 'entity', id: 'mira' } }] }] } as Entity,
    ],
    ...over,
  });
};
const asVera: PersonaRef = { source: 'world', entityId: 'vera' };
const asNone: PersonaRef = { source: 'none' };

/** Who holds what: items by holder, the owned traits and the owners that had their start. Ids of items left out. */
const holdings = (game: Game) => {
  const { itemInstances, ownedTraits, seededOwnerIds } = game.playStore.snapshot();
  return {
    items: itemInstances.map((c) => `${c.where.kind === 'you' ? 'you' : c.where.id}:${c.item.kind === 'item' ? c.item.itemId : ''}x${c.quantity}${c.equipped ? `@${c.equipped.slotId}` : ''}`).sort(),
    owned: Object.fromEntries(Object.entries(ownedTraits).map(([id, o]) => [id, { chosen: [...o.chosen].sort(), disabled: [...o.disabled ?? []].sort() }])),
    seeded: [...seededOwnerIds ?? []].sort(),
    nerve: Object.fromEntries(['mira', 'odile', 'self', 'vera']
      .filter((id) => id !== (game.playStore.get('personaRef') as { entityId?: string }).entityId).map((id) => [id, game.nerve(id)])),
  };
};
const itemsOn = (game: Game, holder: string) => holdings(game).items.filter((line) => line.startsWith(`${holder}:`));
const total = (game: Game, itemId: string) => game.playStore.get('itemInstances')
  .reduce((n, c) => n + (c.item.kind === 'item' && c.item.itemId === itemId ? c.quantity : 0), 0);
/** Moves one item from the player or the ground to `to`, as the Items panel writes it. */
const hand = (game: Game, itemId: string, to: ItemInstanceWhere) => game.playStore.set('itemInstances', (list) =>
  list.map((c) => (c.item.kind === 'item' && c.item.itemId === itemId ? { ...c, where: to, equipped: undefined } : c)));

describe('each persona’s start, on a page-one regenerate', () => {
  /** A game started as `first`, then switched through `then` and sent. */
  const played = async (first: PersonaRef, then: readonly PersonaRef[], before: (game: Game) => Promise<unknown> = async () => {}, picks: NewGamePicks = {}, world = startsWorld()) => {
    const game = gameOn(world);
    game.start({ persona: { ref: first }, traits: ['steady'], ownedTraits: first === asMira ? { mira: ['mira-bold', 'mira-born'] } : {}, ...picks });
    await game.render();
    await before(game);
    for (const ref of then) await game.playAs(ref);
    await game.send();
    return game;
  };
  const again = (game: Game, load: boolean, world = startsWorld()) => afterRegenerate(game, load, world);

  const chains: [string, PersonaRef, PersonaRef[]][] = [
    ['a Persona-Only start', asMira, [asOdile]],
    ['no persona, with a Custom Persona entity', asNone, [asOdile]],
    ['two switches', asMira, [asOdile, asVera]],
    ['a switch back before the send', asMira, [asOdile, asMira]],
    ['a cast persona that keeps the lantern', asVera, [asOdile]],
    ['no persona, then two switches', asNone, [asVera, asOdile]],
  ];
  describe.each(chains)('%s', (_name, first, then) => {
    it.each(HOWS)('is as the same game without the regenerate, twice over, %s', async (_case, load) => {
      const straight = await played(first, then);
      const expected = holdings(straight);
      let game = await again(straight, load);
      await game.send();
      expect(holdings(game)).toEqual(expected);
      game = await again(game, load);
      await game.send();
      expect(holdings(game)).toEqual(expected);
      await game.playAs(first);
      await straight.playAs(first);
      expect(itemsOn(game, 'you')).toEqual(itemsOn(straight, 'you'));
      expect(holdings(game).owned).toEqual(holdings(straight).owned);
    });
  });

  it.each(HOWS)('keeps a between persona’s own switch of its trait, %s', async (_case, load) => {
    const straight = await played(asMira, [], async (game) => {
      await game.playAs(asOdile);
      await game.toggle('odile-bold', false, 'odile');
      await game.playAs(asVera);
    });
    const expected = holdings(straight);
    expect(expected.owned.odile.disabled).toEqual(['odile-bold']);
    const game = await again(straight, load);
    await game.send();
    expect(holdings(game)).toEqual(expected);
  });

  it.each(HOWS)('does not bring back a default removed at setup, after the switch back, %s', async (_case, load) => {
    const straight = await played(asMira, [asOdile], undefined, { ownedTraits: { mira: ['mira-born'] } });
    const game = await again(straight, load);
    await game.send();
    await game.playAs(asMira);
    expect(holdings(game).owned.mira?.chosen ?? []).toEqual(['mira-born']);
    expect(game.nerve('mira')).toBe(41);
  });

  it.each(HOWS)('sends an item moved from the ground back there, and keeps the lantern where the switch left it, %s', async (_case, load) => {
    const straight = await played(asMira, [asOdile], async (game) => hand(game, 'oar', { kind: 'you' }));
    expect(itemsOn(straight, 'mira')).toContain('mira:oarx1');
    const game = await again(straight, load);
    expect(itemsOn(game, 'mira')).not.toContain('mira:oarx1');
    expect(itemsOn(game, 'harbor')).toContain('harbor:oarx1');
    expect(itemsOn(game, 'mira')).toEqual(itemsOn(straight, 'mira').filter((line) => !line.includes(':oar')));
    expect(itemsOn(game, 'mira')).toContain('mira:lanternx1@belt');
    expect(total(game, 'oar')).toBe(1);
    expect(total(game, 'lantern')).toBe(1);
  });

  it.each(HOWS)('sends a cast entity’s item and a moved item on a non-persona back, %s', async (_case, load) => {
    const straight = await played(asMira, [asOdile], async (game) => {
      hand(game, 'hook', { kind: 'you' });
      hand(game, 'lantern', { kind: 'entity', id: 'ferry' });
    });
    const game = await again(straight, load);
    expect(itemsOn(game, 'ferry')).toEqual(['ferry:hookx1']);
    expect(itemsOn(game, 'you')).toContain('you:lanternx1@belt');
    expect(total(game, 'hook')).toBe(1);
  });

  it.each(HOWS)('counts a stackable item the world and the persona both give once each, %s', async (_case, load) => {
    const straight = await played(asMira, [asOdile]);
    expect(total(straight, 'rope')).toBe(5);
    const game = await again(straight, load);
    expect(total(game, 'rope')).toBe(5);
    expect(itemsOn(game, 'mira')).toContain('mira:ropex5');
  });

  it.each(HOWS)('leaves a picked-up unit of a start item at its location, %s', async (_case, load) => {
    const world = startsWorld();
    world.placements = [...world.placements!, { id: 'h-rope', where: { kind: 'location', id: 'harbor' }, quantity: 1, source: { kind: 'item', itemId: 'rope' } },
      // Odile's own rope is on the player too, and is not the world's to move.
      { id: 'o-rope', where: { kind: 'entity', id: 'odile' }, quantity: 1, source: { kind: 'item', itemId: 'rope' } }];
    const straight = await played(asMira, [asOdile], async (game) => {
      // The pickup moves the harbor's rope onto the player's stack, as the Items panel writes it.
      game.playStore.set('itemInstances', (list) => list.flatMap((c) => {
        if (c.item.kind !== 'item' || c.item.itemId !== 'rope') return [c];
        return c.where.kind === 'location' ? [] : [{ ...c, quantity: c.quantity + 1 }];
      }));
    }, {}, world);
    expect(itemsOn(straight, 'mira')).toContain('mira:ropex6');
    const game = await again(straight, load, world);
    expect(itemsOn(game, 'mira')).toContain('mira:ropex5');
    expect(itemsOn(game, 'you')).toContain('you:ropex1');
    expect(itemsOn(game, 'harbor')).toContain('harbor:ropex1');
    expect(total(game, 'rope')).toBe(7);
  });

  it.each(HOWS)('settles a used unit from the setup, the persona’s own first, %s', async (_case, load) => {
    const straight = await played(asMira, [asOdile], async (game) => {
      // One rope used before the switch, as the Items panel writes it.
      game.playStore.set('itemInstances', (list) => list.map((c) =>
        (c.item.kind === 'item' && c.item.itemId === 'rope' ? { ...c, quantity: c.quantity - 1 } : c)));
    });
    expect(itemsOn(straight, 'mira')).toContain('mira:ropex4');
    const game = await again(straight, load);
    expect(itemsOn(game, 'mira')).toContain('mira:ropex4');
    expect(itemsOn(game, 'you')).toContain('you:ropex1');
    expect(total(game, 'rope')).toBe(5);
  });

  it.each(HOWS)('counts a trait of a persona page one is redrawn without, and gives its start once, %s', async (_case, load) => {
    await EntityStorageService.storeEntity({ id: WREN.id, name: WREN.name, data: WREN });
    const straight = gameOn(startsWorld());
    straight.start({ persona: { ref: asWren, libraryEntity: WREN }, traits: ['steady'] });
    await sendPageOne(straight);
    await straight.playAs(asMira);
    await EntityStorageService.deleteEntity('wren');
    straight.host.holdPersona(null);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const game = await again(straight, load);
    expect(game.playStore.get('personaRef')).toEqual(asMira);
    expect(holdings(game).owned.mira.chosen).toEqual(['mira-bold', 'mira-born']);
    expect(holdings(game).seeded).toContain('mira');
    expect(game.nerve('mira')).toBe(46);
    expect(game.vigor()).toBe(56);
    expect(game.viewStore.get('playerInput')).toContain('mira.');
    expect(itemsOn(game, 'you')).toEqual(expect.arrayContaining(['you:lanternx1@belt', 'you:ropex5']));
    expect(game.playStore.get('logEntries').map((e) => e.text)).toContain('Applied trait: Bold mira');
    expect(await listedBy(game, 8)).toContain('spy');
    const once = holdings(game).items;
    await game.playAs(asOdile);
    await game.send('I wait.');
    await game.playAs(asMira);
    await game.send('I wait more.');
    expect(holdings(game).items.filter((l) => l.includes(':rope'))).toEqual(once.filter((l) => l.includes(':rope')));
  });

  it.each([
    ['a third persona takes over', asVera, ['mira:lanternx1@belt', 'mira:ropex5']],
    ['the first persona takes over again, and has its start already', asMira, []],
  ] as const)('keeps one start each when page one’s persona left the world and %s, after a load', async (_case, next, held) => {
    const straight = await played(asMira, [asOdile]);
    await straight.playAs(next);
    const gone = startsWorld();
    gone.entities = gone.entities!.filter((e) => e.id !== 'odile');
    const game = await again(straight, true, gone);
    expect(game.playStore.get('personaRef')).toEqual(next);
    expect(itemsOn(game, 'mira')).toEqual(held);
    expect(total(game, 'rope')).toBe(5);
    expect(total(game, 'lantern')).toBe(1);
  });

  it.each(HOWS)('wears what the switch left worn, when a persona’s item shares a slot with the world’s, %s', async (_case, load) => {
    const world = startsWorld();
    world.items = world.items!.map((i) => (i.id === 'net' ? { ...i, slotRule: { mode: 'either' as const, slotIds: ['belt'] } } : i));
    world.placements = world.placements!.map((p) => (p.id === 'o-net' ? { ...p, equipped: true } : p));
    const straight = await played(asMira, [asOdile], undefined, {}, world);
    expect(holdings(straight).items).toEqual(expect.arrayContaining(['mira:lanternx1@belt', 'you:netx1@belt']));
    const expected = holdings(straight).items;
    const game = await again(straight, load, world);
    expect(holdings(game).items).toEqual(expected);
  });

  it.each(HOWS)('moves a switched-away persona’s stats with the items the setup leaves it, %s', async (_case, load) => {
    const world = startsWorld();
    world.items = world.items!.map((i) => (i.id === 'oar' ? { ...i, modifiers: moves('nerve', 7).map((row) => ({ ...row, when: 'owned' as const })) } : i));
    const straight = await played(asMira, [asOdile], async (game) => {
      await game.host.rendered();
      hand(game, 'oar', { kind: 'you' });
    }, {}, world);
    // The settle of the send gives the oar's holder its row.
    expect(straight.nerve('mira')).toBe(46 + 7);
    const game = await again(straight, load, world);
    expect(game.nerve('mira')).toBe(46);
  });

  it.each(HOWS)('keeps a switched-away persona’s trait a gate holds off, %s', async (_case, load) => {
    const world = startsWorld();
    world.entities = world.entities!.map((e) => (e.id === 'mira'
      ? { ...e, traits: e.traits!.map((t) => (t.id === 'mira-bold' ? { ...t, requires: [{ all: [{ kind: 'time' as const, dayparts: ['morning' as const] }] }] } : t)) }
      : e));
    const straight = await played(asMira, [asOdile], (game) => game.setClock(14), {}, world);
    const expected = straight.playStore.get('cascadeOffTraitIds').owners?.mira;
    expect(expected).toEqual(['mira-bold']);
    const game = await again(straight, load, world);
    expect(game.playStore.get('cascadeOffTraitIds').owners?.mira).toEqual(expected);
    expect(game.nerve('mira')).toBe(straight.nerve('mira'));
  });

  it.each(HOWS)('leaves the Custom Persona’s item on the library persona the switch left it with, %s', async (_case, load) => {
    const straight = gameOn(startsWorld());
    straight.start({ persona: { ref: asWren, libraryEntity: WREN }, traits: ['steady'] });
    await straight.render();
    await straight.playAs(asOdile);
    await straight.send();
    const expected = holdings(straight).items;
    expect(expected).toContain('wren:charmx1@neck');
    const game = await again(straight, load);
    expect(holdings(game).items).toEqual(expected);
  });

  it.each(HOWS)('leaves the Custom Persona’s item on that library persona when no persona is current, %s', async (_case, load) => {
    const straight = gameOn(startsWorld());
    straight.start({ persona: { ref: asWren, libraryEntity: WREN }, traits: ['steady'] });
    await straight.render();
    await straight.playAs(asNone);
    await straight.send();
    const expected = holdings(straight).items;
    expect(expected).toContain('wren:charmx1@neck');
    const game = await again(straight, load);
    expect(holdings(game).items).toEqual(expected);
  });

  it.each(HOWS)('leaves carried what a switched-away persona carried, when two of its start items share a slot, %s', async (_case, load) => {
    const world = startsWorld();
    world.items = world.items!.map((i) => (i.id === 'net' ? { ...i, slotRule: { mode: 'either' as const, slotIds: ['belt'] } } : i));
    world.placements = world.placements!.map((p) => (p.id === 'o-net' ? { ...p, where: { kind: 'entity', id: 'mira' }, equipped: true } : p));
    const straight = await played(asMira, [asOdile], undefined, {}, world);
    const expected = holdings(straight).items;
    expect(expected.filter((line) => line.startsWith('mira:') && line.endsWith('@belt'))).toHaveLength(1);
    const game = await again(straight, load, world);
    expect(holdings(game).items).toEqual(expected);
  });

  it('counts it the same for a world persona that left the world, after a load', async () => {
    const straight = gameOn(startsWorld());
    straight.start({ persona: { ref: asVera }, traits: ['steady'] });
    await sendPageOne(straight);
    await straight.playAs(asMira);
    const gone = startsWorld();
    gone.entities = gone.entities!.filter((e) => e.id !== 'vera');
    const game = await again(straight, true, gone);
    expect(game.playStore.get('personaRef')).toEqual(asMira);
    expect(holdings(game).owned.mira.chosen).toEqual(['mira-bold', 'mira-born']);
    expect(holdings(game).seeded).toContain('mira');
    expect(total(game, 'rope')).toBe(5);
  });
});

/** A pier whose personas each have a default trait on their own stat and the world's: one that plays only when picked, one
 *  in the cast, and the Custom Persona entity. */
const slyWorld = (sly: Partial<Trait> = {}): World => {
  const trait = (id: string): Trait =>
    ({ id: `${id}-sly`, name: 'Sly', isDefault: true, playerToggle: true, modifiers: [...moves('nerve', 7), ...moves('vigor', 3)], ...sly });
  return pierWorld({
    scripts: [], traits: [],
    entities: [
      MIRA, { ...person('odile', 40, [trait('odile')]), personaOnly: true }, person('vera', 40, [trait('vera')]),
      { ...person('self', 40, [trait('self')]), persona: false, customPersona: true },
    ],
  });
};

/** A send between two actions keeps both: an action that reverses one of the same page only undoes it. */
describe('a persona’s own stats on its first switch in play', () => {
  const startedAs = async (ref: PersonaRef, picks: NewGamePicks = {}, world = slyWorld()) => {
    const game = gameOn(world);
    game.start({ persona: { ref }, ...picks });
    await game.render();
    return game;
  };
  /** One persona's stats, traits and records, with the world's stat. */
  const stood = (game: Game, id: string) => {
    const { appliedTraitValues, ownedTraits, entityStats } = game.playStore.snapshot();
    return {
      vigor: game.vigor(), stats: entityStats[id], chosen: ownedTraits[id]?.chosen,
      records: Object.fromEntries(Object.entries(appliedTraitValues).filter(([key]) => key.startsWith(`${id}/`))),
    };
  };
  const inPlay = [['a persona that plays only when picked', asOdile, 'odile'], ['the Custom Persona entity', asNone, 'self']] as const;

  it.each(inPlay)('stand as a new game leaves them, for %s', async (_name, ref, id) => {
    const straight = await startedAs(ref, { ownedTraits: { [id]: [`${id}-sly`] } });
    expect(straight.nerve(id)).toBe(47);
    expect(Object.keys(stood(straight, id).records).sort()).toEqual([`${id}/${id}-sly`, `${id}/${id}-sly/stats`]);
    const game = await startedAs(asMira);
    await game.playAs(ref);
    expect(stood(game, id)).toEqual(stood(straight, id));
  });

  it('stand as a new game leaves them for a library persona whose stats have not joined the game yet', async () => {
    const wren = { ...WREN, traits: [{ id: 'wren-sly', name: 'Sly', isDefault: true, playerToggle: true, modifiers: [...moves('nerve', 7), ...moves('vigor', 3)] }] };
    await EntityStorageService.storeEntity({ id: wren.id, name: wren.name, data: wren });
    const game = await startedAs(asMira);
    expect(game.playStore.get('entityStats').wren).toBeUndefined();
    const before = game.vigor()!;
    await game.playAs(asWren);
    expect(game.nerve('wren')).toBe(87);
    // The Custom Persona entity joins with it.
    expect(game.nerve('self')).toBe(47);
    expect(game.vigor()).toBe(before + 6);
    await game.toggle('wren-sly', false, 'wren');
    expect(game.nerve('wren')).toBe(80);
  });

  it.each(inPlay)('return to their base when the trait is switched off, and move once on each switch back, for %s', async (_name, ref, id) => {
    const game = await startedAs(asMira);
    const vigor = game.vigor()!;
    await game.playAs(ref);
    await game.send();
    await game.toggle(`${id}-sly`, false, id);
    expect([game.nerve(id), game.vigor()]).toEqual([40, vigor]);
    await game.send();
    await game.toggle(`${id}-sly`, true, id);
    expect([game.nerve(id), game.vigor()]).toEqual([47, vigor + 3]);
  });

  it.each(inPlay)('move once however often the player switches away and back, for %s', async (_name, ref, id) => {
    const game = await startedAs(asMira);
    const vigor = game.vigor()!;
    for (let i = 0; i < 3; i++) {
      await game.playAs(ref);
      expect([game.nerve(id), game.vigor()]).toEqual([47, vigor + 3]);
      await game.send();
      await game.playAs(asMira);
      expect([game.nerve(id), game.vigor()]).toEqual([47, vigor]);
      await game.send();
    }
  });

  it('stay as the new game left them for a persona already in the cast', async () => {
    const game = await startedAs(asMira, { ownedTraits: { vera: ['vera-sly'] } });
    const before = stood(game, 'vera');
    expect(before.stats[0].value).toBe(47);
    await game.playAs(asVera);
    expect(stood(game, 'vera')).toEqual(before);
  });

  it('stand as a new game leaves them for a cast persona the world gained after the game started', async () => {
    const straight = await startedAs(asVera, { ownedTraits: { vera: ['vera-sly'] } });
    const game = await startedAs(asMira);
    game.playStore.set('seededOwnerIds', (ids) => (ids ?? []).filter((id) => id !== 'vera'));
    await game.playAs(asVera);
    expect(stood(game, 'vera')).toEqual(stood(straight, 'vera'));
  });

  it('take nothing from a trait its gate holds off', async () => {
    const game = await startedAs(asMira, {}, slyWorld({ requires: [{ all: [{ kind: 'time', dayparts: ['night'] }] }] }));
    const vigor = game.vigor();
    await game.playAs(asOdile);
    expect([game.nerve('odile'), game.vigor()]).toEqual([40, vigor]);
    expect(stood(game, 'odile').records).toEqual({});
  });

  /** A game as 3.12.0 left it after a first switch: the trait on, with no record of the persona's own stat. */
  const unrecorded = async (load: boolean) => {
    const game = await startedAs(asMira);
    await game.playAs(asOdile);
    await game.send();
    game.playStore.set('entityStats', (all) => ({ ...all, odile: all.odile.map((s) => ({ ...s, value: 40 })) }));
    game.playStore.set('appliedTraitValues', ({ 'odile/odile-sly/stats': _unwritten, ...rest }) => rest);
    return load ? reloaded(await game.save(), slyWorld()) : game;
  };

  it.each(HOWS)('lose nothing they were never given, in a save without the record, %s', async (_case, load) => {
    const game = await unrecorded(load);
    expect(game.nerve('odile')).toBe(40);
    await game.toggle('odile-sly', false, 'odile');
    expect(game.nerve('odile')).toBe(40);
    await game.send();
    await game.toggle('odile-sly', true, 'odile');
    expect(game.nerve('odile')).toBe(47);
    await game.send();
    await game.toggle('odile-sly', false, 'odile');
    expect(game.nerve('odile')).toBe(40);
  });

  it.each(HOWS)('get what they were never given once on a switch away and back, in a save without the record, %s', async (_case, load) => {
    const game = await unrecorded(load);
    for (let i = 0; i < 2; i++) {
      await game.playAs(asMira);
      await game.send();
      await game.playAs(asOdile);
      expect(game.nerve('odile')).toBe(47);
      await game.send();
    }
  });
});

describe('a persona’s raised maximum while another persona plays', () => {
  const bigTrait = (id: string): Trait => ({
    id: `${id}-big`, name: 'Big', isDefault: true, playerToggle: true,
    modifiers: [{ id: 'cap', kind: 'stat', statId: 'nerve', facet: 'max', amount: 20 }, ...moves('nerve', 15)],
  });
  const bigWorld = (): World => pierWorld({
    scripts: [], traits: [],
    entities: [
      MIRA, { ...person('odile', 95, [bigTrait('odile')]), personaOnly: true },
      { ...person('self', 95, [bigTrait('self')]), persona: false, customPersona: true },
    ],
  });
  const nerveOf = (game: Game, id: string) => {
    const { value, max } = game.playStore.get('entityStats')[id].find((s) => s.id === 'nerve')!;
    return [value, max];
  };
  const personas = [['a persona that plays only when picked', asOdile, 'odile'], ['the Custom Persona entity', asNone, 'self'], ['a library persona', asWren, 'wren']] as const;
  const cases = personas.flatMap(([name, ref, id]) => HOWS.map(([how, load]) => [name, how, ref, id, load] as const));

  it.each(cases)('keeps its points for %s, %s', async (_name, _how, ref, id, load) => {
    await EntityStorageService.storeEntity({ id: 'wren', name: 'wren', data: person('wren', 95, [bigTrait('wren')]) });
    let game = gameOn(bigWorld());
    game.start({ persona: { ref: asMira } });
    await game.render();
    await game.playAs(ref);
    expect(nerveOf(game, id)).toEqual([110, 120]);
    await game.send();
    await game.playAs(asMira);
    await game.send();
    if (load) game = await reloaded(await game.save(), bigWorld());
    expect(nerveOf(game, id)).toEqual([110, 120]);
    await game.playAs(ref);
    expect(nerveOf(game, id)).toEqual([110, 120]);
    await game.send();
    await game.toggle(`${id}-big`, false, id);
    expect(nerveOf(game, id)).toEqual([95, 100]);
  });
});
