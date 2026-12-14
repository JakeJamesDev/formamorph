// What a stat's and a trait's page says about the AI's limits, thresholds, pins, the group and what uses a trait, state by state.
import { describe, expect, it } from 'vitest';
import editorCatalog from '@/i18n/locales/en/editor.json';
import { blankItem } from '@/lib/items';
import type { Entity, Stat, Trait, TraitGroup, TraitRequirementRow, WorldOverview } from '@/types';
import type { WorldItemKind } from '../helpWorldSource';
import { buildWorldIndex } from '../worldIndex';
import { CHANNEL_WORDS } from './appearanceText';
import { MEMBER_CAP, PICK_WORDS } from './groupText';
import type { WorldIndexInput } from './worldLists';

const overview = (patch: Partial<WorldOverview> = {}): WorldOverview =>
  ({ name: 'Sedge', description: '', author: '', thumbnail: null, bgm: null, systemPrompt: '', tags: [], ...patch });

const stat = (patch: Partial<Stat> = {}): Stat =>
  ({ id: 'grit', name: 'Grit', type: 'number', min: 0, max: 100, regen: 0, description: '', descriptors: [], ...patch });
const trait = (id: string, name: string, patch: Partial<Trait> = {}): Trait => ({ id, name, modifiers: [], ...patch });

const world = (patch: Partial<WorldIndexInput> = {}): WorldIndexInput => ({
  worldOverview: overview(), locations: [], entities: [], stats: [], traits: [], dictionaries: [],
  placeholders: [{ id: 'sky', name: 'Sky', values: [{ id: 'v1', text: 'full' }] }], ...patch,
});

const pageOf = (input: WorldIndexInput, worldKind: WorldItemKind, id: string): string =>
  buildWorldIndex(input).sectionsOf({ kind: 'world', worldKind, id, name: id }).map((section) => section.markdown).join('\n\n');
const tabOf = (page: string, label: string): string => page.split(`### ${label}\n`)[1]?.split('\n\n### ')[0] ?? '';

const statPage = (patch: Partial<Stat>, input: Partial<WorldIndexInput> = {}) => pageOf(world({ stats: [stat(patch)], ...input }), 'stat', 'grit');
const traitPage = (input: Partial<WorldIndexInput>, id = 'brave') => pageOf(world(input), 'trait', id);

describe('a stat’s limits for the AI', () => {
  it('prints all four, off ones too', () => {
    expect(tabOf(statPage({ noDecrease: true }), 'Details'))
      .toBe("Type: number · Min: 0 · Max: 100 · Base Value: 0 · Don't Increase: off · Don't Increase Max: off · Don't Decrease: on · Don't Decrease Max: off\n\n**Enabled:** none");
  });

  it('prints only the two the editor shows on a Percentage stat', () => {
    expect(tabOf(statPage({ type: 'percentage', noIncreaseMax: true }), 'Details'))
      .toBe("Type: percentage · Min: 0 · Max: 100 · Base Value: 0 · Don't Increase: off · Don't Decrease: off\n\n**Enabled:** none");
  });
});

describe('a descriptor', () => {
  const descriptors = [{ id: 'd1', threshold: 50, description: 'Steady.' }];

  it.each<[Partial<Stat>, string]>([
    [{ thresholdUnit: 'raw' }, '- From 50 of 100: Steady.'],
    [{ thresholdUnit: 'percent' }, '- From 50%: Steady.'],
    [{ type: 'percentage', thresholdUnit: 'raw' }, '- From 50%: Steady.'],
  ])('reads its threshold in the stat’s unit: %o', (patch, line) => {
    expect(tabOf(statPage({ ...patch, descriptors }), 'Descriptors')).toBe(`${line}\n\n**Placeholder Pins:** none`);
  });

  it('holds its pins under its band, and then no "none" line ends the tab', () => {
    const page = statPage({
      thresholdUnit: 'percent',
      descriptors: [{ id: 'd1', threshold: 0, description: 'Low.', placeholderPins: [{ placeholderId: 'sky', value: 'x', valueId: 'v1' }] }, ...descriptors],
    });
    expect(tabOf(page, 'Descriptors')).toBe('- From 0%: Low.\n  Placeholder Pins:\n  - Sky = "full"\n- From 50%: Steady.');
  });
});

