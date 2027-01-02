import { i18n } from '@/i18n/instance';
import type { Codec } from './usePersistentState';
import type { AIRequestType, CommunityLink, RetiredRequestType, Tool, ToolEnabledMap } from '@/types';
import { isRecord, parseTool, parseToolEnabledMap, toolNameProblem } from './tools/toolValidation';
import type { PromptSamplerMap } from './promptSamplers';
import type { PromptEndpointMap } from './promptEndpoints';
import type { PromptMaxOutputMap } from './promptMaxOutput';
import type { PromptAttachmentsMap } from './promptAttachments';
import { defaultPromptReasoningSetting, parsePromptReasoningSetting, type PromptReasoningSetting } from './reasoningEffort';
import {
  PROMPT_TEXT_KEYS, copiedFields, normalizeOverview, replacedFields, resetFields, requestKeyedFields, sameSharedFields, withoutLink,
  type OptionField, type PresetFields,
} from './presetFields';
import { LOCKED_CHIP_MARK, placeLockedChips } from './lockedChips';

export { PROMPT_TEXT_KEYS, hasOverviewContent, normalizeOverview } from './presetFields';

/** Per-request verbatim-turn overrides carried on a preset; a missing kind uses its shipped default. */
export type VerbatimMap = Partial<Record<AIRequestType, number>>;
/** Per-request reasoning settings carried on a preset; a missing kind uses its shipped default. */
export type ReasoningMap = Record<string, PromptReasoningSetting>;
/** Per-request reasoning-budget overrides (percent of max output; local engine only). A missing kind uses
 *  its shipped default. */
export type ReasoningBudgetMap = Partial<Record<AIRequestType, number>>;

export type PromptTextKey = (typeof PROMPT_TEXT_KEYS)[number];
export type PromptValues = Record<PromptTextKey, string>;

/** The section-header formatting a preset renders in: `markdown` (`## Foo`) or `labels` (`FOO:`). The
 *  bodies are shared; only the header decoration differs (see src/lib/sectionStyle.ts). */
export type SectionStyle = 'markdown' | 'labels' | 'xml';

/** What a user preset says about itself: who wrote it, what it is for, and the models it fits. */
export interface PresetOverview {
  author: string;
  /** Markdown. */
  description: string;
  /** Trimmed, lowercased, de-duplicated. */
  tags: string[];
  /** Trimmed, de-duplicated case-insensitively; the author's casing is kept. */
  models: string[];
}

/** The Overview a user preset without one reads as. */
export const EMPTY_OVERVIEW: PresetOverview = { author: '', description: '', tags: [], models: [] };

/** A named set of prompt text. Built-ins are virtual (derived from the shipped canonical, never stored);
 *  a user preset stores a full value snapshot plus the section style it was authored in. The community link
 *  fields are local-only, like a library item's. */
export interface PromptPreset extends CommunityLink {
  id: string;
  name: string;
  values: PromptValues;
  style?: SectionStyle; // absent on legacy presets → treated as 'markdown'
  // Preset-scoped tuning (user presets only; built-ins always use shipped defaults). Absent → defaults.
  samplers?: PromptSamplerMap;
  reasoning?: ReasoningMap;
  reasoningBudget?: ReasoningBudgetMap;
  maxOutput?: PromptMaxOutputMap;
  /** Which prompts receive the action's images; an absent kind takes its default. */
  attachments?: PromptAttachmentsMap;
  verbatim?: VerbatimMap;
  /** Per-prompt endpoint routing. Preset-scoped like the tuning above, but deliberately excluded from
   *  sharing: it names endpoint presets, whose ids mean nothing on another machine. */
  promptEndpoints?: PromptEndpointMap;
  /** Optional; user presets only. */
  overview?: PresetOverview;
  /** The catalog and user Tools this preset switches on. */
  enabledTools?: ToolEnabledMap;
}

