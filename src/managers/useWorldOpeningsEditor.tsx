import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { MapPinOff, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { EditorRow, EditorRowList } from '@/components/EditorRow';
import { ListSearchToolbar } from '@/components/ListToolbar';
import type { ListEditorParts } from '@/components/listEditorHooks';
import type { ListSearch } from '@/components/listToolbarHooks';
import { TreeCollapseAllButton } from '@/components/CollapseAllButton';
import type { TreeCollapse } from '@/components/treeCollapse';
import { HintInfo } from '@/components/SettingsRows';
import { Button } from '@/components/ui/button';
import { ListDetailBack } from '@/components/ui/list-detail';
import { Tip } from '@/components/ui/tooltip';
import { Hint } from '@/components/ui/typography';
import { useAuthoredWorld, useDerivedWorld, useWorldActions } from '@/contexts/authoredWorldStore';
import { focusOn, useHelpFocus, type HelpFocus } from '@/lib/formaquestion/helpFocus';
import { DETAILS_FOCUS } from '@/lib/formaquestion/sharedFocus';
import { treeGuides } from '@/components/treeGuides';
import { EntityIcon, GroupIcon, LocationIcon, WorldIcon } from '@/lib/elementIcons';
import { matchesListSearch, type ListSearchNames } from '@/lib/listSearch';
import { weatherKindsOf } from '@/lib/weather';
import {
  addOpening, openingsEditorView, type EditorOpeningRow, type OpeningOwner,
} from '@/lib/openings';
import {
  entityOwnerKey, entityPickChoices, foldKey, locationOwnerKey, locationPicker, openingsTabOwners, openingsTabRows,
  resolveOwnerKey, WORLD_OWNER_KEY, type OpeningsSearchFolds, type OpeningsTabOwner, type OwnerKind,
} from '@/lib/openingsTab';
import { labelPlaceholders } from '@/lib/placementLetters';
import { cn } from '@/lib/utils';
import {
  DefaultOpeningNote, DefaultTimeField, entityOpeningsInfo, locationOpeningsInfo, OpeningsList, worldOpeningsInfo,
} from './OpeningsPanel';
import { OpeningsAddMenu } from './OpeningsAddMenu';

const NONE_COLLAPSED: ReadonlySet<string> = new Set();

/** The fold keys of the groups above an owner row, nearest first. Null for an owner the list does not show. */
function groupsAbove(rows: ReturnType<typeof openingsTabRows>, ownerKey: string): string[] | null {
  const at = rows.findIndex((row) => row.kind === 'owner' && row.owner.key === ownerKey);
  const own = rows[at];
  if (!own || own.kind === 'rule') return null;
  const out: string[] = [];
  let depth = own.depth;
  for (let i = at - 1; i >= 0 && depth > 0; i--) {
    const row = rows[i];
    if (row.kind !== 'rule' && row.depth < depth) { out.push(foldKey(row)); depth = row.depth; }
  }
  return out;
}

function openingsInfo(kind: OwnerKind): string {
  switch (kind) {
    case 'world': return worldOpeningsInfo();
    case 'location': return locationOpeningsInfo();
    case 'entity': return entityOpeningsInfo();
  }
}

const KIND_ICON = { world: WorldIcon, location: LocationIcon, entity: EntityIcon } as const;

function noStartTip(kind: Exclude<OwnerKind, 'world'>): string {
  switch (kind) {
    case 'location': return i18n.t(($) => $.editor.useWorldOpeningsEditor.noStartLocation);
    case 'entity': return i18n.t(($) => $.editor.useWorldOpeningsEditor.noStartEntity);
  }
}

type OpeningsSelection = { selectedId: string | null; onSelect: (id: string | null) => void };

/** The owner list's search and folds. The caller holds the search's own folds, so they outlast the tab. */
export type OpeningsListOptions = OpeningsSelection & {
  search: ListSearch;
  /** The owner list's folded groups, held by the World Editor for the visit. */
  collapse: TreeCollapse;
  searchFolds: OpeningsSearchFolds;
  setSearchFolds: (next: OpeningsSearchFolds) => void;
};

export type OpeningsDetailOptions = {
  selectedId: string | null;
  /** The search text, typed and trimmed. */
  typed: string;
  /** Holds This World while nothing is selected: the desktop split always has a pane to fill. */
  defaultToWorld: boolean;
  /** Opens that entity's Openings tab. */
  onOpenEntity: (entityId: string) => void;
  /** Opens that location's Openings tab. */
  onOpenLocation: (locationId: string) => void;
  /** Off while the pane is drawn but its tab is hidden. */
  shown?: boolean;
};

function useOpeningsView() {
  const worldOverview = useAuthoredWorld('worldOverview');
  const entities = useAuthoredWorld('entities');
  const locations = useAuthoredWorld('locations');
  const connections = useAuthoredWorld('connections');
  // Memoized: the view walks every entity's schedule.
  return useMemo(
    () => openingsEditorView({ overview: worldOverview, entities, locations, connections }),
    [worldOverview, entities, locations, connections],
  );
}

/** The listed owners, with the selected one's row even while it has no opening. */
function useOpeningsOwners(selectedId: string | null) {
  const entities = useAuthoredWorld('entities');
  const locations = useAuthoredWorld('locations');
  const view = useOpeningsView();
  const resolved = selectedId ? resolveOwnerKey(selectedId, locations, entities) : null;
  const owners = openingsTabOwners(view, resolved && selectedId ? { key: selectedId, owner: resolved } : null);
  return { view, owners, resolved };
}

function useOpeningsNames() {
  const placeholders = useDerivedWorld('allPlaceholders');
  const placementLetters = useDerivedWorld('placementLetters');
  const placeholderOwners = useDerivedWorld('placeholderOwners');
  const names: ListSearchNames = { placeholders, letters: placementLetters, owners: placeholderOwners };
  const label = (name: string) => labelPlaceholders(name, placeholders, { letters: placementLetters, owners: placeholderOwners });
  return { names, label };
}

// A key no owner answers to any more (a deleted location or entity) falls back to This World.
const heldOwnerKey = (selectedId: string | null, found: boolean, defaultToWorld: boolean) =>
  (found ? selectedId : defaultToWorld || !!selectedId ? WORLD_OWNER_KEY : null);

function useOpeningsTree(selectedId: string | null, { search, collapse, searchFolds, setSearchFolds }: Omit<OpeningsListOptions, keyof OpeningsSelection>) {
  const entities = useAuthoredWorld('entities');
  const entityGroups = useAuthoredWorld('entityGroups');
  const locations = useAuthoredWorld('locations');
  const { view, owners, resolved } = useOpeningsOwners(selectedId);
  const { names } = useOpeningsNames();
  const typed = search.typed;
  const textMatches = (rows: EditorOpeningRow[]) => rows.some((row) => matchesListSearch(row.opening.text, typed, names));
  const matches = (name: string, rows: EditorOpeningRow[]) => !typed || matchesListSearch(name, typed, names) || textMatches(rows);
  // A search opens on every match and folds on its own; new text opens them all again.
  const searchFolded = searchFolds.query === typed ? searchFolds.collapsed : NONE_COLLAPSED;
  const searchCollapse: TreeCollapse = {
    value: { ...collapse.value, collapsed: new Set(searchFolded) },
    update: (next) => setSearchFolds({ query: typed, collapsed: next({ ...collapse.value, collapsed: new Set(searchFolded) }).collapsed }),
    reveal: collapse.reveal,
  };
  const shownCollapse = typed ? searchCollapse : collapse;
  const rowsArgs = { owners, locations, entities, entityGroups, matches };
  return { view, owners, resolved, typed, rowsArgs, shownCollapse };
}

type OpeningsRows = ReturnType<typeof openingsTabRows>;

/** Whether two selections draw the same toolbar: only an owner the list adds a row for changes it. */
export function useSameOpeningsToolbar() {
  const view = useOpeningsView();
  return useCallback((held: string | null, next: string | null) => {
    const listed = openingsTabOwners(view, null);
    return (!held || listed.has(held)) && (!next || listed.has(next));
  }, [view]);
}

/** The Openings toolbar: search, the + menu and Collapse All. It draws no row. */
export function useWorldOpeningsToolbar({ selectedId, onSelect, ...options }: OpeningsListOptions): ListEditorParts['toolbar'] {
  const entities = useAuthoredWorld('entities');
  const entityGroups = useAuthoredWorld('entityGroups');
  const locations = useAuthoredWorld('locations');
  const { updateEntity, updateLocation } = useWorldActions();
  const { t } = useTranslation('editor');
  const { view, rowsArgs, shownCollapse } = useOpeningsTree(selectedId, options);
  // Collapse All acts on the parents the list shows: every one, or the search result's.
  const parentKeys = openingsTabRows({ ...rowsArgs, collapsed: NONE_COLLAPSED })
    .flatMap((row) => (row.kind !== 'rule' && row.parent ? [foldKey(row)] : []));
  // The + offers what the tab doesn't list with no search (Q7, Q21).
  const listedKeys = new Set(openingsTabOwners(view, null).keys());
  const addMenu = (
    <OpeningsAddMenu
      locations={locationPicker(locations, (id) => listedKeys.has(locationOwnerKey(id)))}
      entityChoices={entityPickChoices(entityGroups, entities, (id) => listedKeys.has(entityOwnerKey(id)))}
      onPickLocation={(l) => { updateLocation({ ...l, ...addOpening(l) }); onSelect(locationOwnerKey(l.id)); }}
      onPickEntity={(id) => {
        const entity = entities.find((e) => e.id === id);
        if (!entity) return;
        updateEntity({ ...entity, ...addOpening(entity) });
        onSelect(entityOwnerKey(id));
      }}
    />
  );

  const toolbar: ListEditorParts['toolbar'] = (className, extras) => (
    <ListSearchToolbar
      className={className}
      search={options.search}
      placeholder={t(($) => $.editor.useWorldOpeningsEditor.searchOpenings)}
      add={{ label: t(($) => $.editor.useWorldOpeningsEditor.addToOpenings), menu: addMenu }}
      after={(
        <>
          {/* The search keeps the tree, so the button stays enabled while it has text. */}
          <TreeCollapseAllButton collapse={{ noun: 'groups', parents: parentKeys, state: shownCollapse }} shown />
          {extras?.after}
        </>
      )}
      target={extras?.target}
    >
      {extras?.children}
    </ListSearchToolbar>
  );
  return toolbar;
}

/** The Openings tab's owner list: This World, then every location and entity with openings, in their own nesting. */
export function useWorldOpeningsList({ selectedId, onSelect, defaultToWorld, ...options }: OpeningsListOptions & { defaultToWorld: boolean }): ReactNode {
  const { t } = useTranslation('editor');
  const { resolved, typed, rowsArgs, shownCollapse } = useOpeningsTree(selectedId, options);
  const { label } = useOpeningsNames();
  const { collapse } = options;
  const heldKey = heldOwnerKey(selectedId, !!resolved, defaultToWorld);
  const displayName = useOwnerName();
  const rows: OpeningsRows = openingsTabRows({ ...rowsArgs, collapsed: shownCollapse.value.collapsed });
  // The fold keys of every group above the selected owner.
  const above = selectedId ? groupsAbove(openingsTabRows({ ...rowsArgs, matches: () => true, collapsed: NONE_COLLAPSED }), selectedId) : null;
  const aboveRef = useRef(above);
  aboveRef.current = above;
  // Effect deps: the reveal reruns when the owner's ancestry changes, not on every render.
  const ancestry = JSON.stringify(above);
  const { revealed } = collapse.value;
  const { reveal } = collapse;
  // An outside navigation (Find, Reveal Origin) clears `revealed`, so it opens the groups even for the same owner.
  // An owner with no row yet waits for the render that draws it.
  useEffect(() => {
    const keys = aboveRef.current;
    if (selectedId && keys && revealed !== selectedId) reveal(keys, selectedId);
  }, [selectedId, ancestry, revealed, reveal]);
  const toggleFold = (key: string) => shownCollapse.update((was) => {
    const next = new Set(was.collapsed);
    if (!next.delete(key)) next.add(key);
    return { ...was, collapsed: next };
  });
  const noStartIcon = (kind: OwnerKind, className?: string) => kind !== 'world' && (
    <span role="img" aria-label={t(($) => $.editor.useWorldOpeningsEditor.noStartingLocation)} className={cn('inline-flex shrink-0', className)}>
      <MapPinOff className="h-3.5 w-3.5" aria-hidden />
    </span>
  );

  // eslint-disable-next-line i18next/no-literal-string -- EditorRow lead variant, not text
  const lead = (parent: boolean) => (parent ? 'chevron' as const : undefined);

  const ownerRow = (owner: OpeningsTabOwner, depth: number, parent = false, isCollapsed = false, guides?: readonly boolean[]) => {
    const Icon = KIND_ICON[owner.kind];
    const count = owner.group.rows.length;
    const name = displayName(owner);
    return (
      <EditorRow
        key={owner.key}
        grip="none"
        depth={depth}
        lead={lead(parent)}
        collapsed={isCollapsed}
        onToggleCollapse={() => toggleFold(owner.key)}
        collapseLabels={[t(($) => $.editor.useWorldOpeningsEditor.expand, { name }), t(($) => $.editor.useWorldOpeningsEditor.collapse, { name })]}
        selected={heldKey === owner.key}
        onSelect={() => onSelect(owner.key)}
        selectionLabel={t(($) => $.editor.useWorldOpeningsEditor.select, { name })}
        icon={<Icon className="h-4 w-4 shrink-0" aria-hidden />}
        label={name}
        meta={(
          <span className="flex items-center gap-1.5">
            {owner.group.atNoStart && noStartIcon(owner.kind)}
            <span className="tabular-nums">{count}</span>
          </span>
        )}
        metaTitle={owner.group.atNoStart ? t(($) => $.editor.useWorldOpeningsEditor.openingCountNoStart, { count }) : t(($) => $.editor.useWorldOpeningsEditor.openingCount, { count })}
        actions={[]}
        guides={guides}
      />
    );
  };

  const [worldRow, ...ownedRows] = rows;
  const anyOwned = ownedRows.length > 0;
  // The rule only splits locations from entities, so the guides run over the rows around it.
  const treeRows = ownedRows.flatMap((row) => (row.kind === 'rule' ? [] : [row]));
  const guidesOf = new Map(treeGuides(treeRows.map((row) => row.depth)).map((g, i) => [foldKey(treeRows[i]), g]));
  return (
    <div>
      <EditorRowList className={cn(anyOwned && 'mb-1 border-b pb-1')}>
        {worldRow?.kind === 'owner' && ownerRow(worldRow.owner, 0)}
      </EditorRowList>
      {anyOwned && (
        <EditorRowList>
          {ownedRows.map((row) => {
            if (row.kind === 'owner') return ownerRow(row.owner, row.depth, row.parent, row.collapsed, guidesOf.get(row.owner.key));
            if (row.kind === 'rule') return <div key={row.key} role="separator" className="my-1 border-b" />;
            const Icon = row.context === 'location' ? LocationIcon : GroupIcon;
            const name = label(row.name) || (row.context === 'location' ? t(($) => $.editor.useWorldOpeningsEditor.unnamedLocation) : t(($) => $.editor.useWorldOpeningsEditor.unnamedFolder));
            // Context only: a parent that holds no listed owner. It never selects; a click anywhere folds it.
            const fold = () => { if (row.parent) toggleFold(row.key); };
            return (
              <EditorRow
                key={row.key}
                grip="none"
                depth={row.depth}
                lead={lead(row.parent)}
                collapsed={row.collapsed}
                onToggleCollapse={fold}
                collapseLabels={[t(($) => $.editor.useWorldOpeningsEditor.expand, { name }), t(($) => $.editor.useWorldOpeningsEditor.collapse, { name })]}
                selected={false}
                onSelect={fold}
                heading="icon"
                icon={<Icon className="h-4 w-4 shrink-0" aria-hidden />}
                label={name}
                guides={guidesOf.get(row.key)}
                testId="openings-context-row"
              />
            );
          })}
        </EditorRowList>
      )}
      {typed && !anyOwned && <Hint className="p-2">{t(($) => $.editor.useWorldOpeningsEditor.nothingElseMatches, { typed })}</Hint>}
    </div>
  );
}

/** The selected owner's pane. `held` is whether there is one. */
export function useWorldOpeningsDetail({
  selectedId, typed, defaultToWorld, onOpenEntity, onOpenLocation, shown = true,
}: OpeningsDetailOptions): { detail: ReactNode; held: boolean } {
  const worldOverview = useAuthoredWorld('worldOverview');
  const placeholders = useDerivedWorld('allPlaceholders');
  const { updateWorldOverview, updateEntity, updateLocation } = useWorldActions();
  const { t } = useTranslation('editor');
  const { view, owners, resolved } = useOpeningsOwners(selectedId);
  const { names, label } = useOpeningsNames();
  const displayName = useOwnerName();
  const weatherKinds = weatherKindsOf(worldOverview);
  const heldKey = heldOwnerKey(selectedId, !!resolved, defaultToWorld);
  const held = heldKey ? owners.get(heldKey) : undefined;
  // A location or entity is the open item here; This World, or no selection, is the World details.
  const heldFocus = (): HelpFocus | undefined => {
    if (!held) return undefined;
    const { location, entity } = held.group;
    if (location) return focusOn('location', location, placeholders);
    return entity ? focusOn('entity', entity, placeholders) : DETAILS_FOCUS;
  };
  useHelpFocus(shown ? heldFocus() : undefined);

  const patchOwner = (owner: OpeningsTabOwner, patch: OpeningOwner) => {
    const { location, entity } = owner.group;
    if (owner.kind === 'world') updateWorldOverview(patch);
    else if (location) updateLocation({ ...location, ...patch });
    else if (entity) updateEntity({ ...entity, ...patch });
  };
  const ownerOf = (owner: OpeningsTabOwner): OpeningOwner =>
    owner.kind === 'world' ? worldOverview : owner.group.location ?? owner.group.entity ?? {};

  const detail = held ? (
    <OwnerPane
      owner={held}
      name={displayName(held)}
      onOpen={() => {
        if (held.group.location) onOpenLocation(held.group.location.id);
        else if (held.group.entity) onOpenEntity(held.group.entity.id);
      }}
      onAdd={() => patchOwner(held, addOpening(ownerOf(held)))}
      noStart={held.group.atNoStart && held.kind !== 'world' ? noStartTip(held.kind) : null}
    >
      {held.kind === 'world' && (
        <DefaultTimeField value={worldOverview.defaultTime} onChange={(defaultTime) => updateWorldOverview({ defaultTime })} />
      )}
      {held.kind === 'world' && view.defaultOpening && !typed && <DefaultOpeningNote view={view} label={label} />}
      <OpeningsList
        owner={ownerOf(held)}
        rows={held.group.rows}
        onChange={(patch) => patchOwner(held, patch)}
        placeholders={placeholders}
        ownerId={held.group.entity?.id}
        ownerName={held.group.entity?.name}
        renameOwner={held.kind === 'world' ? { kind: 'world' }
          : held.group.location ? { kind: 'location', id: held.group.location.id }
            : held.group.entity ? { kind: 'entity', id: held.group.entity.id } : undefined}
        labelOwner={held.kind === 'world' ? t(($) => $.editor.useWorldOpeningsEditor.worldOwner) : held.group.name}
        search={typed}
        names={names}
        addButton={false}
        selfSwitch={held.group.showSelf}
        weatherKinds={weatherKinds}
        empty={held.kind === 'world' && view.defaultOpening ? null : <Hint>{t(($) => $.editor.useWorldOpeningsEditor.noOpeningsYet)}</Hint>}
      />
    </OwnerPane>
  ) : null;

  return { detail, held: !!held };
}

function useOwnerName() {
  const { t } = useTranslation('editor');
  const { label } = useOpeningsNames();
  return (owner: OpeningsTabOwner) => (owner.kind === 'world'
    ? t(($) => $.editor.useWorldOpeningsEditor.thisWorld)
    : label(owner.name) || (owner.kind === 'location' ? t(($) => $.editor.useWorldOpeningsEditor.unnamedLocation) : t(($) => $.editor.useWorldOpeningsEditor.unnamedEntity)));
}

/**
 * The World Editor's Openings tab as one set of parts, its search folds held here: the owners in their own
 * nesting, beside the selected owner's openings. With nothing selected, desktop shows This World. A search
 * keeps an owner whose name or opening text matches. A parent folds its rows away; a search has its own folds.
 * Neither moves the selection.
 */
export function useWorldOpeningsEditor({ selectedId, onSelect, search, collapse, shown, defaultToWorld, onOpenEntity, onOpenLocation }: {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  search: ListSearch;
  collapse: TreeCollapse;
  /** The Openings tab is the open one. */
  shown: boolean;
  defaultToWorld: boolean;
  onOpenEntity: (entityId: string) => void;
  onOpenLocation: (locationId: string) => void;
}): ListEditorParts {
  const [searchFolds, setSearchFolds] = useState<OpeningsSearchFolds>({ query: '', collapsed: NONE_COLLAPSED });
  const options = { selectedId, onSelect, search, collapse, searchFolds, setSearchFolds };
  const toolbar = useWorldOpeningsToolbar(options);
  const list = useWorldOpeningsList({ ...options, defaultToWorld });
  const { detail, held } = useWorldOpeningsDetail({ selectedId, typed: search.typed, defaultToWorld, onOpenEntity, onOpenLocation, shown });
  return {
    search,
    toolbar,
    list,
    detail,
    footer: undefined,
    fills: false,
    ownsSlot: false,
    showDetail: held,
    onBack: () => onSelect(null),
  };
}

/** The selected owner's header (icon, name, ⓘ, Add Opening), its notes, and its openings. */
function OwnerPane({ owner, name, onOpen, onAdd, noStart, children }: {
  owner: OpeningsTabOwner;
  name: string;
  /** Opens the owner's own Openings tab. This World has none. */
  onOpen: () => void;
  onAdd: () => void;
  /** Why the owner's openings never come up, when they don't. */
  noStart: string | null;
  children: ReactNode;
}) {
  const { t } = useTranslation('editor');
  const Icon = KIND_ICON[owner.kind];
  return (
    <section aria-label={name} className="space-y-3">
      <div className="flex items-center gap-2">
        <ListDetailBack />
        <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        <h2 className="min-w-0 truncate text-body font-semibold">
          {owner.kind === 'world' ? name : (
            <Tip tip={owner.kind === 'location' ? t(($) => $.editor.useWorldOpeningsEditor.openLocationTab) : t(($) => $.editor.useWorldOpeningsEditor.openEntityTab)} labelsChild={false}>
              <Button type="button" variant="link" className="h-auto max-w-full p-0 text-body font-semibold" onClick={onOpen}>
                <span className="truncate">{name}</span>
              </Button>
            </Tip>
          )}
        </h2>
        <HintInfo field={t(($) => $.editor.useWorldOpeningsEditor.openings)}>{openingsInfo(owner.kind)}</HintInfo>
        <Button type="button" size="sm" variant="outline" className="ml-auto shrink-0" onClick={onAdd}>
          <Plus className="mr-1 h-4 w-4" aria-hidden /> {t(($) => $.editor.useWorldOpeningsEditor.addOpening)}
        </Button>
      </div>
      {noStart && (
        <Hint className="flex items-center gap-1">
          <MapPinOff className="h-3.5 w-3.5 shrink-0" aria-hidden /> {noStart}
        </Hint>
      )}
      {children}
    </section>
  );
}
