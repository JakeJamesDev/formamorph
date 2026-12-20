// Real in-memory storage for saves; must load before anything touches `indexedDB`.
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { render, act } from '@testing-library/react';
import { toast } from 'react-toastify';
import { i18n } from '@/i18n/instance';
import { GameplayProvider } from '@/contexts/GameplayContext';
import { GameDataProvider } from '@/contexts/GameDataContext';
import { PlaceholderSessionProvider } from '@/contexts/PlaceholderSessionContext';
import { getSaveRecord, putSaveRecord } from '@/components/modals/dbUtils';
import { flattenNestedGameStates, type NestedState } from '@/lib/saveConversion';
import type { SaveRecord } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';
import { SaveActionsHost } from '@/test/saveActionsHost';

vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));
// jsdom has no module workers. The stub does what the worker does, through the real flatten function.
const conversion = vi.hoisted(() => ({ fails: false }));
vi.mock('@/lib/saveConversionWorkerUtils', () => ({
  convertSaveFile: async (savedData: NestedState) => {
    if (conversion.fails) throw new Error('conversion failed');
    return { convertedData: savedData, flattenedStates: flattenNestedGameStates(savedData) };
  },
  terminateWorker: () => {},
}));

beforeEach(() => { conversion.fails = false; });
afterEach(() => { vi.restoreAllMocks(); });

const Expose = ({ expose }: { expose: (g: TestGameplay) => void }) => {
  expose(useTestGameplay());
  return null;
};

const mount = () => {
  let live: TestGameplay | null = null;
  render(
    <GameDataProvider>
      <PlaceholderSessionProvider>
        <GameplayProvider><SaveActionsHost>
          <Expose expose={(g) => { live = g; }} />
        </SaveActionsHost></GameplayProvider>
      </PlaceholderSessionProvider>
    </GameDataProvider>,
  );
  return () => {
    if (!live) throw new Error('contexts not available (did the render throw?)');
    return live;
  };
};

/** One turn of the pre-flat shape, with a trait and a stat still under their legacy names. */
const legacyTurn = (turn: number, gameStates: NestedState[]): NestedState => ({
  turn, isGameStarted: true, logEntries: [], gameplayText: `turn ${turn}`, gameTime: 0, choices: [], visibleEntities: [],
  playerTraits: [{ id: 't', name: 'Bat Pony', description: 'You are a Bat Pony', modifiers: [] }],
  playerStats: [{ id: 's', name: 'Stomach', value: turn }],
  gameStates,
});

/** A three-deep nested legacy record: turn 3 holds turn 2, which holds turn 1. */
const nestedSave = (id: string) => ({
  id, name: 'old', ...legacyTurn(3, [legacyTurn(2, [legacyTurn(1, [])])]),
  // The pre-flat shape predates the save types.
}) as unknown as SaveRecord;

const supporterCopy = { listingId: 'listing', accountId: 'account', revision: 1, sourceWorldId: 'source' };

/** Plays a playthrough with every per-save value set, saves it as an envelope, and loads it. */
const loadFullEnvelope = async (live: ReturnType<typeof mount>) => {
  await act(async () => {
    live().setPlaceholderRolls({ world: { hair: 'red' } });
    live().setMemoryPins({ 'turn-1': 'keep' });
    live().setEntityVisualPreference({ wren: 'model' });
    live().setTurnTextEdits({ 'turn-1': { memory: { text: 'kept', source: 'player' } } });
    live().setMemoryNotes([{ id: 'note', text: 'a note', anchorTurn: 1 }]);
    live().setSceneImages({ 'turn-1': ['data:image/webp;base64,AA'] });
  });
  await act(async () => { await live().saveGame('first', { overwriteId: 'first', includeSceneImages: true }); });
  const record = await getSaveRecord('first') as SaveRecord;
  await putSaveRecord({ ...record, supporterCopy });
  await act(async () => { await live().loadGame('first', { locations: [] }); });
  await act(async () => { live().setEntityImageIndex({ wren: 2 }); live().setLocationImageIndex({ pier: 1 }); });
  // The first playthrough is live before the legacy load.
  expect(live().memoryNotes).toHaveLength(1);
  expect(live().memoryPins).toEqual({ 'turn-1': 'keep' });
  expect(live().sceneImages).toEqual({ 'turn-1': ['data:image/webp;base64,AA'] });
  expect(live().carriedSupporterCopy).toEqual(supporterCopy);
};

/** None of the first playthrough's per-save values are left. */
const expectNothingCarried = (live: ReturnType<typeof mount>) => {
  expect(live().placeholderRolls).toEqual({});
  expect(live().memoryPins).toEqual({});
  expect(live().entityVisualPreference).toEqual({});
  expect(live().entityImageIndex).toEqual({});
  expect(live().locationImageIndex).toEqual({});
  expect(live().turnTextEdits).toEqual({});
  expect(live().memoryNotes).toEqual([]);
  expect(live().sceneImages).toEqual({});
  expect(live().carriedSupporterCopy).toBeNull();
};

describe('nested legacy load', () => {
  it('keeps the converted rollback states, each flat and migrated', async () => {
    const live = mount();
    await putSaveRecord(nestedSave('nested'));
    await act(async () => { expect(await live().loadGame('nested', { locations: [] })).toBe(true); });
    const states = live().gameStates;
    expect(states.map((s) => s.gameplayText)).toEqual(['turn 3', 'turn 2', 'turn 1']);
    for (const state of states) {
      expect(state).not.toHaveProperty('gameStates');
      expect(state.globalTraits[0]).toMatchObject({ aiDescription: 'You are a Bat Pony' });
      expect(state.discoveredEntities).toEqual([]);
    }
  });

  it('shows none of the playthrough before it', async () => {
    const live = mount();
    await loadFullEnvelope(live);
    await putSaveRecord(nestedSave('nested-after'));
    await act(async () => { expect(await live().loadGame('nested-after', { locations: [] })).toBe(true); });
    expectNothingCarried(live);
  });
});

describe('legacy load whose conversion throws', () => {
  it('shows none of the playthrough before it', async () => {
    const live = mount();
    await loadFullEnvelope(live);
    conversion.fails = true;
    await putSaveRecord(nestedSave('raw-after'));
    await act(async () => { expect(await live().loadGame('raw-after', { locations: [] })).toBe(true); });
    expectNothingCarried(live);
  });

  it('keeps none of the rollback states before it when the save holds none', async () => {
    const live = mount();
    await putSaveRecord(nestedSave('nested-before'));
    await act(async () => { await live().loadGame('nested-before', { locations: [] }); });
    expect(live().gameStates).toHaveLength(3);
    conversion.fails = true;
    const { gameStates: _none, ...flat } = legacyTurn(1, []);
    await putSaveRecord({ id: 'raw-flat', name: 'old', ...flat } as unknown as SaveRecord);
    await act(async () => { expect(await live().loadGame('raw-flat', { locations: [] })).toBe(true); });
    expect(live().gameStates).toEqual([]);
  });

  it('dismisses the progress toast', async () => {
    const info = vi.spyOn(toast, 'info');
    const dismiss = vi.spyOn(toast, 'dismiss');
    const live = mount();
    conversion.fails = true;
    await putSaveRecord(nestedSave('raw-toast'));
    await act(async () => { await live().loadGame('raw-toast', { locations: [] }); });
    const call = info.mock.calls.findIndex(([content]) => content === i18n.t(($) => $.game.gameLog.processingSave));
    const progress = info.mock.results[call]?.value;
    expect(progress).toBeDefined();
    expect(dismiss).toHaveBeenCalledWith(progress);
  });
});
