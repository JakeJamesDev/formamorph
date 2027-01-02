import type { WireMessage } from '@/types';
import { i18n } from '@/i18n/instance';
import { fixedEnglish } from '@/lib/fixedEnglish';
import type { ReasoningDialect } from '@/lib/reasoningDialect';
import { redactUrl } from '@/lib/redactUrl';
import { describeResponseBody } from '@/lib/responseBody';
import { fixedReasoningLevelLabel } from '@/lib/reasoningEffort';
import { FIXED_REQUEST_LABELS, REQUEST_LABELS } from '@/lib/promptGroups';
import { isMaxOutputKind } from '@/lib/promptMaxOutput';
import type { AiRequestBody, AiRequestSpec } from './aiRequestSpec';
import { noteImagesDropped } from './localEngineImageDrop';
import { noteUnusableExtraParams } from './extraParamsWarning';
import { reasoningOverrun } from './reasoningOverrun';
import { hostedSession as appHostedSession, type HostedSession } from '@/lib/hostedAi/hostedSession';
import { HostedTurn, type HostedTurnClaim } from '@/lib/hostedAi/hostedTurn';
import { parseHostedUsage } from '@/lib/hostedAi/hostedState';
import { TURN_HEADER } from '@/lib/hostedAi/hostedUrls';
import { cantFitText, hostedStateCopy } from '@/lib/hostedAi/hostedCopy';
import { hostedPromptEstimate, overHostedWindow, overPromptRoom, type CantFit, type CountedBody, type OverWindow } from '@/lib/hostedAi/hostedPromptCount';
import { LOCAL_CONTEXT_OVERFLOW_POLICIES, type LocalContextOverflow } from '@/contexts/settingsDefaults';
import { isHostedEndpoint } from '@/lib/textEndpointPresets';
import { hostedStateSends, readHostedRefusal, type HostedPresetState, type HostedRefusal } from '@/lib/hostedAi/refusals';

/** Why a stream failed. `parse` is reported per bad line as a debug event, never thrown — a malformed
 *  frame is skipped so the rest of the stream still arrives. `cut-thought`: the server stopped the reply
 *  on its token limit before any answer or call. `hosted`: Formamorph AI's state refused the call unsent.
 *  `cant-fit`: the request is over its window: Formamorph AI's, unsent, or the one an endpoint refused it for. */
export type AiStreamErrorKind = 'http' | 'no-body' | 'parse' | 'cut-thought' | 'hosted' | 'cant-fit';

/** Structured detail an endpoint returned with an HTTP failure, when it supplied an OpenAI-style error body. */
export interface AiServerError {
  message?: string;
  parameter?: string;
  type?: string;
  code?: string;
}

export class AiStreamError extends Error {
  override name = 'AiStreamError';
  readonly kind: AiStreamErrorKind;
  readonly status?: number;
  readonly response?: Response;
  readonly serverError?: AiServerError;
  /** The Error Details text: the request, the status, the server's fields and its raw body. */
  readonly details?: string;
  /** What Formamorph AI refused, on a call to it. */
  readonly hosted?: HostedRefusal;
  /** `cant-fit`: how far over which window the request was. */
  readonly cantFit?: CantFit;
  /** The player's own server refused their token or limited their requests; see `ErrorDetails.noReport`. */
  readonly noReport?: true;

  constructor(kind: AiStreamErrorKind, message: string, detail?: {
    status?: number; response?: Response; serverError?: AiServerError; details?: string; cause?: unknown; hosted?: HostedRefusal;
    cantFit?: CantFit; noReport?: true;
  }) {
    super(message, { cause: detail?.cause });
    this.kind = kind;
    this.status = detail?.status;
    this.response = detail?.response;
    this.serverError = detail?.serverError;
    this.details = detail?.details;
    this.hosted = detail?.hosted;
    this.cantFit = detail?.cantFit;
    this.noReport = detail?.noReport;
  }
}

/** Whether `error` is a request too long for its window. */
export const isCantFit = (error: unknown): error is AiStreamError & { cantFit: CantFit } =>
  error instanceof AiStreamError && error.kind === 'cant-fit' && error.cantFit !== undefined;

