import { describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { accentText } from '../../../electron/generatedLanguage.cjs';
import { i18n } from '@/i18n/instance';
import { TEST_LANGUAGE } from '@/test/testLanguage';
import { serverEvent } from '@/test/serverEvents';
import { ContestBar } from './ContestBar';

describe('a UI Language change', () => {
  it('shows the contest picker’s section names in the new UI Language with no data change', async () => {
    const running = serverEvent({ id: 'now', title: 'Spring Contest' });
    // A decided contest the bar cannot date files under the undated section.
    const undated = serverEvent({
      id: 'old', title: 'Lost Contest', startsAt: '', endsAt: '', resultsAnnouncedAt: running.startsAt,
      placements: [{ place: 1, worldName: 'Ash', authorName: 'an author', worldId: 'w1' }],
    });
    const user = userEvent.setup();
    render(<ContestBar contest={running} contests={[running, undated]} onSelect={() => {}} entryCount={2} />);
    await user.click(screen.getByRole('combobox'));
    expect(screen.getByText('Current')).toBeInTheDocument();
    expect(screen.getByText('Undated')).toBeInTheDocument();

    await act(() => i18n.changeLanguage(TEST_LANGUAGE));

    expect(screen.getByText(accentText('Current'))).toBeInTheDocument();
    expect(screen.getByText(accentText('Undated'))).toBeInTheDocument();
    expect(screen.queryByText('Current')).toBeNull();
    expect(screen.queryByText('Undated')).toBeNull();
  });
});
