// The setup-gate rows of the new-game setup table: what each setup must give, stated by hand. Enter World and a new
// game are compared to them. No stored recording.
import { bodyFixture } from '@/test/bodyFixture';
import { harborWorld } from '@/test/harborWorld';
import { oneRoutine } from '@/test/routines';
import { person, type NewGameSetup } from './setups';
import type { Entity, GameLocation, Trait, Condition, Requirement, World, WorldOverview } from '@/types';

export interface GateRow extends Omit<NewGameSetup, 'randoms'> {
  expects: {
    /** The default picks. */
    traits: string[];
    owned?: Record<string, string[]>;
    /** The starts Enter World lists. */
    opens: string[];
    /** The entities on at the start, the played one left out. */
    cast: string[];
    /** Where a new game lands when Enter World lists no start. */
    lands?: string;
    /** The start a library persona preselects once it loads; null is Random. */
    preselects?: string | null;
  };
}

const requirements = (condition: Condition): Requirement[] => [{ all: [condition] }];
const owns = (id: string, not?: true) => requirements({ kind: 'item', id, status: 'owned', ...(not && { not }) });
const youOwn = (id: string, not?: true) => requirements({ kind: 'item', id, status: 'owned', owner: { kind: 'you' }, ...(not && { not }) });
const wears = (id: string) => requirements({ kind: 'item', id, status: 'equipped' });
const has = (id: string) => requirements({ kind: 'trait', id });
const playing = (id: string, not?: true) => requirements({ kind: 'playingAs', id, ...(not && { not }) });
const during = (daypart: 'night' | 'morning') => requirements({ kind: 'time', dayparts: [daypart] });

const trait = (id: string, over: Partial<Trait> = {}): Trait => ({ id, name: id, modifiers: [], ...over });
const byDefault = (id: string, requires?: Requirement[]) => trait(id, { isDefault: true, ...(requires && { requires }) });
const start = (id: string, over: Partial<GameLocation> = {}): GameLocation => ({ id, name: id, isStarting: true, ...over });
const spot = (id: string, over: Partial<GameLocation> = {}): GameLocation => ({ id, name: id, ...over });
/** A persona whose own Start is `place`. */
const starter = (id: string, place: string): Entity => person(id, {
  persona: true, kind: 'unique', locations: undefined, routines: oneRoutine([{ id: `${id}-start`, place, weight: 1, schedule: [] }]),
});
// Fixtures hold only the fields the start reads, so the whole-type checks are cast away here.
const worldOf = (over: object, overview: Partial<WorldOverview> = {}): World => {
  const base = harborWorld();
  return { ...base, locations: [start('harbor')], ...over, worldOverview: { ...base.worldOverview, ...overview } } as World;
};

const item = (id: string, over: object = {}) => ({ id, name: id, modifiers: [], equipRequires: [], ...over });
const onYou = (itemId: string, over: object = {}) =>
  ({ id: `p-${itemId}`, where: { kind: 'you' }, quantity: 1, source: { kind: 'item', itemId }, ...over });

const keyWorld = (placements: unknown[]) => worldOf({
  locations: [start('harbor'), start('vault', { enabledWhen: owns('key') }), start('loft', { enabledWhen: owns('key', true) })],
  traits: [byDefault('bearer', owns('key')), byDefault('emptyHanded', owns('key', true))],
  // An entity's blank item owner means the entity itself, so these name the player.
  entities: [person('porter', { enabledWhen: youOwn('key') }), person('beggar', { enabledWhen: youOwn('key', true) })],
  items: [item('key')], placements,
});

/** A worn cloak opens the vault; the cloak itself needs the `strong` trait. */
const cloakWorld = (strong: boolean) => worldOf({
  locations: [start('harbor'), start('vault', { enabledWhen: wears('cloak') })],
  traits: [trait('strong', { isDefault: strong })],
  // A player wears through the played entity's Body.
  entities: [person('wearer', { persona: true, body: { kind: 'body', id: 'human' }, locations: undefined, knownIn: undefined })],
  slots: [{ id: 'back', name: 'Back' }],
  bodies: [bodyFixture({ id: 'human', name: 'Human', entries: [{ slotId: 'back' }] })],
  items: [item('cloak', { slotRule: { mode: 'either', slotIds: ['back'] }, equipRequires: has('strong') })],
  placements: [onYou('cloak', { equipped: true })],
});

const closedBy = (vault: Partial<GameLocation>, extra: GameLocation[] = []) => worldOf({
  locations: [start('harbor'), ...extra, start('vault', vault)],
  traits: [trait('key-holder')],
});

const smithWorld = worldOf({
  locations: [start('harbor'), start('vault', { enabledWhen: owns('key') })],
  entities: [person('smith', { persona: true })],
  items: [item('key')], placements: [onYou('key', { where: { kind: 'entity', id: 'smith' } })],
});

