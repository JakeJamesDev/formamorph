// The one table of what a Prompt Preset holds. Every preset action reads it, so none names a field itself.
import type { PresetOverview, PromptPreset, PromptValues, ReasoningBudgetMap, ReasoningMap, SectionStyle, VerbatimMap } from './promptPresets';
import type { PromptSampler, PromptSamplerMap, PromptSamplerSetting } from './promptSamplers';
import type { AIRequestType } from '@/types';
import { MAX_REASONING_BUDGET_PCT, parsePromptReasoningSetting } from './reasoningEffort';
import { sanitizeMaxOutput } from './promptMaxOutput';
import { sanitizePromptAttachments } from './promptAttachments';
import { isCatalogToolId } from './tools/toolCatalog';
import { isRecord, parseToolEnabledMap } from './tools/toolValidation';

/** The editable prompt texts a preset holds: the system prompts, the user-message templates, and the
 *  memory-recap and scene-recall lines and the narration's messages. */
export const PROMPT_TEXT_KEYS = [
  'systemPrompt',
  'narrationUserPrompt',
  'recapUserPrompt',
  'rehydrateUserPrompt',
  'oocDirectivePrompt',
  'actionListPrompt',
  'effectsPrompt',
  'skillsMessagePrompt',
  'inlinePlanPrompt',
  'turnPlanPrompt',
  'choicesPrompt',
  'statUpdatesPrompt',
  'locationChangePromptText',
  'thinkingPrompt',
  'thinkingUserPrompt',
  'summaryPrompt',
  'diaryPrompt',
  'diaryUserPrompt',
  'directorPrompt',
  'directorUserPrompt',
  'characterPrompt',
  'characterUserPrompt',
  'storyboardPrompt',
  'storyboardUserPrompt',
  'choicesUserPrompt',
  'statUpdatesUserPrompt',
  'locationChangeUserPrompt',
  'moveCheckPrompt',
  'moveCheckUserPrompt',
  'narratedMovePrompt',
  'narratedMoveUserPrompt',
  'entityLocationPrompt',
  'entityLocationUserPrompt',
  'summaryUserPrompt',
  'nowLinePrompt',
  'timePassedPrompt',
  'timePassedUserPrompt',
  'openingTimePrompt',
  'openingTimeUserPrompt',
  'weatherPrompt',
  'weatherUserPrompt',
  'sceneTagsPrompt',
  'sceneTagsUserPrompt',
  'discoverEntityPrompt',
  'discoverEntityUserPrompt',
  'inventoryPrompt',
  'inventoryUserPrompt',
  'statPickPrompt',
  'statPickUserPrompt',
  'itemPickPrompt',
  'itemPickUserPrompt',
  'skillUsesPrompt',
  'skillUsesUserPrompt',
  'itemDescriptionPrompt',
  'itemDescriptionUserPrompt',
  'descriptionSummaryPrompt',
  'playerDescriptionPrompt',
  'aiDescriptionPrompt',
] as const;

/** De-duplicate case-insensitively after trimming, keeping the first spelling; empties drop. */
function uniqueTrimmed(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const v = raw.trim();
    const key = v.toLowerCase();
    if (!v || seen.has(key)) continue;
    seen.add(key);
    out.push(v);
  }
  return out;
}

/** The stored form of an Overview: tags lowercased, both lists trimmed and de-duplicated, no caps. */
export function normalizeOverview(o: PresetOverview): PresetOverview {
  return {
    author: o.author,
    description: o.description,
    tags: uniqueTrimmed(o.tags.map((t) => t.toLowerCase())),
    models: uniqueTrimmed(o.models),
  };
}

/** Whether any Overview field holds something. */
export function hasOverviewContent(o: PresetOverview): boolean {
  return !!(o.author || o.description || o.tags.length || o.models.length);
}

/* The readers below check a shared artifact's field: a malformed entry drops, and nothing readable left reads as none. */

const nonEmpty = <T extends object>(map: T): T | undefined => (Object.keys(map).length ? map : undefined);

const readName = (raw: unknown): string | undefined => (typeof raw === 'string' && raw.trim() ? raw.trim() : undefined);

const readStyle = (raw: unknown): SectionStyle => (raw === 'labels' ? 'labels' : raw === 'xml' ? 'xml' : 'markdown');

/** Only known keys with string values; the caller fills the missing ones with the defaults. */
function readValues(raw: unknown): PromptValues {
  const known: readonly string[] = PROMPT_TEXT_KEYS;
  const entries = raw && typeof raw === 'object' ? Object.entries(raw) : [];
  return Object.fromEntries(entries.filter(([k, v]) => known.includes(k) && typeof v === 'string')) as PromptValues;
}

