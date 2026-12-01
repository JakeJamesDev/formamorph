import { renderAppShell, type FetchCall } from '@/test/appShell';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { StoredWorldRecord } from '@/services/WorldStorageService';
import ModelStorageService from '@/services/ModelStorageService';
import { AUTHORING_TOUR_OFFER_ID, markTutorialSeen, resetTutorials } from '@/lib/tutorials';
import { reloadTourProgress, writeTourRecord } from '@/lib/authoringTour/progress';
import { writeSourceCheck } from '@/lib/sourceCheckStore';
import { requestCommunityListing } from '@/lib/communityListingRequest';

/** World entry and Community Creations entry, owned at App level and driven through the whole App. */

vi.mock('@/views/VRMViewer', async () => {
  const { forwardRef } = await import('react');
  return { default: forwardRef(() => null) };
});

afterEach(() => { cleanup(); resetTutorials(); reloadTourProgress(); vi.restoreAllMocks(); });

/** Two starting places, so Enter World shows the setup step. The data is a partial World, hence the casts. */
const harborWorld: StoredWorldRecord = {
  id: 'harbor-world', name: 'Harbor World',
  data: {
    version: __APP_VERSION__,
    worldOverview: { name: 'Harbor World', description: 'Salt and rope.', author: '', systemPrompt: '', tags: [] },
    stats: [], entities: [], statUpdates: [], traits: [],
    locations: [
      { id: 'harbor', name: 'Harbor', isStarting: true },
      { id: 'hill', name: 'Hill', isStarting: true },
    ],
  },
} as unknown as StoredWorldRecord;

/** Harbor World following a library entity whose required source a check found removed. */
const blockedWorld = {
  ...harborWorld,
  data: {
    ...harborWorld.data,
    entities: [{
      id: 'keeper', name: 'Lamp Keeper', playerDescription: '', aiDescription: '', aiSummary: '',
      link: { libraryId: 'lib-a', sourceId: 'src-a', sourceName: 'Lamp Keeper' },
    }],
  },
} as unknown as StoredWorldRecord;
const recordRemovedSource = (found: 'not_found' | 'ok') => writeSourceCheck(harborWorld.id, {
  checkedAt: '2026-09-23T10:00:00.000Z', results: { 'src-a': found }, required: ['src-a'],
});
const BLOCK_TEXT = 'This world requires a source its author removed: Lamp Keeper.';

const details = () => screen.findByRole('dialog', { name: /Harbor World/ });
const openCard = async () => {
  fireEvent.click(await screen.findByText('Harbor World'));
  return details();
};
const editor = () => screen.findByRole('region', { name: 'World Editor' });
const openEditor = async (card?: HTMLElement) => {
  fireEvent.click(within(card ?? await openCard()).getByRole('button', { name: 'Edit World' }));
  return editor();
};
const leaveEditor = async (panel: HTMLElement) => {
  fireEvent.click(within(panel).getAllByRole('button', { name: 'Back' })[0]);
  await waitFor(() => expect(screen.queryByRole('region', { name: 'World Editor' })).toBeNull());
};
const rename = async (panel: HTMLElement, name: string) => {
  fireEvent.change(within(panel).getByDisplayValue('Harbor World'), { target: { value: name } });
  await waitFor(() => expect(within(panel).getByRole('button', { name: 'Save' })).toBeEnabled());
};
const exitGame = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Exit to Main Menu' }));
  fireEvent.click(within(await screen.findByRole('alertdialog', { name: 'Exit to Main Menu' })).getByRole('button', { name: 'Confirm' }));
};

