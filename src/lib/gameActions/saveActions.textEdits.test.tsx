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

describe('diary changes in a save', () => {
  it('survive a save and a load: an edit, a kept rewrite, a delete and a delete over a rewrite', async () => {
    const live = mount();
    const layer = {
      t1: { diaries: { Bram: { text: 'I lied to her.', source: 'player' as const } } },
      t2: { diaries: { Bram: { text: 'Again.', source: 'ai' as const }, Wick: { source: 'player' as const, deleted: true as const } } },
      t3: { memory: { text: 'Mine.', source: 'player' as const }, diaries: { bram: { text: 'Hidden.', source: 'player' as const, deleted: true as const } } },
    };
    act(() => live().setTurnTextEdits(layer));
    await act(async () => { await live().saveGame('slot', { overwriteId: 'diaries' }); });
    act(() => live().setTurnTextEdits({}));
    await act(async () => { await live().loadGame('diaries', { locations: [] }); });
    expect(live().turnTextEdits).toEqual(layer);
  });
});

describe('memory changes in a released save', () => {
  it('load onto the text edit layer and save back as that layer only', async () => {
    const live = mount();
    await act(async () => { await live().saveGame('slot', { overwriteId: 'released' }); });
    // The record a released build wrote: the memory changes in their two old fields.
    const written = await getSaveRecord('released') as SaveRecord;
    await putSaveRecord({
      ...written,
      memoryEdits: { t1: { text: 'Rewritten.', source: 'player' }, t2: { text: 'Regenerated.', source: 'ai' } },
      memoryDeleted: ['t2', 't3', 'note-1'],
    } as SaveRecord);

    await act(async () => { await live().loadGame('released', { locations: [] }); });
    expect(live().turnTextEdits).toEqual({
      t1: { memory: { text: 'Rewritten.', source: 'player' } },
      t2: { memory: { text: 'Regenerated.', source: 'ai', deleted: true } },
      t3: { memory: { source: 'player', deleted: true } },
      'note-1': { memory: { source: 'player', deleted: true } },
    });

    await act(async () => { await live().saveGame('slot', { overwriteId: 'released' }); });
    const resaved = await getSaveRecord('released') as SaveRecord & Record<string, unknown>;
    expect(resaved.turnTextEdits).toEqual(live().turnTextEdits);
    expect('memoryEdits' in resaved).toBe(false);
    expect('memoryDeleted' in resaved).toBe(false);
  });
});
