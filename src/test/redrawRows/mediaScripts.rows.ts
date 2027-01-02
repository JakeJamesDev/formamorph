import { fireEvent, screen } from '@testing-library/react';
import { passTime } from '@/test/fakeClock';
import type { Layout, RedrawRow } from '@/test/redraws';
import { mediaFixtureWorld } from '@/test/mediaFixture';
import { benchEditorWorld, openEditorTab } from '@/test/worldEditorBench';
import type { World } from '@/types';

/** Media and Scripts: a change on one redraws that tab's own parts. Media has no groups to fold. */

const script = (id: string, name: string) => ({ id, name, timing: 'after', code: 'return 1;' });
const SCRIPT_WORLD = benchEditorWorld({
  scripts: [script('a', 'First Script'), script('b', 'Second Script')],
} as unknown as Partial<World>);
// One hit on Stats and one on Scripts, so a step of Find crosses tabs.
const FIND_WORLD = benchEditorWorld({
  stats: [{ id: 's', name: 'Zebra Stat', type: 'number', value: 1, min: 0, max: 10, description: '' }],
  scripts: [script('a', 'Zebra Script')],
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
const back = async (layout: Layout, tab: string) => {
  if (layout === 'mobile') await press(screen.getByRole('button', { name: `Back to ${tab}` }));
};
const card = (index: number) => press(document.querySelectorAll<HTMLElement>('[data-media-card]')[index]);
const row = (name: string) => press(screen.getAllByText(new RegExp(name))[0]);

// The layout parts any tab switch redraws, and the parts that draw nothing but read the open tab.
const RUNS = ['surface run', 'scripts run', 'import media run', 'entity pick', 'layout host', 'history place', 'detail panel'];
const SWITCH_ON: Record<Layout, readonly string[]> = {
  desktop: [...RUNS, 'routes', 'list pane', 'section rail', 'detail footer'],
  mobile: [...RUNS, 'routes', 'mobile list holder', 'sections bar', 'palette'],
};

const TABS = [
  {
    tab: /^Media/, label: 'Media', part: 'media', world: mediaFixtureWorld() as World, noun: 'image',
    selectFirst: () => card(0), selectSecond: () => card(1),
    // The Media tab has its own buttons under the list.
    onOpen: ['media actions'], twiceOnOpen: ['sections bar'], footer: [] as string[],
  },
  {
    tab: /Scripts/, label: 'Scripts', part: 'script', world: SCRIPT_WORLD, noun: 'script',
    selectFirst: () => row('First Script'), selectSecond: () => row('Second Script'),
    onOpen: [] as string[], twiceOnOpen: ['script toolbar', 'script list', 'sections bar'], footer: ['script footer'],
  },
];

export const rows: RedrawRow[] = [{
  change: 'Fold a Scripts group',
  world: SCRIPT_WORLD,
  mode: 'advanced',
  redraws: ['script toolbar', 'script list'],
  prepare: () => open(/Scripts/),
  act: () => press(screen.getByRole('button', { name: 'Collapse After the AI' })),
}, ...(['desktop', 'mobile'] as const).map((layout): RedrawRow => ({
  change: 'Find moves to a hit on the Scripts tab',
  layouts: [layout],
  world: FIND_WORLD,
  mode: 'advanced',
  // Mobile's pushed detail covers the toolbar.
  redraws: ['find bar', 'selection run', ...SWITCH_ON[layout], 'script list', 'script detail', 'script footer', ...(layout === 'desktop' ? ['script toolbar'] : [])],
  twice: ['script list', 'script toolbar'],
  prepare: async () => {
    await open(/Stats/);
    if (layout === 'mobile') await press(screen.getByRole('button', { name: 'Find and replace' }));
    await passTime(2000);
    fireEvent.change(screen.getByRole('textbox', { name: layout === 'mobile' ? 'Find' : 'Search World' }), { target: { value: 'Zebra' } });
    await passTime(2000);
  },
  act: () => press(screen.getByRole('button', { name: 'Next match' })),
})), ...TABS.flatMap(({ tab, label, part, world, noun, selectFirst, selectSecond, onOpen, twiceOnOpen, footer }): RedrawRow[] => {
  const [toolbar, list, detail] = [`${part} toolbar`, `${part} list`, `${part} detail`];
  // The Scripts run holds the Scripts selection.
  const runs = part === 'script' ? ['scripts run'] : [];
  const prepareSelected = async () => { await open(tab); await selectFirst(); await passTime(2000); };
  return (['desktop', 'mobile'] as const).flatMap((layout): RedrawRow[] => [{
    change: `Select another ${noun}`,
    layouts: [layout],
    world,
    mode: 'advanced',
    redraws: [...SELECT, ...runs, list, detail, ...footer, ...(layout === 'mobile' ? ['mobile list holder'] : [])],
    prepare: async () => { await prepareSelected(); await back(layout, label); await passTime(2000); },
    act: selectSecond,
  }, {
    change: `Open ${label} for the first time`,
    layouts: [layout],
    world,
    mode: 'advanced',
    redraws: [...SWITCH_ON[layout], toolbar, list, detail, ...footer, ...onOpen],
    twice: twiceOnOpen,
    act: async () => { openEditorTab(tab); await passTime(100); },
  }, {
    change: `Open ${label} again`,
    layouts: [layout],
    world,
    mode: 'advanced',
    // The selection is kept, so mobile returns to its pushed detail.
    redraws: [...SWITCH_ON[layout], list, detail, ...footer, ...onOpen, ...(layout === 'desktop' ? [toolbar] : [])],
    prepare: async () => { await prepareSelected(); await open(/Stats/); },
    act: async () => { openEditorTab(tab); await passTime(100); },
  }]);
})];