describe('every way into a world', () => {
  it('enters from the card through the setup step', async () => {
    const shell = await renderAppShell({ worlds: [harborWorld] });
    fireEvent.click(within(await openCard()).getByRole('button', { name: /Enter World/ }));

    const setup = await screen.findByRole('dialog', { name: 'Enter Harbor World' });
    fireEvent.click(within(setup).getByRole('button', { name: 'Start Game' }));
    await waitFor(() => expect(shell.surfaces().screen).toBe('gameViewer'));
  }, 20000);

  it('Quick Starts from the card, and returns to a menu with no world open', async () => {
    const shell = await renderAppShell({ worlds: [harborWorld] });
    fireEvent.click(within(await openCard()).getByRole('button', { name: 'Quick Start' }));
    await waitFor(() => expect(shell.surfaces().screen).toBe('gameViewer'));

    await exitGame();
    await waitFor(() => expect(shell.surfaces().screen).toBe('mainMenu'));
    await shell.settle();
    expect(screen.queryByRole('dialog', { name: /Harbor World/ })).toBeNull();
    // A World Editor request with no world open shows the library, as on a fresh menu.
    shell.requestSurface({ id: 'worldEditor' });
    await waitFor(() => expect(shell.surfaces().tabs).toEqual(['mainMenu.worlds']));
    expect(shell.surfaces().dialog).toBeNull();
  }, 20000);

  it('finishes a Quick Start that a World Editor opens over', async () => {
    const shell = await renderAppShell({ worlds: [harborWorld] });
    const card = await openCard();
    let releaseLibrary = () => {};
    const held = new Promise<void>((resolve) => { releaseLibrary = resolve; });
    const read = ModelStorageService.getModelMetadata.bind(ModelStorageService);
    vi.spyOn(ModelStorageService, 'getModelMetadata').mockImplementation(async () => { await held; return read(); });
    fireEvent.click(within(card).getByRole('button', { name: 'Quick Start' }));

    shell.requestSurface({ id: 'worldEditor' });
    await waitFor(() => expect(shell.surfaces().screen).toBe('worldEditor'));
    await shell.settle();
    releaseLibrary();
    await waitFor(() => expect(shell.surfaces().screen).toBe('gameViewer'));
  }, 20000);

  it('enters from the World Editor through the Authoring Tour Play', async () => {
    markTutorialSeen(AUTHORING_TOUR_OFFER_ID);
    writeTourRecord(harborWorld.id, { step: 'play', items: {} });
    const shell = await renderAppShell({ worlds: [harborWorld] });
    await openEditor();

    const step = await screen.findByRole('dialog', { name: 'Play Your World' });
    fireEvent.click(within(step).getByRole('button', { name: 'Play' }));

    const setup = await screen.findByRole('dialog', { name: 'Enter Harbor World' });
    expect(screen.queryByRole('region', { name: 'World Editor' })).toBeNull();
    fireEvent.click(within(setup).getByRole('button', { name: 'Start Game' }));
    await waitFor(() => expect(shell.surfaces().screen).toBe('gameViewer'));
  }, 20000);
});

describe('the card after the World Editor closes', () => {
  it('shows the saved edits', async () => {
    await renderAppShell({ worlds: [harborWorld] });
    const panel = await openEditor();
    await rename(panel, 'Harbor World Rebuilt');
    fireEvent.click(within(panel).getByRole('button', { name: 'Save' }));
    await within(panel).findByRole('button', { name: 'Saved' });

    await leaveEditor(panel);
    expect(await screen.findByRole('dialog', { name: /Harbor World Rebuilt/ })).toBeInTheDocument();
  }, 20000);

  it('shows the world as on disk after Exit Without Saving', async () => {
    await renderAppShell({ worlds: [harborWorld] });
    // The pending rename stays pending: an autosave would make it the copy on disk.
    localStorage.setItem('FORMAMORPH_editorAutoSave', 'false');
    const panel = await openEditor();
    await rename(panel, 'Harbor World Abandoned');

    fireEvent.click(within(panel).getAllByRole('button', { name: 'Back' })[0]);
    fireEvent.click(await screen.findByRole('button', { name: 'Exit Without Saving' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'World Editor' })).toBeNull());

    const card = await details();
    expect(within(card).queryByText(/Abandoned/)).toBeNull();
    expect(screen.queryByText('Harbor World Abandoned')).toBeNull();
  }, 20000);

  it('keeps the world the editor closed when Start Authoring Tour replaces it', async () => {
    markTutorialSeen(AUTHORING_TOUR_OFFER_ID);
    const shell = await renderAppShell({ worlds: [harborWorld] });
    await openEditor();

    shell.requestSurface({ id: 'settings.data' });
    const settings = await screen.findByRole('dialog', { name: 'Settings' });
    fireEvent.click(within(settings).getByRole('button', { name: 'Start Authoring Tour' }));
    const tour = await editor();
    await waitFor(() => expect(within(tour).queryByDisplayValue('Harbor World')).toBeNull());
    await shell.settle();

    await leaveEditor(tour);
    const card = await details();
    fireEvent.click(within(card).getByRole('button', { name: /Enter World/ }));
    const setup = await screen.findByRole('dialog', { name: 'Enter Harbor World' });
    // Harbor World's second starting place, which the tour's blank world lacks.
    expect(within(setup).getByText('Hill')).toBeInTheDocument();
  }, 20000);

  it('drops the source warning once a check in the editor finds the source again', async () => {
    const shell = await renderAppShell({ worlds: [blockedWorld] });
    recordRemovedSource('not_found');
    const card = await openCard();
    expect(await within(card).findByText(BLOCK_TEXT)).toBeInTheDocument();

    const panel = await openEditor(card);
    // The editor's source check writes this record; the card reads only the record.
    recordRemovedSource('ok');
    // Opening a world that follows a library entity leaves an edit pending, so leaving asks first.
    fireEvent.click(within(panel).getAllByRole('button', { name: 'Back' })[0]);
    fireEvent.click(await screen.findByRole('button', { name: 'Exit Without Saving' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'World Editor' })).toBeNull());

    const reopened = await details();
    await waitFor(() => expect(within(reopened).queryByText(BLOCK_TEXT)).toBeNull());
    fireEvent.click(within(reopened).getByRole('button', { name: /Enter World/ }));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Enter Harbor World' })).getByRole('button', { name: 'Start Game' }));
    await waitFor(() => expect(shell.surfaces().screen).toBe('gameViewer'));
  }, 20000);
});

