import { fireEvent, screen } from '@testing-library/react';
import { addOpening } from '@/lib/openings';
import { blankTool } from '@/lib/tools/toolDraft';
import { blankOption } from '@/lib/worldOptions';
import { passTime } from '@/test/fakeClock';
import type { Layout, RedrawRow } from '@/test/redraws';
import { benchEditorWorld, openEditorTab } from '@/test/worldEditorBench';
import type { World } from '@/types';

/** Dictionaries, Placeholders, Tools, Openings and Options: a change on one redraws that tab's own parts. */

const book = (id: string, name: string) => ({ id, name, enabled: true, entries: [{ id: `${id}-e`, name: `${name} Entry`, keywords: [], content: '' }] });
const held = (id: string, name: string) => ({ id, name, values: [{ id: `${id}-v`, text: 'ash' }], groupId: 'g' });
const option = (id: string, name: string) => blankOption('choice', id, name, () => `${id}-c${Math.random()}`);
const tool = (id: string, name: string) => ({ ...blankTool(id), name });
const WORLD = benchEditorWorld({
  dictionaries: [book('a', 'First Book'), book('b', 'Second Book')],
  placeholders: [held('pa', 'First Placeholder'), held('pb', 'Second Placeholder')],
  placeholderGroups: [{ id: 'g', name: 'Placeholder Folder', parentId: null, order: 0 }],
  tools: [tool('ta', 'first_tool'), tool('tb', 'second_tool')],
  options: [option('oa', 'First Option'), option('ob', 'Second Option')],
  locations: [
    { id: 'region', name: 'Region' },
    { id: 'first', name: 'First Place', parentId: 'region', isStarting: true, ...addOpening({}) },
    { id: 'second', name: 'Second Place', parentId: 'region', ...addOpening({}) },
  ],
  entities: [],
  // Only the slices these rows read; the loader fills in the rest.
} as unknown as Partial<World>);

const press = async (element: HTMLElement) => {
  fireEvent.click(element);
  await passTime(100);
};
const open = async (tab: RegExp) => {
  openEditorTab(tab);
  await passTime(2000);
};
const select = (name: string) => press(screen.getAllByText(name)[0]);
/** Mobile's detail covers the list, so a second pick goes back first. */
const back = async (layout: Layout, tab: string) => {
  if (layout === 'mobile') await press(screen.getByRole('button', { name: `Back to ${tab}` }));
};

// The layout parts any tab switch redraws.
const SWITCH_ON: Record<Layout, readonly string[]> = {
  desktop: ['routes', 'list pane', 'section rail', 'detail footer'],
  mobile: ['routes', 'mobile list holder', 'sections bar', 'palette'],
};

const TABS = [
  // A book also scopes the palette and has its own library button. `twice` names the parts a tree draws again.
  { tab: /Dictionary/, label: 'Dictionary', part: 'dictionary', first: 'First Book', second: 'Second Book', fold: /^(collapse|expand) dictionary/i, onSelect: ['palette', 'dictionary actions'], twice: ['toolbar', 'list'], back: true },
  { tab: /Placeholders/, label: 'Placeholders', part: 'placeholder', first: 'First Placeholder', second: 'Second Placeholder', fold: /^(collapse|expand) group/i, onSelect: [], twice: ['toolbar', 'list'], back: true },
  // Tools and Options draw no back arrow on the pushed detail, so mobile picks from the list alone.
  { tab: /Tools/, label: 'Tools', part: 'tool', first: 'first_tool', second: 'second_tool', onSelect: [], twice: [], back: false },
  { tab: /Options/, label: 'Options', part: 'option', first: 'First Option', second: 'Second Option', onSelect: [], twice: [], back: false },
  { tab: /Openings/, label: 'Openings', part: 'opening', first: 'First Place', second: 'Second Place', fold: /^(collapse|expand) Region/i, onSelect: [], twice: [], back: true },
];

export const rows: RedrawRow[] = TABS.flatMap(({ tab, label, part, first, second, fold, onSelect, twice, back: hasBack }): RedrawRow[] => {
  const [toolbar, list, detail] = [`${part} toolbar`, `${part} list`, `${part} detail`];
  const world = { world: WORLD, mode: 'advanced' as const };
  const selectFirst = async () => { await open(tab); await select(first); await passTime(2000); };
  const foldRow: RedrawRow[] = fold ? [{
    change: `Fold a ${label} group`,
    ...world,
    redraws: [toolbar, list],
    prepare: () => open(tab),
    act: () => press(screen.getAllByRole('button', { name: fold })[0]),
  }] : [];
  const pick = (layout: Layout): RedrawRow => (layout === 'mobile' && !hasBack ? {
    change: `Select a ${label} row`,
    layouts: [layout],
    ...world,
    redraws: [list, detail, 'mobile list holder'],
    prepare: () => open(tab),
    act: () => select(first),
  } : {
    change: `Select another ${label} row`,
    layouts: [layout],
    ...world,
    // Mobile's pushed detail covers the toolbar.
    redraws: [list, detail, ...onSelect, ...(layout === 'mobile' ? ['mobile list holder'] : [])],
    prepare: async () => { await selectFirst(); await back(layout, label); await passTime(2000); },
    act: () => select(second),
  });
  return [...foldRow, ...(['desktop', 'mobile'] as const).flatMap((layout): RedrawRow[] => [pick(layout), {
    change: `Open ${label} for the first time`,
    layouts: [layout],
    ...world,
    redraws: [...SWITCH_ON[layout], toolbar, list, detail, ...onSelect.filter((name) => name !== 'palette')],
    twice: [...twice.map((name) => `${part} ${name}`), 'sections bar'],
    act: async () => { openEditorTab(tab); await passTime(100); },
  }, {
    change: `Open ${label} again`,
    layouts: [layout],
    ...world,
    // The selection is kept, so mobile returns to its pushed detail.
    redraws: [...SWITCH_ON[layout], list, detail, ...onSelect, ...(layout === 'desktop' ? [toolbar] : [])],
    prepare: async () => { await selectFirst(); await open(/Stats/); },
    act: async () => { openEditorTab(tab); await passTime(100); },
  }])];
});
