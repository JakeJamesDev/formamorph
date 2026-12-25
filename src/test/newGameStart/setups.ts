// The setups a new game is recorded under: the world, the Enter World picks and the constant random values.
// Nothing here mounts anything, so the unmounted family can run the same table.
import { bodyFixture } from '@/test/bodyFixture';
import { harborWorld } from '@/test/harborWorld';
import { oneRoutine } from '@/test/routines';
import { PLAYER_START } from '@/lib/playerStart';
import type { NewGamePicks as Picks } from '@/lib/newGamePicks';
import type {
  Dictionary, Entity, EntityRoutine, EntityStart, GameLocation, Opening, PlayerStat, ScheduleRow, Trait, TraitRequirementRow, World,
} from '@/types';

/** What Enter World hands a new game. An absent field is an absent argument, so the table writes no null. */
type NewGamePicks = { [K in keyof Picks]: NonNullable<Picks[K]> };

export interface NewGameSetup {
  /** Names the stored recording file. */
  name: string;
  world: World;
  picks: NewGamePicks;
  /** The constant `Math.random` values the setup is recorded under. */
  randoms: readonly number[];
}

const ONE = [0.5];
/** A setup whose Opening or starting location can differ by draw. */
const EVERY = [0, 0.5, 0.99];

const stat = (id: string, name: string, over: Partial<PlayerStat> = {}): PlayerStat =>
  ({ id, name, type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [], ...over });
const mood = stat('mood', 'Mood');
const trait = (id: string, over: Partial<Trait> = {}): Trait => ({ id, name: id, modifiers: [], ...over });
const moves = (id: string, amount: number, statId = 'mood') => ({ id, kind: 'stat' as const, statId, facet: 'value' as const, amount });
const action = (id: string, text: string, over: Partial<Opening> = {}): Opening => ({ id, text, kind: 'action', ...over });
const narration = (id: string, text: string, over: Partial<Opening> = {}): Opening => ({ id, text, kind: 'narration', ...over });
const place = (id: string, name: string, over: Partial<GameLocation> = {}): GameLocation => ({ id, name, ...over });
// eslint-disable-next-line formamorph/no-raw-entity-places -- an authored fixture, written as a world file holds it
export const person = (id: string, over: Partial<Entity> = {}): Entity => ({ id, name: id, locations: ['harbor'], knownIn: ['harbor'], ...over });
const wildcard = (id: string, values: string[]) =>
  ({ id, name: id, roll: true, values: values.map((text) => ({ id: `${id}-${text}`, text })) });
const chip = (id: string, at: string) => `{{ph:${id}:world:${at}}}`;
const worldOf = (over: Partial<World>): World => ({ ...harborWorld({ stats: [mood] }), ...over });
// Fixtures hold only the fields the start reads, so the whole-type checks are cast away here.
const partialWorld = (over: object): Partial<World> => over as Partial<World>;
const book = (fields: object): Dictionary => fields as Dictionary;
const ifTrait = (id: string, not?: true) => [{ all: [{ kind: 'trait' as const, id, ...(not && { not }) }] }];

const bare: NewGameSetup = { name: 'bare', world: harborWorld(), picks: {}, randoms: ONE };

const noLocations: NewGameSetup = { name: 'noLocations', world: worldOf({ locations: [] }), picks: {}, randoms: ONE };