/** The persisted preset state: the currently selected preset plus every user-saved one (built-ins are virtual). */
export interface PromptPresetStore {
  activeId: string;
  presets: PromptPreset[];
}

/** The read-only built-in presets, in dropdown order. */
/* eslint-disable no-restricted-syntax -- preset ids and section styles, not text; each name reads the catalog */
export const BUILTIN_PRESETS: readonly { id: string; readonly name: string; style: SectionStyle }[] = [
  { id: 'default', get name() { return i18n.t(($) => $.game.promptPresets.builtIn.default); }, style: 'markdown' },
  { id: 'simple', get name() { return i18n.t(($) => $.game.promptPresets.builtIn.simple); }, style: 'labels' },
  { id: 'xml', get name() { return i18n.t(($) => $.game.promptPresets.builtIn.xml); }, style: 'xml' },
  { id: 'experimental', get name() { return i18n.t(($) => $.game.promptPresets.builtIn.experimental); }, style: 'markdown' },
];
/* eslint-enable no-restricted-syntax */

const BUILTIN_IDS = new Set(BUILTIN_PRESETS.map((b) => b.id));

/** The Tools each built-in preset ships switched on, by preset id; a built-in without an entry has none on. */
export const BUILTIN_ENABLED_TOOLS: Record<string, ToolEnabledMap> = {
  experimental: { get_entity: true },
};

/** The initial/default built-in id (also the sole preset id before styles existed — kept for back-compat). */
export const DEFAULT_PRESET_ID = 'default'; // eslint-disable-line no-restricted-syntax -- a preset id, not text

/** The initial store: no user presets, Default built-in active. */
export const emptyStore: PromptPresetStore = { activeId: DEFAULT_PRESET_ID, presets: [] };

/** Gives a stored preset the Locked Chips of the steps its list has not had. */
const withMissingChipSteps = (preset: PromptPreset, mark: number): PromptPreset =>
  (isRecord(preset.values) ? { ...preset, values: placeLockedChips(preset.values, mark) } : preset);

/** localStorage codec for the whole store; any malformed value falls back to the empty (Default-only) store.
 *  Every save writes the Locked Chip mark, and a list without one has had no placement step. */
export const presetStoreCodec: Codec<PromptPresetStore> = {
  parse: (raw) => {
    try {
      const parsed = JSON.parse(raw) as Partial<PromptPresetStore> & { lockedChips?: unknown };
      if (!parsed || typeof parsed.activeId !== 'string' || !Array.isArray(parsed.presets)) return emptyStore;
      const mark = typeof parsed.lockedChips === 'number' ? parsed.lockedChips : 0;
      return {
        activeId: parsed.activeId,
        presets: (parsed.presets as PromptPreset[]).map((p) => withMissingChipSteps(sanitizeEnabledTools(migratePresetReasoning(dropRetiredPrompts(p))), mark)),
      };
    } catch {
      return emptyStore;
    }
  },
  serialize: (v) => JSON.stringify({ ...v, lockedChips: LOCKED_CHIP_MARK }),
};

/** Retired text keys a stored or shared preset may hold. */
const RETIRED_PROMPT_TEXT_KEYS: readonly string[] = ['milestoneSelectPrompt', 'milestoneSelectUserPrompt'];
const RETIRED_KINDS: readonly RetiredRequestType[] = ['milestoneSelect'];

const withoutKeys = (map: unknown, keys: readonly string[]): unknown =>
  map && typeof map === 'object' && !Array.isArray(map)
    ? Object.fromEntries(Object.entries(map).filter(([k]) => !keys.includes(k)))
    : map;

/** Drops a retired prompt's text and tuning from a stored or shared preset; every other field passes through. */
export function dropRetiredPrompts<T extends object>(preset: T): T {
  const out = { ...preset } as Record<string, unknown>;
  if ('values' in out) out.values = withoutKeys(out.values, RETIRED_PROMPT_TEXT_KEYS);
  for (const field of requestKeyedFields()) if (field in out) out[field] = withoutKeys(out[field], RETIRED_KINDS);
  return out as T;
}

