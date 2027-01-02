// Narration A/B helpers: the selected arm's request spliced from a captured one, the runtime state a captured
// prompt shows, and the blind fact-error batches. Pure, so the probe and its tests share them.
import { defaultRecapUserPrompt } from '@/components/game/GamePrompts';
import { planDirective } from './sent-prompts';
import { preHSystemPrompt, shippedRosterChip } from './preLayoutH';
import type { SelectedRecord } from '@/lib/contextSelection';
import { NOT_HERE_LINE, NOT_HERE_SUFFIX } from '@/lib/locationContext';
import { cosineSimilarity } from '@/lib/memoryRelevance';
import { RECALL_LIMIT } from '@/lib/tools/toolRecall';
import { buildBandedHistory, type BandTurn } from '@/lib/turnBanding';
import type { ChatMessage } from '@/types';
import { findSnippet, snippetWords, type Message } from './retrievalScore';

const ENTITY_TITLES = ['Entities in the Current Location', 'Entities in Sublocations', 'Entities in Reachable Locations', 'Entities Known Here'];
/** The captured prompt's blocks the selected chips replace (Q11, Q33). */
export const REPLACED_TITLES = [
  'Background Lore', 'Current Location', 'Sublocations', 'Reachable Locations', ...ENTITY_TITLES, 'Foreground Lore',
];

/** The captured block whose place the Entities chip takes in every arm. */
export const ENTITIES_SLOT = 'Entities in the Current Location';
export type SlotToken = { slot: string; token: string };
/** Control on Layout H (Q52): the shipped roster chip, in place of the four captured entity blocks alone. */
export const CONTROL_TOKENS: readonly SlotToken[] = [{ slot: ENTITIES_SLOT, token: shippedRosterChip() }];

/** The selected blocks, each with the captured block whose place it takes; Entities is the shipped roster chip at scope `selected`. */
export const SELECTED_TOKENS: readonly SlotToken[] = [
  { slot: 'Background Lore', token: '<DICTIONARY|before.selected|format=markdown|header="Background Lore">' },
  { slot: 'Current Location', token: '<LOCATION|selected.markdown|header="Current Location">' },
  { slot: ENTITIES_SLOT, token: shippedRosterChip().replace('<ENTITIES|roster.', '<ENTITIES|selected.') },
  { slot: 'Foreground Lore', token: '<DICTIONARY|selected|format=markdown|header="Foreground Lore">' },
];

/** The default narration prompt's block headers, in template order. */
export const TEMPLATE_ORDER = [...preHSystemPrompt.matchAll(/header="([^"]+)"/g), ...preHSystemPrompt.matchAll(/^## (.+)$/gm)]
  .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
  .map((m) => m[1]);

export type Block = { title: string; text: string };

/** A system prompt cut at its `## ` headers, as the Probe Viewer cuts it; the preamble has an empty title. */
export function splitBlocks(text: string): Block[] {
  return text.split(/^(?=## )/m).filter(Boolean).map((piece) => ({
    title: piece.startsWith('## ') ? piece.slice(3).split('\n')[0].trim() : '',
    text: piece,
  }));
}

/** The body of the block titled `title`, or null when the prompt has none. */
export const blockBody = (blocks: readonly Block[], title: string) => {
  const block = blocks.find((b) => b.title === title);
  return block ? block.text.slice(block.text.indexOf('\n') + 1) : null;
};

/**
 * The captured system prompt with the `replaced` blocks taken out and each rendered block put where its slot
 * sits in template order. Every other block stays byte for byte.
 */
