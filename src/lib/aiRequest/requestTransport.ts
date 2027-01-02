import { randomUUID } from '@/lib/uuid';
import type { AIRequestType, RequestMessage, Tool, ToolEnabledMap } from '@/types';
import type { AiRequestRecord } from '@/lib/aiContext/requestRecord';
import { requestStatsOf, type AiRequestStats } from '@/lib/aiContext/requestStats';
import { stripReasoning } from '@/lib/aiResponse';
import { outputReserve, trimToLastSentence } from '@/lib/outputLength';
import { promptTokensWithin } from '@/lib/turnBanding';
import { toDebugEndpoint } from '@/lib/promptEndpoints';
import type { RequestAnatomy } from '@/lib/requestAnatomy';
import { readStatResponse, repairCutStatReply, type StatRequestSnapshot } from '@/lib/statRequest';
import { snapshotToolExecutor, toolsOfferedTo } from '@/lib/tools/toolOffer';
import type { ToolSnapshot } from '@/lib/tools/toolSnapshot';
import { recordParityRequest, recordParityResponse } from '@/lib/turnPipeline/parityRecorder';
import type { ReasoningEffortField } from '@/lib/reasoningEffort';
import { buildAiRequestSpec, type AiEndpointTarget, type AiSettingsSnapshot } from './aiRequestSpec';
import { hostedSession as appHostedSession, type HostedSession } from '@/lib/hostedAi/hostedSession';
import { hostedStateSends } from '@/lib/hostedAi/refusals';
import type { HostedTurn } from '@/lib/hostedAi/hostedTurn';
import type { FitCallback } from '@/lib/hostedAi/hostedFit';
import type { OverWindow, PromptRoom } from '@/lib/hostedAi/hostedPromptCount';
import { ABORTED_FINISH_REASON, AiStreamError, isCantFit, LENGTH_FINISH_REASON } from './aiStream';
import { asTextMessage } from './imageParts';
import { rejectedEndpointOverride, type RejectedEndpointOverride } from './rejectedOverride';
import { SchemaRefused, schemaRejected, withTextFallback, type ResponseSchema } from './responseSchema';
import { streamAiToolLoop, type AiToolRound, type ToolExecutor } from './toolLoop';

/**
 * The Request Transport: carries one AI request from its arguments to its final text, outside React. It
 * reports everything it observes through the sink the caller passes with that request, and never touches
 * the screen.
 */

/** One AI call. A Turn Pipeline pass request already has this shape. */
export interface TransportRequest {
  systemPrompt: string;
  messages: RequestMessage[];
  type: AIRequestType;
  /** Absent (or null) leaves the request type's own default cap to apply downstream. */
  maxTokens?: number | null;
  signal?: AbortSignal;
  /** Inspection sidecar for the AI-context viewer. Captured with the request; never sent. */
  anatomy?: RequestAnatomy;
  /** Fails without a toast, and is captured only with the inspection toggle on, onto `attachTurnId`'s turn. */
  silent?: boolean;
  attachTurnId?: string;
  statRequest?: StatRequestSnapshot;
  responseSchema?: ResponseSchema;
  /** What the request sends instead when the endpoint refuses its schema. */
  textFallback?: Partial<TransportRequest>;
  /** Runs this request's Tools; absent, the request builds its own from the context's snapshot. */
  executeTool?: ToolExecutor;
  /** Rebuilds the request with a smaller trimmable part when it is over its window. */
  fit?: FitCallback<FittedRequest>;
}

/** What a fit rebuilds. */
export type FittedRequest = Pick<TransportRequest, 'systemPrompt' | 'messages' | 'anatomy'>;

/** A resolved endpoint, with the preset it resolved to. */
export type TransportTarget = AiEndpointTarget & { presetId: string | null; presetName: string };

const promptRoomOf = (contextWindow: number, reserve: number): PromptRoom => ({
  limit: promptTokensWithin(contextWindow, reserve, 0),
  target: promptTokensWithin(contextWindow, reserve),
});

