import type { FitCallback } from '@/lib/hostedAi/hostedFit';
import type { AIRequestType, RequestMessage, WireMessage } from '@/types';
import { fixedEnglish } from '@/lib/fixedEnglish';
import { toolSchema, type OfferedFunction, type ToolFunctionSchema } from '@/lib/tools/toolSchema';
import type { ThinkingMode, ReasoningEffort } from '@/contexts/SettingsContext';
import type { ParagraphLimit } from '@/lib/outputLength';
import {
  nativeReasoningSuppressed, promptReasoningStrength, schemaAccepted, reasoningBudget, reasoningEffortValue, reasoningRuledOut,
  resolveRequestReasoning, thinkingRoomFor, toolsSupported,
  type KeptReasoningSettings, type PromptReasoning, type ReasoningCapability, type ReasoningEffortField, type ReasoningLevel,
  type ThinkingRoom,
} from '@/lib/reasoningEffort';
import { extraParamsOf } from '@/lib/extraParams';
import { isIdentifiedHost } from '@/lib/reasoningIdentity';
import {
  reasoningDialectBody, reasoningDialectBudgetFloor,
  reasoningDialectOffWhenDisengaged, type ReasoningBodyFields,
} from '@/lib/reasoningDialect';
import { resolvePromptSampler, type PromptSampler, type PromptSamplerMap } from '@/lib/promptSamplers';
import type { EndpointSampler, EndpointSamplerOverrides } from '@/lib/endpointSamplers';
import { customMaxOutput, type PromptMaxOutputMap } from '@/lib/promptMaxOutput';
import { PROMPT_TYPE_HEADER } from '@/lib/hostedAi/hostedUrls';
import type { PromptRoom } from '@/lib/hostedAi/hostedPromptCount';
import { responseFormat,type ResponseFormat, type ResponseSchema } from './responseSchema';

/** Everything about the endpoint one call resolved to. The probe/cache state producing it stays outside. */
export interface AiEndpointTarget {
  /** Stable endpoint-configuration identity, including the hosted Default. */
  endpointId: string;
  /** The preset the kind is pinned or routed to, or null when it follows the active selection. The app's resolver sets it. */
  presetId?: string | null;
  /** The name of the preset this resolved to, pinned or followed. The app's resolver sets it. */
  presetName?: string;
  url: string;
  apiToken: string;
  model: string;
  maxTokens: number | undefined;
  /** The context size in tokens, prompt and output together. The app's resolver sets it. */
  contextWindow?: number;
  /** Send the desktop bundled engine's body shape (top_p/top_k/min_p, token-budget reasoning). */
  localEngine: boolean;
  /** Formamorph AI: the stream sends the account token and the turn id. */
  hosted?: boolean;
  /** Per-endpoint sampler switches and remembered values. The engine ignores these. */
  samplerOverrides: EndpointSamplerOverrides;
  /** The endpoint's Extra Parameters, as written; merged first into the body, under the app's fields (lib/extraParams). */
  extraParams?: string;
  /** What is known about this target's native reasoning: whether the model reasons, which effort literals the
   *  endpoint accepts, and whether it takes a token budget. An unanswered question sends no field. */
  reasoning: ReasoningCapability;
}

/** The per-call settings snapshot: plain values plus the endpoint resolver, so nothing here touches React. */
export interface AiSettingsSnapshot {
  /** The kind's own route, or with `routes` the first preset id of them that exists, else the active endpoint. */
  resolveTarget: (kind: AIRequestType, routes?: readonly string[]) => AiEndpointTarget;
  thinkingMode: ThinkingMode;
  /** Global native effort level, folded in by a prompt set to `global`. */
  reasoningEffort: ReasoningEffort;
  /** True when reasoning is engaged anywhere; false suppresses `reasoning_effort` on external endpoints. */
  reasoningEngaged: boolean;
  promptReasoning: Record<string, PromptReasoning>;
  /** The switches and strengths as stored, read only where the endpoint refuses a switched-off request. */
  keptReasoning?: KeptReasoningSettings;
  promptReasoningBudget: Partial<Record<AIRequestType, number>>;
  promptSamplers: PromptSamplerMap;
  /** The active preset's Max Output rows; an entry that is on replaces the call's own cap. */
  promptMaxOutput: PromptMaxOutputMap;
  genTemperature: number;
  genRepetitionPenalty: number;
  genTopP: number;
  genTopK: number;
  genMinP: number;
  paragraphLimit: ParagraphLimit;
  /** Append the `/no_think` soft switch to the system prompt. */
  disableThinking: boolean;
}

