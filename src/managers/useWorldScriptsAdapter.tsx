import { useCallback, useMemo, useRef, type ReactNode } from 'react';
import { Layers, Pin, RefreshCw, Wrench } from 'lucide-react';
import { Trans, useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { ListDetailBack, ListDetailFirstRow } from '@/components/ui/list-detail';
import { useListDetailBack } from '@/components/ui/listDetailBack';
import { CollapsingToggleGroup, type CollapsingToggleOption } from '@/components/ui/collapsing-toggle-group';
import type { TreeCollapse } from '@/components/treeCollapse';
import type { TreePlace } from '@/lib/treeFit';
import { Hint, Meta } from '@/components/ui/typography';
import { HelpButton } from '@/components/HelpButton';
import { DropRefusalNotice } from '@/components/editor/DropRefusalNotice';
import type { DetailSideAdapter, ListSideAdapter, ListToolbarAdapter } from '@/components/listEditorHooks';
import PlaceholderText from '@/components/prompt/PlaceholderText';
import { slicesToRead, type WorldData, useAuthoredWorld, useAuthoredWorldPick, useAuthoredWorldStore, useDerivedWorld, useReadWorld, useWorldActions } from '@/contexts/authoredWorldStore';
import { i18n } from '@/i18n/instance';
import { useCodeCardNavigation } from '@/lib/codeCardNavigation';
import { BlueprintIcon, EffectIcon, ELEMENT_ICONS, EntityIcon, ItemIcon, SkillIcon, StatIcon, TraitIcon, WorldIcon } from '@/lib/elementIcons';
import { WorldToolCodeArea } from '@/components/modals/ToolEditor';
import { fieldFrame } from '@/lib/historyField';
import { useCodeUseReveal } from '@/lib/codeUseReveal';
import { focusOn, useHelpFocus, type HelpFocus } from '@/lib/formaquestion/helpFocus';
import { newScript } from '@/lib/scriptRows';
import {
  isItemTiming, ITEM_SCRIPT_TIMINGS, patchScript, SCRIPT_TIMING_LABEL, SCRIPT_TIMINGS, type ScriptPatch,
} from '@/lib/scripts';
import type { ScriptsView } from '@/lib/editorViewPrefs';
import {
  eachTurnMoveWrites, editScripts, effectScriptEntries, isTurnHome, itemScriptEntries, itemScriptsByTiming, orderEdits, ownerRowId,
  reorderWrites, scriptEntryKey, scriptOwnerGroups, scriptsByTiming, skillScriptEntries, timingsOfHome, toolScriptEntries,
  worldScriptEntries, type ScriptEdit, type ScriptEntry, type ScriptHomeRef, type ScriptOwnerKind, type ScriptRefusal,
  type ScriptSlices, type ScriptTreeWorld,
} from '@/lib/worldScripts';
import type { ItemScriptTiming, Placeholder, Script, ScriptTiming } from '@/types';
import { SortableTree, type SortableTreeAdapter } from './SortableTree';
import { ScriptsAddMenu } from './ScriptsAddMenu';
import { ScriptRow } from './ScriptsSection';
import { useScriptBoxContext } from './useScriptBoxContext';
import { useWorldToolCode } from './useWorldToolsAdapter';

/** One row of the Turn view: a timing's group, or a script under it. A World Tool's script is pinned above the rest. */
interface ScriptTreeRow {
  id: string;
  depth: number;
  timing: ScriptTiming;
  entry?: ScriptEntry;
}

/** One row of the Items view: an item timing's group, an item's group under it, or one of the item's scripts. */
type ItemTreeRow =
  | { id: string; depth: number; type: 'timing'; timing: ItemScriptTiming; count: number }
  | { id: string; depth: number; type: 'item'; name: string; count: number }
  | { id: string; depth: number; type: 'script'; entry: ScriptEntry };

/** One row of the Each Turn view: an Effect's script. */
interface EachTurnRow {
  id: string;
  depth: number;
  entry: ScriptEntry;
}

/** One row of the Owners view: a kind's group, an owner's group, or a script. */
type OwnerTreeRow =
  | { id: string; depth: number; type: 'kind'; kind: ScriptOwnerKind; count: number }
  | { id: string; depth: number; type: 'owner'; kind: ScriptOwnerKind; name: string; count: number }
  | { id: string; depth: number; type: 'script'; entry: ScriptEntry };

const VIEW_OPTIONS: CollapsingToggleOption<ScriptsView>[] = [
  { value: 'turn', get label() { return i18n.t(($) => $.editor.useWorldScriptsAdapter.views.turn); }, icon: RefreshCw },
  { value: 'each', get label() { return i18n.t(($) => $.editor.useWorldScriptsAdapter.views.each); }, icon: ELEMENT_ICONS.effect },
  { value: 'items', get label() { return i18n.t(($) => $.editor.useWorldScriptsAdapter.views.items); }, icon: ELEMENT_ICONS.item },
  { value: 'owners', get label() { return i18n.t(($) => $.editor.useWorldScriptsAdapter.views.owners); }, icon: Layers },
];

/** A kind's group heading in the Owners view. */
function kindLabel(kind: ScriptOwnerKind): string {
  switch (kind) {
    case 'world': return i18n.t(($) => $.editor.useWorldScriptsAdapter.kinds.world);
    case 'stat': return i18n.t(($) => $.editor.useWorldScriptsAdapter.kinds.stat);
    case 'trait': return i18n.t(($) => $.editor.useWorldScriptsAdapter.kinds.trait);
    case 'entity': return i18n.t(($) => $.editor.useWorldScriptsAdapter.kinds.entity);
    case 'blueprint': return i18n.t(($) => $.editor.useWorldScriptsAdapter.kinds.blueprint);
    case 'item': return i18n.t(($) => $.editor.useWorldScriptsAdapter.kinds.item);
    case 'effect': return i18n.t(($) => $.editor.useWorldScriptsAdapter.kinds.effect);
    case 'skill': return i18n.t(($) => $.editor.useWorldScriptsAdapter.kinds.skill);
    case 'tool': return i18n.t(($) => $.editor.useWorldScriptsAdapter.kinds.tool);
  }
}
const KIND_ICON: Record<ScriptOwnerKind, ReactNode> = {
  world: <WorldIcon className="h-4 w-4 shrink-0" aria-hidden />,
  stat: <StatIcon className="h-4 w-4 shrink-0" aria-hidden />,
  trait: <TraitIcon className="h-4 w-4 shrink-0" aria-hidden />,
  entity: <EntityIcon className="h-4 w-4 shrink-0" aria-hidden />,
  blueprint: <BlueprintIcon className="h-4 w-4 shrink-0" aria-hidden />,
  item: <ItemIcon className="h-4 w-4 shrink-0" aria-hidden />,
  effect: <EffectIcon className="h-4 w-4 shrink-0" aria-hidden />,
  skill: <SkillIcon className="h-4 w-4 shrink-0" aria-hidden />,
  tool: <Wrench className="h-4 w-4 shrink-0" aria-hidden />,
};
/** The kinds whose scripts are listed directly under the kind's row: one owner, or one script per owner. */
// eslint-disable-next-line no-restricted-syntax -- kind ids, not text
const FLAT_KINDS: ReadonlySet<ScriptOwnerKind> = new Set(['world', 'tool']);

/** A group row's Expand and Collapse names. */
const collapseLabels = (name: string): [string, string] => [
  i18n.t(($) => $.editor.useWorldScriptsAdapter.expandNamed, { name }),
  i18n.t(($) => $.editor.useWorldScriptsAdapter.collapseNamed, { name }),
];

/* eslint-disable i18next/no-literal-string, no-restricted-syntax -- row ids, not text */
const kindGroupId = (kind: ScriptOwnerKind) => `owners:${kind}`;
const ownerGroupId = (kind: ScriptOwnerKind, ownerId: string) => `owners:${kind}:${ownerId}`;

const GROUP_PREFIX = 'timing:';
const groupId = (timing: ScriptTiming) => `${GROUP_PREFIX}${timing}`;
const groupTiming = (id: string): ScriptTiming | null => {
  const timing = id.startsWith(GROUP_PREFIX) ? id.slice(GROUP_PREFIX.length) : null;
  return SCRIPT_TIMINGS.find((t) => t === timing) ?? null;
};

const ITEM_GROUP_PREFIX = 'itemTiming:';
/* eslint-enable i18next/no-literal-string, no-restricted-syntax */
const itemTimingGroupId = (timing: ItemScriptTiming) => `${ITEM_GROUP_PREFIX}${timing}`;
const itemGroupId = (timing: ItemScriptTiming, itemId: string) => `${ITEM_GROUP_PREFIX}${timing}:${itemId}`;
/** The item timing whose own group row `id` is; null for an item's group. */
const itemGroupTiming = (id: string): ItemScriptTiming | null => ITEM_SCRIPT_TIMINGS.find((t) => itemTimingGroupId(t) === id) ?? null;
/** The timing and item of an item's group row `id`; null for any other row. */
const itemGroupOf = (id: string): { timing: ItemScriptTiming; itemId: string } | null => {
  const timing = ITEM_SCRIPT_TIMINGS.find((t) => id.startsWith(`${itemTimingGroupId(t)}:`));
  return timing ? { timing, itemId: id.slice(itemTimingGroupId(timing).length + 1) } : null;
};

/** The view that lists a row of its own: Items for an item's script or group, Each Turn for an Effect's script,
 *  Owners for a Skill's script, Turn for the rest. */
export const homeViewOf = (id: string, entry: ScriptEntry | undefined): ScriptsView | null => {
  if (entry) {
    switch (entry.home.kind) {
      case 'item': return 'items';
      case 'effect': return 'each';
      case 'skill': return 'owners';
      default: return 'turn';
    }
  }
  if (id.startsWith(ITEM_GROUP_PREFIX)) return 'items';
  return groupTiming(id) ? 'turn' : null;
};

/** Writes the slices a script edit rewrote through the per-record writers, so a typed run is one Step and a
 *  write that spans homes lands in one commit. */
export function useScriptWrites() {
  const world = useAuthoredWorldStore();
  const { updateStat, updateTrait, editEntity, setWorldScripts, updateWorldScript, updateItem, updateEffect, updateSkill, updateWorldTool } = useWorldActions();
  return useCallback((edits: readonly ScriptEdit[]) => {
    const before: ScriptSlices = {
      scripts: world.get('scripts'), stats: world.get('stats'), traits: world.get('traits'), entities: world.get('entities'),
      items: world.get('items'), effects: world.get('effects'), skills: world.get('skills'), tools: world.get('tools'),
    };
    const next = editScripts(before, edits);
    const changed = <T,>(was: readonly T[], is: readonly T[] | undefined) => (is ?? []).filter((record, i) => record !== was[i]);
    if (next.scripts) {
      const sameIds = next.scripts.length === before.scripts.length && next.scripts.every((s, i) => s.id === before.scripts[i].id);
      if (sameIds) changed(before.scripts, next.scripts).forEach(updateWorldScript);
      else setWorldScripts(next.scripts);
    }
    changed(before.stats, next.stats).forEach(updateStat);
    changed(before.traits, next.traits).forEach(updateTrait);
    changed(before.items, next.items).forEach(updateItem);
    changed(before.effects, next.effects).forEach(updateEffect);
    changed(before.skills, next.skills).forEach(updateSkill);
    changed(before.tools, next.tools).forEach(updateWorldTool);
    // Apply the edits to the entity as it is when the updater runs, so a same-tick entity edit survives.
    changed(before.entities, next.entities).forEach(({ id }) => editEntity(id, (live) => (
      editScripts({ stats: [], traits: [], entities: [live] }, edits).entities?.[0] ?? live
    )));
  }, [world, updateStat, updateTrait, editEntity, setWorldScripts, updateWorldScript, updateItem, updateEffect, updateSkill, updateWorldTool]);
}

/** The item a script's box shows, for Formaquestion: the world script, or what holds any other. A linked row is its Blueprint. */
function scriptFocus({ home, script, ownerName: name }: ScriptEntry, placeholders: readonly Placeholder[]): HelpFocus {
  switch (home.kind) {
    case 'world': return focusOn('script', script, placeholders);
    case 'stat': case 'entity': case 'link': return focusOn('stat', { id: home.statId, name }, placeholders);
    case 'trait': case 'entityTrait': case 'traitLink': return focusOn('trait', { id: home.traitId, name }, placeholders);
    case 'item': return focusOn('item', { id: home.itemId, name }, placeholders);
    case 'tool': return focusOn('tool', { id: home.toolId, name }, placeholders);
    case 'effect': return focusOn('effect', { id: home.effectId, name }, placeholders);
    case 'skill': return focusOn('skill', { id: home.skillId, name }, placeholders);
  }
}

/** A script's box in the tab: the owner's own row. */
function WorldScriptDetail({ entry, home, onWrite, autoFocus }: {
  entry: ScriptEntry;
  home: ScriptHomeRef;
  onWrite: (edits: ScriptEdit[]) => void;
  autoFocus: boolean;
}) {
  const { script } = entry;
  const context = useScriptBoxContext(home);
  const placeholders = useDerivedWorld('allPlaceholders');
  const back = useListDetailBack();
  useHelpFocus(scriptFocus(entry, placeholders));
  // A stat's, trait's, item's, Effect's or Skill's Find All Uses row opens its owner's tab, so only a world script's lands here.
  const reveal = useCodeUseReveal(script.id, null, 'world');
  const patch = (change: ScriptPatch) => onWrite([{ home, edit: (scripts) => patchScript(scripts, script.id, change) }]);
  const remove = () => onWrite([{ home, edit: (scripts) => scripts.filter((s) => s.id !== script.id) }]);
  return (
    <div className="flex flex-col gap-2">
      {/* The script card's name row has no room for the pushed detail's arrow. */}
      {back && <div className="flex"><ListDetailBack /></div>}
      <ScriptRow
        script={script}
        ownerName={entry.ownerName}
        context={context}
        onChange={patch}
        onRemove={remove}
        reveal={home.kind === 'world' ? reveal : null}
        autoFocus={autoFocus}
        timings={timingsOfHome(home)}
      />
    </div>
  );
}

/** A World Tool's script in the tab: its code alone, since its name and timing are the Tool's (T02-6). */
function ToolScriptDetail({ entry, toolId, onWrite }: { entry: ScriptEntry; toolId: string; onWrite: (edits: ScriptEdit[]) => void }) {
  const { t } = useTranslation('editor');
  const worldTools = useAuthoredWorld('tools');
  const placeholders = useDerivedWorld('allPlaceholders');
  const worldCode = useWorldToolCode();
  useHelpFocus(scriptFocus(entry, placeholders));
  const tool = worldTools.find((each) => each.id === toolId);
  if (!tool) return null;
  const write = (code: string) => onWrite([{ home: entry.home, edit: (scripts) => patchScript(scripts, tool.id, { code }) }]);
  return (
    <div
      role="group" aria-label={entry.label} className="space-y-2 rounded-md border p-3"
      // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
      {...fieldFrame('tools', tool.id, 'code')}
    >
      <div className="flex items-center gap-2">
        <ListDetailBack />
        <span className="min-w-0 flex-1 truncate font-medium"><PlaceholderText text={entry.label} placeholders={placeholders} /></span>
        <Meta>{SCRIPT_TIMING_LABEL[entry.script.timing]}</Meta>
      </div>
      <WorldToolCodeArea tool={tool} worldCode={worldCode} onChange={write} ariaLabel={t(($) => $.editor.useWorldScriptsAdapter.codeNamed, { label: entry.label })} />
    </div>
  );
}

/** The detail footer's way to what holds the script: its own tab, the script revealed. A world script has none (Q46). */
function OpenOwnerFooter({ entry }: { entry: ScriptEntry }) {
  const { t } = useTranslation('editor');
  const placeholders = useDerivedWorld('allPlaceholders');
  const navigation = useCodeCardNavigation();
  const { box, entity, script, home } = entry;
  if (!navigation) return null;
  const at = { timing: script.timing, scriptId: script.id, name: entry.ownerName, line: 1, noOwners: false, entityId: null };
  const own = home.kind === 'item' ? { ...at, rowId: home.itemId, item: true as const }
    : home.kind === 'effect' ? { ...at, rowId: home.effectId, effect: true as const }
      : home.kind === 'skill' ? { ...at, rowId: home.skillId, skill: true as const }
        : home.kind === 'tool' ? { ...at, rowId: home.toolId, tool: true as const }
          : null;
  const rowId = ownerRowId(entry);
  const use = own ?? (box && rowId ? {
    ...at, entityId: entity?.id ?? null, rowId, ...('trait' in box && { trait: true as const }),
  } : null);
  if (!use) return null;
  const ownerText = entity
    ? t(($) => $.editor.useWorldScriptsAdapter.entityOwner, { entity: entity.name, owner: entry.ownerName })
    : entry.ownerName;
  return (
    <Button type="button" variant="outline" size="sm" onClick={() => navigation.goToUse(use)}>
      <Trans
        t={t} i18nKey={($) => $.editor.useWorldScriptsAdapter.openOwner}
        components={{ owner: <PlaceholderText text={ownerText} placeholders={placeholders} /> }}
      />
    </Button>
  );
}


/** Every script the tab can list. */
export const listedScriptEntries = (world: ScriptTreeWorld): ScriptEntry[] => [
  ...worldScriptEntries(world), ...itemScriptEntries(world), ...effectScriptEntries(world), ...skillScriptEntries(world),
  ...toolScriptEntries(world),
];

type TimingRows = Record<ScriptTiming, ScriptEntry[]>;

/** The Turn view's groups: each timing that has a script. */
const turnGroupIds = (byTiming: TimingRows, toolsByTiming: TimingRows) =>
  SCRIPT_TIMINGS.filter((timing) => toolsByTiming[timing].length + byTiming[timing].length).map(groupId);

const itemParentIds = (itemsByTiming: ReturnType<typeof itemScriptsByTiming>) => ITEM_SCRIPT_TIMINGS.flatMap((timing) => (itemsByTiming[timing].length
  ? [itemTimingGroupId(timing), ...itemsByTiming[timing].map((group) => itemGroupId(timing, group.itemId))]
  : []));

const ownerParentIds = (groups: ReturnType<typeof scriptOwnerGroups>) => groups.flatMap(({ kind, owners }) => [
  kindGroupId(kind), ...(FLAT_KINDS.has(kind) ? [] : owners.map((owner) => ownerGroupId(kind, owner.id))),
]);

const once = <T,>(make: () => T) => {
  let held: { value: T } | undefined;
  return () => (held ??= { value: make() }).value;
};

/** The views' entries and groups of one world, each built on first use. */
function buildScriptViews(world: ScriptTreeWorld) {
  const turn = once(() => worldScriptEntries(world));
  const item = once(() => itemScriptEntries(world));
  const effect = once(() => effectScriptEntries(world));
  const skill = once(() => skillScriptEntries(world));
  const tool = once(() => toolScriptEntries(world));
  // The order of `listedScriptEntries`.
  const entries = once(() => [...turn(), ...item(), ...effect(), ...skill(), ...tool()]);
  return {
    turn, item, effect, entries,
    byTiming: once(() => scriptsByTiming(turn())),
    toolsByTiming: once(() => scriptsByTiming(tool())),
    itemsByTiming: once(() => itemScriptsByTiming(item())),
    ownerGroups: once(() => scriptOwnerGroups(world, entries())),
  };
}

const VIEWS = new WeakMap<ScriptTreeWorld, ReturnType<typeof buildScriptViews>>();

/** Keyed on the world object, so the toolbar and the list share one pass. */
function scriptViews(world: ScriptTreeWorld) {
  let views = VIEWS.get(world);
  if (!views) VIEWS.set(world, views = buildScriptViews(world));
  return views;
}

/** The groups Collapse All folds in one view. */
function viewParentIds(world: ScriptTreeWorld, view: ScriptsView): string[] {
  const views = scriptViews(world);
  switch (view) {
    case 'turn': return turnGroupIds(views.byTiming(), views.toolsByTiming());
    case 'each': return [];
    case 'items': return itemParentIds(views.itemsByTiming());
    case 'owners': return ownerParentIds(views.ownerGroups());
  }
}

/** Whether `id` is a script or a group row in any view. */
export function holdsScript(id: string, data: WorldData): boolean {
  const world: ScriptTreeWorld = {
    ...data, statGroups: data.statGroups ?? [], traitGroups: data.traitGroups ?? [], placeholders: data.placeholders ?? [], worldTools: data.tools,
  };
  if (groupTiming(id) !== null) return true;
  const entries = listedScriptEntries(world);
  return entries.some((entry) => entry.key === id)
    || itemParentIds(itemScriptsByTiming(itemScriptEntries(world))).includes(id)
    || ownerParentIds(scriptOwnerGroups(world, entries)).includes(id);
}

/** The same world as it stands when called, for a writer. No edit redraws the caller. */
export function useReadScriptTreeWorld(): () => ScriptTreeWorld {
  const world = useAuthoredWorldStore();
  const placeholders = useDerivedWorld('allPlaceholders');
  const latest = useRef(placeholders);
  latest.current = placeholders;
  return useCallback(() => {
    const { scripts, stats, statGroups, traits, traitGroups, entities, items, itemGroups, effects, effectGroups, skills, skillGroups, tools } = world.getSnapshot();
    return {
      scripts, stats, statGroups, traits, traitGroups, entities, placeholders: latest.current, items, itemGroups, effects, effectGroups,
      skills, skillGroups, worldTools: tools,
    };
  }, [world]);
}

const treeSlices = slicesToRead('scripts', 'stats', 'statGroups', 'traits', 'traitGroups', 'entities', 'items', 'itemGroups', 'effects', 'effectGroups', 'skills', 'skillGroups', 'tools');

/** One object for every reader of the same values, keyed on the script list. */
const TREES = new WeakMap<readonly Script[], ScriptTreeWorld>();

function sharedTreeWorld(next: ScriptTreeWorld & { scripts: readonly Script[] }): ScriptTreeWorld {
  const held = TREES.get(next.scripts);
  if (held && (Object.keys(next) as (keyof ScriptTreeWorld)[]).every((key) => held[key] === next[key])) return held;
  TREES.set(next.scripts, next);
  return next;
}

/** The world as the script lists read it, renewed only when one of its slices changes. */
export function useScriptTreeWorld(): ScriptTreeWorld {
  const slices = useAuthoredWorldPick(treeSlices)!;
  const placeholders = useDerivedWorld('allPlaceholders');
  return useMemo(() => {
    const { tools, ...rest } = slices;
    return sharedTreeWorld({ ...rest, placeholders, worldTools: tools });
  }, [slices, placeholders]);
}

/** Adds a script to a home and selects it, with the focus on its box. One identity while its callers keep theirs. */
export function useAddScript(onSelect: (id: string | null) => void, setFocusKey: (key: string) => void) {
  const write = useScriptWrites();
  const readWorld = useReadScriptTreeWorld();
  return useCallback((home: ScriptHomeRef, timing: ScriptTiming, name: string, code = '') => {
    // A turn timing's rows take their places in the list, and the new script the last, so it reads everything above
    // it. An item's, Effect's or Skill's script goes last in its own list with no `order`.
    const turn = isTurnHome(home);
    const rows = turn ? scriptsByTiming(worldScriptEntries(readWorld()))[timing] : [];
    const script: Script = { ...newScript(timing, code), ...(name && { name }), ...(turn && { order: rows.length }) };
    const places = rows.flatMap((entry, order) => (entry.script.order === order ? [] : [{ entry, order }]));
    write([...orderEdits(places), { home, edit: (scripts) => [...scripts, script] }]);
    const key = scriptEntryKey(home, script.id);
    setFocusKey(key);
    onSelect(key);
  }, [write, onSelect, setFocusKey, readWorld]);
}

/** What the Scripts toolbar draws: the + control and the folds. */
export function useWorldScriptsToolbar({ onSelect, setFocusKey, view, collapse }: {
  onSelect: (id: string | null) => void;
  setFocusKey: (key: string) => void;
  view: ScriptsView;
  collapse: TreeCollapse;
}): ListToolbarAdapter {
  const { t } = useTranslation('editor');
  const treeWorld = useScriptTreeWorld();
  const add = useAddScript(onSelect, setFocusKey);
  const parents = useMemo(() => viewParentIds(treeWorld, view), [treeWorld, view]);
  return {
    collapse: { noun: 'scripts', parents, view, state: collapse },
    add: {
      label: t(($) => $.editor.useWorldScriptsAdapter.addScript),
      menu: <ScriptsAddMenu onPick={add} />,
    },
    placeholder: t(($) => $.editor.useWorldScriptsAdapter.searchScripts),
    isEmpty: false,
  };
}

/** What the Scripts list reads. */
export interface ScriptsListOptions {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  setFocusKey: (key: string) => void;
  /** The tree's collapsed timings, held by the World Editor for the visit. */
  collapse: TreeCollapse;
  view: ScriptsView;
  setView: (view: ScriptsView) => void;
  refused: ScriptRefusal | null;
  setRefused: (refused: ScriptRefusal | null) => void;
}

/**
 * The Scripts tab, in four views. Turn lists every turn script under its timing, in run order, with each World
 * Tool's script pinned at the top of its timing: a drag reorders within a timing and writes `order` (Q5); the timing
 * menu alone moves a script between timings (Q4). Each Turn lists the Effects' scripts in run order, and a drag
 * there moves a script within its Effect or the Effect's scripts as one block (T04-2). Items lists the item
 * timings, then items, then their scripts: a drag reorders within one item at one timing. Owners groups the
 * scripts by kind, then owner, and never reorders; it alone lists the Skills' scripts.
 * Add Script drills in by kind, owner and timing.
 */
export function useWorldScriptsList({ selectedId, onSelect, setFocusKey, collapse, view, setView, refused, setRefused }: ScriptsListOptions): ListSideAdapter {
  const { t } = useTranslation('editor');
  const bar = useWorldScriptsToolbar({ onSelect, setFocusKey, view, collapse });
  const placeholders = useDerivedWorld('allPlaceholders');
  const write = useScriptWrites();
  const treeWorld = useScriptTreeWorld();
  const views = scriptViews(treeWorld);
  const itemEntries = views.item();
  const effectEntries = views.effect();
  const entries = views.entries();
  const byTiming = views.byTiming();
  const toolsByTiming = views.toolsByTiming();
  const itemsByTiming = views.itemsByTiming();
  const byKey = useMemo(() => new Map(entries.map((entry) => [entry.key, entry])), [entries]);
  const ownerGroups = views.ownerGroups();
  const ownerParents = useMemo(() => ownerParentIds(ownerGroups), [ownerGroups]);
  const itemParents = useMemo(() => itemParentIds(itemsByTiming), [itemsByTiming]);

  const countAt = useCallback((timing: ScriptTiming) => toolsByTiming[timing].length + byTiming[timing].length, [toolsByTiming, byTiming]);
  /** A script row: its label, with its entity or "Tool" as the meta. */
  const scriptRowSpec = (entry: ScriptEntry) => {
    const meta = entry.entity ? <PlaceholderText text={entry.entity.name} placeholders={placeholders} />
      : entry.home.kind === 'tool' ? t(($) => $.editor.useWorldScriptsAdapter.tool) : undefined;
    return {
      // eslint-disable-next-line i18next/no-literal-string -- a row lead mode, not text
      lead: 'none' as const,
      label: <PlaceholderText text={entry.label} placeholders={placeholders} />,
      ...(meta && { meta }),
    };
  };

  const tree: SortableTreeAdapter<ScriptTreeRow> = {
    visibleDeps: [byTiming, toolsByTiming],
    rowDeps: [placeholders],
    // A group row shows its count, which its node does not carry.
    rowInputs: (node) => (node.entry ? [] : [countAt(node.timing)]),
    placeholders,
    getVisible: (collapsed) => SCRIPT_TIMINGS.flatMap((timing) => [
      { id: groupId(timing), depth: 0, timing },
      ...(collapsed.has(groupId(timing)) ? [] : [...toolsByTiming[timing], ...byTiming[timing]].map((entry) => ({ id: entry.key, depth: 1, timing, entry }))),
    ]),
    gripless: 'groups',
    projectDepth: () => null,
    onDrop: (activeId, overId) => {
      const active = byKey.get(activeId);
      if (!active || activeId === overId || active.home.kind === 'tool') return;
      const { timing } = active.script;
      const over = byKey.get(overId);
      const overTiming = groupTiming(overId) ?? over?.script.timing;
      // A World Tool's script is pinned above the rest, so a drop on one goes to the top (T02-8).
      const top = groupTiming(overId) !== null || over?.home.kind === 'tool';
      // eslint-disable-next-line i18next/no-literal-string -- a drop position, not text
      const writes = overTiming === timing ? reorderWrites(byTiming[timing], activeId, top ? 'top' : overId) : null;
      if (!writes) {
        setRefused({ entry: active, reason: 'timing' });
        return;
      }
      setRefused(null);
      if (writes.length) write(orderEdits(writes));
    },
    rowSpec: (node) => {
      if (!node.entry) {
        return {
          lead: 'chevron',
          collapseLabels: collapseLabels(SCRIPT_TIMING_LABEL[node.timing]),
          heading: 'folder',
          label: SCRIPT_TIMING_LABEL[node.timing],
          meta: String(countAt(node.timing)),
          fixed: true,
        };
      }
      if (node.entry.home.kind === 'tool') {
        return { ...scriptRowSpec(node.entry), icon: <Pin className="h-4 w-4 shrink-0" aria-label={t(($) => $.editor.useWorldScriptsAdapter.pinned)} />, fixed: true };
      }
      return scriptRowSpec(node.entry);
    },
  };

  const itemsTree: SortableTreeAdapter<ItemTreeRow> = {
    visibleDeps: [itemsByTiming],
    rowDeps: [placeholders],
    rowInputs: (node) => (node.type === 'script' ? [] : [node.count]),
    placeholders,
    getVisible: (collapsed) => ITEM_SCRIPT_TIMINGS.flatMap((timing): ItemTreeRow[] => {
      const groups = itemsByTiming[timing];
      const count = groups.reduce((sum, group) => sum + group.entries.length, 0);
      const timingRow: ItemTreeRow = { id: itemTimingGroupId(timing), depth: 0, type: 'timing', timing, count };
      if (collapsed.has(timingRow.id)) return [timingRow];
      return [timingRow, ...groups.flatMap((group): ItemTreeRow[] => {
        const id = itemGroupId(timing, group.itemId);
        const itemRow: ItemTreeRow = { id, depth: 1, type: 'item', name: group.name, count: group.entries.length };
        return collapsed.has(id) ? [itemRow] : [itemRow, ...group.entries.map((entry): ItemTreeRow => ({ id: entry.key, depth: 2, type: 'script', entry }))];
      })];
    }),
    gripless: 'groups',
    projectDepth: () => null,
    onDrop: (activeId, overId) => {
      const active = byKey.get(activeId);
      if (!active || activeId === overId || active.home.kind !== 'item') return;
      const { timing } = active.script;
      const { itemId } = active.home;
      const over = byKey.get(overId);
      const overGroup = itemGroupOf(overId);
      const overTiming = itemGroupTiming(overId) ?? overGroup?.timing ?? over?.script.timing;
      const overItem = overGroup?.itemId ?? (over?.home.kind === 'item' ? over.home.itemId : null);
      const rows = (isItemTiming(timing) ? itemsByTiming[timing] : []).find((group) => group.itemId === itemId)?.entries ?? [];
      // A drop on its own item's row goes to the top of that item (T03-2).
      // eslint-disable-next-line i18next/no-literal-string -- a drop position, not text
      const writes = overTiming === timing && overItem === itemId ? reorderWrites(rows, activeId, overGroup ? 'top' : overId) : null;
      if (!writes) {
        setRefused({ entry: active, reason: overTiming === timing ? 'item' : 'timing' });
        return;
      }
      setRefused(null);
      if (writes.length) write(orderEdits(writes));
    },
    rowSpec: (node) => {
      if (node.type === 'timing') {
        return {
          lead: 'chevron',
          collapseLabels: collapseLabels(SCRIPT_TIMING_LABEL[node.timing]),
          heading: 'folder',
          label: SCRIPT_TIMING_LABEL[node.timing],
          meta: String(node.count),
          fixed: true,
        };
      }
      if (node.type === 'item') {
        return {
          lead: 'chevron',
          collapseLabels: collapseLabels(node.name),
          heading: 'icon',
          icon: KIND_ICON.item,
          label: <PlaceholderText text={node.name} placeholders={placeholders} />,
          meta: String(node.count),
          fixed: true,
        };
      }
      return scriptRowSpec(node.entry);
    },
  };

  const eachTurnTree: SortableTreeAdapter<EachTurnRow> = {
    visibleDeps: [effectEntries],
    rowDeps: [placeholders],
    placeholders,
    getVisible: () => effectEntries.map((entry) => ({ id: entry.key, depth: 0, entry })),
    projectDepth: () => null,
    onDrop: (activeId, overId) => {
      const writes = activeId === overId ? null : eachTurnMoveWrites(effectEntries, activeId, overId);
      if (writes?.length) write(orderEdits(writes));
    },
    rowSpec: (node) => scriptRowSpec(node.entry),
  };

  const ownersTree: SortableTreeAdapter<OwnerTreeRow> = {
    visibleDeps: [ownerGroups],
    rowDeps: [placeholders],
    rowInputs: (node) => (node.type === 'script' ? [] : [node.count]),
    placeholders,
    getVisible: (collapsed) => ownerGroups.flatMap(({ kind, owners }): OwnerTreeRow[] => {
      const count = owners.reduce((sum, owner) => sum + owner.entries.length, 0);
      const kindRow: OwnerTreeRow = { id: kindGroupId(kind), depth: 0, type: 'kind', kind, count };
      if (collapsed.has(kindRow.id)) return [kindRow];
      // World scripts have one owner and each Tool one script, so they are listed under the kind's row.
      if (FLAT_KINDS.has(kind)) {
        return [kindRow, ...owners.flatMap((owner) => owner.entries).map((entry): OwnerTreeRow => ({ id: entry.key, depth: 1, type: 'script', entry }))];
      }
      return [kindRow, ...owners.flatMap((owner): OwnerTreeRow[] => {
        const id = ownerGroupId(kind, owner.id);
        const ownerRow: OwnerTreeRow = { id, depth: 1, type: 'owner', kind, name: owner.name, count: owner.entries.length };
        return collapsed.has(id) ? [ownerRow] : [ownerRow, ...owner.entries.map((entry): OwnerTreeRow => ({ id: entry.key, depth: 2, type: 'script', entry }))];
      })];
    }),
    gripless: 'all',
    projectDepth: () => null,
    onDrop: () => {},
    rowSpec: (node) => {
      if (node.type === 'kind') {
        return {
          lead: 'chevron',
          collapseLabels: collapseLabels(kindLabel(node.kind)),
          heading: 'icon',
          icon: KIND_ICON[node.kind],
          label: kindLabel(node.kind),
          meta: String(node.count),
          fixed: true,
        };
      }
      if (node.type === 'owner') {
        return {
          lead: 'chevron',
          collapseLabels: collapseLabels(node.name),
          heading: 'icon',
          icon: KIND_ICON[node.kind],
          label: <PlaceholderText text={node.name} placeholders={placeholders} />,
          meta: String(node.count),
          fixed: true,
        };
      }
      const { entry } = node;
      // An unnamed script's label already ends in its timing.
      const meta = entry.script.name?.trim() ? SCRIPT_TIMING_LABEL[entry.script.timing] : undefined;
      return {
        lead: 'none',
        label: <PlaceholderText text={entry.label} placeholders={placeholders} />,
        ...(meta && { meta }),
        fixed: true,
      };
    },
  };

  const viewList: Record<ScriptsView, ReactNode> = {
    turn: <SortableTree key="turn" adapter={tree} selectedId={selectedId} onSelect={onSelect} collapse={collapse} revealSelected />,
    each: effectEntries.length
      ? <SortableTree key="each" adapter={eachTurnTree} selectedId={selectedId} onSelect={onSelect} collapse={collapse} revealSelected />
      : <Hint className="p-2">{t(($) => $.editor.useWorldScriptsAdapter.noEachTurnScripts)}</Hint>,
    items: itemEntries.length
      ? <SortableTree key="items" adapter={itemsTree} selectedId={selectedId} onSelect={onSelect} collapse={collapse} revealSelected />
      : <Hint className="p-2">{t(($) => $.editor.useWorldScriptsAdapter.noItemScripts)}</Hint>,
    owners: <SortableTree key="owners" adapter={ownersTree} selectedId={selectedId} onSelect={onSelect} collapse={collapse} revealSelected />,
  };

  const viewTrees: Record<ScriptsView, { getVisible: (collapsed: Set<string>) => TreePlace[] }> = {
    turn: tree, each: eachTurnTree, items: itemsTree, owners: ownersTree,
  };

  return {
    ...bar,
    tree: (
      <>
        {refused && (
          <DropRefusalNotice onDismiss={() => setRefused(null)}>
            {refused.reason === 'item' ? (
              <Trans
                t={t} i18nKey={($) => $.editor.useWorldScriptsAdapter.refusedItem}
                components={{
                  script: <strong><PlaceholderText text={refused.entry.label} placeholders={placeholders} /></strong>,
                  owner: <strong><PlaceholderText text={refused.entry.ownerName} placeholders={placeholders} /></strong>,
                }}
              />
            ) : (
              <Trans
                t={t} i18nKey={($) => $.editor.useWorldScriptsAdapter.refusedTiming}
                values={{ timing: SCRIPT_TIMING_LABEL[refused.entry.script.timing] }}
                components={{
                  script: <strong><PlaceholderText text={refused.entry.label} placeholders={placeholders} /></strong>,
                  strong: <strong />,
                }}
              />
            )}
          </DropRefusalNotice>
        )}
        <CollapsingToggleGroup fill aria-label={t(($) => $.editor.useWorldScriptsAdapter.scriptsView)} className="mb-2" value={view} onValueChange={setView} options={VIEW_OPTIONS} />
        {viewList[view]}
      </>
    ),
    rows: () => entries.map((entry) => ({ id: entry.key, name: entry.label, actions: [] })),
    names: { placeholders },
    noun: 'scripts',
    collapse: bar.collapse && { ...bar.collapse, rows: viewTrees[view].getVisible(new Set()) },
    holds: (id) => byKey.has(id) || groupTiming(id) !== null || ownerParents.includes(id) || itemParents.includes(id),
    emptyHint: null,
  };
}

/** The selected script's box, or the tab's heading, and the way to its owner. */
export function useWorldScriptsDetail({ focusKey }: { focusKey: string | null }): DetailSideAdapter {
  const { t } = useTranslation('editor');
  const getWorldData = useReadWorld();
  const write = useScriptWrites();
  const treeWorld = useScriptTreeWorld();
  const byKey = useMemo(() => new Map(scriptViews(treeWorld).entries().map((entry) => [entry.key, entry])), [treeWorld]);

  const detail = (id: string | null) => {
    const entry = id ? byKey.get(id) : undefined;
    if (entry) {
      const { home } = entry;
      if (home.kind === 'tool') return <ToolScriptDetail key={entry.key} entry={entry} toolId={home.toolId} onWrite={write} />;
      return <WorldScriptDetail key={entry.key} entry={entry} home={home} onWrite={write} autoFocus={focusKey === entry.key} />;
    }
    const timing = id ? groupTiming(id) ?? itemGroupTiming(id) : null;
    return (
      <ListDetailFirstRow align="center">
        <div className="flex items-center gap-2">
          <span className="font-medium">{timing ? SCRIPT_TIMING_LABEL[timing] : t(($) => $.editor.useWorldScriptsAdapter.scripts)}</span>
          <HelpButton topicId="worldEditor.scriptBox" className="h-6 w-6" />
        </div>
      </ListDetailFirstRow>
    );
  };

  return {
    detail,
    footer: (id) => {
      const entry = byKey.get(id);
      return entry && <OpenOwnerFooter entry={entry} />;
    },
    holds: (id) => holdsScript(id, getWorldData()),
  };
}
