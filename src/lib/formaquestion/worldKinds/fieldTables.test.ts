// The pages that field tables render: the exact text of a filled stat and item, and the rules every table keeps.
import { describe, expect, it } from 'vitest';
import type { Item, ItemModifierRow, ItemWhenEmpty, Stat, TraitRequirementRow } from '@/types';
import { buildWorldIndex } from '../worldIndex';
import { printedFields, type FieldTable } from './fieldTable';
import { ITEM_FIELDS } from './itemFields';
import { isSkip } from './skips';
import { STAT_FIELDS } from './statFields';
import type { WorldIndexInput } from './worldLists';

const CONDITION: TraitRequirementRow[] = [{ all: [{ kind: 'trait', id: 'brave' }] }];

// Every field is set, so a new field on the type fails typecheck here too.
const STAT: Required<Stat> = {
  id: 'grit', name: 'Grit', type: 'number', description: 'How long you hold on.', min: 0, max: 80, starting: 40, value: 55, regen: 2, regenUnit: 'days',
  descriptors: [{ id: 'd1', threshold: 0, description: 'Shaking.' }, { id: 'd2', threshold: 50, description: 'Steady.' }],
  thresholdUnit: 'percent', scripts: [{ id: 's1', name: 'Brace', timing: 'before', code: 'return 1;', order: 0 }],
  morphBindings: [{ name: 'Fat', by: 0.5 }], colorBindings: [{ channel: 'skin', color: '#ff0000' }], enabledWhen: CONDITION, hidden: true,
  noIncrease: true, noIncreaseMax: true, noDecrease: true, noDecreaseMax: true, groupId: 'body', order: 3,
};

const ROWS: ItemModifierRow[] = [
  { id: 'm1', kind: 'stat', when: 'equipped', statId: 'grit', facet: 'value', amount: 5 },
  { id: 'm2', kind: 'stat', when: 'used', statId: 'grit', facet: 'regen', amount: -2, regenUnit: 'days', duration: { kind: 'time', hours: 8 } },
  { id: 'm3', kind: 'trait', when: 'firstObtain', traitId: 'brave', duration: { kind: 'time', hours: 1 } },
  { id: 'm4', kind: 'effect', when: 'used', effectId: 'venom', power: 2, duration: { kind: 'permanent' } },
  { id: 'm5', kind: 'body', when: 'owned', pick: { kind: 'body', id: 'tall' } },
  { id: 'm6', kind: 'body', when: 'owned', pick: { kind: 'none' } },
  { id: 'm7', kind: 'body', when: 'owned' },
];

const ITEM: Required<Item> = {
  id: 'blade', name: 'Fen Blade', playerDescription: 'A blade that hums.', aiDescription: 'It hums near water.', aiSummary: 'A humming blade.',
  unidentifiedName: 'Old Blade', unidentifiedDescription: 'A dull blade.', images: [{ data: 'data:,p', requires: CONDITION }], imageTags: 'sword', icon: 'sword',
  placeholders: [{ id: 'rune', name: 'Rune', values: [{ id: 'v1', text: 'Tide' }] }],
  value: 10, currencyId: 'goats', stackable: true, uses: 1, whenEmpty: { kind: 'changesState', state: 'spent' }, state: 'sealed', bound: true,
  slotRule: { mode: 'either', slotIds: ['hand'] }, modifiers: ROWS, equipRequires: CONDITION,
  scripts: [{ id: 's2', name: 'Swing', timing: 'used', code: 'hum();' }, { id: 's3', timing: 'equipped', code: 'grip();' }], groupId: 'arms', order: 2,
};

const world = (patch: Partial<WorldIndexInput> = {}): WorldIndexInput => ({
  worldOverview: { name: 'Sedge', description: '', author: '', thumbnail: null, bgm: null, systemPrompt: '', tags: [] },
  stats: [STAT], statGroups: [{ id: 'body', name: 'Body', parentId: null }], locations: [], entities: [], traits: [{ id: 'brave', name: 'Brave', modifiers: [] }], dictionaries: [], items: [ITEM],
  effects: [{ id: 'venom', name: 'Venom', description: '', duration: { kind: 'permanent' }, modifiers: [] }],
  bodies: [{ id: 'tall', name: 'Tall', entries: [], backdrop: { kind: 'plain' }, aspect: 1 }],
  currencies: [{ id: 'goats', name: 'Goats', backing: { kind: 'name' } }],
  slots: [{ id: 'hand', name: 'Hand' }],
  ...patch,
});
const sectionsOf = (input: WorldIndexInput, worldKind: 'stat' | 'item', id: string) =>
  buildWorldIndex(input).sectionsOf({ kind: 'world', worldKind, id, name: id }).map((section) => section.markdown);
