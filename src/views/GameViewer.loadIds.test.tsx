import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { playTurn, resetMoveTurnStorage, stubMoveEndpoint } from '@/test/moveTurns';
import { sseReply, sseResponse } from '@/test/aiTextFixtures';
import EntityStorageService from '@/services/EntityStorageService';
import { turnWork } from '@/lib/turnActivity';
import { parseTurnContent } from '@/lib/turnDigest';
import type { Entity, GameLocation, World } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';
import { usePlaythroughStore } from '@/contexts/GameplayContext';
import type { PlaythroughStore } from '@/lib/playthroughState';

/** The Background Pass Queue, a sent turn and a story edit while an older save waits for its character ids. A slow read
 *  of the library persona holds the load. What each turn gets is in `src/lib/gameActions/loadIds.test.ts`. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));
// jsdom cannot drive the editor's caret, so a text box stands in for the field.
vi.mock('@/components/prompt/PromptField', () => ({
  default: ({ value, onChange }: { value: string; onChange: (value: string) => void }) => (
    <textarea aria-label="Edited Story" value={value} onChange={(e) => onChange(e.target.value)} />),
}));

// The fill has no input a save can hold that makes it throw, so the flag throws in its place.
const fill = vi.hoisted(() => ({ fails: false }));
vi.mock('@/lib/adoptedIds', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/adoptedIds')>();
  return {
    ...real,
    withFilledIds: (...args: Parameters<typeof real.withFilledIds>) => {
      if (fill.fails) throw new Error('no ids');
      return real.withFilledIds(...args);
    },
  };
});

const guard = { id: 'guard', name: 'Grumald', aiDescription: 'A quiet guard.', locations: ['square'] } as unknown as Entity;
const wren: Entity = { id: 'l-wren', name: 'Wren', persona: true };
const worldOf = (...entities: Entity[]): World =>
  ({ ...harborWorld({ entities }), locations: [{ id: 'square', name: 'Square', isStarting: true } as GameLocation] }) as unknown as World;
/** The request that describes a character the game does not know. */
const DESCRIBES = 'You are writing the lasting reference note';

let play: TestGameplay;
let playStore: PlaythroughStore;
const Probe = () => { play = useTestGameplay(); playStore = usePlaythroughStore(); return null; };
const stored = () => play.fullMessageHistory.flatMap(({ role, content }) => (role === 'assistant' ? [parseTurnContent(content)!] : []));
const described = () => vi.mocked(fetch).mock.calls.map(([, init]) => String(init?.body ?? '')).filter((body) => body.includes(DESCRIBES))
  .map((body) => /Character name: ([^\\"]*)/.exec(body)?.[1]);
const runOut = () => act(async () => { for (let n = 0; n < 15; n += 1) await new Promise((resolve) => setTimeout(resolve, 2)); });
function answering(narration: string) {
  stubMoveEndpoint(narration, { narrated: 'Square' }, 'Square');
  const others = vi.mocked(fetch);
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => (
    String(init?.body).includes(DESCRIBES) ? sseResponse(sseReply('A tall doctor.')) : others(url, init))));
}

beforeEach(async () => {
  fill.fails = false;
  await resetMoveTurnStorage();
  await EntityStorageService.storeEntity({ id: wren.id, name: wren.name, data: wren });
});
afterEach(() => vi.restoreAllMocks());

/** Opens a two-turn save of an older version, in a world that no longer has Grumald. Its load waits for `release`. */
async function openHeld() {
  localStorage.setItem('FORMAMORPH_describeCharacters', 'false');
  renderGameViewer(worldOf(guard), { inGameplay: <Probe />, initialPersona: { ref: { source: 'library', entityId: wren.id }, libraryEntity: wren } });
  await screen.findByPlaceholderText(/Type your action/);
  answering('Grumald lifts the lantern.');
  await playTurn(() => play, 'I wait.');
  answering('Doctor Vance nods at Doctor Vance.');
  await playTurn(() => play, 'I wait.');
  await waitFor(() => expect(turnWork.get()).toBe(false));
  act(() => {
    play.setFullMessageHistory((history) => history.map((message) => {
      if (message.role !== 'assistant') return message;
      const { characterIds: _ids, ...older } = parseTurnContent(message.content)!;
      return { ...message, content: JSON.stringify(older) };
    }));
  });
  await act(async () => { await play.saveGame('slot', { overwriteId: 'older' }); });
  cleanup();

  localStorage.setItem('FORMAMORPH_describeCharacters', 'true');
  let release = () => {};
  const ready = new Promise<void>((resolve) => { release = resolve; });
  const read = EntityStorageService.getEntityData.bind(EntityStorageService);
  vi.spyOn(EntityStorageService, 'getEntityData').mockImplementation(async (id) => {
    if (id === wren.id) await ready;
    return read(id);
  });
  renderGameViewer(worldOf(), { inGameplay: <Probe />, initialSaveId: 'older' });
  answering('The wind drops.');
  await waitFor(() => expect(stored()).toHaveLength(2));
  await runOut();
  return { release: () => act(async () => { release(); await ready; }) };
}

it('describes nobody and starts no turn until the turns have their ids, then only the new character of the last turn', async () => {
  const { release } = await openHeld();
  const last = stored()[1].turnId;
  fireEvent.change(await screen.findByPlaceholderText(/Type your action/), { target: { value: 'I go on.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  await runOut();
  expect(described()).toEqual([]);
  expect(stored().map(({ characterIds }) => characterIds)).toEqual([undefined, undefined]);
  expect(play.fullMessageHistory).toHaveLength(4);

  await release();
  await waitFor(() => expect(stored()).toHaveLength(3));
  await waitFor(() => expect(play.discoveredEntities).toHaveLength(1));
  await waitFor(() => expect(turnWork.get()).toBe(false));
  expect(described()).toEqual(['Doctor Vance']);
  expect(play.discoveredEntities[0].sourceTurnId).toBe(last);
  expect(stored()[0].characterIds).toEqual({ Grumald: null });
});

it('describes the new character of the last turn when the turns cannot get their ids', async () => {
  const { release } = await openHeld();
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  fill.fails = true;
  await release();
  await waitFor(() => expect(described()).toContain('Doctor Vance'));
  await waitFor(() => expect(turnWork.get()).toBe(false));
  expect(error).toHaveBeenCalledExactlyOnceWith('The loaded turns got no character ids:', expect.any(Error));
  expect(stored().map(({ characterIds }) => characterIds)).toEqual([undefined, undefined]);
});

const saveEdit = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
  fireEvent.change(await screen.findByRole('textbox', { name: 'Edited Story' }), { target: { value: 'The square is empty.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await runOut();
};

it('writes a story edit once the turns have their ids', async () => {
  const { release } = await openHeld();
  await saveEdit();
  expect(stored()[1].narration).toBe('Doctor Vance nods at Doctor Vance.');
  await release();
  await waitFor(() => expect(stored()[1].narration).toBe('The square is empty.'));
  expect(stored()[0].characterIds).toEqual({ Grumald: null });
});

it('drops a story edit when the game ends first', async () => {
  const { release } = await openHeld();
  await saveEdit();
  cleanup();
  await release();
  await runOut();
  const [last] = playStore.get('fullMessageHistory').slice(-1);
  expect(parseTurnContent(last.content)?.narration).toBe('Doctor Vance nods at Doctor Vance.');
});