/** One AI call as the caller states it, before any settings are applied. */
export interface AiCall<TTool extends OfferedFunction = OfferedFunction> {
  systemPrompt: string;
  messages: RequestMessage[];
  requestType: AIRequestType;
  /** Overrides the target's own output cap for the answer. */
  maxTokensOverride?: number | null;
  /** Sampler values for this call, ahead of the pin and the endpoint. A prompt's own Custom setting still wins. */
  samplerOverride?: Partial<Record<PromptSampler, number>>;
  /** The functions this prompt offers: its Tools, or an app-internal function. Sent only where the target's record says it takes them. */
  tools?: readonly TTool[];
  /** A schema the reply must follow. Sent where the target's record has not seen it refused. */
  responseSchema?: ResponseSchema;
}

/** The chat-completions body this layer builds. Optional fields are absent, never undefined-valued. The
 *  reasoning fields come from the target dialect's row, so they arrive as a group. The caller's request holds
 *  plain chat messages; a tool round's follow-up widens them to the wire's other roles. */
export interface AiRequestBody<TMessage extends WireMessage = RequestMessage> extends ReasoningBodyFields {
  model: string;
  messages: TMessage[];
  max_tokens?: number;
  stream: true;
  top_p?: number;
  top_k?: number;
  min_p?: number;
  temperature?: number;
  repetition_penalty?: number;
  repeat_penalty?: number;
  stop?: string[];
  tools?: ToolFunctionSchema[];
  tool_choice?: 'auto';
  response_format?: ResponseFormat;
}

/** A complete request, ready for one fetch. */
export interface AiRequestSpec<TMessage extends WireMessage = RequestMessage, TTool extends OfferedFunction = OfferedFunction> {
  url: string;
  headers: Record<string, string>;
  body: AiRequestBody<TMessage>;
  target: AiEndpointTarget;
  requestType: AIRequestType;
  /** The room for the prompt on the player's own endpoint. A `fit` trims a prompt over it before the send. */
  promptRoom?: PromptRoom;
  /** The Answer Cap in tokens, which the tool loop enforces on answer text. Absent where nothing caps the output. */
  answerCap?: number;
  /** The functions the body offers, present exactly when the body carries `tools`. The loop runs calls against these. */
  tools?: readonly TTool[];
  /** Set when the call's schema accepts a reply that leaves out keys. */
  sparseReply?: true;
  /** Set when a reply written without the schema must be asked again under it once it holds a nonzero number. */
  confirmNonzero?: true;
  /** The effort literal this request carried, whichever field the dialect spelled it in. Absent where it
   *  carried none. Read by the observation, which asks what was in force rather than which key held it. */
  reasoningLevel?: ReasoningEffortField;
  /** The Thinking Room `max_tokens` holds above the Answer Cap, present where the call's thought room came from
   *  its strength: a Thought Ceiling, or a budget sized by strength. */
  thinkingRoom?: ThinkingRoom;
  /** Where every emitted sampler value came from, retained for targeted rejection handling. */
  samplerSources: Partial<Record<EndpointSampler, 'prompt' | 'prompt-pin' | 'endpoint' | 'local-engine'>>;
  /** Origin of an emitted output cap, kept apart from the sampler provenance. */
  maxTokensSource?: 'internal' | 'endpoint' | 'local-engine';
  /** Rebuilds the body with a smaller trimmable part when it is over its window. Absent: all fixed. */
  fit?: FitCallback<AiRequestBody<TMessage>>;
}

/** The `/no_think` soft switch (Qwen-style) applies to every request type, so a reasoning model's scratchpad
 *  is off wherever the setting is on. */
function resolveSystemPrompt(systemPrompt: string, disableThinking: boolean): string {
  return disableThinking ? fixedEnglish(`${systemPrompt}\n\n/no_think`) : systemPrompt;
}

/** The samplers actually sent for one call. `undefined` means omit the field so the endpoint's own value applies. */
interface ResolvedSampler {
  value: number | undefined;
  source?: 'prompt' | 'prompt-pin' | 'endpoint' | 'local-engine';
}

