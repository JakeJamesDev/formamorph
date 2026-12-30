import { createElement, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { formatList } from '@/i18n/formatLocale';
import { Link2, ArrowUpFromLine, CornerDownRight } from 'lucide-react';
import { BlueprintIcon } from '@/lib/elementIcons';
import { OWNER_ICONS } from '@/components/prompt/OwnerHeading';
import { removePlaceholderGroup } from '@/lib/placeholderGroups';
import { blueprintMoveRefusal, type BlueprintRefusal } from '@/lib/blueprintMove';
import { copyName } from '@/lib/placeholderBlueprints';
import { allPlaceholders, placeholderList, withPlaceholderList } from '@/lib/placeholderHomes';
import {
  applyPlaceholderDrop, getPlaceholderDropProjection, placeholderRows, placeholderUsedByMap, promotePlaceholder,
  removeCollapsedPlaceholderRows,
} from '@/lib/placeholderTree';
import {
  applyScopedPlaceholderDrop, ownerPlaceholderNodes, placeholderDropAllowed, placeholderTreeNodes, type PlaceholderTreeNode,
} from '@/lib/placeholderScopes';
import { Tip } from '@/components/ui/tooltip';
import { EmptyListHint } from '@/components/EmptyListHint';
import { TREE_INDENT } from '@/components/EditorRow';
import PlaceholderText from '@/components/prompt/PlaceholderText';
import { usePlaceholderCalls, usePlaceholderLists, usePlaceholderScope, usePlaceholders } from '@/contexts/placeholderStoreHooks';
import { useReadWorldOptional } from '@/contexts/authoredWorldStore';
import type { PlaceholderSlices } from '@/lib/placeholderHomes';
import { BlueprintRefusalNotice } from './BlueprintRefusalNotice';
import { usePlaceholderRowActions } from './usePlaceholderRowActions';
import { SortableTree, type SortableTreeAdapter } from './SortableTree';
import type { TreeCollapse } from '@/components/treeCollapse';
import { chipInput } from './chipInput';
import { childCounts, organizingGroupRow } from './organizingGroupRow';

/**
 * The Placeholders tab's tree. A value that is exactly one chip nests what it names, so the list already
 * knew the structure; what this draws is who each nested row *belongs* to. An owned row is the parent placeholder's own
 * and appears nowhere else; a shared row points at an original that stays at the top level, and carries the
 * link icon that opens it.
 *
 * Over a world, the tree also draws the shared list's folders above its loose rows, and an owner node for
 * each entity or book that owns placeholders, with that owner's rows beneath; a drag across those sections
 * moves the record between lists with its id kept. Bound to one owner's section (an entity panel), it
 * draws that owner's rows alone.
 *
 * Dragging a row under another nests it — taking it privately when nothing else reaches it, referencing it
 * when something does. Every one of those decisions is in `lib/placeholderTree` and `lib/placeholderScopes`;
 * this component only wires them to the shared drag-tree scaffold. Adding is the caller's concern (a
 * toolbar button), mirroring how the World Editor and library editor place their own.
 */
const PlaceholderList = ({ selectedId, onSelect, openDuplicate, collapse }: {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** Opens a row's fresh duplicate, given the id of the placeholder it copies; absent, the row is selected. */
  openDuplicate?: (rowId: string, sourceId: string) => void;
  /** The host's collapsed groups, which outlive the tree. */
  collapse?: TreeCollapse;
}) => {
  const { t } = useTranslation('editor');
  const placeholders = usePlaceholders();
  const lists = usePlaceholderLists();
  const scope = usePlaceholderScope();
  const { setPlaceholders, placedIds, setLists } = usePlaceholderCalls();
  const readWorld = useReadWorldOptional();
  // The last move across the Blueprints edge that was refused, and whether it was the group's removal.
  const [refusal, setRefusal] = useState<{ refusal: BlueprintRefusal; removing: boolean } | null>(null);
  /** Write every list, unless the change carries a placeholder across the Blueprints edge that something
   *  still holds on its side. */
  const commitLists = (next: PlaceholderSlices, removing = false) => {
    if (!setLists) return;
    const world = readWorld();
    const refused = world ? blueprintMoveRefusal(world, next) : null;
    setRefusal(refused && { refusal: refused, removing });
    if (!refused) setLists(next);
  };
  const { rowRules, dialog } = usePlaceholderRowActions({ selectedId, onSelect, openDuplicate });

  // The tree, the rows that hold at least one other (which drives the chevron), and who holds whom — each
  // derived once per change. `getVisible` runs on every drag frame, so re-walking there is a per-frame cost.
  // Over a world the tree spans every list; bound to one owner's section it draws that list, still looking
  // chip targets and parent placeholders up across the world; bound to a lone list (the library) it is that list.
  const nodes = useMemo((): PlaceholderTreeNode[] => {
    if (lists) return scope ? ownerPlaceholderNodes(lists, scope) : placeholderTreeNodes(lists);
    return placeholderRows(placeholders, placeholders).map((row) => ({ ...row, kind: 'placeholder', home: scope ?? { kind: 'world' } }));
  }, [placeholders, lists, scope]);
  const parentRowIds = useMemo(
    () => new Set(nodes.map((r) => r.parentId).filter((id): id is string => id !== null)),
    [nodes],
  );
  const counts = useMemo(() => childCounts(nodes.map((r) => r.parentId)), [nodes]);
  const usedByMap = useMemo(() => placeholderUsedByMap(placeholders), [placeholders]);

  const onDrop = (activeId: string, overId: string, offsetLeft: number, collapsed: Set<string>) => {
    const context = { placedIds: placedIds?.() };
    if (lists && setLists && !scope) {
      const next = applyScopedPlaceholderDrop(lists, collapsed, activeId, overId, offsetLeft, TREE_INDENT, context);
      if (next) commitLists(next);
      return;
    }
    if (lists && setLists && scope) {
      const list = placeholderList(lists, scope);
      const next = applyPlaceholderDrop(list, collapsed, activeId, overId, offsetLeft, TREE_INDENT, { ...context, all: allPlaceholders(lists) });
      if (next !== list) setLists(withPlaceholderList(lists, scope, next));
      return;
    }
    const next = applyPlaceholderDrop(placeholders, collapsed, activeId, overId, offsetLeft, TREE_INDENT, context);
    if (next !== placeholders) setPlaceholders(next);
  };

  const adapter: SortableTreeAdapter<PlaceholderTreeNode> = {
    visibleDeps: [nodes],
    rowDeps: [scope],
    rowInputs: (node) => {
      if (node.kind === 'owner') return [chipInput(placeholders, node.owner.name)];
      if (node.kind !== 'placeholder') return [counts.get(node.id)];
      const { copy, removeBlocked } = rowRules(node);
      const usedBy = node.holderId === null ? usedByMap.get(node.placeholder.id) : undefined;
      return [
        parentRowIds.has(node.id), copy?.owner.name, copy?.blueprint, copy?.untouched, removeBlocked,
        usedBy?.count, usedBy?.names.join('\n'),
        chipInput(placeholders, copy && copyName(copy.owner.name, copy.blueprint?.name ?? node.placeholder.name)),
      ];
    },
    placeholders,
    getVisible: (collapsed) => removeCollapsedPlaceholderRows(nodes, collapsed),
    // Over a world the indicator refuses what the drop would (a scoped row into a folder, a folder under
    // a row), so the indent never promises a landing that will not happen.
    projectDepth: (visible, activeId, overId, offsetLeft) => {
      const { depth, parentId } = getPlaceholderDropProjection(visible, activeId, overId, offsetLeft, TREE_INDENT);
      if (lists && !scope && !placeholderDropAllowed(lists, nodes, activeId, parentId)) return null;
      return depth;
    },
    onDrop,
    rowSpec: (node, select) => {
      if (node.kind === 'group' && node.group.system === 'blueprints') {
        return {
          lead: 'chevron',
          collapseLabels: [t(($) => $.editor.placeholderList.expandGroup), t(($) => $.editor.placeholderList.collapseGroup)],
          icon: <BlueprintIcon className="h-4 w-4 shrink-0" aria-hidden />,
          label: node.group.name,
          labelClass: 'font-medium',
          removeTitle: t(($) => $.editor.placeholderList.removeBlueprints),
          remove: () => {
            if (!lists) return;
            const next = removePlaceholderGroup(lists.placeholderGroups ?? [], lists.placeholders ?? [], node.id);
            commitLists({ placeholders: next.placeholders, entities: lists.entities ?? [], items: lists.items ?? [], dictionaries: lists.dictionaries ?? [], placeholderGroups: next.groups }, true);
            if (selectedId === node.id) onSelect(null);
          },
        };
      }
      if (node.kind === 'group') return { ...organizingGroupRow(counts.get(node.id) ?? 0), label: node.group.name };
      if (node.kind === 'owner') {
        // Read off the entity or book, so it is not a row an author can rename, delete or drag; selecting
        // it opens where the owner itself is edited.
        return {
          lead: 'chevron',
          collapseLabels: [
            t(($) => $.editor.placeholderList.expandOwner, { name: node.owner.name }),
            t(($) => $.editor.placeholderList.collapseOwner, { name: node.owner.name }),
          ],
          icon: createElement(OWNER_ICONS[node.owner.kind], { className: 'h-4 w-4 shrink-0' }),
          label: <PlaceholderText text={node.owner.name} placeholders={placeholders} />,
          heading: 'icon',
          fixed: true,
        };
      }
      const { placeholder, shared, holderId } = node;
      const { copy, duplicate, remove, removeBlocked } = rowRules(node);
      const copyOwner = copy?.owner;
      const blueprint = copy?.blueprint;
      // "Used by" belongs on the original, where the author reads it before dragging: it says whether the
      // drag will take the placeholder or share it.
      const usedBy = holderId === null ? usedByMap.get(placeholder.id) : undefined;
      const blueprintName = blueprint?.name ?? placeholder.name;
      const untouchedCopy = !!copy?.untouched;
      const jump = (to: string, tip: string, glyph: ReactNode) => (
        <Tip tip={tip} labelsChild={false}>
          <button
            type="button"
            aria-label={t(($) => $.editor.placeholderList.openNamed, { name: to === placeholder.id ? placeholder.name : blueprintName })}
            onClick={(e) => { e.stopPropagation(); select(to); }}
            className="shrink-0 px-0.5"
          >
            {glyph}
          </button>
        </Tip>
      );
      const copyGlyph = <Link2 className="h-3.5 w-3.5 opacity-50" />;
      return {
        lead: parentRowIds.has(node.id) ? 'chevron' : 'none',
        collapseLabels: [t(($) => $.editor.placeholderList.expandNested), t(($) => $.editor.placeholderList.collapseNested)],
        icon: shared ? jump(placeholder.id, t(($) => $.editor.placeholderList.sharedOpens, { name: placeholder.name }), <CornerDownRight className="h-3.5 w-3.5" />)
          // A scoped list holds no blueprint row to open.
          : copyOwner && blueprint && !scope ? jump(
            blueprint.id,
            untouchedCopy
              ? t(($) => $.editor.placeholderList.copyOfOpens, { name: blueprintName })
              : t(($) => $.editor.placeholderList.copyOfOpensModified, { name: blueprintName }),
            copyGlyph,
          )
          : copyOwner ? (
            <Tip
              tip={untouchedCopy
                ? t(($) => $.editor.placeholderList.copyOf, { name: blueprintName })
                : t(($) => $.editor.placeholderList.copyOfModified, { name: blueprintName })}
              labelsChild={false}
            >
              <span className="shrink-0 px-0.5" aria-label={t(($) => $.editor.placeholderList.copy)}>{copyGlyph}</span>
            </Tip>
          ) : undefined,
        overridden: copyOwner && !untouchedCopy ? t(($) => $.editor.placeholderList.modifiedForEntity) : undefined,
        // A copy reads as its owner's, named after its blueprint live.
        label: copyOwner
          ? <PlaceholderText text={copyName(copyOwner.name, blueprint?.name ?? placeholder.name)} placeholders={placeholders} />
          : placeholder.name,
        meta: usedBy ? t(($) => $.editor.placeholderList.usedBy, { value: usedBy.count }) : undefined,
        metaTitle: usedBy ? t(($) => $.editor.placeholderList.heldAsValueOf, { names: formatList(usedBy.names, 'unit') }) : undefined,
        actions: shared || holderId === null ? undefined : [{
          icon: <ArrowUpFromLine className="h-4 w-4" />,
          title: t(($) => $.editor.placeholderList.promoteToTopLevel),
          onClick: () => setPlaceholders((prev) => promotePlaceholder(prev, placeholder.id)),
        }],
        // The affordance has to say what it does: a shared row's X unhooks the reference, and only an
        // owned or top-level row's deletes anything.
        removeTitle: shared && holderId !== null ? t(($) => $.editor.placeholderList.removeReference) : t(($) => $.editor.placeholderList.delete),
        remove,
        removeBlocked,
        duplicate,
      };
    },
  };

  if (nodes.length === 0) return <EmptyListHint noun="placeholders" />;
  return (
    <>
      {refusal && (
        <BlueprintRefusalNotice
          refusal={refusal.refusal}
          removing={refusal.removing}
          placeholders={placeholders}
          onDismiss={() => setRefusal(null)}
        />
      )}
      <SortableTree adapter={adapter} selectedId={selectedId} onSelect={onSelect} collapse={collapse} revealSelected={!!collapse} />
      {dialog}
    </>
  );
};

export default PlaceholderList;
