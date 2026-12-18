import { act, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LeftPanel } from '@/components/game/GamePanels';
import { renderInGame } from '@/test/gamePanels';

/** The log's last row text at each scroll to the log's end. */
let scrolledAt: string[] = [];
const realScroll = Element.prototype.scrollIntoView;
beforeEach(() => {
  scrolledAt = [];
  Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
    scrolledAt.push(this.previousElementSibling?.textContent ?? '');
  };
});
afterEach(() => { Element.prototype.scrollIntoView = realScroll; });

/** Mounts the Left panel on its Logs tab when `open` is called, as a drawer opens on the tab it last showed. */
const drawer: { open: () => void } = { open: () => {} };
function LogDrawer() {
  const [open, setOpen] = useState(false);
  drawer.open = () => setOpen(true);
  return open ? <LeftPanel initialTab="logs" onEntityClick={vi.fn()} onStrangerClick={vi.fn()} /> : null;
}

describe('the Logs tab', () => {
  it('scrolls to a new log line once its row has rendered, and not on its own mount', async () => {
    const panel = renderInGame(<LogDrawer />, { seed: (gameplay) => gameplay.addLogEntry('The boat came in.') });
    await act(async () => { await Promise.resolve(); });
    act(() => drawer.open());
    await screen.findByText(/The boat came in\./);
    expect(scrolledAt).toEqual([]);

    // A write outside any event handler, as a turn's landing makes.
    await act(async () => { await Promise.resolve(); panel.gameplay().addLogEntry('The tide turned.'); });
    expect(scrolledAt).toHaveLength(1);
    expect(scrolledAt[0]).toContain('The tide turned.');
  });
});
