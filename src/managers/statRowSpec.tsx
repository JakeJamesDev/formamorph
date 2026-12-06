import { Link2, Unlink } from 'lucide-react';
import { Tip } from '@/components/ui/tooltip';
import PlaceholderText from '@/components/prompt/PlaceholderText';
import { BlueprintIcon, GroupIcon } from '@/lib/elementIcons';
import { labelPlaceholders } from '@/lib/placementLetters';
import type { FlatStatNode } from '@/lib/statGroupTree';
import type { LinkedStatRow } from '@/lib/statLinks';
import type { Placeholder } from '@/types';
import type { TreeRowSpec } from './SortableTree';
import { i18n } from '@/i18n/instance';

/** What a stat row's buttons do. Ids are the row's own; a link's row removes by the link's id. */
export interface StatRowActions {
  /** Turns a link into the entity's own stats. */
  onDetach?: (linkId: string) => void;
  onRemoveStat: (id: string) => void;
  onRemoveGroup: (id: string) => void;
  onDuplicate: (id: string) => void;
}

const collapseLabels = (): [string, string] => [
  i18n.t(($) => $.editor.statRowSpec.expandGroup),
  i18n.t(($) => $.editor.statRowSpec.collapseGroup),
];

/** One stat tree row: a stat, a group, the Blueprints group, or a row a link brings (`linked`).
 */
export function statRowSpec(
  node: FlatStatNode, select: (id: string) => void, linked: LinkedStatRow | undefined, placeholders: Placeholder[],
  actions: StatRowActions,
): TreeRowSpec {
  return baseStatRowSpec(node, select, linked, placeholders, actions);
}

function baseStatRowSpec(
  node: FlatStatNode, select: (id: string) => void, linked: LinkedStatRow | undefined, placeholders: Placeholder[],
  { onDetach, onRemoveStat, onRemoveGroup, onDuplicate }: StatRowActions,
): TreeRowSpec {
  const isGroup = node.kind === 'group';
  if (node.group?.system === 'blueprints') {
    return {
      lead: 'chevron',
      collapseLabels: collapseLabels(),
      icon: <BlueprintIcon className="h-4 w-4 shrink-0" aria-hidden />,
      label: <PlaceholderText text={node.group.name} placeholders={placeholders} />,
      labelClass: 'font-medium',
      removeTitle: i18n.t(($) => $.editor.statRowSpec.removeBlueprints),
      remove: () => onRemoveGroup(node.id),
    };
  }
  if (linked) {
    const row = linked;
    // A group link's row marks any override on the stats it brings.
    const overrides = row.kind === 'group' ? row.link.overrides : row.link.overrides?.[row.originalId];
    const name = (isGroup ? node.group?.name : node.leaf?.name) ?? '';
    const shared = {
      lead: isGroup ? 'chevron' : 'none',
      collapseLabels: collapseLabels(),
      label: <PlaceholderText text={name} placeholders={placeholders} />,
      labelClass: isGroup ? 'font-medium' : row.unbound ? 'text-muted-foreground' : undefined,
      overridden: overrides && Object.keys(overrides).length ? i18n.t(($) => $.editor.statRowSpec.modifiedForLink) : undefined,
    } satisfies Partial<TreeRowSpec>;
    // A linked group's subtree is the original's, so its rows are read here and edited there.
    if (!row.root) {
      const linkName = labelPlaceholders(row.link.originalName, placeholders);
      return {
        ...shared,
        icon: (
          <Tip tip={i18n.t(($) => $.editor.statRowSpec.partOfLinked, { name: linkName })} labelsChild={false}>
            <span className="shrink-0 px-0.5" aria-label={i18n.t(($) => $.editor.statRowSpec.linked)}><Link2 className="h-4 w-4 opacity-50" /></span>
          </Tip>
        ),
        fixed: true,
        removeTitle: i18n.t(($) => $.editor.statRowSpec.remove),
        removeBlocked: isGroup
          ? i18n.t(($) => $.editor.statRowSpec.detachToRemoveGroup, { name: linkName })
          : i18n.t(($) => $.editor.statRowSpec.detachToRemoveStat, { name: linkName }),
      };
    }
    const label = labelPlaceholders(name, placeholders);
    return {
      ...shared,
      icon: (
        <Tip tip={i18n.t(($) => $.editor.statRowSpec.linkedOpens, { name: label })} labelsChild={false}>
          <button
            type="button"
            aria-label={i18n.t(($) => $.editor.statRowSpec.open, { name: label })}
            onClick={(e) => { e.stopPropagation(); select(node.id); }}
            className="shrink-0 px-0.5"
          >
            <Link2 className="h-4 w-4" />
          </button>
        </Tip>
      ),
      actions: onDetach && !row.unbound
        ? [{ icon: <Unlink className="h-4 w-4" />, title: i18n.t(($) => $.editor.statRowSpec.detach), onClick: () => onDetach(row.link.id) }] : undefined,
      removeTitle: i18n.t(($) => $.editor.statRowSpec.removeLink),
      remove: () => onRemoveStat(row.link.id),
    };
  }
  return {
    // Only groups collapse; stats get no leading slot (matching the flat list layout).
    lead: isGroup ? 'chevron' : 'none',
    collapseLabels: collapseLabels(),
    icon: isGroup ? <GroupIcon className="h-4 w-4 shrink-0" /> : undefined,
    label: <PlaceholderText text={isGroup ? node.group?.name ?? '' : node.leaf?.name ?? ''} placeholders={placeholders} />,
    labelClass: isGroup ? 'font-medium' : undefined,
    remove: () => (isGroup ? onRemoveGroup(node.id) : onRemoveStat(node.id)),
    duplicate: () => onDuplicate(node.id),
  };
}
