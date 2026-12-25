// DEV only: the `scriptLandingBig` fixture, a few huge Scripts shaped from a large world's counts, never its text.

import type { Entity, GameLocation, Item, Placeholder, Script, Stat, StatGroup, StatLink, Trait, World } from '@/types';

export interface BigScript {
  timing: 'before' | 'after' | 'output';
  /** Source size; comment bytes fill what the code does not. */
  kb: number;
  /** Loop turns of author work; sets the evaluation time. */
  iterations: number;
  /** `tell` only, or a question the player answers; absent = no `player` call. */
  player?: 'tell' | 'confirm' | 'ask' | 'input';
}

export interface BigRunsShape {
  scripts: readonly BigScript[];
  entities: number;
  traits: number;
  locations: number;
  items: number;
  placeholders: number;
  /** Entities and traits behind a gate. */
  gatedEntities: number;
  gatedTraits: number;
  /** Characters of description text on each record. */
  proseChars: number;
  /** Values per placeholder, and characters in each. */
  placeholderValues: number;
  valueChars: number;
  /** World stats with no Script; every program carries each, so they fill the snapshot's size. */
  fillerStats: number;
  /** Blueprint stats every entity links. */
  ownerStats: number;
  /** Traits each entity holds of its own. */
  ownerTraits: number;
}

// Totals with the base world's records. 11 of 14 chain Scripts name `player`, 5 only tell; Asyncify runs take about twice the time per loop turn.
export const GLOWING_FOREST_SHAPE: BigRunsShape = {
  scripts: [
    { timing: 'before', kb: 547, iterations: 2_700_000, player: 'confirm' },
    { timing: 'before', kb: 420, iterations: 1_950_000, player: 'ask' },
    { timing: 'before', kb: 310, iterations: 1_170_000, player: 'tell' },
    { timing: 'before', kb: 120, iterations: 560_000, player: 'tell' },
    { timing: 'before', kb: 60, iterations: 560_000 },
    { timing: 'before', kb: 25, iterations: 330_000 },
    { timing: 'after', kb: 280, iterations: 620_000, player: 'input' },
    { timing: 'after', kb: 200, iterations: 320_000, player: 'confirm' },
    { timing: 'after', kb: 150, iterations: 90_000, player: 'ask' },
    { timing: 'after', kb: 90, iterations: 20_000, player: 'confirm' },
    { timing: 'after', kb: 50, iterations: 50_000, player: 'tell' },
    { timing: 'after', kb: 30, iterations: 20_000, player: 'tell' },
    { timing: 'after', kb: 20, iterations: 20_000, player: 'tell' },
    { timing: 'after', kb: 13, iterations: 20_000 },
    { timing: 'output', kb: 225, iterations: 1_400_000 },
  ],
  entities: 72, traits: 65, locations: 55, items: 210, placeholders: 119, gatedEntities: 12, gatedTraits: 20, proseChars: 400, ownerStats: 14, ownerTraits: 5, fillerStats: 165, placeholderValues: 12, valueChars: 60,
};

const TALLY = 'Tally';
const GATE_TRAIT = 'dev-big-trait-0';
const BLUEPRINTS_ID = 'dev-big-blueprints';

const PLAYER_LINES: Record<NonNullable<BigScript['player']>, string> = {
  tell: 'player.tell("Step " + (acc % 5));',
  confirm: 'if (player.confirm("Go on?")) acc += 1;',
  ask: 'if (player.ask("Which way?", ["Left", "Right", "Back"]) === "Left") acc += 1;',
  input: 'acc += player.input("A word?").length;',
};

/** The globals a large-world Script reads: the entity, item, stat and placeholder maps. */
const readsOf = (): string[] => [
  // Named entries, never an enumeration: `Object.keys` on a map loads every entry.
  `const seen = [entities[${JSON.stringify(nameOf('Character', 0))}], items[${JSON.stringify(nameOf('Item', 0))}], placeholders['Holder 1']]`,
  '  .reduce((sum, entry) => sum + String(entry.id).length, stats.Tally.value);',
];

/** Real author work (reads of the world's globals, a fixed loop and a write); `Math.random` never appears, so every run costs the same. */
function codeOf(script: BigScript, index: number): string {
  const work = [
    ...readsOf(),
    'let acc = seen % 2;',
    `for (let i = 0; i < ${script.iterations}; i += 1) acc += i % 7;`,
  ];
  if (script.timing === 'output') {
    return [...work, `stats.${TALLY}.value = stats.${TALLY}.value + (acc % 2);`, 'narration.sentence = narration.sentence;'].join('\n');
  }
  const asked = script.player ? [PLAYER_LINES[script.player]] : [];
  return [...work, ...asked, `stats.${TALLY}.value = stats.${TALLY}.value + (acc % 2) + ${index % 2};`].join('\n');
}

/** `code` followed by comment lines up to `kb` KB; comments parse almost free, so the time stays the code's. */
function padded(code: string, kb: number): string {
  const target = kb * 1024;
  if (code.length >= target) return code;
  const line = `// ${'filler '.repeat(11)}\n`;
  return `${code}\n${line.repeat(Math.ceil((target - code.length) / line.length))}`.slice(0, target);
}

