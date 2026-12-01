import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { renderGameViewer } from '@/test/gameViewer';
import { createSurfaceRequester } from '@/test/surfaceRequest';
import { createSurfaceRegistry } from '@/lib/surface/surfaceRegistry';
import type { World } from '@/types';

/** A request from the help window, answered by a running game. */

// The hosted build: the Default preset is the Demo AI, so entering a game shows the line the tests wait for.
// Pinned here so a developer's `.env.local` endpoint cannot hide the line.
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
let onExitToMenu: Mock<() => void>;

/** Enter the game, waiting for the Demo AI line that shows once reachability is known. */
async function enterGame() {
  renderGameViewer(WORLD, { onExitToMenu, registry, children: <requester.Requester /> });
  await screen.findByTestId('demo-ai-entry-line');
}

beforeEach(() => {
  localStorage.clear();
  registry = createSurfaceRegistry();
  requester = createSurfaceRequester();
  onExitToMenu = vi.fn();
});

describe('a surface request in a running game', () => {
  it('opens Settings on the requested tab', async () => {
    await enterGame();
    requester.send('settings.output');
    await waitFor(() => expect(registry.get()).toEqual({ screen: 'gameViewer', dialog: 'settings', tabs: ['settings.output'] }));
    expect(requester.pending()).toBeNull();
  });

  it('shows Back Up on the Settings Data tab, and asks to leave the game before it opens', async () => {
    await enterGame();
    requester.send('settings.data');
    await waitFor(() => expect(registry.get().tabs).toEqual(['settings.data']));
    expect(screen.getByRole('button', { name: 'Restore' })).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Back Up' }));

    // A restore can overwrite the world being played, so Backup and Restore open on the menu.
    expect(await screen.findByRole('alertdialog', { name: 'Exit to Main Menu' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: /Backup & Restore/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(onExitToMenu).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole('dialog', { name: /Backup & Restore/ })).toBeInTheDocument();
  });

  it('keeps the game when the player refuses to leave for Back Up', async () => {
    await enterGame();
    requester.send('settings.data');
    fireEvent.click(await screen.findByRole('button', { name: 'Back Up' }));
    fireEvent.click(within(await screen.findByRole('alertdialog', { name: 'Exit to Main Menu' })).getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('alertdialog', { name: 'Exit to Main Menu' })).toBeNull());
    expect(onExitToMenu).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog', { name: /Backup & Restore/ })).toBeNull();
  });

  it('selects a side panel tab on the game screen', async () => {
    await enterGame();
    requester.send('gameViewer.memory');
    await waitFor(() => expect(registry.get().tabs).toEqual(['gameViewer.memory']));
  });

  it('re-selects the tab of the surface already open and leaves it open', async () => {
    await enterGame();
    requester.send('settings.output');
    await waitFor(() => expect(registry.get().tabs).toEqual(['settings.output']));
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Display' }));
    await waitFor(() => expect(registry.get().tabs).toEqual(['settings.display']));

    requester.send('settings.output');
    await waitFor(() => expect(registry.get().tabs).toEqual(['settings.output']));
    expect(registry.get().dialog).toBe('settings');
  });

  it('opens an editor surface in the in-game editor without asking to leave', async () => {
    await enterGame();
    requester.send('worldEditor.stats');
    await waitFor(() => expect(registry.get()).toEqual({ screen: 'gameViewer', dialog: 'worldEditor', tabs: ['worldEditor.stats'] }));
    expect(screen.queryByText('Exit to Main Menu')).toBeNull();
  });

  it('asks before leaving for a main menu surface, and a refusal changes nothing', async () => {
    await enterGame();
    requester.send('backup');
    await screen.findByText('Exit to Main Menu');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByText('Exit to Main Menu')).toBeNull());
    expect(onExitToMenu).not.toHaveBeenCalled();
    expect(requester.pending()).toBeNull();
    expect(registry.get()).toEqual({ screen: 'gameViewer', dialog: null, tabs: expect.any(Array) });
  });

  it('leaves the game on a confirm and keeps the request for the main menu', async () => {
    await enterGame();
    requester.send('backup');
    await screen.findByText('Exit to Main Menu');
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    expect(onExitToMenu).toHaveBeenCalledTimes(1);
    expect(requester.pending()?.id).toBe('backup');
  });

  it('asks to leave before the editor prompt, so a refusal keeps the editor and its edits', async () => {
    await enterGame();
    requester.send('worldEditor.overview');
    fireEvent.change(await screen.findByDisplayValue('Sedge Landing'), { target: { value: 'Sedge Landing EDITED' } });

    requester.send('backup');
    await screen.findByText('Exit to Main Menu');
    expect(screen.queryByText('Unsaved changes')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByText('Exit to Main Menu')).toBeNull());
    expect(registry.get().dialog).toBe('worldEditor');
    expect(screen.getByDisplayValue('Sedge Landing EDITED')).toBeInTheDocument();
    expect(requester.pending()).toBeNull();

    requester.send('backup');
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Exit Without Saving' }));
    expect(onExitToMenu).toHaveBeenCalledTimes(1);
    expect(requester.pending()?.id).toBe('backup');
  });

  it('runs the editor unsaved prompt before a request closes the editor with edits', async () => {
    await enterGame();
    requester.send('worldEditor.overview');
    fireEvent.change(await screen.findByDisplayValue('Sedge Landing'), { target: { value: 'Sedge Landing EDITED' } });

    requester.send('export');
    await screen.findByText('Unsaved changes');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByText('Unsaved changes')).toBeNull());
    expect(registry.get().dialog).toBe('worldEditor');

    requester.send('export');
    fireEvent.click(await screen.findByRole('button', { name: 'Exit Without Saving' }));
    await waitFor(() => expect(registry.get().dialog).toBe('export'));
  });
});
