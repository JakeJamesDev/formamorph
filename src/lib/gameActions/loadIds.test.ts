// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dueDiscoveries } from '@/lib/backgroundPassQueue/backgroundPassQueue';
import { buildDiaries } from '@/lib/diaryView';
import { createGameViewStore } from '@/lib/gameViewState';
import { encodePlaceholderToken } from '@/lib/placeholders';
import { IN_SCENE_TURNS } from '@/lib/presence';
import { sceneRowsNow } from '@/lib/sceneEntities';
import { parseTurnContent, recentParticipants } from '@/lib/turnDigest';
import { harborWorld } from '@/test/harborWorld';
import { phValues } from '@/test/placeholderValues';
import { drained, playedGame, playedGameSuite, reopened, type PlayedGame, type PlayedGameOptions } from '@/test/playedGame';
import { waitSoon } from '@/test/waitSoon';
import type { AITurnResult, BooleanWorldOption, Entity, PlayerStat, Script, World } from '@/types';
import { onceIdsFilled } from './loadIds';
import { playReadsFrom } from './playReadsFrom';

/** The character ids that a load gives the turns of an older save, and the turns and re-rolls that wait for them. The
 *  waits of the Background Pass Queue and of a story edit are in `GameViewer.loadIds.test.tsx`. */

// Every read of a page snapshot's names goes through here.
const snapshots = vi.hoisted(() => ({ read: 0, unreadable: 0 }));
vi.mock('@/lib/saveCodec', async (importOriginal) => {
  const codec = await importOriginal<typeof import('@/lib/saveCodec')>();
  return {
    ...codec,
    stateSlicesOf: (...args: Parameters<typeof codec.stateSlicesOf>) => {
      snapshots.read += 1;
      if (snapshots.read === snapshots.unreadable) throw new Error('unreadable snapshot');
      return codec.stateSlicesOf(...args);
    },
  };
});

// The fill has no input a save can hold that makes it throw, so the flag throws in its place.
const fill = vi.hoisted(() => ({ fails: false }));
vi.mock('@/lib/adoptedIds', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/adoptedIds')>();
  return {
    ...real,
    withFilledIds: (...args: Parameters<typeof real.withFilledIds>) => {
      if (fill.fails) throw new Error('no ids');
      return real.withFilledIds(...args);
    },
  };
});

playedGameSuite();

const chip = (id: string) => encodePlaceholderToken({ id, mode: 'world', placementId: `p-${id}` });
const character = (id: string, name: string, over: Partial<Entity> = {}): Entity =>
  ({ id, name, aiDescription: 'A quiet guard.', locations: ['harbor'], ...over }) as unknown as Entity;
const worldOf = (entities: Entity[], over: Partial<World> = {}): World => ({ ...harborWorld({ entities }), ...over });
/** A script that gives a character a diary line on the turn `n`. */
const diaryOn = (n: number, name: string, line: string): Script => ({
  id: `d${n}`, timing: 'after', code: `if (turn.number === ${n}) { entities[${JSON.stringify(name)}].diary(${JSON.stringify(line)}); }`,
});
/** Two names in the reply make a stranger a participant. */
const VANCE = 'Doctor Vance nods at Doctor Vance.';

let game: PlayedGame;
let narrate = '';
let saves = 0;
// Describe New Characters is off, so a stranger stays without a description until a test asks who is due.
const options: PlayedGameOptions = {
  settings: { characterDiaries: true, describeCharacters: false }, replies: { narration: () => narrate, choices: '1. Look around\n2. Wait', stats: '' },
};
beforeEach(() => { narrate = ''; snapshots.unreadable = 0; fill.fails = false; });
afterEach(() => { game.unmount(); });

function open(world: World) {
  game = playedGame(world, options);
  game.start();
}
async function turn(narration: string) {
  narrate = narration;
  await game.send('I wait.');
}
const stored = (): AITurnResult[] => game.state().fullMessageHistory
  .flatMap(({ role, content }) => (role === 'assistant' ? [parseTurnContent(content)!] : []));
