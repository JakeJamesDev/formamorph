// Real in-memory storage for saves; must load before anything touches `indexedDB`.
import 'fake-indexeddb/auto';
import { describe, it, expect, vi } from 'vitest';
import { render, act } from '@testing-library/react';
import { GameplayProvider } from '@/contexts/GameplayContext';
import { GameDataProvider, useGameData } from '@/contexts/GameDataContext';
import { PlaceholderSessionProvider } from '@/contexts/PlaceholderSessionContext';
import { worldFixture } from '@/test/gamePanels';
import type { Entity, GameLocation, PlayerStat, Stat } from '@/types';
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

const cellar = { id: 'cellar', name: 'Cellar', description: '' } as GameLocation;
const statOf = (id: string, over: Partial<Stat> = {}): Stat =>
  ({ id, name: id, type: 'number', description: '', min: 0, max: 100, regen: 0, descriptors: [], ...over }) as Stat;

const hunger = statOf('hunger', { morphBindings: [{ name: 'Belly' }] });
const cracks = statOf('cracks', { morphBindings: [{ name: 'Cracks' }] });
const golem: Entity = { id: 'golem', name: 'Golem', locations: ['cellar'], stats: [cracks] };

describe('A loaded save reads its stat bindings from the world', () => {
  it('shows a Change By the author edited after the save was made, global and on an entity', async () => {
    const live = mount();
    await act(async () => {
      live().gameData.loadWorldData(worldFixture({ stats: [hunger], entities: [golem], locations: [cellar] }));
    });
    await act(async () => {
      live().gameplay.setGlobalStats([{ ...hunger, value: 40 } as PlayerStat]);
      live().gameplay.setEntityStats({ golem: [{ ...cracks, value: 10 } as PlayerStat] });
    });
    await act(async () => { await live().gameplay.saveGame('slot', { overwriteId: 'bindings' }); });

    // The author changes both Change By amounts; the save still holds the old copies.
    const tuned = { ...hunger, morphBindings: [{ name: 'Belly', by: -0.5 }] };
    const tunedGolem = { ...golem, stats: [{ ...cracks, morphBindings: [{ name: 'Cracks', by: 3 }] }] };
    await act(async () => { await live().gameplay.loadGame('bindings', { locations: [cellar], stats: [tuned], entities: [tunedGolem] }); });

    const [loaded] = live().gameplay.globalStats;
    expect(loaded).toMatchObject({ value: 40, morphBindings: [{ name: 'Belly', by: -0.5 }] });
    expect(live().gameplay.entityStats.golem[0]).toMatchObject({ value: 10, morphBindings: [{ name: 'Cracks', by: 3 }] });
  });

  it('shows a color binding the author added after the save was made', async () => {
    const live = mount();
    await act(async () => {
      live().gameData.loadWorldData(worldFixture({ stats: [hunger], entities: [golem], locations: [cellar] }));
    });
    await act(async () => { live().gameplay.setGlobalStats([{ ...hunger, value: 40 } as PlayerStat]); });
    await act(async () => { await live().gameplay.saveGame('slot', { overwriteId: 'colors' }); });

    const flushed = { ...hunger, colorBindings: [{ channel: 'skin' as const, color: '#ff8080' }] };
    await act(async () => { await live().gameplay.loadGame('colors', { locations: [cellar], stats: [flushed], entities: [golem] }); });

    expect(live().gameplay.globalStats[0]).toMatchObject({ value: 40, colorBindings: [{ channel: 'skin', color: '#ff8080' }] });
  });
});
