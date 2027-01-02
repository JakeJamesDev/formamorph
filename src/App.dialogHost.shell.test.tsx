// The harness mocks the main menu, so it is imported before anything that imports the App.
import { renderAppShell } from '@/test/appShell';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AiReachable } from '@/lib/useAiReachable';
import type { StoredWorldRecord } from '@/services/WorldStorageService';

// WebGL rendering is outside what jsdom runs.
vi.mock('@/views/VRMViewer', async () => {
  const { forwardRef } = await import('react');
  return { default: forwardRef(() => null) };
});

/** What the AI reachability check answers. Reachable unless a test says otherwise. */
const ai = vi.hoisted(() => ({ answer: null as Partial<AiReachable> | null }));
vi.mock('@/lib/useAiReachable', async (original) => {
  const actual = await original<typeof import('@/lib/useAiReachable')>();
  return {
    ...actual,
    useAiReachable: (options?: Parameters<typeof actual.useAiReachable>[0]) => {
      const real = actual.useAiReachable(options);
      return ai.answer ? { ...real, ...ai.answer } : real;
    },
  };
});

/** How often Settings' own function ran. */
const settingsRuns = vi.hoisted(() => ({ count: 0 }));
vi.mock('@/components/modals/SettingsModal', async (original) => {
  const actual = await original<typeof import('@/components/modals/SettingsModal')>();
  const CountedSettings: typeof actual.SettingsModal = (props) => {
    settingsRuns.count += 1;
    return actual.SettingsModal(props);
  };
  return { ...actual, SettingsModal: CountedSettings };
});

afterEach(() => {
  ai.answer = null;
  settingsRuns.count = 0;
  cleanup();
});

const shellWorld: StoredWorldRecord = {
  id: 'shell-world', name: 'Shell World',
  data: {
    version: __APP_VERSION__,
    worldOverview: { name: 'Shell World', description: '', author: '', systemPrompt: '', tags: [], readme: 'Welcome to the harbor.' },
    stats: [], entities: [], statUpdates: [], traits: [],
    locations: [{ id: 'harbor', name: 'Harbor', isStarting: true }],
  },
} as unknown as StoredWorldRecord; // The record holds only the fields entry reads.

type Shell = Awaited<ReturnType<typeof renderAppShell>>;

async function openMenu(): Promise<Shell> {
  const shell = await renderAppShell({ worlds: [shellWorld], signedIn: { username: 'reader' } });
  await screen.findByText('Shell World');
  await shell.settle();
  return shell;
}

/** Enters the world; the readme waits in front until the player closes it. */
async function enterGame(shell: Shell): Promise<void> {
  fireEvent.click(screen.getByText('Shell World'));
  fireEvent.click(await screen.findByRole('button', { name: 'Quick Start' }));
  await waitFor(() => expect(shell.surfaces().screen).toBe('gameViewer'));
  await shell.settle();
}

async function openGame(): Promise<Shell> {
  const shell = await openMenu();
  await enterGame(shell);
  const readme = await screen.findByText('Welcome to the harbor.');
  fireEvent.keyDown(readme, { key: 'Escape' });
  await waitFor(() => expect(screen.queryByText('Welcome to the harbor.')).toBeNull());
  return shell;
}

async function openEditor(): Promise<Shell> {
  const shell = await openMenu();
  fireEvent.click(screen.getByText('Shell World'));
  fireEvent.click(await screen.findByRole('button', { name: 'Edit World' }));
  await waitFor(() => expect(shell.surfaces().screen).toBe('worldEditor'));
  await shell.settle();
  return shell;
}

const PLACES = { 'the main menu': openMenu, 'a game': openGame, 'the World Editor': openEditor } as const;

/** The open Settings dialogs. A closed one can stay in the DOM a while, marked closed. */
const openSettings = () => [...document.querySelectorAll('[role="dialog"][data-state="open"]')]
  .filter((dialog) => dialog.querySelector('h2')?.textContent?.trim() === 'Settings');

describe.each(Object.entries(PLACES))('Settings over %s', (place, open) => {
  it('is the one Settings, opened from the Settings button', async () => {
    const shell = await open();
    const editorOpen = place === 'the World Editor';
    // Over the editor, the menu's top bar is behind it, so the request the help window sends opens it.
    if (editorOpen) shell.requestSurface({ id: 'settings' });
    else fireEvent.click(screen.getAllByRole('button', { name: 'Settings' })[0]);

    await waitFor(() => expect(openSettings()).toHaveLength(1));
    expect(shell.surfaces().dialog).toBe('settings');
    if (editorOpen) expect(screen.getByRole('region', { name: 'World Editor', hidden: true })).toBeInTheDocument();
  }, 20000);

  it('shows Back Up and Restore on the Data tab', async () => {
    const shell = await open();
    shell.requestSurface({ id: 'settings.data' });
    await waitFor(() => expect(shell.surfaces().tabs).toEqual(['settings.data']));

    const settings = openSettings()[0] as HTMLElement;
    expect(within(settings).getByRole('button', { name: 'Back Up' })).toBeInTheDocument();
    expect(within(settings).getByRole('button', { name: 'Restore' })).toBeInTheDocument();
  }, 20000);
});

describe('Settings before and after its first open', () => {
  it('runs nothing until it opens, then keeps its tab through a close', async () => {
    const shell = await openMenu();
    expect(settingsRuns.count).toBe(0);

    const openFromButton = async () => {
      fireEvent.click(screen.getAllByRole('button', { name: 'Settings' })[0]);
      await waitFor(() => expect(openSettings()).toHaveLength(1));
      return openSettings()[0] as HTMLElement;
    };
    const settings = await openFromButton();
    const data = within(settings).getByRole('tab', { name: 'Data' });
    expect(data).toHaveAttribute('aria-selected', 'false');
    fireEvent.mouseDown(data, { button: 0 });
    await waitFor(() => expect(shell.surfaces().tabs).toEqual(['settings.data']));
    fireEvent.keyDown(settings, { key: 'Escape' });
    await waitFor(() => expect(openSettings()).toHaveLength(0));

    const again = await openFromButton();
    expect(within(again).getByRole('tab', { name: 'Data' })).toHaveAttribute('aria-selected', 'true');
  }, 20000);
});

