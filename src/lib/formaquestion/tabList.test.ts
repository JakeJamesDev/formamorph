// The line of names each World Editor tab gives a help request while no item is open.
import { describe, expect, it } from 'vitest';
import gameCatalog from '@/i18n/locales/en/game.json';
import { blankItem } from '@/lib/items';
import { encodePlaceholderToken } from '@/lib/placeholders';
import type { Surface } from '@/lib/surface/surfaceRegistry';
import { phValues } from '@/test/placeholderValues';
import type { Stat } from '@/types';
import { WORLD_EDITOR_TABS, type WorldEditorTabId } from '@/views/worldEditorTabs';
import { HELP_TAB_LIST_CHAR_LIMIT, tabListLine } from './tabList';
import { buildWorldIndex } from './worldIndex';
import type { WorldIndexInput } from './worldKinds/worldLists';

const stat = (id: string, name: string, extra: Partial<Stat> = {}): Stat =>
  ({ id, name, type: 'number', min: 0, max: 10, regen: 0, description: '', descriptors: [], ...extra });
const chip = encodePlaceholderToken({ id: 'ph-order', mode: 'world', placementId: 'p1' });

const world = (patch: Partial<WorldIndexInput> = {}): WorldIndexInput => ({
  worldOverview: { name: 'Sedge', description: '', author: '', thumbnail: null, bgm: null, systemPrompt: '', tags: [] },
  stats: [stat('warmth', 'Warmth', { scripts: [{ id: 's1', name: 'Thaw', timing: 'after', code: 'return 1;' }] })],
  locations: [{ id: 'gate', name: 'Fen Gate' }],
  traits: [{ id: 'brave', name: 'Brave', modifiers: [] }],
  entities: [{
    id: 'mara', name: 'Mara', stats: [stat('courage', 'Courage', { scripts: [{ id: 's2', name: 'Temper', timing: 'after', code: 'return 2;' }] })],
    traits: [{ id: 'shy', name: 'Shy', modifiers: [] }], placeholders: [{ id: 'ph-eyes', name: 'Eyes', values: phValues(['Grey']) }],
  }],
  dictionaries: [
    { id: 'b1', name: 'Old Mill Lore', entries: [{ id: 'e1', name: 'Pact', key: ['pact'], value: 'An oath.' }, { id: 'e2', name: 'Flood', key: ['flood'], value: 'It rose.' }] },
    { id: 'b2', name: 'Almanac', entries: [{ id: 'e3', name: 'Frost', key: ['frost'], value: 'Cold.' }] },
  ],
  placeholders: [{ id: 'ph-order', name: 'Order', values: phValues(['Ash']) }],
  items: [{ ...blankItem('sword', `Sword of ${chip}`), scripts: [{ id: 's3', name: 'Swing', timing: 'used', code: 'return 3;' }] }, blankItem('rope', '')],
  effects: [{ id: 'chill', name: 'Chill', description: '', duration: { kind: 'permanent' }, modifiers: [] }],
  skills: [{ id: 'mend', name: 'Mend', description: '', target: 'one', rows: [] }],
  tools: [{ id: 'surf', name: 'surf', description: '', params: [], emptyResult: '{}', offeredTo: ['narration'], handler: { kind: 'script', timing: 'after', code: 'return 4;' } }],
  scripts: [{ id: 'weather', name: 'Weather Roll', timing: 'after', code: 'return 5;' }],
  options: [{ id: 'pace', name: 'Pace', type: 'boolean', shownToPlayer: true, midGame: false, default: false }],
  ...patch,
});

const lineFor = (tab: string, input: WorldIndexInput = world()) =>
  tabListLine(input, buildWorldIndex(input), { screen: 'mainMenu', dialog: 'worldEditor', tabs: [`worldEditor.${tab}`] } as unknown as Surface);

