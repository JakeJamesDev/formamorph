// Retrieval scorer: for one labeled turn, which needed records the narration prompt already held, and which a
// pre-turn lookup would have fetched by each key (names, pronoun, meaning, semantic lore, recall).
import { cosineSimilarity } from '@/lib/memoryRelevance';
import { entryVectorKey, selectSemanticLore, SEMANTIC_LORE_THRESHOLD } from '@/lib/semanticDictionary';
import { recallMatches } from '@/lib/tools/toolRecall';
import type { DictionaryEntry } from '@/types';

/** The entity/location meaning key's cap: one record per action. */
export const MEANING_CAP = 1;

export type RecordKind = 'e' | 'l' | 'd';
export type RetrievalRecord = { name: string; aliases?: string[]; key?: string[]; aiDescription?: string; aiSummary?: string; value?: string; enabled?: boolean; constant?: boolean };
export type RetrievalWorld = { entities: RetrievalRecord[]; locations: RetrievalRecord[]; dictionaries: { entries: RetrievalRecord[] }[] };
/** Needed records by kind (`e`, `l`, `d`), plus earlier turns (`t`) the turn leans on. */
export type TurnNeed = Partial<Record<RecordKind, string[]>> & { t?: number[] };
export type Message = { role: string; content: unknown };

export const KIND_WORD = { e: 'entity', l: 'location', d: 'lore', t: 'turn' } as const;

/** The world's records keyed `<kind>:<name>`; a lore entry without a name goes by its first key. */
export function indexWorld(world: RetrievalWorld): Map<string, { kind: RecordKind; record: RetrievalRecord }> {
  const index = new Map<string, { kind: RecordKind; record: RetrievalRecord }>();
  const add = (kind: RecordKind, records: RetrievalRecord[]) => records.forEach((record) => index.set(`${kind}:${record.name}`, { kind, record }));
  add('e', world.entities);
  add('l', world.locations);
  add('d', world.dictionaries.flatMap((d) => d.entries).map((e) => ({ ...e, name: e.name || e.key?.[0] || '' })));
  return index;
}

/** The text an entity or location is embedded as for the meaning key. */
export const recordEmbedText = (record: RetrievalRecord) => [record.name, (record.aiDescription ?? '').slice(0, 1000)].join(' — ');

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** The first ten words of a text, the part a prompt must hold for the record to count as present. */
export const snippetWords = (s: string | undefined) => norm(s ?? '').split(' ').filter(Boolean).slice(0, 10);
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordRe = (needle: string) => new RegExp(`\\b${escape(needle)}\\b`, 'i');
const textOf = (m: Message) => (typeof m.content === 'string' ? m.content : JSON.stringify(m.content ?? ''));

export type Span = { message: number; start: number; end: number };

/**
 * Where the snippet's words sit in the request, run together by any non-word text, widened back to the start of
 * their line, or to the record's `- **Name**` line for a sub-bullet. Null when the request does not hold them.
 */
export function findSnippet(messages: readonly Message[], words: string[]): Span | null {
  if (!words.length) return null;
  const re = new RegExp(words.map(escape).join('[^a-z0-9]+'), 'i');
  for (let i = 0; i < messages.length; i++) {
    const text = textOf(messages[i]);
    const hit = re.exec(text);
    if (!hit) continue;
    // A record's field sits on an indented sub-bullet under its `- **Name**` line; anything else starts on its own line.
    const lineStart = text.lastIndexOf('\n', hit.index - 1) + 1;
    const bullet = /^\s+- /.test(text.slice(lineStart, hit.index)) ? text.lastIndexOf('\n- **', lineStart) : -1;
    const start = bullet >= 0 && lineStart - bullet <= 2000 ? bullet + 1 : lineStart;
    return { message: i, start, end: hit.index + hit[0].length };
  }
  return null;
}

/** What the meaning keys read: the action's vector, the entity/location vectors, and the lore vectors by entry key. */
export type MeaningVectors = { query: Float32Array; records: { key: string; vec: Float32Array }[]; lore: Map<string, Float32Array> };