function spliceBlocks(system: string, rendered: readonly { slot: string; text: string }[], replaced: readonly string[]): string {
  const order = (title: string) => {
    const at = TEMPLATE_ORDER.indexOf(title);
    if (at < 0) throw new Error(`"${title}" is not a narration prompt header`);
    return at;
  };
  const kept = splitBlocks(system).filter((b) => !replaced.includes(b.title));
  for (const { slot, text } of rendered) {
    if (!text.trim()) continue;
    const body = `${text.trim()}\n\n`;
    // Before the first kept block that comes later in the template; the preamble always comes first.
    const at = kept.findIndex((b, i) => i > 0 && b.title && order(b.title) > order(slot));
    kept.splice(at < 0 ? kept.length : at, 0, { title: slot, text: body });
  }
  return kept.map((b) => b.text).join('');
}

/** Control's splice: the entity blocks alone give way to the roster. */
export const spliceControl = (system: string, rendered: readonly { slot: string; text: string }[]) => spliceBlocks(system, rendered, ENTITY_TITLES);
/** A selected arm's splice: every broad block and the lore sections give way to the selected ones. */
export const spliceSelected = (system: string, rendered: readonly { slot: string; text: string }[]) => spliceBlocks(system, rendered, REPLACED_TITLES);

/** The request without the plan directive (Q20); a request without one comes back unchanged. */
export function dropPlanDirective(messages: readonly Message[]): Message[] {
  const marker = planDirective('');
  return messages.map((m, i) => {
    if (i !== messages.length - 1 || m.role !== 'user' || typeof m.content !== 'string') return m;
    const at = m.content.indexOf(marker);
    return at < 0 ? m : { ...m, content: m.content.slice(0, at) };
  });
}

type Named = { id: string; name: string; aliases?: readonly string[] };
type Lore = { id: string; name?: string; key?: readonly string[]; value?: string };

/** The runtime state a captured narration prompt shows: where the player is, who is here, and which lore fired. */
export function recoverState(system: string, world: { locations: readonly Named[]; entities: readonly Named[]; lore: readonly Lore[] }) {
  const blocks = splitBlocks(system);
  const placeName = /^- \*\*name:\*\* (.+)$/m.exec(blockBody(blocks, 'Current Location') ?? '')?.[1]?.trim();
  const location = world.locations.find((l) => l.name === placeName) ?? null;
  const byName = (name: string) => world.entities.find((e) => e.name === name || e.aliases?.includes(name));
  const hereNames = [...(blockBody(blocks, 'Entities in the Current Location') ?? '').matchAll(/^- \*\*(.+?)\*\*$/gm)].map((m) => m[1]);
  const hereIds = hereNames.map(byName).filter((e): e is NonNullable<typeof e> => !!e).map((e) => e.id);
  const loreText = [{ role: 'system', content: [blockBody(blocks, 'Background Lore'), blockBody(blocks, 'Foreground Lore')].filter(Boolean).join('\n') }];
  const loreIds = world.lore.filter((e) => !!findSnippet(loreText, snippetWords(e.value))).map((e) => e.id);
  return { locationId: location?.id ?? null, hereIds, unmatchedHere: hereNames.filter((n) => !byName(n)), loreIds };
}

/** The fields that carry runtime state an authored scene cannot know. */
export const RUNTIME_FIELDS = ['traits', 'stats'] as const;

type EntityBlock = { name: string; lines: string[]; rest: string[] };

/**
 * A markdown roster cut into its entity blocks: each `- **Name**` line with the indented lines under it, and
 * as `rest` the lines between it and the next block. The parts joined in order are the roster.
 */
export function entityBlocks(body: string): { head: string[]; blocks: EntityBlock[] } {
  const head: string[] = [];
  const blocks: EntityBlock[] = [];
  for (const line of body.split('\n')) {
    const name = /^- \*\*(.+?)\*\*$/.exec(line)?.[1];
    const block = blocks.at(-1);
    if (name) blocks.push({ name, lines: [line], rest: [] });
    else if (!block) head.push(line);
    else (/^\s+\S/.test(line) && !block.rest.length ? block.lines : block.rest).push(line);
  }
  return { head, blocks };
}