/** What the view hands the transport, read once per request. */
export interface TransportContext {
  settings: AiSettingsSnapshot;
  /** Names each request kind's endpoint: its pinned preset, or the active endpoint it follows. */
  resolveEndpoint: (kind: AIRequestType) => TransportTarget;
  /** The catalog, then the user Tools. */
  tools: readonly Tool[];
  /** The world's own Tools, offered past the preset switches. */
  worldTools: readonly Tool[];
  enabledTools: ToolEnabledMap;
  toolsEnabled: boolean;
  /** Builds the Tool Snapshot a request without its own executor reads. */
  toolSnapshot: () => ToolSnapshot;
  /** Show Silent Requests: capture silent requests and tool rounds. */
  showSilentRequests: boolean;
  noteReasoningReply: (target: { url: string; model: string }, reasoningText: string, content: string, effort: ReasoningEffortField | null) => void;
  noteSchemaRejected: (target: SchemaRefused['target']) => void;
  /** The AI Stream's fetch. Tests pass a fake; production leaves the global. */
  fetchImpl?: typeof fetch;
  /** The Formamorph AI turn this request belongs to, which shows one hosted message however many calls fail. */
  hostedTurn?: HostedTurn;
  /** Tests pass their own; the app uses its one session. */
  hostedSession?: HostedSession;
}

/** A structured rejection of an endpoint override the request carried. */
export interface RejectedOverrideFailure {
  kind: 'rejectedOverride';
  error: unknown;
  override: RejectedEndpointOverride;
  endpointId: string;
  presetName: string;
}

/** A failure the caller must show. A silent request's ordinary failure is not one. */
export type TransportFailure = RejectedOverrideFailure | { kind: 'request'; error: unknown };

/** Everything one request observes, in the order it happens. */
export type TransportEvent =
  /** `attachTo` names the turn a silent request belongs to; null means the current turn. */
  | { type: 'requestCaptured'; record: AiRequestRecord & { id: string }; attachTo: string | null }
  /** The endpoint accepted the request and has a body to stream. */
  | { type: 'opened' }
  /** The running reply, raw, reasoning tags included. */
  | { type: 'delta'; content: string }
  /** The running native reasoning field. */
  | { type: 'reasoning'; text: string }
  /** A round that streamed text ended in Tool calls: that text is not the reply. */
  | { type: 'retract' }
  | { type: 'toolCalls'; names: string[] }
  | { type: 'roundStarted' }
  | { type: 'toolRound'; round: AiToolRound }
  /** The request stopped after it opened. Nothing else follows. */
  | { type: 'canceled' }
  | {
    type: 'responseCaptured';
    id: string;
    attachTo: string | null;
    /** `messages` and `anatomy` replace the captured ones when a fit rebuilt the request. */
    response: Pick<AiRequestRecord, 'response' | 'reasoning' | 'toolRounds' | 'statDiagnostics' | 'stats'> & Partial<Pick<AiRequestRecord, 'messages' | 'anatomy'>>;
  }
  | { type: 'failure'; failure: TransportFailure }
  /** `text` is the final reply; `raw` is the reply as streamed. */
  | { type: 'done'; text: string; raw: string; reasoningText: string; finishReason: string | null };

export type TransportSink = (event: TransportEvent) => void;

/**
 * Whether a failure reaches the player. A hosted refusal shows once per turn; a silent request shows a
 * blocking state's message only once per state, and a can't-fit only once per request type, so a
 * background pass that keeps failing says so once.
 */
function failureShown(error: unknown, silent: boolean, requestType: AIRequestType, context: TransportContext): boolean {
  const session = context.hostedSession ?? appHostedSession;
  if (isCantFit(error)) return !silent || session.claimCantFitNotice(requestType);
  const hosted = error instanceof AiStreamError ? error.hosted : undefined;
  if (!hosted) return !silent;
  const state = hosted.presetState;
  const turnMessage = () => context.hostedTurn?.claimMessage() ?? true;
  if (silent) return state !== null && !hostedStateSends(state) && session.claimAnnouncement(state) && turnMessage();
  const shown = turnMessage();
  if (shown && state !== null) session.markAnnounced(state);
  return shown;
}

