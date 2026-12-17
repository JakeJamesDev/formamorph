import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { capabilityCheckReply, isCapabilityCheck, sseReply, sseResponse } from '@/test/aiTextFixtures';
import { bodyFixture } from '@/test/bodyFixture';

import { deleteSaveRecord, getAllSaveRecords } from '@/components/modals/dbUtils';
import { closedTurns } from '@/lib/memoryView';
import type { Entity, PlayerStat, World } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/** Redo of an undone item edit in the live game: what the tray's Undo leaves for the popup, and what clears it. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const calm: PlayerStat = { id: 'calm', name: 'Calm', type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [] };
const persona = (id: string, name: string) => ({ id, name, persona: true, personaOnly: true }) as Entity;
const world: World = {
  ...harborWorld({ stats: [calm], entities: [persona('ash', 'Ash'), persona('mira', 'Mira')] }), items: [{ id: 'coin', name: 'Coin', modifiers: [], equipRequires: [] }], slots: [{ id: 'hand', name: 'Hand' }],
  bodies: [bodyFixture({ id: 'human', name: 'Humanoid', entries: [{ slotId: 'hand' }] })],
};

let live: TestGameplay | null = null;
const Probe = () => { live = useTestGameplay(); return null; };
const gameplay = () => {
  if (!live) throw new Error('no gameplay yet');
  return live;
};

let narrationFails = false;
let holdNarration: Promise<void> | null = null;
let holdStats = false;
let statRequests = 0;
function stubEndpoint() {
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const body = JSON.parse(init.body as string) as { messages?: { role: string; content: unknown }[] };
    if (isCapabilityCheck(body)) return capabilityCheckReply();
    const system = JSON.stringify(body.messages?.find((m) => m.role === 'system')?.content ?? '');
    if (system.includes('stat tracker')) {
      statRequests += 1;
      if (!holdStats) return sseResponse(sseReply('No changes.'));
      return new Response(new ReadableStream<Uint8Array>({
        start(controller) { init.signal?.addEventListener('abort', () => controller.error(new DOMException('Aborted', 'AbortError'))); },
      }), { headers: { 'Content-Type': 'text/event-stream' } });
    }
    if (system.includes('You are the narrator stage') && narrationFails) return new Response('upstream down', { status: 500 });
    if (system.includes('You are the narrator stage')) await holdNarration;
    return sseResponse(sseReply('The tide turns under the pier.'));
  }));
}

const turns = () => closedTurns(gameplay().fullMessageHistory);
const turnDone = () => waitFor(() => {
  expect(gameplay().isWaitingForAI).toBe(false);
  expect(gameplay().narrationSettled).toBe(true);
});
const pressSend = (action: string) => {
  fireEvent.change(screen.getByPlaceholderText(/Type your action/), { target: { value: action } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
};
async function playTurn(action: string) {
  const before = turns();
  pressSend(action);
  await waitFor(() => expect(turns()).toBe(before + 1));
  await turnDone();
}

/** A game one turn in, with a slot-less glove lying at the harbor. */
async function start() {
  renderGameViewer(world, { inGameplay: <Probe />, initialPersona: { ref: { source: 'world', entityId: 'ash' } } });
  await screen.findByPlaceholderText(/Type your action/);
  stubEndpoint();
  await playTurn('I wait.');
  act(() => {
    gameplay().setRuntimeItems([{ id: 'glove', name: 'Leather Glove', description: 'Cracked hide.' }]);
    // On the ground, so a persona switch leaves it in the panel.
    gameplay().setItemInstances([{ id: 'a', item: { kind: 'runtime', runtimeItemId: 'glove' }, where: { kind: 'location', id: 'harbor' }, quantity: 1, visibility: 'visible' }]);
    gameplay().setActiveTab('inventory');
  });
}

