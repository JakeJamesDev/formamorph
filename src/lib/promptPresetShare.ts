import { dropRetiredPrompts, type PresetOverview, type PromptValues, type SectionStyle, type VerbatimMap, type ReasoningMap, type ReasoningBudgetMap } from './promptPresets';
import type { PromptSamplerMap } from './promptSamplers';
import type { Tool, ToolEnabledMap } from '@/types';
import type { PromptMaxOutputMap } from './promptMaxOutput';
import type { PromptAttachmentsMap } from './promptAttachments';
import { readSharedFields, writeSharedFields, type SharedFieldKey } from './presetFields';
import { catalogToolNamed, isRecord } from './tools/toolValidation';
import { parseToolList } from './tools/toolPack';
import { i18n } from '@/i18n/instance';
import { NewerContentError, contentFormat, gateContent } from './contentFormat';
import { placeLockedChips } from './lockedChips';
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
  /** Copies of the user Tools the preset switches on, each under its sender's id. */
  tools?: Tool[];
}

// The table's shared rows and the declared share type must name the same fields.
type SharedTypeKey = Exclude<keyof SharedPreset, 'formamorphKind' | 'format' | 'appVersion' | 'tools'>;
type AssertNone<T extends never> = T;
export type SharedFieldCheck = AssertNone<Exclude<SharedFieldKey, SharedTypeKey> | Exclude<SharedTypeKey, SharedFieldKey>>;

/** The preset payload an import yields (id is minted when added to the store). */
export type ImportedPreset = Omit<SharedPreset, 'formamorphKind' | 'format' | 'appVersion'>;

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
  input: Omit<SharedPreset, 'formamorphKind' | 'format' | 'appVersion' | 'tools'> & { tools?: readonly Tool[] },
  appVersion: string,
): SharedPreset {
  const tools = (input.tools ?? []).filter((t) => input.enabledTools?.[t.id] === true);
  return {
    ...smallKindStamp(SHARE_KIND, appVersion),
    ...(writeSharedFields(input) as Pick<SharedPreset, SharedFieldKey>),
    ...(tools.length ? { tools: structuredClone(tools) } : {}),
  };
}

/** The first format whose prompts hold their Locked Chips. */
const LOCKED_CHIPS_FORMAT = 3;

/** An artifact's prompt texts with the Locked Chips its format predates. */
const withLockedChips = <T extends Partial<PromptValues>>(values: T, format: number): T =>
  (format < LOCKED_CHIPS_FORMAT ? placeLockedChips(values) : values);

/** A preset artifact, released or current, under the standard fields and with the Locked Chips its new format
 *  promises; the rest of it is untouched. */
export function restampSharedPreset(shared: object): SharedPreset {
  const { kind: _kind, formatVersion: _formatVersion, formamorphKind: _named, format: _format, appVersion, ...rest } = shared as Record<string, unknown>;
  const content = rest as Omit<SharedPreset, 'formamorphKind' | 'format' | 'appVersion'>;
  return {
    ...smallKindStamp(SHARE_KIND, typeof appVersion === 'string' ? appVersion : ''),
    ...content,
    ...(isRecord(content.values) ? { values: withLockedChips(content.values, contentFormat('prompt', shared)) } : {}),
  };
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

  // Unknown text keys and non-string values drop; a missing key inherits the default.
  const fields = readSharedFields(o);
  const rawValues = (o.values && typeof o.values === 'object') ? o.values : {};
  const droppedKeys = Object.keys(rawValues).length - Object.keys(fields.values ?? {}).length;
  if (droppedKeys > 0) warnings.push(i18n.t(($) => $.game.promptPresetShare.droppedFields, { count: droppedKeys }));

  if (fields.values) fields.values = withLockedChips(fields.values, verdict.format);

  const preset = { ...fields, name: fields.name ?? i18n.t(($) => $.game.promptPresetShare.importedName) } as ImportedPreset;
  const enabledTools = { ...preset.enabledTools };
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
