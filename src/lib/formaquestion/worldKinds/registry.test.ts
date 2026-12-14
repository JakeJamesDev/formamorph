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
  effects: [{ id: 'chill', name: 'Chill', description: '', duration: { kind: 'permanent' }, modifiers: [] }],
  options: [{ id: 'flag', name: 'Flag', type: 'boolean', shownToPlayer: true, midGame: false, default: false }],
};

describe('the world lists', () => {
  const pagesOf = (input: WorldIndexInput) => {
    const index = buildWorldIndex(input);
    return index.docs.contents().map((page) => index.sourceOf(page)!.worldKind);
  };
  const paged = Object.entries(WORLD_LISTS).flatMap(([list, entry]) => ('page' in entry ? [entry.page].flat().map((kind) => [list as keyof World & keyof WorldIndexInput, kind as WorldItemKind] as const) : []));

  it.each(paged)('%s gives the %s pages', (list, kind) => {
    expect(pagesOf(WORLD)).toContain(kind);
    const emptied = list === 'worldOverview' ? { ...WORLD, worldOverview: { ...WORLD.worldOverview, systemPrompt: '' } } : { ...WORLD, [list]: [] };
    expect(pagesOf(emptied)).not.toContain(kind);
  });

  it('gives each kind its pages from one of them', () => {
    expect(paged.map(([, kind]) => kind).sort()).toEqual(Object.keys(WORLD_KINDS).sort());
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
    'worldEditorPlaceholder', 'worldEditorOverview',
  ];

  it('are each a panel of one kind, or a strip with no open item', () => {
    const editors = Object.keys(DEV_MODAL_TABS).filter((ledger) => /^(?:worldEditor|entityEditor|dictionaryEditor)/.test(ledger));
    const claimed = Object.values(WORLD_KINDS).flatMap((kind) => kind.focus?.ledgers ?? []);
    expect([...claimed, ...NO_ITEM].sort()).toEqual(editors.sort());
  });

  it('list the tabs their kind has headings for', () => {
    for (const { focus, tabs } of Object.values(WORLD_KINDS)) {
      const values = tabs.map((tab) => tab.value);
      for (const ledger of focus?.ledgers ?? []) expect(values, ledger).toEqual(expect.arrayContaining([...DEV_MODAL_TABS[ledger]]));
      for (const tab of Object.values(focus?.tabs ?? {})) if (tab !== null) expect(values).toContain(tab);
    }
  });
});
