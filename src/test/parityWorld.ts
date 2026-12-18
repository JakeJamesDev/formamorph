/** The Lazy World Entries parity world: one of each sandbox surface, shared by the parity pins and the prelude-diet coverage test. */
import type { Currency, Dictionary, Entity, Item, Placeholder, PlayerStat, Stat, Trait } from '@/types';
import { phValues } from '@/test/placeholderValues';
import { allPlaceholders, placeholderOwners } from '@/lib/placeholderHomes';
import { codeDictionaries, sandboxDictionaries, sandboxPlaceholders } from '@/lib/statCodePlaceholders';
import type { SandboxEntity, SandboxItem, SandboxItemInstance, SandboxTrait, StatCodeRunOptions } from '@/lib/statCodeExecutor';
import { scriptMoney } from '@/lib/scriptMoney';

export const stat = (id: string, name: string, value: number): Stat =>
  ({ id, name, type: 'number', description: `${name} text`, min: 0, max: 100, value, regen: 1, descriptors: [] });
export const ph = (id: string, name: string, values: readonly string[], over: Partial<Placeholder> = {}): Placeholder =>
  ({ id, name, values: phValues(values), ...over });
export const authoredTrait = (id: string, name: string): Trait => ({ id, name, modifiers: [] });
export const sandboxTrait = (id: string, name: string, enabled: boolean, over: Partial<SandboxTrait> = {}): SandboxTrait =>
  ({ id, name, enabled, acquired: enabled, ...over });
export const instance = (id: string, where: SandboxItemInstance['where'], over: Partial<SandboxItemInstance> = {}): SandboxItemInstance =>
  ({ id, where, quantity: 1, equipped: false, slot: '', occupies: [], allowed: [], hidden: false, ...over });

export const health = stat('s-health', 'Health', 40);
export const gold = stat('s-gold', 'Gold', 7);
export const rage = stat('s-rage', 'Rage', 10);
export const stock = stat('s-stock', 'Stock', 12);

/** The authored side, which the real placeholder and dictionary builders read. */
export const world = {
  placeholders: [
    ph('mood', 'Mood', ['calm', 'tense']),
    // A value that is one chip of Shade nests Shade under Hair.
    ph('hair', 'Hair', ['{{ph:shade:world:p-shade}}']),
    ph('shade', 'Shade', ['ash', 'gold'], { ownerId: 'hair' }),
  ],
  entities: [
    { id: 'mira', name: 'Mira', persona: true, traits: [], placeholders: [ph('m-eye', 'Eye Color', ['green'])] },
    { id: 'rook', name: 'Rook', traits: [], placeholders: [ph('r-eye', 'Eye Color', ['gray']), ph('r-scar', 'Scar', ['jaw'])] },
    { id: 'tom', name: 'Old Tom', traits: [], placeholders: [] },
  ] as Entity[],
  dictionaries: [
    {
      id: 'lore', name: 'Lore', placeholders: [ph('era', 'Era', ['first'])], entries: [
        { id: 'crown', name: 'Iron Crown', key: ['crown', 'circlet'], value: 'A crown of iron.' },
        { id: 'sealed', name: 'Sealed', key: ['vault'], value: 'Hidden.', enabled: false, constant: true },
      ],
    },
    { id: 'beasts', name: 'Bestiary', enabled: false, entries: [{ id: 'wolf', name: 'Wolf', key: ['wolf'], value: 'Gray.' }] },
  ] as Dictionary[],
  items: [
    { id: 'lamp', name: 'Brass Lamp', placeholders: [ph('l-glow', 'Glow', ['dim'])], modifiers: [], equipRequires: [] },
    { id: 'wand', name: 'Wand', modifiers: [], equipRequires: [] },
  ] as Item[],
  traits: [authoredTrait('t-brave', 'Brave'), authoredTrait('t-iron', 'Iron Will')],
};

export const list = allPlaceholders(world);
export const phTree = sandboxPlaceholders({ placeholders: list, owners: placeholderOwners(world), rolls: {}, pick: (values) => values[0]?.text ?? '' });

