/**
 * Pins and the names they resolve, pure over the pin inputs a playthrough holds, the authored world and the
 * placeholder session. `createPlayReads` composes them over the store; the resolver hooks call the same steps.
 */
import { resolveEntityText, resolveOwnerText, resolvePlaceholders } from '@/lib/placeholders';
import { activeOwnedTraitIds, ownerPins, pinBlueprintsOf, type PinBlueprints, type PinSet } from '@/lib/ownedTraitsInPlay';
import { traitScopedPins } from '@/lib/placeholderPins';
import { resolvePersona } from '@/lib/persona';
import type { InPlayWorld } from '@/lib/inPlayWorld';
import { inAuthoredOrder, refreshChosenTraits, traitOrderIndex } from '@/lib/traitEffects';
import type { PinOver } from '@/lib/turnPipeline/scriptLanding';
import {
  resolveCastNames, resolveEntityNames, resolveOwnedTraitNames, resolveTraitGroupNames, resolveTraitNames,
} from '@/lib/resolveWorldNames';
import type {
  CodePins, Entity, GameLocation, OwnedTraitStates, PersonaRef, Placeholder, PlaceholderGroup, PlaceholderRolls, PlayerStat, Stat,
  StatGroup, Trait, TraitGroup, WorldOption, WorldOptionValues,
} from '@/types';

/** The authored slice pins read, under its GameData names. */
export interface PinWorld {
  traits: Trait[];
  traitGroups: TraitGroup[];
  locations: GameLocation[];
  /** The authored stats, Blueprints included. */
  stats: Stat[];
  statGroups: StatGroup[];
  /** The world-level placeholders, the Blueprints among them. */
  worldPlaceholders: Placeholder[];
  placeholderGroups: PlaceholderGroup[];
  options: WorldOption[];
}

/** The placeholder session a playthrough resolves under. */
export interface PinSession {
  /** The session's Placeholder Set, the library's lists included. */
  placeholders: Placeholder[];
  rolls: PlaceholderRolls;
}

/** The pin-carrying values one moment of play holds: the live state, or a past page's. */
export interface HeldPins {
  persona: PersonaRef | undefined;
  /** The chosen global traits, in authored order. */
  globalTraits: readonly Trait[];
  disabledTraitIds: readonly string[];
  ownedTraits: OwnedTraitStates;
  entityStats: Readonly<Record<string, readonly PlayerStat[]>>;
  optionValues: WorldOptionValues;
  locationId: string | undefined;
  stats: readonly PlayerStat[];
  codePins: CodePins;
}

export const pinBlueprintsFrom = (world: Pick<PinWorld, 'stats' | 'statGroups' | 'worldPlaceholders' | 'placeholderGroups'>): PinBlueprints =>
  pinBlueprintsOf({ stats: world.stats, statGroups: world.statGroups, placeholders: world.worldPlaceholders, placeholderGroups: world.placeholderGroups });

/** `saved` as the pins read it, with `over` in place of any value it names. `saved.globalTraits` is the save's chosen
 *  traits, which this refreshes from the world and puts in authored order. */
export function heldUnder(
  saved: Omit<HeldPins, 'codePins' | 'globalTraits'> & { globalTraits: Trait[] }, over: PinOver, codePins: CodePins, world: Pick<PinWorld, 'traits' | 'traitGroups'>,
): HeldPins {
  return {
    persona: saved.persona,
    globalTraits: inAuthoredOrder(refreshChosenTraits(over.traits ?? saved.globalTraits, world.traits), traitOrderIndex(world.traits, world.traitGroups)),
    disabledTraitIds: over.disabledTraitIds ?? saved.disabledTraitIds,
    ownedTraits: over.ownedTraits ?? saved.ownedTraits,
    entityStats: over.entityStats ?? saved.entityStats,
    optionValues: over.optionValues ?? saved.optionValues,
    locationId: over.locationId ?? saved.locationId,
    stats: over.stats ?? saved.stats,
    codePins,
  };
}

/** Every pin in force for `held`: the active traits', the location's, each stat band's and the Code Pins. `library`
 *  is the library entities in play. */