/** A field's line and the deeper lines under it, or null when the block has no such field. */
function fieldTree(lines: readonly string[], field: string): { at: number; length: number } | null {
  const at = lines.findIndex((l) => l.startsWith(`  - **${field}:**`));
  if (at < 0) return null;
  let end = at + 1;
  while (end < lines.length && /^ {4,}/.test(lines[end])) end++;
  return { at, length: end - at };
}

const detailOf = (lines: readonly string[]) => (lines.some((l) => l.startsWith('  - **summary:**')) ? 'summary' : 'description');

/** Every entity block the captured prompt shows, by name, from the four roster blocks. */
export function capturedEntityBlocks(system: string): Map<string, string[]> {
  const blocks = splitBlocks(system);
  const out = new Map<string, string[]>();
  for (const title of ENTITY_TITLES) {
    for (const b of entityBlocks(blockBody(blocks, title) ?? '').blocks) if (!out.has(b.name)) out.set(b.name, b.lines);
  }
  return out;
}

/**
 * A rendered roster with each entity's runtime fields taken from that entity's captured block at the same
 * detail. Returns the text and the names whose block had no captured twin, which keep the authored values.
 */
export function withRuntimeFields(rendered: string, captured: ReadonlyMap<string, readonly string[]>) {
  const { head, blocks } = entityBlocks(rendered);
  const authored: string[] = [];
  for (const block of blocks) {
    const twin = captured.get(block.name);
    const hasFields = RUNTIME_FIELDS.some((f) => fieldTree(block.lines, f));
    if (!twin || detailOf(twin) !== detailOf(block.lines)) {
      if (hasFields) authored.push(block.name);
      continue;
    }
    for (const field of RUNTIME_FIELDS) {
      const mine = fieldTree(block.lines, field);
      const theirs = fieldTree(twin, field);
      const replacement = theirs ? twin.slice(theirs.at, theirs.at + theirs.length) : [];
      if (mine) block.lines.splice(mine.at, mine.length, ...replacement);
      else if (theirs) {
        // A field the authored scene dropped goes where the captured block has it, after the same preceding field.
        const before = twin[theirs.at - 1];
        const at = block.lines.indexOf(before);
        block.lines.splice(at < 0 ? block.lines.length : at + 1, 0, ...replacement);
      }
    }
  }
  return { text: [...head, ...blocks.flatMap((b) => [...b.lines, ...b.rest])].join('\n'), authored };
}

/** The roster without its runtime fields: what two renders of one scene share whatever the stats and traits say. */
export function withoutRuntimeFields(rendered: string): string {
  const { head, blocks } = entityBlocks(rendered);
  for (const { lines } of blocks) {
    for (const field of RUNTIME_FIELDS) {
      const tree = fieldTree(lines, field);
      if (tree) lines.splice(tree.at, tree.length);
    }
  }
  return [...head, ...blocks.flatMap((b) => [...b.lines, ...b.rest])].join('\n');
}

const NOW_LINE = /\n\n(Now you are at [^\n]*)$/;

/**
 * The request's messages with the recall picks' digests in its recap exchange (Q53), built by the app's own
 * history builder. A pick the history already holds, as a digest or as its narration, is left out. A request with
 * no recap gets one ahead of its turns, closed by `nowLine`. Returns the turns it added.
 */