const ids = () => stored().map(({ characterIds }) => characterIds);
/** Makes the turns at `places`, or all of them, the ones an older version of the app stored. */
function older(places?: number[], without: (keyof AITurnResult)[] = ['characterIds']) {
  let place = -1;
  game.playStore.set('fullMessageHistory', (history) => history.map((message) => {
    if (message.role !== 'assistant') return message;
    place += 1;
    if (places && !places.includes(place)) return message;
    const kept = Object.fromEntries(Object.entries(parseTurnContent(message.content)!).filter(([key]) => !(without as string[]).includes(key)));
    return { ...message, content: JSON.stringify(kept) };
  }));
}
/** Saves the game and opens the save in a new game over `world`. */
async function loaded(world: World) {
  // Saves of one name are told apart by random ids only.
  const record = await game.save(`Slot ${(saves += 1)}`);
  game.unmount();
  snapshots.read = 0;
  game = await reopened(record, world, options);
}

const reads = () => playReadsFrom(game.state(), game.host.play, game.host.run);
const inScene = () => recentParticipants(game.state().fullMessageHistory, IN_SCENE_TURNS, reads().participants());
const diaries = () => buildDiaries(game.state().fullMessageHistory, game.state().turnTextEdits, reads().participants())
  .map(({ name, id, entries }) => [name, id, entries.flatMap(({ scriptLines }) => scriptLines)]);
/** The place of each turn that asks for a description, with the name it asks about. */
const due = () => dueDiscoveries(game.state().fullMessageHistory, reads().allEntities().map(({ name }) => name), reads().participants())
  .map(({ turnId, name }) => [stored().findIndex((one) => one.turnId === turnId), name]);
/** Adds a character that the turn at `place` introduced. */
const introduce = (id: string, name: string, place: number) => game.playStore.set('discoveredEntities', (held) => [
  ...held, { entity: character(id, name), sourceTurnId: stored()[place].turnId! },
]);

describe('an older save', () => {
  it('gets its ids, so a later rename in the world keeps the diary and the place In Scene', async () => {
    const scripts = [diaryOn(1, 'Grumald', 'I kept my watch.')];
    open(worldOf([character('guard', 'Grumald')], { scripts }));
    await turn('Grumald lifts the lantern.');
    await turn('The wind drops.');
    older();
    expect(ids()).toEqual([undefined, undefined]);
    await loaded(worldOf([character('guard', 'Grumald')]));
    expect(ids()).toEqual([{ Grumald: 'guard' }, {}]);
    await loaded(worldOf([character('guard', 'Vexora')]));
    expect(inScene()).toEqual(['Vexora']);
    expect(diaries()).toEqual([['Vexora', 'guard', ['I kept my watch.']]]);
  });

  it('gets an id for each name of the on-screen lists, the diaries and the diary edits', async () => {
    open(worldOf([character('guard', 'Grumald'), character('baker', 'Thessaly'), character('smith', 'Odrin'), character('cook', 'Ilsa')]));
    await turn('The wind drops.');
    await turn('The wind drops.');
    const [first, second] = stored().map(({ turnId }) => turnId!);
    game.playStore.set('gameStates', ([page, ...rest]) => [{ ...page, visibleEntities: [{ name: 'Grumald', revealed: true }] }, ...rest]);
    game.playStore.set('visibleEntities', [{ name: 'Thessaly', revealed: true }]);
    game.playStore.set('turnTextEdits', { [first]: { diaries: { Odrin: { text: 'I hid the key.', source: 'player' } } } });
    game.playStore.set('fullMessageHistory', (history) => history.map((message) => (message.content.includes(second)
      ? { ...message, content: JSON.stringify({ ...parseTurnContent(message.content)!, diaries: { Ilsa: 'I burned the bread.' } }) } : message)));
    older();
    await loaded(worldOf([character('guard', 'Grumald'), character('baker', 'Thessaly'), character('smith', 'Odrin'), character('cook', 'Ilsa')]));
    expect(ids()).toEqual([{ Grumald: 'guard', Odrin: 'smith' }, { Thessaly: 'baker', Ilsa: 'cook' }]);
  });

  it('gives null to a name that matches nobody, and leaves it new on the last turn', async () => {
    open(worldOf([]));
    await turn(VANCE);
    await turn(VANCE);
    older();
    await loaded(worldOf([]));
    expect(ids()).toEqual([{ 'Doctor Vance': null }, {}]);
    expect(due()).toEqual([[1, 'Doctor Vance']]);
  });

  it('keeps the map of a turn that has one', async () => {
    open(worldOf([]));
    await turn(VANCE);
    await turn('The wind drops.');
    expect(ids()).toEqual([{}, {}]);
    await loaded(worldOf([]));
    expect(ids()).toEqual([{}, {}]);
    // An older turn without a map would get null here, and ask for nobody.
    expect(due()).toEqual([[0, 'Doctor Vance'], [1, 'Doctor Vance']]);
  });

  it('gives a map without a turn id to a turn from before turn ids, whose names still tell the old names', async () => {
    open(worldOf([character('guard', 'Grumald')]));
    await turn('Grumald lifts the lantern.');
    await turn('Grumald lifts the lantern.');
    older([0], ['characterIds', 'turnId']);
    await loaded(worldOf([character('guard', 'Grumald')]));
    expect(stored()[0]).toMatchObject({ characterIds: { Grumald: 'guard' } });
    expect(stored()[0].turnId).toBeUndefined();
    // Only the first turn still tells that the guard was Grumald.
    older([1]);
    await loaded(worldOf([character('guard', 'Vexora')]));
    expect(ids()[1]).toEqual({ Grumald: 'guard' });
  });
});