export function heldPinSet(
  world: PinWorld, inPlay: Pick<InPlayWorld, 'runningEntities' | 'offStats'>, library: readonly Entity[], held: HeldPins,
  session: PinSession, blueprints: PinBlueprints = pinBlueprintsFrom(world),
): PinSet {
  return ownerPins({
    world: { traits: world.traits, traitGroups: world.traitGroups, entities: inPlay.runningEntities },
    persona: held.persona,
    library,
    globalTraits: held.globalTraits,
    disabledTraitIds: held.disabledTraitIds,
    owned: activeOwnedTraitIds(held.ownedTraits),
    sharedPlaceholders: world.worldPlaceholders,
    entityStats: held.entityStats,
    blueprints,
    optionStats: { options: world.options, optionValues: held.optionValues },
    statGatesOff: inPlay.offStats,
  }, {
    location: world.locations.find((l) => l.id === held.locationId),
    stats: [...held.stats],
    placeholders: session.placeholders,
    rolls: session.rolls,
    codePins: held.codePins,
  });
}

/** The persona's name with its chips resolved, which the Persona Name chip renders. Null with no persona. */
export function personaNameOf(
  ref: PersonaRef | undefined, entities: Entity[], libraryPersona: Entity | null, session: PinSession, pins: Record<string, string>,
): string | null {
  const found = resolvePersona(ref, entities, libraryPersona ? [libraryPersona] : []).persona;
  return found ? resolvePlaceholders(found.entity.name, { placeholders: session.placeholders, rolls: session.rolls, pins }) : null;
}

/** Authored text resolved under one pin set, with `personaName` as the Persona Name. */
export interface PinResolvers {
  resolvePH: (text: string) => string;
  resolveFor: (pins: Record<string, string>, text: string) => string;
  resolveEntityFor: (pins: PinSet, entity: Entity, text: string) => string;
  resolveEntityText: (entity: Entity, text: string) => string;
  resolveTraitFor: (pins: PinSet, trait: Trait, text: string, owner?: Entity | null) => string;
  resolveTraitText: (trait: Trait, text: string, owner?: Entity | null) => string;
  /** An entity's name, which reads that entity's pins. */
  resolveNameOf: (text: string, entity: Entity) => string;
}

export function pinResolversOf(pinSet: PinSet, personaName: string | null, session: PinSession): PinResolvers {
  const { placeholders, rolls } = session;
  const player = { name: personaName };
  const resolveFor = (pins: Record<string, string>, text: string) => resolvePlaceholders(text, { placeholders, rolls, pins, player });
  const resolveEntityFor = (pins: PinSet, entity: Entity, text: string) =>
    resolveEntityText(entity, text, { placeholders, rolls, pins: pins.of(entity.id), player, copies: pins.copies(entity.id) });
  const resolveTraitFor = (pins: PinSet, trait: Trait, text: string, owner: Entity | null = null) => {
    const scoped = traitScopedPins(pins.bind(trait, owner?.id), pins.of(owner?.id), placeholders);
    return resolveOwnerText(owner, text, { placeholders, rolls, pins: scoped, player, copies: pins.copies(owner?.id) });
  };
  return {
    resolvePH: (text) => resolveFor(pinSet.world, text),
    resolveFor,
    resolveEntityFor,
    resolveEntityText: (entity, text) => resolveEntityFor(pinSet, entity, text),
    resolveTraitFor,
    resolveTraitText: (trait, text, owner) => resolveTraitFor(pinSet, trait, text, owner),
    resolveNameOf: (text, entity) => resolveFor(pinSet.of(entity.id), text),
  };
}

/** Resolves authored chips for play, under one pin set. */
export interface PlayNames {
  cast(entities: Entity[]): Entity[];
  entities(entities: Entity[]): Entity[];
  ownedTraits(entities: Entity[]): Entity[];
  traits(traits: Trait[]): Trait[];
  traitGroups(groups: TraitGroup[]): TraitGroup[];
  traitName(trait: Trait): string;
  text(text: string): string;
}

export function playNamesOf(pinSet: PinSet, resolvers: PinResolvers): PlayNames {
  const { resolvePH, resolveFor, resolveEntityFor, resolveTraitText, resolveNameOf } = resolvers;
  return {
    cast: (list) => resolveCastNames(list, (text, e) => resolveFor(pinSet.of(e.id), text), (e, text) => resolveEntityFor(pinSet, e, text)),
    entities: (list) => resolveEntityNames(list, resolveNameOf),
    ownedTraits: (list) => resolveOwnedTraitNames(list, (t, owner) => (text) => resolveTraitText(t, text, owner), resolvePH),
    traits: (list) => resolveTraitNames(list, (t) => (text) => resolveTraitText(t, text)),
    traitGroups: (list) => resolveTraitGroupNames(list, resolvePH),
    traitName: (trait) => resolveTraitText(trait, trait.name),
    text: resolvePH,
  };
}
