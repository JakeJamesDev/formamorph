/**
 * What a rename owes the code that already names the thing.
 *
 * The maps the sandbox injects are keyed by name, so a stat, placeholder, or trait that gets a new name
 * leaves every `stats.Health`, `placeholders['Mood']`, or `traits.Brave` in the world pointing at nothing.
 * A placeholder reaches further still: it names the code name of every entry whose own name carries it as a
 * chip, and it is a step of every `placeholders` path that passes through it. These functions find all of
 * that and rewrite it, pure over the code text, so the editor's offer, its tests, and anything later that
 * wants the same rewrite all read one implementation.
 *
 * Which names a box holds is the resolver's answer. A comparison against the name, a key an escape hides,
 * and a key only a run could compute are left alone.
 */

import type { Entity, GalleryLink, MediaList, Placeholder, Script, Stat, StatGroup, Tool, Trait, TraitGroup } from '@/types';
import { canBePlayer } from './owners';
import {
  codeRenameChains, layersOwner, namedImageWrites, rewrittenKey, spliced,
  type CodeRenameKey, type CodeSplice, type MediaSubject,
} from './codeRenameChains';
import type { PlaceholderOwners } from './placeholderHomes';
import { placeholderPathMap, type PlaceholderPathNode, type PlaceholderPathSource } from './statCodePaths';
import { openingGuard, type OwnerGuard } from './openingNameCode';
import { statCodeName } from './statCodeNames';
import { ownedTraitNames } from './statCodeTraits';
import { boxNames, memberAt, nameKeyOf, renameVerdicts, type NameChange, type RenameNames } from './scriptRenameNames';
import type { ScriptNameKind } from './statCodeResolver';
import type { EffectScriptHome, SkillScriptHome } from './worldScripts';
import { declaredNames } from './codeTreeNames';
import { blueprintItemIds } from './traitTree';
import { worldScriptOwner } from './codeUses';
import {
  effectScriptBoxes, itemScriptBoxes, skillScriptBoxes, statCodeBoxes, statCodeOwners, traitCodeBoxes, worldScriptBoxes, worldToolBoxes,
  type CodeHome, type CodeOwner, type CodeOwners, type EffectScriptsSource, type ItemScriptHome, type SkillScriptsSource, type TraitCodeHome, type WorldScriptHome, type WorldToolHome,
} from './statCodeTargets';

/** The name-keyed maps a rename can reach. */
export type RenameRoot = 'stats' | 'placeholders' | 'traits' | 'locations' | 'options' | 'effects' | 'skills' | 'items' | 'currencies' | 'bodies' | 'slots' | 'media' | 'layers' | 'openings';

/** The roots a map lookup alone can rename. The others are also named in forms that only `planCodeRename` reads. */
type MapRoot = Exclude<RenameRoot, 'locations' | 'items' | 'currencies' | 'bodies' | 'slots' | 'media' | 'layers' | 'openings'>;

/** Every exact map-lookup of `name` under `root`: the first key of each chain that reads as it. */
export const codeRenameReferences = (code: string, root: MapRoot, name: string): CodeRenameKey[] =>
  codeRenameChains(code, root).map((chain) => chain[0]).filter((key) => key.name === name);

/** `code` with every exact map-lookup of `oldName` under `root` renamed to `newName`. Everything else stays
 *  byte for byte, so a second run changes nothing. */
export const renameCodeReferences = (code: string, root: MapRoot, oldName: string, newName: string): string =>
  spliced(code, codeRenameReferences(code, root, oldName).map((key) => rewrittenKey(key, newName)));

/** What identifies one node of the map across two readings of the tree. */
// eslint-disable-next-line i18next/no-literal-string -- node keys, code
const nodeKey = (node: PlaceholderPathNode) => (node.placeholder ? `p:${node.placeholder.id}` : `o:${node.owner?.id}`);

/** The new key each node takes, by `nodeKey`, for the nodes a rename moves. */
type PathRenames = ReadonlyMap<string, string>;

/**
 * The item kinds a find-and-replace can rename, keyed by the prefix their search targets carry.
 *
 * An entity and a book are here because each owns placeholders, and so opens a path. Groups are absent on
 * purpose: a trait group and a placeholder folder are not entries of any map code reads.
 */
