// The harness mocks the main menu, so it is imported before anything that imports the App.
import { renderAppShell, type AppShellOptions } from '@/test/appShell';
import { pastClickGuard } from '@/test/clickGuard';
import { passTime, useMovingClock } from '@/test/fakeClock';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiReachable } from '@/lib/useAiReachable';
import type { StoredWorldRecord } from '@/services/WorldStorageService';
import UserService from '@/services/UserService';
import { serverEvent } from '@/test/serverEvents';
import type { FeedItem } from '@/types';
import type { SurfaceId } from '@/lib/docs/surfaceMap';

// WebGL rendering is outside what jsdom runs.
vi.mock('@/views/VRMViewer', async () => {
  const { forwardRef } = await import('react');
  return { default: forwardRef(() => null) };
});
// The intro animates a canvas jsdom cannot draw; this stand-in ends when the test says, once the library is ready.
vi.mock('@/components/IntroSequence', () => ({
  IntroSequence: ({ ready, onComplete }: { ready?: boolean; onComplete: () => void }) => (
    <button type="button" data-testid="intro" disabled={!ready} onClick={onComplete}>End Intro</button>
  ),
}));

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

beforeEach(() => { useMovingClock(); });
afterEach(() => { vi.useRealTimers(); });

afterEach(() => {
  ai.answer = null;
  vi.restoreAllMocks();
  cleanup();
});

const shellWorld: StoredWorldRecord = {
  id: 'shell-world', name: 'Shell World',
  data: {
    version: __APP_VERSION__,
    worldOverview: { name: 'Shell World', description: '', author: '', systemPrompt: '', tags: [] },
    stats: [], entities: [], statUpdates: [], traits: [],
    locations: [{ id: 'harbor', name: 'Harbor', isStarting: true }],
  },
} as unknown as StoredWorldRecord; // The record holds only the fields entry reads.

const READER = { username: 'reader' };
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
/** The server reports one running contest. */
const contestRunning: AppShellOptions['answer'] = (call) => (call.path.startsWith('/events/active') ? json({ data: [serverEvent()] }) : undefined);

type Shell = Awaited<ReturnType<typeof renderAppShell>>;

async function openMenu(options: AppShellOptions = {}): Promise<Shell> {
  const shell = await renderAppShell({ worlds: [shellWorld], ...options });
  await screen.findByText('Shell World');
  await shell.settle();
  return shell;
}

async function openGame(options: AppShellOptions = { signedIn: READER }): Promise<Shell> {
  const shell = await openMenu(options);
  fireEvent.click(screen.getByText('Shell World'));
  fireEvent.click(await screen.findByRole('button', { name: 'Quick Start' }));
  await waitFor(() => expect(shell.surfaces().screen).toBe('gameViewer'));
  await shell.settle();
  return shell;
}

async function openEditor(): Promise<Shell> {
  const shell = await openMenu({ signedIn: READER });
  fireEvent.click(screen.getByText('Shell World'));
  fireEvent.click(await screen.findByRole('button', { name: 'Edit World' }));
  await waitFor(() => expect(shell.surfaces().screen).toBe('worldEditor'));
  await shell.settle();
  return shell;
}

const leavePrompt = () => screen.queryByRole('alertdialog', { name: 'Exit to Main Menu' });
const poster = () => screen.queryByRole('dialog', { name: /Winter World-Building Contest/ });

