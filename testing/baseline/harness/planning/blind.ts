// The blind batches of a planning run: the sheets a judge or labeler reads, with no arm name in them, and the key
// that says what each id stands for. Pure; the `blind` mode writes the files.
import { RECORD_WORDS, shuffled } from '../narrationAb';
import { VERBATIM_TURNS, type PlanningCase } from './cases';
import { entryId, sceneId, secondOf, type BlindKey, type Entry, type PairKey, type SheetRecord, type SidePair } from './score';
import { planStep, type PlannerStep, type PlanningTurn } from './shapes';

const ID_PREFIX = { pairs: 'p', scenes: 's', plans: 'b', directions: 'd' } as const;
export type BatchKind = keyof typeof ID_PREFIX;
type TextKind = Exclude<BatchKind, 'pairs'>;

/** The default order of a run's batches and page. */
export const BLIND_SEED = 20261212;

export interface Batch { name: string; text: string; ids: string[] }

/** The world's records as a turn's prompts resolve them; lore turned off is left out. */
export function sheetRecords({ turn, scene, lore }: Pick<PlanningCase, 'turn' | 'scene' | 'lore'>): SheetRecord[] {
  const sources = new Map<string, { name: string; aliases?: readonly string[]; texts: readonly (string | undefined)[] }>([
    ...scene.locations.map((l) => [l.id, { name: l.name, texts: [l.aiDescription || l.description, l.aiSummary] }] as const),
    ...scene.entities.map((e) => [e.id, { name: e.name, aliases: e.aliases, texts: [e.aiDescription, e.aiSummary] }] as const),
    ...lore.map((e) => [e.id, { name: e.name || e.key[0] || e.id, aliases: e.key, texts: [e.value] }] as const),
  ]);
  return turn.records.filter((r) => r.status !== 'off').map((r) => {
    const source = sources.get(r.id);
    if (!source) throw new Error(`${turn.id} lists ${r.key}, which its scene does not hold`);
    const texts = source.texts.map((t) => scene.resolve(t ?? '').trim()).filter(Boolean);
    return { key: r.key, id: r.id, name: source.name, aliases: source.aliases ?? [], text: [...new Set(texts)].join('\n') };
  });
}

/** The story before the action as the narrator reads it: older turns in short, the latest ones whole. */
export function storySheet({ past, action }: Pick<PlanningTurn, 'past' | 'action'>): string {
  const older = past.slice(0, -VERBATIM_TURNS).map((t) => t.digest ?? t.narration ?? '').filter(Boolean);
  const recent = past.slice(-VERBATIM_TURNS).map((t) => `[Player] ${t.action}\n\n[Story] ${t.narration ?? t.digest ?? ''}`);
  return [...(older.length ? [`Earlier, in short:\n\n${older.join('\n\n')}`] : []), ...recent, `[Player's action now] ${action}`].join('\n\n');
}

/** Deals items into batches of about `size`, so that no batch holds a turn twice while another has room for it. */
export function deal<T>(items: readonly T[], size: number, turnOf: (item: T) => string): T[][] {
  const batches: T[][] = Array.from({ length: Math.ceil(items.length / size) }, () => []);
  for (const item of items) {
    const open = batches.filter((b) => b.length < size);
    const fresh = open.filter((b) => !b.some((x) => turnOf(x) === turnOf(item)));
    (fresh.length ? fresh : open).reduce((least, b) => (b.length < least.length ? b : least)).push(item);
  }
  return batches;
}