// eslint-disable-next-line no-restricted-syntax -- sampler ids, not text
const SAMPLER_KEYS: readonly PromptSampler[] = ['temperature', 'repetitionPenalty'];

/** A boolean `custom` and a finite numeric `value`, so a crafted share code can't push a non-numeric
 *  temperature into a request body. */
function readSamplers(raw: unknown): PromptSamplerMap | undefined {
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
  return nonEmpty(out);
}

/** The switch-plus-level object, or the plain string an older export carried, which folds into that shape. */
function readReasoning(raw: unknown): ReasoningMap | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: ReasoningMap = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const setting = parsePromptReasoningSetting(v);
    if (setting) out[k] = setting;
  }
  return nonEmpty(out);
}

function readNumbers(raw: unknown, fit: (n: number) => number): Record<string, number> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = fit(v);
  }
  return nonEmpty(out);
}

const readReasoningBudget = (raw: unknown): ReasoningBudgetMap | undefined =>
  readNumbers(raw, (n) => Math.max(0, Math.min(MAX_REASONING_BUDGET_PCT, n)));

const readVerbatim = (raw: unknown): VerbatimMap | undefined => readNumbers(raw, (n) => n);

/** Each Overview field is checked on its own: a string stays, a list keeps its string members. */
function readOverview(raw: unknown): PresetOverview | undefined {
  if (!isRecord(raw)) return undefined;
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  const overview = normalizeOverview({ author: str(raw.author), description: str(raw.description), tags: list(raw.tags), models: list(raw.models) });
  return hasOverviewContent(overview) ? overview : undefined;
}

/** Catalog switches only: a user Tool's id is local, so it travels as an embedded copy. */
const catalogSwitches = (raw: unknown) => parseToolEnabledMap(raw, isCatalogToolId);

const isEmptyMap = (map: object): boolean => Object.keys(map).length === 0;

/** A preset without its id. */
export type PresetFields = Omit<PromptPreset, 'id'>;

export type PresetFieldKind = 'content' | 'text' | 'tuning' | 'routing' | 'link';

type FieldRow<V> = { kind: PresetFieldKind } & (
  | {
      shared: true;
      /** Validates the field out of a shared artifact. */
      read: (raw: unknown) => V | undefined;
      /** A value that reads the same as no value. */
      isBlank?: (value: V) => boolean;
      /** The form that travels, when it differs from the stored one. */
      write?: (value: V) => V | undefined;
    }
  | { shared: false }
);

/** A preset field without a row here fails the typecheck. */
export type PresetFieldTable = { [K in keyof PresetFields]-?: FieldRow<NonNullable<PresetFields[K]>> };

// Row order is the key order of a shared artifact.
export const PRESET_FIELDS = {
  name: { kind: 'content', shared: true, read: readName },
  style: { kind: 'text', shared: true, read: readStyle },
  values: { kind: 'text', shared: true, read: readValues },
  samplers: { kind: 'tuning', shared: true, read: readSamplers, isBlank: isEmptyMap },
  reasoning: { kind: 'tuning', shared: true, read: readReasoning, isBlank: isEmptyMap },
  reasoningBudget: { kind: 'tuning', shared: true, read: readReasoningBudget, isBlank: isEmptyMap },
  maxOutput: { kind: 'tuning', shared: true, read: sanitizeMaxOutput, isBlank: isEmptyMap },
  attachments: { kind: 'tuning', shared: true, read: sanitizePromptAttachments, isBlank: isEmptyMap },
  verbatim: { kind: 'tuning', shared: true, read: readVerbatim, isBlank: isEmptyMap },
  overview: { kind: 'content', shared: true, read: readOverview, isBlank: (o: PresetOverview) => !hasOverviewContent(o) },
  enabledTools: { kind: 'content', shared: true, read: catalogSwitches, isBlank: isEmptyMap, write: catalogSwitches },
  promptEndpoints: { kind: 'routing', shared: false },
  sourceId: { kind: 'link', shared: false },
  sourceUpdatedAt: { kind: 'link', shared: false },
  sourceAuthorId: { kind: 'link', shared: false },
  sourceAuthorName: { kind: 'link', shared: false },
  dirty: { kind: 'link', shared: false },
  editedAt: { kind: 'link', shared: false },
  downloadedAt: { kind: 'link', shared: false },
} satisfies PresetFieldTable;

