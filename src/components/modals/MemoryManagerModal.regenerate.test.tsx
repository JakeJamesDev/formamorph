import { namesAsStored } from '@/lib/turnParticipants';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'react-toastify';
import { serializeTurnContent } from '@/lib/turnDigest';
import { withoutMemoryText, type TurnTextEdits } from '@/lib/turnTextEdits';
import type { PlaythroughStore } from '@/lib/playthroughState';
import { MemoryManagerModal } from './MemoryManagerModal';

const turn = (id: string, summary: string) => ({
  role: 'assistant' as const,
  content: serializeTurnContent({ narration: 'Gulls wheel over the dock.', choices: [], stat_changes: [], turnId: id, summary }),
});

// The mocked context reads this holder, so a test can swap the history and read the layer the window wrote.
const ctx = vi.hoisted(() => ({
  history: [] as Array<{ role: 'user' | 'assistant'; content: string }>,
  layer: {} as TurnTextEdits,
  setLayer: undefined as unknown as (u: (prev: TurnTextEdits) => TurnTextEdits) => void,
  setPins: undefined as unknown as (u: unknown) => void,
}));

const mocks = vi.hoisted(() => ({
  resetStore: () => {},
  store: undefined as unknown as () => PlaythroughStore,
}));

vi.mock('@/contexts/GameplayContext', async () => {
  const { seededPlaythroughStore } = await import('@/test/seededPlaythroughStore');
  const playthrough = seededPlaythroughStore(
    () => ({ fullMessageHistory: ctx.history, turnTextEdits: ctx.layer, isWaitingForAI: true }),
    { setters: { turnTextEdits: (update) => ctx.setLayer(update as (prev: TurnTextEdits) => TurnTextEdits), memoryPins: (update) => ctx.setPins(update) } },
  );
  mocks.resetStore = playthrough.reset;
  mocks.store = playthrough.usePlaythroughStore;
  return {
    usePlaythroughStore: playthrough.usePlaythroughStore,
    useGameplay: () => ({ calendar: undefined }),
  };
});
vi.mock('@/contexts/SettingsContext', () => ({
  useSettings: () => ({ memoryDigests: true, narrationVerbatimTurns: 0, aiClock: false, describeEndpointForKind: () => ({ presetName: 'Demo AI', model: 'default' }) }),
}));
vi.mock('@/components/HelpButton', () => ({ HelpButton: () => null }));
vi.mock('react-toastify', () => ({ toast: { error: vi.fn() } }));

beforeEach(() => {
  ctx.history = [{ role: 'user', content: 'Go to the dock.' }, turn('t1', 'The party reached the dock.')];
  ctx.layer = {};
  ctx.setLayer = vi.fn((update) => {
    ctx.layer = update(ctx.layer);
    mocks.store().set('turnTextEdits', ctx.layer);
  });
  ctx.setPins = vi.fn();
});

afterEach(() => {
  cleanup();
  mocks.resetStore();
  vi.mocked(toast.error).mockClear();
});

const moreButtons = () => screen.getAllByRole('button', { name: 'More' });
const spinning = (i = 0) => moreButtons()[i].querySelector('.animate-spin') !== null;
/** Opens row `i`'s More menu and picks `name` from it. */
async function pick(name: string, i = 0) {
  fireEvent.click(moreButtons()[i]);
  fireEvent.click(await screen.findByRole('menuitem', { name }));
}
const regen = (i = 0) => pick('Regenerate Memory', i);
/** Row `i`'s More menu items, read with the menu open, then closed again. */
async function menuItems(i = 0) {
  fireEvent.click(moreButtons()[i]);
  const items = (await screen.findAllByRole('menuitem')).map((item) => ({
    name: item.getAttribute('aria-label') ?? item.textContent, disabled: item.hasAttribute('data-disabled'),
  }));
  fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
  return items;
}
const regenDisabled = async (i = 0) => (await menuItems(i)).find((item) => item.name === 'Regenerate Memory')?.disabled;
const open = (onRegenerate: (id: string, signal: AbortSignal) => Promise<string | null | undefined>) =>
  render(<MemoryManagerModal participants={namesAsStored} isOpen onOpenChange={() => {}} onRegenerate={onRegenerate} />);