export function withRecall(
  messages: readonly Message[], picks: readonly number[],
  { digests, narrations, nowLine }: { digests: ReadonlyMap<number, string>; narrations: ReadonlyMap<number, string>; nowLine: string },
): { messages: Message[]; added: number[] } {
  const history = messages.slice(1).map((m) => String(m.content));
  const holds = (text: string | undefined) => !!text?.trim() && history.some((h) => h.includes(text.trim()));
  const added = [...new Set(picks)].filter((n) => digests.get(n)?.trim() && !holds(digests.get(n)) && !holds(narrations.get(n))).sort((a, b) => a - b);
  if (!added.length) return { messages: [...messages], added };

  const hasRecap = messages[1]?.content === defaultRecapUserPrompt;
  const reply = hasRecap ? String(messages[2].content) : '';
  const now = NOW_LINE.exec(reply);
  const band: BandTurn[] = [];
  const take = (index: number, text: string | undefined) => {
    if (text?.trim()) band.push({ index, turnId: String(index), userMsg: { role: 'user', content: '' }, gameText: '', summary: text });
  };
  // The captured body as pieces: each logged digest at its turn, and text no log names (the opening's digest) after the piece before it.
  const body = now ? reply.slice(0, now.index) : reply;
  let cursor = 0;
  let last = -1;
  for (const [turn, digest] of [...digests].sort((a, b) => a[0] - b[0])) {
    const at = digest.trim() ? body.indexOf(digest.trim(), cursor) : -1;
    if (at < 0) continue;
    take(last + 0.5, body.slice(cursor, at));
    take(turn, digest);
    cursor = at + digest.trim().length;
    last = turn;
  }
  take(last + 0.5, body.slice(cursor));
  const exchange = (turns: BandTurn[]) => buildBandedHistory({
    turns: [...turns].sort((a, b) => a.index - b.index), contextWindow: Number.MAX_SAFE_INTEGER, promptTokens: 0, maxTokens: 0, verbatimFloor: 0,
    keywords: [], actionEntities: [], rehydrateCap: 0, recapPrompt: defaultRecapUserPrompt, nowLine: now ? now[1] : hasRecap ? undefined : nowLine,
  }).messages as ChatMessage[];
  if (hasRecap && exchange(band)[1]?.content !== reply) throw new Error('the captured recap does not rebuild byte for byte');
  for (const n of added) take(n, digests.get(n));
  return { messages: [messages[0], ...exchange(band), ...messages.slice(hasRecap ? 3 : 1)], added };
}

/** Every record's cosine to the action, closest first. */
export function rankCosines(query: Float32Array, records: readonly { key: string; vec: Float32Array }[]): { key: string; cosine: number }[] {
  return records.map(({ key, vec }) => ({ key, cosine: Number(cosineSimilarity(query, vec).toFixed(3)) })).sort((a, b) => b.cosine - a.cosine);
}

/** How much of a record its own entry carries. A one-liner carries the summary; a name-only entry carries no text. */
export type EntryTier = 'full' | 'summary' | 'oneLiner' | 'nameOnly';
type PromptEntry = { kind: 'e' | 'l' | 'd'; name: string; tier: EntryTier; start: number; end: number };

const PLACE_TITLES = ['Current Location', 'Sublocations', 'Reachable Locations'];
const LORE_TITLES = ['Background Lore', 'Foreground Lore'];

/**
 * Every record entry a markdown narration prompt renders, with its tier and its span. `selectedPlaces` names the
 * places the selection picked: any other place marked not here is a one-liner.
 */
