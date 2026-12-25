// Code Pins ride the per-turn snapshot: saving writes them, a load or a rewind restores them, and a save
// written before they existed loads with none.
import 'fake-indexeddb/auto';
import { describe, it, expect, vi } from 'vitest';
import { render, act } from '@testing-library/react';
import { GameplayProvider } from './GameplayContext';
import { GameDataProvider } from './GameDataContext';
import { PlaceholderSessionProvider } from './PlaceholderSessionContext';
import type { GameState } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));

type Gameplay = TestGameplay;

const Expose = ({ expose }: { expose: (g: Gameplay) => void }) => {
  expose(useTestGameplay());
  return null;
};

const mount = () => {
  let gameplay: Gameplay | null = null;
  render(
    <GameDataProvider>
      <PlaceholderSessionProvider>
        <GameplayProvider>
          <Expose expose={(g) => { gameplay = g; }} />
        </GameplayProvider>
      </PlaceholderSessionProvider>
    </GameDataProvider>,
  );
  return () => {
    if (!gameplay) throw new Error('gameplay context not available (did the render throw?)');
    return gameplay as Gameplay;
  };
};

/** A snapshot as a save written before Code Pins stores it: no `codePins` key at all. */
const legacySnapshot = (): GameState => ({
  globalStats: [],
  globalTraits: [],
  visibleEntities: [],
  logEntries: [],
  gameplayText: '',
  gameTime: 0,
  characterData: null,
  choices: [],
  isGameStarted: true,
  timestamp: new Date().toISOString(),
  worldName: null,
  playerNotes: '',
  previousStateIndex: null,
  stateVersion: 2,
});

describe('Code Pins in the gameplay snapshot', () => {
  it('writes them into the snapshot, and leaves the key out when there are none', async () => {
    const live = mount();
    expect('codePins' in live().saveCurrentGameState()).toBe(false);
    await act(async () => { live().setCodePins({ mood: 'Furious' }); });
    expect(live().saveCurrentGameState().codePins).toEqual({ mood: 'Furious' });
  });

  it('loads a save without Code Pins with none, even over live ones', async () => {
    const live = mount();
    await act(async () => { live().setCodePins({ mood: 'Furious' }); });
    await act(async () => { expect(live().loadGameState(legacySnapshot(), [])).toBe(true); });
    expect(live().codePins).toEqual({});
  });

  it('restores the pre-write pins on a rewind', async () => {
    const live = mount();
    await act(async () => { live().setCodePins({ mood: 'Calm' }); });
    const before = live().saveCurrentGameState();
    await act(async () => { live().setCodePins({ mood: 'Furious', town: 'Fen' }); });
    await act(async () => { expect(live().loadGameState(before, [], { keepLiveHistory: true })).toBe(true); });
    expect(live().codePins).toEqual({ mood: 'Calm' });
  });

  // An Object pins to a list, so the map holds text or a list per id. Both shapes ride the snapshot whole.
  it('carries a list pin through a save and a load unsplit, commas inside a value included', async () => {
    const live = mount();
    await act(async () => { live().setCodePins({ hair: ['Cropped, Short', 'Silver'], mood: 'Furious' }); });
    const saved = live().saveCurrentGameState();
    expect(saved.codePins).toEqual({ hair: ['Cropped, Short', 'Silver'], mood: 'Furious' });
    await act(async () => { live().setCodePins({}); });
    await act(async () => { expect(live().loadGameState(saved, [])).toBe(true); });
    expect(live().codePins).toEqual({ hair: ['Cropped, Short', 'Silver'], mood: 'Furious' });
  });

  it('restores a list pin on a rewind, over a later one of a different length', async () => {
    const live = mount();
    await act(async () => { live().setCodePins({ hair: ['Grey', 'Long'] }); });
    const before = live().saveCurrentGameState();
    await act(async () => { live().setCodePins({ hair: ['Silver'] }); });
    await act(async () => { expect(live().loadGameState(before, [], { keepLiveHistory: true })).toBe(true); });
    expect(live().codePins).toEqual({ hair: ['Grey', 'Long'] });
  });

  it('loads a save whose Code Pins are text only exactly as it was written', async () => {
    const live = mount();
    await act(async () => { live().setCodePins({ hair: ['Grey', 'Long'] }); });
    await act(async () => {
      expect(live().loadGameState({ ...legacySnapshot(), codePins: { mood: 'Furious' } }, [])).toBe(true);
    });
    expect(live().codePins).toEqual({ mood: 'Furious' });
  });
});

describe('the lore overlay in the gameplay snapshot (Q11)', () => {
  const unsealed = { lore: { entries: { sealed: { enabled: true } } } };

  it('writes it into the snapshot, leaves the key out when empty, and a load restores it', async () => {
    const live = mount();
    expect('loreToggles' in live().saveCurrentGameState()).toBe(false);
    await act(async () => { live().setLoreToggles(unsealed); });
    const saved = live().saveCurrentGameState();
    expect(saved.loreToggles).toEqual(unsealed);
    await act(async () => { live().setLoreToggles({}); });
    await act(async () => { expect(live().loadGameState(saved, [])).toBe(true); });
    expect(live().loreToggles).toEqual(unsealed);
  });

  it('loads a save without it with none, even over a live one', async () => {
    const live = mount();
    await act(async () => { live().setLoreToggles(unsealed); });
    await act(async () => { expect(live().loadGameState(legacySnapshot(), [])).toBe(true); });
    expect(live().loreToggles).toEqual({});
  });
});
