// The harness mocks the main menu, so it is imported before anything that imports the App.
import { renderAppShell, type AppShellOptions } from '@/test/appShell';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoredWorldRecord } from '@/services/WorldStorageService';
import ModelStorageService from '@/services/ModelStorageService';
import { inShieldedLayer } from '@/components/ui/shielded-layer';
import { resetTutorials } from '@/lib/tutorials';

/** Where focus goes as a screen closes, driven through the whole App. */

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
afterEach(() => {
  cleanup();
  resetTutorials();
  vi.restoreAllMocks();
  delete (HTMLElement.prototype as Partial<HTMLElement>).getAnimations;
});

/** A world whose player takes the User's Default Avatar. The data is a partial World, hence the cast. */
const lanternWorld = (places = 1): StoredWorldRecord => ({
  id: 'lantern-world', name: 'Lantern World',
  data: {
    version: __APP_VERSION__,
    worldOverview: {
      name: 'Lantern World', description: 'Paper and flame.', author: '', systemPrompt: '', tags: [],
      legacyVrmFallback: { kind: 'default' },
    },
    stats: [], entities: [], statUpdates: [], traits: [],
    locations: [
      { id: 'quay', name: 'Quay', isStarting: true },
      ...(places > 1 ? [{ id: 'tower', name: 'Tower', isStarting: true }] : []),
    ],
  },
} as unknown as StoredWorldRecord);

type Shell = Awaited<ReturnType<typeof renderAppShell>>;
type ScreenId = 'worldEditor' | 'community' | 'avatar';
const LABELS: Record<ScreenId, string> = { worldEditor: 'World Editor', community: 'Community Creations', avatar: 'Avatar Customization' };
/** Read from the DOM: a modal over the screen hides it from role queries. */
const box = (id: ScreenId) => document.querySelector<HTMLElement>(`section[aria-label="${LABELS[id]}"]`);

async function openMenu(options: AppShellOptions = {}): Promise<Shell> {
  const shell = await renderAppShell({ worlds: [lanternWorld()], ...options });
  await screen.findByText('Lantern World');
  await shell.settle();
  return shell;
}

/** Presses a control as a browser does: it takes focus, then the click runs. */
function press(control: HTMLElement) {
  act(() => control.focus());
  fireEvent.click(control);
}

async function screenOpen(shell: Shell, id: ScreenId): Promise<HTMLElement> {
  await waitFor(() => expect(shell.surfaces()).toMatchObject({ screen: id, dialog: null }));
  await shell.settle();
  return box(id)!;
}

async function close(shell: Shell, id: ScreenId, button = 'Back') {
  press(within(box(id)!).getAllByRole('button', { name: button })[0]);
  await waitFor(() => expect(box(id)).toBeNull());
  await shell.settle();
}

async function openDetails() {
  fireEvent.click(await screen.findByText('Lantern World'));
  return screen.findByRole('dialog', { name: /Lantern World/ });
}

const communityButton = () => screen.getByRole('button', { name: /Community Creations/ });

/** Holds each zoom until its end event, as a browser does. jsdom ends a zoom at once. */
function holdZooms() {
  const computed = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
    const style = computed(element, pseudo);
    if (!element.matches('[data-screen-box]')) return style;
    return new Proxy(style, { get: (target, key) => (key === 'animationName' ? 'zoom' : Reflect.get(target, key)) });
  });
  Object.defineProperty(HTMLElement.prototype, 'getAnimations', { configurable: true, value: () => [{}] });
}

async function endZoom(shell: Shell, id: ScreenId) {
  fireEvent.animationEnd(box(id)!);
  await shell.settle();
}