describe('a character that a script renames after the load', () => {
  it('is found by the old name in the scene and in the names Character Mentions adds', async () => {
    const pin = (n: number, name: string): Script => ({ id: `p${n}`, timing: 'before', code: `if (turn.number === ${n}) { placeholders.Who.pin("${name}"); }` });
    const world = worldOf([character('guard', chip('who'))], {
      placeholders: [{ id: 'who', name: 'Who', values: phValues(['Grumald', 'Vexora']) }], scripts: [pin(1, 'Grumald'), pin(2, 'Vexora')],
    });
    open(world);
    await turn('Grumald lifts the lantern.');
    older();
    await loaded(world);
    await turn('The wind drops.');
    expect(inScene()).toEqual(['Vexora']);
    const [first] = stored();
    const asks = dueDiscoveries(
      game.state().fullMessageHistory, ['Vexora'], reads().participants(), (turnId) => (turnId === first.turnId ? ['Captain Grumald', 'Doctor Vance'] : []),
    );
    expect(asks.map(({ turnId, name }) => [turnId, name])).toEqual([[first.turnId, 'Doctor Vance']]);
  });
});

describe('a looser match', () => {
  const lookedUp = async (narration: string, entities: Entity[], after: Entity[] = entities) => {
    open(worldOf(entities));
    await turn(narration);
    await turn('The wind drops.');
    older();
    await loaded(worldOf(after));
    return ids()[0];
  };

  it('is saved when one character has a longer form of the name', async () => {
    expect(await lookedUp('Grumald lifts the lantern.', [character('guard', 'Grumald')], [character('guard', 'Captain Grumald')])).toEqual({ Grumald: 'guard' });
  });

  it('is null when two characters have one', async () => {
    const after = [character('guard', 'Captain Grumald'), character('son', 'Grumald Stone')];
    expect(await lookedUp('Grumald lifts the lantern.', [character('guard', 'Grumald')], after)).toEqual({ Grumald: null });
  });

  it('is null for a name of everyday words, on either side', async () => {
    expect(await lookedUp('The Guard lifts the lantern.', [character('guard', 'Guard')], [character('captain', 'Guard Captain Ilsa')])).toEqual({ Guard: null });
    game.unmount();
    expect(await lookedUp('Guard Ilsa lifts the lantern.', [character('captain', 'Guard Ilsa')], [character('guard', 'Guard')])).toEqual({ 'Guard Ilsa': null });
  });
});

describe('a former name of everyday words', () => {
  it.each([
    ['renamed', [character('guard', 'Ilsa')]], ['deleted', []],
  ])('gives no answer for a longer name once its character is %s, so a new character on the last turn is due', async (_what, after) => {
    open(worldOf([character('guard', 'Guard')]));
    await turn('The Guard lifts the lantern.');
    await turn('Guard Vorn nods at Guard Vorn.');
    // The stranger took part under the longer name.
    game.playStore.set('fullMessageHistory', (history) => history.map((message, at) => (
      at === 3 ? { ...message, content: JSON.stringify({ ...parseTurnContent(message.content)!, entities: ['Guard Vorn'] }) } : message)));
    older([1]);
    await loaded(worldOf(after));
    // The guard is still on screen on the last turn.
    expect(ids()).toEqual([{ Guard: 'guard' }, { Guard: 'guard' }]);
    expect(due()).toEqual([[1, 'Guard Vorn']]);
  });
});