describe('the list line of each tab', () => {
  // One row per tab: a new tab with no row here, and no list or reason in `tabList`, fails typecheck.
  const LINES: Record<WorldEditorTabId, string | undefined> = {
    overview: undefined,
    openings: undefined,
    media: undefined,
    entities: 'The Entities tab lists these entities: Mara.',
    locations: 'The Locations tab lists these locations: Fen Gate.',
    items: 'The Items tab lists these items: Sword of {Order}, Unnamed.',
    traits: 'The Traits tab lists these traits: Shy (Mara), Brave.',
    stats: 'The Stats tab lists these stats: Courage (Mara), Warmth.',
    effects: 'The Effects tab lists these effects: Chill.',
    skills: 'The Skills tab lists these skills: Mend.',
    dictionary: 'The Dictionary tab lists these books: Old Mill Lore (2 entries), Almanac (1 entry).',
    placeholders: 'The Placeholders tab lists these placeholders: Order, Eyes (Mara).',
    scripts: 'The Scripts tab lists these scripts: Weather Roll, Thaw (Warmth), Temper (Courage), Swing (Sword of {Order}), surf.',
    tools: 'The Tools tab lists these Tools: surf.',
    options: 'The Options tab lists these World Options: Pace.',
  };

  it.each(WORLD_EDITOR_TABS.map(({ value }) => value))('%s', (tab) => {
    expect(lineFor(tab)).toBe(LINES[tab]);
  });

  it("names each tab as the editor does", () => {
    for (const [tab, line] of Object.entries(LINES)) {
      if (line) expect(line.startsWith(`The ${gameCatalog.editorTabs.worldEditor[tab as WorldEditorTabId]} tab `)).toBe(true);
    }
  });

  describe('the rows an entity links', () => {
    const blueprints = { id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' as const };
    const group = { id: 'temper', name: 'Temper', parentId: 'bp' };
    const link = (originalId: string, kind: 'stat' | 'trait' | 'group', originalName: string) =>
      ({ id: `l-${originalId}`, originalId, kind, originalName, groupId: null, order: 0 });

    it('names each linked stat with its entity, a linked group by the stats it brings', () => {
      const input = world({
        statGroups: [blueprints, group],
        stats: [stat('trust', 'Trust', { groupId: 'bp' }), stat('rage', 'Rage', { groupId: 'temper' }), stat('calm', 'Calm', { groupId: 'temper' })],
        entities: [{
          id: 'mara', name: 'Mara', stats: [stat('courage', 'Courage')],
          statLinks: [link('trust', 'stat', 'Trust'), link('temper', 'group', 'Temper'), link('gone', 'stat', 'Faith')] as never,
        }],
      });
      expect(lineFor('stats', input)).toBe('The Stats tab lists these stats: Courage (Mara), Trust, Rage, Calm, '
        + 'Rage (Mara, linked), Calm (Mara, linked), Trust (Mara, linked), Faith (Mara, linked).');
    });

    it('names each linked trait with its entity, a linked group by the traits it brings', () => {
      const input = world({
        traitGroups: [blueprints, group],
        traits: [
          { id: 'bold', name: 'Bold', groupId: 'bp', modifiers: [] }, { id: 'hot', name: 'Hot', groupId: 'temper', modifiers: [] },
          { id: 'cold', name: 'Cold', groupId: 'temper', modifiers: [] },
        ],
        entities: [{ id: 'mara', name: 'Mara', traitLinks: [link('bold', 'trait', 'Bold'), link('temper', 'group', 'Temper'), link('gone', 'trait', 'Faith')] as never }],
      });
      expect(lineFor('traits', input)).toBe('The Traits tab lists these traits: Bold, Hot, Cold, '
        + 'Bold (Mara, linked), Hot (Mara, linked), Cold (Mara, linked), Faith (Mara, linked).');
    });
  });

  it('says an empty tab lists none', () => {
    expect(lineFor('effects', world({ effects: [] }))).toBe('The Effects tab lists no effects.');
  });

  it('cuts a long list inside its limit and counts the names left out', () => {
    const names = Array.from({ length: 400 }, (_, at) => `Item ${at}`);
    const line = lineFor('items', world({ items: names.map((name) => blankItem(name, name)) }))!;
    expect(line.length).toBeLessThanOrEqual(HELP_TAB_LIST_CHAR_LIMIT);
    expect(line.length).toBeGreaterThan(HELP_TAB_LIST_CHAR_LIMIT - 20);
    const [, shown, left] = /^The Items tab lists these items: (.*), and (\d+) more\.$/.exec(line)!;
    expect(shown.split(', ')).toEqual(names.slice(0, names.length - Number(left)));
  });
});
