// Real in-memory storage for saves; must load before anything touches `indexedDB`.
import 'fake-indexeddb/auto';
import { describe, it, expect, vi } from 'vitest';
import { render, act } from '@testing-library/react';
import { GameplayProvider } from '@/contexts/GameplayContext';
import { GameDataProvider, useGameData } from '@/contexts/GameDataContext';
import { PlaceholderSessionProvider } from '@/contexts/PlaceholderSessionContext';
import { getSaveRecord, putSaveRecord } from '@/components/modals/dbUtils';
import { worldFixture } from '@/test/gamePanels';
import { heldEffects } from '@/test/heldEffects';
import type { Effect, ModifierLedger, Entity, GameLocation, SaveRecord } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';
import { SaveActionsHost } from '@/test/saveActionsHost';

vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));

interface Live {
  gameplay: TestGameplay;
  gameData: ReturnType<typeof useGameData>;
}

const Expose = ({ expose }: { expose: (l: Live) => void }) => {
  expose({ gameplay: useTestGameplay(), gameData: useGameData() });
  return null;
};

const mount = () => {
  let live: Live | null = null;
  render(
    <GameDataProvider>
      <PlaceholderSessionProvider>
        <GameplayProvider><SaveActionsHost>
          <Expose expose={(l) => { live = l; }} />
        </SaveActionsHost></GameplayProvider>
      </PlaceholderSessionProvider>
    </GameDataProvider>,
  );
  return () => {
    if (!live) throw new Error('contexts not available (did the render throw?)');
    return live as Live;
  };
};

const bram: Entity = { id: 'bram', name: 'Bram', locations: ['cellar'] };
const cellar = { id: 'cellar', name: 'Cellar', description: '' } as GameLocation;
const might: Effect = {
  id: 'might', name: 'Might', description: '', duration: { kind: 'time', hours: 2 },
  modifiers: [{ id: 'r', kind: 'stat', statId: 'vigor', facet: 'value', amount: 2 }],
};
const ledger: ModifierLedger = {
  bram: [
    { copyId: 'bram:might:9', origin: { kind: 'effect' as const, effectId: 'might' }, startedAt: 9, endsAt: 11.5, values: { vigor: 2 } },
    { copyId: 'bram:oath:1', origin: { kind: 'effect' as const, effectId: 'oath' }, startedAt: 1, values: {} },
  ],
};

const timeLeft = (live: () => Live) => heldEffects(live().gameplay.modifiers, [might], ['bram'], live().gameplay.gameTime)
  .map((view) => view.hoursLeft);

describe('Effect Copies in a save', () => {
  it('come back from a save file with the same time left', async () => {
    const live = mount();
    await act(async () => { live().gameData.loadWorldData(worldFixture({ entities: [bram], locations: [cellar], effects: [might] })); });
    await act(async () => {
      live().gameplay.setGameTime(10);
      live().gameplay.setModifiers(ledger);
    });
    expect(timeLeft(live)).toEqual([1.5]);
    await act(async () => { await live().gameplay.saveGame('slot', { overwriteId: 'effects-out' }); });
    const file = JSON.stringify(await getSaveRecord('effects-out'));
    await putSaveRecord({ ...JSON.parse(file), id: 'effects-in' } as SaveRecord);

    await act(async () => {
      live().gameplay.setModifiers({});
      live().gameplay.setGameTime(0);
    });
    await act(async () => { await live().gameplay.loadGame('effects-in', { locations: [cellar], entities: [bram] }); });
    expect(live().gameplay.modifiers).toEqual(ledger);
    expect(timeLeft(live)).toEqual([1.5]);
  });

  it("go back to the turn's own when a snapshot is restored, as an undo does", async () => {
    const live = mount();
    await act(async () => { live().gameplay.setModifiers(ledger); });
    const before = live().gameplay.saveCurrentGameState();
    await act(async () => { live().gameplay.setModifiers({ bram: [...ledger.bram, { copyId: 'new', origin: { kind: 'effect' as const, effectId: 'might' }, startedAt: 10, endsAt: 12, values: {} }] }); });
    await act(async () => { live().gameplay.loadGameState(before, [cellar], { keepLiveHistory: true }); });
    expect(live().gameplay.modifiers).toEqual(ledger);
  });
});