describe('a name that cannot get an id', () => {
  it('is null on the last turn too where two characters have it, and nobody describes it after both are renamed', async () => {
    const twins = [character('guard', 'Grumald'), character('baker', 'Grumald')];
    open(worldOf(twins));
    await turn('Grumald lifts the lantern.');
    older();
    await loaded(worldOf(twins));
    expect(ids()).toEqual([{ Grumald: null }]);
    await loaded(worldOf([character('guard', 'Vexora'), character('baker', 'Thessaly')]));
    expect(due()).toEqual([]);
  });

  it('stays out of the map where only a character of a later turn has it', async () => {
    open(worldOf([]));
    await turn(VANCE);
    await turn(VANCE);
    introduce('vance', 'Doctor Vance', 1);
    older();
    await loaded(worldOf([]));
    expect(ids()).toEqual([{}, { 'Doctor Vance': 'vance' }]);
  });
});

describe('a name that has no character by its id', () => {
  it('takes the id of a character built again under the same name, at the load itself', async () => {
    const scripts = [diaryOn(1, 'Grumald', 'I kept my watch.')];
    open(worldOf([character('guard', 'Grumald')], { scripts }));
    await turn('Grumald lifts the lantern.');
    await loaded(worldOf([character('guard-2', 'grumald')]));
    expect(ids()).toEqual([{ Grumald: 'guard-2' }]);
    await loaded(worldOf([character('guard-2', 'Vexora')]));
    expect(diaries()).toEqual([['Vexora', 'guard-2', ['I kept my watch.']]]);
  });

  it('takes the id of a character that gets the name later, after an earlier load found nobody', async () => {
    open(worldOf([character('guard', 'Grumald')], { scripts: [diaryOn(1, 'Grumald', 'I kept my watch.')] }));
    await turn('Grumald lifts the lantern.');
    await turn('The wind drops.');
    older();
    await loaded(worldOf([]));
    expect(ids()).toEqual([{ Grumald: null }, {}]);
    await loaded(worldOf([character('new', 'Grumald')]));
    expect(ids()).toEqual([{ Grumald: 'new' }, {}]);
    await loaded(worldOf([character('new', 'Vexora')]));
    expect(diaries()).toEqual([['Vexora', 'new', ['I kept my watch.']]]);
  });
});

describe('turns of an older version beside turns with maps', () => {
  const twoTurns = async () => {
    open(worldOf([character('guard', 'Grumald')]));
    await turn('Grumald lifts the lantern.');
    await turn('Grumald lifts the lantern.');
  };

  it.each([['before', 0], ['after', 1]])('get the id of a renamed character, %s them', async (_side, place) => {
    await twoTurns();
    older([place]);
    await loaded(worldOf([character('guard', 'Vexora')]));
    expect(ids()).toEqual([{ Grumald: 'guard' }, { Grumald: 'guard' }]);
    expect(inScene()).toEqual(['Vexora']);
  });

  it('get the id of a deleted character, so nobody is described for them, on the last turn either', async () => {
    await twoTurns();
    older([1]);
    await loaded(worldOf([]));
    expect(ids()).toEqual([{ Grumald: 'guard' }, { Grumald: 'guard' }]);
    expect(due()).toEqual([]);
  });

  it('give an old name to the character of the latest turn that had it', async () => {
    open(worldOf([character('guard', 'Grumald')]));
    await turn('Grumald lifts the lantern.');
    await turn('Grumald lifts the lantern.');
    await turn('Grumald lifts the lantern.');
    game.playStore.set('fullMessageHistory', (history) => history.map((message, at) => (at === 3
      ? { ...message, content: JSON.stringify({ ...parseTurnContent(message.content)!, characterIds: { Grumald: 'baker' } }) } : message)));
    older([2]);
    await loaded(worldOf([character('guard', 'Vexora'), character('baker', 'Thessaly')]));
    expect(ids()).toEqual([{ Grumald: 'guard' }, { Grumald: 'baker' }, { Grumald: 'baker' }]);
  });
});

