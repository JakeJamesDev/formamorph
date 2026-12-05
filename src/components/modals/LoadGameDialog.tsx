import { randomUUID } from "@/lib/uuid";
import { downloadBlob } from "@/lib/downloadBlob";
import { toastError } from "@/lib/linkToast";
import { useMountedRef } from "@/lib/useMountedRef";
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2, GripVertical, Folder, FolderOpen, ChevronLeft } from "lucide-react";
import { ActionIcon } from "@/lib/actionIcons";
import { type DragEndEvent } from '@dnd-kit/core';
import { useSortable, verticalListSortingStrategy, arrayMove } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { EditorDndContext, StableSortableContext } from '@/components/dnd/EditorDndContext';
import { ConfirmDialog } from '../ConfirmDialog';
import {
  getAllSaveRecords, deleteSaveRecord, putSaveRecord, copySaveRecord, migrateLegacySaves, getOrder, setOrder,
} from './dbUtils';
import { serializeJsonBlob, terminateWorker as terminateExportWorker } from '../../lib/jsonFileWorkerUtils';
import { APP_VERSION, isSaveEnvelope, migrateSave } from '../../lib/version';
import { assertReadable, lockedFormat, stampContent } from '@/lib/contentFormat';
import { withoutStamp } from '@/lib/contentStamp';
import { writtenCause } from '@/lib/writtenImportError';
import { useClosingSnapshot } from "@/lib/useClosingSnapshot";
import { filesFrom, importReportToast, storageCause, type SkippedImport } from "@/lib/importFiles";
import WorldStorageService from '../../services/WorldStorageService';
import {
  formatSaveTimestamp, groupSaves, mergeOrder, mergeVisibleSaveOrder, folderRefFor, FOLDER_ORDER_KEY,
  rebindOrphanedSaves, resolveWorldId, uniqueNameToId,
  type SaveMeta, type SaveFolder, type WorldRef,
} from '../../lib/saveOrdering';
import type { SaveRecord, SupporterCopyMarker } from "@/types";
import { supporterCopyBlock } from "@/lib/supporterCopy";
import { Tip } from "@/components/ui/tooltip";
import { Meta } from "@/components/ui/typography";
import { targetAttribute } from '@/lib/surface/surfaceTargets';
import { SaveList, type SaveListItem } from './SaveList';

/** SaveMeta enriched with the raw record + display bits, so the row can render and export without a re-read. */
export interface SaveRow extends SaveMeta, SaveListItem {
  gameTime: number;
  isAutosave?: boolean;
  record: SaveRecord;
}

const recordToRow = (r: SaveRecord): SaveRow => ({
  id: r.id,
  name: r.name,
  worldId: r.worldId,
  worldName: r.currentState?.worldName ?? null,
  timestamp: r.currentState?.timestamp ? Date.parse(r.currentState.timestamp) : 0,
  gameTime: r.currentState?.gameTime ?? 0,
  isAutosave: r.isAutosave,
  lockedFormat: lockedFormat('save', r),
  record: r,
});

// --- One folder row ------------------------------------------------------------------------------

function FolderRowBody({ folder, pinned }: { folder: SaveFolder; pinned: boolean }) {
  const { t } = useTranslation('game');
  const count = folder.saves.length;
  return (
    <>
      <Folder className="h-4 w-4 shrink-0 text-muted-foreground" />
      <div className="flex-1 min-w-0">
        <div className="break-words font-medium">
          {folder.worldName}{pinned && <Meta className="ml-2">{t(($) => $.game.loadGame.currentWorld)}</Meta>}
        </div>
        <div className="text-meta opacity-70">
          {folder.lastPlayed > 0
            ? t(($) => $.game.loadGame.folderSavesLastPlayed, { count, date: formatSaveTimestamp(folder.lastPlayed) })
            : t(($) => $.game.loadGame.folderSaves, { count })}
        </div>
      </div>
    </>
  );
}

/** The current world's folder: always first, not draggable (no handle). */
function PinnedFolderRow({ folder, onOpen }: { folder: SaveFolder; onOpen: (f: SaveFolder) => void }) {
  return (
    <div
      role="button"
      tabIndex={0}
      className="flex items-center gap-2 w-full rounded-md border border-input bg-background px-3 py-2 text-left text-label cursor-pointer transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      onClick={() => onOpen(folder)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(folder); } }}
    >
      <FolderRowBody folder={folder} pinned />
    </div>
  );
}

