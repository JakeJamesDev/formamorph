/**
 * Every way a script writes a Script Name, by kind and form, with one world that holds all the names. The
 * suggestion, warning, rename and Find All Uses tests run the same rows through their own reader. A new kind or
 * form does not typecheck until it has rows here.
 *
 * `«»` in a row's code marks the name as written, without its quotes.
 */
import { statBoxLookup, traitBoxSelf, type CodeCardWorld } from '@/lib/codeWorldLookup';
import type { PlaceholderOwners } from '@/lib/placeholderHomes';
import type { SurfaceAnalysisOptions } from '@/lib/statCodeAnalysis';
import { cardWorldNames, statBoxAnalysisOptions } from '@/lib/statCodeBoxOptions';
import type { CodeMapOwner, ScriptNameForm, ScriptNameKind } from '@/lib/statCodeResolver';
import {
  EFFECT_SCRIPT_SURFACE, ITEM_SCRIPT_SURFACE, scriptSurface, SKILL_SCRIPT_SURFACE, STAT_CODE_SURFACE, TRAIT_SCRIPT_SURFACE, WORLD_SCRIPT_SURFACE,
} from '@/lib/statCodeSurface';
import { statCodeOwners } from '@/lib/statCodeTargets';
import { worldToolSurface } from '@/lib/tools/worldToolSurface';
import { scriptWorldTool } from '@/test/worldToolFixtures';
import type { Currency, Dictionary, Effect, Entity, GameLocation, Item, Placeholder, Skill, Stat, Trait, TraitLink, WorldOption } from '@/types';

/** Where a row's code sits. `entity` is Mara's own stat box, whose `owner` is Mara. `ownTrait` is Mara's own
 *  trait, and `linkTrait` is Mara's link that overrides Brave's scripts. */
export type ScriptHomeKind = 'stat' | 'entity' | 'world' | 'trait' | 'ownTrait' | 'linkTrait' | 'tool' | 'item' | 'effect' | 'skill';

export interface ScriptNameRow {
  id: string;
  code: string;
  /** The name the row reads, as a run reads it. */
  name: string;
  /** Absent = a world script. */
  home?: ScriptHomeKind;
  /** Find All Uses has no search for this kind of name. */
  noUses?: true;
  /** The route facts both module answers give. */
  route?: { owner?: CodeMapOwner; path?: readonly string[]; dictionary?: string };
}

const world = { route: 'world' } as const;
const owner = { route: 'owner' } as const;
const persona = { route: 'persona' } as const;
const mara = { route: 'entity', entity: 'Mara' } as const;
const torch = { route: 'item', item: 'Torch' } as const;

