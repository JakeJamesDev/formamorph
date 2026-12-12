import { cosineSimilarity } from '@/lib/memoryRelevance';
import { SEMANTIC_LORE_CAP, SEMANTIC_LORE_THRESHOLD, selectSemanticLore } from '@/lib/semanticDictionary';
import { recallMatches } from '@/lib/tools/toolRecall';
import type { DictionaryEntry } from '@/types';

// Context Selection: which world records the narration gets this turn, and at what tier, decided in code from
// the player's action and the previous turn. Pure: it calls no model and reads nothing outside its input.

export type SelectionKey = 'names' | 'pronoun' | 'carryover' | 'meaning' | 'semanticLore' | 'recall' | 'keyword';
export type Tier = 'full' | 'summary' | 'nameOnly';

/** One key that found a record: its cosine for the meaning keys, and where its match sits in the action for Names and Pronoun. */
export interface KeyHit {
  key: SelectionKey;
  similarity?: number;
  at?: { start: number; end: number };
}

export type SelectedRecord =
  | { kind: 'entity' | 'location'; id: string; tier: Tier; keys: KeyHit[] }
  | { kind: 'lore'; id: string; keys: KeyHit[] }
  | { kind: 'turn'; id: number; keys: KeyHit[] };

/** The fields an entity or location is matched on; a world record and raw world JSON both fit. */
export interface SelectionRecord {
  id: string;
  name: string;
  aliases?: readonly string[];
  aiDescription?: string;
}

export interface SelectionSettings {
  meaningThreshold: number;
  /** Most records the Meaning key adds per kind (entity, location). */
  meaningCap: number;
  loreThreshold: number;
  loreCap: number;
  keys: readonly SelectionKey[];
  /** The Pronoun key runs only when the action names no entity. */
  pronounGated: boolean;
}

export const DEFAULT_SELECTION_SETTINGS: SelectionSettings = {
  meaningThreshold: 0.39,
  meaningCap: 1,
  loreThreshold: SEMANTIC_LORE_THRESHOLD,
  loreCap: SEMANTIC_LORE_CAP,
  // eslint-disable-next-line no-restricted-syntax -- key ids, never shown
  keys: ['names', 'pronoun', 'meaning', 'semanticLore', 'recall', 'keyword'],
  pronounGated: true,
};

/** Precomputed vectors: the action's, each entity and location's by id, and each lore entry's by `entryVectorKey`. */
export interface SelectionVectors {
  query: Float32Array;
  records: ReadonlyMap<string, Float32Array>;
  lore: Map<string, Float32Array>;
}

export interface SelectionInput {
  action: string;
  previous: { action: string; narration: string } | null;
  entities: readonly SelectionRecord[];
  locations: readonly SelectionRecord[];
  lore: readonly DictionaryEntry[];
  hereEntityIds: readonly string[];
  currentLocationId: string | null;
  /** Earlier turns' digests only. */
  digests: readonly { turn: number; digest: string }[];
  /** Null skips Meaning and Semantic Lore. */
  vectors: SelectionVectors | null;
  /** Lore ids today's keyword activation fired. */
  keywordLore?: readonly string[];
  settings?: Partial<SelectionSettings>;
}

/** The text an entity or location is embedded as for the Meaning key. */
export const selectionEmbedText = (record: Pick<SelectionRecord, 'name' | 'aiDescription'>) =>
  [record.name, (record.aiDescription ?? '').slice(0, 1000)].join(' — ');

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordRe = (needle: string) => new RegExp(`\\b${escape(needle)}\\b`, 'i');
const PRONOUN = /\b(he|she|him|her|they|them)\b/i;
/** Whether `text` holds a pronoun the Pronoun key reads. */
export const hasPronoun = (text: string) => PRONOUN.test(text);

/** Where `needle` first sits in `text` as a whole word, or null. */
function wordAt(text: string, needle: string) {
  const hit = wordRe(needle).exec(text);
  return hit ? { start: hit.index, end: hit.index + hit[0].length } : null;
}

type Kind = 'entity' | 'location' | 'lore';
type Hit = { kind: 'entity' | 'location'; id: string; keys: KeyHit[] } | { kind: 'lore'; id: string; keys: KeyHit[] } | { kind: 'turn'; id: number; keys: KeyHit[] };
const slotOf = (kind: Hit['kind'], id: string | number) => `${kind}:${id}`;

/** The first of a record's names that sits in `text` as a whole word. */
const nameIn = (text: string, names: readonly (string | undefined)[]) => names.find((n) => !!n && wordRe(n).test(text));

/** The ids of the records the Names key finds in `text`, in record order. */
export const namedRecordIds = (text: string, records: readonly SelectionRecord[]): string[] =>
  records.flatMap((r) => (nameIn(text, [r.name, ...(r.aliases ?? [])]) ? [r.id] : []));

