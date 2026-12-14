import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { grabSlider } from '@/test/dragSlider';
import type { EntryKind } from '@/lib/entrySplit';
import { PrioritySlider } from './PrioritySlider';

function mount({ kind = 'diaryEntries', limit = 5, share = 0, disabled }: { kind?: EntryKind; limit?: number | null; share?: number; disabled?: boolean } = {}) {
  const onRelease = vi.fn();
  function Stored() {
    const [stored, setStored] = useState(share);
    return <PrioritySlider kind={kind} label="Priority" limit={limit} share={stored} disabled={disabled} onRelease={(next) => { onRelease(next); setStored(next); }} />;
  }
  render(<Stored />);
  return onRelease;
}
const slider = () => screen.getByRole('slider', { name: 'Priority' });
const press = async (key: string) => { slider().focus(); await userEvent.keyboard(`{${key}}`); };
const ends = (newest: string, relevant: string) => {
  expect(screen.getByText(newest)).toBeInTheDocument();
  expect(screen.getByText(relevant)).toBeInTheDocument();
  expect(slider()).toHaveAttribute('aria-valuetext', `${newest}, ${relevant}`);
};

describe('the ends of the slider', () => {
  it.each([
    ['a diary limit', { limit: 5, share: 0.5 }, 'Newest 3', 'Most Relevant 2'],
    ['a diary limit of 1', { limit: 1, share: 1, disabled: true }, 'Newest 1', 'Most Relevant 0'],
    ['no diary limit', { limit: null, share: 0.5, disabled: true }, 'Newest', 'Most Relevant'],
    ['a memory limit', { kind: 'memories' as const, limit: 12, share: 1 }, 'Newest 2', 'Most Relevant 9'],
    ['no memory limit', { kind: 'memories' as const, limit: null, share: 0.3 }, 'Newest 70%', 'Most Relevant 30%'],
  ])('show and say what each one sends with %s', (_, props, newest, relevant) => {
    mount(props);
    ends(newest, relevant);
  });
});

describe('the divided bar', () => {
  const newestSide = () => slider().closest('[data-orientation][aria-disabled]')!.querySelector<HTMLElement>('.bg-dialogue')!.style.right;

  it.each([
    ['all newest', { share: 0 }, '0%'],
    ['an even split of the share', { share: 0.5 }, '40%'],
    ['the most relevant entries that a limit allows', { share: 1 }, '80%'],
    ['a share without a limit', { kind: 'memories' as const, limit: null, share: 0.3 }, '30%'],
    ['only relevant entries', { kind: 'memories' as const, limit: null, share: 1 }, '100%'],
  ])('gives each side the length of what it sends with %s', (_, props, relevantSide) => {
    mount(props);
    expect(newestSide()).toBe(relevantSide);
  });
});

describe('the slider by keyboard', () => {
  it('moves one entry at a time, and says both counts', async () => {
    const onRelease = mount();
    await press('ArrowLeft');
    expect(onRelease).toHaveBeenLastCalledWith(0.25);
    ends('Newest 4', 'Most Relevant 1');
    await press('Home');
    ends('Newest 1', 'Most Relevant 4');
    await press('End');
    ends('Newest 5', 'Most Relevant 0');
    expect(onRelease).toHaveBeenCalledTimes(3);
  });

  it('stops at the newest entries that always go in', async () => {
    const onRelease = mount({ share: 0.9 });
    await press('ArrowLeft');
    await press('Home');
    expect(onRelease).not.toHaveBeenCalled();
    ends('Newest 1', 'Most Relevant 4');
  });

  it('moves in tenths without a limit', async () => {
    const onRelease = mount({ kind: 'memories', limit: null });
    await press('ArrowLeft');
    expect(onRelease).toHaveBeenLastCalledWith(0.1);
    ends('Newest 90%', 'Most Relevant 10%');
  });

  it('does nothing while the slider is disabled', async () => {
    const onRelease = mount({ share: 0.5, disabled: true });
    await press('ArrowLeft');
    expect(onRelease).not.toHaveBeenCalled();
    ends('Newest 3', 'Most Relevant 2');
  });
});

describe('a drag', () => {
  it('shows its counts on the way, and reports the share only when it ends', () => {
    const onRelease = mount();
    const held = grabSlider(slider());
    held.press(1);
    held.move(0.6);
    ends('Newest 3', 'Most Relevant 2');
    held.move(0);
    ends('Newest 1', 'Most Relevant 4');
    expect(onRelease).not.toHaveBeenCalled();
    held.release(0);
    expect(onRelease.mock.calls).toEqual([[1]]);
    ends('Newest 1', 'Most Relevant 4');
  });

  it('reports nothing when it comes back before it ends', () => {
    const onRelease = mount();
    const held = grabSlider(slider());
    held.press(1);
    held.move(0.2);
    held.move(1);
    held.release(1);
    expect(onRelease).not.toHaveBeenCalled();
    ends('Newest 5', 'Most Relevant 0');
  });

  it('that the browser cancels goes back to the stored split', () => {
    const onRelease = mount({ share: 0.5 });
    const held = grabSlider(slider());
    held.press(0.6);
    held.move(0);
    held.cancel(0);
    expect(onRelease).not.toHaveBeenCalled();
    ends('Newest 3', 'Most Relevant 2');
  });
});
