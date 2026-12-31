import { heldPersonaPick, readPersonaPick } from './libraryPersona';
import { onceIdsFilled } from './loadIds';
import { playReadsFrom } from './playReadsFrom';
import { replacedNamesOf, replacedOver } from './oldNamesFrom';
import { turnParticipantsFrom } from './turnParticipantsFrom';
import { presentEntitiesOf, turnReadsOver } from './turnReads';
import { playSignalOf } from './runControl';
import type { SendOptions, TurnActionsDeps } from './turnActions';
import { endViewTurn } from './viewLifetimes';
import { i18n } from '@/i18n/instance';
import { latestTurnAttachments, pageTurnId, turnAttachments } from '@/lib/actionAttachments';
import { type ActionSnapshot, reopenSent, usedSkillsOf } from '@/lib/actionList';
import { parseChoices } from '@/lib/choices';
import { gateCastOf, type PlayState } from '@/lib/playReads';
import { getGameplayText, setGameplayText } from '@/lib/gameplayTextStore';
import { offStatsOf } from '@/lib/inPlayGates';
import { statEffectItems } from '@/lib/inventory';
import { NO_ITEM_REDOS } from '@/lib/inventory/edit';
import { laterDiscovered } from '@/lib/ownedTraitsInPlay';
import type { PersonaPick } from '@/lib/persona';
import { samePersonaRef } from '@/lib/personaPick';
import { logTo } from '@/lib/playthroughWrites';
import { IN_SCENE_TURNS } from '@/lib/presence';
import type { TokenValues } from '@/lib/promptValues';
import { setLiveReasoning } from '@/lib/reasoningStreamStore';
import { resolveStatNames } from '@/lib/resolveWorldNames';
import { pruneDiscoveredToHistory } from '@/lib/runtimeCharacters';
import { stateAtSend, stateBeforePageOne } from '@/lib/saveCodec';
import { pruneSceneImages } from '@/lib/sceneImages';
import { scriptPrompts } from '@/lib/scriptPrompts';
import { scriptsChangeChoices } from '@/lib/scriptedChoices';
import { tellHost } from '@/lib/scriptTells';
import { playedSideOf } from '@/lib/starvation';
import { playGateInput, type GateMoment } from '@/lib/statGates';
import { readStatResponse, type StatRequestSnapshot, type StatRequestTarget } from '@/lib/statRequest';
import { activeStatEnabled, enabledStats } from '@/lib/traitEffects';
import { pageOneNarration, parseTurnContent, participantsNow, recentParticipants } from '@/lib/turnDigest';
import {
  MESSAGES_PER_PAGE, canRegenerate, lastTurnAction, markPrunedTurns, markRegeneratedTurn, pageAssistantIndex, pageCount, pageOn,
  regenerateState, rollbackState, sliceHistoryToPage,
} from '@/lib/turnHistory';
import { openDraftLanding } from '@/lib/turnPipeline/landTarget';
import { splitParticipants } from '@/lib/turnPipeline/narrationReading';
import { startRunningTurn } from '@/lib/turnPipeline/runningTurn';
import { usedSkillStats, type SkillStats } from '@/lib/skillPass';
import { codeStateOf, heldItemsOf } from '@/lib/turnPipeline/scriptLanding';
import { choicesPatch, withLatestTurnPatched } from '@/lib/turnPipeline/storedTurn';
import { OPENING_STAND_IN, choicesPass, statPickPass, statRequestReady, statUpdatesPass, statsAfterPick } from '@/lib/turnPipeline/turnPasses';
import { emptyTurnMaterial, type TurnMaterial } from '@/lib/turnPipeline/turnPlan';
import { rerunChoiceScripts, statReroll, turnCast, type ChoicesRerun, type TurnReplayPort } from '@/lib/turnPipeline/turnReplay';
import type { AITurnResult, GameLocation, GameState, PersonaRef } from '@/types';

/** Page one's next unseen Opening, drawn but not recorded yet. */
export interface OpeningRedraw {
  narration: boolean;
  /** A lone Opening Narration that page one already is. */
  keepsPageOne?: boolean;
  /** The row's resolved text. */
  text: string;
  /** Records the draw, lays its start time and weather and writes the start under it; answers the action box text for an
   *  Opening Action. */
  start: (sentAction: string) => string;
}

