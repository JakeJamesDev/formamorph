import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import EntityEditorModal from './EntityEditorModal';
import { SettingsProvider } from '@/contexts/SettingsContext';
import EntityStorageService from '@/services/EntityStorageService';
import { mockTreeLayout, shownTreeRows, treeLayout } from '@/test/treeFitLayout';
import type { Entity, Stat } from '@/types';

/** The Entity Editor modal's trees open folded to fit, and each entity it shows fits fresh. */

vi.mock('@/services/EntityStorageService', () => ({
  default: { getEntityData: vi.fn(), getEntityMetadata: vi.fn().mockResolvedValue([]), storeEntity: vi.fn().mockResolvedValue(undefined) },
}));
vi.mock('@/contexts/GameDataContext', () => ({
  useGameData: () => { throw new Error('no world'); },
  useGameDataOptional: () => null,
  NoWorld: ({ children }: { children: ReactNode }) => children,
}));

// Bond > Pack > (Tamed, Loyal); Bond > Fierce; Lone.
const wolf: Entity = {
  id: 'wolf', name: 'Wolf',
  traitGroups: [{ id: 'bond', name: 'Bond', parentId: null }, { id: 'pack', name: 'Pack', parentId: 'bond' }],
  traits: [
    { id: 'tamed', name: 'Tamed', groupId: 'pack', modifiers: [] },
    { id: 'loyal', name: 'Loyal', groupId: 'pack', modifiers: [] },
    { id: 'fierce', name: 'Fierce', groupId: 'bond', modifiers: [] },
    { id: 'lone', name: 'Lone', modifiers: [] },
  ],
};
const stat = (id: string, name: string, groupId?: string): Stat => ({
  id, name, type: 'number', description: '', min: 0, max: 10, value: 3, regen: 0, descriptors: [], groupId,
});
// Feelings > Moods > (Calm, Wary); Grit.
const hound: Entity = {
  id: 'hound', name: 'Hound',
  statGroups: [{ id: 'feel', name: 'Feelings', parentId: null }, { id: 'moods', name: 'Moods', parentId: 'feel' }],
  stats: [stat('calm', 'Calm', 'moods'), stat('wary', 'Wary', 'moods'), stat('grit', 'Grit')],
};
// Den > Pup.
const fox: Entity = {
  id: 'fox', name: 'Fox',
  traitGroups: [{ id: 'den', name: 'Den', parentId: null }],
  traits: [{ id: 'pup', name: 'Pup', groupId: 'den', modifiers: [] }],
};

const modal = (draft: Entity) => <SettingsProvider><EntityEditorModal entityId={null} draft={draft} onClose={vi.fn()} /></SettingsProvider>;
const openTraits = () => userEvent.click(screen.getByRole('tab', { name: 'Traits' }));
const toggle = (id: string) => fireEvent.click(
  within(document.querySelector<HTMLElement>(`[data-tree-row="${id}"]`)!).getByRole('button', { name: /^(Expand|Collapse) / }),
);

beforeEach(() => {
  localStorage.clear();
  mockTreeLayout();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('Entity Editor modal tree auto-fold', () => {
  it('opens a Traits tree that fits with every group open', async () => {
    render(modal(wolf));
    await openTraits();
    expect(shownTreeRows()).toEqual(['bond', 'pack', 'tamed', 'loyal', 'fierce', 'lone']);
  });

  it('folds the deepest group level first when the Traits tree overflows', async () => {
    // Fully open: 40 + 6 × 44 = 304. Pack folded: 40 + 4 × 44 = 216.
    treeLayout.available = 250;
    render(modal(wolf));
    await openTraits();
    expect(shownTreeRows()).toEqual(['bond', 'pack', 'fierce', 'lone']);
  });

  it('folds the Stats tree the same way', async () => {
    // Fully open: 40 + 5 × 44 = 260. Moods folded: 40 + 3 × 44 = 172.
    treeLayout.available = 200;
    render(modal(hound));
    await userEvent.click(screen.getByRole('tab', { name: 'Stats' }));
    expect(shownTreeRows()).toEqual(['feel', 'moods', 'grit']);
  });

  it('fits the next entity fresh, even after a manual toggle on the last one', async () => {
    treeLayout.available = 250;
    const { rerender } = render(modal(wolf));
    await openTraits();
    toggle('pack');
    expect(shownTreeRows()).toEqual(['bond', 'pack', 'tamed', 'loyal', 'fierce', 'lone']);

    // Fox fully open: 40 + 2 × 44 = 128, so Den folds.
    treeLayout.available = 100;
    rerender(modal(fox));
    await openTraits();
    expect(shownTreeRows()).toEqual(['den']);
  });

  it('fits a stored entity fresh once it loads, not the one it replaces', async () => {
    vi.mocked(EntityStorageService.getEntityData).mockImplementation((id) => Promise.resolve(id === 'wolf' ? wolf : fox));
    const stored = (entityId: string) => <SettingsProvider><EntityEditorModal entityId={entityId} onClose={vi.fn()} /></SettingsProvider>;
    treeLayout.available = 250;
    const { rerender } = render(stored('wolf'));
    await userEvent.click(await screen.findByRole('tab', { name: 'Traits' }));
    expect(shownTreeRows()).toEqual(['bond', 'pack', 'fierce', 'lone']);

    treeLayout.available = 100;
    rerender(stored('fox'));
    await waitFor(() => expect(shownTreeRows()).toEqual(['den']));
  });
});
