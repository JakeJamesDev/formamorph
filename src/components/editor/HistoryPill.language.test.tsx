// Must load before the services: their constructors open IndexedDB.
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useEffect } from 'react';
import { accentText } from '../../../electron/generatedLanguage.cjs';
import { i18n } from '@/i18n/instance';
import { TEST_LANGUAGE } from '@/test/testLanguage';
import { GameDataProvider, useGameData } from '@/contexts/GameDataContext';
import { TooltipProvider } from '@/components/ui/tooltip';
import { HistoryPill } from './HistoryPill';
import type { Stat, World } from '@/types';

const stat = (id: string): Stat => ({ id, name: id, value: 50, min: 0, max: 100 } as unknown as Stat);

// A world with only the slices this test writes; loadWorldData fills the rest.
const world = {
  id: 'w-history-language', version: '3.0.0',
  worldOverview: { name: 'Sedge Landing', description: '', author: '', thumbnail: null, bgm: null, systemPrompt: '', tags: [] },
  stats: [stat('hunger'), stat('thirst')],
  locations: [], entities: [], traits: [], statUpdates: [],
} as unknown as World;

type Handle = ReturnType<typeof useGameData>;

const Loader = ({ onReady }: { onReady: (ctx: Handle) => void }) => {
  const ctx = useGameData();
  useEffect(() => { ctx.loadWorldData(world); /* once */ }, []); // eslint-disable-line react-hooks/exhaustive-deps
  onReady(ctx);
  return null;
};

describe('a UI Language change', () => {
  it('shows the History rows in the new UI Language with no data change', async () => {
    let ctx!: Handle;
    render(
      <GameDataProvider>
        <TooltipProvider>
          <Loader onReady={(c) => { ctx = c; }} />
          <HistoryPill />
        </TooltipProvider>
      </GameDataProvider>,
    );
    await waitFor(() => expect(ctx.worldLoaded).toBe(true));
    await act(async () => { ctx.removeStat('thirst'); });

    fireEvent.click(screen.getByRole('button', { name: 'History' }));
    const list = () => within(screen.getByRole('dialog'));
    expect(list().getByText('Remove Stat')).toBeInTheDocument();

    await act(() => i18n.changeLanguage(TEST_LANGUAGE));

    expect(list().getByText(accentText('Remove Stat'))).toBeInTheDocument();
    expect(list().queryByText('Remove Stat')).toBeNull();
  });
});