/** The Answers of an On Call run's prompts during a replay: none, and nothing tells. */
const replayedCallPrompts = tellHost(scriptPrompts, 'call', () => {}, () => {});

const samePersona = (a: PersonaRef | undefined, b: PersonaRef | undefined) => (a && b ? samePersonaRef(a, b) : !a && !b);

/**
 * Regenerate, rollback, regenerate choices and regenerate stats. Each reads the stores when it runs; a regenerate
 * of a turn with no listed actions re-sends at once over the restored state (Q25).
 */
export const turnRerollsOver = (
  deps: TurnActionsDeps,
  turn: {
    send: (action: string, options?: SendOptions) => Promise<void>;
    /** The page snapshot, the committed-turn count and the autosave, the snapshot changed by `adjust`. */
    snapshotTurn: (adjust?: (snapshot: GameState) => GameState) => void;
  },
) => {
  const { playStore, viewStore, play, run, target, family, transport, port } = deps;
  const { send, snapshotTurn } = turn;
  // The game's reads over the store or the open draft, as they stand when called.
  const liveReads = turnReadsOver(deps.reads);
  const readsOf = (state: PlayState) => playReadsFrom(state, play, run);
  /** The reads over the store or the stat re-roll's open draft. */
  const readsNow = () => readsOf(target.state());
  /** The reads over the committed store, which a draft's writes have not reached. */
  const committedReads = () => readsOf(playStore.snapshot());
  const playSignal = () => playSignalOf(run);
  const settings = () => port.startValues().reads.settings;
  const currentPage = () => pageOn(playStore.get('fullMessageHistory').length, viewStore.get('userPage'));

  /** The list the turn on `page` was sent with. */
  const sentListOf = (state: PlayState, page: number) => {
    const turnId = pageTurnId(state.fullMessageHistory, page);
    return turnId ? state.sentActions[turnId] : undefined;
  };
  const latestSentList = () => {
    const state = playStore.snapshot();
    return sentListOf(state, pageCount(state.fullMessageHistory.length));
  };
  /** The state a re-roll of the turn on `page` starts from: the state at send, its listed actions applied (Q53). */
  const preTurnStateOf = (page: number) => stateAtSend(playStore.snapshot(), page);

  // Drops the discarded turns' discoveries, scene images and Redo; suppressed names stay whole.
  const rewindHistoryToPage = (page: number) => {
    const rewound = sliceHistoryToPage(playStore.get('fullMessageHistory'), page, MESSAGES_PER_PAGE);
    playStore.set('fullMessageHistory', rewound);
    playStore.set('discoveredEntities', (prev) => pruneDiscoveredToHistory(prev, rewound));
    playStore.set('sceneImages', (prev) => pruneSceneImages(prev, rewound));
    playStore.set('itemRedos', NO_ITEM_REDOS);
    run.replacedNames.current = null;
    // The live thought belongs to a discarded turn; the now-latest turn shows its own saved one.
    setLiveReasoning({ text: '', ms: 0, active: false });
  };

  /** Drops the turn on `page` for a re-roll; the restored state is the caller's. */
  const rewindForReroll = (page: number, before: PlayState) => {
    // A render aimed at the dropped turn would finish into a dead turn id, and share the graphics card with the re-send.
    port.cancelSceneImage();
    // Read from the state before the restore, which still knows whom the dropped turn introduced.
    const turnId = pageTurnId(before.fullMessageHistory, page);
    // A second re-roll keeps what the first one kept: its turn no longer holds those names.
    const names = [...(turnId ? run.keptNames.current.get(turnId) ?? [] : []), ...replacedNamesOf(before, turnId)];
    rewindHistoryToPage(page - 1);
    run.replacedNames.current = replacedOver(names, playStore.get('fullMessageHistory'), playSignal());
    viewStore.set('debugTurns', (prev) => markRegeneratedTurn(prev));
  };

  /** Plays as `persona`; answers whether that changed it. */
  const restorePersona = (persona: PersonaRef | undefined): boolean => {
    if (samePersona(persona, playStore.get('personaRef'))) return false;
    playStore.set('personaRef', persona);
    return true;
  };
  /** Restores a turn's state at send, persona included, keeping the live narration and notes. */
  const restoreSendState = ({ state, persona }: ActionSnapshot): boolean => {
    if (!port.restoreState(state)) return false;
    restorePersona(persona ?? undefined);
    return true;
  };

  /** Restores over an emptied reveal; a restore that fails leaves the narration text as it was. */
  const restoreOverReveal = (restore: () => boolean): boolean => {
    const shown = getGameplayText();
    port.resetReveal();
    if (restore()) return true;
    setGameplayText(shown);
    return false;
  };

  /** Rolls back to `page` (a Chat bubble's own turn), or to the viewed page. */
  const handleRollback = (page = currentPage()) => {
    const state = playStore.snapshot();
    if (page >= pageCount(state.fullMessageHistory.length)) return;
    const targetState = rollbackState(state.gameStates, page);
    // The live narration and notes stay: the snapshot's predate the player's edits since. The history is sliced instead.
    if (!targetState) return;
    // The action and images that followed `page`, read before the history is cut and the images are pruned (Q5).
    const nextAction = lastTurnAction(sliceHistoryToPage(state.fullMessageHistory, page + 1, MESSAGES_PER_PAGE)) ?? '';
    const nextImages = turnAttachments(state.actionAttachments, pageTurnId(state.fullMessageHistory, page + 1));
    // Both before the restore: each can write the narration text.
    port.stopCommandPreview();
    if (!restoreOverReveal(() => port.restoreState(targetState))) return;
    // A render in flight would land its image under a discarded turn id.
    port.cancelSceneImage();
    rewindHistoryToPage(page);
    // The rolled-back turn's own notes seed the scratchpad; a turn that froze none falls back to the snapshot's.
    const notes = parseTurnContent(state.fullMessageHistory[pageAssistantIndex(page, MESSAGES_PER_PAGE)]?.content ?? '')?.notes;
    playStore.set('playerNotes', notes ?? targetState.playerNotes ?? '');
    logTo(playStore, i18n.t(($) => $.play.gameView.log.rewoundToTurn, { turn: page }), 'system', state.gameTime);
    // States after the page stay, for a later redo; only the AI-context entries are marked.
    const discarded = new Set(state.fullMessageHistory.slice(page * MESSAGES_PER_PAGE)
      .flatMap((m) => (m.role === 'assistant' && parseTurnContent(m.content)?.turnId) || []));
    viewStore.set('debugTurns', (prev) => markPrunedTurns(prev, discarded));
    family.cleanupBetweenTurns();
    // After the cleanup, which reads the unlanded list and the redo turn.
    endViewTurn(viewStore, run);
    // The list's snapshots postdate the turn rolled back to, and an unsent turn's list does not come back (Q8).
    playStore.set('actionList', []);
    // Last, so it wins over typed text and over anything the cleanup put back.
    viewStore.set('playerInput', nextAction);
    viewStore.set('pendingAttachments', nextImages);
  };

  /** Sends now, or once the next render committed when what the play context reads changed: the start weather or the
   *  persona (Q25). */
  const resend = (weatherBefore: boolean, action: string, options: SendOptions, personaChanged = false) => {
    family.cleanupBetweenTurns();
    if (weatherBefore === port.startWeatherSet() && !personaChanged) void send(action, options);
    else port.sendAfterRender(action, options);
  };

  /**
   * Regenerate a turn sent with a list (Q14, Q51): back to the state at send, the list live again and the action
   * and its images back in the box, waiting for Send. False when the record cannot reopen.
   */
  const reopenRegenerate = (state: PlayState, page: number, action: string): boolean => {
    const turnId = pageTurnId(state.fullMessageHistory, page);
    const reopened = reopenSent(sentListOf(state, page));
    if (!turnId || !reopened) return false;
    port.stopCommandPreview();
    if (!restoreOverReveal(() => restoreSendState(reopened.restore))) return false;
    playStore.set('actionList', reopened.list);
    playStore.set('sentActions', ({ [turnId]: _reopened, ...rest }) => rest);
    viewStore.set('pendingAttachments', latestTurnAttachments(state.actionAttachments, state.fullMessageHistory));
    rewindForReroll(page, state);
    viewStore.set('playerInput', action);
    family.cleanupBetweenTurns();
    // The turn before is the latest one now, so the panels follow it and their buttons work.
    endViewTurn(viewStore, run);
    return true;
  };

  /** Opens page one again as `persona`, whose pick is null when its entity is gone: the state from before it, the next
   *  Opening drawn over it. */
  const restartOpening = (action: string, persona: PersonaRef | undefined, pick: PersonaPick | null) => {
    const state = playStore.snapshot();
    const history = state.fullMessageHistory;
    // A save that recorded no state before page one has the emptied live state stand in.
    const previousState = stateBeforePageOne(state) ?? { ...port.saveGameState(), fullMessageHistory: [] };
    // Page one draws again before the restore. A pool of one Opening Narration has nothing else to show.
    const redraw = port.redrawOpening(pick);
    if (redraw?.keepsPageOne || (redraw?.narration && redraw.text === pageOneNarration(history))) return;
    const weatherBefore = port.startWeatherSet();
    port.stopCommandPreview();
    // An Opening Action waits for Send, so no send empties the reveal.
    const waitsForSend = !!redraw && !redraw.narration;
    const restore = () => port.restoreState(previousState);
    if (!(waitsForSend ? restoreOverReveal(restore) : restore())) return;
    const personaChanged = restorePersona(persona);
    playStore.set('actionList', []);
    rewindForReroll(1, state);
    if (!redraw) {
      resend(weatherBefore, action, { resentAttachments: latestTurnAttachments(state.actionAttachments, history), regenerate: true }, personaChanged);
      return;
    }
    // Page one returns to the not-started state: a Narration starts the game again, an Action fills the box.
    playStore.set('isGameStarted', false);
    const box = redraw.start(action);
    if (redraw.narration) {
      resend(weatherBefore, OPENING_STAND_IN, { writtenNarration: redraw.text }, personaChanged);
      return;
    }
    viewStore.set('playerInput', box);
    family.cleanupBetweenTurns();
    endViewTurn(viewStore, run);
  };

  /** Regenerates page one as the persona it was sent as, or as the current one when that persona is gone. */
  const regenerateOpening = (action: string) => {
    const { fullMessageHistory: history, openingRecord: { before }, personaRef: current } = playStore.snapshot();
    const sentAs = before ? before.persona ?? undefined : current;
    const held = heldPersonaPick(play, sentAs);
    if (held) {
      restartOpening(action, sentAs, held);
      return;
    }
    const signal = playSignal();
    const turnId = pageTurnId(history, 1);
    void (async () => {
      const read = await readPersonaPick(play, sentAs);
      const pick = read ?? (samePersona(sentAs, current) ? null : await readPersonaPick(play, current));
      // A load, an unmount, a send, a rollback or a persona switch took the place of this regenerate.
      const now = playStore.snapshot();
      if (signal.aborted || !port.mounted() || now.isWaitingForAI || !samePersona(now.personaRef, current)
        || now.fullMessageHistory.length !== history.length || pageTurnId(now.fullMessageHistory, 1) !== turnId) return;
      restartOpening(action, read ? sentAs : current, pick);
    })();
  };

  /** Regenerates the turn on `page`, which Chat passes as the latest page. */
  const handleRegenerate = (page = currentPage()) => {
    const state = playStore.snapshot();
    const history = state.fullMessageHistory;
    if (!canRegenerate(page, pageCount(history.length))) return;
    const action = lastTurnAction(history);
    if (action === null) return;
    if (page === 1) {
      regenerateOpening(action);
      return;
    }
    if (reopenRegenerate(state, page, action)) return;
    const previousState = regenerateState<GameState>(state.gameStates, null, page);
    if (!previousState) return;
    const weatherBefore = port.startWeatherSet();
    port.stopCommandPreview();
    if (!port.restoreState(previousState)) return;
    playStore.set('actionList', []);
    rewindForReroll(page, state);
    // The notes scratchpad stays: on the latest page it is at least as fresh as the message's frozen notes.
    // The images are read before the rewind's cleanup drops them.
    resend(weatherBefore, action, {
      resentAttachments: latestTurnAttachments(state.actionAttachments, history), regenerate: true,
    });
  };

  /** The latest turn and its action, or null when a partial regenerate cannot run. */
  const partialRegenTarget = (page: number) => {
    const history = playStore.get('fullMessageHistory');
    // A running scene render blocks these too: it holds the graphics card, and the turn it draws stays.
    if (playStore.get('isWaitingForAI') || viewStore.get('sceneImageJob') !== null || !canRegenerate(page, pageCount(history.length))) return null;
    const last = history[history.length - 1];
    if (!last || last.role !== 'assistant') return null;
    const prev = parseTurnContent(last.content);
    const action = lastTurnAction(history);
    if (!prev || action === null) return null;
    return { prev, action };
  };

  /** One aux request against the kept narration, under the busy state and an abort. */
  const runPartialRegen = async (body: (controller: AbortController) => Promise<void>) => {
    const controller = new AbortController();
    const startedAt = playStore.get('gameTime');
    run.abortController.current = controller;
    playStore.set('isWaitingForAI', true);
    try {
      await body(controller);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      logTo(playStore, message, 'system', startedAt);
    } finally {
      // A run the player stopped ends late, and a newer turn can hold these by then.
      if (run.abortController.current === null || run.abortController.current === controller) {
        // Whatever ended the run, the next run reads the live clock.
        playStore.set('effectTime', null);
        playStore.set('isWaitingForAI', false);
        viewStore.set('aiRequestType', null);
        run.abortController.current = null;
      }
    }
  };

  const rerollMaterial = (ctx: TokenValues, action: string, narration: string): TurnMaterial => ({
    ...emptyTurnMaterial({ action, effectiveAction: action, turnId: '', baseCtx: ctx, destinations: [] }),
    ctx,
    narration,
  });
  /** The present items whose stat effects the game applies, which the stat request names (Q53). */
  const statItemNames = (location: GameLocation | null): string[] => {
    const reads = readsNow();
    return statEffectItems(target.state().itemInstances, play.read().playWorld.items, { locationId: location?.id, entityIds: liveReads.liveScene(location, null).presentIds })
      .map((item) => reads.resolvers().resolvePH(item.name));
  };
  // The re-rolls' requests, built by the pass records a live turn uses; `quiet: false` keeps their own status label.
  const requestChoices = (ctx: TokenValues, sceneEntityTokens: TokenValues, action: string, narration: string, signal: AbortSignal) =>
    transport.sendAiRequest({
      ...choicesPass.buildRequest(liveReads.standalonePassInput(playStore.snapshot()), { ...rerollMaterial(ctx, action, narration), sceneEntityTokens }),
      quiet: false,
      signal,
    });
  const requestStats = async (
    ctx: TokenValues, snapshot: StatRequestSnapshot, action: string, narration: string, skillStats: readonly SkillStats[], signal: AbortSignal,
    pick: Pick<TurnMaterial, 'statPick' | 'pickedStatRequest'>,
  ) => {
    const request = statUpdatesPass.buildRequest(liveReads.standalonePassInput(playStore.snapshot()), {
      ...rerollMaterial(ctx, action, narration), statRequest: snapshot, skillStats, statItemNames: statItemNames(committedReads().location()), ...pick,
    });
    const raw = await transport.sendAiRequest({ ...request, quiet: false, signal });
    return readStatResponse(raw, request.statRequest ?? snapshot);
  };
  const requestStatPick = (
    ctx: TokenValues, snapshot: StatRequestSnapshot, narration: string, skillStats: readonly SkillStats[], signal: AbortSignal,
  ) =>
    transport.sendAiRequest({
      ...statPickPass.buildRequest(liveReads.standalonePassInput(playStore.snapshot()), {
        ...rerollMaterial(ctx, '', narration), statRequest: snapshot, skillStats, statItemNames: statItemNames(committedReads().location()),
      }),
      quiet: false,
      signal,
    });

  /** The live playthrough's stat gates at a moment of the caller's own. */
  const statGatesOffAt = (moment: GateMoment) => {
    const inputs = play.read();
    const world = inputs.playWorld;
    const state = playStore.snapshot();
    const { library, others, statHolders } = gateCastOf(world, inputs.libraryPersona.libraryPersona, state.discoveredEntities);
    return offStatsOf(statHolders, playGateInput(moment, {
      traits: world.traits, traitGroups: world.traitGroups, entities: world.playEntities, items: world.items, options: world.options,
      persona: state.personaRef, opening: readsOf(state).opening(), others, library,
    }));
  };

  /** What the Turn Replay reads the playthrough through: the stores and the play context, read when called. */
  const turnReplayPort = (): TurnReplayPort => ({
    script: family.scriptLanding,
    read: family.playthroughRead,
    authored: family.authored,
    calendar: () => committedReads().calendar(),
    history: () => playStore.get('fullMessageHistory'),
    priorHistory: () => playStore.get('fullMessageHistory').slice(0, -MESSAGES_PER_PAGE),
    liveState: port.saveGameState,
    pageState: (page) => playStore.get('gameStates')[page],
    preTurnState: preTurnStateOf,
    heldMemory: () => {
      const state = target.state();
      return { pins: state.memoryPins, textEdits: state.turnTextEdits, notes: state.memoryNotes };
    },
    scriptMemories: (history, fields) => committedReads().scriptMemories(history, fields),
    metEntities: () => playStore.get('metEntities'),
    metIdsOf: (met) => committedReads().metIds(met),
    discovered: () => laterDiscovered(committedReads().discovered()),
    cast: () => committedReads().allEntities(),
    currentLocation: () => committedReads().location(),
    choicesEnabled: () => settings().choicesEnabled,
    hasOpeningSetup: () => !!playStore.get('openingRecord').setup,
    rerolledAction: (action) =>
      action !== OPENING_STAND_IN ? action.trim() : playStore.get('openingAction') ?? OPENING_STAND_IN,
    queuedChanges: () => {
      const { moves = [], blocked = [] } = latestSentList() ?? {};
      return { moves, blocked };
    },
    inSceneBeforeTurn: (...args) => readsNow().inSceneBeforeTurn(...args),
    strangerLabels: (...args) => readsNow().strangerLabels(...args),
    positionWorldAt: (now, playerAt) => liveReads.positionWorldAt(playStore.snapshot(), now, playerAt),
    worldTools: () => play.read().gameData.worldTools,
    statGatesOffAt,
    gatedWorld: () => committedReads().gatedWorld(),
    settleWorldOf: (world) => committedReads().settleWorldOf(world),
    runtimeItems: () => playStore.get('runtimeItems'),
    gameTime: () => playStore.get('gameTime'),
    runClock: () => run.runningTurn.current?.reads.clock ?? playStore.get('gameTime'),
    inventoryPass: (ops, location, owners, base, from, world, gates) =>
      family.inventoryPass().over(ops, location, owners, base, from, world, [], gates)?.moved ?? null,
    skillUses: (uses, base, from, world, gates) => {
      const settled = family.skillUses().over(uses, base, from, { gated: world, sent: gates.sent });
      return settled && { state: settled.state, items: heldItemsOf(settled.left) };
    },
    playedSideFor: (global, owned, resolveName) => {
      const played = committedReads().playedEntities();
      return playedSideOf(global, owned, played.map((e) => e.id), (id, stats) => {
        const entity = played.find((e) => e.id === id);
        return entity ? resolveStatNames(stats, (text) => resolveName(entity, text)) : stats;
      });
    },
    pinsFor: (codePins, over) => readsNow().pinsFor(codePins, over),
    resolvePH: (text) => readsNow().resolvers().resolvePH(text),
    resolveFor: (pins, text) => readsNow().resolvers().resolveFor(pins, text),
    resolveEntityFor: (...args) => readsNow().resolvers().resolveEntityFor(...args),
    reroll: {
      openDraft: () => {
        const draft = openDraftLanding(playStore);
        run.rerollDraft.current = draft;
        const closing = () => { if (run.rerollDraft.current === draft) run.rerollDraft.current = null; };
        return {
          ...draft,
          commit: () => { closing(); draft.commit(); },
          drop: () => { closing(); draft.drop(); },
        };
      },
      land: {
        liveCode: () => {
          const state = target.state();
          return {
            ...codeStateOf(readsOf(state).traitState(), { codePins: state.codePins, loreToggles: state.loreToggles, mediaOverrides: state.mediaOverrides }),
            globalStats: state.globalStats,
          };
        },
        liveItems: () => readsNow().liveItems(),
        callPrompts: replayedCallPrompts,
        runningTurn: () => run.runningTurn.current,
        turnLanding: (running, afterTriggers, runtimeItemsBefore) => family.landingOf(running, afterTriggers, runtimeItemsBefore),
        turnScripts: (reads, replayed, landOn) => family.turnScripts(reads, { replayed }, landOn),
        statRequest: async ({ prev, action, asked, owners, clock, optionValues, gates, signal }) => {
          const reads = readsNow();
          const codeView = reads.sceneWrites(asked, clock, optionValues);
          const pins = reads.resolvers();
          const askPins = optionValues && reads.pinsFor(target.state().codePins, { optionValues }).world;
          const resolve = askPins ? (text: string) => pins.resolveFor(askPins, text) : pins.resolvePH;
          const askedStats = resolveStatNames(asked.globalStats ?? [], resolve);
          const { entities } = liveReads.liveScene(null, codeView);
          const past = turnParticipantsFrom(target.state(), play, run, entities);
          const tookPart = participantsNow(prev, past);
          const snapshotOf = (picked?: readonly StatRequestTarget[]) => liveReads.statRequestFor(playStore.snapshot(),
            enabledStats(askedStats, activeStatEnabled(askedStats, gates.player)),
            presentEntitiesOf(splitParticipants(tookPart, entities, []).diary),
            owners, { statsOff: gates.sent, resolve, picked },
          );
          const snapshot = snapshotOf();
          // A turn with nothing to ask about, or a pick of none, replays its regen and code over no asks, as the live turn did.
          const noAsks = { requestId: snapshot.id, updates: [], diagnostics: [] };
          if (!statRequestReady(snapshot)) return noAsks;
          const ctx = liveReads.contextValues(null, codeView, snapshot);
          const narration = prev.narration ?? '';
          const skillStats = usedSkillStats([...usedSkillsOf(latestSentList()?.entries ?? []), ...prev.skillUses ?? []], play.read().playWorld, liveReads.liveScene(null, codeView));
          // A pick narrows the stat request to the stats it named, as the live turn's does.
          const sendStats = (picked: readonly StatRequestTarget[] | null) => requestStats(ctx, snapshot, action, narration, skillStats, signal, {
            statPick: picked && [...picked],
            pickedStatRequest: (targets) => {
              const narrowed = snapshotOf(targets);
              return { statRequest: narrowed, statCtx: liveReads.contextValues(null, codeView, narrowed) };
            },
          });
          const response = liveReads.worldStatPromptApplies()
            ? await sendStats(null)
            : await statsAfterPick(snapshot, () => requestStatPick(ctx, snapshot, narration, skillStats, signal), sendStats, signal);
          return response ?? noAsks;
        },
        diaryNames: () => {
          const reads = committedReads();
          return Object.fromEntries([...reads.cast().traitLibrary, ...reads.allEntities()].map((entity) => [entity.id, entity.name]));
        },
        // The page holds the re-rolled turn before its live list lands again.
        landed: () => {
          const { listRunner } = play.read();
          snapshotTurn((live) => listRunner?.statRerollPage(live) ?? live);
          return listRunner?.reland(playSignal()) ?? Promise.resolve();
        },
      },
      startRunningTurn: () => {
        const running = startRunningTurn('reroll');
        run.runningTurn.current = running;
        return running;
      },
      endTurn: family.endTurn,
      discardTurn: family.discardTurn,
      current: () => run.reroll.current,
      hold: (handle) => { run.reroll.current = handle; },
    },
  });

  /** Whether an After the AI script can change the choices (Q7, Q8): every entity whose scripts run counts. */
  const scriptsChangeTheChoices = () => {
    const { gameData } = play.read();
    const { codeEntities } = committedReads().cast();
    return scriptsChangeChoices({
      scripts: gameData.worldScripts, stats: gameData.stats, statGroups: gameData.statGroups, traits: gameData.traits,
      traitGroups: gameData.traitGroups, entities: [...codeEntities.world, ...codeEntities.library], placeholders: gameData.placeholders,
    });
  };

  // Re-rolls the latest turn's choices; choice-changing scripts rerun before the draw shows (Q10, Q29).
  const handleRegenerateChoices = () => {
    const page = currentPage();
    const regen = partialRegenTarget(page);
    const choicesOn = settings().choicesEnabled;
    if (!regen || !choicesOn) return;
    const { prev, action } = regen;
    const scripted = scriptsChangeTheChoices();
    const replayPort = turnReplayPort();
    const { bookDifference } = turnCast(replayPort, prev, page);
    // The new list streams in from empty; replacing the old one row by row would show it at once.
    playStore.set('choices', []);
    if (scripted) {
      run.choicesHeld.current = true;
      run.heldChoices.current = null;
    }
    let shown: Pick<AITurnResult, 'choices' | 'aiChoices'> | null = null;
    void runPartialRegen(async (controller) => {
      const { signal } = controller;
      const end = () => {
        run.choicesReroll.current = null;
        if (!scripted) return;
        run.choicesHeld.current = false;
        run.heldChoices.current = null;
      };
      const reroll = {
        abandon: () => {
          controller.abort();
          end();
        },
        restore: () => {
          reroll.abandon();
          playStore.set('choices', prev.choices ?? []);
        },
      };
      run.choicesReroll.current = reroll;
      const history = playStore.get('fullMessageHistory');
      const cast = committedReads().allEntities();
      // The window's newest turn is the one drawn again.
      const presentNames = new Set(recentParticipants(history, IN_SCENE_TURNS - 1, committedReads().participants()));
      const sceneEntities = cast.filter((e) => presentNames.has(e.name));
      try {
        const response = await requestChoices(
          liveReads.contextValues(),
          liveReads.sceneEntityOverride(committedReads().location(), sceneEntities, { action, narration: prev.narration ?? '' }),
          action,
          prev.narration ?? '',
          signal,
        );
        if (signal.aborted || !response) return;
        const drawn = parseChoices(response);
        const rerun: ChoicesRerun = scripted ? await rerunChoiceScripts(replayPort, { prev, action, drawn, page, signal }) : { ran: true, changed: false };
        if (signal.aborted || !rerun.ran) return;
        // The new draw is the AI's own list now.
        shown = choicesPatch(drawn, rerun.changed ? rerun.choices : undefined);
      } finally {
        // A Stop restored at the press, and can have a newer turn after it by now.
        if (run.choicesReroll.current === reroll) {
          if (shown) {
            end();
            playStore.set('choices', shown.choices);
          } else reroll.restore();
        }
      }
      if (!shown) return;
      const patch = { ...shown, scriptBook: bookDifference };
      playStore.set('fullMessageHistory', (h) => withLatestTurnPatched(h, patch));
    }).then(() => {
      if (!shown) return;
      // The page snapshot follows the run's end, as the busy state clears.
      const { listRunner } = play.read();
      snapshotTurn((live) => listRunner?.choicesRerollPage(live) ?? live);
    });
  };

  // Re-rolls only the latest turn's stat changes, over the pre-turn baseline, so repeated re-rolls don't stack.
  const handleRegenerateStats = (page = currentPage()) => {
    const regen = partialRegenTarget(page);
    if (!regen || !settings().statUpdatesEnabled || liveReads.requestStatCount(playStore.snapshot()) === 0 || !preTurnStateOf(page)?.globalStats) return;
    const { prev, action } = regen;
    void runPartialRegen(async (controller) => {
      await statReroll(turnReplayPort(), { prev, action, page, controller });
    });
  };

  /** `action`, waiting until the loaded turns have their ids. A turn that starts first takes its place. */
  const afterIds = (action: (page?: number) => void) => (page?: number) => {
    if (!viewStore.get('idsPending')) action(page);
    else onceIdsFilled(viewStore, () => { if (port.mounted() && !playStore.get('isWaitingForAI')) action(page); });
  };

  return {
    handleRollback: afterIds(handleRollback), handleRegenerate: afterIds(handleRegenerate),
    handleRegenerateChoices: afterIds(handleRegenerateChoices), handleRegenerateStats: afterIds(handleRegenerateStats), turnReplayPort,
  };
};