describe('a closing screen returns focus to the control that opened it', () => {
  it('the World Editor, over the world dialog', async () => {
    const shell = await openMenu();
    const opener = within(await openDetails()).getByRole('button', { name: 'Edit World' });
    press(opener);
    await screenOpen(shell, 'worldEditor');
    await close(shell, 'worldEditor');
    expect(opener).toHaveFocus();
  }, 20000);

  it('Community Creations', async () => {
    const shell = await openMenu();
    const opener = communityButton();
    press(opener);
    expect(await screenOpen(shell, 'community')).toContainElement(document.activeElement as HTMLElement);
    await close(shell, 'community');
    expect(opener).toHaveFocus();
  }, 20000);

  it('Character Customization', async () => {
    const shell = await openMenu();
    const opener = communityButton();
    act(() => opener.focus());
    shell.requestSurface({ id: 'avatar' });
    await screenOpen(shell, 'avatar');
    await close(shell, 'avatar');
    expect(opener).toHaveFocus();
  }, 20000);

  it('as the close zoom starts, and again when focus is lost with the screen', async () => {
    const shell = await openMenu();
    const opener = communityButton();
    press(opener);
    const region = await screenOpen(shell, 'community');
    holdZooms();

    press(within(region).getAllByRole('button', { name: 'Back' })[0]);
    await shell.settle();
    expect(region).toHaveAttribute('data-state', 'closed');
    expect(opener).toBeVisible();
    expect(opener).toHaveFocus();

    // What a prompt over the screen does when its close hands focus back late.
    act(() => region.focus());
    await endZoom(shell, 'community');
    expect(box('community')).toBeNull();
    expect(opener).toHaveFocus();
  }, 20000);

  it('to the menu control that a closing popup hands focus back to during the open zoom', async () => {
    const shell = await openMenu();
    holdZooms();
    press(communityButton());
    await waitFor(() => expect(box('community')).not.toBeNull());
    await shell.settle();
    const trigger = screen.getAllByRole('button', { name: 'Settings' })[0];
    act(() => trigger.focus());
    await endZoom(shell, 'community');

    press(within(box('community')!).getAllByRole('button', { name: 'Back' })[0]);
    await endZoom(shell, 'community');
    expect(trigger).toHaveFocus();
  }, 20000);

  it('to the control that opened it again while it closed', async () => {
    const shell = await openMenu();
    press(communityButton());
    const region = await screenOpen(shell, 'community');
    holdZooms();
    press(within(region).getAllByRole('button', { name: 'Back' })[0]);
    await shell.settle();

    const second = screen.getAllByRole('button', { name: 'Settings' })[0];
    act(() => second.focus());
    shell.requestSurface({ id: 'community' });
    await waitFor(() => expect(region).toHaveAttribute('data-state', 'open'));
    await shell.settle();
    press(within(region).getAllByRole('button', { name: 'Back' })[0]);
    await endZoom(shell, 'community');
    expect(second).toHaveFocus();
  }, 20000);

  it('to the control whose press had to pass the age gate', async () => {
    const shell = await openMenu({ unattested: true });
    const opener = communityButton();
    press(opener);
    const gate = await screen.findByRole('dialog', { name: /Adult Content Ahead/ });
    holdZooms();
    press(within(gate).getByRole('button', { name: 'Accept' }));
    await waitFor(() => expect(box('community')).not.toBeNull());
    await shell.settle();
    await endZoom(shell, 'community');

    press(within(box('community')!).getAllByRole('button', { name: 'Back' })[0]);
    await endZoom(shell, 'community');
    expect(box('community')).toBeNull();
    expect(opener).toHaveFocus();
  }, 20000);
});

describe('a closing screen whose opening control is gone', () => {
  it('moves focus to the first control of the menu', async () => {
    const shell = await openMenu();
    press(within(await openDetails()).getByRole('button', { name: /Enter World/ }));
    const panel = await screenOpen(shell, 'avatar');
    holdZooms();
    press(within(panel).getByRole('button', { name: 'Abort' }));
    await shell.settle();
    expect(document.querySelector('[data-main-menu] button')).toHaveFocus();

    await endZoom(shell, 'avatar');
    expect(shell.surfaces()).toMatchObject({ screen: 'mainMenu', dialog: null });
    expect(document.querySelector('[data-main-menu] button')).toHaveFocus();
  }, 20000);

  it('moves focus to the first control of the dialog open over the menu', async () => {
    const shell = await openMenu();
    const details = await openDetails();
    shell.requestSurface({ id: 'settings.data' });
    await waitFor(() => expect(shell.surfaces().dialog).toBe('settings'));
    // Settings closes as the tour opens the editor, and its button goes with it.
    const button = await screen.findByRole('button', { name: 'Start Authoring Tour' });
    press(button);
    await waitFor(() => expect(shell.surfaces().screen).toBe('worldEditor'));
    await shell.settle();
    expect(button).not.toBeInTheDocument();

    shell.requestSurface({ id: 'community' });
    await waitFor(() => expect(box('worldEditor')).toBeNull());
    await screenOpen(shell, 'community');
    await close(shell, 'community');
    expect(details).toBeVisible();
    expect(details.querySelector('button')).toHaveFocus();
  }, 20000);
});