describe('regenerating a memory in the Memory Manager', () => {
  it('shows a spinner and a Stop while the request waits, even during a turn', async () => {
    const onRegenerate = vi.fn(() => new Promise<string>(() => {}));
    open(onRegenerate);
    expect(await regenDisabled()).toBe(false);
    await regen();
    expect(onRegenerate).toHaveBeenCalledWith('t1', expect.any(AbortSignal));
    expect(spinning()).toBe(true);
    expect((await menuItems()).map((item) => item.name)).toEqual(['Stop Regenerating', 'Delete This Memory']);
  });

  it('Cancel aborts the request, returns the row to idle, shows no error and writes nothing', async () => {
    let captured: AbortSignal | undefined;
    const onRegenerate = vi.fn((_turnId: string, signal: AbortSignal) => {
      captured = signal;
      return new Promise<null>((resolve) => signal.addEventListener('abort', () => resolve(null)));
    });
    open(onRegenerate);
    await regen();
    await pick('Stop Regenerating');
    expect(captured!.aborted).toBe(true);
    await waitFor(() => expect(spinning()).toBe(false));
    expect(await regenDisabled()).toBe(false);
    expect(toast.error).not.toHaveBeenCalled();
    expect(ctx.setLayer).not.toHaveBeenCalled();
  });

  it('returns to idle without an error when the queue cancels the request', async () => {
    open(async () => undefined);
    await regen();
    await waitFor(() => expect(spinning()).toBe(false));
    expect(toast.error).not.toHaveBeenCalled();
  });

  it.each([['failed', null], ['empty', '']])('says so and changes nothing when the result is %s', async (_name, result) => {
    open(async () => result as string | null);
    await regen();
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expect(spinning()).toBe(false);
    expect(await regenDisabled()).toBe(false);
    expect(screen.queryByRole('button', { name: 'Keep' })).toBeNull();
    expect(ctx.setLayer).not.toHaveBeenCalled();
  });

  it('aborts a waiting request when the game view unmounts', async () => {
    let captured: AbortSignal | undefined;
    const { unmount } = open((_id, signal) => { captured = signal; return new Promise<string>(() => {}); });
    await regen();
    unmount();
    expect(captured!.aborted).toBe(true);
  });
});