const statPage = (stat: Stat) => sectionsOf(world({ stats: [stat] }), 'stat', stat.id).join('\n\n');
const itemPage = (item: Item) => sectionsOf(world({ items: [item] }), 'item', item.id).join('\n\n');

const DETAILS = [
  '### Details', 'Type: number · Min: 0 · Max: 80 · Base Value: 40 · Regen: 48 per day · Hidden · Don\'t Increase: on · Don\'t Increase Max: on · Don\'t Decrease: on · Don\'t Decrease Max: on', '',
  '**Description:** How long you hold on.', '',
  '**Enabled:** Brave is active', '',
  '**Group:** Body', '', '**Members:** Grit', '',
  '### Appearance', '**Sliders:**', '- Fat: Change By 0.5', '', '**Colors:**', '- Skin: Target Color #ff0000', '',
  '### Descriptors', '- From 0%: Shaking.', '- From 50%: Steady.', '', '**Placeholder Pins:** none', '',
  '### Scripts', '**Script Brace (before):**', '```js', 'return 1;', '```',
];

describe('a filled stat', () => {
  it('reads tab by tab in the editor’s order, as one section', () => {
    expect(sectionsOf(world(), 'stat', 'grit')).toEqual([['# Grit', '', 'Stat', '', ...DETAILS].join('\n')]);
  });

  it('names the entity that owns it above its tabs', () => {
    const input = world({ stats: [], entities: [{ id: 'mara', name: 'Mara', stats: [STAT], statGroups: [{ id: 'body', name: 'Body', parentId: null }] }] });
    expect(sectionsOf(input, 'stat', 'grit')).toEqual([['# Grit', '', 'Stat of Mara', '', ...DETAILS].join('\n')]);
  });

  it('takes its Base Value from its live value, then from Min, when no start is set', () => {
    expect(statPage({ ...STAT, starting: undefined })).toContain('Base Value: 55');
    expect(statPage({ ...STAT, starting: undefined, value: undefined, min: 7 })).toContain('Base Value: 7');
  });
});

describe('a filled item', () => {
  it('reads tab by tab in the editor’s order, as one section', () => {
    expect(sectionsOf(world(), 'item', 'blade')).toEqual([[
      '# Fen Blade', '',
      'Item', '',
      '### Profile', '**Unidentified Name:** Old Blade', '',
      '**Visibility Rules:**', '- Image 1: the item\'s owner has Brave', '',
      '**Starting holders:**', 'Nothing holds it at the start.', '',
      '### Descriptions', '**Player Description:** A blade that hums.', '', '**Unidentified Description:** A dull blade.', '',
      '**AI Description:** It hums near water.', '', '**AI Summary:** A humming blade.', '',
      '### Properties', 'Value: 10 Goats · Stackable · Uses: 1 · State: sealed · When Empty: Changes State to spent · Bound · Slots: Hand', '',
      '### Modifiers',
      '- While Equipped: Grit (value) +5',
      '- After Use: Grit (regen) -48 per day for 8 hours',
      '- On First Obtain: Trait Brave for 1 hour',
      '- After Use: Effect Venom at power 2 until removed',
      '- While Owned: Body Tall',
      '- While Owned: Body None',
      '- While Owned: Body not set', '',
      '### Requirements', '**Equip Requirements:** the item\'s owner has Brave', '',
      '### Scripts', '**Script Swing (used):**', '```js', 'hum();', '```', '', '**Script (equipped):**', '```js', 'grip();', '```', '',
      '### Placeholders', '- Rune (Variable): "Tide"',
    ].join('\n')]);
  });

  it.each<[ItemWhenEmpty, string]>([
    [{ kind: 'stays' }, 'When Empty: Stays'],
    [{ kind: 'gone' }, 'When Empty: Gone'],
    [{ kind: 'becomes', itemId: 'blade' }, 'When Empty: Becomes Fen Blade'],
    [{ kind: 'becomes', itemId: 'lost' }, 'When Empty: Becomes another item'],
    [{ kind: 'changesState', state: ' ' }, 'When Empty: Changes State to none'],
  ])('states what its last use leaves: %o', (whenEmpty, shown) => {
    expect(itemPage({ ...ITEM, whenEmpty })).toContain(`${shown} · Bound`);
  });

  it('says None under Modifiers and Placeholders when it has none', () => {
    const page = itemPage({ id: 'ring', name: 'Ring', modifiers: [], equipRequires: [] });
    expect(page).toBe('# Ring\n\nItem\n\n### Profile\n**Starting holders:**\nNothing holds it at the start.\n\n### Properties\nStackable · Slots: none\n\n### Modifiers\nNone\n\n### Requirements\n**Equip Requirements:** none\n\n### Placeholders\nNone');
  });
});

