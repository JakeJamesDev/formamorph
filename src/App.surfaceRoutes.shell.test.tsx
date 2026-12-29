// The harness mocks the main menu, so it is imported before anything that imports the App.
import { renderAppShell } from '@/test/appShell';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SURFACE_IDS, type SurfaceId } from '@/lib/docs/surfaceMap';
import { TUTORIALS } from '@/lib/tutorials';
import { opensInHelpWindow, resolveSurface } from '@/lib/surface/surfaceRoute';
import type { StoredWorldRecord } from '@/services/WorldStorageService';
import reference from '@/test/surfaceRouteReference.json';

// WebGL rendering is outside what jsdom runs.
vi.mock('@/views/VRMViewer', async () => {
  const { forwardRef } = await import('react');
  return { default: forwardRef(() => null) };
});

// The intro animates a canvas jsdom cannot draw, and closes on a device without one. This stand-in stays open.
vi.mock('@/components/IntroSequence', () => ({ IntroSequence: () => null }));

const shellWorld: StoredWorldRecord = {
  id: 'shell-world', name: 'Shell World',
  data: {
    version: __APP_VERSION__,
    worldOverview: { name: 'Shell World', description: '', author: '', systemPrompt: '', tags: [] },
    stats: [], entities: [], statUpdates: [], traits: [],
    locations: [{ id: 'harbor', name: 'Harbor', isStarting: true }],
  },
} as unknown as StoredWorldRecord; // The record holds only the fields entry reads.

/** One surface id per distinct set of steps: ids with the same steps take the same path. */
const ROUTES: SurfaceId[] = (() => {
  const seen = new Map<string, SurfaceId>();
  for (const id of SURFACE_IDS) {
    const steps = resolveSurface(id);
    if (!steps || opensInHelpWindow(steps)) continue;
    const key = JSON.stringify(steps);
    if (!seen.has(key)) seen.set(key, id);
  }
  return [...seen.values()];
})();

type Shell = Awaited<ReturnType<typeof renderAppShell>>;

/** What a request opened: the registry's surface, and the leave prompt when the request asks to leave. */
interface Outcome {
  screen: string | null;
  dialog: string | null;
  tabs: readonly string[];
  leavePrompt: boolean;
  /** The titles of the open dialogs, for dialogs that do not report to the registry. */
  titles: string[];
}

/** The titles of the open dialogs. A closed one can stay in the DOM a while, marked closed. */
const openTitles = () => [...document.querySelectorAll('[role="dialog"][data-state="open"] h2, [role="alertdialog"][data-state="open"] h2')]
  .map((title) => title.textContent?.trim() ?? '');
const leavePrompt = () => (openTitles().includes('Exit to Main Menu')
  ? screen.queryAllByRole('alertdialog', { name: 'Exit to Main Menu' }).find((prompt) => prompt.dataset.state === 'open') ?? null
  : null);

async function outcome(shell: Shell): Promise<Outcome> {
  await shell.settle();
  await shell.settle();
  const { screen: shown, dialog, tabs } = shell.surfaces();
  const titles = openTitles();
  return { screen: shown, dialog, tabs, leavePrompt: leavePrompt() !== null, titles };
}

const TUTORIAL_TITLES = new Set(TUTORIALS.map(({ title }) => title));
/** The button that retires an open tutorial note. On the tour offer it is the one that starts no tour. */
const tutorialNoteButton = () => [...document.querySelectorAll<HTMLElement>('[role="dialog"][data-state="open"][aria-label]')]
  .filter((note) => TUTORIAL_TITLES.has(note.getAttribute('aria-label')!))
  .flatMap((note) => [...note.querySelectorAll('button')])
  .find((button) => /^(No Thanks|Next|Got It)$/.test(button.textContent ?? '')) ?? null;

/**
 * Closes what the last request opened, the way a player does: Cancel on a leave prompt, a tutorial note's
 * own button, Escape on the rest. A note shows 600 ms after its screen opens, and takes Escape while it shows.
 * It reads the registry, not the DOM, where a closed dialog can linger: a restart that depends on timing
 * would change what the next rows carry over.
 */
async function closeAll(shell: Shell, home: string): Promise<boolean> {
  for (let tries = 0; tries < 6; tries++) {
    const prompt = leavePrompt();
    if (prompt) fireEvent.click(within(prompt).getByRole('button', { name: 'Cancel' }));
    const { screen: shown, dialog } = shell.surfaces();
    if (!prompt && shown === home && dialog === null) return true;
    for (let button = tutorialNoteButton(); button; button = tutorialNoteButton()) {
      fireEvent.click(button);
      await shell.settle();
    }
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    await shell.settle();
  }
  return false;
}

async function openMenu(): Promise<Shell> {
  const shell = await renderAppShell({ worlds: [shellWorld], signedIn: { username: 'reader' } });
  await screen.findByText('Shell World');
  await shell.settle();
  return shell;
}

async function openGame(): Promise<Shell> {
  const shell = await openMenu();
  fireEvent.click(screen.getByText('Shell World'));
  fireEvent.click(await screen.findByRole('button', { name: 'Quick Start' }));
  await waitFor(() => expect(shell.surfaces().screen).toBe('gameViewer'));
  await shell.settle();
  await closeAll(shell, 'gameViewer');
  return shell;
}

const SIDES = { mainMenu: openMenu, gameViewer: openGame } as const;

/** The App draws one Settings dialog over the menu and the game alike, so the game opens one of its routes. */
const SETTINGS_ROUTE_IN_GAME: SurfaceId = 'settingsPrompts.narration';
const routesOf = (side: keyof typeof SIDES) => (side === 'mainMenu' ? ROUTES : ROUTES.filter((id) =>
  id === SETTINGS_ROUTE_IN_GAME || resolveSurface(id)?.dialog !== 'settings'));

// The reference is what the menu and the game opened while each answered its own requests: the parity floor
// for the App-level router.

describe.each(Object.keys(SIDES) as (keyof typeof SIDES)[])('a surface request on %s', (side) => {
  it('opens what it opened before the App answered requests, for every route it covers', async () => {
    let shell = await SIDES[side]();
    const outcomes: Record<string, Outcome> = {};
    for (const id of routesOf(side)) {
      shell.requestSurface({ id });
      outcomes[id] = await outcome(shell);
      // A request that leaves something no key closes (the intro, a full-screen step) starts the next one fresh.
      if (!(await closeAll(shell, side))) {
        act(() => { cleanup(); });
        shell = await SIDES[side]();
      }
    }
    expect(outcomes).toEqual((reference as Record<string, Record<string, Outcome>>)[side]);
  }, 600000);
});
