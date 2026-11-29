// SillyTavern JSON/PNG cards; the Character Card V3 spec is credited in THIRD-PARTY-NOTICES.md.

import { randomUUID } from "@/lib/uuid";
import type { Entity, Dictionary, Opening, LibraryDetails } from '@/types';
import { readPngTextChunks } from './sdMetadata';
import { importLorebook } from './lorebookImport';
import { canonicalBuiltins, CHARACTER_NAME, PLAYER_NAME } from './builtinPlaceholders';
import { emptyImportReport, type DroppedField, type ImportReport } from './importReport';

/** The subset of card fields we read. V2/V3 nest these under `data`; V1 is flat. */
interface TavernData {
  name?: unknown;
  description?: unknown;
  personality?: unknown;
  scenario?: unknown;
  first_mes?: unknown;
  alternate_greetings?: unknown;
  character_book?: unknown;
  creator?: unknown;
  tags?: unknown;
  avatar?: unknown;
  mes_example?: unknown;
  nickname?: unknown;
  group_only_greetings?: unknown;
  extensions?: unknown;
  system_prompt?: unknown;
  post_history_instructions?: unknown;
  creator_notes?: unknown;
  creatorcomment?: unknown;
  character_version?: unknown;
}

export interface TavernImport {
  entity: Entity;
  book: Dictionary | null;
  libraryDetails: LibraryDetails;
  /** What the card itself lost. */
  report: ImportReport;
  /** What the embedded book lost; it applies only where the book is stored. */
  bookReport: ImportReport;
}

/** Decode a base64 string as UTF-8 (the card JSON is UTF-8, so `atob` alone would mangle non-ASCII). */
function decodeBase64Utf8(b64: string): string {
  const binary = atob(b64.trim());
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder('utf-8').decode(bytes);
}

/** The card's field object (unwrapping the V2/V3 `data` envelope), or null if the PNG carries no card. */
function readCardData(bytes: Uint8Array): TavernData | null {
  const chunks = readPngTextChunks(bytes);
  const raw = chunks.get('ccv3') ?? chunks.get('chara');
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(decodeBase64Utf8(raw));
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const obj = parsed as Record<string, unknown>;
  const data = obj.data && typeof obj.data === 'object' ? (obj.data as Record<string, unknown>) : obj;
  return data as TavernData;
}

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

const asRecord = (v: unknown): Record<string, unknown> =>
  (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

const asList = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** Card text with every macro spelling as its chip. The legacy angle-bracket spellings count in card text only. */
const cardText = (text: string): string =>
  canonicalBuiltins(text.replace(/<USER>/gi, PLAYER_NAME.token).replace(/<(?:BOT|CHAR)>/gi, CHARACTER_NAME.token));

/** Example dialogue with each `<START>` marker line blank, and none leading. */
const exampleDialogue = (v: unknown): string =>
  str(v).replace(/\r\n/g, '\n').replace(/^[^\S\n]*<START>[^\S\n]*$/gim, '').trim();

/** Build an entity from card fields. `{{char}}` and `{{user}}` stay in entity text as chips, so a rename reaches them. */
function cardToEntity(data: TavernData): Entity {
  const name = str(data.name) || 'Imported Character';
  const personality = str(data.personality);
  const scenario = str(data.scenario);
  const note = str(asRecord(asRecord(data.extensions).depth_prompt).prompt);
  const dialogue = exampleDialogue(data.mes_example);
  const aiDescription = cardText([
    str(data.description),
    personality && `Personality: ${personality}`,
    scenario && `Scenario: ${scenario}`,
    note && `Character's Note: ${note}`,
    dialogue && `Example dialogue:\n${dialogue}`,
  ].filter(Boolean).join('\n\n'));
  const nickname = str(data.nickname);
  const aliases = nickname && nickname.toLowerCase() !== name.toLowerCase() ? [nickname] : [];
  const openings = cardOpenings(data);
  return {
    id: randomUUID(), name,
    ...(aliases.length ? { aliases } : {}),
    ...(aiDescription ? { aiDescription } : {}),
    ...(openings.length ? { openings } : {}),
  };
}

/** The first message, each alternate greeting, then each group greeting, as Narration rows at the default weight. */
function cardOpenings(data: TavernData): Opening[] {
  return [data.first_mes, ...asList(data.alternate_greetings), ...asList(data.group_only_greetings)]
    .map(str)
    .filter(Boolean)
    .map((text) => ({ id: randomUUID(), text: cardText(text), kind: 'narration' }));
}

/** A dropped value as the player reads it; empty when nothing is lost. */
function droppedText(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v !== 'object') return String(v).trim();
  return Object.keys(v).length ? JSON.stringify(v, null, 2) : '';
}

