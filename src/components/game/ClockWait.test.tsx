// The status panel clock's Wait popover: stacking steps, "until" a daypart, the preview, and what confirms.
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ClockWait, type ClockWaitProps } from './ClockWait';
import { clockLabel, MAX_TURN_HOURS } from '@/lib/gameClock';

/** 10 elapsed hours: Day 1, 18:00. */
const NOW = 10;

function mount(over: Partial<ClockWaitProps> = {}) {
  const onWait = vi.fn();
  const props: ClockWaitProps = { gameTime: NOW, calendar: undefined, mergedFrom: undefined, disabled: false, label: 'Day 1, evening', tip: 'tip', onWait, ...over };
  const view = render(<ClockWait {...props} />);
  return { onWait, view, props, trigger: () => screen.getByRole('button', { name: `Change Story Time, ${clockLabel(NOW)}` }) };
}
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const preview = () => screen.getByText(/ · /).textContent;
const confirm = () => screen.getByRole('button', { name: 'Wait' });

describe('the clock Wait popover', () => {
  it('opens from the clock by click and by keyboard', async () => {
    const user = userEvent.setup();
    const { trigger } = mount();
    await user.click(trigger());
    expect(screen.getByRole('dialog')).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    trigger().focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('stays shut while locked', async () => {
    const user = userEvent.setup();
    const { trigger } = mount({ disabled: true });
    await user.click(trigger());
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(trigger().getAttribute('aria-disabled')).toBe('true');
  });

  it('does not open by itself once a click made while locked is followed by the unlock', async () => {
    const user = userEvent.setup();
    const { trigger, view, props } = mount({ disabled: true });
    await user.click(trigger());
    view.rerender(<ClockWait {...props} disabled={false} />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('stacks steps, and previews the target, its daypart and the change', async () => {
    const { trigger } = mount();
    fireEvent.click(trigger());
    expect(preview()).toBe('Day 1, 18:00 · Evening · No change');
    press('Add 1 h');
    press('Add 1 h');
    expect(preview()).toBe('Day 1, 20:00 · Night · +2 h');
  });

  it('waits "until" the next start after the target, so twice is two mornings ahead', () => {
    const { trigger, onWait } = mount();
    fireEvent.click(trigger());
    press('Until Morning');
    expect(preview()).toBe('Day 2, 08:00 · Morning · +14 h');
    press('Until Morning');
    expect(preview()).toBe('Day 3, 08:00 · Morning · +1 d 14 h');
    fireEvent.click(confirm());
    expect(onWait).toHaveBeenCalledWith(NOW + 38);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('resets the draft, and confirms nothing while the draft is the current minute', () => {
    const { trigger, onWait } = mount();
    fireEvent.click(trigger());
    expect(confirm().hasAttribute('disabled')).toBe(true);
    press('Add 15 min');
    expect(confirm().hasAttribute('disabled')).toBe(false);
    press('Reset');
    expect(preview()).toBe('Day 1, 18:00 · Evening · No change');
    expect(confirm().hasAttribute('disabled')).toBe(true);
    expect(onWait).not.toHaveBeenCalled();
  });

  it('discards the draft on Cancel and on Escape, and every reopen starts from the current time', async () => {
    const user = userEvent.setup();
    const { trigger, onWait } = mount();
    await user.click(trigger());
    press('Add 4 h');
    press('Cancel');
    await user.click(trigger());
    expect(preview()).toBe('Day 1, 18:00 · Evening · No change');
    press('Add 1 d');
    await user.keyboard('{Escape}');
    await user.click(trigger());
    expect(preview()).toBe('Day 1, 18:00 · Evening · No change');
    expect(onWait).not.toHaveBeenCalled();
  });

  it('disables a step that would pass a year from the start of the merged entry', () => {
    // The merged entry began a year less 2 hours before now, so 1 hour fits and 4 do not.
    const { trigger } = mount({ mergedFrom: NOW + 2 - MAX_TURN_HOURS });
    fireEvent.click(trigger());
    expect(screen.getByRole('button', { name: 'Add 1 h' }).hasAttribute('disabled')).toBe(false);
    expect(screen.getByRole('button', { name: 'Add 4 h' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: 'Until Night' }).hasAttribute('disabled')).toBe(false);
    expect(screen.getByRole('button', { name: 'Until Morning' }).hasAttribute('disabled')).toBe(true);
  });
});
