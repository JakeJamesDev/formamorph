import { i18n } from '@/i18n/instance';
import type { TFunction } from 'i18next';
import { Trans, useTranslation } from 'react-i18next';
import { forwardRef, useEffect, useRef, useState } from 'react';
import { useResetOnOpen } from '@/lib/useResetOnOpen';
import { DOUBLE_CLICK_GUARD_MS } from '@/lib/useLingering';
import { useMountedRef } from '@/lib/useMountedRef';
import { getAutoBackup } from '@/lib/autoBackup/appAutoBackup';
import type { AutoBackup, RestoreList } from '@/lib/autoBackup/autoBackup';
import { parseBackupName } from '../../../electron/backupName.cjs';
import { CompactSelectionRow } from '@/components/ui/compact-selection-row';
import { formatDate } from '@/i18n/formatLocale';
import { formatModelSize } from '@/lib/localModels';
import { MAX_AUTOSAVE_SLOTS } from '@/lib/autosave';
import { filesFrom } from '@/lib/importFiles';
import { toastError } from '@/lib/linkToast';
import { Archive } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { FieldError, Hint, Meta } from '@/components/ui/typography';
import { BreadcrumbLabel, BreadcrumbTip } from '@/components/ui/breadcrumb-picker';
import { Tip } from '@/components/ui/tooltip';
import {
  saveBackup,
  listBackupItems,
  readBackupIndex,
  analyzeBackup,
  restoreBackup,
  optimizes,
  BACKUP_CATEGORIES,
  categoryLabel,
  perCategory,
  type BackupCategory,
  type BackupIndex,
  type BackupItem,
  type BackupListing,
  type CategoryPlan,
  type RestoreOffer,
} from '@/lib/backup';
import type { AutosaveSettings } from './ProfileMergeDialog';
import type { OptimizeMode } from '@/lib/imageOptim';
import { supportsWebp } from '@/lib/imageOptimWorkerClient';
import { withOptimizeProgress } from '@/lib/optimizeProgress';
import { targetAttribute } from '@/lib/surface/surfaceTargets';

const optimizeModes = (t: TFunction<'game'>): { value: OptimizeMode; label: string }[] => [
  { value: 'off', label: t(($) => $.game.backupRestore.keepAsIs) },
  { value: 'optimize', label: t(($) => $.game.backupRestore.optimize) },
  { value: 'downscale', label: t(($) => $.game.backupRestore.downscale) },
];