describe('a stat or trait with no Avatar bindings', () => {
  it('has no Appearance tab', () => {
    expect(statPage({ morphBindings: [], colorBindings: [] })).not.toContain('Appearance');
    expect(traitPage({ traits: [trait('brave', 'Brave', { morphPins: [], colorPins: [] })] })).not.toContain('Appearance');
  });
});

describe('a linked stat’s changed lines', () => {
  const page = (overrides: NonNullable<Entity['statLinks']>[number]['overrides']) => tabOf(pageOf(world({
    stats: [stat({ groupId: 'bp' })], statGroups: [{ id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
    entities: [{ id: 'mara', name: 'Mara', statLinks: [{ id: 'l', originalId: 'grit', kind: 'stat', originalName: 'Grit', groupId: null, overrides }] }],
  }), 'entity', 'mara'), 'Stats');
  const over = <V>(value: V) => ({ value, blueprint: value });

  it('print the changed descriptors with their unit, and the changed bindings', () => {
    expect(page({
      grit: {
        descriptors: over([{ id: 'd1', threshold: 25, description: 'Frayed.' }]),
        morphBindings: over([{ name: 'Fat' }]), colorBindings: over([{ channel: 'eye' as const, color: '#00ff00' }]),
      },
    })).toBe([
      '**Linked:**', '- Grit:',
      '  - Descriptors:', '    - From 25 of 100: Frayed.',
      '  - Sliders:', '    - Fat: Change By 1',
      '  - Colors:', '    - Eye: Target Color #00ff00',
    ].join('\n'));
  });

  it('print the descriptors once when only their unit changed', () => {
    expect(page({ grit: { thresholdUnit: over('percent' as const) } })).toBe('**Linked:**\n- Grit:\n  - Descriptors: none');
  });

  it('say none for a cleared Appearance list', () => {
    expect(page({ grit: { morphBindings: over([]), colorBindings: over([]) } })).toBe('**Linked:**\n- Grit:\n  - Sliders: none\n  - Colors: none');
  });
});

describe('the Group block', () => {
  const group = (patch: Partial<TraitGroup> = {}): TraitGroup => ({ id: 'moods', name: 'Moods', parentId: null, ...patch });
  const inMoods = (id: string, name: string) => trait(id, name, { groupId: 'moods' });
  const block = (page: string) => page.split('**Group:** ')[1]?.split('\n\n### ')[0] ?? '';

  it('sits under Availability with the group’s texts, hidden heading, Pick Count and direct members', () => {
    const page = traitPage({
      traits: [inMoods('brave', 'Brave'), inMoods('calm', 'Calm'), trait('wry', 'Wry', { groupId: 'sub' })],
      traitGroups: [group({ playerDescription: 'How you feel.', aiDescription: 'Their mood.', aiVisible: false, maxPicks: 1 }), group({ id: 'sub', name: 'Sub', parentId: 'moods' })],
    });
    expect(tabOf(page, 'Availability')).toBe([
      '**Requires:** none', '',
      '**Group:** Moods', '', 'AI Heading: off · Pick Count: Up to One', '',
      '**Player-Facing Description:** How you feel.', '', '**AI-Facing Description:** Their mood.', '',
      '**Members:** Brave, Calm',
    ].join('\n'));
  });

  it.each<[Partial<TraitGroup>, string]>([
    [{}, 'Any'],
    [{ minPicks: 1, maxPicks: 1 }, 'Exactly One'],
    [{ maxPicks: 1 }, 'Up to One'],
    [{ minPicks: 2 }, 'At Least 2'],
    [{ maxPicks: 3 }, 'At Most 3'],
    [{ minPicks: 1, maxPicks: 3 }, 'At Least 1, At Most 3'],
  ])('reads %o as the editor’s Pick Count', (patch, word) => {
    expect(block(traitPage({ traits: [inMoods('brave', 'Brave')], traitGroups: [group(patch)] }))).toContain(`Pick Count: ${word}\n`);
  });

  it('counts an entity’s own group members and the links placed in it', () => {
    const entity: Entity = {
      id: 'mara', name: 'Mara', traitGroups: [group()], traits: [inMoods('brave', 'Brave')],
      traitLinks: [{ id: 'l', originalId: 'wild', kind: 'trait', originalName: 'Wild', groupId: 'moods' }],
    };
    expect(block(traitPage({ entities: [entity] }))).toContain('**Members:** Brave, Wild');
  });

  it('cuts a long member list with a count', () => {
    const traits = Array.from({ length: MEMBER_CAP + 2 }, (_, i) => inMoods(i ? `t${i}` : 'brave', `T${i + 1}`));
    const shown = block(traitPage({ traits, traitGroups: [group()] }));
    expect(shown).toContain(`T${MEMBER_CAP}, and 2 more`);
    expect(shown).not.toContain(`T${MEMBER_CAP + 1},`);
  });

  it('names the Blueprints group and nothing else', () => {
    const page = traitPage({ traits: [inMoods('brave', 'Brave')], traitGroups: [group({ name: 'Blueprints', system: 'blueprints', aiDescription: 'x' })] });
    expect(tabOf(page, 'Availability')).toBe('**Requires:** none\n\n**Group:** Blueprints');
  });

  it('sits on Details for a stat, with its direct stats and linked ones', () => {
    const own = stat({ groupId: 'body' });
    const entity: Entity = {
      id: 'mara', name: 'Mara', statGroups: [{ id: 'body', name: 'Body', parentId: null, aiDescription: 'Flesh.' }], stats: [own],
      statLinks: [{ id: 'l', originalId: 'wit', kind: 'stat', originalName: 'Wit', groupId: 'body' }],
    };
    expect(tabOf(pageOf(world({ entities: [entity] }), 'stat', 'grit'), 'Details'))
      .toContain('**Group:** Body\n\n**AI-Facing Description:** Flesh.\n\n**Members:** Grit, Wit');
  });
});

describe('what uses a trait', () => {
  const names: TraitRequirementRow[] = [{ all: [{ kind: 'trait', id: 'brave' }] }];
  const usedBy = (input: Partial<WorldIndexInput>) =>
    traitPage({ traits: [trait('brave', 'Brave', { groupId: 'moods' })], traitGroups: [{ id: 'moods', name: 'Moods', parentId: null }], ...input })
      .split('**Used by:**\n')[1].split('\n\n')[0].split('\n');
  const brave = (input: Partial<WorldIndexInput>) => usedBy({ ...input, traits: [trait('brave', 'Brave', { groupId: 'moods' }), ...input.traits ?? []] });

  it('names a Condition on each record that can hold one', () => {
    const entity: Entity = {
      id: 'mara', name: 'Mara', enabledWhen: names, images: [{ data: 'data:,a', name: 'Face', requires: names }],
      routines: [{ id: 'r', name: 'Night', requires: names, starts: [] }],
      traits: [trait('sick', 'Sick', { requires: names })], stats: [stat({ id: 'own', name: 'Luck', enabledWhen: names })],
    };
    expect(brave({
      traits: [trait('calm', 'Calm', { requires: names })],
      entities: [entity],
      stats: [stat({ enabledWhen: names })],
      locations: [{ id: 'mill', name: 'Old Mill', enabledWhen: names, unlockedWhen: names, images: [{ data: 'data:,b', requires: names }] }],
      items: [{ ...blankItem('ring', 'Ring'), equipRequires: names, images: [{ data: 'data:,c', requires: names }] }],
      worldOverview: overview({
        mediaList: { m: { id: 'm', name: 'Portrait', kind: 'layered', layers: [{ id: 'y', name: 'Eyes', variants: [{ mediaId: 'x', requires: names }] }] } },
      }),
    })).toEqual([
      '- Trait Calm (Requires)',
      '- Trait Sick of Mara (Requires)',
      '- Entity Mara (Enabled)',
      '- Entity Mara (Night, Requires)',
      '- Entity Mara (Visibility Rule of Face)',
      '- Stat Luck of Mara (Enabled)',
      '- Stat Grit (Enabled)',
      '- Location Old Mill (Enabled)',
      '- Location Old Mill (Unlocked)',
      '- Location Old Mill (Visibility Rule of Image 1)',
      '- Item Ring (Equip Requirements)',
      '- Item Ring (Visibility Rule of Image 1)',
      '- Layered Image Portrait (Layer Eyes)',
    ]);
  });

  it('names each row that gives it, each link to it and each Preset row that sets it', () => {
    const gives = { id: 'g', kind: 'trait' as const, traitId: 'brave' };
    const over = <V>(value: V) => ({ value, blueprint: value });
    const link = (originalId: string, kind: 'trait' | 'group', originalName: string, overrides?: NonNullable<Entity['traitLinks']>[number]['overrides']) =>
      ({ id: `l-${originalId}`, originalId, kind, originalName, groupId: null, overrides });
    expect(brave({
      traits: [trait('calm', 'Calm', { modifiers: [gives] })],
      entities: [
        { id: 'mara', name: 'Mara', traits: [trait('sick', 'Sick', { modifiers: [gives] })], traitLinks: [link('brave', 'trait', 'Brave')] },
        { id: 'ana', name: 'Ana', traitLinks: [link('moods', 'group', 'Moods', { brave: { requires: over(names), modifiers: over([gives]) } })] },
        { id: 'bo', name: 'Bo', stats: [], statLinks: [{ id: 's', originalId: 'grit', kind: 'stat', originalName: 'Grit', groupId: null, overrides: { grit: { enabledWhen: over(names) } } }] },
      ],
      stats: [stat()],
      items: [{ ...blankItem('ring', 'Ring'), modifiers: [
        { ...gives, when: 'equipped' }, { ...gives, id: 'h', when: 'used', duration: { kind: 'time', hours: 1 } },
        { ...gives, id: 'i', when: 'used', duration: { kind: 'time', hours: 1 } },
      ] }],
      effects: [{ id: 'venom', name: 'Venom', description: '', duration: { kind: 'permanent' }, modifiers: [gives] }],
      options: [{
        id: 'o', name: 'Start', type: 'preset', mode: 'overlay', playerDescription: '',
        values: [{ id: 'v', name: 'Hard', description: '', rows: [{ kind: 'trait', traitId: 'brave', on: false }] }],
      }],
    })).toEqual([
      '- Trait Calm (gives it)',
      '- Trait Sick of Mara (gives it)',
      '- Entity Mara (links it)',
      '- Entity Ana (links its group Moods)',
      '- Trait Brave, linked on Ana (Requires)',
      '- Trait Brave, linked on Ana (gives it)',
      '- Stat Grit, linked on Bo (Enabled)',
      '- Item Ring (While Equipped)',
      '- Item Ring (After Use, for 1 hour)',
      '- Item Ring (After Use, for 1 hour)',
      '- Effect Venom (gives it)',
      '- Preset Start, value Hard (turns it off)',
    ]);
  });

  it('leaves out a Condition on the trait’s group', () => {
    const onGroup: TraitRequirementRow[] = [{ all: [{ kind: 'group', id: 'moods' }] }];
    expect(brave({ traits: [trait('calm', 'Calm', { requires: onGroup })] })).toEqual(['No Condition, row or link names it.']);
  });

  it('cuts a long list with a count', () => {
    const shown = brave({ traits: Array.from({ length: 32 }, (_, i) => trait(`t${i}`, `T${i + 1}`, { requires: names })) });
    expect(shown.slice(-2)).toEqual(['- Trait T30 (Requires)', '- and 2 more']);
  });
});

describe('the words the editor gives', () => {
  it('match the English catalog', () => {
    const { any, exactlyOne, upToOne } = editorCatalog.groupManager;
    expect(PICK_WORDS).toEqual({ any, exactlyOne, upToOne });
    const { skin, eye, hair } = editorCatalog.colorRowsField;
    expect(CHANNEL_WORDS).toEqual({ skin, eye, hair });
  });
});
