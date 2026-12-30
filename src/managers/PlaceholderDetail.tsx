import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { usePlaceholderCalls, usePlaceholderLists, usePlaceholderStoreOwners, usePlaceholders } from '@/contexts/placeholderStoreHooks';
import { useDevRoute } from '@/lib/devRouter';
import { placeholderOwnerRef, type PlaceholderOwnerRef } from '@/lib/placeholderHomes';
import { ownerIdOfNode } from '@/lib/placeholderScopes';
import { placeholderSelection } from '@/lib/placeholderTree';
import { removePlaceholderGroup } from '@/lib/placeholderGroups';
import type { Placeholder } from '@/types';
import { PLACEHOLDER_PANEL_TABS, type PlaceholderPanelTab } from '@/views/placeholderPanelTabs';
import PlaceholderManager from './PlaceholderManager';
import PlaceholderGroupManager from './PlaceholderGroupManager';
import PlaceholderOwnerPanel from './PlaceholderOwnerPanel';
import { PlaceholderCopyEditor, PlaceholderCopyFooter } from './PlaceholderCopyEditor';
import { Hint } from '@/components/ui/typography';

export interface PlaceholderDetailProps {
  /** A row id, or a bare placeholder id that opens its first row. */
  selectedId: string | null;
  /** Opens another row: Edit Blueprint selects the copy's blueprint. */
  onSelect: (id: string) => void;
  /** Opens a selected owner node's entity or book where it is edited. */
  onOpenOwner?: (owner: PlaceholderOwnerRef) => void;
  /** The copy's owner name when the store carries no owner index. */
  ownerName?: string;
  /** An off-world card's carried blueprints: a copy reads its blueprint here, read-only, with no Edit Blueprint. */
  carriedBlueprints?: readonly Placeholder[];
  /** The panel's open tab, when the host holds it so a history reveal can set it. Without it the panel holds its own. */
  tab?: PlaceholderPanelTab;
  onTabChange?: (tab: PlaceholderPanelTab) => void;
}

/** A copy whose blueprint the card doesn't carry: its values live in the blueprint, so there is nothing to edit. */
const MissingBlueprintNotice = () => {
  const { t } = useTranslation('editor');
  return (
    <Hint className="rounded-md border border-dashed px-2 py-1.5">
      {t(($) => $.editor.placeholderDetail.missingBlueprint)}
    </Hint>
  );
};

export interface PlaceholderDetailParts {
  /** The pane for the selection, or null when it resolves to nothing. */
  detail: ReactNode;
  /** The copy's frozen footer, when the selection is a copy. */
  footer: ReactNode;
  /** The entity or book the selection belongs to, for the palette. */
  ownerId?: string;
  /** Whether the pane is the tabbed placeholder panel, which scrolls inside itself. */
  fills: boolean;
}

/** The open copy's footer alone, for a host that draws it apart from the pane. Null for any other selection. */
export function usePlaceholderCopyFooter(selectedId: string | null, onSelect: (id: string) => void): ReactNode {
  const placeholders = usePlaceholders();
  const copy = useMemo(() => placeholderSelection(placeholders, selectedId)?.row.placeholder, [placeholders, selectedId]);
  const blueprint = copy?.blueprintId ? placeholders.find((p) => p.id === copy.blueprintId) : undefined;
  return copy && blueprint ? <PlaceholderCopyFooter copy={copy} onEditBlueprint={() => onSelect(blueprint.id)} /> : null;
}

/**
 * Picks the detail pane for a placeholder selection: a group, an owner node, a copy over its blueprint, or
 * the placeholder manager. Groups and owner nodes resolve only through a store that carries the world's
 * lists, so a store bound to one owner's list reaches the copy and manager panes alone.
 */
export function usePlaceholderDetail({
  selectedId, onSelect, onOpenOwner, ownerName, carriedBlueprints, tab: hostTab, onTabChange: onHostTabChange,
}: PlaceholderDetailProps): PlaceholderDetailParts {
  const placeholders = usePlaceholders();
  const lists = usePlaceholderLists();
  const owners = usePlaceholderStoreOwners();
  const { setLists } = usePlaceholderCalls();
  const owner = useMemo(() => {
    const ownerId = selectedId && lists ? ownerIdOfNode(selectedId) : null;
    return ownerId && lists ? placeholderOwnerRef(lists, ownerId) ?? null : null;
  }, [selectedId, lists]);
  const group = selectedId ? lists?.placeholderGroups?.find((g) => g.id === selectedId) : undefined;
  // Resolving a row walks the whole tree, and the host re-renders on every keystroke in any panel.
  const selection = useMemo(() => placeholderSelection(placeholders, selectedId), [placeholders, selectedId]);
  // The panel's tab, held here so it carries from one row to the next.
  const [ownTab, setOwnTab] = useState<PlaceholderPanelTab>('details');
  const tab = hostTab ?? ownTab;
  const setTab = onHostTabChange ?? setOwnTab;
  // DEV dev-router: `subtab=…` names one of the panel's tabs (`#dev?modal=worldEditor&tab=placeholders&subtab=pins`).
  const devSubtab = useDevRoute()?.subtab;
  useEffect(() => {
    if (import.meta.env.DEV && PLACEHOLDER_PANEL_TABS.some((t) => t.value === devSubtab)) {
      setTab(devSubtab as PlaceholderPanelTab);
    }
  }, [devSubtab]);

  // A folder over shared rows: deleting it lifts what it holds to its parent.
  const removeFolder = (id: string) => {
    if (!lists || !setLists) return;
    const next = removePlaceholderGroup(lists.placeholderGroups ?? [], lists.placeholders ?? [], id);
    setLists({ placeholders: next.placeholders, entities: lists.entities ?? [], items: lists.items ?? [], dictionaries: lists.dictionaries ?? [], placeholderGroups: next.groups });
  };
  if (group) {
    return {
      detail: <PlaceholderGroupManager key={group.id} group={group} onDelete={() => removeFolder(group.id)} />,
      footer: null,
      fills: false,
    };
  }
  if (owner) {
    return {
      detail: <PlaceholderOwnerPanel owner={owner} placeholders={placeholders} onOpen={() => onOpenOwner?.(owner)} />,
      footer: null,
      ownerId: owner.id,
      fills: false,
    };
  }
  if (!selection) return { detail: null, footer: null, fills: false };
  const { row, share } = selection;
  const placeholder = row.placeholder;
  const placeholderOwner = owners?.get(placeholder.id);
  const ownerId = placeholderOwner?.id;
  const { blueprintId } = placeholder;
  const blueprint = blueprintId
    ? (carriedBlueprints ?? placeholders).find((p) => p.id === blueprintId)
    : undefined;
  if (blueprintId && !blueprint && carriedBlueprints) {
    return { detail: <MissingBlueprintNotice key={row.id} />, footer: null, ownerId, fills: false };
  }
  if (blueprint) {
    return {
      detail: (
        <PlaceholderCopyEditor
          key={row.id}
          copy={placeholder}
          blueprint={blueprint}
          ownerName={placeholderOwner?.name ?? ownerName ?? ''}
        />
      ),
      footer: <PlaceholderCopyFooter copy={placeholder} onEditBlueprint={carriedBlueprints ? undefined : () => onSelect(blueprint.id)} />,
      ownerId,
      fills: false,
    };
  }
  return {
    detail: <PlaceholderManager key={row.id} placeholder={placeholder} rowId={row.id} share={share} tab={tab} onTabChange={setTab} />,
    footer: null,
    ownerId,
    fills: true,
  };
}