const hard = {
  id: 'hard', name: 'Hard', type: 'boolean' as const, default: false, shownToPlayer: true, midGame: false,
  onModifiers: [moves('hard-mood', -10)],
};
const pace = {
  id: 'pace', name: 'Pace', type: 'choice' as const, default: 'slow', shownToPlayer: true, midGame: false,
  values: [{ id: 'slow', text: 'Slow' }, { id: 'fast', text: 'Fast', modifiers: [moves('fast-mood', 7)] }],
};
const picksSetup: NewGameSetup = {
  name: 'globalOwnerAndOptionPicks',
  world: worldOf(partialWorld({
    stats: [
      mood,
      stat('grit', 'Grit', { value: 1, enabledWhen: [{ all: [{ kind: 'option', id: 'hard' }] }] }),
      stat('calm', 'Calm', { value: 2, enabledWhen: ifTrait('brave') }),
      stat('dread', 'Dread', { value: 3, enabledWhen: ifTrait('brave', true) }),
    ],
    traits: [
      trait('brave', { modifiers: [moves('brave-mood', 5)] }),
      trait('steady', { requires: [{ all: [{ kind: 'option', id: 'pace', valueId: 'fast' }] }] }),
      trait('timid', { modifiers: [moves('timid-mood', -5)] }),
    ],
    options: [hard, pace],
    entities: [person('bram', {
      stats: [stat('trust', 'Trust', { value: 20 })],
      traits: [trait('open', { modifiers: [moves('open-trust', 15, 'trust')] }), trait('closed')],
    })],
  })),
  picks: { traits: ['brave', 'steady'], ownedTraits: { bram: ['open'] }, options: { hard: true, pace: 'fast' } },
  randoms: ONE,
};

const keeper = person('keeper', {
  name: 'Keeper', persona: true,
  placeholders: [wildcard('lamp', ['brass', 'tin'])],
  openings: [action('k1', `I lift a ${chip('lamp', 'k1')} lamp.`, { self: true })],
  stats: [stat('nerve', 'Nerve', { value: 30 })],
  traits: [trait('wary', { isDefault: true, modifiers: [moves('wary-nerve', 4, 'nerve')] })],
});
const worldPersona: NewGameSetup = {
  name: 'worldPersona',
  world: worldOf({ entities: [keeper] }),
  picks: { persona: { ref: { source: 'world', entityId: 'keeper' } }, ownedTraits: { keeper: ['wary'] } },
  randoms: ONE,
};

const stranger = person('mira-lib', {
  name: 'Mira', persona: true, locations: [], knownIn: [],
  placeholders: [wildcard('cloak', ['red', 'gray'])],
  openings: [action('m1', `I draw my ${chip('cloak', 'm1')} cloak close.`, { self: true })],
  stats: [stat('focus', 'Focus', { value: 40 })],
  traits: [trait('keen', { isDefault: true, modifiers: [moves('keen-focus', 3, 'focus')] })],
});
const libraryPersona: NewGameSetup = {
  name: 'libraryPersona',
  world: worldOf({ entities: [person('bram')] }),
  picks: {
    persona: { ref: { source: 'library', entityId: 'mira-lib' }, libraryEntity: stranger },
    ownedTraits: { 'mira-lib': ['keen'] },
  },
  randoms: ONE,
};

const customPersona: NewGameSetup = {
  name: 'customPersona',
  world: worldOf({
    entities: [
      person('self', {
        name: 'Self', customPersona: true, locations: [],
        stats: [stat('wits', 'Wits', { value: 12 })],
        traits: [trait('quick', { modifiers: [moves('quick-wits', 6, 'wits')] })],
      }),
      person('bram'),
    ],
  }),
  picks: { persona: { ref: { source: 'none' } }, ownedTraits: { self: ['quick'] } },
  randoms: ONE,
};

const guest = person('odette', {
  name: 'Odette', locations: [], knownIn: [],
  placeholders: [wildcard('satchel', ['leather', 'canvas'])],
  openings: [narration('od1', `Odette sets down her ${chip('satchel', 'od1')} satchel at ${chip('tide', 'od1-tide')} tide.`)],
});
const tideBook = book({ id: 'tide-book', name: 'Tides', entries: [], placeholders: [wildcard('tide', ['ebb', 'flood'])] });
const worldBook = book({ id: 'world-book', name: 'Harbor Lore', entries: [] });
const libraryContent: NewGameSetup = {
  name: 'libraryCharactersAndBooks',
  world: worldOf({
    dictionaries: [worldBook],
    entities: [person('bram', { openings: [action('b1', 'Bram waves you over.')] })],
  }),
  picks: {
    characters: [guest], dictionaries: [worldBook, tideBook],
    avatar: { bodyMorphs: { Height: 0.4 }, hairColor: '#112233', currentHairStyle: 'short', hairLength: 1 },
  },
  randoms: EVERY,
};

