import type { TTSModalHandle } from '@/components/game/TTSModal';
import { i18n } from '@/i18n/instance';
import { DEFAULT_REASONING_THROTTLE_MS } from '@/lib/aiRequest/aiStream';
import { fanOut } from '@/lib/aiRequest/fanOut';
import { rewriteSentences } from '@/lib/aiRequest/narrationRewrite';
import { narrationStream, type NarrationListener } from '@/lib/aiRequest/narrationStream';
import {
  transportRequest, type TransportContext, type TransportFailure, type TransportRequest, type TransportSink,
} from '@/lib/aiRequest/requestTransport';
import { extractReasoning, extractReasoningLive, stripReasoningLive } from '@/lib/aiResponse';
import { keepSameRows, parseStreamingChoices } from '@/lib/choices';
import { hiddenNameCheck } from '@/lib/entityHides';
import type { DebugTurn, GameViewStore } from '@/lib/gameViewState';
import { cantFitLanding, type CantFitLanding } from '@/lib/hostedAi/cantFitTurn';
import { hostedSession } from '@/lib/hostedAi/hostedSession';
import { narrationRevealListener, type CrawlReveal, type PacedReveal } from '@/lib/narrationRevealListener';
import { formerRowsIn } from '@/lib/oldNames';
import { openOutputRun, type OutputRun } from '@/lib/outputRun';
import { toolsSupported } from '@/lib/reasoningEffort';
import { getRevealReleased } from '@/lib/revealTimingStore';
import { toolsOfferedTo } from '@/lib/tools/toolOffer';
import type { PlaythroughStore } from '@/lib/playthroughState';
import { logTo } from '@/lib/playthroughWrites';
import { getLiveReasoning, setLiveReasoning } from '@/lib/reasoningStreamStore';
import { buildSceneList } from '@/lib/stagedPlanning';
import { turnChromeEnterMs } from '@/lib/turnChrome';
import { parseTurnContent } from '@/lib/turnDigest';
import type { TurnErrorKind } from '@/lib/turnPipeline/turnErrors';
import { turnCodeBase } from '@/lib/turnPipeline/runningTurn';
import { startedTurn } from '@/lib/turnPipeline/storedTurn';
import type { AIRequestType, ChatMessage } from '@/types';
import type { PlayContext } from './playContext';
import { playReadsFrom } from './playReadsFrom';
import { frozenPlay, type TurnStart } from './turnStart';
import { playSignalOf, type RunControl } from './runControl';
import type { TurnLandingFamily } from './turnLandingActions';

/** The narration reveal: the paced fade, the crawl, and which one drives this turn. */
export interface TurnReveal {
  fade: PacedReveal & { drained: () => Promise<void> };
  crawl: CrawlReveal;
  paced: boolean;
}

/** A transport request plus the view's own status-label switch. */
export interface ViewRequest extends TransportRequest {
  /** Skips the status label; a concurrent batch sets one label itself. */
  quiet?: boolean;
  /** Answers the request in place of the network, for a scripted turn. */
  fetchImpl?: typeof fetch;
  /** The player turn a pipeline pass belongs to; a call with none and no `attachTurnId` is a Formamorph AI turn of its own. */
  turnKey?: string;
  /** The send of the live turn this request belongs to, whose settings, cast, place and reveal it reads. */
  start?: TurnStart;
}

/** The settings a request reads when it is sent. */
export interface TransportSettings extends Omit<TransportContext, 'fetchImpl' | 'hostedTurn' | 'hostedSession'> {
  /** Streaming read-aloud is on. */
  streamNarrationAudio: boolean;
}

/** A failed turn the player is told about; the game view shows the toast. */
export type TurnFailureNotice =
  | { kind: 'emptyNarration' }
  /** `spokeForItself`: the failed request already showed its own toast with the View Details link. */
  | { kind: 'failed'; message: string; error: unknown; spokeForItself: boolean };

/** The effects the transport needs outside the stores. */
export interface TurnTransportPort {
  settings: () => TransportSettings;
  reveal: () => TurnReveal;
  /** The read-aloud engine, once its dialog has mounted. */
  readAloud: () => TTSModalHandle | null;
  /** The live quote reader. */
  quoteReading: NarrationListener;
  /** Shows what a transport failure needs: the rejected override's notice, or the failure toast. */
  showFailure: (failure: TransportFailure, landing: CantFitLanding) => void;
  notify: (notice: TurnFailureNotice) => void;
  mounted: () => boolean;
}

