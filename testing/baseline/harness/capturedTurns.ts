// The captured retrieval turns as scenes the current code can render: each world's captures, its records and rolls,
// the state a captured prompt shows, and the request on today's roster chip. The narration A/B and planning probes share it.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { defaultSystemPrompt } from '@/components/game/GamePrompts';
import { authoredChipScene, type AuthoredWorld } from '@/lib/chipValues/authoredScene';
import type { ChipScene } from '@/lib/chipValues/chipScene';
import { chipValues } from '@/lib/chipValues/chipValues';
import { selectionEmbedText } from '@/lib/contextSelection';
import type { Embedder } from '@/lib/embedder';
import { renderPromptTemplate } from '@/lib/promptTemplate';
import { entryEmbedText, entryVectorKey } from '@/lib/semanticDictionary';
import { migrateWorld } from '@/lib/version';
import type { DictionaryEntry, GameLocation } from '@/types';
import {
  blockBody, capturedEntityBlocks, CONTROL_TOKENS, dropPlanDirective, ENTITIES_SLOT, recoverState, splitBlocks, spliceControl, withoutRuntimeFields, withRuntimeFields,
  type SlotToken,
} from './narrationAb';
import { indexWorld, type Message, type RetrievalWorld, type TurnNeed } from './retrievalScore';

const ROOT = process.cwd();
const BASE = path.join(ROOT, 'testing/baseline');
export const LABEL_FILES = { scripted: 'testing/baseline/retrieval-labels.json', choice: 'testing/baseline/retrieval-choice-labels.json' };
// The prototype captures, which the choice labels were written against.
export const SOURCES: Record<WorldKey, string> = { emberwatch: 'retrieval/2026-12-10T22-03-55-469Z', 'vane-hollow': 'retrieval/2026-12-10T22-04-01-499Z' };
export const WORLDS = ['emberwatch', 'vane-hollow'] as const;
export type WorldKey = typeof WORLDS[number];
export type Script = 'names' | 'roles';

export const readJson = <T,>(file: string) => JSON.parse(readFileSync(file, 'utf8')) as T;

type CaptureLine =
  | { arm: Script; turn: number; type: 'narration'; action: string; messages: Message[]; params?: Record<string, unknown>; reply: string }
  | { arm: Script; turn: number; type: 'digest'; digest: string }
  | { arm: Script; turn: number; type: 'scored' };

/** One captured narration with what the turn knew: the earlier replies and the digests that had landed. */
export type Turn = {
  world: WorldKey; script: Script; turn: number; action: string; messages: Message[]; params: Record<string, unknown>;
  actions: Map<number, string>; narrations: Map<number, string>; digests: Map<number, string>; need: TurnNeed | null; labelSource: 'scripted' | 'choice' | null;
};
export const caseOf = (t: Pick<Turn, 'world' | 'script' | 'turn'>) => `${t.world}/${t.script}#${t.turn}`;
/** The world, script and turn a case id names, or null for one `caseOf` did not write. */
export function parseCase(id: string): Pick<Turn, 'world' | 'script' | 'turn'> | null {
  const [, world, script, turn] = /^([\w-]+)\/(names|roles)#(\d+)/.exec(id) ?? [];
  return WORLDS.includes(world as WorldKey) ? { world: world as WorldKey, script: script as Script, turn: Number(turn) } : null;
}
export type Embed = Embedder['embed'];

const scriptedLabels = readJson<Record<string, Record<string, TurnNeed>>>(path.join(ROOT, LABEL_FILES.scripted));
const choiceLabels = readJson<Record<string, Record<string, TurnNeed & { action: string }>>>(path.join(ROOT, LABEL_FILES.choice));
export const scripts = readJson<Record<string, { world: string; names: (string | null)[] }>>(path.join(BASE, 'retrieval-scripts.json'));

/** Every captured narration of a world under the runs folder in capture order, each with the replies and digests it could have seen. */
export function loadTurns(world: WorldKey, runs: string): Turn[] {
  const lines = readFileSync(path.join(runs, SOURCES[world], 'capture.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as CaptureLine);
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

export type World = AuthoredWorld & { dictionaries: { enabled?: boolean; entries: DictionaryEntry[] }[] };

/** A world's records, vectors and scene source, built once. */
export async function worldContext(world: WorldKey, turns: readonly Turn[], embed: Embed | null) {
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
    const recVecs = await embed(recs.map((r) => selectionEmbedText(r)), 'document');
    const loreVecs = await embed(lore.map(entryEmbedText), 'document');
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
export type WorldCtx = Awaited<ReturnType<typeof worldContext>>;

/** Each world's captured turns and context, built once. */
export async function loadWorlds(runs: string, embed: Embed | null) {
  const out = new Map<WorldKey, { ctx: WorldCtx; turns: Turn[] }>();
  for (const world of WORLDS) {
    const turns = loadTurns(world, runs);
    out.set(world, { ctx: await worldContext(world, turns, embed), turns });
  }
  return out;
}

/** A captured turn's scene on Layout H, from the state its prompt shows; every arm renders this one scene. */
export function turnScene(ctx: WorldCtx, turn: Turn) {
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

/** Each token rendered for its slot, the Entities block's runtime fields taken from the captured prompt; `authored` names who kept authored ones. */
export function renderSlots(system: string, tokens: readonly SlotToken[], values: ReturnType<typeof chipValues>) {
  const captured = capturedEntityBlocks(system);
  const authored: string[] = [];
  const blocks = tokens.map(({ slot, token }) => {
    const text = renderPromptTemplate(token, values);
    if (slot !== ENTITIES_SLOT) return { slot, text };
    // Traits and stats move in play; the captured blocks hold their runtime values.
    const runtime = withRuntimeFields(text, captured);
    authored.push(...runtime.authored);
    return { slot, text: runtime.text };
  });
  return { blocks, authored };
}

/** A captured turn's request as today's layout sends it: the shipped roster chip over `scene` in, the plan directive out. */
export function controlRequest(ctx: WorldCtx, turn: Turn, scene = turnScene(ctx, turn).scene): { messages: Message[]; authoredState: string[] } {
  const system = String(turn.messages[0].content);
  const [first, ...rest] = dropPlanDirective(turn.messages);
  const { blocks, authored } = renderSlots(system, CONTROL_TOKENS, chipValues(scene));
  return { messages: [{ ...first, content: spliceControl(system, blocks) }, ...rest], authoredState: authored };
}

/** Whether a system prompt's Entities block equals the shipped narration prompt's own over `scene`, apart from stats and traits. */
export function rosterMatches(scene: ChipScene, system: string) {
  const entities = (text: string) => withoutRuntimeFields(blockBody(splitBlocks(text), 'Entities') ?? '').trim();
  const shipped = entities(renderPromptTemplate(defaultSystemPrompt, chipValues(scene)));
  return shipped !== '' && entities(system) === shipped;
}
