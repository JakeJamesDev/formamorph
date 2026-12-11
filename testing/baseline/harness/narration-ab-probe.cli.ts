// Narration A/B probe: replays the captured narration requests of the retrieval captures with today's context
// (control) and with Context Selection's `selected` chips spliced in (selected, and selected with one-liners for what it leaves out).
//   npm run probe:narration-ab -- --cheap                 coverage and prompt tokens on every captured turn, no narration
//   npm run probe:narration-ab -- --ab [--runs 5]         the pre-registered sample, live narration per arm per run
//   npm run probe:narration-ab -- --blind <run dir> [--batches 10] [--seed n]   writes the blind fact-error batches
//   npm run probe:narration-ab -- --score <run dir>       joins the labels, reports the bar, stars the cases to read
//   npm run probe:narration-ab -- --make-sample           writes the sample file once; it never overwrites one
//   npm run probe:narration-ab -- --show <world>/<names|roles>#<turn>   prints one turn's three arm prompts, no network
//   --runs-root <dir>   where the captures are read and runs written (default testing/baseline/runs)
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { defaultSystemPrompt } from '@/components/game/GamePrompts';
import { HOSTED_ENDPOINT } from '@/contexts/settingsDefaults';
import { authoredChipScene, type AuthoredWorld } from '@/lib/chipValues/authoredScene';
import type { ChipScene } from '@/lib/chipValues/chipScene';
import { chipValues } from '@/lib/chipValues/chipValues';
import {
  DEFAULT_SELECTION_SETTINGS, selectContext, selectionEmbedText, type SelectedRecord, type SelectionVectors,
} from '@/lib/contextSelection';
import { renderPromptTemplate } from '@/lib/promptTemplate';
import { entryEmbedText, entryVectorKey } from '@/lib/semanticDictionary';
import { migrateWorld } from '@/lib/version';
import type { DictionaryEntry, GameLocation } from '@/types';
import { nodeTextEmbedder } from './help-node-embedder';
import { openRun, promptHash, RUNS_DIR } from './runRecord.mjs';
import {
  blindItems, blockBody, capturedEntityBlocks, dropPlanDirective, joinLabels, mean, notHereErrors, notHereNames, recoverState, SELECTED_TOKENS, RECORD_WORDS, selectedItem, splitBlocks, spliceSelected, starCases, withRuntimeFields,
  type BlindLabel, type FactError,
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
const ARMS = [
  { id: 'control', description: "Today's context: the captured request, plan directive dropped", oneLiners: null },
  { id: 'selected', description: 'The captured request with the selected Location, Entities and Dictionary chips in place of the broad blocks', oneLiners: false },
  { id: 'selected-oneline', description: 'As selected, plus one line marked not here for each entity and place the broad blocks list and the selection leaves out', oneLiners: true },
] as const;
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

/** One arm's request for a captured turn, with the selection it rendered and how today's blocks re-render. */
async function armRequest(ctx: WorldCtx, turn: Turn, arm: ArmId, embed: Embed | null) {
  const messages = dropPlanDirective(turn.messages);
  if (arm === 'control') return { messages, selection: null as SelectedRecord[] | null, authoredState: [] as string[] };
  const system = String(messages[0].content);
  const state = ctx.stateOf(turn.script, system);
  const fired = new Set(state.loreIds);
  // A script can switch an entry on in play; one the prompt shows was on (Q28).
  const lore = ctx.lore.map((e) => (e.enabled === false && fired.has(e.id) ? { ...e, enabled: true } : e));
  const { location } = state;
  const base = ctx.sceneAt(turn.script, location);
  const useVectors = ctx.vectors && embed;
  const vectors: SelectionVectors | null = useVectors ? { query: (await embed([turn.action]))[0], ...ctx.vectors! } : null;
  const prevTurn = turn.turn - 1;
  const selection = selectContext({
    action: turn.action,
    previous: prevTurn > 0 ? { action: turn.actions.get(prevTurn) ?? '', narration: turn.narrations.get(prevTurn) ?? '' } : null,
    entities: ctx.data.entities,
    locations: ctx.data.locations,
    lore,
    hereEntityIds: state.hereIds,
    currentLocationId: state.locationId,
    digests: [...turn.digests].map(([n, digest]) => ({ turn: n, digest })),
    vectors,
    keywordLore: state.loreIds,
  });
  const loreIds = new Set(selection.flatMap((r) => (r.kind === 'lore' ? [r.id] : [])));
  const resolved = (e: DictionaryEntry) => ({ ...e, value: base.resolve(e.value) });
  const scene: ChipScene = {
    ...base,
    presentIds: state.hereIds,
    inSceneIds: state.hereIds,
    lore: lore.filter((e) => fired.has(e.id)).map(resolved),
    selection: { records: selection, lore: lore.filter((e) => loreIds.has(e.id)).map(resolved), oneLiners: arm === 'selected-oneline' },
  };
  const values = chipValues(scene);
  const captured = capturedEntityBlocks(system);
  const authoredState: string[] = [];
  const spliced = spliceSelected(system, SELECTED_TOKENS.map(({ slot, token }) => {
    const text = renderPromptTemplate(token, values);
    if (slot !== 'Entities in the Current Location') return { slot, text };
    // Traits and stats move in play; the captured blocks hold their runtime values.
    const runtime = withRuntimeFields(text, captured);
    authoredState.push(...runtime.authored);
    return { slot, text: runtime.text };
  }));
  return { messages: [{ ...messages[0], content: spliced }, ...messages.slice(1)], selection, authoredState };
}

// Today's here token, as the shipped narration prompt spells it.
const HERE_TOKEN = /<ENTITIES\|[^>]*header="Entities in the Current Location">/.exec(defaultSystemPrompt)?.[0] ?? '';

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

/** Needed-record coverage of one arm's request, with the evidence the viewer marks. */
function coverage(ctx: WorldCtx, turn: Turn, messages: readonly Message[]) {
  if (!turn.need) return { metrics: { needed: null, inPrompt: null, covered: null }, items: [], evidence: [] };
  const keys = neededKeys(turn.need);
  const found = keys.map((key) => ({ key, span: locateRecord(ctx.index, key, { messages, narrations: turn.narrations, digests: turn.digests }) }));
  const inPrompt = found.filter((f) => f.span).length;
  return {
    metrics: { needed: keys.length, inPrompt, covered: keys.length ? Number((inPrompt / keys.length).toFixed(3)) : null },
    items: found.map(({ key, span }) => ({ key, status: span ? 'in prompt' : 'missing' })),
    evidence: found.flatMap(({ key, span }) => (span ? [{ target: 'request', ...span, label: 'needed', note: key, key }] : [])),
  };
}

/** Where each selected record's block sits in the request, labeled with its tier, here mark and keys. */
function selectionEvidence(ctx: WorldCtx, selection: readonly SelectedRecord[], messages: readonly Message[]) {
  return selection.flatMap((record) => {
    if (record.kind === 'turn') return [];
    const item = selectedItem(record, ctx.nameOf);
    const name = item.key.slice(2);
    const span = locateRecord(ctx.index, item.key, { messages, narrations: new Map(), digests: new Map() })
      ?? findSnippet(messages.slice(0, 1), snippetWords(name));
    if (!span) return [];
    const tier = 'tier' in item ? `${item.tier}${item.here ? '' : ', not here'}` : 'lore';
    return [{ target: 'request', ...span, label: `selected · ${tier}`, note: `${item.key} via ${item.keys.join(', ') || 'here'}`, key: item.key, tone: 'neutral' }];
  });
}

const METRICS = [
  { id: 'covered', label: 'Covered', explain: 'Needed records this request holds, over needed. Labeled turns only.', better: 'higher', primary: true },
  { id: 'promptTokens', label: 'Prompt tokens', explain: 'The request on the cloud default model: each section measured as the viewer measures it, summed.', better: 'lower' },
  { id: 'factErrors', label: 'Fact errors', explain: 'Claims that contradict or invent against a needed record, labeled blind.', better: 'lower' },
  { id: 'inPrompt', label: 'In prompt', explain: 'Needed records this request holds.', better: 'higher' },
  { id: 'needed', label: 'Needed', explain: 'Records the labels say this turn needs.', better: 'none' },
  { id: 'endpointPromptTokens', label: 'Endpoint tokens', explain: 'Prompt tokens the endpoint reported for the narration call.', better: 'lower' },
];
const LEGEND = [
  { label: 'needed', explain: 'A needed record, where the request holds it.', tone: 'good' },
  { label: 'selected', explain: 'A selected record: its tier, here mark and the keys that found it.', tone: 'neutral' },
];

type SelectionHeader = { settings: typeof DEFAULT_SELECTION_SETTINGS; moduleHash: string };

/** The selection facts as the viewer's Settings line shows them. */
const settingsLine = ({ settings: s, moduleHash }: SelectionHeader) => ({
  meaning: `≥ ${s.meaningThreshold}, cap ${s.meaningCap} per kind`,
  'semantic lore': `≥ ${s.loreThreshold}, cap ${s.loreCap}`,
  keys: s.keys.join(', '),
  'selection module': moduleHash,
  'one-liners': ARMS.filter((a) => a.oneLiners).map((a) => a.id).join(', '),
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
    selection: { settings: DEFAULT_SELECTION_SETTINGS, moduleHash, blocks: SELECTED_TOKENS },
    settings: settingsLine({ settings: DEFAULT_SELECTION_SETTINGS, moduleHash }),
    arms: ARMS,
    metrics: METRICS,
    legend: LEGEND,
    ...extra,
  };
}
const PROMPTS = { narration: defaultSystemPrompt, selectedBlocks: SELECTED_TOKENS.map((t) => t.token).join('\n') };

type PendingRecord = { case: string; arm: ArmId; input: Record<string, unknown>; request: Record<string, unknown> & { messages: Message[] }; output?: string; metrics: Record<string, number | null>; items: { key: string; status?: string }[]; evidence: unknown[]; notHere?: string[] };

/** Measures every section of the records on the endpoint, writes the viewer's token cache, and fills `promptTokens`. */
async function fillTokens(dir: string, records: PendingRecord[]) {
  const texts = new Set<string>();
  for (const r of records) for (const s of splitSections(r.request.messages)) if (s.text) texts.add(s.text);
  for (const r of records) if (r.output) texts.add(r.output);
  const file = path.join(dir, 'tokens.json');
  const before = existsSync(file) ? readJson<{ baseline: number | null; counts: Record<string, number> }>(file) : null;
  console.log(`measuring ${texts.size} distinct texts on the endpoint`);
  const { cache, failed } = await measureTokens([...texts], before);
  writeFileSync(file, `${JSON.stringify(cache)}\n`);
  if (failed) console.log(`  ${failed} texts could not be measured; their records carry no token count`);
  for (const r of records) {
    const counts = splitSections(r.request.messages).map((s) => (s.text ? cache.counts[textKey(s.text)] : 0));
    r.metrics.promptTokens = counts.some((c) => c == null) ? null : counts.reduce((a, b) => a + (b ?? 0), 0);
  }
}

/** Per-arm totals: coverage summed over labeled turns, tokens and fact errors averaged. */
function armTable(records: readonly PendingRecord[]) {
  return ARMS.map(({ id }) => {
    const rs = records.filter((r) => r.arm === id);
    const sum = (k: string) => rs.reduce((a, r) => a + (r.metrics[k] ?? 0), 0);
    return {
      arm: id, records: rs.length,
      coverage: `${sum('inPrompt')}/${sum('needed')}`,
      coveredRate: sum('needed') ? Number((sum('inPrompt') / sum('needed')).toFixed(3)) : null,
      meanPromptTokens: Math.round(mean(rs.map((r) => r.metrics.promptTokens)) ?? 0),
      factErrors: rs.some((r) => r.metrics.factErrors != null) ? sum('factErrors') : null,
      meanEndpointTokens: Math.round(mean(rs.map((r) => r.metrics.endpointPromptTokens)) ?? 0) || null,
    };
  });
}

async function cheap() {
  const embed = await nodeTextEmbedder();
  const run = openRun(header('cheap', { model: 'none (no narration calls)' }), { prompts: PROMPTS, root: RUNS });
  console.log(`run ${run.id}`);
  const records: PendingRecord[] = [];
  const checks = { here: 0, place: 0, turns: 0, unmatched: new Set<string>() };
  for (const world of WORLDS) {
    const turns = loadTurns(world);
    const ctx = await worldContext(world, turns, embed);
    for (const turn of turns) {
      const f = fidelity(ctx, turn);
      checks.turns++; if (f.here) checks.here++; if (f.place) checks.place++;
      f.unmatched.forEach((n) => checks.unmatched.add(n));
      for (const { id: arm } of ARMS) {
        const { messages, selection, authoredState } = await armRequest(ctx, turn, arm, embed);
        const cov = coverage(ctx, turn, messages);
        records.push({
          case: caseOf(turn), arm, input: { action: turn.action, labels: turn.labelSource, ...(authoredState.length ? { authoredState } : {}) },
          request: { ...turn.params, messages },
          metrics: { ...cov.metrics },
          items: [...cov.items, ...(selection ?? []).map((r) => selectedItem(r, ctx.nameOf))],
          evidence: [...cov.evidence, ...(selection ? selectionEvidence(ctx, selection, messages) : [])],
        });
      }
    }
  }
  await fillTokens(run.dir, records);
  for (const r of records) run.write(r);
  const table = armTable(records);
  writeFileSync(path.join(run.dir, 'report.json'), `${JSON.stringify({ table, fidelity: { ...checks, unmatched: [...checks.unmatched] } }, null, 2)}\n`);
  console.log(`re-render check over ${checks.turns} turns: here block ${checks.here}, current location ${checks.place}; unmatched here names: ${[...checks.unmatched].join(', ') || 'none'}`);
  console.table(table);
  console.log(`viewer: npm run probe-viewer, then open ${run.id}`);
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
  const jobs: { entry: SampleEntry; turn: Turn; ctx: WorldCtx; arms: { arm: ArmId; messages: Message[]; selection: SelectedRecord[] | null; authoredState: string[] }[] }[] = [];
  for (const entry of sample.turns) {
    const { ctx, turns } = ctxs.get(entry.world)!;
    const turn = turns.find((t) => t.script === entry.script && t.turn === entry.turn);
    if (!turn?.need) throw new Error(`sample turn ${caseOf(entry)} has no captured labeled narration`);
    const arms = [];
    for (const { id } of ARMS) arms.push({ arm: id, ...(await armRequest(ctx, turn, id, embed)) });
    jobs.push({ entry, turn, ctx, arms });
  }
  const records: PendingRecord[] = [];
  const PARALLEL = 4;
  const queue = Array.from({ length: runs }, (_, r) => jobs.map((job) => ({ job, r: r + 1 }))).flat();
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < queue.length) {
      const { job, r } = queue[next++];
      const outs = await Promise.all(job.arms.map(async ({ arm, messages }) => ({ arm, ...(await narrate({ ...job.turn.params, messages })) })));
      for (const { arm, text, promptTokens } of outs) {
        const { messages, selection, authoredState } = job.arms.find((a) => a.arm === arm)!;
        const cov = coverage(job.ctx, job.turn, messages);
        records.push({
          case: `${caseOf(job.entry)} r${r}`, arm, input: { action: job.turn.action, kind: job.entry.kind, run: r, ...(authoredState.length ? { authoredState } : {}) },
          request: { ...job.turn.params, messages }, output: text,
          metrics: { ...cov.metrics, endpointPromptTokens: promptTokens, factErrors: null },
          items: [...cov.items, ...(selection ?? []).map((s) => selectedItem(s, job.ctx.nameOf))],
          evidence: [...cov.evidence, ...(selection ? selectionEvidence(job.ctx, selection, messages) : [])],
          notHere: notHereNames(String(messages[0].content)),
        });
      }
      done++;
      if (done % 10 === 0) console.log(`${done}/${queue.length} cases narrated`);
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  records.sort((a, b) => a.case.localeCompare(b.case) || a.arm.localeCompare(b.arm));
  await fillTokens(run.dir, records);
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
  const table = armTable(records);
  // Per run index, so each run's arms compare inside one batch.
  const runIds = [...new Set(records.map((r) => Number(r.input.run)))].sort((a, b) => a - b);
  const perRun = runIds.map((n) => ({ run: n, ...Object.fromEntries(armTable(records.filter((r) => r.input.run === n)).map((t) => [t.arm, `cov ${t.coverage} · tok ${t.meanPromptTokens} · err ${t.factErrors}`])) }));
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
    console.log(JSON.stringify(coverage(ctx, turn, messages).metrics));
    console.log(String(messages[0].content));
  }
}

if (argv.includes('--cheap')) await cheap();
else if (opt('--show')) await show(opt('--show')!);
else if (argv.includes('--ab')) await ab();
else if (argv.includes('--make-sample')) makeSample();
else if (opt('--blind')) await blind(opt('--blind')!);
else if (opt('--score')) await score(opt('--score')!);
else throw new Error('pass --cheap, --ab, --make-sample, --show <case>, --blind <run dir> or --score <run dir>');
