/**
 * The probe's own small world: the authored facts that no bundled world holds. Its descriptions never repeat a
 * keyed fact, so an answer can take the fact from its field alone.
 */
import type { World } from '@/types';

/** Ids the open-item cases name. */
export const FIXTURE_IDS = {
  warmth: 'stat-warmth', stamina: 'stat-stamina',
  landing: 'loc-landing', lanternHouse: 'loc-lantern-house',
  marlo: 'ent-marlo', seaLegs: 'trait-sea-legs', nightWatcher: 'trait-night-watcher', galleyCook: 'trait-galley-cook',
  seaChill: 'effect-sea-chill', warmBroth: 'effect-warm-broth', keenEyes: 'effect-keen-eyes',
  brassKey: 'item-brass-key', flask: 'item-flask', weatherGlass: 'item-weather-glass', tarredRope: 'item-tarred-rope',
  glassReading: 'ph-glass-reading', bell: 'entry-bell',
  ferryClass: 'option-ferry-class', cabin: 'value-cabin', quickStart: 'option-quick-start', oldHand: 'value-old-hand',
  tideTurn: 'script-tide-turn', fogRoll: 'script-fog-roll',
} as const;

const ID = FIXTURE_IDS;
const chip = (id: string, placement: string) => `{{ph:${id}:world:${placement}}}`;