async function openPopup() {
  act(() => gameplay().setActiveTab('inventory'));
  if (!screen.queryByRole('dialog', { name: 'Leather Glove' })) fireEvent.click(await screen.findByRole('button', { name: 'Leather Glove' }));
  const dialog = within(await screen.findByRole('dialog', { name: 'Leather Glove' }));
  await waitFor(() => expect(dialog.getByRole('button', { name: 'Edit' })).toBeEnabled());
  return dialog;
}
async function closePopup() {
  fireEvent.keyDown(screen.getByRole('dialog', { name: 'Leather Glove' }), { key: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Leather Glove' })).toBeNull());
}
async function describeGlove(text: string) {
  const dialog = await openPopup();
  fireEvent.click(dialog.getByRole('button', { name: 'Edit' }));
  fireEvent.change(dialog.getByRole('textbox', { name: 'Description' }), { target: { value: text } });
  fireEvent.click(dialog.getByRole('button', { name: 'Save' }));
  await closePopup();
}
/** Whether the popup offers Redo, leaving it closed. */
async function offersRedo() {
  const dialog = await openPopup();
  const offered = dialog.queryByRole('button', { name: 'Redo' }) !== null;
  await closePopup();
  return offered;
}
async function redo() {
  fireEvent.click((await openPopup()).getByRole('button', { name: 'Redo' }));
  await closePopup();
}
const tray = () => screen.queryByRole('region', { name: 'Since Last Turn' });
const listed = () => gameplay().actionList.map((e) => e.facts.kind);
async function undo() {
  const before = listed().length;
  const button = within(tray()!).getByRole('button', { name: 'Undo' });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  await waitFor(() => expect(listed()).toHaveLength(before - 1));
}
async function takeGlove() {
  const before = listed().length;
  fireEvent.click(await screen.findByRole('button', { name: 'Pick Up Leather Glove' }));
  await waitFor(() => expect(listed()).toHaveLength(before + 1));
}
const described = () => gameplay().runtimeItems[0].description;

async function editAndUndo() {
  await describeGlove('Soft hide.');
  await undo();
  expect(described()).toBe('Cracked hide.');
  expect(await offersRedo()).toBe(true);
}

/** A second turn sent with a listed edit, so a re-roll of it has a list and a state at send, then an undone edit. */
async function undoneAfterListedTurn() {
  await start();
  await describeGlove('Cracked hide, oiled.');
  await playTurn('I wait again.');
  await describeGlove('Soft hide.');
  await undo();
  expect(await offersRedo()).toBe(true);
}

async function switchPersona(name: string) {
  const change = within(await screen.findByTestId('persona-row')).getByRole('button', { name: 'Change' });
  await waitFor(() => expect(change).toBeEnabled());
  fireEvent.click(change);
  const dialog = await screen.findByRole('dialog');
  fireEvent.click(await within(dialog).findByRole('radio', { name }));
  fireEvent.click(within(dialog).getByRole('button', { name: 'Change' }));
  await waitFor(() => expect(listed().at(-1)).toBe('persona'));
}

beforeEach(async () => {
  for (const { id } of await getAllSaveRecords()) await deleteSaveRecord(id);
  live = null;
  narrationFails = false;
  holdNarration = null;
  holdStats = false;
  statRequests = 0;
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_endpointUrl', 'http://127.0.0.1:5190/v1/chat/completions');
  localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('Redo after an undone item edit', () => {
  it('puts each undone edit and its entry back, the last one undone first', async () => {
    await start();
    expect(await offersRedo()).toBe(false);
    await describeGlove('Soft hide.');
    await takeGlove();
    await describeGlove('Stained hide.');
    const before = gameplay().actionList.map((e) => e.facts);
    for (let n = 0; n < 3; n += 1) await undo();
    expect(described()).toBe('Cracked hide.');

    await redo();
    expect(described()).toBe('Soft hide.');
    expect(gameplay().actionList.map((e) => e.facts)).toEqual(before.slice(0, 1));
    await takeGlove();
    await redo();
    expect(described()).toBe('Stained hide.');
    expect(gameplay().actionList.map((e) => e.facts)).toEqual(before);
    expect(await offersRedo()).toBe(false);

    await undo();
    expect(described()).toBe('Soft hide.');
  });

  it('is gone once a turn lands', async () => {
    await start();
    await editAndUndo();
    await playTurn('I wait again.');
    expect(await offersRedo()).toBe(false);
  });

  it('stays through a turn that fails', async () => {
    await start();
    await editAndUndo();
    narrationFails = true;
    pressSend('I wait again.');
    await waitFor(() => expect(gameplay().isWaitingForAI).toBe(true));
    await turnDone();
    expect(turns()).toBe(1);
    expect(await offersRedo()).toBe(true);
  });

  it('is gone once a turn lands, after a load during it failed', async () => {
    await start();
    await editAndUndo();
    await act(async () => { await gameplay().saveGame('slot', 'Sedge Landing', 'w1', 'lost-save'); });
    let answer = () => {};
    holdNarration = new Promise((resolve) => { answer = resolve; });
    pressSend('I wait again.');
    await waitFor(() => expect(gameplay().isWaitingForAI).toBe(true));
    fireEvent.click(screen.getAllByRole('button', { name: 'Load Game' })[0]);
    const row = await screen.findByText('slot');
    await deleteSaveRecord('lost-save');
    fireEvent.click(row);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Load Game' })).toBeNull());
    expect(gameplay().saveLoads).toBe(0);
    answer();
    await waitFor(() => expect(turns()).toBe(2));
    await turnDone();
    expect(await offersRedo()).toBe(false);
  });

  it('is gone after a load', async () => {
    await start();
    await editAndUndo();
    await act(async () => { await gameplay().saveGame('slot', 'Sedge Landing', 'w1', 'redo-save'); });
    await act(async () => { expect(await gameplay().loadGame('redo-save', world.locations ?? [])).toBe(true); });
    expect(await offersRedo()).toBe(false);
  });

  it('is gone after a regenerate', async () => {
    await undoneAfterListedTurn();
    fireEvent.click(screen.getAllByRole('button', { name: 'Regenerate Narration' }).at(-1)!);
    // The turn's own list reopens and waits for Send, so no turn lands here.
    await waitFor(() => expect(listed()).toEqual(['edit']));
    expect(turns()).toBe(1);
    expect(await offersRedo()).toBe(false);
  });

  it('is gone after a rewind', async () => {
    await undoneAfterListedTurn();
    await playTurn('I wait once more.');
    await describeGlove('Soft hide.');
    await undo();
    expect(await offersRedo()).toBe(true);
    fireEvent.click(screen.getByLabelText('Go to previous page'));
    fireEvent.click(await screen.findByRole('button', { name: 'Rewind to Here' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getAllByRole('button').at(-1)!);
    await waitFor(() => expect(turns()).toBe(2));
    expect(await offersRedo()).toBe(false);
  });

  const regenerateStats = async () => {
    act(() => gameplay().setActiveTab('stats'));
    const before = statRequests;
    const button = await screen.findByRole('button', { name: 'Regenerate Stats' });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    await waitFor(() => expect(statRequests).toBe(before + 1));
  };

  it('is gone after Regenerate Stats', async () => {
    await undoneAfterListedTurn();
    await regenerateStats();
    await turnDone();
    expect(await offersRedo()).toBe(false);
  });

  it('comes back when Regenerate Stats is stopped, with the rest of the turn', async () => {
    await undoneAfterListedTurn();
    holdStats = true;
    await regenerateStats();
    fireEvent.click(screen.getByRole('button', { name: 'Stop generating' }));
    await turnDone();
    expect(await offersRedo()).toBe(true);
  });

  it('is gone after a persona switch', async () => {
    await start();
    await editAndUndo();
    await switchPersona('Mira');
    expect(await offersRedo()).toBe(false);
  });

  it('stays when the player undoes an earlier persona switch', async () => {
    await start();
    await switchPersona('Mira');
    await editAndUndo();
    await undo();
    await waitFor(() => expect(gameplay().personaRef).toEqual({ source: 'world', entityId: 'ash' }));
    expect(await offersRedo()).toBe(true);
  });
});