const packWorld = worldOf({
  locations: [start('harbor'), start('vault', { enabledWhen: owns('key') })],
  items: [item('key')],
  options: [{ id: 'pack', name: 'Pack', type: 'boolean', default: false, shownToPlayer: true, midGame: false, onPlacements: [onYou('key')] }],
});

const lanternStatWorld = (placements: unknown[]) => worldOf({
  locations: [start('harbor'), start('vault', { enabledWhen: has('seer') })],
  stats: [{ id: 'sight', name: 'Sight', type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [], enabledWhen: owns('lantern') }],
  traits: [byDefault('seer', requirements({ kind: 'stat', id: 'sight', operator: '>=', value: 40, unit: 'raw' }))],
  items: [item('lantern')], placements,
});

const mira = person('mira-lib', {
  name: 'Mira', persona: true, locations: [], knownIn: [], traits: [byDefault('keen', during('night')), byDefault('armed', youOwn('key'))],
});
const guest = person('odette', {
  name: 'Odette', locations: [], knownIn: [],
  traits: [byDefault('alert', requirements({ kind: 'item', id: 'key', status: 'owned', owner: { kind: 'you' } }))],
});

const packer = person('rook', {
  name: 'Rook', locations: [], knownIn: [], traits: [byDefault('packed', requirements({ kind: 'option', id: 'pack' }))],
});

/** Strength starts at 5, the Cellar is the own start of the pick, and the library persona adds 5. */
const cellarRow = (name: string, operator: '>=' | '<', preselects: string | null): GateRow => ({
  name,
  world: worldOf({
    locations: [start('harbor'), start('hill'), spot('cellar', { enabledWhen: requirements({ kind: 'stat', id: 'strength', operator, value: 8, unit: 'raw' }) })],
    stats: [{ id: 'strength', name: 'Strength', type: 'number', description: '', min: 0, max: 100, value: 5, regen: 0, descriptors: [] }],
    entities: [{ ...starter('self', 'cellar'), persona: undefined, customPersona: true }],
  }),
  picks: {
    persona: {
      ref: { source: 'library', entityId: 'brute-lib' },
      libraryEntity: person('brute-lib', {
        persona: true, locations: [], knownIn: [],
        traits: [byDefault('brawn')].map((t) => ({ ...t, modifiers: [{ id: 'brawn-strength', kind: 'stat', statId: 'strength', facet: 'value', amount: 5 }] })),
      }),
    },
  },
  expects: {
    traits: [], owned: { 'brute-lib': ['brawn'] }, opens: operator === '>=' ? ['cellar', 'harbor', 'hill'] : ['harbor', 'hill'], cast: operator === '>=' ? ['self'] : [], preselects,
  },
});

const playingWorld = (id: string) => ({ persona: { ref: { source: 'world' as const, entityId: id } } });

