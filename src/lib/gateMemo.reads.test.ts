import { namesAsStored } from '@/lib/turnParticipants';
import { describe, expect, it } from 'vitest';
import { createGateMemo, type GateMemo } from './gateMemo';
import { daypartAt } from './gameClock';
import { createPlayReads, type PlayContext, type PlayState, type PlayWorld } from './playReads';
import { createPlaythroughStore, emptyPlaythrough, type PlaythroughState } from './playthroughState';
import { storeLandTarget } from './turnPipeline/landTarget';
import type { InPlayWorld } from './inPlayWorld';
import type { Entity, GameLocation, ItemInstance, PlayerStat, Trait, Condition, ValuedWorldOption } from '@/types';

const brave: Trait = { id: 'brave', name: 'Brave', modifiers: [] };
const swift: Trait = { id: 'swift', name: 'Swift', modifiers: [] };
const harbor: GameLocation = { id: 'harbor', name: 'Harbor', isStarting: true };
const market: GameLocation = { id: 'market', name: 'Market' };
const mira: Entity = { id: 'mira', name: 'Mira', locations: ['harbor'], persona: true };
const tam: Entity = {
  id: 'tam', name: 'Tam', locations: ['harbor'], persona: true, openings: [{ id: 'o1', text: 'Tam waves.', kind: 'narration' }],
};
const grit: PlayerStat = { id: 'grit', name: 'Grit', type: 'number', value: 2, min: 0, max: 10, regen: 0, description: '', descriptors: [] };
/** Owns Swift, and holds Grit. */
const gale: Entity = { id: 'gale', name: 'Gale', locations: ['harbor'], traits: [swift] };
const lit: ValuedWorldOption = { id: 'lit', name: 'Lit', type: 'boolean', shownToPlayer: true, midGame: true, default: false };
const ring: ItemInstance = { id: 'i1', item: { kind: 'item', itemId: 'ring' }, where: { kind: 'you' }, quantity: 1, visibility: 'visible' };
const hp: PlayerStat = { ...grit, id: 'hp', name: 'HP' };

const gatedBy = (condition: Condition): Entity => ({ id: 'gated', name: 'Gated', locations: ['harbor'], enabledWhen: [{ all: [condition] }] });

const worldWith = (extra: Entity[], locations: GameLocation[] = [harbor, market]): PlayWorld => ({
  traits: [brave], traitGroups: [], locations, connections: [], playEntities: [mira, tam, gale, ...extra], playStats: [],
  statGroups: [], options: [lit], items: [{ id: 'ring', name: 'Ring', modifiers: [], equipRequires: [] }], worldOverview: null, stats: [],
  worldPlaceholders: [], placeholderGroups: [], placeholders: [], placeholderOwners: new Map(), dictionaries: [],
});

const base = (): PlaythroughState => ({
  ...emptyPlaythrough(), personaRef: { source: 'world', entityId: 'mira' }, currentLocation: harbor, gameTime: 10, startHour: 8,
  globalStats: [hp], entityStats: { gale: [grit] },
});
const START_DAYPART = daypartAt(10, { startHour: 8 });

const context: PlayContext = {
  participants: () => namesAsStored,
  libraryPersona: null, session: { placeholders: [], rolls: {} }, verbatimTurns: 1, characterMentions: false,
  switches: { timeContext: false, aiClock: false, startWeatherSet: false },
};

const gatedOn = (inPlay: InPlayWorld) => inPlay.isEntityOn({ id: 'gated' });
const runtime: Entity = { id: 'stray', name: 'Stray', enabledWhen: [{ all: [{ kind: 'trait', id: 'brave' }] }] };

/** One case per state slice the gates read: a start, a write to that slice alone, and what the write flips. */
interface SliceCase<K extends keyof PlaythroughState = keyof PlaythroughState> {
  slice: K;
  over?: Partial<PlaythroughState>;
  extra?: Entity[];
  locations?: GameLocation[];
  write: (state: PlayState) => PlaythroughState[K];
  on?: (inPlay: InPlayWorld) => boolean;
}

