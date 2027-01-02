import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { ITEM_EFFECTS_NOTE, SKILL_EFFECTS_NOTE } from '@/lib/lockedChips';
import { panelWorld, renderPanelBench, withEditorProviders } from '@/test/panelBench';
import type { Item, Skill, Stat, World } from '@/types';
import { overviewPanelTabsFor, type OverviewPlace } from '@/views/overviewPanelTabs';
import WorldDetailsManager from './WorldDetailsManager';

/** The warning for a missing effects chip, in the panel over the real world store. */

vi.mock('../services/WorldStorageService', () => ({
  default: { initialize: vi.fn(), getWorldMetadata: vi.fn().mockResolvedValue([]), storeWorld: vi.fn().mockResolvedValue(undefined) },
}));
vi.mock('@/lib/jsonFileWorkerUtils', () => ({ serializeJsonBlob: vi.fn(), parseJsonText: vi.fn(), terminateWorker: vi.fn() }));
vi.mock('@/lib/useDanbooruTags', () => ({ useDanbooruTags: () => [] }));

const MINE = 'Set the changes this turn made.';
const row = { id: 'r1', kind: 'stat', statId: 'warmth', facet: 'value', amount: 5 } as const;
// Each cast stands for the fields that the panel does not read.
const warmth = { id: 'warmth', name: 'Warmth', type: 'number', value: 50, min: 0, max: 100 } as unknown as Stat;
const tonic = { id: 'tonic', name: 'Kelp Tonic', modifiers: [] } as unknown as Item;
const warmTonic: Item = { ...tonic, modifiers: [{ ...row, when: 'used' }] };
const mend: Skill = { id: 'mend', name: 'Mend', description: '', target: 'self', rows: [row] };

function Panel() {
  const [place, setPlace] = useState<OverviewPlace>({ tab: 'prompts', kind: 'statUpdates' });
  return <WorldDetailsManager place={place} onPlaceChange={setPlace} tabs={overviewPanelTabsFor(true)} />;
}

const open = (over: Partial<World>, text = MINE) => {
  const base = panelWorld({});
  const bench = renderPanelBench(
    panelWorld({ worldOverview: { ...base.worldOverview, promptOverrides: { statUpdatesPrompt: text } }, ...over }),
    'advanced', withEditorProviders(<Panel />),
  );
  return { ...bench, prompt: () => bench.ctx().getWorldData().worldOverview.promptOverrides?.statUpdatesPrompt };
};
const addButton = (chip: string) => screen.queryByRole('button', { name: `Add ${chip}` });

describe('the missing effects chip warning', () => {
  it('follows the world as an item effect comes and goes, and leaves the prompt as written', async () => {
    const bench = open({ items: [tonic] });
    await screen.findByRole('button', { name: 'Undo' });
    expect(addButton('Item Effects')).toBeNull();

    act(() => bench.ctx().updateItem(warmTonic));
    expect(addButton('Item Effects')).toBeInTheDocument();
    expect(bench.prompt()).toBe(MINE);

    act(() => bench.ctx().updateItem(tonic));
    expect(addButton('Item Effects')).toBeNull();
  });

  it('names the chip that its button adds', async () => {
    open({ items: [warmTonic], skills: [mend], stats: [warmth] });
    await screen.findByRole('button', { name: 'Add Skill Effects' });
    expect(screen.getAllByRole('status').map((line) => line.querySelector('strong')?.textContent)).toEqual(['Item Effects', 'Skill Effects']);
  });

  it('adds each chip with its shipped note, in the shipped order', async () => {
    const bench = open({ items: [warmTonic], skills: [mend], stats: [warmth] });
    fireEvent.click(await screen.findByRole('button', { name: 'Add Skill Effects' }));
    await waitFor(() => expect(addButton('Skill Effects')).toBeNull());
    expect(bench.prompt()).toBe(`${MINE}${SKILL_EFFECTS_NOTE}`);

    fireEvent.click(addButton('Item Effects')!);
    await waitFor(() => expect(addButton('Item Effects')).toBeNull());
    expect(bench.prompt()).toBe(`${MINE}${ITEM_EFFECTS_NOTE}${SKILL_EFFECTS_NOTE}`);
  });
});
