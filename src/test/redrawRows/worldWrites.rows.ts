import { act, fireEvent, screen } from '@testing-library/react';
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
): RedrawRow[] => (['desktop', 'mobile'] as const).map((layout) => ({
  change,
  layouts: [layout],
  world: WORLD,
  // Past the history pill and the save status, these draw nothing. `bench run`: its scan measures and checks
  // every list, the written one included. `auto save`, `history host` (the editor actions' inputs) and `leave`
  // read the dirty flag, which this write flips.
  redraws: ['history pill', 'save status', 'bench run', 'auto save', 'history host', 'leave', ...(layout === 'desktop' ? onDesktop : [])],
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

export const rows: RedrawRow[] = [
  ...row('Write a list the Effects tab does not read', ['effect toolbar', 'effect list', 'effect detail'],
    (game) => game.addItemGroup({ id: 'g', name: 'Item Folder', parentId: null, order: 0 })),
  // The + menu reads the world its Modifiers name. Mobile's pushed detail covers the toolbar.
  ...row('Write a list the Effects list does not show', ['effect list'],
    (game) => game.setBodies([newBody('b', 'Tall')]), ['effect toolbar']),
];
