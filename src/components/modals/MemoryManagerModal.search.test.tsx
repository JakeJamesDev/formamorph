import { namesAsStored } from '@/lib/turnParticipants';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryManagerModal } from './MemoryManagerModal';

vi.mock('@/contexts/GameplayContext', async () => {
  const { seededPlaythroughStore } = await import('@/test/seededPlaythroughStore');
  return {
    usePlaythroughStore: seededPlaythroughStore(() => ({})).usePlaythroughStore,
    useGameplay: () => ({ calendar: undefined }),
  };
});
vi.mock('@/contexts/SettingsContext', () => ({
  useSettings: () => ({ memoryDigests: true, narrationVerbatimTurns: 2, aiClock: false }),
}));
vi.mock('@/components/HelpButton', () => ({ HelpButton: () => null }));

afterEach(cleanup);

describe('the Memory Manager search', () => {
  it('empties the box and keeps the cursor in it when the X is selected', async () => {
    const user = userEvent.setup();
    render(<MemoryManagerModal participants={namesAsStored} isOpen onOpenChange={() => {}} />);
    const box = screen.getByPlaceholderText('Search memories');
    await user.type(box, 'harbor');

    await user.click(screen.getByRole('button', { name: 'Clear Search' }));

    expect(box).toHaveValue('');
    expect(box).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Clear Search' })).not.toBeInTheDocument();
  });
});
