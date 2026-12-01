import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Layers, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CollapsingToggleGroup, type CollapsingToggleOption } from '@/components/ui/collapsing-toggle-group';
import type { TreeCollapse } from '@/components/treeCollapse';
import { Hint } from '@/components/ui/typography';
import { HelpButton } from '@/components/HelpButton';
import { DropRefusalNotice } from '@/components/editor/DropRefusalNotice';
import { ListMenuRow } from '@/components/ListToolbar';
import type { ListEditorAdapter } from '@/components/listEditorHooks';
import PlaceholderText from '@/components/prompt/PlaceholderText';
import { useGameData } from '@/contexts/GameDataContext';
import { useCodeCardNavigation } from '@/lib/codeCardNavigation';
import { BlueprintIcon, ELEMENT_ICONS, EntityIcon, StatIcon, TraitIcon, WorldIcon } from '@/lib/elementIcons';
import { useCodeUseReveal } from '@/lib/codeUseReveal';
import { registerScriptInsert, reportScriptInsert } from '@/lib/formaquestion/scriptInsert';
import { newScript } from '@/lib/scriptRows';
import { patchScript, SCRIPT_TIMING_DESCRIPTION, SCRIPT_TIMING_LABEL, SCRIPT_TIMINGS, type ScriptPatch } from '@/lib/scripts';
import { isStatOn } from '@/lib/statCodeTargets';
import { usePersistentState, type Codec } from '@/lib/usePersistentState';
import {
  editScripts, orderEdits, ownerRowId, reorderWrites, scriptEntryKey, scriptOwnerGroups, scriptsByTiming, worldScriptEntries,
  type ScriptEdit, type ScriptEntry, type ScriptOwnerKind, type ScriptSlices,
} from '@/lib/worldScripts';
import type { Script, ScriptTiming } from '@/types';
import { SortableTree, type SortableTreeAdapter } from './SortableTree';
import { ScriptRow } from './ScriptsSection';
import { useScriptBoxContext } from './useScriptBoxContext';

/** One row of the Turn view: a timing's group, or a script under it. */
interface ScriptTreeRow {
  id: string;
  depth: number;
  timing: ScriptTiming;
  entry?: ScriptEntry;
}

/** One row of the Owners view: a kind's group, an owner's group, or a script. */
type OwnerTreeRow =
  | { id: string; depth: number; type: 'kind'; kind: ScriptOwnerKind; count: number }
  | { id: string; depth: number; type: 'owner'; kind: ScriptOwnerKind; name: string; count: number }
  | { id: string; depth: number; type: 'script'; entry: ScriptEntry };

/** The list the tab shows. */
type ScriptsView = 'turn' | 'each' | 'items' | 'owners';

const VIEW_OPTIONS: CollapsingToggleOption<ScriptsView>[] = [
  { value: 'turn', label: 'Turn', icon: RefreshCw },
  { value: 'each', label: 'Each Turn', icon: ELEMENT_ICONS.effect },
  { value: 'items', label: 'Items', icon: ELEMENT_ICONS.item },
  { value: 'owners', label: 'Owners', icon: Layers },
];

const viewCodec: Codec<ScriptsView> = {
  parse: (raw) => {
    const view = VIEW_OPTIONS.find((option) => option.value === raw);
    if (!view) throw new Error('unknown view');
    return view.value;
  },
  serialize: (value) => value,
};

/** The view choice persists per device; it is view state and never reaches the world. */
const SCRIPTS_VIEW_KEY = 'fm-scripts-view';

const KIND_LABEL: Record<ScriptOwnerKind, string> = {
  world: 'World', stat: 'Stats', trait: 'Traits', entity: 'Entities', blueprint: 'Blueprints',
};
const KIND_ICON: Record<ScriptOwnerKind, ReactNode> = {
  world: <WorldIcon className="h-4 w-4 shrink-0" aria-hidden />,
  stat: <StatIcon className="h-4 w-4 shrink-0" aria-hidden />,
  trait: <TraitIcon className="h-4 w-4 shrink-0" aria-hidden />,
  entity: <EntityIcon className="h-4 w-4 shrink-0" aria-hidden />,
  blueprint: <BlueprintIcon className="h-4 w-4 shrink-0" aria-hidden />,
};
/** The runner skips a disabled stat's scripts. */
const isOff = (entry: ScriptEntry) => !!entry.box && 'stat' in entry.box && !isStatOn(entry.box.stat);

const kindGroupId = (kind: ScriptOwnerKind) => `owners:${kind}`;
const ownerGroupId = (kind: ScriptOwnerKind, ownerId: string) => `owners:${kind}:${ownerId}`;

