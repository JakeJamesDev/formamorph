import { inPlayWorldData } from '@/lib/inPlayWorld';
import { openingPersonaOf, standaloneStateOf } from '@/lib/openingState';
import { playthroughBooks, withLoreToggles } from '@/lib/loreToggles';
import { pageTurnId } from '@/lib/actionAttachments';
import { closedTurns } from '@/lib/memoryView';
import { sceneRowsNow } from '@/lib/sceneEntities';
import { latestTurnId } from '@/lib/scriptTells';
import { buildToolSnapshot, type ToolMemorySource, type ToolScriptSource } from '@/lib/tools/toolSnapshot';
import { buildPlayerView } from '@/lib/formaquestion/playerView';
import type { GameWorldInput } from '@/lib/formaquestion/gameWorld';
import { storySoFar } from '@/lib/formaquestion/storySoFar';
import {
  playerViewMemory, playerViewScene, playerViewScript, playerViewWorld, type PlayerViewReach,
} from '@/lib/formaquestion/playerViewWorld';
import type { GateInput } from '@/lib/traitGates';
import type { TurnCodeState } from '@/lib/turnPipeline/scriptLanding';
import type { PlaythroughStore } from '@/lib/playthroughState';
import type { DictionaryEntry, GameState } from '@/types';
import type { PlayContext } from './playContext';
import { playReadsFrom } from './playReadsFrom';
import type { RunControl } from './runControl';
import type { TurnReadBook, TurnReads, TurnReadsDeps } from './turnReads';
import type { turnLandingOver } from './turnLandingActions';

/** What the snapshots read. */
export interface GameSnapshotsDeps {
  playStore: PlaythroughStore;
  play: PlayContext;
  run: Pick<RunControl, 'runningTurn'>;
  reads: TurnReads;
  /** The settings the turn reads read. */
  settings: TurnReadsDeps['port']['settings'];
  book: Pick<TurnReadBook, 'embedVectors'>;
  landing: Pick<ReturnType<typeof turnLandingOver>, 'prepareTurnStartCode' | 'scriptPlacesNow' | 'betweenTurnsRead'>;
  /** The save codec's snapshot of the store as it stands. */
  saveCurrentGameState: () => GameState;
}

/**
 * The playthrough as Settings Tools and Formaquestion read it. Every snapshot reads the stores and the play inputs when
 * it is built, never a value a render held.
 */
