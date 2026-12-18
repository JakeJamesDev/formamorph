import type { AIRequestType } from '@/types';
import {
  DEFAULT_TEXT_PRESET_ID, BUILTIN_ENGINE_PRESET_ID, BUILTIN_ENGINE_VALUES,
  canonicalPresetId, isBuiltInPresetId, isFormamorphAiId, valuesForId,
  type TextEndpointPresetStore, type TextEndpointValues,
} from './textEndpointPresets';
import type { EndpointSamplerOverrides } from './endpointSamplers';
import {
  reasoningWireFields,
  type ReasoningBodyFields, type ReasoningDialect, type ReasoningWireField,
} from './reasoningDialect';

/**
 * Which text-endpoint preset each prompt kind sends to, keyed by request type. A kind with no entry
 * follows whatever endpoint preset is active, which is how every prompt behaved before routing existed.
 * Carried on a prompt preset (see `PromptPreset.promptEndpoints`) but never shared with one: the ids name
 * endpoint presets, which mean nothing on the recipient's machine.
 */
export type PromptEndpointMap = Partial<Record<AIRequestType, string>>;

/** What a resolved prompt actually sends with, plus the two engine flags the request body branches on. */
export interface ResolvedPromptEndpoint {
  /** The preset this kind is pinned to, or null when it follows the active selection. */
  presetId: string | null;
  /** Stable configuration identity, even when the prompt follows the active selection. */
  endpointId: string;
  endpoint: string;
  apiToken: string;
  model: string;
  maxTokens: number | undefined;
  samplerOverrides: EndpointSamplerOverrides;
  /** The endpoint's Extra Parameters, as written (lib/extraParams). */
  extraParams?: string;
  /** Manual context-window override on the resolved preset; null = detect or fall back. */
  contextWindowOverride: number | null;
  /** The resolved target is the built-in Default. */
  isBuiltIn: boolean;
  /** Send the desktop bundled engine's body shape (top_p/top_k/min_p, token-budget reasoning). */
  localEngine: boolean;
  /** The target is Formamorph AI. */
  hosted: boolean;
}

/** The globally-active endpoint state an unpinned kind resolves to. */
export interface ActiveEndpointState {
  /** The active preset's id, so an unpinned kind reports what it actually resolved to. */
  activeId: string;
  values: TextEndpointValues;
  isBuiltIn: boolean;
  localEngine: boolean;
  /** The active max-output cap, which honors the desktop engine's separate local cap. */
  maxTokens: number | undefined;
  /** The bundled engine's own output cap, used whenever the engine is the resolved target. */
  engineMaxTokens: number;
  /** The GGUF the engine currently has loaded, or '' when it isn't running. The engine serves whatever is
   *  loaded regardless of the name asked for, but sending the real id keeps `/models` probes and the
   *  AI-context viewer honest about which model actually answered. */
  engineModelId: string;
  /** The server's output cap for Formamorph AI and its served model, from the hosted state. */
  hosted?: { cap: number; modelId: string };
}

/**
 * Whether `id` names a preset this store can route to. The built-in Default always resolves; a user preset
 * only while it exists, so an id left behind by a deleted preset falls back to Use Active Endpoint.
 */
export function isRoutableId(store: TextEndpointPresetStore, id: string | undefined): boolean {
  if (!id) return false;
  return isBuiltInPresetId(id) || store.presets.some((p) => p.id === id);
}

/** The kinds that send where another kind sends, with no pin of their own: each pick follows the pass it gates, so
 *  the pick and its pass take the same schema or text path. */
// eslint-disable-next-line no-restricted-syntax -- request type ids
const ENDPOINT_FOLLOWS: Partial<Record<AIRequestType, AIRequestType>> = { statPick: 'statUpdates', itemPick: 'inventory' };

/** Whether a kind takes its own endpoint pin. */
export const hasOwnEndpoint = (kind: AIRequestType): boolean => !ENDPOINT_FOLLOWS[kind];

/** The preset a kind routes to, or null for Use Active Endpoint. Ghost ids (deleted preset) read as unpinned. */
export function routedPresetId(kind: AIRequestType, map: PromptEndpointMap, store: TextEndpointPresetStore): string | null {
  const id = map[ENDPOINT_FOLLOWS[kind] ?? kind];
  return isRoutableId(store, id) ? (id as string) : null;
}

/**
 * A routing map that pins `kind` to the first of `routes` that names a preset. None follows the active
 * endpoint, so a route left behind by a deleted preset gives way to the next.
 */
export function routeMap(kind: AIRequestType, routes: readonly string[], store: TextEndpointPresetStore): PromptEndpointMap {
  const id = routes.find((route) => isRoutableId(store, route));
  return id === undefined ? {} : { [kind]: id };
}

/**
 * The endpoint a prompt kind sends to. An unpinned (or ghost-pinned) kind returns the active state
 * untouched, so nothing about the pre-routing path changes. A pinned kind returns its preset's values
 * layered over the shipped defaults, so a preset stored before a new field existed still resolves.
 *
 * `localEngine` is a property of the RESOLVED target, not a global mode: it is true exactly when the target
 * is the bundled-engine preset. That is what lets one prompt run on the engine while the rest go outward.
 */