const CASES: SliceCase[] = [
  { slice: 'globalTraits', extra: [gatedBy({ kind: 'trait', id: 'brave' })], write: () => [brave] },
  { slice: 'disabledTraitIds', over: { globalTraits: [brave] }, extra: [gatedBy({ kind: 'trait', id: 'brave' })], write: () => ['brave'] },
  {
    slice: 'ownedTraits', extra: [gatedBy({ kind: 'trait', id: 'swift', owner: { kind: 'entity', id: 'gale' } })],
    write: () => ({ gale: { chosen: ['swift'] } }),
  },
  {
    slice: 'globalStats', extra: [gatedBy({ kind: 'stat', id: 'hp', operator: '>', value: 5, unit: 'raw' })],
    write: () => [{ ...hp, value: 8 }],
  },
  {
    slice: 'entityStats', extra: [gatedBy({ kind: 'stat', id: 'grit', owner: { kind: 'entity', id: 'gale' }, operator: '>', value: 5, unit: 'raw' })],
    write: () => ({ gale: [{ ...grit, value: 8 }] }),
  },
  { slice: 'weather', extra: [gatedBy({ kind: 'weather', kinds: ['rain'] })], write: () => 'rain' },
  {
    slice: 'itemInstances', extra: [gatedBy({ kind: 'item', id: 'ring', owner: { kind: 'you' }, status: 'owned' })],
    write: () => [ring],
  },
  { slice: 'worldOptionValues', extra: [gatedBy({ kind: 'option', id: 'lit' })], write: () => ({ lit: true }) },
  { slice: 'gameTime', extra: [gatedBy({ kind: 'time', dayparts: [START_DAYPART] })], write: (state) => state.gameTime + 12 },
  { slice: 'startHour', extra: [gatedBy({ kind: 'time', dayparts: [START_DAYPART] })], write: () => 20 },
  { slice: 'personaRef', extra: [gatedBy({ kind: 'playingAs', id: 'tam' })], write: () => ({ source: 'world', entityId: 'tam' }) },
  {
    slice: 'drawnOpening', extra: [gatedBy({ kind: 'opening', openings: [{ ownerId: 'tam', openingId: 'o1' }] })],
    write: () => ({ ownerId: 'tam', openingId: 'o1' }),
  },
  {
    // A runtime character joins the gates only once discovered; its gate then fails.
    slice: 'discoveredEntities', write: () => [{ entity: runtime, sourceTurnId: 't1' }],
    on: (inPlay) => inPlay.isEntityOn(runtime),
  },
  {
    // A place switched off stays on while the player stands in it.
    slice: 'currentLocation', locations: [harbor, { ...market, enabledWhen: [{ all: [{ kind: 'trait', id: 'brave' }] }] }],
    write: () => market, on: (inPlay) => inPlay.isLocationOn('market'),
  },
];

const rainy = { all: [{ kind: 'weather' as const, kinds: ['rain' as const] }] };
const road = { id: 'road', a: 'harbor', b: 'market', aToB: {}, bToA: {} };
const listWorld = (over: Partial<PlayWorld>): PlayWorld => ({ ...worldWith([]), connections: [road], ...over });

