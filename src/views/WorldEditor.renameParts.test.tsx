import { act, fireEvent, screen } from '@testing-library/react';
import { $selectAll, type LexicalEditor } from 'lexical';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { asMobile, benchEditorWorld, openEditorTab, renderOnHeldClock } from '@/test/worldEditorBench';
import { passTime } from '@/test/fakeClock';
import { markTutorialSeen, TUTORIALS } from '@/lib/tutorials';
import type { World } from '@/types';

/** A renamed entity or stat reads by its new name in every open part that prints it. */

vi.mock('../services/WorldStorageService', () => ({
  default: {
    initialize: vi.fn(),
    getWorldMetadata: vi.fn().mockResolvedValue([]),
    storeWorld: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('@/lib/jsonFileWorkerUtils', () => ({
  serializeJsonBlob: vi.fn(), parseJsonText: vi.fn(), terminateWorker: vi.fn(),
}));

vi.mock('react-toastify', () => ({
  toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() },
  ToastContainer: () => null,
}));

const OLD = 'Quillon';
const NEW = 'Brannoc';

const WORLD = benchEditorWorld({
  entities: [{ id: 'e', name: OLD, playerDescription: '', aiDescription: '', groupId: null, order: 0 }],
  stats: [{ id: 's', name: OLD, type: 'number', value: 1, min: 0, max: 10, descriptors: [] }],
} as unknown as Partial<World>);

/** Replaces the whole name, in a plain input or a chip editor. */
const rename = async () => {
  const input = screen.queryByDisplayValue(OLD);
  if (input) fireEvent.change(input, { target: { value: NEW } });
  else {
    const box = [...document.querySelectorAll('[contenteditable="true"]')].find((el) => el.textContent === OLD);
    expect(box, 'the name field').toBeDefined();
    const { __lexicalEditor: editor } = box as unknown as { __lexicalEditor: LexicalEditor };
    await act(async () => { editor.update(() => { $selectAll().insertText(NEW); }, { discrete: true }); });
  }
  await passTime(2000);
};

/** Every place the page prints `name`: in text, or as a field's value. */
const printed = (name: string) => (document.body.textContent!.split(name).length - 1)
  + [...document.querySelectorAll<HTMLInputElement>('input, textarea')].filter((el) => el.value.includes(name)).length;

beforeEach(() => {
  localStorage.clear();
  TUTORIALS.forEach((tutorial) => markTutorialSeen(tutorial.id));
});

afterEach(() => {
  vi.useRealTimers();
});

describe.each(['desktop', 'mobile'] as const)('rename on %s', (layout) => {
  let restoreViewport: (() => void) | undefined;
  beforeEach(() => { if (layout === 'mobile') restoreViewport = asMobile(); });
  afterEach(() => { restoreViewport?.(); restoreViewport = undefined; });

  it.each([
    { label: 'an entity', tab: /Entities/, back: 'Back to Entities' },
    { label: 'a stat', tab: /Stats/, back: 'Back to Stats' },
  ])('of $label reaches every open part', async ({ tab, back }) => {
    renderOnHeldClock(WORLD, 'advanced');
    await passTime(2000);
    openEditorTab(tab);
    await passTime(2000);
    fireEvent.click(screen.getByText(OLD));
    await passTime(2000);
    const before = printed(OLD);
    expect(before, 'the detail prints the name').toBeGreaterThan(0);

    await rename();

    expect(printed(OLD)).toBe(0);
    expect(printed(NEW)).toBe(before);
    // Mobile's detail covers the list, so the row is read after going back.
    if (layout === 'mobile') {
      fireEvent.click(screen.getByRole('button', { name: back }));
      await passTime(2000);
    }
    expect(printed(OLD)).toBe(0);
    expect(screen.getByText(NEW, { selector: '[data-tree-row] *, li *, [role="treeitem"] *' })).toBeInTheDocument();
  });
});