describe('the names of a page snapshot', () => {
  const swap: BooleanWorldOption = {
    id: 'swap', name: 'Swap', type: 'boolean', shownToPlayer: true, midGame: true, default: false,
    onPins: [{ placeholderId: 'a', value: 'Vexora' }, { placeholderId: 'b', value: 'Grumald' }],
    offPins: [{ placeholderId: 'a', value: 'Grumald' }, { placeholderId: 'b', value: 'Thessaly' }],
  };
  const world = (over: Partial<World> = {}, extra: Entity[] = []) => worldOf([character('guard', chip('a')), character('baker', chip('b')), ...extra], {
    options: [swap],
    placeholders: [{ id: 'a', name: 'A', values: phValues(['Grumald', 'Vexora']) }, { id: 'b', name: 'B', values: phValues(['Thessaly', 'Grumald']) }],
    ...over,
  });
  const swapNow = () => game.playStore.set('worldOptionValues', (values) => ({ ...values, swap: true }));

  it('give the right character after an Option gave the name to another one', async () => {
    open(world());
    await turn('Grumald lifts the lantern.');
    swapNow();
    await turn('Grumald lifts the lantern.');
    older();
    await loaded(world());
    expect(ids()).toEqual([{ Grumald: 'guard' }, { Grumald: 'baker' }]);
    expect(inScene().sort()).toEqual(['Grumald', 'Vexora']);
  });

  it('go by the end of the turn, then by its send', async () => {
    open(world({ scripts: [{ id: 's', timing: 'after', code: 'options.Swap = true;' }] }));
    await turn('Grumald nods to Thessaly.');
    // The turn ended with Vexora and Grumald on it. An older version could leave a name of the send there too.
    expect(stored()[0].entities).toEqual(['Vexora', 'Grumald']);
    game.playStore.set('fullMessageHistory', (history) => history.map((message) => (message.role === 'assistant'
      ? { ...message, content: JSON.stringify({ ...parseTurnContent(message.content)!, codeDiaries: { Thessaly: ['I burned the bread.'] } }) } : message)));
    older();
    await loaded(world());
    expect(ids()).toEqual([{ Vexora: 'guard', Grumald: 'baker', Thessaly: 'baker' }]);
  });

  it('are skipped with a warning where a snapshot cannot be read, and the other turns still get their ids', async () => {
    open(world());
    await turn('Grumald lifts the lantern.');
    await turn('Grumald lifts the lantern.');
    swapNow();
    older();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    snapshots.unreadable = 1;
    await loaded(world());
    expect(warn).toHaveBeenCalledExactlyOnceWith('A page snapshot gives no names', expect.any(Error));
    expect(ids()[1]).toEqual({ Grumald: 'guard' });
  });

  it('are read once each, and not at all in a world where no name holds a placeholder', async () => {
    open(world());
    for (const _turn of [1, 2, 3]) await turn('Grumald lifts the lantern.');
    older();
    await loaded(world());
    // The end of each turn, and the state before the first.
    expect(snapshots.read).toBe(4);
    older();
    await loaded(worldOf([character('guard', 'Grumald')]));
    expect(snapshots.read).toBe(0);
    expect(ids()).toEqual([{ Grumald: 'guard' }, { Grumald: 'guard' }, { Grumald: 'guard' }]);
  });

  it('are read for a runtime character whose name holds a placeholder', async () => {
    open(worldOf([]));
    await turn(VANCE);
    introduce('vance', chip('a'), 0);
    older();
    await loaded(worldOf([]));
    expect(snapshots.read).toBeGreaterThan(0);
  });

  it('leave the on-screen list of the last turn with its characters', async () => {
    open(world());
    await turn('Grumald lifts the lantern.');
    older();
    await loaded(world());
    await loaded(worldOf([character('guard', 'Odrin')]));
    expect(sceneRowsNow(game.state().visibleEntities, stored()[0].turnId, reads().participants()).map(({ name }) => name)).toEqual(['Odrin']);
  });
});

