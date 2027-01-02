import { namesAsStored } from '@/lib/turnParticipants';
import { describe, expect, it } from 'vitest';
import { createPlayReads, playStateOf, type PlayContext, type PlayWorld } from './playReads';
import { createPlaythroughStore, emptyPlaythrough } from './playthroughState';
import type { ChatMessage, Entity, GameLocation, ItemInstance, PersonaRef, Placeholder, PlayerStat, OwnedTraitStates, Stat, Trait } from '@/types';
import { phValues } from '@/test/placeholderValues';
import type { TurnTextEdits } from './turnTextEdits';

/** A placeholder chip the session rolled to Ada, so a test sees whether a read resolved. */
const HERO = '{{ph:hero:world:p1}}';
const hero: Placeholder = { id: 'hero', name: 'hero', values: phValues(['Ada', 'Bea']) };

const brave: Trait = { id: 'brave', name: `${HERO} the Brave`, modifiers: [] };
const calm: Trait = { id: 'calm', name: 'Calm', modifiers: [] };
const harbor: GameLocation = { id: 'harbor', name: 'Harbor', isStarting: true };
/** Pins the hero to Bea while the player stands here. */
const market: GameLocation = { id: 'market', name: 'Market', placeholderPins: [{ placeholderId: 'hero', value: 'Bea' }] };
const mira: Entity = { id: 'mira', name: HERO, locations: ['harbor'], persona: true };
/** On only while the player holds Brave. */
const guard: Entity = {
  id: 'guard', name: 'Guard', locations: ['harbor'], strangerName: 'a stranger',
  enabledWhen: [{ all: [{ kind: 'trait', id: 'brave' }] }],
};
const tam: Entity = { id: 'tam', name: 'Tam', locations: ['market'], strangerName: 'a trader' };
/** No Stranger Name, so met from the start. */
const elder: Entity = { id: 'elder', name: 'Elder', locations: ['market'] };

const world: PlayWorld = {
  traits: [brave, calm], traitGroups: [], locations: [harbor, market], connections: [],
  playEntities: [mira, guard, tam, elder], playStats: [], statGroups: [], options: [],
  items: [{ id: 'ring', name: 'Ring', modifiers: [], equipRequires: [] }], worldOverview: null,
  stats: [], worldPlaceholders: [hero], placeholderGroups: [], placeholders: [hero], placeholderOwners: new Map(), dictionaries: [],
};
const context: PlayContext = {
  participants: () => namesAsStored,
  libraryPersona: null, session: { placeholders: [hero], rolls: { world: { hero: 'Ada' } } }, verbatimTurns: 1, characterMentions: false,
  switches: { timeContext: false, aiClock: false, startWeatherSet: false },
};

const hp: PlayerStat = { id: 'hp', name: 'HP', type: 'number', value: 5, min: 0, max: 10, regen: 0, description: '', descriptors: [] };
const turn = (turnId: string, summary: string): ChatMessage[] => [
  { role: 'user', content: `act ${turnId}` },
  { role: 'assistant', content: JSON.stringify({ turnId, narration: `story ${turnId}`, summary }) },
];
const ring: ItemInstance = { id: 'i1', item: { kind: 'item', itemId: 'ring' }, where: { kind: 'entity', id: 'mira' }, quantity: 1, visibility: 'visible' };

const stored = () => ({
  ...emptyPlaythrough(),
  globalTraits: [{ ...brave, name: 'as saved' }],
  globalStats: [hp],
  currentLocation: harbor,
  personaRef: { source: 'world', entityId: 'mira' } as PersonaRef,
  itemInstances: [ring],
  fullMessageHistory: [...turn('t1', 'first memory'), ...turn('t2', 'second memory')],
  contextMemoryIds: ['t1'],
});

const reads = (over: Partial<ReturnType<typeof stored>> = {}, ctx: PlayContext = context) =>
  createPlayReads({ ...stored(), ...over }, world, ctx);

