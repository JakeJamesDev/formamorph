import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'react-toastify';
import { renderAppShell } from '@/test/appShell';
import WorldStorageService, { type StoredWorldRecord } from '@/services/WorldStorageService';

// WebGL rendering is outside what jsdom runs.
vi.mock('@/views/VRMViewer', async () => {
  const { forwardRef } = await import('react');
  return { default: forwardRef(() => null) };
});
// The intro animates a canvas jsdom cannot draw; this stand-in shows whether it was told the library is ready.
vi.mock('@/components/IntroSequence', () => ({
  IntroSequence: ({ ready }: { ready?: boolean }) => <div data-testid="intro" data-ready={String(ready)} />,
}));

afterEach(() => { cleanup(); });

const worldRecord = (id: string, name: string, extra: Partial<StoredWorldRecord> = {}): StoredWorldRecord => ({
  id, name,
  data: {
    version: __APP_VERSION__,
    worldOverview: { name, description: '', author: '', systemPrompt: '', tags: [] },
    stats: [], entities: [], statUpdates: [], traits: [],
    locations: [{ id: 'harbor', name: 'Harbor', isStarting: true }],
  },
  ...extra,
// The world payload is loose; the full World type asks for fields these tests never read.
} as unknown as StoredWorldRecord);

const shellWorld = worldRecord('shell-world', 'Shell World');
// An unedited copy of a bundled world whose content no longer matches the bundle, so the launch updates it.
const staleRampage = worldRecord('rampage', 'City Rampage', { sourceHash: 'stale-hash' });

const realLoadDefaultWorlds = Object.getPrototypeOf(WorldStorageService).loadDefaultWorlds as typeof WorldStorageService.loadDefaultWorlds;

/** A gate the test opens, and a seeding call that waits on it before running for real. */
function heldSeeding() {
  let open!: () => void;
  const gate = new Promise<void>((resolve) => { open = resolve; });
  const hold = (...args: Parameters<typeof WorldStorageService.loadDefaultWorlds>) =>
    gate.then(() => realLoadDefaultWorlds.apply(WorldStorageService, args));
  return { hold, release: () => act(async () => { open(); }) };
}

async function playAndLeave(shell: Awaited<ReturnType<typeof renderAppShell>>) {
  fireEvent.click(await screen.findByText('Shell World'));
  fireEvent.click(await screen.findByRole('button', { name: 'Quick Start' }));
  await waitFor(() => expect(shell.surfaces().screen).toBe('gameViewer'));
  await leaveGame(shell);
}

async function leaveGame(shell: Awaited<ReturnType<typeof renderAppShell>>) {
  fireEvent.click(await screen.findByRole('button', { name: 'Exit to Main Menu' }));
  fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Confirm' }));
  await waitFor(() => expect(shell.surfaces().screen).toBe('mainMenu'));
  await shell.settle();
}

describe('the library store', () => {
  it('seeds and updates the bundled worlds once per launch, across game round trips', async () => {
    const shell = await renderAppShell({ worlds: [shellWorld, staleRampage], bundledWorlds: ['rampage'] });

    expect(await screen.findByText(/Updated 1 default world: /)).toBeInTheDocument();
    await shell.settle();
    expect(shell.storage.worlds.loadDefaultWorlds).toHaveBeenCalledTimes(1);
    // The menu's mount refresh and the store's first load are one read at launch. The Supporter copy
    // check reads hidden items too, so it is left out.
    const visibleOnly = (calls: unknown[][]) => calls.filter(([options]) => options === undefined).length;
    expect(visibleOnly(shell.storage.entities.getEntityMetadata.mock.calls)).toBe(1);
    expect(visibleOnly(shell.storage.dictionaries.getDictionaryMetadata.mock.calls)).toBe(1);

    // The toast outlives a view change, so close it as its timer would; one seen later is a repeat.
    act(() => toast.dismiss());
    // jsdom runs no CSS animation, so the exit ends by hand.
    document.querySelectorAll('.Toastify__toast').forEach((el) => fireEvent.animationEnd(el));
    await waitFor(() => expect(screen.queryByText(/Updated \d+ default world/)).toBeNull());

    await playAndLeave(shell);
    await playAndLeave(shell);

    expect(shell.storage.worlds.loadDefaultWorlds).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Updated \d+ default world/)).toBeNull();
    expect(await screen.findByText('Shell World')).toBeInTheDocument();
  }, 40000);

  it('holds the intro until the first library load is done', async () => {
    const seeding = heldSeeding();
    const shell = await renderAppShell({
      worlds: [shellWorld], bundledWorlds: ['rampage'], intro: true,
      beforeRender: (storage) => { storage.worlds.loadDefaultWorlds.mockImplementation(seeding.hold); },
    });

    const intro = await screen.findByTestId('intro');
    await shell.settle();
    expect(shell.storage.worlds.loadDefaultWorlds).toHaveBeenCalledTimes(1);
    expect(intro.dataset.ready).toBe('false');

    await seeding.release();
    await waitFor(() => expect(screen.getByTestId('intro').dataset.ready).toBe('true'));
    expect(await WorldStorageService.getWorldIds()).toContain('rampage');
  });

  it('shows the skeleton while the launch seeds, then the stored worlds', async () => {
    const seeding = heldSeeding();
    const shell = await renderAppShell({
      worlds: [shellWorld],
      beforeRender: (storage) => { storage.worlds.loadDefaultWorlds.mockImplementation(seeding.hold); },
    });

    await waitFor(() => expect(shell.container.querySelector('.animate-pulse')).not.toBeNull());
    await shell.settle();
    expect(screen.queryByText('Shell World')).toBeNull();

    await seeding.release();
    expect(await screen.findByText('Shell World')).toBeInTheDocument();
  });

  it('adds a world saved from outside the menu, on the menu and from a game', async () => {
    const shell = await renderAppShell({ worlds: [shellWorld] });
    await screen.findByText('Shell World');

    await act(() => WorldStorageService.storeWorld(worldRecord('saved-on-menu', 'Saved On Menu')));
    expect(await screen.findByText('Saved On Menu')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Shell World'));
    fireEvent.click(await screen.findByRole('button', { name: 'Quick Start' }));
    await waitFor(() => expect(shell.surfaces().screen).toBe('gameViewer'));
    await act(() => WorldStorageService.storeWorld(worldRecord('saved-in-game', 'Saved In Game')));
    await shell.settle();

    // The menu's own re-read on return never answers, so only the store's list can show the world.
    shell.storage.worlds.getWorldMetadata.mockImplementation(() => new Promise(() => {}));
    await leaveGame(shell);
    expect(await screen.findByText('Saved In Game')).toBeInTheDocument();
  }, 20000);
});