export function resolvePromptEndpoint(
  kind: AIRequestType,
  map: PromptEndpointMap,
  store: TextEndpointPresetStore,
  active: ActiveEndpointState,
): ResolvedPromptEndpoint {
  const routed = routedPresetId(kind, map, store);
  // An unpinned kind resolves to whatever the active selection is, reported under that preset's own id.
  const id = routed ?? active.activeId;

  if (isFormamorphAiId(id)) {
    const v = valuesForId(store, id);
    return {
      presetId: routed,
      endpointId: id,
      endpoint: v.endpoint,
      apiToken: v.apiToken,
      model: active.hosted?.modelId || v.model,
      // The player's number, held to the server's cap even when the cap dropped after it was set.
      maxTokens: Math.min(v.maxOutputOverride.value, active.hosted?.cap ?? v.maxOutputOverride.value),
      samplerOverrides: v.samplerOverrides,
      // The connection is the account's, so no Extra Parameters ride along.
      contextWindowOverride: null,
      isBuiltIn: true,
      localEngine: false,
      hosted: true,
    };
  }
  if (id === BUILTIN_ENGINE_PRESET_ID) {
    const e = BUILTIN_ENGINE_VALUES;
    return {
      presetId: routed,
      endpointId: id,
      endpoint: e.endpoint,
      apiToken: e.apiToken,
      // The loaded GGUF's own id when the engine is up; the nominal name only while it isn't.
      model: active.engineModelId || e.model,
      // The engine's own cap, whether it was pinned to or merely selected.
      maxTokens: active.engineMaxTokens,
      samplerOverrides: e.samplerOverrides,
      contextWindowOverride: e.contextWindowOverride,
      isBuiltIn: true,
      localEngine: true,
      hosted: false,
    };
  }
  if (routed === null) {
    return {
      presetId: null,
      endpointId: canonicalPresetId(store, id),
      endpoint: active.values.endpoint,
      apiToken: active.values.apiToken,
      model: active.values.model,
      maxTokens: active.maxTokens,
      samplerOverrides: active.values.samplerOverrides,
      extraParams: active.values.extraParams,
      contextWindowOverride: active.values.contextWindowOverride,
      isBuiltIn: active.isBuiltIn,
      localEngine: false,
      hosted: false,
    };
  }
  const values = valuesForId(store, routed);
  return {
    presetId: routed,
    endpointId: id,
    endpoint: values.endpoint,
    apiToken: values.apiToken,
    model: values.model,
    maxTokens: values.maxOutputOverride.enabled ? values.maxOutputOverride.value : undefined,
    samplerOverrides: values.samplerOverrides,
    extraParams: values.extraParams,
    contextWindowOverride: values.contextWindowOverride,
    isBuiltIn: routed === DEFAULT_TEXT_PRESET_ID,
    localEngine: false,
    hosted: false,
  };
}

/** How a request's endpoint is described in the AI-context viewer. Carries no credential by construction. */
export interface DebugEndpointInfo {
  /** The endpoint preset this resolved to, pinned or followed. */
  preset: string;
  /** True when the prompt was pinned rather than following the active selection. */
  routed: boolean;
  model: string;
  url: string;
  /** The reasoning fields the request carried, in the spelling the endpoint received. Empty where it sent
   *  none. A `0` budget is a switched-off prompt, which is a different thing from sending nothing. */
  reasoningFields: ReasoningWireField[];
  /** The `max_tokens` the request sent. Absent where it sent none. */
  maxTokens?: number;
  /** The samplers the request carried under their wire names, temperature first. */
  samplers: DebugSampler[];
}

/** One sampler a request carried. */
export interface DebugSampler {
  name: string;
  value: number;
}

interface SamplerBodyFields {
  temperature?: number;
  repetition_penalty?: number;
  repeat_penalty?: number;
  top_p?: number;
  top_k?: number;
  min_p?: number;
}

/** The samplers a body sent. The engine spells the penalty `repeat_penalty`, and the app can send both spellings. */
function samplersOf(body: SamplerBodyFields): DebugSampler[] {
  const penalty = body.repetition_penalty === undefined ? 'repeat_penalty' : 'repetition_penalty';
  // eslint-disable-next-line i18next/no-literal-string -- sampler field names, not text
  return (['temperature', penalty, 'top_p', 'top_k', 'min_p'] as const).flatMap((name) => {
    const value = body[name];
    return value === undefined ? [] : [{ name, value }];
  });
}

/**
 * Describe a resolved target for the AI-context viewer. Takes the whole resolved target — token included —
 * and deliberately drops the token: the viewer exports this structure as JSON for bug reports, so the
 * omission is the point of the function rather than an accident of the call site.
 *
 * The reasoning fields are read back out of the wire body through the dialect that wrote them, rather than
 * resolved a second time, so the viewer reports what the request actually carried and under which key.
 */
export function toDebugEndpoint(
  target: {
    presetId: string | null;
    presetName: string;
    model: string;
    url: string;
    apiToken: string;
  },
  body: ReasoningBodyFields & SamplerBodyFields & { max_tokens?: number },
  dialect: ReasoningDialect,
): DebugEndpointInfo {
  return {
    preset: target.presetName,
    routed: target.presetId !== null,
    model: target.model,
    url: target.url,
    reasoningFields: reasoningWireFields(dialect, body),
    ...(body.max_tokens !== undefined && { maxTokens: body.max_tokens }),
    samplers: samplersOf(body),
  };
}

/** Cache/probe key for a resolved target, matching the `endpoint|model` signature the reasoning cache uses. */
export function endpointSignature(endpoint: string, model: string): string {
  return `${endpoint}|${model}`;
}

/** Pin a kind to a preset, or clear it back to Use Active Endpoint with a null id. */
export function setPromptEndpoint(map: PromptEndpointMap, kind: AIRequestType, id: string | null): PromptEndpointMap {
  if (id === null) {
    const next = { ...map };
    delete next[kind];
    return next;
  }
  return { ...map, [kind]: id };
}