// SillyTavern's default, which its exports carry on every card.
const DEFAULT_TALKATIVENESS = 0.5;

/** The card fields Formamorph has no home for, in report order. */
function droppedFields(data: TavernData): DroppedField[] {
  const extensions = asRecord(data.extensions);
  const talkativeness = droppedText(extensions.talkativeness);
  const fields: [string, unknown][] = [
    ['system_prompt', data.system_prompt],
    ['post_history_instructions', data.post_history_instructions],
    // V1 spells the creator notes `creatorcomment`.
    droppedText(data.creator_notes) ? ['creator_notes', data.creator_notes] : ['creatorcomment', data.creatorcomment],
    ['character_version', data.character_version],
    ['extensions.world', extensions.world],
    ['extensions.regex_scripts', extensions.regex_scripts],
    ['extensions.talkativeness', Number(talkativeness) === DEFAULT_TALKATIVENESS ? '' : talkativeness],
  ];
  return fields.map(([field, value]) => ({ field, text: droppedText(value) })).filter(({ text }) => text);
}

/**
 * Read a SillyTavern character PNG into an entity plus its embedded lorebook (if any). Returns null when the
 * bytes carry no recognizable card chunk. The caller sets the portrait from the PNG's own pixels.
 */
export function readTavernCard(bytes: Uint8Array): TavernImport | null {
  const data = readCardData(bytes);
  if (!data) return null;
  return convertCard(data);
}

function convertCard(data: TavernData): TavernImport {
  const entity = cardToEntity(data);
  // A book entry has no owning entity, so it names the character as plain text.
  const lorebook = data.character_book
    ? importLorebook({ character_book: data.character_book }, { fallbackName: entity.name, character: entity.name })
    : null;
  const author = str(data.creator);
  const tags = Array.isArray(data.tags) ? [...new Set(data.tags.map(str).filter(Boolean))] : [];
  return {
    entity,
    book: lorebook?.book ?? null,
    libraryDetails: { ...(author ? { author } : {}), tags },
    report: { ...emptyImportReport(), droppedFields: droppedFields(data) },
    bookReport: lorebook?.report ?? emptyImportReport(),
  };
}

/** Read a standalone V1/V2/V3 card, keeping an HTTP(S) avatar as a linked portrait. */
export function readTavernJson(text: string): TavernImport | null {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return null; }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if ('formamorphKind' in obj) return null;
  let data: TavernData;
  if ('spec' in obj) {
    if (obj.spec !== 'chara_card_v2' && obj.spec !== 'chara_card_v3') return null;
    if (!obj.data || typeof obj.data !== 'object' || Array.isArray(obj.data)) return null;
    data = obj.data as TavernData;
  } else {
    if (!['description', 'personality', 'scenario', 'first_mes', 'mes_example']
      .some((key) => typeof obj[key] === 'string')) return null;
    data = obj;
  }
  if (!str(data.name)) return null;
  const result = convertCard(data);
  const avatar = str(data.avatar);
  try {
    const url = new URL(avatar);
    if (url.protocol === 'https:' || url.protocol === 'http:') result.entity.images = [{ data: avatar }];
  } catch { /* Missing or malformed avatar leaves the portrait empty. */ }
  return result;
}
