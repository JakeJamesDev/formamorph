import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { type DragEndEvent } from '@dnd-kit/core';
import { arrayMove, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { EditorDndContext, StableSortableContext } from '@/components/dnd/EditorDndContext';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, X } from 'lucide-react';
import { toast } from 'react-toastify';
import { copyText } from '@/lib/clipboard';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Section, RowLabel, CheckRow, HintInfo } from '@/components/SettingsRows';
import { rowCopy } from './settingsRowCopy';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { LOCAL_MODELS, VRAM_TIERS, downloadBytes, projectorFileName, formatModelSize, formatReleased, formatDownloads, repoOf, tierForVram, type LocalModelInfo, type VramTier } from '@/lib/localModels';
import { useCatalogDownloads } from '@/lib/useCatalogDownloads';
import { useLocalLlmStatus } from '@/lib/useLocalLlmStatus';
import { useSettings } from '@/contexts/SettingsContext';
import { applyInstalledOrder, saveInstalledOrder } from '@/lib/installedModelOrder';
import { useMountedRef } from '@/lib/useMountedRef';
import { useVramStats, resolveOwnVram } from '@/lib/useVramStats';
import type { LocalLlmState } from '@/lib/imageGen/desktop';
import { EngineStatusLine, GpuMemoryBox } from '@/components/LocalModelStatus';
import {
  listLocalInstalled,
  listLocalPartials,
  discardLocalPartial,
  stopLocalLlm,
  cancelLocalDownload,
  deleteLocalModel,
  subscribeLocalDownload,
  subscribeLocalMove,
  localModelLocations,
  setLocalModelLocations,
  pickLocalModelFolder,
  localModelFreeSpace,
  countMovableModels,
  moveLocalModels,
  cancelLocalModelMove,
  type LocalDownloadProgress,
  type LocalInstalledModel,
  type LocalModelLocations,
  type LocalMoveProgress,
  type LocalMoveResult,
} from '@/lib/imageGen/desktop';
import { loadModelByHand, startAiSetupDownload } from '@/lib/aiSetup/aiSetupStore';
import { endModelReturn, getModelReturn } from '@/lib/aiSetup/modelReturn';
import { Tip } from '@/components/ui/tooltip';
import { FieldError, Hint, Meta } from '@/components/ui/typography';

/** Catalog display name keyed by GGUF filename, for labeling installed files we recognize. */
const CATALOG_BY_FILE = new Map(LOCAL_MODELS.map((m) => [m.fileName, m.name]));

const COPIED_LABEL_MS = 2000;

const STRONG = { strong: <strong /> };

/** A small capability tag on a model row (Reasoning, Vision). */
function InfoTag({ className, children }: { className?: string; children: ReactNode }) {
  return <span className={cn('rounded bg-info/15 px-1.5 py-0.5 align-middle text-[10px] font-medium text-info', className)}>{children}</span>;
}

/** A reorderable Installed-list row: grip handle · name · size · load/unload · delete. Models found in the
 *  user's external folder show where they came from and can't be deleted from here — they're another app's. */
