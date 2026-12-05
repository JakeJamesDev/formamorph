import { i18n } from '@/i18n/instance';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { toast } from 'react-toastify';
import { getAllSaveRecords } from '@/components/modals/dbUtils';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { bundledWorlds } from '@/lib/bundledWorldText';
import { DEFAULT_WORLDS, forgetDeletedDefaultWorld } from '@/lib/defaultWorlds';
import { useDevRoute } from '@/lib/devRouter';
import { linkToast, toastError } from '@/lib/linkToast';
import {
  getUnreadableWorlds, hasAnnouncedWorlds, reportUnreadableWorld, subscribeUnreadableWorlds, takeUnannouncedWorlds,
  type UnreadableWorld,
} from '@/lib/unreadableWorlds';
import { useMountedRef } from '@/lib/useMountedRef';
import WorldStorageService from '@/services/WorldStorageService';

const NOTICE_TOAST = 'world-library-unreadable';

type Repair = 'restore' | 'download' | 'remove';

type RepairCopy = { action: string; hint: string; title: string; consequence: string; confirm: string };

function copyOf(t: TFunction<'game'>, repair: Repair): RepairCopy {
  switch (repair) {
    case 'restore': return {
      action: t(($) => $.game.unreadableWorlds.restore.action),
      hint: t(($) => $.game.unreadableWorlds.restore.hint),
      title: t(($) => $.game.unreadableWorlds.restore.title),
      consequence: t(($) => $.game.unreadableWorlds.restore.consequence),
      confirm: t(($) => $.game.unreadableWorlds.restore.confirm),
    };
    case 'download': return {
      action: t(($) => $.game.unreadableWorlds.download.action),
      hint: t(($) => $.game.unreadableWorlds.download.hint),
      title: t(($) => $.game.unreadableWorlds.download.title),
      consequence: t(($) => $.game.unreadableWorlds.download.consequence),
      confirm: t(($) => $.game.unreadableWorlds.download.confirm),
    };
    case 'remove': return {
      action: t(($) => $.game.unreadableWorlds.remove.action),
      hint: t(($) => $.game.unreadableWorlds.remove.hint),
      title: t(($) => $.game.unreadableWorlds.remove.title),
      consequence: t(($) => $.game.unreadableWorlds.remove.consequence),
      confirm: t(($) => $.game.unreadableWorlds.remove.confirm),
    };
  }
}

const seedOf = (id: string) => DEFAULT_WORLDS.find((world) => world.id === id);

const repairOf = (world: UnreadableWorld): Repair => {
  if (seedOf(world.id)) return 'restore';
  return world.sourceId ? 'download' : 'remove';
};

const noticeOf = (count: number) => (count === 1
  ? i18n.t(($) => $.game.unreadableWorlds.noticeOne)
  : i18n.t(($) => $.game.unreadableWorlds.notice, { count }));

/** The names saves remember for these worlds. */
async function savedNames(worlds: readonly UnreadableWorld[]): Promise<Record<string, string>> {
  const wanted = new Set(worlds.filter((world) => !world.name).map((world) => world.id));
  if (wanted.size === 0) return {};
  const names: Record<string, string> = {};
  for (const save of await getAllSaveRecords()) {
    const name = save.currentState?.worldName;
    if (save.worldId && name && wanted.has(save.worldId)) names[save.worldId] = name;
  }
  return names;
}

/**
 * The player's way out of an unreadable world: one notice per session, and a dialog that repairs each entry.
 *
 * @param onChanged - Called after a repair, so the world grid can refresh
 * @param onOpenListing - Opens the listing a removed copy came from
 */