function resolveSampler(
  snapshot: AiSettingsSnapshot,
  requestType: AIRequestType,
  localEngine: boolean,
  target: AiEndpointTarget,
  sampler: PromptSampler,
  override?: number,
): ResolvedSampler {
  const setting = snapshot.promptSamplers[requestType]?.[sampler];
  if (setting?.custom) return { value: setting.value, source: 'prompt' };
  if (override !== undefined) return { value: override, source: 'prompt' };

  const globalValue = sampler === 'temperature' ? snapshot.genTemperature : snapshot.genRepetitionPenalty;
  const promptValue = resolvePromptSampler(requestType, sampler, {}, globalValue, localEngine);
  if (promptValue !== undefined) return {
    value: promptValue,
    source: localEngine ? 'local-engine' : 'prompt-pin',
  };

  const endpoint = target.samplerOverrides[sampler];
  return endpoint.enabled ? { value: endpoint.value, source: 'endpoint' } : { value: undefined };
}

function resolveSamplers(
  snapshot: AiSettingsSnapshot,
  requestType: AIRequestType,
  target: AiEndpointTarget,
  override?: AiCall['samplerOverride'],
): { temperature: ResolvedSampler; repetitionPenalty: ResolvedSampler } {
  return {
    temperature: resolveSampler(snapshot, requestType, target.localEngine, target, 'temperature', override?.temperature),
    repetitionPenalty: resolveSampler(snapshot, requestType, target.localEngine, target, 'repetitionPenalty', override?.repetitionPenalty),
  };
}

/**
 * Builds the complete chat-completions body for one call, engine split included.
 *
 * The built-in engine takes its own sampler trio; an external endpoint keeps its own. The capability record
 * decides the reasoning fields, and the two are independent. A target that takes a token budget is sent one,
 * unless the record rules native reasoning out. The coarse effort hint rides beside the budget on a target
 * whose record lists the literal, and only when reasoning is engaged, so a plain endpoint is never sent a
 * field it rejects. The record's dialect then spells both, so no endpoint's field names live here. The
 * penalty ships under both spellings: `repetition_penalty` for vLLM-family servers and the built-in engine,
 * `repeat_penalty` for LM Studio, which ignores the other. A first-party API the URL identifies gets only the first.
 */
export function buildRequestBody(snapshot: AiSettingsSnapshot, call: AiCall): AiRequestBody {
  return bodyForTarget(snapshot, call, snapshot.resolveTarget(call.requestType));
}

/** The parts of a call its output caps depend on. */
type CapCall = Pick<AiCall, 'requestType' | 'maxTokensOverride'>;

/** The answer cap one call resolves to: the prompt's custom row, the call's own cap, or the target's. */
function capFor(snapshot: AiSettingsSnapshot, call: CapCall, target: AiEndpointTarget): number | undefined {
  return internalCapFor(snapshot, call) ?? target.maxTokens;
}

/** The cap Formamorph sets for this call, or `null` where the call follows the endpoint's own. */
function internalCapFor(snapshot: AiSettingsSnapshot, call: CapCall): number | null {
  return customMaxOutput(snapshot.promptMaxOutput, call.requestType) ?? call.maxTokensOverride ?? null;
}

/** One call's output room: the answer's cap, and the room the context reserve holds back for the reply. */
export interface OutputCaps {
  answerCap: number | undefined;
  /** The `max_tokens` the request sends, or the Answer Cap where it sends none. */
  reserve: number | undefined;
}

/** One call's reasoning slice, in the target's spelling, and the output caps that go with it. */
interface ResolvedReasoning {
  fields: ReasoningBodyFields;
  /** The effort literal the slice carries, whichever field spelled it. */
  level: ReasoningEffortField | null;
  answerCap: number | undefined;
  /** The `max_tokens` the request sends, which the context reserve holds back too. */
  maxTokens: number | undefined;
  /** Present where the strength sized the thought: the Thought Ceiling, or a budget sent as the room. */
  room: ThinkingRoom | null;
}

/** The strength that sizes a call's Thinking Room, or `null` where the call gets none. Inline narration's own
 *  <think> block rides in the answer, whatever the native settings say. */
function roomStrength(
  snapshot: AiSettingsSnapshot, kind: AIRequestType, effort: ReasoningEffort, noBudgetReasoning: boolean,
): ReasoningLevel | null {
  if (nativeReasoningSuppressed(snapshot.thinkingMode, kind)) {
    return promptReasoningStrength(kind, snapshot.promptReasoning, snapshot.reasoningEffort, snapshot.keptReasoning);
  }
  return noBudgetReasoning && effort !== 'none' ? effort : null;
}

