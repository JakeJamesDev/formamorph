import { randomUUID } from "@/lib/uuid";
import { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { hostedSession, type HostedSnapshot } from '@/lib/hostedAi/hostedSession';
import { readHostedDevice, writeHostedDevice } from '@/lib/hostedAi/hostedAllowance';
import { isHostedChatUrl } from '@/lib/hostedAi/hostedUrls';
import { PROMPT_TEXT_DEFAULTS } from '../components/game/GamePrompts';
import { EXPERIMENTAL_PROMPT_VALUES } from '../components/game/ExperimentalPrompts';
import { DEFAULT_LIMIT_MEMORIES, DEFAULT_MEMORY_LIMIT, DEFAULT_MEMORY_PRIORITY, DEFAULT_SEMANTIC_LORE, DEFAULT_AI_CLOCK, clampMemoryLimit, DEFAULT_DIARY_ENTRY_LIMIT, DEFAULT_DIARY_PRIORITY, DIARY_RECALL_PRIORITY, clampDiaryEntryLimit, DEFAULT_EDITOR_AUTO_SAVE_IDLE_S, clampEditorAutoSaveIdle, DEFAULT_AUTO_BACKUPS_KEPT, clampAutoBackupsKept, DEFAULT_ENDPOINT, DEFAULT_API_TOKEN, DEFAULT_MODEL_NAME, DEFAULT_MAX_TOKENS, DEFAULT_CONTEXT_WINDOW, DEFAULT_LOCAL_CONTEXT_SIZE, DEFAULT_LOCAL_GPU_LAYERS, DEFAULT_LOCAL_FLASH_ATTENTION, DEFAULT_LOCAL_UNIFIED_KV_CACHE, DEFAULT_LOCAL_K_CACHE_TYPE, DEFAULT_LOCAL_V_CACHE_TYPE, DEFAULT_LOCAL_KV_CACHE_IN_RAM, LOCAL_CACHE_TYPES, DEFAULT_LOCAL_CONTEXT_OVERFLOW, LOCAL_CONTEXT_OVERFLOW_POLICIES, DEFAULT_LOCAL_PARALLEL_REQUESTS, DEFAULT_LOCAL_GPU_DEVICE, DEFAULT_LOCAL_ENGINE_BACKEND, LOCAL_ENGINE_BACKENDS, DEFAULT_LOCAL_AUTO_LOAD, DEFAULT_GEN_TEMPERATURE, DEFAULT_GEN_TOP_P, DEFAULT_GEN_REPETITION_PENALTY, DEFAULT_GEN_TOP_K, DEFAULT_GEN_MIN_P, DEFAULT_THEME_COLOR, BASE_THEME_COLOR, THEME_COLORS, DEFAULT_FONT, DEFAULT_FONT_TUNINGS, FONT_OPTIONS, SYSTEM_FONT_STACK, DEFAULT_NARRATION_FONT, DEFAULT_NARRATION_SCALE, DEFAULT_NARRATION_LINE_HEIGHT, DEFAULT_QUOTE_COLOR, DEFAULT_QUOTE_ITALIC, DEFAULT_QUOTE_COLOR_LIGHT, DEFAULT_QUOTE_COLOR_DARK, DEFAULT_CHARACTER_MENTIONS, DEFAULT_CHARACTER_MENTIONS_MODEL, DEFAULT_CONTRIBUTE_CORRECTIONS, CHARACTER_MENTIONS_MODELS, type CharacterMentionsModel, NARRATION_FONT_OPTIONS, fontStack, fontSizeAdjust, DEFAULT_UPDATE_CHANNEL, DEFAULT_SCENE_IMAGE_AUTO, DEFAULT_WEATHER_BACKGROUND, DEFAULT_WEATHER_FOREGROUND, DEFAULT_SEASONAL_SCENES, DEFAULT_MUSIC_VOLUME, DEFAULT_CONTINUE_CHOICE, DEFAULT_IMAGE_ATTACHMENTS, CONTINUE_CHOICE_MODES, DEFAULT_NARRATION_LAYOUT, NARRATION_LAYOUTS, DEFAULT_TOOLS_ENABLED, DEFAULT_EDITOR_AUTO_SAVE, DEFAULT_DAILY_SEND_ENABLED, type LocalCacheType, type LocalContextOverflow, type LocalEngineBackend, type ContinueChoiceMode, type NarrationLayout, type ThemeColor, type FontChoice, type NarrationFont, type UpdateChannel } from './settingsDefaults';
import { isDesktop, setDesktopComfyEndpoint } from '../lib/imageGen/desktop';
import { beginModelReturn, endModelReturn, useModelReturn, type ModelReturnStage } from '../lib/aiSetup/modelReturn';
import type { LocalModelInfo } from '../lib/localModels';
import { resolveImageEndpoint, type ImageProviderId } from '../lib/imageGen';
import { useLocalLlmStatus } from '../lib/useLocalLlmStatus';
import { DEFAULT_TAG_PROMPT, DEFAULT_TAG_USER_PROMPT } from '../lib/imagePrompt';
import {
  imageEndpointPresetCodec, makeDefaultStore as makeImageStore, presetStoreFromEnv, DEFAULT_IMAGE_ENDPOINT_VALUES,
  activeValues as imageEndpointActiveValues, setActive as imageSetActive, addPreset as imageAddPreset,
  renamePreset as imageRenamePreset, deletePreset as imageDeletePreset, resetPreset as imageResetPreset,
  updateValue as imageUpdateValue, setProvider as imageSetProvider,
  type ImageEndpointPresetStore, type ImageEndpointValues, type ImageEndpointValueKey,
} from '../lib/imageEndpointPresets';
import {
  textEndpointPresetCodec, emptyStore as emptyTextStore, presetStoreFromEnv as textPresetStoreFromEnv,
  DEFAULT_TEXT_PRESET_ID, FALLBACK_TEXT_PRESET_ID, DEFAULT_TEXT_ENDPOINT_VALUES, BUILTIN_ENGINE_PRESET_ID, builtinTextPresets, textPresetName, canonicalPresetId, isDemoAI, isFormamorphAiId,
  activeValues as textActiveValues, isBuiltInActive as isTextBuiltInActive,
  valuesForId as textValuesForId,
  isEngineActive as isTextEngineActive, setActive as textSetActive,
  addPreset as textAddPreset, renamePreset as textRenamePreset, deletePreset as textDeletePreset,
  resetPreset as textResetPreset, updateValue as textUpdateValue, updateSamplerOverride as textUpdateSamplerOverride,
  updateMaxOutputOverride as textUpdateMaxOutputOverride, editPreset as textEditPreset,
  type TextEndpointPresetStore, type TextEndpointValues, type TextEndpointValueKey,
} from '../lib/textEndpointPresets';
import type { EndpointSampler } from '../lib/endpointSamplers';
import type { RejectedEndpointOverride } from '../lib/aiRequest/rejectedOverride';
import { fetchContextLength } from '../lib/contextLength';
import { ProbeBackoff, PROBE_RETRY_MIN_MS, nextProbeDelay } from '../lib/probeBackoff';
import { normalizeEndpointUrl } from '../lib/endpointUrl';
import { registerDevHook } from '../lib/devRouter';
import { AUTOSAVE_SLOTS } from '../lib/autosave';
import { clampShare } from '../lib/entrySplit';
import { usePersistentState, stringCodec, boolCodec, intCodec, floatCodec } from '../lib/usePersistentState';
import { usePrefersReducedMotion } from '../lib/usePrefersReducedMotion';
import { useRootSnapshot, readRootMode } from '../lib/useRootSnapshot';
import { parseHex6 } from '../lib/hslColor';
import {
  resolveFontTuning, fontTuningVars, fontTuningMapCodec, withFontTuning,
  APP_TUNING_PREFIX, NARRATION_TUNING_PREFIX, type FontTuning, type FontTuningMap,
} from '../lib/fontTuning';
import {
  REVEAL_DIRECTIONS, REVEAL_SCALE_MODES, DEFAULT_REVEAL_EASING,
  DEFAULT_REVEAL_FADE, DEFAULT_REVEAL_MOVE, DEFAULT_REVEAL_MOVE_DIRECTION, DEFAULT_REVEAL_MOVE_DISTANCE,
  DEFAULT_REVEAL_SCALE, DEFAULT_REVEAL_SCALE_MODE, DEFAULT_REVEAL_SCALE_DIRECTION, DEFAULT_REVEAL_SCALE_AMOUNT,
  DEFAULT_REVEAL_BLUR, DEFAULT_REVEAL_BLUR_AMOUNT, DEFAULT_REVEAL_MIN_DURATION, DEFAULT_REVEAL_MIN_STAGGER,
  type RevealDirection, type RevealScaleMode, type RevealSpec,
} from '../lib/narrationRevealConfig';
import {
  emptyStore, presetStoreCodec, activeValues, isBuiltInActive, activeStyle, BUILTIN_PRESETS,
  setActive as setActivePreset, addDefaultPreset, duplicatePreset as duplicatePresetOp, renamePreset as renamePresetOp, deletePreset as deletePresetOp, resetPreset as resetPresetOp, updateValue,
  activeSamplers, activeReasoning, activeReasoningBudget, activeMaxOutput, activeAttachments, activeVerbatim, activePromptEndpoints,
  updateSamplers, updateReasoning, updateReasoningBudget, updateMaxOutput, updateAttachments, updateVerbatim, updatePromptEndpoints, foldTuningIntoUserPresets,
  resetPromptOptions as resetPromptOptionsOp, SHIPPED_VERBATIM_TURNS, type ShownOptions,
  addFullPreset, replacePreset, putDownloadedPreset, activePresetFields, DEFAULT_PRESET_ID, EMPTY_OVERVIEW, activeOverview, updateOverview, markEdited, linkPreset,
  userToolsCodec, saveUserTool, deleteUserTool, activeEnabledTools, setToolEnabled as setToolEnabledOp, dropToolEverywhere,
  builtinToolSwitchesCodec, activeBuiltinId, setBuiltinToolEnabled, dropToolFromBuiltins, type BuiltinToolSwitches,
  type PromptPresetStore, type PresetDownloadLink, type PresetOverview, type PromptValues, type VerbatimMap, type ReasoningMap,
} from '../lib/promptPresets';
import { sharedFields, withoutTuning, type PresetFields } from '../lib/presetFields';
import { buildSharedPreset, type SharedPreset, type ImportedPreset } from '../lib/promptPresetShare';
import { clampMaxOutput, isMaxOutputKind, shippedMaxOutput } from '../lib/promptMaxOutput';
import { resolvePinnedPreset } from '../lib/worldPromptPreset';
import { buildStyledValues } from '../lib/sectionStyle';
import { builtinStatTextPrompts } from '../lib/statTextPrompts';
import { defaultPromptSampler, type PromptSamplerMap, type PromptSampler } from '../lib/promptSamplers';
import {
  resolvePromptEndpoint, endpointSignature, routedPresetId, routeMap,
  setPromptEndpoint as setRoutedEndpoint,
  type ResolvedPromptEndpoint,
} from '../lib/promptEndpoints';
import type { AIRequestType, CatalogToolOverrides, Tool } from '../types';
import { TOOL_CATALOG, isCatalogToolId } from '../lib/tools/toolCatalog';
import { planPresetTools } from '../lib/tools/toolPack';
import { catalogOverridesCodec, saveCatalogOverride, withCatalogOverrides } from '../lib/tools/catalogOverrides';
import type { ParagraphLimit } from '../lib/outputLength';
import {
  resolveReasoningCapability, storedAfterResolve, withSchemaRejected, reasoningRereadsPerSession, isReasoningEngaged, parseReasoningSetting,
  parsePromptReasoningSetting, resolveReasoningSetting, resolvePromptReasoningSetting, DEFAULT_REASONING_SETTING,
  parseReasoningCapability, reasoningNeedsResolve, reasoningAwaitingProof, sameReasoningCapability, UNKNOWN_REASONING_CAPABILITY,
  type PromptReasoning, type ReasoningSetting, type PromptReasoningSetting, type ReasoningCapability,
  type ReasoningEffortField,
} from '../lib/reasoningEffort';
import {
  observeReply, observationAnswer, observationMayCorrect, type ReasoningObservation,
} from '../lib/reasoningObservation';
import type { SettingsTabId } from '@/components/modals/settingsTabs';
import type { SurfaceRoute } from '@/lib/surface/surfaceRoute';
import { onOutsideSurfaceRequest } from '@/lib/surface/outsideSurfaceRequest';
import { useMountedRef } from '@/lib/useMountedRef';
import { servedModel, servedModelKnown, useServedModelVersion } from '@/lib/servedModel';
import { probeTextEndpoint } from '@/lib/textEndpointProbe';
import { forgetCompletionProbe } from '@/lib/probeMemo';
import type { AiEndpointTarget } from '@/lib/aiRequest/aiRequestSpec';

/** The endpoint one capability resolve or Recheck runs against. */
type CapabilityTarget = Pick<AiEndpointTarget, 'url' | 'apiToken' | 'model' | 'localEngine'>;
import { FLAT_HOURS_PER_TURN } from '@/lib/gameClock';
import { i18n } from '@/i18n/instance';

/** A request to open the Settings modal at a given tab (and, for `endpoints`, a given sub-tab). The nonce
 *  distinguishes two identical requests so the second one still re-opens the modal. */
export interface SettingsOpenRequest {
  tab: SettingsTabId;
  endpointTab?: string;
  nonce: string;
}

/** A request to open a surface by route, from the help window. The nonce tells two requests for one route apart. */
export interface SurfaceOpenRequest extends SurfaceRoute {
  nonce: string;
}

/** Lifecycle of the context-window auto-detect probe; `error` is set only on a forced (manual) attempt. */
export type DetectStatus = 'idle' | 'detecting' | 'success' | 'error';

/** Planning strategy run before game text: `off`, a single `precall` pass, `inline` reasoning, or the
 *  multi-stage director/character/storyboarder `staged` pipeline. */
export type ThinkingMode = 'off' | 'precall' | 'inline' | 'staged';
/** Native-reasoning budget hint, sent as `reasoning_effort` under the `off`/Native mode; `auto` omits the
 *  param and lets the endpoint decide, `none` actively suppresses a reasoning model's thinking. The available
 *  levels vary by endpoint (detected at connect); `minimal`/`xhigh`/`max` are backend-specific. A no-op on
 *  models without native reasoning. */
export type ReasoningEffort = 'auto' | 'none' | 'minimal' | 'low' | 'medium' | 'high' | 'xhigh' | 'max';
export type { ParagraphLimit };

// eslint-disable-next-line no-restricted-syntax -- the storage key prefix
const APP_ID = 'FORMAMORPH';
// eslint-disable-next-line no-restricted-syntax -- the AI Language's storage key, older than the prefix
const LANGUAGE_KEY = 'language';

/** Build the initial image-endpoint preset store, migrating a pre-preset config from the legacy
 *  individual `FORMAMORPH_image*` keys into the seeded Default preset when present. With no legacy
 *  config, VITE_DEFAULT_IMAGE_PRESETS (if set) seeds named presets; otherwise a single "Default". */
function seedImagePresetStore(): ImageEndpointPresetStore {
  const get = (k: string) => localStorage.getItem(`${APP_ID}_${k}`);
  const legacyKeys = [
    'imageProvider', 'imageEndpoint', 'imageApiToken', 'imageModel', 'imagePositivePrompt', 'imageNegativePrompt',
    'imagePortraitWidth', 'imagePortraitHeight', 'imageLandscapeWidth', 'imageLandscapeHeight', 'imageSteps', 'imageCfg', 'imageSampler',
  ];
  if (!legacyKeys.some((k) => get(k) !== null)) return presetStoreFromEnv() ?? makeImageStore();
  const d = DEFAULT_IMAGE_ENDPOINT_VALUES;
  const str = (k: string, dflt: string) => get(k) ?? dflt;
  const int = (k: string, dflt: number) => { const r = get(k); return r === null ? dflt : parseInt(r); };
  const flt = (k: string, dflt: number) => { const r = get(k); return r === null ? dflt : parseFloat(r); };
  return makeImageStore({
    provider: get('imageProvider') === 'openai' ? 'openai' : 'a1111',
    endpoint: str('imageEndpoint', d.endpoint),
    apiToken: str('imageApiToken', d.apiToken),
    model: str('imageModel', d.model),
    positivePrompt: str('imagePositivePrompt', d.positivePrompt),
    negativePrompt: str('imageNegativePrompt', d.negativePrompt),
    portraitWidth: int('imagePortraitWidth', d.portraitWidth),
    portraitHeight: int('imagePortraitHeight', d.portraitHeight),
    landscapeWidth: int('imageLandscapeWidth', d.landscapeWidth),
    landscapeHeight: int('imageLandscapeHeight', d.landscapeHeight),
    steps: int('imageSteps', d.steps),
    cfg: flt('imageCfg', d.cfg),
    sampler: str('imageSampler', d.sampler),
    adetailer: d.adetailer,
    cleanTags: d.cleanTags,
    workflow: d.workflow,
    invokeEncoder: d.invokeEncoder,
    invokeVae: d.invokeVae,
    invokeBoard: d.invokeBoard,
    fileName: d.fileName,
  });
}

/** Build the initial text-endpoint preset store, migrating a pre-preset custom endpoint from the legacy
 *  individual `FORMAMORPH_endpointUrl`/`_apiToken`/`_modelName`/`_maxTokens`/`_contextWindowOverride` keys
 *  into a seeded "Custom" user preset when the user had one. With no custom config, VITE_DEFAULT_TEXT_PRESETS
 *  (if set) seeds named presets; otherwise the Default built-in is active alone. */
function seedTextPresetStore(): TextEndpointPresetStore {
  const get = (k: string) => localStorage.getItem(`${APP_ID}_${k}`);
  const overrideRaw = get('contextWindowOverride');
  const maxRaw = get('maxTokens');
  const stashed: TextEndpointValues = {
    endpoint: get('endpointUrl') ?? DEFAULT_ENDPOINT,
    apiToken: get('apiToken') ?? DEFAULT_API_TOKEN,
    model: get('modelName') ?? DEFAULT_MODEL_NAME,
    contextWindowOverride:
      overrideRaw === null || overrideRaw === '' || !Number.isFinite(parseInt(overrideRaw)) ? null : parseInt(overrideRaw),
    maxOutputOverride: { enabled: true, value: maxRaw === null ? DEFAULT_MAX_TOKENS : parseInt(maxRaw) || DEFAULT_MAX_TOKENS },
    samplerOverrides: DEFAULT_TEXT_ENDPOINT_VALUES.samplerOverrides,
  };
  // Endpoints compare normalized: a legacy install stashed the built-in as a full chat-completions URL, and
  // the shipped default is now the base URL — the same endpoint either way, so it isn't a custom config.
  const hasStashedCustom =
    normalizeEndpointUrl(stashed.endpoint) !== normalizeEndpointUrl(DEFAULT_ENDPOINT) ||
    stashed.apiToken !== DEFAULT_API_TOKEN || stashed.model !== DEFAULT_MODEL_NAME;
  if (!hasStashedCustom) return textPresetStoreFromEnv() ?? emptyTextStore;
  // Was the user actually on the custom endpoint? Make the migrated preset active if so (web: any non-default;
  // desktop: the checkbox was on) so a working config carries over; otherwise keep it available but inactive.
  let toggleOn = true;
  const savedToggle = get('useCustomEndpoint');
  if (savedToggle !== null) {
    try { toggleOn = JSON.parse(savedToggle) === true; } catch { toggleOn = true; }
  }
  const id = randomUUID();
  return { activeId: toggleOn ? id : FALLBACK_TEXT_PRESET_ID, presets: [{ id, name: i18n.t(($) => $.shared.settingsStore.customPresetName), values: stashed }] };
}

/** A whole number that `clamp` keeps in its range. */
const clampedIntCodec = (clamp: (value: number) => number) => ({
  parse: (raw: string): number => clamp(intCodec.parse(raw)),
  serialize: intCodec.serialize,
});
const memoryLimitCodec = clampedIntCodec(clampMemoryLimit);
const diaryEntryLimitCodec = clampedIntCodec(clampDiaryEntryLimit);
const shareCodec = { parse: (raw: string): number => clampShare(floatCodec.parse(raw)), serialize: floatCodec.serialize };
const storedOn = (...keys: string[]) => keys.every((key) => localStorage.getItem(`${APP_ID}_${key}`) === 'true');
/** Whether Semantic Memory was stored as on and working. */
const hadRankedMemories = () => storedOn('semanticMemory', 'memoryDigests');
/** The memory settings an install starts with, from the older Semantic Memory and Memory Cap. Semantic Memory also needed
 *  Memory Summaries, and without both the cap did nothing, so the defaults apply. A working cap of 0 was no cap. */
function memorySettingsFromOlder(): { limited: boolean; limit: number; priority: number } {
  const ranked = hadRankedMemories();
  const cap = parseInt(localStorage.getItem(`${APP_ID}_semanticBandCap`) ?? '');
  const storedCap = Number.isNaN(cap) ? 12 : cap; // Memory Cap's own default
  if (!ranked) return { limited: DEFAULT_LIMIT_MEMORIES, limit: DEFAULT_MEMORY_LIMIT, priority: DEFAULT_MEMORY_PRIORITY };
  const limited = storedCap > 0;
  return { limited, limit: limited ? clampMemoryLimit(storedCap) : DEFAULT_MEMORY_LIMIT, priority: 1 };
}
/** Whether the older Diary Recall switch was stored as on and working; it needed Semantic Memory and Character Diaries. */
const hadDiaryRecall = () => storedOn('semanticDiaries', 'semanticMemory', 'characterDiaries');
/** Whether Scene Recall's older key was stored as on and working; it needed Semantic Memory and Memory Summaries. */
const hadSceneRecall = () => storedOn('semanticRehydration', 'semanticMemory', 'memoryDigests');
const idleCodec = clampedIntCodec(clampEditorAutoSaveIdle);
const autoBackupsCodec = clampedIntCodec(clampAutoBackupsKept);

/** A stored account id, or empty for none. */
const nullableIdCodec = {
  parse: (raw: string): string | null => raw || null,
  serialize: (value: string | null): string => value ?? '',
};

/** A stored custom color: `#rrggbb`, or empty for unset. Anything else reads as unset. */
const nullableHexCodec = {
  parse: (raw: string): string | null => parseHex6(raw),
  serialize: (value: string | null): string => value ?? '',
};

/** First-run default theme color. Honors an OS high-contrast request — but only while the user is still
 *  following the OS for appearance (light/dark = "system", the theme provider's default): if they've
 *  explicitly picked light or dark, they're customizing, so we don't force High Contrast on them. Applied
 *  by usePersistentState only when no theme color is stored yet, so it never overrides a later choice. */
function computeDefaultThemeColor(): ThemeColor {
  const storedMode = localStorage.getItem('vite-ui-theme'); // theme provider's key; null ⇒ "system"
  const followingSystem = storedMode === null || storedMode === 'system';
  if (followingSystem && window.matchMedia('(prefers-contrast: more)').matches) return 'highcontrast';
  return DEFAULT_THEME_COLOR;
}

/** Preload a font stack's primary family so it swaps in already at its adjusted size (no natural-size
 *  flash on first pick). Resolves regardless of success; a no-op where the Font Loading API is absent. */
function preloadFont(stack: string): Promise<unknown> {
  if (typeof document === 'undefined' || !('fonts' in document)) return Promise.resolve();
  const family = stack.split(',')[0].trim(); // e.g. "'Inter Variable'"
  return document.fonts.load(`1em ${family}`).catch(() => {});
}

/** Built-in prompt values keyed by preset id, with each preset's section style applied. */
const BUILTIN_VALUES: Record<string, PromptValues> = Object.fromEntries(
  BUILTIN_PRESETS.map((b) => [b.id, buildStyledValues(
    b.id === 'experimental' ? EXPERIMENTAL_PROMPT_VALUES : PROMPT_TEXT_DEFAULTS, b.style,
  )]),
);

/** One-time migration folding the formerly-global per-prompt tuning (samplers, reasoning, verbatim-turns)
 *  onto every user preset, so a preset becomes a self-contained "pack". Built-ins keep defaults; a user on a
 *  built-in with custom tuning reverts to defaults there (by design). Runs once, then retires the old keys. */
function migratePromptTuning() {
  const MARK = `${APP_ID}_promptTuningMigrated`;
  if (localStorage.getItem(MARK)) return;
  const readJson = <T,>(key: string, fallback: T): T => {
    try { const r = localStorage.getItem(`${APP_ID}_${key}`); return r ? (JSON.parse(r) as T) : fallback; } catch { return fallback; }
  };
  const rawStore = localStorage.getItem(`${APP_ID}_promptPresets`);
  const store = rawStore ? presetStoreCodec.parse(rawStore) : emptyStore;
  const samplers = readJson<PromptSamplerMap>('promptSamplers', {});
  // Written as plain strings before the switch existed; each folds into the switch-plus-level shape.
  const reasoning: ReasoningMap = {};
  for (const [kind, raw] of Object.entries(readJson<Record<string, unknown>>('promptReasoning', {}))) {
    const setting = parsePromptReasoningSetting(raw);
    if (setting) reasoning[kind] = setting;
  }
  // Only carry verbatim values the user actually changed from the shipped default.
  const verbatimDefs: [string, AIRequestType, number][] = [
    ['narrationVerbatimTurns', 'narration', 3], ['thinkingVerbatimTurns', 'thinking', 1],
    ['choicesVerbatimTurns', 'choices', 3], ['statUpdatesVerbatimTurns', 'statUpdates', 3],
    ['locationChangeVerbatimTurns', 'locationChange', 3], ['summaryVerbatimTurns', 'summary', 3],
  ];
  const verbatim: VerbatimMap = {};
  for (const [key, kind, def] of verbatimDefs) {
    const raw = localStorage.getItem(`${APP_ID}_${key}`);
    if (raw != null) { const n = parseInt(raw); if (!Number.isNaN(n) && n !== def) verbatim[kind] = n; }
  }
  const folded = foldTuningIntoUserPresets(store, samplers, reasoning, verbatim);
  localStorage.setItem(`${APP_ID}_promptPresets`, presetStoreCodec.serialize(folded));
  for (const key of ['promptSamplers', 'promptReasoning', ...verbatimDefs.map((v) => v[0])]) {
    localStorage.removeItem(`${APP_ID}_${key}`);
  }
  localStorage.setItem(MARK, '1');
}

/** A shared preset as stored content: missing prompt keys take the defaults. */
function importedPresetContent(imported: ImportedPreset, name: string): PresetFields {
  return {
    ...sharedFields(imported),
    name,
    values: { ...buildStyledValues(PROMPT_TEXT_DEFAULTS, imported.style), ...imported.values },
    style: imported.style,
  };
}

/**
 * One-time migration of the desktop "Use Custom Endpoint" checkbox into an endpoint-preset selection.
 *
 * The bundled engine used to be a mode: the checkbox chose it, and the Default preset's URL happened to be
 * the engine's port on desktop. It is now its own read-only preset, so both of those become one selection.
 * Desktop only — the web build never had the checkbox and its Default already meant the hosted endpoint.
 *
 * Engine-mode users (checkbox off, or on but still sitting on Default, which pointed at the engine either
 * way) land on Built-In Engine. Anyone on a user preset keeps it. Without this they would silently move to
 * the hosted endpoint, since Default no longer means the engine anywhere.
 */
function migrateEngineToPreset() {
  const MARK = `${APP_ID}_engineIsPresetMigrated`;
  if (localStorage.getItem(MARK)) return;
  if (!isDesktop()) { localStorage.setItem(MARK, '1'); return; }
  const raw = localStorage.getItem(`${APP_ID}_textEndpointPresets`);
  const store = raw ? textEndpointPresetCodec.parse(raw) : emptyTextStore;
  const toggle = localStorage.getItem(`${APP_ID}_useCustomEndpoint`);
  const wasCustom = toggle === null ? false : toggle === 'true';
  const onAUserPreset = store.presets.some((p) => p.id === store.activeId);
  if (!wasCustom || !onAUserPreset) {
    localStorage.setItem(`${APP_ID}_textEndpointPresets`, textEndpointPresetCodec.serialize({ ...store, activeId: BUILTIN_ENGINE_PRESET_ID }));
  }
  localStorage.removeItem(`${APP_ID}_useCustomEndpoint`);
  localStorage.setItem(MARK, '1');
}

/** One-time migration of the legacy "type DISABLED into the prompt body" hack to per-prompt Enabled
 *  flags. A prompt whose stored body is exactly "DISABLED" is turned off and its body reset to default. */
function migrateDisabledPrompts() {
  const pairs: [string, string][] = [
    [`${APP_ID}_choicesPrompt2`, `${APP_ID}_choicesEnabled`],
    [`${APP_ID}_statUpdatesPrompt2`, `${APP_ID}_statUpdatesEnabled`],
    [`${APP_ID}_locationChangePrompt`, `${APP_ID}_locationChangeEnabled`],
  ];
  for (const [promptKey, flagKey] of pairs) {
    if (localStorage.getItem(flagKey) === null && localStorage.getItem(promptKey) === 'DISABLED') {
      localStorage.setItem(flagKey, 'false');
      localStorage.removeItem(promptKey); // re-seeds to the default body, no longer the sentinel
    }
  }
}

/** Gives the current memory defaults once to an install that stored 3.12.0's: no limit, 12 and all newest. A number the
 *  player changed stays. Where Semantic Memory worked, 3.12.0 took all three from it, so they are the player's.
 *  Semantic Lore turns on once for every install, since a stored off can be the old default or a choice. So does
 *  Measured Clock, except where a changed Time Per Turn shows that the player chose the fixed one. */
function migrateDefaults() {
  const MARK = `${APP_ID}_memoryDefaultsMigrated`;
  if (localStorage.getItem(MARK)) return;
  if (!hadRankedMemories()) {
    localStorage.removeItem(`${APP_ID}_limitMemories`); // a removed key re-seeds to the default
    if (localStorage.getItem(`${APP_ID}_memoryLimit`) === '12') {
      localStorage.removeItem(`${APP_ID}_memoryLimit`);
      if (Number(localStorage.getItem(`${APP_ID}_memoryPriority`)) === 0) localStorage.removeItem(`${APP_ID}_memoryPriority`);
    }
  }
  localStorage.removeItem(`${APP_ID}_semanticLore`);
  const turnHours = localStorage.getItem(`${APP_ID}_fixedTurnHours`);
  if (turnHours === null || Number(turnHours) === FLAT_HOURS_PER_TURN) localStorage.removeItem(`${APP_ID}_aiClock`);
  localStorage.setItem(MARK, '1');
}

function useProvideSettings() {
  const migrated = useRef(false);
  if (!migrated.current) {
    migrateDisabledPrompts(); // runs before the prompt/flag state below seeds from localStorage
    migratePromptTuning(); // folds legacy global tuning onto user presets before presetStore seeds
    migrateEngineToPreset(); // turns the desktop engine checkbox into a preset selection, before the store seeds
    migrateDefaults(); // runs before the memory, lore and clock settings seed
    migrated.current = true;
  }

  const [bgmEnabled, setBgmEnabled] = usePersistentState<boolean>('bgmEnabled', true, boolCodec);
  const [musicVolume, setMusicVolume] = usePersistentState<number>(`${APP_ID}_musicVolume`, DEFAULT_MUSIC_VOLUME, floatCodec);
  // eslint-disable-next-line i18next/no-literal-string -- the AI Language default, a value the prompts read
  const [language, setLanguage] = usePersistentState<string>(LANGUAGE_KEY, 'English', stringCodec);

  // Custom: validates the stored value and migrates the legacy shortform boolean (true→single,
  // false→none); new users default to auto. The two-key migration doesn't fit usePersistentState.
  const [paragraphLimit, setParagraphLimit] = useState<ParagraphLimit>(() => {
    const saved = localStorage.getItem(`${APP_ID}_paragraphLimit`);
    if (saved === 'none' || saved === 'single' || saved === 'auto') return saved;
    const legacy = localStorage.getItem(`${APP_ID}_shortform`);
    // Guard the parse: a corrupt legacy value must not crash this root-provider initializer.
    if (legacy !== null) {
      try {
        return JSON.parse(legacy) ? 'single' : 'none';
      } catch {
        /* ignore corrupt legacy value → fall through to the default */
      }
    }
    return 'auto';
  });
  useEffect(() => {
    localStorage.setItem(`${APP_ID}_paragraphLimit`, paragraphLimit);
  }, [paragraphLimit]);

  // Per-word narration reveal. Fade / Move / Scale / Blur are independent, stackable effects; when none
  // is on the reveal falls back to the smooth character crawl. Each has its own options. See
  // RevealAnimationDemo. Direction/mode use validating codecs so a stale value falls back cleanly.
  const dirCodec = {
    parse: (r: string): RevealDirection => (REVEAL_DIRECTIONS.some((d) => d.value === r) ? (r as RevealDirection) : 'bottom'),
    serialize: (v: RevealDirection): string => v,
  };
  const scaleModeCodec = {
    parse: (r: string): RevealScaleMode => (REVEAL_SCALE_MODES.some((m) => m.value === r) ? (r as RevealScaleMode) : 'uniform'),
    serialize: (v: RevealScaleMode): string => v,
  };
  const [revealFade, setRevealFade] = usePersistentState<boolean>(`${APP_ID}_revealFade`, DEFAULT_REVEAL_FADE, boolCodec);
  const [revealMove, setRevealMove] = usePersistentState<boolean>(`${APP_ID}_revealMove`, DEFAULT_REVEAL_MOVE, boolCodec);
  const [revealMoveDirection, setRevealMoveDirection] = usePersistentState<RevealDirection>(`${APP_ID}_revealMoveDir`, DEFAULT_REVEAL_MOVE_DIRECTION, dirCodec);
  const [revealMoveDistance, setRevealMoveDistance] = usePersistentState<number>(`${APP_ID}_revealMoveDist`, DEFAULT_REVEAL_MOVE_DISTANCE, floatCodec);
  const [revealScale, setRevealScale] = usePersistentState<boolean>(`${APP_ID}_revealScaleOn`, DEFAULT_REVEAL_SCALE, boolCodec);
  const [revealScaleMode, setRevealScaleMode] = usePersistentState<RevealScaleMode>(`${APP_ID}_revealScaleMode`, DEFAULT_REVEAL_SCALE_MODE, scaleModeCodec);
  const [revealScaleDirection, setRevealScaleDirection] = usePersistentState<RevealDirection>(`${APP_ID}_revealScaleDir`, DEFAULT_REVEAL_SCALE_DIRECTION, dirCodec);
  const [revealScaleAmount, setRevealScaleAmount] = usePersistentState<number>(`${APP_ID}_revealScaleAmt`, DEFAULT_REVEAL_SCALE_AMOUNT, floatCodec);
  const [revealBlur, setRevealBlur] = usePersistentState<boolean>(`${APP_ID}_revealBlur`, DEFAULT_REVEAL_BLUR, boolCodec);
  const [revealBlurAmount, setRevealBlurAmount] = usePersistentState<number>(`${APP_ID}_revealBlurAmt`, DEFAULT_REVEAL_BLUR_AMOUNT, floatCodec);
  const [revealEasing, setRevealEasing] = usePersistentState<string>(`${APP_ID}_revealEasing`, DEFAULT_REVEAL_EASING, stringCodec);
  // Minimum reveal pace (ms): the rate-derived timing is floored to these so a fast model stays readable.
  // 0 = no floor. Not part of revealSpec — they gate the timing, not the composed animation.
  const [revealMinDuration, setRevealMinDuration] = usePersistentState<number>(`${APP_ID}_revealMinDuration`, DEFAULT_REVEAL_MIN_DURATION, intCodec);
  const [revealMinStagger, setRevealMinStagger] = usePersistentState<number>(`${APP_ID}_revealMinStagger`, DEFAULT_REVEAL_MIN_STAGGER, intCodec);
  // Respect the OS "reduce motion" setting: force the spatial-motion effects (Move, Scale) off at
  // runtime so a motion-sensitive reader never gets sliding/zooming text. Fade and Blur (no spatial
  // displacement) still apply. The saved toggles are untouched — they resume if the setting is cleared.
  const prefersReducedMotion = usePrefersReducedMotion();
  const revealSpec = useMemo<RevealSpec>(() => ({
    fade: revealFade,
    move: prefersReducedMotion ? false : revealMove, moveDirection: revealMoveDirection, moveDistance: revealMoveDistance,
    scale: prefersReducedMotion ? false : revealScale, scaleMode: revealScaleMode, scaleDirection: revealScaleDirection, scaleAmount: revealScaleAmount,
    blur: revealBlur, blurAmount: revealBlurAmount,
  }), [prefersReducedMotion, revealFade, revealMove, revealMoveDirection, revealMoveDistance, revealScale, revealScaleMode, revealScaleDirection, revealScaleAmount, revealBlur, revealBlurAmount]);
  // Show the current location's image as the game background. Off = a blank, themed background color.
  const [locationBackground, setLocationBackground] = usePersistentState<boolean>(`${APP_ID}_locationBackground`, true, boolCodec);
  // Draw the current World Weather over the location art and under the panels.
  const [weatherBackground, setWeatherBackground] = usePersistentState<boolean>(`${APP_ID}_weatherBackground`, DEFAULT_WEATHER_BACKGROUND, boolCodec);
  const [weatherForeground, setWeatherForeground] = usePersistentState<boolean>(`${APP_ID}_weatherForeground`, DEFAULT_WEATHER_FOREGROUND, boolCodec);
  // Dress the main menu for the season.
  const [seasonalScenes, setSeasonalScenes] = usePersistentState<boolean>(`${APP_ID}_seasonalScenes`, DEFAULT_SEASONAL_SCENES, boolCodec);
  // Opacity (0–1) of a background-colored overlay drawn over the location image to fade it toward the
  // theme background color. 0 = full image (no overlay). Only applies while locationBackground is on.
  const [backgroundOverlay, setBackgroundOverlay] = usePersistentState<number>(`${APP_ID}_backgroundOverlay`, 0, floatCodec);
  // Let the AI format narration with Markdown (seeds the <MARKDOWN GUIDANCE> token in the game-text prompt).
  const [markdownOutput, setMarkdownOutput] = usePersistentState<boolean>(`${APP_ID}_markdownOutput`, true, boolCodec);
  // Send past narration with markdown links as their text and images removed (lib/stripLinksAndImages).
  const [stripLinksAndImages, setStripLinksAndImages] = usePersistentState<boolean>(`${APP_ID}_stripLinksAndImages`, true, boolCodec);
  // Synthesize narration audio sentence-by-sentence as the story streams (vs. after the full text).
  // Default off: streaming TTS competes with the LLM for the GPU when both run on one machine.
  const [streamNarrationAudio, setStreamNarrationAudio] = usePersistentState<boolean>(`${APP_ID}_streamNarrationAudio`, false, boolCodec);
  // Digest turns as they leave the verbatim window and send the digests as the "story so far" band.
  const [memoryDigests, setMemoryDigests] = usePersistentState<boolean>(`${APP_ID}_memoryDigests`, true, boolCodec);
  // Which memories a request holds: up to the limit, or as many as fit with the limit off. memoryPriority is the share
  // that goes to the ones most relevant to the action (lib/entrySplit.ts). The defaults come once from the older keys,
  // so an install that had Semantic Memory on keeps the memories it sent.
  const [olderMemory] = useState(memorySettingsFromOlder);
  const [limitMemories, setLimitMemories] = usePersistentState<boolean>(`${APP_ID}_limitMemories`, olderMemory.limited, boolCodec);
  const [memoryLimit, setMemoryLimit] = usePersistentState<number>(`${APP_ID}_memoryLimit`, olderMemory.limit, memoryLimitCodec);
  const [memoryPriority, setMemoryPriority] = usePersistentState<number>(`${APP_ID}_memoryPriority`, olderMemory.priority, shareCodec);
  // Semantic lore: dictionary entries also activate on meaning-similarity to the player's
  // action (additive over keyword matching, never replacing it). Uses the local embedding model, and is
  // independent of memoryDigests — lore has no digest dependency.
  const [semanticLore, setSemanticLore] = usePersistentState<boolean>(`${APP_ID}_semanticLore`, DEFAULT_SEMANTIC_LORE, boolCodec);
  // Scene Recall: when the action returns to an old scene, that turn's full narration rides back as a framed
  // remembered-scene exchange (near-duplicate and temporal-framing guards). Requires
  // memoryDigests and the embedding model. Default off.
  const [recalledScenes] = useState(hadSceneRecall);
  const [sceneRecall, setSceneRecall] = usePersistentState<boolean>(`${APP_ID}_sceneRecall`, recalledScenes, boolCodec);
  // What a character reads of its own diary: up to the limit, or all of it with the limit off. diaryPriority is
  // the share of the limit that goes to the entries most relevant to the action (lib/entrySplit.ts). Its default
  // comes from the older Diary Recall switch, so an install that had it on keeps the entries it sent.
  const [hadRecall] = useState(hadDiaryRecall);
  const [limitDiaryEntries, setLimitDiaryEntries] = usePersistentState<boolean>(`${APP_ID}_limitDiaryEntries`, true, boolCodec);
  const [diaryEntryLimit, setDiaryEntryLimit] = usePersistentState<number>(`${APP_ID}_diaryEntryLimit`, DEFAULT_DIARY_ENTRY_LIMIT, diaryEntryLimitCodec);
  const [diaryPriority, setDiaryPriority] = usePersistentState<number>(`${APP_ID}_diaryPriority`, hadRecall ? DIARY_RECALL_PRIORITY : DEFAULT_DIARY_PRIORITY, shareCodec);
  // EXPERIMENTAL in-world time labels: each remembered moment carries when it happened ("Day 3, evening —
  // two days ago") and the recap's now-line states the present, so the model reads when before what.
  // Default off — it changes the digest band's text, which needs probe evidence before defaulting on
  // (docs-internal/designs/time-system/design.md, phase 1).
  const [timeContext, setTimeContext] = usePersistentState<boolean>(`${APP_ID}_timeContext`, false, boolCodec);
  // Measured Clock: a silent post-narration pass measures how much in-world time the turn consumed, at the cost
  // of one request per turn (docs-internal/designs/time-system/design.md, phase 2).
  const [aiClock, setAiClock] = usePersistentState<boolean>(`${APP_ID}_aiClock`, DEFAULT_AI_CLOCK, boolCodec);
  // Story hours each turn costs while Measured Clock is off. The default is the flat hour the game has always
  // charged; 0 holds the clock still.
  const [fixedTurnHours, setFixedTurnHours] = usePersistentState<number>(`${APP_ID}_fixedTurnHours`, FLAT_HOURS_PER_TURN, floatCodec);
  // Fire the post-narration aux requests (choices + stat updates + location router) concurrently instead of
  // one after another. Default on: ~29% faster turns on a parallel-capable endpoint (LM Studio "Parallel",
  // Ollama), harmless on serial endpoints (they queue). Turn off if a VRAM-tight local engine slows or OOMs
  // under concurrent decodes.
  const [concurrentTurnRequests, setConcurrentTurnRequests] = usePersistentState<boolean>(`${APP_ID}_concurrentTurnRequests`, true, boolCodec);
  // Lets the player attach images to an action. Off hides every attachment control and sends no image.
  const [imageAttachments, setImageAttachments] = usePersistentState<boolean>(`${APP_ID}_imageAttachments`, DEFAULT_IMAGE_ATTACHMENTS, boolCodec);
  // Master switch over every prompt's Tools; the endpoint capability gate still applies when on.
  const [toolsEnabled, setToolsEnabled] = usePersistentState<boolean>(`${APP_ID}_toolsEnabled`, DEFAULT_TOOLS_ENABLED, boolCodec);
  // Autosave after every completed turn (starting with the opening). On by default.
  const [autosaveEnabled, setAutosaveEnabled] = usePersistentState<boolean>(`${APP_ID}_autosaveEnabled`, true, boolCodec);
  // How many autosaves each world keeps, the oldest deleted. One by default.
  const [autosaveSlots, setAutosaveSlots] = usePersistentState<number>(`${APP_ID}_autosaveSlots`, AUTOSAVE_SLOTS, intCodec);
  // How many auto backups this install keeps; 0 is Off. Device-local.
  const [autoBackupsKept, setAutoBackupsKept] = usePersistentState<number>(`${APP_ID}_autoBackupsKept`, DEFAULT_AUTO_BACKUPS_KEPT, autoBackupsCodec);
  // The World Editor saves on its own, in both hosts. One preference for every world.
  const [editorAutoSave, setEditorAutoSave] = usePersistentState<boolean>(`${APP_ID}_editorAutoSave`, DEFAULT_EDITOR_AUTO_SAVE, boolCodec);
  // The Daily Send. Installs that lack the key read the default.
  const [dailySendEnabled, setDailySendEnabled] = usePersistentState<boolean>(`${APP_ID}_dailySendEnabled`, DEFAULT_DAILY_SEND_ENABLED, boolCodec);
  // Seconds of quiet before the editor autosaves a small change. A stored value outside the slider's range is pulled in.
  const [editorAutoSaveIdleSeconds, setEditorAutoSaveIdleSeconds] = usePersistentState<number>(`${APP_ID}_editorAutoSaveIdleSeconds`, DEFAULT_EDITOR_AUTO_SAVE_IDLE_S, idleCodec);
  // Lazily write a per-character first-person diary entry for each turn's participants as turns age out.
  // Write-side only for now (entries are stored + inspectable, not yet fed back into the character pass).
  // Default off: extra async requests (one per participant) that matter mostly on a local endpoint.
  const [characterDiaries, setCharacterDiaries] = usePersistentState<boolean>(`${APP_ID}_characterDiaries`, false, boolCodec);
  // Write a description for a character the narration invented, promoting it to a persisted runtime
  // entity. This setting governs the REQUEST only: finding the names is free (lib/characterCandidates
  // — pure string work) and always on, so presence, the choices filter and participation recall never
  // depend on a toggle. One request per newly named character is the entire cost, hence opt-in.
  // Default SEEDED from characterDiaries: describing used to ride that setting, so a plain `false`
  // would silently stop it for players who have diaries on today, and a plain `true` would hand
  // everyone else a request they never opted into. usePersistentState only consults the default when
  // the key is absent, so this is a one-time migration and the two are independent after.
  const [describeCharacters, setDescribeCharacters] = usePersistentState<boolean>(`${APP_ID}_describeCharacters`, characterDiaries, boolCodec);
  // Reveal "silent" requests (e.g. the memory digest) in the status bar and AI-context viewer.
  // Default off: silent requests do their work without cluttering the UI; this is an inspection toggle.
  const [showSilentRequests, setShowSilentRequests] = usePersistentState<boolean>(`${APP_ID}_showSilentRequests`, false, boolCodec);
  // Show a reasoning model's (or an inline-thinking) private scratchpad as a collapsible aside above each turn's
  // narration. Default on: reasoning-model users see it; it's captured/saved regardless so toggling on reveals it.
  const [showReasoning, setShowReasoning] = usePersistentState<boolean>(`${APP_ID}_showReasoning`, true, boolCodec);
  // Desktop auto-update release channel (stable | prerelease). Surfaced in the update dialog, not Settings.
  const [updateChannel, setUpdateChannel] = usePersistentState<UpdateChannel>(`${APP_ID}_updateChannel`, DEFAULT_UPDATE_CHANNEL, {
    parse: (r) => (r === 'prerelease' ? 'prerelease' : 'stable'),
    serialize: (v) => v,
  });
  // The custom text endpoint lives in named, freely-editable presets (an immutable "Default" built-in = the
  // shared/embedded endpoint, plus user presets) so the user can swap endpoints at will. The active preset's
  // values back the endpointUrl/apiToken/modelName/contextWindowOverride/maxTokens getters below; the public
  // names are unchanged so consumers (GameViewer) don't care about presets.
  const initialTextStore = useRef<TextEndpointPresetStore | null>(null);
  if (!initialTextStore.current) initialTextStore.current = seedTextPresetStore();
  const [textPresetStore, setTextPresetStore] = usePersistentState<TextEndpointPresetStore>(
    `${APP_ID}_textEndpointPresets`, initialTextStore.current, textEndpointPresetCodec,
  );
  const textValues = useMemo(() => textActiveValues(textPresetStore), [textPresetStore]);
  // Stable setters: setTextPresetStore is stable, so each patch keeps a fixed identity across renders. This
  // matters because setContextWindowOverride feeds detectContextWindow's deps — an unstable one re-fires the
  // auto-detect effect every render.
  const patchText = useCallback(
    <K extends TextEndpointValueKey>(key: K) => (value: TextEndpointValues[K]) =>
      setTextPresetStore((s) => textUpdateValue(s, key, value)),
    [setTextPresetStore],
  );
  const { endpoint: endpointUrl, apiToken, model: modelName, contextWindowOverride, maxOutputOverride } = textValues;
  const maxTokens = maxOutputOverride.value;
  const setEndpointUrl = useMemo(() => patchText('endpoint'), [patchText]);
  const setApiToken = useMemo(() => patchText('apiToken'), [patchText]);
  const setModelName = useMemo(() => patchText('model'), [patchText]);
  const setContextWindowOverride = useMemo(() => patchText('contextWindowOverride'), [patchText]);
  const setExtraParams = useMemo(() => patchText('extraParams'), [patchText]);
  const setMaxTokens = useCallback((value: number) => {
    setTextPresetStore((store) => {
      const current = textActiveValues(store).maxOutputOverride;
      return textUpdateMaxOutputOverride(store, store.activeId, { ...current, value });
    });
  }, [setTextPresetStore]);
  const setMaxOutputOverrideEnabled = useCallback((enabled: boolean) => {
    setTextPresetStore((store) => {
      const current = textActiveValues(store).maxOutputOverride;
      return textUpdateMaxOutputOverride(store, store.activeId, { ...current, enabled });
    });
  }, [setTextPresetStore]);
  const setEndpointSampler = useCallback((sampler: EndpointSampler, patch: { enabled?: boolean; value?: number }) => {
    setTextPresetStore((store) => {
      const current = textActiveValues(store).samplerOverrides[sampler];
      return textUpdateSamplerOverride(store, store.activeId, sampler, { ...current, ...patch });
    });
  }, [setTextPresetStore]);
  const setEndpointSamplerEnabled = useCallback(
    (sampler: EndpointSampler, enabled: boolean) => setEndpointSampler(sampler, { enabled }),
    [setEndpointSampler],
  );
  const setEndpointSamplerValue = useCallback(
    (sampler: EndpointSampler, value: number) => setEndpointSampler(sampler, { value }),
    [setEndpointSampler],
  );
  /** Disable the captured request target's rejected override without changing its remembered value. */
  const disableEndpointOverride = useCallback((id: string, override: RejectedEndpointOverride) => {
    setTextPresetStore((store) => {
      if (id !== DEFAULT_TEXT_PRESET_ID && !store.presets.some((preset) => preset.id === id)) return store;
      if (override === 'maxOutput') {
        const current = textValuesForId(store, id).maxOutputOverride;
        return textUpdateMaxOutputOverride(store, id, { ...current, enabled: false });
      }
      const current = textValuesForId(store, id).samplerOverrides[override];
      return textUpdateSamplerOverride(store, id, override, { ...current, enabled: false });
    });
  }, [setTextPresetStore]);
  const textIsBuiltInActive = isTextBuiltInActive(textPresetStore);

  // Formamorph AI: its window, cap, model and capabilities come only from the hosted state, never a probe.
  const hostedSnapshot: HostedSnapshot = useSyncExternalStore(hostedSession.subscribe, hostedSession.getSnapshot);
  const hostedActive = isFormamorphAiId(textPresetStore.activeId);
  const hostedState = hostedSnapshot.hosted;
  // The window is prompt-only, and the server's margin is drift tolerance, not budget.
  const hostedWindow = hostedState?.window ?? DEFAULT_CONTEXT_WINDOW;
  const hostedModelId = hostedState?.model?.id ?? '';
  const hostedCapability = hostedSnapshot.capability;
  const hostedTarget = useMemo(() => ({
    cap: hostedState?.maxTokens ?? DEFAULT_MAX_TOKENS,
    modelId: hostedModelId,
  }), [hostedState?.maxTokens, hostedModelId]);

  // The bundled engine is an endpoint preset now, not a mode, so "am I on my own endpoint" is simply
  // "is a user preset selected" — no separate flag. The old `useCustomEndpoint` checkbox is gone;
  // `migrateEngineToPreset` (above) turns whatever it was set to into the equivalent preset selection, once.
  const onUserEndpoint = !textIsBuiltInActive;

  // Desktop bundled-engine output cap — kept separate from the preset-scoped custom-endpoint maxTokens so
  // switching endpoints never disturbs the local engine. Seeded from the legacy shared key on first run.
  const [localMaxTokens, setLocalMaxTokens] = usePersistentState<number>(
    `${APP_ID}_localMaxTokens`,
    (() => { const r = localStorage.getItem(`${APP_ID}_maxTokens`); return r === null ? DEFAULT_MAX_TOKENS : parseInt(r) || DEFAULT_MAX_TOKENS; })(),
    intCodec,
  );

  // What the app actually sends with: the active preset's values (the Default preset already holds the shared
  // built-in endpoint, so a Default selection sends the shared endpoint).
  // Normalized at the point of use, never on the stored string: the user's text stays exactly as typed,
  // while a bare origin or `/v1` base URL still reaches the chat-completions path.
  const activeEndpointUrl = useMemo(() => normalizeEndpointUrl(endpointUrl), [endpointUrl]);
  const activeApiToken = apiToken;
  const activeModelName = modelName;

  // Detected context windows (tokens) per `endpoint|model`, for the active endpoint and routed ones alike,
  // so the editor and a pinned prompt read the same value. A manual override on the preset beats it.
  const CONTEXT_CACHE_CAP = 30;
  const [contextCache, setContextCache] = usePersistentState<Record<string, number>>(
    `${APP_ID}_routedContextWindows`, {}, {
      parse: (r) => { try { const o = JSON.parse(r); return o && typeof o === 'object' && !Array.isArray(o) && Object.values(o).every((v) => typeof v === 'number') ? o : {}; } catch { return {}; } },
      serialize: (v) => JSON.stringify(v),
    });
  const rememberContext = useCallback((sig: string, detected: number) => setContextCache((prev) => {
    const next = { ...prev, [sig]: detected };
    const keys = Object.keys(next);
    if (keys.length > CONTEXT_CACHE_CAP) delete next[keys[0]];
    return next;
  }), [setContextCache]);
  const activeContextSig = endpointSignature(activeEndpointUrl, activeModelName);
  const detectedContextWindow = (contextCache[activeContextSig] as number | undefined) ?? null;
  const [detectStatus, setDetectStatus] = useState<DetectStatus>('idle');

  // Desktop bundled-model runtime. Only meaningful when the local engine is active (desktop + no custom
  // endpoint). localContextSize doubles as the engine KV-cache budget and the app's prompt window.
  const [localContextSize, setLocalContextSize] = usePersistentState<number>(`${APP_ID}_localContextSize`, DEFAULT_LOCAL_CONTEXT_SIZE, intCodec);
  const [localGpuLayers, setLocalGpuLayers] = usePersistentState<number>(`${APP_ID}_localGpuLayers`, DEFAULT_LOCAL_GPU_LAYERS, intCodec);
  const [localFlashAttention, setLocalFlashAttention] = usePersistentState<boolean>(`${APP_ID}_localFlashAttention`, DEFAULT_LOCAL_FLASH_ATTENTION, boolCodec);
  // Parallel decode slots for the bundled engine; they share one localContextSize pool unless the unified cache is off.
  const [localParallelRequests, setLocalParallelRequests] = usePersistentState<number>(`${APP_ID}_localParallelRequests`, DEFAULT_LOCAL_PARALLEL_REQUESTS, intCodec);
  const [localUnifiedKvCache, setLocalUnifiedKvCache] = usePersistentState<boolean>(`${APP_ID}_localUnifiedKvCache`, DEFAULT_LOCAL_UNIFIED_KV_CACHE, boolCodec);
  const cacheTypeCodec = {
    parse: (r: string): LocalCacheType => (LOCAL_CACHE_TYPES.some((t) => t.value === r) ? (r as LocalCacheType) : 'f16'),
    serialize: (v: LocalCacheType): string => v,
  };
  const [localKCacheType, setLocalKCacheType] = usePersistentState<LocalCacheType>(`${APP_ID}_localKCacheType`, DEFAULT_LOCAL_K_CACHE_TYPE, cacheTypeCodec);
  const [localVCacheType, setLocalVCacheType] = usePersistentState<LocalCacheType>(`${APP_ID}_localVCacheType`, DEFAULT_LOCAL_V_CACHE_TYPE, cacheTypeCodec);
  const [localKvCacheInRam, setLocalKvCacheInRam] = usePersistentState<boolean>(`${APP_ID}_localKvCacheInRam`, DEFAULT_LOCAL_KV_CACHE_IN_RAM, boolCodec);
  const contextOverflowCodec = {
    parse: (r: string): LocalContextOverflow => (LOCAL_CONTEXT_OVERFLOW_POLICIES.some((p) => p.value === r) ? (r as LocalContextOverflow) : DEFAULT_LOCAL_CONTEXT_OVERFLOW),
    serialize: (v: LocalContextOverflow): string => v,
  };
  const [localContextOverflow, setLocalContextOverflow] = usePersistentState<LocalContextOverflow>(`${APP_ID}_localContextOverflow`, DEFAULT_LOCAL_CONTEXT_OVERFLOW, contextOverflowCodec);
  // Which GPU the engine is pinned to, by device name; 'auto' lets the policy pick (see engineDevice.cjs).
  const [localGpuDevice, setLocalGpuDevice] = usePersistentState<string>(`${APP_ID}_localGpuDevice`, DEFAULT_LOCAL_GPU_DEVICE, stringCodec);
  // Which llama-server build the engine runs: Auto, Vulkan or CUDA (see electron/engineBackend.cjs).
  const engineBackendCodec = {
    parse: (r: string): LocalEngineBackend => (LOCAL_ENGINE_BACKENDS.includes(r as LocalEngineBackend) ? (r as LocalEngineBackend) : DEFAULT_LOCAL_ENGINE_BACKEND),
    serialize: (v: LocalEngineBackend): string => v,
  };
  const [localEngineBackend, setLocalEngineBackend] = usePersistentState<LocalEngineBackend>(`${APP_ID}_localEngineBackend`, DEFAULT_LOCAL_ENGINE_BACKEND, engineBackendCodec);
  // Whether a model loads itself — on engine start-up and after a download — or waits for the Load button.
  const [localAutoLoad, setLocalAutoLoad] = usePersistentState<boolean>(`${APP_ID}_localAutoLoad`, DEFAULT_LOCAL_AUTO_LOAD, boolCodec);
  // Whether settings panels reveal their extra advanced rows (persisted; simple rows always show).
  const [advancedMode, setAdvancedMode] = usePersistentState<boolean>(`${APP_ID}_advancedMode`, false, boolCodec);
  // Append a `/no_think` directive to requests so reasoning models skip their scratchpad (faster).
  const [disableThinking, setDisableThinking] = usePersistentState<boolean>(`${APP_ID}_disableThinking`, false, boolCodec);
  // The engine is the active endpoint — a property of the selection now, not a separate mode.
  const localModelActive = isTextEngineActive(textPresetStore);
  // Live engine state, so a request to the engine names the GGUF actually loaded rather than a nominal
  // placeholder — which is what a `/models` probe compares against.
  const engineState = useLocalLlmStatus();
  // Honor the desktop local engine's own cap when it's active; otherwise the active endpoint preset's cap.
  // (The shared Default fixes DEFAULT_MAX_TOKENS; user endpoints may omit theirs.)
  const activeMaxTokens = localModelActive ? localMaxTokens : maxOutputOverride.enabled ? maxTokens : undefined;

  // Generation sampling for the local model — sent while the local engine is active.
  const [genTemperature, setGenTemperature] = usePersistentState<number>(`${APP_ID}_genTemperature`, DEFAULT_GEN_TEMPERATURE, floatCodec);
  const [genTopP, setGenTopP] = usePersistentState<number>(`${APP_ID}_genTopP`, DEFAULT_GEN_TOP_P, floatCodec);
  const [genRepetitionPenalty, setGenRepetitionPenalty] = usePersistentState<number>(`${APP_ID}_genRepetitionPenalty`, DEFAULT_GEN_REPETITION_PENALTY, floatCodec);
  const [genTopK, setGenTopK] = usePersistentState<number>(`${APP_ID}_genTopK`, DEFAULT_GEN_TOP_K, intCodec);
  const [genMinP, setGenMinP] = usePersistentState<number>(`${APP_ID}_genMinP`, DEFAULT_GEN_MIN_P, floatCodec);

  // Per-prompt tuning (samplers/reasoning/verbatim) is preset-scoped — derived from the active preset and
  // set through it, below where `presetStore` is declared.

  // Context window: the engine uses the size the user loaded it at; anything else uses its detected/override
  // value, falling back to the built-in default.
  const contextWindow = localModelActive
    ? localContextSize
    : hostedActive
    ? hostedWindow
    : onUserEndpoint
    ? (contextWindowOverride ?? detectedContextWindow ?? DEFAULT_CONTEXT_WINDOW)
    : DEFAULT_CONTEXT_WINDOW;

  const detectReqRef = useRef(0);
  // The request id still matches after an unmount, so it alone cannot stop a late answer.
  const mountedRef = useMountedRef();
  /** Detects the active endpoint's window. Resolves true on an answer, false on none, null when superseded. */
  const detectActiveContext = useCallback(async (force: boolean): Promise<boolean | null> => {
    // Token this probe so a slow one for a since-abandoned endpoint can't overwrite a newer endpoint's
    // detected window: switching A→B fires a new probe (higher token), and A's late result is discarded.
    const reqId = ++detectReqRef.current;
    setDetectStatus('detecting');
    const detected = await fetchContextLength(activeEndpointUrl, activeApiToken, activeModelName);
    if (!mountedRef.current || reqId !== detectReqRef.current) return null;
    if (detected !== null) {
      rememberContext(activeContextSig, detected);
      if (force) setContextWindowOverride(null); // snap the field back to the detected value
      setDetectStatus('success');
      return true;
    }
    setDetectStatus(force ? 'error' : 'idle'); // auto-attempts fail quietly
    return false;
  }, [activeEndpointUrl, activeApiToken, activeModelName, activeContextSig, rememberContext, setContextWindowOverride, mountedRef]);
  const detectContextWindow = useCallback(async (force = false) => { await detectActiveContext(force); }, [detectActiveContext]);

  // Auto-detect on connect (custom endpoint only); debounced so editing the URL doesn't fire per keystroke.
  // A failed attempt retries on a doubling backoff, so a server started after the app is still found.
  useEffect(() => {
    if (!onUserEndpoint) return;
    let delay = PROBE_RETRY_MIN_MS;
    let id: ReturnType<typeof setTimeout>;
    let cancelled = false;
    const attempt = async () => {
      const ok = await detectActiveContext(false);
      if (ok !== false || cancelled) return;
      id = setTimeout(() => { void attempt(); }, delay);
      delay = nextProbeDelay(delay);
    };
    id = setTimeout(() => { void attempt(); }, 1000);
    return () => { cancelled = true; clearTimeout(id); };
  }, [onUserEndpoint, detectActiveContext]);

  // What each endpoint+model answered about its native reasoning, resolved once and remembered per
  // `endpoint|model` so flipping between endpoints (or swapping the model on one) doesn't re-detect. A missing
  // key means "nothing asked yet" — the UI falls back to the universally-accepted levels until an answer lands.
  // An entry may also be a bare effort list, which `parseReasoningCapability` loads as a record with those
  // levels. Bounded so heavy testers don't grow it without limit; the oldest entry is dropped past the cap.
  const REASONING_CACHE_CAP = 30;
  // Records key on the served model, so a swap behind `default` reads a fresh record.
  const servedVersion = useServedModelVersion();
  const activeServed = useMemo(
    () => servedModel(activeEndpointUrl, activeModelName, localModelActive),
    // servedVersion re-reads the store after a probe names another model.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- servedVersion re-reads the store after a probe names another model
    [activeEndpointUrl, activeModelName, localModelActive, servedVersion],
  );
  const reasoningCapabilitySig = endpointSignature(activeEndpointUrl, activeServed.id);
  const [reasoningCapabilityCache, setReasoningCapabilityCache] = usePersistentState<Record<string, ReasoningCapability>>(
    `${APP_ID}_reasoningSupport`, {}, {
      parse: (r) => {
        try {
          const o: unknown = JSON.parse(r);
          if (!o || typeof o !== 'object' || Array.isArray(o)) return {};
          const out: Record<string, ReasoningCapability> = {};
          for (const [sig, raw] of Object.entries(o as Record<string, unknown>)) {
            const record = parseReasoningCapability(raw);
            if (record) out[sig] = record;
          }
          return out;
        } catch { return {}; }
      },
      serialize: (v) => JSON.stringify(v),
    });
  // A signature with no probe answer yet has no record.
  const reasoningCapability = hostedActive
    ? hostedCapability
    : (reasoningCapabilityCache[reasoningCapabilitySig] as ReasoningCapability | undefined) ?? null;

  /** One record into the cache, dropping the oldest entry once the cache is over its cap. */
  const storeCapability = useCallback(
    (cache: Record<string, ReasoningCapability>, sig: string, record: ReasoningCapability) => {
      // A record the cache already holds keeps the cache, so no settings reader renders.
      if (cache[sig] && sameReasoningCapability(cache[sig], record)) return cache;
      const next = { ...cache, [sig]: record };
      const keys = Object.keys(next);
      if (keys.length > REASONING_CACHE_CAP) delete next[keys[0]];
      return next;
    }, []);

  // Aborts on unmount: a resolve still in flight stops, and a late answer writes no state.
  const unmountRef = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    unmountRef.current = controller;
    return () => controller.abort();
  }, []);

  /** Folds a fresh record onto whatever the cache held, so a source that just answered outranks it. */
  const cacheReasoningCapability = useCallback((sig: string, record: ReasoningCapability) => {
    if (unmountRef.current?.signal.aborted) return;
    setReasoningCapabilityCache((prev) => storeCapability(prev, sig, storedAfterResolve(prev[sig] ?? null, record)));
  }, [setReasoningCapabilityCache, storeCapability]);

  // Which endpoint-and-model pairs this session has already resolved. A resolve that answers nothing, or
  // answers only some questions, must not re-run on every render — the record it stores would otherwise
  // keep the effect's own dependency changing.
  const resolvedSignatures = useRef(new Set<string>());

  // What each endpoint-and-model pair's last answering reply showed. A ref, so recording one re-renders nothing.
  const reasoningObservationsRef = useRef<Record<string, ReasoningObservation>>({});
  // Re-runs the observation resolve with the latest render's values; set beside that resolve below.
  const resolveObservationRef = useRef<() => void>(() => {});

  /**
   * Records what one reply showed about its model's reasoning, keyed by the endpoint and model that answered.
   * Both shapes count: the stream's own reasoning field, and an inline think block in the content.
   */
  const noteReasoningReply = useCallback((
    target: { url: string; model: string },
    reasoningText: string,
    content: string,
    effort: ReasoningEffortField | null,
  ) => {
    const sig = endpointSignature(target.url, servedModel(target.url, target.model).id);
    const prior = reasoningObservationsRef.current[sig];
    const observation = observeReply(reasoningText, content, effort);
    const before = observationAnswer(prior);
    const answer = observationAnswer(observation);
    // A reply that settles nothing never erases one that did. A turn fires several calls at once and the
    // bookkeeping ones ship switched off, so the last reply in is routinely the least informative one.
    if (answer === null && before !== null) return;
    // A reply that first parts its reasoning out answers the budget question on a dialect that advertises
    // nothing, even where the reasons answer has not moved. An inline think block and a separate reasoning
    // field both read as reasoning, so without this the second kind never wakes the resolve.
    const proved = observation.sawSeparateReasoning && !prior?.sawSeparateReasoning;
    reasoningObservationsRef.current[sig] = observation;
    if (answer !== before || proved) resolveObservationRef.current();
  }, []);

  /** Records that an endpoint-and-model pair refused a JSON-schema response format, so its stat requests take the text pass. */
  const noteSchemaRejected = useCallback((target: { url: string; model: string }) => {
    if (unmountRef.current?.signal.aborted) return;
    const sig = endpointSignature(target.url, servedModel(target.url, target.model).id);
    setReasoningCapabilityCache((prev) => storeCapability(prev, sig, withSchemaRejected(prev[sig] ?? null)));
  }, [setReasoningCapabilityCache, storeCapability]);

  // The latest cache, for a resolve that reads it after an await.
  const capabilityCacheRef = useRef(reasoningCapabilityCache);
  capabilityCacheRef.current = reasoningCapabilityCache;
  // Bumped per signature by Recheck, so a resolve that started before it stores nothing.
  const capabilityGenerations = useRef(new Map<string, number>());

  /** Resolves a target's record under its served-model key, reading the served model first. `force` skips the needs check. */
  const resolveTargetCapability = useCallback(async (target: CapabilityTarget, force = false) => {
    const { url, apiToken, model, localEngine } = target;
    if (isHostedChatUrl(url)) return;
    if (!servedModelKnown(url, model, localEngine)) await probeTextEndpoint(url, apiToken, model);
    if (unmountRef.current?.signal.aborted) return;
    const served = servedModel(url, model, localEngine);
    const sig = endpointSignature(url, served.id);
    if (resolvedSignatures.current.has(sig)) return;
    const stored = capabilityCacheRef.current[sig] ?? null;
    if (!force && !reasoningNeedsResolve(stored) && !reasoningRereadsPerSession(stored, served.named)) return;
    resolvedSignatures.current.add(sig);
    const generation = capabilityGenerations.current.get(sig) ?? 0;
    const superseded = () => (capabilityGenerations.current.get(sig) ?? 0) !== generation;
    try {
      const record = await resolveReasoningCapability(
        { url, token: apiToken, model, served: served.id },
        fetch,
        { observation: reasoningObservationsRef.current[sig], stored, signal: unmountRef.current?.signal },
      );
      if (superseded()) return;
      // A resolve that answered nothing is not an answer. Release the signature so a server that was down
      // during the debounce is asked again, rather than staying unresolved for the rest of the session.
      if (!record) { resolvedSignatures.current.delete(sig); return; }
      cacheReasoningCapability(sig, record);
    } catch {
      if (!superseded()) resolvedSignatures.current.delete(sig);
    }
  }, [cacheReasoningCapability]);

  /** Reads the served model again, forgets everything known about it, and resolves it afresh. */
  const recheckCapability = useCallback(async (target?: CapabilityTarget) => {
    const t = target ?? { url: activeEndpointUrl, apiToken: activeApiToken, model: activeModelName, localEngine: localModelActive };
    // Formamorph AI's record is the hosted state's, so a recheck reads that again.
    if (isHostedChatUrl(t.url)) { await hostedSession.refresh(); return; }
    if (!t.localEngine) await probeTextEndpoint(t.url, t.apiToken, t.model);
    if (unmountRef.current?.signal.aborted) return;
    const served = servedModel(t.url, t.model, t.localEngine);
    const sig = endpointSignature(t.url, served.id);
    const without = (cache: Record<string, ReasoningCapability>) => {
      if (!(sig in cache)) return cache;
      const next = { ...cache };
      delete next[sig];
      return next;
    };
    capabilityGenerations.current.set(sig, (capabilityGenerations.current.get(sig) ?? 0) + 1);
    capabilityCacheRef.current = without(capabilityCacheRef.current);
    setReasoningCapabilityCache(without);
    delete reasoningObservationsRef.current[sig];
    resolvedSignatures.current.delete(sig);
    forgetCompletionProbe(t.url, served.id);
    await resolveTargetCapability(t, true);
  }, [activeEndpointUrl, activeApiToken, activeModelName, localModelActive, setReasoningCapabilityCache, resolveTargetCapability]);


  const [thinkingMode, setThinkingMode] = usePersistentState<ThinkingMode>(`${APP_ID}_thinkingMode`, 'off', {
    parse: (r) => (r === 'precall' || r === 'inline' || r === 'staged' ? r : 'off'),
    serialize: (v) => v,
  });
  // Same key as the plain-string form it replaces; the parser reads both, so the value migrates on first write.
  const [nativeReasoning, setNativeReasoning] = usePersistentState<ReasoningSetting>(`${APP_ID}_reasoningEffort`, DEFAULT_REASONING_SETTING, {
    parse: (r) => {
      let raw: unknown = r;
      try { raw = JSON.parse(r); } catch { /* a plain level string, read as-is */ }
      return parseReasoningSetting(raw) ?? DEFAULT_REASONING_SETTING;
    },
    serialize: (v) => JSON.stringify(v),
  });
  /** The request layer's view of the switch: the level while on, `none` while off. */
  const reasoningEffort: ReasoningEffort = resolveReasoningSetting(nativeReasoning);
  // The 15 editable prompt strings live in named presets (one localStorage key). Each keeps its original
  // context field + setter name; values derive from the active preset (Default = read-only shipped text),
  // and setters patch the active preset (a no-op under Default). See src/lib/promptPresets.ts.
  const [presetStore, setRawPresetStore] = usePersistentState<PromptPresetStore>(`${APP_ID}_promptPresets`, emptyStore, presetStoreCodec);
  // The player's own Tools, one list for every preset; each preset stores only which Tools it switches on.
  const [userTools, setUserTools] = usePersistentState<Tool[]>(`${APP_ID}_tools`, [], userToolsCodec);
  // The player's switches on built-in presets, whose prompt text stays read-only.
  const [builtinToolSwitches, setBuiltinToolSwitches] = usePersistentState<BuiltinToolSwitches>(`${APP_ID}_builtinPresetTools`, {}, builtinToolSwitchesCodec);
  // The player's Availability edits to catalog Tools, for every preset; the shipped definitions never change.
  const [catalogOverrides, setCatalogOverrides] = usePersistentState<CatalogToolOverrides>(`${APP_ID}_toolCatalogOverrides`, {}, catalogOverridesCodec);
  const catalogTools = useMemo(() => withCatalogOverrides(TOOL_CATALOG, catalogOverrides), [catalogOverrides]);
  // Every Tool a request can be offered, in list order: the catalog, then the player's own.
  const allTools = useMemo(() => [...catalogTools, ...userTools], [catalogTools, userTools]);

  // A world can be pinned to a preset for the duration of play (see lib/worldPromptPreset). GameViewer sets
  // this on load and clears it on unmount; it is session state, never persisted — the player's global
  // selection must survive a pinned world untouched. A pin naming a deleted preset resolves back to global.
  const [sessionPresetId, setSessionPresetId] = useState<string | null>(null);
  // Set by whoever opened the pinned world, so re-pinning from Settings is written back to that world.
  const persistPinRef = useRef<((id: string | null) => void) | null>(null);
  const beginSessionPreset = useCallback((presetId: string | null, persist?: (id: string | null) => void) => {
    setSessionPresetId(presetId);
    persistPinRef.current = persist ?? null;
  }, []);
  const endSessionPreset = useCallback(() => {
    setSessionPresetId(null);
    persistPinRef.current = null;
  }, []);
  const pinnedPresetId = resolvePinnedPreset(sessionPresetId ?? undefined, presetStore);
  /** The store as every reader below should see it: the pinned preset standing in as the active one. */
  const effectiveStore = useMemo(
    () => (pinnedPresetId ? { ...presetStore, activeId: pinnedPresetId } : presetStore),
    [presetStore, pinnedPresetId],
  );
  /**
   * Apply a preset-store operation against the *effective* preset, then put the real `activeId` back. The
   * ops key off `activeId`, so without the swap a pinned world's edits would land on the global preset —
   * and without the restore, the pin would be written into the global selection.
   */
  const setPresetStore = useCallback((fn: (s: PromptPresetStore) => PromptPresetStore) => {
    setRawPresetStore((s) => {
      const pinned = resolvePinnedPreset(sessionPresetId ?? undefined, s);
      if (!pinned) return fn(s);
      return { ...fn({ ...s, activeId: pinned }), activeId: s.activeId };
    });
  }, [setRawPresetStore, sessionPresetId]);
  /** `setPresetStore` for an edit to a preset's content, the active one unless `id` names another. A linked
   *  preset the edit changes is marked dirty. */
  const editPresetStore = useCallback((fn: (s: PromptPresetStore) => PromptPresetStore, id?: string) => {
    setPresetStore((s) => markEdited(s, fn(s), id ?? s.activeId, new Date().toISOString(), BUILTIN_VALUES[DEFAULT_PRESET_ID]));
  }, [setPresetStore]);

  const promptValues = useMemo(() => activeValues(effectiveStore, BUILTIN_VALUES), [effectiveStore]);
  const {
    systemPrompt, narrationUserPrompt, recapUserPrompt, rehydrateUserPrompt, oocDirectivePrompt, actionListPrompt, effectsPrompt, skillsMessagePrompt, inlinePlanPrompt, turnPlanPrompt, choicesPrompt, statUpdatesPrompt, locationChangePromptText, thinkingPrompt, thinkingUserPrompt, summaryPrompt,
    diaryPrompt, diaryUserPrompt, directorPrompt, directorUserPrompt, characterPrompt, characterUserPrompt, storyboardPrompt, storyboardUserPrompt,
    choicesUserPrompt, statUpdatesUserPrompt, locationChangeUserPrompt, moveCheckPrompt, moveCheckUserPrompt, narratedMovePrompt, narratedMoveUserPrompt, entityLocationPrompt, entityLocationUserPrompt, summaryUserPrompt, nowLinePrompt, timePassedPrompt, timePassedUserPrompt,
    openingTimePrompt, openingTimeUserPrompt, weatherPrompt, weatherUserPrompt, sceneTagsPrompt, sceneTagsUserPrompt, discoverEntityPrompt, discoverEntityUserPrompt,
    inventoryPrompt, inventoryUserPrompt, statPickPrompt, statPickUserPrompt, itemPickPrompt, itemPickUserPrompt,
    skillUsesPrompt, skillUsesUserPrompt, itemDescriptionPrompt, itemDescriptionUserPrompt,
    descriptionSummaryPrompt, playerDescriptionPrompt, aiDescriptionPrompt,
  } = promptValues;
  const setSystemPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'systemPrompt', v));
  const setNarrationUserPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'narrationUserPrompt', v));
  const setRecapUserPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'recapUserPrompt', v));
  const setRehydrateUserPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'rehydrateUserPrompt', v));
  const setOocDirectivePrompt = (v: string) => editPresetStore((s) => updateValue(s, 'oocDirectivePrompt', v));
  const setActionListPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'actionListPrompt', v));
  const setEffectsPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'effectsPrompt', v));
  const setSkillsMessagePrompt = (v: string) => editPresetStore((s) => updateValue(s, 'skillsMessagePrompt', v));
  const setInlinePlanPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'inlinePlanPrompt', v));
  const setTurnPlanPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'turnPlanPrompt', v));
  const setChoicesPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'choicesPrompt', v));
  const setStatUpdatesPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'statUpdatesPrompt', v));
  const setLocationChangePromptText = (v: string) => editPresetStore((s) => updateValue(s, 'locationChangePromptText', v));
  const setThinkingPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'thinkingPrompt', v));
  const setThinkingUserPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'thinkingUserPrompt', v));
  const setSummaryPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'summaryPrompt', v));
  const setDiaryPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'diaryPrompt', v));
  const setDiaryUserPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'diaryUserPrompt', v));
  const setDirectorPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'directorPrompt', v));
  const setDirectorUserPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'directorUserPrompt', v));
  const setCharacterPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'characterPrompt', v));
  const setCharacterUserPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'characterUserPrompt', v));
  const setStoryboardPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'storyboardPrompt', v));
  const setStoryboardUserPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'storyboardUserPrompt', v));
  const setChoicesUserPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'choicesUserPrompt', v));
  const setStatUpdatesUserPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'statUpdatesUserPrompt', v));
  const setStatPickPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'statPickPrompt', v));
  const setStatPickUserPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'statPickUserPrompt', v));
  const setLocationChangeUserPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'locationChangeUserPrompt', v));
  const setMoveCheckPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'moveCheckPrompt', v));
  const setMoveCheckUserPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'moveCheckUserPrompt', v));
  const setNarratedMovePrompt = (v: string) => editPresetStore((s) => updateValue(s, 'narratedMovePrompt', v));
  const setNarratedMoveUserPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'narratedMoveUserPrompt', v));
  const setEntityLocationPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'entityLocationPrompt', v));
  const setEntityLocationUserPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'entityLocationUserPrompt', v));
  const setSummaryUserPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'summaryUserPrompt', v));
  const setNowLinePrompt = (v: string) => editPresetStore((s) => updateValue(s, 'nowLinePrompt', v));
  const setTimePassedPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'timePassedPrompt', v));
  const setTimePassedUserPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'timePassedUserPrompt', v));
  const setOpeningTimePrompt = (v: string) => editPresetStore((s) => updateValue(s, 'openingTimePrompt', v));
  const setOpeningTimeUserPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'openingTimeUserPrompt', v));
  const setWeatherPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'weatherPrompt', v));
  const setWeatherUserPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'weatherUserPrompt', v));
  const setSceneTagsPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'sceneTagsPrompt', v));
  const setSceneTagsUserPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'sceneTagsUserPrompt', v));
  const setDiscoverEntityPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'discoverEntityPrompt', v));
  const setDiscoverEntityUserPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'discoverEntityUserPrompt', v));
  const setInventoryPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'inventoryPrompt', v));
  const setInventoryUserPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'inventoryUserPrompt', v));
  const setSkillUsesPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'skillUsesPrompt', v));
  const setSkillUsesUserPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'skillUsesUserPrompt', v));
  const setItemDescriptionPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'itemDescriptionPrompt', v));
  const setItemDescriptionUserPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'itemDescriptionUserPrompt', v));
  const setDescriptionSummaryPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'descriptionSummaryPrompt', v));
  const setPlayerDescriptionPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'playerDescriptionPrompt', v));
  const setAiDescriptionPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'aiDescriptionPrompt', v));
  const setItemPickPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'itemPickPrompt', v));
  const setItemPickUserPrompt = (v: string) => editPresetStore((s) => updateValue(s, 'itemPickUserPrompt', v));

  // Preset-scoped tuning derives from the active preset (built-ins → empty → defaults); setters patch the
  // active preset and no-op under a built-in, mirroring the text setters above.
  const promptSamplers = useMemo(() => activeSamplers(effectiveStore), [effectiveStore]);
  const promptReasoningSettings = useMemo(() => activeReasoning(effectiveStore), [effectiveStore]);
  /** Each stored prompt setting resolved for the request layer (`none` while switched off). */
  const promptReasoning = useMemo(
    () => Object.fromEntries(Object.entries(promptReasoningSettings).map(([k, s]) => [k, resolvePromptReasoningSetting(s)])) as Record<string, PromptReasoning>,
    [promptReasoningSettings],
  );
  const promptReasoningBudget = useMemo(() => activeReasoningBudget(effectiveStore), [effectiveStore]);
  const promptMaxOutput = useMemo(() => activeMaxOutput(effectiveStore), [effectiveStore]);
  const promptAttachments = useMemo(() => activeAttachments(effectiveStore), [effectiveStore]);
  const promptEndpoints = useMemo(() => activePromptEndpoints(effectiveStore), [effectiveStore]);
  const setPromptEndpoint = useCallback(
    (kind: AIRequestType, id: string | null) =>
      setPresetStore((s) => updatePromptEndpoints(s, (m) => setRoutedEndpoint(m, kind, id))),
    [setPresetStore],
  );

  // Reasoning is "engaged" only when the user has opted into it somewhere — a Thinking mode, a global native
  // effort, or a per-prompt positive level. When it isn't, the app sends no `reasoning_effort` at all (so a
  // plain endpoint like LM Studio isn't hit with fields it rejects, e.g. the aux prompts' `none`) and skips
  // the support probe entirely, matching the pre-reasoning behavior for the many users who never touch it.
  const reasoningEngaged = useMemo(
    () => isReasoningEngaged(thinkingMode, reasoningEffort, promptReasoning),
    [thinkingMode, reasoningEffort, promptReasoning],
  );

  // The Tools the active preset switches on (Settings → Tools).
  const enabledTools = useMemo(() => activeEnabledTools(effectiveStore, builtinToolSwitches), [effectiveStore, builtinToolSwitches]);
  // A prompt offers a Tool, so play needs the tools answer before it sends any.
  const toolsOffered = useMemo(
    () => allTools.some((tool) => enabledTools[tool.id] === true && tool.offeredTo.length > 0),
    [allTools, enabledTools],
  );

  // Resolves once reasoning is engaged or a prompt offers a Tool, when the record wants it or the served
  // model is unread. Debounced so editing the URL doesn't fire per keystroke.
  const activeServedKnown = servedModelKnown(activeEndpointUrl, activeModelName, localModelActive);
  useEffect(() => {
    if (!(reasoningEngaged || toolsOffered)) return;
    if (activeServedKnown && !reasoningNeedsResolve(reasoningCapability)
      && !reasoningRereadsPerSession(reasoningCapability, activeServed.named)) return;
    const id = setTimeout(() => {
      void resolveTargetCapability({
        url: activeEndpointUrl, apiToken: activeApiToken, model: activeModelName, localEngine: localModelActive,
      });
    }, 1200);
    return () => clearTimeout(id);
  }, [
    reasoningEngaged, toolsOffered, reasoningCapability, activeServedKnown, activeServed.named,
    activeEndpointUrl, activeApiToken, activeModelName, localModelActive, resolveTargetCapability,
  ]);

  // A reply that settled the reasons question re-runs the chain with that observation in hand, so the Native
  // Reasoning controls follow what the player can see happening without a reload. Once per signature and
  // answer, and only where a reply is allowed to correct the source that answered.
  // A reply calls the resolve directly rather than through state, so recording one renders no settings reader.
  const observedSignatures = useRef(new Set<string>());
  const stopObservationResolve = useRef<(() => void) | undefined>(undefined);
  const resolveObservation = (): (() => void) | undefined => {
    if (hostedActive || !reasoningEngaged) return undefined;
    const sig = reasoningCapabilitySig;
    const observation = reasoningObservationsRef.current[sig];
    const answer = observationAnswer(observation);
    // A reply that parted its reasoning out answers the budget question on a dialect that advertises
    // nothing, which `observationMayCorrect` says nothing about: that guard is about the reasons answer
    // alone. So such a reply gets its resolve even where an advertisement or the catalog already answered
    // reasons, and the key carries the proof so an earlier inline reply has not already spent it.
    const proves = observation?.sawSeparateReasoning === true && reasoningAwaitingProof(reasoningCapability);
    if (!proves && (answer === null || !observationMayCorrect(reasoningCapability))) return undefined;
    const key = `${sig}|${answer}|${observation?.sawSeparateReasoning ?? false}`;
    if (observedSignatures.current.has(key)) return undefined;
    observedSignatures.current.add(key);
    const controller = new AbortController();
    void resolveReasoningCapability(
      { url: activeEndpointUrl, token: activeApiToken, model: activeModelName, served: activeServed.id },
      fetch,
      { observation, stored: reasoningCapability, signal: controller.signal },
    ).then((record) => {
      if (record && !controller.signal.aborted) cacheReasoningCapability(sig, record);
    }).catch(() => { /* an unreachable endpoint surfaces as a request failure, not here */ });
    return () => controller.abort();
  };
  // A new run, from either path, aborts the one in flight.
  resolveObservationRef.current = () => {
    stopObservationResolve.current?.();
    stopObservationResolve.current = resolveObservation();
  };
  useEffect(() => {
    // The ref runs this render's resolve; these are what it reads.
    resolveObservationRef.current();
  }, [
    hostedActive, reasoningEngaged, reasoningCapabilitySig, reasoningCapability,
    activeEndpointUrl, activeApiToken, activeModelName, activeServed.id, cacheReasoningCapability,
  ]);
  useEffect(() => () => stopObservationResolve.current?.(), []);

  const verbatimMap = useMemo(() => activeVerbatim(effectiveStore), [effectiveStore]);
  const globalForSampler = useCallback(
    (sampler: PromptSampler) => (sampler === 'temperature' ? genTemperature : genRepetitionPenalty),
    [genTemperature, genRepetitionPenalty],
  );
  const setPromptSamplerCustom = useCallback((kind: AIRequestType, sampler: PromptSampler, custom: boolean) => {
    editPresetStore((s) => updateSamplers(s, (prev) => {
      // Seed the custom value with the built-in default so it always starts as a real number, never undefined.
      const value = prev[kind]?.[sampler]?.value ?? defaultPromptSampler(kind, sampler, globalForSampler(sampler), true)!;
      return { ...prev, [kind]: { ...prev[kind], [sampler]: { custom, value } } };
    }));
  }, [globalForSampler, editPresetStore]);
  const setPromptSamplerValue = useCallback((kind: AIRequestType, sampler: PromptSampler, value: number) => {
    editPresetStore((s) => updateSamplers(s, (prev) => ({
      ...prev,
      [kind]: { ...prev[kind], [sampler]: { custom: prev[kind]?.[sampler]?.custom ?? true, value } },
    })));
  }, [editPresetStore]);
  const setPromptReasoning = useCallback((kind: AIRequestType, value: PromptReasoningSetting) => {
    editPresetStore((s) => updateReasoning(s, kind, value));
  }, [editPresetStore]);
  const setPromptReasoningBudget = useCallback((kind: AIRequestType, value: number) => {
    editPresetStore((s) => updateReasoningBudget(s, kind, value));
  }, [editPresetStore]);
  // The custom value is seeded from the shipped cap, so switching the row on starts where Auto was.
  const setPromptMaxOutputCustom = useCallback((kind: AIRequestType, custom: boolean) => {
    if (!isMaxOutputKind(kind)) return;
    editPresetStore((s) => updateMaxOutput(s, (prev) => ({
      ...prev, [kind]: { custom, value: prev[kind]?.value ?? shippedMaxOutput(kind) },
    })));
  }, [editPresetStore]);
  const setPromptMaxOutputValue = useCallback((kind: AIRequestType, value: number) => {
    if (!isMaxOutputKind(kind)) return;
    editPresetStore((s) => updateMaxOutput(s, (prev) => ({
      ...prev, [kind]: { custom: prev[kind]?.custom ?? true, value: clampMaxOutput(value) },
    })));
  }, [editPresetStore]);

  const setPromptAttachments = useCallback((kind: AIRequestType, include: boolean) => {
    editPresetStore((s) => updateAttachments(s, (prev) => ({ ...prev, [kind]: include })));
  }, [editPresetStore]);

  const resetPromptOptions = useCallback((kind: AIRequestType, shown: ShownOptions) => {
    editPresetStore((s) => resetPromptOptionsOp(s, kind, shown));
  }, [editPresetStore]);

  // Preset management (Settings → Prompts selector).
  const activePresetId = effectiveStore.activeId;
  const activePresetIsBuiltIn = isBuiltInActive(effectiveStore);
  const activeSectionStyle = activeStyle(effectiveStore);
  // The stat pass's text fallback: a built-in preset's styled pair; null on a user preset, whose text goes as written.
  const statTextPrompts = useMemo(
    () => (activePresetIsBuiltIn ? builtinStatTextPrompts(activeSectionStyle) : null),
    [activePresetIsBuiltIn, activeSectionStyle],
  );
  const builtinPresets = BUILTIN_PRESETS.map(({ id, name }) => ({ id, name }));
  const promptPresets = presetStore.presets.map((p) => ({ id: p.id, name: p.name }));
  // While a world is pinned, choosing a preset re-pins that world rather than moving the global selection —
  // otherwise the selector would look dead, since the pin keeps winning. `persistPin` is registered by
  // GameViewer, which owns the world id the pin is stored under.
  const selectPreset = (id: string) => {
    if (pinnedPresetId) {
      setSessionPresetId(id);
      persistPinRef.current?.(id);
      return;
    }
    setRawPresetStore((s) => setActivePreset(s, id));
  };
  const createPreset = (action: typeof duplicatePresetOp, name: string) => {
    const id = randomUUID();
    setRawPresetStore((s) => {
      // While pinned, the action reads the preset actually running.
      const from = pinnedPresetId ? { ...s, activeId: pinnedPresetId } : s;
      const next = action(from, id, name, BUILTIN_VALUES, builtinToolSwitches);
      return pinnedPresetId ? { ...next, activeId: s.activeId } : next;
    });
    if (pinnedPresetId) {
      setSessionPresetId(id);
      persistPinRef.current?.(id);
    }
    return id;
  };
  const addPreset = (name: string) => createPreset(addDefaultPreset, name);
  const duplicatePreset = (name: string) => createPreset(duplicatePresetOp, name);
  // The name is the listing name, so a rename is an edit.
  const renamePreset = (id: string, name: string) => editPresetStore((s) => renamePresetOp(s, id, name), id);
  // Null under a built-in, which has no Overview; the setter no-ops there like the tuning setters.
  const presetOverview = useMemo(() => activeOverview(effectiveStore), [effectiveStore]);
  const setPresetOverview = useCallback(
    (patch: Partial<PresetOverview>) => editPresetStore((s) => updateOverview(s, patch)),
    [editPresetStore],
  );
  // Tool setters (Settings → Tools). A built-in preset's switch lands in its own store; a deleted Tool leaves every preset.
  // A catalog Tool saves only its Availability, as a global override.
  const saveTool = useCallback((tool: Tool) => {
    if (isCatalogToolId(tool.id)) setCatalogOverrides((o) => saveCatalogOverride(o, tool));
    else setUserTools((ts) => saveUserTool(ts, tool));
  }, [setCatalogOverrides, setUserTools]);
  const deleteTool = useCallback((id: string) => {
    setUserTools((ts) => deleteUserTool(ts, id));
    setRawPresetStore((s) => dropToolEverywhere(s, id));
    setBuiltinToolSwitches((m) => dropToolFromBuiltins(m, id));
  }, [setUserTools, setRawPresetStore, setBuiltinToolSwitches]);
  const activeBuiltin = activeBuiltinId(effectiveStore);
  const setToolEnabled = useCallback((id: string, on: boolean) => {
    if (activeBuiltin) setBuiltinToolSwitches((m) => setBuiltinToolEnabled(m, activeBuiltin, id, on));
    else editPresetStore((s) => setToolEnabledOp(s, id, on));
  }, [activeBuiltin, setBuiltinToolSwitches, editPresetStore]);
  const deletePreset = (id: string) => setPresetStore((s) => deletePresetOp(s, id));
  const resetPreset = (id: string) => editPresetStore((s) => {
    const style = s.presets.find((p) => p.id === id)?.style ?? 'markdown';
    return resetPresetOp(s, id, buildStyledValues(PROMPT_TEXT_DEFAULTS, style));
  }, id);
  const linkPresetToListing = useCallback(
    (id: string, listingId: string, sourceUpdatedAt?: string, author?: { id?: string; name?: string }) =>
      setRawPresetStore((s) => linkPreset(s, id, {
        sourceId: listingId,
        ...(sourceUpdatedAt ? { sourceUpdatedAt } : {}),
        ...(author?.id ? { sourceAuthorId: author.id } : {}),
        ...(author?.name ? { sourceAuthorName: author.name } : {}),
      })),
    [setRawPresetStore],
  );
  // Share (export/import). Export materializes the selected preset (built-ins → concrete text, empty tuning);
  // import adds a new preset or overwrites one by id, optionally including the shared tuning.
  const activePresetName = BUILTIN_PRESETS.find((b) => b.id === effectiveStore.activeId)?.name
    ?? effectiveStore.presets.find((p) => p.id === effectiveStore.activeId)?.name ?? i18n.t(($) => $.shared.settingsStore.unnamedPreset);
  const exportActivePreset = (appVersion: string): SharedPreset =>
    buildSharedPreset({
      ...activePresetFields(effectiveStore, BUILTIN_VALUES, builtinToolSwitches) as ImportedPreset,
      name: activePresetName,
      tools: userTools,
    }, appVersion);
  // Plans against a ref so two imports before a re-render see each other's additions.
  const latestUserTools = useRef(userTools);
  latestUserTools.current = userTools;
  const mergeImportedTools = useCallback((imported: ImportedPreset): { preset: ImportedPreset; scriptToolAdded: boolean } => {
    const plan = planPresetTools(latestUserTools.current, imported.tools ?? [], randomUUID);
    if (plan.added.length) {
      latestUserTools.current = [...latestUserTools.current, ...plan.added];
      setUserTools((ts) => plan.added.reduce((held, tool) => saveUserTool(held, tool), ts));
    }
    const enabled = { ...imported.enabledTools, ...plan.enabled };
    return { preset: { ...imported, ...(Object.keys(enabled).length ? { enabledTools: enabled } : {}) }, scriptToolAdded: plan.hasScript };
  }, [setUserTools]);
  const importPreset = (imported: ImportedPreset, opts: { includeTuning: boolean; name: string; overwriteId?: string }): string => {
    const content = importedPresetContent(mergeImportedTools(imported).preset, opts.name);
    const { includeTuning, overwriteId } = opts;
    if (overwriteId) { setRawPresetStore((s) => replacePreset(s, overwriteId, content, includeTuning)); return overwriteId; }
    const id = randomUUID();
    setPresetStore((s) => addFullPreset(s, id, includeTuning ? content : withoutTuning(content)));
    return id;
  };
  /**
   * Store a community listing's preset under `id`, adding it or replacing the held copy in place so world and
   * folder pins keep resolving. Tuning always comes along, missing prompt keys take the defaults, and a blank
   * Author credits the uploader. The selection is left alone. Embedded Tools merge as on a file import.
   */
  const storeDownloadedPreset = useCallback(
    (id: string, imported: ImportedPreset, link: PresetDownloadLink, name: string): { scriptToolAdded: boolean } => {
      const overview = imported.overview ?? EMPTY_OVERVIEW;
      const uploader = link.sourceAuthorName?.trim() ?? '';
      const author = overview.author.trim() ? overview.author : uploader;
      const { preset, scriptToolAdded } = mergeImportedTools(imported);
      const content: PresetFields = {
        ...importedPresetContent(preset, name),
        ...(imported.overview || author ? { overview: { ...overview, author } } : {}),
        ...link,
      };
      // Raw, not pin-aware: the store op never touches the selection, and a download is not an edit.
      setRawPresetStore((s) => putDownloadedPreset(s, id, content));
      return { scriptToolAdded };
    },
    [mergeImportedTools, setRawPresetStore],
  );
  // Whether each optional per-turn request is sent (replaces the legacy "type DISABLED" body hack).
  const [choicesEnabled, setChoicesEnabled] = usePersistentState<boolean>(`${APP_ID}_choicesEnabled`, true, boolCodec);
  // The hard-coded "continue" pseudo-choice offered under the generated ones (no AI request of its own).
  // Parsing accepts the boolean this setting shipped as, so an existing preference carries over.
  const continueChoiceCodec = {
    parse: (r: string): ContinueChoiceMode => {
      if (r === 'true') return 'on';
      if (r === 'false') return 'off';
      return CONTINUE_CHOICE_MODES.some((m) => m.value === r) ? (r as ContinueChoiceMode) : DEFAULT_CONTINUE_CHOICE;
    },
    serialize: (v: ContinueChoiceMode): string => v,
  };
  const [continueChoiceMode, setContinueChoiceMode] = usePersistentState<ContinueChoiceMode>(`${APP_ID}_continueChoiceEnabled`, DEFAULT_CONTINUE_CHOICE, continueChoiceCodec);
  const narrationLayoutCodec = {
    parse: (r: string): NarrationLayout => (NARRATION_LAYOUTS.some((l) => l.value === r) ? (r as NarrationLayout) : DEFAULT_NARRATION_LAYOUT),
    serialize: (v: NarrationLayout): string => v,
  };
  const [narrationLayout, setNarrationLayout] = usePersistentState<NarrationLayout>(`${APP_ID}_narrationLayout`, DEFAULT_NARRATION_LAYOUT, narrationLayoutCodec);
  const [statUpdatesEnabled, setStatUpdatesEnabled] = usePersistentState<boolean>(`${APP_ID}_statUpdatesEnabled`, true, boolCodec);
  const [locationChangeEnabled, setLocationChangeEnabled] = usePersistentState<boolean>(`${APP_ID}_locationChangeEnabled`, true, boolCodec);
  // When on, a detected in-scope move is applied immediately instead of prompting a "Move to X?" confirmation.
  const [locationAutoApply, setLocationAutoApply] = usePersistentState<boolean>(`${APP_ID}_locationAutoApply`, false, boolCodec);
  // Off stops only the entity location requests; the authors' movement rules and the followers still hold.
  const [entityMovement, setEntityMovement] = usePersistentState<boolean>(`${APP_ID}_entityMovement`, true, boolCodec);
  // Staged thinking: cap how many characters the director casts (each gets its own sequential pass). When off,
  // the cast is unbounded. Drives both the hard cap (matchCastToEntities) and the <ACTIVE CHARACTER GUIDANCE> chip.
  const [limitActiveCharacters, setLimitActiveCharacters] = usePersistentState<boolean>(`${APP_ID}_limitActiveCharacters`, true, boolCodec);
  const [activeCharacterLimit, setActiveCharacterLimit] = usePersistentState<number>(`${APP_ID}_activeCharacterLimit`, 5, intCodec);
  // How many recent turns each prompt receives verbatim (the digest-banding floor). Only Narration and
  // Thinking consume history today; the rest are stored for when those prompts gain history.
  const narrationVerbatimTurns = verbatimMap.narration ?? SHIPPED_VERBATIM_TURNS.narration;
  const thinkingVerbatimTurns = verbatimMap.thinking ?? SHIPPED_VERBATIM_TURNS.thinking;
  const choicesVerbatimTurns = verbatimMap.choices ?? SHIPPED_VERBATIM_TURNS.choices;
  const statUpdatesVerbatimTurns = verbatimMap.statUpdates ?? SHIPPED_VERBATIM_TURNS.statUpdates;
  const locationChangeVerbatimTurns = verbatimMap.locationChange ?? SHIPPED_VERBATIM_TURNS.locationChange;
  const summaryVerbatimTurns = verbatimMap.summary ?? SHIPPED_VERBATIM_TURNS.summary;
  const setNarrationVerbatimTurns = (n: number) => editPresetStore((s) => updateVerbatim(s, 'narration', n));
  const setThinkingVerbatimTurns = (n: number) => editPresetStore((s) => updateVerbatim(s, 'thinking', n));
  const setChoicesVerbatimTurns = (n: number) => editPresetStore((s) => updateVerbatim(s, 'choices', n));
  const setStatUpdatesVerbatimTurns = (n: number) => editPresetStore((s) => updateVerbatim(s, 'statUpdates', n));
  const setLocationChangeVerbatimTurns = (n: number) => editPresetStore((s) => updateVerbatim(s, 'locationChange', n));
  const setSummaryVerbatimTurns = (n: number) => editPresetStore((s) => updateVerbatim(s, 'summary', n));
  // Hide every "Generate with AI" image affordance app-wide. Global (not per-preset) so the user can turn
  // image generation off entirely without losing their endpoint configs.
  const [imageGenDisabled, setImageGenDisabled] = usePersistentState<boolean>(`${APP_ID}_imageGenDisabled`, false, boolCodec);
  // Generate a scene image for every turn automatically. Off by default: the image renders after the turn's
  // text is finished and blocks the next action while it runs (one GPU, and a diffusion pass alongside the
  // language model spills it to CPU), so it is a deliberate opt-in rather than a default cost.
  const [sceneImageAuto, setSceneImageAuto] = usePersistentState<boolean>(`${APP_ID}_sceneImageAuto`, DEFAULT_SCENE_IMAGE_AUTO, boolCodec);
  // Image generation config (Settings → Endpoints → Image). Lives in named, freely-editable presets so
  // the user can keep several image-server configs. The active preset's values back the fields below; the
  // public getter/setter names are unchanged so consumers (GenerateImageButton) don't care about presets.
  const initialImageStore = useRef<ImageEndpointPresetStore | null>(null);
  if (!initialImageStore.current) initialImageStore.current = seedImagePresetStore();
  const [imagePresetStore, setImagePresetStore] = usePersistentState<ImageEndpointPresetStore>(
    `${APP_ID}_imageEndpointPresets`, initialImageStore.current, imageEndpointPresetCodec,
  );
  const imageValues = useMemo(() => imageEndpointActiveValues(imagePresetStore), [imagePresetStore]);
  const patchImage = <K extends ImageEndpointValueKey>(key: K) => (value: ImageEndpointValues[K]) =>
    setImagePresetStore((s) => imageUpdateValue(s, key, value));
  const {
    provider: imageProvider, endpoint: imageEndpoint, apiToken: imageApiToken, model: imageModel,
    positivePrompt: imagePositivePrompt, negativePrompt: imageNegativePrompt,
    portraitWidth: imagePortraitWidth, portraitHeight: imagePortraitHeight,
    landscapeWidth: imageLandscapeWidth, landscapeHeight: imageLandscapeHeight,
    steps: imageSteps, cfg: imageCfg, sampler: imageSampler, adetailer: imageAdetailer, cleanTags: imageCleanTags,
    workflow: imageWorkflow, invokeEncoder: imageInvokeEncoder, invokeVae: imageInvokeVae,
    invokeBoard: imageInvokeBoard, fileName: imageFileName,
  } = imageValues;
  useEffect(() => {
    setDesktopComfyEndpoint(imageProvider === 'comfyui' ? resolveImageEndpoint(imageProvider, imageEndpoint) : null);
  }, [imageProvider, imageEndpoint]);
  // Switching provider seeds that provider's own defaults the first time, so a NovelAI preset lands
  // inside its free-generation window without hand-tuning.
  const setImageProvider = (provider: ImageProviderId) => setImagePresetStore((s) => imageSetProvider(s, provider));
  const setImageEndpoint = patchImage('endpoint');
  const setImageApiToken = patchImage('apiToken');
  const setImageModel = patchImage('model');
  const setImagePositivePrompt = patchImage('positivePrompt');
  const setImageNegativePrompt = patchImage('negativePrompt');
  const setImagePortraitWidth = patchImage('portraitWidth');
  const setImagePortraitHeight = patchImage('portraitHeight');
  const setImageLandscapeWidth = patchImage('landscapeWidth');
  const setImageLandscapeHeight = patchImage('landscapeHeight');
  const setImageSteps = patchImage('steps');
  const setImageCfg = patchImage('cfg');
  const setImageSampler = patchImage('sampler');
  const setImageAdetailer = patchImage('adetailer');
  const setImageCleanTags = patchImage('cleanTags');
  const setImageWorkflow = patchImage('workflow');
  const setImageInvokeEncoder = patchImage('invokeEncoder');
  const setImageInvokeVae = patchImage('invokeVae');
  const setImageInvokeBoard = patchImage('invokeBoard');
  const setImageFileName = patchImage('fileName');
  // DEV-only: let preview verification set Image Gen values in one call (`window.__fmDev.setImage({...})`)
  // instead of driving Radix dropdowns by hand. Tree-shaken from prod via the import.meta.env.DEV guard.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    return registerDevHook('setImage', (partial: Partial<ImageEndpointValues>) => {
      setImagePresetStore((s) => (Object.entries(partial) as [ImageEndpointValueKey, ImageEndpointValues[ImageEndpointValueKey]][])
        // `provider` goes through the same seeding path the dropdown uses, so the hook lands the app in a
        // state the UI can actually produce.
        .reduce((acc, [key, value]) => (key === 'provider'
          ? imageSetProvider(acc, value as ImageProviderId)
          : imageUpdateValue(acc, key, value)), s));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- register the dev hook once; setImagePresetStore is stable
  }, []);
  // Preset management (Settings → Endpoints → Image selector). Every preset is editable, including Default.
  const imageEndpointPresets = imagePresetStore.presets.map((p) => ({ id: p.id, name: p.name }));
  const activeImageEndpointPresetId = imagePresetStore.activeId;
  const activeImageEndpointPresetName =
    imagePresetStore.presets.find((p) => p.id === imagePresetStore.activeId)?.name ?? i18n.t(($) => $.shared.settingsStore.defaultImagePreset);
  const selectImageEndpointPreset = (id: string) => setImagePresetStore((s) => imageSetActive(s, id));
  const addImageEndpointPreset = (name: string) => {
    const id = randomUUID();
    setImagePresetStore((s) => imageAddPreset(s, id, name, imageEndpointActiveValues(s)));
    return id;
  };
  const renameImageEndpointPreset = (id: string, name: string) => setImagePresetStore((s) => imageRenamePreset(s, id, name));
  const deleteImageEndpointPreset = (id: string) => setImagePresetStore((s) => imageDeletePreset(s, id));
  const resetImageEndpointPreset = (id: string) => setImagePresetStore((s) => imageResetPreset(s, id));

  // Preset management (Settings → Endpoints → Text selector). The immutable "Default" built-in is virtual
  // (never stored) and read-only; user presets are freely editable. Mirrors the prompt-preset UX.
  const builtinTextEndpointPresets = builtinTextPresets();
  const textEndpointPresets = textPresetStore.presets.map((p) => ({ id: p.id, name: p.name }));
  const activeTextEndpointPresetId = textPresetStore.activeId;
  const activeTextEndpointPresetIsBuiltIn = textIsBuiltInActive;
  const activeTextEndpointPresetName = textPresetName(textPresetStore, textPresetStore.activeId);
  const activeTextEndpointIsDemoAI = isDemoAI({
    endpointId: canonicalPresetId(textPresetStore, textPresetStore.activeId),
    endpoint: textValues.endpoint,
  });
  // Another AI than the Demo AI ends the wait for the player's own model. It runs after the commit, so the engine
  // stays wanted through a switch to it.
  const awaitsModel = useModelReturn() !== null;
  const { activeId } = textPresetStore;
  useEffect(() => { if (activeId !== DEFAULT_TEXT_PRESET_ID) endModelReturn(); }, [activeId]);
  /** Selects the Demo AI until `model` is ready. `stage` is how far that model came. */
  const playOnDemoAI = (model: LocalModelInfo, stage: ModelReturnStage) => {
    setTextPresetStore((s) => textSetActive(s, DEFAULT_TEXT_PRESET_ID));
    beginModelReturn(model, stage);
  };
  // Selecting Formamorph AI by hand records the preset it replaces, for the one-click switch back.
  const selectTextEndpointPreset = (id: string) => {
    // The Demo AI picked again is a choice to stay on it.
    if (id === DEFAULT_TEXT_PRESET_ID && textPresetStore.activeId === id) endModelReturn();
    if (isFormamorphAiId(id) && !isFormamorphAiId(textPresetStore.activeId)) {
      writeHostedDevice({ ...readHostedDevice(), previousPresetId: textPresetStore.activeId });
    }
    setTextPresetStore((s) => textSetActive(s, id));
  };
  /** Returns to the preset that was active before Formamorph AI; the fallback preset when that one is gone. */
  const switchBackFromHostedAi = () => {
    const previous = readHostedDevice().previousPresetId;
    const known = previous !== null && !isFormamorphAiId(previous)
      && (textPresetStore.presets.some((p) => p.id === previous) || builtinTextEndpointPresets.some((p) => p.id === previous));
    setTextPresetStore((s) => textSetActive(s, known ? previous : FALLBACK_TEXT_PRESET_ID));
  };
  /** A new preset copied from `source`, with its overrides off. `select` makes it the active preset. */
  const addTextEndpointPresetFrom = (name: string, source: (s: TextEndpointPresetStore) => TextEndpointValues, select: boolean) => {
    const id = randomUUID();
    setTextPresetStore((s) => {
      const values = source(s);
      return textAddPreset(s, id, name, {
        ...values,
        maxOutputOverride: { ...values.maxOutputOverride, enabled: false },
        samplerOverrides: Object.fromEntries(
          Object.entries(values.samplerOverrides).map(([sampler, override]) => [sampler, { ...override, enabled: false }]),
        ) as typeof values.samplerOverrides,
      }, { select });
    });
    return id;
  };
  /** Add a copy of the active preset and select it. */
  const addTextEndpointPreset = (name: string) => addTextEndpointPresetFrom(name, textActiveValues, true);
  /** Add a copy of the preset `from` names. The active preset stays. */
  const copyTextEndpointPreset = (name: string, from: string) => addTextEndpointPresetFrom(name, (s) => textValuesForId(s, from), false);
  /** The values of the preset `id` names, active or not. */
  const textEndpointValuesFor = useCallback((id: string) => textValuesForId(textPresetStore, id), [textPresetStore]);
  /** Change the preset `id` names, active or not. Built-ins keep their connection fields. */
  const editTextEndpointPreset = useCallback(
    (id: string, change: (values: TextEndpointValues) => Partial<TextEndpointValues>) => setTextPresetStore((s) => textEditPreset(s, id, change)),
    [setTextPresetStore],
  );
  const renameTextEndpointPreset = (id: string, name: string) => setTextPresetStore((s) => textRenamePreset(s, id, name));
  // Routes naming the deleted preset are left alone rather than swept out of every prompt preset: a ghost id
  // already resolves as Use Active Endpoint wherever it's read, and ids are UUIDs, so none is ever recycled.
  const deleteTextEndpointPreset = (id: string) => setTextPresetStore((s) => textDeletePreset(s, id));
  const resetTextEndpointPreset = (id: string) => setTextPresetStore((s) => textResetPreset(s, id));

  // Per-prompt endpoint routing, scoped to the active prompt preset (declared below) like the samplers and
  // reasoning overrides. A kind with no entry follows the active endpoint, which is how every prompt behaved
  // before routing existed — and a built-in prompt preset carries none, so its prompts all follow.
  // Deliberately excluded from preset sharing: it names endpoint presets, whose ids mean nothing elsewhere.

  // A routed endpoint's window is probed lazily on first use; a miss retries on a backoff, never per render.
  const routedContextProbe = useRef(new ProbeBackoff());
  // Signatures whose reasoning support was already resolved this session, so a miss fires one resolve.
  const routedProbedRef = useRef<Set<string>>(new Set());

  /**
   * Everything one prompt kind needs to build its request. An unpinned kind returns exactly the active
   * endpoint state, so the pre-routing path is untouched; a pinned one resolves its preset and looks up
   * that target's cached capabilities, kicking off a probe the first time a signature is unknown.
   */
  const activeEndpointState = useMemo(() => ({
    activeId: textPresetStore.activeId,
    values: textValues, isBuiltIn: textIsBuiltInActive, localEngine: localModelActive,
    maxTokens: activeMaxTokens, engineMaxTokens: localMaxTokens, engineModelId: engineState.modelId ?? '',
    hosted: hostedTarget,
  }), [textPresetStore.activeId, textValues, textIsBuiltInActive, localModelActive, activeMaxTokens, localMaxTokens, engineState.modelId, hostedTarget]);

  // Whether any prompt can send to Formamorph AI. HostedAiStateSync reads the state behind the age gate.
  const hostedInUse = hostedActive || Object.values(promptEndpoints).some((id) => id !== undefined && isFormamorphAiId(id));
  const refreshHostedState = useCallback(() => hostedSession.refresh(), []);

  /** The routing step alone: which preset a kind resolves to and its display name. No probes. */
  const routeForKind = useCallback((kind: AIRequestType, routes?: readonly string[]) => {
    const map = routes ? routeMap(kind, routes, textPresetStore) : promptEndpoints;
    const resolved = resolvePromptEndpoint(kind, map, textPresetStore, activeEndpointState);
    const presetName = resolved.presetId === null
      ? activeTextEndpointPresetName
      : textPresetName(textPresetStore, resolved.presetId);
    return { resolved, presetName };
  }, [promptEndpoints, textPresetStore, activeEndpointState, activeTextEndpointPresetName]);

  /** The preset name and model a kind sends to, safe to read during render. */
  const describeEndpointForKind = useCallback((kind: AIRequestType, routes?: readonly string[]) => {
    const { resolved, presetName } = routeForKind(kind, routes);
    return { presetName, model: resolved.model };
  }, [routeForKind]);

  const resolveEndpointForKind = useCallback((kind: AIRequestType, routes?: readonly string[]): ResolvedPromptEndpoint & {
    /** Chat-completions URL, normalized the same way the active endpoint is. */
    url: string;
    /** Display name of the preset this resolved to, whether pinned or followed. */
    presetName: string;
    contextWindow: number;
    reasoning: ReasoningCapability;
  } => {
    const { resolved, presetName } = routeForKind(kind, routes);
    const url = normalizeEndpointUrl(resolved.endpoint);
    // The bundled engine always takes a token budget and always spells it its own way, whatever detection
    // says about the rest of the record it shares with the active endpoint.
    const withEngineBudget = (record: ReasoningCapability | null): ReasoningCapability => {
      const base = record ?? UNKNOWN_REASONING_CAPABILITY;
      if (!resolved.localEngine) return base;
      return {
        ...base,
        budget: true,
        dialect: 'engine',
        sources: { ...base.sources, budget: 'engine', dialect: 'engine' },
      };
    };
    if (resolved.presetId === null) {
      return { ...resolved, url, presetName, contextWindow, reasoning: withEngineBudget(reasoningCapability) };
    }
    // Formamorph AI is never probed: the hosted state holds its window and capabilities.
    if (resolved.hosted) return { ...resolved, url, presetName, contextWindow: hostedWindow, reasoning: hostedCapability };
    const sig = endpointSignature(url, resolved.model);
    // Probe a routed target's real window. Fire-and-forget: this turn uses the preset's override (or the
    // shipped default) and the detected value applies from the next request on. The active endpoint's own
    // detect effect covers its signature.
    if (!resolved.localEngine && contextCache[sig] === undefined && sig !== activeContextSig
      && routedContextProbe.current.begin(sig, Date.now())) {
      void fetchContextLength(url, resolved.apiToken, resolved.model).then((detected) => {
        routedContextProbe.current.end(sig, detected !== null, Date.now());
        if (detected === null || unmountRef.current?.signal.aborted) return;
        rememberContext(sig, detected);
      });
    }
    // Resolve a routed target's capability record once per served-model signature.
    const capabilitySig = endpointSignature(url, servedModel(url, resolved.model, resolved.localEngine).id);
    if (!routedProbedRef.current.has(capabilitySig)) {
      routedProbedRef.current.add(capabilitySig);
      void resolveTargetCapability({ url, apiToken: resolved.apiToken, model: resolved.model, localEngine: resolved.localEngine });
    }
    return {
      ...resolved,
      url,
      presetName,
      // A manual override on the preset always beats the probe; the local engine uses its own window.
      contextWindow: resolved.localEngine
        ? localContextSize
        : resolved.contextWindowOverride ?? contextCache[sig] ?? DEFAULT_CONTEXT_WINDOW,
      reasoning: withEngineBudget(reasoningCapabilityCache[capabilitySig] ?? null),
    };
    // servedVersion re-reads the store after a probe names another model.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- servedVersion re-reads the store after a probe names another model
  }, [
    routeForKind, activeContextSig,
    contextWindow, reasoningCapability, contextCache, reasoningCapabilityCache, localContextSize,
    rememberContext, resolveTargetCapability, servedVersion, hostedWindow, hostedCapability,
  ]);

  /** The routed-cache signature of the preset `id` names. */
  const presetSignature = useCallback((id: string) => {
    const values = textValuesForId(textPresetStore, id);
    return { values, sig: endpointSignature(normalizeEndpointUrl(values.endpoint), values.model) };
  }, [textPresetStore]);
  /** The context window detected for a preset that is not the active one, or null. */
  const detectedContextWindowFor = useCallback(
    (id: string): number | null => contextCache[presetSignature(id).sig] ?? null,
    [contextCache, presetSignature],
  );
  /** Ask a preset that is not the active one for its context window, and remember the answer. */
  const detectContextWindowFor = useCallback(async (id: string): Promise<number | null> => {
    const { values, sig } = presetSignature(id);
    if (isHostedChatUrl(values.endpoint)) return null;
    const detected = await fetchContextLength(normalizeEndpointUrl(values.endpoint), values.apiToken, values.model);
    if (detected !== null && !unmountRef.current?.signal.aborted) rememberContext(sig, detected);
    return detected;
  }, [presetSignature, rememberContext]);

  // Engine claims from outside the prompt presets: Formaquestion's routes.
  const [engineClaims, setEngineClaims] = useState<ReadonlySet<string>>(() => new Set());
  /** Mark the bundled engine as wanted, or not, for one owner. */
  const claimEngine = useCallback((owner: string, wanted: boolean) => setEngineClaims((current) => {
    if (current.has(owner) === wanted) return current;
    const next = new Set(current);
    if (wanted) next.add(owner);
    else next.delete(owner);
    return next;
  }), []);

  // The Demo AI notice follows the narration model; the routing of other kinds has no effect.
  const narrationEndpoint = useMemo(
    () => resolvePromptEndpoint('narration', promptEndpoints, textPresetStore, activeEndpointState),
    [promptEndpoints, textPresetStore, activeEndpointState],
  );
  const narrationIsDemoAI = isDemoAI(narrationEndpoint);
  const narrationIsBuiltInEngine = narrationEndpoint.localEngine;

  /**
   * Whether the bundled engine should be running: it's the active endpoint, some prompt is routed to it, or the
   * player waits for its model on the Demo AI.
   * The lifecycle used to key off the old mode flag alone, so a prompt pinned to the engine while the active
   * endpoint was elsewhere fired at a port the manager had deliberately stopped.
   */
  const engineWanted = isDesktop() && (
    localModelActive ||
    awaitsModel ||
    engineClaims.size > 0 ||
    Object.keys(promptEndpoints).some(
      (k) => routedPresetId(k as AIRequestType, promptEndpoints, textPresetStore) === BUILTIN_ENGINE_PRESET_ID,
    )
  );

  // User-editable prompt that turns a subject's description into booru tags (Settings → Endpoints → Tag Prompt).
  const [imageTagPrompt, setImageTagPrompt] = usePersistentState<string>(`${APP_ID}_imageTagPrompt`, DEFAULT_TAG_PROMPT, stringCodec);
  const [imageTagUserPrompt, setImageTagUserPrompt] = usePersistentState<string>(`${APP_ID}_imageTagUserPrompt`, DEFAULT_TAG_USER_PROMPT, stringCodec);

  const [vramHelperUrl, setVramHelperUrl] = usePersistentState<string>(`${APP_ID}_vramHelperUrl`, 'http://localhost:5179', stringCodec);

  // Preset color theme. Sets a `data-theme` attribute on <html> that swaps a full token set (see the
  // `[data-theme="…"]` blocks in index.css); the base `blue` theme lives in :root and needs no attribute.
  // The default is computed once (below), then usePersistentState only uses it when nothing is stored —
  // so it seeds a first-run default but never overrides a theme the user has picked.
  const initialThemeColor = useRef<ThemeColor | null>(null);
  if (initialThemeColor.current === null) initialThemeColor.current = computeDefaultThemeColor();
  const [themeColor, setThemeColor] = usePersistentState<ThemeColor>(`${APP_ID}_themeColor`, initialThemeColor.current, {
    parse: (r) => (THEME_COLORS.some((t) => t.value === r) ? (r as ThemeColor) : DEFAULT_THEME_COLOR),
    serialize: (v) => v,
  });
  useEffect(() => {
    const root = document.documentElement;
    if (themeColor === BASE_THEME_COLOR) root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', themeColor);
  }, [themeColor]);

  // App font. Sets the `--app-font` variable (consumed by index.css / Tailwind's font-sans); `system`
  // removes the override so the :root default (OS sans stack) applies. A webfont appends that same stack
  // as a glyph fallback so missing (e.g. non-Latin) characters still render.
  const [fontFamily, setFontFamily] = usePersistentState<FontChoice>(`${APP_ID}_fontFamily`, DEFAULT_FONT, {
    parse: (r) => (FONT_OPTIONS.some((f) => f.value === r) ? (r as FontChoice) : DEFAULT_FONT),
    serialize: (v) => v,
  });
  // Per-font tunings (the Customize dialog), keyed by font value. A font with no entry runs on its
  // shipped registry defaults, so this is empty until someone tunes something.
  const [fontTunings, setFontTunings] = usePersistentState<FontTuningMap>(`${APP_ID}_fontTunings`, DEFAULT_FONT_TUNINGS, fontTuningMapCodec);
  const appTuning = useMemo(() => resolveFontTuning(fontFamily, fontTunings), [fontFamily, fontTunings]);
  /** Commit one font's tunings (what the Customize dialog's Save does). */
  const setFontTuning = useCallback((font: FontChoice, tuning: FontTuning) => {
    setFontTunings((prev) => withFontTuning(prev, font, tuning));
  }, [setFontTunings]);

  useEffect(() => {
    const root = document.documentElement;
    const stack = FONT_OPTIONS.find((f) => f.value === fontFamily)?.stack;
    let cancelled = false;
    const apply = () => {
      if (cancelled) return;
      if (!stack) root.style.removeProperty('--app-font');
      else root.style.setProperty('--app-font', `${stack}, ${SYSTEM_FONT_STACK}`);
      // Per-font x-height target (e.g. monospace reads oversized at the shared default), scaled by the
      // font's own tuning — riding the normalization leaves layout spacing untouched.
      root.style.setProperty('font-size-adjust', String(fontSizeAdjust(fontFamily) * appTuning.scale));
    };
    // Preload the webfont first so it applies already-adjusted (avoids the natural-size flash on first pick).
    if (stack) preloadFont(stack).then(apply);
    else apply();
    return () => { cancelled = true; };
  }, [fontFamily, appTuning.scale]);

  // Narration (Accessibility): a separate font for the story reading pane (`global` = inherit the app
  // font) plus reading scale + line-height. Applied to `.narration-text` via CSS variables in index.css.
  const [narrationFont, setNarrationFont] = usePersistentState<NarrationFont>(`${APP_ID}_narrationFont`, DEFAULT_NARRATION_FONT, {
    parse: (r) => (NARRATION_FONT_OPTIONS.some((f) => f.value === r) ? (r as NarrationFont) : DEFAULT_NARRATION_FONT),
    serialize: (v) => v,
  });
  // `global` ⇒ the narration pane runs on the app font's tunings, so one tuning job covers both selectors.
  const narrationTuningFont = narrationFont === 'global' ? fontFamily : narrationFont;
  const narrationTuning = useMemo(() => resolveFontTuning(narrationTuningFont, fontTunings), [narrationTuningFont, fontTunings]);
  const [narrationScale, setNarrationScale] = usePersistentState<number>(`${APP_ID}_narrationScale`, DEFAULT_NARRATION_SCALE, floatCodec);
  const [narrationLineHeight, setNarrationLineHeight] = usePersistentState<number>(`${APP_ID}_narrationLineHeight`, DEFAULT_NARRATION_LINE_HEIGHT, floatCodec);
  useEffect(() => {
    const root = document.documentElement;
    // Scale + line-height apply immediately (slider changes shouldn't wait on a font load).
    root.style.setProperty('--narration-scale', String(narrationScale));
    root.style.setProperty('--narration-line-height', String(narrationLineHeight));
    const stack = fontStack(narrationFont); // '' for `global` ⇒ inherit --app-font
    let cancelled = false;
    const apply = () => {
      if (cancelled) return;
      if (!stack) root.style.removeProperty('--narration-font');
      else root.style.setProperty('--narration-font', `${stack}, ${SYSTEM_FONT_STACK}`);
      // `global` ⇒ inherit the app-wide target; a specific narration font uses its own (e.g. mono).
      if (narrationFont === 'global') root.style.removeProperty('--narration-fsa');
      else root.style.setProperty('--narration-fsa', String(fontSizeAdjust(narrationFont) * narrationTuning.scale));
    };
    if (stack) preloadFont(stack).then(apply);
    else apply();
    return () => { cancelled = true; };
  }, [narrationFont, narrationScale, narrationLineHeight, narrationTuning.scale]);

  // Quote Color: the dialogue span is always in the story text, so the root attribute is what paints it.
  // Off leaves the span with nothing to read and the narration reads as plain prose.
  const [quoteColor, setQuoteColor] = usePersistentState<boolean>(`${APP_ID}_quoteColor`, DEFAULT_QUOTE_COLOR, boolCodec);
  useEffect(() => {
    const root = document.documentElement;
    if (quoteColor) root.setAttribute('data-quote-color', '');
    else root.removeAttribute('data-quote-color');
  }, [quoteColor]);

  // Character Mentions: the on-device coreference model that links narration to the cast.
  const [characterMentions, setCharacterMentions] = usePersistentState<boolean>(`${APP_ID}_characterMentions`, DEFAULT_CHARACTER_MENTIONS, boolCodec);
  const characterMentionsModelCodec = useMemo(() => ({
    parse: (r: string): CharacterMentionsModel => (CHARACTER_MENTIONS_MODELS.includes(r as CharacterMentionsModel) ? (r as CharacterMentionsModel) : DEFAULT_CHARACTER_MENTIONS_MODEL),
    serialize: (v: CharacterMentionsModel): string => v,
  }), []);
  const [characterMentionsModel, setCharacterMentionsModel] = usePersistentState<CharacterMentionsModel>(`${APP_ID}_characterMentionsModel`, DEFAULT_CHARACTER_MENTIONS_MODEL, characterMentionsModelCodec);
  const [contributeCorrections, setContributeCorrections] = usePersistentState<string | null>(`${APP_ID}_contributeCorrections`, DEFAULT_CONTRIBUTE_CORRECTIONS, nullableIdCodec);

  // Quote Italic reads the same always-present span, through its own root attribute.
  const [quoteItalic, setQuoteItalic] = usePersistentState<boolean>(`${APP_ID}_quoteItalic`, DEFAULT_QUOTE_ITALIC, boolCodec);
  useEffect(() => {
    const root = document.documentElement;
    if (quoteItalic) root.setAttribute('data-quote-italic', '');
    else root.removeAttribute('data-quote-italic');
  }, [quoteItalic]);

  // A custom quote color per mode. The active mode's value overrides the theme token on the root; with
  // none set, the CSS falls back to `--dialogue`.
  const [quoteColorLight, setQuoteColorLight] = usePersistentState<string | null>(`${APP_ID}_quoteColorLight`, DEFAULT_QUOTE_COLOR_LIGHT, nullableHexCodec);
  const [quoteColorDark, setQuoteColorDark] = usePersistentState<string | null>(`${APP_ID}_quoteColorDark`, DEFAULT_QUOTE_COLOR_DARK, nullableHexCodec);
  const quoteColorMode = useRootSnapshot(readRootMode);
  const activeQuoteColor = quoteColorMode === 'dark' ? quoteColorDark : quoteColorLight;
  const setActiveQuoteColor = quoteColorMode === 'dark' ? setQuoteColorDark : setQuoteColorLight;
  useEffect(() => {
    const root = document.documentElement;
    if (activeQuoteColor) root.style.setProperty('--dialogue-custom', activeQuoteColor);
    else root.style.removeProperty('--dialogue-custom');
  }, [activeQuoteColor]);

  // Font tunings → CSS variables. The app-wide set comes from the global font; the narration pane carries
  // its own set (its font's, or the global font's when it inherits). The skew attribute gates a rule that
  // would otherwise make every italic run inline-block — see index.css.
  useEffect(() => {
    const root = document.documentElement;
    const vars = {
      ...fontTuningVars(fontFamily, appTuning, APP_TUNING_PREFIX),
      ...fontTuningVars(narrationTuningFont, narrationTuning, NARRATION_TUNING_PREFIX),
    };
    for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
    if (appTuning.italicSkew > 0 || narrationTuning.italicSkew > 0) root.setAttribute('data-italic-skew', '');
    else root.removeAttribute('data-italic-skew');
  }, [fontFamily, narrationTuningFont, appTuning, narrationTuning]);
  const [ttsVolume, setTtsVolume] = usePersistentState<number>(`${APP_ID}_ttsVolume`, 1, floatCodec);
  const [ttsSpeed, setTtsSpeed] = usePersistentState<number>(`${APP_ID}_ttsSpeed`, 1, floatCodec);
  const [ttsHighlight, setTtsHighlight] = usePersistentState<boolean>(`${APP_ID}_ttsHighlight`, true, boolCodec);

  // A pending "open Settings here" request. Deep-nested surfaces (the image generation dialog) can't reach
  // the modal — it's mounted by MainMenu/GameViewer — so they park a request here and the owning view acts
  // on it. Not persisted; the nonce makes a repeat request for the same tab fire again.
  const [settingsRequest, setSettingsRequest] = useState<SettingsOpenRequest | null>(null);
  const requestSettings = useCallback((tab: SettingsTabId, endpointTab?: string) => {
    setSettingsRequest({ tab, endpointTab, nonce: randomUUID() });
  }, []);
  const clearSettingsRequest = useCallback(() => setSettingsRequest(null), []);
  // A pending "open this surface" request. The view that can host it acts on it and clears it.
  const [surfaceRequest, setSurfaceRequest] = useState<SurfaceOpenRequest | null>(null);
  const requestSurface = useCallback((route: SurfaceRoute) => setSurfaceRequest({ ...route, nonce: randomUUID() }), []);
  useEffect(() => onOutsideSurfaceRequest(requestSurface), [requestSurface]);
  // DEV-only: send a Take Me There request without an answer (`window.__fmDev.requestSurface({ id, target })`).
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    return registerDevHook('requestSurface', requestSurface);
  }, [requestSurface]);
  // Clears only the request it names, so a newer one sent during a prompt survives the old one's answer.
  const clearSurfaceRequest = useCallback((nonce: string) => {
    setSurfaceRequest((current) => (current?.nonce === nonce ? null : current));
  }, []);

  const value = {
    settingsRequest,
    requestSettings,
    clearSettingsRequest,
    surfaceRequest,
    requestSurface,
    clearSurfaceRequest,
    bgmEnabled,
    setBgmEnabled,
    musicVolume,
    setMusicVolume,
    themeColor,
    setThemeColor,
    fontFamily,
    setFontFamily,
    fontTunings,
    setFontTuning,
    narrationFont,
    setNarrationFont,
    narrationScale,
    setNarrationScale,
    narrationLineHeight,
    setNarrationLineHeight,
    quoteColor,
    setQuoteColor,
    characterMentions,
    setCharacterMentions,
    characterMentionsModel,
    setCharacterMentionsModel,
    contributeCorrections,
    setContributeCorrections,
    quoteItalic,
    setQuoteItalic,
    quoteColorLight,
    setQuoteColorLight,
    quoteColorDark,
    setQuoteColorDark,
    quoteColorMode,
    activeQuoteColor,
    setActiveQuoteColor,
    language,
    setLanguage,
    paragraphLimit,
    setParagraphLimit,
    revealFade,
    setRevealFade,
    revealMove,
    setRevealMove,
    revealMoveDirection,
    setRevealMoveDirection,
    revealMoveDistance,
    setRevealMoveDistance,
    revealScale,
    setRevealScale,
    revealScaleMode,
    setRevealScaleMode,
    revealScaleDirection,
    setRevealScaleDirection,
    revealScaleAmount,
    setRevealScaleAmount,
    revealBlur,
    setRevealBlur,
    revealBlurAmount,
    setRevealBlurAmount,
    revealEasing,
    setRevealEasing,
    revealMinDuration,
    setRevealMinDuration,
    revealMinStagger,
    setRevealMinStagger,
    revealSpec,
    prefersReducedMotion,
    locationBackground,
    setLocationBackground,
    weatherBackground,
    setWeatherBackground,
    weatherForeground,
    setWeatherForeground,
    seasonalScenes,
    setSeasonalScenes,
    backgroundOverlay,
    setBackgroundOverlay,
    markdownOutput,
    setMarkdownOutput,
    stripLinksAndImages,
    setStripLinksAndImages,
    streamNarrationAudio,
    setStreamNarrationAudio,
    memoryDigests,
    setMemoryDigests,
    limitMemories,
    setLimitMemories,
    memoryLimit,
    setMemoryLimit,
    memoryPriority,
    setMemoryPriority,
    semanticLore,
    setSemanticLore,
    sceneRecall,
    setSceneRecall,
    limitDiaryEntries,
    setLimitDiaryEntries,
    diaryEntryLimit,
    setDiaryEntryLimit,
    diaryPriority,
    setDiaryPriority,
    timeContext,
    setTimeContext,
    aiClock,
    setAiClock,
    fixedTurnHours,
    setFixedTurnHours,
    concurrentTurnRequests,
    setConcurrentTurnRequests,
    imageAttachments,
    setImageAttachments,
    toolsEnabled,
    setToolsEnabled,
    autosaveEnabled,
    setAutosaveEnabled,
    autosaveSlots,
    setAutosaveSlots,
    autoBackupsKept,
    setAutoBackupsKept,
    editorAutoSave,
    setEditorAutoSave,
    dailySendEnabled,
    setDailySendEnabled,
    editorAutoSaveIdleSeconds,
    setEditorAutoSaveIdleSeconds,
    characterDiaries,
    setCharacterDiaries,
    describeCharacters,
    setDescribeCharacters,
    showSilentRequests,
    setShowReasoning,
    showReasoning,
    setShowSilentRequests,
    updateChannel,
    setUpdateChannel,
    endpointUrl,
    setEndpointUrl,
    apiToken,
    setApiToken,
    modelName,
    setModelName,
    maxTokens,
    setMaxTokens,
    maxOutputOverrideEnabled: maxOutputOverride.enabled,
    hostedMaxOutputCap: hostedTarget.cap,
    setMaxOutputOverrideEnabled,
    endpointSamplerOverrides: textValues.samplerOverrides,
    extraParams: textValues.extraParams,
    setExtraParams,
    setEndpointSamplerEnabled,
    setEndpointSamplerValue,
    disableEndpointOverride,
    localMaxTokens,
    setLocalMaxTokens,
    engineWanted,
    claimEngine,
    builtinTextEndpointPresets,
    textEndpointPresets,
    activeTextEndpointPresetId,
    activeTextEndpointPresetIsBuiltIn,
    activeTextEndpointPresetName,
    activeTextEndpointIsDemoAI,
    hostedAi: hostedSnapshot,
    hostedInUse,
    refreshHostedState,
    switchBackFromHostedAi,
    narrationIsDemoAI,
    narrationIsBuiltInEngine,
    selectTextEndpointPreset,
    playOnDemoAI,
    addTextEndpointPreset,
    copyTextEndpointPreset,
    renameTextEndpointPreset,
    deleteTextEndpointPreset,
    resetTextEndpointPreset,
    textEndpointValuesFor,
    editTextEndpointPreset,
    detectedContextWindowFor,
    detectContextWindowFor,
    activeEndpointUrl,
    activeApiToken,
    activeModelName,
    activeMaxTokens,
    contextWindow,
    contextWindowOverride,
    setContextWindowOverride,
    detectedContextWindow,
    detectStatus,
    detectContextWindow,
    localContextSize,
    setLocalContextSize,
    localGpuLayers,
    setLocalGpuLayers,
    localFlashAttention,
    setLocalFlashAttention,
    localParallelRequests,
    localUnifiedKvCache,
    setLocalUnifiedKvCache,
    localKCacheType,
    setLocalKCacheType,
    localVCacheType,
    setLocalVCacheType,
    localKvCacheInRam,
    setLocalKvCacheInRam,
    localContextOverflow,
    setLocalContextOverflow,
    setLocalParallelRequests,
    localGpuDevice,
    setLocalGpuDevice,
    localEngineBackend,
    setLocalEngineBackend,
    localAutoLoad,
    setLocalAutoLoad,
    advancedMode,
    setAdvancedMode,
    disableThinking,
    setDisableThinking,
    localModelActive,
    genTemperature,
    setGenTemperature,
    genTopP,
    setGenTopP,
    genRepetitionPenalty,
    setGenRepetitionPenalty,
    genTopK,
    setGenTopK,
    genMinP,
    setGenMinP,
    promptSamplers,
    setPromptSamplerCustom,
    setPromptSamplerValue,
    promptEndpoints,
    setPromptEndpoint,
    resolveEndpointForKind,
    describeEndpointForKind,
    systemPrompt,
    setSystemPrompt,
    narrationUserPrompt,
    setNarrationUserPrompt,
    recapUserPrompt,
    setRecapUserPrompt,
    rehydrateUserPrompt,
    setRehydrateUserPrompt,
    oocDirectivePrompt,
    setOocDirectivePrompt,
    actionListPrompt,
    setActionListPrompt,
    effectsPrompt,
    setEffectsPrompt,
    skillsMessagePrompt,
    setSkillsMessagePrompt,
    inlinePlanPrompt,
    setInlinePlanPrompt,
    turnPlanPrompt,
    setTurnPlanPrompt,
    choicesPrompt,
    setChoicesPrompt,
    statUpdatesPrompt,
    setStatUpdatesPrompt,
    locationChangePromptText,
    setLocationChangePromptText,
    choicesEnabled,
    setChoicesEnabled,
    continueChoiceMode,
    setContinueChoiceMode,
    narrationLayout,
    setNarrationLayout,
    statUpdatesEnabled,
    setStatUpdatesEnabled,
    locationChangeEnabled,
    setLocationChangeEnabled,
    locationAutoApply,
    setLocationAutoApply,
    entityMovement,
    setEntityMovement,
    limitActiveCharacters,
    setLimitActiveCharacters,
    activeCharacterLimit,
    setActiveCharacterLimit,
    narrationVerbatimTurns,
    setNarrationVerbatimTurns,
    thinkingVerbatimTurns,
    setThinkingVerbatimTurns,
    choicesVerbatimTurns,
    setChoicesVerbatimTurns,
    statUpdatesVerbatimTurns,
    setStatUpdatesVerbatimTurns,
    locationChangeVerbatimTurns,
    setLocationChangeVerbatimTurns,
    summaryVerbatimTurns,
    setSummaryVerbatimTurns,
    thinkingMode,
    setThinkingMode,
    reasoningEffort,
    nativeReasoning,
    setNativeReasoning,
    reasoningCapability,
    /** The real model the active record describes, or null where the server named none. */
    capabilityModelName: activeServed.fromServer ? activeServed.id : null,
    recheckCapability,
    reasoningEngaged,
    noteReasoningReply,
    noteSchemaRejected,
    promptReasoning,
    promptReasoningSettings,
    setPromptReasoning,
    promptReasoningBudget,
    setPromptReasoningBudget,
    promptMaxOutput,
    setPromptMaxOutputCustom,
    setPromptMaxOutputValue,
    promptAttachments,
    setPromptAttachments,
    resetPromptOptions,
    thinkingPrompt,
    setThinkingPrompt,
    thinkingUserPrompt,
    setThinkingUserPrompt,
    summaryPrompt,
    setSummaryPrompt,
    diaryPrompt,
    setDiaryPrompt,
    diaryUserPrompt,
    setDiaryUserPrompt,
    directorPrompt,
    setDirectorPrompt,
    directorUserPrompt,
    setDirectorUserPrompt,
    characterPrompt,
    setCharacterPrompt,
    characterUserPrompt,
    setCharacterUserPrompt,
    storyboardPrompt,
    setStoryboardPrompt,
    storyboardUserPrompt,
    setStoryboardUserPrompt,
    choicesUserPrompt,
    setChoicesUserPrompt,
    statUpdatesUserPrompt,
    setStatUpdatesUserPrompt,
    statPickPrompt,
    setStatPickPrompt,
    statPickUserPrompt,
    setStatPickUserPrompt,
    locationChangeUserPrompt,
    setLocationChangeUserPrompt,
    moveCheckPrompt,
    setMoveCheckPrompt,
    moveCheckUserPrompt,
    setMoveCheckUserPrompt,
    narratedMovePrompt,
    setNarratedMovePrompt,
    narratedMoveUserPrompt,
    setNarratedMoveUserPrompt,
    entityLocationPrompt,
    setEntityLocationPrompt,
    entityLocationUserPrompt,
    setEntityLocationUserPrompt,
    summaryUserPrompt,
    nowLinePrompt,
    setNowLinePrompt,
    timePassedPrompt,
    setTimePassedPrompt,
    timePassedUserPrompt,
    setTimePassedUserPrompt,
    openingTimePrompt,
    setOpeningTimePrompt,
    openingTimeUserPrompt,
    setOpeningTimeUserPrompt,
    weatherPrompt,
    setWeatherPrompt,
    weatherUserPrompt,
    setWeatherUserPrompt,
    sceneTagsPrompt,
    setSceneTagsPrompt,
    sceneTagsUserPrompt,
    setSceneTagsUserPrompt,
    discoverEntityPrompt,
    setDiscoverEntityPrompt,
    discoverEntityUserPrompt,
    setDiscoverEntityUserPrompt,
    inventoryPrompt,
    setInventoryPrompt,
    inventoryUserPrompt,
    setInventoryUserPrompt,
    skillUsesPrompt,
    setSkillUsesPrompt,
    skillUsesUserPrompt,
    setSkillUsesUserPrompt,
    itemDescriptionPrompt,
    setItemDescriptionPrompt,
    itemDescriptionUserPrompt,
    setItemDescriptionUserPrompt,
    descriptionSummaryPrompt,
    setDescriptionSummaryPrompt,
    playerDescriptionPrompt,
    setPlayerDescriptionPrompt,
    aiDescriptionPrompt,
    setAiDescriptionPrompt,
    itemPickPrompt,
    setItemPickPrompt,
    itemPickUserPrompt,
    setItemPickUserPrompt,
    setSummaryUserPrompt,
    promptPresets,
    builtinPresets,
    activePresetId,
    activePresetIsBuiltIn,
    activeSectionStyle,
    statTextPrompts,
    beginSessionPreset,
    endSessionPreset,
    /** True while the open world is pinned to a preset — Settings uses it to explain the selector's scope. */
    presetPinnedToWorld: pinnedPresetId !== null,
    selectPreset,
    addPreset,
    duplicatePreset,
    renamePreset,
    deletePreset,
    resetPreset,
    presetOverview,
    setPresetOverview,
    catalogTools,
    userTools,
    allTools,
    enabledTools,
    saveTool,
    deleteTool,
    setToolEnabled,
    exportActivePreset,
    linkPresetToListing,
    importPreset,
    storeDownloadedPreset,
    /** Every user preset with its community link, for the browser to find a listing's copy. */
    userPromptPresets: presetStore.presets,
    imageGenDisabled,
    setImageGenDisabled,
    sceneImageAuto,
    setSceneImageAuto,
    imageProvider,
    setImageProvider,
    imageEndpoint,
    setImageEndpoint,
    imageApiToken,
    setImageApiToken,
    imageModel,
    setImageModel,
    imagePositivePrompt,
    setImagePositivePrompt,
    imageNegativePrompt,
    setImageNegativePrompt,
    imagePortraitWidth,
    setImagePortraitWidth,
    imagePortraitHeight,
    setImagePortraitHeight,
    imageLandscapeWidth,
    setImageLandscapeWidth,
    imageLandscapeHeight,
    setImageLandscapeHeight,
    imageSteps,
    setImageSteps,
    imageCfg,
    setImageCfg,
    imageSampler,
    setImageSampler,
    imageAdetailer,
    setImageAdetailer,
    imageCleanTags,
    setImageCleanTags,
    imageWorkflow,
    setImageWorkflow,
    imageInvokeEncoder,
    setImageInvokeEncoder,
    imageInvokeVae,
    setImageInvokeVae,
    imageInvokeBoard,
    setImageInvokeBoard,
    imageEndpointPresets,
    activeImageEndpointPresetId,
    activeImageEndpointPresetName,
    selectImageEndpointPreset,
    addImageEndpointPreset,
    renameImageEndpointPreset,
    deleteImageEndpointPreset,
    resetImageEndpointPreset,
    imageTagPrompt,
    imageTagUserPrompt,
    setImageTagPrompt,
    setImageTagUserPrompt,
    imageFileName,
    setImageFileName,
    vramHelperUrl,
    setVramHelperUrl,
    ttsVolume,
    setTtsVolume,
    ttsSpeed,
    setTtsSpeed,
    ttsHighlight,
    setTtsHighlight
  };

  return value;
}