export function UnreadableWorldsDialog({ onChanged, onOpenListing }: {
  onChanged: () => void;
  onOpenListing: (listing: { id: string; kind: string }) => void;
}) {
  const { t } = useTranslation('game');
  const worlds = useSyncExternalStore(subscribeUnreadableWorlds, getUnreadableWorlds);
  const [open, setOpen] = useState(false);
  const [names, setNames] = useState<Record<string, string>>({});
  const [pending, setPending] = useState<UnreadableWorld | null>(null);
  const mounted = useMountedRef();
  const devRoute = useDevRoute();

  // The notice's Review link opens this dialog, so the notice leaves with it.
  useEffect(() => () => toast.dismiss(NOTICE_TOAST), []);

  useEffect(() => {
    if (worlds.length === 0) {
      if (hasAnnouncedWorlds()) toast.dismiss(NOTICE_TOAST);
      setOpen(false);
      return;
    }
    if (takeUnannouncedWorlds() > 0) {
      linkToast(noticeOf(worlds.length), i18n.t(($) => $.game.unreadableWorlds.review), () => {
        toast.dismiss(NOTICE_TOAST);
        setOpen(true);
      }, { toastId: NOTICE_TOAST, autoClose: false });
    }
    // A save that can't be read only costs the name.
    savedNames(worlds).then((found) => { if (mounted.current) setNames(found); }).catch(() => {});
  }, [worlds, mounted]);

  useEffect(() => {
    if (!import.meta.env.DEV || devRoute?.modal !== 'unreadableWorlds') return;
    reportUnreadableWorld({ id: DEFAULT_WORLDS[0].id });
    // eslint-disable-next-line i18next/no-literal-string -- a dev route's sample world
    reportUnreadableWorld({ id: 'dev-listing-copy', name: 'Listing Copy', sourceId: 'dev-listing' });
    reportUnreadableWorld({ id: 'dev-unnamed' });
    setOpen(true);
  }, [devRoute?.modal]);

  const nameOf = (world: UnreadableWorld) => (
    world.name || seedOf(world.id)?.defaultName || names[world.id] || t(($) => $.game.unreadableWorlds.unnamed)
  );

  const repair = async (world: UnreadableWorld) => {
    setPending(null);
    try {
      const seed = seedOf(world.id);
      if (seed) forgetDeletedDefaultWorld(world.id);
      const removed = await WorldStorageService.removeUnreadableWorld(world.id);
      if (removed && seed) {
        const { errors } = await WorldStorageService.loadDefaultWorlds([seed], bundledWorlds);
        if (errors.length > 0) throw new AggregateError(errors, 'The original world failed to load');
      }
      if (!mounted.current) return;
      onChanged();
      if (removed && !seed && world.sourceId) onOpenListing({ id: world.sourceId, kind: 'world' });
    } catch (error) {
      if (mounted.current) toastError(error, { headline: t(($) => $.game.unreadableWorlds.repairFailed, { name: nameOf(world) }) });
    }
  };

  const pendingCopy = pending ? copyOf(t, repairOf(pending)) : null;

  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent surface="unreadableWorlds" className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>{t(($) => $.game.unreadableWorlds.title)}</DialogTitle>
            <DialogDescription>{t(($) => $.game.unreadableWorlds.description)}</DialogDescription>
          </DialogHeader>
          <ul className="space-y-2">
            {worlds.map((world) => {
              const copy = copyOf(t, repairOf(world));
              return (
                <li key={world.id} className="flex items-center justify-between gap-3 rounded-md border p-3">
                  <div className="min-w-0 space-y-1">
                    <p className="truncate font-medium">{nameOf(world)}</p>
                    <p className="text-meta text-muted-foreground">{copy.hint}</p>
                  </div>
                  <Button variant="outline" size="sm" className="shrink-0" onClick={() => setPending(world)}>
                    {copy.action}
                  </Button>
                </li>
              );
            })}
          </ul>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!pending}
        onOpenChange={(next) => { if (!next) setPending(null); }}
        title={pendingCopy?.title}
        description={pendingCopy?.consequence ?? ''}
        confirmLabel={pendingCopy?.confirm}
        destructive
        onConfirm={() => { if (pending) void repair(pending); }}
      />
    </>
  );
}