/** Keeps a stored preset's well-formed enabled map, and drops the field when nothing readable is left. */
function sanitizeEnabledTools(preset: PromptPreset): PromptPreset {
  if (preset.enabledTools === undefined) return preset;
  const { enabledTools: raw, ...rest } = preset;
  const enabledTools = parseToolEnabledMap(raw);
  return enabledTools ? { ...rest, enabledTools } : rest;
}

/**
 * Brings a stored preset's reasoning tuning to the switch-plus-level shape. Older presets hold a plain string
 * per kind, and a 0% budget used to be the local engine's only "off": both fold into the switch, and the 0%
 * entry is dropped so the slider shows a real strength when the prompt is switched back on. Unreadable
 * entries are dropped rather than guessed.
 */
export function migratePresetReasoning(preset: PromptPreset): PromptPreset {
  const reasoning: ReasoningMap = {};
  for (const [kind, raw] of Object.entries(preset.reasoning ?? {})) {
    const setting = parsePromptReasoningSetting(raw);
    if (setting) reasoning[kind] = setting;
  }
  const reasoningBudget: ReasoningBudgetMap = {};
  for (const [kind, pct] of Object.entries(preset.reasoningBudget ?? {})) {
    if (typeof pct !== 'number') continue;
    if (pct > 0) { reasoningBudget[kind as AIRequestType] = pct; continue; }
    reasoning[kind] = { enabled: false, level: reasoning[kind]?.level ?? 'global' };
  }
  return {
    ...preset,
    ...(preset.reasoning !== undefined || Object.keys(reasoning).length ? { reasoning } : {}),
    ...(preset.reasoningBudget !== undefined ? { reasoningBudget } : {}),
  };
}

/** A built-in preset is active when the id is one of the built-ins, or when it's a ghost id (no matching
 *  user preset) — the same defensive fallback the single-Default logic used. Built-ins are read-only. */
export function isBuiltInActive(store: PromptPresetStore): boolean {
  return BUILTIN_IDS.has(store.activeId) || !store.presets.some((p) => p.id === store.activeId);
}

/** The section style the active preset renders in (built-in's style, a user preset's stored style, or
 *  'markdown' for a ghost/legacy preset). */
export function activeStyle(store: PromptPresetStore): SectionStyle {
  const builtin = BUILTIN_PRESETS.find((b) => b.id === store.activeId);
  if (builtin) return builtin.style;
  const preset = store.presets.find((p) => p.id === store.activeId);
  return preset?.style ?? 'markdown';
}

/** The active preset's values. A built-in (or ghost id) resolves from `builtinValues` by id; a user preset
 *  returns its stored snapshot, layered over the default built-in so a preset missing a future key falls
 *  back cleanly. */
export function activeValues(store: PromptPresetStore, builtinValues: Record<string, PromptValues>): PromptValues {
  const base = builtinValues[DEFAULT_PRESET_ID];
  if (isBuiltInActive(store)) return builtinValues[store.activeId] ?? base;
  const preset = store.presets.find((p) => p.id === store.activeId);
  return preset ? { ...base, ...preset.values } : base;
}

/** Select a preset by id (no validation that it exists — a ghost id falls back to a built-in when read). */
export function setActive(store: PromptPresetStore, id: string): PromptPresetStore {
  return { ...store, activeId: id };
}

/** Add a full preset (name + values + style + optional tuning, e.g. an import) and select it. */
export function addFullPreset(store: PromptPresetStore, id: string, preset: Omit<PromptPreset, 'id'>): PromptPresetStore {
  return { activeId: id, presets: [...store.presets, { id, ...preset }] };
}

/** The community link a downloaded preset is stored with. */
export type PresetDownloadLink = CommunityLink & Required<Pick<CommunityLink, 'sourceId'>>;

