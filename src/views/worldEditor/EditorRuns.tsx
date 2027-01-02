import { memo, useCallback, useEffect, useLayoutEffect, useState, type MutableRefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { useDerivedWorld, useReadWorld, useWorldActions } from '@/contexts/authoredWorldStore';
import { useWorldHistoryMoves } from '@/contexts/worldRecorder';
import { useEditorView, useEditorViewStore } from '@/contexts/editorViewStore';
import { useEditorActions } from '@/contexts/editorActionsHost';
import { useEditorCommands, useRegisterEditorCommands } from '@/contexts/editorCommandsHost';
import { useSettings } from '@/contexts/SettingsContext';
import { useSaveStatus } from '@/components/editor/useSaveStatus';
import { useAutoSave } from '@/components/editor/useAutoSave';
import { ChangedElsewhereDialog } from '@/components/editor/ChangedElsewhereDialog';
import { UnsavedChangesDialog } from '@/components/UnsavedChangesDialog';
import { useMountedRef } from '@/lib/useMountedRef';
import { useDownscalePrompt } from '@/lib/useDownscalePrompt';
import { useWorldExport } from '@/lib/useWorldExport';
import { useTouring } from '@/lib/authoringTour/progress';
import { useLeavePrompt } from '@/hooks/useLeavePrompt';
import { useBackStop } from '@/hooks/useBackStop';
import { toastError } from '@/lib/linkToast';
import { toastSaveFailure } from '@/lib/saveFailureToast';
import { openWorldBlock } from '@/lib/supporterCopy';
import { APP_VERSION } from '@/lib/version';
import type { World } from '@/types';
import type { EditorExit } from '../WorldEditor';
import type { EditorRefs } from './editorParts';

/** The editor's work that has no face of its own, and the dialogs it owns. Each part is always mounted. */

/** Saves the world by hand and on its own, and publishes the Save face. */
export function AutoSaveRunBody() {
  const worldId = useDerivedWorld('worldId');
  const isWorldDirty = useDerivedWorld('isWorldDirty');
  const isWorldStored = useDerivedWorld('isWorldStored');
  const worldChangedElsewhere = useDerivedWorld('worldChangedElsewhere');
  const supporterCopy = useDerivedWorld('supporterCopy');
  const { saveWorld: saveWorldCtx, discardChanges } = useWorldActions();
  const store = useEditorViewStore();
  const commands = useEditorCommands();
  const { editorAutoSave, editorAutoSaveIdleSeconds } = useSettings();
  const touring = useTouring(worldId);
  const exportWorldBlock = openWorldBlock(supporterCopy, 'exportWorld');
  // The Save face walks every save through its states, the tour's and autosaves included.
  const saveStatus = useSaveStatus(isWorldDirty);
  const runSave = (markSaved: boolean) => saveStatus.track(async () => {
    const result = await saveWorldCtx({ markSaved });
    if (result.ok) {
      // The links made this session are now on disk, so they stop reading as pending.
      commands.clearPendingLinks();
    } else {
      void toastSaveFailure(result.error, result.world, exportWorldBlock);
    }
    return result.ok;
  });
  const historyMoves = useWorldHistoryMoves();
  const { onChange: onWorldChange } = historyMoves;
  const { edited: saveFaceEdited } = saveStatus;
  useEffect(() => onWorldChange(saveFaceEdited), [onWorldChange, saveFaceEdited]);
  // The tour saves on every Next itself. A save or delete in another tab holds autosave until the author answers.
  const autoSave = useAutoSave({
    enabled: editorAutoSave && !touring && !worldChangedElsewhere,
    idleMs: editorAutoSaveIdleSeconds * 1000,
    worldId,
    stored: isWorldStored,
    dirty: isWorldDirty,
    onChange: historyMoves.onChange,
    save: () => runSave(false),
  });
  const saveWorld = () => autoSave.manual(() => runSave(true));
  // The managers write edits straight into the store as you type, so leaving has to actively roll them
  // back — closing alone would keep them live for the next time this world is opened. The links made
  // this session roll back with them; the library items they named stay. A running save finishes first, so
  // the rollback reaches the world it wrote and the store still matches disk when the editor closes.
  const discardAfterSaves = (then: () => void) => autoSave.afterSaves(() => {
    discardChanges();
    commands.clearPendingLinks();
    then();
  });
  useRegisterEditorCommands({ save: saveWorld, discard: discardAfterSaves, afterSavesRender: autoSave.afterSavesRender });
  const { status } = saveStatus;
  const { autoSaved } = autoSave;
  useLayoutEffect(() => { store.set('saveStatus', status); }, [store, status]);
  useLayoutEffect(() => { store.set('autoSaved', autoSaved); }, [store, autoSaved]);
  // The listener reads the latest render's save and dirty flag without re-subscribing every render.
  const [shortcut] = useState(() => ({ run: () => {} }));
  // Failed retries like a click, even after an undo leaves the world clean.
  shortcut.run = () => { if (isWorldDirty || status === 'failed') void saveWorld(); };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's') return;
      // Always: a clean world must not fall through to the browser's Save Page dialog.
      event.preventDefault();
      if (!event.repeat) shortcut.run();
    };
    // Capture, like the find shortcut: Lexical fields stop keydown from bubbling.
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [shortcut]);
  return null;
}
export const AutoSaveRun = memo(AutoSaveRunBody);

