// The harness mocks the main menu, so it is imported before anything that imports the App.
import { renderAppShell, type AppShellOptions, type FetchCall } from '@/test/appShell';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import EntityStorageService from '@/services/EntityStorageService';
import type { StoredWorldRecord } from '@/services/WorldStorageService';
import { requestCommunityListing } from '@/lib/communityListingRequest';
import { serverEvent } from '@/test/serverEvents';

/** Community Creations as a screen over the main menu, driven through the whole App. */

vi.mock('@/views/VRMViewer', async () => {
  const { forwardRef } = await import('react');
  return { default: forwardRef(() => null) };
});

afterEach(() => { vi.restoreAllMocks(); cleanup(); });

type Shell = Awaited<ReturnType<typeof renderAppShell>>;

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
/** One world listing in the catalog. */
const server = (call: FetchCall) => {
  if (!call.path.startsWith('/worlds?page=1')) return undefined;
  return json({ data: [{
    id: 'listing-1', _id: 'listing-1', kind: 'world', name: 'Sedge Landing', description: '', tags: [],
    author: { id: 'author-1', username: 'rowan' },
  }] });
};

/** Read from the DOM: a modal over the screen hides it from role queries. */
const browser = () => document.querySelector<HTMLElement>('section[aria-label="Community Creations"]');
const menuButton = () => screen.getByRole('button', { name: /Community Creations/ });

async function openMenu(options: AppShellOptions = {}): Promise<Shell> {
  const shell = await renderAppShell({ answer: server, ...options });
  await shell.settle();
  return shell;
}

/** The catalog, and one running contest. */
const withContest = (call: FetchCall) => (call.path.startsWith('/events') ? json({ data: [serverEvent()] }) : server(call));

/** A menu with a contest running, past the contest's poster. */
async function openContestMenu(): Promise<Shell> {
  const shell = await openMenu({ answer: withContest });
  const poster = await screen.findByRole('dialog', { name: /Winter World-Building Contest/ });
  fireEvent.click(within(poster).getByRole('button', { name: 'Got It' }));
  await waitFor(() => expect(shell.surfaces().dialog).toBeNull());
  return shell;
}

/** Opens the browser from the menu button and waits for the open zoom to hide the menu. */
async function openBrowser(shell: Shell): Promise<HTMLElement> {
  fireEvent.click(menuButton());
  await waitFor(() => expect(shell.surfaces()).toMatchObject({ screen: 'community', dialog: null }));
  await shell.settle();
  return browser()!;
}

const close = (region: HTMLElement) => fireEvent.click(within(region).getAllByRole('button', { name: 'Back' })[0]);

describe('the Community Creations screen', () => {
  it('hides the menu while open, and shows the library with what was downloaded on close', async () => {
    const shell = await openMenu();
    shell.requestSurface({ id: 'mainMenu.entities' });
    await waitFor(() => expect(shell.surfaces().tabs).toEqual(['mainMenu.entities']));
    const button = menuButton();
    const region = await openBrowser(shell);
    expect(button).not.toBeVisible();

    // What a download writes while the browser is open.
    await act(() => EntityStorageService.storeEntity({ id: 'downloaded', name: 'Downloaded Wren', data: { id: 'downloaded', name: 'Downloaded Wren' } }));
    expect(screen.queryByText('Downloaded Wren')).toBeNull();

    close(region);
    await waitFor(() => expect(browser()).toBeNull());
    // The same element, so the menu was not rebuilt.
    expect(menuButton()).toBe(button);
    expect(button).toBeVisible();
    expect(await screen.findByText('Downloaded Wren')).toBeVisible();
    expect(shell.surfaces()).toEqual({ screen: 'mainMenu', dialog: null, tabs: ['mainMenu.entities'] });
  }, 20000);

  it('opens on the requested tab', async () => {
    const shell = await openContestMenu();
    shell.requestSurface({ id: 'community.contest' });
    await waitFor(() => expect(shell.surfaces().screen).toBe('community'));
    await waitFor(() => expect(within(browser()!).getByRole('tab', { name: /Contest/ })).toHaveAttribute('aria-selected', 'true'));
  }, 20000);

  it('selects a requested tab while it is open, without closing', async () => {
    const shell = await openContestMenu();
    const region = await openBrowser(shell);
    expect(await within(region).findByRole('tab', { name: /Contest/ })).toHaveAttribute('aria-selected', 'false');

    shell.requestSurface({ id: 'community.contest' });
    await waitFor(() => expect(within(region).getByRole('tab', { name: /Contest/ })).toHaveAttribute('aria-selected', 'true'));
    expect(browser()).toBe(region);
  }, 20000);

  it('opens on a requested listing', async () => {
    const shell = await openMenu();
    act(() => requestCommunityListing({ id: 'listing-1', kind: 'world' }));
    expect(await screen.findByRole('dialog', { name: 'Sedge Landing' })).toBeInTheDocument();
    expect(shell.surfaces().screen).toBe('community');
  }, 20000);

  it('closes on Android back', async () => {
    const shell = await openMenu({ android: true });
    await openBrowser(shell);

    shell.pressBack();
    await waitFor(() => expect(browser()).toBeNull());
    expect(shell.surfaces().screen).toBe('mainMenu');
    expect(menuButton()).toBeVisible();
  }, 20000);
});