const SCRIPT_NAME_ROWS: { [K in ScriptNameKind]: { [F in ScriptNameForm]: ScriptNameRow[] } } = {
  stat: {
    key: [
      { id: 'stat dot', code: 'return stats.«Vigor».value;', name: 'Vigor', route: { owner: world } },
      { id: 'stat in a stat box', code: 'return stats.«Vigor».value;', name: 'Vigor', home: 'stat', route: { owner: world } },
      { id: 'stat on owner', code: 'return owner.stats.«Trust».value;', name: 'Trust', home: 'entity', route: { owner } },
      { id: 'stat on an entity', code: 'return entities.Mara.stats["«Trust»"].value;', name: 'Trust', route: { owner: mara } },
      { id: 'stat through a variable', code: 'const all = stats;\nreturn all.«Vigor».value;', name: 'Vigor', route: { owner: world } },
    ],
  },
  trait: {
    key: [
      { id: 'trait dot', code: 'return traits.«Brave».enabled;', name: 'Brave', route: { owner: world } },
      { id: 'trait in a trait box', code: 'return traits.«Brave».enabled;', name: 'Brave', home: 'trait', route: { owner: world } },
      { id: 'trait in a World Tool', code: 'return traits.«Brave».enabled;', name: 'Brave', home: 'tool', route: { owner: world } },
      { id: 'trait on owner', code: 'return owner.traits.«Scarred».enabled;', name: 'Scarred', home: 'entity', route: { owner } },
      { id: 'trait on persona', code: 'return persona.traits.«Calm».enabled;', name: 'Calm', route: { owner: persona } },
      { id: 'trait on an entity', code: "return entities['Mara'].traits['«Scarred»'].enabled;", name: 'Scarred', route: { owner: mara } },
      { id: 'trait on owner in an own trait', code: 'return owner.traits.«Scarred».enabled;', name: 'Scarred', home: 'ownTrait', route: { owner } },
      { id: 'trait on owner in a link override', code: 'return owner.traits.«Scarred».enabled;', name: 'Scarred', home: 'linkTrait', route: { owner } },
      { id: 'trait through a variable', code: 'const mine = owner.traits;\nreturn mine.«Scarred».enabled;', name: 'Scarred', home: 'entity', route: { owner } },
      { id: 'trait through a variable named as the global', code: 'const traits = owner.traits;\nreturn traits.«Scarred».enabled;', name: 'Scarred', home: 'entity', route: { owner } },
      { id: 'trait in backticks', code: 'return traits[`«Brave»`].enabled;', name: 'Brave', route: { owner: world } },
      { id: 'trait with an escaped quote', code: "return traits['«Devil\\'s Mark»'].enabled;", name: "Devil's Mark", route: { owner: world } },
    ],
  },
  placeholder: {
    key: [
      { id: 'placeholder dot', code: 'return placeholders.«Mood».value;', name: 'Mood', route: { owner: world, path: ['Mood'] } },
      { id: 'placeholder on owner', code: 'return owner.placeholders.«Hair».value;', name: 'Hair', home: 'entity', route: { owner, path: ['Hair'] } },
      { id: 'placeholder on an entity', code: 'return entities.Mara.placeholders.«Hair».value;', name: 'Hair', route: { owner: mara, path: ['Hair'] } },
      { id: 'placeholder on an item', code: 'return items.Torch.placeholders.«Edge».value;', name: 'Edge', route: { owner: torch, path: ['Edge'] } },
      { id: 'placeholder on a book', code: 'return dictionaries.Fauna.placeholders["«Beast»"].value;', name: 'Beast', route: { owner: { route: 'dictionary', dictionary: 'Fauna' }, path: ['Beast'] } },
    ],
  },
  entity: {
    key: [
      { id: 'entity dot', code: 'return entities.«Mara».name;', name: 'Mara' },
      { id: 'entity in brackets', code: 'return entities["«Mara»"].name;', name: 'Mara' },
    ],
  },
  dictionary: {
    key: [{ id: 'dictionary dot', code: 'return dictionaries.«Fauna».name;', name: 'Fauna' }],
  },
  dictionaryEntry: {
    key: [{ id: 'entry dot', noUses: true, code: 'return dictionaries.Fauna.entries.«Wolf».enabled;', name: 'Wolf', route: { dictionary: 'Fauna' } }],
  },
  location: {
    key: [
      { id: 'location dot', code: 'return locations.«Cellar».name;', name: 'Cellar' },
      { id: 'location in brackets', code: 'return locations["«Cellar»"].name;', name: 'Cellar' },
    ],
  },
  worldOption: {
    key: [
      { id: 'option dot', code: 'return options.«Gore»;', name: 'Gore' },
      { id: 'option in brackets', code: 'return options["«Gore»"];', name: 'Gore' },
    ],
  },
  item: {
    key: [
      { id: 'item dot', noUses: true, code: 'return items.«Torch».name;', name: 'Torch' },
      { id: 'item in brackets', noUses: true, code: 'return items["«Iron Sword»"].name;', name: 'Iron Sword' },
      { id: 'item in an item script', noUses: true, code: 'return items.«Torch».name;', name: 'Torch', home: 'item' },
    ],
  },
  currency: {
    key: [{ id: 'currency in brackets', code: 'return currencies["«Gold»"].name;', name: 'Gold' }],
  },
  effect: {
    key: [
      { id: 'effect in brackets', noUses: true, code: 'return effects["«Poisoned»"].name;', name: 'Poisoned' },
      { id: 'effect in an Effect script', noUses: true, code: 'return effects.«Poisoned».name;', name: 'Poisoned', home: 'effect' },
    ],
  },
  skill: {
    key: [
      { id: 'skill in brackets', noUses: true, code: 'return skills["«Tracking»"].name;', name: 'Tracking' },
      { id: 'skill in a Skill script', noUses: true, code: 'return skills.«Tracking».name;', name: 'Tracking', home: 'skill' },
    ],
  },
};