/** Compact 3-way image-handling selector for a data type on restore. */
function OptimizeSelect({ kind, value, onChange }: { kind: 'world' | 'entity'; value: OptimizeMode; onChange: (m: OptimizeMode) => void }) {
  const { t } = useTranslation('game');
  return (
    <div className="flex items-center justify-between gap-2 text-label">
      <span className="text-muted-foreground">{kind === 'world' ? t(($) => $.game.backupRestore.worldImages) : t(($) => $.game.backupRestore.entityImages)}</span>
      <div className="flex rounded-md border p-0.5">
        {optimizeModes(t).map((m) => (
          <button
            key={m.value}
            type="button"
            onClick={() => onChange(m.value)}
            className={`rounded px-2 py-0.5 text-meta ${value === m.value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}
          >
            {m.label}
          </button>
        ))}
      </div>
    </div>
  );
}

type Step = 'backup-what' | 'backup-done' | 'restore-pick' | 'restore-reading' | 'restore-what' | 'restore-done';

/**
 * What the dialog opens on: the items to back up, the last step of a backup (dev routes only), the
 * checklist of a picked file, the list of auto backups, or the
 * checklist of one auto backup.
 */
export type BackupStart =
  | { kind: 'backup' }
  | { kind: 'backupSaved'; leftOut: number }
  | { kind: 'restore'; file: File }
  | { kind: 'restoreList' }
  | { kind: 'restoreAuto'; name: string };

/** Where the restore side finds auto backups, and what a restore holds off. */
export type RestoreSource = Pick<AutoBackup, 'restoreList' | 'read' | 'undisturbed' | 'restore'>;

/** Where the backup side gets its items and saves them. */
export type BackupSide = { list: typeof listBackupItems; save: typeof saveBackup };
const LIBRARY: BackupSide = { list: listBackupItems, save: saveBackup };

/** What a restore reads: a picked file, or an auto backup by name. */
type Picked = { file: File } | { name: string };

/** Sizes the folder hint before the folder is known. */
// eslint-disable-next-line no-restricted-syntax -- a folder path, never shown
const USUAL_FOLDER = 'Documents/Formamorph/Backups';

const firstStep = (start: BackupStart): Step =>
  (start.kind === 'backup' ? 'backup-what' : start.kind === 'backupSaved' ? 'backup-done' : start.kind === 'restoreList' ? 'restore-pick' : 'restore-reading');
const firstPick = (start: BackupStart): Picked | null =>
  (start.kind === 'restore' ? { file: start.file } : start.kind === 'restoreAuto' ? { name: start.name } : null);

/** Index a picked backup. Rotation never deletes the file while it is read. */
async function readPicked(picked: Picked, source: RestoreSource | null): Promise<BackupIndex> {
  if ('name' in picked) {
    if (!source) throw new Error('No auto backups on this platform');
    return readBackupIndex(await source.read(picked.name));
  }
  const { file } = picked;
  // An auto backup picked through the file picker can be one that rotation deletes.
  return source && parseBackupName(file.name) ? source.undisturbed(() => readBackupIndex(file)) : readBackupIndex(file);
}

/** A category and the selectable rows under it; `exists` marks a restore item that collides with a stored one. */
interface Group {
  category: BackupCategory;
  rows: (BackupItem & { exists?: boolean })[];
}

type SelState = Record<BackupCategory, Set<string>>;
const emptySel = (): SelState => perCategory(() => new Set<string>());
const emptyFlags = (): Record<BackupCategory, boolean> => perCategory(() => false);

/** Grouped checklist: each category is a header with a (tri-state) select-all toggle over its child items;
 *  restore groups also expose an "Overwrite existing" toggle that governs their conflicting items. */
function CategoryTree({
  groups,
  selected,
  onToggleItem,
  onToggleAll,
  overwrite,
  onToggleOverwrite,
}: {
  groups: Group[];
  selected: SelState;
  onToggleItem: (c: BackupCategory, id: string, on: boolean) => void;
  onToggleAll: (c: BackupCategory, on: boolean) => void;
  overwrite?: Record<BackupCategory, boolean>;
  onToggleOverwrite?: (c: BackupCategory, on: boolean) => void;
}) {
  const { t } = useTranslation('game');
  return (
    <ScrollArea className="max-h-[55dvh]">
      <div className="flex flex-col gap-2">
        {groups.map(({ category, rows }) => {
          const sel = selected[category];
          const onCount = rows.filter((r) => sel.has(r.id)).length;
          const open = rows.filter((r) => !r.blocked).length;
          // eslint-disable-next-line i18next/no-literal-string -- a checkbox state
          const parent = onCount === 0 ? false : onCount === open ? true : 'indeterminate';
          const hasConflicts = rows.some((r) => r.exists);
          return (
            <div key={category} className="rounded-md border">
              <div className="flex items-center justify-between gap-2 border-b p-2">
                <label className="flex items-center gap-2 text-label font-medium">
                  <Checkbox checked={parent} onCheckedChange={(v) => onToggleAll(category, v === true)} />
                  {categoryLabel(category)}
                  <span className="font-normal text-muted-foreground">
                    ({onCount}/{open})
                  </span>
                </label>
                {overwrite && onToggleOverwrite && hasConflicts && (
                  <label className="flex items-center gap-1.5 text-meta">
                    <Checkbox
                      checked={overwrite[category]}
                      onCheckedChange={(v) => onToggleOverwrite(category, v === true)}
                    />
                    {t(($) => $.game.backupRestore.overwriteExisting)}
                  </label>
                )}
              </div>
              <div className="flex flex-col p-1">
                {rows.map((r) => (r.blocked ? (
                  <Tip key={r.id} tip={r.blocked} labelsChild={false}>
                    <label tabIndex={0} aria-description={r.blocked} className="flex cursor-not-allowed items-center gap-2 rounded px-2 py-1 text-label opacity-50">
                      <Checkbox checked={false} disabled />
                      <BreadcrumbLabel name={r.label} breadcrumb={r.breadcrumb} />
                    </label>
                  </Tip>
                ) : (
                  <BreadcrumbTip key={r.id} breadcrumb={r.breadcrumb}>
                    <label className="flex items-center gap-2 rounded px-2 py-1 text-label hover:bg-muted/50">
                      <Checkbox checked={sel.has(r.id)} onCheckedChange={(v) => onToggleItem(category, r.id, v === true)} />
                      <BreadcrumbLabel name={r.label} breadcrumb={r.breadcrumb} />
                      {r.exists && (
                        <span className="ml-auto shrink-0 text-[10px] uppercase tracking-wide text-muted-foreground">
                          {t(($) => $.game.backupRestore.exists)}
                        </span>
                      )}
                    </label>
                  </BreadcrumbTip>
                )))}
              </div>
            </div>
          );
        })}
      </div>
    </ScrollArea>
  );
}

/** `.gz` and the MIME types cover pickers that don't match a two-part extension, Android's among them. */
const BACKUP_ACCEPT = '.json,.json.gz,.gz,application/json,application/gzip,application/x-gzip';

/** The auto backups to restore from, newest first. The list and the hint keep their space, so nothing moves as they load. */
function RestorePick({ list, onPick }: { list: RestoreList | 'failed' | null; onPick: (picked: Picked) => void }) {
  const { t } = useTranslation('game');
  const fileRef = useRef<HTMLInputElement>(null);
  const loaded = list === 'failed' ? null : list;
  return (
    <div className="flex flex-col gap-2">
      <Hint>{t(($) => $.game.backupRestore.pickBackup)}</Hint>
      <ScrollArea className="h-[min(12rem,30dvh)] rounded-md border">
        <div className="p-1">
          {list === null && <Meta as="p" className="px-2 py-1.5">{t(($) => $.game.backupRestore.findingBackups)}</Meta>}
          {list === 'failed' && <FieldError role="status" className="px-2 py-1.5">{t(($) => $.game.backupRestore.listFailed)}</FieldError>}
          {loaded?.backups.length === 0 && <Meta as="p" className="px-2 py-1.5">{t(($) => $.game.backupRestore.noAutoBackups)}</Meta>}
          {loaded?.backups.map(({ name, time, size }) => (
            <CompactSelectionRow key={name} aria-pressed={undefined} onClick={() => onPick({ name })}>
              <span className="flex items-baseline justify-between gap-4">
                <span>{formatDate(time, { dateStyle: 'medium', timeStyle: 'short' })}</span>
                <Meta className="shrink-0">{formatModelSize(size)}</Meta>
              </span>
            </CompactSelectionRow>
          ))}
        </div>
      </ScrollArea>
      <div>
        <BackupFileInput ref={fileRef} onFile={(file) => onPick({ file })} />
        <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>{t(($) => $.game.backupRestore.chooseFile)}</Button>
      </div>
      <Hint className="select-text [overflow-wrap:anywhere]" style={loaded?.folder ? undefined : { visibility: 'hidden' }}>
        <Trans t={t} i18nKey={($) => $.game.backupRestore.folderHint} values={{ folder: loaded?.folder ?? USUAL_FOLDER }} components={{ strong: <strong /> }} />
      </Hint>
    </div>
  );
}

const BackupFileInput = forwardRef<HTMLInputElement, { onFile: (file: File) => void }>(({ onFile }, ref) => (
  <input
    ref={ref}
    type="file"
    accept={BACKUP_ACCEPT}
    className="hidden"
    onChange={(event) => {
      const [file] = filesFrom(event);
      if (file) onFile(file);
    }}
  />
));
BackupFileInput.displayName = 'BackupFileInput';

/** The Settings Data row's Back Up and Restore buttons. Restore lists the auto backups where there are any to list, else it picks the file before the dialog opens. */
export function BackupRestoreButtons({ onStart, backUpLabel, restoreLabel }: { onStart: (start: BackupStart) => void; backUpLabel: string; restoreLabel: string }) {
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-wrap gap-2">
      <BackupFileInput ref={fileRef} onFile={(file) => onStart({ kind: 'restore', file })} />
      <Button variant="outline" size="sm" onClick={() => onStart({ kind: 'backup' })} {...targetAttribute('settings.data', 'start-backup')}>
        {backUpLabel}
      </Button>
      <Button variant="outline" size="sm" onClick={() => (getAutoBackup() ? onStart({ kind: 'restoreList' }) : fileRef.current?.click())} {...targetAttribute('settings.data', 'start-restore')}>
        {restoreLabel}
      </Button>
    </div>
  );
}

/**
 * Backup & Restore. Backup picks the worlds, saves, entities, dictionaries, Avatars, Code Templates and Mascots to save to a file. Restore
 * reads a picked file or an auto backup, then picks what to bring back; each group's Overwrite existing governs
 * its stored items. Autosaves past `autosavesKept` show disabled, with the way to bring them back. `devSource` replaces the platform's auto backups with canned ones, and `devSide` the library.
 */
export function BackupRestoreDialog({ open, start, onOpenChange, autosaveEnabled, autosavesKept, devSource = null, devSide = null }: AutosaveSettings & {
  open: boolean;
  start: BackupStart;
  onOpenChange: (o: boolean) => void;
  devSource?: RestoreSource | null;
  devSide?: BackupSide | null;
}) {
  const { t } = useTranslation(['game', 'shared']);
  const [step, setStep] = useState<Step>(firstStep(start));
  const [busy, setBusy] = useState(false);
  const mounted = useMountedRef();

  // Backup state
  const side = devSide ?? LIBRARY;
  const [listing, setListing] = useState<BackupListing | 'failed' | null>(null);
  /** Items the saved file lacks: the ones the list could not show, and the selected ones that failed. */
  const [leftOut, setLeftOut] = useState(0);
  const [exportSel, setExportSel] = useState<SelState>(emptySel);

  // Restore state
  const source: RestoreSource | null = devSource ?? getAutoBackup();
  const [list, setList] = useState<RestoreList | 'failed' | null>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [index, setIndex] = useState<BackupIndex | null>(null);
  const [plans, setPlans] = useState<RestoreOffer[] | null>(null);
  const [restoreSel, setRestoreSel] = useState<SelState>(emptySel);
  const [overwrite, setOverwrite] = useState<Record<BackupCategory, boolean>>(emptyFlags);
  const [worldOpt, setWorldOpt] = useState<OptimizeMode>('off');
  const [entityOpt, setEntityOpt] = useState<OptimizeMode>('off');

  const reset = () => {
    setStep(firstStep(start));
    setList(null);
    setPicked(firstPick(start));
    setBusy(false);
    setListing(null);
    setLeftOut(start.kind === 'backupSaved' ? start.leftOut : 0);
    setExportSel(emptySel());
    setIndex(null);
    setPlans(null);
    setRestoreSel(emptySel());
    setOverwrite(emptyFlags());
    setWorldOpt('off');
    setEntityOpt('off');
  };

  // Resets on open, before paint; a reset on close would swap the content during the exit animation.
  useResetOnOpen(open, reset);

  // Load items (and select them all by default) each time the dialog opens on the backup step.
  useEffect(() => {
    if (!open || step !== 'backup-what') return;
    let live = true;
    setListing(null);
    side.list()
      .then((found) => {
        if (!live) return;
        setListing(found);
        const sel = emptySel();
        for (const c of BACKUP_CATEGORIES) sel[c] = new Set(found.items[c].filter((i) => !i.blocked).map((i) => i.id));
        setExportSel(sel);
      })
      .catch(() => live && setListing('failed'));
    return () => {
      live = false;
    };
  }, [open, step, side]);

  const toggleItem = (setter: React.Dispatch<React.SetStateAction<SelState>>) => (c: BackupCategory, id: string, on: boolean) =>
    setter((prev) => {
      const next = new Set(prev[c]);
      if (on) next.add(id);
      else next.delete(id);
      return { ...prev, [c]: next };
    });

  const toggleAll = (
    setter: React.Dispatch<React.SetStateAction<SelState>>,
    groupsFor: () => Group[],
  ) => (c: BackupCategory, on: boolean) =>
    setter((prev) => ({ ...prev, [c]: on ? new Set(groupsFor().find((g) => g.category === c)?.rows.filter((r) => !r.blocked).map((r) => r.id)) : new Set() }));

  const listed = listing === 'failed' ? null : listing;
  const exportGroups: Group[] = listed
    ? BACKUP_CATEGORIES.filter((c) => listed.items[c].length > 0).map((c) => ({ category: c, rows: listed.items[c] }))
    : [];
  const unreadable = listed?.unreadable ?? 0;
  const exportCount = BACKUP_CATEGORIES.reduce((n, c) => n + exportSel[c].size, 0);

  // Settings shows Autosaves Kept only while Autosave is on.
  const overLimitReason = () => {
    if (autosavesKept >= MAX_AUTOSAVE_SLOTS) return t(($) => $.game.backupRestore.autosaveOverLimitAtMax);
    return autosaveEnabled ? t(($) => $.game.backupRestore.autosaveOverLimit) : t(($) => $.game.backupRestore.autosaveOverLimitTurnOn);
  };
  const restoreGroups: Group[] = (plans ?? [])
    .filter((p) => p.fresh.length + p.conflicts.length + p.overLimit.length > 0)
    .map((p) => ({
      category: p.category,
      rows: [
        ...p.fresh.map((r) => ({ id: r.id, label: r.label, breadcrumb: r.breadcrumb })),
        ...p.conflicts.map((r) => ({ id: r.id, label: r.label, breadcrumb: r.breadcrumb, exists: true })),
        ...p.overLimit.map((r) => ({ id: r.id, label: r.label, breadcrumb: r.breadcrumb, blocked: overLimitReason() })),
      ],
    }));
  const restoreCount = BACKUP_CATEGORIES.reduce((n, c) => n + restoreSel[c].size, 0);

  // Read once per visit to the list: a backup made meanwhile must not move the rows under the pointer.
  useEffect(() => {
    if (!open || step !== 'restore-pick' || !source) return;
    let live = true;
    setList(null);
    // The rows stay away from the second click of a double click on Settings' Restore.
    const shown = new Promise((resolve) => { setTimeout(resolve, DOUBLE_CLICK_GUARD_MS); });
    Promise.all([source.restoreList(), shown]).then(
      ([found]) => { if (live) setList(found); },
      (error: unknown) => {
        console.error('Failed to list the auto backups:', error);
        if (live) setList('failed');
      },
    );
    return () => { live = false; };
  }, [open, step, source]);

  const pick = (next: Picked) => {
    setPicked(next);
    setStep('restore-reading');
  };

  // Reads what was picked. A backup that fails to read goes back to the list, or closes the dialog where there is none.
  const reading = open ? picked : null;
  useEffect(() => {
    if (!reading) return;
    let live = true;
    (async () => {
      // The reading text stays this long, whether the read works or fails.
      const shown = new Promise((resolve) => { setTimeout(resolve, DOUBLE_CLICK_GUARD_MS); });
      try {
        const read = await readPicked(reading, source);
        const analyzed = await analyzeBackup(read, autosavesKept);
        await shown;
        if (!live) return;
        setIndex(read);
        setPlans(analyzed);
        const sel = emptySel();
        for (const p of analyzed) sel[p.category] = new Set([...p.fresh, ...p.conflicts].map((r) => r.id));
        setRestoreSel(sel);
        setOverwrite(emptyFlags());
        setStep('restore-what');
      } catch (err) {
        await shown;
        if (!live) return;
        toastError(err, i18n.t(($) => $.game.backupRestore.readFailed));
        setPicked(null);
        if (source) setStep('restore-pick');
        else onOpenChange(false);
      }
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onOpenChange is a fresh closure each render; the read belongs to the pick alone
  }, [reading]);

  const handleSave = async () => {
    setBusy(true);
    try {
      const failed = await side.save(exportSel);
      if (mounted.current) {
        setLeftOut(unreadable + failed);
        setStep('backup-done');
      }
    } catch (err) {
      toastError(err, { headline: t(($) => $.game.backupRestore.backupFailed, { message: (err as Error).message }) });
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  const handleRestore = async () => {
    if (!plans || !index) return;
    setBusy(true);
    try {
      // Restore only the ticked items; overwrite still gates whether a ticked conflict replaces the existing one.
      const ticked = plans.map((p) => {
        const keep = (r: CategoryPlan['fresh'][number]) => restoreSel[p.category].has(r.id);
        return { category: p.category, fresh: p.fresh.filter(keep), conflicts: p.conflicts.filter(keep) };
      });
      const modes = { worlds: worldOpt, entities: entityOpt };
      // How many images the chosen modes will touch, for the progress dialog.
      const totalImages = ticked.reduce((n, p) => {
        if (!optimizes(modes, p.category)) return n;
        const written = [...p.fresh, ...(overwrite[p.category] ? p.conflicts : [])];
        return n + written.reduce((m, r) => m + r.images, 0);
      }, 0);

      // The worker reads, optimizes and writes each record in turn; the WebP probe needs this thread's DOM.
      // It runs to the end even if the dialog closes: stopping midway would leave half a restore.
      const request = { index, plans: ticked, overwrite, modes, webpSupported: supportsWebp() };
      const run = () => (totalImages ? withOptimizeProgress(totalImages, (tick) => restoreBackup(request, tick)) : restoreBackup(request));
      // No auto backup runs beside a restore, and a completed one settles the held backup.
      if (source) await source.restore(run);
      else await run();
      if (mounted.current) setStep('restore-done');
      setTimeout(() => window.location.reload(), 900);
    } catch (err) {
      toastError(err, { headline: t(($) => $.game.backupRestore.restoreFailed, { message: (err as Error).message }) });
      if (mounted.current) setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        surface="backup"
        className="sm:max-w-lg"
        // The second tap that opened the dialog can land beside it before it has its size.
        onInteractOutside={(event) => { if (step === 'restore-reading') event.preventDefault(); }}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Archive className="h-4 w-4" /> {t(($) => $.game.backupRestore.title)}</DialogTitle>
          <DialogDescription>
            {step.startsWith('backup') && t(($) => $.game.backupRestore.backup)}
            {step.startsWith('restore') && t(($) => $.game.backupRestore.restore)}
          </DialogDescription>
        </DialogHeader>

        <div className="py-2">
          {step === 'restore-pick' && <RestorePick list={list} onPick={pick} />}

          {/* As tall as the list, so on mobile Cancel is not under the tap that opened the dialog. */}
          {step === 'restore-reading' && <Meta as="p" className="min-h-[min(12rem,30dvh)]">{t(($) => $.game.backupRestore.reading)}</Meta>}

          {step === 'backup-what' &&
            (listing === null ? (
              <Meta as="p">{t(($) => $.game.backupRestore.checking)}</Meta>
            ) : listing === 'failed' ? (
              <FieldError role="status">{t(($) => $.game.backupRestore.libraryFailed)}</FieldError>
            ) : exportGroups.length === 0 ? (
              unreadable > 0
                ? <FieldError role="status">{t(($) => $.game.backupRestore.unreadable, { count: unreadable })}</FieldError>
                : <Meta as="p">{t(($) => $.game.backupRestore.nothingToBackUp)}</Meta>
            ) : (
              <div className="flex flex-col gap-2">
                <Hint>{t(($) => $.game.backupRestore.selectBackup)}</Hint>
                {unreadable > 0 && <FieldError role="status">{t(($) => $.game.backupRestore.unreadable, { count: unreadable })}</FieldError>}
                <CategoryTree
                  groups={exportGroups}
                  selected={exportSel}
                  onToggleItem={toggleItem(setExportSel)}
                  onToggleAll={toggleAll(setExportSel, () => exportGroups)}
                />
              </div>
            ))}

          {step === 'backup-done' && (leftOut > 0
            ? <FieldError role="status">{t(($) => $.game.backupRestore.savedWithout, { count: leftOut })}</FieldError>
            : <Meta as="p">{t(($) => $.game.backupRestore.saved)}</Meta>
          )}

          {step === 'restore-what' &&
            (restoreGroups.length === 0 ? (
              <Meta as="p">{t(($) => $.game.backupRestore.empty)}</Meta>
            ) : (
              <div className="flex flex-col gap-2">
                <Hint>
                  <Trans t={t} i18nKey={($) => $.game.backupRestore.selectRestore} components={{ tag: <span className="uppercase" />, strong: <strong /> }} />
                </Hint>
                <CategoryTree
                  groups={restoreGroups}
                  selected={restoreSel}
                  onToggleItem={toggleItem(setRestoreSel)}
                  onToggleAll={toggleAll(setRestoreSel, () => restoreGroups)}
                  overwrite={overwrite}
                  onToggleOverwrite={(c, on) => setOverwrite((prev) => ({ ...prev, [c]: on }))}
                />
                {restoreGroups.some((g) => g.category === 'worlds' || g.category === 'entities') && (
                  <div className="flex flex-col gap-1.5 rounded-md border p-2">
                    {restoreGroups.some((g) => g.category === 'worlds') && (
                      <OptimizeSelect kind="world" value={worldOpt} onChange={setWorldOpt} />
                    )}
                    {restoreGroups.some((g) => g.category === 'entities') && (
                      <OptimizeSelect kind="entity" value={entityOpt} onChange={setEntityOpt} />
                    )}
                  </div>
                )}
              </div>
            ))}

          {step === 'restore-done' && <Meta as="p">{t(($) => $.game.backupRestore.restored)}</Meta>}
        </div>

        <DialogFooter>
          {step === 'backup-what' && (
            <>
              <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
                {t(($) => $.shared.buttons.cancel)}
              </Button>
              <Button onClick={handleSave} disabled={busy || exportCount === 0}>
                {t(($) => $.game.backupRestore.saveBackup)}
              </Button>
            </>
          )}

          {step === 'backup-done' && <Button onClick={() => onOpenChange(false)}>{t(($) => $.game.backupRestore.done)}</Button>}

          {/* Restore shows disabled before there is a checklist, so Cancel never sits where Restore will be. */}
          {(step === 'restore-pick' || step === 'restore-reading' || step === 'restore-what') && (
            <>
              <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
                {t(($) => $.shared.buttons.cancel)}
              </Button>
              <Button onClick={handleRestore} disabled={busy || step !== 'restore-what' || restoreCount === 0}>
                {t(($) => $.game.backupRestore.restore)}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
