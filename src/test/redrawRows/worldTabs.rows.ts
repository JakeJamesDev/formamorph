import { fireEvent, screen, within } from '@testing-library/react';
import { passTime } from '@/test/fakeClock';
import { oneRoutine } from '@/test/routines';
import type { Layout, RedrawRow } from '@/test/redraws';
import { benchEditorWorld, openEditorTab } from '@/test/worldEditorBench';
import type { World } from '@/types';

/** Stats, Traits, Items and Locations: a change on one redraws that tab's own parts. */

const named = (id: string, name: string, order: number) => ({ id, name, description: '', groupId: 'g', order });
const folder = (name: string) => [{ id: 'g', name, parentId: null, order: 0 }];
const WORLD = benchEditorWorld({
  stats: [
    { ...named('a', 'First Stat', 0), type: 'number', min: 0, max: 10, defaultValue: 5 },
    { ...named('b', 'Second Stat', 1), type: 'number', min: 0, max: 10, defaultValue: 5 },
  ],
  statGroups: folder('Stat Folder'),
  traits: [{ ...named('a', 'First Trait', 0), modifiers: [] }, { ...named('b', 'Second Trait', 1), modifiers: [] }],
  traitGroups: folder('Trait Folder'),
  items: [named('a', 'First Item', 0), named('b', 'Second Item', 1)],
  itemGroups: folder('Item Folder'),
  locations: [
    { id: 'p', name: 'Location Folder' },
    { id: 'a', name: 'First Location', parentId: 'p' },
    { id: 'b', name: 'Second Location', parentId: 'p' },
  ],
  entities: [{
    id: 'e', name: 'Lamplighter', kind: 'generic', locations: ['a'],
    routines: oneRoutine([{ id: 'r', place: 'a', weight: 1, schedule: [] }]),
  }],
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
const panelTab = async (list: string, name: string) => {
  fireEvent.mouseDown(within(screen.getByRole('tablist', { name: list })).getByRole('tab', { name }));
  await passTime(100);
};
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

interface Tab {
  tab: RegExp;
  label: string;
  part: string;
  noun: string;
  subTab: string;
  /** Stats and Traits put their own footer under the detail. */
  footer: boolean;
}
const TABS: Tab[] = [
  { tab: /Stats/, label: 'Stats', part: 'stat', noun: 'Stat', subTab: 'Appearance', footer: true },
  { tab: /Traits/, label: 'Traits', part: 'trait', noun: 'Trait', subTab: 'Modifiers', footer: true },
  { tab: /Items/, label: 'Items', part: 'item', noun: 'Item', subTab: 'Descriptions', footer: false },
  { tab: /Locations/, label: 'Locations', part: 'location', noun: 'Location', subTab: 'Presence', footer: false },
];

export const rows: RedrawRow[] = TABS.flatMap(({ tab, label, part, noun, subTab, footer }): RedrawRow[] => {
  const [toolbar, list, detail] = [`${part} toolbar`, `${part} list`, `${part} detail`];
  const feet = footer ? [`${part} footer`] : [];
  // The entity pick holds the Locations selection and panel tab.
  const pick = part === 'location' ? ['entity pick'] : [];
  const selectFirst = async () => { await open(tab); await select(`First ${noun}`); await passTime(2000); };
  return [{
    change: `Fold the ${noun} folder`,
    world: WORLD,
    redraws: [toolbar, list],
    prepare: () => open(tab),
    act: () => {
      const row = screen.getByText(`${noun} Folder`).closest('[aria-label="Drag to reorder or nest"] ~ *')!.parentElement!;
      return press(within(row).getByRole('button', { name: /^(collapse|expand)/i }));
    },
  }, ...(['desktop', 'mobile'] as const).flatMap((layout): RedrawRow[] => [{
    change: `Select another ${noun}`,
    layouts: [layout],
    world: WORLD,
    // Mobile's pushed detail covers the toolbar.
    redraws: [...SELECT, ...pick, list, detail, ...feet, ...(layout === 'mobile' ? ['mobile list holder'] : [])],
    prepare: async () => { await selectFirst(); await back(layout, label); await passTime(2000); },
    act: () => select(`Second ${noun}`),
  }, {
    change: `Open ${label} for the first time`,
    layouts: [layout],
    world: WORLD,
    redraws: [...SWITCH_ON[layout], toolbar, list, detail, ...feet],
    twice: [toolbar, list, 'sections bar'],
    act: async () => { openEditorTab(tab); await passTime(100); },
  }, {
    change: `Open ${label} again`,
    layouts: [layout],
    world: WORLD,
    // The selection is kept, so mobile returns to its pushed detail.
    redraws: [...SWITCH_ON[layout], list, detail, ...feet, ...(layout === 'desktop' ? [toolbar] : [])],
    prepare: async () => { await selectFirst(); await open(/Overview/); },
    act: async () => { openEditorTab(tab); await passTime(100); },
  }]), {
    change: `Change the ${noun} panel's tab`,
    world: WORLD,
    redraws: [detail, 'history place', ...pick],
    prepare: selectFirst,
    act: () => panelTab(`${noun} Fields`, subTab),
  }];
});

// The canvas and the location panel share one pick. Mobile's pushed detail shows them one at a time.
rows.push({
  change: 'Pick an entity on the Presence tab',
  layouts: ['desktop'],
  world: WORLD,
  redraws: ['location list', 'location detail', 'entity pick'],
  prepare: async () => {
    await open(/Locations/);
    await press(screen.getByRole('radio', { name: 'Canvas' }));
    await select('First Location');
    await panelTab('Location Fields', 'Presence');
    await passTime(2000);
  },
  act: () => press(within(screen.getByRole('tabpanel', { name: 'Presence' })).getByText('Lamplighter')),
});