function InstalledRow({ item, autoLoads, engine, busyFile, onLoad, onUnload, onDelete }: {
  item: LocalInstalledModel;
  /** This row is the one Auto-Load picks. */
  autoLoads: boolean;
  engine: LocalLlmState;
  busyFile: string | null;
  onLoad: (id: string) => void;
  onUnload: () => void;
  onDelete: (item: LocalInstalledModel, name: string) => void;
}) {
  const { t } = useTranslation('settings');
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id });
  // Translate (not Transform): Transform bakes in a scale that resizes the dragged row to the target slot.
  const style = { transform: CSS.Translate.toString(transform), transition, opacity: isDragging ? 0.5 : 1, zIndex: isDragging ? 1 : undefined };
  const known = CATALOG_BY_FILE.get(item.fileName);
  const name = known ?? item.fileName.replace(/\.gguf$/i, '');
  // Match on path, not filename: two searched folders can hold the same GGUF name.
  const isThis = engine.modelPath === item.path;
  const isLoaded = engine.status === 'ready' && isThis;
  const isLoading = engine.status === 'loading' && isThis;
  const engineBusy = engine.status === 'loading'; // any load/unload in flight
  const rowBusy = busyFile === item.id;
  const external = item.source === 'external';

  return (
    <div ref={setNodeRef} style={style} className="flex items-center gap-2 rounded-md border border-border bg-card p-2">
      <span {...attributes} {...listeners} className="shrink-0 cursor-grab touch-none px-1 text-muted-foreground" aria-label={t(($) => $.settings.localModelModal.reorder)}>
        <GripVertical className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-grow">
        <div className="flex items-center gap-2 truncate text-label font-medium">
          {name}
          {isLoaded && <span className="rounded bg-success px-1.5 py-0.5 text-meta text-success-foreground">{t(($) => $.settings.localModelModal.loaded)}</span>}
          {item.projector && <InfoTag>{t(($) => $.settings.localModelModal.vision)}</InfoTag>}
          {autoLoads && (
            <Tip tip={t(($) => $.settings.localModelModal.autoLoadTip)} labelsChild={false}>
              <span><InfoTag>{t(($) => $.settings.localModelModal.autoLoad)}</InfoTag></span>
            </Tip>
          )}
        </div>
        {known && <div className="truncate text-meta text-muted-foreground">{item.fileName}</div>}
        {external && (
          <Tip tip={item.path} labelsChild={false}>
            <div className="truncate text-meta text-muted-foreground">
              {item.subpath ? t(($) => $.settings.localModelModal.fromSubpath, { path: item.subpath }) : t(($) => $.settings.localModelModal.fromExternal)}
            </div>
          </Tip>
        )}
      </div>
      <Meta className="shrink-0 tabular-nums">{formatModelSize(item.size)}</Meta>
      {/* One fixed-width toggle so Load / Unload / Loading… never change the row's button size. */}
      <Button
        size="sm"
        variant={isLoaded ? 'secondary' : 'default'}
        className="w-24 shrink-0"
        onClick={isLoaded ? onUnload : () => onLoad(item.id)}
        disabled={engineBusy || rowBusy}
      >
        {isLoading ? t(($) => $.settings.localModelModal.loading) : isLoaded ? t(($) => $.settings.localModelModal.unload) : t(($) => $.settings.localModelModal.load)}
      </Button>
      {/* External models belong to whichever app downloaded them — we never delete those. The spacer keeps
          every row's Load button in the same column. */}
      {external ? (
        <span className="h-9 w-9 shrink-0" aria-hidden />
      ) : (
        <Button
          size="icon"
          variant="ghost"
          className="shrink-0 text-destructive hover:text-destructive/80"
          onClick={() => onDelete(item, name)}
          disabled={rowBusy}
          aria-label={t(($) => $.settings.localModelModal.deleteModel)}
        >
          <X className="h-4 w-4" />
        </Button>
      )}
    </div>
  );
}

/** Top-level view of the local model manager. */
type ModelView = 'installed' | 'recommended' | 'options';

/** The move-on-folder-change flow, in the one state it's currently in. */
export type MoveFlow =
  | { phase: 'confirm'; from: string; to: string; count: number; bytes: number; freeBytes: number | null }
  | { phase: 'moving'; from: string; to: string; progress: LocalMoveProgress | null }
  | { phase: 'result'; from: string; result: LocalMoveResult };

/**
 * Changing the download folder offers to bring the models along. The old folder stops being searched
 * either way, so the result panel is the only record of anything left behind — it names each file and
 * why it stayed, and can copy the paths out.
 */
