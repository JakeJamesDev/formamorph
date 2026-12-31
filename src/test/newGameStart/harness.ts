// The New Game Actions family over real stores and a recording port. Nothing here mounts anything.
import { trackRuntimeIds } from '@/lib/followerBook';
import { playWorldOfStored } from '@/lib/gameActions/crossWorldLoad';
import { parseSkills } from '@/lib/skills';
import { newGameActionsOver } from '@/lib/gameActions/newGameActions';
import { createPlayContext, type PlayInputs } from '@/lib/gameActions/playContext';
import { createRunControl } from '@/lib/gameActions/runControl';
import { createGameViewStore } from '@/lib/gameViewState';
import { libraryPlaceholderSet, primeLibraryRolls, type LibraryCarrier } from '@/lib/libraryPlaceholders';
import { createPlaythroughStore, emptyPlaythrough, type PlaythroughState } from '@/lib/playthroughState';
import { parseWorldTools } from '@/lib/tools/worldTools';
import { migrateWorld } from '@/lib/version';
import type { Dictionary, Entity, PlaceholderRolls, World } from '@/types';
import { viewValuesOf, type NewGameRecording } from './recording';

interface HostOptions {
  /** The family's random source. */
  random?: () => number;
  /** What the store holds before the start; empty by default, as a mounted game's is. */
  held?: PlaythroughState;
  /** The rolls the placeholder session holds before the start, as Enter World leaves them. */
  rolls?: PlaceholderRolls;
  /** Attaches the follower book, as the provider does. */
  followerBook?: boolean;
  /** The library content the placeholder session holds before the start, as a load leaves it. */
  library?: SessionLibrary;
}

/** The library persona, and the added characters with the library books. */
interface SessionLibrary { persona: Entity | null; additions: LibraryCarrier[] }

/** The placeholder session as the provider keeps it: a setter returns the rolls at once, and the session the play
 *  context reads shows them only after a render, which the host's `rendered` stands in for. */
function placeholderSessionOver(world: PlayInputs['playWorld'], before: PlaceholderRolls, library: SessionLibrary, effects: string[]) {
  let { persona, additions } = library;
  let rolls = before;
  const draw = (items: LibraryCarrier[]) => {
    rolls = primeLibraryRolls(libraryPlaceholderSet(world.placeholders, [persona, ...additions]), items, rolls);
    return rolls;
  };
  return {
    drawn: () => rolls,
    library: (): SessionLibrary => ({ persona, additions }),
    drawnSet: () => libraryPlaceholderSet(world.placeholders, [persona, ...additions]),
    placeholders: world.placeholders,
    rolls: before,
    /** A load hands the save's own rolls over. */
    setRolls: (next: PlaceholderRolls) => { rolls = next; },
    setPersona: (next: Entity | null) => {
      effects.push(`setPersona ${next?.id ?? 'none'}`);
      persona = next;
      return draw(next ? [next] : []);
    },
    setLibraryAdditions: (characters: readonly Entity[], books: readonly Dictionary[]) => {
      effects.push(`setLibraryAdditions ${[...characters, ...books].map((item) => item.id).join(' ')}`.trim());
      additions = [...characters, ...books];
      return draw(additions);
    },
  };
}

/** One unmounted game on `raw`. `effects` lists every write outside the stores, in order. */
export function newGameHost(raw: World, { random = () => 0.5, held = emptyPlaythrough(), rolls = {}, followerBook = false, library = { persona: null, additions: [] } }: HostOptions = {}) {
  const world = migrateWorld(structuredClone(raw));
  // The stored world's reader leaves the Skills out, as no load reads them; the turn does.
  const playWorld: PlayInputs['playWorld'] = { ...playWorldOfStored(world), skills: parseSkills(world.skills) };
  const playStore = createPlaythroughStore(held);
  if (followerBook) trackRuntimeIds(playStore);
  const viewStore = createGameViewStore();
  const run = createRunControl();
  const { play, set } = createPlayContext();
  const effects: string[] = [];
  const reads = { world: () => world };
  const placeholderSession = placeholderSessionOver(playWorld, rolls, library, effects);
  // The start reads the authored lists, which the play world holds under the same names.
  const rendered = () => set({
    gameData: {
      ...playWorld, worldOverview: world.worldOverview, worldScripts: world.scripts ?? [], worldTools: parseWorldTools(world.tools), entities: playWorld.playEntities,
      effects: world.effects ?? [], worldId: world.id, supporterCopy: null, getWorldData: () => reads.world(),
    },
    libraryPersona: { libraryPersona: placeholderSession.library().persona, personaPending: false },
    placeholderSession, playWorld, playSession: { placeholders: placeholderSession.drawnSet(), rolls: placeholderSession.drawn() },
    listRunner: null, listLanding: {}, passQueue: null, narrationVerbatimTurns: 1, characterMentions: false, sceneSwitches: { timeContext: false, aiClock: false, startWeatherSet: false },
  } as unknown as PlayInputs);
  rendered();
  let send: NewGameRecording['send'] = null;
  const newGame = newGameActionsOver({
    playStore, viewStore, play, run, random,
    port: {
      setStartWeatherSet: (authored) => { effects.push(`startWeatherSet ${authored}`); },
      clearWeatherChange: () => { effects.push('clearWeatherChange'); },
      rebaseDots: () => { effects.push('rebaseDots'); },
      endPassSession: () => { effects.push('endPassSession'); },
      sendAfterRender: (action, options) => {
        effects.push('sendAfterRender');
        send = { action, ...options };
      },
    },
  });
  return {
    world, playStore, viewStore, play, run, newGame, effects, reads, placeholderSession,
    library: placeholderSession.library,
    /** The rolls the placeholder session holds. */
    sessionRolls: placeholderSession.drawn,
    /** Shows the play context the library persona, the placeholder set and the rolls the session holds, as the render after a
     *  start does. */
    rendered,
    /** Holds `persona` as the library persona, as the render after its library read does. */
    holdPersona: (persona: Entity | null) => {
      placeholderSession.setPersona(persona);
      rendered();
    },
    /** What the start left, as the stored recordings hold it. */
    recording: (): NewGameRecording => ({ store: playStore.snapshot(), view: viewValuesOf(viewStore.snapshot()), send }),
  };
}

/** One unmounted game, as the suites over its stores take it. */
export type NewGameHost = ReturnType<typeof newGameHost>;
