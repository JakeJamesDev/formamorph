import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderGameViewer } from '@/test/gameViewer';
import {
  CAPTURING, compareSides, storedRecording, viewValuesOf, writeRecording, type NewGameRecording,
} from '@/test/newGameStart/recording';
import { NEW_GAME_SETUPS, type NewGamePicks } from '@/test/newGameStart/setups';
import { deleteSaveRecord, getAllSaveRecords } from '@/components/modals/dbUtils';
import { usePlaythroughStore } from '@/contexts/GameplayContext';
import { useGameViewStore } from '@/contexts/GameViewStoreContext';
import type { GameViewStore } from '@/lib/gameViewState';
import type { PlaythroughStore } from '@/lib/playthroughState';
import type * as TurnActionsModule from '@/lib/gameActions/turnActions';

/** The parity net of the New Game Actions move: the state a new game leaves, for each setup in the table.
 *  Remove it once that spec closes. `src/test/newGameStart/` stays: the unmounted family's tests read it. */

const sends = vi.hoisted(() => {
  vi.stubEnv('VITE_DEFAULT_ENDPOINT', '');
  return [] as NonNullable<NewGameRecording['send']>[];
});
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));
// Only the send is stubbed: the view still waits for the render that carries the new rolls before it calls it.
vi.mock('@/lib/gameActions/turnActions', async (original) => {
  const actual = await original<typeof TurnActionsModule>();
  const send = async (action: string, options?: { writtenNarration?: string }) => {
    sends.push({ action, ...options });
  };
  return { ...actual, turnActionsOver: (deps: TurnActionsModule.TurnActionsDeps) => ({ ...actual.turnActionsOver(deps), send }) };
});

let stores: { play: PlaythroughStore; view: GameViewStore } | null = null;
function Probe() {
  stores = { play: usePlaythroughStore(), view: useGameViewStore() };
  return null;
}

async function record(setup: (typeof NEW_GAME_SETUPS)[number], random: number): Promise<NewGameRecording> {
  vi.spyOn(Math, 'random').mockReturnValue(random);
  const picks: NewGamePicks = setup.picks;
  renderGameViewer(structuredClone(setup.world), {
    inGameplay: <Probe />,
    initialTraits: picks.traits, initialOwnedTraits: picks.ownedTraits, initialOptionValues: picks.options,
    initialLocationId: picks.locationId, initialDictionaries: picks.dictionaries, initialCharacters: picks.characters,
    initialPersona: picks.persona, initialCharacterData: picks.avatar,
  });
  await screen.findByPlaceholderText(/Type your action/);
  await waitFor(() => expect(sends.length > 0 || stores!.view.get('playerInput') !== '').toBe(true));
  // The provider's followers write after the render the start caused.
  await act(async () => {});
  expect(sends.length).toBeLessThanOrEqual(1);
  return { store: stores!.play.snapshot(), view: viewValuesOf(stores!.view.snapshot()), send: sends[0] ?? null };
}

beforeEach(async () => {
  for (const { id } of await getAllSaveRecords()) await deleteSaveRecord(id);
  localStorage.clear();
  sends.length = 0;
  stores = null;
});
afterEach(() => { vi.restoreAllMocks(); });

describe('the state a new game leaves', () => {
  const cases = NEW_GAME_SETUPS.flatMap((setup) => setup.randoms.map((random) => ({ name: setup.name, random, setup })));

  it.each(cases)('$name at random $random', async ({ setup, random }) => {
    const recorded = await record(setup, random);
    expect(recorded.store.fullMessageHistory).toEqual([]);
    expect(recorded.store.isWaitingForAI).toBe(false);
    if (CAPTURING) await writeRecording(setup.name, random, recorded);
    else {
      const { actual, expected } = compareSides(recorded, storedRecording(setup.name, random), 'mounted');
      expect(actual).toEqual(expected);
    }
  });
});
