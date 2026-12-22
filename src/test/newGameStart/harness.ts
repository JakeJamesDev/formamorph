// The New Game Actions family over real stores and a recording port. Nothing here mounts anything.
import { trackRuntimeIds } from '@/lib/followerBook';
import { playWorldOfStored } from '@/lib/gameActions/crossWorldLoad';
import { newGameActionsOver } from '@/lib/gameActions/newGameActions';
import { createPlayContext, type PlayInputs } from '@/lib/gameActions/playContext';
import { createRunControl } from '@/lib/gameActions/runControl';
import { createGameViewStore } from '@/lib/gameViewState';
import { libraryPlaceholderSet, primeLibraryRolls, type LibraryCarrier } from '@/lib/libraryPlaceholders';
import { createPlaythroughStore, emptyPlaythrough, type PlaythroughState } from '@/lib/playthroughState';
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
}

/** The placeholder session as the provider keeps it: a setter returns the rolls at once, and the session the play
 *  context reads shows them only after a render, which never comes here. */
function placeholderSessionOver(world: PlayInputs['playWorld'], before: PlaceholderRolls, effects: string[]) {
  let persona: Entity | null = null;
  let additions: LibraryCarrier[] = [];
  let rolls = before;
  const draw = (items: LibraryCarrier[]) => {
    rolls = primeLibraryRolls(libraryPlaceholderSet(world.placeholders, [persona, ...additions]), items, rolls);
    return rolls;
  };
  return {
    drawn: () => rolls,
    placeholders: world.placeholders,
    rolls: before,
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
export function newGameHost(raw: World, { random = () => 0.5, held = emptyPlaythrough(), rolls = {}, followerBook = false }: HostOptions = {}) {
  const world = migrateWorld(structuredClone(raw));
  const playWorld = playWorldOfStored(world);
  const playStore = createPlaythroughStore(held);
  if (followerBook) trackRuntimeIds(playStore);
  const viewStore = createGameViewStore();
  const run = createRunControl();
  const { play, set } = createPlayContext();
  const effects: string[] = [];
  const reads = { world: () => world };
  const placeholderSession = placeholderSessionOver(playWorld, rolls, effects);
  // The start reads the authored lists, which the play world holds under the same names.
  set({
    gameData: { ...playWorld, worldOverview: world.worldOverview, getWorldData: () => reads.world() },
    libraryPersona: { libraryPersona: null, personaPending: false },
    placeholderSession, playWorld, playSession: { placeholders: playWorld.placeholders, rolls },
    narrationVerbatimTurns: 1, characterMentions: false, sceneSwitches: { timeContext: false, aiClock: false, startWeatherSet: false },
  } as unknown as PlayInputs);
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
    playStore, viewStore, run, newGame, effects, reads,
    /** The rolls the placeholder session holds. */
    sessionRolls: placeholderSession.drawn,
    /** What the start left, as the mounted recorder writes it. */
    recording: (): NewGameRecording => ({ store: playStore.snapshot(), view: viewValuesOf(viewStore.snapshot()), send }),
  };
}