const GROUP_PREFIX = 'timing:';
const groupId = (timing: ScriptTiming) => `${GROUP_PREFIX}${timing}`;
const groupTiming = (id: string): ScriptTiming | null => {
  const timing = id.startsWith(GROUP_PREFIX) ? id.slice(GROUP_PREFIX.length) : null;
  return SCRIPT_TIMINGS.find((t) => t === timing) ?? null;
};

/** Writes the slices a script edit rewrote through the per-record writers, so a typed run is one Step and a
 *  write that spans homes lands in one commit. */
export function useScriptWrites() {
  const world = useGameData();
  const { updateStat, updateTrait, editEntity, setWorldScripts, updateWorldScript } = world;
  const latest = useRef(world);
  latest.current = world;
  return useCallback((edits: readonly ScriptEdit[]) => {
    const now = latest.current;
    const before: ScriptSlices = { scripts: now.worldScripts, stats: now.stats, traits: now.traits, entities: now.entities };
    const next = editScripts(before, edits);
    const changed = <T,>(was: readonly T[], is: readonly T[] | undefined) => (is ?? []).filter((record, i) => record !== was[i]);
    if (next.scripts) {
      const sameIds = next.scripts.length === before.scripts.length && next.scripts.every((s, i) => s.id === before.scripts[i].id);
      if (sameIds) changed(before.scripts, next.scripts).forEach(updateWorldScript);
      else setWorldScripts(next.scripts);
    }
    changed(before.stats, next.stats).forEach(updateStat);
    changed(before.traits, next.traits).forEach(updateTrait);
    // Apply the edits to the entity as it is when the updater runs, so a same-tick entity edit survives.
    changed(before.entities, next.entities).forEach(({ id }) => editEntity(id, (live) => (
      editScripts({ scripts: [], stats: [], traits: [], entities: [live] }, edits).entities?.[0] ?? live
    )));
  }, [updateStat, updateTrait, editEntity, setWorldScripts, updateWorldScript]);
}

/** A script's box in the tab: the owner's own row. */
function WorldScriptDetail({ entry, onWrite, autoFocus }: {
  entry: ScriptEntry;
  onWrite: (edits: ScriptEdit[]) => void;
  autoFocus: boolean;
}) {
  const { script, home } = entry;
  const context = useScriptBoxContext(home);
  // A stat's or trait's Find All Uses row opens its owner's tab, so only a world script's lands here.
  const reveal = useCodeUseReveal(script.id, null, 'world');
  const patch = (change: ScriptPatch) => onWrite([{ home, edit: (scripts) => patchScript(scripts, script.id, change) }]);
  const remove = () => onWrite([{ home, edit: (scripts) => scripts.filter((s) => s.id !== script.id) }]);
  return (
    <ScriptRow
      script={script}
      ownerName={entry.ownerName}
      context={context}
      onChange={patch}
      onRemove={remove}
      reveal={home.kind === 'world' ? reveal : null}
      autoFocus={autoFocus}
    />
  );
}

/** The detail footer's way to the stat or trait that holds the script: its own Scripts tab, the script revealed.
 *  A world script has none (Q46). */
function OpenOwnerFooter({ entry }: { entry: ScriptEntry }) {
  const { placeholders } = useGameData();
  const navigation = useCodeCardNavigation();
  const { box, entity, script } = entry;
  const rowId = ownerRowId(entry);
  if (!box || !rowId || !navigation) return null;
  const ownerText = entity ? `${entity.name} › ${entry.ownerName}` : entry.ownerName;
  const open = () => navigation.goToUse({
    entityId: entity?.id ?? null, rowId, ...('trait' in box && { trait: true as const }), timing: script.timing, scriptId: script.id,
    name: entry.ownerName, line: 1, noOwners: false,
  });
  return (
    <Button type="button" variant="outline" size="sm" onClick={open}>
      Open <PlaceholderText text={ownerText} placeholders={placeholders} />
    </Button>
  );
}

/**
 * The Scripts tab, in four views. Turn lists every script under its timing, in run order: a drag reorders within a
 * timing and writes `order` (Q5); the timing menu alone moves a script between timings (Q4). Owners groups the
 * scripts by kind, then owner, and never reorders. Add Script adds a world script.
 */
