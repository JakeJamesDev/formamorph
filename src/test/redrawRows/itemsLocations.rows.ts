import { act, fireEvent, screen, within } from '@testing-library/react';
import { $getRoot, CONTROLLED_TEXT_INSERTION_COMMAND, getNearestEditorFromDOMNode } from 'lexical';
import { expect } from 'vitest';
import { passTime } from '@/test/fakeClock';
import { newBody } from '@/lib/bodyLayout';
import type { Layout, RedrawRow } from '@/test/redraws';
import { benchEditorWorld, openEditorTab } from '@/test/worldEditorBench';

/** Items and Locations: a typed letter, and a write to a list the tab does not show. */

const WORLD = benchEditorWorld({
  items: [{ id: 'a', name: 'First Item', playerDescription: '', aiDescription: '', order: 0, modifiers: [], equipRequires: [] }],
});

// These draw nothing and read the dirty flag, which the first edit flips. `bench run` scans every list.
const RUNS = ['bench run', 'auto save', 'history host', 'leave'];

const open = async (tab: RegExp, name: string) => {
  openEditorTab(tab);
  await passTime(2000);
  fireEvent.click(screen.getAllByText(name)[0]);
  await passTime(2000);
};
const openItemState = async () => {
  await open(/Items/, 'First Item');
  fireEvent.mouseDown(within(screen.getByRole('tablist', { name: 'Item Fields' })).getByRole('tab', { name: 'Properties' }));
  await passTime(2000);
};
const typeState = async () => {
  fireEvent.change(screen.getByRole('textbox', { name: /^State/ }), { target: { value: 'x' } });
  await passTime(100);
};
/** A letter in the Name chip field, which takes no change event. */
const typeName = async () => {
  const box = screen.getAllByRole('textbox', { name: 'Name' }).find((el) => el.textContent === 'Harbor Steps')!;
  const editor = getNearestEditorFromDOMNode(box)!;
  await act(async () => {
    editor.update(() => { $getRoot().selectEnd(); editor.dispatchCommand(CONTROLLED_TEXT_INSERTION_COMMAND, 'x'); }, { discrete: true });
  });
  expect(box.textContent).toContain('x');
  await passTime(100);
};

const openPins = async () => {
  await open(/Locations/, 'Harbor Steps');
  fireEvent.mouseDown(within(screen.getByRole('tablist', { name: 'Location Fields' })).getByRole('tab', { name: 'Pins' }));
  await passTime(2000);
};

/** The pin facts read many lists, and neither of these. */
const pinsRows: RedrawRow[] = (['desktop', 'mobile'] as const).map((layout) => ({
  change: 'Write items and bodies with a location\'s Pins tab open',
  layouts: [layout],
  world: WORLD,
  mode: 'advanced',
  // `linking host` reads the items, which can be library links.
  redraws: ['history pill', 'save status', 'linking host', ...RUNS],
  still: ['location detail'],
  prepare: openPins,
  act: async (_layout, game) => {
    act(() => { game.setItems([]); game.setBodies([newBody('b', 'Tall')]); });
    await passTime(100);
  },
}));

const TABS = [
  { label: 'Item', part: 'item', prepare: openItemState, type: typeState, alsoType: [] },
  { label: 'Location', part: 'location', prepare: () => open(/Locations/, 'Harbor Steps'), type: typeName, alsoType: ['entity pick'] },
];

export const rows: RedrawRow[] = TABS.flatMap(({ label, part, prepare, type, alsoType }) => (
  ['desktop', 'mobile'] as const).flatMap((layout: Layout): RedrawRow[] => {
  const [toolbar, list, detail] = [`${part} toolbar`, `${part} list`, `${part} detail`];
  return [{
    change: `Type a letter in ${label === 'Item' ? 'an' : 'a'} ${label}`,
    layouts: [layout],
    world: WORLD,
    // `linking host` reads the items and locations, which can be library links. `entity pick` reads the locations.
    redraws: [list, detail, ...(layout === 'desktop' ? [toolbar] : []), 'history pill', 'save status', 'linking host', ...alsoType, ...RUNS],
    prepare,
    act: type,
  }, {
    change: `Write a list the ${label}s tab does not read`,
    layouts: [layout],
    world: WORLD,
    redraws: ['history pill', 'save status', ...RUNS],
    still: [toolbar, list, detail],
    prepare,
    act: async (_layout, game) => {
      act(() => { game.addSkillGroup({ id: 'sg', name: 'Skill Folder', parentId: null, order: 0 }); });
      await passTime(100);
    },
  }];
})).concat(pinsRows);