export type TurnInput = {
  turn: number;
  action: string;
  /** The narration request the app sent this turn. */
  messages: readonly Message[];
  /** Each earlier turn's action and narration, by turn. */
  actions: ReadonlyMap<number, string>;
  narrations: ReadonlyMap<number, string>;
  /** Each earlier turn's summary digest, by turn. */
  digests: ReadonlyMap<number, string>;
  meaning: MeaningVectors | null;
};

export type ItemStatus = 'in prompt' | 'pre-fetched' | 'missing' | 'noise';
export type ScoredItem = { key: string; kind: RecordKind | 't'; status: ItemStatus; via: string[]; span: Span | null; trigger: Span | null };
export type TurnScore = {
  metrics: { needed: number; inPrompt: number; prefetched: number; missing: number; noise: number; covered: number | null };
  items: ScoredItem[];
};

/** Fetches by key for one action: record key → the keys that fetched it, with a matched-text span for names and pronouns. */
function fetchKeys(input: TurnInput, index: ReturnType<typeof indexWorld>, action: Span | null) {
  const via = new Map<string, { keys: string[]; trigger: Span | null }>();
  const triggerOf = (needle: string): Span | null => {
    const hit = action && wordRe(needle).exec(input.action);
    return action && hit ? { message: action.message, start: action.start + hit.index, end: action.start + hit.index + hit[0].length } : null;
  };
  const add = (key: string, how: string, trigger: Span | null = null) => {
    const entry = via.get(key) ?? { keys: [], trigger: null };
    entry.keys.push(how);
    entry.trigger ??= trigger;
    via.set(key, entry);
  };
  for (const [key, { record }] of index) {
    const name = [record.name, ...(record.aliases ?? []), ...(record.key ?? [])].find((n) => !!n && wordRe(n).test(input.action));
    if (name) add(key, 'names', triggerOf(name));
  }
  // Pronoun: an action that names no entity but uses a pronoun inherits the entities the previous turn named.
  const namesEntity = [...via.keys()].some((k) => k.startsWith('e:'));
  const pronoun = /\b(he|she|him|her|they|them)\b/i.exec(input.action);
  if (!namesEntity && pronoun) {
    const prev = `${input.actions.get(input.turn - 1) ?? ''} ${input.narrations.get(input.turn - 1) ?? ''}`;
    for (const [key, { kind, record }] of index) {
      if (kind === 'e' && [record.name, ...(record.aliases ?? [])].some((n) => !!n && wordRe(n).test(prev))) add(key, 'pronoun', triggerOf(pronoun[0]));
    }
  }
  const { meaning } = input;
  if (meaning) {
    meaning.records.map((r) => ({ ...r, sim: cosineSimilarity(meaning.query, r.vec) })).filter((r) => r.sim >= SEMANTIC_LORE_THRESHOLD)
      .sort((a, b) => b.sim - a.sim).slice(0, MEANING_CAP).forEach((r) => add(r.key, `meaning ${r.sim.toFixed(2)}`));
    // Raw world JSON carries the lore fields the matcher reads; the full entry type is not needed here.
    const lore = [...index].filter(([, v]) => v.kind === 'd').map(([key, { record }]) => ({ ...record, id: key }) as unknown as DictionaryEntry);
    for (const [key, sim] of selectSemanticLore(lore, meaning.query, meaning.lore)) add(key, `lore ${sim.toFixed(2)}`);
  }
  const memories = [...input.digests].filter(([n]) => n < input.turn).map(([turn, digest]) => ({ turn, digest, diaries: [] }));
  for (const m of recallMatches(input.action, memories)) add(`t:${m.turn}`, 'recall');
  return via;
}

/** The lore vectors keyed the way `selectSemanticLore` looks them up. */
// The key reads only name, key and value, which a raw world record carries.
export const loreVectorKey = (record: RetrievalRecord) => entryVectorKey(record as unknown as DictionaryEntry);