export interface TurnTransportDeps {
  playStore: PlaythroughStore;
  viewStore: GameViewStore;
  play: PlayContext;
  run: Pick<
    RunControl,
    'runningTurn' | 'choicesHeld' | 'turnSeq' | 'landing' | 'choicesScripted' | 'heldChoices' | 'turnReasoning'
    | 'pendingDictionaryDebug' | 'sceneListContext' | 'currentTurnId' | 'playController'
  >;
  /** The stat-code prepare the During AI Output run opens over. */
  statCode: Pick<TurnLandingFamily, 'prepareTurnStartCode'>;
  port: TurnTransportPort;
}

// What each named turn failure tells the player. `connection` and `emptyNarration` get their own text at the report.
const turnErrorMessage = (kind: TurnErrorKind): string => {
  switch (kind) {
    case 'notFound': return i18n.t(($) => $.play.gameView.turnError.notFound);
    case 'badRequest': return i18n.t(($) => $.play.gameView.turnError.badRequest);
    case 'parse': return i18n.t(($) => $.play.gameView.turnError.parse);
    case 'connection':
    case 'emptyNarration':
    case 'unknown':
      return i18n.t(($) => $.play.gameView.turnError.other);
  }
};

/** The turn's transport and reveal: the AI request and its sinks, the narration landing, the choices release and the failure report. */
export const turnTransportOver = ({ playStore, viewStore, play, run, statCode, port }: TurnTransportDeps) => {
  const logSystem = (text: string) => logTo(playStore, text, 'system', playStore.get('gameTime'));

  /** Updates the debug turn a capture belongs to: the current turn, or the turn a silent request names. */
  const updateDebugTurn = (attachTo: string | null, update: (turn: DebugTurn) => DebugTurn) => viewStore.set('debugTurns', (prev) => {
    if (!prev.length) return prev;
    const idx = attachTo === null ? prev.length - 1 : prev.findIndex((t) => t.turnId === attachTo);
    if (idx === -1) return prev;
    const next = prev.slice();
    next[idx] = update(next[idx]);
    return next;
  });

  /** The AI-context viewer's sink: each capture lands on its turn, the response on its own request. */
  const captureSink = (requestType: AIRequestType): TransportSink => (event) => {
    if (event.type === 'requestCaptured') {
      // The dictionary activation rides the narration request only, the sole request that injects lore.
      const dictionary = requestType === 'narration' ? run.pendingDictionaryDebug.current ?? undefined : undefined;
      updateDebugTurn(event.attachTo, (turn) => ({ ...turn, requests: [...turn.requests, { ...event.record, dictionary }] }));
    } else if (event.type === 'responseCaptured') {
      updateDebugTurn(event.attachTo, (turn) => ({
        ...turn,
        requests: turn.requests.map((r) => (r.id === event.id ? { ...r, ...event.response } : r)),
      }));
    }
  };

  /** The messages committed before the live turn: its own user message and partial reply are not. */
  const committedMessages = (history: readonly ChatMessage[]): number => {
    if (run.runningTurn.current?.kind !== 'live') return history.length;
    let end = history.length;
    const last = history[end - 1];
    if (last?.role === 'assistant' && parseTurnContent(last.content)?.turnId === run.currentTurnId.current) end--;
    if (history[end - 1]?.role === 'user') end--;
    return end;
  };

  /** A game pass's can't-fit form, read as the pass sends: the opening turn, or a turn at the player's location. */
  const cantFitLandingNow = (start?: TurnStart): CantFitLanding => {
    const state = playStore.snapshot();
    const location = start ? playReadsFrom(start.state, frozenPlay(start.inputs, play), run).location() : playReadsFrom(state, play, run).location();
    return cantFitLanding(committedMessages(state.fullMessageHistory), location, (start?.inputs ?? play.read()).playWorld.locations);
  };

  const failureSinkFor = (landing: CantFitLanding): TransportSink => (event) => {
    if (event.type === 'failure') port.showFailure(event.failure, landing);
  };

  /** From a round's Tool calls until the next round's first token, the request waits on those Tools. */
  const lookupSink = (): { sink: TransportSink; end: () => void } => {
    let waiting: readonly string[] | null = null;
    const end = () => {
      const done = waiting;
      if (!done) return;
      waiting = null;
      viewStore.set('toolLookups', (rounds) => rounds.filter((round) => round !== done));
    };
    const sink: TransportSink = (event) => {
      if (event.type === 'toolCalls') {
        end();
        const round = event.names;
        waiting = round;
        viewStore.set('toolLookups', (rounds) => [...rounds, round]);
      }
      if (event.type === 'roundStarted') end();
    };
    return { sink, end };
  };

  const releaseChoices = () => {
    run.choicesHeld.current = false;
    const held = run.heldChoices.current;
    run.heldChoices.current = null;
    if (held) playStore.set('choices', (prev) => keepSameRows(prev, held));
  };

  /** Waits out the narration's reveal (none for written narration), opens the action row, then releases the
   *  choices once it has opened. Called at the narration's end and again by the commit; the first call runs it.
   *  `paced` is the reveal mode the turn was sent under. */
  const landNarration = (written = false, paced = port.reveal().paced): Promise<void> => {
    const turn = run.turnSeq.current;
    if (run.landing.current?.turn === turn) return run.landing.current.landed;
    const { fade } = port.reveal();
    const landed = (paced && !written ? fade.drained() : Promise.resolve()).then(() => {
      if (run.turnSeq.current !== turn) return;
      viewStore.set('narrationSettled', true);
      return new Promise<void>((resolve) => setTimeout(() => {
        if (run.turnSeq.current === turn && !run.choicesScripted.current) releaseChoices();
        resolve();
      }, turnChromeEnterMs()));
    });
    run.landing.current = { turn, landed };
    return landed;
  };

  /** Starts landing the turn end as soon as the narration stream finishes. */
  const landingListenerOver = (paced: boolean): NarrationListener => (event) => {
    if (event.type === 'finished') void landNarration(false, paced);
  };

  /** Live choices: each delta parses the list, and a retracted round clears it. Until the turn end lands they
   *  wait in the held list, so none shows before the narration settles and its action row opens. */
  const choicesSink: TransportSink = (event) => {
    if (event.type === 'retract') {
      run.heldChoices.current = null;
      playStore.set('choices', []);
    }
    if (event.type !== 'delta') return;
    const choicesList = parseStreamingChoices(stripReasoningLive(event.content));
    if (choicesList.length === 0) return;
    if (run.choicesHeld.current) run.heldChoices.current = choicesList;
    else playStore.set('choices', (prev) => keepSameRows(prev, choicesList));
  };

  /**
   * The live reasoning block, from the transport's reasoning and delta events: it shows the thinking until
   * narration starts, then collapses with the think time (first token to first visible narration).
   */
  const liveReasoningSink = (): TransportSink => {
    let content = '';
    let reasoningText = '';
    let firstTokenAt = 0;
    let narrationAt = 0;
    let lastLiveReasoningTick = 0;

    // Two sources: the native `reasoning` field, and an inline <think> body still open inside `content`.
    const renderLiveReasoning = () => {
      lastLiveReasoningTick = performance.now();
      const liveText = [reasoningText.trim(), extractReasoningLive(content)].filter(Boolean).join('\n\n').trim();
      if (liveText) setLiveReasoning({ text: liveText, ms: 0, active: true });
    };

    return (event) => {
      if (event.type === 'opened') {
        run.turnReasoning.current = { text: '', ms: 0 };
        setLiveReasoning({ text: '', ms: 0, active: false });
      } else if (event.type === 'reasoning') {
        if (!firstTokenAt) firstTokenAt = performance.now();
        reasoningText = event.text;
        if (!narrationAt) renderLiveReasoning();
      } else if (event.type === 'delta') {
        if (!firstTokenAt) firstTokenAt = performance.now();
        content = event.content;
        if (narrationAt) return;
        // Inline <think> rides content, which is unthrottled; reasoning events arrive already throttled.
        if (performance.now() - lastLiveReasoningTick > DEFAULT_REASONING_THROTTLE_MS) renderLiveReasoning();
        if (!stripReasoningLive(content).trim()) return;
        narrationAt = performance.now();
        const lr = getLiveReasoning();
        if (lr.active) setLiveReasoning({ text: lr.text, ms: Math.max(0, Math.round(narrationAt - firstTokenAt)), active: false });
      } else if (event.type === 'retract') {
        content = '';
        narrationAt = 0;
      } else if (event.type === 'done') {
        // The native field plus any inline <think> body. Stored for the block and the committed turn.
        const reasoning = [event.reasoningText.trim(), extractReasoning(event.raw)].filter(Boolean).join('\n\n').trim();
        const ms = reasoning ? Math.max(0, Math.round((narrationAt || performance.now()) - (firstTokenAt || narrationAt || performance.now()))) : 0;
        run.turnReasoning.current = { text: reasoning, ms };
        setLiveReasoning({ text: reasoning, ms, active: false });
      }
    };
  };

  /** Streaming read-aloud: synthesizes each sentence as it completes. */
  const readAloudListener: NarrationListener = (event) => {
    const tts = port.readAloud();
    if (event.type === 'opened' || event.type === 'retract') tts?.streamStart();
    else if (event.type === 'sentence') tts?.streamSentence(event.text);
    else if (event.type === 'finished') tts?.streamEnd();
    else if (event.type === 'canceled') tts?.streamCancel();
  };

  /**
   * The scene list, rebuilt per completed sentence: a name flips from its alias to the real name the moment
   * the narration says it. The turn reapplies it authoritatively at the end. `sent` is the cast as the request sent,
   * which a rename during the narration replaces.
   */
  const sceneListListenerOver = (sent: ReturnType<ReturnType<typeof playReadsFrom>['allEntities']>): NarrationListener => (event) => {
    if (event.type !== 'display' || !event.boundary) return;
    const { cast, prior, hidden, names, old } = run.sceneListContext.current;
    const entities = names ? [...names.current.characters] : sent;
    const isHidden = hiddenNameCheck(hidden, entities);
    playStore.set('visibleEntities', (previous) => buildSceneList({ cast, entities, former: [...formerRowsIn(event.text, names?.former.characters ?? []), ...old?.rowsIn(event.text) ?? []], narrationSoFar: event.text, priorNarration: prior, previous })
      .filter((row) => !isHidden(row.name) && !old?.isDeleted(row.name)));
  };

  /** The in-progress assistant message in history. The turn commits the final text when it finishes. */
  const historyListener: NarrationListener = (event) => {
    if (event.type === 'partial') {
      const message = { role: 'assistant' as const, content: JSON.stringify(startedTurn(event.text, run.currentTurnId.current)) };
      playStore.set('fullMessageHistory', (prev) => (prev.at(-1)?.role === 'assistant' ? [...prev.slice(0, -1), message] : [...prev, message]));
    } else if (event.type === 'retract' && event.hadPartial) {
      playStore.set('fullMessageHistory', (prev) => (prev.at(-1)?.role === 'assistant' ? prev.slice(0, -1) : prev));
    }
  };

  /** Opens this turn's During AI Output run over the state the before box left; null when no script or World Tool has one. */
  const openTurnOutputRun = (start: TurnStart | undefined, paced: boolean, onScreen: () => boolean): OutputRun | null => {
    const running = run.runningTurn.current;
    const prepared = (start?.landing ?? statCode).prepareTurnStartCode(running && turnCodeBase(running), 'output');
    // The narration's own offer: a Tool it can't call never opens the run.
    const { resolveEndpoint, tools, enabledTools, toolsEnabled, worldTools } = start?.transport ?? port.settings();
    const offered = toolsSupported(resolveEndpoint('narration').reasoning)
      ? toolsOfferedTo('narration', tools, enabledTools, toolsEnabled, worldTools) : [];
    const triggers = running?.carried.worldTools?.outputTriggers(offered);
    // The crawl shows each sentence as it passes, so only the fade reveal holds any back.
    const output = prepared && openOutputRun(prepared.turn, {
      released: paced ? getRevealReleased : undefined, triggers,
      onShows: (shows) => { if (onScreen()) viewStore.set('liveShows', shows); },
    });
    if (running) running.carried.output = prepared && output ? { run: output, assembly: prepared.assembly } : null;
    return output;
  };

  /**
   * The narration's sink: live reasoning on the transport, the rest on the Narration Stream. `settled` answers
   * the narration after its During AI Output scripts, once the last sentence has passed; undefined with none.
   * `end` stops listening for the play's end.
   */
  const narrationSink = (
    playEnd: AbortSignal, start?: TurnStart,
  ): { sink: TransportSink; settled: () => Promise<string | undefined>; end: () => void } => {
    const onScreen = () => port.mounted() && !playEnd.aborted;
    const { fade, crawl } = port.reveal();
    const paced = start?.paced ?? port.reveal().paced;
    const output = openTurnOutputRun(start, paced, onScreen);
    // An output script rewrites whole sentences, so the crawl must not show the raw tail.
    const reveal = narrationRevealListener({
      fade, crawl, paced, wholeSentences: output !== null,
      onOpened: () => viewStore.set('isRevealingNarration', true),
    });
    const entities = start
      ? playReadsFrom(start.state, frozenPlay(start.inputs, play), run).allEntities()
      : playReadsFrom(playStore.snapshot(), play, run).allEntities();
    // The quote reader goes first: it must see each arrival before the pacer does.
    const listeners = [port.quoteReading, reveal, landingListenerOver(paced), sceneListListenerOver(entities), historyListener];
    // Opt-in streaming read-aloud needs a loaded model.
    const streamsAudio = start ? start.transport.streamNarrationAudio && start.voiceLoaded : port.settings().streamNarrationAudio && viewStore.get('voiceLoaded');
    if (streamsAudio) listeners.push(readAloudListener);
    const rewriting = output && rewriteSentences(output.rewrite, ...listeners);
    const toScreen = fanOut([liveReasoningSink(), narrationStream(...(output && rewriting ? [output.listener, rewriting.listener] : listeners))]);
    // A loaded save owns the reveal and the history by now, so only the stream's own voice and quotes hear the stop.
    const stopWithPlay = () => {
      rewriting?.abandon();
      port.quoteReading({ type: 'canceled' });
      if (streamsAudio) readAloudListener({ type: 'canceled' });
    };
    playEnd.addEventListener('abort', stopWithPlay, { once: true });
    // After an unmount or a load, no event reaches the screen, and the turn stops waiting on the scripts.
    return {
      sink: (event) => { if (onScreen()) toScreen(event); else rewriting?.abandon(); },
      settled: rewriting ? rewriting.final : () => Promise.resolve(undefined),
      end: () => playEnd.removeEventListener('abort', stopWithPlay),
    };
  };

  /** Sends one request through the Request Transport, with the sinks its type reports to. */
  const sendAiRequest = async ({ fetchImpl, turnKey, start, ...args }: ViewRequest): Promise<string> => {
    const { type: requestType, silent = false, quiet = false } = args;
    if (!silent && !quiet) viewStore.set('aiRequestType', requestType);
    const lookups = lookupSink();
    const sinks = [captureSink(requestType), failureSinkFor(cantFitLandingNow(start)), lookups.sink];
    const playEnd = playSignalOf(run);
    const narration = requestType === 'narration' ? narrationSink(playEnd, start) : null;
    if (narration) sinks.push(narration.sink);
    if (requestType === 'choices') sinks.push((event) => { if (!playEnd.aborted) choicesSink(event); });
    try {
      // Every pass of a turn shares its Formamorph AI turn, a background pass the turn it belongs to.
      const key = turnKey ?? args.attachTurnId;
      const hostedTurn = key ? hostedSession.turnFor(key) : undefined;
      const { streamNarrationAudio: _, ...context } = start?.transport ?? port.settings();
      const text = await transportRequest(args, { ...context, hostedTurn, ...(fetchImpl && { fetchImpl }) }, fanOut(sinks));
      // The turn reads the narration its scripts left, which is what the screen and the save already hold.
      return (narration && text ? await narration.settled() : undefined) ?? text;
    } finally {
      lookups.end();
      narration?.end();
    }
  };

  /**
   * What one failure tells the player. `spokeForItself` is true when the failed request already showed its
   * own toast: the transport does that for foreground requests only, so a silent pass still needs the generic one.
   * `discard` drops the failed turn's unpaired user message and puts its choices back.
   */
  const reportTurnFailure = (kind: TurnErrorKind, error: unknown, spokeForItself: boolean, isOpeningTurn: boolean, discard: () => void) => {
    // An empty narration threw nothing, so the opening turn's started flag was never set and is left alone.
    if (kind === 'emptyNarration') {
      discard();
      logSystem(i18n.t(($) => $.play.gameView.log.emptyNarration));
      port.notify({ kind: 'emptyNarration' });
      return;
    }
    // A partly streamed reply keeps its [user, assistant] pair; the discard drops only a lone user message.
    discard();
    if (isOpeningTurn) playStore.set('isGameStarted', false);
    // A foreground request's connection failure already showed its own guide toast.
    if (kind === 'connection' && spokeForItself) {
      logSystem(i18n.t(($) => $.play.gameView.log.unreachable));
      return;
    }
    const message = turnErrorMessage(kind);
    port.notify({ kind: 'failed', message, error, spokeForItself });
    logSystem(message);
  };

  return { sendAiRequest, landNarration, releaseChoices, reportTurnFailure };
};

export type TurnTransport = ReturnType<typeof turnTransportOver>;