/** Code that reads no Script Name at the mark. */
export const NO_NAME_ROWS: Pick<ScriptNameRow, 'id' | 'code' | 'home'>[] = [
  { id: 'the author’s own variable', code: 'const box = { Brave: 1 };\nreturn box.«Brave»;' },
  { id: 'plain text', code: 'return "«Brave»";' },
  { id: 'text in backticks with a value in it', code: 'return traits[`Brave${1}«x»`];' },
  { id: 'a global the code declares again', code: 'const traits = {};\nreturn traits.«Brave»;' },
  { id: 'args in a World Tool', code: 'return args.«Brave»;', home: 'tool' },
  { id: 'a variable set twice', code: 'let mine = owner.traits;\nmine = traits;\nreturn mine.«Scarred»;', home: 'entity' },
  { id: 'a variable of another function', code: 'function a() { const mine = traits; return mine; }\nfunction b() { return mine.«Brave»; }' },
  { id: 'a callback that also reads self', code: 'return location.present.some((e) => self.value > 1 && e.«Vigor»);', home: 'stat' },
];

/** A row's code with the marks gone, and where the marked name sits. */
export function readRow({ code }: Pick<ScriptNameRow, 'code'>): { code: string; from: number; to: number } {
  const from = code.indexOf('«');
  const to = code.indexOf('»') - 1;
  const clean = code.replace('«', '').replace('»', '');
  return { code: clean, from, to };
}

const stat = (id: string, name: string): Stat => ({ id, name, type: 'number', description: '', min: 0, max: 100, value: 0, regen: 0, descriptors: [] });
const trait = (id: string, name: string): Trait => ({ id, name, modifiers: [] });
const placeholder = (id: string, name: string): Placeholder => ({ id, name, values: [{ id: `${id}-value`, text: 'plain' }] });
const record = <T>(value: { id: string; name: string } & Partial<T>): T => value as T;

/** The id of each name that a rename or a Find All Uses search starts from. */
export const ROW_IDS: Record<string, string> = {
  Trust: 'trust', Vigor: 'vigor', Brave: 'brave', "Devil's Mark": 'mark', Scarred: 'scarred', Calm: 'calm',
  Mood: 'mood', Hair: 'hair', Edge: 'edge', Beast: 'beast', Mara: 'mara', Fauna: 'fauna', Cellar: 'cellar', Gore: 'gore', Gold: 'gold',
};

/** Every name a row may suggest, by kind. */
export const WORLD_NAMES: Record<ScriptNameKind, readonly string[]> = {
  stat: ['Vigor', 'Trust'],
  trait: ['Brave', "Devil's Mark", 'Scarred', 'Calm'],
  placeholder: ['Mood', 'Hair', 'Edge', 'Beast'],
  entity: ['Mara', 'Ann'],
  dictionary: ['Fauna'],
  dictionaryEntry: ['Wolf'],
  location: ['Cellar'],
  worldOption: ['Gore'],
  item: ['Torch', 'Iron Sword'],
  currency: ['Gold'],
  effect: ['Poisoned'],
  skill: ['Tracking'],
};

export const WORLD_STATS = [stat('vigor', 'Vigor')];
const WORLD_TRAITS = [trait('brave', 'Brave'), trait('mark', "Devil's Mark")];
export const WORLD_PLACEHOLDERS = [placeholder('mood', 'Mood'), placeholder('hair', 'Hair'), placeholder('edge', 'Edge'), placeholder('beast', 'Beast')];
const MARA: Entity = { id: 'mara', name: 'Mara', stats: [stat('trust', 'Trust')], traits: [trait('scarred', 'Scarred')] };
const ANN: Entity = { id: 'ann', name: 'Ann', persona: true, traits: [trait('calm', 'Calm')] };
const FAUNA: Dictionary = { id: 'fauna', name: 'Fauna', entries: [{ id: 'wolf', name: 'Wolf', key: ['wolf'], value: 'A wolf.' } as Dictionary['entries'][number]] };
const CELLAR = record<GameLocation>({ id: 'cellar', name: 'Cellar', isStarting: true });
const WORLD_ITEMS = [record<Item>({ id: 'torch', name: 'Torch' }), record<Item>({ id: 'sword', name: 'Iron Sword' })];
const WORLD_CURRENCIES = [record<Currency>({ id: 'gold', name: 'Gold', backing: { kind: 'name' } })];
const WORLD_EFFECTS = [record<Effect>({ id: 'poisoned', name: 'Poisoned' })];
const WORLD_SKILLS = [record<Skill>({ id: 'tracking', name: 'Tracking' })];
const WORLD_OPTIONS = [record<WorldOption>({ id: 'gore', name: 'Gore', type: 'boolean' })];
const PLACEHOLDER_OWNERS: PlaceholderOwners = new Map([
  ['hair', { kind: 'entity', id: 'mara', name: 'Mara' }],
  ['edge', { kind: 'item', id: 'torch', name: 'Torch' }],
  ['beast', { kind: 'dictionary', id: 'fauna', name: 'Fauna' }],
]);

