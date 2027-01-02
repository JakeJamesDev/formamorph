// The harness mocks the main menu, so it is imported before anything that imports the App.
import { renderAppShell, type AppShellOptions } from '@/test/appShell';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { StoredWorldRecord } from '@/services/WorldStorageService';
import { markTutorialSeen, resetTutorials, TUTORIAL_APPEAR_DELAY_MS, TUTORIALS } from '@/lib/tutorials';
import { passTime, useMovingClock } from '@/test/fakeClock';
import { serverEvent } from '@/test/serverEvents';
import { requestCommunityListing } from '@/lib/communityListingRequest';

/** The World Editor as a screen over the main menu, driven through the whole App. */

vi.mock('@/views/VRMViewer', async () => {
  const { forwardRef } = await import('react');
  return { default: forwardRef(() => null) };
});

afterEach(() => { cleanup(); resetTutorials(); vi.useRealTimers(); });

/** The data is a partial World, hence the cast. */
const harborWorld: StoredWorldRecord = {
  id: 'harbor-world', name: 'Harbor World',
  data: {
    version: __APP_VERSION__,
    worldOverview: { name: 'Harbor World', description: 'Salt and rope.', author: '', systemPrompt: '', tags: [] },
    stats: [], entities: [], statUpdates: [], traits: [],
    locations: [{ id: 'harbor', name: 'Harbor', isStarting: true }],
  },
} as unknown as StoredWorldRecord;

type Shell = Awaited<ReturnType<typeof renderAppShell>>;

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
const editorScreen = () => screen.queryByRole('region', { name: 'World Editor' });
const unsavedPrompt = () => screen.findByRole('alertdialog', { name: 'Unsaved changes' });

async function openMenu(options: AppShellOptions = {}): Promise<Shell> {
  const shell = await renderAppShell({ worlds: [harborWorld], ...options });
  await screen.findByText('Harbor World');
  return shell;
}

/** Opens the editor from the world's card and waits for the open zoom to hide the menu. */
async function openEditor(shell: Shell): Promise<HTMLElement> {
  fireEvent.click(await screen.findByText('Harbor World'));
  const details = await screen.findByRole('dialog', { name: /Harbor World/ });
  fireEvent.click(within(details).getByRole('button', { name: 'Edit World' }));
  await waitFor(() => expect(shell.surfaces()).toMatchObject({ screen: 'worldEditor', dialog: null }));
  await shell.settle();
  return editorScreen()!;
}

async function rename(editor: HTMLElement, name: string) {
  fireEvent.change(within(editor).getByDisplayValue('Harbor World'), { target: { value: name } });
  await waitFor(() => expect(within(editor).getByRole('button', { name: 'Save' })).toBeEnabled());
}

const back = (editor: HTMLElement) => fireEvent.click(within(editor).getAllByRole('button', { name: 'Back' })[0]);

