import { i18n } from '@/i18n/instance';
import { customPersonaEntity } from '@/lib/blueprints';
import { libraryBooksInPlay } from '@/lib/dictionarySelection';
import { drawnOpeningKey, resolveDrawnOpening, sameOpeningKey } from '@/lib/drawnOpening';
import { NO_ENTITY_OFFER } from '@/lib/entityFollowing';
import { positionsIn } from '@/lib/entityPlaces';
import { positionedCast } from '@/lib/entityPresence';
import type { GameViewStore } from '@/lib/gameViewState';
import { gatePick } from '@/lib/inPlayGates';
import { playedEntityIdOf, startLocationIdsOpen, startRoutinePick } from '@/lib/inPlayWorld';
import { libraryPlaceholderSet } from '@/lib/libraryPlaceholders';
import { drawNewGameOpening, newGamePool, readsDrawnOpening, rowPasses, startsByRead, switchedOff } from '@/lib/newGameOpening';
import type { NewGamePicks } from '@/lib/newGamePicks';
import { heldDefaults, playerSwitches, type PlayerSwitch } from '@/lib/openingSwitches';
import { openingPlacesOf, placementOf } from '@/lib/openingPlacement';
import { applyResolvedStart, drawPoolEntry, drawUnseenOpening, openingOwner, startMinute, startRead, startValues, type DrawnOpening, type PoolEntry } from '@/lib/openings';
import { idLog, openingFold, replayIds, openingSlices, type OpeningFold } from '@/lib/openingState';
import { activeOwnedTraitIds, ownerPins, playedEntityId } from '@/lib/ownedTraitsInPlay';
import { withPlayedLibraryPersonas } from '@/lib/ownedTraitState';
import type { PersonaPick } from '@/lib/persona';
import { openingSeededOwners } from '@/lib/personaHandOver';
import { firstDefaults, keptPersonaSlices, newlyPlayed, seatPersonaStarts, type PlayedBefore } from '@/lib/personaStarts';
import { appendLogEntry } from '@/lib/playLog';
import { pinBlueprintsFrom } from '@/lib/playPins';
import { gateCastOf, inPlayGateOf, traitEntitiesOf, type PlayReads } from '@/lib/playReads';
import { emptyPlaythrough, type PlaythroughState, type PlaythroughStore } from '@/lib/playthroughState';
import { writeOpeningSlices } from '@/lib/playthroughWrites';
import { INITIAL_SOURCE_TURN_ID, pickedAtStart } from '@/lib/runtimeCharacters';
import { stateBeforePageOne, stateSlicesOf } from '@/lib/saveCodec';
import { scoped } from '@/lib/scope';
import { startingLocationIn } from '@/lib/startingLocation';
import { startPlacement } from '@/lib/startPlacement';
import { activeTraits, startingTraitLog } from '@/lib/traitRuntime';
import { pageOneLocationId } from '@/lib/turnDigest';
import { OPENING_STAND_IN } from '@/lib/turnPipeline/turnPasses';
import { randomUUID } from '@/lib/uuid';
import { NO_WORLD_OPTION_VALUES } from '@/lib/worldOptions';
import type { Entity, GameLocation, LogEntry, OpeningSetup, PersonaRef, PlaceholderRolls } from '@/types';
import type { FamilyShape } from './familyShape';
import { heldPersonaPick } from './libraryPersona';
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
  /** Draws page one's next unseen Opening as `persona`, null when its entity is gone, and writes nothing until its
   *  `start` runs. */
  redraw: (persona: PersonaPick | null) => OpeningRedraw;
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

/** The Opening pool of a game in progress, and what drawing one of its rows gives. */
interface JudgedPool {
  pool: PoolEntry[];
  /** The row's text, and the writes it needs beyond the Drawn Opening, its time and its weather. */
  drawing: (drawn: DrawnOpening) => { text: string; write: () => void };
}