/** One case per authored list the gates read: two worlds that differ in that list alone, and read apart. */
const LIST_CASES: { list: keyof PlayWorld; world: PlayWorld; other: unknown; state?: Partial<PlaythroughState> }[] = [
  { list: 'playEntities', world: worldWith([gatedBy({ kind: 'weather', kinds: ['rain'] })]), other: worldWith([gatedBy({ kind: 'weather', kinds: ['clear'] })]).playEntities },
  { list: 'locations', world: listWorld({}), other: [harbor, { ...market, enabledWhen: [rainy] }] },
  { list: 'connections', world: listWorld({}), other: [] },
  {
    // A held trait takes its group from the world's list.
    list: 'traits', world: { ...worldWith([gatedBy({ kind: 'group', id: 'g' })]), traitGroups: [{ id: 'g', name: 'G', parentId: null }] },
    other: [{ ...brave, groupId: 'g' }], state: { globalTraits: [brave] },
  },
  {
    list: 'traitGroups', world: { ...worldWith([gatedBy({ kind: 'group', id: 'g' })]), traits: [{ ...brave, groupId: 'g' }] },
    other: [{ id: 'g', name: 'G', parentId: null }], state: { globalTraits: [{ ...brave, groupId: 'g' }] },
  },
  {
    list: 'items', world: worldWith([gatedBy({ kind: 'item', id: 'ring', owner: { kind: 'you' }, status: 'owned' })]), other: [],
    state: { itemInstances: [ring] },
  },
  { list: 'options', world: worldWith([gatedBy({ kind: 'option', id: 'lit' })]), other: [{ ...lit, default: true }] },
  { list: 'playStats', world: listWorld({}), other: [{ ...hp, enabledWhen: [rainy] }] },
  {
    list: 'worldOverview', world: worldWith([gatedBy({ kind: 'opening', openings: [{ ownerId: null, openingId: 'w1' }] })]),
    other: { openings: [{ id: 'w1', text: 'It begins.', kind: 'narration' }] }, state: { drawnOpening: { ownerId: null, openingId: 'w1' } },
  },
];

describe('the gate memo under a land step', () => {
  it.each(CASES)('shows a draft write to $slice at the next gate read', ({ slice, over, extra = [], locations, write, on = gatedOn }) => {
    const world = worldWith(extra, locations);
    const store = createPlaythroughStore({ ...base(), ...over });
    const gates = createGateMemo();
    const read = (state: PlayState) => on(createPlayReads(state, world, { ...context, gates }).inPlay());
    const plain = (state: PlayState) => on(createPlayReads(state, world, context).inPlay());
    const before = read(store.snapshot());
    expect(plain(store.snapshot())).toBe(before);
    storeLandTarget(store).land((step) => {
      expect(read(step.state)).toBe(before);
      step.set(slice, write(step.state) as never);
      expect(plain(step.state)).toBe(!before);
      expect(read(step.state)).toBe(!before);
    });
    expect(read(store.snapshot())).toBe(!before);
  });

  it.each(LIST_CASES)('reads a world whose $list differ apart', ({ list, world, other, state: over }) => {
    const gates = createGateMemo();
    const state = { ...base(), ...over };
    const shape = (w: PlayWorld, memo?: GateMemo) => {
      const inPlay = createPlayReads(state, w, { ...context, gates: memo }).inPlay();
      return { off: [...inPlay.offEntityIds], places: inPlay.locations.map((l) => l.id), roads: inPlay.connections.length, stats: JSON.stringify(inPlay.offStats, (_, v: unknown) => (v instanceof Set ? [...v] : v)) };
    };
    const changed: PlayWorld = { ...world, [list]: other };
    expect(shape(world, gates)).toEqual(shape(world));
    expect(shape(changed, gates)).toEqual(shape(changed));
    expect(shape(changed)).not.toEqual(shape(world));
  });

  it('reads another library persona apart', () => {
    const gates = createGateMemo();
    const state = { ...base(), personaRef: { source: 'library' as const, entityId: 'lib' }, ownedTraits: { lib: { chosen: ['swift'] } } };
    const world = worldWith([gatedBy({ kind: 'trait', id: 'swift', owner: { kind: 'you' } })]);
    // One library persona, loaded with and without the trait it holds.
    const lib = (traits: Trait[]): Entity => ({ id: 'lib', name: 'Lib', persona: true, traits });
    const on = (persona: Entity, memo = gates) => gatedOn(createPlayReads(state, world, { ...context, libraryPersona: persona, gates: memo }).inPlay());
    const other = lib([]);
    const own = lib([swift]);
    expect([on(other), on(own)]).toEqual([on(other, undefined), on(own, undefined)]);
    expect(on(other, undefined)).not.toBe(on(own, undefined));
  });
});