export function MoveModelsDialog({ flow, onMove, onSkip, onCancel, onDone }: {
  flow: MoveFlow | null;
  onMove: () => void;
  onSkip: () => void;
  onCancel: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation(['settings', 'shared']);
  const [copied, setCopied] = useState(false);

  // The timer dies with the effect, so an unmount or a second copy cancels it.
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_LABEL_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  if (!flow) return null;

  const copyPaths = (from: string, result: LocalMoveResult) => {
    const text = result.skipped.map((s) => t(($) => $.settings.localModelModal.skippedPath, { path: `${from}${'\\'}${s.file}`, reason: s.reason })).join('\n');
    void copyText(text).then((ok) => { if (ok) setCopied(true); else toast.error(t(($) => $.settings.localModelModal.copyFailed)); });
  };

  return (
    <Dialog open onOpenChange={() => { if (flow.phase === 'result') onDone(); }}>
      <DialogContent className="w-[min(94vw,520px)] max-w-none">
        {flow.phase === 'confirm' && (
          <>
            <DialogHeader>
              <DialogTitle>{t(($) => $.settings.localModelModal.moveTitle)}</DialogTitle>
              <DialogDescription>
                {t(($) => $.settings.localModelModal.moveDescription, { count: flow.count, size: formatModelSize(flow.bytes) })}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2 text-meta">
              <Tip tip={flow.from} labelsChild={false}>
                <div className="truncate font-mono text-muted-foreground">{t(($) => $.settings.localModelModal.moveFrom, { path: flow.from })}</div>
              </Tip>
              <Tip tip={flow.to} labelsChild={false}>
                <div className="truncate font-mono text-muted-foreground">{t(($) => $.settings.localModelModal.moveTo, { path: flow.to })}</div>
              </Tip>
              <p className="text-warning">
                {t(($) => $.settings.localModelModal.moveWarning)}
              </p>
              {flow.freeBytes !== null && flow.freeBytes < flow.bytes && (
                <p className="text-destructive">
                  {t(($) => $.settings.localModelModal.moveNoRoom, { free: formatModelSize(flow.freeBytes) })}
                </p>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={onSkip}>{t(($) => $.settings.localModelModal.leaveThem)}</Button>
              <Button onClick={onMove}>{t(($) => $.settings.localModelModal.move)}</Button>
            </div>
          </>
        )}

        {flow.phase === 'moving' && (
          <>
            <DialogHeader>
              <DialogTitle>{t(($) => $.settings.localModelModal.movingTitle)}</DialogTitle>
              <DialogDescription>
                {t(($) => $.settings.localModelModal.movingDescription)}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <Progress value={flow.progress?.totalBytes ? Math.round((flow.progress.movedBytes / flow.progress.totalBytes) * 100) : 0} />
              <div className="flex items-center justify-between text-meta text-muted-foreground">
                <span className="truncate">{flow.progress?.file ?? t(($) => $.settings.localModelModal.starting)}</span>
                {flow.progress && (
                  <span className="shrink-0 tabular-nums">
                    {t(($) => $.settings.localModelModal.sizeProgress, { done: formatModelSize(flow.progress.movedBytes), total: formatModelSize(flow.progress.totalBytes) })}
                  </span>
                )}
              </div>
            </div>
            <div className="flex justify-end">
              <Button variant="outline" onClick={onCancel}>{t(($) => $.shared.buttons.cancel)}</Button>
            </div>
          </>
        )}

        {flow.phase === 'result' && (
          <>
            <DialogHeader>
              <DialogTitle>{flow.result.canceled ? t(($) => $.settings.localModelModal.moveCanceled) : t(($) => $.settings.localModelModal.moveComplete)}</DialogTitle>
              <DialogDescription>
                {t(($) => $.settings.localModelModal.movedCount, { moved: flow.result.moved.length, total: flow.result.moved.length + flow.result.skipped.length })}
              </DialogDescription>
            </DialogHeader>
            {flow.result.skipped.length > 0 && (
              <div className="space-y-2 text-meta">
                <div>
                  <Trans t={t} i18nKey={($) => $.settings.localModelModal.stillIn} values={{ path: flow.from }} components={{ path: <span className="font-mono" /> }} />
                </div>
                <ScrollArea className="max-h-40">
                  <ul className="space-y-1">
                    {flow.result.skipped.map((s) => (
                      <li key={s.file} className="text-muted-foreground">
                        <Trans t={t} i18nKey={($) => $.settings.localModelModal.skippedFile} values={{ file: s.file, reason: s.reason }} components={{ file: <span className="font-medium text-foreground" /> }} />
                      </li>
                    ))}
                  </ul>
                </ScrollArea>
              </div>
            )}
            <div className="flex justify-end gap-2">
              {flow.result.skipped.length > 0 && (
                <Button variant="outline" onClick={() => copyPaths(flow.from, flow.result)}>
                  {copied ? t(($) => $.settings.localModelModal.copied) : t(($) => $.settings.localModelModal.copyPaths)}
                </Button>
              )}
              <Button onClick={onDone}>{t(($) => $.settings.localModelModal.done)}</Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * The Options tab: whether a model loads itself, where models are downloaded to, and one optional extra
 * folder to search so a library downloaded for another app shows up without copying it. Subfolder search is
 * on by default because LM Studio nests models as publisher/repo/file.
 *
 * The folder rows put the path on its own grid row beside the label and drop their buttons and warnings onto
 * later rows in the control column, which is what lets the label center on the path instead of on the whole
 * stack — the same shape `Row` uses to keep its hint out of the centering.
 */
function SearchLocations({ locations, onChange, onChangeDownloadDir, autoLoad, onChangeAutoLoad }: {
  locations: LocalModelLocations | null;
  onChange: (opts: { externalDir: string | null; searchSubfolders: boolean }) => void;
  onChangeDownloadDir: (dir: string | null) => void;
  autoLoad: boolean;
  onChangeAutoLoad: (v: boolean) => void;
}) {
  const { t } = useTranslation('settings');
  if (!locations) return null;
  const {
    rootDir, defaultDir, isDefaultDir, downloadDirMissing, freeBytes,
    externalDir, searchSubfolders, externalMissing, lmStudioDir,
  } = locations;

  return (
    <div className="grid gap-6 py-4 pr-2">
      <Section title={t(($) => $.settings.localModelModal.loadingTitle)} hint={t(($) => $.settings.localModelModal.loadingHint)}>
        <CheckRow
          {...rowCopy('localAutoLoad')}
          htmlFor="modelAutoLoad"
          checked={autoLoad}
          onChange={onChangeAutoLoad}
        />
      </Section>

      <Section title={t(($) => $.settings.localModelModal.downloadFolderTitle)} hint={t(($) => $.settings.localModelModal.downloadFolderHint)}>
        <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,3fr)] items-center gap-x-4 gap-y-2">
          <RowLabel className="mb-2 sm:mb-0">{t(($) => $.settings.localModelModal.folder)}</RowLabel>
          {/* The path gets its own row above the buttons: these run long, and truncating one to make
              room for controls hides the part that identifies the folder. */}
          <div className="flex min-w-0 items-baseline gap-2">
            <Tip tip={rootDir} labelsChild={false}>
              <span className="min-w-0 flex-grow truncate font-mono text-meta">{rootDir}</span>
            </Tip>
            {freeBytes !== null && (
              <Meta className="shrink-0 tabular-nums">
                {t(($) => $.settings.localModelModal.freeSpace, { size: formatModelSize(freeBytes) })}
              </Meta>
            )}
          </div>
          <div className="flex items-center gap-2 sm:col-start-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={async () => {
                const dir = await pickLocalModelFolder(t(($) => $.settings.localModelModal.pickDownloadFolder));
                if (dir && dir !== rootDir) onChangeDownloadDir(dir);
              }}
            >
              {t(($) => $.settings.localModelModal.change)}
            </Button>
            {!isDefaultDir && (
              <Button type="button" variant="ghost" size="sm" onClick={() => onChangeDownloadDir(null)}>
                {t(($) => $.settings.localModelModal.useDefault)}
              </Button>
            )}
          </div>
          {downloadDirMissing && (
            <FieldError className="sm:col-start-2">
              {t(($) => $.settings.localModelModal.downloadFolderMissing)}
            </FieldError>
          )}
          {!isDefaultDir && (
            <Hint className="sm:col-start-2">
              <Trans t={t} i18nKey={($) => $.settings.localModelModal.outsideAppFolder} values={{ path: defaultDir }} components={{ path: <span className="font-mono" /> }} />
            </Hint>
          )}
        </div>
      </Section>

      <Section title={t(($) => $.settings.localModelModal.additionalTitle)} hint={t(($) => $.settings.localModelModal.additionalHint)}>
        <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,3fr)] items-center gap-x-4 gap-y-2">
          <RowLabel
            className="mb-2 sm:mb-0"
            info={<HintInfo>{t(($) => $.settings.localModelModal.additionalInfo)}</HintInfo>}
          >
            {t(($) => $.settings.localModelModal.folder)}
          </RowLabel>
          <Tip tip={externalDir ?? undefined} labelsChild={false}>
            <div className="min-w-0 truncate text-meta">
              {externalDir
                ? <span className="font-mono">{externalDir}</span>
                : <span className="text-muted-foreground">{t(($) => $.settings.localModelModal.notSet)}</span>}
            </div>
          </Tip>
          <div className="flex items-center gap-2 sm:col-start-2">
            {!externalDir && lmStudioDir && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onChange({ externalDir: lmStudioDir, searchSubfolders: true })}
              >
                {t(($) => $.settings.localModelModal.useLmStudio)}
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={async () => {
                const dir = await pickLocalModelFolder(t(($) => $.settings.localModelModal.pickSearchFolder));
                if (dir) onChange({ externalDir: dir, searchSubfolders });
              }}
            >
              {t(($) => $.settings.localModelModal.browse)}
            </Button>
            {externalDir && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onChange({ externalDir: null, searchSubfolders })}
              >
                <X className="mr-1 h-3.5 w-3.5" />{t(($) => $.settings.localModelModal.clear)}
              </Button>
            )}
          </div>
          {externalMissing && (
            <p className="text-helper text-warning sm:col-start-2">
              {t(($) => $.settings.localModelModal.externalMissing)}
            </p>
          )}
        </div>

        {externalDir && (
          <CheckRow
            label={t(($) => $.settings.localModelModal.searchSubfolders)}
            htmlFor="modelSearchSubfolders"
            checked={searchSubfolders}
            onChange={(v) => onChange({ externalDir, searchSubfolders: v })}
            hint={t(($) => $.settings.localModelModal.searchSubfoldersHint)}
          />
        )}
      </Section>
    </div>
  );
}

