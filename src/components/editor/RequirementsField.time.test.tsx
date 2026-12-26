import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { ADD_FIRST, ADD_TO_REQUIREMENT, FieldHarness, sentences, writtenRequirements } from '@/test/requirements';
import type { Requirement } from '@/types';

const field = (initial: Requirement[] = [], offWorld = false) => render(<FieldHarness initial={initial} offWorld={offWorld} />);
const pickTime = async (button: string) => {
  fireEvent.click(screen.getByRole('button', { name: button }));
  fireEvent.click(await screen.findByRole('option', { name: /^Time of Day/ }));
};
/** Opens the set token, whose popover holds the daypart toggles. */
const openToken = () => fireEvent.click(screen.getByRole('button', { name: /^Time of day:/ }));
const daypart = (name: string) => within(screen.getByRole('toolbar', { name: 'Time of day' })).getByRole('button', { name });

describe('a time Condition in the Requirements editor', () => {
  it('adds an empty, broken token with no owner page, on and off world', async () => {
    for (const offWorld of [false, true]) {
      const { unmount } = field([], offWorld);
      await pickTime(ADD_FIRST);
      expect(writtenRequirements()).toEqual([{ all: [{ kind: 'time', dayparts: [] }] }]);
      const token = screen.getByRole('button', { name: 'Time of day: pick a time' });
      expect(token).toHaveAttribute('data-broken');
      expect(token).toHaveAccessibleDescription('No time of day is picked.');
      openToken();
      expect(daypart('Night')).toHaveAttribute('aria-pressed', 'false');
      unmount();
    }
  });

  it('edits the dayparts in clock order and lets the last one go off', () => {
    field([{ all: [{ kind: 'time', dayparts: ['night'] }] }]);
    openToken();
    expect(daypart('Night')).toBeEnabled();
    fireEvent.click(daypart('Evening'));
    expect(writtenRequirements()).toEqual([{ all: [{ kind: 'time', dayparts: ['night', 'evening'] }] }]);
    expect(sentences()).toEqual(['It is evening or night and…']);
    fireEvent.click(daypart('Night'));
    expect(writtenRequirements()).toEqual([{ all: [{ kind: 'time', dayparts: ['evening'] }] }]);
    fireEvent.click(daypart('Evening'));
    expect(writtenRequirements()).toEqual([{ all: [{ kind: 'time', dayparts: [] }] }]);
  });

  it('flips to Not and back, keeping its dayparts, and edits them while negated', () => {
    field([{ all: [{ kind: 'time', dayparts: ['night'] }] }]);
    fireEvent.click(screen.getByRole('button', { name: 'Change to “is not”' }));
    expect(writtenRequirements()).toEqual([{ all: [{ kind: 'time', dayparts: ['night'], not: true }] }]);
    expect(sentences()).toEqual(['It is not night and…']);
    openToken();
    fireEvent.click(daypart('Dawn'));
    expect(writtenRequirements()).toEqual([{ all: [{ kind: 'time', dayparts: ['night', 'dawn'], not: true }] }]);
    expect(sentences()).toEqual(['It is not night or dawn and…']);
  });

  it('flips back to the plain verb, keeping its dayparts', () => {
    field([{ all: [{ kind: 'time', dayparts: ['night'], not: true }] }]);
    fireEvent.click(screen.getByRole('button', { name: 'Change to “is”' }));
    expect(writtenRequirements()).toEqual([{ all: [{ kind: 'time', dayparts: ['night'] }] }]);
  });

  it('a Requirement takes one time Condition', async () => {
    field([{ all: [{ kind: 'time', dayparts: ['night'] }] }]);
    fireEvent.click(screen.getByRole('button', { name: ADD_TO_REQUIREMENT }));
    expect(await screen.findByRole('option', { name: /^Time of Day/ })).toHaveAttribute('aria-disabled', 'true');
  });
});
