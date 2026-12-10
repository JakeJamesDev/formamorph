import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { ListCollapse, TreeCollapse } from '@/components/treeCollapse';
import { ListEditor } from '@/components/ListEditor';
import { usePlaceholderStore } from '@/contexts/PlaceholderStoreContext';
import { usePlacementLetters } from '@/contexts/PlacementLettersContext';
import type { PlaceholderRowNode } from '@/lib/placeholderScopes';
import { placeholderRows } from '@/lib/placeholderTree';
import type { Placeholder } from '@/types';
import PlaceholderList from './PlaceholderList';
import { usePlaceholderDetail } from './PlaceholderDetail';
import { usePlaceholderListAdapter } from './usePlaceholderListAdapter';
import { usePlaceholderRowActions } from './usePlaceholderRowActions';

/**
 * A library item's placeholders on the List Editor, side by side: its tree, a flat search over its rows, and
 * the detail router's pane. Reads the modal's own store. `carriedBlueprints` are an entity card's blueprints,
 * which its copies open over read-only; a book passes none.
 */
const LibraryPlaceholdersEditor = ({ ownerName, carriedBlueprints, detailHeader, collapse }: {
  /** The item's name, which a copy reads as its owner's. */
  ownerName: string;
  carriedBlueprints?: readonly Placeholder[];
  detailHeader?: ReactNode;
  /** The modal's collapsed groups, which outlive this tab. */
  collapse?: TreeCollapse;
}) => {
  const { t } = useTranslation('editor');
  const { placeholders } = usePlaceholderStore();
  const letters = usePlacementLetters();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { detail, footer, fills } = usePlaceholderDetail({ selectedId, onSelect: setSelectedId, ownerName, carriedBlueprints });
  const { rowRules, dialog } = usePlaceholderRowActions({ selectedId, onSelect: setSelectedId });
  const nodes = useMemo(
    (): PlaceholderRowNode[] => placeholderRows(placeholders, placeholders).map((row) => ({ ...row, kind: 'placeholder', home: { kind: 'world' } })),
    [placeholders],
  );
  const parents = useMemo(() => [...new Set(nodes.flatMap((n) => (n.parentId === null ? [] : [n.parentId])))], [nodes]);
  const listAdapter = usePlaceholderListAdapter({
    nodes,
    lists: { placeholders },
    rowRules,
    names: { placeholders, letters },
    tree: <PlaceholderList selectedId={selectedId} onSelect={setSelectedId} collapse={collapse} />,
    detail,
    footer,
    fills,
    addLabel: t(($) => $.editor.libraryPlaceholdersEditor.addPlaceholder),
    onSelect: setSelectedId,
  });
  const listCollapse: ListCollapse | null = collapse ? { noun: 'placeholders', parents, rows: nodes, state: collapse } : null;
  const adapter = listCollapse ? { ...listAdapter, collapse: listCollapse } : listAdapter;
  return (
    <>
      <ListEditor adapter={adapter} layout="sideBySide" selectedId={selectedId} onSelect={setSelectedId} backLabel={t(($) => $.editor.libraryPlaceholdersEditor.placeholders)} detailHeader={detailHeader} />
      {dialog}
    </>
  );
};

export default LibraryPlaceholdersEditor;