/** Overwrite preset `id` with `incoming`, keeping its local fields, and its tuning unless `includeTuning`.
 *  The selection is left alone. */
export function replacePreset(store: PromptPresetStore, id: string, incoming: PresetFields, includeTuning: boolean): PromptPresetStore {
  return {
    ...store,
    presets: store.presets.map((p) => (p.id === id ? { id, ...replacedFields(p, incoming, includeTuning) } : p)),
  };
}

/** Store a downloaded preset under `id`: replaced when held, else added. The selection is left alone. */
export function putDownloadedPreset(store: PromptPresetStore, id: string, preset: PresetFields): PromptPresetStore {
  if (store.presets.some((p) => p.id === id)) return replacePreset(store, id, preset, true);
  return { ...store, presets: [...store.presets, { id, ...preset }] };
}

/** Rename a user preset in place; leaves the active selection unchanged. */
export function renamePreset(store: PromptPresetStore, id: string, name: string): PromptPresetStore {
  return { ...store, presets: store.presets.map((p) => (p.id === id ? { ...p, name } : p)) };
}

/** Remove a preset; if it was active, fall back to the default built-in. */
export function deletePreset(store: PromptPresetStore, id: string): PromptPresetStore {
  return {
    activeId: store.activeId === id ? DEFAULT_PRESET_ID : store.activeId,
    presets: store.presets.filter((p) => p.id !== id),
  };
}

/** Reset a preset's text to `values` (the caller supplies them in the preset's own style), and clear its
 *  tuning and endpoint routing. */
export function resetPreset(store: PromptPresetStore, id: string, values: PromptValues): PromptPresetStore {
  return {
    ...store,
    presets: store.presets.map((p) => (p.id === id ? { id, ...resetFields(p, values) } : p)),
  };
}

/** Patch one value on the active preset. No-op when a built-in is active (they're read-only). */
export function updateValue(store: PromptPresetStore, key: PromptTextKey, value: string): PromptPresetStore {
  if (isBuiltInActive(store)) return store;
  return {
    ...store,
    presets: store.presets.map((p) => (p.id === store.activeId ? { ...p, values: { ...p.values, [key]: value } } : p)),
  };
}

// --- Preset-scoped tuning (samplers / reasoning / verbatim) ---
// Built-ins carry no tuning: they resolve to the shipped defaults and their setters no-op, exactly like text.

/** The active preset's sampler overrides (empty for a built-in → every kind resolves to its default). */
export function activeSamplers(store: PromptPresetStore): PromptSamplerMap {
  if (isBuiltInActive(store)) return {};
  return store.presets.find((p) => p.id === store.activeId)?.samplers ?? {};
}

/** The active preset's reasoning overrides (empty for a built-in). */
export function activeReasoning(store: PromptPresetStore): ReasoningMap {
  if (isBuiltInActive(store)) return {};
  return store.presets.find((p) => p.id === store.activeId)?.reasoning ?? {};
}

/** The active preset's verbatim-turn overrides (empty for a built-in). */
export function activeVerbatim(store: PromptPresetStore): VerbatimMap {
  if (isBuiltInActive(store)) return {};
  return store.presets.find((p) => p.id === store.activeId)?.verbatim ?? {};
}

/** The active preset's endpoint routing (empty for a built-in, so every prompt follows the active endpoint). */
export function activePromptEndpoints(store: PromptPresetStore): PromptEndpointMap {
  if (isBuiltInActive(store)) return {};
  return store.presets.find((p) => p.id === store.activeId)?.promptEndpoints ?? {};
}

/** The active preset's reasoning-budget overrides (empty for a built-in). */
export function activeReasoningBudget(store: PromptPresetStore): ReasoningBudgetMap {
  if (isBuiltInActive(store)) return {};
  return store.presets.find((p) => p.id === store.activeId)?.reasoningBudget ?? {};
}