describe('the World Editor screen', () => {
  it('renders nothing in the main menu or the entry flow while the player types', async () => {
    const shell = await openMenu();
    const editor = await openEditor(shell);
    const name = within(editor).getByDisplayValue('Harbor World');

    shell.resetRenderCounts();
    for (const value of ['Harbor World 1', 'Harbor World 12', 'Harbor World 123']) {
      fireEvent.change(name, { target: { value } });
    }
    await shell.settle();

    expect(within(editor).getByDisplayValue('Harbor World 123')).toBeInTheDocument();
    expect(shell.menuRenders()).toBe(0);
    expect(shell.entryFlowRenders()).toBe(0);
  }, 20000);

  it('hides the menu while open and shows it as it was left', async () => {
    const shell = await openMenu();
    fireEvent.click(await screen.findByText('Harbor World'));
    fireEvent.keyDown(await screen.findByRole('dialog', { name: /Harbor World/ }), { key: 'Escape' });
    shell.requestSurface({ id: 'mainMenu.entities' });
    await waitFor(() => expect(shell.surfaces().tabs).toEqual(['mainMenu.entities']));
    const menuButton = screen.getByRole('button', { name: /Community Creations/ });

    // The world closed above is still the open one, so the editor opens on it.
    shell.requestSurface({ id: 'worldEditor' });
    await waitFor(() => expect(shell.surfaces()).toEqual({ screen: 'worldEditor', dialog: null, tabs: expect.any(Array) }));
    await shell.settle();
    expect(menuButton).not.toBeVisible();

    back(editorScreen()!);
    await waitFor(() => expect(editorScreen()).toBeNull());
    // The same element, so nothing in the menu was rebuilt: its tab and scroll are as left.
    expect(screen.getByRole('button', { name: /Community Creations/ })).toBe(menuButton);
    expect(menuButton).toBeVisible();
    expect(shell.surfaces()).toEqual({ screen: 'mainMenu', dialog: null, tabs: ['mainMenu.entities'] });
  }, 20000);

  it('re-reads the libraries when the menu shows again', async () => {
    const shell = await openMenu();
    const editor = await openEditor(shell);
    shell.storage.entities.getEntityMetadata.mockClear();
    shell.storage.dictionaries.getDictionaryMetadata.mockClear();

    back(editor);
    await waitFor(() => expect(editorScreen()).toBeNull());
    await waitFor(() => expect(shell.storage.entities.getEntityMetadata).toHaveBeenCalled());
    expect(shell.storage.dictionaries.getDictionaryMetadata).toHaveBeenCalled();
  }, 20000);

  it('keeps a menu tutorial at its step across a round trip', async () => {
    useMovingClock();
    const shell = await openMenu();
    const step = async (text: RegExp) => {
      await passTime(TUTORIAL_APPEAR_DELAY_MS + 100);
      await waitFor(() => expect(screen.getByText(text)).toBeInTheDocument());
    };
    await step(/^1 \/ \d+$/);
    const total = screen.getByText(/^1 \/ \d+$/).textContent!.split(' / ')[1];
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await step(new RegExp(`^2 / ${total}$`));

    // Opened by request, with no world dialog left over the note's anchor on return.
    fireEvent.click(screen.getByText('Harbor World'));
    fireEvent.keyDown(await screen.findByRole('dialog', { name: /Harbor World/ }), { key: 'Escape' });
    shell.requestSurface({ id: 'worldEditor' });
    await waitFor(() => expect(shell.surfaces().screen).toBe('worldEditor'));
    await shell.settle();
    back(editorScreen()!);
    await waitFor(() => expect(editorScreen()).toBeNull());
    await step(new RegExp(`^2 / ${total}$`));
  }, 20000);

  it('opens a field full screen inside the editor and closes it there', async () => {
    const shell = await openMenu();
    const editor = await openEditor(shell);
    fireEvent.click(within(editor).getAllByRole('button', { name: 'Edit full screen' })[0]);
    const exit = await screen.findByRole('button', { name: 'Exit full screen' });
    fireEvent.click(exit);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Exit full screen' })).toBeNull());
    expect(editorScreen()).not.toBeNull();
    expect(shell.surfaces()).toMatchObject({ screen: 'worldEditor', dialog: null });
  }, 20000);

  it('holds the event poster until the menu shows', async () => {
    const shell = await renderAppShell({
      worlds: [harborWorld],
      url: '/#dev?modal=worldEditor',
      answer: (call) => (call.path.startsWith('/events/active') ? json({ data: [serverEvent()] }) : undefined),
    });
    await waitFor(() => expect(shell.surfaces().screen).toBe('worldEditor'));
    await act(() => new Promise((resolve) => setTimeout(resolve, 300)));
    expect(screen.queryByRole('dialog', { name: /Winter World-Building Contest/ })).toBeNull();

    back(editorScreen()!);
    expect(await screen.findByRole('dialog', { name: /Winter World-Building Contest/ })).toBeInTheDocument();
  }, 20000);
});

