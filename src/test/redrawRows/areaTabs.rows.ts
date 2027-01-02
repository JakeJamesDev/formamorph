import { act, fireEvent, screen } from '@testing-library/react';
import { $getRoot, type LexicalEditor } from 'lexical';
import { expect } from 'vitest';
import { passTime } from '@/test/fakeClock';
import type { Layout, RedrawRow } from '@/test/redraws';
import { benchEditorWorld, openEditorTab } from '@/test/worldEditorBench';
import type { Currency, World } from '@/types';

/** Entities, Stats, Traits and Skills: a typed letter, and a write to a list the tab does not show. */

const WORLD = benchEditorWorld({
  entities: [{ id: 'e', name: 'First Entity', playerDescription: '', aiDescription: '', groupId: null, order: 0 }],
  stats: [{ id: 's', name: 'First Stat', type: 'number', value: 1, min: 0, max: 10, descriptors: [] }],
  traits: [{ id: 't', name: 'First Trait', playerDescription: '', aiDescription: '', groupId: null, order: 0, modifiers: [] }],
  skills: [{ id: 'k', name: 'First Skill', description: '', order: 0 }],
} as unknown as Partial<World>);

const COIN: Currency = { id: 'c', name: 'Coin', backing: { kind: 'name' } };

type Write = (game: Parameters<RedrawRow['act']>[1]) => void;
const writeCurrencies: Write = (game) => game.setCurrencies([COIN]);
// The Stat detail's script box reads the currency names, for its completions. No part of it reads item folders.
const writeItemFolders: Write = (game) => game.addItemGroup({ id: 'ig', name: 'Item Folder', parentId: null, order: 0 });

const TABS = [
  { tab: /Entities/, label: 'Entities', part: 'entity', name: 'First Entity', linked: true, write: writeCurrencies },
  { tab: /Stats/, label: 'Stats', part: 'stat', name: 'First Stat', linked: true, write: writeItemFolders },
  { tab: /Traits/, label: 'Traits', part: 'trait', name: 'First Trait', linked: true, write: writeCurrencies },
  { tab: /Skills/, label: 'Skills', part: 'skill', name: 'First Skill', linked: false, write: writeCurrencies },
];

const selectFirst = async (tab: RegExp, name: string) => {
  openEditorTab(tab);
  await passTime(2000);
  fireEvent.click(screen.getAllByText(name)[0]);
  await passTime(2000);
};
/** Types at the end of the name field: a plain input, or a chip editor driven through its own Lexical editor. */
const type = async (name: string) => {
  const input = screen.queryByDisplayValue(name);
  if (input) fireEvent.change(input, { target: { value: `${name}x` } });
  else {
    const box = [...document.querySelectorAll('[contenteditable="true"]')].find((el) => el.textContent === name);
    expect(box, `the field that holds ${name}`).toBeDefined();
    const { __lexicalEditor: editor } = box as unknown as { __lexicalEditor: LexicalEditor };
    await act(async () => { editor.update(() => { $getRoot().selectEnd().insertText('x'); }, { discrete: true }); });
  }
  await passTime(100);
};

// These draw nothing. `bench run` scans every list; the rest read the dirty flag, which the write flips.
const RUNS = ['history pill', 'save status', 'bench run', 'auto save', 'history host', 'leave'];

export const rows: RedrawRow[] = TABS.flatMap(({ tab, label, part, name, linked, write }): RedrawRow[] => (
  (['desktop', 'mobile'] as const).flatMap((layout: Layout): RedrawRow[] => [{
    change: `Type one letter in a ${label} field`,
    layouts: [layout],
    world: WORLD,
    // `linking host` reads the list, to name it in the library link dialogs; `entity pick` for the map.
    redraws: [`${part} list`, `${part} detail`, 'history pill', 'bench run', ...(linked ? ['linking host'] : []), ...(part === 'entity' ? ['entity pick'] : []),
      // The footer's library control compares the selected entity with its library copy.
      ...(part === 'entity' ? ['entity actions'] : [])],
    // The world is already dirty, so the save status holds.
    prepare: async () => { await selectFirst(tab, name); await type(name); await passTime(5000); },
    act: () => type(`${name}x`),
  }, {
    change: `Write a list the ${label} tab does not show`,
    layouts: [layout],
    world: WORLD,
    redraws: RUNS,
    still: [`${part} list`, `${part} detail`],
    prepare: () => selectFirst(tab, name),
    act: async (_layout, game) => {
      act(() => { write(game); });
      await passTime(100);
    },
  }])
));
