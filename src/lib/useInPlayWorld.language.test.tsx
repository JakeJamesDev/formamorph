import { describe, expect, it, vi } from 'vitest';
import { act, screen } from '@testing-library/react';
import { useMemo } from 'react';
import { accentText } from '../../electron/generatedLanguage.cjs';
import { i18n } from '@/i18n/instance';
import { TEST_LANGUAGE } from '@/test/testLanguage';
import { renderInGame } from '@/test/gamePanels';
import { lockLinePlain } from './inPlayWorld';
import { useInPlayWorld } from './useInPlayWorld';
import type { GameLocation, WorldOption } from '@/types';

vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));

const GATE: WorldOption = { id: 'gate', name: 'Gate Open', type: 'boolean', shownToPlayer: true, midGame: false, default: false };
// Old Town opens only once the gate is open; the player stands at the Docks.
const OLD_TOWN: GameLocation = { id: 'oldTown', name: 'Old Town', unlockedWhen: [{ all: [{ kind: 'option', id: 'gate' }] }] };
const DOCKS: GameLocation = { id: 'docks', name: 'Docks', isStarting: true };

/** Holds the lock line the way a screen does: worked out once per In-Play World object. */
const LockLineReader = () => {
  const world = useInPlayWorld();
  const line = useMemo(() => {
    const found = world.lockLine('oldTown');
    return found ? lockLinePlain(found, (text) => text) : '';
  }, [world]);
  return <p data-testid="lock-line">{line}</p>;
};

describe('a UI Language change', () => {
  it('shows a locked place’s lock line in the new UI Language with no data change', async () => {
    renderInGame(<LockLineReader />, {
      world: { locations: [OLD_TOWN, DOCKS], options: [GATE] },
      seed: (gameplay) => gameplay.setCurrentLocation(DOCKS),
    });
    const line = screen.getByTestId('lock-line');
    expect(line).toHaveTextContent('Gate Open is on');

    await act(() => i18n.changeLanguage(TEST_LANGUAGE));

    expect(line).toHaveTextContent(`Gate Open ${accentText('is on')}`);
    expect(line).not.toHaveTextContent('Gate Open is on');
  });
});
