// Narration A/B probe: replays the captured narration requests of the retrieval captures on Layout H (control: the
// shipped roster chip) and with Context Selection's `selected` chips spliced in, under two key sets.
//   npm run probe:narration-ab -- --cheap                 coverage and prompt tokens on every captured turn, no narration
//   npm run probe:narration-ab -- --requests              the same on the pre-registered sample, with the misses and their causes
//   npm run probe:narration-ab -- --rescore <run dir>     re-scores a run's stored requests with the stricter scorer, offline
//   npm run probe:narration-ab -- --ab [--runs 5]         the pre-registered sample, live narration per arm per run
//   npm run probe:narration-ab -- --blind <run dir> [--batches 10] [--seed n]   writes the blind fact-error batches
//   npm run probe:narration-ab -- --score <run dir>       joins the labels, reports the bar, stars the cases to read
//   npm run probe:narration-ab -- --make-sample           writes the sample file once; it never overwrites one
//   npm run probe:narration-ab -- --show <world>/<names|roles>#<turn>   prints one turn's three arm prompts, no network
//   --runs-root <dir>   where the captures are read and runs written (default testing/baseline/runs)
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { defaultNowLinePrompt, defaultSystemPrompt } from '@/components/game/GamePrompts';
import { preHSystemPrompt } from './preLayoutH';
import { HOSTED_ENDPOINT } from '@/contexts/settingsDefaults';
import { authoredChipScene, type AuthoredWorld } from '@/lib/chipValues/authoredScene';
import type { ChipScene } from '@/lib/chipValues/chipScene';
import { chipValues } from '@/lib/chipValues/chipValues';
import {
  DEFAULT_SELECTION_SETTINGS, hasPronoun, namedRecordIds, selectContext, selectionEmbedText, type SelectedRecord, type SelectionSettings, type SelectionVectors,
} from '@/lib/contextSelection';
import { renderPromptTemplate } from '@/lib/promptTemplate';
import { extractKeywords } from '@/lib/turnBanding';
import { entryEmbedText, entryVectorKey } from '@/lib/semanticDictionary';
import { migrateWorld } from '@/lib/version';
import type { DictionaryEntry, GameLocation } from '@/types';
import { nodeTextEmbedder } from './help-node-embedder';
import { openRun, promptHash, RUNS_DIR } from './runRecord.mjs';
import {
  blindItems, blockBody, capturedEntityBlocks, CONTROL_TOKENS, dropPlanDirective, ENTITIES_SLOT, joinLabels, mean, missCause, notHereErrors, notHereNames, ownEntry, promptEntries, rankCosines,
  recoverState, SELECTED_TOKENS, RECORD_WORDS, selectedItem, splitBlocks, spliceControl, spliceSelected, starCases, withoutRuntimeFields, withRecall, withRuntimeFields,
  type BlindLabel, type EntryTier, type FactError,
} from './narrationAb';
import { findSnippet, indexWorld, locateRecord, neededKeys, snippetWords, type Message, type RetrievalWorld, type TurnNeed } from './retrievalScore';
import { measureTokens } from '../viewer/runStore.mjs';
import { splitSections, textKey } from '../viewer/runLoader.mjs';

const ROOT = process.cwd();
const BASE = path.join(ROOT, 'testing/baseline');
const SAMPLE_FILE = 'testing/baseline/narration-ab-sample.json';
const LABEL_FILES = { scripted: 'testing/baseline/retrieval-labels.json', choice: 'testing/baseline/retrieval-choice-labels.json' };
// The prototype captures, which the choice labels were written against.
const SOURCES: Record<WorldKey, string> = { emberwatch: 'retrieval/2026-12-10T22-03-55-469Z', 'vane-hollow': 'retrieval/2026-12-10T22-04-01-499Z' };
const WORLDS = ['emberwatch', 'vane-hollow'] as const;
type WorldKey = typeof WORLDS[number];
type Script = 'names' | 'roles';
type Arm = { id: string; description: string; settings: Partial<SelectionSettings> | null; oneLiners: boolean };
const ARMS = [
  { id: 'control', description: 'Layout H: the shipped roster chip in place of the four captured entity blocks, plan directive dropped', settings: null, oneLiners: false },
  { id: 'selected-oneline', description: 'The same chip at scope selected, with one-liners, the selected Location and Dictionary chips and the recall digests; the default keys, Pronoun gated', settings: {}, oneLiners: true },
  {
    id: 'selected-carryover', description: 'As selected-oneline, plus the Carryover key and an ungated Pronoun key',
    settings: { keys: [...DEFAULT_SELECTION_SETTINGS.keys, 'carryover'], pronounGated: false }, oneLiners: true,
  },
] as const satisfies readonly Arm[];
type ArmId = typeof ARMS[number]['id'];

const argv = process.argv.slice(2).filter((a) => a !== '--');
const opt = (name: string) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined);
const readJson = <T,>(file: string) => JSON.parse(readFileSync(file, 'utf8')) as T;
// The run folders the captures are read from and new runs are written to; the viewer reads the main checkout's.
const RUNS = path.resolve(opt('--runs-root') ?? RUNS_DIR);

type CaptureLine =
  | { arm: Script; turn: number; type: 'narration'; action: string; messages: Message[]; params?: Record<string, unknown>; reply: string }
  | { arm: Script; turn: number; type: 'digest'; digest: string }
  | { arm: Script; turn: number; type: 'scored' };

/** One captured narration with what the turn knew: the earlier replies and the digests that had landed. */
type Turn = {
  world: WorldKey; script: Script; turn: number; action: string; messages: Message[]; params: Record<string, unknown>;
  actions: Map<number, string>; narrations: Map<number, string>; digests: Map<number, string>; need: TurnNeed | null; labelSource: 'scripted' | 'choice' | null;
};
const caseOf = (t: Pick<Turn, 'world' | 'script' | 'turn'>) => `${t.world}/${t.script}#${t.turn}`;
/** The world, script and turn a case id names, or null for one `caseOf` did not write. */
function parseCase(id: string): Pick<Turn, 'world' | 'script' | 'turn'> | null {
  const [, world, script, turn] = /^([\w-]+)\/(names|roles)#(\d+)/.exec(id) ?? [];
  return WORLDS.includes(world as WorldKey) ? { world: world as WorldKey, script: script as Script, turn: Number(turn) } : null;
}
type Embed = (texts: string[]) => Promise<Float32Array[]>;

type SampleEntry = { world: WorldKey; script: Script; turn: number; kind: 'named' | 'role' | 'choice' };
type Sample = { note: string; turns: SampleEntry[] };