describe('the trait state', () => {
  it('refreshes chosen traits from the world, with names resolved, and carries the saved slices', () => {
    const state = reads({ disabledTraitIds: ['calm'] }).traitState();
    expect(state.traits.map((t) => t.name)).toEqual(['Ada the Brave']);
    expect(state).toMatchObject({ stats: [hp], disabledTraitIds: ['calm'], appliedValues: {}, ownedTraits: {}, entityStats: {} });
  });

  it('carries the stored stats with their names resolved', () => {
    expect(reads({ globalStats: [{ ...hp, name: `${HERO} HP` }] }).traitState().stats.map((s) => s.name)).toEqual(['Ada HP']);
  });
});

describe('the gated world', () => {
  it('holds the cast in play, resolved, with the player, the clock and the items', () => {
    const gated = reads({ startHour: 20 }).gatedWorld();
    expect(gated.entities?.map((e) => e.name)).toEqual(['Guard', 'Tam', 'Elder', 'Ada']);
    expect(gated).toMatchObject({
      persona: { source: 'world', entityId: 'mira' }, daypart: 'night', weather: 'clear', itemInstances: [ring], opening: null,
    });
  });

  it('switches off an entity whose gate fails on the stored traits', () => {
    expect(reads({ globalTraits: [calm] }).gatedWorld().entities?.map((e) => e.id)).toEqual(['tam', 'elder', 'mira']);
  });

  it('reads a draft write before it commits', () => {
    const store = createPlaythroughStore(stored());
    const draft = store.draft();
    const over = createPlayReads(playStateOf(draft, emptyPlaythrough()), world, context);
    expect(over.gatedWorld().entities?.map((e) => e.id)).toContain('guard');
    draft.set('globalTraits', [calm]);
    expect(over.gatedWorld().entities?.map((e) => e.id)).not.toContain('guard');
    expect(createPlayReads(store.snapshot(), world, context).gatedWorld().entities?.map((e) => e.id)).toContain('guard');
  });

  it('reads a Running Turn’s latest Options over those of the state it was sent from', () => {
    const latest = { diff: 'easy' };
    const ctx = { ...context, latest: () => ({ optionValues: latest }) };
    expect(reads({ worldOptionValues: { diff: 'hard' } }, ctx).gatedWorld().optionValues).toBe(latest);
    expect(reads({ worldOptionValues: { diff: 'hard' } }).gatedWorld().optionValues).toEqual({ diff: 'hard' });
  });

  it('reads a Running Turn’s latest time in gates and Skills over the state’s', () => {
    // The story starts at 08:00, so hour 2 is morning and hour 15 is night.
    const ahead = reads({ gameTime: 2 }, { ...context, latest: () => ({ clock: { elapsedHours: 15 } }) });
    expect([ahead.gatedWorld().daypart, ahead.skillPlay([]).now, ahead.skillPlay([]).gates.daypart]).toEqual(['night', 15, 'night']);
    const held = reads({ gameTime: 2 });
    expect([held.gatedWorld().daypart, held.skillPlay([]).now, held.skillPlay([]).gates.daypart]).toEqual(['morning', 2, 'morning']);
  });
});

describe('the live items', () => {
  it('reads the four item slices under their run names', () => {
    const items = reads().liveItems();
    expect(items).toMatchObject({ instances: [ring], effects: {}, modifierCopies: {}, bodies: {} });
  });
});

describe('the inventory reads', () => {
  it('hands a run the live items, the persona, the clock and the settle world, at each call', () => {
    const store = createPlaythroughStore(stored());
    const draft = store.draft();
    const at = createPlayReads(playStateOf(draft, emptyPlaythrough()), world, context).inventoryReads(() => 7);
    draft.set('gameTime', 9);
    draft.set('itemInstances', []);
    expect([at.gameTime, at.effectTime(), at.persona?.source]).toEqual([9, 7, 'world']);
    expect(at.liveItems().instances).toEqual([]);
    expect(at.liveTraits().traits.map((t) => t.id)).toEqual(['brave']);
    expect(at.settleWorldOf(at.gatedWorld()).entities?.map((e) => e.id)).toContain('mira');
    expect(at.world.entities?.map((e) => e.id)).toContain('mira');
  });
});

