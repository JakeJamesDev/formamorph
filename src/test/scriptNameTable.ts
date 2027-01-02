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
import type { Body, Currency, Dictionary, Effect, Entity, GameLocation, Item, Placeholder, Skill, Slot, Stat, Trait, TraitLink, WorldOption } from '@/types';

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
  /** A second kind the same place takes. */
  also?: ScriptNameKind;
  /** The editor has no list for this kind, so the place suggests nothing. */
  noList?: true;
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
const unnamed = { route: 'unnamed' } as const;

const SCRIPT_NAME_ROWS: { [K in ScriptNameKind]: { [F in ScriptNameForm]: ScriptNameRow[] } } = {
  stat: {
    key: [
      { id: 'stat dot', code: 'return stats.«Vigor».value;', name: 'Vigor', route: { owner: world } },
      { id: 'stat in a stat box', code: 'return stats.«Vigor».value;', name: 'Vigor', home: 'stat', route: { owner: world } },
      { id: 'stat on owner', code: 'return owner.stats.«Trust».value;', name: 'Trust', home: 'entity', route: { owner } },
      { id: 'stat on an entity', code: 'return entities.Mara.stats["«Trust»"].value;', name: 'Trust', route: { owner: mara } },
      { id: 'stat through a variable', code: 'const all = stats;\nreturn all.«Vigor».value;', name: 'Vigor', route: { owner: world } },
      { id: 'stat on entity values', code: 'return Object.values(entities).some((e) => e.stats.«Trust».value > 1);', name: 'Trust', route: { owner: unnamed } },
      { id: 'stat on entity pairs', code: 'return Object.entries(entities).some(([, e]) => e.stats.«Trust».value > 1);', name: 'Trust', route: { owner: unnamed } },
      { id: 'stat in a loop over entity values', code: 'for (const e of Object.values(entities)) return e.stats.«Trust».value;', name: 'Trust', route: { owner: unnamed } },
      { id: 'stat in a loop over entity pairs', code: 'for (const [id, e] of Object.entries(entities)) return e.stats.«Trust».value;', name: 'Trust', route: { owner: unnamed } },
      { id: 'stat on a target by index', code: 'return args.targets[0].stats.«Trust».value;', name: 'Trust', home: 'skill', route: { owner: unnamed } },
      { id: 'stat on targets in a callback', code: 'args.targets.forEach((t) => t.stats.«Trust».value);', name: 'Trust', home: 'skill', route: { owner: unnamed } },
      { id: 'stat on targets in a loop', code: 'for (const t of args.targets) return t.stats.«Trust».value;', name: 'Trust', home: 'skill', route: { owner: unnamed } },
      { id: 'stat on a target through a variable', code: 'const t = args.targets[0];\nreturn t.stats.«Trust».value;', name: 'Trust', home: 'skill', route: { owner: unnamed } },
      { id: 'stat on where an item came from', code: 'return args.from.stats.«Trust».value;', name: 'Trust', home: 'item', route: { owner: unnamed } },
      { id: 'stat on where an item went', code: 'return args.to.stats.«Trust».value;', name: 'Trust', home: 'item', route: { owner: unnamed } },
      { id: 'stat on the opening owner', code: 'return opening.owner.stats.«Trust».value;', name: 'Trust', route: { owner: unnamed } },
    ],
    call: [],
    assign: [],
    compare: [
      { id: 'compare a stat from stats', code: 'return Object.values(stats)[0].name === "«Vigor»";', name: 'Vigor' },
      { id: 'case on a stat name', code: 'switch (Object.values(stats)[0].name) { case "«Vigor»": return 1; }\nreturn 0;', name: 'Vigor' },
      { id: 'compare a stat from a list of stats', code: 'return Object.values(stats).some((each) => each.name === "«Vigor»");', name: 'Vigor' },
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
      { id: 'trait on entity values', code: 'return Object.values(entities).filter((e) => e.traits.«Scarred»).length;', name: 'Scarred', route: { owner: unnamed } },
      { id: 'trait on a found entity', code: 'return Object.values(entities).find((e) => e.name).traits.«Scarred».enabled;', name: 'Scarred', route: { owner: unnamed } },
      { id: 'trait on entity pairs', code: 'Object.entries(entities).forEach(([name, e]) => e.traits.«Scarred»);', name: 'Scarred', route: { owner: unnamed } },
      { id: 'trait on the second part of a pair', code: 'return Object.entries(entities).some((pair) => pair[1].traits.«Scarred»);', name: 'Scarred', route: { owner: unnamed } },
      { id: 'trait in a loop over entity values', code: 'for (const e of Object.values(entities)) return e.traits.«Scarred».enabled;', name: 'Scarred', route: { owner: unnamed } },
      { id: 'trait in a loop over entity pairs', code: 'for (const [, e] of Object.entries(entities)) return e.traits.«Scarred».enabled;', name: 'Scarred', route: { owner: unnamed } },
      { id: 'trait through a variable set later', code: 'let m;\nm = owner.traits;\nreturn m.«Scarred».enabled;', name: 'Scarred', home: 'entity', route: { owner } },
      { id: 'trait through the second variable of one declaration', code: 'let count, mine = owner.traits;\nreturn mine.«Scarred».enabled;', name: 'Scarred', home: 'entity', route: { owner } },
      { id: 'trait through a variable that starts null', code: 'let m = null;\nm = owner.traits;\nreturn m.«Scarred».enabled;', name: 'Scarred', home: 'entity', route: { owner } },
      { id: 'trait on a target by index', code: 'return args.targets[0].traits.«Scarred».enabled;', name: 'Scarred', home: 'skill', route: { owner: unnamed } },
      { id: 'trait on targets in a callback', code: 'args.targets.forEach((t) => t.traits.«Scarred»);', name: 'Scarred', home: 'skill', route: { owner: unnamed } },
      { id: 'trait on targets in a loop', code: 'for (const t of args.targets) return t.traits.«Scarred».enabled;', name: 'Scarred', home: 'skill', route: { owner: unnamed } },
      { id: 'trait on targets through a variable', code: 'const hit = args.targets;\nreturn hit[0].traits.«Scarred».enabled;', name: 'Scarred', home: 'skill', route: { owner: unnamed } },
      { id: 'trait on where an item came from', code: 'return args.from.traits.«Scarred».enabled;', name: 'Scarred', home: 'item', route: { owner: unnamed } },
      { id: 'trait on where an item went', code: 'return args.to.traits.«Scarred».enabled;', name: 'Scarred', home: 'item', route: { owner: unnamed } },
      { id: 'trait on the opening owner', code: 'const who = opening.owner;\nreturn who.traits.«Scarred».enabled;', name: 'Scarred', route: { owner: unnamed } },
      { id: 'trait through a variable set in a branch', code: 'let m = undefined;\nif (self.value > 1) { m = owner.traits; }\nreturn m.«Scarred».enabled;', name: 'Scarred', home: 'entity', route: { owner } },
    ],
    call: [],
    assign: [],
    compare: [
      { id: 'compare a trait name', code: 'return Object.values(traits)[0].name === "«Brave»";', name: 'Brave' },
      { id: 'compare the own trait name', code: 'return self.name === "«Brave»";', name: 'Brave', home: 'trait' },
    ],
  },
  placeholder: {
    key: [
      { id: 'placeholder dot', code: 'return placeholders.«Mood».value;', name: 'Mood', route: { owner: world, path: ['Mood'] } },
      { id: 'placeholder on owner', code: 'return owner.placeholders.«Hair».value;', name: 'Hair', home: 'entity', route: { owner, path: ['Hair'] } },
      { id: 'placeholder on an entity', code: 'return entities.Mara.placeholders.«Hair».value;', name: 'Hair', route: { owner: mara, path: ['Hair'] } },
      // No list: only a run names the entity, so the editor offers none of its Placeholders, as with `location.present`.
      { id: 'placeholder on a target', code: 'return args.targets[0].placeholders.«Hair».value;', name: 'Hair', home: 'skill', route: { owner: unnamed, path: ['Hair'] }, noList: true },
      { id: 'placeholder on where an item came from', code: 'return args.from.placeholders.«Hair».value;', name: 'Hair', home: 'item', route: { owner: unnamed, path: ['Hair'] }, noList: true },
      { id: 'placeholder on the opening owner', code: 'return opening.owner.placeholders.«Hair».value;', name: 'Hair', route: { owner: unnamed, path: ['Hair'] }, noList: true },
      { id: 'placeholder on an item', code: 'return items.Torch.placeholders.«Edge».value;', name: 'Edge', route: { owner: torch, path: ['Edge'] } },
      { id: 'placeholder on a book', code: 'return dictionaries.Fauna.placeholders["«Beast»"].value;', name: 'Beast', route: { owner: { route: 'dictionary', dictionary: 'Fauna' }, path: ['Beast'] } },
    ],
    call: [],
    assign: [],
    compare: [
      { id: 'compare a placeholder name', code: 'return Object.values(placeholders)[0].name === "«Mood»";', name: 'Mood' },
    ],
  },
  entity: {
    key: [
      { id: 'entity dot', code: 'return entities.«Mara».name;', name: 'Mara' },
      { id: 'entity in brackets', code: 'return entities["«Mara»"].name;', name: 'Mara' },
    ],
    call: [
      { id: 'give to an entity', code: 'items.Torch.give("«Mara»");', name: 'Mara', also: 'location' },
      { id: 'move an instance to an entity', code: 'instance.moveTo("«Mara»");', name: 'Mara', home: 'item', also: 'location' },
      { id: 'apply an effect', code: 'effects.Poisoned.apply("«Mara»");', name: 'Mara' },
      { id: 'source of an effect', code: 'effects.Poisoned.apply("Ann", { from: "«Mara»" });', name: 'Mara' },
      { id: 'remove an effect', code: 'effects.Poisoned.remove("«Mara»");', name: 'Mara' },
      { id: 'balance of a holder', code: 'return currencies.Gold.balance("«Mara»");', name: 'Mara' },
      { id: 'payer', code: 'currencies.Gold.pay("«Mara»", persona, 5);', name: 'Mara' },
      { id: 'payee', code: 'currencies.Gold.pay(persona, "«Mara»", 5);', name: 'Mara' },
    ],
    assign: [],
    compare: [
      { id: 'compare an instance owner', code: 'return persona.items[0].owner === "«Mara»";', name: 'Mara' },
      { id: 'compare an entity name from either side', code: 'return "«Mara»" !== owner.name;', name: 'Mara', home: 'entity' },
      { id: 'compare where an item came from', code: 'return args.from.name === "«Mara»";', name: 'Mara', home: 'item', also: 'location' },
      { id: 'name in the entities map', code: 'return "«Mara»" in entities;', name: 'Mara' },
    ],
  },
  dictionary: {
    key: [{ id: 'dictionary dot', code: 'return dictionaries.«Fauna».name;', name: 'Fauna' }],
    call: [],
    assign: [],
    compare: [
      { id: 'compare a book name', code: 'return Object.values(dictionaries)[0].name === "«Fauna»";', name: 'Fauna' },
    ],
  },
  dictionaryEntry: {
    key: [{ id: 'entry dot', noUses: true, code: 'return dictionaries.Fauna.entries.«Wolf».enabled;', name: 'Wolf', route: { dictionary: 'Fauna' } }],
    call: [],
    assign: [],
    compare: [
      { id: 'compare an entry name', code: 'return dictionaries.Fauna.entries.Wolf.name === "«Wolf»";', name: 'Wolf', noUses: true },
    ],
  },
  location: {
    key: [
      { id: 'location dot', code: 'return locations.«Cellar».name;', name: 'Cellar' },
      { id: 'location in brackets', code: 'return locations["«Cellar»"].name;', name: 'Cellar' },
    ],
    call: [
      { id: 'move the player', code: 'location.move("«Cellar»");', name: 'Cellar' },
      { id: 'move an entity', code: 'entities.Mara.move("«Cellar»");', name: 'Cellar' },
      { id: 'give to a place', code: 'items.Torch.give("«Cellar»");', name: 'Cellar', also: 'entity' },
      { id: 'move in backticks', code: 'location.move(`«Cellar»`);', name: 'Cellar' },
    ],
    assign: [],
    compare: [
      { id: 'compare the location name', code: 'return location.name === "«Cellar»";', name: 'Cellar' },
      { id: 'compare an entity location', code: 'return entities.Mara.location == "«Cellar»";', name: 'Cellar' },
      { id: 'compare a location through a variable', code: 'const place = entities.Mara.location;\nreturn place === "«Cellar»";', name: 'Cellar' },
      { id: 'case on a location', code: 'switch (location.name) { case "«Cellar»": return 1; }\nreturn 0;', name: 'Cellar' },
      { id: 'compare a parent location', code: 'return location.parent != "«Cellar»";', name: 'Cellar' },
    ],
  },
  worldOption: {
    key: [
      { id: 'option dot', code: 'return options.«Gore»;', name: 'Gore' },
      { id: 'option in brackets', code: 'return options["«Gore»"];', name: 'Gore' },
    ],
    call: [],
    assign: [],
    compare: [
      { id: 'name in the options map', code: 'return "«Gore»" in options;', name: 'Gore' },
    ],
  },
  item: {
    key: [
      { id: 'item dot', code: 'return items.«Torch».name;', name: 'Torch' },
      { id: 'item in brackets', code: 'return items["«Iron Sword»"].name;', name: 'Iron Sword' },
      { id: 'item in an item script', code: 'return items.«Torch».name;', name: 'Torch', home: 'item' },
    ],
    call: [],
    assign: [],
    compare: [
      { id: 'compare an instance item', code: 'return persona.items.some((entry) => entry.item === "«Torch»");', name: 'Torch' },
      { id: 'name in the items map', code: 'return "«Torch»" in items;', name: 'Torch' },
      { id: 'compare the own item name', code: 'return self.name === "«Torch»";', name: 'Torch', home: 'item' },
    ],
  },
  currency: {
    key: [{ id: 'currency in brackets', code: 'return currencies["«Gold»"].name;', name: 'Gold' }],
    call: [],
    assign: [],
    compare: [
      { id: 'compare the purchase currency', code: 'return args.purchase.currency === "«Gold»";', name: 'Gold', home: 'item' },
    ],
  },
  effect: {
    key: [
      { id: 'effect in brackets', code: 'return effects["«Poisoned»"].name;', name: 'Poisoned' },
      { id: 'effect in an Effect script', code: 'return effects.«Poisoned».name;', name: 'Poisoned', home: 'effect' },
    ],
    call: [],
    assign: [],
    compare: [
      { id: 'compare an active effect', code: 'return persona.effects.some((each) => each.name === "«Poisoned»");', name: 'Poisoned' },
    ],
  },
  skill: {
    key: [
      { id: 'skill in brackets', code: 'return skills["«Tracking»"].name;', name: 'Tracking' },
      { id: 'skill in a Skill script', code: 'return skills.«Tracking».name;', name: 'Tracking', home: 'skill' },
    ],
    call: [],
    assign: [],
    compare: [
      { id: 'compare a held skill', code: 'return persona.skills.some((skill) => skill.name === "«Tracking»");', name: 'Tracking' },
    ],
  },
  body: {
    key: [],
    call: [],
    assign: [
      { id: 'assign a body', code: 'persona.body = "«Wolf form»";', name: 'Wolf form' },
    ],
    compare: [
      { id: 'compare a body name', code: 'return persona.body?.name === "«Wolf form»";', name: 'Wolf form' },
    ],
  },
  equipSlot: {
    key: [],
    call: [
      { id: 'equip in a slot', code: 'instance.equip("«Left Hand»");', name: 'Left Hand', home: 'item' },
    ],
    assign: [],
    compare: [
      { id: 'compare an instance slot', code: 'return persona.items[0].slot === "«Left Hand»";', name: 'Left Hand' },
      { id: 'compare a body slot name', code: 'return persona.body.slots.some((slot) => slot.name === "«Left Hand»");', name: 'Left Hand' },
    ],
  },
  opening: {
    key: [],
    call: [],
    assign: [],
    compare: [
      { id: 'compare the opening name', code: 'return opening.name === "«Arrival»";', name: 'Arrival', noUses: true },
      { id: 'case on the opening name', code: 'switch (opening.name) { case "«Arrival»": return 1; }\nreturn 0;', name: 'Arrival', noUses: true },
    ],
  },
  mediaEntry: {
    key: [],
    call: [
      { id: 'show a picture', code: 'player.show("«Harbor»");', name: 'Harbor', noList: true, noUses: true },
    ],
    assign: [
      { id: 'assign an image', code: 'entities.Mara.image = "«Harbor»";', name: 'Harbor', noList: true, noUses: true },
      { id: 'assign a layer variant', code: 'entities.Mara.layers.Hat.variant = "«Cap»";', name: 'Cap', noList: true, noUses: true },
    ],
    compare: [
      { id: 'compare a sound', code: 'return entities.Mara.sound === "«Harbor»";', name: 'Harbor', noList: true, noUses: true },
    ],
  },
  layer: {
    key: [
      { id: 'layer dot', code: 'return entities.Mara.layers.«Hat».variant;', name: 'Hat', noList: true, noUses: true },
      { id: 'layer in brackets', code: 'return persona.layers["«Hat»"].opacity;', name: 'Hat', noList: true, noUses: true },
    ],
    call: [],
    assign: [],
    compare: [],
  },
};