const itemsAndBody: NewGameSetup = {
  name: 'itemsWithEffectsAndBody',
  world: worldOf(partialWorld({
    // Item rows act on the player's own stats and traits, so a persona plays.
    entities: [person('porter', {
      persona: true, stats: [stat('mood', 'Mood', { value: 40 })], traits: [trait('wolfish')],
    })],
    slots: [{ id: 'head', name: 'Head' }, { id: 'collar', name: 'Collar' }],
    bodies: [
      bodyFixture({ id: 'human', name: 'Humanoid', entries: [{ slotId: 'head' }] }),
      bodyFixture({ id: 'wolf', name: 'Wolf', entries: [{ slotId: 'head' }, { slotId: 'collar' }] }),
    ],
    effects: [{ id: 'warm', name: 'Warm', description: '', duration: { kind: 'time', hours: 4 }, modifiers: [moves('warm-mood', 2)] }],
    items: [
      {
        id: 'pelt', name: 'Pelt', slotRule: { mode: 'either', slotIds: ['head'] }, equipRequires: [],
        modifiers: [
          { id: 'pelt-body', kind: 'body', pick: { kind: 'body', id: 'wolf' }, when: 'equipped' },
          { ...moves('pelt-mood', 3), when: 'equipped' },
        ],
      },
      {
        id: 'flask', name: 'Flask', equipRequires: [],
        modifiers: [
          { id: 'flask-warm', kind: 'effect', effectId: 'warm', when: 'firstObtain' },
          { id: 'flask-trait', kind: 'trait', traitId: 'wolfish', when: 'owned' },
          // An instant Body row writes the holder's base Body.
          { id: 'flask-body', kind: 'body', pick: { kind: 'body', id: 'wolf' }, when: 'firstObtain' },
        ],
      },
    ],
    placements: [
      { id: 'p-pelt', where: { kind: 'you' }, quantity: 1, equipped: true, source: { kind: 'item', itemId: 'pelt' } },
      { id: 'p-flask', where: { kind: 'you' }, quantity: 2, source: { kind: 'item', itemId: 'flask' } },
      { id: 'p-dock', where: { kind: 'location', id: 'harbor' }, quantity: 1, hidden: true, source: { kind: 'item', itemId: 'flask' } },
    ],
  })),
  picks: { persona: { ref: { source: 'world', entityId: 'porter' } } },
  randoms: ONE,
};

const shutWorld = (vault: Partial<GameLocation>): World => worldOf({
  locations: [place('harbor', 'Harbor', { isStarting: true }), place('vault', 'Vault', { isStarting: true, ...vault })],
  traits: [trait('key-holder')],
});
const lockedChoice: NewGameSetup = {
  name: 'chosenLocationLocked',
  world: shutWorld({ unlockedWhen: ifTrait('key-holder') }),
  picks: { locationId: 'vault' },
  randoms: ONE,
};
const offChoice: NewGameSetup = {
  name: 'chosenLocationOff',
  world: shutWorld({ enabledWhen: ifTrait('key-holder') }),
  picks: { locationId: 'vault' },
  randoms: ONE,
};
/** Every starting location closed, so the start picks among none. */
const allClosed: NewGameSetup = {
  name: 'everyStartClosed',
  world: worldOf({
    locations: [
      place('harbor', 'Harbor', { isStarting: true, unlockedWhen: ifTrait('key-holder') }),
      place('vault', 'Vault', { isStarting: true, unlockedWhen: ifTrait('key-holder') }),
    ],
    traits: [trait('key-holder')],
  }),
  picks: {},
  randoms: EVERY,
};