describe('the script memories', () => {
  it('numbers each memory and marks the ones the last turn sent', () => {
    const rows = reads().scriptMemories();
    expect(rows.map((r) => [r.id, r.text])).toEqual([['t1', 'first memory'], ['t2', 'second memory']]);
    expect(rows.map((r) => [r.turn, r.inContext])).toEqual([[1, true], [2, false]]);
    expect(reads({ contextMemoryIds: ['t2'] }).scriptMemories().map((r) => r.inContext)).toEqual([false, true]);
  });

  it('reads the player’s deletion', () => {
    const turnTextEdits: TurnTextEdits = { t2: { memory: { deleted: true, source: 'player' } } };
    const rows = reads({ turnTextEdits }).scriptMemories();
    expect(rows.map((r) => r.id)).toEqual(['t1']);
  });
});

describe('the met entities', () => {
  it('holds those met in play and those the start rule meets', () => {
    expect(reads().metIds()).toEqual(['elder']);
    expect(reads({ metEntities: ['tam'] }).metIds()).toEqual(['tam', 'elder']);
  });
});

describe('the trait reads a run takes', () => {
  const both = { globalTraits: [brave, calm], disabledTraitIds: ['calm'] };
  const held = { acquired: [calm], disabledTraitIds: [] as string[], ownedTraits: {} };

  it('lists the traits in force without the switched-off ones', () => {
    expect(reads(both).activeTraits().map((t) => t.id)).toEqual(['brave']);
    expect(reads(both).statTraits().map((t) => t.id)).toEqual(['brave']);
  });

  it('reads a saved slice’s traits in force, not the live ones', () => {
    expect(reads().inForceOn(held).map((t) => t.id)).toEqual(['calm']);
  });

  it('switches off the player’s stat while its gate fails', () => {
    const gatedStats: PlayWorld = {
      ...world, playStats: [{ id: 'hp', name: 'HP', type: 'number', enabledWhen: [{ all: [{ kind: 'trait', id: 'calm' }] }] } as Stat],
    };
    const on = (globalTraits: Trait[]) => createPlayReads({ ...stored(), globalTraits }, gatedStats, context).statEnabled();
    expect(on([brave]).hp).toBe(false);
    expect(on([calm]).hp).toBe(true);
  });

  it('gives the stat owners in the playthrough, with each entity’s gates', () => {
    const values = { tam: [hp], nobody: [hp] };
    expect(reads().entityOwnersOf(values).map((o) => o.id)).toEqual(['tam']);
    expect(reads().entityStatsOffIn()('tam').size).toBe(0);
    expect(reads().entityInForceUnder({})('tam')).toEqual([]);
  });

  it('counts the played persona among the player’s entities', () => {
    expect(reads().playedEntities().map((e) => e.id)).toEqual(['mira']);
  });

  it('drops the library persona from the library under another persona', () => {
    const lib: Entity = { id: 'lib', name: `${HERO} of the library` };
    const over = reads({ personaRef: { source: 'library', entityId: 'lib' } }, { ...context, libraryPersona: lib });
    expect(over.cast().persona?.entity.name).toBe('Ada of the library');
    expect(over.libraryIn(over.gatedWorld()).map((e) => e.id)).toEqual(['lib']);
    expect(over.libraryIn(over.gatedWorld({ source: 'none' }))).toEqual([]);
  });
});