describe('work that waits for the ids', () => {
  it('runs once when the end of the wait makes another view change', async () => {
    const viewStore = createGameViewStore();
    viewStore.set('idsPending', true);
    viewStore.subscribe(() => { if (!viewStore.get('idsPending') && !viewStore.get('landedTurns')) viewStore.set('landedTurns', 1); });
    const action = vi.fn();
    onceIdsFilled(viewStore, action);
    viewStore.set('idsPending', false);
    await drained();
    expect(action).toHaveBeenCalledOnce();
  });
});

describe('work the player starts before the loaded turns have their ids', () => {
  const nerve: PlayerStat = { id: 'nerve', name: 'Nerve', type: 'number', description: 'Courage.', min: 0, max: 100, value: 50, regen: 0, descriptors: [] };
  const guards = () => harborWorld({ entities: [character('guard', 'Grumald')], stats: [nerve] });
  /** Two turns of an older save, opened in a new game whose render waits for `release`. */
  async function held() {
    open(guards());
    await turn('Grumald lifts the lantern.');
    await turn(VANCE);
    older();
    const record = await game.save(`Slot ${(saves += 1)}`);
    game.unmount();
    let release = () => {};
    const ready = new Promise<void>((resolve) => { release = resolve; });
    game = playedGame(guards(), { ...options, beforeLoadRender: () => ready });
    await game.startLoad(record.id);
    return { release, record };
  }
  const filled = () => waitSoon(() => expect(game.viewStore.get('idsPending')).toBe(false));
  function sendOnly() {
    narrate = 'The wind drops.';
    game.viewStore.set('playerInput', 'I go on.');
    game.actions.handleSendAction();
  }

  it('sends a turn once they do, so the turn that was last keeps its new character', async () => {
    const { release } = await held();
    sendOnly();
    await drained();
    expect(game.calls('narration')).toBe(0);
    expect(ids()).toEqual([undefined, undefined]);
    release();
    await waitSoon(() => expect(stored()).toHaveLength(3));
    await game.settled();
    expect(ids().slice(0, 2)).toEqual([{ Grumald: 'guard' }, {}]);
  });

  it.each<[string, () => void, () => void]>([
    ['a roll back', () => game.actions.handleRollback(1), () => expect(stored()).toHaveLength(1)],
    ['a narration re-roll', () => game.actions.handleRegenerate(), () => expect(game.calls('narration')).toBe(1)],
    ['a choices re-roll', () => game.actions.handleRegenerateChoices(), () => expect(game.calls('choices')).toBe(1)],
    ['a stats re-roll', () => game.actions.handleRegenerateStats(), () => expect(game.calls('stats')).toBe(1)],
  ])('runs %s once they do', async (_name, act, ran) => {
    const { release } = await held();
    act();
    await drained();
    expect(stored()).toHaveLength(2);
    expect(game.sent).toEqual([]);
    release();
    await waitSoon(ran);
    await game.settled();
    expect(ids()[0]).toEqual({ Grumald: 'guard' });
  });

  it('runs one turn when the player asks for two', async () => {
    const { release } = await held();
    sendOnly();
    game.actions.handleRegenerate();
    release();
    await waitSoon(() => expect(stored()).toHaveLength(3));
    await game.settled();
    await drained();
    expect(game.calls('narration')).toBe(1);
    expect(stored()).toHaveLength(3);
  });

  it('drops it for a save that loads first, and only that save gets its ids', async () => {
    const { release, record } = await held();
    game.playStore.set('fullMessageHistory', (history) => history.slice(0, 2));
    const other = await game.save(`Slot ${(saves += 1)}`);
    await game.startLoad(record.id);
    sendOnly();
    await game.startLoad(other.id);
    release();
    await filled();
    await drained();
    expect(ids()).toEqual([{ Grumald: 'guard' }]);
    expect(game.sent).toEqual([]);
  });

  it('drops it when the game ends', async () => {
    const { release } = await held();
    sendOnly();
    game.unmount();
    release();
    await filled();
    await drained();
    expect(game.sent).toEqual([]);
  });

  it('runs it with a console error when the turns cannot get their ids', async () => {
    const { release } = await held();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    fill.fails = true;
    sendOnly();
    release();
    await waitSoon(() => expect(stored()).toHaveLength(3));
    await game.settled();
    expect(error).toHaveBeenCalledExactlyOnceWith('The loaded turns got no character ids:', expect.any(Error));
    expect(ids().slice(0, 2)).toEqual([undefined, undefined]);
  });
});
