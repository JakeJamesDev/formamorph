import type { Entity, PlayerStat, World } from '@/types';

/** A one-location world, for tests that play a turn. `entities` and `stats` fill what the test reads. */
export function harborWorld({ stats = [], entities = [] }: { stats?: PlayerStat[]; entities?: Entity[] } = {}): World {
  return {
    id: 'w1',
    worldOverview: {
      name: 'Sedge Landing', description: '', author: '', thumbnail: null, bgm: null,
      systemPrompt: '', tags: [],
    },
    stats, locations: [{ id: 'harbor', name: 'Harbor', isStarting: true }], entities, traits: [], statUpdates: [],
  } as unknown as World;
}