export const mira: SandboxEntity = {
  id: 'mira', name: 'Mira', type: 'Human', pronouns: 'she/her', inScene: true, met: true, description: 'A sailor.', summary: 'Sailor.',
  aliases: ['M'], locationId: 'dock', kind: 'unique', knownIn: 'nearby',
  traits: [sandboxTrait('t-keen', 'Keen', true), sandboxTrait('t-scar', 'Scarred', false)],
  placeholders: phTree.owners.get('mira'), body: { id: null, locked: false },
};
export const rook: SandboxEntity = {
  id: 'rook', name: 'Rook', type: 'Dwarf', pronouns: 'he/him', inScene: true, met: false, description: 'A smith.', summary: 'Smith.',
  aliases: ['The Smith'], locationId: 'dock', kind: 'unique', action: 'patrol', knownIn: 'picked', knownInPlaces: ['Old Mill'],
  traits: [sandboxTrait('t-grim', 'Grim', false, { mode: 'hidden', group: 'Mood' }), sandboxTrait('t-loyal', 'Loyal', true, { playerToggle: true })],
  placeholders: phTree.owners.get('rook'), stats: { stats: [rage, stock], enabled: { 's-stock': true } },
  body: { id: 'b-hum', locked: false },
};
export const tom: SandboxEntity = {
  id: 'tom', name: 'Old Tom', type: 'Human', locationIds: ['mill'], kind: 'generic', following: false, waiting: true,
  traits: [], placeholders: phTree.owners.get('tom'),
};

export const lamp: SandboxItem = {
  id: 'lamp', name: 'Brass Lamp', placeholders: phTree.owners.get('lamp'), instances: [
    instance('c-lamp-you', { kind: 'you' }),
    instance('c-lamp-dock', { kind: 'location', id: 'dock' }, { quantity: 2, hidden: true }),
  ],
};
export const wand: SandboxItem = {
  id: 'wand', name: 'Wand', unidentifiedName: 'Stick', unidentifiedDescription: 'A plain stick.', instances: [
    instance('c-wand', { kind: 'entity', id: 'rook' }, {
      equipped: true, slot: 'Hand', occupies: ['Hand'], allowed: [{ id: 'hand', name: 'Hand' }], uses: 2, state: 'charged', unidentified: true,
    }),
  ],
};

export const BASE: StatCodeRunOptions = {
  randomSeed: [1, 2, 3, 4],
  placeholders: phTree.top,
  traits: [sandboxTrait('t-brave', 'Brave', true), sandboxTrait('t-iron', 'Iron Will', false)],
  entities: [mira, rook, tom],
  persona: mira,
  dictionaries: sandboxDictionaries(codeDictionaries(world.dictionaries, list), phTree.owners),
  items: [lamp, wand],
  places: {
    locations: [
      { id: 'dock', name: 'Dock', description: 'Wet planks.', summary: 'Planks.', starting: true,
        links: () => ({ parent: '', children: ['Old Mill'], exits: [{ name: 'Old Mill', hint: 'Uphill.', distance: 'nearby', oneWay: false }] }) },
      { id: 'mill', name: 'Old Mill', description: 'A wheel.', links: () => ({ parent: 'Dock', children: [], exits: [] }) },
    ],
    location: { id: 'dock', name: 'Dock' },
  },
  currencies: [{ id: 'coin', name: 'Coin', kind: 'name' }, { id: 'credits', name: 'Credits', kind: 'stat' }],
  bodies: [{ id: 'b-hum', name: 'Humanoid', slots: [{ name: 'Hand', capacity: 2 }] }],
};

export const COIN: Currency = { id: 'coin', name: 'Coin', backing: { kind: 'name' } };
export const CREDITS: Currency = { id: 'credits', name: 'Credits', backing: { kind: 'stat', statId: 'funds' } };
export const funds = (value: number): PlayerStat =>
  ({ id: 'funds', name: 'Funds', type: 'number', description: '', min: 0, max: 1000, value, regen: 0, descriptors: [] });
/** One run's money: Mira and Rook hold Credits as a Funds stat. */
export const money = () => scriptMoney({
  currencies: [COIN, CREDITS], items: world.items, itemNames: world.items, slots: [], placements: [], instances: [], runtimeItems: [],
  stats: { globalStats: [], entityStats: { mira: [funds(50)], rook: [funds(5)] } }, playedIds: ['mira'], statsOn: (_id, stats) => stats,
});