describe('Escape on Community Creations', () => {
  it('closes the browser and shows the menu', async () => {
    const shell = await openMenu();
    await openBrowser(shell);

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    await waitFor(() => expect(browser()).toBeNull());
    expect(shell.surfaces().screen).toBe('mainMenu');
    expect(menuButton()).toBeVisible();
  }, 20000);

  it('closes only a dialog that sits over the browser', async () => {
    const shell = await openMenu({ signedIn: { username: 'reader' } });
    const region = await openBrowser(shell);
    shell.requestSurface({ id: 'profile' });
    await waitFor(() => expect(shell.surfaces().dialog).toBe('profile'));

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    await waitFor(() => expect(shell.surfaces().dialog).toBeNull());
    await shell.settle();
    expect(browser()).toBe(region);
    expect(shell.surfaces().screen).toBe('community');
  }, 20000);
});

describe('dialogs over Community Creations', () => {
  it.each([
    ['Profile', 'profile', { username: 'reader' }],
    ['Sign In', 'auth', undefined],
  ] as const)('opens %s and leaves the browser open', async (_name, id, signedIn) => {
    const shell = await openMenu({ signedIn });
    const region = await openBrowser(shell);
    shell.requestSurface({ id });

    await waitFor(() => expect(shell.surfaces().dialog).toBe(id));
    await shell.settle();
    expect(browser()).toBe(region);
    expect(shell.surfaces().screen).toBe('community');
  }, 20000);

  it('opens the age gate for an account signed in elsewhere, and keeps the browser on accept', async () => {
    let accountAccepted = false;
    const shell = await openMenu({
      answer: (call) => (call.path === '/policies/age-gate'
        ? json({ accepted: accountAccepted, requiredVersion: 1, acceptedAt: null })
        : server(call)),
    });
    const region = await openBrowser(shell);

    localStorage.setItem('authToken', 'site-token');
    localStorage.setItem('currentUser', JSON.stringify({ id: 'u9', username: 'bob' }));
    fireEvent(window, new StorageEvent('storage', { key: 'authToken', newValue: 'site-token' }));
    const gate = await screen.findByRole('dialog', { name: /Adult Content Ahead/ });
    expect(browser()).toBe(region);

    accountAccepted = true;
    fireEvent.click(within(gate).getByRole('button', { name: 'Accept' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /Adult Content Ahead/ })).toBeNull());
    expect(browser()).toBe(region);
    expect(shell.surfaces().screen).toBe('community');
  }, 20000);
});

describe('a request for another screen from over Community Creations', () => {
  it('closes the browser and opens the World Editor', async () => {
    const shell = await openMenu({
      worlds: [{
        id: 'harbor-world', name: 'Harbor World',
        data: {
          version: __APP_VERSION__,
          worldOverview: { name: 'Harbor World', description: '', author: '', systemPrompt: '', tags: [] },
          stats: [], entities: [], statUpdates: [], traits: [],
          locations: [{ id: 'harbor', name: 'Harbor', isStarting: true }],
        },
      } as unknown as StoredWorldRecord], // The record holds only the fields the editor reads.
    });
    fireEvent.click(await screen.findByText('Harbor World'));
    fireEvent.keyDown(await screen.findByRole('dialog', { name: /Harbor World/ }), { key: 'Escape' });
    await openBrowser(shell);

    shell.requestSurface({ id: 'worldEditor' });
    await waitFor(() => expect(shell.surfaces().screen).toBe('worldEditor'));
    await waitFor(() => expect(browser()).toBeNull());
  }, 20000);
});
