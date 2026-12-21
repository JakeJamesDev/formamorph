import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ListedAction, ListedActionFacts } from '@/lib/actionList';
import { TooltipProvider } from '@/components/ui/tooltip';
import { ActionListTray } from './ActionListTray';

// Which changes to the newest row scroll the list. jsdom has no layout, so the scroll height is given here; the
// real positions are `e2e/action-list-height.spec.ts`.

const stat = (to: number): ListedActionFacts => ({ kind: 'stat', stat: { id: 'coin', name: 'Coin' }, from: 60, to });
const row = (over: Partial<ListedAction<unknown>> = {}): ListedAction<unknown> =>
  ({ id: 'row-1', facts: stat(20), count: 1, hidden: false, snapshots: [], ...over });

const tray = (newest: ListedAction<unknown>) => (
  <TooltipProvider>
    <ActionListTray entries={[newest]} disabled={false} onUndo={() => {}} onToggleHidden={() => {}} />
  </TooltipProvider>
);

/** Renders `before`, scrolls the rows to the top, renders `after` and returns where the rows are. */
function scrollAfter(before: ListedAction<unknown>, after: ListedAction<unknown>): number {
  const view = render(tray(before));
  // Not `getByRole`: the role query alone costs more than the test's budget.
  const rows = view.container.querySelector<HTMLElement>('[data-radix-scroll-area-viewport]')!;
  Object.defineProperty(rows, 'scrollHeight', { value: 320 });
  rows.scrollTop = 0;
  view.rerender(tray(after));
  return rows.scrollTop;
}

describe('ActionListTray scroll', () => {
  const before = row();

  it('shows the newest row when it repeats', () => {
    expect(scrollAfter(before, { ...before, count: 2 })).toBe(320);
  });

  it('shows the newest row when it changes and its line reads the same', () => {
    expect(scrollAfter(before, { ...before, facts: stat(20.4) })).toBe(320);
  });

  it('stays put when the newest row is hidden', () => {
    expect(scrollAfter(before, { ...before, hidden: true })).toBe(0);
  });
});