/** For each field, a change the page must show, unless the table skips the field. */
const STAT_CHANGES: { [K in keyof Required<Stat>]: Stat[K] } = {
  id: 'guts', name: 'Guts', type: 'percentage', description: 'How brave you are.', min: 1, max: 90, starting: 41, value: 56, regen: 3, regenUnit: 'hours',
  descriptors: [], thresholdUnit: 'raw', scripts: [], morphBindings: undefined, colorBindings: undefined, enabledWhen: [], hidden: false,
  noIncrease: false, noIncreaseMax: false, noDecrease: false, noDecreaseMax: false, groupId: null, order: 4,
};
const ITEM_CHANGES: { [K in keyof Required<Item>]: Item[K] } = {
  id: 'axe', name: 'Axe', playerDescription: 'An axe.', aiDescription: 'It is sharp.', aiSummary: 'An axe.', unidentifiedName: 'Old Axe', unidentifiedDescription: 'A dull axe.',
  images: undefined, imageTags: 'axe', icon: 'axe', placeholders: [], value: 11, currencyId: undefined, stackable: false, uses: 2, whenEmpty: { kind: 'stays' }, state: 'open',
  bound: false, slotRule: undefined, modifiers: [], equipRequires: [], scripts: [], groupId: null, order: 3,
};

// The two tables share one test body, so each drops to the shape that body reads.
describe.each([
  // A stat's live value shows only while no start is set.
  { kind: 'stat', table: STAT_FIELDS as unknown as AnyTable, filled: STAT as object, changes: STAT_CHANGES as object, page: statPage as unknown as Page, needs: { value: { starting: undefined } } as Needs },
  { kind: 'item', table: ITEM_FIELDS as unknown as AnyTable, filled: ITEM as object, changes: ITEM_CHANGES as object, page: itemPage as unknown as Page, needs: {} as Needs },
])('the $kind table', ({ table, filled, changes, page, needs }) => {
  it.each(Object.keys(table.fields))('prints or skips %s as it says', (name) => {
    const before = { ...filled, ...needs[name] };
    const changed = page({ ...before, [name]: (changes as Record<string, unknown>)[name] }) !== page(before);
    expect(changed).toBe(!isSkip(table.fields[name]));
  });

  it('has facts or a reason for every editor tab, and a heading for each tab with facts', () => {
    const printed = new Set(printedFields(table).map((entry) => entry.tab));
    const skipped = Object.keys(table.noFacts);
    expect([...printed, ...skipped].sort()).toEqual(table.tabs.map((tab) => tab.value).sort());
    const headings = [...page(filled).matchAll(/^### (.+)$/gm)].map(([, label]) => label);
    expect(headings).toEqual(table.tabs.filter((tab) => printed.has(tab.value)).map((tab) => tab.label));
  });
});
type AnyTable = FieldTable<Record<string, unknown>, string>;
type Page = (value: object) => string;
type Needs = Record<string, object>;

describe('authored text with its own headings', () => {
  const described = (playerDescription: string) => ({ ...ITEM, playerDescription });

  it('moves them below the tab headings, words unchanged, so the page stays one section', () => {
    const sections = sectionsOf(world({ items: [described('A blade.\n\n# The Forge #\n\nHot.\n\n  ### Deep\n\n#nothing')] }), 'item', 'blade');
    expect(sections).toHaveLength(1);
    expect(sections[0]).toContain('**Player Description:** A blade.\n\n#### The Forge #\n\nHot.\n\n  ###### Deep\n\n#nothing\n');
  });

  it('keeps a # line inside a code block and inside a script', () => {
    const scripts: Item['scripts'] = [{ id: 's2', timing: 'used', code: '# not a heading\nhum();' }];
    const page = itemPage({ ...described('```\n# a comment\n```'), scripts });
    expect(page).toContain('```\n# a comment\n```');
    expect(page).toContain('```js\n# not a heading\nhum();\n```');
  });

  it('keeps every tab a heading after a code block the author left open', () => {
    const page = { ...described('A blade.\n\n```\n# a comment'), aiSummary: '```\nhum\n```' };
    const long = { ...page, aiDescription: 'It hums near water.\n\n'.repeat(400) };
    const index = buildWorldIndex(world({ items: [long] }));
    expect(new Set(index.sectionsOf({ kind: 'world', worldKind: 'item', id: 'blade', name: 'Fen Blade' }).map((section) => section.heading)))
      .toEqual(new Set(['Fen Blade', ...ITEM_FIELDS.tabs.map((tab) => tab.label)]));
    expect(itemPage(page)).toContain('```\n# a comment\n```\n\n**Unidentified Description:**');
  });

  it('does the same in a stat descriptor', () => {
    expect(sectionsOf(world({ stats: [{ ...STAT, descriptors: [{ id: 1, threshold: 0, description: 'Weak.\n# Very' }] }] }), 'stat', 'grit')).toHaveLength(1);
  });
});