describe('leaving the World Editor', () => {
  it('asks about unsaved edits on Android back', async () => {
    const shell = await openMenu({ android: true });
    // A player who has read the editor's notes: an open note is a popover, which back closes first.
    act(() => TUTORIALS.filter((t) => t.screen === 'worldEditor').forEach((t) => markTutorialSeen(t.id)));
    const editor = await openEditor(shell);
    await rename(editor, 'Harbor World Renamed');

    shell.pressBack();
    fireEvent.click(within(await unsavedPrompt()).getByRole('button', { name: 'Cancel' }));
    await shell.settle();
    expect(editorScreen()).not.toBeNull();

    shell.pressBack();
    fireEvent.click(within(await unsavedPrompt()).getByRole('button', { name: 'Exit Without Saving' }));
    await waitFor(() => expect(editorScreen()).toBeNull());
    expect(shell.surfaces().screen).toBe('mainMenu');
  }, 20000);

  it('asks about unsaved edits on Escape, and closes on Escape with none', async () => {
    const shell = await openMenu();
    // A player who has read the editor's notes: an open note is a popover, which Escape closes first.
    act(() => TUTORIALS.filter((t) => t.screen === 'worldEditor').forEach((t) => markTutorialSeen(t.id)));
    const editor = await openEditor(shell);
    await rename(editor, 'Harbor World Renamed');
    const escape = () => fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });

    escape();
    fireEvent.click(within(await unsavedPrompt()).getByRole('button', { name: 'Cancel' }));
    await shell.settle();
    expect(editorScreen()).not.toBeNull();

    // The prompt is a layer over the editor, so Escape closes it and keeps the editor.
    escape();
    const prompt = await unsavedPrompt();
    fireEvent.keyDown(prompt, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('alertdialog', { name: 'Unsaved changes' })).toBeNull());
    await shell.settle();
    expect(editorScreen()).not.toBeNull();

    escape();
    fireEvent.click(within(await unsavedPrompt()).getByRole('button', { name: 'Exit Without Saving' }));
    await waitFor(() => expect(editorScreen()).toBeNull());

    // With nothing unsaved, Escape just closes it. The world's dialog came back, so the request opens it.
    fireEvent.keyDown(await screen.findByRole('dialog', { name: /Harbor World/ }), { key: 'Escape' });
    shell.requestSurface({ id: 'worldEditor' });
    await waitFor(() => expect(shell.surfaces()).toMatchObject({ screen: 'worldEditor', dialog: null }));
    await shell.settle();
    escape();
    await waitFor(() => expect(editorScreen()).toBeNull());
    expect(shell.surfaces().screen).toBe('mainMenu');
  }, 30000);

  it('asks the age gate, then about unsaved edits, before Community Creations opens', async () => {
    const shell = await openMenu({ unattested: true });
    const editor = await openEditor(shell);
    await rename(editor, 'Harbor World Renamed');
    const gate = () => screen.findByRole('dialog', { name: /Adult Content Ahead/ });
    const browser = () => screen.queryByRole('region', { name: 'Community Creations' });

    // A decline keeps the editor and its edits.
    shell.requestSurface({ id: 'community' });
    fireEvent.click(within(await gate()).getByRole('button', { name: 'Decline' }));
    await shell.settle();
    expect(within(editor).getByDisplayValue('Harbor World Renamed')).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog', { name: 'Unsaved changes' })).toBeNull();

    // Cancel on the unsaved prompt opens nothing.
    shell.requestSurface({ id: 'community' });
    fireEvent.click(within(await gate()).getByRole('button', { name: 'Accept' }));
    fireEvent.click(within(await unsavedPrompt()).getByRole('button', { name: 'Cancel' }));
    await shell.settle();
    expect(browser()).toBeNull();
    expect(editorScreen()).not.toBeNull();

    shell.requestSurface({ id: 'community' });
    fireEvent.click(within(await unsavedPrompt()).getByRole('button', { name: 'Exit Without Saving' }));
    await waitFor(() => expect(browser()).not.toBeNull());
    expect(editorScreen()).toBeNull();
  }, 20000);
});

describe('a listing asked for from over the World Editor', () => {
  it('asks about unsaved edits, then opens the browser on the menu', async () => {
    const shell = await openMenu();
    const editor = await openEditor(shell);
    await rename(editor, 'Harbor World Renamed');

    // A locked Supporter Mascot's listing, as the help window's Mascot tab asks for it.
    act(() => requestCommunityListing({ id: 'listing-1', kind: 'mascot' }));
    fireEvent.click(within(await unsavedPrompt()).getByRole('button', { name: 'Exit Without Saving' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Community Creations' })).not.toBeNull());
    expect(editorScreen()).toBeNull();
  }, 20000);
});

describe('the surface registry', () => {
  it('holds the in-game World Editor as a dialog over the game', async () => {
    const shell = await openMenu();
    fireEvent.click(await screen.findByText('Harbor World'));
    fireEvent.click(within(await screen.findByRole('dialog', { name: /Harbor World/ })).getByRole('button', { name: 'Quick Start' }));
    await waitFor(() => expect(shell.surfaces().screen).toBe('gameViewer'));
    await shell.settle();

    shell.requestSurface({ id: 'worldEditor' });
    await waitFor(() => expect(shell.surfaces()).toMatchObject({ screen: 'gameViewer', dialog: 'worldEditor' }));
  }, 20000);
});

describe('dev routes', () => {
  it('open the World Editor once, not again when the menu shows', async () => {
    const shell = await renderAppShell({ worlds: [harborWorld], url: '/#dev?modal=worldEditor' });
    await waitFor(() => expect(shell.surfaces().screen).toBe('worldEditor'));
    await shell.settle();

    back(editorScreen()!);
    await waitFor(() => expect(editorScreen()).toBeNull());
    await act(() => new Promise((resolve) => setTimeout(resolve, 300)));
    expect(editorScreen()).toBeNull();
    expect(shell.surfaces().screen).toBe('mainMenu');
  }, 20000);

  it('open a menu dialog once, not again after an editor round trip', async () => {
    const shell = await renderAppShell({ worlds: [harborWorld], url: '/#dev?modal=credits' });
    const credits = await screen.findByRole('dialog', { name: /Credits/ });
    fireEvent.keyDown(credits, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /Credits/ })).toBeNull());

    back(await openEditor(shell));
    await waitFor(() => expect(editorScreen()).toBeNull());
    await act(() => new Promise((resolve) => setTimeout(resolve, 300)));
    expect(screen.queryByRole('dialog', { name: /Credits/ })).toBeNull();
  }, 20000);
});