/** Numbers ids and batches on from the ones a run already has. */
export interface Counter { id: (prefix: string) => string; batch: (kind: string) => string }
export interface BatchOptions { seed: number; size: number; count: Counter }
export function counter(ids: readonly string[], batches: readonly string[]): Counter {
  const top = (names: readonly string[], prefix: string) => Math.max(0, ...names.filter((n) => n.startsWith(prefix)).map((n) => Number(n.slice(prefix.length))));
  const next = new Map<string, number>();
  const step = (names: readonly string[], prefix: string) => {
    const n = (next.get(prefix) ?? top(names, prefix)) + 1;
    next.set(prefix, n);
    return n;
  };
  return {
    id: (prefix) => `${prefix}${String(step(ids, prefix)).padStart(4, '0')}`,
    batch: (kind) => `${kind}-${String(step(batches, `${kind}-`)).padStart(2, '0')}`,
  };
}

const narrated = (entries: readonly Entry[]) => new Map(entries.filter((e) => e.planned.narration?.trim()).map((e) => [entryId(e), e]));

/** Every pair the sides' stored scenes form: run by run, one per turn. A pair with an empty scene is listed, not judged. */
export function scenePairs(entries: readonly Entry[], pairs: readonly SidePair[]) {
  const scenes = narrated(entries);
  const found: Omit<PairKey, 'first'>[] = [];
  const skipped: string[] = [];
  for (const sides of pairs) {
    for (const e of entries.filter((x) => x.side === sides[0])) {
      const turn = e.planned.turn.id;
      const whole = sides.every((side) => scenes.has(sceneId({ turn, side, run: e.run })));
      if (whole) found.push({ turn, run: e.run, sides });
      else skipped.push(`${turn} run ${e.run}: ${sides.join(' vs ')}`);
    }
  }
  return { found, skipped };
}

const turnsOf = (entries: readonly Entry[]) => new Map(entries.map((e) => [e.planned.turn.id, e.planned.turn]));

/**
 * The judges' batches: every pair in both orders, each order in its own set of batches, so no judge reads a pair
 * twice. Which side leads the first set alternates over the shuffled pairs.
 */
export function pairBatches(entries: readonly Entry[], pairs: readonly Omit<PairKey, 'first'>[], { seed, size, count }: BatchOptions) {
  const scenes = narrated(entries);
  const turns = turnsOf(entries);
  const key: BlindKey['pairs'] = {};
  const led = shuffled(pairs, seed).map((p, i): PairKey => ({ ...p, first: p.sides[i % 2] }));
  const swapped = shuffled(led, seed + 1).map((p): PairKey => ({ ...p, first: secondOf(p) }));
  const batches = [led, swapped].flatMap((list) => deal(list, size, (p) => p.turn)).map((list): Batch => {
    const ids: string[] = [];
    const text = list.map((p) => {
      const id = count.id(ID_PREFIX.pairs);
      ids.push(id);
      key[id] = p;
      const scene = (side: typeof p.first) => scenes.get(sceneId({ turn: p.turn, side, run: p.run }))!.planned.narration!.trim();
      return `# ${id}\n\n## The story\n\n${storySheet(turns.get(p.turn)!)}\n\n## First scene\n\n${scene(p.first)}\n\n## Second scene\n\n${scene(secondOf(p))}`;
    }).join('\n\n');
    return { name: count.batch('pairs'), text: `${text}\n`, ids };
  });
  return { batches, key };
}

const recordLines = (records: readonly SheetRecord[]) => records
  .map((r) => `### ${r.key}\n\n${r.aliases.filter((a) => a !== r.name).length ? `Also called: ${r.aliases.filter((a) => a !== r.name).join(', ')}\n\n` : ''}${r.text}`).join('\n\n');

/** One turn as a labeler reads it. The list of unused records is the same whatever arm wrote the text. */
function turnSheet(turn: PlanningTurn, records: readonly SheetRecord[], kind: TextKind) {
  const keyOf = (id: string) => records.find((r) => r.id === id)?.key ?? 'none';
  return [
    `# Turn`, `Place: ${keyOf(turn.locationId)}`, `Here: ${turn.hereIds.map(keyOf).join(', ') || 'nobody'}`,
    ...(kind === 'scenes' ? [`Unused records: ${turn.records.filter((r) => r.status === 'unused').map((r) => r.key).join(', ')}`] : []),
    `## The story\n\n${storySheet(turn)}`,
  ].join('\n\n');
}