/* eslint-disable no-restricted-syntax -- search target kinds and script roots, code */
const TARGET_ROOTS: Record<string, { root: RenameRoot; kind?: CodeRenameSubject['kind'] }> = {
  stat: { root: 'stats' },
  trait: { root: 'traits' },
  placeholder: { root: 'placeholders', kind: 'placeholder' },
  location: { root: 'locations' },
  item: { root: 'items' },
  effect: { root: 'effects' },
  skill: { root: 'skills' },
  currency: { root: 'currencies' },
  body: { root: 'bodies' },
  slot: { root: 'slots' },
  option: { root: 'options' },
  entity: { root: 'placeholders', kind: 'entity' },
  // `book` is what a search target calls a dictionary; `dictionary` is what the editor's tab calls it, and
  // so what the offer says. The two spellings meet here.
  book: { root: 'placeholders', kind: 'dictionary' },
};
/** The kinds one call takes either of, such as `give`. */
const SHARED_CALL_KINDS: Partial<Record<ScriptNameKind, ScriptNameKind>> = { entity: 'location', location: 'entity' };
/* eslint-enable no-restricted-syntax */

/** What a replaced search target renames: its map, and the tree node it moves. Null where the replace is
 *  not a rename. */
export function codeRenameTarget(
  itemKey: string, fieldKey: string,
): { root: RenameRoot; subject?: CodeRenameSubject; traitId?: string; stat?: RenamedStat } | null {
  if (fieldKey !== 'name') return null;
  const at = itemKey.indexOf(':');
  const target = TARGET_ROOTS[itemKey.slice(0, at)];
  if (!target) return null;
  const id = itemKey.slice(at + 1);
  if (target.kind) return { root: target.root, subject: { kind: target.kind, id } };
  if (target.root === 'traits') return { root: target.root, traitId: id };
  return target.root === 'stats' ? { root: target.root, stat: { id } } : { root: target.root };
}

/** Whether a subject is the entity or book that owns placeholders, rather than an entry of its own. */
export const isOwnerSubject = (subject?: CodeRenameSubject): boolean =>
  subject?.kind === 'entity' || subject?.kind === 'dictionary';

/**
 * How code reads the name a rename moved, so the rename is compared the way a lookup is.
 *
 * A stat, a trait, and the entity or book that owns placeholders can all carry chips in their names, and
 * code reaches each by the code name those derive. A placeholder's own name never carries a chip, so it
 * alone reads as written. One producer, because a kind left out of the branch drops the offer silently
 * rather than failing.
 */
export const codeNameReader = (
  target: { root: RenameRoot; subject?: CodeRenameSubject },
  placeholders: readonly Placeholder[],
): ((name: string) => string) =>
  (target.root === 'placeholders' && !isOwnerSubject(target.subject)
    ? (name) => name
    : (name) => statCodeName(name, placeholders));

/** One stat's or trait's code, rewritten. A script the rename does not touch is absent rather than rewritten to itself. */
export interface CodeRenameEdit {
  /** Where the code is authored: the world's own scripts, a World Tool, a stat or a trait, an entity's own, or a link's override. */
  home: WorldScriptHome | WorldToolHome | ItemScriptHome | EffectScriptHome | SkillScriptHome | CodeHome | TraitCodeHome;
  /** The stat's or trait's own name, so the offer can say whose code it is about. */
  name: string;
  /** The new code of each script the rename moved something in, by script id. */
  scripts: Record<string, string>;
}

/** What a rename offer calls a renamed Media Entry, by its kind. */
export type MediaRenameNoun = 'image' | 'sound' | 'layeredImage';

/** What a rename would do to the world's stat code. */
export interface CodeRenamePlan {
  root: RenameRoot;
  /** What was renamed, where the rename moved a node of the placeholder tree. The offer names it. */
  subject?: CodeRenameSubject;
  /** What the offer calls the renamed thing where the root alone does not say: a Media Entry's kind. */
  noun?: MediaRenameNoun;
  oldName: string;
  newName: string;
  /** The stats whose code changes: the world's in authored order, then each entity's. */
  edits: CodeRenameEdit[];
  /** How many keys the rewrite covers. */
  references: number;
  /** A Layer or stat rename's scripts, where `edits` is only its sure keys and the author can pick more. */
  pickBoxes?: PickBox[];
}

/** Which node of the placeholder tree a rename moved: an entry, or the entity or book that owns entries. */
export interface CodeRenameSubject {
  kind: 'placeholder' | 'entity' | 'dictionary';
  id: string;
}

/** Whose Opening an Opening rename moved, as code can tell it apart from another owner's. */
export interface OpeningRenameScope {
  /** What `opening.owner.name` reads as for this owner: its name and its code name. Null for the world's own. */
  ownerNames: readonly string[] | null;
  /** Whether another owner still holds an Opening of the old name, so an unguarded comparison may mean theirs. */
  shared: boolean;
}

