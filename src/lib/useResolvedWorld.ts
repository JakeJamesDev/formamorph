import { useCallback, useMemo } from 'react';
import { useGameData } from '@/contexts/GameDataContext';
import { useGameplay } from '@/contexts/GameplayContext';
import { usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import { usePlaceholderSession } from '@/contexts/PlaceholderSessionContext';
import { resolveOwnerText, resolveEntityText as resolveEntityCore, resolvePlaceholders } from '@/lib/placeholders';
import {
  activeOwnedTraitIds, addedCharacters, inPlayLibrary, ownerPins, pinBlueprintsOf, type PinBlueprints, type PinSet,
} from '@/lib/ownedTraitsInPlay';
import { traitScopedPins } from '@/lib/placeholderPins';
import { resolvePersona, type ResolvedPersona } from '@/lib/persona';
import { presentEntitiesUnderOf, traitEntitiesOf, type PlayNames } from '@/lib/playReads';
import { customPersonaEntity } from '@/lib/blueprints';
import type { InPlayGateView, InPlayWorld } from '@/lib/inPlayWorld';
import { useInPlayWorld } from '@/lib/useInPlayWorld';
import { libraryPlaceholderSet, type LibraryCarrier } from '@/lib/libraryPlaceholders';
import { inAuthoredOrder, refreshChosenTraits, traitOrderIndex } from '@/lib/traitEffects';
import {
  resolveConnectionHints, resolveEntityNames, resolveLocationNames, resolveOwnedTraitNames, resolveStatNames, resolveCastNames, resolveTraitNames, resolveTraitGroupNames,
  resolveDictionaryEntryNames, type ResolveEntityText,
} from '@/lib/resolveWorldNames';
import type {
  CodePins, Connection, DictionaryEntry, Entity, GameLocation, OwnedTraitStates, PersonaRef, PlaceholderRolls, PlayerStat, Stat,
  Trait, TraitGroup, WorldOptionValues,
} from '@/types';

/**
 * The authored world with every name resolved — the one place gameplay should read it from.
 *
 * A name is read for three different jobs (matched against AI prose, used as a map or delta key, and shown
 * to the player), so resolving per use would guarantee drift. This resolves once and hands back the same
 * shapes, which is what makes the many downstream sites correct without knowing placeholders exist.
 *
 * **Reach for this instead of `useGameData()` anywhere below GameViewer.** Reading the context directly gets
 * the authored values with their chips still in them; that is only correct for roll priming, which has to
 * see the chips it is rolling for.
 *
 * Pins are derived from the *authored* world on purpose: the active traits, the current location and each
 * stat's band are decided by id and by number, so they can be known before resolution exists — which breaks
 * the cycle, since the pins those sources carry are an input to resolution itself. Live pins, not the
 * paged-back turn's: stat deltas are keyed by resolved name in the live turn, so a name resolved with a past
 * turn's pins would stop matching them.
 */
export interface ResolvedWorld {
  /** The cast: the authored entities without the one the player plays (see lib/persona). Where each stands is
   *  its Position, which the Entity Places module reads from the live standings. */
  entities: Entity[];
  /** Who the player plays, or null. */
  persona: ResolvedPersona | null;
  /** The persona's name and aliases, which the planner reads as the player. */
  playerNames: string[];
  /** The world's entities the player can play as, the played one included. */
  worldPersonas: Entity[];
  /** The Custom Persona entity, which stands in None's place; null when the world has none. */
  customPersona: Entity | null;
  /** The save names a persona its source no longer holds. False while a library read is in flight. */
  personaUnresolved: boolean;
  locations: GameLocation[];
  /** The authored travel links, each Travel Hint resolved against world-level pins. */
  connections: Connection[];
  stats: Stat[];
  traits: Trait[];
  traitGroups: TraitGroup[];
  /** The runtime dictionary (GameplayContext's), entry by entry. */
  dictionary: DictionaryEntry[];
  /** Where the player is, re-read from the resolved world. Gameplay stores a whole location object, so the
   *  copy it holds was resolved when the player arrived — this looks it up again by id, so a pin switched
   *  on since then moves the name everywhere it is read. */
  currentLocation: GameLocation | null;
  globalStats: PlayerStat[];
  viewStats: PlayerStat[];
  traitOrder: ReturnType<typeof traitOrderIndex>;
  /** Every world entity, the played one included, with owned trait names resolved: the one Traits tree's. */
  traitEntities: Entity[];
  /** The names the pure play reads resolve, under the pins this render holds. */
  playNames: PlayNames;
  /** The library entities in the playthrough, resolved the same way; their nodes sit last in the tree. */
  traitLibrary: Entity[];
  /** Every present world entity under `ref`, the played one included, resolved: what a persona change reads
   *  before its render. */
  presentEntitiesUnder: (ref: PersonaRef | undefined) => Entity[];
  /** The in-play world's and the playthrough's library entities as authored, chips and all, the off ones left out.
   *  Only stat code reads them: code names derive from authored names, never from a roll. */
  codeEntities: { world: Entity[]; library: Entity[] };
  /** Every pin in force in world-level text: the player's active traits', the current location's, each live
   *  stat's band's, and the Code Pins, with value pins settled underneath. `pinSet.world`. */
  pins: Record<string, string>;
  /** The pins in force per owner: `pins`, and each cast entity's own. */
  pinSet: PinSet;
  /** `pinSet` as it would stand under other Code Pins, traits or stats — what a re-roll reads from the
   *  pre-turn ones, and what a turn's own pass reads from writes React has not rendered yet. */
  pinsFor: (codePins: CodePins, over?: PinSources) => PinSet;
  /** The world's Blueprint stat and placeholder ids, which a character band's pins read. */
  pinBlueprints: PinBlueprints;
  /** The gates' verdicts, for entity lists that do not come from here: runtime and library characters. */
  inPlay: InPlayGateView;
  /** Resolve any authored string with the same rolls and pins these collections used. */
  resolvePH: (text: string) => string;
  /** Resolve against a whole pin map of the caller's own, as `pinsFor` builds. */
  resolveFor: (pins: Record<string, string>, text: string) => string;
  /** `resolveTraitText` against a pin set of the caller's own. */
  resolveTraitFor: (pins: PinSet, trait: Trait, text: string, owner?: Entity | null) => string;
  /** Resolve with pins not yet in state — for a string written in the same pass that applies the traits
   *  carrying them, which `resolvePH` would resolve against the pins as they stood before. */
  resolveWith: (extraPins: Record<string, string>, text: string) => string;
  /** Resolve opening text, where the Persona Name chip reads "you" with no persona. */
  resolveOpening: (text: string, over?: OpeningOverrides) => string;
  /** Resolve an entity's own text (descriptions, summary) with that entity as the Entity Name. */
  resolveEntityText: ResolveEntityText;
  /** `resolveEntityText` against a pin set of the caller's own. */
  resolveEntityFor: (pins: PinSet, entity: Entity, text: string) => string;
  /** `entities` with names and Stranger Names under a pin set of the caller's own. */
  entitiesFor: (pins: PinSet) => Entity[];
  /** Resolve a TRAIT'S OWN text (description, its card's stat names): its pins, bound for its owner, over
   *  the owner's, so a pinning trait reads its own value whatever else is ticked. The owner is its Character
   *  Name; with no owner the player is. Trait names in `traits` already use this. */
  resolveTraitText: (trait: Trait, text: string, owner?: Entity | null) => string;
}

/** What a new game's first draw knows before React renders it into state. */
export interface OpeningOverrides {
  extraPins?: Record<string, string>;
  /** The persona chosen at entry. Absent, the persona in state is named. */
  persona?: ResolvedPersona | null;
  /** The rolls drawn for that persona and the added items, which state does not hold yet. */
  rolls?: PlaceholderRolls;
  /** The characters and library books added at entry, whose placeholders state does not hold yet. */
  libraryAdditions?: readonly LibraryCarrier[];
  /** The entity whose opening this is, which the Entity Name chip names. Absent or null for the world's. */
  owner?: Entity | null;
}

/** The pin-carrying state `pinsFor` reads, where the caller has a copy newer than the one in state. */
export interface PinSources {
  /** The chosen traits as the save holds them, before the world refresh `pinsFor` applies. */
  traits?: Trait[];
  disabledTraitIds?: string[];
  ownedTraits?: OwnedTraitStates;
  stats?: PlayerStat[];
  entityStats?: Readonly<Record<string, readonly PlayerStat[]>>;
  /** Where the player stands. Absent ⇒ where they stand now. */
  locationId?: string;
  /** The World Option values. Absent ⇒ the live ones. */
  optionValues?: WorldOptionValues;
}

/**
 * The authored world resolved against the session's rolls — available anywhere under
 * `PlaceholderSessionProvider`, which is to say from the enter-world flow onward, not just in gameplay.
 *
 * `pins` are the caller's, because the pins that apply differ by screen: in play they come from the active
 * traits, while the trait picker feeds it the *draft* selection so a pinned value updates as the player
 * checks boxes. Pins mask a roll and never overwrite it, so the roll underneath survives an unchecked box.
 *
 * Outside a session the rolls are empty and a Wildcard resolves to nothing. That is deliberate: rolling
 * lazily here would draw a different value on every render, so a missing `beginSession` must show up rather
 * than quietly work.
 */
export function useResolvedAuthoredWorld(
  pinSet: PinSet = NO_PIN_SET,
  /** Who the Persona Name chip names. Absent, it reads "the player". */
  personaName: string | null = null,
  /** The in-play entities, locations and connections. Absent, the authored ones, as setup reads them. */
  inPlay?: Pick<InPlayWorld, 'entities' | 'locations' | 'connections'>,
) {
  const {
    playStats: rawStats, locations: authoredLocations, connections: authoredConnections, playEntities: authoredEntities,
    traits: rawTraits, traitGroups: rawTraitGroups,
  } = useGameData();
  const sourceEntities = inPlay?.entities ?? authoredEntities;
  const sourceLocations = inPlay?.locations ?? authoredLocations;
  const sourceConnections = inPlay?.connections ?? authoredConnections;
  const { rolls, placeholders } = usePlaceholderSession();
  const pins = pinSet.world;

  const player = useMemo(() => ({ name: personaName }), [personaName]);
  const resolvePH = useCallback(
    (text: string) => resolvePlaceholders(text, { placeholders, rolls, pins, player }),
    [placeholders, rolls, pins, player],
  );
  const resolveFor = useCallback(
    (withPins: Record<string, string>, text: string) =>
      resolvePlaceholders(text, { placeholders, rolls, pins: withPins, player }),
    [placeholders, rolls, player],
  );
  // Resolve with pins that aren't in state yet. State updates are async, so code that applies traits and
  // then writes a string in the same pass (the init effect's log lines) would otherwise resolve against the
  // pins as they were *before* it ran, and freeze that.
  const resolveWith = useCallback(
    (extraPins: Record<string, string>, text: string) => resolveFor({ ...pins, ...extraPins }, text),
    [resolveFor, pins],
  );
  const resolveOpening = useCallback((text: string, over: OpeningOverrides = {}) => {
    const withPins = { ...pins, ...over.extraPins };
    const set = libraryPlaceholderSet(placeholders, [
      over.persona?.source === 'library' ? over.persona.entity : null, ...over.libraryAdditions ?? [],
    ]);
    const withRolls = over.rolls ?? rolls;
    const name = over.persona === undefined
      ? personaName
      : over.persona && resolvePlaceholders(over.persona.entity.name, { placeholders: set, rolls: withRolls, pins: withPins });
    const opts = { placeholders: set, rolls: withRolls, pins: withPins, player: { name, kind: 'opening' as const } };
    return resolveEntityCore(over.owner ?? null, text, opts);
  }, [placeholders, rolls, pins, personaName]);
  const resolveEntityFor = useCallback(
    (withPins: PinSet, entity: Entity, text: string) =>
      resolveEntityCore(entity, text, { placeholders, rolls, pins: withPins.of(entity.id), player, copies: withPins.copies(entity.id) }),
    [placeholders, rolls, player],
  );
  const resolveEntityText = useCallback(
    (entity: Entity, text: string) => resolveEntityFor(pinSet, entity, text),
    [resolveEntityFor, pinSet],
  );
  const resolveTraitFor = useCallback(
    (withPins: PinSet, trait: Trait, text: string, owner: Entity | null = null) => {
      const scoped = traitScopedPins(withPins.bind(trait, owner?.id), withPins.of(owner?.id), placeholders);
      return resolveOwnerText(owner, text, { placeholders, rolls, pins: scoped, player, copies: withPins.copies(owner?.id) });
    },
    [placeholders, rolls, player],
  );
  const resolveTraitText = useCallback(
    (trait: Trait, text: string, owner: Entity | null = null) => resolveTraitFor(pinSet, trait, text, owner),
    [resolveTraitFor, pinSet],
  );
  // A name is the entity's own text, so it reads that entity's pins.
  const resolveNameOf = useCallback(
    (text: string, entity: Entity) => resolveFor(pinSet.of(entity.id), text),
    [resolveFor, pinSet],
  );

  // Each mapper hands back the original array when nothing held a chip, so a world without placeholders
  // produces no new identities and nothing downstream re-renders for this.
  // The Stranger Name resolves here too: the narration matcher reads it as the name the story uses.
  const entitiesFor = useCallback(
    (withPins: PinSet) => resolveCastNames(
      sourceEntities, (text, e) => resolveFor(withPins.of(e.id), text), (e, text) => resolveEntityFor(withPins, e, text),
    ),
    [sourceEntities, resolveFor, resolveEntityFor],
  );
  const entities = useMemo(() => entitiesFor(pinSet), [entitiesFor, pinSet]);
  const locations = useMemo(() => resolveLocationNames(sourceLocations, resolvePH), [sourceLocations, resolvePH]);
  const connections = useMemo(() => resolveConnectionHints(sourceConnections, resolvePH), [sourceConnections, resolvePH]);
  const stats = useMemo(() => resolveStatNames(rawStats, resolvePH), [rawStats, resolvePH]);
  const traits = useMemo(
    () => resolveTraitNames(rawTraits, (t) => (text) => resolveTraitText(t, text)),
    [rawTraits, resolveTraitText],
  );
  const traitGroups = useMemo(() => resolveTraitGroupNames(rawTraitGroups, resolvePH), [rawTraitGroups, resolvePH]);

  return {
    entities, locations, connections, stats, traits, traitGroups,
    resolvePH, resolveFor, resolveWith, resolveOpening, resolveTraitText, resolveTraitFor,
    resolveEntityText, resolveEntityFor, resolveNameOf, entitiesFor,
  };
}

const NO_PINS: Record<string, string> = {};
const NO_COPIES = () => undefined;
const NO_PIN_SET: PinSet = { world: NO_PINS, of: () => NO_PINS, bind: (trait) => trait, copies: () => NO_COPIES };

/** The persona's name with its chips resolved, which the Persona Name chip renders. Null with no persona. */
export function usePersonaName(rolls: PlaceholderRolls, pins: Record<string, string>): string | null {
  const { entities } = useGameData();
  const { placeholders } = usePlaceholderSession();
  const { libraryPersona } = useGameplay();
  const personaRef = usePlaythroughSlice('personaRef');
  // Read from the authored entities, because the resolved ones render the chip this name feeds.
  return useMemo(() => {
    const found = resolvePersona(personaRef, entities, libraryPersona ? [libraryPersona] : []).persona;
    return found ? resolvePlaceholders(found.entity.name, { placeholders, rolls, pins }) : null;
  }, [personaRef, entities, libraryPersona, placeholders, rolls, pins]);
}

export function useResolvedWorld(): ResolvedWorld {
  const {
    traits: rawTraits, traitGroups: rawTraitGroups, locations: rawLocations, playEntities: rawEntities,
    worldPlaceholders, stats: authoredStats, statGroups, placeholderGroups, options: worldOptions,
  } = useGameData();
  const { rolls, placeholders } = usePlaceholderSession();
  const { viewStats: rawViewStats, runtimeDictionary: rawDictionary, libraryPersona, personaPending } = useGameplay();
  const rawGlobalStats = usePlaythroughSlice('globalStats');
  const storedLocation = usePlaythroughSlice('currentLocation');
  const globalTraits = usePlaythroughSlice('globalTraits');
  const disabledTraitIds = usePlaythroughSlice('disabledTraitIds');
  const ownedTraits = usePlaythroughSlice('ownedTraits');
  const codePins = usePlaythroughSlice('codePins');
  const personaRef = usePlaythroughSlice('personaRef');
  const discoveredEntities = usePlaythroughSlice('discoveredEntities');
  const entityStats = usePlaythroughSlice('entityStats');
  const worldOptionValues = usePlaythroughSlice('worldOptionValues');
  const pinBlueprints = useMemo(
    () => pinBlueprintsOf({ stats: authoredStats, statGroups, placeholders: worldPlaceholders, placeholderGroups }),
    [authoredStats, statGroups, worldPlaceholders, placeholderGroups],
  );

  const traitOrder = useMemo(() => traitOrderIndex(rawTraits, rawTraitGroups), [rawTraits, rawTraitGroups]);
  // The location by id and the stats by number: both are state, so a move or a stat crossing a band
  // re-collects here and every name below follows.
  const storedLocationId = storedLocation?.id;
  const inPlay = useInPlayWorld();
  // Pins, scripts and the trait tree read only the entities that are on.
  const libraryOn = useMemo(
    () => inPlay.entitiesOn(inPlayLibrary(
      { traits: rawTraits, traitGroups: rawTraitGroups, entities: rawEntities }, libraryPersona, addedCharacters(discoveredEntities),
    )),
    [inPlay, rawTraits, rawTraitGroups, rawEntities, libraryPersona, discoveredEntities],
  );
  const pinsFor = useCallback((withCodePins: CodePins, over: PinSources = {}) => ownerPins({
    world: { traits: rawTraits, traitGroups: rawTraitGroups, entities: inPlay.runningEntities },
    persona: personaRef,
    library: libraryOn,
    globalTraits: inAuthoredOrder(refreshChosenTraits(over.traits ?? globalTraits, rawTraits), traitOrder),
    disabledTraitIds: over.disabledTraitIds ?? disabledTraitIds,
    owned: activeOwnedTraitIds(over.ownedTraits ?? ownedTraits),
    sharedPlaceholders: worldPlaceholders,
    entityStats: over.entityStats ?? entityStats,
    blueprints: pinBlueprints,
    optionStats: { options: worldOptions, optionValues: over.optionValues ?? worldOptionValues },
    statGatesOff: inPlay.offStats,
  }, {
    location: rawLocations.find((l) => l.id === (over.locationId ?? storedLocationId)),
    stats: over.stats ?? rawGlobalStats,
    placeholders,
    rolls,
    codePins: withCodePins,
  }), [
    globalTraits, disabledTraitIds, ownedTraits, rawTraits, rawTraitGroups, inPlay, worldPlaceholders, libraryOn,
    personaRef, traitOrder, rawLocations, storedLocationId, rawGlobalStats, placeholders, rolls, entityStats, pinBlueprints,
    worldOptions, worldOptionValues,
  ]);
  const pinSet = useMemo(() => pinsFor(codePins), [pinsFor, codePins]);
  const pins = pinSet.world;
  const personaName = usePersonaName(rolls, pins);

  const {
    entities: worldEntities, locations, connections, stats, traits, traitGroups,
    resolvePH, resolveFor, resolveWith, resolveOpening, resolveTraitText, resolveTraitFor,
    resolveEntityText, resolveEntityFor, resolveNameOf, entitiesFor: worldEntitiesFor,
  } = useResolvedAuthoredWorld(pinSet, personaName, inPlay);
  // Resolved like the world's entities, so the side panel and the planner read its name, not its chips.
  const libraryEntities = useMemo(
    () => (libraryPersona ? resolveEntityNames([libraryPersona], resolveNameOf) : []),
    [libraryPersona, resolveNameOf],
  );
  const { persona, cast: entities, playerNames, unresolved } = useMemo(
    () => resolvePersona(personaRef, worldEntities, libraryEntities),
    [personaRef, worldEntities, libraryEntities],
  );
  // The cast as `entities` holds it, under a pin set of the caller's own. A library persona never sits in the cast.
  const entitiesFor = useCallback(
    (withPins: PinSet) => resolvePersona(personaRef, worldEntitiesFor(withPins), []).cast,
    [personaRef, worldEntitiesFor],
  );
  const worldPersonas = useMemo(() => worldEntities.filter((e) => e.persona === true), [worldEntities]);
  const customPersona = useMemo(() => customPersonaEntity(worldEntities) ?? null, [worldEntities]);
  // The one Traits tree's entities, their owned trait names resolved as the world's are.
  const resolveOwnedNames = useCallback(
    (list: Entity[]) => resolveOwnedTraitNames(list, (t, owner) => (text) => resolveTraitText(t, text, owner), resolvePH),
    [resolveTraitText, resolvePH],
  );
  // The marked entity's node carries the player's entry or library persona: its name in the heading and as
  // its Entity Name.
  const libraryName = libraryEntities[0]?.name;
  const traitEntities = useMemo(
    () => traitEntitiesOf(worldEntities, personaRef, libraryName, resolveOwnedNames),
    [resolveOwnedNames, worldEntities, personaRef, libraryName],
  );
  const traitLibrary = useMemo(
    () => resolveOwnedNames(resolveEntityNames(libraryOn, resolveNameOf)),
    [resolveOwnedNames, libraryOn, resolveNameOf],
  );
  // Stranded entities stay in the code cast: their stats and scripts run (Q27).
  const codeEntities = useMemo(() => ({ world: inPlay.runningEntities, library: libraryOn }), [inPlay, libraryOn]);
  const presentEntitiesUnder = useCallback(
    (ref: PersonaRef | undefined) => presentEntitiesUnderOf(ref, worldEntities, libraryEntities), [worldEntities, libraryEntities],
  );
  const playNames = useMemo<PlayNames>(() => ({
    cast: (list) => resolveCastNames(list, (text, e) => resolveFor(pinSet.of(e.id), text), (e, text) => resolveEntityFor(pinSet, e, text)),
    entities: (list) => resolveEntityNames(list, resolveNameOf),
    ownedTraits: resolveOwnedNames,
    traits: (list) => resolveTraitNames(list, (t) => (text) => resolveTraitText(t, text)),
    traitGroups: (list) => resolveTraitGroupNames(list, resolvePH),
    traitName: (trait) => resolveTraitText(trait, trait.name),
    text: resolvePH,
  }), [resolveFor, resolveEntityFor, pinSet, resolveNameOf, resolveOwnedNames, resolveTraitText, resolvePH]);

  // Every write to gameplay's `currentLocation` is a member of `locations`, so its id is the durable part —
  // the object it stored is a snapshot of how the name read on arrival. Falls back to the stored copy for a
  // location the world no longer has.
  const currentLocation = useMemo(
    () => (storedLocation ? locations.find((l) => l.id === storedLocation.id) ?? storedLocation : null),
    [storedLocation, locations],
  );

  const dictionary = useMemo(() => resolveDictionaryEntryNames(rawDictionary, resolvePH), [rawDictionary, resolvePH]);
  // The save's own stats carry a copy of each authored name, and every stat delta the AI sends is matched by
  // name. Resolved on the way out of state, never in, so the world stays the authority: a re-rolled or
  // re-authored value reaches an existing save on its next load.
  const globalStats = useMemo(() => resolveStatNames(rawGlobalStats, resolvePH), [rawGlobalStats, resolvePH]);
  const viewStats = useMemo(() => resolveStatNames(rawViewStats, resolvePH), [rawViewStats, resolvePH]);

  return {
    entities, persona, playerNames, worldPersonas, customPersona, personaUnresolved: unresolved && !personaPending,
    locations, connections, stats, traits, traitGroups, dictionary, currentLocation,
    globalStats, viewStats, traitOrder, traitEntities, traitLibrary, presentEntitiesUnder, codeEntities, pins, pinSet, pinsFor, pinBlueprints, playNames,
    inPlay, resolvePH, resolveFor, resolveWith, resolveOpening, resolveTraitText, resolveTraitFor,
    resolveEntityText, resolveEntityFor, entitiesFor,
  };
}