const scriptedLabels = readJson<Record<string, Record<string, TurnNeed>>>(path.join(ROOT, LABEL_FILES.scripted));
const choiceLabels = readJson<Record<string, Record<string, TurnNeed & { action: string }>>>(path.join(ROOT, LABEL_FILES.choice));
const scripts = readJson<Record<string, { world: string; names: (string | null)[] }>>(path.join(BASE, 'retrieval-scripts.json'));

/** Every captured narration of a world in capture order, each with the replies and digests it could have seen. */
function loadTurns(world: WorldKey): Turn[] {
  const lines = readFileSync(path.join(RUNS, SOURCES[world], 'capture.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as CaptureLine);
  const seen: Record<Script, { actions: Map<number, string>; narrations: Map<number, string>; digests: Map<number, string> }> = {
    names: { actions: new Map(), narrations: new Map(), digests: new Map() }, roles: { actions: new Map(), narrations: new Map(), digests: new Map() },
  };
  const turns: Turn[] = [];
  for (const line of lines) {
    const s = seen[line.arm];
    if (line.type === 'digest') s.digests.set(line.turn, line.digest);
    if (line.type !== 'narration') continue;
    const scripted = scripts[world].names[line.turn - 1] != null ? scriptedLabels[world]?.[String(line.turn)] : undefined;
    const choice = choiceLabels[world]?.[String(line.turn)];
    const need = scripted ?? (choice && choice.action === line.action ? choice : null);
    turns.push({
      world, script: line.arm, turn: line.turn, action: line.action, messages: line.messages, params: line.params ?? {},
      actions: new Map(s.actions), narrations: new Map(s.narrations), digests: new Map([...s.digests].filter(([n]) => n < line.turn)),
      need: need ?? null, labelSource: scripted ? 'scripted' : need ? 'choice' : null,
    });
    s.actions.set(line.turn, line.action);
    s.narrations.set(line.turn, line.reply);
  }
  return turns;
}

type World = AuthoredWorld & { dictionaries: { enabled?: boolean; entries: DictionaryEntry[] }[] };

/** A world's records, vectors and scene source, built once. */
async function worldContext(world: WorldKey, turns: readonly Turn[], embed: Embed | null) {
  const file = scripts[world].world;
  // A world file can predate the current shape; the app migrates at import, so the probe does too.
  const data = migrateWorld(readJson<unknown>(path.join(ROOT, file))) as unknown as World;
  // Every entry, a switched-off book's marked off, since a prompt can still show one a script switched on.
  const lore = data.dictionaries.flatMap((book) => book.entries.map((e) => (book.enabled === false ? { ...e, enabled: false } : e)));
  // Each script is its own playthrough: a world placeholder's roll is the value that script's prompts show.
  const rollsOf = (script: Script) => {
    const shown = turns.filter((t) => t.script === script).map((t) => String(t.messages[0]?.content ?? '')).join('\n');
    return { world: Object.fromEntries((data.placeholders ?? []).flatMap((p) => {
      const hit = (p.values ?? []).find((v) => 'text' in v && typeof v.text === 'string' && v.text && shown.includes(v.text));
      return hit && 'text' in hit ? [[p.id, hit.text]] : [];
    })) };
  };
  const rolls = { names: rollsOf('names'), roles: rollsOf('roles') };
  const scenes = new Map<string, ChipScene>();
  const sceneAt = (script: Script, location: GameLocation | null) => {
    const key = `${script}:${location?.id ?? ''}`;
    if (!scenes.has(key)) scenes.set(key, authoredChipScene(data, { location, rolls: rolls[script] }));
    return scenes.get(key)!;
  };
  let vectors: { records: Map<string, Float32Array>; lore: Map<string, Float32Array> } | null = null;
  if (embed) {
    const recs = [...data.entities, ...data.locations];
    const recVecs = await embed(recs.map((r) => selectionEmbedText(r)));
    const loreVecs = await embed(lore.map(entryEmbedText));
    vectors = { records: new Map(recs.map((r, i) => [r.id, recVecs[i]])), lore: new Map(lore.map((e, i) => [entryVectorKey(e), loreVecs[i]])) };
  }
  const nameOf = (kind: 'entity' | 'location' | 'lore', id: string) => (kind === 'entity' ? data.entities : kind === 'location' ? data.locations : lore)
    .find((r) => r.id === id)?.name || lore.find((e) => e.id === id)?.key?.[0] || id;
  // The scorer reads only names, descriptions and lore values, which a migrated world carries.
  const index = indexWorld(data as unknown as RetrievalWorld);
  /** The runtime state a captured prompt shows, matched against each lore entry's text as that script resolves it. */
  const stateOf = (script: Script, system: string) => {
    const { resolve } = sceneAt(script, null);
    const state = recoverState(system, { locations: data.locations, entities: data.entities, lore: lore.map((e) => ({ ...e, value: resolve(e.value) })) });
    return { ...state, location: data.locations.find((l) => l.id === state.locationId) ?? null };
  };
  return { file, data, lore, rolls, sceneAt, stateOf, vectors, nameOf, index };
}
type WorldCtx = Awaited<ReturnType<typeof worldContext>>;

/** Each world's captured turns and context, built once. */
async function loadWorlds(embed: Embed | null) {
  const out = new Map<WorldKey, { ctx: WorldCtx; turns: Turn[] }>();
  for (const world of WORLDS) {
    const turns = loadTurns(world);
    out.set(world, { ctx: await worldContext(world, turns, embed), turns });
  }
  return out;
}

/** A captured turn's scene on Layout H, from the state its prompt shows; every arm renders this one scene. */
function turnScene(ctx: WorldCtx, turn: Turn) {
  const system = String(turn.messages[0].content);
  const state = ctx.stateOf(turn.script, system);
  const fired = new Set(state.loreIds);
  // A script can switch an entry on in play; one the prompt shows was on (Q28).
  const lore = ctx.lore.map((e) => (e.enabled === false && fired.has(e.id) ? { ...e, enabled: true } : e));
  const base = ctx.sceneAt(turn.script, state.location);
  const resolved = (e: DictionaryEntry) => ({ ...e, value: base.resolve(e.value) });
  const prevTurn = turn.turn - 1;
  const previous = prevTurn > 0 ? { action: turn.actions.get(prevTurn) ?? '', narration: turn.narrations.get(prevTurn) ?? '' } : null;
  const scene: ChipScene = {
    ...base,
    presentIds: state.hereIds,
    inSceneIds: state.hereIds,
    lore: lore.filter((e) => fired.has(e.id)).map(resolved),
    mention: { action: turn.action, narration: previous?.narration ?? '' },
  };
  return { system, state, lore, resolved, previous, scene };
}

/** The action's vector beside the world's, or null without an embedder. */
async function vectorsOf(ctx: WorldCtx, turn: Turn, embed: Embed | null): Promise<SelectionVectors | null> {
  return ctx.vectors && embed ? { query: (await embed([turn.action]))[0], ...ctx.vectors } : null;
}

type ArmRequest = { messages: Message[]; selection: SelectedRecord[] | null; authoredState: string[]; recalled: number[] };

/** One arm's request for a captured turn, with the selection it rendered and the earlier turns Recall added. */
async function armRequest(ctx: WorldCtx, turn: Turn, armId: ArmId, embed: Embed | null): Promise<ArmRequest> {
  const arm: Arm = ARMS.find((a) => a.id === armId)!;
  const messages = dropPlanDirective(turn.messages);
  const { system, state, lore, resolved, previous, scene } = turnScene(ctx, turn);
  const captured = capturedEntityBlocks(system);
  const authoredState: string[] = [];
  const render = (tokens: typeof SELECTED_TOKENS, values: ReturnType<typeof chipValues>) => tokens.map(({ slot, token }) => {
    const text = renderPromptTemplate(token, values);
    if (slot !== ENTITIES_SLOT) return { slot, text };
    // Traits and stats move in play; the captured blocks hold their runtime values.
    const runtime = withRuntimeFields(text, captured);
    authoredState.push(...runtime.authored);
    return { slot, text: runtime.text };
  });
  if (!arm.settings) {
    const content = spliceControl(system, render(CONTROL_TOKENS, chipValues(scene)));
    return { messages: [{ ...messages[0], content }, ...messages.slice(1)], selection: null, authoredState, recalled: [] };
  }
  const selection = selectContext({
    action: turn.action,
    previous,
    entities: ctx.data.entities,
    locations: ctx.data.locations,
    lore,
    hereEntityIds: state.hereIds,
    currentLocationId: state.locationId,
    digests: [...turn.digests].map(([n, digest]) => ({ turn: n, digest })),
    vectors: await vectorsOf(ctx, turn, embed),
    keywordLore: state.loreIds,
    settings: arm.settings,
  });
  const loreIds = new Set(selection.flatMap((r) => (r.kind === 'lore' ? [r.id] : [])));
  const values = chipValues({
    ...scene, selection: { records: selection, lore: lore.filter((e) => loreIds.has(e.id)).map(resolved), oneLiners: arm.oneLiners },
  });
  const content = spliceSelected(system, render(SELECTED_TOKENS, values));
  // The captures log no now line for a turn with no recap, so one renders from the recovered state, everyone here taking part.
  const recall = withRecall([{ ...messages[0], content }, ...messages.slice(1)], selection.flatMap((r) => (r.kind === 'turn' ? [r.id] : [])), {
    digests: turn.digests, narrations: turn.narrations, nowLine: renderPromptTemplate(defaultNowLinePrompt, values),
  });
  return { messages: recall.messages, selection, authoredState, recalled: recall.added };
}

/** Whether control's Entities block equals the shipped narration prompt's own, rendered over the same scene, apart from stats and traits. */
function rosterMatches(ctx: WorldCtx, turn: Turn, control: readonly Message[]) {
  const entities = (text: string) => withoutRuntimeFields(blockBody(splitBlocks(text), 'Entities') ?? '').trim();
  return entities(String(control[0].content)) === entities(renderPromptTemplate(defaultSystemPrompt, chipValues(turnScene(ctx, turn).scene)));
}

/** The Entities entries of a selected prompt that carry no Presence line, and any not-here line in that block. */
function presenceGaps(messages: readonly Message[]): string[] {
  const body = blockBody(splitBlocks(String(messages[0].content)), 'Entities') ?? '';
  const entries = body.split(/^(?=- \*\*)/m).slice(1).filter((e) => !e.includes('  - **presence:** ')).map((e) => e.split('\n')[0]);
  return [...entries, ...notHereNames(body).map((n) => `${n} marked not here`)];
}

// Today's here token, as the shipped narration prompt spells it.
const HERE_TOKEN = /<ENTITIES\|[^>]*header="Entities in the Current Location">/.exec(preHSystemPrompt)?.[0] ?? '';

/** Today's here block and current location re-rendered from the recovered state, against the captured text. */
function fidelity(ctx: WorldCtx, turn: Turn) {
  const system = String(turn.messages[0].content);
  const state = ctx.stateOf(turn.script, system);
  const values = chipValues({ ...ctx.sceneAt(turn.script, state.location), presentIds: state.hereIds, inSceneIds: state.hereIds });
  const blocks = splitBlocks(system);
  const rendered = blockBody(splitBlocks(renderPromptTemplate(HERE_TOKEN, values)), 'Entities in the Current Location') ?? '';
  const here = withRuntimeFields(rendered, capturedEntityBlocks(system)).text;
  const place = blockBody(splitBlocks(renderPromptTemplate('<LOCATION|markdown|header="Current Location">', values)), 'Current Location');
  const same = (a: string | null, b: string | null) => (a ?? '').trim() === (b ?? '').trim();
  const captured = blockBody(blocks, 'Entities in the Current Location');
  return { here: same(here, captured), place: same(place, blockBody(blocks, 'Current Location')), unmatched: state.unmatchedHere, rendered: { here, captured } };
}

type CoverageItem = { key: string; status: 'in prompt' | 'missing'; tier?: EntryTier };
/** Needed-record coverage of one request under the stricter scorer, with the evidence the viewer marks. */
function coverage(ctx: WorldCtx, turn: Turn, messages: readonly Message[], selectedPlaces: ReadonlySet<string> | null, recalled: readonly number[] = []) {
  const entries = promptEntries(String(messages[0].content), selectedPlaces);
  const sent = [...entries.filter((e) => e.tier !== 'nameOnly').map((e) => `${e.kind}:${e.name}`), ...recalled.map((n) => `t:${n}`)];
  if (!turn.need) return { metrics: { needed: null, inPrompt: null, covered: null, oneLiners: null, notNeeded: null }, items: [] as CoverageItem[], evidence: [] };
  const keys = neededKeys(turn.need);
  const found = keys.map((key) => {
    if (key.startsWith('t:')) return { key, span: locateRecord(ctx.index, key, { messages, narrations: turn.narrations, digests: turn.digests }), tier: undefined };
    const own = ownEntry(entries, key);
    return { key, span: own && own.tier !== 'nameOnly' ? { message: 0, start: own.start, end: own.end } : null, tier: own?.tier };
  });
  const held = found.filter((f) => f.span);
  return {
    metrics: {
      needed: keys.length, inPrompt: held.length, covered: keys.length ? Number((held.length / keys.length).toFixed(3)) : null,
      oneLiners: held.filter((f) => f.tier === 'oneLiner').length, notNeeded: new Set(sent.filter((k) => !keys.includes(k))).size,
    },
    items: found.map(({ key, span, tier }): CoverageItem => ({ key, status: span ? 'in prompt' : 'missing', ...(tier && { tier }) })),
    evidence: held.map(({ key, span, tier }) => ({ target: 'request', ...span!, label: 'needed', note: `${key}${tier === 'oneLiner' ? ' · one line' : ''}`, key })),
  };
}

/** The places a selection picked, by name. */
const placesIn = (ctx: WorldCtx, selection: readonly SelectedRecord[] | null) =>
  selection && new Set(selection.flatMap((r) => (r.kind === 'location' ? [ctx.nameOf('location', r.id)] : [])));

type Cosines = Record<'entity' | 'location' | 'lore' | 'recall', { key: string; cosine: number }[]>;
/** Every cosine the meaning keys could read this turn, closest first, plus the digests', which Recall does not read. */
async function cosinesOf(ctx: WorldCtx, turn: Turn, embed: Embed): Promise<Cosines> {
  const vectors = (await vectorsOf(ctx, turn, embed))!;
  const { lore } = turnScene(ctx, turn);
  const records = (kind: 'entity' | 'location', list: readonly { id: string; name: string }[]) =>
    rankCosines(vectors.query, list.flatMap((r) => { const vec = vectors.records.get(r.id); return vec ? [{ key: `${kind[0]}:${ctx.nameOf(kind, r.id)}`, vec }] : []; }));
  const digests = [...turn.digests];
  const digestVecs = digests.length ? await embed(digests.map(([, d]) => d)) : [];
  return {
    entity: records('entity', ctx.data.entities),
    location: records('location', ctx.data.locations),
    lore: rankCosines(vectors.query, lore.flatMap((e) => {
      const vec = e.enabled === false || e.constant ? undefined : vectors.lore.get(entryVectorKey(e));
      return vec ? [{ key: `d:${ctx.nameOf('lore', e.id)}`, vec }] : [];
    })),
    recall: rankCosines(vectors.query, digests.map(([n], i) => ({ key: `t:${n}`, vec: digestVecs[i] }))),
  };
}

/** Each needed record a selected request lacks, with its cause. */
function missesOf(ctx: WorldCtx, turn: Turn, arm: ArmId, items: readonly CoverageItem[], selection: readonly SelectedRecord[], cosines: Cosines) {
  const settings = armSettings(ARMS.find((a) => a.id === arm)!);
  const { lore, previous } = turnScene(ctx, turn);
  const asRecord = (e: DictionaryEntry) => ({ id: e.id, name: e.name, aliases: e.key });
  const off = lore.filter((e) => e.enabled === false).map(asRecord);
  const live = lore.filter((e) => e.enabled !== false).map(asRecord);
  const words = extractKeywords(turn.action);
  const named = (text: string) => [
    ...namedRecordIds(text, ctx.data.entities).map((id) => `e:${ctx.nameOf('entity', id)}`),
    ...namedRecordIds(text, ctx.data.locations).map((id) => `l:${ctx.nameOf('location', id)}`),
    ...namedRecordIds(text, live).map((id) => `d:${ctx.nameOf('lore', id)}`),
  ];
  const loreKey = (id: string) => `d:${ctx.nameOf('lore', id)}`;
  const offKeys = new Set(off.map((e) => loreKey(e.id)));
  const prev = previous ? `${previous.action} ${previous.narration}` : '';
  const last = new Set([...named(prev), ...namedRecordIds(prev, off).map(loreKey)]);
  const digestWords = (key: string) => {
    const digest = key.startsWith('t:') ? turn.digests.get(Number(key.slice(2))) : undefined;
    const held = digest && new Set(extractKeywords(digest));
    return held ? words.filter((w) => held.has(w)) : null;
  };
  const byName = new Set(selection.flatMap((r) => (r.kind === 'entity' && r.tier === 'nameOnly' ? [`e:${ctx.nameOf('entity', r.id)}`] : [])));
  return items.filter((i) => i.status === 'missing').map(({ key }) => ({
    case: caseOf(turn), arm, key,
    cause: missCause({
      key, off: offKeys.has(key), nameOnly: byName.has(key),
      sharedWords: digestWords(key), carryable: last.has(key), gatedBy: named(turn.action), carryover: settings.keys.includes('carryover'),
      pronounGate: key[0] === 'e' && settings.pronounGated && hasPronoun(turn.action) && namedRecordIds(turn.action, ctx.data.entities).length > 0,
      ranked: key[0] === 'e' ? cosines.entity : key[0] === 'l' ? cosines.location : key[0] === 't' ? cosines.recall : cosines.lore,
      threshold: key[0] === 'd' ? settings.loreThreshold : settings.meaningThreshold, cap: key[0] === 'd' ? settings.loreCap : settings.meaningCap,
    }),
  }));
}

/** Where each selected record's block sits in the request, labeled with its tier and keys. */
function selectionEvidence(ctx: WorldCtx, selection: readonly SelectedRecord[], messages: readonly Message[]) {
  return selection.flatMap((record) => {
    if (record.kind === 'turn') return [];
    const item = selectedItem(record, ctx.nameOf);
    const name = item.key.slice(2);
    const span = locateRecord(ctx.index, item.key, { messages, narrations: new Map(), digests: new Map() })
      ?? findSnippet(messages.slice(0, 1), snippetWords(name));
    if (!span) return [];
    const tier = 'tier' in item ? item.tier : 'lore';
    return [{ target: 'request', ...span, label: `selected · ${tier}`, note: `${item.key} via ${item.keys.join(', ') || 'here'}`, key: item.key, tone: 'neutral' }];
  });
}

const METRICS = [
  { id: 'covered', label: 'Covered', explain: 'Needed records whose own entry this request holds with its text, over needed. Labeled turns only.', better: 'higher', primary: true },
  { id: 'promptTokens', label: 'Prompt tokens', explain: 'The request on the cloud default model: each section measured as the viewer measures it, summed.', better: 'lower' },
  { id: 'factErrors', label: 'Fact errors', explain: 'Claims that contradict or invent against a needed record, labeled blind.', better: 'lower' },
  { id: 'inPrompt', label: 'In prompt', explain: 'Needed records this request holds.', better: 'higher' },
  { id: 'oneLiners', label: 'One-liners', explain: 'Needed records counted through a one-line entry.', better: 'none' },
  { id: 'notNeeded', label: 'Not needed', explain: 'Records and recalled turns this request sends that the labels do not need.', better: 'lower' },
  { id: 'recalled', label: 'Recalled', explain: 'Earlier turns whose digest the Recall key added to the recap.', better: 'none' },
  { id: 'recallTokens', label: 'Recall tokens', explain: 'What the added digests cost, recap and now line included when the capture had none.', better: 'lower' },
  { id: 'needed', label: 'Needed', explain: 'Records the labels say this turn needs.', better: 'none' },
  { id: 'endpointPromptTokens', label: 'Endpoint tokens', explain: 'Prompt tokens the endpoint reported for the narration call.', better: 'lower' },
];
const LEGEND = [
  { label: 'needed', explain: 'A needed record, where the request holds it.', tone: 'good' },
  { label: 'selected', explain: 'A selected record: its tier and the keys that found it.', tone: 'neutral' },
];

const armSettings = (arm: Arm): SelectionSettings => ({ ...DEFAULT_SELECTION_SETTINGS, ...arm.settings });
type SelectionHeader = { settings: typeof DEFAULT_SELECTION_SETTINGS; moduleHash: string };

/** The selection facts as the viewer's Settings line shows them. */
const settingsLine = ({ settings: s, moduleHash }: SelectionHeader) => ({
  meaning: `≥ ${s.meaningThreshold}, cap ${s.meaningCap} per kind`,
  'semantic lore': `≥ ${s.loreThreshold}, cap ${s.loreCap}`,
  keys: s.keys.join(', '),
  'selection module': moduleHash,
  ...Object.fromEntries(ARMS.filter((a) => a.settings).map((a) => [a.id, `one-liners ${a.oneLiners}, ${armSettings(a).pronounGated ? 'gated' : 'ungated'} Pronoun, ${armSettings(a).keys.includes('carryover') ? 'Carryover' : 'no Carryover'}`])),
});

/** The run header every mode shares: arms, selection settings, module hash and the prompt hashes (Q13). */
function header(mode: string, extra: Record<string, unknown>) {
  const moduleHash = promptHash(readFileSync(path.join(ROOT, 'src/lib/contextSelection.ts'), 'utf8'));
  return {
    probe: 'narration-ab',
    mode,
    endpoint: `${HOSTED_ENDPOINT}/chat/completions`,
    sources: SOURCES,
    labels: `${LABEL_FILES.scripted}, ${LABEL_FILES.choice}`,
    worlds: Object.fromEntries(WORLDS.map((w) => [w, scripts[w].world])),
    selection: { settings: DEFAULT_SELECTION_SETTINGS, moduleHash, blocks: SELECTED_TOKENS, controlBlocks: CONTROL_TOKENS },
    settings: settingsLine({ settings: DEFAULT_SELECTION_SETTINGS, moduleHash }),
    arms: ARMS.map((a) => ({ ...a, settings: a.settings && armSettings(a) })),
    metrics: METRICS,
    legend: LEGEND,
    ...extra,
  };
}
const PROMPTS = { narration: preHSystemPrompt, selectedBlocks: SELECTED_TOKENS.map((t) => t.token).join('\n') };

type PendingRecord = { case: string; arm: ArmId; input: Record<string, unknown>; request: Record<string, unknown> & { messages: Message[] }; output?: string; metrics: Record<string, number | null>; items: { key: string; status?: string }[]; evidence: unknown[]; notHere?: string[]; cosines?: Cosines };

const TOKEN_PASSES = 6;
const TOKEN_PAUSE_MS = 30_000;

/** Measures every section of the records on the endpoint, writes the viewer's token cache, and fills `promptTokens`. */
async function fillTokens(dir: string, records: PendingRecord[], withoutRecall: ReadonlyMap<PendingRecord, Message[]> = new Map()) {
  const texts = new Set<string>();
  for (const messages of withoutRecall.values()) for (const s of splitSections(messages)) if (s.text) texts.add(s.text);
  for (const r of records) for (const s of splitSections(r.request.messages)) if (s.text) texts.add(s.text);
  for (const r of records) if (r.output) texts.add(r.output);
  const file = path.join(dir, 'tokens.json');
  const before = existsSync(file) ? readJson<{ baseline: number | null; counts: Record<string, number> }>(file) : null;
  console.log(`measuring ${texts.size} distinct texts on the endpoint`);
  let { cache, failed } = await measureTokens([...texts], before);
  // A busy endpoint drops some texts; each pass waits, then asks again only for those.
  for (let pass = 1; failed && pass < TOKEN_PASSES; pass++) {
    console.log(`  ${failed} texts left; pass ${pass + 1} of ${TOKEN_PASSES}`);
    await new Promise((resolve) => setTimeout(resolve, TOKEN_PAUSE_MS));
    ({ cache, failed } = await measureTokens([...texts], cache));
  }
  writeFileSync(file, `${JSON.stringify(cache)}\n`);
  if (failed) console.log(`  ${failed} texts could not be measured; their records carry no token count`);
  const total = (messages: readonly Message[]) => {
    const counts = splitSections(messages).map((s) => (s.text ? cache.counts[textKey(s.text)] : 0));
    return counts.some((c) => c == null) ? null : counts.reduce((a, b) => a + (b ?? 0), 0);
  };
  for (const r of records) {
    r.metrics.promptTokens = total(r.request.messages);
    const bare = withoutRecall.get(r);
    const bareTokens = bare && total(bare);
    if (bareTokens != null && r.metrics.promptTokens != null) r.metrics.recallTokens = r.metrics.promptTokens - bareTokens;
  }
}

/** Per-arm totals: coverage summed over labeled turns, tokens and fact errors averaged. */
function armTable(records: readonly PendingRecord[], arms: readonly string[] = ARMS.map((a) => a.id)) {
  return arms.map((id) => {
    const rs = records.filter((r) => r.arm === id);
    const sum = (k: string) => rs.reduce((a, r) => a + (r.metrics[k] ?? 0), 0);
    return {
      arm: id, records: rs.length,
      coverage: `${sum('inPrompt')}/${sum('needed')}`,
      coveredRate: sum('needed') ? Number((sum('inPrompt') / sum('needed')).toFixed(3)) : null,
      oneLiners: sum('oneLiners'), notNeeded: sum('notNeeded'), recalled: sum('recalled'), recallTokens: sum('recallTokens'),
      meanPromptTokens: Math.round(mean(rs.map((r) => r.metrics.promptTokens)) ?? 0),
      factErrors: rs.some((r) => r.metrics.factErrors != null) ? sum('factErrors') : null,
      meanEndpointTokens: Math.round(mean(rs.map((r) => r.metrics.endpointPromptTokens)) ?? 0) || null,
    };
  });
}

type Checks = { turns: number; here: number; place: number; roster: number; presenceGaps: string[]; unmatched: string[] };

/** Builds and scores every arm's request for `turns`, checks the re-render, and writes the records and their report. */
async function requests(mode: 'cheap' | 'requests', pick: (turns: readonly Turn[], world: WorldKey) => { turn: Turn; kind?: string }[]) {
  const embed = await nodeTextEmbedder();
  const ctxs = await loadWorlds(embed);
  const checks: Checks = { turns: 0, here: 0, place: 0, roster: 0, presenceGaps: [], unmatched: [] };
  const records: PendingRecord[] = [];
  const bare = new Map<PendingRecord, Message[]>();
  const misses: ReturnType<typeof missesOf> = [];
  for (const [world, { ctx, turns }] of ctxs) {
    for (const { turn, kind } of pick(turns, world)) {
      const f = fidelity(ctx, turn);
      checks.turns++; if (f.here) checks.here++; if (f.place) checks.place++;
      checks.unmatched.push(...f.unmatched);
      const cosines = await cosinesOf(ctx, turn, embed);
      const top = Object.fromEntries(Object.entries(cosines).map(([k, xs]) => [k, xs.slice(0, 5)])) as Cosines;
      for (const { id: arm } of ARMS) {
        const { messages, selection, authoredState, recalled } = await armRequest(ctx, turn, arm, embed);
        if (arm === 'control' && rosterMatches(ctx, turn, messages)) checks.roster++;
        checks.presenceGaps.push(...presenceGaps(messages).map((g) => `${caseOf(turn)} ${arm}: ${g}`));
        const cov = coverage(ctx, turn, messages, placesIn(ctx, selection), recalled);
        if (selection) misses.push(...missesOf(ctx, turn, arm, cov.items, selection, cosines));
        const record: PendingRecord = {
          case: caseOf(turn), arm, input: { action: turn.action, labels: turn.labelSource, ...(kind && { kind }), ...(authoredState.length ? { authoredState } : {}) },
          request: { ...turn.params, messages },
          metrics: { ...cov.metrics, recalled: recalled.length, recallTokens: 0 },
          items: [...cov.items, ...(selection ?? []).map((r) => selectedItem(r, ctx.nameOf))],
          evidence: [...cov.evidence, ...(selection ? selectionEvidence(ctx, selection, messages) : [])],
          cosines: top,
        };
        records.push(record);
        if (recalled.length) bare.set(record, [messages[0], ...dropPlanDirective(turn.messages).slice(1)]);
      }
    }
  }
  console.log(`re-render check over ${checks.turns} turns: here block ${checks.here}, current location ${checks.place}, control roster ${checks.roster}; unmatched here names: ${[...new Set(checks.unmatched)].join(', ') || 'none'}; presence gaps: ${checks.presenceGaps.length}`);
  if (checks.here !== checks.turns || checks.place !== checks.turns || checks.roster !== checks.turns || checks.presenceGaps.length) {
    throw new Error(`the re-render check failed, so the run does not count\n${checks.presenceGaps.slice(0, 10).join('\n')}`);
  }
  const run = openRun(header(mode, { model: 'none (no narration calls)', ...(mode === 'requests' && { sample: SAMPLE_FILE }) }), { prompts: PROMPTS, root: RUNS });
  await fillTokens(run.dir, records, bare);
  for (const r of records) run.write(r);
  const unmeasured = records.filter((r) => r.metrics.promptTokens == null).length;
  if (unmeasured) throw new Error(`${unmeasured} requests have no token count, so the run does not count: ${run.dir}`);
  const table = armTable(records);
  const control = table[0];
  const bar = table.slice(1).map((t) => ({ arm: t.arm, coverageNotLower: (t.coveredRate ?? 0) >= (control.coveredRate ?? 0), tokensLower: t.meanPromptTokens < control.meanPromptTokens }));
  // Between the two selected arms: what the new keys brought in, and what they lost.
  const at = (arm: ArmId) => new Set(misses.filter((m) => m.arm === arm).map((m) => `${m.case} ${m.key}`));
  const [before, after] = [at('selected-oneline'), at('selected-carryover')];
  const recovered = [...before].filter((m) => !after.has(m));
  const lost = [...after].filter((m) => !before.has(m));
  writeFileSync(path.join(run.dir, 'report.json'), `${JSON.stringify({ table, bar, fidelity: checks, misses, recovered, lost }, null, 2)}\n`);
  console.table(table);
  console.table(bar);
  for (const m of misses) console.log(`${m.arm} | ${m.case} | ${m.key} | ${m.cause}`);
  console.log(`recovered by selected-carryover: ${recovered.join(' · ') || 'none'}\nlost by it: ${lost.join(' · ') || 'none'}`);
  console.log(`viewer: npm run probe-viewer, then open ${run.id}`);
}

const cheap = () => requests('cheap', (turns) => turns.map((turn) => ({ turn })));
const sampled = () => {
  const sample = readJson<Sample>(path.join(ROOT, SAMPLE_FILE));
  return requests('requests', (turns, world) => sample.turns.filter((e) => e.world === world).map((e) => {
    const turn = turns.find((t) => t.script === e.script && t.turn === e.turn);
    if (!turn?.need) throw new Error(`sample turn ${caseOf(e)} has no captured labeled narration`);
    return { turn, kind: e.kind };
  }));
};

/** Re-scores a run's stored requests with the stricter scorer and writes old and new coverage beside them. */
async function rescore(dir: string) {
  const arms = readJson<{ arms: { id: string }[] }>(path.join(dir, 'run.json')).arms.map((a) => a.id);
  const ctxs = await loadWorlds(null);
  const rows = readRecords(dir).map((r) => {
    const at = parseCase(r.case);
    const world = at && ctxs.get(at.world);
    const turn = world?.turns.find((t) => t.script === at!.script && t.turn === at!.turn);
    if (!world || !turn) throw new Error(`record ${r.case} names no captured turn`);
    const places = r.arm === 'control' ? null : new Set(r.items.filter((i) => i.key.startsWith('l:') && 'tier' in i).map((i) => i.key.slice(2)));
    const cov = coverage(world.ctx, turn, r.request.messages, places);
    const old = r.items.filter((i) => i.status).map((i) => `${i.key}|${i.status}`);
    const changed = cov.items.filter((i) => !old.includes(`${i.key}|${i.status}`)).map((i) => `${i.key} now ${i.status}${i.tier ? ` (${i.tier})` : ''}`);
    return { case: r.case, arm: r.arm as string, old: r.metrics.inPrompt ?? 0, now: cov.metrics.inPrompt ?? 0, needed: cov.metrics.needed ?? 0, oneLiners: cov.metrics.oneLiners ?? 0, changed };
  });
  const table = arms.map((arm) => {
    const rs = rows.filter((r) => r.arm === arm);
    const sum = (k: 'old' | 'now' | 'needed' | 'oneLiners') => rs.reduce((a, r) => a + r[k], 0);
    const rate = (k: 'old' | 'now') => `${sum(k)}/${sum('needed')} (${(sum(k) / sum('needed')).toFixed(3)})`;
    return { arm, records: rs.length, old: rate('old'), strict: rate('now'), throughOneLiners: sum('oneLiners') };
  });
  // Every run of a case sends the same request, so a change lists once with its run count.
  const changes = new Map<string, number>();
  for (const r of rows) for (const c of r.changed) { const k = `${r.arm} | ${r.case.replace(/ r\d+$/, '')} | ${c}`; changes.set(k, (changes.get(k) ?? 0) + 1); }
  writeFileSync(path.join(dir, 'rescore.json'), `${JSON.stringify({ table, changes: Object.fromEntries(changes) }, null, 2)}\n`);
  console.table(table);
  for (const [k, n] of changes) console.log(`${k} × ${n}`);
}

/** The fixed sample: per world, named and role-word turns spread over the scripted labels, choice turns over the choice labels. */
function makeSample() {
  const file = path.join(ROOT, SAMPLE_FILE);
  if (existsSync(file)) throw new Error(`${SAMPLE_FILE} exists; the sample never changes between iterations`);
  const spread = <T,>(xs: readonly T[], n: number) => Array.from({ length: n }, (_, i) => xs[Math.floor(((i + 0.5) * xs.length) / n)]);
  const turnsOut: SampleEntry[] = [];
  for (const world of WORLDS) {
    const turns = loadTurns(world).filter((t) => t.need && neededKeys(t.need).length > 0);
    const pick = (script: Script, source: 'scripted' | 'choice', n: number, kind: SampleEntry['kind']) =>
      spread(turns.filter((t) => t.script === script && t.labelSource === source), n).forEach((t) => turnsOut.push({ world, script, turn: t.turn, kind }));
    pick('names', 'scripted', 7, 'named');
    pick('roles', 'scripted', 7, 'role');
    pick('names', 'choice', 6, 'choice');
  }
  const sample: Sample = {
    note: 'Pre-registered narration A/B sample (Context Selection Q19, Q37). Per world: 7 named turns, 7 role-word turns, 6 choice turns, each spread evenly over its labeled turns. Choice labels are retrieval-choice-labels.json, written against the same captures. Fixed: never edited between iterations.',
    turns: turnsOut,
  };
  writeFileSync(file, `${JSON.stringify(sample, null, 2)}\n`);
  console.log(`wrote ${turnsOut.length} turns to ${SAMPLE_FILE}`);
}

/** One narration call; the reply text and the endpoint's prompt token count. */
async function narrate(request: Record<string, unknown>): Promise<{ text: string; promptTokens: number | null }> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${HOSTED_ENDPOINT}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...request, stream: false, reasoning_effort: 'none' }),
      signal: AbortSignal.timeout(180_000),
    }).catch((e: unknown) => (e instanceof Error ? e : new Error(String(e))));
    if (!(res instanceof Error) && res.ok) {
      const body = await res.json() as { choices?: { message?: { content?: string | null } }[]; usage?: { prompt_tokens?: number } };
      return { text: body.choices?.[0]?.message?.content ?? '', promptTokens: body.usage?.prompt_tokens ?? null };
    }
    if (attempt >= 3) throw new Error(`narration failed: ${res instanceof Error ? res.message : `${res.status} ${await res.text()}`}`);
    await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
  }
}