describe('account dialogs over a game', () => {
  it.each([
    ['Profile', 'profile', READER],
    ['the Feedback hub', 'feedbackHub', READER],
    ['Sign In', 'auth', undefined],
  ] as const)('opens %s with no leave prompt', async (_name, id, signedIn) => {
    const shell = await openGame({ signedIn });
    shell.requestSurface({ id });

    await waitFor(() => expect(shell.surfaces().dialog).toBe(id));
    await shell.settle();
    expect(leavePrompt()).toBeNull();
    expect(shell.surfaces().screen).toBe('gameViewer');
  }, 20000);

  it.each<SurfaceId>(['community', 'avatar', 'backup'])('still asks to leave the game for %s', async (id) => {
    const shell = await openGame();
    shell.requestSurface({ id });

    expect(await screen.findByRole('alertdialog', { name: 'Exit to Main Menu' })).toBeInTheDocument();
    expect(shell.surfaces().screen).toBe('gameViewer');
  }, 20000);

  it('opens the Feedback hub from the suspended account step, over the game', async () => {
    const suspended = { ...READER, status: 'suspended' };
    // The launch's profile check re-reads the account from the server.
    const shell = await openGame({
      signedIn: suspended,
      answer: (call) => (call.path === '/auth/me' ? json(suspended) : undefined),
    });
    shell.requestSurface({ id: 'profile.settings' });
    fireEvent.click(await screen.findByRole('button', { name: 'Delete Account' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Open Feedback' }));

    await waitFor(() => expect(shell.surfaces().dialog).toBe('feedbackHub'));
    expect(leavePrompt()).toBeNull();
    expect(shell.surfaces().screen).toBe('gameViewer');
  }, 20000);
});

describe('a listing link in Profile over a game', () => {
  const item: FeedItem = {
    id: 'w1', name: 'Sedge Landing', kind: 'world', event: 'published', at: '2026-08-01T00:00:00.000Z',
    author: { id: 'u1', username: 'wren_hallow', avatarUrl: null },
  };

  async function pressListing(): Promise<Shell> {
    vi.spyOn(UserService, 'fetchNotifications').mockResolvedValue({ items: [item], unread: 1 });
    vi.spyOn(UserService, 'fetchFollowing').mockResolvedValue([]);
    const shell = await openGame();
    shell.requestSurface({ id: 'profile.notifications' });
    fireEvent.click(await screen.findByRole('button', { name: 'Open Sedge Landing in Community Creations' }));
    return shell;
  }

  it('asks to leave, then opens Community Creations', async () => {
    const shell = await pressListing();
    fireEvent.click(within(await screen.findByRole('alertdialog', { name: 'Exit to Main Menu' })).getByRole('button', { name: 'Confirm' }));

    // A screen opens over the menu only, so the game is gone.
    await waitFor(() => expect(shell.surfaces().screen).toBe('community'));
    expect(screen.queryByRole('dialog', { name: /reader/ })).toBeNull();
  }, 20000);

  it('keeps nothing when the player stays, and Profile stays open over the game', async () => {
    const shell = await pressListing();
    fireEvent.click(within(await screen.findByRole('alertdialog', { name: 'Exit to Main Menu' })).getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(leavePrompt()).toBeNull());
    expect(shell.surfaces()).toMatchObject({ screen: 'gameViewer', dialog: 'profile' });

    // A later exit lands on the plain menu, with no listing waiting.
    fireEvent.keyDown(screen.getByRole('tab', { name: /Notifications/ }), { key: 'Escape' });
    await waitFor(() => expect(shell.surfaces().dialog).toBeNull());
    fireEvent.click(await screen.findByRole('button', { name: 'Exit to Main Menu' }));
    fireEvent.click(within(await screen.findByRole('alertdialog', { name: 'Exit to Main Menu' })).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(shell.surfaces().screen).toBe('mainMenu'));
    await shell.settle();
    expect(shell.surfaces().dialog).toBeNull();
  }, 20000);
});

describe('account dialogs over the World Editor', () => {
  it.each<SurfaceId>(['profile', 'feedbackHub'])('opens %s and leaves the editor open', async (id) => {
    const shell = await openEditor();
    shell.requestSurface({ id });

    await waitFor(() => expect(shell.surfaces().dialog).toBe(id));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByRole('region', { name: 'World Editor', hidden: true })).toBeInTheDocument();
  }, 20000);

  it('opens the AI setup gate over the editor with edits, which stays open', async () => {
    const shell = await openEditor();
    shell.requestSurface({ id: 'worldEditor.overview' });
    fireEvent.change(await screen.findByDisplayValue('Shell World'), { target: { value: 'Shell World EDITED' } });
    // An unreachable endpoint keeps the gate up, so it can be read.
    ai.answer = { reachable: false, mode: 'custom', blocker: 'unreachable' };
    shell.requestSurface({ id: 'aiSetup' });

    await waitFor(() => expect(shell.surfaces().dialog).toBe('aiSetup'));
    expect(screen.queryByRole('alertdialog', { name: 'Unsaved changes' })).toBeNull();
    expect(screen.getByDisplayValue('Shell World EDITED')).toBeInTheDocument();
  }, 20000);
});

describe('the startup sequence', () => {
  it('shows the intro, first-time setup and the event poster one at a time, and never the AI setup window', async () => {
    ai.answer = { reachable: false, mode: 'local', blocker: 'noModel' };
    const shell = await renderAppShell({ worlds: [shellWorld], intro: true, firstRun: true, answer: contestRunning });
    const intro = await screen.findByTestId('intro');
    await waitFor(() => expect(intro).toBeEnabled());
    await shell.settle();
    expect(screen.queryByRole('heading', { name: 'Set up your AI' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Browse Worlds' })).toBeNull();
    expect(poster()).toBeNull();

    fireEvent.click(intro);
    const setup = await screen.findByRole('heading', { name: 'Choose Your AI' });
    await shell.settle();
    expect(poster()).toBeNull();

    fireEvent.keyDown(setup, { key: 'Escape' });
    expect(await screen.findByRole('dialog', { name: /Winter World-Building Contest/ })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Set up your AI' })).toBeNull();
  }, 20000);

  it('plays on the Demo AI after Later, and no AI setup window opens in the game', async () => {
    const stopped = { status: 'stopped', modelPath: null, modelId: null, port: null, error: null };
    vi.stubGlobal('formamorphDesktop', {
      fetch: async () => ({ ok: true, status: 200, body: '{"data":[]}' }),
      vramStats: async () => ({ gpus: [], processes: [], selfPid: null }),
      llm: {
        status: async () => stopped,
        onStatus: () => () => {},
        listDevices: async () => ({ backend: null, devices: [], autoPick: null }),
        listModels: async () => [],
        listInstalled: async () => [],
        setOptions: async () => stopped,
        setContextOverflow: async () => 'truncate',
        stop: async () => stopped,
        onDownloadProgress: () => () => {},
      },
    });
    const shell = await renderAppShell({ intro: true, firstRun: true, bundledWorlds: ['emberwatch'] });
    const intro = await screen.findByTestId('intro');
    await waitFor(() => expect(intro).toBeEnabled());
    fireEvent.click(intro);
    await screen.findByRole('heading', { name: 'Choose Your AI' });
    await pastClickGuard();
    fireEvent.click(screen.getByRole('button', { name: 'Later' }));
    await pastClickGuard();
    fireEvent.click(screen.getByRole('button', { name: 'Play Emberwatch' }));
    await waitFor(() => expect(shell.surfaces().screen).toBe('gameViewer'));
    // The readme opens only when no AI setup window is due.
    expect(await screen.findByRole('dialog', { name: 'Readme' })).toBeInTheDocument();
    expect(shell.surfaces().dialog).not.toBe('aiSetup');
    expect(screen.queryByRole('heading', { name: 'Set up your AI' })).toBeNull();
  }, 20000);

  it('opens no AI setup window at a later launch with no model', async () => {
    ai.answer = { reachable: false, mode: 'local', blocker: 'noModel' };
    const shell = await renderAppShell({ worlds: [shellWorld], answer: contestRunning });
    expect(await screen.findByRole('dialog', { name: /Winter World-Building Contest/ })).toBeInTheDocument();
    await shell.settle();
    expect(screen.queryByRole('heading', { name: 'Set up your AI' })).toBeNull();
  }, 20000);

  it('holds the event poster while a game shows, and shows it on return', async () => {
    const shell = await renderAppShell({
      intro: true, firstRun: true, bundledWorlds: ['emberwatch'], answer: contestRunning,
    });
    const intro = await screen.findByTestId('intro');
    await waitFor(() => expect(intro).toBeEnabled());
    fireEvent.click(intro);

    const play = await screen.findByRole('button', { name: 'Play Emberwatch' });
    await pastClickGuard();
    fireEvent.click(play);
    await waitFor(() => expect(shell.surfaces().screen).toBe('gameViewer'));
    await passTime(300);
    expect(poster()).toBeNull();

    // The world's readme opens first; the exit sits behind it.
    fireEvent.keyDown(await screen.findByRole('dialog', { name: 'Readme' }), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Readme' })).toBeNull());
    expect(poster()).toBeNull();

    fireEvent.click(await screen.findByRole('button', { name: 'Exit to Main Menu' }));
    fireEvent.click(within(await screen.findByRole('alertdialog', { name: 'Exit to Main Menu' })).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(shell.surfaces().screen).toBe('mainMenu'));
    expect(await screen.findByRole('dialog', { name: /Winter World-Building Contest/ })).toBeInTheDocument();
  }, 30000);
});
