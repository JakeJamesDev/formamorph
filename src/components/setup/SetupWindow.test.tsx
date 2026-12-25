import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Button } from '@/components/ui/button';
import { DOUBLE_CLICK_GUARD_MS } from '@/lib/useLingering';
import { SetupWindow } from './SetupWindow';

const onNext = vi.fn();
const onBack = vi.fn();
const onDismiss = vi.fn();

const setup = (number: number, count: number) => (
  <SetupWindow
    open
    image="cover.webp"
    number={number}
    count={count}
    onBack={number > 1 ? onBack : undefined}
    onDismiss={onDismiss}
    step={{ title: `Question ${number}`, line: `Line ${number}`, footer: <Button onClick={onNext}>Next</Button> }}
  />
);
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('the setup window', () => {
  it('ignores a click on its buttons for the guard time after each step opens', () => {
    const view = render(setup(1, 2));
    pass(DOUBLE_CLICK_GUARD_MS - 1);
    press('Next');
    expect(onNext).not.toHaveBeenCalled();
    pass(1);
    press('Next');
    expect(onNext).toHaveBeenCalledOnce();

    view.rerender(setup(2, 2));
    press('Next');
    press('Back');
    expect(onNext).toHaveBeenCalledOnce();
    expect(onBack).not.toHaveBeenCalled();
    pass(DOUBLE_CLICK_GUARD_MS);
    press('Back');
    expect(onBack).toHaveBeenCalledOnce();
  });

  it('puts the focus on the title of each step, and names the dialog by its title and line', () => {
    const view = render(setup(1, 2));
    expect(screen.getByRole('heading', { name: 'Question 1' })).toHaveFocus();
    expect(screen.getByRole('dialog', { name: 'Question 1' })).toHaveAccessibleDescription('Line 1');
    expect(screen.getByRole('heading', { name: 'Question 1' })).toHaveAccessibleDescription('Step 1 of 2');

    act(() => screen.getByRole('button', { name: 'Next' }).focus());
    view.rerender(setup(2, 2));
    expect(screen.getByRole('heading', { name: 'Question 2' })).toHaveFocus();
    expect(screen.getByRole('heading', { name: 'Question 2' })).toHaveAccessibleDescription('Step 2 of 2 Line 2');
    expect(screen.getByRole('dialog', { name: 'Question 2' })).toHaveAccessibleDescription('Line 2');
  });

  it('shows the step bars only with more than one step', () => {
    const view = render(setup(1, 1));
    expect(screen.queryByText(/^Step/)).not.toBeInTheDocument();

    view.rerender(setup(1, 3));
    expect(screen.getByText('Step 1 of 3')).toBeInTheDocument();
  });
});