/** The active preset's Max Output overrides (empty for a built-in). */
export function activeMaxOutput(store: PromptPresetStore): PromptMaxOutputMap {
  if (isBuiltInActive(store)) return {};
  return store.presets.find((p) => p.id === store.activeId)?.maxOutput ?? {};
}

/** The active preset's Include Attachments flags (empty for a built-in, which uses the defaults). */
export function activeAttachments(store: PromptPresetStore): PromptAttachmentsMap {
  if (isBuiltInActive(store)) return {};
  return store.presets.find((p) => p.id === store.activeId)?.attachments ?? {};
}

/** Apply a patch to the active user preset; no-op under a built-in. */
function patchActivePreset(store: PromptPresetStore, patch: (p: PromptPreset) => PromptPreset): PromptPresetStore {
  if (isBuiltInActive(store)) return store;
  return { ...store, presets: store.presets.map((p) => (p.id === store.activeId ? patch(p) : p)) };
}

/** Replace the active preset's sampler map via a transform (the caller owns the toggle/seed logic). No-op under a built-in. */
export function updateSamplers(store: PromptPresetStore, fn: (m: PromptSamplerMap) => PromptSamplerMap): PromptPresetStore {
  return patchActivePreset(store, (p) => ({ ...p, samplers: fn(p.samplers ?? {}) }));
}

/** Set one kind's reasoning setting on the active preset. No-op under a built-in. */
export function updateReasoning(store: PromptPresetStore, kind: AIRequestType, value: PromptReasoningSetting): PromptPresetStore {
  return patchActivePreset(store, (p) => ({ ...p, reasoning: { ...(p.reasoning ?? {}), [kind]: value } }));
}

/** Set one kind's verbatim-turn count on the active preset. No-op under a built-in. */
export function updateVerbatim(store: PromptPresetStore, kind: AIRequestType, value: number): PromptPresetStore {
  return patchActivePreset(store, (p) => ({ ...p, verbatim: { ...(p.verbatim ?? {}), [kind]: value } }));
}

/** Replace the active preset's endpoint routing via a transform. No-op under a built-in. */
export function updatePromptEndpoints(store: PromptPresetStore, fn: (m: PromptEndpointMap) => PromptEndpointMap): PromptPresetStore {
  return patchActivePreset(store, (p) => ({ ...p, promptEndpoints: fn(p.promptEndpoints ?? {}) }));
}

/** Set one kind's reasoning-budget percent on the active preset. No-op under a built-in. */
export function updateReasoningBudget(store: PromptPresetStore, kind: AIRequestType, value: number): PromptPresetStore {
  return patchActivePreset(store, (p) => ({ ...p, reasoningBudget: { ...(p.reasoningBudget ?? {}), [kind]: value } }));
}

/** Replace the active preset's Max Output map via a transform. No-op under a built-in. */
export function updateMaxOutput(store: PromptPresetStore, fn: (m: PromptMaxOutputMap) => PromptMaxOutputMap): PromptPresetStore {
  return patchActivePreset(store, (p) => ({ ...p, maxOutput: fn(p.maxOutput ?? {}) }));
}

/** Replace the active preset's Include Attachments flags via a transform. No-op under a built-in. */
export function updateAttachments(store: PromptPresetStore, fn: (m: PromptAttachmentsMap) => PromptAttachmentsMap): PromptPresetStore {
  return patchActivePreset(store, (p) => ({ ...p, attachments: fn(p.attachments ?? {}) }));
}

function withoutKind<M extends object>(map: M | undefined, kind: AIRequestType): M | undefined {
  if (!map || !(kind in map)) return map;
  return Object.fromEntries(Object.entries(map).filter(([k]) => k !== kind)) as M;
}

/** Recent turns each prompt receives verbatim while its preset stores none. Narration is 4: paired 50-turn floor
 *  sweeps (2<3<4>=5, milestone-memory-design.md) put the dialogue-hold peak there. */
