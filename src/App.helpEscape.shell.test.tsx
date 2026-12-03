// The harness mocks the main menu, so it is imported before anything that imports the App.
import { renderAppShell } from '@/test/appShell';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { StoredWorldRecord } from '@/services/WorldStorageService';
import { markTutorialSeen, resetTutorials, TUTORIALS } from '@/lib/tutorials';

/** Escape with the help window open over each screen, driven through the whole App. */

vi.mock('@/views/VRMViewer', async () => {
  const { forwardRef } = await import('react');
  return { default: forwardRef(() => null) };
});

afterEach(() => { cleanup(); resetTutorials(); });

/** The data is a partial World, hence the cast. */
const harborWorld = {
  id: 'harbor-world', name: 'Harbor World',
  data: {
    version: __APP_VERSION__,
    worldOverview: { name: 'Harbor World', description: 'Salt and rope.', author: '', systemPrompt: '', tags: [] },
    stats: [], entities: [], statUpdates: [], traits: [],
    locations: [{ id: 'harbor', name: 'Harbor', isStarting: true }],
  },
} as unknown as StoredWorldRecord;

const SCREENS = [
  { label: 'World Editor', id: 'worldEditor' },
  { label: 'Community Creations', id: 'community' },
  { label: 'Avatar Customization', id: 'avatar' },
] as const;

/** Read from the DOM: the help window can hide a screen from role queries. */
const region = (label: string) => document.querySelector<HTMLElement>(`section[aria-label="${label}"]`);
const helpWindow = () => document.getElementById('formaquestion-window');

async function openHelpOver({ label, id }: (typeof SCREENS)[number]) {
  const shell = await renderAppShell({ worlds: [harborWorld] });
  // An open tutorial note is a popover, which takes Escape first.
  act(() => TUTORIALS.forEach((tutorial) => markTutorialSeen(tutorial.id)));
  await waitFor(() => expect(shell.surfaces().screen).toBe('mainMenu'));
  await shell.settle();
  if (id === 'worldEditor') {
    // The editor opens on the open world.
    fireEvent.click(await screen.findByText('Harbor World'));
    fireEvent.keyDown(await screen.findByRole('dialog', { name: /Harbor World/ }), { key: 'Escape' });
    await shell.settle();
  }
  shell.requestSurface({ id });
  await waitFor(() => expect(shell.surfaces()).toMatchObject({ screen: id, dialog: null }));
  await shell.settle();
  fireEvent.click(screen.getByRole('button', { name: 'Help' }));
  await waitFor(() => expect(helpWindow()).toHaveAttribute('data-state', 'open'));
  return { shell, panel: region(label)! };
}

function escapeFrom(target: HTMLElement) {
  act(() => target.focus());
  expect(document.activeElement).toBe(target);
  fireEvent.keyDown(target, { key: 'Escape' });
}

describe.each(SCREENS)('Escape with Help open over $label', (entry) => {
  it('leaves the screen and Help where they were when typed in Help', async () => {
    const { shell, panel } = await openHelpOver(entry);
    escapeFrom(helpWindow()!.querySelector<HTMLElement>('input, textarea')!);

    await shell.settle();
    expect(region(entry.label)).toBe(panel);
    expect(panel).toHaveAttribute('data-state', 'open');
    expect(shell.surfaces()).toMatchObject({ screen: entry.id, dialog: null });
    expect(helpWindow()).toHaveAttribute('data-state', 'open');
  }, 20000);

  it('runs the back step when focus is in the screen', async () => {
    const { shell, panel } = await openHelpOver(entry);
    escapeFrom(panel);

    await waitFor(() => expect(region(entry.label)).toBeNull());
    expect(shell.surfaces().screen).toBe('mainMenu');
    expect(helpWindow()).toHaveAttribute('data-state', 'open');
  }, 20000);
});