function SortableFolderRow({ folder, onOpen }: { folder: SaveFolder; onOpen: (f: SaveFolder) => void }) {
  const { t } = useTranslation('game');
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: folder.key });
  // Translate only (not Transform): a sortable's transform includes a scale to morph the dragged row to the
  // target slot's size, which visibly resizes it when rows differ in height. Translation keeps its own size.
  const style = { transform: CSS.Translate.toString(transform), transition, opacity: isDragging ? 0.5 : 1, zIndex: isDragging ? 1 : undefined };
  return (
    <div
      ref={setNodeRef}
      style={style}
      className="flex items-center gap-1 w-full rounded-md border border-input bg-background pr-3 text-left text-label transition-colors hover:bg-accent hover:text-accent-foreground"
    >
      <Tip tip={t(($) => $.game.loadGame.dragToReorder)}>
        <span
          {...attributes}
          {...listeners}
          className="cursor-grab touch-none px-1 py-2 text-muted-foreground shrink-0 self-stretch flex items-center"
        >
          <GripVertical className="h-4 w-4" />
        </span>
      </Tip>
      <div
        role="button"
        tabIndex={0}
        className="flex items-center gap-2 flex-1 min-w-0 py-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
        onClick={() => onOpen(folder)}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(folder); } }}
      >
        <FolderRowBody folder={folder} pinned={false} />
      </div>
    </div>
  );
}

/**
 * The Load Game dialog: per-world save folders with a root/folder breadcrumb, drag-reorder, import, and
 * per-save export/delete. Shared by the in-game menu and the main menu.
 *
 * - `current` set (in-game): that world's folder is pinned first; loading another *installed* world confirms
 *   and switches; loading an *uninstalled* world's save warns and loads in place (`onLoad` with no worldId).
 * - `current` omitted (main menu — no world loaded): root lists every world with saves; loading an installed
 *   world's save cold-starts it (`onLoad` with its worldId, no confirm); an uninstalled world is blocked.
 */