/** Code that reads no Script Name at the mark. */
export const NO_NAME_ROWS: Pick<ScriptNameRow, 'id' | 'code' | 'home'>[] = [
  { id: 'the author’s own variable', code: 'const box = { Brave: 1 };\nreturn box.«Brave»;' },
  { id: 'plain text', code: 'return "«Brave»";' },
  { id: 'text in backticks with a value in it', code: 'return traits[`Brave${1}«x»`];' },
  { id: 'a global the code declares again', code: 'const traits = {};\nreturn traits.«Brave»;' },
  { id: 'args in a World Tool', code: 'return args.«Brave»;', home: 'tool' },
  { id: 'an entity map on the args of a World Tool', code: 'return args.from.traits.«Brave»;', home: 'tool' },
  { id: 'a variable set twice', code: 'let mine = owner.traits;\nmine = traits;\nreturn mine.«Scarred»;', home: 'entity' },
  { id: 'an empty variable given two values', code: 'let mine;\nmine = owner.traits;\nmine = traits;\nreturn mine.«Scarred»;', home: 'entity' },
  { id: 'an empty variable given a compound write', code: 'let mine;\nmine += owner.traits;\nreturn mine.«Scarred»;', home: 'entity' },
  { id: 'the second name of a declared pattern', code: 'const [, mine] = owner.traits;\nreturn mine.«Scarred»;', home: 'entity' },
  { id: 'the second part of an entity', code: 'return Object.values(entities)[0][1].traits.«Scarred»;' },
  { id: 'the rest of a pair', code: 'for (const [, ...rest] of Object.entries(entities)) return rest.traits.«Scarred»;' },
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
  Mood: 'mood', Hair: 'hair', Edge: 'edge', Beast: 'beast', Mara: 'mara', Fauna: 'fauna', Cellar: 'cellar', Gore: 'gore', Gold: 'gold', Poisoned: 'poisoned',
  Torch: 'torch', 'Iron Sword': 'sword', Tracking: 'tracking', 'Wolf form': 'wolf-form', 'Left Hand': 'left',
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
  body: ['Wolf form'],
  equipSlot: ['Left Hand'],
  opening: ['Arrival'],
  mediaEntry: [],
  layer: [],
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
const WORLD_EFFECTS = [record<Effect>({ id: 'poisoned', name: 'Poisoned', description: '', duration: { kind: 'permanent' }, modifiers: [] })];
const WORLD_SKILLS = [record<Skill>({ id: 'tracking', name: 'Tracking' })];
const WORLD_OPTIONS = [record<WorldOption>({ id: 'gore', name: 'Gore', type: 'boolean' })];
const WORLD_BODIES = [record<Body>({ id: 'wolf-form', name: 'Wolf form', entries: [] })];
const WORLD_SLOTS = [record<Slot>({ id: 'left', name: 'Left Hand' })];
const PLACEHOLDER_OWNERS: PlaceholderOwners = new Map([
  ['hair', { kind: 'entity', id: 'mara', name: 'Mara' }],
  ['edge', { kind: 'item', id: 'torch', name: 'Torch' }],
  ['beast', { kind: 'dictionary', id: 'fauna', name: 'Fauna' }],
]);

export const TABLE_WORLD: CodeCardWorld & { currencies: Currency[] } = {
  stats: WORLD_STATS, statGroups: [], traits: WORLD_TRAITS, traitGroups: [], entities: [MARA, ANN],
  placeholders: WORLD_PLACEHOLDERS, placeholderOwners: PLACEHOLDER_OWNERS, dictionaries: [FAUNA], locations: [CELLAR],
  items: WORLD_ITEMS, currencies: WORLD_CURRENCIES, effects: WORLD_EFFECTS, skills: WORLD_SKILLS, options: WORLD_OPTIONS,
  bodies: WORLD_BODIES, slots: WORLD_SLOTS,
};

/** The world with `code` in the script home `home`, and no other script. */
export function worldWithCode(code: string, home: ScriptHomeKind = 'world'): typeof TABLE_WORLD {
  const scripts = [{ id: 's', timing: home === 'item' ? 'gained' as const : 'after' as const, code }];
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
  // The editor reads Opening names apart from the card world.
  return statBoxAnalysisOptions({ ...names, openingNames: ['Arrival'] }, {
    selfName: home === 'stat' ? 'Vigor' : home === 'entity' ? 'Trust' : '',
    surface: surface ? scriptSurface(surface, home === 'item' ? 'gained' : 'after') : worldToolSurface([], 'after'),
    ...(onMara && { owner: { kind: 'entity', statNames: ['Trust'] } }),
    lookup,
  });
}

/** Every row with its kind and form. */
export const allRows = (): { kind: ScriptNameKind; form: ScriptNameForm; row: ScriptNameRow }[] =>
  (Object.entries(SCRIPT_NAME_ROWS) as [ScriptNameKind, Record<ScriptNameForm, ScriptNameRow[]>][]).flatMap(([kind, forms]) =>
    (Object.entries(forms) as [ScriptNameForm, ScriptNameRow[]][]).flatMap(([form, rows]) => rows.map((row) => ({ kind, form, row }))));