async function ab() {
  const runs = Number(opt('--runs') ?? 5);
  const sample = readJson<Sample>(path.join(ROOT, SAMPLE_FILE));
  const embed = await nodeTextEmbedder();
  const served = await fetch(`${HOSTED_ENDPOINT}/models`).then((r) => r.json() as Promise<{ data?: { root?: string }[] }>).catch(() => null);
  const run = openRun(header('ab', { model: `default (${served?.data?.[0]?.root ?? 'build unknown'})`, sample: SAMPLE_FILE, runs }), { prompts: PROMPTS, root: RUNS });
  console.log(`run ${run.id}`);
  const ctxs = await loadWorlds(embed);
  // Each arm's request is built once; every run re-sends it, all three arms of a case together.
  const jobs: { entry: SampleEntry; turn: Turn; ctx: WorldCtx; arms: ({ arm: ArmId } & ArmRequest)[] }[] = [];
  for (const entry of sample.turns) {
    const { ctx, turns } = ctxs.get(entry.world)!;
    const turn = turns.find((t) => t.script === entry.script && t.turn === entry.turn);
    if (!turn?.need) throw new Error(`sample turn ${caseOf(entry)} has no captured labeled narration`);
    const arms = [];
    for (const { id } of ARMS) arms.push({ arm: id, ...(await armRequest(ctx, turn, id, embed)) });
    jobs.push({ entry, turn, ctx, arms });
  }
  const records: PendingRecord[] = [];
  const bare = new Map<PendingRecord, Message[]>();
  const PARALLEL = 4;
  const queue = Array.from({ length: runs }, (_, r) => jobs.map((job) => ({ job, r: r + 1 }))).flat();
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < queue.length) {
      const { job, r } = queue[next++];
      const outs = await Promise.all(job.arms.map(async ({ arm, messages }) => ({ arm, ...(await narrate({ ...job.turn.params, messages })) })));
      for (const { arm, text, promptTokens } of outs) {
        const { messages, selection, authoredState, recalled } = job.arms.find((a) => a.arm === arm)!;
        const cov = coverage(job.ctx, job.turn, messages, placesIn(job.ctx, selection), recalled);
        const record: PendingRecord = {
          case: `${caseOf(job.entry)} r${r}`, arm, input: { action: job.turn.action, kind: job.entry.kind, run: r, ...(authoredState.length ? { authoredState } : {}) },
          request: { ...job.turn.params, messages }, output: text,
          metrics: { ...cov.metrics, recalled: recalled.length, recallTokens: 0, endpointPromptTokens: promptTokens, factErrors: null },
          items: [...cov.items, ...(selection ?? []).map((s) => selectedItem(s, job.ctx.nameOf))],
          evidence: [...cov.evidence, ...(selection ? selectionEvidence(job.ctx, selection, messages) : [])],
          notHere: notHereNames(String(messages[0].content)),
        };
        records.push(record);
        if (recalled.length) bare.set(record, [messages[0], ...dropPlanDirective(job.turn.messages).slice(1)]);
      }
      done++;
      if (done % 10 === 0) console.log(`${done}/${queue.length} cases narrated`);
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  records.sort((a, b) => a.case.localeCompare(b.case) || a.arm.localeCompare(b.arm));
  await fillTokens(run.dir, records, bare);
  for (const r of records) run.write(r);
  console.table(armTable(records));
  console.log(`next: npm run probe:narration-ab -- --blind ${run.dir}`);
}

