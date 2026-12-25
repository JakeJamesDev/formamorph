import { PROMPT_TEXT_KEYS, dropRetiredPrompts, hasOverviewContent, normalizeOverview, type PresetOverview, type PromptValues, type SectionStyle, type VerbatimMap, type ReasoningMap, type ReasoningBudgetMap } from './promptPresets';
import type { PromptSamplerMap, PromptSampler, PromptSamplerSetting } from './promptSamplers';
import type { AIRequestType, Tool, ToolEnabledMap } from '@/types';
import { MAX_REASONING_BUDGET_PCT, parsePromptReasoningSetting } from './reasoningEffort';
import { sanitizeMaxOutput, type PromptMaxOutputMap } from './promptMaxOutput';
import { sanitizePromptAttachments, type PromptAttachmentsMap } from './promptAttachments';
import { isCatalogToolId } from './tools/toolCatalog';
import { catalogToolNamed, isRecord, parseToolEnabledMap } from './tools/toolValidation';
import { parseToolList } from './tools/toolPack';
import { i18n } from '@/i18n/instance';
import { NewerContentError, gateContent } from './contentFormat';
import { isSmallKindFile, smallKindStamp } from './smallKindFormat';

/* eslint-disable no-restricted-syntax -- file kinds and the share code's prefix, not text */
/** The `formamorphKind` of a shared prompt preset. */
export const SHARE_KIND = 'prompt';
/** The `kind` value of a released preset, which has no `formamorphKind`. */
const RELEASED_SHARE_KIND = 'formamorph-prompt-preset';
/** Prefix on the copy-paste share code so non-preset text is rejected fast and the format is recognizable. */
export const SHARE_CODE_PREFIX = 'FMPRESET1:';
/* eslint-enable no-restricted-syntax */

/** The serialized artifact: preset content + stamps. Tuning is optional (a text-only preset omits it). */
export interface SharedPreset {
  formamorphKind: typeof SHARE_KIND;
  format: number;
  appVersion: string;
  name: string;
  style: SectionStyle;
  values: PromptValues;
  samplers?: PromptSamplerMap;
  reasoning?: ReasoningMap;
  reasoningBudget?: ReasoningBudgetMap;
  maxOutput?: PromptMaxOutputMap;
  attachments?: PromptAttachmentsMap;
  verbatim?: VerbatimMap;
  overview?: PresetOverview;
  /** Catalog Tool switches only. */
  enabledTools?: ToolEnabledMap;
  /** Copies of the user Tools the preset switches on. */
  tools?: Tool[];
}

/** The preset payload an import yields (id is minted when added to the store). */
export interface ImportedPreset {
  name: string;
  style: SectionStyle;
  values: PromptValues;
  samplers?: PromptSamplerMap;
  reasoning?: ReasoningMap;
  reasoningBudget?: ReasoningBudgetMap;
  maxOutput?: PromptMaxOutputMap;
  attachments?: PromptAttachmentsMap;
  verbatim?: VerbatimMap;
  overview?: PresetOverview;
  enabledTools?: ToolEnabledMap;
  /** Embedded user Tools, each still under its sender's id. */
  tools?: Tool[];
}

export interface ParseResult {
  ok: boolean;
  preset?: ImportedPreset;
  sourceAppVersion?: string;
  /** Human-readable notes (version mismatch, dropped unknown keys, newer format) — shown but non-blocking. */
  warnings: string[];
  error?: string;
}

/** Build the shareable artifact from a (resolved) preset. Built-ins should be materialized to concrete
 *  values/tuning by the caller before export. `tools` is the player's user Tool list; the switched-on ones
 *  travel as copies, since their ids are local. */
export function buildSharedPreset(
  input: { name: string; style: SectionStyle; values: PromptValues; samplers?: PromptSamplerMap; reasoning?: ReasoningMap; reasoningBudget?: ReasoningBudgetMap; maxOutput?: PromptMaxOutputMap; attachments?: PromptAttachmentsMap; verbatim?: VerbatimMap; overview?: PresetOverview; enabledTools?: ToolEnabledMap; tools?: readonly Tool[] },
  appVersion: string,
): SharedPreset {
  const enabledTools = parseToolEnabledMap(input.enabledTools, isCatalogToolId);
  const tools = (input.tools ?? []).filter((t) => input.enabledTools?.[t.id] === true);
  return {
    ...smallKindStamp(SHARE_KIND, appVersion),
    name: input.name,
    style: input.style,
    values: input.values,
    ...(input.samplers && Object.keys(input.samplers).length ? { samplers: input.samplers } : {}),
    ...(input.reasoning && Object.keys(input.reasoning).length ? { reasoning: input.reasoning } : {}),
    ...(input.reasoningBudget && Object.keys(input.reasoningBudget).length ? { reasoningBudget: input.reasoningBudget } : {}),
    ...(input.maxOutput && Object.keys(input.maxOutput).length ? { maxOutput: input.maxOutput } : {}),
    ...(input.attachments && Object.keys(input.attachments).length ? { attachments: input.attachments } : {}),
    ...(input.verbatim && Object.keys(input.verbatim).length ? { verbatim: input.verbatim } : {}),
    ...(input.overview && hasOverviewContent(input.overview) ? { overview: input.overview } : {}),
    ...(enabledTools ? { enabledTools } : {}),
    ...(tools.length ? { tools: structuredClone(tools) } : {}),
  };
}

