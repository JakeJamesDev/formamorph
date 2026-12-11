// The presence probe's scripted Emberwatch turns (ticket 08), shared by the probe and the shipped-chip test.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { defaultSystemPrompt } from '@/components/game/GamePrompts';
import { authoredChipScene, type AuthoredWorld } from '@/lib/chipValues/authoredScene';
import type { ChipScene } from '@/lib/chipValues/chipScene';
import { chipValues } from '@/lib/chipValues/chipValues';
import type { MovementStates } from '@/lib/movementTag';
import { buildNarrationPrompt } from '@/lib/turnPipeline/narrationPrompt';
import { migrateWorld } from '@/lib/version';
import type { ChatMessage, DictionaryEntry, Entity } from '@/types';
import {
  assertOnlyRostersDiffer, fillLayout, layoutTemplate, presenceRoster, renderLayoutA, renderLayoutC, withLoreOf, type PersonPresence,
} from './presenceLayout';
import { controlTemplate } from './preLayoutH';

export const MAX_TOKENS = 700;
export const WORLD_FILE = 'src/defaultworlds/emberwatch.json';
const readJson = <T,>(file: string) => JSON.parse(readFileSync(file, 'utf8')) as T;

type World = AuthoredWorld & { dictionaries: { enabled?: boolean; entries: DictionaryEntry[] }[] };
// migrateWorld returns the stored world shape; the scene builder reads it as an authored world, as the A/B probe does.
export const world = migrateWorld(readJson<unknown>(path.join(process.cwd(), WORLD_FILE))) as unknown as World;
const entityNamed = (name: string) => {
  const e = world.entities.find((x) => x.name === name);
  if (!e) throw new Error(`Emberwatch has no entity named ${name}`);
  return e;
};
const placeNamed = (name: string) => {
  const l = world.locations.find((x) => x.name === name);
  if (!l) throw new Error(`Emberwatch has no location named ${name}`);
  return l;
};

/** One scripted turn: where the player is, who stands where, the prior exchange and the action. */
export type Case = {
  id: string;
  rule: string;
  at: string;
  /** Here and taking part; everyone else positioned here is quiet. */
  inScene: string[];
  /** Positions that differ from each entity's first Start. */
  moved?: Record<string, string>;
  /** No Position this turn. */
  away?: string[];
  movement?: Record<string, { follow?: 'following' | 'waiting'; strict?: boolean }>;
  prior: { action: string; narration: string };
  action: string;
};

export const CASES: Case[] = [
  {
    id: 'where-is', rule: 'the player asks where someone is', at: 'The Cinder and Crown', inScene: ['Wenna Tallow'],
    prior: { action: 'I take a stool at the bar of the Cinder and Crown.', narration: 'The common room smells of woodsmoke and spilled ale. Wenna Tallow sets a cup in front of you and wipes the bar with a rag, nodding toward the stew pot.' },
    action: 'I ask Wenna where I can find Bryony Fenn right now.',
  },
  {
    id: 'mention-away', rule: 'the action mentions an Away person', at: 'Ashford Square', inScene: ['Mara Venn'],
    away: ['Hob Wainwright'],
    prior: { action: 'I cross Ashford Square toward the well.', narration: 'Wind pushes grit across the cobbles. Mara Venn stands by the well with an empty bucket, watching the road out of town.' },
    action: 'I ask Mara if Hob Wainwright is back from the road yet. I need him to haul a load for me today.',
  },
  {
    id: 'call-strict', rule: 'the player calls over a Strict nearby person', at: 'Emberwatch Keep', inScene: [],
    movement: { 'Bram Oakes': { strict: true } },
    prior: { action: 'I walk up the ramp into the gate yard of Emberwatch Keep.', narration: 'The gate yard is quiet but for the ring of a hammer from the smithy across the yard. Its doorway glows orange.' },
    action: 'I shout toward the Smithy for Bram Oakes to come out and talk with me here in the yard.',
  },
  {
    id: 'companion-follows', rule: 'a companion follows', at: 'Ashford Square', inScene: ['Sylvie Thornwhistle', 'Reeve Godric Holt'],
    moved: { 'Sylvie Thornwhistle': 'Ashford Square' },
    movement: { 'Sylvie Thornwhistle': { follow: 'following' }, 'Reeve Godric Holt': { strict: true } },
    prior: { action: 'I tell the Reeve I will see what the chapel knows about the lights.', narration: 'Reeve Godric Holt grunts and turns back to his ledger. Sylvie Thornwhistle stands at your elbow, already bored with the square.' },
    action: 'I head across the square to the Chapel of the Ember.',
  },
  {
    id: 'move', rule: 'a move turn', at: 'Ashford Square', inScene: ['Mara Venn'],
    away: ['Corvin Vale'],
    prior: { action: 'I ask Mara where a stranger can get a hot meal.', narration: 'Mara points toward the Cinder and Crown. "Wenna keeps the pot on," she says. "Corvin Vale has not shown his face there in days, so it is quiet."' },
    action: 'I thank Mara and walk into the Cinder and Crown.',
  },
  {
    id: 'quiet-here', rule: 'a quiet Here person', at: "The Captain's Hall", inScene: ['Captain Orrin Blackwell'],
    moved: { Albus: "The Captain's Hall", 'Sylvie Thornwhistle': "The Captain's Hall", 'Captain Orrin Blackwell': "The Captain's Hall" },
    movement: { 'Sylvie Thornwhistle': { follow: 'waiting' } },
    prior: { action: 'I report to the Captain at his table.', narration: 'Captain Orrin Blackwell looks up from a spread of maps, weighted at the corners with daggers. "Speak," he says.' },
    action: 'I ask the Captain whether Albus is around. I need his help to read this old map.',
  },
];

