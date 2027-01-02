import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { useState } from 'react';
import { useTreeCollapseStore } from '@/components/treeCollapse';
import { listEditorToolbar, useListEditorList, type ListSideAdapter, type ListToolbarAdapter } from '@/components/listEditorHooks';
import { useListSearch } from '@/components/listToolbarHooks';
import { panelWorld, renderPanelBench, withEditorProviders } from '@/test/panelBench';
import { useWorldEntitiesList, useWorldEntitiesToolbar } from './useWorldEntitiesAdapter';
import { useWorldSkillsList, useWorldSkillsToolbar } from './useWorldSkillsAdapter';
import { useWorldStatsList, useWorldStatsToolbar } from './useWorldStatsAdapter';
import { useWorldTraitsList, useWorldTraitsToolbar } from './useWorldTraitsAdapter';
import type { World } from '@/types';

/** The toolbar the view draws apart from its list, for the four tabs that build it from their own reads. */

vi.mock('../services/WorldStorageService', () => ({
  default: { initialize: vi.fn(), getWorldMetadata: vi.fn().mockResolvedValue([]), storeWorld: vi.fn().mockResolvedValue(undefined) },
}));
vi.mock('react-toastify', () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() }, ToastContainer: () => null }));

type Bench = { selectedId: string | null; onSelect: (id: string | null) => void };
type Tab = { toolbar: ListToolbarAdapter; list: ListSideAdapter };

const library = { onAddFromLibrary: () => {}, onImport: () => {} };

const useEntities = ({ selectedId, onSelect }: Bench): Tab => {
  const collapse = useTreeCollapseStore().stateFor('entities');
  const toolbar = useWorldEntitiesToolbar({ onSelect, collapse, library });
  return { toolbar, list: useWorldEntitiesList({ selectedId, onSelect, collapse, library, pendingLinks: [] }).adapter };
};
const useSkills = ({ selectedId, onSelect }: Bench): Tab => {
  const collapse = useTreeCollapseStore().stateFor('skills');
  return { toolbar: useWorldSkillsToolbar({ onSelect, collapse }), list: useWorldSkillsList({ selectedId, onSelect, collapse }) };
};
const useStats = ({ selectedId, onSelect }: Bench): Tab => {
  const collapse = useTreeCollapseStore().stateFor('stats');
  return { toolbar: useWorldStatsToolbar({ onSelect, collapse }), list: useWorldStatsList({ selectedId, onSelect, collapse }).adapter };
};
const useTraits = ({ selectedId, onSelect }: Bench): Tab => {
  const collapse = useTreeCollapseStore().stateFor('traits');
  return { toolbar: useWorldTraitsToolbar({ onSelect, collapse }), list: useWorldTraitsList({ selectedId, onSelect, collapse }).adapter };
};

/** `whole` draws the list adapter's own bar, as a host that mounts both halves as one does. */
const Toolbar = ({ useTab, whole }: { useTab: (bench: Bench) => Tab; whole?: boolean }) => {
  const [selectedId, onSelect] = useState<string | null>(null);
  const search = useListSearch();
  const { toolbar, list } = useTab({ selectedId, onSelect });
  const parts = useListEditorList(list, { selectedId, onSelect, search });
  return <>{listEditorToolbar(whole ? list : toolbar, { search })('', { after: false })}{parts.list}</>;
};

const row = (id: string, name: string, groupId: string | null) => ({
  id, name, groupId, order: 0, modifiers: [], descriptors: [], type: 'number', min: 0, max: 10, value: 1,
});
const folder: { id: string; name: string; parentId: string | null; order: number }[] = [{ id: 'g', name: 'Folder', parentId: null, order: 0 }];