export const FIXTURE_WORLD: World = {
  id: 'probe-tidewater',
  worldOverview: {
    name: 'Tidewater Ferry', author: 'Probe', thumbnail: null, bgm: null, systemPrompt: '',
    description: 'A night ferry crosses a cold strait, and the people aboard each carry a secret.',
    tags: ['mystery', 'sea voyage'],
    defaultTime: 'dawn',
    weather: { allowed: ['fog', 'rain', 'storm'], defaultWeather: 'fog' },
    startPersona: { source: 'world', entityId: ID.marlo },
  },
  stats: [
    { id: ID.warmth, name: 'Warmth', type: 'number', description: 'How warm the traveler is.', min: 0, max: 100, starting: 60, regen: 0.25, regenUnit: 'days', descriptors: [] },
    { id: ID.stamina, name: 'Stamina', type: 'number', description: 'How much work the traveler can still do.', min: 0, max: 50, starting: 50, regen: 0, descriptors: [] },
  ],
  locations: [
    { id: ID.landing, name: 'Ferry Landing', isStarting: true, playerDescription: 'A wet stone quay with one lamp.', aiDescription: 'A wet stone quay where the night ferry ties up.' },
    {
      id: ID.lanternHouse, name: 'Lantern House', playerDescription: 'A squat tower above the quay.', aiDescription: 'A squat tower above the quay. Its lamp guides the ferry home.',
      unlockedWhen: [{ all: [{ kind: 'item', id: ID.brassKey, name: 'Brass Key', status: 'owned' }] }],
    },
  ],
  entities: [
    {
      id: ID.marlo, name: 'Marlo Finch', type: 'Person', persona: true, pronouns: 'they/them',
      playerDescription: 'A courier with a sealed letter.', aiDescription: 'A courier who carries a sealed letter across the strait.',
      openings: [{ id: 'opening-marlo', text: 'I step off the gangway with the letter inside my coat and look for the harbor master.', kind: 'action', self: true, time: 'evening', weather: 'storm' }],
    },
  ],
  traits: [
    { id: ID.seaLegs, name: 'Sea Legs', playerDescription: 'A rolling deck never troubles you.', aiDescription: '{{char}} keeps their balance on a rolling deck.', modifiers: [], order: 0 },
    {
      id: ID.nightWatcher, name: 'Night Watcher', playerDescription: 'You worked the late shift.', aiDescription: '{{char}} worked the late shift on the harbor wall.', order: 1,
      modifiers: [
        { id: 'row-watcher-stat', kind: 'stat', statId: ID.stamina, facet: 'max', amount: 10 },
        { id: 'row-watcher-trait', kind: 'trait', traitId: ID.seaLegs },
        { id: 'row-watcher-effect', kind: 'effect', effectId: ID.keenEyes },
        { id: 'row-watcher-body', kind: 'body', pick: { kind: 'body', id: 'body-oilskin' } },
      ],
    },
    {
      id: ID.galleyCook, name: 'Galley Cook', playerDescription: 'You feed the crew.', aiDescription: '{{char}} feeds the crew.', order: 2,
      modifiers: [{ id: 'row-cook-effect', kind: 'effect', effectId: ID.warmBroth }],
    },
  ],
  effects: [
    {
      id: ID.seaChill, name: 'Sea Chill', description: 'Cold water soaks through every layer.', duration: { kind: 'time', hours: 4 }, stackMode: 'stack', maxCopies: 3,
      modifiers: [{ id: 'row-chill', kind: 'stat', statId: ID.stamina, facet: 'regen', amount: -2 }],
    },
    {
      id: ID.warmBroth, name: 'Warm Broth', description: 'Heat spreads from the belly outward.', duration: { kind: 'time', hours: 2 },
      modifiers: [{ id: 'row-broth', kind: 'stat', statId: ID.warmth, facet: 'regen', amount: 5 }],
    },
    { id: ID.keenEyes, name: 'Keen Eyes', description: 'Small lights on the water stand out.', duration: { kind: 'permanent' }, modifiers: [] },
  ],
  slots: [{ id: 'slot-hand', name: 'Hand' }, { id: 'slot-back', name: 'Back' }],
  bodies: [
    { id: 'body-traveler', name: 'Traveler', entries: [{ slotId: 'slot-hand', capacity: 2, boxes: [] }], backdrop: { kind: 'plain' }, aspect: 1 },
    { id: 'body-oilskin', name: 'Oilskin Frame', entries: [{ slotId: 'slot-hand', capacity: 2, boxes: [] }, { slotId: 'slot-back', boxes: [] }], backdrop: { kind: 'plain' }, aspect: 1 },
  ],
  items: [
    { id: ID.brassKey, name: 'Brass Key', playerDescription: 'A small key on a loop of string.', aiDescription: 'A small brass key on a loop of tarred string.', stackable: false, modifiers: [], equipRequires: [], order: 0 },
    {
      id: ID.flask, name: 'Flask of Broth', playerDescription: 'A dented flask, still warm.', aiDescription: 'A dented flask of fish broth, still warm.', uses: 1, whenEmpty: { kind: 'gone' }, equipRequires: [], order: 1,
      modifiers: [{ id: 'row-flask', when: 'used', kind: 'effect', effectId: ID.warmBroth, duration: { kind: 'time', hours: 6 } }],
    },
    {
      id: ID.weatherGlass, name: 'Weather Glass', playerDescription: `A glass bulb of colored water. The level is ${chip(ID.glassReading, 'glass-player')}.`,
      aiDescription: `A glass bulb of colored water that sailors read before a crossing. The level is ${chip(ID.glassReading, 'glass-ai')}.`, stackable: false, modifiers: [], equipRequires: [], order: 2,
      placeholders: [{
        id: ID.glassReading, name: 'Glass Reading', roll: true,
        values: [{ id: 'glass-steady', text: 'steady' }, { id: 'glass-falling', text: 'falling fast' }, { id: 'glass-rising', text: 'rising' }],
        weights: { 'glass-steady': 2, 'glass-falling': 7, 'glass-rising': 1 },
      }],
    },
    { id: ID.tarredRope, name: 'Tarred Rope', playerDescription: 'A coil of rope.', aiDescription: 'A coil of black rope that smells of pitch.', modifiers: [], order: 3, slotRule: { mode: 'either', slotIds: ['slot-back'] },
      equipRequires: [{ all: [{ kind: 'trait', id: ID.seaLegs, name: 'Sea Legs' }] }, { all: [{ kind: 'trait', id: ID.galleyCook, name: 'Galley Cook' }] }] },
  ],
  options: [
    {
      id: ID.ferryClass, name: 'Ferry Class', type: 'choice', playerDescription: 'Where you sleep on the crossing.', shownToPlayer: true, midGame: false, default: 'value-steerage',
      values: [
        { id: 'value-steerage', name: 'Steerage' },
        {
          id: ID.cabin, name: 'Cabin',
          modifiers: [{ id: 'row-cabin', kind: 'stat', statId: ID.warmth, facet: 'max', amount: 20 }],
          placements: [{ id: 'place-cabin', where: { kind: 'you' }, quantity: 2, source: { kind: 'item', itemId: ID.flask } }],
        },
      ],
    },
    {
      id: ID.quickStart, name: 'Quick Start', type: 'preset', mode: 'snapshot', playerDescription: 'Sets the choices for you.',
      values: [{
        id: ID.oldHand, name: 'Old Hand', description: 'For players who know the crossing.',
        rows: [
          { kind: 'option', optionId: ID.ferryClass, value: ID.cabin },
          { kind: 'trait', traitId: ID.seaLegs, on: true },
          { kind: 'location', locationId: ID.landing },
        ],
      }],
    },
  ],
  scripts: [
    { id: ID.tideTurn, name: 'Tide Turn', timing: 'after', order: 2, code: 'if (clock.day > 1) {\n  memories.append("The tide turned.");\n}' },
    { id: ID.fogRoll, name: 'Fog Roll', timing: 'after', order: 1, code: 'if (clock.day > 2) {\n  memories.append("The fog rolled in.");\n}' },
  ],
  statUpdates: [],
  dictionaries: [{
    id: 'book-harbor', name: 'Harbor Talk',
    entries: [{ id: ID.bell, name: 'The Drowned Bell', key: ['bell', 'toll'], value: 'Sailors say a bell rings under the strait before a wreck.', scanDepth: 3 }],
  }],
};
