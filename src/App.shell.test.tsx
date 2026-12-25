import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderAppShell } from '@/test/appShell';
import { HELP_TAB_TUTORIAL_ID, resetTutorials, TUTORIALS } from '@/lib/tutorials';
import type { StoredWorldRecord } from '@/services/WorldStorageService';

// WebGL rendering is outside what jsdom runs.
vi.mock('@/views/VRMViewer', async () => {
  const { forwardRef } = await import('react');
  return { default: forwardRef(() => null) };
});

afterEach(() => { cleanup(); resetTutorials(); });

const shellWorld: StoredWorldRecord = {
  id: 'shell-world', name: 'Shell World',
  data: {
    version: __APP_VERSION__,
    worldOverview: { name: 'Shell World', description: '', author: '', systemPrompt: '', tags: [] },
    stats: [], entities: [], statUpdates: [], traits: [],
    locations: [{ id: 'harbor', name: 'Harbor', isStarting: true }],
  },
} as unknown as StoredWorldRecord;

describe('the App-shell harness', () => {
  it('opens on the main menu with the stored library, and no startup dialog in front', async () => {
    const shell = await renderAppShell({ worlds: [shellWorld] });

    expect(await screen.findByText('Shell World')).toBeInTheDocument();
    // The first main-menu note opens on its timer; a startup dialog would hold it back or sit beside it.
    // The wait is long because load slows the render; the check is that the note opens, not how fast.
    const helpNote = TUTORIALS.find((entry) => entry.id === HELP_TAB_TUTORIAL_ID)!;
    expect(await screen.findByRole('dialog', { name: helpNote.title }, { timeout: 10_000 })).toBeInTheDocument();
    expect(shell.surfaces().screen).toBe('mainMenu');
    expect(shell.surfaces().dialog).toBeNull();
    const noteTitles = new Set(TUTORIALS.filter((entry) => entry.screen === 'mainMenu').map((entry) => entry.title));
    const others = screen.queryAllByRole('dialog').filter((dialog) => !noteTitles.has(dialog.getAttribute('aria-label') ?? ''));
    expect(others).toEqual([]);
  });

  it('enters a game from the menu and leaves back to it', async () => {
    const shell = await renderAppShell({ worlds: [shellWorld] });

    fireEvent.click(await screen.findByText('Shell World'));
    fireEvent.click(await screen.findByRole('button', { name: 'Quick Start' }));
    await waitFor(() => expect(shell.surfaces().screen).toBe('gameViewer'));

    fireEvent.click(await screen.findByRole('button', { name: 'Exit to Main Menu' }));
    const prompt = await screen.findByRole('alertdialog', { name: 'Exit to Main Menu' });
    fireEvent.click(within(prompt).getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(shell.surfaces().screen).toBe('mainMenu'));
    expect(await screen.findByText('Shell World')).toBeInTheDocument();
  }, 20000);

  it('opens a requested surface and closes it with the Android back action', async () => {
    const shell = await renderAppShell({ android: true });
    await waitFor(() => expect(shell.surfaces().screen).toBe('mainMenu'));
    await shell.settle();
    // No world is seeded here, so the earlier tests' library is gone.
    expect(screen.queryByText('Shell World')).toBeNull();

    shell.requestSurface({ id: 'settings' });
    await waitFor(() => expect(shell.surfaces().dialog).toBe('settings'));

    shell.pressBack();
    await waitFor(() => expect(shell.surfaces().dialog).toBeNull());
    expect(shell.surfaces().screen).toBe('mainMenu');
  });

  it('counts main-menu renders: none while a game covers it, some once the player acts on it', async () => {
    const shell = await renderAppShell({ worlds: [shellWorld] });
    fireEvent.click(await screen.findByText('Shell World'));
    fireEvent.click(await screen.findByRole('button', { name: 'Quick Start' }));
    await waitFor(() => expect(shell.surfaces().screen).toBe('gameViewer'));

    shell.resetRenderCounts();
    await shell.settle();
    expect(shell.menuRenders()).toBe(0);

    fireEvent.click(await screen.findByRole('button', { name: 'Exit to Main Menu' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(shell.surfaces().screen).toBe('mainMenu'));
    expect(shell.menuRenders()).toBeGreaterThan(0);
  }, 20000);

  it('records storage reads, server requests and update-bridge calls', async () => {
    const shell = await renderAppShell({ worlds: [shellWorld], signedIn: { username: 'reader' }, updateBridge: true });
    await screen.findByText('Shell World');

    await waitFor(() => expect(shell.requests('/messages/unread-count').length).toBeGreaterThan(0));
    expect(shell.storage.worlds.getWorldMetadata).toHaveBeenCalled();
    await waitFor(() => expect(shell.update!.addListener).toHaveBeenCalledWith('downloadProgress', expect.any(Function)));
  });

  it('keeps a signed-in player past the account age gate', async () => {
    const shell = await renderAppShell({ worlds: [shellWorld], signedIn: { username: 'reader' } });
    await waitFor(() => expect(shell.requests('/policies/age-gate').length).toBeGreaterThan(0));
    await shell.settle();

    expect(shell.surfaces()).toMatchObject({ screen: 'mainMenu', dialog: null });
  });
});