export const SHIPPED_VERBATIM_TURNS = {
  narration: 4, thinking: 1, choices: 3, statUpdates: 3, locationChange: 3, summary: 3,
} as const satisfies Partial<Record<AIRequestType, number>>;

/** Which stored values a Reset clears. A new option field fails the typecheck until a row states it. */
export type ShownOptions = Record<OptionField, boolean> & {
  /** Whether the reasoning level shows beside its switch. */
  reasoningLevel: boolean;
};

/** The kind's switch back to shipped. A level that does not show is kept. */
function resetReasoning(map: ReasoningMap | undefined, kind: AIRequestType, levelShown: boolean): ReasoningMap | undefined {
  const held = map?.[kind];
  const shipped = defaultPromptReasoningSetting(kind);
  if (!held || levelShown || held.level === shipped.level) return withoutKind(map, kind);
  return { ...map, [kind]: { enabled: shipped.enabled, level: held.level } };
}

/** Return the shown Options rows of one prompt to their defaults on the active preset, stored remembered
 *  values included. No-op under a built-in. */
export function resetPromptOptions(store: PromptPresetStore, kind: AIRequestType, shown: ShownOptions): PromptPresetStore {
  return patchActivePreset(store, (p) => {
    const options: { [K in OptionField]: PromptPreset[K] } = {
      promptEndpoints: shown.promptEndpoints ? withoutKind(p.promptEndpoints, kind) : p.promptEndpoints,
      attachments: shown.attachments ? withoutKind(p.attachments, kind) : p.attachments,
      maxOutput: shown.maxOutput ? withoutKind(p.maxOutput, kind) : p.maxOutput,
      verbatim: shown.verbatim ? withoutKind(p.verbatim, kind) : p.verbatim,
      samplers: shown.samplers ? withoutKind(p.samplers, kind) : p.samplers,
      reasoning: shown.reasoning ? resetReasoning(p.reasoning, kind, shown.reasoningLevel) : p.reasoning,
      reasoningBudget: shown.reasoningBudget ? withoutKind(p.reasoningBudget, kind) : p.reasoningBudget,
    };
    return { ...p, ...options };
  });
}

// --- Tools ---
// User Tools are one global list stored beside this store; a preset holds only which Tools it switches on.

/** localStorage codec for the global user Tool list; a malformed Tool, or an id or name an earlier one took, drops. */
export const userToolsCodec: Codec<Tool[]> = {
  parse: (raw) => {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const tools: Tool[] = [];
      for (const entry of parsed) {
        const r = parseTool(entry);
        if ('tool' in r && !tools.some((t) => t.id === r.tool.id) && !toolNameProblem(r.tool.name, tools)) tools.push(r.tool);
      }
      return tools;
    } catch {
      return [];
    }
  },
  serialize: (v) => JSON.stringify(v),
};

/** Add `tool` to the user Tools, or replace the one with its id. Unchanged for a name `toolNameProblem` rejects. */
export function saveUserTool(tools: Tool[], tool: Tool): Tool[] {
  if (toolNameProblem(tool.name, tools, { selfId: tool.id })) return tools;
  const held = tools.some((t) => t.id === tool.id);
  return held ? tools.map((t) => (t.id === tool.id ? tool : t)) : [...tools, tool];
}

/** Remove a user Tool from the list. */
export function deleteUserTool(tools: Tool[], id: string): Tool[] {
  return tools.filter((t) => t.id !== id);
}

/** The player's Tool switches on built-in presets, by built-in preset id, laid over each one's shipped map. */
export type BuiltinToolSwitches = Record<string, ToolEnabledMap>;

