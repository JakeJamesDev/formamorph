// The harness mocks the main menu, so it is imported before anything that imports the App.
import { renderAppShell, type AppShellOptions } from '@/test/appShell';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoredWorldRecord } from '@/services/WorldStorageService';
import ModelStorageService from '@/services/ModelStorageService';
import { readUserDefaultAvatar } from '@/lib/defaultAvatar';
import { resetTutorials } from '@/lib/tutorials';

/** Character Customization as a screen over the main menu, from world entry and from an avatar request. */

vi.mock('@/views/VRMViewer', async () => {
  const { forwardRef } = await import('react');
  return { default: forwardRef(() => null) };
});

beforeEach(() => {
  // The player's own Avatars, so a User's Default pick earns the Avatar step and the picker has a start.
  vi.spyOn(ModelStorageService, 'seedBundledAvatars').mockResolvedValue();
  vi.spyOn(ModelStorageService, 'getModelMetadata').mockResolvedValue([
    { id: 'heron', name: 'Heron', type: 'model/vrm', size: 1, createdAt: '2026-01-01', thumbnail: 'data:,', hasFileThumbnail: false },
  ]);
});
afterEach(() => { cleanup(); resetTutorials(); vi.restoreAllMocks(); });

/** A world whose player takes the User's Default Avatar. The data is a partial World, hence the cast. */
function avatarWorld({ intro, places = 1 }: { intro?: string; places?: number } = {}): StoredWorldRecord {
  return {
    id: 'lantern-world', name: 'Lantern World',
    data: {
      version: __APP_VERSION__,
      worldOverview: {
        name: 'Lantern World', description: 'Paper and flame.', author: '', systemPrompt: '', tags: [],
        legacyVrmFallback: { kind: 'default' }, ...(intro ? { introReadme: intro } : {}),
      },
      stats: [], entities: [], statUpdates: [], traits: [],
      locations: [
        { id: 'quay', name: 'Quay', isStarting: true },
        ...(places > 1 ? [{ id: 'tower', name: 'Tower', isStarting: true }] : []),
      ],
    },
  } as unknown as StoredWorldRecord;
}

type Shell = Awaited<ReturnType<typeof renderAppShell>>;

const SCREEN = 'section[aria-label="Avatar Customization"]';
const customization = () =>screen.queryByRole('region', { name: 'Avatar Customization' });
/** A menu button, taken while the menu shows: it stays the same element under a screen. */
let libraryButton: () => HTMLElement;
/** The Default badge or note on the default avatar's card. */
const defaultMark = () => screen.queryAllByText(/^Default( Avatar)?$/);

async function openMenu(options: AppShellOptions = {}): Promise<Shell> {
  const shell = await renderAppShell(options);
  await waitFor(() => expect(shell.surfaces().screen).toBe('mainMenu'));
  await shell.settle();
  const button = screen.getByRole('button', { name: /Community Creations/ });
  libraryButton = () => button;
  return shell;
}

/** Clicks Enter World on the world's card. */
async function enter() {
  fireEvent.click(await screen.findByText('Lantern World'));
  fireEvent.click(within(await screen.findByRole('dialog', { name: /Lantern World/ })).getByRole('button', { name: /Enter World/ }));
}

async function screenOpen(shell: Shell): Promise<HTMLElement> {
  await waitFor(() => expect(shell.surfaces()).toMatchObject({ screen: 'avatar', dialog: null }));
  await shell.settle();
  return customization()!;
}

async function screenClosed(shell: Shell) {
  await waitFor(() => expect(customization()).toBeNull());
  await waitFor(() => expect(shell.surfaces().screen).not.toBe('avatar'));
}

async function finalize(panel: HTMLElement) {
  const button = within(panel).getByRole('button', { name: 'Finalize Avatar' });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
}

