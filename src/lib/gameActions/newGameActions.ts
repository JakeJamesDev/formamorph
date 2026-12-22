import { i18n } from '@/i18n/instance';
import { customPersonaEntity } from '@/lib/blueprints';
import { libraryBooksInPlay } from '@/lib/dictionarySelection';
import { drawnOpeningKey, sameOpeningKey } from '@/lib/drawnOpening';
import { NO_ENTITY_OFFER } from '@/lib/entityFollowing';
import { castCourses } from '@/lib/entityKind';
import { positionsIn } from '@/lib/entityPlaces';
import { positionedCast } from '@/lib/entityPresence';
import { storyMinute } from '@/lib/gameClock';
import type { GameViewStore } from '@/lib/gameViewState';
import { gatePick } from '@/lib/inPlayGates';
import { playedEntityIdOf, startLocationIdsOpen, startRoutinePick } from '@/lib/inPlayWorld';
import { drawNewGameOpening, readsDrawnOpening, rowPasses, startsByRead, switchedOff } from '@/lib/newGameOpening';
import type { NewGamePicks } from '@/lib/newGamePicks';
import { openingPlacesOf, placementOf } from '@/lib/openingPlacement';
import { applyResolvedStart, drawPoolEntry, drawUnseenOpening, openingOwner, openingPool, startValues, type DrawnOpening } from '@/lib/openings';
import { idLog, openingFold, replayIds, openingSlices, type OpeningFold } from '@/lib/openingState';
import { activeOwnedTraitIds, ownerPins } from '@/lib/ownedTraitsInPlay';
import { withPlayedLibraryPersonas } from '@/lib/ownedTraitState';
import type { PersonaPick } from '@/lib/persona';
import { openingSeededOwners } from '@/lib/personaHandOver';
import { appendLogEntry } from '@/lib/playLog';
import { pinBlueprintsFrom } from '@/lib/playPins';
import { traitEntitiesOf, type PlayReads } from '@/lib/playReads';
import { emptyPlaythrough, type PlaythroughState, type PlaythroughStore } from '@/lib/playthroughState';
import { writeOpeningSlices } from '@/lib/playthroughWrites';
import { EMPTY_BOOK } from '@/lib/positionEngine';
import { placeAll, positionWorld } from '@/lib/positionPlay';
import { INITIAL_SOURCE_TURN_ID, pickedAtStart } from '@/lib/runtimeCharacters';
import { scoped } from '@/lib/scope';
import { startingLocationIn } from '@/lib/startingLocation';
import { activeTraits, startingTraitLog } from '@/lib/traitRuntime';
import { pageOneLocationId } from '@/lib/turnDigest';
import { OPENING_STAND_IN } from '@/lib/turnPipeline/turnPasses';
import { randomUUID } from '@/lib/uuid';
import { NO_WORLD_OPTION_VALUES } from '@/lib/worldOptions';
import type { Entity, GameLocation, LogEntry, OpeningSetup, PlaceholderRolls } from '@/types';
import type { FamilyShape } from './familyShape';
import type { PlayContext } from './playContext';
import { playReadsFrom } from './playReadsFrom';
import { newOpeningSession, type RunControl } from './runControl';
import type { SendOptions } from './turnActions';
import type { OpeningRedraw } from './turnRerollActions';

/** New Game Actions: how a playthrough opens, and how page one draws again. */
export interface NewGameActions {
  /** Starts a new game on `picks`, in place of whatever the stores hold. A start that throws before it has the whole
   *  state changes nothing. */
  start: (picks: NewGamePicks) => void;
  /** Draws page one's next unseen Opening from the game as it stands, and writes nothing until its `start` runs. */
  redraw: () => OpeningRedraw;
  /** The resolved Opening Action that the stand-in in the history stands for. With none on screen it draws one and keeps
   *  it for the session. */
  cue: () => string;
}

