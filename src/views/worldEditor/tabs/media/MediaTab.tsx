import { memo, useCallback } from 'react';
import { useEditorListSearch, useEditorView, useEditorViewSetter } from '@/contexts/editorViewStore';
import { useEditorActions } from '@/contexts/editorActionsHost';
import { useEditorCommands } from '@/contexts/editorCommandsHost';
import { useDerivedWorld } from '@/contexts/authoredWorldStore';
import { EditorRowDeselectProvider } from '@/components/EditorRow';
import type { TargetAttribute } from '@/lib/surface/surfaceTargets';
import { openWorldBlock } from '@/lib/supporterCopy';
import { MediaListActions } from '@/managers/MediaHeader';
import {
  MediaBar, useNewLayeredImage, useWorldMediaDetail, useWorldMediaList, type MediaViewValues,
} from '@/managers/useWorldMediaEditor';
import { PublishMeterPart } from '../../benchParts';
import { useSelectTab } from '../useSelectTab';

const PUBLISH_METER = <PublishMeterPart />;

/** The values that choose what the gallery shows, as the store holds them. */
function useMediaView(): MediaViewValues {
  return {
    filter: useEditorView('mediaFilter'),
    grouping: useEditorView('mediaGrouping'),
    largestFirst: useEditorView('mediaLargestFirst'),
    search: useEditorListSearch(),
  };
}

export function MediaToolbarBody({ target }: { target?: TargetAttribute }) {
  const supporterCopy = useDerivedWorld('supporterCopy');
  const commands = useEditorCommands();
  return (
    <MediaBar
      extras={{ target }}
      view={useMediaView()}
      publishMeter={PUBLISH_METER}
      onGroupingChange={useEditorViewSetter('mediaGrouping')}
      onLargestFirstChange={useEditorViewSetter('mediaLargestFirst')}
      onFilterChange={useEditorViewSetter('mediaFilter')}
      optimize={{
        progress: useEditorView('optimizeProgress'),
        onRun: commands.optimizeImages,
        blocked: openWorldBlock(supporterCopy, 'optimizeImages'),
      }}
    />
  );
}
export const MediaToolbar = memo(MediaToolbarBody);

export function MediaListBody() {
  const selectedId = useEditorView('selection:media');
  const onSelect = useSelectTab('media');
  const list = useWorldMediaList({ selectedId, onSelect, view: useMediaView() });
  const back = useCallback(() => onSelect(null), [onSelect]);
  return <EditorRowDeselectProvider value={back}>{list}</EditorRowDeselectProvider>;
}
export const MediaList = memo(MediaListBody);

export function MediaDetailBody() {
  const { detail } = useWorldMediaDetail({
    selectedId: useEditorView('selection:media'),
    onSelect: useSelectTab('media'),
    view: useMediaView(),
    onGoTo: useEditorActions().goToMediaParent,
    emptyFrame: useEditorView('mediaEmptyFrame'),
    setEmptyFrame: useEditorViewSetter('mediaEmptyFrame'),
  });
  return <>{detail}</>;
}
export const MediaDetail = memo(MediaDetailBody);

/** Import Media and New Layered Image, under the list. */
export function MediaActionsBody() {
  const commands = useEditorCommands();
  return <MediaListActions onImport={commands.importMedia} onNewLayered={useNewLayeredImage(useSelectTab('media'))} />;
}
export const MediaActions = memo(MediaActionsBody);
