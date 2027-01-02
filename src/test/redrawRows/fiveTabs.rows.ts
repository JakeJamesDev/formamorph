import { fireEvent, screen, within } from '@testing-library/react';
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

// A selection moves the open tab's layout and the History place, and the selection check reads it.
const SELECT = ['layout host', 'history place', 'selection run', 'detail panel'];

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

// The layout parts any tab switch redraws, and the parts that draw nothing but read the open tab.
const RUNS = ['surface run', 'scripts run', 'import media run', 'entity pick', 'layout host', 'history place', 'detail panel'];
const SWITCH_ON: Record<Layout, readonly string[]> = {
  desktop: [...RUNS, 'routes', 'list pane', 'section rail', 'detail footer'],
  mobile: [...RUNS, 'routes', 'mobile list holder', 'sections bar', 'palette'],
};

const TABS = [
  // A book also scopes the palette and has its own library button. `twice` names the parts a tree draws again.
  { tab: /Dictionary/, label: 'Dictionary', part: 'dictionary', first: 'First Book', second: 'Second Book', fold: /^(collapse|expand) dictionary/i, subTab: { strip: 'Dictionary Fields', to: 'Placeholders' }, onSelect: ['palette', 'dictionary actions'], twice: ['toolbar', 'list'] },
  { tab: /Placeholders/, label: 'Placeholders', part: 'placeholder', first: 'First Placeholder', second: 'Second Placeholder', fold: /^(collapse|expand) group/i, subTab: { strip: 'Placeholder Fields', to: 'Pins' }, onSelect: [], twice: ['toolbar', 'list'] },
  { tab: /Tools/, label: 'Tools', part: 'tool', first: 'first_tool', second: 'second_tool', onSelect: [], twice: [] },
  { tab: /Options/, label: 'Options', part: 'option', first: 'First Option', second: 'Second Option', onSelect: [], twice: [] },
  { tab: /Openings/, label: 'Openings', part: 'opening', first: 'First Place', second: 'Second Place', fold: /^(collapse|expand) Region/i, onSelect: [], twice: [] },
];

export const rows: RedrawRow[] = TABS.flatMap(({ tab, label, part, first, second, fold, subTab, onSelect, twice }): RedrawRow[] => {
  const [toolbar, list, detail] = [`${part} toolbar`, `${part} list`, `${part} detail`];
  const world = { world: WORLD, mode: 'advanced' as const };
  const feet = part === 'placeholder' ? ['placeholder footer'] : [];
  const selectFirst = async () => { await open(tab); await select(first); await passTime(2000); };
  const foldRow: RedrawRow[] = fold ? [{
    change: `Fold a ${label} group`,
    ...world,
    redraws: [toolbar, list],
    prepare: () => open(tab),
    act: () => press(screen.getAllByRole('button', { name: fold })[0]),
  }] : [];
  const subTabRow: RedrawRow[] = subTab ? [{
    change: `Change the ${part} panel's tab`,
    ...world,
    redraws: [detail, 'history place'],
    prepare: selectFirst,
    act: async () => {
      fireEvent.mouseDown(within(screen.getByRole('tablist', { name: subTab.strip })).getByRole('tab', { name: subTab.to }));
      await passTime(100);
    },
  }] : [];
  const pick = (layout: Layout): RedrawRow => ({
    change: `Select another ${label} row`,
    layouts: [layout],
    ...world,
    // Mobile's pushed detail covers the toolbar.
    redraws: [...SELECT, list, detail, ...feet, ...onSelect, ...(layout === 'mobile' ? ['mobile list holder'] : [])],
    prepare: async () => { await selectFirst(); await back(layout, label); await passTime(2000); },
    act: () => select(second),
  });
  return [...foldRow, ...subTabRow, ...(['desktop', 'mobile'] as const).flatMap((layout): RedrawRow[] => [pick(layout), {
    change: `Open ${label} for the first time`,
    layouts: [layout],
    ...world,
    redraws: [...SWITCH_ON[layout], toolbar, list, detail, ...feet, ...onSelect.filter((name) => name !== 'palette')],
    twice: [...twice.map((name) => `${part} ${name}`), 'sections bar'],
    act: async () => { openEditorTab(tab); await passTime(100); },
  }, {
    change: `Open ${label} again`,
    layouts: [layout],
    ...world,
    // The selection is kept, so mobile returns to its pushed detail.
    redraws: [...SWITCH_ON[layout], list, detail, ...feet, ...onSelect, ...(layout === 'desktop' ? [toolbar] : [])],
    prepare: async () => { await selectFirst(); await open(/Stats/); },
    act: async () => { openEditorTab(tab); await passTime(100); },
  }])];
});
