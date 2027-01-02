import { statOwnerEntities } from '@/lib/entityStats';
import type { PlayReads, PlayWorld } from '@/lib/playReads';
import type { Script } from '@/types';
import type { AuthoredData } from './scriptLanding';

/** The authored slice every run reads, under the pins `reads` holds. Play and the Skills instrument share it. */
export function authoredDataOf(reads: PlayReads, world: PlayWorld, scripts: Script[] | undefined): AuthoredData {
  const held = reads.cast();
  const { locations, connections } = reads.places();
  return {
    traits: reads.names().traits(world.traits), stats: world.playStats, statEntities: statOwnerEntities(held.codeEntities), entities: held.codeEntities,
    scripts, scriptTab: {
      scripts, stats: world.stats, statGroups: world.statGroups, traits: world.traits, traitGroups: world.traitGroups,
      entities: held.codeEntities.world, placeholders: world.placeholders,
    },
    placeholders: reads.statCodePlaceholders(),
    authoredLocations: world.locations, locations,
    connections, mediaList: world.worldOverview?.mediaList, music: world.worldOverview?.bgm,
    weather: world.worldOverview?.weather, items: world.items, slots: world.slots, effects: world.effects, skills: world.skills,
    currencies: world.currencies ?? [], placements: world.placements ?? [], inventoryWorld: reads.inventoryWorld(held),
  };
}