const TABS = [
  { label: 'Entities', useTab: useEntities, items: 'entities', groups: 'entityGroups', add: 'Add Entity' },
  { label: 'Skills', useTab: useSkills, items: 'skills', groups: 'skillGroups', add: 'Add Skill' },
  { label: 'Stats', useTab: useStats, items: 'stats', groups: 'statGroups', add: 'Add Stat' },
  { label: 'Traits', useTab: useTraits, items: 'traits', groups: 'traitGroups', add: 'Add Trait' },
] as const;

beforeEach(() => { localStorage.clear(); });

describe.each(TABS)('the $label toolbar', ({ label, useTab, items, groups, add }) => {
  const full = [row('inside', 'Inside', 'g'), row('loose', 'Loose', null)];
  const mount = ({ whole = false, held = full, folders = folder } = {}) => renderPanelBench(
    panelWorld({ [items]: held, [groups]: folders } as unknown as Partial<World>),
    'advanced', withEditorProviders(<Toolbar useTab={useTab} whole={whole} />),
  );
  const collapseAll = () => screen.queryByRole('button', { name: new RegExp(`^Collapse all ${label}$`, 'i') });
  const pick = (name: string) => {
    fireEvent.click(screen.getByRole('button', { name: `Add to ${label}` }));
    fireEvent.click(screen.getByRole('button', { name }));
  };
  const lastOrder = (list: unknown) => (list as { order?: number }[]).at(-1)!.order;

  // The folder and the loose item fill the root's first two places.
  it('adds an item and a group after everything at the root', () => {
    const { ctx } = mount();
    pick(add);
    expect(lastOrder(ctx()[items])).toBe(2);
    pick('Add Group');
    expect(lastOrder(ctx()[groups])).toBe(3);
  });

  it('names an added item and group after the typed search', () => {
    const { ctx } = mount();
    const type = (name: string) => fireEvent.change(screen.getByRole('searchbox'), { target: { value: name } });
    type('Heron');
    pick(add);
    type('Reeds');
    pick('Add Group');
    expect((ctx()[items] as { name: string }[]).at(-1)!.name).toBe('Heron');
    expect((ctx()[groups] as { name: string }[]).at(-1)!.name).toBe('Reeds');
  });

  it.each([['the tab\'s toolbar', false], ['the whole adapter\'s bar', true]])('collapses every folder at once from %s', (_from, whole) => {
    mount({ whole });
    expect(screen.getByText('Inside')).toBeInTheDocument();
    fireEvent.click(collapseAll()!);
    expect(screen.queryByText('Inside')).toBeNull();
  });

  it('offers Collapse All for folders that hold no item', () => {
    mount({ held: [], folders: [...folder, { id: 'sub', name: 'Sub', parentId: 'g', order: 0 }] });
    expect(collapseAll()).toBeEnabled();
  });
});

describe('an empty Skills tab', () => {
  it('draws the empty hint in the list', () => {
    renderPanelBench(panelWorld({ skills: [], skillGroups: [] } as Partial<World>), 'advanced', withEditorProviders(<Toolbar useTab={useSkills} />));
    expect(screen.getByText('Add a Skill an entity can use')).toBeInTheDocument();
  });
});

describe('the Traits toolbar over a linked group', () => {
  const LINKED = panelWorld({
    traitGroups: [
      { id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints', order: 0 },
      { id: 'vows', name: 'Vows', parentId: 'bp', order: 0 },
    ],
    traits: [{ id: 'oath', name: 'Oath', groupId: 'vows', modifiers: [], order: 0 }],
    entities: [{ id: 'ash', name: 'Ash', traitLinks: [{ id: 'l1', originalId: 'vows', kind: 'group', originalName: 'Vows', groupId: null }] }],
  } as unknown as Partial<World>);

  it('collapses the linked group too, so it stays closed when its entity opens again', () => {
    renderPanelBench(LINKED, 'advanced', withEditorProviders(<Toolbar useTab={useTraits} />));
    expect(screen.getAllByText('Oath')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: /^Collapse all traits$/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Expand all traits$/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Collapse all traits$/i }));
    expect(screen.queryByText('Oath')).toBeNull();
  });
});