export function LoadGameDialog({ open, onOpenChange, current, onLoad, title, icon, onPickSave, topSlot }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  current?: { id: string; name: string };
  onLoad: (saveId: string, targetWorldId?: string) => Promise<unknown> | void;
  /** Dialog title; defaults to "Load Game". */
  title?: string;
  /** Icon beside the title, matching the menu item that opened this; defaults to the Load Game folder. */
  icon?: React.ReactNode;
  /** Pick mode (Save dialog): clicking a save row calls this with the row instead of loading it, and the
   *  cross-world/blocked-load confirms never fire. */
  onPickSave?: (row: SaveRow) => void;
  /** Extra content rendered at the top of the body — used by the Save dialog for its name input + Save button. */
  topSlot?: React.ReactNode;
}) {
  const { t } = useTranslation('game');
  const coldStart = !current;

  const [records, setRecords] = React.useState<SaveRecord[]>([]);
  const [worlds, setWorlds] = React.useState<WorldRef[]>([]);
  // The stored worlds that are Supporter Copies, whose saves can't be exported.
  const [supporterCopies, setSupporterCopies] = React.useState<ReadonlyMap<string, SupporterCopyMarker>>(new Map());
  const [folderOrder, setFolderOrder] = React.useState<string[]>([]);
  const [saveOrderByKey, setSaveOrderByKey] = React.useState<Record<string, string[]>>({});
  const [activeKey, setActiveKey] = React.useState<string>(current ? current.id : '');

  const [isLoading, setIsLoading] = React.useState(false);
  const [loadingMessage, setLoadingMessage] = React.useState('');
  const [isExporting, setIsExporting] = React.useState(false);
  const [exportingSaveName, setExportingSaveName] = React.useState('');
  const [pendingDelete, setPendingDelete] = React.useState<SaveRow | null>(null);
  // In-game cross-world confirm. `targetWorldId` set ⇒ installed world, we'll switch; absent ⇒ warn + load in place.
  const [pendingLoad, setPendingLoad] = React.useState<{ row: SaveRow; targetWorldId?: string } | null>(null);
  const [blockedLoad, setBlockedLoad] = React.useState<SaveRow | null>(null); // cold-start orphan (world not installed)

  const mountedRef = useMountedRef();
  React.useEffect(() => () => { terminateExportWorker(); }, []);

  const loadData = React.useCallback(async () => {
    try {
      // One-time: fold any ancient localStorage saves into the legacy store first.
      const staleKeys: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith('FORMAMORPH_save_')) {
          try {
            const data = JSON.parse(localStorage.getItem(key) || 'null');
            const name = key.replace('FORMAMORPH_save_', '');
            await putSaveRecord({ ...(data as object), id: randomUUID(), name } as SaveRecord);
            staleKeys.push(key);
          } catch (error) {
            console.error('Error migrating save:', error);
          }
        }
      }
      staleKeys.forEach(key => localStorage.removeItem(key));

      const worldMeta = await WorldStorageService.getWorldMetadata();
      const worldRefs: WorldRef[] = worldMeta.map(w => ({ id: String(w.id), name: w.name }));
      setSupporterCopies(new Map(worldMeta.flatMap(w => (w.supporterCopy ? [[String(w.id), w.supporterCopy] as const] : []))));
      const nameToId = uniqueNameToId(worldRefs);
      await migrateLegacySaves(name => nameToId.get(name ?? ''));

      const all = await getAllSaveRecords();
      // A save moved between devices names its world's old id; rebind it to the world installed here.
      for (const rebound of rebindOrphanedSaves(all, worldRefs)) {
        try {
          await copySaveRecord(rebound);
          all[all.findIndex(r => r.id === rebound.id)] = rebound;
        } catch (error) {
          console.error('Error rebinding save:', rebound.id, error);
        }
      }
      setWorlds(worldRefs);
      setRecords(all);
      setFolderOrder(await getOrder(FOLDER_ORDER_KEY));
    } catch (error) {
      console.error('Error loading saves:', error);
      setRecords([]);
    }
  }, []);

  // (Re)load whenever the dialog opens; reset the view (current world's folder in-game, else root).
  React.useEffect(() => {
    if (open) { void loadData(); setActiveKey(current ? current.id : ''); }
  }, [open, current, loadData]);

  // Lazily load a folder's persisted save order the first time it's viewed (drag persists it; this reads it back).
  React.useEffect(() => {
    if (!activeKey || saveOrderByKey[activeKey] !== undefined) return;
    let cancelled = false;
    void getOrder(activeKey).then((ids) => {
      if (!cancelled) setSaveOrderByKey((prev) => (prev[activeKey] !== undefined ? prev : { ...prev, [activeKey]: ids }));
    });
    return () => { cancelled = true; };
  }, [activeKey, saveOrderByKey]);

  const nameToId = React.useMemo(() => uniqueNameToId(worlds), [worlds]);
  const idToName = React.useMemo(() => new Map(worlds.map(w => [w.id, w.name])), [worlds]);

  const folders = React.useMemo(() => groupSaves(records.map(recordToRow), worlds, current), [records, worlds, current]);
  const currentFolder = current ? folders.find(f => f.key === current.id) : undefined;
  const listFolders = React.useMemo(
    () => mergeOrder(folders.filter(f => f.saves.length > 0 && (!current || f.key !== current.id)), f => f.key, f => f.lastPlayed, folderOrder),
    [folders, current, folderOrder],
  );
  const activeFolder = folders.find(f => f.key === activeKey);
  const activeSaves = React.useMemo(
    () => (activeFolder ? mergeOrder(activeFolder.saves as SaveRow[], s => s.id, s => s.timestamp, saveOrderByKey[activeFolder.key] ?? []) : []),
    [activeFolder, saveOrderByKey],
  );

  const atRoot = activeKey === '';
  // In pick mode (the Save dialog) hide the autosave slot — it can't be manually overwritten.
  const shownSaves = onPickSave ? activeSaves.filter((s) => !s.isAutosave) : activeSaves;

  const doLoad = async (row: SaveRow, targetWorldId?: string) => {
    if (isLoading) return;
    try {
      setIsLoading(true);
      setLoadingMessage(t(($) => $.game.loadGame.loading));
      await new Promise(resolve => setTimeout(resolve, 100));
      await onLoad(row.id, targetWorldId);
      onOpenChange(false);
    } catch (error) {
      console.error('Error loading game:', error);
      toastError(error, { headline: t(($) => $.game.loadGame.loadFailed) });
    } finally {
      if (mountedRef.current) {
        setIsLoading(false);
        setLoadingMessage('');
      }
    }
  };

  const requestLoad = (row: SaveRow) => {
    const ref = folderRefFor(row, nameToId, idToName);
    if (current && ref.key === current.id) { void doLoad(row); return; } // same current world → load directly
    const installedId = ref.worldId && worlds.some(w => w.id === ref.worldId) ? ref.worldId : undefined;
    if (coldStart) {
      // No current world to fall back into: an installed world cold-starts; an orphan can't be loaded.
      if (installedId) void doLoad(row, installedId);
      else setBlockedLoad(row);
    } else {
      // In-game: installed → switch confirm; orphan (no installedId) → warn + load in place.
      setPendingLoad({ row, targetWorldId: installedId });
    }
  };

  const exportBlockOf = (row: SaveRow): string | null => {
    // The save's own stamp holds after its world is removed; the world lookup covers a save written before it.
    const { worldId } = folderRefFor(row, nameToId, idToName);
    const supporterCopy = row.record.supporterCopy ?? (worldId ? supporterCopies.get(worldId) : undefined);
    return supporterCopyBlock({ supporterCopy }, 'exportSave');
  };

  const doExport = async (row: SaveRow) => {
    if (exportBlockOf(row)) return;
    try {
      setIsExporting(true);
      setExportingSaveName(row.name);
      setLoadingMessage(t(($) => $.game.loadGame.preparingExport, { name: row.name }));
      // Strip device-local fields from the export: the record id and the autosave marker (an exported
      // autosave re-imports as an ordinary manual save).
      const { id: _id, isAutosave: _auto, supporterCopy: _marker, ...fileData } = row.record;
      // A locked save keeps the format it needs: this app's detector cannot see a newer shape.
      const stamped = stampContent('save', fileData);
      const blob = await serializeJsonBlob(row.lockedFormat === undefined ? stamped : { ...stamped, format: row.lockedFormat }, 2);
      downloadBlob(blob, `${fileData.name || t(($) => $.game.loadGame.exportFileName)}.json`);
    } catch (error) {
      console.error('Error exporting save:', error);
      toastError(error, { headline: t(($) => $.game.loadGame.exportFailed) });
    } finally {
      if (mountedRef.current) {
        setIsExporting(false);
        setExportingSaveName('');
        setLoadingMessage('');
      }
    }
  };

  const doDelete = async (row: SaveRow) => {
    try {
      await deleteSaveRecord(row.id);
      if (mountedRef.current) setRecords(prev => prev.filter(r => r.id !== row.id));
    } catch (error) {
      console.error('Error deleting save:', error);
      toastError(error, { headline: t(($) => $.game.loadGame.deleteFailed) });
    }
  };

  const handleFolderDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const keys = listFolders.map(f => f.key);
    const from = keys.indexOf(String(active.id));
    const to = keys.indexOf(String(over.id));
    if (from < 0 || to < 0) return;
    const next = arrayMove(keys, from, to);
    setFolderOrder(next);
    void setOrder(FOLDER_ORDER_KEY, next);
  };

  const handleImport = async (files: File[]) => {
    // eslint-disable-next-line i18next/no-literal-string -- the import helpers put this noun in their own sentences; it moves with them (catalog-move ticket 04)
    const saveNoun = { one: 'save', many: 'saves' };
    let ok = 0;
    const skipped: SkippedImport[] = [];
    let lastKey: string | null = null;
    for (const file of files) {
      try {
        let text: string;
        try { text = await file.text(); }
        catch (error) {
          console.error('Error reading save:', file.name, error);
          skipped.push({ fileName: file.name, cause: t(($) => $.game.loadGame.cannotReadFile), error });
          continue;
        }
        let parsed: SaveRecord & { version?: string | number };
        // A parsed file is untyped JSON; isSaveEnvelope narrows it before migrateSave reads it.
        try { parsed = withoutStamp(assertReadable('save', JSON.parse(text))) as unknown as SaveRecord; }
        catch (error) {
          console.error('Error reading save:', file.name, error);
          skipped.push({ fileName: file.name, cause: writtenCause(error, t(($) => $.game.loadGame.invalidSaveFile)), error });
          continue;
        }
        // migrateSave is idempotent; it also hoists the canonical history + strips snapshot copies for
        // string-version saves, so run it for every envelope, not just numeric-legacy ones. The record is built
        // from its result, so the fields it drops stay dropped.
        const save = isSaveEnvelope(parsed)
          ? { ...migrateSave(parsed), name: parsed.name, version: APP_VERSION }
          : parsed;
        const worldName = save.currentState?.worldName ?? null;
        const record: SaveRecord = {
          ...save,
          id: randomUUID(),
          name: save.name ?? t(($) => $.game.loadGame.importedSaveName),
          worldId: resolveWorldId({ worldId: save.worldId, worldName }, nameToId, idToName) ?? save.worldId,
          isAutosave: undefined, // an imported save is always a manual one, never the auto slot
        };
        try { await putSaveRecord(record); }
        catch (error) {
          console.error('Error storing save:', file.name, error);
          skipped.push({ fileName: file.name, cause: storageCause(error, saveNoun), error });
          continue;
        }
        lastKey = folderRefFor(recordToRow(record), nameToId, idToName).key;
        ok++;
      } catch (error) {
        console.error('Error uploading save:', file.name, error);
        skipped.push({ fileName: file.name, cause: t(($) => $.game.loadGame.invalidSaveFile), error });
      }
    }
    if (ok) { await loadData(); if (lastKey) setActiveKey(lastKey); }
    if (ok || skipped.length) importReportToast(ok, skipped, saveNoun);
  };

  const busy = isLoading || isExporting;
  const rootEmpty = atRoot && !currentFolder && listFolders.length === 0;
  // Hold the blocked save's world name while its "not installed" dialog fades out (blockedLoad nulls on close).
  const shownBlocked = useClosingSnapshot(!!blockedLoad, blockedLoad);
  const pendingWorld = pendingLoad?.row.worldName;
  const currentName = current?.name ?? '';
  let pendingLoadDescription: string;
  if (pendingLoad?.targetWorldId) {
    pendingLoadDescription = pendingWorld != null
      ? t(($) => $.game.loadGame.switchWorlds, { world: pendingWorld })
      : t(($) => $.game.loadGame.switchWorldsUnnamed);
  } else {
    pendingLoadDescription = pendingWorld != null
      ? t(($) => $.game.loadGame.otherWorld, { world: pendingWorld, current: currentName })
      : t(($) => $.game.loadGame.otherWorldUnnamed, { current: currentName });
  }
  const blockedWorld = shownBlocked?.worldName;

  return (
    <>
      {/* In-game cross-world confirm. Installed world → switch; uninstalled → warn it loads in place. */}
      <ConfirmDialog
        open={!!pendingLoad}
        onOpenChange={(o) => { if (!o) setPendingLoad(null); }}
        title={pendingLoad?.targetWorldId ? t(($) => $.game.loadGame.switchWorldsTitle) : t(($) => $.game.loadGame.otherWorldTitle)}
        description={pendingLoadDescription}
        onConfirm={() => { const p = pendingLoad; setPendingLoad(null); if (p) void doLoad(p.row, p.targetWorldId); }}
      />

      {/* Cold-start block: the save's world isn't installed, so there's nothing to load it into. */}
      <Dialog open={!!blockedLoad} onOpenChange={(o) => { if (!o) setBlockedLoad(null); }}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>{t(($) => $.game.loadGame.worldNotInstalledTitle)}</DialogTitle>
          </DialogHeader>
          <DialogDescription className="py-2">
            {blockedWorld != null
              ? t(($) => $.game.loadGame.worldNotInstalled, { world: blockedWorld })
              : t(($) => $.game.loadGame.worldNotInstalledUnnamed)}
          </DialogDescription>
          <DialogFooter>
            <Button onClick={() => setBlockedLoad(null)}>{t(($) => $.game.loadGame.ok)}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirm */}
      <ConfirmDialog
        open={!!pendingDelete}
        onOpenChange={(o) => { if (!o) setPendingDelete(null); }}
        title={t(($) => $.game.loadGame.deleteSaveTitle)}
        description={t(($) => $.game.loadGame.deleteConfirm, { name: pendingDelete?.name ?? '' })}
        onConfirm={() => { const row = pendingDelete; setPendingDelete(null); if (row) void doDelete(row); }}
      />

      <Dialog open={open} onOpenChange={onOpenChange}>
        {/* Pick mode is the Save dialog, which has no surface id. */}
        <DialogContent surface={onPickSave ? undefined : 'menu'} className="sm:max-w-[560px] max-h-[90dvh] flex flex-col">
          <DialogHeader className="flex-shrink-0">
            <DialogTitle className="flex items-center gap-2">
              {icon ?? <FolderOpen className="h-4 w-4" />} {title ?? t(($) => $.game.loadGame.title)}
            </DialogTitle>
            <DialogDescription className="sr-only">{t(($) => $.game.loadGame.description)}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col py-4">
            {topSlot && <div className="mb-3">{topSlot}</div>}
            <div className="mb-3">
              <input
                type="file"
                id="save-upload"
                className="hidden"
                accept=".json"
                multiple
                onChange={(e) => { const f = filesFrom(e); if (f.length) void handleImport(f); }}
              />
              <Button
                variant="outline"
                className="w-full flex items-center justify-center gap-2"
                onClick={() => document.getElementById('save-upload')?.click()}
                // Pick mode is the Save dialog, which has no surface id.
                {...(onPickSave ? {} : targetAttribute('menu', 'import-save'))}
              >
                <ActionIcon.import className="h-4 w-4" />
                <span>{t(($) => $.game.loadGame.import)}</span>
              </Button>
            </div>

            <div className="mb-3 flex items-center">
              <Button variant="ghost" size="sm" className="h-7 gap-1 px-2" disabled={atRoot} onClick={() => setActiveKey('')}>
                <ChevronLeft className="h-4 w-4" />
                <span>{t(($) => $.game.loadGame.back)}</span>
              </Button>
              <div className="flex-1 text-center text-label font-medium truncate px-2">
                {atRoot
                  ? t(($) => $.game.loadGame.savesRoot)
                  : t(($) => $.game.loadGame.savesFolder, { world: activeFolder?.worldName ?? '' })}
              </div>
              <div className="w-[68px] shrink-0" aria-hidden />
            </div>

            {/* Native scroll (not ScrollArea): a bare `max-h` gives ScrollArea's `h-full` viewport no definite
                height to resolve against, so it sizes to content and clips with no scroll. `overflow-y-auto`
                treats `max-h` as a real scroll boundary and stays the dnd autoscroll ancestor. */}
            <div className="max-h-[60dvh] overflow-y-auto">
              {/* Flex gap, not `space-y`: the drag layer wraps its rows in an element of its own, and a
                  `> * + *` rule would stop reaching them. A gap still does, since that wrapper draws no box. */}
              <div className="flex flex-col gap-2 p-1">
                {atRoot ? (
                  <>
                    {currentFolder && <PinnedFolderRow folder={currentFolder} onOpen={(f) => setActiveKey(f.key)} />}
                    <EditorDndContext onDragEnd={handleFolderDragEnd}>
                      <StableSortableContext items={listFolders} getId={(f) => f.key} strategy={verticalListSortingStrategy}>
                        {listFolders.map(f => (
                          <SortableFolderRow key={f.key} folder={f} onOpen={(x) => setActiveKey(x.key)} />
                        ))}
                      </StableSortableContext>
                    </EditorDndContext>
                  </>
                ) : (
                  <SaveList
                    rows={shownSaves}
                    disabled={isLoading}
                    busy={busy}
                    getPickLabel={onPickSave ? (row) => t(($) => $.game.loadGame.selectSave, { name: row.name }) : undefined}
                    onPick={onPickSave ?? requestLoad}
                    getExportBlock={exportBlockOf}
                    onExport={(row) => void doExport(row)}
                    onDelete={setPendingDelete}
                    onReorder={(next) => {
                      if (!activeFolder) return;
                      const ids = mergeVisibleSaveOrder(activeSaves, next).map((row) => row.id);
                      setSaveOrderByKey((previous) => ({ ...previous, [activeFolder.key]: ids }));
                      void setOrder(activeFolder.key, ids);
                    }}
                  />
                )}

                {busy && (
                  <div className="text-center py-4 flex flex-col items-center space-y-2">
                    <Loader2 className="h-6 w-6 animate-spin" />
                    <div className="text-label">{loadingMessage || t(($) => $.game.loadGame.processing)}</div>
                    <div className="text-meta text-warning max-w-xs">
                      {isExporting
                        ? t(($) => $.game.loadGame.exportNote, { name: exportingSaveName })
                        : t(($) => $.game.loadGame.loadNote)}
                    </div>
                  </div>
                )}

                {!busy && rootEmpty && (
                  <div className="text-center py-6 opacity-70 text-label">{t(($) => $.game.loadGame.noSaves)}</div>
                )}
                {!busy && !atRoot && shownSaves.length === 0 && (
                  <div className="text-center py-6 opacity-70 text-label">{t(($) => $.game.loadGame.noWorldSaves)}</div>
                )}
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
// scroll-guard: allow drag-list: drag and drop needs the native scrolling ancestor for autoscroll