export const TABLE_WORLD: CodeCardWorld & { currencies: Currency[] } = {
  stats: WORLD_STATS, statGroups: [], traits: WORLD_TRAITS, traitGroups: [], entities: [MARA, ANN],
  placeholders: WORLD_PLACEHOLDERS, placeholderOwners: PLACEHOLDER_OWNERS, dictionaries: [FAUNA], locations: [CELLAR],
  items: WORLD_ITEMS, currencies: WORLD_CURRENCIES, effects: WORLD_EFFECTS, skills: WORLD_SKILLS, options: WORLD_OPTIONS,
};

/** The world with `code` in the script home `home`, and no other script. */
export function worldWithCode(code: string, home: ScriptHomeKind = 'world'): typeof TABLE_WORLD {
  const scripts = [{ id: 's', timing: 'after' as const, code }];
  const withScripts = <T extends object>(list: T[]) => list.map((entry, at) => (at === 0 ? { ...entry, scripts } : entry));
  const link: TraitLink = { id: 'link', originalId: 'brave', kind: 'trait', originalName: 'Brave', groupId: null, overrides: { brave: { scripts: { value: scripts, blueprint: [] } } } };
  const maraIn: Partial<Record<ScriptHomeKind, Entity>> = {
    entity: { ...MARA, stats: withScripts([...MARA.stats!]) },
    ownTrait: { ...MARA, traits: withScripts([...MARA.traits!]) },
    linkTrait: { ...MARA, traitLinks: [link] },
  };
  return {
    ...TABLE_WORLD,
    stats: home === 'stat' ? withScripts(WORLD_STATS) : WORLD_STATS,
    traits: home === 'trait' ? withScripts(WORLD_TRAITS) : WORLD_TRAITS,
    entities: [maraIn[home] ?? MARA, ANN],
    worldScripts: home === 'world' ? scripts : [],
    worldTools: home === 'tool' ? [scriptWorldTool('t', 'Tool', code)] : [],
    items: home === 'item' ? withScripts(WORLD_ITEMS) : WORLD_ITEMS,
    effects: home === 'effect' ? withScripts(WORLD_EFFECTS) : WORLD_EFFECTS,
    skills: home === 'skill' ? withScripts(WORLD_SKILLS) : WORLD_SKILLS,
  };
}

/** The options the editor gives a box of `home`, as `codeItemUses` reads them. */
export function homeOptions(home: ScriptHomeKind = 'world'): SurfaceAnalysisOptions {
  const names = cardWorldNames(TABLE_WORLD);
  const owners = statCodeOwners({ ...TABLE_WORLD, placeholders: WORLD_PLACEHOLDERS });
  const entityOwner = { kind: 'entity' as const, entityId: 'mara' };
  // A box whose `owner` is Mara.
  const onMara = home === 'entity' || home === 'ownTrait' || home === 'linkTrait';
  const lookup = statBoxLookup(owners, {
    owner: onMara ? entityOwner : null, timing: 'after', self: home === 'stat' ? WORLD_STATS[0] : traitBoxSelf('', ''),
  }, TABLE_WORLD);
  const surface = {
    stat: STAT_CODE_SURFACE, entity: STAT_CODE_SURFACE, world: WORLD_SCRIPT_SURFACE, trait: TRAIT_SCRIPT_SURFACE,
    ownTrait: TRAIT_SCRIPT_SURFACE, linkTrait: TRAIT_SCRIPT_SURFACE,
    item: ITEM_SCRIPT_SURFACE, effect: EFFECT_SCRIPT_SURFACE, skill: SKILL_SCRIPT_SURFACE, tool: null,
  }[home];
  return statBoxAnalysisOptions(names, {
    selfName: home === 'stat' ? 'Vigor' : home === 'entity' ? 'Trust' : '',
    surface: surface ? scriptSurface(surface, 'after') : worldToolSurface([], 'after'),
    ...(onMara && { owner: { kind: 'entity', statNames: ['Trust'] } }),
    lookup,
  });
}

/** Every row with its kind and form. */
export const allRows = (): { kind: ScriptNameKind; form: ScriptNameForm; row: ScriptNameRow }[] =>
  (Object.entries(SCRIPT_NAME_ROWS) as [ScriptNameKind, Record<ScriptNameForm, ScriptNameRow[]>][]).flatMap(([kind, forms]) =>
    (Object.entries(forms) as [ScriptNameForm, ScriptNameRow[]][]).flatMap(([form, rows]) => rows.map((row) => ({ kind, form, row }))));
