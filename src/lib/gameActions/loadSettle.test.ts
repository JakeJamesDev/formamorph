import { describe, expect, it } from 'vitest';
import { createPlaythroughStore, emptyPlaythrough } from '@/lib/playthroughState';
import type { PlayWorld } from '@/lib/playReads';
import type { Entity, GameLocation } from '@/types';
import { loadSettleOver } from './loadSettle';
import { createPlayContext, type PlayInputs } from './playContext';
import { createRunControl } from './runControl';

const harbor: GameLocation = { id: 'harbor', name: 'Harbor', isStarting: true };
const mira: Entity = { id: 'mira', name: 'Mira', locations: ['harbor'], persona: true };
const world: PlayWorld = {
  traits: [], traitGroups: [], locations: [harbor], connections: [],
  playEntities: [mira], playStats: [], statGroups: [], options: [], items: [], worldOverview: null,
  stats: [], worldPlaceholders: [], placeholderGroups: [], placeholders: [], placeholderOwners: new Map(), dictionaries: [],
};

const setup = () => {
  const playStore = createPlaythroughStore({ ...emptyPlaythrough(), currentLocation: harbor, personaRef: { source: 'world', entityId: 'mira' } });
  const { play, set } = createPlayContext();
  set({
    gameData: {}, libraryPersona: { libraryPersona: null, personaPending: false }, placeholderSession: {}, listRunner: null, listLanding: {},
    passQueue: null, playWorld: world, playSession: { placeholders: [], rolls: {} }, narrationVerbatimTurns: 1, characterMentions: true,
    sceneSwitches: { timeContext: false, aiClock: false, startWeatherSet: false },
  } as unknown as PlayInputs);
  return { playStore, inputs: loadSettleOver({ playStore, play, run: createRunControl() }) };
};

describe('the load settle inputs', () => {
  it('read the trait state and the history from the stores when called', () => {
    const { playStore, inputs } = setup();
    expect(inputs.state().disabledTraitIds).toEqual([]);
    expect(inputs.history().states).toEqual([]);
    playStore.set('disabledTraitIds', ['ward']);
    playStore.set('gameStates', [{ gameTime: 5 } as never]);
    expect(inputs.state().disabledTraitIds).toEqual(['ward']);
    expect(inputs.history().states).toHaveLength(1);
  });

  it('commits the history into the store', () => {
    const { playStore, inputs } = setup();
    const next = [{ gameTime: 9 } as never];
    inputs.history().commit(next);
    expect(playStore.get('gameStates')).toBe(next);
  });
});
