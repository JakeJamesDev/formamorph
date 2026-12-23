/**
 * The names on the World Editor's open tab, as the one line a help request sends while no item is open. Each tab
 * states its list or why it has none, so a new tab fails typecheck until it does.
 */
import { placeholderOwners } from '@/lib/placeholderHomes';
import { entityStatRows } from '@/lib/statLinks';
import type { Surface } from '@/lib/surface/surfaceRegistry';
import { entityRootTraitTree } from '@/lib/traitTree';
import { effectScriptEntries, itemScriptEntries, skillScriptEntries, toolScriptEntries, worldScriptEntries, type ScriptEntry } from '@/lib/worldScripts';
import { WORLD_EDITOR_TABS, type WorldEditorTabId } from '@/views/worldEditorTabs';
import type { Entity } from '@/types';
import type { WorldItemKind } from './helpWorldSource';
import type { WorldIndex } from './worldIndex';
import { pageContextOf, type PageContext } from './worldKinds/pageContext';
import { isSkip, skip, type Skip } from './worldKinds/skips';
import type { WorldIndexInput } from './worldKinds/worldLists';

/** The most characters one list line holds. */
export const HELP_TAB_LIST_CHAR_LIMIT = 2_000;

interface TabSource {
  world: WorldIndexInput;
  index: WorldIndex;
  page: PageContext;
}

interface TabList {
  /** What the tab's rows are. */
  noun: string;
  names(source: TabSource): string[];
}

/** An owned row names its owner. */
const owned = (name: string, owner: string | undefined): string => (owner ? `${name} (${owner})` : name);

/** The rows that are pages of one kind, each owned one with its owner. */
const pagesOf = (kind: WorldItemKind) => ({ index }: TabSource): string[] =>
  index.rows(kind).map(({ name, trail }) => owned(name.trim() || 'Unnamed', trail.at(-1)));

/** The rows of one kind that an entity links, as its tab draws them: a linked group by what it brings. */
const linkedRowNames = (rowsOf: (source: TabSource, entity: Entity) => { name: string }[]) => (source: TabSource): string[] =>
  source.world.entities.flatMap((entity) => rowsOf(source, entity)
    .map(({ name }) => `${source.page.text(name).trim() || 'Unnamed'} (${source.page.text(entity.name)}, linked)`));

const linkedTraitNames = linkedRowNames(({ world }, entity) => {
  const tree = entityRootTraitTree(entity, { traits: world.traits, traitGroups: world.traitGroups ?? [] });
  return tree.traits.filter(({ id }) => tree.linkRows.has(id));
});

const linkedStatNames = linkedRowNames(({ world }, entity) => {
  const rows = entityStatRows({ stats: world.stats, statGroups: world.statGroups ?? [] }, entity);
  return rows.stats.filter(({ id }) => rows.linked.has(id));
});

/** The pages of one kind, then the rows that entities link. */
const pagesAndLinks = (kind: WorldItemKind, links: (source: TabSource) => string[]) => (source: TabSource): string[] =>
  [...pagesOf(kind)(source), ...links(source)];

function placeholderNames({ world, page }: TabSource): string[] {
  const owners = placeholderOwners(world);
  return page.placeholders.map(({ id, name }) => {
    const owner = owners.get(id);
    return owned(page.text(name), owner && page.text(owner.name));
  });
}

const bookNames = ({ world, page }: TabSource): string[] =>
  (world.dictionaries ?? []).map(({ name, entries = [] }) => `${page.text(name)} (${entries.length} ${entries.length === 1 ? 'entry' : 'entries'})`);

/** Every script row of the tab, in each of its views' own lists. */
function scriptNames({ world, page }: TabSource): string[] {
  const tree = {
    scripts: world.scripts ?? [], stats: world.stats, statGroups: world.statGroups ?? [], traits: world.traits, traitGroups: world.traitGroups ?? [],
    entities: world.entities, placeholders: world.placeholders ?? [], items: world.items ?? [], itemGroups: world.itemGroups ?? [],
    effects: world.effects ?? [], effectGroups: world.effectGroups ?? [], skills: world.skills ?? [], skillGroups: world.skillGroups ?? [],
    worldTools: world.tools ?? [],
  };
  const entries: ScriptEntry[] = [...worldScriptEntries(tree), ...itemScriptEntries(tree), ...effectScriptEntries(tree), ...skillScriptEntries(tree), ...toolScriptEntries(tree)];
  return entries.map(({ home, label, ownerName }) => {
    // A world script and a Tool have no owner apart from their own name.
    const owner = home.kind === 'world' || home.kind === 'tool' ? undefined : ownerName;
    return page.text(owned(label, owner === label ? undefined : owner));
  });
}

const TAB_LISTS: Record<WorldEditorTabId, TabList | Skip> = {
  overview: skip('A shared page: World details'),
  openings: skip('A shared page: World details'),
  media: skip('Media: the Media List'),
  entities: { noun: 'entities', names: pagesOf('entity') },
  locations: { noun: 'locations', names: pagesOf('location') },
  items: { noun: 'items', names: pagesOf('item') },
  traits: { noun: 'traits', names: pagesAndLinks('trait', linkedTraitNames) },
  stats: { noun: 'stats', names: pagesAndLinks('stat', linkedStatNames) },
  effects: { noun: 'effects', names: pagesOf('effect') },
  skills: { noun: 'skills', names: pagesOf('skill') },
  dictionary: { noun: 'books', names: bookNames },
  placeholders: { noun: 'placeholders', names: placeholderNames },
  scripts: { noun: 'scripts', names: scriptNames },
  tools: { noun: 'Tools', names: pagesOf('tool') },
  options: { noun: 'World Options', names: pagesOf('option') },
};

/** "The Items tab lists these items: A, B, and 3 more." As many names as fit the limit, and at least none. */
function listLine(tab: string, noun: string, names: readonly string[]): string {
  if (!names.length) return `The ${tab} tab lists no ${noun}.`;
  const written = (count: number) => {
    const left = names.length - count;
    const shown = [...names.slice(0, count), ...(left ? [`and ${left} more`] : [])].join(', ');
    return `The ${tab} tab lists these ${noun}: ${shown}.`;
  };
  let count = names.length;
  while (count > 0 && written(count).length > HELP_TAB_LIST_CHAR_LIMIT) count--;
  return written(count);
}

/** The line for the tab open on `surface`, or none for a tab with no list. */
export function tabListLine(world: WorldIndexInput, index: WorldIndex, surface: Surface): string | undefined {
  const open = surface.tabs.find((tab) => tab.startsWith('worldEditor.'))?.slice('worldEditor.'.length);
  const list = open !== undefined && open in TAB_LISTS ? TAB_LISTS[open as WorldEditorTabId] : undefined;
  if (!list || isSkip(list)) return undefined;
  const tab = WORLD_EDITOR_TABS.find(({ value }) => value === open)!.label;
  return listLine(tab, list.noun, list.names({ world, index, page: pageContextOf(world) }));
}
