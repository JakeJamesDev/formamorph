import { act, fireEvent, screen } from '@testing-library/react';
import { expect } from 'vitest';
import { passTime } from '@/test/fakeClock';
import { newBody } from '@/lib/bodyLayout';
import type { RedrawRow } from '@/test/redraws';
import { benchEditorWorld, openEditorTab } from '@/test/worldEditorBench';
import type { World } from '@/types';

/** A write to a world list redraws no part that does not read it. */
const WORLD = benchEditorWorld({
  effects: [{ id: 'a', name: 'First Effect', description: '', order: 0, duration: { unit: 'turns', amount: 1 } }],
} as unknown as Partial<World>);

const row = (
  change: string, still: readonly string[], write: (game: Parameters<RedrawRow['act']>[1]) => void, onDesktop: readonly string[] = [],
  everywhere: readonly string[] = [],
): RedrawRow[] => (['desktop', 'mobile'] as const).map((layout) => ({
  change,
  layouts: [layout],
  world: WORLD,
  // Past the history pill and the save status, these draw nothing. `bench run`: its scan measures and checks
  // every list, the written one included. `auto save`, `history host` (the editor actions' inputs) and `leave`
  // read the dirty flag, which this write flips.
  redraws: ['history pill', 'save status', 'bench run', 'auto save', 'history host', 'leave', ...everywhere,
    ...(layout === 'desktop' ? onDesktop : [])],
  still,
  prepare: async () => {
    openEditorTab(/Effects/);
    await passTime(2000);
    fireEvent.click(screen.getAllByText('First Effect')[0]);
    await passTime(2000);
  },
  act: async (_layout, game) => {
    act(() => { write(game); });
    await passTime(100);
  },
}));

const LINKS = ['linking host'];
const NAMED = { id: 'e', name: 'Lamplighter', playerDescription: '', aiDescription: '', groupId: null, order: 0 };
/** The World tab's placeholder fields. An entity with no placeholders of its own names nothing in them. */
const entityNameRows: RedrawRow[] = (['desktop', 'mobile'] as const).map((layout) => ({
  change: 'Type an entity\'s name while a placeholder field shows',
  layouts: [layout],
  world: benchEditorWorld({ entities: [NAMED] } as unknown as Partial<World>),
  // `linking host` and `entity pick` read the entities.
  redraws: ['history pill', 'save status', 'bench run', 'auto save', 'history host', 'leave', 'linking host', 'entity pick'],
  still: ['overview form', 'world details'],
  prepare: async () => {
    await passTime(2000);
    expect(document.querySelector('[contenteditable="true"]'), 'a placeholder field shows').not.toBeNull();
  },
  act: async (_layout, game) => {
    act(() => { game.updateEntity({ ...NAMED, name: 'Lamplighters' }); });
    await passTime(100);
  },
}));

const pinlessRows = entityNameRows.map((row): RedrawRow => ({
  ...row,
  change: 'Write a location with no pins while a placeholder field shows',
  // A trait holds a pin, so the field has rows to compare.
  world: benchEditorWorld({
    entities: [NAMED], traits: [{ id: 'sworn', name: 'Sworn', placeholderPins: [{ placeholderId: 'ghost', value: 'Oathshade' }] }],
  } as unknown as Partial<World>),
  // `linking host` and `entity pick` read the locations too, so the entity row's parts redraw.
  act: async (_layout, game) => {
    act(() => { game.addLocation({ id: 'pier', name: 'Pier' } as never); });
    await passTime(100);
  },
}));

export const rows: RedrawRow[] = [
  ...row('Write a list the Effects tab does not read', ['effect toolbar', 'effect list', 'effect detail'],
    (game) => game.addItemGroup({ id: 'g', name: 'Item Folder', parentId: null, order: 0 })),
  // The + menu reads the world its Modifiers name. Mobile's pushed detail covers the toolbar.
  ...row('Write a list the Effects list does not show', ['effect list'],
    (game) => game.setBodies([newBody('b', 'Tall')]), ['effect toolbar']),
  // The Effect's Tags field reads no whole list, so a write leaves the inside of the detail alone. The Scripts tab's
  // boxes complete against these names, so they redraw when it is open.
  // `linking host` reads these three lists, which can hold library links.
  ...row('Write items with an Effect open', ['effect detail'], (game) => game.setItems([
    { id: 'i', name: 'Lamp', playerDescription: '', aiDescription: '', order: 0, modifiers: [], equipRequires: [] },
  ]), ['effect toolbar'], LINKS),
  ...row('Write dictionaries with an Effect open', ['effect detail'],
    (game) => game.addDictionary({ id: 'd', name: 'Lore', enabled: true, entries: [] }), [], LINKS),
  ...row('Write entity folders with an Effect open', ['effect detail'],
    (game) => game.addEntityGroup({ id: 'eg', name: 'Crew', parentId: null, order: 0 }), [], LINKS),
  ...entityNameRows,
  ...pinlessRows,
];
