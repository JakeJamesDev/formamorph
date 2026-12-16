/**
 * The turn-one playthrough read: the world at turn one, read as the Script Landing reads a playthrough. The Test
 * Bench, Test Code and the bundled-world tests build their runs through it (Script Landing Q11, Q23).
 */
import {
  assembleScriptRun, playthroughReadOf, worldHolding, type AssemblyReads, type AuthoredData, type PlaythroughRead,
} from './scriptLanding';
import { createPlaythroughStore, emptyPlaythrough } from '@/lib/playthroughState';
import { liveItemsOf, traitStateFrom } from '@/lib/playReads';
import type { InventoryReads } from './scriptLanding';
import { authoringFoldOf, openingFold, openingPlayedEntity, type LivePlaces, type OpeningFoldWorld, type OpeningPersona } from '@/lib/openingState';
import { allPlaceholders, placeholderOwners } from '@/lib/placeholderHomes';
import { resolveEntityText, resolveOwnerText, resolvePlaceholders, type PlaceholderMode, type ResolveOptions } from '@/lib/placeholders';
import { traitScopedPins } from '@/lib/placeholderPins';
import { activeOwnedTraitIds, inPlayLibrary, libraryUnder, ownerPins, pinBlueprintsOf } from '@/lib/ownedTraitsInPlay';
import { playedEntityIdOf, resolveInPlayWorld } from '@/lib/inPlayWorld';
import { entityStatOwners, statOwnerEntities } from '@/lib/entityStats';
import { entityStatTraitsInForce, statTraitsInForce, type TraitWorld } from '@/lib/traitRuntime';
import { inAuthoredOrder, refreshChosenTraits, statsOffFor, traitOrderIndex } from '@/lib/traitEffects';
import { playStatWorld } from '@/lib/statLinks';
import { bodyPickEntities } from '@/lib/bodies';
import { drawnOpeningSourcesOf, resolveDrawnOpening, sandboxOpeningOf, type OpeningKey } from '@/lib/drawnOpening';
import { EMPTY_BOOK } from '@/lib/positionEngine';
import { sampleTurn } from '@/lib/scriptTestSamples';
import { scriptPrompts, type ScriptPromptHost } from '@/lib/scriptPrompts';
import { turnOneClock, type RunTiming } from '@/lib/statCodeTiming';
import type { StatCodeTurn } from '@/lib/statCodeTurn';
import type { ScriptTreeWorld } from '@/lib/worldScripts';
import type { Entity, PlaceholderRolls, Trait, World, WorldOptionValues } from '@/types';

/** The authored world a turn-one run reads. With `livePlaces`, the cast is placed where it says, not at the Sample Placement. */
export type TurnOneWorld = OpeningFoldWorld & Partial<Pick<World, 'scripts' | 'placeholderGroups'>> & { livePlaces?: LivePlaces };

/** What a turn-one run reads beyond the world: the lens persona, the picked Opening and the prompt host. */
export interface TurnOneRun {
  persona?: OpeningPersona;
  opening?: OpeningKey | null;
  prompts?: ScriptPromptHost;
}

/** The world at turn one as one playthrough read over its own store, and the authored data beside it. */
export interface TurnOne {
  read: PlaythroughRead;
  authored: AuthoredData;
}

/** No history exists at turn one, so no memory, no Notes and nobody spoken in scene. */
const NO_MEMORIES: NonNullable<PlaythroughRead['memories']> = [];