/** A preset artifact, released or current, under the standard fields; the rest of it is untouched. */
export function restampSharedPreset(shared: object): SharedPreset {
  const { kind: _kind, formatVersion: _formatVersion, formamorphKind: _named, format: _format, appVersion, ...rest } = shared as Record<string, unknown>;
  return { ...smallKindStamp(SHARE_KIND, typeof appVersion === 'string' ? appVersion : ''), ...(rest as Omit<SharedPreset, 'formamorphKind' | 'format' | 'appVersion'>) };
}

/** Pretty JSON for the `.json` file export. */
export function serializeSharedJson(shared: SharedPreset): string {
  return JSON.stringify(shared, null, 2);
}

/** The `.json` export's file name: the preset name with each run of characters outside ASCII letters and digits as one underscore. */
export const presetFileName = (name: string): string =>
  `${name.trim().replace(/[^a-z0-9]+/gi, '_').replace(/^_+|_+$/g, '') || i18n.t(($) => $.game.promptPresetShare.fallbackFileName)}.preset.json`;

/** Compact, prefixed, UTF-8-safe base64 for the copy-paste share code. */
export function serializeSharedCode(shared: SharedPreset): string {
  return SHARE_CODE_PREFIX + b64encode(JSON.stringify(shared));
}

/** Parse a `.json` file's text into a validated preset (or an error). `currentAppVersion` drives the mismatch warning. */
export function parseSharedJson(raw: string, currentAppVersion: string): ParseResult {
  let obj: unknown;
  try { obj = JSON.parse(raw); } catch { return { ok: false, warnings: [], error: i18n.t(($) => $.game.promptPresetShare.invalidJson) }; }
  return sanitize(obj, currentAppVersion);
}

/** Validate an artifact that is already decoded, such as a community listing's content. */
export function parseSharedContent(obj: unknown, currentAppVersion: string): ParseResult {
  return sanitize(obj, currentAppVersion);
}

/** Parse either form (a `.json` body or a share code) — JSON when the text starts with `{`, else a code. */
export function parseSharedAny(text: string, currentAppVersion: string): ParseResult {
  return text.trim().startsWith('{') ? parseSharedJson(text, currentAppVersion) : parseSharedCode(text, currentAppVersion);
}

/** Parse a copy-paste share code (with or without the prefix) into a validated preset (or an error). */
export function parseSharedCode(code: string, currentAppVersion: string): ParseResult {
  const trimmed = code.trim();
  const body = trimmed.startsWith(SHARE_CODE_PREFIX) ? trimmed.slice(SHARE_CODE_PREFIX.length) : trimmed;
  let json: string;
  try { json = b64decode(body); } catch { return { ok: false, warnings: [], error: i18n.t(($) => $.game.promptPresetShare.unreadableCode) }; }
  return parseSharedJson(json, currentAppVersion);
}

/** Validate + sanitize a decoded object into an ImportedPreset. Unknown text keys and malformed tuning entries
 *  are dropped (not fatal) and an app version mismatch is a warning; a newer format is refused. */