/** The keys of the fields that leave the device. */
export type SharedFieldKey = {
  [K in keyof typeof PRESET_FIELDS]: (typeof PRESET_FIELDS)[K] extends { shared: true } ? K : never;
}[keyof typeof PRESET_FIELDS];

/** The keys of the fields a prompt's Options edit: its tuning and its endpoint. */
export type OptionField = {
  [K in keyof typeof PRESET_FIELDS]: (typeof PRESET_FIELDS)[K]['kind'] extends 'tuning' | 'routing' ? K : never;
}[keyof typeof PRESET_FIELDS];

const FIELD_KEYS = Object.keys(PRESET_FIELDS) as (keyof PresetFields)[];
// The rows as one widened type, for code that walks them.
const rowOf = (key: keyof PresetFields) => (PRESET_FIELDS as PresetFieldTable)[key] as FieldRow<unknown>;

type FieldTest = (row: FieldRow<unknown>) => boolean;

function pick(source: object, keep: FieldTest): Partial<PresetFields> {
  const from = source as Partial<Record<keyof PresetFields, unknown>>;
  return Object.fromEntries(
    FIELD_KEYS.filter((key) => from[key] !== undefined && keep(rowOf(key))).map((key) => [key, from[key]]),
  ) as Partial<PresetFields>;
}

/** The fields stored as a map by request type. */
export const requestKeyedFields = (): (keyof PresetFields)[] =>
  FIELD_KEYS.filter((key) => rowOf(key).kind === 'tuning' || rowOf(key).kind === 'routing');

export const hasTuningFields = (source: object): boolean =>
  Object.keys(pick(source, (row) => row.kind === 'tuning')).length > 0;

/** A copy of everything but the community link, sharing no object with `source`. */
export const copiedFields = (source: PresetFields): PresetFields =>
  structuredClone(pick(source, (row) => row.kind !== 'link')) as PresetFields;

export const withoutLink = (source: PresetFields): PresetFields =>
  pick(source, (row) => row.kind !== 'link') as PresetFields;

export const withoutTuning = (source: PresetFields): PresetFields =>
  pick(source, (row) => row.kind !== 'tuning') as PresetFields;

/** `source` with `values` as its text, and no tuning or endpoint routing. */
export const resetFields = (source: PresetFields, values: PromptValues): PresetFields =>
  ({ ...pick(source, (row) => row.kind !== 'tuning' && row.kind !== 'routing'), values: { ...values } }) as PresetFields;

/** `held` overwritten by `incoming`: the local fields stay, except the link, which only `incoming` can set.
 *  Without its tuning, `held` keeps its own. */
export function replacedFields(held: PresetFields, incoming: PresetFields, includeTuning: boolean): PresetFields {
  const kept: FieldTest = (row) => (!row.shared && row.kind !== 'link') || (!includeTuning && row.kind === 'tuning');
  return { ...pick(incoming, (row) => !kept(row)), ...pick(held, kept) } as PresetFields;
}

/** The shared fields `source` holds, as they are. */
export const sharedFields = (source: object): Partial<PresetFields> => pick(source, (row) => row.shared);

/** The shared fields as a file, code or listing carries them: blank ones are left out. */
export function writeSharedFields(source: PresetFields): Partial<PresetFields> {
  const out: Record<string, unknown> = {};
  for (const key of FIELD_KEYS) {
    const row = rowOf(key);
    const value = source[key];
    if (!row.shared || value === undefined || row.isBlank?.(value)) continue;
    const written = row.write ? row.write(value) : value;
    if (written !== undefined) out[key] = written;
  }
  return out as Partial<PresetFields>;
}

/** The shared fields readable in an artifact from outside. */
export function readSharedFields(raw: Record<string, unknown>): Partial<PresetFields> {
  const out: Record<string, unknown> = {};
  for (const key of FIELD_KEYS) {
    const row = rowOf(key);
    if (!row.shared) continue;
    const value = row.read(raw[key]);
    if (value !== undefined) out[key] = value;
  }
  return out as Partial<PresetFields>;
}

/** Whether two presets hold the same shared content; a blank field equals an absent one. */
export function sameSharedFields(a: PresetFields, b: PresetFields): boolean {
  const content = (preset: PresetFields) => JSON.stringify(FIELD_KEYS.map((key) => {
    const row = rowOf(key);
    const value = preset[key];
    return !row.shared || value === undefined || row.isBlank?.(value) ? null : value;
  }));
  return content(a) === content(b);
}
