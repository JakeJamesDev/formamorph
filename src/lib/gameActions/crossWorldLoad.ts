import { namesAsStored } from '@/lib/turnParticipants';
import { syncBlueprintCopies } from '@/lib/blueprintCopies';
import { bindCarriedBlueprints, blueprintBindWorld } from '@/lib/blueprintTravel';
import { parseBodies } from '@/lib/bodies';
import { parseCurrencies } from '@/lib/currency/parse';
import { parseEffects } from '@/lib/effects';
import { parseItems, parsePlacements, parseSlots } from '@/lib/items';
import { allPlaceholders, placeholderOwners } from '@/lib/placeholderHomes';
import { emptyPlaythrough } from '@/lib/playthroughState';
import { createPlayReads, type PlayWorld } from '@/lib/playReads';
import type { SceneSwitches } from '@/lib/playScene';
import { playLibraryStats } from '@/lib/portableStats';
import { stateSlicesOf, type SaveWorld } from '@/lib/saveCodec';
import { playStatWorld } from '@/lib/statLinks';
import { migrateSave, migrateWorld } from '@/lib/version';
import { parseWorldOptions } from '@/lib/worldOptions';
import type { Entity, PersonaRef, SaveObject, World } from '@/types';

const listOr = <T>(value: T[] | undefined | null): T[] => (Array.isArray(value) ? value : []);

/** A stored world as play reads it, built without opening it: GameData's derivations over the migrated world. */
export function playWorldOfStored(raw: World): PlayWorld {
  const world = migrateWorld(raw);
  const stats = listOr(world.stats);
  const statGroups = listOr(world.statGroups);
  const traits = listOr(world.traits);
  const traitGroups = listOr(world.traitGroups);
  const worldPlaceholders = listOr(world.placeholders);
  const placeholderGroups = listOr(world.placeholderGroups);
  const items = parseItems(world.items);
  const dictionaries = listOr(world.dictionaries);
  const entities = syncBlueprintCopies({
    traits, traitGroups, entities: listOr(world.entities), placeholders: worldPlaceholders, placeholderGroups,
  });
  const lists = { placeholders: worldPlaceholders, entities, entityGroups: listOr(world.entityGroups), items, dictionaries, placeholderGroups };
  const played = playStatWorld({ stats, statGroups, entities });
  return {
    traits, traitGroups, locations: listOr(world.locations), stats, statGroups, worldPlaceholders, placeholderGroups,
    options: parseWorldOptions(world.options), connections: listOr(world.connections), playEntities: played.entities, playStats: played.stats,
    items, slots: parseSlots(world.slots), bodies: parseBodies(world.bodies), effects: parseEffects(world.effects),
    currencies: parseCurrencies(world.currencies), placements: parsePlacements(world.placements),
    placeholders: allPlaceholders(lists), placeholderOwners: placeholderOwners(lists), dictionaries, worldOverview: world.worldOverview,
  };
}

/** The library entity `stored` as `world` plays it: its stats bound to the world's, its Blueprints to the world's. */
export const libraryPersonaIn = (stored: Entity, world: PlayWorld): Entity => bindCarriedBlueprints(
  playLibraryStats(stored, { stats: world.stats, statGroups: world.statGroups }),
  blueprintBindWorld({ placeholders: world.worldPlaceholders, placeholderGroups: world.placeholderGroups }),
).entity;

/** The library persona id a stored save plays as; null for any other persona and for a legacy record. */
export function savedLibraryPersonaId(record: SaveObject): string | null {
  const persona = migrateSave(record).persona;
  return persona?.source === 'library' ? persona.entityId : null;
}

/** The codec's world for a save loaded into `world`, which is not open: every entity placed, every other value
 *  from `world`. Owner traits read over the saved state, with `libraryPersona` as the save's library persona. */
export function crossWorldSaveWorld(
  world: PlayWorld, libraryPersona: Entity | null, switches: SceneSwitches,
): SaveWorld {
  const ownerStatTraits: SaveWorld['ownerStatTraits'] = (state, persona?: PersonaRef) => {
    const saved = { ...emptyPlaythrough(), ...stateSlicesOf(state, world.locations), personaRef: persona };
    const libraryOf = persona?.source === 'library' && persona.entityId === libraryPersona?.id ? libraryPersona : null;
    const reads = createPlayReads(saved, world, {
      libraryPersona: libraryOf, session: { placeholders: world.placeholders, rolls: {} }, verbatimTurns: 0, characterMentions: false, switches,
      participants: () => namesAsStored,
    });
    return reads.entityInForceUnder(state.ownedTraits ?? {}, reads.gatedWorld(persona));
  };
  return {
    locations: world.locations, worldStats: world.playStats, worldEntities: world.playEntities, vrmStore: world.worldOverview?.vrmStore,
    items: world.items, connections: world.connections, entityOn: () => true, effects: world.effects ?? [], statGroups: world.statGroups,
    ownerStatTraits,
  };
}