describe('Character Customization from world entry', () => {
  it('waits for the Introduction, hides the menu, and starts the game on Finalize', async () => {
    const shell = await openMenu({ worlds: [avatarWorld({ intro: '# Welcome\nRead first.' })] });
    await enter();
    const intro = await screen.findByRole('dialog', { name: 'Introduction' });
    await shell.settle();
    expect(customization()).toBeNull();

    fireEvent.click(within(intro).getByRole('button', { name: 'Close' }));
    const panel = await screenOpen(shell);
    expect(libraryButton()).not.toBeVisible();

    await finalize(panel);
    await waitFor(() => expect(shell.surfaces().screen).toBe('gameViewer'));
  }, 20000);

  it('goes back to the setup step, over the menu', async () => {
    const shell = await openMenu({ worlds: [avatarWorld({ places: 2 })] });
    await enter();
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Enter Lantern World' })).getByRole('button', { name: 'Continue to Avatar' }));
    const panel = await screenOpen(shell);

    fireEvent.click(within(panel).getByRole('button', { name: 'Back' }));
    await screenClosed(shell);
    expect(await screen.findByRole('dialog', { name: 'Enter Lantern World' })).toBeInTheDocument();
    expect(libraryButton()).toBeVisible();
  }, 20000);

  it('aborts to the menu from its first step', async () => {
    const shell = await openMenu({ worlds: [avatarWorld()] });
    await enter();
    const panel = await screenOpen(shell);

    fireEvent.click(within(panel).getByRole('button', { name: 'Abort' }));
    await screenClosed(shell);
    expect(libraryButton()).toBeVisible();
    expect(shell.surfaces()).toMatchObject({ screen: 'mainMenu', dialog: null });
  }, 20000);

  it('runs its back step on the Android back button', async () => {
    const shell = await openMenu({ worlds: [avatarWorld({ places: 2 })], android: true });
    await enter();
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Enter Lantern World' })).getByRole('button', { name: 'Continue to Avatar' }));
    await screenOpen(shell);

    shell.pressBack();
    await screenClosed(shell);
    expect(await screen.findByRole('dialog', { name: 'Enter Lantern World' })).toBeInTheDocument();
  }, 20000);

  it('runs its back step on Escape', async () => {
    const shell = await openMenu({ worlds: [avatarWorld({ places: 2 })] });
    await enter();
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Enter Lantern World' })).getByRole('button', { name: 'Continue to Avatar' }));
    const panel = await screenOpen(shell);

    fireEvent.keyDown(panel, { key: 'Escape' });
    await screenClosed(shell);
    expect(await screen.findByRole('dialog', { name: 'Enter Lantern World' })).toBeInTheDocument();
  }, 20000);

  it('ends the entry when Take Me There asks for another screen', async () => {
    const shell = await openMenu({ worlds: [avatarWorld({ places: 2 })] });
    await enter();
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Enter Lantern World' })).getByRole('button', { name: 'Continue to Avatar' }));
    await screenOpen(shell);

    shell.requestSurface({ id: 'community' });
    await waitFor(() => expect(shell.surfaces().screen).toBe('community'));
    await shell.settle();
    expect(customization()).toBeNull();
    expect(screen.queryByRole('dialog', { name: 'Enter Lantern World' })).toBeNull();
  }, 20000);

  it('ends the entry when the World Editor opens, and gives the menu back when it closes', async () => {
    const shell = await openMenu({ worlds: [avatarWorld({ places: 2 })] });
    await enter();
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Enter Lantern World' })).getByRole('button', { name: 'Continue to Avatar' }));
    await screenOpen(shell);

    shell.requestSurface({ id: 'worldEditor' });
    await waitFor(() => expect(shell.surfaces().screen).toBe('worldEditor'));
    await shell.settle();
    expect(customization()).toBeNull();

    fireEvent.click(within(screen.getByRole('region', { name: 'World Editor' })).getAllByRole('button', { name: 'Back' })[0]);
    await waitFor(() => expect(screen.queryByRole('region', { name: 'World Editor' })).toBeNull());
    await shell.settle();
    expect(libraryButton()).toBeVisible();
    expect(shell.surfaces()).toMatchObject({ screen: 'mainMenu', dialog: null });
  }, 20000);

  it('keeps the setup step under a World Editor that opens over it', async () => {
    const shell = await openMenu({ worlds: [avatarWorld({ places: 2 })] });
    await enter();
    const setup = await screen.findByRole('dialog', { name: 'Enter Lantern World' });

    shell.requestSurface({ id: 'worldEditor' });
    await waitFor(() => expect(shell.surfaces().screen).toBe('worldEditor'));
    await shell.settle();
    expect(setup).toBeInTheDocument();

    fireEvent.click(within(screen.getByRole('region', { name: 'World Editor' })).getAllByRole('button', { name: 'Back' })[0]);
    await waitFor(() => expect(screen.queryByRole('region', { name: 'World Editor' })).toBeNull());
    expect(screen.getByRole('dialog', { name: 'Enter Lantern World' })).toBe(setup);
  }, 20000);

  it('plays its close zoom to the end under a World Editor that opens over it', async () => {
    const shell = await openMenu({ worlds: [avatarWorld({ places: 2 })] });
    await enter();
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Enter Lantern World' })).getByRole('button', { name: 'Continue to Avatar' }));
    await screenOpen(shell);

    // The close zoom runs until its end event, as in a browser.
    const computed = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
      const style = computed(element, pseudo);
      if (!element.matches(`${SCREEN}[data-state="closed"]`)) return style;
      return new Proxy(style, { get: (target, key) => (key === 'animationName' ? 'zoom-out' : Reflect.get(target, key)) });
    });
    Object.defineProperty(HTMLElement.prototype, 'getAnimations', { configurable: true, value: () => [{}] });
    try {
      shell.requestSurface({ id: 'worldEditor' });
      await waitFor(() => expect(shell.surfaces().screen).toBe('worldEditor'));
      await shell.settle();
      const closing = document.querySelector(SCREEN);
      expect(closing).not.toBeNull();

      fireEvent.animationEnd(closing!);
      await shell.settle();
      expect(document.querySelector(SCREEN)).toBeNull();
    } finally {
      delete (HTMLElement.prototype as Partial<HTMLElement>).getAnimations;
    }
  }, 20000);

  it('leaves no screen behind once the game it started ends', async () => {
    const shell = await openMenu({ worlds: [avatarWorld()] });
    await enter();
    await finalize(await screenOpen(shell));
    await waitFor(() => expect(shell.surfaces().screen).toBe('gameViewer'));
    // A screen left open under the game would zoom closed over the menu once, which jsdom ends at once.
    let reappeared = false;
    const watch = new MutationObserver((records) => {
      reappeared ||= records.some((record) => [...record.addedNodes].some((node) =>
        node instanceof Element && (node.matches(SCREEN) || node.querySelector(SCREEN) !== null)));
    });
    watch.observe(document.body, { childList: true, subtree: true });

    fireEvent.click(await screen.findByRole('button', { name: 'Exit to Main Menu' }));
    fireEvent.click(within(await screen.findByRole('alertdialog', { name: 'Exit to Main Menu' })).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(shell.surfaces().screen).toBe('mainMenu'));
    await shell.settle();
    watch.disconnect();
    expect(reappeared).toBe(false);
    expect(customization()).toBeNull();
    // The game unmounted the menu, so this one is new.
    expect(screen.getByRole('button', { name: /Community Creations/ })).toBeVisible();
  }, 20000);
});

