import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderAppShell } from '@/test/appShell';
import { toast } from 'react-toastify';
import { closeErrorDetails, DetailedError } from '@/lib/errorDetails';
import { closeFeedback, openFeedback } from '@/lib/feedbackOpener';
import { closeImageSetupGuide, openImageSetupGuide } from '@/lib/imageGen/failureToast';
import { toastError } from '@/lib/linkToast';
import type { StoredWorldRecord } from '@/services/WorldStorageService';

// WebGL rendering is outside what jsdom runs.
vi.mock('@/views/VRMViewer', async () => {
  const { forwardRef } = await import('react');
  return { default: forwardRef(() => null) };
});

const writeText = vi.fn(async (_text: string) => {});

afterEach(() => {
  act(() => {
    toast.dismiss();
    closeErrorDetails();
    closeFeedback();
    closeImageSetupGuide();
  });
  cleanup();
  writeText.mockClear();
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

type Shell = Awaited<ReturnType<typeof renderAppShell>>;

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

async function openCommunity(): Promise<Shell> {
  const shell = await openMenu();
  shell.requestSurface({ id: 'community' });
  await waitFor(() => expect(shell.surfaces().dialog).toBe('community'));
  await shell.settle();
  return shell;
}

async function openCustomization(): Promise<Shell> {
  const shell = await openMenu();
  shell.requestSurface({ id: 'avatar' });
  // The step takes the whole screen, so the library goes.
  await waitFor(() => expect(screen.queryByText('Shell World')).toBeNull());
  await shell.settle();
  return shell;
}

const PLACES: Record<string, () => Promise<Shell>> = {
  'the main menu': openMenu,
  'a game': openGame,
  'the World Editor': openEditor,
  'Community Creations': openCommunity,
  'Character Customization': openCustomization,
};

const containers = () => document.querySelectorAll('.Toastify');

/** How many open dialogs carry a matching title. Counted in the DOM: a stacked dialog hides the one under it from role queries. */
const dialogCount = (title: RegExp) => [...document.querySelectorAll('[role="dialog"] h2')]
  .filter((heading) => title.test(heading.textContent?.trim() ?? '')).length;

/** Raises a toast and returns how many times it shows. */
async function shownCount(message: string): Promise<number> {
  act(() => { toast(message); });
  await screen.findAllByText(message);
  return screen.getAllByText(message).length;
}

describe.each(Object.entries(PLACES))('the toast container on %s', (_place, open) => {
  it('is the only one, and shows a toast once', async () => {
    await open();

    expect(await shownCount('One toast')).toBe(1);
    expect(containers()).toHaveLength(1);
  }, 30000);

  it('carries one Error Details, one Feedback form and one image setup guide', async () => {
    await open();

    act(() => toastError(new DetailedError('It failed', 'Node #4'), 'Operation failed.'));
    fireEvent.click(await screen.findByRole('button', { name: 'View Details →' }));
    await screen.findByRole('dialog', { name: 'Error Details' });
    expect(dialogCount(/^Error Details$/)).toBe(1);
    act(() => closeErrorDetails());

    act(() => openFeedback('bug', null));
    await screen.findByRole('dialog', { name: 'Send Feedback' });
    expect(dialogCount(/^Send Feedback$/)).toBe(1);
    act(() => closeFeedback());

    act(() => openImageSetupGuide('comfyui'));
    await screen.findByRole('dialog', { name: /ComfyUI/ });
    expect(dialogCount(/ComfyUI/)).toBe(1);
  }, 30000);
});

describe.each([['the main menu', openMenu], ['a game', openGame]] as const)('a failure toast on %s', (_place, open) => {
  it('copies its details, and sends them as feedback', async () => {
    await open();
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

    act(() => toastError(new DetailedError('It failed', 'Node #4'), 'Operation failed.'));
    fireEvent.click(await screen.findByRole('button', { name: 'View Details →' }));
    const details = await screen.findByRole('dialog', { name: 'Error Details' });

    fireEvent.click(within(details).getByRole('button', { name: 'Copy' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringContaining('Node #4')));

    fireEvent.click(within(details).getByRole('button', { name: 'Report Bug' }));
    expect(await screen.findByRole('dialog', { name: 'Send Feedback' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Error Details' })).toBeNull();
  }, 30000);
});

describe('Send Feedback in a game', () => {
  it('opens the one Feedback form', async () => {
    await openGame();

    fireEvent.click(screen.getByRole('button', { name: 'More Actions' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Send Feedback' }));
    await screen.findByRole('dialog', { name: 'Send Feedback' });
    // Help's Ask path opens the shared form; a second form of the game's own would stack on this one.
    act(() => openFeedback('question', null));

    expect(dialogCount(/^Send Feedback$/)).toBe(1);
  }, 30000);
});
