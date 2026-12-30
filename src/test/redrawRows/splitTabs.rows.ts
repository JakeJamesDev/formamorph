import { fireEvent, screen, within } from '@testing-library/react';
import { passTime } from '@/test/fakeClock';
import type { Layout, RedrawRow } from '@/test/redraws';
import { benchEditorWorld, openEditorTab } from '@/test/worldEditorBench';
import type { World } from '@/types';

/** Entities, Effects and Skills: a change on one redraws that tab's own parts. */

const named = (id: string, name: string) => ({ id, name, description: '', groupId: 'g', order: 0 });
const WORLD = benchEditorWorld({
  entities: [
    { id: 'a', name: 'First Entity', playerDescription: '', aiDescription: '', groupId: 'g', order: 0 },
    { id: 'b', name: 'Second Entity', playerDescription: '', aiDescription: '', groupId: 'g', order: 1 },
  ],
  entityGroups: [{ id: 'g', name: 'Entity Folder', parentId: null, order: 0 }],
  effects: [
    { ...named('a', 'First Effect'), duration: { unit: 'turns', amount: 1 } },
    { ...named('b', 'Second Effect'), duration: { unit: 'turns', amount: 1 } },
  ],
  effectGroups: [{ id: 'g', name: 'Effect Folder', parentId: null, order: 0 }],
  skills: [named('a', 'First Skill'), named('b', 'Second Skill')],
  skillGroups: [{ id: 'g', name: 'Skill Folder', parentId: null, order: 0 }],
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
  // An entity also scopes the palette and has its own library button.
  { tab: /Entities/, label: 'Entities', part: 'entity', noun: 'Entity', subTab: 'Descriptions', onSelect: ['palette', 'entity actions'], onOpen: ['entity actions'] },
  { tab: /Effects/, label: 'Effects', part: 'effect', noun: 'Effect', subTab: 'Modifiers', onSelect: [], onOpen: [] },
  { tab: /Skills/, label: 'Skills', part: 'skill', noun: 'Skill', subTab: 'Use', onSelect: [], onOpen: [] },
];

export const rows: RedrawRow[] = TABS.flatMap(({ tab, label, part, noun, subTab, onSelect, onOpen }): RedrawRow[] => {
  const [toolbar, list, detail] = [`${part} toolbar`, `${part} list`, `${part} detail`];
  const selectFirst = async () => { await open(tab); await select(`First ${noun}`); await passTime(2000); };
  return [{
    change: `Fold a ${noun} group`,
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
    redraws: [...SELECT, list, detail, ...onSelect, ...(layout === 'mobile' ? ['mobile list holder'] : [])],
    prepare: async () => { await selectFirst(); await back(layout, label); await passTime(2000); },
    act: () => select(`Second ${noun}`),
  }, {
    change: `Open ${label} for the first time`,
    layouts: [layout],
    world: WORLD,
    redraws: [...SWITCH_ON[layout], toolbar, list, detail, ...onOpen],
    twice: [toolbar, list, 'sections bar'],
    act: async () => { openEditorTab(tab); await passTime(100); },
  }, {
    change: `Open ${label} again`,
    layouts: [layout],
    world: WORLD,
    // The selection is kept, so mobile returns to its pushed detail.
    redraws: [...SWITCH_ON[layout], list, detail, ...onSelect, ...(layout === 'desktop' ? [toolbar] : [])],
    prepare: async () => { await selectFirst(); await open(/Stats/); },
    act: async () => { openEditorTab(tab); await passTime(100); },
  }]), {
    change: `Change the ${noun} panel's tab`,
    world: WORLD,
    redraws: [detail, 'history place'],
    prepare: selectFirst,
    act: async () => {
      fireEvent.mouseDown(within(screen.getByRole('tablist', { name: `${noun} Fields` })).getByRole('tab', { name: subTab }));
      await passTime(100);
    },
  }];
});