export const NEW_GAME_SHAPE: FamilyShape<NewGameActions> = { start: true, redraw: true, cue: true };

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
  /** The play reads over the store as it stands. */
  const readsNow = () => playReadsFrom(playStore.getSnapshot(), play, run);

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

  /** The pins the game opens under: the traits `fold` leaves on, the starting location and the stats' bands. `cast` is
   *  the world entities the fold leaves on. */
  const openingPinsOf = (picks: StartPicks, at: PlayReads, fold: OpeningFold, place: StartPlace | null, cast: Entity[]) => {
    const { gameData, placeholderSession } = play.read();
    return ownerPins({
      world: { traits: gameData.traits, traitGroups: at.names().traitGroups(gameData.traitGroups), entities: cast },
      persona: picks.persona?.ref,
      library: libraryOf(fold),
      globalTraits: activeTraits(fold.traitState.traits, fold.traitState.disabledTraitIds),
      owned: activeOwnedTraitIds(fold.traitState.ownedTraits ?? {}),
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
  const startLogOf = (at: PlayReads, fold: OpeningFold, place: StartPlace | null, openingPins: Record<string, string>, cast: Entity[]): LogEntry[] => {
    const { resolvePH, resolveTraitText, resolveWith } = at.resolvers();
    const owners = [...cast, ...libraryOf(fold)];
    const ownerOf = (id: string | null) => owners.find((e) => e.id === id) ?? null;
    const lines = [
      ...fold.startingTraits.flatMap(({ trait, ownerId }) => startingTraitLog([trait], (t) => resolveTraitText(t, t.name, ownerOf(ownerId)))),
      ...fold.itemEffects.log.map(resolvePH),
      ...(place ? [i18n.t(($) => $.play.gameView.log.startingIn, { location: resolveWith(openingPins, place.authored.name) })] : []),
    ];
    return lines.reduce<LogEntry[]>((entries, line) => appendLogEntry(entries, line, 0, 'world'), []);
  };

  /**
   * The start under a row: the opening fold, the cast's places, the opening pins, the text and the log lines, all from
   * that row's Time, Weather and Drawn Opening. Absent a row, the world's defaults. Rows that read the same start share
   * one fold, and every fold replays the ids of `first`.
   */
  const startsUnder = (picks: StartPicks, at: PlayReads, ids: ReturnType<typeof idLog>, first: OpeningFold, place: StartPlace | null) => {
    const { gameData } = play.read();
    const { playEntities, worldOverview: overview } = gameData;
    const startId = place?.location.id;
    const { locations, connections } = at.places();
    const personaRef = picks.persona?.ref ?? noPersona.ref;
    const conditioned = readsDrawnOpening([gameData.getWorldData(), picks.characters, picks.persona?.libraryEntity]);
    const source = { entities: playEntities, locations: gameData.locations, connections: gameData.connections, others: picks.characters };
    // Taken before the replace: page one resolves over these reads, the opening pins laid on top.
    const { resolveOpening } = at.resolvers();

    return startsByRead(overview, conditioned, (row, isDefault) => {
      const fold = isDefault ? first : foldOf(picks, ids.replay(), row);
      const off = switchedOff(source, personaRef, fold.gate);
      // Every authored entity rolls its Start; Routine gates read the fold (Q12).
      const book = placeAll(EMPTY_BOOK, positionWorld(
        castCourses(positionedCast(playEntities, personaRef), [], gatePick(fold.gate)), storyMinute(0), startId,
        locations, connections, random, startId,
      ));
      /** What a row is written with, read only for the drawn one. */
      const written = () => {
        const cast = traitEntitiesOf(
          playEntities.filter((e) => !off.offEntityIds.has(e.id)), personaRef, picks.persona?.libraryEntity?.name, at.names().ownedTraits,
        );
        const openingPins = openingPinsOf(picks, at, fold, place, cast);
        return {
          logEntries: startLogOf(at, fold, place, openingPins, cast),
          /** `drawn`'s text under the session's `rolls`. */
          text: (drawn: DrawnOpening, over: Omit<NonNullable<Parameters<typeof resolveOpening>[1]>, 'extraPins'>) =>
            resolveOpening(drawn.opening.text, { ...over, extraPins: openingPins }),
        };
      };
      return { fold, book, ...off, placesOf: positionsIn(book), written };
    });
  };

  /** The whole start over the stores as they stand, with nothing written. */
  const build = (picks: StartPicks) => {
    const at = readsNow();
    const { gameData } = play.read();
    const { worldOverview: overview, playEntities } = gameData;
    const { locations } = gameData;

    const ids = idLog();
    const first = foldOf(picks, ids.newId);
    const place = startPlaceOf(picks, at, first);
    const startId = place?.location.id;

    // A new game always holds a reference: absence means a save from before personas.
    const personaPick = picks.persona ?? noPersona;
    // The entry-step characters stand in the starting location, so a world with none takes none.
    const picked = place ? picks.characters : [];
    const runtimeDictionaries = picks.dictionaries ?? gameData.dictionaries;
    const libraryBooks = libraryBooksInPlay(runtimeDictionaries, gameData.dictionaries);

    const startUnder = startsUnder(picks, at, ids, first, place);
    // The whole world, since the cast in the reads has no persona yet.
    const { persona: drawnPersona, draw: drawn, owner: drawnOwner } = drawNewGameOpening({
      pick: personaPick, worldEntities: playEntities, overview, locations, startingLocationId: startId, picked,
      passes: rowPasses({ worldEntities: playEntities, picked, startingLocationId: startId }, startUnder),
      random,
    });
    const { fold, book, written } = startUnder(drawn);
    const { logEntries, text } = written();
    const { startHour, weather, startWeatherSet } = startValues(drawn.opening, overview);

    const state: PlaythroughState = {
      ...emptyPlaythrough(),
      ...openingSlices(fold),
      characterData: picks.avatar ?? null,
      logEntries,
      seededOwnerIds: openingSeededOwners([...playEntities, ...libraryOf(first)], personaPick.ref),
      playedLibraryPersonaIds: withPlayedLibraryPersonas([], personaPick.ref),
      personaRef: personaPick.ref,
      currentLocation: place?.location ?? null,
      playerStartLocationId: startId,
      entityPositions: book.positions,
      uniqueStates: book.uniques,
      genericStates: book.generics,
      entityHides: book.hides,
      openingPlacement: placementOf(book),
      discoveredEntities: picked.map((entity) => ({ entity, locationId: startId, sourceTurnId: INITIAL_SOURCE_TURN_ID })),
      runtimeDictionaries,
      worldOptionValues: picks.options,
      drawnOpening: drawnOpeningKey(drawn),
      playthroughSeed: randomUUID(),
      startHour,
      weather,
    };
    /** The opening's text under the session's `openingRolls`. */
    const openingText = (openingRolls: PlaceholderRolls) =>
      text(drawn, { persona: drawnPersona, rolls: openingRolls, libraryAdditions: [...picked, ...libraryBooks], owner: drawnOwner });
    return { state, ids, drawn, startId, persona: personaPick.libraryEntity ?? null, picked, libraryBooks, startWeatherSet, openingText };
  };

  const start = (picks: NewGamePicks) => {
    const filled = filledPicks(picks);
    const { state, ids, drawn, startId, persona, picked, libraryBooks, startWeatherSet, openingText } = build(filled);
    const setup: OpeningSetup = {
      traits: filled.traits, ownedTraits: filled.ownedTraits, options: filled.options, mintedIds: ids.minted(), startLogLines: state.logEntries.length,
    };

    // From here nothing awaits, so no reader sees part of a start. The dots rebase first: the started state is their baseline.
    port.rebaseDots();
    port.endPassSession();
    playStore.replace({ ...state, openingRecord: { setup } });
    // Drawn now, so page one reads the Wildcard values every later turn reads.
    const { placeholderSession } = play.read();
    placeholderSession.setPersona(persona);
    const openingRolls = placeholderSession.setLibraryAdditions(picked, libraryBooks);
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

  /** The rows a redraw and the cue draw from. Unlike the start's pool, it reads the setup, which a loaded save holds too. */
  const sessionPool = (at: PlayReads) => {
    const { worldOverview, playEntities, locations: authoredLocations, connections: authoredConnections, traits, traitGroups, stats, statGroups, options } = play.read().gameData;
    const { personaRef, openingPlacement, worldOptionValues, ownedTraits, fullMessageHistory } = playStore.getSnapshot();
    const { entities, persona, traitEntities, codeEntities } = at.cast();
    const { locations, connections } = at.places();
    const discoveredInPlay = at.discovered();
    const startingLocationId = run.openingSession.current.startLocationId ?? pageOneLocationId(fullMessageHistory);
    return openingPool({
      overview: worldOverview,
      entities,
      locations,
      startingLocationId,
      placesOf: openingPlacesOf(openingPlacement, entities, { locations, connections }, startingLocationId, startRoutinePick(
        { entities: playEntities, locations: authoredLocations, connections: authoredConnections, traits, traitGroups, stats, statGroups, options, worldOverview },
        personaRef?.source === 'world' || personaRef?.source === 'library' ? personaRef.entityId : null, worldOptionValues,
        scoped(at.activeTraits().map((t) => t.id), activeOwnedTraitIds(ownedTraits)),
        codeEntities.library,
      )),
      picked: pickedAtStart(discoveredInPlay),
      persona,
      // The Custom Persona entity carrying the player's entry, so a Self row it owns names the player.
      customPersona: customPersonaEntity(traitEntities),
    });
  };

  /** A drawn row's text under `at`, with its owning entity as the Entity Name. */
  const resolveDrawn = (drawn: DrawnOpening, at: PlayReads): string => {
    const { entities, persona, traitEntities } = at.cast();
    return at.resolvers().resolveOpening(drawn.opening.text, {
      owner: openingOwner(drawn.ownerId, [...entities, ...pickedAtStart(at.discovered())], persona, customPersonaEntity(traitEntities)),
    });
  };

  // An Opening Narration is page one, never a directive to the narrator, so a session that drew one reads
  // an action row here.
  const openingCue = (at: PlayReads): DrawnOpening => {
    const session = run.openingSession.current;
    if (session.drawn?.opening.kind === 'action') return session.drawn;
    return (session.cue ??= drawPoolEntry(sessionPool(at).filter((row) => row.opening.kind === 'action'), random));
  };
  const cue = () => {
    const at = readsNow();
    return resolveDrawn(openingCue(at), at);
  };

  /** Settles the recorded setup again under `drawn`, played as `persona`, with the ids the start minted. A save that
   *  recorded no setup keeps its own state, and so does one whose persona has left the library. */
  const settleAgain = (drawn: DrawnOpening, persona: PersonaPick | null) => {
    const { openingRecord: { setup }, discoveredEntities } = playStore.getSnapshot();
    if (!setup || !persona) return;
    // From the store, not the reads: a character whose gate is off now still started with its stats.
    const picks = filledPicks({ traits: setup.traits, ownedTraits: setup.ownedTraits, options: setup.options, characters: pickedAtStart(discoveredEntities), persona });
    writeOpeningSlices(playStore, openingSlices(foldOf(picks, replayIds(setup.mintedIds), drawn)));
  };

  const redraw = (): OpeningRedraw => {
    const at = readsNow();
    const session = run.openingSession.current;
    const drawn = drawUnseenOpening(sessionPool(at), session.shown, random);
    const text = resolveDrawn(drawn, at);
    return {
      narration: drawn.opening.kind === 'narration',
      text,
      start: (action, persona) => {
        run.openingSession.current = { ...session, drawn: { opening: drawn.opening, ownerId: drawn.ownerId }, shown: drawn.shown };
        const key = drawnOpeningKey(drawn);
        playStore.set('drawnOpening', (prior) => (sameOpeningKey(prior, key) ? prior : key));
        // The new row's time and weather, or none: the restore may hold what the pass read for the old page one.
        applyResolvedStart(drawn.opening, play.read().gameData.worldOverview, {
          setStartHour: playStore.setters.startHour, setWeather: playStore.setters.weather, setStartWeatherSet: port.setStartWeatherSet,
        });
        port.clearWeatherChange();
        settleAgain(drawn, persona);
        // History holds the stand-in, so the player's own edit of this same Opening comes back from run control. A save
        // from before the stand-in kept the real text in history, and its first redraw keeps it.
        const sameRow = session.drawn?.opening === drawn.opening;
        return session.drawn === null && action !== OPENING_STAND_IN ? action : (sameRow && run.openingAction.current) || text;
      },
    };
  };

  return { start, redraw, cue };
};
