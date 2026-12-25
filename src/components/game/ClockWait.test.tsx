// The status panel clock's Wait popover: stacking steps, "until" a daypart, the preview, and what confirms.
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ClockWait, type ClockWaitProps } from './ClockWait';
import { clockLabel, MAX_TURN_HOURS } from '@/lib/gameClock';
import { setDeviceRegionForTests } from '@/i18n/formatLocale';

/** 10 elapsed hours: Day 1, 18:00. */
const NOW = 10;

function mount(over: Partial<ClockWaitProps> = {}) {
  const onSetClock = vi.fn();
  const props: ClockWaitProps = { gameTime: NOW, calendar: undefined, mergedFrom: undefined, disabled: false, label: 'Day 1, evening', tip: 'tip', onSetClock, ...over };
  const view = render(<ClockWait {...props} />);
  return { onSetClock, view, props, trigger: () => screen.getByRole('button', { name: `Change Story Time, ${clockLabel(props.gameTime, props.calendar)}` }) };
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
    const { trigger, onSetClock } = mount();
    fireEvent.click(trigger());
    press('Until Morning');
    expect(preview()).toBe('Day 2, 08:00 · Morning · +14 h');
    press('Until Morning');
    expect(preview()).toBe('Day 3, 08:00 · Morning · +1 d 14 h');
    fireEvent.click(confirm());
    expect(onSetClock).toHaveBeenCalledWith(NOW + 38);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('resets the draft, and confirms nothing while the draft is the current minute', () => {
    const { trigger, onSetClock } = mount();
    fireEvent.click(trigger());
    expect(confirm().hasAttribute('disabled')).toBe(true);
    press('Add 15 min');
    expect(confirm().hasAttribute('disabled')).toBe(false);
    press('Reset');
    expect(preview()).toBe('Day 1, 18:00 · Evening · No change');
    expect(confirm().hasAttribute('disabled')).toBe(true);
    expect(onSetClock).not.toHaveBeenCalled();
  });

  it('discards the draft on Cancel and on Escape, and every reopen starts from the current time', async () => {
    const user = userEvent.setup();
    const { trigger, onSetClock } = mount();
    await user.click(trigger());
    press('Add 4 h');
    press('Cancel');
    await user.click(trigger());
    expect(preview()).toBe('Day 1, 18:00 · Evening · No change');
    press('Add 1 d');
    await user.keyboard('{Escape}');
    await user.click(trigger());
    expect(preview()).toBe('Day 1, 18:00 · Evening · No change');
    expect(onSetClock).not.toHaveBeenCalled();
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

describe('the clock Set Time tab', () => {
  const openSet = async (over: Partial<ClockWaitProps> = {}) => {
    const user = userEvent.setup();
    const mounted = mount(over);
    await user.click(mounted.trigger());
    await user.click(screen.getByRole('tab', { name: 'Set Time' }));
    return { ...mounted, user };
  };
  const setConfirm = () => screen.getByRole('button', { name: 'Set Time' });
  const cell = (name: string) => screen.getByRole('button', { name });
  const column = (index: number) => document.querySelectorAll<HTMLElement>('[data-time-column]')[index];
  const hour = (name: string) => within(column(0)).getByRole('button', { name });
  const minute = (name: string) => within(column(1)).getByRole('button', { name });

  it('shows 12-hour columns with a meridiem in a US locale', async () => {
    setDeviceRegionForTests('en-US');
    await openSet();
    expect(hour('6').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('radio', { name: 'PM' }).getAttribute('aria-checked')).toBe('true');
  });

  it('offers no half of the opening day that lies wholly before the opening', async () => {
    setDeviceRegionForTests('en-US');
    await openSet({ gameTime: 0, calendar: { startHour: 14 } });
    expect(screen.getByRole('radio', { name: 'AM' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('radio', { name: 'PM' }).hasAttribute('disabled')).toBe(false);
    fireEvent.click(cell('Next Day'));
    expect(screen.getByRole('radio', { name: 'AM' }).hasAttribute('disabled')).toBe(false);
  });

  it('shows 24-hour columns with no meridiem in a German locale', async () => {
    setDeviceRegionForTests('de-DE');
    await openSet();
    expect(hour('18').getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByRole('radio', { name: 'PM' })).toBeNull();
  });

  it('steps whole days, and stops at the opening day', async () => {
    setDeviceRegionForTests('de-DE');
    await openSet();
    expect(cell('Previous Day').hasAttribute('disabled')).toBe(true);
    fireEvent.click(cell('Next Day'));
    expect(preview()).toBe('Day 2, 18:00 · Evening · +1 d');
    fireEvent.click(cell('Previous Day'));
    expect(preview()).toBe('Day 1, 18:00 · Evening · No change');
    expect(cell('Previous Day').hasAttribute('disabled')).toBe(true);
  });

  it('sets an exact earlier time, and confirms it as the target', async () => {
    setDeviceRegionForTests('de-DE');
    const { onSetClock } = await openSet();
    fireEvent.click(hour('15'));
    fireEvent.click(minute('25'));
    expect(preview()).toBe('Day 1, 15:25 · Afternoon · −2 h 35 min');
    fireEvent.click(setConfirm());
    expect(onSetClock).toHaveBeenCalledWith(7 + 25 / 60);
  });

  it('offers no hour before the opening on the opening day, and clamps a day step to the opening minute', async () => {
    setDeviceRegionForTests('de-DE');
    const { onSetClock } = await openSet();
    expect(hour('07').hasAttribute('disabled')).toBe(true);
    expect(hour('08').hasAttribute('disabled')).toBe(false);
    fireEvent.click(cell('Next Day'));
    fireEvent.click(hour('05'));
    fireEvent.click(cell('Previous Day'));
    expect(preview()).toBe('Day 1, 08:00 · Morning · −10 h');
    fireEvent.click(setConfirm());
    expect(onSetClock).toHaveBeenCalledWith(0);
  });

  it('counts the shown time as no change by story minute, a sub-minute remainder included', async () => {
    setDeviceRegionForTests('de-DE');
    await openSet({ gameTime: NOW + 1 / 200 });
    expect(setConfirm().hasAttribute('disabled')).toBe(true);
    fireEvent.click(hour('18'));
    expect(setConfirm().hasAttribute('disabled')).toBe(true);
    fireEvent.click(hour('19'));
    expect(setConfirm().hasAttribute('disabled')).toBe(false);
  });

  it('keeps the current minute until the player picks one', async () => {
    setDeviceRegionForTests('de-DE');
    const { onSetClock } = await openSet({ gameTime: NOW + 13 / 60 });
    fireEvent.click(hour('17'));
    expect(preview()).toBe('Day 1, 17:13 · Evening · −1 h');
    fireEvent.click(setConfirm());
    expect(onSetClock).toHaveBeenCalledWith(9 + 13 / 60);
  });
});