/** Sends `request` and answers its final text, retrying once without the schema when the endpoint refuses it.
 *  A stopped request answers empty text. */
export function transportRequest(request: TransportRequest, context: TransportContext, sink: TransportSink): Promise<string> {
  return withTextFallback(request, (args) => sendOnce(args, context, sink), context.noteSchemaRejected);
}

async function sendOnce(request: TransportRequest, context: TransportContext, sink: TransportSink): Promise<string> {
  const {
    systemPrompt, messages, type: requestType, maxTokens: maxTokensOverride = null, signal, silent = false,
    attachTurnId, anatomy, statRequest, responseSchema, textFallback, fit,
  } = request;
  // Text only, so an attached image never enters the recording.
  const paritySeq = recordParityRequest({ systemPrompt, messages: messages.map(asTextMessage), type: requestType, maxTokens: maxTokensOverride, silent, attachTurnId });

  // Resolved once, so the capture and the body can never disagree about which target answered.
  const target = context.resolveEndpoint(requestType);
  const tools = toolsOfferedTo(requestType, context.tools, context.enabledTools, context.toolsEnabled, context.worldTools);
  const executeTool = tools.length ? request.executeTool ?? snapshotToolExecutor(context.toolSnapshot) : undefined;
  const build = (call: FittedRequest) => buildAiRequestSpec({ ...context.settings, resolveTarget: () => target }, {
    systemPrompt: call.systemPrompt, messages: call.messages, requestType, maxTokensOverride, ...(executeTool && { tools }), ...(responseSchema && { responseSchema }),
  });
  // The capture follows a fit of the first round once the stream sends it, so the viewer shows the messages that round sent.
  type Fitted = Pick<AiRequestRecord, 'messages' | 'anatomy'>;
  const sent: { fitted?: Fitted; pending?: Fitted; opened?: true } = {};
  const built = build({ systemPrompt, messages, anatomy });
  const spec = fit ? {
    ...built,
    ...(!target.hosted && target.contextWindow !== undefined && { promptRoom: promptRoomOf(target.contextWindow, outputReserve(built.body.max_tokens)) }),
    fit: (over: OverWindow) => {
      const next = fit(over);
      if (!next) return null;
      const { body } = build(next);
      if (!sent.opened) sent.pending = { messages: body.messages, anatomy: next.anatomy };
      return body;
    },
  } : built;
  const adoptFit = () => { if (sent.pending) sent.fitted = sent.pending; };
  // The tool loop wraps a fit in a new body but keeps its message objects.
  const sendsPending = (wire: readonly unknown[]) => {
    const pending = sent.pending?.messages;
    return !!pending && wire.length === pending.length && wire.every((message, i) => message === pending[i]);
  };

  const captured = !silent || (context.showSilentRequests && attachTurnId !== undefined);
  const attachTo = silent ? attachTurnId ?? null : null;
  const captureId = randomUUID();
  // Only token events are guarded: a sink that throws on any other event fails the request.
  const emit = (event: TransportEvent) => {
    try { sink(event); } catch (e) { console.error('Error presenting a streamed token:', e); }
  };

  const toolRounds: AiToolRound[] = [];
  try {
    if (captured) sink({
      type: 'requestCaptured',
      attachTo,
      record: {
        type: requestType,
        // The wire messages, so the viewer shows exactly what was sent.
        messages: spec.body.messages,
        id: captureId,
        statRequestId: statRequest?.id,
        anatomy,
        endpoint: toDebugEndpoint(target, spec.body, spec.target.reasoning.dialect),
      },
    });

    let content = '';
    let reasoningText = '';
    let finishReason: string | null = null;
    let stats: AiRequestStats | undefined;
    let opened = false;
    const events = streamAiToolLoop(spec, {
      signal, execute: executeTool, captureRounds: context.showSilentRequests, fetchImpl: context.fetchImpl,
      hostedTurn: context.hostedTurn, hostedSession: context.hostedSession,
    });
    for await (const event of events) {
      if (event.type === 'debug') {
        if (event.debug.kind === 'request' && sendsPending(event.debug.body.messages)) adoptFit();
        if (event.debug.kind === 'response') { opened = true; sent.opened = true; sink({ type: 'opened' }); }
        if (event.debug.kind === 'parse') console.error('Error parsing streaming response:', event.debug.error);
        if (event.debug.kind === 'overrun') {
          const { dialect, tokens, budget } = event.debug;
          console.debug(`${dialect} thought ran ${tokens} tokens against a budget of ${budget}`);
        }
        continue;
      }
      if (event.type === 'toolRound') { toolRounds.push(event.round); sink({ type: 'toolRound', round: event.round }); continue; }
      if (event.type === 'toolCalls') {
        if (content.trim()) { content = ''; sink({ type: 'retract' }); }
        sink({ type: 'toolCalls', names: event.names });
        continue;
      }
      if (event.type === 'roundStarted') { sink({ type: 'roundStarted' }); continue; }
      if (event.type === 'done') {
        // The stream's own finals replace the running values.
        content = event.result.content;
        reasoningText = event.result.reasoningText;
        finishReason = event.result.finishReason;
        stats = requestStatsOf(event.result);
        break;
      }
      if (event.type === 'reasoning') { reasoningText = event.text; emit({ type: 'reasoning', text: reasoningText }); }
      else { content = event.content; emit({ type: 'delta', content }); }
    }

    // A stop ends the stream gracefully with its partial content; the request still answers nothing.
    if (signal?.aborted || finishReason === ABORTED_FINISH_REASON) {
      if (opened) sink({ type: 'canceled' });
      return '';
    }

    const raw = content.trim();
    context.noteReasoningReply(spec.target, reasoningText, raw, spec.reasoningLevel ?? null);
    let text = stripReasoning(content);
    // A narration cut at the token cap ends on its last complete sentence, and a stat reply on its last complete
    // change. Other replies are data.
    if (finishReason === LENGTH_FINISH_REASON) {
      if (requestType === 'narration') text = trimToLastSentence(text.trim());
      else if (statRequest && responseSchema) text = repairCutStatReply(text, statRequest);
    }
    text = text.trim();
    recordParityResponse(paritySeq, raw);

    if (captured) sink({
      type: 'responseCaptured',
      id: captureId,
      attachTo,
      response: {
        ...sent.fitted,
        response: raw,
        ...(reasoningText.trim() ? { reasoning: reasoningText } : {}),
        ...(toolRounds.length ? { toolRounds } : {}),
        stats,
        statDiagnostics: statRequest ? readStatResponse(text, statRequest).diagnostics : undefined,
      },
    });
    sink({ type: 'done', text, raw: content, reasoningText, finishReason });
    return text;
  } catch (error) {
    // The text-pass retry speaks for this failure.
    if (spec.body.response_format && textFallback && schemaRejected(error)) throw new SchemaRefused(spec.target, error);
    // A stop never lands here: the stream turns an aborted fetch or read into a graceful finish.
    console.error('Error in the request transport:', error);
    // A Formamorph AI can't-fit was never sent, so it shows the last fit it tried; a refused one shows what was sent.
    if (isCantFit(error) && error.cantFit.source === 'hosted') adoptFit();
    // The Tools that ran before a round over the window keep their rounds in the viewer, and a fit its messages.
    if (captured && ((toolRounds.length && isCantFit(error)) || sent.fitted)) {
      sink({ type: 'responseCaptured', id: captureId, attachTo, response: { ...sent.fitted, response: '', ...(toolRounds.length && { toolRounds }) } });
    }
    const override = rejectedEndpointOverride(error, spec);
    // A persisted settings change explains itself even on a silent request.
    if (override) sink({ type: 'failure', failure: { kind: 'rejectedOverride', error, override, endpointId: spec.target.endpointId, presetName: target.presetName } });
    else if (failureShown(error, silent, requestType, context)) sink({ type: 'failure', failure: { kind: 'request', error } });
    throw error;
  }
}

