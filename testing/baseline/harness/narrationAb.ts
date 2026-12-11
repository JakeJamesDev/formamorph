// Narration A/B helpers: the selected arm's request spliced from a captured one, the runtime state a captured
// prompt shows, and the blind fact-error batches. Pure, so the probe and its tests share them.
import { planDirective } from '@/components/game/GamePrompts';
import { preHSystemPrompt } from './preLayoutH';
import type { SelectedRecord } from '@/lib/contextSelection';
import { NOT_HERE_LINE, NOT_HERE_SUFFIX } from '@/lib/locationContext';
import { findSnippet, snippetWords, type Message } from './retrievalScore';

/** The captured prompt's blocks the selected chips replace (Q11, Q33). */
export const REPLACED_TITLES = [
  'Background Lore', 'Current Location', 'Sublocations', 'Reachable Locations', 'Entities in the Current Location',
  'Entities in Sublocations', 'Entities in Reachable Locations', 'Entities Known Here', 'Foreground Lore',
] as const;

/** The selected Entities block's opening line: what the block holds and what the not-here mark means (Q33). */
export const SELECTED_ENTITIES_PRE = 'An entity is a character, creature, or object. These entries describe the entities this turn involves. An entry marked Not here is elsewhere when the turn starts. It joins the scene when the player\'s action goes to it or calls for it.';

/** The selected blocks, each with the captured block whose place it takes. */
export const SELECTED_TOKENS = [
  { slot: 'Background Lore', token: '<DICTIONARY|before.selected|format=markdown|header="Background Lore">' },
  { slot: 'Current Location', token: '<LOCATION|selected.markdown|header="Current Location">' },
  { slot: 'Entities in the Current Location', token: `<ENTITIES|selected.norange.nodescription.markdown|pre="${SELECTED_ENTITIES_PRE}\n\n"|header="Entities">` },
  { slot: 'Foreground Lore', token: '<DICTIONARY|selected|format=markdown|header="Foreground Lore">' },
] as const;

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
 * The captured system prompt with the replaced blocks taken out and each rendered selected block put where its
 * slot sits in template order. Every other block stays byte for byte.
 */
export function spliceSelected(system: string, selected: readonly { slot: string; text: string }[]): string {
  const order = (title: string) => {
    const at = TEMPLATE_ORDER.indexOf(title);
    if (at < 0) throw new Error(`"${title}" is not a narration prompt header`);
    return at;
  };
  const kept = splitBlocks(system).filter((b) => !(REPLACED_TITLES as readonly string[]).includes(b.title));
  for (const { slot, text } of selected) {
    if (!text.trim()) continue;
    const body = `${text.trim()}\n\n`;
    // Before the first kept block that comes later in the template; the preamble always comes first.
    const at = kept.findIndex((b, i) => i > 0 && b.title && order(b.title) > order(slot));
    kept.splice(at < 0 ? kept.length : at, 0, { title: slot, text: body });
  }
  return kept.map((b) => b.text).join('');
}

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

const ENTITY_TITLES = ['Entities in the Current Location', 'Entities in Sublocations', 'Entities in Reachable Locations', 'Entities Known Here'];
/** The fields that carry runtime state an authored scene cannot know. */
export const RUNTIME_FIELDS = ['traits', 'stats'] as const;

type EntityBlock = { name: string; lines: string[] };

/** A markdown roster cut into its entity blocks: each `- **Name**` line with the indented lines under it. */
export function entityBlocks(body: string): { head: string[]; blocks: EntityBlock[]; tail: string[] } {
  const head: string[] = [];
  const blocks: EntityBlock[] = [];
  const tail: string[] = [];
  for (const line of body.split('\n')) {
    const name = /^- \*\*(.+?)\*\*$/.exec(line)?.[1];
    if (name) blocks.push({ name, lines: [line] });
    else if (blocks.length && /^\s+\S/.test(line) && !tail.length) blocks.at(-1)!.lines.push(line);
    else (blocks.length ? tail : head).push(line);
  }
  return { head, blocks, tail };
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
  const { head, blocks, tail } = entityBlocks(rendered);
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
  return { text: [...head, ...blocks.flatMap((b) => b.lines), ...tail].join('\n'), authored };
}

/** One selected record as the run record lists it: its kind and name, tier and here mark, and the keys that found it. */
export function selectedItem(record: SelectedRecord, nameOf: (kind: 'entity' | 'location' | 'lore', id: string) => string) {
  const keys = record.keys.map((k) => (k.similarity === undefined ? k.key : `${k.key} ${k.similarity.toFixed(2)}`));
  if (record.kind === 'turn') return { key: `t:${record.id}`, keys };
  const kind = { entity: 'e', location: 'l', lore: 'd' }[record.kind];
  const name = nameOf(record.kind, record.id);
  return record.kind === 'lore' ? { key: `${kind}:${name}`, keys } : { key: `${kind}:${name}`, tier: record.tier, here: record.here, keys };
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

/** Fact errors per record id from the labelers' files; an id labeled twice or never is an error. */
export function joinLabels(ids: readonly string[], labels: readonly BlindLabel[]): Map<string, FactError[]> {
  const out = new Map<string, FactError[]>();
  for (const label of labels) {
    if (out.has(label.id)) throw new Error(`blind id ${label.id} is labeled twice`);
    out.set(label.id, label.errors);
  }
  const missing = ids.filter((id) => !out.has(id));
  if (missing.length) throw new Error(`${missing.length} blind ids have no label: ${missing.slice(0, 5).join(', ')}`);
  return out;
}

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