export function promptEntries(system: string, selectedPlaces: ReadonlySet<string> | null = null): PromptEntry[] {
  const out: PromptEntry[] = [];
  let offset = 0;
  for (const block of splitBlocks(system)) {
    const kind = [...ENTITY_TITLES, 'Entities'].includes(block.title) ? 'e' : PLACE_TITLES.includes(block.title) ? 'l' : LORE_TITLES.includes(block.title) ? 'd' : null;
    const at = offset;
    offset += block.text.length;
    if (!kind) continue;
    let entry: PromptEntry | null = null;
    let start = at;
    for (const raw of block.text.split(/(?<=\n)/)) {
      const line = raw.trimEnd();
      const span = { start, end: start + line.length };
      start += raw.length;
      if (!line || line.startsWith('## ')) continue;
      if (kind === 'd') {
        const label = /^([^:\n]+): \S/.exec(line)?.[1];
        if (label) out.push({ kind, name: label, tier: 'full', ...span });
        continue;
      }
      const field = /^(\s*)- \*\*(.+?):\*\*(?: (.*))?$/.exec(line);
      // The current location's own fields sit at the list's top level.
      if (kind === 'l' && block.title === 'Current Location' && field?.[1] === '' && ['name', 'description', 'summary'].includes(field[2]) && (field[2] === 'name' || entry)) {
        if (field[2] === 'name') out.push(entry = { kind, name: field[3] ?? '', tier: 'nameOnly', ...span });
        else Object.assign(entry!, { tier: field[2] === 'summary' ? 'summary' : 'full', end: span.end });
        continue;
      }
      const head = kind === 'l' ? /^- \*\*(.+?):?\*\*(?: (.*))?$/.exec(line) : /^- \*\*(.+?)\*\*(?: \([^)]*\))?(?:: (.*))?$/.exec(line);
      if (head) {
        const text = !!head[2]?.trim();
        out.push(entry = { kind, name: head[1], tier: !text ? 'nameOnly' : kind === 'l' ? 'summary' : 'oneLiner', ...span });
      } else if (entry && /^\s+\S/.test(line)) {
        entry.end = span.end;
        if (kind === 'e' && entry.tier !== 'oneLiner' && field?.[3] && (field[2] === 'description' || field[2] === 'summary')) entry.tier = field[2] === 'description' ? 'full' : 'summary';
        if (kind === 'l' && `${line}\n` === NOT_HERE_LINE && selectedPlaces && !selectedPlaces.has(entry.name) && entry.tier === 'summary') entry.tier = 'oneLiner';
      }
    }
  }
  return out;
}

/**
 * The stricter scorer (Q42, Q52): a needed entity, place or lore entry counts only when its own entry is in the
 * request with the record's text. Name Only and a mention under another record's entry do not count.
 */
export function ownEntry(entries: readonly PromptEntry[], key: string): PromptEntry | null {
  const order: EntryTier[] = ['full', 'summary', 'oneLiner', 'nameOnly'];
  const mine = entries.filter((e) => `${e.kind}:${e.name}` === key).sort((a, b) => order.indexOf(a.tier) - order.indexOf(b.tier));
  return mine[0] ?? null;
}

/** Why a selected arm's request lacks a needed record's text, for the report's miss list. */
export function missCause({ key, off = false, sharedWords = [], nameOnly, carryable, carryover, pronounGate, gatedBy, ranked, threshold, cap }: {
  key: string;
  /** A lore entry switched off this turn, which every key skips (Q28). */
  off?: boolean;
  /** An earlier turn's words in common with the action, which Recall matches on; null when it has no digest. */
  sharedWords?: readonly string[] | null;
  /** The record is in the request by name alone. */
  nameOnly: boolean;
  /** The previous turn named it. */
  carryable: boolean;
  /** The arm runs the Carryover key. */
  carryover: boolean;
  /** The arm's Pronoun gate kept this entity out: the action holds a pronoun, and names another entity. */
  pronounGate: boolean;
  /** The records the action names. */
  gatedBy: readonly string[];
  /** Its kind's cosines, closest first. */
  ranked: readonly { key: string; cosine: number }[];
  threshold: number;
  cap: number;
}): string {
  const at = ranked.findIndex((r) => r.key === key);
  if (key.startsWith('t:')) {
    const why = !sharedWords ? 'it has no digest' : sharedWords.length ? `its digest shares ${sharedWords.join(', ')}, but ${RECALL_LIMIT} turns match better` : 'its digest shares no word with the action';
    return `Recall: ${why}${at < 0 ? '' : `; cosine ${ranked[at].cosine.toFixed(2)}, rank ${at + 1}`}`;
  }
  if (off) return `switched off this turn, so every key skips it${carryable ? '; named last turn' : ''}`;
  const cosine = at < 0 ? 'no cosine'
    : `cosine ${ranked[at].cosine.toFixed(2)}, rank ${at + 1}: ${ranked[at].cosine < threshold ? `below ${threshold}` : `over the cap of ${cap}`}`;
  const heldBy = pronounGate ? `the Pronoun gate held it back, since the action names ${gatedBy.filter((k) => k.startsWith('e:')).join(', ')}`
    : !carryover ? 'this arm has no Carryover key'
    : `Carryover held it back, since the action names ${gatedBy.join(', ')}`;
  const carried = carryable ? `; named last turn, but ${heldBy}` : '';
  return `${nameOnly ? 'here, sent by name only' : 'no key found it'}; ${cosine}${carried}`;
}

