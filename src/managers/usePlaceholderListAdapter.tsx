import { useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import type { ListEditorAdapter } from '@/components/listEditorHooks';
import { usePlaceholderStore } from '@/contexts/PlaceholderStoreContext';
import type { ListSearchNames } from '@/lib/listSearch';
import type { PlaceholderHomesWorld } from '@/lib/placeholderHomes';
import { newPlaceholder } from '@/lib/placeholders';
import type { PlaceholderRowNode } from '@/lib/placeholderScopes';
import { placeholderSearchRows } from './placeholderSearchRows';
import type { PlaceholderRowRules } from './usePlaceholderRowActions';
import { cn } from '@/lib/utils';
import { Hint } from '@/components/ui/typography';

/**
 * The List Editor adapter for one owner's placeholder list: its tree, flat search rows without an owner
 * prefix, the router's detail and footer, and an add named from the search text. It holds every drawn row
 * and the bare id of each placeholder in it, so a shared row's link still opens its original.
 */
export function usePlaceholderListAdapter({ nodes, lists, rowRules, names, tree, detail, footer, fills, addLabel, onSelect, placeholder }: {
  nodes: readonly PlaceholderRowNode[];
  lists: PlaceholderHomesWorld;
  rowRules: (node: PlaceholderRowNode) => PlaceholderRowRules;
  names: ListSearchNames;
  tree: ReactNode;
  detail: ReactNode;
  footer: ReactNode;
  /** Whether `detail` is the tabbed panel, which scrolls inside itself. */
  fills: boolean;
  addLabel: string;
  onSelect: (id: string) => void;
  /** The list box's text: a host under the World Editor's header search reads "Filter …". */
  placeholder?: string;
}): ListEditorAdapter {
  const { t } = useTranslation('editor');
  const { addPlaceholder } = usePlaceholderStore();
  const heldIds = useMemo(() => new Set(nodes.flatMap((n) => [n.id, n.placeholder.id])), [nodes]);
  return {
    tree,
    rows: () => placeholderSearchRows(nodes, lists, rowRules, { withOwner: false }),
    names,
    noun: 'placeholders',
    detail: (id) => (
      <div className={cn('p-4 [--panel-gutter:theme(spacing.4)]', id && fills && 'flex min-h-0 flex-1 flex-col')}>
        {id ? detail : <Hint>{t(($) => $.editor.usePlaceholderListAdapter.selectHint)}</Hint>}
      </div>
    ),
    footer: () => footer,
    fills: (id) => !!id && fills,
    add: {
      label: addLabel,
      onAdd: (typed) => {
        const p = newPlaceholder(typed || i18n.t(($) => $.editor.editorFindBar.newPlaceholderName));
        addPlaceholder(p);
        onSelect(p.id);
      },
    },
    placeholder: placeholder ?? t(($) => $.editor.usePlaceholderListAdapter.searchOrAdd),
    holds: (id) => heldIds.has(id),
    // The tree draws its own empty hint.
    isEmpty: false,
    emptyHint: null,
  };
}