/** Export World and its dialogs. */
export function WorldExportDialogsBody() {
  const worldId = useDerivedWorld('worldId');
  const supporterCopy = useDerivedWorld('supporterCopy');
  const readWorld = useReadWorld();
  const exportWorldBlock = openWorldBlock(supporterCopy, 'exportWorld');
  const { promptWorld, dialog: downscaleDialog } = useDownscalePrompt();
  const { exportWorld, dialog: worldExportDialog } = useWorldExport(promptWorld);
  useRegisterEditorCommands({
    exportWorld: () => {
      if (exportWorldBlock) return;
      const world: World = { id: worldId ?? '', version: APP_VERSION, ...readWorld() };
      exportWorld(world);
    },
  });
  return <>{worldExportDialog}{downscaleDialog}</>;
}
export const WorldExportDialogs = memo(WorldExportDialogsBody);

/** The unsaved-changes prompt. The prompt's state stays here, so opening it redraws only this part. */
export function ExitPromptBody({ onClose }: { onClose: () => void }) {
  const worldChangedElsewhere = useDerivedWorld('worldChangedElsewhere');
  const commands = useEditorCommands();
  const autoSaved = useEditorView('autoSaved');
  const [open, setOpen] = useState(false);
  // What follows once the edits are settled: closing the editor, or a tour on a new world.
  const [afterLeave] = useState(() => ({ run: onClose }));
  const promptLeave = useCallback((then: () => void) => {
    afterLeave.run = then;
    setOpen(true);
  }, [afterLeave]);
  useRegisterEditorCommands({ promptLeave });
  // The two-tab dialog replaces the prompt, in the render it opens in: after its answer, the question is stale.
  if (worldChangedElsewhere && open) setOpen(false);
  return (
    <UnsavedChangesDialog
      open={open}
      onOpenChange={setOpen}
      autoSaved={autoSaved}
      onSave={async () => { if (await commands.save()) afterLeave.run(); }}
      onExit={() => commands.discard(() => afterLeave.run())}
    />
  );
}
export const ExitPrompt = memo(ExitPromptBody);

/** After a save or delete in another tab: reload, keep this copy, or leave. */
export function ChangedElsewhereBody({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('editor');
  const worldChangedElsewhere = useDerivedWorld('worldChangedElsewhere');
  const { reloadWorld, keepWorldCopy } = useWorldActions();
  const commands = useEditorCommands();
  const mounted = useMountedRef();
  // The load starts History over; this visit's links go with the copy they were made in.
  const reloadSavedElsewhere = () => {
    reloadWorld().then((loaded) => {
      if (loaded && mounted.current) commands.clearPendingLinks();
    }, (error: unknown) => { toastError(error, { headline: t(($) => $.editor.worldEditor.reloadFailed) }); });
  };
  // After a delete elsewhere, Keep Mine saves this copy back, and Close leaves as Exit Without Saving does.
  const props = worldChangedElsewhere === 'deleted'
    ? { onLeave: () => commands.discard(onClose), onKeepMine: () => { void commands.save(); } }
    : { onLeave: reloadSavedElsewhere, onKeepMine: keepWorldCopy };
  return <ChangedElsewhereDialog change={worldChangedElsewhere} {...props} />;
}
export const ChangedElsewhere = memo(ChangedElsewhereBody);

/** Leaving the editor: the browser's prompt, the back button, and the host's leave and exit steps. */
export function LeaveRunBody({ leaveRef, exitRef, editorRoot }: {
  leaveRef?: MutableRefObject<((then: () => void) => void) | null>;
  exitRef?: MutableRefObject<EditorExit | null>;
  editorRoot: EditorRefs['root'];
}) {
  const isWorldDirty = useDerivedWorld('isWorldDirty');
  const actions = useEditorActions();
  const commands = useEditorCommands();
  const autoSaved = useEditorView('autoSaved');
  useLeavePrompt(isWorldDirty);
  const { leaveWorld, requestClose } = actions;
  useEffect(() => {
    if (!leaveRef) return;
    leaveRef.current = leaveWorld;
    return () => { leaveRef.current = null; };
  }, [leaveRef, leaveWorld]);
  // Leaving asks about unsaved edits first. The dialog around the editor refuses Escape so nothing bypasses
  // that prompt; the Android back button reaches this step instead.
  useBackStop(requestClose, editorRoot);
  useEffect(() => {
    if (!exitRef) return;
    exitRef.current = {
      save: commands.save, discard: commands.discard, afterSavesRender: commands.afterSavesRender, autoSaved,
    };
    return () => { exitRef.current = null; };
  }, [exitRef, commands, autoSaved]);
  return null;
}
export const LeaveRun = memo(LeaveRunBody);
