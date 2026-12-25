import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useGameViewStore } from '@/contexts/GameViewStoreContext';
import type { GameViewStore } from '@/lib/gameViewState';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderGameViewer } from '@/test/gameViewer';
import { createSurfaceRequester } from '@/test/surfaceRequest';
import { createSurfaceRegistry } from '@/lib/surface/surfaceRegistry';
import type { World } from '@/types';

// The hosted build: the Default preset is the Demo AI, so entering a game shows the line the tests wait for.
vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });

vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const WORLD = {
  id: 'w1',
  worldOverview: {
    name: 'Sedge Landing', description: '', author: '', thumbnail: null, bgm: null,
    systemPrompt: '', tags: [],
  },
  stats: [], locations: [{ id: 'harbor', name: 'Harbor', isStarting: true }], entities: [], traits: [], statUpdates: [],
} as unknown as World;

let registry: ReturnType<typeof createSurfaceRegistry>;
let requester: ReturnType<typeof createSurfaceRequester>;

beforeEach(() => {
  localStorage.clear();
  registry = createSurfaceRegistry();
  requester = createSurfaceRequester();
});

describe('the AI Context search box', () => {
  it('clears with the X, drops the counter, and keeps the cursor in the box', async () => {
    renderGameViewer(WORLD, { onExitToMenu: vi.fn(), registry, children: <requester.Requester /> });
    await screen.findByTestId('demo-ai-entry-line');
    requester.send('aiContext');
    const box = await screen.findByPlaceholderText('Search terms, separated by spaces');

    expect(screen.queryByRole('button', { name: 'Clear Search' })).toBeNull();
    // Whitespace is text too: the X shows before any term parses.
    fireEvent.change(box, { target: { value: '   ' } });
    expect(screen.getByRole('button', { name: 'Clear Search' })).toBeInTheDocument();
    fireEvent.change(box, { target: { value: 'harbor' } });
    const counter = screen.getByText('0 of 0');
    expect(counter.compareDocumentPosition(screen.getByRole('button', { name: 'Clear Search' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const buttons = screen.getAllByRole('button', { name: /^(Clear Search|Previous match|Next match)$/ });
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(['Clear Search', 'Previous match', 'Next match']);

    // A real click moves focus onto the X before it fires.
    const clear = screen.getByRole('button', { name: 'Clear Search' });
    clear.focus();
    expect(box).not.toHaveFocus();
    fireEvent.click(clear);
    expect(box).toHaveValue('');
    expect(screen.queryByText('0 of 0')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Clear Search' })).toBeNull();
    expect(box).toHaveFocus();
  });

  it('keeps the search text across closing and reopening the dialog', async () => {
    renderGameViewer(WORLD, { onExitToMenu: vi.fn(), registry, children: <requester.Requester /> });
    await screen.findByTestId('demo-ai-entry-line');
    requester.send('aiContext');
    fireEvent.change(await screen.findByPlaceholderText('Search terms, separated by spaces'), { target: { value: 'harbor' } });

    fireEvent.keyDown(screen.getByPlaceholderText('Search terms, separated by spaces'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByPlaceholderText('Search terms, separated by spaces')).toBeNull());
    requester.send('aiContext');
    expect(await screen.findByPlaceholderText('Search terms, separated by spaces')).toHaveValue('harbor');
  });

  it('keeps its page on a reopen with the same turns and follows a capture made while closed', async () => {
    let view: GameViewStore | null = null;
    const Probe = () => { view = useGameViewStore(); return null; };
    const capture = (turnId: string) => view?.setters.debugTurns((turns) => [...turns, { action: `go ${turnId}`, requests: [], turnId }]);
    renderGameViewer(WORLD, { onExitToMenu: vi.fn(), registry, children: <requester.Requester />, inGameplay: <Probe /> });
    await screen.findByTestId('demo-ai-entry-line');
    act(() => { capture('t1'); capture('t2'); capture('t3'); });
    requester.send('aiContext');
    expect(await screen.findByText(/^Turn 3 of 3/)).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('dialog')).getByLabelText('Go to previous page'));
    expect(await screen.findByText(/^Turn 2 of 3/)).toBeInTheDocument();

    fireEvent.keyDown(screen.getByPlaceholderText('Search terms, separated by spaces'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByPlaceholderText('Search terms, separated by spaces')).toBeNull());
    requester.send('aiContext');
    expect(await screen.findByText(/^Turn 2 of 3/)).toBeInTheDocument();

    fireEvent.keyDown(screen.getByPlaceholderText('Search terms, separated by spaces'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByPlaceholderText('Search terms, separated by spaces')).toBeNull());
    act(() => { capture('t4'); });
    requester.send('aiContext');
    expect(await screen.findByText(/^Turn 4 of 4/)).toBeInTheDocument();
  });
});
