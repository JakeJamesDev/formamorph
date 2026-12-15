// The status panel clock opens the Wait popover on the latest page between turns, and is locked otherwise (Q3).
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { renderRightPanel, type PanelHarnessOptions } from '@/test/gamePanels';

vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));

const TURNS = [{ narration: 'One.', turnId: 't1' }, { narration: 'Two.', turnId: 't2' }];
const clock = () => screen.getByRole('button', { name: /^Change Story Time/ });
const opens = () => {
  fireEvent.click(clock());
  return screen.queryByRole('dialog') !== null;
};

describe('the status panel clock', () => {
  it('waits on the latest page between turns', () => {
    const onSetClock = vi.fn();
    renderRightPanel({ onSetClock }, { turns: TURNS });
    expect(opens()).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Add 1 h' }));
    fireEvent.click(screen.getByRole('button', { name: 'Wait' }));
    expect(onSetClock).toHaveBeenCalledTimes(1);
  });

  const locked: [string, Parameters<typeof renderRightPanel>[0], PanelHarnessOptions][] = [
    ['on a past page', {}, { turns: TURNS, page: 1 }],
    ['while a turn runs', {}, { turns: TURNS, seed: (g) => g.setIsWaitingForAI(true) }],
    ['while a panel action runs', { actionsBusy: true }, { turns: TURNS }],
  ];
  it.each(locked)('is locked %s', (_name, props, options) => {
    renderRightPanel({ onSetClock: vi.fn(), ...props }, options);
    expect(opens()).toBe(false);
    expect(clock().getAttribute('aria-disabled')).toBe('true');
  });
});
