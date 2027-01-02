import { memo, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useDerivedWorld, useReadWorld, useWorldActions } from '@/contexts/authoredWorldStore';
import { useWorldHistoryMoves } from '@/contexts/worldRecorder';
import { useEditorView, useEditorViewSetter } from '@/contexts/editorViewStore';
import { useRegisterEditorCommands } from '@/contexts/editorCommandsHost';
import { useDownscalePrompt } from '@/lib/useDownscalePrompt';
import { openWorldBlock } from '@/lib/supporterCopy';
import { APP_VERSION } from '@/lib/version';
import type { World } from '@/types';
import { useImportMedia } from '@/managers/useImportMedia';
import { useSelectTab } from '../useSelectTab';

/** The Media tab's work that outlives the tab. Each part is always mounted. */

/** Import Media: the file picker, and the run that reads and places the files. */
export function ImportMediaRunBody() {
  const { open, input, dialog } = useImportMedia(useSelectTab('media'));
  useRegisterEditorCommands({ importMedia: open });
  // The downscale question waits for the Media tab; the run waits with it.
  return <>{input}{useEditorView('activeTab') === 'media' && dialog}</>;
}
export const ImportMediaRun = memo(ImportMediaRunBody);

/** Optimize Images over the whole world, and its choice dialog. */
export function OptimizeImagesRunBody() {
  const { t } = useTranslation('editor');
  const worldId = useDerivedWorld('worldId');
  const supporterCopy = useDerivedWorld('supporterCopy');
  const readWorld = useReadWorld();
  const { updateWorldOverview, setEntities, setLocations, setDictionaries, setItems, setBodies } = useWorldActions();
  const historyMoves = useWorldHistoryMoves();
  const setProgress = useEditorViewSetter('optimizeProgress');
  const { promptWorld, dialog } = useDownscalePrompt();
  // Apply a downscaled world back to the editor's state (marks dirty for the user to Save).
  const applyDownscaled = (w: World) => {
    updateWorldOverview({
      thumbnail: w.worldOverview.thumbnail,
      ...(w.worldOverview.mediaList ? { mediaList: w.worldOverview.mediaList } : {}),
      ...(w.worldOverview.mapBackground ? { mapBackground: w.worldOverview.mapBackground } : {}),
    });
    setEntities(w.entities);
    setLocations(w.locations);
    setDictionaries(w.dictionaries);
    if (w.items) setItems(w.items);
    if (w.bodies) setBodies(w.bodies);
  };
  // Cancels an in-flight optimize when the editor closes: without it the orphaned run keeps the shared encode
  // worker busy for the whole world and then writes its stale click-time snapshot back into GameDataContext,
  // clobbering any edits made after re-entering.
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => () => abortRef.current?.abort(), []);
  const optimizeImages = async () => {
    if (openWorldBlock(supporterCopy, 'optimizeImages')) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setProgress('scanning');
    try {
      const w = await promptWorld(
        // Assemble the editor's live world for an image scan/downscale (id/version unused by the scan).
        { id: worldId ?? '', version: APP_VERSION, ...readWorld() },
        (done, total) => setProgress({ done, total }),
        controller.signal,
      );
      // Never apply after an abort — the editor is gone or the run is stale.
      if (w && !controller.signal.aborted) await historyMoves.batch(t(($) => $.editor.worldEditor.optimizeImages), () => applyDownscaled(w));
    } finally {
      abortRef.current = null;
      setProgress(null);
    }
  };
  useRegisterEditorCommands({ optimizeImages: () => { void optimizeImages(); } });
  return <>{dialog}</>;
}
export const OptimizeImagesRun = memo(OptimizeImagesRunBody);