/** The needed records of a turn as the labelers read them: name, kind and authored text. */
function neededTexts(ctx: WorldCtx, turn: Turn) {
  return neededKeys(turn.need ?? {}).map((key) => {
    if (key.startsWith('t:')) {
      const n = Number(key.slice(2));
      return { record: `earlier turn ${n}`, text: turn.digests.get(n) ?? turn.narrations.get(n) ?? '' };
    }
    const r = ctx.index.get(key)?.record;
    return { record: `${RECORD_WORDS[key[0] as keyof typeof RECORD_WORDS]}: ${key.slice(2)}`, text: [r?.aiDescription, r?.value].filter(Boolean).join('\n') };
  });
}

type RunRecord = PendingRecord & { output: string };
const readRecords = (dir: string) => readFileSync(path.join(dir, 'records.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as RunRecord);

async function blind(dir: string) {
  const out = path.join(dir, 'blind');
  if (existsSync(out)) throw new Error(`${out} exists; blind batches are written once`);
  mkdirSync(out);
  const batches = Number(opt('--batches') ?? 10);
  const records = readRecords(dir);
  const ctxs = await loadWorlds(null);
  const entries = records.map((r) => {
    const at = parseCase(r.case);
    const world = at && ctxs.get(at.world);
    const turn = world?.turns.find((t) => t.script === at!.script && t.turn === at!.turn);
    if (!world || !turn) throw new Error(`record ${r.case} names no captured turn`);
    return { key: { case: r.case, arm: r.arm }, text: { action: turn.action, needed: neededTexts(world.ctx, turn), narration: r.output } };
  });
  const items = blindItems(entries, Number(opt('--seed') ?? 20261211));
  const perBatch = Math.ceil(items.length / batches);
  for (let b = 0; b * perBatch < items.length; b++) {
    writeFileSync(path.join(out, `batch-${String(b + 1).padStart(2, '0')}.json`), `${JSON.stringify(items.slice(b * perBatch, (b + 1) * perBatch).map((x) => x.item), null, 2)}\n`);
  }
  writeFileSync(path.join(dir, 'blind-key.json'), `${JSON.stringify(Object.fromEntries(items.map((x) => [x.item.id, x.key])), null, 2)}\n`);
  console.log(`wrote ${items.length} narrations in ${Math.ceil(items.length / perBatch)} batches to ${out}; labels go to ${out}/labels-NN.json`);
}

async function score(dir: string) {
  const key = readJson<Record<string, { case: string; arm: ArmId }>>(path.join(dir, 'blind-key.json'));
  const labelFiles = readdirSync(path.join(dir, 'blind')).filter((f) => /^labels-\d+\.json$/.test(f));
  const labels = joinLabels(Object.keys(key), labelFiles.flatMap((f) => readJson<BlindLabel[]>(path.join(dir, 'blind', f))));
  const errorsOf = new Map(Object.entries(key).map(([id, k]) => [`${k.case}|${k.arm}`, labels.get(id) ?? []]));
  const records = readRecords(dir).map((r): RunRecord & { factErrors: FactError[] } => {
    const errors = errorsOf.get(`${r.case}|${r.arm}`) ?? [];
    return { ...r, metrics: { ...r.metrics, factErrors: errors.length }, factErrors: errors };
  });
  writeFileSync(path.join(dir, 'records.jsonl'), records.map((r) => JSON.stringify(r)).join('\n') + '\n');
  const arms = readJson<{ arms: { id: string }[] }>(path.join(dir, 'run.json')).arms.map((a) => a.id);
  const table = armTable(records, arms);
  // Per run index, so each run's arms compare inside one batch.
  const runIds = [...new Set(records.map((r) => Number(r.input.run)))].sort((a, b) => a - b);
  const perRun = runIds.map((n) => ({ run: n, ...Object.fromEntries(armTable(records.filter((r) => r.input.run === n), arms).map((t) => [t.arm, `cov ${t.coverage} · tok ${t.meanPromptTokens} · err ${t.factErrors}`])) }));
  const control = table.find((t) => t.arm === 'control')!;
  const bar = table.filter((t) => t.arm !== 'control').map((t) => ({
    arm: t.arm,
    coverageNotLower: (t.coveredRate ?? 0) >= (control.coveredRate ?? 0),
    tokensLower: t.meanPromptTokens < control.meanPromptTokens,
    factErrorsNotHigher: (t.factErrors ?? 0) <= (control.factErrors ?? 0),
  }));
  const notHere = notHereErrors(records);
  const stars = starCases(records);
  writeFileSync(path.join(dir, 'stars.json'), `${JSON.stringify(stars, null, 2)}\n`);
  writeFileSync(path.join(dir, 'report.json'), `${JSON.stringify({ table, perRun, bar, notHere, stars: stars.length }, null, 2)}\n`);
  console.table(table);
  console.table(perRun);
  console.table(bar);
  console.table(notHere);
  console.log(`${stars.length} starred cases in ${path.join(dir, 'stars.json')}`);
}

/** Prints one captured turn's three arm prompts and its re-render check, with no network call. */
async function show(id: string) {
  const at = parseCase(id);
  if (!at) throw new Error('--show takes <world>/<names|roles>#<turn>');
  const turns = loadTurns(at.world);
  const turn = turns.find((t) => t.script === at.script && t.turn === at.turn);
  if (!turn) throw new Error(`no captured turn ${id}`);
  const embed = await nodeTextEmbedder();
  const ctx = await worldContext(at.world, turns, embed);
  console.log(JSON.stringify({ rolls: ctx.rolls, fidelity: fidelity(ctx, turn), need: turn.need }));
  for (const { id: arm } of ARMS) {
    const { messages, selection } = await armRequest(ctx, turn, arm, embed);
    console.log(`\n===== ${arm} =====`);
    if (selection) console.log(JSON.stringify(selection.map((r) => selectedItem(r, ctx.nameOf))));
    console.log(JSON.stringify(coverage(ctx, turn, messages, placesIn(ctx, selection)).metrics));
    console.log(String(messages[0].content));
    if (selection) console.log(messages.slice(1, 3).map((m) => `[${m.role}] ${String(m.content)}`).join('\n'));
  }
}

if (argv.includes('--cheap')) await cheap();
else if (argv.includes('--requests')) await sampled();
else if (opt('--rescore')) await rescore(opt('--rescore')!);
else if (opt('--show')) await show(opt('--show')!);
else if (argv.includes('--ab')) await ab();
else if (argv.includes('--make-sample')) makeSample();
else if (opt('--blind')) await blind(opt('--blind')!);
else if (opt('--score')) await score(opt('--score')!);
else throw new Error('pass --cheap, --requests, --rescore <run dir>, --ab, --make-sample, --show <case>, --blind <run dir> or --score <run dir>');
