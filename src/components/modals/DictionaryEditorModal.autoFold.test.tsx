import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import DictionaryEditorModal from './DictionaryEditorModal';
import { SettingsProvider } from '@/contexts/SettingsContext';
import DictionaryStorageService from '@/services/DictionaryStorageService';
import { GameDataProvider } from '@/contexts/GameDataContext';
import { mockTreeLayout, shownTreeRows, treeLayout } from '@/test/treeFitLayout';
import type { Dictionary } from '@/types';

/** The Dictionary Editor modal's entry tree opens folded to fit, and each dictionary it shows fits fresh. */

vi.mock('@/services/DictionaryStorageService', () => ({
  default: { getDictionaryData: vi.fn(), getDictionaryMetadata: vi.fn().mockResolvedValue([]), storeDictionary: vi.fn() },
}));

// The GameData provider opens IndexedDB on mount, which jsdom has none of.
vi.mock('@/services/WorldStorageService', () => ({
  default: {
    initialize: vi.fn(),
    getWorldMetadata: vi.fn().mockResolvedValue([]),
    storeWorld: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('react-toastify', () => ({
  toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() },
  ToastContainer: () => null,
}));

// Before: Reed, Mist. After: Dragon, Lantern, Ferry. The modal opens on Reed, so Before stays open.
const fen: Dictionary = {
  id: 'fen', name: 'Fen Lore', enabled: true,
  entries: [
    { id: 'reed', name: 'Reed', key: ['reed'], value: 'Grows tall.', position: 'before' },
    { id: 'mist', name: 'Mist', key: ['mist'], value: 'Rolls in.', position: 'before' },
    { id: 'dragon', name: 'Dragon', key: ['dragon'], value: 'A big lizard.' },
    { id: 'lantern', name: 'Lantern', key: ['lantern'], value: 'Burns blue.' },
    { id: 'ferry', name: 'Ferry', key: ['ferry'], value: 'Crosses at dusk.' },
  ],
};
// Before: Ash. After: Ember, Cinder.
const hearth: Dictionary = {
  id: 'hearth', name: 'Hearth Lore', enabled: true,
  entries: [
    { id: 'ash', name: 'Ash', key: ['ash'], value: 'Cold now.', position: 'before' },
    { id: 'ember', name: 'Ember', key: ['ember'], value: 'Still warm.' },
    { id: 'cinder', name: 'Cinder', key: ['cinder'], value: 'Glows.' },
  ],
};

const modal = (draft: Dictionary) => (
  <SettingsProvider>
    <GameDataProvider>
      <DictionaryEditorModal dictionaryId={null} draft={draft} onClose={vi.fn()} />
    </GameDataProvider>
  </SettingsProvider>
);
const listShown = () => waitFor(() => expect(screen.getByPlaceholderText('Search or add new entries')).toBeInTheDocument());

beforeEach(() => {
  localStorage.clear();
  mockTreeLayout();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('Dictionary Editor modal tree auto-fold', () => {
  it('opens a tree that fits with both zones open', async () => {
    render(modal(fen));
    await listShown();
    expect(shownTreeRows()).toEqual(['fen:before', 'reed', 'mist', 'fen:after', 'dragon', 'lantern', 'ferry']);
  });

  it('folds the zones that do not hold the selection when the tree overflows', async () => {
    // Fully open: 40 + 7 × 44 + 3 frames × 20 = 408. After folded: 40 + 4 × 44 + 2 × 20 = 256.
    treeLayout.available = 300;
    render(modal(fen));
    await listShown();
    expect(shownTreeRows()).toEqual(['fen:before', 'reed', 'mist', 'fen:after']);
  });

  it('fits the next dictionary fresh, even after a manual toggle on the last one', async () => {
    treeLayout.available = 300;
    const { rerender } = render(modal(fen));
    await listShown();
    fireEvent.click(document.querySelector<HTMLElement>('[data-tree-row="fen:after"]')!);
    expect(shownTreeRows()).toContain('ferry');

    // Hearth fully open: 40 + 5 × 44 + 3 × 20 = 320. After folded: 40 + 3 × 44 + 2 × 20 = 212.
    rerender(modal(hearth));
    await waitFor(() => expect(shownTreeRows()).toEqual(['hearth:before', 'ash', 'hearth:after']));
  });

  it('fits a stored dictionary fresh once it loads, not the one it replaces', async () => {
    vi.mocked(DictionaryStorageService.getDictionaryData).mockImplementation((id) => Promise.resolve(id === 'fen' ? fen : hearth));
    const stored = (dictionaryId: string) => (
      <SettingsProvider><GameDataProvider><DictionaryEditorModal dictionaryId={dictionaryId} onClose={vi.fn()} /></GameDataProvider></SettingsProvider>
    );
    treeLayout.available = 300;
    const { rerender } = render(stored('fen'));
    await waitFor(() => expect(shownTreeRows()).toEqual(['fen:before', 'reed', 'mist', 'fen:after']));

    rerender(stored('hearth'));
    await waitFor(() => expect(shownTreeRows()).toEqual(['hearth:before', 'ash', 'hearth:after']));
  });
});
