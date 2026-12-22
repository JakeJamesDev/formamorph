import { i18n } from '@/i18n/instance';
import { libraryBooksInPlay } from '@/lib/dictionarySelection';
import { drawnOpeningKey } from '@/lib/drawnOpening';
import { NO_ENTITY_OFFER } from '@/lib/entityFollowing';
import { castCourses } from '@/lib/entityKind';
import { positionsIn } from '@/lib/entityPlaces';
import { positionedCast } from '@/lib/entityPresence';
import { storyMinute } from '@/lib/gameClock';
import type { GameViewStore } from '@/lib/gameViewState';
import { gatePick } from '@/lib/inPlayGates';
import { playedEntityIdOf, startLocationIdsOpen } from '@/lib/inPlayWorld';
import { drawNewGameOpening } from '@/lib/newGameOpening';
import type { NewGamePicks } from '@/lib/newGamePicks';
import { placementOf } from '@/lib/openingPlacement';
import { startValues, type DrawnOpening } from '@/lib/openings';
import { idLog, openingFold, openingSlices, type OpeningFold } from '@/lib/openingState';
import { ownerPins } from '@/lib/ownedTraitsInPlay';
import { withPlayedLibraryPersonas } from '@/lib/ownedTraitState';
import type { PersonaPick } from '@/lib/persona';
import { openingSeededOwners } from '@/lib/personaHandOver';
import { appendLogEntry } from '@/lib/playLog';
import { pinBlueprintsFrom } from '@/lib/playPins';
import type { PlayReads } from '@/lib/playReads';
import { emptyPlaythrough, type PlaythroughState, type PlaythroughStore } from '@/lib/playthroughState';
import { writeOpeningSlices } from '@/lib/playthroughWrites';
import { EMPTY_BOOK } from '@/lib/positionEngine';
import { placeAll, positionWorld } from '@/lib/positionPlay';
import { INITIAL_SOURCE_TURN_ID } from '@/lib/runtimeCharacters';
import { scoped } from '@/lib/scope';
import { startingLocationIn } from '@/lib/startingLocation';
import { startingTraitLog } from '@/lib/traitRuntime';
import { OPENING_STAND_IN } from '@/lib/turnPipeline/turnPasses';
import { randomUUID } from '@/lib/uuid';
import { NO_WORLD_OPTION_VALUES } from '@/lib/worldOptions';
import type { GameLocation, LogEntry, PlaceholderRolls } from '@/types';
import type { FamilyShape } from './familyShape';
import type { PlayContext } from './playContext';
import { playReadsFrom } from './playReadsFrom';
import { newOpeningSession, type RunControl } from './runControl';
import type { SendOptions } from './turnActions';

/** New Game Actions: how a playthrough opens. */
export interface NewGameActions {
  /** Starts a new game on `picks`, in place of whatever the stores hold. A start that throws before it has the whole
   *  state changes nothing. */
  start: (picks: NewGamePicks) => void;
  /** Settles the start again under `drawn`, with the ids the start minted. A loaded save keeps its own state. */
  settleStart: (drawn: DrawnOpening) => void;
}

export const NEW_GAME_SHAPE: FamilyShape<NewGameActions> = { start: true, settleStart: true };

/** The effects the family needs outside the stores. */
export interface NewGameActionsPort {
  /** Whether the drawn Opening or the world authored the start weather. */
  setStartWeatherSet: (authored: boolean) => void;
  clearWeatherChange: () => void;
  rebaseDots: () => void;
  /** Ends the background pass session, so a pass from it applies nothing. */
  endPassSession: () => void;
  /** Sends a turn once the render that carries this start's rolls has committed. */
  sendAfterRender: (action: string, options: SendOptions) => void;
}

export interface NewGameActionsDeps {
  playStore: PlaythroughStore;
  viewStore: GameViewStore;
  play: PlayContext;
  run: RunControl;
  /** Draws the Opening, the cast's places and the starting location. Wildcards roll from their own source. */
  random: () => number;
  port: NewGameActionsPort;
}

const noPersona: PersonaPick = { ref: { source: 'none' } };

/** The library characters in play at the start, the persona included. */
const libraryOf = (fold: OpeningFold) => fold.state.ownerTraits.library ?? [];

/** `picks` with each absent field at its default. An absent persona stays absent: the start location gate and the
 *  opening pins read it so. */
const filledPicks = ({ traits, ownedTraits, options, characters, persona, ...rest }: NewGamePicks) => ({
  ...rest, traits: traits ?? [], ownedTraits: ownedTraits ?? {}, options: options ?? NO_WORLD_OPTION_VALUES, characters: characters ?? [], persona: persona ?? null,
});
type StartPicks = ReturnType<typeof filledPicks>;