const openingWorld = (openings: Opening[]): World => worldOf({
  worldOverview: { ...harborWorld().worldOverview, openings },
});
const openingAction: NewGameSetup = {
  name: 'openingAction',
  world: openingWorld([action('a1', 'I step off the ferry.')]),
  picks: {},
  randoms: ONE,
};
const openingNarration: NewGameSetup = {
  name: 'openingNarration',
  world: {
    ...openingWorld([narration('n1', `The ${chip('gull', 'n1')} gull cries.`)]),
    placeholders: [wildcard('gull', ['white', 'black', 'speckled'])],
  },
  picks: {},
  randoms: ONE,
};

const rain: TraitRequirementRow[] = [{ all: [{ kind: 'weather' as const, kinds: ['rain'] }] }];
const notRain: TraitRequirementRow[] = [{ all: [{ kind: 'weather' as const, kinds: ['rain'], not: true }] }];
const night: TraitRequirementRow[] = [{ all: [{ kind: 'time' as const, dayparts: ['night'] }] }];
const keyed: TraitRequirementRow[] = [{ all: [{ kind: 'opening' as const, openings: [{ ownerId: null, openingId: 'k1' }] }] }];
const pinned = (value: string) => [{ placeholderId: 'mark', value, valueId: `mark-${value}` }];
const sayMark = (at: string) => `The ${chip('mark', at)} flag flies.`;
const conditionWorld = (over: Partial<World>): World => ({
  ...worldOf({ placeholders: [wildcard('mark', ['plain', 'gold', 'black'])], ...over }),
  worldOverview: {
    ...harborWorld().worldOverview,
    weather: { allowed: ['clear', 'rain'] },
    openings: [
      action('w1', sayMark('w1'), { weather: 'rain' }),
      narration('t1', sayMark('t1'), { time: 'night' }),
      action('k1', sayMark('k1')),
    ],
  },
});
const turnsOn: NewGameSetup = {
  name: 'openingTurnsTraitOn',
  world: conditionWorld(partialWorld({
    traits: [
      trait('soaked', { mode: 'alwaysOn', requires: rain, placeholderPins: pinned('gold'), modifiers: [moves('soaked-mood', -4)] }),
      trait('nocturnal', { mode: 'alwaysOn', requires: night, placeholderPins: pinned('black') }),
      trait('marked', { mode: 'alwaysOn', requires: keyed, placeholderPins: pinned('gold') }),
    ],
  })),
  picks: {},
  randoms: EVERY,
};
const turnsOff: NewGameSetup = {
  name: 'openingTurnsPickedTraitOff',
  world: conditionWorld({
    traits: [trait('dry', { requires: notRain, placeholderPins: pinned('gold'), modifiers: [moves('dry-mood', 8)] })],
  }),
  picks: { traits: ['dry'] },
  randoms: EVERY,
};

const owners: NewGameSetup = {
  name: 'openingOwnerEnabledRows',
  world: worldOf(partialWorld({
    traits: [trait('bell')],
    options: [hard],
    entities: [
      person('ringer', { enabledWhen: ifTrait('bell'), openings: [action('r1', 'The ringer pulls the rope.')] }),
      person('sleeper', { enabledWhen: ifTrait('bell', true), openings: [action('s1', 'The sleeper snores.')] }),
      person('warden', { enabledWhen: [{ all: [{ kind: 'option', id: 'hard' }] }], openings: [action('h1', 'The warden frowns.')] }),
      person('bram', { openings: [action('b1', 'Bram waves you over.')] }),
    ],
  })),
  picks: { traits: ['bell'], options: { hard: true } },
  randoms: EVERY,
};

const locationOpening: NewGameSetup = {
  name: 'chosenLocationOwnOpening',
  world: worldOf({
    locations: [
      place('harbor', 'Harbor', { isStarting: true }),
      place('loft', 'Loft', { isStarting: true, enabledWhen: ifTrait('climber'), openings: [action('l1', 'Dust drifts in the loft.')] }),
    ],
    traits: [trait('climber')],
  }),
  picks: { traits: ['climber'], locationId: 'loft' },
  randoms: EVERY,
};