/** The stat a stat rename moved: a world or Blueprint stat, or one of an entity's own. */
export interface RenamedStat {
  id: string;
  /** The entity that owns the stat. Absent for a global stat. */
  entityId?: string;
}

export interface CodeRenameInput {
  root: RenameRoot;
  /** The name as code read it before the edit. For a stat this is its code name. */
  oldName: string;
  newName: string;
  /** Every stat in the world, for the code they hold. */
  stats: readonly Stat[];
  /** The world's own scripts. */
  worldScripts?: readonly Script[];
  /** The world's Tools; a Script Tool's code is renamed with the rest. */
  worldTools?: readonly Tool[];
  /** Every trait in the world, for the scripts they hold. A placeholder rename moves the code name of a trait
   *  whose name carries it. */
  traits?: readonly { id?: string; name: string; groupId?: string | null; scripts?: Script[] }[];
  /** The world's trait groups, for the Blueprint traits a stat rename follows. */
  traitGroups?: readonly TraitGroup[];
  /** Every entity in the world. A placeholder rename moves the code name of an entity whose name carries it,
   *  and follows a playable one's own placeholders into `persona`. */
  entities?: readonly Entity[];
  /** The world's stat groups, for the Blueprints a stat rename follows. */
  statGroups?: readonly StatGroup[];
  /** Every dictionary in the world. A rename moves the code name of a book whose name carries it. */
  dictionaries?: readonly { name: string }[];
  /** The renamed trait. With it, a trait rename follows every route to that trait. */
  traitId?: string;
  /** Every Currency, World Option, Body and Slot, for the code names a placeholder rename moves. */
  currencies?: readonly { name: string }[];
  bodies?: readonly { name: string }[];
  slots?: readonly { name: string }[];
  worldOptions?: readonly { name: string }[];
  /** The names the other entries of this kind carry. A rename onto one of them is a duplicate, which the
   *  duplicate-name warning already covers, so it gets no offer. */
  otherNames: readonly string[];
  /** The world's placeholder tree. With `subject`, the rename follows paths rather than bare names. */
  placeholders?: PlaceholderPathSource;
  subject?: CodeRenameSubject;
  /** The renamed Blueprint placeholder's Copies, id → stored name before the edit. */
  copyNames?: Readonly<Record<string, string>>;
  /** The renamed stat. With it, a stat rename follows every route to that stat, in every box. */
  stat?: RenamedStat;
  /** The renamed Opening's owner. An Opening rename without it offers nothing. */
  opening?: OpeningRenameScope;
  /** The noun the offer says for a renamed Media Entry. */
  noun?: MediaRenameNoun;
  /** The Layered Image whose Layer was renamed. Absent, every key of the old name moves. */
  mediaId?: string;
  /** The world's Media List, for the Layered Images that share a Layer name. */
  mediaList?: MediaList;
  /** Every location, for the images its slots link. */
  locations?: readonly ImageSlotOwner[];
  /** Every item, for the scripts it holds and the images its slots link. */
  items?: readonly (ImageSlotOwner & { id?: string; scripts?: Script[] })[];
  /** Every Effect, for the Each Turn scripts it holds. */
  effects?: EffectScriptsSource['effects'];
  effectGroups?: EffectScriptsSource['effectGroups'];
  /** Every Skill, for the When Used scripts it holds. */
  skills?: SkillScriptsSource['skills'];
  skillGroups?: SkillScriptsSource['skillGroups'];
}

/** A named owner of image slots, as a Layer rename reads it. */
export interface ImageSlotOwner {
  name: string;
  images?: GalleryLink[];
}

/** `owners` with every reference to one owner renamed. */
const ownersRenaming = (owners: PlaceholderOwners | undefined, id: string, name: string) =>
  (owners && new Map([...owners].map(([key, ref]) => [key, ref.id === id ? { ...ref, name } : ref])));

/** Whether `entry` is a Copy of the renamed placeholder. A rename gives each Copy the new name. */
const isCopyOf = (entry: { blueprintId?: string }, subject: CodeRenameSubject): boolean =>
  subject.kind === 'placeholder' && entry.blueprintId === subject.id;

/**
 * The tree as it reads with the subject carrying one name. Its Copies carry it too, or their name in `copyNames`.
 *
 * The list is always a fresh array, even where nothing about it changes. `placeholderPathMap` caches on the
 * list's identity, so handing it the world's own array under fabricated owners would evict the map every
 * other surface in the editor is reading.
 */