/** Where a new game starts: the location play stands in, its names resolved, and the authored one. */
interface StartPlace {
  location: GameLocation;
  authored: GameLocation;
}

/** The family over both stores. The play context supplies the world and the placeholder session. */
export const newGameActionsOver = ({ playStore, viewStore, play, run, random, port }: NewGameActionsDeps): NewGameActions => {
  const foldOf = (picks: StartPicks, newId: () => string, drawn?: DrawnOpening): OpeningFold => openingFold(
    play.read().gameData.getWorldData(),
    { traits: picks.traits, owned: picks.ownedTraits, options: picks.options },
    { ...(picks.persona ?? noPersona), characters: picks.characters },
    newId, drawn?.opening, drawn && drawnOpeningKey(drawn),
  );

  /** The chosen start, else a random one, past the locations the gates turn off or lock (Q12). */
  const startPlaceOf = (picks: StartPicks, at: PlayReads, fold: OpeningFold): StartPlace | null => {
    const { gameData } = play.read();
    const authoredLocations = gameData.locations;
    const open = startLocationIdsOpen(
      gameData.getWorldData(), playedEntityIdOf(picks.persona?.ref, gameData.playEntities), picks.options,
      scoped(picks.traits, picks.ownedTraits), libraryOf(fold),
    );
    const authored = startingLocationIn(authoredLocations, (id) => open.has(id), picks.locationId, random);
    if (!authored) return null;
    const resolved = at.places().locations.find((l) => l.id === authored.id);
    return { location: resolved ?? { ...authored, name: at.resolvers().resolvePH(authored.name) }, authored };
  };

  /** The pins the game opens under: the traits of the first fold, the starting location and the stats' bands. */
  const openingPinsOf = (picks: StartPicks, at: PlayReads, fold: OpeningFold, place: StartPlace | null) => {
    const { gameData, placeholderSession } = play.read();
    return ownerPins({
      world: { traits: gameData.traits, traitGroups: at.names().traitGroups(gameData.traitGroups), entities: at.cast().traitEntities },
      persona: picks.persona?.ref,
      library: libraryOf(fold),
      globalTraits: fold.state.ownerTraits.acquired,
      owned: picks.ownedTraits,
      sharedPlaceholders: gameData.placeholders,
      entityStats: fold.entityStats,
      blueprints: pinBlueprintsFrom({
        stats: gameData.stats, statGroups: gameData.statGroups, worldPlaceholders: gameData.worldPlaceholders, placeholderGroups: gameData.placeholderGroups,
      }),
      optionStats: { options: gameData.options, optionValues: picks.options },
      statGatesOff: fold.statsOff,
    }, {
      location: place?.authored ?? null, stats: fold.traitState.stats, placeholders: placeholderSession.placeholders, rolls: placeholderSession.rolls,
    }).world;
  };

  /** The log of a start. A line is frozen when written, so each name resolves now, a trait's with its owner's pins. */
  const startLogOf = (at: PlayReads, fold: OpeningFold, place: StartPlace | null, openingPins: Record<string, string>): LogEntry[] => {
    const { resolvePH, resolveTraitText, resolveWith } = at.resolvers();
    const owners = [...at.cast().traitEntities, ...libraryOf(fold)];
    const ownerOf = (id: string | null) => owners.find((e) => e.id === id) ?? null;
    const lines = [
      ...fold.startingTraits.flatMap(({ trait, ownerId }) => startingTraitLog([trait], (t) => resolveTraitText(t, t.name, ownerOf(ownerId)))),
      ...fold.itemEffects.log.map(resolvePH),
      ...(place ? [i18n.t(($) => $.play.gameView.log.startingIn, { location: resolveWith(openingPins, place.authored.name) })] : []),
    ];
    return lines.reduce<LogEntry[]>((entries, line) => appendLogEntry(entries, line, 0, 'world'), []);
  };

  /** The whole start over the stores as they stand, with nothing written. */
  const build = (picks: StartPicks) => {
    const at = playReadsFrom(playStore.getSnapshot(), play, run);
    const { gameData } = play.read();
    const { worldOverview: overview, playEntities } = gameData;
    const { traitEntities } = at.cast();
    const { locations, connections } = at.places();
    // Taken before the replace: page one resolves over these reads, the opening pins laid on top.
    const { resolveOpening } = at.resolvers();

    const ids = idLog();
    const first = foldOf(picks, ids.newId);
    const place = startPlaceOf(picks, at, first);
    const startId = place?.location.id;
    const openingPins = openingPinsOf(picks, at, first, place);
    const logEntries = startLogOf(at, first, place, openingPins);

    // A new game always holds a reference: absence means a save from before personas.
    const personaPick = picks.persona ?? noPersona;
    // The entry-step characters stand in the starting location, so a world with none takes none.
    const picked = place ? picks.characters : [];
    const runtimeDictionaries = picks.dictionaries ?? gameData.dictionaries;
    const libraryBooks = libraryBooksInPlay(runtimeDictionaries, gameData.dictionaries);

    // Every authored entity rolls its Start; Routine gates read the state after the setup picks (Q12).
    const startBook = placeAll(EMPTY_BOOK, positionWorld(
      castCourses(positionedCast(playEntities, personaPick.ref), [], gatePick(first.gate)), storyMinute(0), startId, locations, connections,
      random, startId,
    ));
    // The whole world, since the cast in the reads has no persona yet.
    const { persona: drawnPersona, draw: drawn, owner: drawnOwner } = drawNewGameOpening({
      pick: personaPick, worldEntities: traitEntities, placesOf: positionsIn(startBook), overview, locations, startingLocationId: startId,
      picked, random,
    });
    // The placement and the draw read the world defaults; the traits settle again under the drawn row's own start.
    const second = foldOf(picks, ids.replay(), drawn);
    const { startHour, weather, startWeatherSet } = startValues(drawn.opening, overview);

    const state: PlaythroughState = {
      ...emptyPlaythrough(),
      ...openingSlices(second),
      characterData: picks.avatar ?? null,
      logEntries,
      seededOwnerIds: openingSeededOwners([...playEntities, ...libraryOf(first)], personaPick.ref),
      playedLibraryPersonaIds: withPlayedLibraryPersonas([], personaPick.ref),
      personaRef: personaPick.ref,
      currentLocation: place?.location ?? null,
      playerStartLocationId: startId,
      entityPositions: startBook.positions,
      uniqueStates: startBook.uniques,
      genericStates: startBook.generics,
      entityHides: startBook.hides,
      openingPlacement: placementOf(startBook),
      discoveredEntities: picked.map((entity) => ({ entity, locationId: startId, sourceTurnId: INITIAL_SOURCE_TURN_ID })),
      runtimeDictionaries,
      worldOptionValues: picks.options,
      drawnOpening: drawnOpeningKey(drawn),
      playthroughSeed: randomUUID(),
      startHour,
      weather,
    };
    /** The opening's text under the session's `openingRolls`. */
    const openingText = (openingRolls: PlaceholderRolls) => resolveOpening(drawn.opening.text, {
      extraPins: openingPins, persona: drawnPersona, rolls: openingRolls, libraryAdditions: [...picked, ...libraryBooks], owner: drawnOwner,
    });
    return { state, ids, drawn, startId, persona: personaPick.libraryEntity ?? null, picked, libraryBooks, startWeatherSet, openingText };
  };

  const start = (picks: NewGamePicks) => {
    const { state, ids, drawn, startId, persona, picked, libraryBooks, startWeatherSet, openingText } = build(filledPicks(picks));

    // From here nothing awaits, so no reader sees part of a start. The dots rebase first: the started state is their baseline.
    port.rebaseDots();
    port.endPassSession();
    playStore.replace(state);
    // Drawn now, so page one reads the Wildcard values every later turn reads.
    const { placeholderSession } = play.read();
    placeholderSession.setPersona(persona);
    const openingRolls = placeholderSession.setLibraryAdditions(picked, libraryBooks);
    run.newGameStart.current = { picks, ids };
    run.newPlaythrough.current = true;
    run.entityOffer.current = NO_ENTITY_OFFER;
    run.openingSession.current = {
      ...newOpeningSession(), drawn: { opening: drawn.opening, ownerId: drawn.ownerId }, shown: drawn.shown, startLocationId: startId ?? null,
    };
    viewStore.set('selectedEntityId', undefined);
    viewStore.set('entityImageIndex', {});
    viewStore.set('locationImageIndex', {});
    port.setStartWeatherSet(startWeatherSet);
    port.clearWeatherChange();

    // An Opening Narration is page one: the game starts on it at once, with the box left empty.
    const text = openingText(openingRolls);
    if (drawn.opening.kind === 'narration') port.sendAfterRender(OPENING_STAND_IN, { writtenNarration: text });
    else viewStore.set('playerInput', text);
  };

  const settleStart = (drawn: DrawnOpening) => {
    const started = run.newGameStart.current;
    if (started) writeOpeningSlices(playStore, openingSlices(foldOf(filledPicks(started.picks), started.ids.replay(), drawn)));
  };

  return { start, settleStart };
};