describe('the regenerate preview', () => {
  it('shows the new text and the text it replaces, and writes nothing until Keep', async () => {
    open(async () => 'They docked at dusk.');
    await regen();
    await screen.findByText('They docked at dusk.');
    expect(screen.getByText(/Replaces: The party reached the dock\./)).toBeTruthy();
    expect(ctx.setLayer).not.toHaveBeenCalled();
    expect(ctx.layer).toEqual({});
  });

  it('keeps the other rows from regenerating while the preview is open', async () => {
    ctx.history = [...ctx.history, { role: 'user', content: 'Wait.' }, turn('t2', 'They waited.')];
    open(async () => 'They docked at dusk.');
    await regen(0);
    await screen.findByText('They docked at dusk.');
    // The previewed row shows Keep and Discard in place of its buttons, so every More left is another row's.
    expect(moreButtons()).toHaveLength(1);
    expect(await regenDisabled(0)).toBe(true);
  });

  it('Keep stores a kept rewrite, and reverting returns the AI first text', async () => {
    const user = userEvent.setup();
    open(async () => 'They docked at dusk.');
    await regen();
    await user.click(await screen.findByRole('button', { name: 'Keep' }));
    expect(ctx.layer).toEqual({ t1: { memory: { text: 'They docked at dusk.', source: 'ai' } } });
    expect(screen.queryByRole('button', { name: 'Keep' })).toBeNull();
    expect(withoutMemoryText(ctx.layer, 't1')).toEqual({});
  });

  it('Keep over a player edit drops the edit’s auto-pin', async () => {
    const user = userEvent.setup();
    ctx.layer = { t1: { memory: { text: 'My own words.', source: 'player' } } };
    open(async () => 'They docked at dusk.');
    await regen();
    await user.click(await screen.findByRole('button', { name: 'Keep' }));
    expect(ctx.layer.t1.memory).toEqual({ text: 'They docked at dusk.', source: 'ai' });
    const clearPin = (ctx.setPins as ReturnType<typeof vi.fn>).mock.calls[0][0] as (p: Record<string, 'keep'>) => unknown;
    expect(clearPin({ t1: 'keep' })).toEqual({});
  });

  it('Discard leaves the memory as it was', async () => {
    const user = userEvent.setup();
    open(async () => 'They docked at dusk.');
    await regen();
    await user.click(await screen.findByRole('button', { name: 'Discard' }));
    expect(screen.queryByText('They docked at dusk.')).toBeNull();
    expect(screen.getByText('The party reached the dock.')).toBeTruthy();
    expect(ctx.setLayer).not.toHaveBeenCalled();
    expect(await regenDisabled()).toBe(false);
  });

  it('closes the preview and writes nothing when the turn is gone', async () => {
    const view = open(async () => 'They docked at dusk.');
    await regen();
    await screen.findByText('They docked at dusk.');
    ctx.history = [];
    act(() => mocks.store().set('fullMessageHistory', ctx.history));
    view.rerender(<MemoryManagerModal participants={namesAsStored} isOpen onOpenChange={() => {}} onRegenerate={async () => 'x'} />);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Keep' })).toBeNull());
    expect(ctx.setLayer).not.toHaveBeenCalled();
    // A stale preview must not come back when the same turn id returns (a re-roll lands under the old id).
    ctx.history = [{ role: 'user', content: 'Go to the dock.' }, turn('t1', 'The party reached the dock.')];
    act(() => mocks.store().set('fullMessageHistory', ctx.history));
    view.rerender(<MemoryManagerModal participants={namesAsStored} isOpen onOpenChange={() => {}} onRegenerate={async () => 'x'} />);
    expect(screen.queryByRole('button', { name: 'Keep' })).toBeNull();
    expect(screen.getByText('The party reached the dock.')).toBeTruthy();
  });

  it('a request that is still running when the window closes shows no preview on reopen', async () => {
    let resolve!: (text: string) => void;
    let captured: AbortSignal | undefined;
    const onRegenerate = (_id: string, signal: AbortSignal) => {
      captured = signal;
      return new Promise<string>((r) => { resolve = r; });
    };
    const view = render(<MemoryManagerModal participants={namesAsStored} isOpen onOpenChange={() => {}} onRegenerate={onRegenerate} />);
    await regen();
    view.rerender(<MemoryManagerModal participants={namesAsStored} isOpen={false} onOpenChange={() => {}} onRegenerate={onRegenerate} />);
    expect(captured!.aborted).toBe(true);
    resolve('They docked at dusk.');
    view.rerender(<MemoryManagerModal participants={namesAsStored} isOpen onOpenChange={() => {}} onRegenerate={onRegenerate} />);
    await waitFor(() => expect(spinning()).toBe(false));
    expect(screen.queryByRole('button', { name: 'Keep' })).toBeNull();
  });

  it('a preview stays visible when a search no longer matches its row', async () => {
    const user = userEvent.setup();
    open(async () => 'They docked at dusk.');
    await regen();
    await screen.findByText('They docked at dusk.');
    await user.type(screen.getByPlaceholderText('Search memories'), 'zzz');
    expect(screen.getByRole('button', { name: 'Keep' })).toBeTruthy();
  });

  it('drops the preview when the window closes', async () => {
    const onRegenerate = async () => 'They docked at dusk.';
    const view = render(<MemoryManagerModal participants={namesAsStored} isOpen onOpenChange={() => {}} onRegenerate={onRegenerate} />);
    await regen();
    await screen.findByText('They docked at dusk.');
    view.rerender(<MemoryManagerModal participants={namesAsStored} isOpen={false} onOpenChange={() => {}} onRegenerate={onRegenerate} />);
    view.rerender(<MemoryManagerModal participants={namesAsStored} isOpen onOpenChange={() => {}} onRegenerate={onRegenerate} />);
    expect(screen.queryByRole('button', { name: 'Keep' })).toBeNull();
    expect(screen.getByText('The party reached the dock.')).toBeTruthy();
  });
});