const sourceNaming = (
  source: PlaceholderPathSource, subject: CodeRenameSubject, name: string, copyNames: CodeRenameInput['copyNames'] = {},
): PlaceholderPathSource => {
  if (isOwnerSubject(subject)) return { list: [...source.list], owners: ownersRenaming(source.owners, subject.id, name) };
  const list = source.list.map((entry) => {
    if (entry.id === subject.id) return { ...entry, name };
    return isCopyOf(entry, subject) ? { ...entry, name: copyNames[entry.id] ?? name } : entry;
  });
  return { list, owners: source.owners };
};

/**
 * The nodes whose key a rename moves, by `nodeKey`.
 *
 * A placeholder's node takes its authored name, so only the subject's own moves. An owner node takes its
 * owner's code name, which the same edit can move twice over: once where the owner is the subject, and once
 * where the owner's name carries the renamed placeholder as a chip.
 */
function movedNodes(
  before: PlaceholderPathSource, after: PlaceholderPathSource, subject: CodeRenameSubject, newName: string,
): PathRenames {
  const moved = new Map<string, string>();
  /* eslint-disable i18next/no-literal-string -- node keys, code */
  if (!isOwnerSubject(subject)) moved.set(`p:${subject.id}`, newName);
  for (const entry of before.list) if (isCopyOf(entry, subject)) moved.set(`p:${entry.id}`, newName);
  /* eslint-enable i18next/no-literal-string */
  const seen = new Set<string>();
  for (const [held, was] of before.owners ?? []) {
    const now = after.owners?.get(held);
    if (!now || seen.has(was.id)) continue;
    seen.add(was.id);
    const to = statCodeName(now.name, after.list);
    // eslint-disable-next-line i18next/no-literal-string -- node keys, code
    if (statCodeName(was.name, before.list) !== to) moved.set(`o:${was.id}`, to);
  }
  return moved;
}

/** A code name, or nothing where the name reads as none. */
const changed = (name: string, before: PlaceholderPathSource, after: PlaceholderPathSource): NameChange =>
  ({ before: statCodeName(name, before.list), after: statCodeName(name, after.list) });

/** One name map for a direct rename: the renamed entry, then every other entry, which keeps its name. */
const directChanges = (from: string, to: string, otherNames: readonly string[]): NameChange[] =>
  [{ before: from, after: to }, ...otherNames.map((name) => ({ before: name.trim(), after: name.trim() }))];

/** The kind of name each root renames, for a root that is one map of one entry per name. */
/* eslint-disable no-restricted-syntax -- script name kinds, code */
const ROOT_KINDS: Partial<Record<RenameRoot, ScriptNameKind>> = {
  stats: 'stat', traits: 'trait', placeholders: 'placeholder', locations: 'location', options: 'worldOption', effects: 'effect', skills: 'skill',
  items: 'item', currencies: 'currency', bodies: 'body', slots: 'equipSlot',
};
/* eslint-enable no-restricted-syntax */