export const GATE_ROWS: readonly GateRow[] = [
  {
    name: 'itemOwned', world: keyWorld([onYou('key')]), picks: {},
    expects: { traits: ['bearer'], opens: ['harbor', 'vault'], cast: ['porter'] },
  },
  {
    name: 'itemMissing', world: keyWorld([]), picks: {},
    expects: { traits: ['emptyHanded'], opens: ['harbor', 'loft'], cast: ['beggar'] },
  },
  {
    name: 'wornItemRequirementMet', world: cloakWorld(true), picks: playingWorld('wearer'),
    expects: { traits: ['strong'], opens: ['harbor', 'vault'], cast: [] },
  },
  {
    name: 'wornItemRequirementNotMet', world: cloakWorld(false), picks: playingWorld('wearer'),
    expects: { traits: [], opens: ['harbor', 'vault'], cast: [] },
  },
  {
    name: 'defaultTimeOpensTrait',
    world: worldOf({
      locations: [start('harbor'), start('vault', { enabledWhen: has('owl') })],
      traits: [byDefault('owl', during('night')), byDefault('lark', during('morning'))],
    }, { defaultTime: 'night' }),
    picks: {},
    expects: { traits: ['owl'], opens: ['harbor', 'vault'], cast: [] },
  },
  {
    name: 'defaultWeatherOpensTrait',
    world: worldOf({
      locations: [start('harbor'), start('vault', { enabledWhen: has('soaked') })],
      traits: [byDefault('soaked', requirements({ kind: 'weather', kinds: ['rain'] })), byDefault('dry', requirements({ kind: 'weather', kinds: ['clear'] }))],
    }, { weather: { allowed: ['clear', 'rain'], defaultWeather: 'rain' } }),
    picks: {},
    expects: { traits: ['soaked'], opens: ['harbor', 'vault'], cast: [] },
  },
  {
    name: 'lockedStart', world: closedBy({ unlockedWhen: has('key-holder') }), picks: {},
    expects: { traits: [], opens: ['harbor'], cast: [] },
  },
  {
    name: 'offStart', world: closedBy({ enabledWhen: has('key-holder') }), picks: {},
    expects: { traits: [], opens: ['harbor'], cast: [] },
  },
  {
    name: 'startUnderLockedParent',
    world: closedBy({ parentId: 'keep' }, [spot('keep', { unlockedWhen: has('key-holder') })]), picks: {},
    expects: { traits: [], opens: ['harbor'], cast: [] },
  },
  {
    name: 'startUnderOffParent',
    world: closedBy({ parentId: 'keep' }, [spot('keep', { enabledWhen: has('key-holder') })]), picks: {},
    expects: { traits: [], opens: ['harbor'], cast: [] },
  },
  {
    name: 'everyFlaggedStartClosed',
    world: worldOf({
      locations: [spot('hall'), start('vault', { unlockedWhen: has('key-holder') }), start('loft', { enabledWhen: has('key-holder') })],
      traits: [trait('key-holder')],
    }),
    picks: {},
    expects: { traits: [], opens: [], cast: [], lands: 'hall' },
  },
  {
    // With no location open, the start draws from the flagged ones as authored.
    name: 'everyLocationClosed',
    world: worldOf({
      locations: [start('harbor', { unlockedWhen: has('key-holder') }), start('vault', { unlockedWhen: has('key-holder') })],
      traits: [trait('key-holder')],
    }),
    picks: {},
    expects: { traits: [], opens: [], cast: [], lands: 'vault' },
  },
  {
    // Enter World lists flagged starts only, so this states none although every location is open.
    name: 'noLocationFlagged',
    world: worldOf({
      locations: [spot('harbor'), spot('vault', { unlockedWhen: has('key-holder') })],
      traits: [trait('key-holder')],
    }),
    picks: {},
    expects: { traits: [], opens: [], cast: [], lands: 'harbor' },
  },
  {
    name: 'ownStartOpenOnlyToPersona',
    world: worldOf({
      locations: [start('harbor'), spot('loft', { enabledWhen: playing('scout') })],
      entities: [starter('scout', 'loft')],
    }),
    picks: playingWorld('scout'),
    expects: { traits: [], opens: ['harbor', 'loft'], cast: [] },
  },
  {
    name: 'ownStartClosedOnlyToPersona',
    world: worldOf({
      locations: [start('harbor'), spot('loft', { enabledWhen: playing('exile', true) })],
      entities: [starter('exile', 'loft')],
    }),
    picks: playingWorld('exile'),
    expects: { traits: [], opens: ['harbor'], cast: [] },
  },
  {
    name: 'personaBringsStartingItem', world: smithWorld, picks: playingWorld('smith'),
    expects: { traits: [], opens: ['harbor', 'vault'], cast: [] },
  },
  {
    name: 'personaNotPlayedKeepsItsItem', world: smithWorld, picks: {},
    expects: { traits: [], opens: ['harbor'], cast: ['smith'] },
  },
  {
    name: 'worldOptionAddsStartingItem', world: packWorld, picks: { options: { pack: true } },
    expects: { traits: [], opens: ['harbor', 'vault'], cast: [] },
  },
  {
    name: 'worldOptionOffAddsNoItem', world: packWorld, picks: { options: { pack: false } },
    expects: { traits: [], opens: ['harbor'], cast: [] },
  },
  {
    name: 'libraryPersonaGatedTrait',
    world: worldOf({ items: [item('key')], placements: [onYou('key')] }, { defaultTime: 'night' }),
    picks: { persona: { ref: { source: 'library', entityId: 'mira-lib' }, libraryEntity: mira } },
    expects: { traits: [], owned: { 'mira-lib': ['keen', 'armed'] }, opens: ['harbor'], cast: [] },
  },
  cellarRow('libraryPersonaOpensOwnStart', '>=', 'cellar'),
  cellarRow('libraryPersonaClosesOwnStart', '<', null),
  {
    name: 'addedCharacterGatedTrait',
    world: worldOf({ items: [item('key')], placements: [onYou('key')] }),
    picks: { characters: [guest] },
    expects: { traits: [], owned: { odette: ['alert'] }, opens: ['harbor'], cast: ['odette'] },
  },
  {
    name: 'addedCharacterOptionTrait',
    world: worldOf({ options: [{ id: 'pack', name: 'Pack', type: 'boolean', default: false, shownToPlayer: true, midGame: false }] }),
    picks: { characters: [packer], options: { pack: true } },
    expects: { traits: [], owned: { rook: ['packed'] }, opens: ['harbor'], cast: ['rook'] },
  },
  {
    name: 'statGateNeedsStartingItem', world: lanternStatWorld([onYou('lantern')]), picks: {},
    expects: { traits: ['seer'], opens: ['harbor', 'vault'], cast: [] },
  },
  {
    name: 'statGateWithoutItsItem', world: lanternStatWorld([]), picks: {},
    expects: { traits: [], opens: ['harbor'], cast: [] },
  },
];
