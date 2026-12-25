// The load's orphan check against the save's played library personas (Q9). Real in-memory storage: import first.
import 'fake-indexeddb/auto';
import { describe, it, expect, vi } from 'vitest';
import { render, act } from '@testing-library/react';
import { GameplayProvider } from '@/contexts/GameplayContext';
import { GameDataProvider, useGameData } from '@/contexts/GameDataContext';
import { PlaceholderSessionProvider } from '@/contexts/PlaceholderSessionContext';
import { putSaveRecord } from '@/components/modals/dbUtils';
import { worldFixture } from '@/test/gamePanels';
import type { Entity, GameLocation, GameState, Item, ItemInstance, PlayerStat, SaveRecord } from '@/types';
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
    if (!live) throw new Error('contexts not available');
    return live as Live;
  };
};

const lamp: Item = { id: 'lamp', name: 'Lamp', modifiers: [], equipRequires: [] };
const bram: Entity = { id: 'bram', name: 'Bram', locations: ['cellar'], persona: true };
const cellar = { id: 'cellar', name: 'Cellar', description: '' } as GameLocation;
const grit = { id: 'grit', name: 'Grit', type: 'number', description: '', min: 0, max: 10, value: 4, regen: 0, descriptors: [] } as PlayerStat;
const lampOn = (id: string): ItemInstance =>
  ({ id: `lamp-${id}`, item: { kind: 'item', itemId: 'lamp' }, where: { kind: 'entity', id }, quantity: 1, visibility: 'visible' });

/** The player plays Bram, after playing the library persona Wren; Ash was a world entity the world has since deleted. */
const departed = (base: GameState, recorded: boolean): GameState => ({
  ...base, fullMessageHistory: undefined,
  itemInstances: [lampOn('l-wren'), lampOn('ash')],
  entityStats: { 'l-wren': [grit], ash: [grit] },
  ownedTraits: { 'l-wren': { chosen: ['oath'] }, ash: { chosen: ['oath'] } },
  ...(recorded && { playedLibraryPersonaIds: ['l-wren'] }),
});

async function loadSaved(recorded: boolean) {
  const live = mount();
  await act(async () => {
    live().gameData.loadWorldData(worldFixture({ items: [lamp], entities: [bram], locations: [cellar] }));
  });
  const state = departed(live().gameplay.saveCurrentGameState(), recorded);
  await putSaveRecord({
    id: 'departed', name: 'departed', version: '3.0.1', currentState: state, stateHistory: [state],
    persona: { source: 'world', entityId: 'bram' },
  } as unknown as SaveRecord);
  await act(async () => { await live().gameplay.loadGame('departed', { locations: [cellar], entities: [bram], items: [lamp] }); });
  return live;
}
const removedLines = (live: () => Live) => live().gameplay.logEntries.map((e) => e.text).filter((t) => t.startsWith('Removed'));

describe('a departed library persona on load', () => {
  it('keeps its items, stats and picks, in the state and its history, and still drops a deleted world entity’s', async () => {
    const live = await loadSaved(true);
    const { gameplay } = live();
    for (const state of [gameplay.saveCurrentGameState(), gameplay.gameStates[0]]) {
      expect(state.itemInstances).toEqual([lampOn('l-wren')]);
      expect(Object.keys(state.entityStats ?? {})).toEqual(['l-wren']);
      expect(state.ownedTraits).toEqual({ 'l-wren': { chosen: ['oath'] } });
    }
    expect(gameplay.playedLibraryPersonaIds).toEqual(['l-wren']);
    expect(removedLines(live)).toEqual(['Removed 1 item whose item, owner or location no longer exists']);
  });

  it('drops them as before from a save without the record, which names only the persona on load', async () => {
    const live = await loadSaved(false);
    const { gameplay } = live();
    expect(gameplay.itemInstances).toEqual([]);
    expect(gameplay.entityStats).toEqual({});
    expect(gameplay.ownedTraits).toEqual({});
    expect(removedLines(live)).toEqual(['Removed 2 items whose item, owner or location no longer exists']);
    expect('playedLibraryPersonaIds' in gameplay.saveCurrentGameState()).toBe(false);
  });
});