describe('Character Customization from an avatar request', () => {
  it('stores the default avatar on Finalize and returns to the menu as it was left', async () => {
    const shell = await openMenu();
    shell.requestSurface({ id: 'mainMenu.models' });
    await waitFor(() => expect(shell.surfaces().tabs).toEqual(['mainMenu.models']));
    expect(await screen.findByText('Heron')).toBeInTheDocument();
    expect(defaultMark()).toHaveLength(0);
    const menuButton = libraryButton();

    shell.requestSurface({ id: 'avatar' });
    const panel = await screenOpen(shell);
    expect(menuButton).not.toBeVisible();
    // The default avatar's picker, with no Avatar step of an entry behind it.
    expect(within(panel).getByRole('button', { name: 'Back' })).toBeInTheDocument();

    await finalize(panel);
    await screenClosed(shell);
    expect(readUserDefaultAvatar()).toBe('heron');
    // The same element, so nothing in the menu was rebuilt, and its tab is as left.
    expect(libraryButton()).toBe(menuButton);
    expect(menuButton).toBeVisible();
    expect(shell.surfaces()).toEqual({ screen: 'mainMenu', dialog: null, tabs: ['mainMenu.models'] });
    await waitFor(() => expect(defaultMark()).not.toHaveLength(0));
    expect(shell.surfaces().screen).not.toBe('gameViewer');
  }, 20000);

  it('stores nothing on Back', async () => {
    const shell = await openMenu();
    shell.requestSurface({ id: 'avatar' });
    const panel = await screenOpen(shell);

    fireEvent.click(within(panel).getByRole('button', { name: 'Back' }));
    await screenClosed(shell);
    expect(readUserDefaultAvatar()).toBeUndefined();
    expect(shell.surfaces()).toMatchObject({ screen: 'mainMenu', dialog: null });
  }, 20000);

  it('closes on the Android back button', async () => {
    const shell = await openMenu({ android: true });
    shell.requestSurface({ id: 'avatar' });
    await screenOpen(shell);

    shell.pressBack();
    await screenClosed(shell);
    expect(readUserDefaultAvatar()).toBeUndefined();
    expect(libraryButton()).toBeVisible();
  }, 20000);
});