/** localStorage codec for built-in switches; an unknown preset id or a malformed map drops. */
export const builtinToolSwitchesCodec: Codec<BuiltinToolSwitches> = {
  parse: (raw) => {
    try {
      const parsed: unknown = JSON.parse(raw);
      const out: BuiltinToolSwitches = {};
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return out;
      for (const [presetId, map] of Object.entries(parsed)) {
        const switches = BUILTIN_IDS.has(presetId) ? parseToolEnabledMap(map) : undefined;
        if (switches) out[presetId] = switches;
      }
      return out;
    } catch {
      return {};
    }
  },
  serialize: (v) => JSON.stringify(v),
};

/** The built-in the active preset resolves to (Default for a ghost id), or null when a user preset is active. */
export function activeBuiltinId(store: PromptPresetStore): string | null {
  if (!isBuiltInActive(store)) return null;
  return BUILTIN_IDS.has(store.activeId) ? store.activeId : DEFAULT_PRESET_ID;
}

function builtinEnabledTools(switches: BuiltinToolSwitches, presetId: string): ToolEnabledMap {
  return { ...BUILTIN_ENABLED_TOOLS[presetId], ...switches[presetId] };
}

/** The Tools the active preset switches on: a built-in's player switches over its shipped map, or what a user preset stores. */
export function activeEnabledTools(store: PromptPresetStore, builtinSwitches: BuiltinToolSwitches): ToolEnabledMap {
  const builtinId = activeBuiltinId(store);
  if (builtinId) return builtinEnabledTools(builtinSwitches, builtinId);
  return store.presets.find((p) => p.id === store.activeId)?.enabledTools ?? {};
}

/** Switch one Tool on or off for the active user preset. No-op under a built-in; see `setBuiltinToolEnabled`. */
export function setToolEnabled(store: PromptPresetStore, id: string, on: boolean): PromptPresetStore {
  return patchActivePreset(store, (p) => ({ ...p, enabledTools: { ...(p.enabledTools ?? {}), [id]: on } }));
}

/** Switch one Tool on or off for built-in `presetId`. */
export function setBuiltinToolEnabled(switches: BuiltinToolSwitches, presetId: string, id: string, on: boolean): BuiltinToolSwitches {
  return { ...switches, [presetId]: { ...switches[presetId], [id]: on } };
}

/** Remove a deleted Tool's switch from every built-in. */
export function dropToolFromBuiltins(switches: BuiltinToolSwitches, id: string): BuiltinToolSwitches {
  return Object.fromEntries(Object.entries(switches).map(([presetId, map]) => {
    const { [id]: _dropped, ...rest } = map;
    return [presetId, rest];
  }));
}

/** Remove a deleted Tool's switch from every preset. */
export function dropToolEverywhere(store: PromptPresetStore, id: string): PromptPresetStore {
  return {
    ...store,
    presets: store.presets.map((p) => {
      if (!p.enabledTools || !(id in p.enabledTools)) return p;
      const { [id]: _dropped, ...enabledTools } = p.enabledTools;
      return { ...p, enabledTools };
    }),
  };
}

/** The active preset's Overview; null for a built-in, which has none. */
export function activeOverview(store: PromptPresetStore): PresetOverview | null {
  if (isBuiltInActive(store)) return null;
  return store.presets.find((p) => p.id === store.activeId)?.overview ?? EMPTY_OVERVIEW;
}

/** Everything the active preset holds, its text and style filled in. A built-in's is its shipped text and
 *  style with the player's Tool switches. */
export function activePresetFields(store: PromptPresetStore, builtinValues: Record<string, PromptValues>, builtinSwitches: BuiltinToolSwitches): PresetFields {
  const values = activeValues(store, builtinValues);
  const style = activeStyle(store);
  const builtinId = activeBuiltinId(store);
  if (builtinId) {
    const enabledTools = builtinEnabledTools(builtinSwitches, builtinId);
    return {
      name: BUILTIN_PRESETS.find((b) => b.id === builtinId)!.name, values, style,
      ...(Object.keys(enabledTools).length ? { enabledTools } : {}),
    };
  }
  const { id: _id, ...held } = store.presets.find((p) => p.id === store.activeId)!;
  return { ...held, values, style };
}