function sanitize(obj: unknown, currentAppVersion: string): ParseResult {
  if (!obj || typeof obj !== 'object') return { ok: false, warnings: [], error: i18n.t(($) => $.game.promptPresetShare.notPresetFile) };
  const o = dropRetiredPrompts(obj as Record<string, unknown>);
  if (!isSmallKindFile(SHARE_KIND, o, o.kind === RELEASED_SHARE_KIND)) return { ok: false, warnings: [], error: i18n.t(($) => $.game.promptPresetShare.notPromptPreset) };
  const verdict = gateContent('prompt', o);
  if (!verdict.readable) return { ok: false, warnings: [], error: new NewerContentError('prompt', verdict.format).message };

  const warnings: string[] = [];
  const sourceAppVersion = typeof o.appVersion === 'string' ? o.appVersion : undefined;
  if (sourceAppVersion && sourceAppVersion !== currentAppVersion) {
    warnings.push(i18n.t(($) => $.game.promptPresetShare.versionMismatch, { sourceAppVersion, currentAppVersion }));
  }

  // Text values: keep only known keys with string values; drop anything else. Missing keys inherit the default.
  const rawValues = (o.values && typeof o.values === 'object') ? o.values as Record<string, unknown> : {};
  const values: Partial<PromptValues> = {};
  let droppedKeys = 0;
  for (const [k, v] of Object.entries(rawValues)) {
    if ((PROMPT_TEXT_KEYS as readonly string[]).includes(k) && typeof v === 'string') values[k as keyof PromptValues] = v;
    else droppedKeys++;
  }
  if (droppedKeys > 0) warnings.push(i18n.t(($) => $.game.promptPresetShare.droppedFields, { count: droppedKeys }));

  const style: SectionStyle = o.style === 'labels' ? 'labels' : o.style === 'xml' ? 'xml' : 'markdown';
  const name = typeof o.name === 'string' && o.name.trim() ? o.name.trim() : i18n.t(($) => $.game.promptPresetShare.importedName);

  const preset: ImportedPreset = { name, style, values: values as PromptValues };
  const samplers = sanitizeSamplers(o.samplers);
  if (samplers) preset.samplers = samplers;
  const reasoning = sanitizeReasoning(o.reasoning);
  if (reasoning) preset.reasoning = reasoning;
  const reasoningBudget = sanitizeReasoningBudget(o.reasoningBudget);
  if (reasoningBudget) preset.reasoningBudget = reasoningBudget;
  const maxOutput = sanitizeMaxOutput(o.maxOutput);
  if (maxOutput) preset.maxOutput = maxOutput;
  const attachments = sanitizePromptAttachments(o.attachments);
  if (attachments) preset.attachments = attachments;
  const verbatim = sanitizeVerbatim(o.verbatim);
  if (verbatim) preset.verbatim = verbatim;
  const overview = sanitizeOverview(o.overview);
  if (overview) preset.overview = overview;
  const enabledTools = parseToolEnabledMap(o.enabledTools, isCatalogToolId) ?? {};
  // An embedded Tool that shares a built-in Tool's name resolves to the built-in one.
  const embeddedRaw = Array.isArray(o.tools) ? o.tools : [];
  const userRaw = embeddedRaw.filter((raw) => {
    const catalog = isRecord(raw) && typeof raw.name === 'string' ? catalogToolNamed(raw.name) : undefined;
    if (catalog) enabledTools[catalog.id] = true;
    return !catalog;
  });
  if (Object.keys(enabledTools).length) preset.enabledTools = enabledTools;
  const embedded = parseToolList(userRaw);
  if (embedded.tools.length) preset.tools = embedded.tools;
  warnings.push(...embedded.warnings);

  return { ok: true, preset, sourceAppVersion, warnings };
}

// eslint-disable-next-line no-restricted-syntax -- sampler ids, not text
const SAMPLER_KEYS: readonly PromptSampler[] = ['temperature', 'repetitionPenalty'];

/** Keep only well-formed sampler settings — a boolean `custom` and a finite numeric `value` — dropping
 *  everything else so a crafted share code can't push a non-numeric value into a request body.
 *  resolvePromptSampler returns the value untyped-checked, so an unvalidated string would be sent as the
 *  request temperature and 400 every call. */
function sanitizeSamplers(raw: unknown): PromptSamplerMap | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: PromptSamplerMap = {};
  for (const [kind, perSampler] of Object.entries(raw as Record<string, unknown>)) {
    if (!perSampler || typeof perSampler !== 'object') continue;
    const settings: Partial<Record<PromptSampler, PromptSamplerSetting>> = {};
    for (const key of SAMPLER_KEYS) {
      const s = (perSampler as Record<string, unknown>)[key] as Partial<PromptSamplerSetting> | undefined;
      if (s && typeof s === 'object' && typeof s.custom === 'boolean'
        && typeof s.value === 'number' && Number.isFinite(s.value)) {
        settings[key] = { custom: s.custom, value: s.value };
      }
    }
    if (Object.keys(settings).length) out[kind as AIRequestType] = settings;
  }
  return Object.keys(out).length ? out : undefined;
}

/** Keep only readable reasoning entries: the switch-plus-level object, or the plain string an older export
 *  carried, which folds into that shape. */
function sanitizeReasoning(raw: unknown): ReasoningMap | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: ReasoningMap = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const setting = parsePromptReasoningSetting(v);
    if (setting) out[k] = setting;
  }
  return Object.keys(out).length ? out : undefined;
}

/** Keep only finite-number verbatim entries. */
function sanitizeVerbatim(raw: unknown): VerbatimMap | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  return Object.keys(out).length ? (out as VerbatimMap) : undefined;
}

/** Keep only finite-number reasoning-budget entries, clamped to the highest budget percent. */
function sanitizeReasoningBudget(raw: unknown): ReasoningBudgetMap | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) if (typeof v === 'number' && Number.isFinite(v)) out[k] = Math.max(0, Math.min(MAX_REASONING_BUDGET_PCT, v));
  return Object.keys(out).length ? (out as ReasoningBudgetMap) : undefined;
}

/** Type-check each Overview field on its own: a string stays, a list keeps its string members, the rest drops.
 *  An Overview left with no content reads as none. */
function sanitizeOverview(raw: unknown): PresetOverview | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  const overview = normalizeOverview({ author: str(r.author), description: str(r.description), tags: list(r.tags), models: list(r.models) });
  return hasOverviewContent(overview) ? overview : undefined;
}

// --- UTF-8-safe base64 (prompt text carries em-dashes, curly quotes, etc.; btoa alone is Latin1-only) ---

function b64encode(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function b64decode(code: string): string {
  const bin = atob(code);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}