/** The family over both stores. The play context supplies the world and the placeholder session. */
export const newGameActionsOver = ({ playStore, viewStore, play, run, random, port }: NewGameActionsDeps): NewGameActions => {
  /** The play reads over the store as it stands. */
  const readsNow = () => playReadsFrom(playStore.getSnapshot(), play, run);

  const foldOf = (
    picks: StartPicks, newId: () => string, drawn?: Pick<DrawnOpening, 'opening' | 'ownerId' | 'locationId'>,
    switches?: readonly PlayerSwitch[], playedBefore?: PlayedBefore | null,
  ): OpeningFold => {
    const world = play.read().gameData.getWorldData();
    const persona = { ...(picks.persona ?? noPersona), characters: picks.characters };
    return openingFold(
      world, { traits: picks.traits, owned: picks.ownedTraits, options: picks.options }, persona,
      newId, drawn?.opening, drawn && drawnOpeningKey(drawn), switches,
      playedBefore ? (instances, mint) => seatPersonaStarts(instances, playedBefore, { ...world, optionValues: picks.options }, persona.ref, mint) : undefined,
    );
  };

  /** `authored` as the location play stands in, its names resolved under `at`. */
  const placeOf = (authored: GameLocation, at: PlayReads): StartPlace => {
    const resolved = at.places().locations.find((l) => l.id === authored.id);
    return { location: resolved ?? { ...authored, name: at.resolvers().resolvePH(authored.name) }, authored };
  };

  /** The chosen start, else a random one, past the locations the gates turn off or lock (Q12). */
  const startPlaceOf = (picks: StartPicks, at: PlayReads, fold: OpeningFold): StartPlace | null => {
    const { gameData } = play.read();
    const authoredLocations = gameData.locations;
    const open = startLocationIdsOpen(
      gameData.getWorldData(), playedEntityIdOf(picks.persona?.ref, gameData.playEntities), picks.options,
      scoped(picks.traits, picks.ownedTraits), libraryOf(fold),
    );
    const authored = startingLocationIn(authoredLocations, (id) => open.has(id), picks.locationId, random);
    return authored ? placeOf(authored, at) : null;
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
   * one fold, and every fold replays the ids of `first`. Every place roll comes from `seed`.
   */
  const startsUnder = (
    picks: StartPicks, at: PlayReads, ids: ReturnType<typeof idLog>, first: OpeningFold, place: StartPlace | null, seed: string,
    switches?: readonly PlayerSwitch[], playedBefore?: PlayedBefore | null,
  ) => {
    const { gameData } = play.read();
    const { playEntities, worldOverview: overview } = gameData;
    const startId = place?.location.id;
    const personaRef = picks.persona?.ref ?? noPersona.ref;
    const conditioned = readsDrawnOpening([gameData.getWorldData(), picks.characters, picks.persona?.libraryEntity]);
    const source = { entities: playEntities, locations: gameData.locations, connections: gameData.connections, others: picks.characters };
    // Taken before the replace: page one resolves over these reads, the opening pins laid on top.
    const { resolveOpening } = at.resolvers();

    return startsByRead(overview, conditioned, (row, isDefault) => {
      const fold = isDefault ? first : foldOf(picks, ids.replay(), row, switches, playedBefore);
      const off = switchedOff(source, personaRef, fold.gate);
      const now = startMinute(row?.opening, overview);
      /** The cast's places with the player at `playerAt`. Every authored entity is placed; Routine gates read the fold. */
      const placedFor = (playerAt: string | undefined) => startPlacement({
        seed, entities: playEntities, locations: gameData.locations, connections: gameData.connections, personaRef,
        offLocationIds: off.offLocationIds, pick: gatePick(fold.gate), now, playerStart: startId, playerAt,
      });
      // A row is judged with the player at the starting location.
      const book = placedFor(startId);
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
      return { fold, placedFor, ...off, placesOf: positionsIn(book), written };
    });
  };

  /** The whole start over the stores as they stand, with nothing written. */
  const build = (picks: StartPicks) => {
    const seed = randomUUID();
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

    const startUnder = startsUnder(picks, at, ids, first, place, seed);
    // The whole world, since the cast in the reads has no persona yet.
    const { persona: drawnPersona, draw: drawn, owner: drawnOwner } = drawNewGameOpening({
      pick: personaPick, worldEntities: playEntities, overview, locations, startingLocationId: startId, picked,
      passes: rowPasses({ worldEntities: playEntities, picked, startingLocationId: startId }, startUnder),
      random,
    });
    const { fold, placedFor, written } = startUnder(drawn);
    const book = placedFor(startId);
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
      playthroughSeed: seed,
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

  /** A drawn row's text under `at`, with its owning entity as the Entity Name. */
  const resolveDrawn = (drawn: DrawnOpening, at: PlayReads): string => {
    const { entities, persona, traitEntities } = at.cast();
    return at.resolvers().resolveOpening(drawn.opening.text, {
      owner: openingOwner(drawn.ownerId, [...entities, ...pickedAtStart(at.discovered()), ...play.read().gameData.playEntities], persona, customPersonaEntity(traitEntities)),
    });
  };

  /** The reads the game was started over: no state yet, and `persona` with `characters` as the placeholder owners. */
  const readsAsStarted = (persona: Entity | null, characters: readonly Entity[]) => playReadsFrom(emptyPlaythrough(), play, run, {
    libraryPersona: persona,
    session: {
      placeholders: libraryPlaceholderSet(play.read().playWorld.placeholders, [persona, ...characters]),
      rolls: play.read().playSession.rolls,
    },
  });

  /** The rows a game in progress draws from: each owner judged by `under`, at the starting location. */
  const poolOf = (pick: PersonaPick, startingLocationId: string | undefined, picked: Entity[], under: Parameters<typeof rowPasses>[1]) => {
    const { playEntities, worldOverview: overview, locations } = play.read().gameData;
    return newGamePool({
      pick, worldEntities: playEntities, overview, locations, startingLocationId, picked,
      passes: rowPasses({ worldEntities: playEntities, picked, startingLocationId }, under),
    });
  };

  /** What the player switched before the first send: `before` against the start under the Opening drawn then, or under
   *  none when that Opening is gone. `picks` must hold the defaults a switched-to persona started with. */
  const switchesBefore = (picks: StartPicks, ids: ReturnType<typeof idLog>, before: Readonly<PlaythroughState>): PlayerSwitch[] => {
    const { gameData } = play.read();
    const resolved = resolveDrawnOpening(before.drawnOpening, {
      overview: gameData.worldOverview, locations: gameData.locations,
      entities: [...gameData.playEntities, ...picks.characters, ...(picks.persona?.libraryEntity ? [picks.persona.libraryEntity] : [])],
    });
    const drawn = resolved ? { opening: resolved.opening, ownerId: resolved.key.ownerId, locationId: resolved.key.locationId } : undefined;
    return playerSwitches(
      { ...before, traits: before.globalTraits },
      foldOf(picks, ids.replay(), drawn, undefined, before).traitState,
    );
  };

  /** The pool of a start that recorded its `setup`: each row judged by the start under it, played as `persona` over
   *  `source`. `before` is that state from before page one, null until a send has recorded it. */
  const setupPool = (
    setup: OpeningSetup, persona: PersonaPick, source: Readonly<PlaythroughState>, before: Readonly<PlaythroughState> | null,
  ): JudgedPool => {
    const { gameData } = play.read();
    const { locations } = gameData;
    const setupPicks = filledPicks({
      traits: setup.traits, ownedTraits: setup.ownedTraits, options: source.worldOptionValues,
      characters: pickedAtStart(source.discoveredEntities), persona,
    });
    const at = readsAsStarted(persona.libraryEntity ?? null, setupPicks.characters);
    const ids = idLog(replayIds(setup.mintedIds));
    let first = foldOf(setupPicks, ids.newId, undefined, undefined, before);
    const fresh = before ? newlyPlayed(before, gameData.playEntities, persona.ref) : [];
    const defaults = before
      ? { ...firstDefaults(before, fresh, first.gate), ...heldDefaults(before, setup.ownedTraits, first.state.ownerTraits.world) }
      : {};
    const picks = { ...setupPicks, ownedTraits: { ...setup.ownedTraits, ...defaults } };
    if (Object.keys(defaults).length) first = foldOf(picks, ids.replay(), undefined, undefined, before);
    const switches = before ? switchesBefore(picks, ids, before) : [];
    if (switches.length) first = foldOf(picks, ids.replay(), undefined, switches, before);
    const startId = source.playerStartLocationId;
    const authored = locations.find((l) => l.id === startId);
    const place = authored ? placeOf(authored, at) : null;
    const picked = place ? picks.characters : [];
    const startUnder = startsUnder(picks, at, ids, first, place, playStore.get('playthroughSeed') ?? '', switches, before);
    const { persona: resolved, cast, customPersona, pool } = poolOf(persona, startId, picked, startUnder);
    const drawing = (drawn: DrawnOpening) => {
      const { fold, placedFor, written } = startUnder(drawn);
      const { logEntries, text } = written();
      const books = libraryBooksInPlay(source.runtimeDictionaries ?? gameData.dictionaries, gameData.dictionaries);
      return {
        text: text(drawn, {
          persona: resolved, rolls: play.read().playSession.rolls, libraryAdditions: [...picked, ...books],
          owner: openingOwner(drawn.ownerId, [...cast, ...picked], resolved, customPersona),
        }),
        write: () => {
          if (!before) writeOpeningSlices(playStore, openingSlices(fold));
          else {
            const kept = keptPersonaSlices(openingSlices(fold), before, gameData.playEntities, persona.ref);
            writeOpeningSlices(playStore, { ...openingSlices(fold), ...kept });
            if (fresh.length) playStore.set('seededOwnerIds', [...before.seededOwnerIds ?? [], ...fresh]);
          }
          // Placed from nothing, with the player where they are now. The player's Hides stay.
          const book = placedFor(source.currentLocation?.id ?? startId);
          playStore.set('entityPositions', book.positions);
          playStore.set('uniqueStates', book.uniques);
          playStore.set('genericStates', book.generics);
          playStore.set('openingPlacement', placementOf(book));
          // The start's own lines give way; a line that came after them stays.
          playStore.set('logEntries', (prior) => [...logEntries, ...prior.slice(setup.startLogLines)]);
          if (logEntries.length !== setup.startLogLines) {
            playStore.set('openingRecord', (record) => ({ ...record, setup: { ...setup, startLogLines: logEntries.length } }));
          }
        },
      };
    };
    return { pool, drawing };
  };

  /** The pool of a game whose start cannot be built again, so nothing settles: each row is judged over `source` as it
   *  stands, under the row's own Time, Weather and Drawn Opening. */
  const statePool = (persona: PersonaPick | null, ref: PersonaRef, source: Readonly<PlaythroughState>): JudgedPool => {
    const { gameData, playWorld } = play.read();
    const { playEntities, worldOverview: overview, locations, connections, traits, traitGroups, stats, statGroups, options } = gameData;
    const libraryEntity = persona?.libraryEntity ?? null;
    const picked = pickedAtStart(source.discoveredEntities);
    const at = playReadsFrom({ ...source, personaRef: ref }, play, run, { libraryPersona: libraryEntity });
    const startId = source.playerStartLocationId ?? run.openingSession.current.startLocationId
      ?? pageOneLocationId(playStore.get('fullMessageHistory'));
    const { library, others } = gateCastOf(playWorld, libraryEntity, source.discoveredEntities);
    const { codeEntities } = at.cast();
    const placesOf = openingPlacesOf(source.openingPlacement, positionedCast(playEntities, ref), at.places(), startId ?? undefined, startRoutinePick(
      { entities: playEntities, locations, connections, traits, traitGroups, stats, statGroups, options, worldOverview: overview },
      playedEntityId(ref), source.worldOptionValues,
      scoped(at.activeTraits().map((t) => t.id), activeOwnedTraitIds(source.ownedTraits)),
      codeEntities.library,
    ));
    const conditioned = readsDrawnOpening([gameData.getWorldData(), picked, libraryEntity]);
    const under = startsByRead(overview, conditioned, (row) => {
      const { daypart, weather } = startRead(row?.opening, overview);
      const gate = inPlayGateOf({ ...source, weather }, daypart, ref, row ? drawnOpeningKey(row) : null, playWorld, { library, others });
      return { ...switchedOff({ entities: playEntities, locations, connections, others }, ref, gate), placesOf };
    });
    const { pool } = poolOf(persona ?? { ref }, startId, picked, under);
    return { pool, drawing: (drawn) => ({ text: resolveDrawn(drawn, at), write: () => {} }) };
  };

  /** The pool a game in progress draws from, played as `persona`, null when its entity is gone. A recorded setup is
   *  built again; without one, or without a persona, the state itself is read. */
  const poolAs = (persona: PersonaPick | null): JudgedPool => {
    const live = playStore.getSnapshot();
    const { setup, before } = live.openingRecord;
    const beforeState = setup ? stateBeforePageOne(live) : null;
    const source = beforeState ? { ...live, ...stateSlicesOf(beforeState, play.read().gameData.locations) } : live;
    if (setup && persona) return setupPool(setup, persona, source, beforeState ? source : null);
    const ref = (beforeState ? before?.persona : live.personaRef) ?? noPersona.ref;
    return statePool(persona, persona?.ref ?? ref, source);
  };

  /** The persona the cue's pool reads: the one page one was sent as while play holds it, else the current one. */
  const cuePersona = (): PersonaPick | null => {
    const { openingRecord: { setup, before }, personaRef } = playStore.getSnapshot();
    const sentAs = setup && before ? heldPersonaPick(play, before.persona ?? undefined) : undefined;
    return sentAs ?? heldPersonaPick(play, personaRef) ?? null;
  };

  // An Opening Narration is page one, never a directive to the narrator, so a session that drew one reads
  // an action row here.
  const openingCue = (): DrawnOpening => {
    const session = run.openingSession.current;
    if (session.drawn?.opening.kind === 'action') return session.drawn;
    return (session.cue ??= drawPoolEntry(poolAs(cuePersona()).pool.filter((row) => row.opening.kind === 'action'), random));
  };
  const cue = () => resolveDrawn(openingCue(), readsNow());

  const redraw = (persona: PersonaPick | null): OpeningRedraw => {
    const session = run.openingSession.current;
    const { pool, drawing } = poolAs(persona);
    const drawn = drawUnseenOpening(pool, session.shown, random);
    const { text, write } = drawing(drawn);
    const narration = drawn.opening.kind === 'narration';
    return {
      narration,
      // Page one's own Opening with no other row to draw, whatever it would read now (story 26).
      keepsPageOne: narration && pool.length === 1 && sameOpeningKey(playStore.get('drawnOpening'), drawnOpeningKey(drawn)),
      text,
      start: (action) => {
        run.openingSession.current = { ...session, drawn: { opening: drawn.opening, ownerId: drawn.ownerId }, shown: drawn.shown };
        const key = drawnOpeningKey(drawn);
        playStore.set('drawnOpening', (prior) => (sameOpeningKey(prior, key) ? prior : key));
        // The new row's time and weather, or none: the restore may hold what the pass read for the old page one.
        applyResolvedStart(drawn.opening, play.read().gameData.worldOverview, {
          setStartHour: playStore.setters.startHour, setWeather: playStore.setters.weather, setStartWeatherSet: port.setStartWeatherSet,
        });
        port.clearWeatherChange();
        write();
        // History holds the stand-in, so the player's own edit of this same Opening comes back from run control. A save
        // from before the stand-in kept the real text in history, and its first redraw keeps it.
        const sameRow = session.drawn?.opening === drawn.opening;
        return session.drawn === null && action !== OPENING_STAND_IN ? action : (sameRow && run.openingAction.current) || text;
      },
    };
  };

  return { start, redraw, cue };
};
