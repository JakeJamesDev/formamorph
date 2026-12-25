// Real in-memory storage for saves; must load before anything touches `indexedDB`.
import 'fake-indexeddb/auto';
import { describe, it, expect, vi } from 'vitest';
import { render, act } from '@testing-library/react';
import { GameplayProvider } from '@/contexts/GameplayContext';
import { GameDataProvider } from '@/contexts/GameDataContext';
import { PlaceholderSessionProvider } from '@/contexts/PlaceholderSessionContext';
import { getAllSaveRecords, getSaveRecord, putSaveRecord } from '@/components/modals/dbUtils';
import type { ImageAttachment, SaveRecord } from '@/types';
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

const image = (id: string): ImageAttachment => ({ id, mime: 'image/webp', dataUrl: `data:image/webp;base64,${id}` });

describe('action attachments across a save/load round trip', () => {
  it('loads every turn and image back in order', async () => {
    const live = mount();
    const map = { 'turn-1': [image('a'), image('b')], 'turn-2': [image('c')] };
    await act(async () => { live().setActionAttachments(map); });
    await act(async () => { await live().saveGame('slot', { overwriteId: 'attach-roundtrip' }); });

    await act(async () => { live().setActionAttachments({}); });
    await act(async () => { await live().loadGame('attach-roundtrip', { locations: [] }); });
    expect(live().actionAttachments).toEqual(map);
  });

  it('writes the map into an autosave too, so every save is self-contained', async () => {
    const live = mount();
    await act(async () => { live().setActionAttachments({ 'turn-1': [image('a')] }); });
    await act(async () => { await live().autosaveGame(); });
    const record = (await getAllSaveRecords() as SaveRecord[]).find((r) => r.isAutosave)!;
    expect(record.actionAttachments).toEqual({ 'turn-1': [image('a')] });
  });

  it('writes no field when there are none, and loads that save with none', async () => {
    const live = mount();
    await act(async () => { await live().saveGame('slot', { overwriteId: 'attach-absent' }); });
    const record = await getSaveRecord('attach-absent') as SaveRecord;
    expect('actionAttachments' in record).toBe(false);

    // Images and pending files from an earlier playthrough must not survive the load.
    await act(async () => {
      live().setActionAttachments({ stale: [image('z')] });
      live().setPendingAttachments([image('p')]);
    });
    await act(async () => { await live().loadGame('attach-absent', { locations: [] }); });
    expect(live().actionAttachments).toEqual({});
    expect(live().pendingAttachments).toEqual([]);
  });

  it('starts a legacy nested save with none, too', async () => {
    const live = mount();
    // A deep-nested save has no currentState, so it takes the conversion path.
    await putSaveRecord({ id: 'attach-legacy', name: 'old' } as unknown as SaveRecord);
    await act(async () => {
      live().setActionAttachments({ stale: [image('z')] });
      live().setPendingAttachments([image('p')]);
    });
    await act(async () => { expect(await live().loadGame('attach-legacy', { locations: [] })).toBe(true); });
    expect(live().actionAttachments).toEqual({});
    expect(live().pendingAttachments).toEqual([]);
  });
});