/** The world's names before the edit and after it. A chip rename moves each name that carries the chip. */
function renameNames(input: CodeRenameInput, from: string, to: string): { names: RenameNames; owners: CodeOwners } {
  const { root, subject, stat: renamed, traitId, otherNames, entities = [], dictionaries = [] } = input;
  const source = input.placeholders ?? { list: [] };
  const before = subject ? sourceNaming(source, subject, from, input.copyNames) : source;
  const after = subject ? sourceNaming(source, subject, to) : source;
  const chip = subject?.kind === 'placeholder';

  // The world as it read before the edit: the renamed entry under its old name.
  const oldStat = (stat: Stat) => (renamed && stat.id === renamed.id ? { ...stat, name: from } : stat);
  const oldEntities = entities.map((entity) => ({
    ...entity,
    ...(renamed && entity.id === renamed.entityId && entity.stats && { stats: entity.stats.map(oldStat) }),
    ...(traitId !== undefined && entity.traits && { traits: entity.traits.map((trait) => (trait.id === traitId ? { ...trait, name: from } : trait)) }),
    ...(subject?.kind === 'entity' && entity.id === subject.id && { name: from }),
  }));
  const owners = statCodeOwners({
    stats: renamed && renamed.entityId === undefined ? input.stats.map(oldStat) : input.stats,
    statGroups: input.statGroups, entities: oldEntities, placeholders: before.list,
  });

  const maps = new Map<ScriptNameKind, readonly NameChange[]>();
  const direct = subject ? subject.kind : ROOT_KINDS[root];
  if (chip) {
    const lists: [ScriptNameKind, readonly { name: string }[]][] = [
      ['entity', entities], ['dictionary', dictionaries], ['location', input.locations ?? []], ['worldOption', input.worldOptions ?? []],
      ['item', input.items ?? []], ['currency', input.currencies ?? []], ['effect', input.effects ?? []], ['skill', input.skills ?? []],
      ['body', input.bodies ?? []], ['equipSlot', input.slots ?? []],
    ];
    for (const [kind, list] of lists) maps.set(kind, list.map((entry) => changed(entry.name, before, after)).filter((change) => change.before));
  } else if (direct) {
    maps.set(direct, directChanges(from, to, otherNames));
    // A call takes an entity or a location, so a name the other kind has makes it shared.
    const other = SHARED_CALL_KINDS[direct];
    if (other) {
      const list = other === 'entity' ? entities : input.locations ?? [];
      maps.set(other, list.map((entry) => changed(entry.name, before, before)));
    }
  }

  const statNames: RenameNames['stats'] = chip || renamed ? {
    world: owners.world,
    entities: new Map(owners.all.flatMap((owner) => (owner.entity ? [[owner.entity.id, owner] as const] : []))),
    change: (owner: CodeOwner, stat: Stat) => {
      if (chip) return changed(stat.name, before, after);
      const name = owners.codeName(stat.name);
      // A linked stat reads its Blueprint's name, so it is the world's.
      const entityId = owner.entity && !owner.linkOf.has(stat.id) ? owner.entity.id : undefined;
      return { before: name, after: stat.id === renamed!.id && entityId === renamed!.entityId ? to : name };
    },
  } : undefined;

  const traitWorld = (list: readonly Trait[], entityList: readonly Entity[], placeholders: readonly Placeholder[]) => ({
    world: list.map((trait) => ({ id: trait.id, name: statCodeName(trait.name, placeholders) })),
    entities: ownedTraitNames({ traits: list, traitGroups: input.traitGroups ?? [], entities: entityList }, placeholders),
  });
  let traitNames: RenameNames['traits'];
  if (chip || traitId !== undefined) {
    const current = (input.traits ?? []) as readonly Trait[];
    const was = traitWorld(current.map((trait) => (traitId !== undefined && trait.id === traitId ? { ...trait, name: from } : trait)), oldEntities, before.list);
    const is = traitWorld(current, entities, after.list);
    const zip = (old: readonly { id?: string; name: string }[], now: readonly { id?: string; name: string }[] = []) => {
      const byId = new Map(now.map((entry) => [entry.id, entry.name]));
      return old.map((entry) => ({ before: entry.name, after: !chip && entry.id === traitId ? to : byId.get(entry.id) ?? entry.name }));
    };
    const blueprint = blueprintItemIds({ traits: current as Trait[], traitGroups: input.traitGroups ?? [] });
    traitNames = {
      world: zip(was.world, is.world),
      blueprint: zip(was.world, is.world).filter((_, at) => blueprint.has(was.world[at].id!)),
      entities: new Map([...was.entities].map(([id, list]) => [id, zip(list, is.entities.get(id))])),
    };
  }

  const renames = subject && input.placeholders ? movedNodes(before, after, subject, to) : null;
  const entityIds = new Map<string, string[]>();
  for (const entity of oldEntities) {
    const name = owners.codeName(entity.name);
    entityIds.set(name, [...entityIds.get(name) ?? [], entity.id]);
  }
  return {
    owners,
    names: {
      maps, stats: statNames, traits: traitNames, entityIds,
      ...(renames?.size && { paths: { map: placeholderPathMap(before), renames, nodeKey } }),
      playable: entities.filter(canBePlayer).map((entity) => entity.id),
      everyEntity: entities.map((entity) => entity.id),
    },
  };
}

/** Every key of every box that the rename touches: the sure ones, and those the author picks. */
function nameRenameBoxes(input: CodeRenameInput, from: string, to: string): PickBox[] {
  const { names, owners } = renameNames(input, from, to);
  const picks = pickBoxes(input);
  return renameBoxes(input, owners).flatMap(({ box, name }) => {
    const found = picks.start(box, name);
    for (const { key, to: next, pick } of renameVerdicts(box, names)) {
      // A chip rename moves names that only hold the renamed one, such as “Metal Sword” for “Metal”.
      const renamed = key.name === from ? undefined : { oldName: key.name, newName: next };
      if (pick) picks.pick(found, rewrittenKey(key, next), undefined, renamed);
      else found.sure.push(rewrittenKey(key, next));
    }
    return picks.kept(found);
  });
}