// Every placeholder at its first value, so every arm and run reads one playthrough.
const ROLLS = { world: Object.fromEntries((world.placeholders ?? []).flatMap((p) => {
  const first = p.values?.[0];
  return first && 'text' in first && typeof first.text === 'string' ? [[p.id, first.text]] : [];
})) };

/** Each entity's first Start: where it stands unless a case moves it. */
const startOf = (e: Entity) => e.routines?.[0]?.starts?.[0]?.place ?? null;

/** The chip scene a case describes. */
export function caseScene(c: Case): ChipScene {
  const location = placeNamed(c.at);
  const base = authoredChipScene(world, { location, rolls: ROLLS });
  const ids = (names: readonly string[] = []) => names.map((n) => entityNamed(n).id);
  const away = new Set(ids(c.away));
  const moved = new Map(Object.entries(c.moved ?? {}).map(([n, place]) => [entityNamed(n).id, placeNamed(place).id]));
  const position = (e: Pick<Entity, 'id'>) => {
    if (away.has(e.id)) return null;
    const entity = world.entities.find((x) => x.id === e.id);
    return moved.get(e.id) ?? (entity ? startOf(entity) : null);
  };
  const inScene = ids(c.inScene);
  for (const id of inScene) if (position({ id }) !== location.id) throw new Error(`${c.id}: ${id} is in the scene but stands elsewhere`);
  // Here is everyone positioned at the player's place, as play reads it.
  const here = [...inScene, ...world.entities.filter((e) => !inScene.includes(e.id) && position(e) === location.id).map((e) => e.id)];
  const movement: MovementStates = Object.fromEntries(Object.entries(c.movement ?? {}).map(([n, s]) => [entityNamed(n).id, { strict: !!s.strict, ...(s.follow && { follow: s.follow }) }]));
  return {
    ...base,
    presentIds: here,
    inSceneIds: inScene,
    placesOf: (e) => {
      const at = position(e);
      return at ? [at] : [];
    },
    movement,
  };
}

export const lore = world.dictionaries.flatMap((book) => (book.enabled === false ? [] : book.entries));


export type PresenceArm = 'control' | 'layout-a' | 'layout-c' | 'layout-h';

const layoutOf = (arm: 'layout-a' | 'layout-c' | 'layout-h', scene: ChipScene, people: readonly PersonPresence[]) => (
  arm === 'layout-c' ? renderLayoutC(scene, people) : renderLayoutA(scene, people, { mergeHere: arm === 'layout-h' })
);

/**
 * One arm's system prompt for a case, with the presence each listed person got. H renders through the shipped
 * narration prompt; `referenceH` renders it through the probe renderer instead.
 */
export function caseRequest(c: Case, arm: PresenceArm, { referenceH = false }: { referenceH?: boolean } = {}) {
  const mention = { action: c.action, narration: c.prior.narration };
  const scene = { ...caseScene(c), mention };
  const people = presenceRoster(scene, mention);
  const history = [
    { role: 'user', content: c.prior.action },
    { role: 'assistant', content: c.prior.narration },
  ] as ChatMessage[];
  const render = (template: string) => buildNarrationPrompt({
    template, ctx: chipValues(scene), action: c.action, history, dictionary: lore.map((e) => ({ ...e, value: scene.resolve(e.value) })),
    actionVec: null, semanticLore: false, embedVectors: new Map(),
    language: 'English', paragraphLimit: 'single', maxTokens: MAX_TOKENS, markdownOutput: false, sectionStyle: 'markdown', resolvePH: scene.resolve,
  }).prompt;
  const control = render(controlTemplate());
  const system = arm === 'control' ? control
    : arm === 'layout-h' && !referenceH ? withLoreOf(render(defaultSystemPrompt), control)
    : withLoreOf(fillLayout(render(layoutTemplate()), layoutOf(arm, scene, people)), control);
  assertOnlyRostersDiffer(system, control);
  return { system, people, history };
}