/**
 * What one call says about reasoning, and the caps that hold it. The literal is withheld while reasoning is
 * engaged nowhere, and a record that rules the model out licenses no off signal. The budget rides on top of
 * the answer cap where the slice carries a reasoning field or the record knows the model reasons. A request
 * that reasons with no budget on the wire, and Inline narration, send the Thought Ceiling, since the server
 * never closes that thought: the Answer Cap plus the Thinking Room of the call's strength.
 */
function resolveReasoning(snapshot: AiSettingsSnapshot, call: CapCall, target: AiEndpointTarget): ResolvedReasoning {
  const effort = resolveRequestReasoning(
    call.requestType, snapshot.promptReasoning, snapshot.reasoningEffort, snapshot.thinkingMode,
    target.reasoning, snapshot.keptReasoning,
  );
  const reasons = !reasoningRuledOut(target.reasoning);
  // The bundled engine states off whatever the record says: a model ruled out by mistake still thinks unasked.
  const engineOff = target.localEngine && effort === 'none';
  const takesBudget = target.reasoning.budget === true && (reasons || engineOff);
  const answerCap = capFor(snapshot, call, target);
  const base = target.maxTokens;
  const floor = takesBudget ? reasoningDialectBudgetFloor(target.reasoning.dialect) : 0;
  // With no base, a budget target's budget is the strength's room.
  const budgetRoom = takesBudget && effort !== 'none' && base === undefined ? thinkingRoomFor(effort, floor) : null;
  const planned = reasoningBudget({
    effort, kind: call.requestType, budgets: snapshot.promptReasoningBudget, base, answerCap, floor,
    ...(budgetRoom && { room: budgetRoom.tokens }),
  });
  // Reasoning is engaged somewhere and this model is not ruled out, so the target may hear about it at all.
  const eligible = snapshot.reasoningEngaged && reasons;
  const level = snapshot.reasoningEngaged ? reasoningEffortValue(effort, target.reasoning) : null;
  const budget = takesBudget ? planned.budget : null;
  const mayStateOff = eligible || (reasons && reasoningDialectOffWhenDisengaged(target.reasoning.dialect));
  const fields = reasoningDialectBody(target.reasoning.dialect, {
    budget, level, off: mayStateOff && effort === 'none', eligible,
    unbounded: target.maxTokens === undefined,
  });
  const carriesReasoning = Object.keys(fields).length > 0 || target.reasoning.reasons === true;
  const strength = roomStrength(snapshot, call.requestType, effort, carriesReasoning && budget === null);
  if (strength !== null && answerCap !== undefined) {
    const room = thinkingRoomFor(strength);
    return { fields, level, answerCap, maxTokens: answerCap + room.tokens, room };
  }
  return {
    fields, level, answerCap, maxTokens: carriesReasoning ? planned.maxTokens : answerCap,
    room: budgetRoom && budget !== null ? budgetRoom : null,
  };
}

/** The caps the context reserve and the length guidance read for one call. */
export function outputCaps(snapshot: AiSettingsSnapshot, call: CapCall): OutputCaps {
  const { answerCap, maxTokens } = resolveReasoning(snapshot, call, snapshot.resolveTarget(call.requestType));
  return { answerCap, reserve: maxTokens };
}