/** Selects this turn's records, in the order the keys found them, then the current location and the idle entities here. */
export function selectContext(input: SelectionInput): SelectedRecord[] {
  const settings = { ...DEFAULT_SELECTION_SETTINGS, ...input.settings };
  const active = new Set(settings.keys);
  const { action, vectors } = input;
  const hits = new Map<string, Hit>();
  const add = (kind: Hit['kind'], id: string | number, hit: KeyHit) => {
    const slot = slotOf(kind, id);
    const entry: Hit = hits.get(slot) ?? (kind === 'turn' ? { kind, id: Number(id), keys: [] } : kind === 'lore' ? { kind, id: String(id), keys: [] } : { kind, id: String(id), keys: [] });
    entry.keys.push(hit);
    hits.set(slot, entry);
  };

  const liveLore = input.lore.filter((e) => e.enabled !== false);
  if (active.has('names')) {
    const scan = (kind: Kind, records: readonly (SelectionRecord & { key?: readonly string[] })[]) => {
      for (const r of records) {
        const name = nameIn(action, [r.name, ...(r.aliases ?? []), ...(r.key ?? [])]);
        if (name) add(kind, r.id, { key: 'names', at: wordAt(action, name) ?? undefined });
      }
    };
    scan('entity', input.entities);
    scan('location', input.locations);
    scan('lore', liveLore);
  }

  const prev = input.previous && `${input.previous.action} ${input.previous.narration}`;
  // Pronoun: an action with a pronoun gets the entities the previous turn named.
  const pronoun = PRONOUN.exec(action);
  const namesEntity = input.entities.some((e) => nameIn(action, [e.name, ...(e.aliases ?? [])]));
  if (active.has('pronoun') && !(settings.pronounGated && namesEntity) && pronoun && prev) {
    const at = { start: pronoun.index, end: pronoun.index + pronoun[0].length };
    for (const e of input.entities) {
      if (nameIn(prev, [e.name, ...(e.aliases ?? [])])) add('entity', e.id, { key: 'pronoun', at });
    }
  }

  // Carryover: an action that names no record keeps the entities and lore the previous turn named.
  if (active.has('carryover') && prev) {
    const loreNames = (e: DictionaryEntry) => [e.name, ...(e.key ?? [])];
    const namesRecord = namesEntity || namedRecordIds(action, input.locations).length > 0 || liveLore.some((e) => nameIn(action, loreNames(e)));
    if (!namesRecord) {
      for (const id of namedRecordIds(prev, input.entities)) add('entity', id, { key: 'carryover' });
      for (const e of liveLore) if (nameIn(prev, loreNames(e))) add('lore', e.id, { key: 'carryover' });
    }
  }

  if (vectors && active.has('meaning')) {
    const closest = (kind: 'entity' | 'location', records: readonly SelectionRecord[]) => records
      .flatMap((r) => {
        const vec = vectors.records.get(r.id);
        return vec ? [{ kind, id: r.id, sim: cosineSimilarity(vectors.query, vec) }] : [];
      })
      .filter((r) => r.sim >= settings.meaningThreshold)
      .sort((a, b) => b.sim - a.sim)
      .slice(0, settings.meaningCap);
    [...closest('entity', input.entities), ...closest('location', input.locations)]
      .sort((a, b) => b.sim - a.sim)
      .forEach((r) => add(r.kind, r.id, { key: 'meaning', similarity: r.sim }));
  }

  if (vectors && active.has('semanticLore')) {
    const found = selectSemanticLore([...input.lore], vectors.query, vectors.lore, settings.loreThreshold, settings.loreCap);
    for (const [id, sim] of found) add('lore', id, { key: 'semanticLore', similarity: sim });
  }

  if (active.has('keyword')) {
    const disabled = new Set(input.lore.filter((e) => e.enabled === false).map((e) => e.id));
    for (const id of input.keywordLore ?? []) if (!disabled.has(id)) add('lore', id, { key: 'keyword' });
  }

  if (active.has('recall')) {
    const memories = input.digests.map(({ turn, digest }) => ({ turn, digest, diaries: [] }));
    for (const turn of new Set(recallMatches(action, memories).map((m) => m.turn))) add('turn', turn, { key: 'recall' });
  }

  const here = new Set(input.hereEntityIds);
  const selected = [...hits.values()].map((h): SelectedRecord => {
    if (h.kind === 'turn' || h.kind === 'lore') return h;
    if (h.kind === 'location') {
      return { ...h, tier: h.id === input.currentLocationId ? 'full' : 'summary' };
    }
    const namedOrPronoun = h.keys.some((k) => k.key === 'names' || k.key === 'pronoun');
    return { ...h, tier: namedOrPronoun ? 'full' : 'summary' };
  });
  if (input.currentLocationId && !hits.has(slotOf('location', input.currentLocationId))) {
    selected.push({ kind: 'location', id: input.currentLocationId, tier: 'full', keys: [] });
  }
  for (const e of input.entities) {
    if (here.has(e.id) && !hits.has(slotOf('entity', e.id))) selected.push({ kind: 'entity', id: e.id, tier: 'nameOnly', keys: [] });
  }
  return selected;
}