export function useWorldScriptsAdapter({ selectedId, onSelect, collapse, active = false }: {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** The tree's collapsed timings, held by the World Editor for the visit. */
  collapse: TreeCollapse;
  /** True while the Scripts tab shows: the help window's Insert targets the world then. */
  active?: boolean;
}): ListEditorAdapter {
  const { worldScripts, stats, statGroups, traits, traitGroups, entities, placeholders } = useGameData();
  const write = useScriptWrites();
  const [refused, setRefused] = useState<ScriptEntry | null>(null);
  const [focusKey, setFocusKey] = useState<string | null>(null);

  const entries = useMemo(() => worldScriptEntries({
    scripts: worldScripts, stats, statGroups, traits, traitGroups, entities, placeholders,
  }), [worldScripts, stats, statGroups, traits, traitGroups, entities, placeholders]);
  const byTiming = useMemo(() => scriptsByTiming(entries), [entries]);
  const byKey = useMemo(() => new Map(entries.map((entry) => [entry.key, entry])), [entries]);
  const ownerGroups = useMemo(() => scriptOwnerGroups({
    scripts: worldScripts, stats, statGroups, traits, traitGroups, entities, placeholders,
  }, entries), [worldScripts, stats, statGroups, traits, traitGroups, entities, placeholders, entries]);
  const ownerParents = useMemo(() => ownerGroups.flatMap(({ kind, owners }) => [
    kindGroupId(kind), ...(kind === 'world' ? [] : owners.map((owner) => ownerGroupId(kind, owner.id))),
  ]), [ownerGroups]);
  const [view, setView] = usePersistentState<ScriptsView>(SCRIPTS_VIEW_KEY, 'turn', viewCodec);

  // A selection made elsewhere (Find All Uses, search, Insert) opens a view that lists the row.
  const shownSelection = useRef(selectedId);
  useEffect(() => {
    if (shownSelection.current === selectedId) return;
    shownSelection.current = selectedId;
    const turnRow = selectedId !== null && (byKey.has(selectedId) || groupTiming(selectedId) !== null);
    if (turnRow && (view === 'each' || view === 'items')) setView('turn');
  }, [selectedId, byKey, view, setView]);

  const add = useCallback((timing: ScriptTiming, name: string, code = '') => {
    // The timing's rows take their places in the list, and the new script the last, so it reads everything above it.
    const rows = byTiming[timing];
    const script: Script = { ...newScript(timing, code), ...(name && { name }), order: rows.length };
    const places = rows.flatMap((entry, order) => (entry.script.order === order ? [] : [{ entry, order }]));
    write([...orderEdits(places), { home: { kind: 'world' }, edit: (scripts) => [...scripts, script] }]);
    const key = scriptEntryKey({ kind: 'world' }, script.id);
    setFocusKey(key);
    onSelect(key);
  }, [byTiming, write, onSelect]);

  // Read at insert time, so the registration does not change with each keystroke.
  const latestAdd = useRef(add);
  latestAdd.current = add;
  useEffect(() => {
    if (!active) return;
    return registerScriptInsert({
      homeName: 'World Scripts',
      insert: (timing, code) => {
        latestAdd.current(timing, '', code);
        reportScriptInsert('written');
      },
    });
  }, [active]);

  const parents = useMemo(() => SCRIPT_TIMINGS.filter((timing) => byTiming[timing].length).map(groupId), [byTiming]);

  const tree: SortableTreeAdapter<ScriptTreeRow> = {
    visibleDeps: [byTiming],
    rowDeps: [placeholders],
    // A group row shows its count, which its node does not carry.
    rowInputs: (node) => (node.entry ? [] : [byTiming[node.timing].length]),
    placeholders,
    getVisible: (collapsed) => SCRIPT_TIMINGS.flatMap((timing) => [
      { id: groupId(timing), depth: 0, timing },
      ...(collapsed.has(groupId(timing)) ? [] : byTiming[timing].map((entry) => ({ id: entry.key, depth: 1, timing, entry }))),
    ]),
    gripless: 'groups',
    projectDepth: () => null,
    onDrop: (activeId, overId) => {
      const active = byKey.get(activeId);
      if (!active || activeId === overId) return;
      const { timing } = active.script;
      const overTiming = groupTiming(overId) ?? byKey.get(overId)?.script.timing;
      const writes = overTiming === timing ? reorderWrites(byTiming[timing], activeId, groupTiming(overId) ? 'top' : overId) : null;
      if (!writes) {
        setRefused(active);
        return;
      }
      setRefused(null);
      if (writes.length) write(orderEdits(writes));
    },
    rowSpec: (node) => {
      if (!node.entry) {
        return {
          lead: 'chevron',
          collapseLabels: [`Expand ${SCRIPT_TIMING_LABEL[node.timing]}`, `Collapse ${SCRIPT_TIMING_LABEL[node.timing]}`],
          heading: 'folder',
          label: SCRIPT_TIMING_LABEL[node.timing],
          meta: String(byTiming[node.timing].length),
          fixed: true,
        };
      }
      const { entry } = node;
      const off = isOff(entry);
      return {
        lead: 'none',
        faded: off,
        label: <PlaceholderText text={entry.label} placeholders={placeholders} />,
        ...((entry.entity || off) && {
          meta: (
            <>
              {entry.entity && <PlaceholderText text={entry.entity.name} placeholders={placeholders} />}
              {entry.entity && off && ' · '}
              {off && 'Off'}
            </>
          ),
        }),
      };
    },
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
      // World scripts have one owner, so they sit under the kind's row.
      if (kind === 'world') return [kindRow, ...owners[0].entries.map((entry): OwnerTreeRow => ({ id: entry.key, depth: 1, type: 'script', entry }))];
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
          collapseLabels: [`Expand ${KIND_LABEL[node.kind]}`, `Collapse ${KIND_LABEL[node.kind]}`],
          heading: 'icon',
          icon: KIND_ICON[node.kind],
          label: KIND_LABEL[node.kind],
          meta: String(node.count),
          fixed: true,
        };
      }
      if (node.type === 'owner') {
        return {
          lead: 'chevron',
          collapseLabels: [`Expand ${node.name}`, `Collapse ${node.name}`],
          heading: 'icon',
          icon: KIND_ICON[node.kind],
          label: <PlaceholderText text={node.name} placeholders={placeholders} />,
          meta: String(node.count),
          fixed: true,
        };
      }
      const { entry } = node;
      const off = isOff(entry);
      // An unnamed script's label already ends in its timing.
      const timing = entry.script.name?.trim() ? SCRIPT_TIMING_LABEL[entry.script.timing] : undefined;
      const meta = [timing, off ? 'Off' : undefined].filter(Boolean).join(' · ');
      return {
        lead: 'none',
        faded: off,
        label: <PlaceholderText text={entry.label} placeholders={placeholders} />,
        ...(meta && { meta }),
        fixed: true,
      };
    },
  };

  const viewList: Record<ScriptsView, ReactNode> = {
    turn: <SortableTree key="turn" adapter={tree} selectedId={selectedId} onSelect={onSelect} collapse={collapse} revealSelected />,
    each: <Hint className="p-2">No Effects have Each Turn scripts.</Hint>,
    items: <Hint className="p-2">No items have scripts.</Hint>,
    owners: <SortableTree key="owners" adapter={ownersTree} selectedId={selectedId} onSelect={onSelect} collapse={collapse} revealSelected />,
  };

  const detail = (id: string | null) => {
    const entry = id ? byKey.get(id) : undefined;
    if (entry) {
      return <WorldScriptDetail key={entry.key} entry={entry} onWrite={write} autoFocus={focusKey === entry.key} />;
    }
    const timing = id ? groupTiming(id) : null;
    if (timing) {
      return (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="font-medium">{SCRIPT_TIMING_LABEL[timing]}</span>
            <HelpButton topicId="worldEditor.scriptBox" className="h-6 w-6" />
          </div>
          <Hint>{SCRIPT_TIMING_DESCRIPTION[timing]}</Hint>
        </div>
      );
    }
    return (
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <span className="font-medium">Scripts</span>
          <HelpButton topicId="worldEditor.scriptBox" className="h-6 w-6" />
        </div>
        <Hint>
          Lists every script in the world. The <strong>Turn</strong> view shows each timing with its scripts in the
          order they run. Drag a script to change its order within its timing.
        </Hint>
        <Hint>
          The <strong>Each Turn</strong> view shows Effects&apos; Each Turn scripts, and the <strong>Items</strong> view
          shows items&apos; scripts. The <strong>Owners</strong> view groups scripts by the world, stat, trait, entity
          or Blueprint that holds them.
        </Hint>
        <Hint>During a game, entities&apos; scripts run in the order the entities are listed in the world.</Hint>
      </div>
    );
  };

  return {
    tree: (
      <>
        {refused && (
          <DropRefusalNotice onDismiss={() => setRefused(null)}>
            <strong><PlaceholderText text={refused.label} placeholders={placeholders} /></strong> stays in{' '}
            {SCRIPT_TIMING_LABEL[refused.script.timing]}. Change its timing with the <strong>Timing</strong> menu.
          </DropRefusalNotice>
        )}
        <CollapsingToggleGroup fill aria-label="Scripts View" className="mb-2" value={view} onValueChange={setView} options={VIEW_OPTIONS} />
        {viewList[view]}
      </>
    ),
    rows: () => entries.map((entry) => ({ id: entry.key, name: entry.label, actions: [] })),
    names: { placeholders },
    noun: 'scripts',
    collapse: { noun: 'scripts', parents: view === 'turn' ? parents : view === 'owners' ? ownerParents : [], state: collapse },
    detail,
    footer: (id) => {
      const entry = byKey.get(id);
      return entry && <OpenOwnerFooter entry={entry} />;
    },
    add: {
      label: 'Add Script',
      menu: SCRIPT_TIMINGS.map((timing) => (
        <ListMenuRow key={timing} label={SCRIPT_TIMING_LABEL[timing]} onAdd={(typed) => add(timing, typed)} />
      )),
    },
    placeholder: 'Search scripts',
    holds: (id) => byKey.has(id) || groupTiming(id) !== null || ownerParents.includes(id),
    isEmpty: false,
    emptyHint: null,
  };
}
