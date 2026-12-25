/** A world with a Gold stat and a Difficulty Option whose values carry stat rows. */
import { harborWorld } from '@/test/harborWorld';
import { optionRows } from '@/test/traitRows';
import type { ChoiceWorldOption, PlayerStat, World, WorldOptionValue } from '@/types';

export const gold: PlayerStat = { id: 'gold', name: 'Gold', type: 'number', description: '', min: 0, max: 100, value: 10, regen: 1, descriptors: [] };
export const easy: WorldOptionValue = {
  id: 'easy', name: 'Easy',
  modifiers: optionRows([{ statId: 'gold', type: 'starting', value: 50 }, { statId: 'gold', type: 'max', value: 100 }, { statId: 'gold', type: 'regen', value: 2 }]),
};
export const hard: WorldOptionValue = { id: 'hard', name: 'Hard', modifiers: optionRows([{ statId: 'gold', type: 'max', value: -50 }]) };
export const difficulty = (values: WorldOptionValue[]): ChoiceWorldOption => ({
  id: 'diff', name: 'Difficulty', type: 'choice', shownToPlayer: true, midGame: true, default: 'easy', values,
});
export const worldWith = (values: WorldOptionValue[]): World =>
  ({ ...harborWorld({ stats: [gold] }), options: [difficulty(values)] }) as unknown as World;