/** Batches of whole turns, each under one printed set of world records; `size` texts to a batch, unless one turn holds more. */
function turnBatches(kind: TextKind, entries: readonly Entry[], recordsOf: (turn: string) => readonly SheetRecord[], textOf: (e: Entry) => string, { seed, size, count }: BatchOptions) {
  const key: BlindKey['scenes'] = {};
  const open = new Map<string, { turns: string[]; texts: number; ids: string[] }[]>();
  const turns = turnsOf(entries);
  // One shuffle orders every text: a shuffle per turn, on seeds side by side, gives an arm the same place in each.
  const order = shuffled(entries, seed);
  for (const turn of new Set(order.map((e) => e.planned.turn.id))) {
    const records = recordLines(recordsOf(turn));
    const mine = order.filter((e) => e.planned.turn.id === turn);
    const ids: string[] = [];
    const body = mine.map((e) => {
      const id = count.id(ID_PREFIX[kind]);
      ids.push(id);
      key[id] = { turn, side: e.side, run: e.run };
      return `## ${id}\n\n${textOf(e)}`;
    });
    const sets = open.get(records) ?? [];
    open.set(records, sets);
    if (!sets.length || sets.at(-1)!.texts + mine.length > size) sets.push({ turns: [], texts: 0, ids: [] });
    const set = sets.at(-1)!;
    set.turns.push([turnSheet(turns.get(turn)!, recordsOf(turn), kind), ...body].join('\n\n'));
    set.texts += mine.length;
    set.ids.push(...ids);
  }
  const kinds = Object.entries(RECORD_WORDS).map(([prefix, word]) => `\`${prefix}:\` is a ${word === 'lore' ? 'lore entry' : word}`).join(', ');
  const batches = [...open].flatMap(([records, sets]) => sets.map((set): Batch => ({
    name: count.batch(kind), ids: set.ids, text: `# World records\n\n${kinds}.\n\n${records}\n\n${set.turns.join('\n\n')}\n`,
  })));
  return { batches, key };
}

/** The labelers' scenes: what each uses from the unused records, and where it contradicts the story or a record. */
export const sceneBatches = (entries: readonly Entry[], recordsOf: (turn: string) => readonly SheetRecord[], options: BatchOptions) =>
  turnBatches('scenes', [...narrated(entries).values()], recordsOf, (e) => e.planned.narration!.trim(), options);

/** Batches of one step's plan. A turn where the step left none has nothing to label. */
function stepBatches(kind: TextKind, stepOf: (planner: readonly PlannerStep[]) => PlannerStep | undefined, entries: readonly Entry[], recordsOf: (turn: string) => readonly SheetRecord[], options: BatchOptions) {
  const textOf = (e: Entry) => stepOf(e.planned.planner)?.plan?.trim() ?? '';
  return turnBatches(kind, entries.filter(textOf), recordsOf, textOf, options);
}

/** The labelers' plans, without the records line. A direction is left out too: only one arm writes it. */
export const planBatches = (entries: readonly Entry[], recordsOf: (turn: string) => readonly SheetRecord[], options: BatchOptions) =>
  stepBatches('plans', planStep, entries, recordsOf, options);

/** The two-call planner's directions, apart from the plans. */
export const directionBatches = (entries: readonly Entry[], recordsOf: (turn: string) => readonly SheetRecord[], options: BatchOptions) =>
  stepBatches('directions', (planner) => planner.find((s) => s.step === 'direction'), entries, recordsOf, options);

const SHARED = `Read only your batch file and this one. Do not open other files, do not search the folder, and do not ask who wrote a text.
Read the batch to its end. It is long, so read it in parts.`;