/** Every box of code in the world once, each with the owner name the offer calls it by. */
function renameBoxes(input: CodeRenameInput, owners: CodeOwners = statCodeOwners({
  stats: input.stats, statGroups: input.statGroups, entities: input.entities ?? [], placeholders: input.placeholders?.list ?? [],
})) {
  // Only traits with ids hold scripts a home can name.
  const traits = (input.traits ?? []).flatMap((trait) => (trait.id === undefined ? [] : [{ modifiers: [], ...trait, id: trait.id }]));
  return [
    ...worldScriptBoxes(input).map((box) => ({ box, name: worldScriptOwner() })),
    ...worldToolBoxes(input).map((box) => ({ box, name: box.tool.name })),
    ...itemScriptBoxes(input).map((box) => ({ box, name: box.item.name })),
    ...effectScriptBoxes(input).map((box) => ({ box, name: box.effect.name })),
    ...skillScriptBoxes(input).map((box) => ({ box, name: box.skill.name })),
    ...statCodeBoxes(owners).map((box) => ({ box, name: box.stat.name })),
    ...traitCodeBoxes(owners, { traits, traitGroups: input.traitGroups ?? [] }).map((box) => ({ box, name: box.trait.name })),
  ];
}

type RenameBox = ReturnType<typeof renameBoxes>[number]['box'];

/** Builds the boxes an offer shows, numbering the picks across the whole plan. */
function pickBoxes(input: CodeRenameInput) {
  const entityNames = new Map((input.entities ?? []).map((entity) => [entity.id, entity.name]));
  const scriptsAt = (home: RenameBox['home']): readonly Script[] | undefined => {
    switch (home.kind) {
      case 'world': return input.worldScripts;
      case 'item': return input.items?.find((item) => item.id === home.itemId)?.scripts;
      case 'effect': return input.effects?.find((effect) => effect.id === home.effectId)?.scripts;
      case 'skill': return input.skills?.find((skill) => skill.id === home.skillId)?.scripts;
      default: return undefined;
    }
  };
  const scriptIds = (home: RenameBox['home']) => (scriptsAt(home) ?? []).map((script) => script.id);
  let picked = 0;
  return {
    start: (box: RenameBox, name: string): PickBox => {
      const { home } = box;
      const entity = 'entityId' in home ? entityNames.get(home.entityId) : undefined;
      const ids = scriptIds(home);
      const scriptNumber = ids.length > 1 ? ids.indexOf(box.id) + 1 : undefined;
      return {
        home, name, id: box.id, code: box.code, sure: [], unsure: [],
        ...(entity !== undefined && { entity }), ...(scriptNumber && { scriptNumber }),
      };
    },
    /** `text` is the reference as written; absent, the line that holds it. */
    pick: (found: PickBox, splice: CodeSplice, text?: string, renamed?: RenamePick['renamed']) => {
      picked += 1;
      const lines = found.code.slice(0, splice.from).split('\n');
      const lineText = found.code.split('\n')[lines.length - 1].trim();
      found.unsure.push({ id: String(picked), text: text ?? lineText, line: lines.length, splice, ...(renamed && { renamed }) });
    },
    kept: (found: PickBox): PickBox[] => (found.sure.length || found.unsure.length ? [found] : []),
  };
}

/** One script's splices folded into the edit of the place it is authored, and how many keys they cover. */
function scriptEdits(
  scripts: readonly { home: CodeRenameEdit['home']; name: string; id: string; code: string; splices: readonly CodeSplice[] }[],
): { edits: CodeRenameEdit[]; references: number } {
  const edits = new Map<string, CodeRenameEdit>();
  let references = 0;
  for (const { home, name, id, code, splices } of scripts) {
    if (!splices.length) continue;
    references += splices.length;
    const at = JSON.stringify(home);
    const edit = edits.get(at) ?? { home, name, scripts: {} };
    edit.scripts[id] = spliced(code, splices);
    edits.set(at, edit);
  }
  return { edits: [...edits.values()], references };
}

/** Each text in `box` that names `from` as `kind`, as the key a rename rewrites. */
function textKeys(box: RenameBox, kind: ScriptNameKind, from: string): { key: CodeRenameKey; tree: ReturnType<typeof boxNames>['tree'] }[] {
  const { tree, names } = boxNames(box);
  return names.flatMap((name) => {
    const key = name.kind === 'text' && name.key === from && name.kinds.includes(kind) ? nameKeyOf(box.code, tree, name) : null;
    return key ? [{ key, tree }] : [];
  });
}