/** A catalog that lists one listing, of `kind`. */
const catalogOf = (kind: string) => (call: FetchCall) => {
  if (!call.path.startsWith('/worlds?page=1')) return undefined;
  return new Response(JSON.stringify({ data: [{
    id: 'listing-1', _id: 'listing-1', kind, name: 'Sedge Landing', description: '', tags: [],
    author: { id: 'author-1', username: 'rowan' },
  }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
};
const catalogAnswer = catalogOf('world');
const gate = () => screen.findByRole('dialog', { name: /Adult Content Ahead/ });
const browser = () => screen.queryByRole('region', { name: 'Community Creations' });
const accept = async () => fireEvent.click(within(await gate()).getByRole('button', { name: 'Accept' }));
/** Before the answer, nobody's uploaded work is asked for. */
const nothingFetched = (shell: { requests: (prefix: string) => unknown[] }) => expect(shell.requests('/worlds')).toEqual([]);

describe('every way into Community Creations asks the age gate first', () => {
  it('from the menu button', async () => {
    const shell = await renderAppShell({ unattested: true });
    fireEvent.click(await screen.findByRole('button', { name: /Community Creations/ }));
    await gate();
    expect(browser()).toBeNull();
    nothingFetched(shell);
    await accept();
    await waitFor(() => expect(browser()).not.toBeNull());
  });

  it('from a surface request', async () => {
    const shell = await renderAppShell({ unattested: true });
    await shell.settle();
    shell.requestSurface({ id: 'community' });
    await gate();
    expect(browser()).toBeNull();
    nothingFetched(shell);
    await accept();
    await waitFor(() => expect(browser()).not.toBeNull());
  });

  it('from a deep link, onto its listing', async () => {
    const shell = await renderAppShell({ unattested: true, url: '/play/?communityListingId=listing-1&communityListingKind=world', answer: catalogAnswer });
    await gate();
    expect(browser()).toBeNull();
    nothingFetched(shell);
    await accept();
    expect(await screen.findByRole('dialog', { name: 'Sedge Landing' })).toBeInTheDocument();
  });

  it('from a locked Supporter Mascot, onto its listing', async () => {
    const shell = await renderAppShell({ unattested: true, answer: catalogOf('mascot') });
    await shell.settle();
    act(() => requestCommunityListing({ id: 'listing-1', kind: 'mascot' }));
    await gate();
    expect(browser()).toBeNull();
    nothingFetched(shell);
    await accept();
    expect(await screen.findByRole('dialog', { name: 'Sedge Landing' })).toBeInTheDocument();
  });

  it('from a listing request made in a game, once the menu shows', async () => {
    const shell = await renderAppShell({ worlds: [harborWorld], unattested: true, answer: catalogOf('mascot') });
    fireEvent.click(within(await openCard()).getByRole('button', { name: 'Quick Start' }));
    await waitFor(() => expect(shell.surfaces().screen).toBe('gameViewer'));

    act(() => requestCommunityListing({ id: 'listing-1', kind: 'mascot' }));
    await shell.settle();
    expect(screen.queryByRole('dialog', { name: /Adult Content Ahead/ })).toBeNull();

    await exitGame();
    await accept();
    expect(await screen.findByRole('dialog', { name: 'Sedge Landing' })).toBeInTheDocument();
  }, 20000);

  it('from an imported component’s associated world, onto its listing', async () => {
    const shell = await renderAppShell({ unattested: true, answer: catalogAnswer, url: '/#dev?view=mainMenu&modal=importComponent' });
    const review = await screen.findByRole('dialog', { name: 'Import Entity' });
    fireEvent.click(within(review).getByRole('button', { name: 'Open Listing' }));

    await gate();
    expect(browser()).toBeNull();
    nothingFetched(shell);
    await accept();
    await waitFor(() => expect(browser()).not.toBeNull());
    expect(shell.requests('/worlds?page=1').length).toBeGreaterThan(0);
  });
});

describe('a notification opens Community Creations on its listing', () => {
  it('steps Profile aside, for an account whose answer to the age gate is on record', async () => {
    const ok = (body: unknown) => new Response(JSON.stringify({ success: true, ...body as object }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const feed = (call: FetchCall) => {
      if (call.path === '/users/me/following') return ok({ data: [] });
      if (call.path === '/users/me/notifications') {
        return ok({ data: [{
          id: 'listing-1', name: 'Sedge Landing', kind: 'world', event: 'published', at: '2026-11-30T10:00:00.000Z',
          author: { id: 'author-1', username: 'rowan', avatarUrl: null },
        }], unread: 1 });
      }
      return catalogAnswer(call);
    };
    const shell = await renderAppShell({ signedIn: { id: 'reader-1', username: 'reader' }, answer: feed });
    await shell.settle();
    shell.requestSurface({ id: 'profile.notifications' });
    fireEvent.click(await screen.findByRole('button', { name: 'Open Sedge Landing in Community Creations' }));

    expect(await screen.findByRole('dialog', { name: 'Sedge Landing' })).toBeInTheDocument();
    // The browser's dialog hides the rest from the accessibility tree, so the title is read hidden too.
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'User Profile', hidden: true })).toBeNull());
  });
});