describe('a menu dialog that a screen covered', () => {
  it('returns focus to the control that opened it', async () => {
    const shell = await openMenu();
    const tile = (await screen.findByText('Lantern World')).closest<HTMLElement>('button, [tabindex="0"]')!;
    press(tile);
    const details = await screen.findByRole('dialog', { name: /Lantern World/ });
    press(within(details).getByRole('button', { name: 'Edit World' }));
    await screenOpen(shell, 'worldEditor');
    await close(shell, 'worldEditor');

    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /Lantern World/ })).toBeNull());
    await shell.settle();
    expect(tile).toHaveFocus();
  }, 20000);

  it('with no opening control, moves focus to the first control of the menu', async () => {
    const shell = await openMenu();
    // A click that focuses nothing, as Safari's and a touch's do.
    act(() => (document.activeElement as HTMLElement | null)?.blur());
    const details = await openDetails();
    press(within(details).getByRole('button', { name: 'Edit World' }));
    await screenOpen(shell, 'worldEditor');
    await close(shell, 'worldEditor');

    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /Lantern World/ })).toBeNull());
    await shell.settle();
    expect(document.querySelector('[data-main-menu] button')).toHaveFocus();
  }, 20000);
});

describe('a closing screen that leaves focus alone', () => {
  it('keeps focus in Help', async () => {
    const shell = await openMenu({ android: true });
    press(communityButton());
    await screenOpen(shell, 'community');
    const help = document.querySelector<HTMLElement>('[data-fq-launcher]')!;
    act(() => help.focus());
    expect(inShieldedLayer(document.activeElement)).toBe(true);

    shell.pressBack();
    await waitFor(() => expect(box('community')).toBeNull());
    await shell.settle();
    expect(help).toHaveFocus();
  }, 20000);

  it('keeps focus in the setup step that Back returns to', async () => {
    const shell = await openMenu({ worlds: [lanternWorld(2)] });
    press(within(await openDetails()).getByRole('button', { name: /Enter World/ }));
    press(within(await screen.findByRole('dialog', { name: 'Enter Lantern World' })).getByRole('button', { name: 'Continue to Avatar' }));
    await screenOpen(shell, 'avatar');
    await close(shell, 'avatar');
    expect(screen.getByRole('dialog', { name: 'Enter Lantern World' })).toContainElement(document.activeElement as HTMLElement);
  }, 20000);

  it('keeps focus in the screen that opens as it closes', async () => {
    const shell = await openMenu();
    fireEvent.keyDown(await openDetails(), { key: 'Escape' });
    await shell.settle();
    press(communityButton());
    await screenOpen(shell, 'community');
    shell.requestSurface({ id: 'worldEditor' });
    await waitFor(() => expect(box('community')).toBeNull());
    expect(await screenOpen(shell, 'worldEditor')).toContainElement(document.activeElement as HTMLElement);
  }, 20000);

  it('leaves focus to the game it enters', async () => {
    const shell = await openMenu();
    press(within(await openDetails()).getByRole('button', { name: /Enter World/ }));
    const panel = await screenOpen(shell, 'avatar');
    const finalize = within(panel).getByRole('button', { name: 'Finalize Avatar' });
    await waitFor(() => expect(finalize).toBeEnabled());
    act(() => finalize.focus());
    const focused: Element[] = [];
    const record = (event: FocusEvent) => focused.push(event.target as Element);
    document.addEventListener('focusin', record);
    fireEvent.click(finalize);
    await waitFor(() => expect(shell.surfaces().screen).toBe('gameViewer'));
    await shell.settle();
    document.removeEventListener('focusin', record);
    expect(document.querySelector('[data-main-menu]')).toBeNull();
    // Only the game's own controls took focus.
    expect(focused.filter((element) => !element.isConnected)).toEqual([]);
  }, 20000);
});