/** One selected record as the run record lists it: its kind and name, tier, and the keys that found it. */
export function selectedItem(record: SelectedRecord, nameOf: (kind: 'entity' | 'location' | 'lore', id: string) => string) {
  const keys = record.keys.map((k) => (k.similarity === undefined ? k.key : `${k.key} ${k.similarity.toFixed(2)}`));
  if (record.kind === 'turn') return { key: `t:${record.id}`, keys };
  const kind = { entity: 'e', location: 'l', lore: 'd' }[record.kind];
  const name = nameOf(record.kind, record.id);
  return record.kind === 'lore' ? { key: `${kind}:${name}`, keys } : { key: `${kind}:${name}`, tier: record.tier, keys };
}

/** A seeded shuffle, so a blind batch's order is fixed by its seed and says nothing about the arm. */
export function shuffled<T>(items: readonly T[], seed: number): T[] {
  let s = seed >>> 0 || 1;
  const next = () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** The labelers' items in seeded order, numbered after the shuffle so neither an id nor its neighbors give away the arm or case. */
export function blindItems<K, T extends object>(entries: readonly { key: K; text: T }[], seed: number) {
  return shuffled(entries, seed).map((x, i) => ({ key: x.key, item: { id: `n${String(i + 1).padStart(4, '0')}`, ...x.text } }));
}

export type FactError = { quote: string; record: string; kind: 'contradicts' | 'invents'; note?: string };
export type BlindLabel = { id: string; errors: FactError[] };

/** The labelers' labels by blind id; an id labeled twice or never is an error. */
export function joinById<T extends { id: string }>(ids: readonly string[], labels: readonly T[]): Map<string, T> {
  const out = new Map<string, T>();
  for (const label of labels) {
    if (out.has(label.id)) throw new Error(`blind id ${label.id} is labeled twice`);
    out.set(label.id, label);
  }
  const missing = ids.filter((id) => !out.has(id));
  if (missing.length) throw new Error(`${missing.length} blind ids have no label: ${missing.slice(0, 5).join(', ')}`);
  return out;
}

/** Fact errors per record id from the labelers' files. */
export const joinLabels = (ids: readonly string[], labels: readonly BlindLabel[]): Map<string, FactError[]> =>
  new Map([...joinById(ids, labels)].map(([id, label]) => [id, label.errors]));

/** How a labeler reads each needed record's kind, by the scorer's key prefix. */
export const RECORD_WORDS = { e: 'character or thing', l: 'place', d: 'lore' } as const;
type RecordPrefix = keyof typeof RECORD_WORDS;
/** The labeler's `kind: name` record line as a scorer key, or null for an earlier turn. */
const keyOfLabel = (record: string) => {
  const [word, name] = record.split(/: (.*)/s);
  const prefix = (Object.keys(RECORD_WORDS) as RecordPrefix[]).find((p) => RECORD_WORDS[p] === word);
  return prefix ? `${prefix}:${name}` : null;
};

export type ScoredRecord = {
  case: string; arm: string; input: { run?: unknown };
  metrics: { inPrompt?: number | null; factErrors?: number | null };
  items: { key: string; status?: string }[];
  factErrors: FactError[];
};

/** The turns the iteration's evidence came from, starred with every arm's output. */
export const EVIDENCE_TURNS = [
  { turn: 'vane-hollow/names#13', note: 'evidence: the Tessin visit' },
  { turn: 'emberwatch/roles#6', note: 'evidence: the innkeeper' },
] as const;

/** A record's sample turn: its case without the run suffix. */
const turnOf = (c: string) => c.replace(/ r\d+$/, '');

/**
 * The cases to read, per arm against the in-batch control: an error on a needed record the arm's prompt lacks and
 * control's held; a needed record lost, once per sample turn; a case 2 or more errors over control; and every arm's
 * output on an evidence turn.
 */
export function starCases(records: readonly ScoredRecord[], evidence: readonly { turn: string; note: string }[] = EVIDENCE_TURNS) {
  const stars: { case: string; arm: string; note: string }[] = [];
  const held = (r: ScoredRecord, key: string) => r.items.some((i) => i.key === key && i.status === 'in prompt');
  for (const r of records) {
    const notes: string[] = evidence.filter((e) => e.turn === turnOf(r.case)).map((e) => e.note);
    const base = records.find((x) => x.case === r.case && x.arm === 'control');
    if (r.arm === 'control' || !base) {
      if (notes.length) stars.push({ case: r.case, arm: r.arm, note: notes.join('; ') });
      continue;
    }
    const dropped = r.factErrors.filter((e) => {
      const key = keyOfLabel(e.record);
      return key && !held(r, key) && held(base, key);
    });
    if (dropped.length) notes.push(`errs on ${[...new Set(dropped.map((e) => e.record))].join(', ')}, which control's prompt held`);
    const lost = (r.metrics.inPrompt ?? 0) < (base.metrics.inPrompt ?? 0);
    if (lost && r.input.run === 1) notes.push(`holds ${r.metrics.inPrompt} needed vs control ${base.metrics.inPrompt}`);
    const extra = (r.metrics.factErrors ?? 0) - (base.metrics.factErrors ?? 0);
    if (extra >= 2) notes.push(`${r.metrics.factErrors} fact errors vs control ${base.metrics.factErrors}`);
    if (notes.length) stars.push({ case: r.case, arm: r.arm, note: notes.join('; ') });
  }
  return stars;
}

/** The names a markdown prompt marks not here: each entry above a Not here line, and each name-only roster mark. */
export function notHereNames(prompt: string): string[] {
  const names: string[] = [];
  let entry: string | null = null;
  for (const line of prompt.split('\n')) {
    const head = /^- \*\*(.+?):?\*\*/.exec(line);
    if (head) entry = head[1];
    else if (line === NOT_HERE_LINE.trimEnd() && entry) names.push(entry);
    for (const part of line.split(', ')) if (part.endsWith(NOT_HERE_SUFFIX)) names.push(part.slice(0, -NOT_HERE_SUFFIX.length));
  }
  return [...new Set(names)];
}

export type NotHereRecord = ScoredRecord & { notHere?: readonly string[] };

/** Per selected arm: fact errors on the records its prompt marks not here, beside control's errors on the same records in the same case. */
export function notHereErrors(records: readonly NotHereRecord[]) {
  // Only characters, things and places carry the mark.
  const nameOf = (e: FactError) => {
    const key = keyOfLabel(e.record);
    return key && key[0] !== 'd' ? key.slice(2) : undefined;
  };
  const on = (r: NotHereRecord | undefined, names: ReadonlySet<string>) => (r?.factErrors ?? []).filter((e) => names.has(nameOf(e) ?? '')).length;
  const arms = [...new Set(records.map((r) => r.arm))].filter((a) => a !== 'control');
  return arms.map((arm) => {
    const rs = records.filter((r) => r.arm === arm);
    let marked = 0, errors = 0, controlErrors = 0;
    for (const r of rs) {
      const names = new Set(r.notHere ?? []);
      marked += names.size;
      errors += on(r, names);
      controlErrors += on(records.find((x) => x.case === r.case && x.arm === 'control'), names);
    }
    return { arm, marked, errors, controlErrors };
  });
}

/** The mean of the numbers given, or null for none. */
export const mean = (values: readonly (number | null | undefined)[]) => {
  const xs = values.filter((v): v is number => typeof v === 'number');
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
};