function recordOf(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

/** The structured fields of an OpenAI-compatible error body, or nothing when the body is empty or malformed. */
function parseServerError(raw: string): AiServerError | undefined {
  if (!raw.trim()) return undefined;
  try {
    const payload = recordOf(JSON.parse(raw));
    const error = recordOf(payload?.error) ?? payload;
    if (!error) return undefined;
    const message = typeof error.message === 'string' ? error.message : undefined;
    const parameter = typeof error.param === 'string'
      ? error.param
      : typeof error.parameter === 'string' ? error.parameter : undefined;
    const type = typeof error.type === 'string' ? error.type : undefined;
    const code = typeof error.code === 'string' || typeof error.code === 'number' ? String(error.code) : undefined;
    return message || parameter || type || code ? { message, parameter, type, code } : undefined;
  } catch {
    return undefined;
  }
}

/** The Error Details lines that name the request; staff read these field lines in English. */
const requestLines = (spec: AiStreamSpec): string[] =>
  [fixedEnglish(`Request: POST ${redactUrl(spec.url)}`), spec.body.model ? fixedEnglish(`Model: ${spec.body.model}`) : ''].filter(Boolean);

/** The hint that says where the player raises the cap a request type sends, or `null` for a fixed cap. */
function maxOutputHint(requestType: AiStreamSpec['requestType'], prompt: string): string | null {
  // Help requests take their cap from the help window's own prompt options.
  if (requestType === 'help') return i18n.t(($) => $.game.aiRequest.raiseMaxOutputHelp);
  return isMaxOutputKind(requestType) ? i18n.t(($) => $.game.aiRequest.raiseMaxOutput, { prompt }) : null;
}

/** The error for a reply the server stopped on its token limit before any answer or call. */
export function cutThoughtFailure(spec: AiStreamSpec): AiStreamError {
  const limit = spec.body.max_tokens === undefined ? [] : [fixedEnglish(`max_tokens: ${spec.body.max_tokens}`)];
  const { thinkingRoom: room } = spec;
  const roomLines = room
    ? [fixedEnglish(`Thinking Room: ${room.tokens}`), fixedEnglish(`Thinking Room Strength: ${fixedReasoningLevelLabel(room.strength)}`)]
    : [];
  const prompt = REQUEST_LABELS[spec.requestType] ?? spec.requestType;
  const message = room
    ? i18n.t(($) => $.game.aiRequest.cutThoughtRoom, { prompt })
    : i18n.t(($) => $.game.aiRequest.cutThoughtLimit, { prompt });
  // With no room, the app didn't know the model thinks, so the cap held the thought too.
  const hintLine = room ? null : maxOutputHint(spec.requestType, prompt);
  const hint = hintLine ? ['', hintLine] : [];
  return new AiStreamError('cut-thought', message, {
    details: [fixedEnglish(`Prompt: ${FIXED_REQUEST_LABELS[spec.requestType] ?? spec.requestType}`), ...requestLines(spec), ...limit, ...roomLines, ...hint].join('\n'),
  });
}

/** An HTTP failure, and the endpoint's context refusal when it was one. */
interface HttpFailure {
  failure: AiStreamError;
  refusal: ContextRefusal | null;
}

/** The player's sentence when a server they chose refuses their token or limits their requests. Formamorph AI,
 *  the built-in engine and the Demo AI are ours, so their refusals stay reportable. */
function ownServerRefusal(status: number, spec: AiStreamSpec): string | null {
  if (spec.target?.hosted || spec.target?.localEngine || isHostedEndpoint(spec.url)) return null;
  // 401 only: OpenRouter also answers 403 for moderation, which a token fix can't solve.
  if (status === 401) return i18n.t(($) => $.game.aiRequest.tokenRefused);
  return status === 429 ? i18n.t(($) => $.game.aiRequest.limited) : null;
}

/** The error for an HTTP failure, with its context refusal; the body is read once and its raw text joins the details. */
async function httpFailure(response: Response, spec: AiStreamSpec): Promise<HttpFailure> {
  let raw = '';
  try {
    if (typeof response.text === 'function') raw = await response.text();
  } catch { /* An unreadable body leaves only the status. */ }
  const serverError = parseServerError(raw);
  const hosted = spec.target?.hosted ? readHostedRefusal(response.status, parseJson(raw)) : undefined;
  const status = fixedEnglish(`Status: ${[response.status, response.statusText].filter(Boolean).join(' ')}`);
  const message = serverError?.message ? fixedEnglish(`Message: ${serverError.message}`) : null;
  const refusal = spec.target?.hosted ? null : contextRefusal(response.status, parseJson(raw), spec.target?.localEngine ? 'engine' : 'endpoint');
  if (refusal) return { failure: exactCantFitFailure(spec, refusal.over, message ? [status, message] : [status]), refusal };
  const lines = [
    ...requestLines(spec),
    status,
    message,
    serverError?.parameter && fixedEnglish(`Param: ${serverError.parameter}`),
    serverError?.type && fixedEnglish(`Type: ${serverError.type}`),
    serverError?.code && fixedEnglish(`Code: ${serverError.code}`),
  ].filter(Boolean);
  const ownRefusal = ownServerRefusal(response.status, spec);
  const failure = new AiStreamError('http', hosted?.message || ownRefusal || `HTTP ${response.status}`, {
    ...(ownRefusal && { noReport: true }),
    status: response.status,
    response,
    serverError,
    hosted,
    details: [...lines, '', fixedEnglish('Response:'), describeResponseBody(raw)].join('\n'),
  });
  return { failure, refusal: null };
}

function parseJson(raw: string): unknown {
  try { return JSON.parse(raw); } catch { return null; }
}

/** The error for a Formamorph AI call its preset state refuses before it is sent. */
function hostedStateFailure(spec: AiStreamSpec, state: HostedPresetState): AiStreamError {
  return new AiStreamError('hosted', hostedStateCopy(state)?.reason ?? i18n.t(($) => $.game.aiRequest.hostedCantTake), {
    hosted: { status: 0, code: null, message: '', presetState: state },
    details: [...requestLines(spec), fixedEnglish(`Formamorph AI: ${state}`)].join('\n'),
  });
}

/** The error for a Formamorph AI call over its window, which is never sent. */
function cantFitFailure(spec: AiStreamSpec, over: OverWindow): AiStreamError {
  const cantFit: CantFit = { source: 'hosted', ...over };
  return new AiStreamError('cant-fit', cantFitText({ kind: 'prompt' }, cantFit), {
    cantFit,
    details: [...requestLines(spec), fixedEnglish(`Estimated prompt tokens: ${over.estimate}`), fixedEnglish(`Window: ${over.window}`)].join('\n'),
  });
}

const finiteNumber = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

/** A llama-server context refusal: the can't-fit numbers, the uncut total, and what the engine proxy adds. */
interface ContextRefusal {
  over: CantFit & { source: 'engine' | 'endpoint' };
  total: number;
  /** The policy that ran; absent from a plain llama-server. */
  policy: LocalContextOverflow | null;
  /** The server refused a body the proxy cut, so its count is not of the body sent. */
  bodyCut: boolean;
}

/** A llama-server context refusal's numbers; a plain llama-server sends no room or kept count of the engine proxy's. */
function contextRefusal(status: number, payload: unknown, source: 'engine' | 'endpoint'): ContextRefusal | null {
  const error = recordOf(recordOf(payload)?.error);
  if (status !== 400 || error?.type !== 'exceed_context_size_error') return null;
  const total = finiteNumber(error.n_prompt_tokens);
  const context = finiteNumber(error.n_ctx);
  if (total === null || context === null) return null;
  const policy = LOCAL_CONTEXT_OVERFLOW_POLICIES.find((p) => p.value === error.overflow_policy)?.value ?? null;
  return {
    over: { source, estimate: finiteNumber(error.n_kept_tokens) ?? total, window: finiteNumber(error.n_prompt_room) ?? context },
    total,
    policy,
    bodyCut: error.body_cut === true,
  };
}

/** The part of `body` the server keeps at its largest cut; mirrors the proxy's Context Overflow rule. */
function keptPart(body: AiStreamSpec['body'], refusal: ContextRefusal): CountedBody {
  const { messages, tools } = body;
  const { policy } = refusal;
  if (!policy || policy === 'stopAtLimit' || refusal.over.estimate >= refusal.total) return { messages, tools };
  const lastUser = messages.findLastIndex((m) => m.role === 'user');
  const sys = messages[0]?.role === 'system' ? 1 : 0;
  let from = sys;
  if (policy === 'truncateMiddle') {
    const firstUser = messages.findIndex((m, i) => i >= sys && i < lastUser && m.role === 'user');
    if (firstUser >= 0) from = firstUser + 1;
  }
  if (lastUser <= from) return { messages, tools };
  return { messages: [...messages.slice(0, from), ...messages.slice(lastUser)], tools };
}

/** The reduced JSON characters the hosted count measures. */
const countedChars = (body: CountedBody): number => hostedPromptEstimate(body, 1);

/** The body to resend after a context refusal, fit until its kept part fits the room; null when a resend can't help. */
function contextRetryBody(spec: AiStreamSpec, refusal: ContextRefusal): AiStreamSpec['body'] | null {
  if (!spec.fit || refusal.bodyCut || refusal.total <= 0) return null;
  const sent = spec.body;
  const ratio = countedChars(sent) / refusal.total;
  const sentKept = keptPart(sent, refusal);
  const sentKeptChars = countedChars(sentKept);
  const { estimate: keptTokens, window } = refusal.over;
  let body = sent;
  let estimate = keptTokens;
  while (estimate > window) {
    const next = spec.fit({ estimate, window, ratio, largerTier: false });
    // A rebuild no smaller than the last can't make progress.
    if (!next || countedChars(next) >= countedChars(body)) return null;
    body = next;
    estimate = keptTokens + Math.ceil((countedChars(keptPart(body, refusal)) - sentKeptChars) / ratio);
  }
  return body === sent ? null : body;
}

/** The error for a request an endpoint refused for its context, with the exact counts it sent. */
function exactCantFitFailure(spec: AiStreamSpec, over: CantFit, serverLines: string[]): AiStreamError {
  const counts = over.source === 'engine'
    ? [fixedEnglish(`Prompt tokens to keep: ${over.estimate}`), fixedEnglish(`Prompt room: ${over.window}`)]
    : [fixedEnglish(`Prompt tokens: ${over.estimate}`), fixedEnglish(`Context size: ${over.window}`)];
  return new AiStreamError('cant-fit', cantFitText({ kind: 'prompt' }, over), {
    cantFit: over,
    details: [...requestLines(spec), ...counts, ...serverLines].join('\n'),
  });
}

/** Rebuilds a request smaller until `overOf` finds it fits or its fit has nothing left to trim. */
function fitBeforeSend(built: AiStreamSpec, overOf: (body: AiStreamSpec['body']) => OverWindow | null): { spec: AiStreamSpec; over: OverWindow | null } {
  let spec = built;
  let over = overOf(spec.body);
  while (over && spec.fit) {
    const body = spec.fit(over);
    if (!body) break;
    spec = { ...spec, body };
    over = overOf(body);
  }
  return { spec, over };
}

/** The body to resend after a window refusal, rebuilt to the server's own estimate; null unless it counts smaller. */
function windowRetryBody(spec: AiStreamSpec, refusal: HostedRefusal | undefined, session: HostedSession | null): AiStreamSpec['body'] | null {
  if (!spec.fit || refusal?.code !== 'window_exceeded') return null;
  const { window, estimatedPromptTokens: estimate, tokenRatio: ratio } = refusal;
  if (window === undefined || estimate === undefined || ratio === undefined) return null;
  const body = spec.fit({ estimate, window, ratio, largerTier: session?.getSnapshot().hosted?.largerTier === true });
  return body && hostedPromptEstimate(body, ratio) < hostedPromptEstimate(spec.body, ratio) ? body : null;
}

/** A mid-stream `event: error` from Formamorph AI. */
function hostedStreamFailure(spec: AiStreamSpec, refusal: HostedRefusal): AiStreamError {
  return new AiStreamError('http', refusal.message || i18n.t(($) => $.game.aiRequest.hostedStopped), {
    status: refusal.status,
    hosted: refusal,
    details: [...requestLines(spec), refusal.code && fixedEnglish(`Code: ${refusal.code}`), refusal.message && fixedEnglish(`Message: ${refusal.message}`)]
      .filter(Boolean).join('\n'),
  });
}

/** Clock marks for one stream, in the injected clock's units. `firstTokenAt` is the first token of any kind
 *  and `firstContentAt` the first visible one, so their gap is the think time. Null means it never arrived. */
export interface AiStreamTimings {
  startedAt: number;
  firstTokenAt: number | null;
  firstContentAt: number | null;
  endedAt: number;
}

/** One function call the model made, reassembled from its streamed pieces. `arguments` is the raw JSON text. */
export interface AiToolCall {
  id: string;
  name: string;
  arguments: string;
}

/** The field a native reasoning model streams its scratchpad in. A reply echoes it back under the same name. */
export type AiReasoningField = 'reasoning' | 'reasoning_content';

/** How much one stream produced. `reportedTokens` is the endpoint's own count, where it sends one. */
export interface AiStreamOutput {
  frames: number;
  reportedTokens: number | null;
  /** From the first token to the end of the stream. */
  generatingMs: number;
}

export interface AiStreamResult {
  content: string;
  reasoningText: string;
  /** Which field carried the reasoning; null where none arrived. */
  reasoningField: AiReasoningField | null;
  /** The endpoint's own `finish_reason`, or `aborted` when the caller stopped the turn. */
  finishReason: string | null;
  /** The calls the model made this response, in index order. Empty for a plain reply. */
  toolCalls: AiToolCall[];
  timings: AiStreamTimings;
  output: AiStreamOutput;
}

export type AiStreamDebug =
  | { kind: 'request'; url: string; body: AiRequestBody<WireMessage>; startedAt: number }
  /** The endpoint accepted the request and has a body to stream — the first point a consumer can commit
   *  to this turn, since everything before it can still throw. */
  | { kind: 'response'; status: number; openedAt: number }
  | { kind: 'parse'; line: string; error: AiStreamError }
  /** A thought ran past the budget its server should have ended it at. `tokens` counts reasoning frames. */
  | { kind: 'overrun'; dialect: ReasoningDialect; tokens: number; budget: number };

export type AiStreamEvent =
  | { type: 'delta'; delta: string; content: string }
  | { type: 'reasoning'; text: string }
  | { type: 'debug'; debug: AiStreamDebug }
  | { type: 'done'; result: AiStreamResult };

export interface AiStreamOptions {
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  now?: () => number;
  /** Live-reasoning cadence; 0 emits every reasoning token. */
  reasoningThrottleMs?: number;
  /** The Formamorph AI turn this call belongs to. Absent, a call to it is a turn of its own. */
  hostedTurn?: HostedTurn;
  /** Tests pass their own; the app uses its one session. */
  hostedSession?: HostedSession;
}

/** One streamed piece of a tool call. The first piece names the call; later pieces extend its arguments. */
interface ToolCallPiece {
  /** The call's position in the response. Absent on servers that stream calls one after another. */
  index: number | null;
  id: string;
  name: string;
  arguments: string;
}

/** One decoded stream frame, as much of it as this layer reads. */
interface FrameDelta {
  content: string;
  reasoning: string;
  reasoningField: AiReasoningField | null;
  toolCalls: ToolCallPiece[];
  finishReason: string | null;
  reportedTokens: number | null;
}

/** Live-reasoning cadence. Exported because a consumer driving its own reasoning source (an inline
 *  `<think>` body, which rides `content` and so arrives unthrottled) must match this beat. */
export const DEFAULT_REASONING_THROTTLE_MS = 80;

/** The finish reason a caller-stopped turn ends with. Compared against by consumers, so it is a constant
 *  rather than a literal they can mistype. */
// eslint-disable-next-line no-restricted-syntax -- a finish reason
export const ABORTED_FINISH_REASON = 'aborted';

/** The finish reason of a reply cut at a cap: the server's own, or the Answer Cap. */
// eslint-disable-next-line no-restricted-syntax -- a finish reason
export const LENGTH_FINISH_REASON = 'length';

/** Reads one `data:` line. Returns null for a non-data line, the `[DONE]` sentinel, or a frame with nothing in it. */
function parseFrame(line: string): FrameDelta | null {
  if (!line.startsWith('data: ')) return null;
  const data = line.slice(6);
  if (data === '[DONE]') return null;
  const parsed = JSON.parse(data);
  const choice = parsed.choices?.[0];
  const delta = recordOf(choice?.delta);
  // A native reasoning model streams its scratchpad in a separate field; some backends name it
  // `reasoning_content`. Inline <think> stays in `content` and is the consumer's to strip.
  const reasoningField: AiReasoningField | null = typeof delta?.reasoning === 'string' && delta.reasoning
    ? 'reasoning'
    : typeof delta?.reasoning_content === 'string' && delta.reasoning_content ? 'reasoning_content' : null;
  const rawCalls = Array.isArray(delta?.tool_calls) ? delta.tool_calls : [];
  return {
    content: typeof delta?.content === 'string' ? delta.content : '',
    reasoning: reasoningField ? String(delta?.[reasoningField]) : '',
    reasoningField,
    toolCalls: rawCalls.flatMap((raw): ToolCallPiece[] => {
      const piece = recordOf(raw);
      if (!piece) return [];
      const fn = recordOf(piece.function);
      return [{
        index: typeof piece.index === 'number' ? piece.index : null,
        id: typeof piece.id === 'string' ? piece.id : '',
        name: typeof fn?.name === 'string' ? fn.name : '',
        arguments: typeof fn?.arguments === 'string' ? fn.arguments : '',
      }];
    }),
    finishReason: choice?.finish_reason ?? null,
    reportedTokens: typeof parsed.usage?.completion_tokens === 'number' ? parsed.usage.completion_tokens : null,
  };
}

/** Fold one streamed piece into the calls so far. A piece with an index extends the call at that index; one
 *  without extends the last call unless it names a function, which starts a new call. */
function foldToolCall(calls: AiToolCall[], byIndex: Map<number, AiToolCall>, piece: ToolCallPiece): void {
  const existing = piece.index !== null ? byIndex.get(piece.index) : piece.name ? undefined : calls.at(-1);
  if (existing) {
    if (piece.id) existing.id ||= piece.id;
    if (piece.name) existing.name ||= piece.name;
    existing.arguments += piece.arguments;
    return;
  }
  const call: AiToolCall = { id: piece.id, name: piece.name, arguments: piece.arguments };
  calls.push(call);
  if (piece.index !== null) byIndex.set(piece.index, call);
}

/** Any round's request: the caller's plain messages, or a tool round's follow-up with its wider roles. */
export type AiStreamSpec = AiRequestSpec<WireMessage>;

/**
 * Performs one streaming chat-completions request and yields its typed events.
 *
 * Lines are buffered across reads, so a payload split across network chunks is never parsed half-formed.
 * A malformed line is skipped and surfaced as a `parse` debug event. Aborting ends the stream gracefully:
 * the `done` event still carries everything received before the stop, with `aborted` as the finish reason.
 * HTTP failures and a missing body throw `AiStreamError`.
 */
export async function* streamAiRequest(built: AiStreamSpec, options: AiStreamOptions = {}): AsyncGenerator<AiStreamEvent, void, void> {
  // A request over its window is rebuilt smaller before it is sent.
  let spec = built;
  const doFetch = options.fetchImpl ?? fetch;
  const now = options.now ?? (() => performance.now());
  const throttleMs = options.reasoningThrottleMs ?? DEFAULT_REASONING_THROTTLE_MS;
  const { signal } = options;

  const startedAt = now();
  let content = '';
  let reasoningText = '';
  let reasoningFrames = 0;
  let outputFrames = 0;
  let reportedTokens: number | null = null;
  let reasoningField: AiReasoningField | null = null;
  let finishReason: string | null = null;
  const toolCalls: AiToolCall[] = [];
  const callsByIndex = new Map<number, AiToolCall>();
  let firstTokenAt: number | null = null;
  let firstContentAt: number | null = null;
  let lastReasoningTick = -Infinity;

  const done = (): AiStreamEvent => {
    const endedAt = now();
    return {
      type: 'done',
      result: {
        content,
        reasoningText,
        reasoningField,
        finishReason,
        toolCalls,
        timings: { startedAt, firstTokenAt, firstContentAt, endedAt },
        output: { frames: outputFrames, reportedTokens, generatingMs: firstTokenAt === null ? 0 : endedAt - firstTokenAt },
      },
    };
  };
  const finish = function* (): Generator<AiStreamEvent, void, void> {
    const overrun = reasoningOverrun(spec, reasoningFrames);
    if (overrun) yield { type: 'debug', debug: { kind: 'overrun', ...overrun } };
    yield done();
  };

  yield { type: 'debug', debug: { kind: 'request', url: spec.url, body: spec.body, startedAt } };
  noteUnusableExtraParams(spec.target?.extraParams);

  // Formamorph AI: its state may refuse at once; the token is read now, and the turn id joins the headers.
  const session = spec.target?.hosted ? options.hostedSession ?? appHostedSession : null;
  let claim: HostedTurnClaim | null = null;
  const turn = options.hostedTurn ?? new HostedTurn();
  // The live token alone decides signed-out; a held one is sent and the server judges it.
  const blocked = (live: HostedSession): HostedPresetState | null => {
    const state = live.getSnapshot().presetState;
    // A spent allowance never stops a turn the server already admitted. A pause does.
    if (state === 'exhausted' && turn.started) return null;
    return !live.credential() ? 'signed-out' : state === 'signed-out' || hostedStateSends(state) ? null : state;
  };
  if (session) {
    let before = blocked(session);
    // A state that can end outside this page is read again before it refuses, so recovery needs no action.
    if (before === 'unconfirmed' || before === 'exhausted' || before === 'paused' || before === 'locked') {
      await session.rereadBlocked(signal);
      if (signal?.aborted) {
        finishReason = ABORTED_FINISH_REASON;
        yield* finish();
        return;
      }
      before = blocked(session);
    }
    if (before) throw hostedStateFailure(spec, before);
    // Checked before the turn claim, so a request that can't fit holds nothing.
    const hosted = session.getSnapshot().hosted;
    const fitted = fitBeforeSend(spec, (body) => overHostedWindow(body, hosted));
    spec = fitted.spec;
    if (fitted.over) throw cantFitFailure(spec, fitted.over);
  } else if (spec.promptRoom !== undefined) {
    // The count and the window can both be wrong here, so a request still over is sent and the endpoint decides.
    const room = spec.promptRoom;
    spec = fitBeforeSend(spec, (body) => overPromptRoom(body, room)).spec;
  }
  if (spec !== built) yield { type: 'debug', debug: { kind: 'request', url: spec.url, body: spec.body, startedAt: now() } };

  // One send, and at most one resend after a window or context refusal.
  let response: Response;
  for (let retried = false; ; retried = true) {
    let headers = spec.headers;
    if (session) {
      claim = await turn.claim(signal, session.getSnapshot().hosted?.turnLimitSeconds ?? null);
      if (!claim) {
        finishReason = ABORTED_FINISH_REASON;
        yield* finish();
        return;
      }
      // Read after the claim: a sign-out during the wait never sends the old token, and an expired turn reads as not started.
      const token = session.credential();
      const after = blocked(session);
      if (after || !token) {
        claim.failed();
        throw hostedStateFailure(spec, after ?? 'signed-out');
      }
      headers = { ...spec.headers, Authorization: `Bearer ${token}`, ...(claim.turnId && { [TURN_HEADER]: claim.turnId }) };
    }

    try {
      response = await doFetch(spec.url, {
        method: 'POST',
        headers,
        body: JSON.stringify(spec.body),
        signal,
      });
    } catch (error) {
      claim?.failed();
      if (signal?.aborted || (error as Error).name === 'AbortError') {
        finishReason = ABORTED_FINISH_REASON;
        yield* finish();
        return;
      }
      throw error;
    }
    if (response.ok) break;

    // The refusal is noted before waiters wake, so they read the new state and send nothing.
    let failure: AiStreamError;
    let refusal: ContextRefusal | null;
    try {
      ({ failure, refusal } = await httpFailure(response, spec));
      if (failure.hosted) session?.noteRefusal(failure.hosted);
    } finally {
      claim?.failed();
    }
    const smaller = retried ? null : refusal ? contextRetryBody(spec, refusal) : windowRetryBody(spec, failure.hosted, session);
    if (!smaller) throw failure;
    spec = { ...spec, body: smaller };
    yield { type: 'debug', debug: { kind: 'request', url: spec.url, body: spec.body, startedAt: now() } };
  }
  claim?.opened(response.headers.get(TURN_HEADER));
  noteImagesDropped(response);
  if (!response.body) throw new AiStreamError('no-body', i18n.t(($) => $.game.aiRequest.noBody));

  yield { type: 'debug', debug: { kind: 'response', status: response.status, openedAt: now() } };

  const reader = response.body.getReader();
  // Unblock a pending read the instant the turn is aborted, so we stop consuming even if the server
  // keeps streaming after we disconnect.
  const cancelOnAbort = () => { reader.cancel().catch(() => {}); };
  signal?.addEventListener('abort', cancelOnAbort, { once: true });

  const decoder = new TextDecoder();
  let buffer = '';
  const pending: AiStreamEvent[] = [];
  // Formamorph AI's named events: the settled usage, and a failure after the stream opened.
  let namedEvent: string | null = null;
  let hostedFailure: HostedRefusal | null = null;

  /** Reads a line of a named event; false hands the line to the frame reader. */
  const consumeNamed = (line: string): boolean => {
    if (line.startsWith('event: ')) { namedEvent = line.slice(7).trim(); return true; }
    if (!line.trim()) { namedEvent = null; return true; }
    if (namedEvent === null || !line.startsWith('data: ')) return false;
    const data = parseJson(line.slice(6));
    if (namedEvent === 'usage') {
      const usage = parseHostedUsage(data);
      if (usage) session?.noteUsage(usage);
    } else if (namedEvent === 'error') {
      hostedFailure = readHostedRefusal(502, data);
    }
    return true;
  };

  const consume = (line: string) => {
    if (session && consumeNamed(line)) return;
    let frame: FrameDelta | null;
    try {
      frame = parseFrame(line);
    } catch (error) {
      pending.push({
        type: 'debug',
        // eslint-disable-next-line i18next/no-literal-string -- a debug event's error, which only the console logs
        debug: { kind: 'parse', line, error: new AiStreamError('parse', 'Malformed stream frame', { cause: error }) },
      });
      return;
    }
    if (!frame) return;

    if (frame.reasoning) { reasoningText += frame.reasoning; reasoningFrames += 1; }
    reasoningField ??= frame.reasoningField;
    if (frame.content) content += frame.content;
    for (const piece of frame.toolCalls) foldToolCall(toolCalls, callsByIndex, piece);
    if (frame.content || frame.reasoning || frame.toolCalls.length) outputFrames += 1;
    reportedTokens = frame.reportedTokens ?? reportedTokens;
    const tick = now();
    if (firstTokenAt === null && (frame.content || frame.reasoning || frame.toolCalls.length)) firstTokenAt = tick;
    // Visible content, not merely a content frame: models routinely lead with a newline or a space, and
    // treating that as the start would both mis-time the think duration and cut live reasoning off early.
    if (firstContentAt === null && content.trim()) firstContentAt = tick;
    if (frame.finishReason) finishReason = frame.finishReason;

    if (frame.content) pending.push({ type: 'delta', delta: frame.content, content });
    // Live reasoning only matters before the visible output starts, and is throttled so a token-rate
    // scratchpad doesn't drive a re-render per token.
    if (frame.reasoning && firstContentAt === null && tick - lastReasoningTick >= throttleMs) {
      lastReasoningTick = tick;
      pending.push({ type: 'reasoning', text: reasoningText });
    }
  };

  try {
    while (true) {
      if (signal?.aborted) break;
      let chunk: ReadableStreamReadResult<Uint8Array>;
      try {
        chunk = await reader.read();
      } catch (error) {
        // A stop press errors the body under an in-flight read, so the rejection is the abort arriving —
        // not a failure. Anything else is a real transport error and belongs to the caller.
        if (signal?.aborted || (error as Error).name === 'AbortError') break;
        throw error;
      }
      const { done, value } = chunk;
      if (done) break;
      // Dispatch only complete lines; the trailing partial line (and any partial multi-byte char, via
      // `{ stream: true }`) carries into the next read.
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) consume(line);
      while (pending.length) yield pending.shift() as AiStreamEvent;
      if (hostedFailure) break;
    }

    if (signal?.aborted) {
      finishReason = ABORTED_FINISH_REASON;
      yield* finish();
      return;
    }

    // Flush the decoder and a final line that arrived without a trailing newline.
    buffer += decoder.decode();
    if (buffer.trim()) consume(buffer.trim());
    while (pending.length) yield pending.shift() as AiStreamEvent;
    if (hostedFailure) {
      reader.cancel().catch(() => {});
      session?.noteRefusal(hostedFailure);
      throw hostedStreamFailure(spec, hostedFailure);
    }

    yield* finish();
  } finally {
    signal?.removeEventListener('abort', cancelOnAbort);
  }
}