/** Backup & Restore, open on top. A closed one can stay in the DOM a while, marked closed. */
const backupOpen = () => [...document.querySelectorAll('[role="dialog"][data-state="open"] h2')]
  .some((title) => title.textContent?.includes('Backup & Restore'));

describe('Back Up from Settings', () => {
  it('opens Backup & Restore over the World Editor, which stays open', async () => {
    const shell = await openEditor();
    shell.requestSurface({ id: 'settings.data' });
    await waitFor(() => expect(shell.surfaces().tabs).toEqual(['settings.data']));
    fireEvent.click(within(openSettings()[0] as HTMLElement).getByRole('button', { name: 'Back Up' }));

    await waitFor(() => expect(backupOpen()).toBe(true));
    expect(screen.getByRole('region', { name: 'World Editor', hidden: true })).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  }, 20000);

  it('leaves a game for the main menu first, then opens Backup & Restore there', async () => {
    const shell = await openGame();
    shell.requestSurface({ id: 'settings.data' });
    await waitFor(() => expect(shell.surfaces().tabs).toEqual(['settings.data']));
    fireEvent.click(within(openSettings()[0] as HTMLElement).getByRole('button', { name: 'Back Up' }));

    const prompt = await screen.findByRole('alertdialog', { name: 'Exit to Main Menu' });
    expect(backupOpen()).toBe(false);
    fireEvent.click(within(prompt).getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(shell.surfaces().screen).toBe('mainMenu'));
    await waitFor(() => expect(backupOpen()).toBe(true));
  }, 20000);
});

describe('prompt previews in Settings', () => {
  /** The summary prompt's preview, as the player reads it. */
  const summaryPreview = async (shell: Shell): Promise<string> => {
    shell.requestSurface({ id: 'settingsPrompts.summary' });
    await waitFor(() => expect(shell.surfaces().tabs).toContain('settingsPrompts.summary'));
    const settings = openSettings()[0] as HTMLElement;
    const preview = (await within(settings).findAllByRole('tab', { name: 'Preview' }))[0];
    fireEvent.mouseDown(preview, { button: 0 });
    await waitFor(() => expect(preview).toHaveAttribute('data-state', 'active'));
    await shell.settle();
    return settings.textContent ?? '';
  };
  // The sample player the preview stands in on the menu. A Quick Start player has no name of their own.
  const SAMPLE_PLAYER = 'The player is Traveler';

  it('show sample values on the main menu', async () => {
    const shell = await openMenu();
    expect(await summaryPreview(shell)).toContain(SAMPLE_PLAYER);
  }, 20000);

  it('show the game\'s live values in a game', async () => {
    const shell = await openGame();
    const text = await summaryPreview(shell);
    expect(text).toContain('You are recording what one turn');
    expect(text).not.toContain(SAMPLE_PLAYER);
  }, 20000);
});

describe('Start Authoring Tour over the World Editor', () => {
  it('asks about unsaved edits before it replaces the world with a blank one', async () => {
    const shell = await openEditor();
    const name = await screen.findByDisplayValue('Shell World');
    fireEvent.change(name, { target: { value: 'Shell World Renamed' } });
    await shell.settle();

    shell.requestSurface({ id: 'settings.data' });
    await waitFor(() => expect(shell.surfaces().tabs).toEqual(['settings.data']));
    fireEvent.click(within(openSettings()[0] as HTMLElement).getByRole('button', { name: 'Start Authoring Tour' }));

    // The editor's own unsaved-changes prompt, with the edited world still open behind it.
    const prompt = await screen.findByRole('alertdialog');
    expect(screen.getByDisplayValue('Shell World Renamed')).toBeInTheDocument();
    fireEvent.click(within(prompt).getByRole('button', { name: 'Exit Without Saving' }));

    await waitFor(() => expect(screen.queryByDisplayValue('Shell World Renamed')).toBeNull());
    await waitFor(() => expect(shell.surfaces().screen).toBe('worldEditor'));
  }, 20000);
});

describe('the AI setup gate', () => {
  it('opens on play, not on the main menu, when the bundled engine has no model', async () => {
    ai.answer = { reachable: false, mode: 'local', blocker: 'noModel' };
    const shell = await openMenu();
    await shell.settle();
    expect(shell.surfaces().dialog).toBeNull();
    await enterGame(shell);
    await waitFor(() => expect(shell.surfaces().dialog).toBe('aiSetup'));
    expect(screen.getByRole('heading', { name: 'Set up your AI' })).toBeInTheDocument();
  }, 20000);

  it('opens on play when the AI cannot be reached, and the readme waits for it', async () => {
    const shell = await openMenu();
    ai.answer = { reachable: false, mode: 'custom', blocker: 'unreachable' };
    await enterGame(shell);

    await waitFor(() => expect(shell.surfaces().dialog).toBe('aiSetup'));
    expect(screen.getByRole('heading', { name: 'Can’t reach your endpoint' })).toBeInTheDocument();
    await shell.settle();
    expect(screen.queryByText('Welcome to the harbor.')).toBeNull();

    fireEvent.keyDown(screen.getByRole('heading', { name: 'Can’t reach your endpoint' }), { key: 'Escape' });
    expect(await screen.findByText('Welcome to the harbor.')).toBeInTheDocument();
  }, 20000);
});
