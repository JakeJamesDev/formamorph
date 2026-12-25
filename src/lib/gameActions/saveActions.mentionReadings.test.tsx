// Real in-memory storage for saves; must load before anything touches `indexedDB`.
import 'fake-indexeddb/auto';
import { describe, it, expect, vi } from 'vitest';
import { render, act } from '@testing-library/react';
import { GameplayProvider } from '@/contexts/GameplayContext';
import { GameDataProvider } from '@/contexts/GameDataContext';
import { PlaceholderSessionProvider } from '@/contexts/PlaceholderSessionContext';
import { getSaveRecord } from '@/components/modals/dbUtils';
import type { SaveRecord } from '@/types';
import type { MentionReadingMap } from '@/lib/coref/mentionReadings';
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

const READINGS: MentionReadingMap = {
  'turn-1': {
    model: 'small', version: 3, textHash: '12:abc',
    reading: { mentions: [{ start: 0, end: 4, entityId: 'mira' }, { start: 6, end: 9, entityId: null }], quotes: [{ start: 10, end: 12, speaker: 'mira' }] },
  },
};

describe('mention readings across a save/load round trip', () => {
  it('loads every turn’s reading back', async () => {
    const live = mount();
    await act(async () => { live().setMentionReadings(READINGS); });
    await act(async () => { await live().saveGame('slot', { overwriteId: 'readings-roundtrip' }); });

    await act(async () => { live().setMentionReadings({}); });
    await act(async () => { await live().loadGame('readings-roundtrip', { locations: [] }); });
    expect(live().mentionReadings).toEqual(READINGS);
  });

  it('writes no field when there are none, so a save with the feature off is unchanged', async () => {
    const live = mount();
    await act(async () => { await live().saveGame('slot', { overwriteId: 'readings-absent' }); });
    const record = await getSaveRecord('readings-absent') as SaveRecord;
    expect('mentionReadings' in record).toBe(false);

    await act(async () => { live().setMentionReadings(READINGS); });
    await act(async () => { await live().loadGame('readings-absent', { locations: [] }); });
    expect(live().mentionReadings).toEqual({});
  });
});
