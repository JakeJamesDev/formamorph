// Real in-memory storage for saves; must load before anything touches `indexedDB`.
import 'fake-indexeddb/auto';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { render, act } from '@testing-library/react';
import { toast } from 'react-toastify';
import { i18n } from '@/i18n/instance';
import { GameplayProvider } from '@/contexts/GameplayContext';
import { GameDataProvider } from '@/contexts/GameDataContext';
import { PlaceholderSessionProvider } from '@/contexts/PlaceholderSessionContext';
import { putSaveRecord } from '@/components/modals/dbUtils';
import { flattenNestedGameStates, type NestedState } from '@/lib/saveConversion';
import type { SaveRecord } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';
import { SaveActionsHost } from '@/test/saveActionsHost';

vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));
// The conversion holds until the test ends it, so the toast can be read while it runs.
const conversion = vi.hoisted(() => ({
  started: () => {},
  end: (_ok: boolean) => {},
}));
vi.mock('@/lib/saveConversionWorkerUtils', () => ({
  convertSaveFile: (savedData: NestedState) => new Promise((resolve, reject) => {
    conversion.end = (ok) => (ok
      ? resolve({ convertedData: savedData, flattenedStates: flattenNestedGameStates(savedData) })
      : reject(new Error('conversion failed')));
    conversion.started();
  }),
  terminateWorker: () => {},
}));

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

const legacyTurn = (turn: number, gameStates: NestedState[]): NestedState => ({
  turn, isGameStarted: true, logEntries: [], gameplayText: `turn ${turn}`, gameTime: 0, choices: [], visibleEntities: [],
  playerTraits: [], playerStats: [{ id: 's', name: 'Stomach', value: turn }], gameStates,
});

// SaveRecord does not type the pre-flat shape.
const nestedSave = (id: string) => ({ id, name: 'old', ...legacyTurn(2, [legacyTurn(1, [])]) }) as unknown as SaveRecord;

describe('a legacy load shows the progress toast while the conversion runs', () => {
  it.each([['succeeds', true], ['fails', false]])('and dismisses it when the conversion %s', async (_, ok) => {
    const info = vi.spyOn(toast, 'info');
    const dismiss = vi.spyOn(toast, 'dismiss');
    const live = mount();
    await putSaveRecord(nestedSave('progress'));
    const started = new Promise<void>((resolve) => { conversion.started = resolve; });
    let load: Promise<boolean> = Promise.resolve(false);
    await act(async () => {
      load = live().loadGame('progress', { locations: [] });
      await started;
    });

    const call = info.mock.calls.findIndex(([content]) => content === i18n.t(($) => $.game.gameLog.processingSave));
    expect(call).toBeGreaterThanOrEqual(0);
    const progress = info.mock.results[call].value;
    expect(dismiss).not.toHaveBeenCalledWith(progress);

    await act(async () => {
      conversion.end(ok);
      expect(await load).toBe(true);
    });
    expect(dismiss).toHaveBeenCalledWith(progress);
  });
});