export const gameSnapshotsOver = (deps: GameSnapshotsDeps) => {
  const { playStore, play, run, reads: turnReads, book } = deps;
  const readsNow = () => playReadsFrom(playStore.getSnapshot(), play, run);
  const settingsNow = () => deps.settings().settings;
  /** The authored world minus what the gates turn off, as the in-play readers of the world take it. */
  const inPlayWorldNow = () => inPlayWorldData(play.read().gameData.getWorldData(), readsNow().inPlay());
  const loreNow = () => {
    const state = playStore.getSnapshot();
    return withLoreToggles(playthroughBooks(state.runtimeDictionaries, play.read().gameData.dictionaries), state.loreToggles);
  };

  /** Recall searches the committed history as the narration prompt's memory reads it; digests off, no memory. */
  const toolMemorySource = (): ToolMemorySource | null => {
    const { memoryDigests, narrationVerbatimTurns, stripLinksAndImages, characterDiaries } = settingsNow();
    const state = playStore.getSnapshot();
    return memoryDigests ? {
      history: state.fullMessageHistory, overrides: turnReads.memoryOverrides(state), participants: readsNow().participants(), verbatimFloor: narrationVerbatimTurns,
      stripMedia: stripLinksAndImages, meaning: { embed: turnReads.embedQuery, vectors: book.embedVectors.current, diaries: characterDiaries },
    } : null;
  };

  /** What a user Tool's script reads (Q24): the turn's start as code has left it, as an On Call World Tool reads it. */
  const toolScriptSource = (base: TurnCodeState | null): ToolScriptSource => {
    const world = inPlayWorldNow();
    const played = openingPersonaOf(playStore.get('personaRef'), { libraryEntity: readsNow().cast().persona?.entity });
    const state = deps.landing.prepareTurnStartCode(base)?.turn.state ?? standaloneStateOf(world, played, deps.landing.scriptPlacesNow());
    return { state, authored: world };
  };

  /** A call outside the turn's requests reads between turns, even while a turn runs. */
  const betweenTurnsScript = (): ToolScriptSource | undefined => {
    const source = toolScriptSource(null);
    return source.state ? { ...source, state: { ...source.state, turn: deps.landing.betweenTurnsRead() } } : source;
  };

  /** Settings Tools runs Try It on the playthrough, read as a Tool call in play reads it. */
  const toolWorld = () => buildToolSnapshot(readsNow().chipScene(), loreNow(), toolMemorySource(), betweenTurnsScript());

  /** The Player View of the current snapshot, with its chain of the turns up to it. */
  const playerViewReach = (gate?: GateInput): PlayerViewReach => {
    const current = deps.saveCurrentGameState();
    const state = playStore.getSnapshot();
    const reads = readsNow();
    const inPlay = reads.inPlay();
    const participants = reads.participants();
    const history = state.fullMessageHistory;
    const chain = [
      ...state.gameStates.slice(0, closedTurns(history)).map((page, at) => (
        { ...page, visibleEntities: sceneRowsNow(page.visibleEntities, pageTurnId(history, at + 1), participants) })),
      { ...current, visibleEntities: sceneRowsNow(current.visibleEntities, latestTurnId(history), participants) },
    ];
    const view = buildPlayerView({
      world: inPlayWorldNow(), chain, history: state.fullMessageHistory, persona: reads.cast().persona?.entity ?? null,
      resolve: reads.names().text, isEntityOn: inPlay.isEntityOn,
      ...(gate && { gate }), media: play.read().gameData.worldOverview.mediaList, statsOff: inPlay.offStats,
    });
    return { view, current, statsOff: inPlay.offStats };
  };

  /** A Formaquestion Tool and the code test read the Player View while the game shows (Q20). */
  const helpToolWorld = (fired?: readonly DictionaryEntry[]) => {
    const reach = playerViewReach();
    const memory = toolMemorySource();
    const script = betweenTurnsScript();
    return buildToolSnapshot(
      playerViewScene(readsNow().chipScene(), reach), loreNow(),
      memory && playerViewMemory(memory), script && playerViewScript(script, reach, new Set(fired?.map((entry) => entry.id))),
    );
  };

  const helpAuthoredWorld = () => playerViewWorld(inPlayWorldNow(), playerViewReach());

  /** The game lean reads the Player View, the story so far as the narration builds it, and the narration's lore (Q9, Q15). */
  const helpGameWorld = (): GameWorldInput => {
    const { memoryDigests, narrationVerbatimTurns, stripLinksAndImages, semanticLore } = settingsNow();
    const state = playStore.getSnapshot();
    const turns = turnReads.parseEffectiveTurns(state, state.fullMessageHistory);
    const milestoneDrop = turnReads.milestoneDrop(state, turns);
    const pinnedIds = turnReads.pinnedMemories(state, turns);
    const storyWithin = (budget?: number) => storySoFar({
      turns, memoryDigests, verbatimFloor: narrationVerbatimTurns, milestoneDrop, pinnedIds, stripMedia: stripLinksAndImages, budget,
    });
    return {
      view: playerViewReach().view,
      story: storyWithin(),
      storyWithin,
      lore: turnReads.dictionaryAt(state),
      loreVectors: semanticLore ? book.embedVectors.current : null,
      resolve: readsNow().names().text,
    };
  };

  return { toolMemorySource, toolScriptSource, betweenTurnsScript, toolWorld, playerViewReach, helpToolWorld, helpAuthoredWorld, helpGameWorld };
};

export type GameSnapshots = ReturnType<typeof gameSnapshotsOver>;