type SettingsContextValue = ReturnType<typeof useProvideSettings>;

const SettingsContext = createContext<SettingsContextValue | null>(null);

/** Access all user settings (persisted to localStorage) — endpoint/model/token config, prompt presets,
 *  image-gen presets, TTS, memory/diary toggles, thinking mode — plus their setters and derived active
 *  values. Throws if called outside a `SettingsProvider`. */
// eslint-disable-next-line react-refresh/only-export-components -- the hook ships beside its provider
export const useSettings = () => {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return context;
};

/** The settings, or null outside a `SettingsProvider`. */
// eslint-disable-next-line react-refresh/only-export-components -- the hook ships beside its provider
export const useSettingsOptional = (): SettingsContextValue | null => useContext(SettingsContext);

/** The passed source, else the live settings. A source lets a component run outside a `SettingsProvider`. */
// eslint-disable-next-line react-refresh/only-export-components -- the hook ships beside its provider
export function useSettingsSource<T>(source: T | undefined): T | SettingsContextValue {
  const context = useContext(SettingsContext);
  if (source) return source;
  if (!context) throw new Error('useSettingsSource needs a source or a SettingsProvider');
  return context;
}

/** Provides all persisted user settings (see `useSettings`); runs one-time localStorage migrations and
 *  seeds the prompt/image preset stores on first render. */
export const SettingsProvider = ({ children }: { children: ReactNode }) => {
  const value = useProvideSettings();

  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  );
};
