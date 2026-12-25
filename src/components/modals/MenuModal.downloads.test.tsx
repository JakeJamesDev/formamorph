import { beforeEach, describe, expect, it, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { sampleDownloads, type DownloadSample } from '@/lib/downloads/downloadSamples';
import type { Downloads } from '@/lib/downloads/downloads';
import { MenuModal } from './MenuModal';

const app = vi.hoisted(() => ({ source: null as Downloads | null, open: vi.fn() }));
vi.mock('@/lib/downloads/downloadsApp', async (original) => ({
  ...(await original<typeof import('@/lib/downloads/downloadsApp')>()),
  useDownloadsSource: () => app.source!,
  useOpenDownloads: () => app.open,
}));
vi.mock('@/contexts/GameplayContext', async () => {
  const { seededPlaythroughStore } = await import('@/test/seededPlaythroughStore');
  return {
    usePlaythroughStore: seededPlaythroughStore(() => ({})).usePlaythroughStore,
  };
});
vi.mock('@/contexts/useGameViewSlice', () => ({ useGameView: () => '' }));

function mount(sample: DownloadSample, directActions = false) {
  const source = app.source = sampleDownloads(sample);
  const menu = () => (
    <TooltipProvider>
      <MenuModal
        directActions={directActions} onSettingsClick={vi.fn()} onSave={vi.fn()} onLoad={vi.fn()}
        onExit={vi.fn()} onEditWorld={vi.fn()} onShowAiContext={vi.fn()}
      />
    </TooltipProvider>
  );
  const { rerender } = render(menu());
  // A turn draws the header again while its menu is open.
  return { source, drawAgain: () => rerender(menu()) };
}
const more = () => screen.getByRole('button', { name: /^More Actions/ });
const items = () => screen.getAllByRole('button').filter((button) => button !== more()).map((button) => button.textContent?.trim());

beforeEach(() => { app.open.mockReset(); });

describe('downloads in the ⋯ menu of a mobile game', () => {
  it('draws the ring on the button and puts Downloads first', () => {
    mount('progress');
    expect(more()).toHaveAccessibleName('More Actions (Downloads: 41%)');
    expect(more().querySelector('[data-download-ring="41"]')).not.toBeNull();
    fireEvent.click(more());
    expect(items()[0]).toBe('Downloads');
  });

  it('keeps the rows of an open menu when a download starts or ends', () => {
    const { source, drawAgain } = mount('progress');
    fireEvent.click(more());
    const running = items();
    act(() => source.cancel('characterMentions'));
    drawAgain();
    expect(more()).toHaveAccessibleName('More Actions');
    expect(items()).toEqual(running);
    fireEvent.click(more());
    fireEvent.click(more());
    const idle = items();
    expect(idle).not.toContain('Downloads');
    act(() => source.download('characterMentions'));
    drawAgain();
    expect(items()).toEqual(idle);
  });

  it('marks a failure as seen when its row opens the list, and not when the menu only closes', () => {
    const { source } = mount('failed');
    fireEvent.click(more());
    fireEvent.click(more());
    expect(more()).toHaveAccessibleName('More Actions (Downloads: a download failed)');
    fireEvent.click(more());
    fireEvent.click(screen.getByRole('button', { name: 'Downloads' }));
    expect(app.open).toHaveBeenCalledOnce();
    expect(more()).toHaveAccessibleName('More Actions');
    expect(source.getItems()[0].phase).toBe('failed');
  });

  it('has the circle in the desktop row instead', () => {
    mount('progress', true);
    expect(screen.getByRole('button', { name: 'Downloads: 41%' })).toBeInTheDocument();
    expect(more()).toHaveAccessibleName('More Actions');
    fireEvent.click(more());
    expect(items()).not.toContain('Downloads');
  });
});