/** One place a script names Layer `from`: a key under some `layers`, or text before `in` one. */
function layerReferences(box: RenameBox, from: string): { key: CodeRenameKey; subject: MediaSubject; text: string }[] {
  const { code } = box;
  const { tree, names } = boxNames(box);
  const declared = declaredNames(code, tree);
  const held = names.flatMap((name) => {
    if (name.kind !== 'layer' || name.key !== from) return [];
    const key = nameKeyOf(code, tree, name);
    const member = memberAt((at) => tree.resolveInner(at, 1), name.from);
    const layers = member?.firstChild;
    return key && member && layers ? [{ key, subject: layersOwner(layers, code, declared), text: code.slice(member.from, member.to) }] : [];
  });
  const compared = textKeys(box, 'layer', from).map(({ key }) => {
    const comparison = tree.resolveInner(key.keyFrom, 1).parent!;
    const layers = comparison.lastChild!;
    return { key, subject: layersOwner(layers, code, declared), text: code.slice(comparison.from, comparison.to) };
  });
  return [...held, ...compared].sort((a, b) => a.key.keyFrom - b.key.keyFrom);
}

/** Every literal naming Media Entry `from` in a media assignment or comparison, in every box, rewritten to `to`. */
function mediaRenameEdits(input: CodeRenameInput, from: string, to: string): { edits: CodeRenameEdit[]; references: number } {
  return scriptEdits(renameBoxes(input).map(({ box, name }) => ({
    home: box.home, name, id: box.id, code: box.code,
    splices: textKeys(box, 'mediaEntry', from).map(({ key }) => rewrittenKey(key, to)),
  })));
}

/** The image ids a named owner's slots link: its gallery, or a location's images. */
const linkedIds = (images: readonly GalleryLink[] | undefined): string[] =>
  (images ?? []).flatMap((link) => ('mediaId' in link ? [link.mediaId] : []));

/**
 * What a Layer rename does with one reference, by the Layered Images its owner can show (Q36, Q41).
 *
 * Only Layered Images holding a Layer of the old name count: any other stops the script on that name. An owner
 * that can show the renamed one and no other of them is sure; one that can show several, one only a run names,
 * or one the world doesn't hold is the author's pick; one that can show only others is left alone.
 */
function layerVerdicts(input: CodeRenameInput, boxes: ReturnType<typeof renameBoxes>, holding: ReadonlySet<string>) {
  const idOfName = new Map(Object.values(input.mediaList ?? {}).map((entry) => [entry.name, entry.id]));
  const placeholders = input.placeholders?.list ?? [];
  const shows = new Map<string, Set<string>>();
  const add = (kind: string, name: string, ids: readonly (string | undefined)[]) => {
    const key = `${kind}:${statCodeName(name, placeholders)}`;
    const held = shows.get(key) ?? new Set<string>();
    for (const id of ids) if (id && holding.has(id)) held.add(id);
    shows.set(key, held);
  };
  /* eslint-disable i18next/no-literal-string -- owner kinds, code */
  for (const entity of input.entities ?? []) add('entity', entity.name, linkedIds(entity.images));
  for (const place of input.locations ?? []) add('location', place.name, linkedIds(place.images));
  for (const item of input.items ?? []) add('item', item.name, linkedIds(item.images));
  /* eslint-enable i18next/no-literal-string */
  for (const { box } of boxes) {
    for (const { subject, name } of namedImageWrites(box.code)) add(subject.kind, subject.name, [idOfName.get(name)]);
  }
  return (subject: MediaSubject): 'sure' | 'unsure' | 'skip' => {
    const held = subject && shows.get(`${subject.kind}:${subject.name}`);
    // An owner the world doesn't hold, such as one made in play, has slots no edit can read.
    if (!held) return 'unsure';
    if (!held.has(input.mediaId ?? '')) return 'skip';
    return held.size === 1 ? 'sure' : 'unsure';
  };
}

/**
 * Every key naming Layer `from` under some `layers`, in every box, as the rewrites a Layer rename offers.
 *
 * Where no other Layered Image holds a Layer of that name, any key that runs resolves to the renamed one, so
 * every key is sure. Otherwise each key goes by its owner (`layerVerdicts`).
 */
function layerRenameBoxes(input: CodeRenameInput, from: string, to: string): PickBox[] {
  const boxes = renameBoxes(input);
  // The renamed one counts under its old name, which the Media List no longer holds.
  const holding = new Set(Object.values(input.mediaList ?? {}).flatMap((entry) =>
    (entry.kind === 'layered' && (entry.id === input.mediaId || entry.layers.some((layer) => layer.name === from)) ? [entry.id] : [])));
  const shared = input.mediaId !== undefined && [...holding].some((id) => id !== input.mediaId);
  // eslint-disable-next-line i18next/no-literal-string -- a verdict id
  const verdictOf = shared ? layerVerdicts(input, boxes, holding) : () => 'sure' as const;
  const picks = pickBoxes(input);
  return boxes.flatMap(({ box, name }) => {
    const found = picks.start(box, name);
    for (const reference of layerReferences(box, from)) {
      const verdict = verdictOf(reference.subject);
      if (verdict === 'skip') continue;
      const splice = rewrittenKey(reference.key, to);
      if (verdict === 'sure') found.sure.push(splice);
      else picks.pick(found, splice, reference.text);
    }
    return picks.kept(found);
  });
}