/** The world at turn one for a `timing` run, as a playthrough read with no base (Script Landing Q11). */
export function turnOneRead(world: TurnOneWorld, timing: RunTiming, { persona, opening, prompts }: TurnOneRun = {}): TurnOne {
  const { fold, state, book } = world.livePlaces
    ? { fold: openingFold(world, undefined, persona), state: null, book: EMPTY_BOOK }
    : authoringFoldOf(world, undefined, persona);
  const opened = state ?? { ...fold.state, ...world.livePlaces };
  const ref = persona?.ref;
  const {
    traits = [], traitGroups = [], stats: worldStats = [], statGroups = [], placeholders: shared = [], items = [], locations = [], connections = [],
  } = world;
  const { stats: authoredStats, entities } = playStatWorld({ stats: worldStats, statGroups, entities: world.entities ?? [] });
  const library = inPlayLibrary({ traits, traitGroups, entities }, persona?.libraryEntity, persona?.characters ?? []);
  // Pins read only the entities that are on, as play's do.
  const inPlay = resolveInPlayWorld({ entities, locations, connections }, {
    playedEntityId: playedEntityIdOf(ref, entities), playerAt: opened.places?.location?.id, gate: fold.gate,
  });
  const placeholders = allPlaceholders(world);
  const { traitState } = fold;
  const order = traitOrderIndex(traits, traitGroups);
  const gated: TraitWorld = { ...fold.state.ownerTraits.world, statGatesOff: fold.statsOff };
  const gatedWorld = () => gated;
  // One Options object, so text reads the render's own pins.
  const optionValues: WorldOptionValues = gated.optionValues ?? {};
  // Turn one draws each unrolled chip once, and every text after it reads that roll.
  const rolls: Required<PlaceholderRolls> = { world: {}, unique: {} };
  const setRoll = (scope: PlaceholderMode, key: string, value: string) => { rolls[scope][key] = value; };
  const startId = opened.places?.location?.id;
  const pinsFor: PlaythroughRead['pinsFor'] = (codePins, over = {}) => ownerPins({
    world: { traits, traitGroups, entities: inPlay.runningEntities }, persona: ref, library: inPlay.entitiesOn(library),
    globalTraits: inAuthoredOrder(refreshChosenTraits(over.traits ?? traitState.traits, traits), order),
    disabledTraitIds: over.disabledTraitIds ?? traitState.disabledTraitIds,
    owned: activeOwnedTraitIds(over.ownedTraits ?? traitState.ownedTraits ?? {}),
    sharedPlaceholders: shared, entityStats: over.entityStats ?? fold.entityStats,
    blueprints: pinBlueprintsOf({ stats: worldStats, statGroups, placeholders: shared, placeholderGroups: world.placeholderGroups ?? [] }),
    optionStats: { options: world.options ?? [], optionValues: over.optionValues ?? optionValues },
    statGatesOff: fold.statsOff,
  }, {
    location: locations.find((l) => l.id === (over.locationId ?? startId)), stats: over.stats ?? traitState.stats, placeholders, rolls, codePins,
  });
  const pinSet = pinsFor({});
  const played = openingPlayedEntity(entities, persona);
  const personaName = played ? resolvePlaceholders(played.name, { placeholders, rolls, setRoll, pins: pinSet.world }) : null;
  const optsFor = (pins: Record<string, string>): ResolveOptions => ({ placeholders, rolls, setRoll, pins, player: { name: personaName } });
  const resolveFor = (pins: Record<string, string>, text: string) => resolvePlaceholders(text, optsFor(pins));
  const resolveEntityFor = (pins: typeof pinSet, entity: Entity, text: string) =>
    resolveEntityText(entity, text, { ...optsFor(pins.of(entity.id)), copies: pins.copies(entity.id) });
  const resolveTraitText = (trait: Trait, text: string) =>
    resolveOwnerText(null, text, { ...optsFor(traitScopedPins(pinSet.bind(trait, null), pinSet.of(null), placeholders)), copies: pinSet.copies(null) });
  /** The library in play under `w`'s persona. */
  const libraryIn = (w: TraitWorld) => libraryUnder(library, ref, w.persona);
  const inventoryWorld = {
    items, slots: world.slots ?? [], bodies: world.bodies,
    entities: bodyPickEntities(entities, entities.filter((e) => e.persona), entities.find((e) => e.customPersona) ?? null),
  };
  // Turn one's own store, seeded from the fold; the run reads it as play reads its own.
  const store = createPlaythroughStore({
    ...emptyPlaythrough(),
    globalStats: traitState.stats, globalTraits: traitState.traits, disabledTraitIds: [...traitState.disabledTraitIds],
    appliedTraitValues: traitState.appliedValues, cascadeOffTraitIds: traitState.cascadeOffTraitIds ?? {},
    ownedTraits: traitState.ownedTraits ?? {}, entityStats: fold.entityStats,
    itemInstances: opened.itemInstances ?? [], itemEffects: fold.itemEffects.ledger, modifiers: fold.itemEffects.modifiers ?? {}, bodies: fold.bodies,
    weather: opened.weather?.current ?? gated.weather ?? 'clear', worldOptionValues: optionValues, personaRef: ref,
    metEntities: [...opened.ownerTraits.metIds ?? []], currentLocation: locations.find((l) => l.id === startId) ?? null,
  });
  const seeded = store.snapshot();
  const settleWorldOf = (w: TraitWorld) => ({
    items, effects: world.effects, traits: w, entities, nameOf: (t: Trait) => resolveTraitText(t, t.name),
    resolve: (text: string) => resolveFor(pinSet.world, text), bodies: inventoryWorld,
  });
  const liveTraits = () => traitStateFrom(seeded, seeded.globalStats, seeded.globalTraits);
  const liveItems = () => liveItemsOf(seeded);
  // Its gates and owners are the fold's own.
  const reads: AssemblyReads = {
    traitState: liveTraits, liveItems, gatedWorld, settleWorldOf, recordOwned: (owned) => owned,
    inventoryReads: (effectTime): InventoryReads => ({
      traits, world: inventoryWorld, items, effects: world.effects, persona: seeded.personaRef, gameTime: seeded.gameTime, gatedWorld,
      settleWorldOf, liveTraits, liveItems, liveRuntimeItems: () => seeded.runtimeItems, effectTime,
    }),
    statEnabled: () => opened.enabled,
    chosenTraits: () => seeded.globalTraits,
    statTraits: () => statTraitsInForce({
      traits: seeded.globalTraits, disabledTraitIds: seeded.disabledTraitIds, ownedTraits: seeded.ownedTraits, entityStats: seeded.entityStats,
    }, gated),
    metIds: () => [...seeded.metEntities],
    optionValues: () => seeded.worldOptionValues,
    inForceOn: (held, entityStats, over) => statTraitsInForce(
      { traits: held.acquired, disabledTraitIds: held.disabledTraitIds, ownedTraits: held.ownedTraits, entityStats },
      worldHolding(gated, undefined, over),
    ),
    entityInForceUnder: (owned, w = gated) => (ownerId) => entityStatTraitsInForce(owned, w, ownerId),
    entityOwnersOf: (values, w = gated) => entityStatOwners(
      values, statOwnerEntities({ world: entities, library: libraryIn(w) }), w.persona, (id) => statsOffFor(w.statGatesOff, id),
    ),
    libraryIn,
  };
  const sources = drawnOpeningSourcesOf(world);
  const read = playthroughReadOf(seeded, reads, {
    pins: pinSet.world, location: seeded.currentLocation,
    inSceneIds: [], memories: NO_MEMORIES, notes: undefined,
    turn: sampleTurn(world.worldOverview, timing),
    opening: sandboxOpeningOf(resolveDrawnOpening(opening, sources), (text, owner) => (owner
      ? resolveEntityFor(pinSet, owner, text) : resolveFor(pinSet.world, text))),
    places: {
      positions: opened.positions, genericPositions: opened.genericPositions, hides: opened.hides, followers: opened.followers, waiting: opened.waiting, routineNow: opened.routineNow,
    },
    generics: book.generics, effectNow: 0, discovered: [], pinsFor,
    resolvePH: (text) => resolveFor(pinSet.world, text), resolveFor,
    resolveEntityText: (entity, text) => resolveEntityFor(pinSet, entity, text), resolveEntityFor, resolveTraitText,
    prompts: () => prompts ?? scriptPrompts,
  }, { source: 'live' }, () => null);
  const scriptTab: ScriptTreeWorld = {
    scripts: world.scripts, stats: worldStats, statGroups, traits, traitGroups, entities: world.entities ?? [], placeholders,
  };
  const authored: AuthoredData = {
    traits, stats: authoredStats, statEntities: statOwnerEntities({ world: entities, library }), entities: { world: entities, library },
    scripts: world.scripts, scriptTab, placeholders: { placeholders, owners: placeholderOwners(world), dictionaries: world.dictionaries ?? [], rolls },
    locations, connections, mediaList: world.worldOverview?.mediaList, music: world.worldOverview?.bgm,
    weather: world.worldOverview?.weather, items, slots: world.slots ?? [], effects: world.effects,
    currencies: world.currencies ?? [], placements: world.placements ?? [], inventoryWorld,
  };
  return { read, authored };
}

/** The turn a `timing` run takes at turn one, through the Script Landing's assembly: the stats at their opening
 *  values, no asks, and the turn-one clock. */
export function turnOneTurn(world: TurnOneWorld, timing: RunTiming, run: TurnOneRun = {}): StatCodeTurn {
  const { read, authored } = turnOneRead(world, timing, run);
  const stats = read.traitState.stats;
  return assembleScriptRun(authored, read, { before: stats, afterAsks: stats, asks: [], clock: turnOneClock(timing), timing }).turn;
}
