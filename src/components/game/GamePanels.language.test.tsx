import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import { accentText } from '../../../electron/generatedLanguage.cjs';
import { i18n } from '@/i18n/instance';
import { TEST_LANGUAGE } from '@/test/testLanguage';
import { renderRightPanel } from '@/test/gamePanels';

vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));

const BRAVE = { id: 't-brave', name: 'Brave', modifiers: [], playerToggle: true };
// Plate Armor needs Paladin, which the player does not hold, so its row is locked.
const AUTHORED = [
  BRAVE,
  { id: 't-paladin', name: 'Paladin', modifiers: [], playerToggle: true },
  { id: 't-plate', name: 'Plate Armor', modifiers: [], playerToggle: true, requires: [{ all: [{ kind: 'trait' as const, id: 't-paladin' }] }] },
];

describe('a UI Language change', () => {
  it('shows a locked trait’s Requirements in the traits tab in the new UI Language with no data change', async () => {
    renderRightPanel({}, {
      turns: [{ action: 'look around', narration: 'The yard is quiet.', turnId: 't1' }],
      world: { traits: AUTHORED },
      seed: (gameplay) => {
        gameplay.setGlobalTraits([BRAVE]);
        gameplay.setActiveTab('traits');
      },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Disabled/ }));
    expect(screen.getByText('Requires: Paladin is active.')).toBeInTheDocument();

    await act(() => i18n.changeLanguage(TEST_LANGUAGE));

    expect(screen.getByText(`${accentText('Requires:')} Paladin ${accentText('is active')}.`)).toBeInTheDocument();
    expect(screen.queryByText('Requires: Paladin is active.')).toBeNull();
  });
});