describe('the owned trait reads', () => {
  const rows: Trait['modifiers'] = [{ id: 'swift:body', kind: 'body', pick: { kind: 'body', id: 'cat' } }];
  const swift: Trait = { id: 'swift', name: 'Swift', modifiers: rows };
  const owning: PlayWorld = { ...world, playEntities: [...world.playEntities, { id: 'gale', name: 'Gale', traits: [swift] }] };
  const at = () => createPlayReads(stored(), owning, context);

  it('gives every entity owner’s tree', () => {
    expect(at().everyOwnerTree().map((tree) => [tree.id, tree.traits.map((t) => t.id)])).toEqual([['gale', ['swift']]]);
  });

  it('records the rows each held trait applied', () => {
    const owned: OwnedTraitStates = { gale: { chosen: ['swift'] } };
    expect(at().recordOwned(owned).gale.modifiers).toEqual({ swift: rows });
  });

  it('reads the Body a chosen trait picks for the player', () => {
    const bodies = { ...stored().bodies, sourcesOn: [{ kind: 'trait' as const, ownerId: null, traitId: 'swift' }] };
    const picked = createPlayReads({ ...stored(), globalTraits: [swift], bodies }, { ...world, traits: [swift] }, context);
    expect(JSON.stringify(picked.bodyPicks())).toContain('"cat"');
    expect(JSON.stringify(reads().bodyPicks())).not.toContain('"cat"');
  });
});

describe('pins, presence and the scene', () => {
  /** A latest turn that names Tam as taking part. */
  const namingTam = (): ChatMessage[] => [
    ...turn('t1', 'first memory'),
    { role: 'user', content: 'act t2' },
    { role: 'assistant', content: JSON.stringify({ turnId: 't2', narration: 'Tam waves.', summary: 'wave', entities: ['Tam'] }) },
  ];
  const inScene = (at: ReturnType<typeof createPlayReads>) => at.presence().inScene.map(({ entity }) => entity.id);

  it('reads who is present, the scene and the pins from a draft that moves the player', () => {
    const store = createPlaythroughStore({ ...stored(), fullMessageHistory: namingTam() });
    const draft = store.draft();
    const over = createPlayReads(playStateOf(draft, emptyPlaythrough()), world, context);
    draft.set('currentLocation', market);

    expect(inScene(over)).toEqual(['tam']);
    expect(over.chipScene().presentIds).toEqual(expect.arrayContaining(['tam', 'elder']));
    expect(over.chipScene().presentIds).not.toContain('guard');
    expect(over.pinSet().world.hero).toBe('Bea');
    expect(over.chipScene().playerName).toBe('Bea');

    const committed = createPlayReads(store.snapshot(), world, context);
    expect(inScene(committed)).toEqual([]);
    expect(committed.chipScene().presentIds).toContain('guard');
    expect(committed.pinSet().world.hero).toBeUndefined();
    expect(committed.chipScene().playerName).toBe('Ada');
  });

  it('reads who was in scene before the latest turn from the story before it', () => {
    const at = reads({ fullMessageHistory: namingTam(), currentLocation: market });
    expect(inScene(at)).toEqual(['tam']);
    expect(at.inSceneBeforeTurn('market', { positions: {}, uniques: {}, generics: {}, hides: {} })).toEqual([]);
  });

  it("reads a running turn's code writes: its pins, its traits and its cast's labels", () => {
    const at = reads();
    expect(at.sceneWrites(null)).toBeNull();
    expect(at.sceneWrites(null, 3)).toEqual({ elapsed: 3 });

    const box = at.sceneWrites({
      globalStats: [hp], codePins: { hero: 'Bea' }, loreToggles: {}, mediaOverrides: {}, globalTraits: [brave], disabledTraitIds: [],
      appliedTraitValues: {}, cascadeOffTraitIds: {}, ownedTraits: {}, entityStats: {},
    }, 2);
    expect(box?.resolve?.(HERO)).toBe('Bea');
    expect(box?.activeTraits?.map((trait) => trait.id)).toEqual(['brave']);
    expect(box?.strangerLabels).toEqual({ guard: 'a stranger', tam: 'a trader' });
    expect(box?.elapsed).toBe(2);
    expect(at.chipScene().resolve(HERO)).toBe('Ada');
  });

  it('labels each unmet stranger until the player meets them', () => {
    expect(reads().strangerLabels()).toEqual({ guard: 'a stranger', tam: 'a trader' });
    expect(reads({ metEntities: ['tam'] }).strangerLabels()).toEqual({ guard: 'a stranger' });
  });

  it('pins under the values a caller passes, over the stored ones', () => {
    expect(reads().pinsFor({}, { locationId: 'market' }).world.hero).toBe('Bea');
    expect(reads().pinsFor({}).world.hero).toBeUndefined();
  });

  it('shows the clock only with Time Context on and the opening hour measured', () => {
    const clocked = { ...context, switches: { timeContext: true, aiClock: true, startWeatherSet: false } };
    expect(reads({ startHour: null, isGameStarted: false }, clocked).chipScene().time).toBeNull();
    expect(reads({ startHour: 8, gameTime: 3 }, clocked).chipScene().time).toMatchObject({ elapsed: 3 });
    expect(reads({ startHour: 8 }).chipScene().time).toBeNull();
  });

  it('lists only the stored books a run reads as in play, with the session’s rolls', () => {
    const set = reads({ runtimeDictionaries: [{ id: 'off', name: 'Off', enabled: false }, { id: 'on', name: 'On' }] as never }).statCodePlaceholders();
    expect([...(set.inPlayDictionaryIds ?? [])]).toEqual(['on']);
    expect(set.rolls).toEqual({ world: { hero: 'Ada' } });
  });
});

