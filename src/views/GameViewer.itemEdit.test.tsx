import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { capabilityCheckReply, isCapabilityCheck, sseReply, sseResponse } from '@/test/aiTextFixtures';
import { bodyFixture } from '@/test/bodyFixture';

import { closedTurns } from '@/lib/memoryView';
import type { Entity, ItemInstance, World } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/** An edit of a runtime item in the live game: it lists, Undo takes it back, and the entity popup reaches the same list. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const bram = { id: 'bram', name: 'Bram', locations: ['harbor'] } as Entity;
const world: World = {
  ...harborWorld({ entities: [bram] }), items: [{ id: 'coin', name: 'Coin', modifiers: [], equipRequires: [] }], slots: [{ id: 'hand', name: 'Hand' }],
  bodies: [bodyFixture({ id: 'human', name: 'Humanoid', entries: [{ slotId: 'hand' }] })],
};
const glove = { id: 'glove', name: 'Leather Glove', description: 'Cracked hide.' };
const instance = (id: string, over: Partial<ItemInstance> = {}): ItemInstance =>
  ({ id, item: { kind: 'runtime', runtimeItemId: 'glove' }, where: { kind: 'you' }, quantity: 1, visibility: 'visible', ...over });

let live: TestGameplay | null = null;
const Probe = () => { live = useTestGameplay(); return null; };
const gameplay = () => {
  if (!live) throw new Error('no gameplay yet');
  return live;
};

async function start(instances: ItemInstance[], item: object = glove) {
  renderGameViewer(world, { inGameplay: <Probe /> });
  await screen.findByPlaceholderText(/Type your action/);
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    return isCapabilityCheck(JSON.parse(init.body as string)) ? capabilityCheckReply() : sseResponse(sseReply('Bram waits by the pier.'));
  }));
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  await waitFor(() => expect(closedTurns(gameplay().fullMessageHistory)).toBe(1));
  await waitFor(() => {
    expect(gameplay().isWaitingForAI).toBe(false);
    expect(gameplay().narrationSettled).toBe(true);
  });
  act(() => {
    gameplay().setRuntimeItems([{ ...glove, ...item }]);
    gameplay().setItemInstances(instances);
    gameplay().setMetEntities(['bram']);
    gameplay().setActiveTab('inventory');
  });
}

const popup = (name: string) => within(screen.getByRole('dialog', { name }));
async function describeGlove(text: string) {
  const dialog = popup('Leather Glove');
  await waitFor(() => expect(dialog.getByRole('button', { name: 'Edit' })).toBeEnabled());
  fireEvent.click(dialog.getByRole('button', { name: 'Edit' }));
  fireEvent.change(dialog.getByRole('textbox', { name: 'Description' }), { target: { value: text } });
  fireEvent.click(dialog.getByRole('button', { name: 'Save' }));
  fireEvent.keyDown(screen.getByRole('dialog', { name: 'Leather Glove' }), { key: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Leather Glove' })).toBeNull());
}
const tray = () => screen.queryByRole('region', { name: 'Since Last Turn' });
const rows = () => within(tray()!).getAllByRole('listitem').map((row) => row.textContent);
const described = () => gameplay().runtimeItems[0].description;

beforeEach(() => {
  live = null;
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_endpointUrl', 'http://127.0.0.1:5190/v1/chat/completions');
  localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('editing a runtime item in play', () => {
  it('lists each edit for the player alone, and Undo takes back only the newest one', async () => {
    // A use takes one of the stack.
    await start([instance('a', { quantity: 2 })]);
    fireEvent.click(await screen.findByRole('button', { name: 'Leather Glove' }));
    await describeGlove('Soft hide.');
    expect(rows()).toEqual(['Edited Leather GloveOnly You']);
    expect(described()).toBe('Soft hide.');

    fireEvent.click(screen.getByRole('button', { name: 'Use Leather Glove' }));
    await waitFor(() => expect(rows()).toHaveLength(2));
    fireEvent.click(screen.getByRole('button', { name: 'Leather Glove' }));
    await describeGlove('Stained hide.');
    expect(rows()).toEqual(['Edited Leather GloveOnly You', 'Used Leather Glove', 'Edited Leather GloveOnly You']);

    fireEvent.click(within(tray()!).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(described()).toBe('Soft hide.'));
    expect(rows()).toEqual(['Edited Leather GloveOnly You', 'Used Leather Glove']);
  });

  it('lists an edit made from the popup of the entity that wears the item', async () => {
    await start(
      [instance('b', { where: { kind: 'entity', id: 'bram' }, equipped: { slotId: 'hand', order: 1 } })],
      { slotRule: { mode: 'either', slotIds: ['hand'] } },
    );
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Entities' }), { button: 0 });
    const list = within(await screen.findByRole('tabpanel', { name: 'Entities' }));
    // The list already highlights Bram, so one click opens its popup.
    fireEvent.click(await list.findByRole('button', { name: /Bram/ }));
    fireEvent.click(await popup('Bram').findByRole('button', { name: 'Leather Glove' }));
    await describeGlove('Soft hide.');
    expect(described()).toBe('Soft hide.');
    expect(gameplay().actionList.map((e) => e.facts.kind)).toEqual(['edit']);
  });
});
