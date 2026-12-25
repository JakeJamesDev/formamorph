import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { sseReply, sseResponse } from '@/test/aiTextFixtures';
import { deleteSaveRecord, getAllSaveRecords } from '@/components/modals/dbUtils';
import { closedTurns } from '@/lib/memoryView';
import EntityStorageService from '@/services/EntityStorageService';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';
import type { Entity, PlayerStat, Stat, World } from '@/types';

/** A page-one regenerate that brings a library persona back sends the turn once the view has read that persona. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const vigor: PlayerStat = { id: 'vigor', name: 'Vigor', type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [] };
const grit = (value: number): Stat => ({ id: 'grit', name: 'Grit', type: 'number', description: '', min: 0, max: 100, value, starting: value, regen: 0, descriptors: [] });
const mira: Entity = { id: 'mira', name: 'Mira', persona: true, personaOnly: true, stats: [grit(23)] };
const wren: Entity = { id: 'l-wren', name: 'Wren', persona: true, stats: [grit(31)] };

/** Each turn's before script copies the played persona's Grit. */
const world = (): World => {
  const base = harborWorld({ stats: [vigor], entities: [mira] });
  return {
    ...base,
    worldOverview: { ...base.worldOverview, openings: [{ id: 'a', text: 'Rain falls.', kind: 'narration' }, { id: 'b', text: 'Fog rolls in.', kind: 'narration' }] },
    scripts: [{ id: 'read', timing: 'before', code: 'stats.Vigor.value = persona.stats.Grit.value;' }],
  };
};

let live: TestGameplay;
const Probe = () => { live = useTestGameplay(); return null; };
const vigorNow = () => live.globalStats.find((s) => s.id === 'vigor')?.value;
const turnDone = () => waitFor(() => {
  expect(closedTurns(live.fullMessageHistory)).toBe(1);
  expect(screen.getByRole('button', { name: 'Regenerate Narration' })).toBeEnabled();
});

afterEach(() => { vi.restoreAllMocks(); });
beforeEach(async () => {
  for (const { id } of await getAllSaveRecords()) await deleteSaveRecord(id);
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_endpointUrl', 'http://127.0.0.1:5190/v1/chat/completions');
  localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
  await EntityStorageService.storeEntity({ id: wren.id, name: wren.name, data: wren });
});

/** Answers every request the turn makes. The harness stubs fetch on each render, so this follows one. */
const stubEndpoint = () => vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => (init?.body
  ? sseResponse(sseReply('Nothing to record.'))
  : new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } }))));

/** Opens page one as Wren, switches to Mira, saves, and loads that save in a new view, which has not read Wren. */
async function loadedAsMira(): Promise<string> {
  // The first opening here, and the second after the load, so a regenerate shows another page.
  const draw = vi.spyOn(Math, 'random').mockReturnValue(0);
  const played = renderGameViewer(world(), { inGameplay: <Probe />, initialPersona: { ref: { source: 'library', entityId: wren.id }, libraryEntity: wren } });
  stubEndpoint();
  await turnDone();
  expect(vigorNow()).toBe(31);
  fireEvent.click(within(await screen.findByTestId('persona-row')).getByRole('button', { name: 'Change' }));
  const dialog = await screen.findByRole('dialog');
  fireEvent.click(await within(dialog).findByRole('radio', { name: 'Mira' }));
  fireEvent.click(within(dialog).getByRole('button', { name: 'Change' }));
  await waitFor(() => expect(live.personaRef).toEqual({ source: 'world', entityId: 'mira' }));
  await act(async () => { await live.saveGame('Slot'); });
  const { id } = (await getAllSaveRecords()).find((record) => record.name === 'Slot')!;
  played.unmount();
  cleanup();
  renderGameViewer(world(), { inGameplay: <Probe />, initialSaveId: id });
  stubEndpoint();
  await turnDone();
  draw.mockReturnValue(0.99);
  return id;
}

it('runs the turn’s scripts over the library persona it restored', async () => {
  await loadedAsMira();
  const pageOne = live.fullMessageHistory[1];
  fireEvent.click(screen.getByRole('button', { name: 'Regenerate Narration' }));
  await waitFor(() => expect(live.fullMessageHistory[1] ?? pageOne).not.toEqual(pageOne));
  await turnDone();
  expect(live.personaRef).toEqual({ source: 'library', entityId: wren.id });
  expect(vigorNow()).toBe(31);
});

it('sends nothing into a save loaded while the turn waits for the persona', async () => {
  const id = await loadedAsMira();
  const history = live.fullMessageHistory;
  // The regenerate reads Wren at once; the view's own read of Wren stays open.
  const read = EntityStorageService.getEntityData.bind(EntityStorageService);
  const reads = vi.spyOn(EntityStorageService, 'getEntityData').mockImplementationOnce(read).mockImplementation(() => new Promise(() => {}));
  fireEvent.click(screen.getByRole('button', { name: 'Regenerate Narration' }));
  await waitFor(() => expect(reads).toHaveBeenCalledTimes(2));
  expect(live.fullMessageHistory).toEqual([]);

  await act(async () => { expect(await live.loadGame(id)).toBe(true); });
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 100)); });
  expect(live.isWaitingForAI).toBe(false);
  expect(live.fullMessageHistory).toEqual(history);
});
