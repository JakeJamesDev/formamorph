// The one roll pass over a world's Chip Fields, for play and for the Test Bench.

import { copyLookup, readerFor, type CopyReader } from './blueprints';
import { readChipTexts } from './chipFields';
import { worldChipRecords, type ChipWorld } from './chipWorld';
import { ownerPriming } from './ownedTraitsInPlay';
import { canBePlayer } from './owners';
import { allPinTexts, bindPinList, valuePinRollChips } from './placeholderPins';
import { hasPlaceholders, primeRolls, weightedPick, type PlaceholderPick } from './placeholders';
import { playStatWorld } from './statLinks';
import type { Dictionary, Entity, PersonaRef, Placeholder, PlaceholderRolls, WorldOption } from '@/types';

export interface PlayRollWorld extends ChipWorld {
  options?: WorldOption[];
}

export interface PlayRollContent {
  /** The Placeholder Set the Rolls are drawn from. */
  placeholders: Placeholder[];
  /** The library persona and the characters added at Enter World. */
  characters?: readonly Entity[];
  books?: readonly Dictionary[];
}

/** Every text a new game rolls: `texts` once, each `copyTexts` group again through its owner's copies. `pinTexts`
 *  is what each pinned placeholder can read as. */
export function playRollTexts(world: PlayRollWorld, { placeholders, characters = [], books = [] }: PlayRollContent) {
  const stats = world.stats ?? [];
  const statGroups = world.statGroups ?? [];
  const traits = world.traits ?? [];
  const shared = world.placeholders ?? [];
  // Each entity with its linked stats, as play reads it.
  const played = (entities: readonly Entity[]) => playStatWorld({ stats, statGroups, entities: [...entities] }).entities;
  const entities = played(world.entities ?? []);
  const library = played(characters);
  const perOwner = ownerPriming({ traits, traitGroups: world.traitGroups ?? [], entities }, library, shared);

  // An entity's own fields and stats read its own copies, and the player's when it can be played. The Custom
  // Persona entity is also read through a library persona's copies.
  const blueprints = { placeholders: shared, entities };
  const libraryReaders = library.map((e) => readerFor({ source: 'library', entityId: e.id }, e, true));
  const readersOf = (entity: Entity, inLibrary: boolean): CopyReader[] => {
    const persona: PersonaRef = inLibrary ? { source: 'library', entityId: entity.id } : { source: 'world', entityId: entity.id };
    const readers = [readerFor(inLibrary ? persona : undefined, entity, false)];
    if (inLibrary || canBePlayer(entity)) readers.push(readerFor(persona, entity, true));
    return entity.customPersona ? [...readers, ...libraryReaders] : readers;
  };
  const entityReads = [
    ...entities.map((entity) => ({ entity, readers: readersOf(entity, false) })),
    ...library.map((entity) => ({ entity, readers: readersOf(entity, true) })),
  ];
  const entityCopies = entityReads.flatMap(({ entity, readers }) => {
    const texts = readChipTexts('entity', entity);
    return readers.map((reader) => ({ texts, copies: copyLookup(blueprints, reader) }));
  });
  const boundPins = entityReads.flatMap(({ entity, readers }) => readers.flatMap((reader) => (entity.stats ?? [])
    .flatMap((stat) => stat.descriptors ?? [])
    .map((band) => bindPinList(band.placeholderPins, blueprints, reader))));

  const pinTexts = allPinTexts({
    traits: [...traits, ...perOwner.pinTraits], entities: [...entities, ...library], locations: world.locations ?? [], stats,
    options: world.options, boundPins, placeholders,
  });
  const texts = [
    ...worldChipRecords({ ...world, dictionaries: [...world.dictionaries ?? [], ...books] }, { values: false })
      .flatMap((row) => row.texts),
    ...library.flatMap((entity) => readChipTexts('entity', entity)),
    ...Object.values(pinTexts).flat(),
    // A placeholder whose values pin something reads its own world roll, so it gets one whether or not any
    // text places it.
    ...valuePinRollChips(placeholders),
  ];
  // A group with no chip draws nothing, and each group costs a pass over the whole set.
  const copyTexts = [...perOwner.copyTexts, ...entityCopies]
    .map((group) => ({ ...group, texts: group.texts.filter(hasPlaceholders) }))
    .filter((group) => group.texts.length > 0);
  return { texts, pinTexts, copyTexts };
}

/** `existing` with every Wildcard a new game places drawn. Existing Rolls are kept. */
export function primePlayRolls(
  world: PlayRollWorld, content: PlayRollContent, existing: PlaceholderRolls = {}, pick: PlaceholderPick = weightedPick,
): PlaceholderRolls {
  const { texts, pinTexts, copyTexts } = playRollTexts(world, content);
  return copyTexts.reduce(
    (rolls, group) => primeRolls(content.placeholders, group.texts, rolls, pick, pinTexts, group.copies),
    primeRolls(content.placeholders, texts, existing, pick, pinTexts),
  );
}
