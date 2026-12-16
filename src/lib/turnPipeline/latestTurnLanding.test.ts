import { describe, expect, it, vi } from 'vitest';
import { createPlaythroughStore, emptyPlaythrough, type PlaythroughState } from '@/lib/playthroughState';
import { parseTurnContent } from '@/lib/turnDigest';
import type { WeatherChange } from '@/lib/weather';
import type { GameState } from '@/types';
import { landOnLatestTurn, type LatestTurnLanding } from './latestTurnLanding';
import { storeLandTarget } from './landTarget';

const turn = (turnId: string) => ({ role: 'assistant' as const, content: JSON.stringify({ turnId, narration: 'The tide turns.', choices: [] }) });

/** A store whose latest turn is `t2`, with the landing over it; `weatherChanges` records the reports in order. */
function landingOver(state: Partial<PlaythroughState> = {}) {
  const store = createPlaythroughStore({
    ...emptyPlaythrough(),
    fullMessageHistory: [{ role: 'user', content: 'I wait.' }, turn('t1'), { role: 'user', content: 'I wait again.' }, turn('t2')],
    ...state,
  });
  const weatherChanges: (WeatherChange | null)[] = [];
  const at: LatestTurnLanding = {
    target: storeLandTarget(store),
    context: { diaryNames: { wren: 'Wren' }, reroll: () => null },
    port: { weatherChange: (change) => { weatherChanges.push(change); } },
  };
  const latest = () => parseTurnContent(store.get('fullMessageHistory').at(-1)!.content)!;
  return { store, at, weatherChanges, latest };
}

describe('a run outside a turn, landed on the latest turn', () => {
  it('writes its memory and diary lines on the latest turn and its pins after it, in one land', () => {
    const { store, at, latest } = landingOver();
    const listener = vi.fn();
    store.subscribe(listener);
    at.target.land((step) => landOnLatestTurn(at, step, { memory: ['The bell rang.'], diary: [{ entity: 'wren', line: 'I heard it.' }], pins: ['Wren owes a coin.'] }));
    expect(latest().codeMemory).toEqual(['The bell rang.']);
    expect(latest().codeDiaries).toEqual({ Wren: ['I heard it.'] });
    expect(store.get('memoryNotes').map(({ text, anchorTurn }) => [text, anchorTurn])).toEqual([['Wren owes a coin.', 4]]);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('lands its weather after nightfall’s rule on the store and the latest snapshot, and reports the change once landed', () => {
    // A turn snapshot, of which the landing reads and writes only the weather.
    const snapshot = { weather: 'clear' } as unknown as GameState;
    const { store, at, weatherChanges } = landingOver({ weather: 'clear', gameTime: 0, startHour: 12, gameStates: [snapshot, snapshot] });
    at.target.land((step) => {
      landOnLatestTurn(at, step, { weather: 'rain' });
      expect(weatherChanges).toEqual([]);
    });
    expect(store.get('weather')).toBe('rain');
    expect(store.get('gameStates').map((state) => state.weather)).toEqual(['clear', 'rain']);
    expect(weatherChanges).toEqual([expect.objectContaining({ from: 'clear', to: 'rain' })]);
  });

  it('writes nothing on a game with no turn yet', () => {
    const { store, at } = landingOver({ fullMessageHistory: [] });
    const before = store.snapshot();
    at.target.land((step) => landOnLatestTurn(at, step, { memory: ['The bell rang.'], pins: ['Wren owes a coin.'], weather: 'rain' }));
    expect(store.snapshot()).toBe(before);
  });
});