/**
 * Desktop-only local model manager. Three tabs: Installed (every GGUF in the searched folders —
 * reorderable, loadable, deletable), Recommended (a curated catalog grouped by VRAM tier, with resumable
 * downloads), and Options (auto-load, plus which folders are downloaded to and searched).
 * A freshly downloaded model auto-loads unless auto-load is off, and the default endpoint points at it.
 */
export function LocalModelModal({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { t } = useTranslation(['settings', 'shared']);
  const engine = useLocalLlmStatus();
  const { localAutoLoad, setLocalAutoLoad } = useSettings();
  // Desktop reads VRAM over the IPC bridge (no helper URL). Only poll while the popup is open.
  const vram = useVramStats('', { enabled: open });
  const [view, setView] = useState<ModelView>('installed');
  const [installed, setInstalled] = useState<LocalInstalledModel[]>([]);
  // Paused/interrupted downloads: target filename → bytes already on disk.
  const [partials, setPartials] = useState<Record<string, number>>({});
  const [progress, setProgress] = useState<LocalDownloadProgress | null>(null);
  const [busyFile, setBusyFile] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tier, setTier] = useState<VramTier>('tier8');
  const [confirmDelete, setConfirmDelete] = useState<{ fileName: string; name: string } | null>(null);
  const [locations, setLocations] = useState<LocalModelLocations | null>(null);
  const [moveFlow, setMoveFlow] = useState<MoveFlow | null>(null);
  const [spaceWarning, setSpaceWarning] = useState<{ model: LocalModelInfo; needed: number; free: number } | null>(null);
  const autoedRef = useRef(false);
  const mountedRef = useMountedRef();

  const rootInstalled = useMemo(
    () => new Map(installed.filter((i) => i.source === 'root').map((i) => [i.fileName, i])),
    [installed],
  );
  // A vision entry counts as installed once its projector is beside it too.
  const isCatalogInstalled = (m: LocalModelInfo) => {
    const item = rootInstalled.get(m.fileName);
    return Boolean(item && (!m.projector || item.projector));
  };
  /** Bytes a catalog download already holds on disk, or undefined when nothing has started. */
  const resumeBytes = (m: LocalModelInfo): number | undefined => {
    const model = rootInstalled.get(m.fileName)?.size ?? partials[m.fileName];
    const projector = m.projector ? partials[projectorFileName(m.fileName)] : undefined;
    return model === undefined && projector === undefined ? undefined : (model ?? 0) + (projector ?? 0);
  };

  const refresh = () => {
    localModelLocations().then(setLocations).catch(() => { /* ignore */ });
    listLocalInstalled().then((list) => setInstalled(applyInstalledOrder(list))).catch(() => { /* ignore */ });
    listLocalPartials()
      .then((ps) => setPartials(Object.fromEntries(ps.map((p) => [p.fileName, p.received]))))
      .catch(() => { /* ignore */ });
  };

  useEffect(() => {
    if (open) { refresh(); setError(null); } else { autoedRef.current = false; }
  }, [open]);

  // Auto-select the tab for the detected GPU once per open.
  useEffect(() => {
    if (!open || autoedRef.current) return;
    const total = vram.status === 'online' ? vram.gpus[0]?.totalMB : null;
    if (total) { setTier(tierForVram(total)); autoedRef.current = true; }
  }, [open, vram]);

  useEffect(() => subscribeLocalDownload((p) => {
    setProgress(p.done ? null : p);
    if (p.done) refresh();
  }), []);

  useEffect(() => subscribeLocalMove((p) => {
    setMoveFlow((prev) => (prev?.phase === 'moving' ? { ...prev, progress: p } : prev));
  }), []);

  const handleDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    setInstalled((prev) => {
      const oldI = prev.findIndex((i) => i.id === active.id);
      const newI = prev.findIndex((i) => i.id === over.id);
      if (oldI === -1 || newI === -1) return prev;
      const next = arrayMove(prev, oldI, newI);
      saveInstalledOrder(next);
      return next;
    });
  };

  const downloading = progress !== null;

  const startDownload = async (m: LocalModelInfo, force = false) => {
    setError(null);
    // Warn (don't block) when the model won't fit — the figure can be stale on a network share, and a
    // resumed download only needs what's left. Failing 7 GB in is worse than a question up front.
    if (!force) {
      const needed = downloadBytes(m) - (resumeBytes(m) ?? 0);
      const free = await localModelFreeSpace().catch(() => null);
      if (!mountedRef.current) return;
      if (free !== null && free < needed) {
        setSpaceWarning({ model: m, needed, free });
        return;
      }
    }
    // Seed the bar at the resume point so a resumed download doesn't flash back to 0%.
    setProgress({ fileName: m.fileName, received: resumeBytes(m) ?? 0, total: downloadBytes(m), done: false });
    // A model the player waits for on the Demo AI loads when it finishes, and reports there too.
    const awaited = getModelReturn()?.model.fileName === m.fileName;
    const outcome = await startAiSetupDownload(m, { autoLoad: awaited || localAutoLoad, handOff: awaited });
    if (!mountedRef.current) return;
    // A pause isn't an error — just refresh so the row shows its resumable partial.
    if (outcome.status === 'failed') setError(outcome.error);
    else refresh();
    setProgress(null);
  };

  const discardPartial = async (m: LocalModelInfo) => {
    setBusyFile(m.fileName);
    endModelReturn(m.fileName);
    try {
      await discardLocalPartial(m.fileName);
      if (m.projector) await discardLocalPartial(projectorFileName(m.fileName));
      refresh();
    } finally { setBusyFile(null); }
  };

  const load = async (ref: string) => {
    setBusyFile(ref);
    setError(null);
    const failure = await loadModelByHand(ref).then(() => null, (e: unknown) => (e as Error).message);
    if (!mountedRef.current) return;
    if (failure !== null) setError(failure);
    setBusyFile(null);
  };

  // Changing where we search re-lists immediately so the effect is visible in the same panel.
  const changeLocations = async (opts: Partial<{ downloadDir: string | null; externalDir: string | null; searchSubfolders: boolean }>) => {
    setError(null);
    try {
      setLocations(await setLocalModelLocations(opts));
      listLocalInstalled().then((list) => setInstalled(applyInstalledOrder(list))).catch(() => { /* ignore */ });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  // Point downloads somewhere else, then offer to bring the existing models along. The setting changes
  // either way — the old folder stops being searched, which is what makes the move worth offering.
  const changeDownloadDir = async (dir: string | null) => {
    const from = locations?.rootDir;
    setError(null);
    try {
      const next = await setLocalModelLocations({ downloadDir: dir });
      setLocations(next);
      listLocalInstalled().then((list) => setInstalled(applyInstalledOrder(list))).catch(() => { /* ignore */ });
      if (!from || from === next.rootDir) return;
      const { count, bytes } = await countMovableModels(from);
      if (count > 0) {
        setMoveFlow({ phase: 'confirm', from, to: next.rootDir, count, bytes, freeBytes: next.freeBytes });
      }
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const runMove = async () => {
    if (moveFlow?.phase !== 'confirm') return;
    const { from, to } = moveFlow;
    setMoveFlow({ phase: 'moving', from, to, progress: null });
    try {
      const result = await moveLocalModels({ from, to });
      setMoveFlow({ phase: 'result', from, result });
    } catch (e) {
      setError((e as Error).message);
      setMoveFlow(null);
    }
    refresh();
  };

  const unload = async () => {
    setError(null);
    try { await stopLocalLlm(); } catch (e) { setError((e as Error).message); }
  };

  // Delete always confirms first; the main process unloads the model first if it's the loaded one.
  const runDelete = async () => {
    const target = confirmDelete;
    setConfirmDelete(null);
    if (!target) return;
    setBusyFile(target.fileName);
    endModelReturn(target.fileName);
    try { await deleteLocalModel(target.fileName); refresh(); } finally { setBusyFile(null); }
  };

  const models = LOCAL_MODELS.filter((m) => m.tier === tier);
  const liveDownloads = useCatalogDownloads();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[820px] max-h-[92dvh] w-[min(96vw,760px)] max-w-none flex-col">
        <DialogHeader className="shrink-0">
          <DialogTitle>{t(($) => $.settings.localModelModal.title)}</DialogTitle>
          <DialogDescription>
            <Trans t={t} i18nKey={($) => $.settings.localModelModal.description} components={STRONG} />
          </DialogDescription>
        </DialogHeader>

        {/* Engine status + GPU memory (shared with the endpoint panel). */}
        <EngineStatusLine engine={engine} className="shrink-0" />
        <GpuMemoryBox stats={vram} engine={engine} className="shrink-0" {...resolveOwnVram(vram, engine.engineVramMB)} />

        {/* Top-level view: what's installed, what we suggest, and where all of it lives. */}
        <ToggleGroup
          type="single"
          value={view}
          // A single ToggleGroup clears its value when the active item is clicked again; one of the
          // views is always showing, so an empty result is ignored rather than stored.
          onValueChange={(v) => { if (v) setView(v as ModelView); }}
          className="shrink-0 grid w-full grid-cols-3"
        >
          <ToggleGroupItem value="installed">{t(($) => $.settings.localModelModal.installedTab)}</ToggleGroupItem>
          <ToggleGroupItem value="recommended">{t(($) => $.settings.localModelModal.recommendedTab)}</ToggleGroupItem>
          <ToggleGroupItem value="options">{t(($) => $.settings.localModelModal.optionsTab)}</ToggleGroupItem>
        </ToggleGroup>

        {error && <div className="shrink-0 text-meta text-destructive">{error}</div>}

        {view === 'options' ? (
          <ScrollArea className="min-h-0 flex-1">
            <SearchLocations
              locations={locations}
              onChange={changeLocations}
              onChangeDownloadDir={changeDownloadDir}
              autoLoad={localAutoLoad}
              onChangeAutoLoad={setLocalAutoLoad}
            />
          </ScrollArea>
        ) : view === 'installed' ? (
          <>
          <ScrollArea className="min-h-0 flex-1">
            {/* Flex gap, not `space-y`: the drag layer wraps its rows in an element of its own, and a
                `> * + *` rule would stop reaching them. A gap still does, since that wrapper draws no box. */}
            <div className="flex flex-col gap-2">
            {installed.length === 0 ? (
              <Hint className="pt-8 text-center">
                <Trans t={t} i18nKey={($) => $.settings.localModelModal.noModels} components={STRONG} />
              </Hint>
            ) : (
              <EditorDndContext
                // A longer reach before a press becomes a drag than the editor lists take: a row here is a
                // dense block of controls, and 5px is inside the slop of a tap on one.
                activationDistance={8}
                onDragEnd={handleDragEnd}
              >
                <StableSortableContext items={installed} strategy={verticalListSortingStrategy}>
                  {installed.map((item, i) => (
                    <InstalledRow
                      key={item.id}
                      item={item}
                      autoLoads={localAutoLoad && i === 0}
                      engine={engine}
                      busyFile={busyFile}
                      onLoad={load}
                      onUnload={unload}
                      onDelete={(it, name) => setConfirmDelete({ fileName: it.fileName, name })}
                    />
                  ))}
                </StableSortableContext>
              </EditorDndContext>
            )}
            </div>
          </ScrollArea>
          </>
        ) : (
          <>
            {/* VRAM tier tabs (auto-selected from the GPU). */}
            <ToggleGroup
              type="single"
              value={tier}
              // A single ToggleGroup clears its value when the active item is clicked again; a tier is always
              // selected, so an empty result is ignored rather than stored.
              onValueChange={(v) => { if (v) setTier(v as VramTier); }}
              className="shrink-0 grid w-full grid-cols-4"
            >
              {VRAM_TIERS.map((t) => <ToggleGroupItem key={t.value} value={t.value} className="text-meta">{t.label}</ToggleGroupItem>)}
            </ToggleGroup>

            <ScrollArea className="min-h-0 flex-1">
              <div className="space-y-3">
              {models.map((m) => {
                // Root-folder only: this tab manages our own downloads, and its Load/Delete work on refs
                // that resolve there. A catalog model that exists only in the external folder still shows
                // on the Installed tab.
                const isInstalled = isCatalogInstalled(m);
                const isLoaded = engine.status === 'ready' && engine.modelId === m.fileName;
                const isLoading = engine.status === 'loading' && engine.modelId === m.fileName;
                const thisDownloading = downloading && progress?.fileName === m.fileName;
                const busy = busyFile === m.fileName;
                const pct = progress && progress.total ? Math.round((progress.received / progress.total) * 100) : 0;
                const totalBytes = downloadBytes(m);
                const partialBytes = resumeBytes(m);
                const hasPartial = partialBytes !== undefined && !isInstalled;
                const partialPct = hasPartial ? Math.round((partialBytes / totalBytes) * 100) : 0;
                const downloadsLabel = t(($) => $.settings.localModelModal.downloads, { downloads: formatDownloads(liveDownloads[repoOf(m)] ?? m.downloads) });

                return (
                  <div key={m.id} className="space-y-2 rounded-md border border-border p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-medium">
                          {m.name} <Meta>{t(($) => $.settings.localModelModal.modelMeta, { params: m.params, quant: m.quant, size: formatModelSize(totalBytes) })}</Meta>
                          {m.reasoning && <InfoTag className="ml-1.5">{t(($) => $.settings.localModelModal.reasoning)}</InfoTag>}
                          {m.projector && <InfoTag className="ml-1.5">{t(($) => $.settings.localModelModal.vision)}</InfoTag>}
                        </div>
                        <Meta as="div">{m.note}</Meta>
                        <Meta as="div">{t(($) => $.settings.localModelModal.license, { license: m.license })}</Meta>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <Meta>{t(($) => $.settings.localModelModal.released, { date: formatReleased(m.released) })}</Meta>
                        {isLoaded && <span className="rounded bg-success px-2 py-0.5 text-meta text-success-foreground">{t(($) => $.settings.localModelModal.loaded)}</span>}
                      </div>
                    </div>

                    {thisDownloading ? (
                      <div className="space-y-1">
                        <Progress value={pct} />
                        <div className="flex items-center justify-between text-meta text-muted-foreground">
                          <span>{t(($) => $.settings.localModelModal.downloadProgress, { done: formatModelSize(progress.received), total: formatModelSize(progress.total || totalBytes), percent: pct })}</span>
                          <Button size="sm" variant="ghost" onClick={() => cancelLocalDownload()}>{t(($) => $.settings.localModelModal.pause)}</Button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        {isInstalled ? (
                          <>
                            {/* One fixed-width toggle so Load / Unload / Loading… stay the same size. */}
                            <Button
                              size="sm"
                              variant={isLoaded ? 'secondary' : 'default'}
                              className="w-24 shrink-0"
                              onClick={isLoaded ? () => unload() : () => load(m.fileName)}
                              disabled={isLoading || busy}
                            >
                              {isLoading ? t(($) => $.settings.localModelModal.loading) : isLoaded ? t(($) => $.settings.localModelModal.unload) : t(($) => $.settings.localModelModal.load)}
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => setConfirmDelete({ fileName: m.fileName, name: m.name })} disabled={busy || isLoading}>{t(($) => $.shared.buttons.delete)}</Button>
                          </>
                        ) : hasPartial ? (
                          <>
                            <Button size="sm" onClick={() => startDownload(m)} disabled={downloading}>
                              {t(($) => $.settings.localModelModal.resume, { percent: partialPct })}
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => discardPartial(m)} disabled={busy || downloading}>{t(($) => $.settings.localModelModal.discard)}</Button>
                            <Meta>
                              {t(($) => $.settings.localModelModal.sizeProgress, { done: formatModelSize(partialBytes), total: formatModelSize(totalBytes) })}
                            </Meta>
                          </>
                        ) : (
                          <>
                            <Button size="sm" onClick={() => startDownload(m)} disabled={downloading}>
                              {t(($) => $.settings.localModelModal.download, { size: formatModelSize(totalBytes) })}
                            </Button>
                            <Meta>{downloadsLabel}</Meta>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
              </div>
            </ScrollArea>
          </>
        )}
      </DialogContent>

      <ConfirmDialog
        open={confirmDelete !== null}
        onOpenChange={(o) => { if (!o) setConfirmDelete(null); }}
        title={confirmDelete?.name != null ? t(($) => $.settings.localModelModal.deleteTitle, { name: confirmDelete.name }) : t(($) => $.settings.localModelModal.deleteTitleUnnamed)}
        description={t(($) => $.settings.localModelModal.deleteDescription)}
        onConfirm={runDelete}
      />

      <ConfirmDialog
        open={spaceWarning !== null}
        onOpenChange={(o) => { if (!o) setSpaceWarning(null); }}
        title={t(($) => $.settings.localModelModal.spaceTitle)}
        description={spaceWarning
          ? t(($) => $.settings.localModelModal.spaceDescription, { name: spaceWarning.model.name, needed: formatModelSize(spaceWarning.needed), free: formatModelSize(spaceWarning.free) })
          : ''}
        onConfirm={() => {
          const pending = spaceWarning;
          setSpaceWarning(null);
          if (pending) startDownload(pending.model, true);
        }}
      />

      <MoveModelsDialog
        flow={moveFlow}
        onMove={runMove}
        onSkip={() => setMoveFlow(null)}
        onCancel={() => { cancelLocalModelMove().catch(() => { /* ignore */ }); }}
        onDone={() => setMoveFlow(null)}
      />
    </Dialog>
  );
}