/** Add a copy of the active preset as `name`, without its community link, and select it. */
export function duplicatePreset(store: PromptPresetStore, id: string, name: string, builtinValues: Record<string, PromptValues>, builtinSwitches: BuiltinToolSwitches): PromptPresetStore {
  return addFullPreset(store, id, { ...copiedFields(activePresetFields(store, builtinValues, builtinSwitches)), name });
}

/** Add a new preset as `name`, started from Default, and select it. */
export function addDefaultPreset(store: PromptPresetStore, id: string, name: string, builtinValues: Record<string, PromptValues>, builtinSwitches: BuiltinToolSwitches): PromptPresetStore {
  return duplicatePreset(setActive(store, DEFAULT_PRESET_ID), id, name, builtinValues, builtinSwitches);
}

/** Patch the active preset's Overview. No-op under a built-in. */
export function updateOverview(store: PromptPresetStore, patch: Partial<PresetOverview>): PromptPresetStore {
  return patchActivePreset(store, (p) => ({ ...p, overview: normalizeOverview({ ...EMPTY_OVERVIEW, ...p.overview, ...patch }) }));
}

/**
 * Mark preset `id` in `next` as edited at `now` when its shared content differs from `prev`. An unlinked preset,
 * a write that changed only local fields or nothing, or an id that names no preset is left as it is. A prompt the
 * preset lacks reads as its text in `defaults`.
 */
export function markEdited(prev: PromptPresetStore, next: PromptPresetStore, id: string, now: string, defaults: PromptValues): PromptPresetStore {
  const after = next.presets.find((p) => p.id === id);
  if (!after?.sourceId) return next;
  const before = prev.presets.find((p) => p.id === id);
  const filled = (preset: PromptPreset) => ({ ...preset, values: { ...defaults, ...preset.values } });
  if (before && sameSharedFields(filled(before), filled(after))) return next;
  return { ...next, presets: next.presets.map((p) => (p.id === id ? { ...p, dirty: true, editedAt: now } : p)) };
}

/** The listing a published preset links to. */
export type PresetListingLink = Required<Pick<CommunityLink, 'sourceId'>> & Pick<CommunityLink, 'sourceUpdatedAt' | 'sourceAuthorId' | 'sourceAuthorName'>;

/** Link a preset to the listing it was just published as. Any older link is replaced whole, and the copy is clean. */
export function linkPreset(store: PromptPresetStore, id: string, link: PresetListingLink): PromptPresetStore {
  return {
    ...store,
    presets: store.presets.map((p) => {
      if (p.id !== id) return p;
      return { id, ...withoutLink(p), ...link, dirty: false };
    }),
  };
}

/** One-time migration: fold the (previously global) tuning onto every user preset that lacks it, so switching
 *  to any user preset preserves the pre-refactor behavior. Built-ins keep defaults. Only non-empty categories
 *  are applied, and an existing per-preset value is never overwritten. */
export function foldTuningIntoUserPresets(
  store: PromptPresetStore,
  samplers: PromptSamplerMap,
  reasoning: ReasoningMap,
  verbatim: VerbatimMap,
): PromptPresetStore {
  const hasSamplers = Object.keys(samplers).length > 0;
  const hasReasoning = Object.keys(reasoning).length > 0;
  const hasVerbatim = Object.keys(verbatim).length > 0;
  if (!hasSamplers && !hasReasoning && !hasVerbatim) return store;
  return {
    ...store,
    presets: store.presets.map((p) => ({
      ...p,
      samplers: p.samplers ?? (hasSamplers ? { ...samplers } : undefined),
      reasoning: p.reasoning ?? (hasReasoning ? { ...reasoning } : undefined),
      verbatim: p.verbatim ?? (hasVerbatim ? { ...verbatim } : undefined),
    })),
  };
}
