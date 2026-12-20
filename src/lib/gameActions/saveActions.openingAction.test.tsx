// Real in-memory storage for saves; must load before anything touches `indexedDB`.
import 'fake-indexeddb/auto';
import { describe, it, expect, vi } from 'vitest';
import { render, act } from '@testing-library/react';
import { GameplayProvider } from '@/contexts/GameplayContext';
import { GameDataProvider } from '@/contexts/GameDataContext';
import { PlaceholderSessionProvider } from '@/contexts/PlaceholderSessionContext';
import { getSaveRecord, putSaveRecord } from '@/components/modals/dbUtils';
import type { SaveRecord } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';
import { SaveActionsHost } from '@/test/saveActionsHost';

vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));
// jsdom has no module workers. The stub stands in for the worker that converts a deep-nested legacy save.
vi.mock('@/lib/saveConversionWorkerUtils', () => ({
  convertSaveFile: async () => ({
    flattenedStates: [],
    convertedData: {
      playerStats: [], playerTraits: [], visibleEntities: [], logEntries: [], gameplayText: '', gameTime: 0,
      characterData: null, choices: [], isGameStarted: true, timestamp: '2020-01-01T00:00:00.000Z',
      worldName: null, playerNotes: '', previousStateIndex: null, stateVersion: 2,
    },
  }),
  terminateWorker: () => {},
}));

const Expose = ({ expose }: { expose: (g: TestGameplay) => void }) => {
  expose(useTestGameplay());
  return null;
};

const mount = () => {
  let live: TestGameplay | null = null;
  render(
    <GameDataProvider>
      <PlaceholderSessionProvider>
        <GameplayProvider><SaveActionsHost>
          <Expose expose={(g) => { live = g; }} />
        </SaveActionsHost></GameplayProvider>
      </PlaceholderSessionProvider>
    </GameDataProvider>,
  );
  return () => {
    if (!live) throw new Error('contexts not available (did the render throw?)');
    return live;
  };
};

describe('opening cue across a save/load round trip', () => {
  it.each([['an Opening Action', 'I walk the pier.'], ['an Opening Narration', '']])('keeps the cue of %s', async (_, cue) => {
    const live = mount();
    await act(async () => { live().setOpeningAction(cue); });
    await act(async () => { await live().saveGame('slot', { overwriteId: `cue-${cue.length}` }); });
    expect((await getSaveRecord(`cue-${cue.length}`) as SaveRecord).openingAction).toBe(cue);

    await act(async () => { live().setOpeningAction('Stale.'); });
    await act(async () => { await live().loadGame(`cue-${cue.length}`, { locations: [] }); });
    expect(live().openingAction).toBe(cue);
  });

  it('writes no field before the opening turn, and loads that save with none', async () => {
    const live = mount();
    await act(async () => { await live().saveGame('slot', { overwriteId: 'cue-absent' }); });
    expect('openingAction' in (await getSaveRecord('cue-absent') as SaveRecord)).toBe(false);

    await act(async () => { live().setOpeningAction('Stale.'); });
    await act(async () => { await live().loadGame('cue-absent', { locations: [] }); });
    expect(live().openingAction).toBeNull();
  });

  it('starts a legacy nested save with none, too', async () => {
    const live = mount();
    await putSaveRecord({ id: 'cue-legacy', name: 'old' } as unknown as SaveRecord);
    await act(async () => { live().setOpeningAction('Stale.'); });
    await act(async () => { expect(await live().loadGame('cue-legacy', { locations: [] })).toBe(true); });
    expect(live().openingAction).toBeNull();
  });
});