const ungatedLocationOpening: NewGameSetup = {
  name: 'startingLocationOwnOpening',
  world: worldOf({
    locations: [place('harbor', 'Harbor', { isStarting: true, openings: [action('h1', 'Ropes creak along the quay.')] })],
  }),
  picks: {},
  randoms: ONE,
};

const actor = person('actor', {
  name: 'Actor', persona: true,
  enabledWhen: [{ all: [{ kind: 'playingAs', id: 'actor' }] }],
  openings: [action('s1', 'I take the stage.', { self: true }), action('o1', 'Actor bows to you.')],
});
const selfOpening: NewGameSetup = {
  name: 'personaSelfOpening',
  world: worldOf({ entities: [actor, person('bram', { openings: [action('b1', 'Bram waves you over.')] })] }),
  picks: { persona: { ref: { source: 'world', entityId: 'actor' } } },
  randoms: EVERY,
};

const at = (place: string, over: Partial<EntityStart> = {}): EntityStart => ({ id: `at-${place}`, place, weight: 1, schedule: [], ...over });
const evening = { start: 18 * 60, end: 6 * 60 };
const wanderAll: ScheduleRow = {
  id: 'round', time: 'allDay', action: { kind: 'wander', idle: 60, places: ['loft', 'dock', 'yard'].map((place) => ({ place, weight: 1 })) },
};
const unique = (id: string, routines: EntityRoutine[], over: Partial<Entity> = {}): Entity =>
  person(id, { kind: 'unique', locations: undefined, routines, ...over });
/** A night world whose cast is placed by rolls, Routine gates and Schedule rows. */
const castByTheStartHour: NewGameSetup = {
  name: 'castByTheStartHour',
  world: {
    ...worldOf({
      locations: [place('harbor', 'Harbor', { isStarting: true }), place('loft', 'Loft'), place('dock', 'Dock'), place('yard', 'Yard')],
      entities: [
        unique('roamer', oneRoutine([at('loft'), at('dock', { weight: 2 }), at('yard', { weight: 7 })])),
        unique('watch', [
          { id: 'by-night', name: 'By Night', requires: [{ all: [{ kind: 'time', dayparts: ['night'] }] }], starts: [at('dock')] },
          { id: 'by-day', name: 'By Day', starts: [at('harbor')] },
        ]),
        unique('patron', oneRoutine([at('loft', { schedule: [{ id: 'late', time: evening, action: { kind: 'stay', place: 'harbor' } }] })], 'anywhere')),
        unique('walker', oneRoutine([at('harbor', { schedule: [wanderAll] })], 'anywhere')),
        person('gull', {
          kind: 'generic', locations: undefined,
          routines: oneRoutine([1, 2, 3, 4].map((n) => at('harbor', { id: `gull-${n}`, schedule: [wanderAll] }))),
        }),
        unique('hound', oneRoutine([at(PLAYER_START, { beginsFollowing: true })], 'anywhere')),
      ],
      connections: ['loft', 'dock', 'yard'].map((to) => ({ id: to, a: 'harbor', b: to, aToB: {}, bToA: {} })),
    }),
    worldOverview: {
      ...harborWorld().worldOverview, defaultTime: 'night',
      openings: [action('dusk', 'Lamps come on.'), action('dawn', 'Gulls wake.', { time: 'morning' })],
    },
  },
  picks: {},
  randoms: EVERY,
};

export const NEW_GAME_SETUPS: readonly NewGameSetup[] = [
  bare, noLocations, picksSetup, worldPersona, libraryPersona, customPersona, libraryContent, itemsAndBody,
  lockedChoice, offChoice, allClosed, openingAction, openingNarration, turnsOn, turnsOff, owners, locationOpening, ungatedLocationOpening,
  selfOpening, castByTheStartHour,
];
