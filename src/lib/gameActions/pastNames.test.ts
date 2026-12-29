import { afterEach, describe, expect, it, vi } from 'vitest';
import { encodePlaceholderToken } from '@/lib/placeholders';
import { createPlaythroughStore, emptyPlaythrough, type PlaythroughState } from '@/lib/playthroughState';
import type { PlayWorld } from '@/lib/playReads';
import { buildStateSnapshot, openingBeforeOf } from '@/lib/saveCodec';
import { phValues } from '@/test/placeholderValues';
import type { BooleanWorldOption, ChatMessage, Entity, GameLocation, GameState, WorldOverview } from '@/types';
import { createPlayContext, type PlayInputs } from './playContext';

const harbor: GameLocation = { id: 'harbor', name: 'Harbor', isStarting: true };
const renamed: BooleanWorldOption = {
  id: 'renamed', name: 'Renamed', type: 'boolean', shownToPlayer: true, midGame: true, default: false,
  onPins: [{ placeholderId: 'who', value: 'Vexora' }], offPins: [{ placeholderId: 'who', value: 'Grumald' }],
};
const who = { id: 'who', name: 'Who', values: phValues(['Grumald', 'Vexora']) };
const guard: Entity = { id: 'guard', name: encodePlaceholderToken({ id: 'who', mode: 'world', placementId: 'p-who' }) };

const worldWith = (over: Partial<PlayWorld> = {}): PlayWorld => ({
  traits: [], traitGroups: [], locations: [harbor], connections: [], playEntities: [guard], playStats: [], statGroups: [], options: [renamed],
  items: [], worldOverview: { name: 'Test' } as WorldOverview, stats: [], worldPlaceholders: [who], placeholderGroups: [], placeholders: [who],
  placeholderOwners: new Map(), dictionaries: [], ...over,
});
const turn = (n: number): ChatMessage[] => [
  { role: 'user', content: `action ${n}` },
  { role: 'assistant', content: JSON.stringify({ narration: `narration ${n}`, turnId: `t${n}` }) },
];

const setup = (over: Partial<PlaythroughState> = {}) => {
  const store = createPlaythroughStore({ ...emptyPlaythrough(), currentLocation: harbor, fullMessageHistory: [...turn(1), ...turn(2)], ...over });
  const { play, set } = createPlayContext();
  // The reads take only these inputs; the rest stay unread.
  const inputs = (playWorld: PlayWorld) => ({
    gameData: { locations: [harbor] }, libraryPersona: { libraryPersona: null }, playWorld, playSession: { placeholders: [who], rolls: {} },
    narrationVerbatimTurns: 4, characterMentions: false, sceneSwitches: { timeContext: false, aiClock: false, startWeatherSet: false },
  }) as unknown as PlayInputs;
  set(inputs(worldWith()));
  /** The page snapshot of the store with the guard's rename `on` or off. */
  const page = (on: boolean): GameState =>
    buildStateSnapshot({ ...store.snapshot(), worldOptionValues: { renamed: on } }, { timestamp: 'then', gameplayText: '', currentPage: 1 });
  /** Finds in a cast that calls the guard Vexora and the cook Grumald. */
  const find = (name: string, turnId: string) =>
    play.past!.finder(play, store.snapshot(), [{ id: 'cook', name: 'Grumald' }, { id: 'guard', name: 'Vexora' }])(name, turnId);
  return { store, page, find, namesAt: (turnId: string) => play.past!.namesAt(play, store.snapshot(), turnId), edit: (world: PlayWorld) => set(inputs(world)) };
};

afterEach(() => { vi.restoreAllMocks(); });

describe('the names the cast had at a stored turn', () => {
  it('are the ones at its send and at its end, whatever the names are now', () => {
    const t = setup();
    t.store.set('gameStates', [t.page(false), t.page(true)]);
    expect(t.namesAt('t1')).toEqual(['Grumald']);
    expect(t.namesAt('t2')).toEqual(['Grumald', 'Vexora']);
    t.store.set('gameStates', [t.page(true), t.page(true)]);
    expect(t.namesAt('t2')).toEqual(['Vexora', 'Vexora']);
  });

  it('start page one from the state before the Opening', () => {
    const t = setup();
    t.store.set('gameStates', [t.page(true), t.page(true)]);
    t.store.set('openingRecord', (record) => ({ ...record, before: openingBeforeOf(t.page(false), null) }));
    expect(t.namesAt('t1')).toEqual(['Grumald', 'Vexora']);
  });

  it('are none for a turn the history or the snapshots do not hold', () => {
    const t = setup();
    expect(t.namesAt('t2')).toEqual([]);
    expect(t.namesAt('gone')).toEqual([]);
  });

  it('follow an edit of the world', () => {
    const t = setup();
    t.store.set('gameStates', [t.page(false), t.page(false)]);
    expect(t.namesAt('t1')).toEqual(['Grumald']);
    t.edit(worldWith({ playEntities: [guard, { id: 'cook', name: 'Thessaly' }] }));
    expect(t.namesAt('t1')).toEqual(['Grumald', 'Thessaly']);
  });

  it('skip a snapshot that cannot be read', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const t = setup();
    const broken = t.page(true);
    Object.defineProperty(broken, 'worldOptionValues', { get: () => { throw new Error('unreadable'); } });
    t.store.set('gameStates', [t.page(false), broken]);
    expect(t.namesAt('t2')).toEqual(['Grumald']);
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

describe('the present name of a character a turn stored', () => {
  it('follows the character, not whoever took the name', () => {
    const t = setup();
    t.store.set('gameStates', [t.page(false), t.page(false)]);
    expect(t.find('Grumald', 't1')).toBe('Vexora');
    expect(t.find('grumald', 't1')).toBe('Vexora');
  });

  it('reads the name at the end of the turn before the one at its send', () => {
    const t = setup();
    t.store.set('gameStates', [t.page(false), t.page(true)]);
    expect(t.find('Vexora', 't2')).toBe('Vexora');
    expect(t.find('Grumald', 't2')).toBe('Vexora');
  });

  it('is unknown for a stranger, and for a turn with no end snapshot', () => {
    const t = setup();
    t.store.set('gameStates', [t.page(false)]);
    expect(t.find('Thessaly', 't1')).toBeUndefined();
    expect(t.find('Grumald', 't2')).toBeUndefined();
    expect(t.find('Grumald', 'gone')).toBeUndefined();
  });

  it('stays as stored when the character is gone from the cast', () => {
    const t = setup();
    t.edit(worldWith({ playEntities: [guard, { id: 'smith', name: 'Odrin' }] }));
    t.store.set('gameStates', [t.page(false), t.page(false)]);
    expect(t.find('Odrin', 't1')).toBe('Odrin');
  });

  it('reads no snapshot in a world where nobody can be renamed', () => {
    const t = setup();
    t.edit(worldWith({ playEntities: [{ id: 'guard', name: 'Grumald' }] }));
    const page = t.page(false);
    const read = vi.fn(() => ({}));
    Object.defineProperty(page, 'worldOptionValues', { get: read });
    t.store.set('gameStates', [page, page]);
    expect(t.find('Grumald', 't1')).toBeUndefined();
    expect(read).not.toHaveBeenCalled();
  });
});
