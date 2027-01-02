/** The Media tab over its List Editor parts, with the host state the view holds for it. */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { act } from '@testing-library/react';
import type { ListEditorParts } from '@/components/listEditorHooks';
import type { ListSearch } from '@/components/listToolbarHooks';
import type { MediaFilter, MediaGrouping, MediaParent } from '@/lib/mediaIndex';
import type { MediaEmptyFrame } from '@/lib/mediaSelection';
import { MediaListActions, MediaPublishMeter, type OptimizeControl } from '@/managers/MediaHeader';
import { useImportMedia } from '@/managers/useImportMedia';
import { MediaBar, useNewLayeredImage, useWorldMediaDetail, useWorldMediaList } from '@/managers/useWorldMediaEditor';
import { renderListParts, type ListTabSelection } from '@/test/panelBench';
import type { EditorMode } from '@/lib/editorMode';
import type { World } from '@/types';

/** Every part of the tab over its own view values. */
function useComposedMediaTab({ selectedId, onSelect, search, onGoTo, publishMeter, optimize }: {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  search: ListSearch;
  onGoTo: (parent: MediaParent) => void;
  /** The header's Publish Size meter. */
  publishMeter: ReactNode;
  /** The Optimize Images run: its progress, and the click that starts it. */
  optimize: OptimizeControl;
}): ListEditorParts {
  const [filter, setFilter] = useState<MediaFilter>('all');
  const [grouping, setGrouping] = useState<MediaGrouping>('parent');
  const [largestFirst, setLargestFirst] = useState(false);
  const [emptyFrame, setEmptyFrame] = useState<MediaEmptyFrame | null>(null);
  const view = { filter, grouping, largestFirst, search };
  const importMedia = useImportMedia(onSelect);
  const newLayered = useNewLayeredImage(onSelect);
  const list = useWorldMediaList({ selectedId, onSelect, view });
  const { detail, held, fallback } = useWorldMediaDetail({ selectedId, onSelect, view, onGoTo, emptyFrame, setEmptyFrame });
  // An undo or a removal elsewhere can take the selected item away.
  const stale = !!selectedId && !held;
  useEffect(() => { if (stale) onSelect(fallback); }, [stale, fallback, onSelect]);
  const onBack = useCallback(() => onSelect(null), [onSelect]);
  return {
    search,
    toolbar: (className, extras) => (
      <MediaBar
        className={className}
        extras={extras}
        view={view}
        publishMeter={publishMeter}
        onGroupingChange={setGrouping}
        onLargestFirstChange={setLargestFirst}
        onFilterChange={setFilter}
        optimize={optimize}
      >
        {importMedia.input}
        {importMedia.dialog}
      </MediaBar>
    ),
    list,
    detail,
    footer: undefined,
    listActions: <MediaListActions onImport={importMedia.open} onNewLayered={newLayered} />,
    fills: false,
    ownsSlot: false,
    showDetail: held,
    onBack,
  };
}

// Go to and the Publish Size measure belong to the view, so this host leaves them idle.
const useMediaTab = ({ selectedId, onSelect, search }: ListTabSelection) => ({
  parts: useComposedMediaTab({
    selectedId, onSelect, search, onGoTo: () => {}, publishMeter: <MediaPublishMeter bytes={null} />, optimize: { progress: null, onRun: () => {} },
  }),
});

let latest: ReturnType<typeof renderListParts> | undefined;

export const renderMediaTab = (world: World, mode: EditorMode) => {
  latest = renderListParts(world, mode, useMediaTab);
  return latest;
};

/** One step back through the history's moves, as the undo chord takes it. */
export const undoMediaEdit = () => act(async () => { latest!.history().undo(); });
