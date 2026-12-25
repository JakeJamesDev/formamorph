import React from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Tip } from "@/components/ui/tooltip";
import { TwoSegmentButton } from "@/components/ui/two-segment-button";
import { Download, MoreHorizontal, Save, FolderOpen, SquarePen, ScrollText, Settings, MessageSquarePlus, DoorOpen, Minimize2, type LucideIcon } from "lucide-react";
import { getAllSaveRecords } from './dbUtils';
import { useDevRoute } from '../../lib/devRouter';
import { LoadGameDialog } from './LoadGameDialog';
import { useGameView } from '../../contexts/useGameViewSlice';
import { usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import { useClosingSnapshot } from '@/lib/useClosingSnapshot';
import { sceneImageWeight } from '@/lib/sceneImages';
import { formatBytes } from '@/lib/imageOptim';
import { cn } from '@/lib/utils';
import type { WorldOverview, SaveRecord } from "@/types";
import { Hint } from '@/components/ui/typography';
import { leaveWindowFullScreen, useWindowFullScreen } from '@/lib/windowChrome';
import { activityName } from '@/components/downloads/downloadCopy';
import { DownloadRing } from '@/components/downloads/DownloadRing';
import { DownloadsCircle } from '@/components/downloads/DownloadsCircle';
import { useDownloadActivity, useDownloadsSource, useOpenDownloads } from '@/lib/downloads/downloadsApp';

const ROUND_BUTTON = 'flex items-center justify-center rounded-full w-10 h-10 p-0';

/** The ⋯ button. `ring` draws the downloads on it, where the row has no circle. */
const MoreActionsTrigger = ({ ring }: { ring: boolean }) => {
  const { t } = useTranslation('game');
  const activity = useDownloadActivity(useDownloadsSource());
  const label = t(($) => $.game.menuModal.moreActions);
  const shown = ring && activity.shown;
  return (
    <Tip tip={shown ? t(($) => $.game.menuModal.moreActionsDownloads, { downloads: activityName(activity) }) : label}>
      <PopoverTrigger asChild pressOpen>
        <Button className={cn(ROUND_BUTTON, 'relative')}>
          <MoreHorizontal className="h-5 w-5" />
          {shown && <DownloadRing inside warns activity={activity} />}
        </Button>
      </PopoverTrigger>
    </Tip>
  );
};

export const MenuModal = ({ directActions = false, onSettingsClick, onReportBug, onSave, onLoad, worldOverview, worldId, onExit, onEditWorld, onShowAiContext }: {
  /** Save, Load and Settings sit in the row as buttons, and the menu holds the rest. */
  directActions?: boolean;
  onSettingsClick: () => void;
  /** Opens the feedback form. Omitted when the community server is off or nobody is signed in. */
  onReportBug?: () => void;
  onSave: (saveName: string, opts?: { overwriteId?: string; includeSceneImages?: boolean }) => Promise<unknown> | void;
  /** `worldId` set ⇒ the save belongs to a different (installed) world; the loader switches to it first. */
  onLoad: (saveId: string, worldId?: string) => Promise<unknown> | void;
  worldOverview?: WorldOverview;
  /** Stable id of the currently loaded world (from GameData) — the current world's folder key. */
  worldId?: string;
  /** Asks whether to leave the game. Only the full menu offers it. */
  onExit: () => void;
  onEditWorld: () => void;
  onShowAiContext: () => void;
}) => {
  const { t } = useTranslation(['game', 'shared']);
  // The fallback name is display only: saves store the overview's own name.
  const current = React.useMemo(
    () => ({ id: worldId ? String(worldId) : '__none__', name: worldOverview?.name ?? t(($) => $.game.menuModal.currentWorld) }),
    [worldId, worldOverview, t],
  );

  const fullScreen = useWindowFullScreen();
  const [menuOpen, setMenuOpen] = React.useState(false);
  const downloads = useDownloadsSource();
  const openDownloads = useOpenDownloads();
  // Set as the menu opens, so a download that starts or ends moves no row under the pointer.
  const [downloadsRow, setDownloadsRow] = React.useState(false);
  const openMenu = (open: boolean) => {
    if (open) setDownloadsRow(downloads.getActivity().shown);
    setMenuOpen(open);
  };
  const [showSaveDialog, setShowSaveDialog] = React.useState(false);
  const [showLoadDialog, setShowLoadDialog] = React.useState(false);
  const devRoute = useDevRoute();
  React.useEffect(() => {
    if (import.meta.env.DEV && devRoute?.modal === 'menu') setShowLoadDialog(true);
  }, [devRoute?.modal]);
  const [saveName, setSaveName] = React.useState('');
  const [records, setRecords] = React.useState<SaveRecord[]>([]);
  const [dupConflict, setDupConflict] = React.useState<{ name: string; existingId: string } | null>(null);

  const lastSaveName = useGameView('lastSaveName');
  const sceneImages = usePlaythroughSlice('sceneImages');
  // Scene images are dropped from a save unless asked for — they dwarf everything else in it. The row only
  // appears once the session actually has some, with the real weight rather than a vague warning.
  const [includeSceneImages, setIncludeSceneImages] = React.useState(false);
  const sceneWeight = React.useMemo(
    () => (showSaveDialog ? sceneImageWeight(sceneImages) : { count: 0, bytes: 0 }),
    [showSaveDialog, sceneImages],
  );
  // Hold the conflicting save's name while the "already exists" dialog fades out (dupConflict goes null on close).
  const shownDup = useClosingSnapshot(!!dupConflict, dupConflict);

  // Load existing saves when the Save dialog opens (to detect a same-name save), and prefill the name with
  // the save the player is currently in this session (last loaded or saved), so re-saving is one step.
  React.useEffect(() => {
    if (!showSaveDialog) return;
    setSaveName(lastSaveName);
    let cancelled = false;
    void getAllSaveRecords().then(all => { if (!cancelled) setRecords(all); }).catch(() => {});
    return () => { cancelled = true; };
  }, [showSaveDialog, lastSaveName]);

  const resolvesToCurrent = React.useCallback((r: SaveRecord) =>
    r.worldId ? r.worldId === current.id : (r.currentState?.worldName ?? null) === current.name,
    [current],
  );

  const commitSave = async (name: string, overwriteId?: string) => {
    try {
      await onSave(name, { ...(overwriteId ? { overwriteId } : {}), includeSceneImages });
      // Don't clear the name here — the box would blank out as the dialog fades. The next open re-prefills it.
      setShowSaveDialog(false);
      setDupConflict(null);
    } catch (error) {
      console.error('Error saving game:', error);
    }
  };

  const handleSaveClick = async () => {
    const name = saveName.trim();
    if (!name) return;
    const existing = records.find(r => r.name === name && resolvesToCurrent(r) && !r.isAutosave);
    if (existing) setDupConflict({ name, existingId: existing.id });
    else await commitSave(name);
  };

  // `direct` items are row buttons when `directActions` is set, so the menu leaves them out.
  const menuItems: { icon: LucideIcon; label: string; run: () => void; direct?: boolean; shown?: boolean }[] = [
    // The list shows the error and Retry, so a failure is seen there.
    { icon: Download, label: t(($) => $.game.downloads.title), run: () => { downloads.markFailuresSeen(); openDownloads(); }, direct: true, shown: downloadsRow },
    { icon: Save, label: t(($) => $.game.menuModal.saveGame), run: () => setShowSaveDialog(true), direct: true },
    { icon: FolderOpen, label: t(($) => $.game.menuModal.loadGame), run: () => setShowLoadDialog(true), direct: true },
    { icon: SquarePen, label: t(($) => $.game.menuModal.editWorld), run: onEditWorld },
    { icon: ScrollText, label: t(($) => $.game.menuModal.aiContext), run: onShowAiContext },
    { icon: Settings, label: t(($) => $.game.menuModal.settings), run: onSettingsClick, direct: true },
    // Opened from here so a bug can be reported where it happened, rather than backing out first.
    { icon: MessageSquarePlus, label: t(($) => $.game.menuModal.sendFeedback), run: () => onReportBug?.(), shown: !!onReportBug },
    { icon: Minimize2, label: t(($) => $.game.menuModal.exitFullScreen), run: leaveWindowFullScreen, shown: fullScreen },
    // The row's Back button exits on desktop.
    { icon: DoorOpen, label: t(($) => $.game.menuModal.exitToMainMenu), run: onExit, direct: true },
  ];

  return (
    <>
      {directActions && (
        <>
          <DownloadsCircle place="game" />
          <TwoSegmentButton
            segments={[
              { label: t(($) => $.game.menuModal.saveGame), icon: Save, onClick: () => setShowSaveDialog(true) },
              { label: t(($) => $.game.menuModal.loadGame), icon: FolderOpen, onClick: () => setShowLoadDialog(true) },
            ]}
          />
          <Tip tip={t(($) => $.game.menuModal.settings)}>
            <Button onClick={onSettingsClick} className={ROUND_BUTTON}>
              <Settings className="h-5 w-5" />
            </Button>
          </Tip>
        </>
      )}
      <Popover open={menuOpen} onOpenChange={openMenu}>
        <MoreActionsTrigger ring={!directActions} />
        {/* Wide enough for `Exit to Main Menu` plus its icon with room to spare — at w-48 it had 14px. */}
        <PopoverContent align="end" className="w-60 p-1">
          <div className="flex flex-col">
            {menuItems
              .filter((item) => item.shown !== false && !(directActions && item.direct))
              .map(({ icon: Icon, label, run }) => (
                <Button key={label} variant="ghost" className="w-full justify-start" onClick={() => { setMenuOpen(false); run(); }}>
                  <Icon className="mr-2 h-4 w-4" /> {label}
                </Button>
              ))}
          </div>
        </PopoverContent>
      </Popover>

      {/* Save Game popup: the same browser as Load, but clicking a save fills the name box (to overwrite it)
          rather than loading. The name input + Save button ride at the top. */}
      <LoadGameDialog
        open={showSaveDialog}
        onOpenChange={(open) => setShowSaveDialog(open)}
        current={current}
        onLoad={() => {}}
        title={t(($) => $.game.menuModal.saveGame)}
        icon={<Save className="h-4 w-4" />}
        onPickSave={(row) => setSaveName(row.name)}
        topSlot={
          <div className="flex flex-col gap-2">
            <div className="flex gap-2">
              <Input
                placeholder={t(($) => $.game.menuModal.saveNamePlaceholder)}
                value={saveName}
                onChange={(e) => setSaveName(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') handleSaveClick(); }}
              />
              <Button onClick={handleSaveClick} className="flex items-center justify-center gap-2 shrink-0">
                <Save className="h-4 w-4" />
                <span>{t(($) => $.game.menuModal.save)}</span>
              </Button>
            </div>
            {sceneWeight.count > 0 && (
              <label htmlFor="includeSceneImages" className="flex items-start gap-2 text-label cursor-pointer">
                <Checkbox
                  id="includeSceneImages"
                  checked={includeSceneImages}
                  onCheckedChange={(c) => setIncludeSceneImages(c === true)}
                  className="shrink-0 mt-0.5"
                />
                <span>
                  {t(($) => $.game.menuModal.saveSceneImages, { count: sceneWeight.count })}
                  <Hint as="span"> {t(($) => $.game.menuModal.sceneImagesHint, { size: formatBytes(sceneWeight.bytes) })}</Hint>
                </span>
              </label>
            )}
          </div>
        }
      />

      {/* Duplicate-name-in-world resolution */}
      <Dialog open={!!dupConflict} onOpenChange={(open) => { if (!open) setDupConflict(null); }}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>{t(($) => $.game.menuModal.saveExistsTitle)}</DialogTitle>
          </DialogHeader>
          <DialogDescription className="py-2">
            {t(($) => $.game.menuModal.saveExists, { name: shownDup?.name ?? '' })}
          </DialogDescription>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="outline" onClick={() => setDupConflict(null)}>{t(($) => $.shared.buttons.cancel)}</Button>
            <Button variant="secondary" onClick={() => dupConflict && commitSave(dupConflict.name)}>{t(($) => $.game.menuModal.keepBoth)}</Button>
            <Button variant="destructive" onClick={() => dupConflict && commitSave(dupConflict.name, dupConflict.existingId)}>{t(($) => $.game.menuModal.overwrite)}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <LoadGameDialog open={showLoadDialog} onOpenChange={setShowLoadDialog} current={current} onLoad={onLoad} />
    </>
  );
};