function bodyForTarget(snapshot: AiSettingsSnapshot, call: AiCall, target: AiEndpointTarget): AiRequestBody {
  const { requestType } = call;
  const localEngine = target.localEngine;
  const { fields: reasoningFields, maxTokens } = resolveReasoning(snapshot, call, target);
  const { temperature, repetitionPenalty } = resolveSamplers(snapshot, requestType, target, call.samplerOverride);
  const externalOverrides = target.samplerOverrides;
  const tools = offeredTools(call, target);

  return {
    // The player's Extra Parameters go first, so every field the app sets for this call wins over them.
    // Formamorph AI's request is the proxy's contract, so nothing the player wrote rides along.
    ...(!target.hosted && extraParamsOf(target.extraParams)),
    model: target.model,
    messages: buildMessages(snapshot, call),
    ...(maxTokens !== undefined && { max_tokens: maxTokens }),
    stream: true,
    ...(localEngine
      ? { top_p: snapshot.genTopP, top_k: snapshot.genTopK, min_p: snapshot.genMinP }
      : {
          ...(externalOverrides.topP.enabled && { top_p: externalOverrides.topP.value }),
          ...(externalOverrides.topK.enabled && { top_k: externalOverrides.topK.value }),
          ...(externalOverrides.minP.enabled && { min_p: externalOverrides.minP.value }),
        }),
    ...(temperature.value !== undefined && { temperature: temperature.value }),
    ...(repetitionPenalty.value !== undefined && { repetition_penalty: repetitionPenalty.value }),
    // LM Studio's spelling; a first-party API that serves a model itself can refuse a field it does not name.
    ...(repetitionPenalty.value !== undefined && !isIdentifiedHost(target.url) && { repeat_penalty: repetitionPenalty.value }),
    // The bundled engine caps by tokens and ignores the literal, so its row names no level field — not even
    // once something answers the levels question for the endpoint whose record it shares.
    ...reasoningFields,
    // Single-paragraph stop, but not in inline-thinking mode — the <think> block needs newlines.
    ...(requestType === 'narration' && snapshot.paragraphLimit === 'single' && snapshot.thinkingMode !== 'inline' && { stop: ['\n'] }),
    ...(tools && { tools: tools.map(toolSchema), tool_choice: 'auto' }),
    ...(call.responseSchema && schemaAccepted(target.reasoning) && { response_format: responseFormat(call.responseSchema) }),
  };
}

/** The functions the call offers where the target is known to take them; null sends none (ADR-0008). */
function offeredTools<TTool extends OfferedFunction>(call: AiCall<TTool>, target: AiEndpointTarget): readonly TTool[] | null {
  return call.tools?.length && toolsSupported(target.reasoning) ? call.tools : null;
}

/** The wire message list: the resolved system message first, then the caller's. */
function buildMessages(snapshot: AiSettingsSnapshot, call: AiCall): RequestMessage[] {
  return [
    { role: 'system', content: resolveSystemPrompt(call.systemPrompt, snapshot.disableThinking) },
    ...call.messages,
  ];
}

/** Resolves endpoint, samplers and reasoning into one ready-to-send request. */
export function buildAiRequestSpec<TTool extends OfferedFunction = OfferedFunction>(
  snapshot: AiSettingsSnapshot,
  call: AiCall<TTool>,
): AiRequestSpec<RequestMessage, TTool> {
  const target = snapshot.resolveTarget(call.requestType);
  const samplers = resolveSamplers(snapshot, call.requestType, target, call.samplerOverride);
  const reasoning = resolveReasoning(snapshot, call, target);
  return {
    url: target.url,
    headers: target.hosted
      ? { 'Content-Type': 'application/json', [PROMPT_TYPE_HEADER]: call.requestType }
      : { 'Content-Type': 'application/json', Authorization: `Bearer ${target.apiToken}` },
    body: bodyForTarget(snapshot, call, target),
    target,
    requestType: call.requestType,
    ...(reasoning.answerCap !== undefined && { answerCap: reasoning.answerCap }),
    ...(offeredTools(call, target) && { tools: call.tools }),
    ...(call.responseSchema?.sparse && { sparseReply: true as const }),
    ...(call.responseSchema?.confirmNonzero && { confirmNonzero: true as const }),
    ...(reasoning.level !== null && { reasoningLevel: reasoning.level }),
    ...(reasoning.room && { thinkingRoom: reasoning.room }),
    ...(internalCapFor(snapshot, call) !== null
      ? { maxTokensSource: 'internal' as const }
      : target.maxTokens !== undefined
        ? { maxTokensSource: target.localEngine ? 'local-engine' as const : 'endpoint' as const }
        : {}),
    samplerSources: {
      ...(samplers.temperature.source && { temperature: samplers.temperature.source }),
      ...(samplers.repetitionPenalty.source && { repetitionPenalty: samplers.repetitionPenalty.source }),
      ...(target.localEngine
        ? { topP: 'local-engine' as const, topK: 'local-engine' as const, minP: 'local-engine' as const }
        : {
            ...(target.samplerOverrides.topP.enabled && { topP: 'endpoint' as const }),
            ...(target.samplerOverrides.topK.enabled && { topK: 'endpoint' as const }),
            ...(target.samplerOverrides.minP.enabled && { minP: 'endpoint' as const }),
          }),
    },
  };
}
