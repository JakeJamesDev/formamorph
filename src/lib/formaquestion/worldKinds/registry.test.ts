// The kind registry against the editor: every list, panel and kind the World Editor has is one Formaquestion covers.
import { describe, expect, it } from 'vitest';
import { DEV_MODAL_TABS } from '@/lib/devRoutes';
import { blankItem } from '@/lib/items';
import type { World } from '@/types';
import type { WorldItemKind } from '../helpWorldSource';
import { buildWorldIndex } from '../worldIndex';
import { WORLD_KINDS } from '.';
import { isSkip } from './skips';
import { WORLD_INDEX_SLICES, WORLD_LISTS, type WorldIndexInput } from './worldLists';

const WORLD: WorldIndexInput = {
  worldOverview: { name: 'Sedge', description: '', author: '', thumbnail: null, bgm: null, systemPrompt: 'Narrate the fen.', tags: [] },
  stats: [{ id: 'grit', name: 'Grit', type: 'number', description: '', min: 0, max: 10, regen: 0, descriptors: [] }],
  locations: [{ id: 'gate', name: 'North Gate' }],
  entities: [{ id: 'mara', name: 'Mara' }],
  traits: [{ id: 'brave', name: 'Brave', modifiers: [] }],
  dictionaries: [{ id: 'book', name: 'Lore', entries: [{ id: 'pact', name: 'Pact', key: ['pact'], value: 'An oath.' }] }],
  scripts: [{ id: 'bell', name: 'Bell', timing: 'start', code: 'ringBell();' }],
  tools: [{ id: 'roll', name: 'roll', description: '', params: [], emptyResult: '', offeredTo: [], handler: { kind: 'template', body: 'Fate.' } }],
  items: [blankItem('ring', 'Ring')],
  slots: [{ id: 'hand', name: 'Hand' }],
  bodies: [{ id: 'tall', name: 'Tall', entries: [], backdrop: { kind: 'plain' }, aspect: 1 }],
  currencies: [{ id: 'goats', name: 'Goats', backing: { kind: 'name' } }],
  placements: [{ id: 'p1', where: { kind: 'you' }, quantity: 2, source: { kind: 'item', itemId: 'ring' } }],
  placeholders: [{ id: 'tide', name: 'Tide', values: [{ id: 'low', text: 'Low' }] }],
  effects: [{ id: 'chill', name: 'Chill', description: '', duration: { kind: 'permanent' }, modifiers: [] }],
  skills: [{ id: 'mend', name: 'Mend', description: '', target: 'one', rows: [] }],
  options: [{ id: 'flag', name: 'Flag', type: 'boolean', shownToPlayer: true, midGame: false, default: false }],
};

describe('the world lists', () => {
  const pagesOf = (input: WorldIndexInput) => {
    const index = buildWorldIndex(input);
    return index.docs.contents().map((page) => index.sourceOf(page)!.worldKind);
  };
  // A shared page is there in every world, so an emptied list changes its text.
  const SHARED: readonly WorldItemKind[] = ['details', 'equipment'];
  const textOf = (input: WorldIndexInput, kind: WorldItemKind) =>
    buildWorldIndex(input).sectionsOf({ kind: 'world', worldKind: kind, id: kind, name: '' }).map((section) => section.markdown).join('\n');
  const paged = Object.entries(WORLD_LISTS).flatMap(([list, entry]) => ('page' in entry ? [entry.page].flat().map((kind) => [list as keyof World & keyof WorldIndexInput, kind as WorldItemKind] as const) : []));

  it.each(paged)('%s gives the %s pages', (list, kind) => {
    expect(pagesOf(WORLD)).toContain(kind);
    const emptied = list === 'worldOverview' ? { ...WORLD, worldOverview: { ...WORLD.worldOverview, name: '', systemPrompt: '' } } : { ...WORLD, [list]: [] };
    if (SHARED.includes(kind)) expect(textOf(emptied, kind)).not.toBe(textOf(WORLD, kind));
    else expect(pagesOf(emptied)).not.toContain(kind);
  });

  it('gives each kind its pages from one of them', () => {
    expect([...new Set(paged.map(([, kind]) => kind))].sort()).toEqual(Object.keys(WORLD_KINDS).sort());
  });

  it('compares every list a page reads, and no skipped one', () => {
    expect(Object.keys(WORLD_LISTS).filter((list) => !(WORLD_INDEX_SLICES as readonly string[]).includes(list)))
      .toEqual(Object.entries(WORLD_LISTS).filter(([, entry]) => isSkip(entry)).map(([list]) => list));
  });
});

describe('the tab ledgers of the editors', () => {
  // The strips that show no single item. A panel that starts to report one leaves this list.
  const NO_ITEM = [
    'worldEditor', 'worldEditorLocations', 'worldEditorBench', 'worldEditorHistory', 'worldEditorTour', 'entityEditor', 'dictionaryEditor',
  ];

  it('are each a panel of one kind, or a strip with no open item', () => {
    const editors = Object.keys(DEV_MODAL_TABS).filter((ledger) => /^(?:worldEditor|entityEditor|dictionaryEditor)/.test(ledger));
    // The World details and the world prompts share the Overview's strip.
    const claimed = [...new Set(Object.values(WORLD_KINDS).flatMap((kind) => kind.focus.ledgers))];
    expect([...claimed, ...NO_ITEM].sort()).toEqual(editors.sort());
  });

  it('list the tabs their kind has headings for', () => {
    for (const { focus, tabs } of Object.values(WORLD_KINDS)) {
      const values = tabs.map((tab) => tab.value);
      // The Overview's strip picks a shared page or a prompt, not a tab of one item's page.
      const itemLedgers = focus.ledgers.filter((ledger) => ledger !== 'worldEditorOverview');
      for (const ledger of itemLedgers) expect(values, ledger).toEqual(expect.arrayContaining([...DEV_MODAL_TABS[ledger]]));
      for (const tab of Object.values(focus.tabs)) if (tab !== null) expect(values).toContain(tab);
    }
  });
});