/** What an Opening rename does with one comparison, by the owner its code ties it to. */
function openingVerdict(guard: OwnerGuard, scope: OpeningRenameScope): 'sure' | 'pick' | 'skip' {
  switch (guard.kind) {
    case 'none': return scope.shared ? 'pick' : 'sure';
    case 'world': return scope.ownerNames === null ? 'sure' : 'skip';
    case 'owner': return scope.ownerNames?.includes(guard.name) ? 'sure' : 'skip';
    default: return 'pick';
  }
}

/**
 * Every `opening.name` comparison of `from`, in every box, as the rewrites an Opening rename offers.
 *
 * Names are unique only per owner, so the owner the code tests decides. A guard that names this owner is sure and
 * one that names another is left alone. Where the code tests no owner, the comparison is sure only while no other
 * owner holds the old name. A guard the editor cannot read to an owner is the author's pick.
 */
function openingRenameBoxes(input: CodeRenameInput, scope: OpeningRenameScope, from: string, to: string): PickBox[] {
  const picks = pickBoxes(input);
  return renameBoxes(input).flatMap(({ box, name }) => {
    const found = picks.start(box, name);
    for (const { key, tree } of textKeys(box, 'opening', from)) {
      const splice = rewrittenKey(key, to);
      const verdict = openingVerdict(openingGuard(tree.resolveInner(key.keyFrom, 1), box.code), scope);
      if (verdict === 'sure') found.sure.push(splice);
      else if (verdict === 'pick') picks.pick(found, splice);
    }
    return picks.kept(found);
  });
}

/** A reference the author picks or leaves, by an id unique within its plan. */
export interface RenamePick {
  id: string;
  /** The reference as written, and its line in the script. */
  text: string;
  line: number;
  splice: CodeSplice;
  /** The name the reference reads and its new form, where that is not the renamed name itself. */
  renamed?: { oldName: string; newName: string };
}

/** One script a Layer or stat rename reads: the keys it rewrites outright, and those the author picks. */
export interface PickBox {
  home: CodeRenameEdit['home'];
  /** Whose code it is, as the offer names it. */
  name: string;
  /** The entity whose own or linked stat or trait holds the code. */
  entity?: string;
  /** The script's place among the world's, the item's, the Effect's or the Skill's scripts, where it has several. */
  scriptNumber?: number;
  /** The script's id. */
  id: string;
  code: string;
  sure: CodeSplice[];
  unsure: RenamePick[];
}

/** The edits a pick rename makes: every sure key, plus the picked ones. */
export const pickedEdits = (boxes: readonly PickBox[], picked: ReadonlySet<string>): { edits: CodeRenameEdit[]; references: number } =>
  scriptEdits(boxes.map((box) => ({
    ...box, splices: [...box.sure, ...box.unsure.filter(({ id }) => picked.has(id)).map(({ splice }) => splice)],
  })));

/** A plan from pick boxes, with the sure keys as its edits. */
const pickPlan = (root: RenameRoot, oldName: string, newName: string, boxes: PickBox[]): CodeRenamePlan | null =>
  (boxes.length ? { root, oldName, newName, ...pickedEdits(boxes, new Set()), pickBoxes: boxes } : null);

/**
 * The rewrite a committed rename should offer, or null where there is nothing to offer: an unchanged or
 * blank name, a name another entry of the same kind already carries, or a name no stat's code references.
 */
export function planCodeRename(input: CodeRenameInput): CodeRenamePlan | null {
  const { root, otherNames, subject } = input;
  const from = input.oldName.trim();
  const to = input.newName.trim();
  // Trimmed on both sides of the comparison: the field's text is what an author typed, and a name that
  // differs from another only by its spaces is the duplicate the warning already covers.
  if (!from || !to || from === to || otherNames.some((name) => name.trim() === to)) return null;
  if (root === 'media') {
    const found = mediaRenameEdits(input, from, to);
    return found.references ? { root, oldName: from, newName: to, noun: input.noun, ...found } : null;
  }
  if (root === 'layers') {
    return pickPlan(root, from, to, layerRenameBoxes(input, from, to));
  }
  if (root === 'openings') {
    return input.opening ? pickPlan(root, from, to, openingRenameBoxes(input, input.opening, from, to)) : null;
  }
  const plan = pickPlan(root, from, to, nameRenameBoxes(input, from, to));
  return plan && subject ? { ...plan, subject } : plan;
}