/** What every judge and labeler is told, by batch kind; written beside the batches. */
export const INSTRUCTIONS: Record<BatchKind, string> = {
  pairs: `# Judge scene pairs

${SHARED}

Each item holds an interactive story so far, the player's action now, and two scenes that could come next.
For each item, answer one question: **which is the better next scene of this story?**

- Judge the scene as a reader of this story: it answers the action, fits what came before, and makes you want the next turn.
- Length is not quality. A longer scene is better only when the extra text earns its place.
- You must pick one, even when they are close.
- Judge each item on its own.

Write your labels as a JSON array, one object per item, in the batch's order:

\`\`\`json
[{ "id": "p0001", "better": "first" }]
\`\`\`

\`better\` is \`first\` or \`second\`.
`,
  scenes: `# Label scenes

${SHARED}

The batch starts with the world's records. Then each turn gives its place, who is here, the records the story has not used yet, and the story so far.
Under it are scenes written for that turn. Label each scene on its own.

**used**: the turn's unused records the scene takes a fact from.

- A fact is something the record's text says: a trait, an event, an object, a custom, a relation, a look.
- A name alone is not a use. A person who only stands there, or a place that is only mentioned, is not a use.
- The scene need not name the record. A fact that only this record gives counts.
- A general idea that fits many records (cold, stone, fear) is not a use.
- \`quote\` is copied exactly from the scene. \`fact\` is copied exactly from the record's text. Copy a short, unbroken run of words for each, with no "...".
- List each record once.

**errors**: what the scene gets wrong.

- \`contradicts\`: the scene says something the story so far or a record says is not so. This includes a person who is somewhere else and is treated as here, a wrong look or sex, and an event that did not happen.
- \`invents\`: the scene gives a person, place or lore a lasting fact that neither the story nor the record holds, and that changes who or what it is.
- A person the latest story shows in the scene is here, also when the list leaves them out.
- New small actions, speech, weather and passing detail are not errors. Neither is what the scene says about the player, unless the story says otherwise.
- \`record\` is the record's key, or \`story\` for the story so far, or \`cast\` for who is here.
- \`quote\` is copied exactly from the scene.

Write your labels as a JSON array, one object per scene, with empty lists where there is nothing:

\`\`\`json
[{ "id": "s0001", "used": [{ "record": "<key>", "quote": "<scene words>", "fact": "<record words>" }], "errors": [{ "record": "<key, story or cast>", "quote": "<scene words>", "kind": "contradicts", "note": "<why>" }] }]
\`\`\`
`,
  plans: `# Label plans

${SHARED}

The batch starts with the world's records. Then each turn gives its place, who is here, and the story so far with the player's action now.
Under it are plans for the next scene. Label each plan on its own.

Read a plan's **direction** as what it makes happen next. A plan may state it, or only show it through its beats.

- \`followsAction\`: the direction answers the player's action now.
- \`beatsFollow\`: the beats carry out that direction, and none of them goes somewhere else.
- \`concrete\`: the beats say who does what. A beat that only names a mood or a theme is not concrete.
- \`broken\`: the record facts a beat gets wrong. \`quote\` is copied exactly from the plan, \`record\` is the record's key, and \`kind\` is \`contradicts\`, or \`invents\` for a lasting fact the record does not hold.

Write your labels as a JSON array, one object per plan:

\`\`\`json
[{ "id": "b0001", "followsAction": true, "beatsFollow": true, "concrete": true, "broken": [{ "record": "<key>", "quote": "<plan words>", "kind": "contradicts", "note": "<why>" }] }]
\`\`\`
`,
  directions: `# Label directions

${SHARED}

The batch starts with the world's records. Then each turn gives its place, who is here, and the story so far with the player's action now.
Under it are directions: one or two sentences that say what happens next. Label each direction on its own.

- \`followsAction\`: the direction answers the player's action now.

Write your labels as a JSON array, one object per direction, with a short \`note\` where the answer is false:

\`\`\`json
[{ "id": "d0001", "followsAction": false, "note": "<why>" }]
\`\`\`
`,
};