/** Where the action sits in the request: its last occurrence in the last user message that holds it. */
function actionSpan({ messages, action }: Pick<TurnInput, 'messages' | 'action'>): Span | null {
  const message = messages.findLastIndex((m) => m.role === 'user' && textOf(m).includes(action));
  if (message < 0) return null;
  const start = textOf(messages[message]).lastIndexOf(action);
  return { message, start, end: start + action.length };
}

/** Scores one labeled turn: each needed record's status and where it sits, and every fetched record that was not needed. */
export function scoreTurn(world: RetrievalWorld, need: TurnNeed, input: TurnInput): TurnScore {
  const index = indexWorld(world);
  const via = fetchKeys(input, index, actionSpan(input));
  const located = (key: string): Span | null => {
    if (key.startsWith('t:')) {
      const n = Number(key.slice(2));
      return findSnippet(input.messages, snippetWords(input.narrations.get(n))) ?? findSnippet(input.messages, snippetWords(input.digests.get(n)));
    }
    const r = index.get(key)?.record;
    if (!r) return null;
    for (const text of [r.aiDescription, r.aiSummary, r.value]) {
      const span = findSnippet(input.messages, snippetWords(text));
      if (span) return span;
    }
    return null;
  };
  const items: ScoredItem[] = [];
  const needKeys = [
    ...(['e', 'l', 'd'] as const).flatMap((kind) => (need[kind] ?? []).map((name) => `${kind}:${name}`)),
    ...(need.t ?? []).map((n) => `t:${n}`),
  ];
  for (const key of needKeys) {
    const kind = key.slice(0, 1) as RecordKind | 't';
    const span = located(key);
    const fetched = via.get(key);
    const status: ItemStatus = span ? 'in prompt' : fetched ? 'pre-fetched' : 'missing';
    items.push({ key, kind, status, via: fetched?.keys ?? [], span, trigger: fetched?.trigger ?? null });
  }
  for (const [key, fetched] of via) {
    if (needKeys.includes(key) || located(key)) continue;
    items.push({ key, kind: key.slice(0, 1) as RecordKind | 't', status: 'noise', via: fetched.keys, span: null, trigger: fetched.trigger });
  }
  const count = (status: ItemStatus) => items.filter((i) => i.status === status).length;
  const needed = needKeys.length;
  const inPrompt = count('in prompt');
  const prefetched = count('pre-fetched');
  const covered = needed ? Number(((inPrompt + prefetched) / needed).toFixed(3)) : null;
  return { metrics: { needed, inPrompt, prefetched, missing: count('missing'), noise: count('noise'), covered }, items };
}

/** Evidence for the viewer: a needed record where the request holds it, a fetched one on the text that fetched it. A missing record has no span. */
export function evidenceOf(score: TurnScore, input: Pick<TurnInput, 'messages' | 'action'>) {
  const action = actionSpan(input);
  return score.items.flatMap((item) => {
    if (item.status === 'missing') return [];
    const span = item.span ?? item.trigger ?? action;
    if (!span) return [];
    const name = item.key.slice(2);
    const note = `${KIND_WORD[item.kind]} ${item.kind === 't' ? `#${name}` : name}${item.via.length ? ` · via ${item.via.join(', ')}` : ''}`;
    return [{ target: 'request' as const, ...span, label: item.status, note, key: item.key }];
  });
}

/** One labeled turn's per-kind counts, the shape the summary adds across runs. */
export type Tally = Record<string, { needed: number; inPrompt: number; missing: number; noise: number } & Record<string, number>>;

/** Adds one turn's items into a per-kind tally: needed, in prompt, missing from the prompt, and how many of those each key recovers. */
export function addToTally(tally: Tally, items: readonly ScoredItem[]) {
  for (const item of items) {
    const row = (tally[KIND_WORD[item.kind]] ??= { needed: 0, inPrompt: 0, missing: 0, noise: 0 });
    if (item.status === 'noise') { row.noise++; continue; }
    row.needed++;
    if (item.status === 'in prompt') { row.inPrompt++; continue; }
    row.missing++;
    for (const key of new Set(item.via.map((v) => v.split(' ')[0]))) row[key] = (row[key] ?? 0) + 1;
    if (item.via.length) row.any = (row.any ?? 0) + 1;
  }
  return tally;
}