/** A long author-style name; names ride into every program. */
const nameOf = (kind: string, i: number): string => `${kind} ${i + 1} of the Glowing Forest Hollow Beyond the Old Stone Bridge`;

const prose = (chars: number, seed: string): string => {
  const sentence = `${seed} stands in the quiet light and waits for what comes next. `;
  return sentence.repeat(Math.ceil(chars / sentence.length)).slice(0, chars);
};

/** `base` with the big world's scripts and data. */
export function devScriptLandingBigWorld(base: World, placeId: string, shape: BigRunsShape = GLOWING_FOREST_SHAPE): World {
  const text = (name: string) => prose(shape.proseChars, name);
  const locations: GameLocation[] = Array.from({ length: shape.locations - base.locations.length }, (_, i) => ({
    id: `dev-big-place-${i}`, name: nameOf('Place', i), playerDescription: text(`Place ${i + 1}`), aiDescription: text(`Place ${i + 1}`),
    // The fixture sets only the fields a run reads; `GameLocation` asks for more.
  } as unknown as GameLocation));
  const traits: Trait[] = Array.from({ length: shape.traits - base.traits.length }, (_, i) => ({
    id: `dev-big-trait-${i}`, name: nameOf('Trait', i), playerDescription: text(`Trait ${i + 1}`), aiDescription: text(`Trait ${i + 1}`), modifiers: [],
    // The first trait is on from the start, so the gates hold; later traits are gated behind it.
    ...(i === 0 ? { isDefault: true, mode: 'automatic' } : {}),
    ...(i > 0 && i <= shape.gatedTraits ? { requires: [{ all: [{ kind: 'trait', id: GATE_TRAIT }] }] } : {}),
  } as unknown as Trait));
  const blueprints: Stat[] = Array.from({ length: shape.ownerStats }, (_, i) => ({
    id: `dev-big-bp-${i}`, name: `Quality ${i + 1}`, type: 'number', description: '', min: 0, max: 100, value: 10, regen: 0, descriptors: [], groupId: BLUEPRINTS_ID,
  }));
  const links = (ownerId: string): StatLink[] => blueprints.map((bp, n) => ({
    id: `${ownerId}-${bp.id}`, originalId: bp.id, kind: 'stat', originalName: bp.name, groupId: null, order: n,
  }));
  const entities: Entity[] = Array.from({ length: shape.entities - base.entities.length }, (_, i) => ({
    id: `dev-big-entity-${i}`, name: nameOf('Character', i), playerDescription: text(`Character ${i + 1}`), aiDescription: text(`Character ${i + 1}`),
    aliases: [`Nick ${i + 1}`], type: '', image: null, sound: null, model: null, locations: [placeId, `dev-big-place-${i % shape.locations}`],
    statLinks: links(`dev-big-entity-${i}`),
    traits: Array.from({ length: shape.ownerTraits }, (_, n) => ({ id: `dev-big-entity-${i}-trait-${n}`, name: `Habit ${n + 1}`, modifiers: [] })),
    ...(i < shape.gatedEntities ? { enabledWhen: [{ all: [{ kind: 'trait', id: GATE_TRAIT }] }] } : {}),
  } as unknown as Entity));
  const items: Item[] = Array.from({ length: shape.items - (base.items ?? []).length }, (_, i) => ({
    id: `dev-big-item-${i}`, name: nameOf('Item', i), playerDescription: text(`Item ${i + 1}`), aiDescription: text(`Item ${i + 1}`),
  } as unknown as Item));
  const placeholders: Placeholder[] = Array.from({ length: shape.placeholders - (base.placeholders ?? []).length }, (_, i) => ({
    id: `dev-big-ph-${i}`, name: `Holder ${i + 1}`,
    values: Array.from({ length: shape.placeholderValues }, (_, n) => ({ id: `dev-big-ph-${i}-${n}`, text: prose(shape.valueChars, `Holder ${i + 1} value ${n + 1}`) })),
  }));
  const tally: Stat = {
    id: 'dev-big-tally', name: TALLY, type: 'number', description: '', min: 0, max: 1_000_000, value: 0, regen: 0, descriptors: [],
  };
  const fillers = Array.from({ length: shape.fillerStats }, (_, i): Stat => ({
    id: `dev-big-filler-${i}`, name: nameOf('Measure', i), type: 'number', description: '', min: 0, max: 100, value: 10, regen: 0, descriptors: [],
  }));
  const scripts: Script[] = shape.scripts.map((script, i) => ({
    id: `dev-big-script-${i}`, name: `${script.timing} ${i + 1}`, timing: script.timing, code: padded(codeOf(script, i), script.kb),
  }));
  return {
    ...base,
    stats: [...base.stats, tally, ...blueprints, ...fillers],
    statGroups: [...(base.statGroups ?? []), { id: BLUEPRINTS_ID, name: 'Blueprints', parentId: null, system: 'blueprints' } as StatGroup],
    locations: [...base.locations, ...locations],
    entities: [...entities, ...base.entities],
    traits: [...base.traits, ...traits],
    items: [...(base.items ?? []), ...items],
    placeholders: [...(base.placeholders ?? []), ...placeholders],
    scripts: [...(base.scripts ?? []), ...scripts],
  };
}