describe('the places a run takes', () => {
  it('stands discovered characters with the stored positions over them', () => {
    const discoveredEntities = [{ entity: { id: 'drifter', name: 'Drifter' }, locationId: 'market', sourceTurnId: 't1' }];
    const places = reads({ discoveredEntities, entityPositions: { tam: 'harbor' } });
    expect(places.standings().positions).toEqual({ drifter: 'market', tam: 'harbor' });
    expect(places.allEntities().map((e) => e.id)).toContain('drifter');
  });

  it('reads the clock and the player, and names the entities the gates switched off', () => {
    const at = reads({ globalTraits: [calm] }).positionWorld(90, 'market');
    expect(at.scene).toMatchObject({ now: 90, playerAt: 'market' });
    expect([...(at.off ?? [])]).toEqual(['guard']);
  });
});

describe('the narration reads', () => {
  it('lists who stands at a place, runtime characters included', () => {
    const at = reads({
      discoveredEntities: [{ entity: { id: 'wanderer', name: 'Wanderer', locations: ['harbor'] }, locationId: 'harbor', sourceTurnId: 't1' }],
    });
    expect(at.presentIdsAt('market').sort()).toEqual(['elder', 'tam']);
    expect(at.presentIdsAt('harbor')).toContain('wanderer');
  });

  it('tests who the player has met by the start rule and the met list', () => {
    const isMet = reads().metTest();
    expect([isMet(tam), isMet(elder)]).toEqual([false, true]);
    expect(reads().metTest(['tam'])(tam)).toBe(true);
    expect(reads({ metEntities: ['tam'] }).metIds()).toContain('tam');
  });

  it('collects the names a narration word might be other than a new character, resolved', () => {
    const { characters, terms } = reads({ playerNotes: 'Call me Skipper.' }).exclusions();
    expect(characters).toEqual(expect.arrayContaining(['Guard', 'Tam', 'Elder']));
    expect(terms).toEqual(expect.arrayContaining(['Harbor', 'Market', 'Ada the Brave', 'Calm', 'hero', 'a trader', 'Skipper']));
    expect(terms).not.toContain(HERO);
  });
});
