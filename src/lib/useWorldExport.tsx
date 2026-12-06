import { useCallback, useState } from 'react';
import { toast } from 'react-toastify';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { toastError } from '@/lib/linkToast';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { World } from '@/types';
import { downloadBlob } from './downloadBlob';
import { embedWorldRemoteImages, remoteWorldImages } from './embedRemoteImages';
import { serializeWorldFile } from './worldFile';
import { Meta } from '@/components/ui/typography';

/** The world queued behind the linked-images choice, with the filename its download will use. */
interface PendingExport {
  world: World;
  filename: string;
}

/**
 * Writing a world out to a `.json` the user can share: the optimize offer, the keep-links-or-embed choice,
 * and the off-thread serialize. Render `dialog` once in the host and call `exportWorld(world)`.
 *
 * `promptWorld` comes from the host's own `useDownscalePrompt` so both dialogs share one instance.
 */
export function useWorldExport(promptWorld: (world: World) => Promise<World | null>) {
  const { t } = useTranslation('game');
  const [pending, setPending] = useState<PendingExport | null>(null);
  const [embedding, setEmbedding] = useState<{ done: number; total: number } | null>(null);

  const writeWorldFile = useCallback(async (world: World, filename: string) => {
    // Serialized off-thread: a world's embedded base64 images make this stringify a multi-second main-thread stall.
    downloadBlob(await serializeWorldFile(world), `${filename}.json`);
  }, []);

  /** "Download and embed": fetch every linked image into the exported copy, then report what failed. */
  const exportEmbedded = useCallback(async ({ world, filename }: PendingExport) => {
    setEmbedding({ done: 0, total: remoteWorldImages(world).length });
    try {
      const { world: embedded, failures } = await embedWorldRemoteImages(world, (done, total) => setEmbedding({ done, total }));
      if (failures.length) {
        toast.warning(i18n.t(($) => $.game.useWorldExport.someImagesFailed, { count: failures.length }));
      }
      await writeWorldFile(embedded, filename);
    } catch (error) {
      toastError(error, i18n.t(($) => $.game.useWorldExport.exportFailed));
    } finally {
      setEmbedding(null);
      setPending(null);
    }
  }, [writeWorldFile]);

  const exportWorld = useCallback(async (world: World) => {
    // Offer to downscale oversized images BEFORE writing the file so the download itself is the smaller size.
    // This affects only the exported file — the caller's state and the stored world are left untouched.
    const downscaled = await promptWorld(world);
    const w = downscaled ?? world;
    const filename = w.worldOverview?.name || i18n.t(($) => $.game.useWorldExport.fileFallback);
    // A world with linked images has a choice to make first; one without exports straight through.
    if (remoteWorldImages(w).length) { setPending({ world: w, filename }); return; }
    await writeWorldFile(w, filename);
  }, [promptWorld, writeWorldFile]);

  const linked = pending ? remoteWorldImages(pending.world).length : 0;

  const dialog = (
    <Dialog open={pending !== null} onOpenChange={(o) => { if (!o && !embedding) setPending(null); }}>
      <DialogContent className="sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle>{t(($) => $.game.useWorldExport.linkedImagesTitle)}</DialogTitle>
          <DialogDescription>
            {pending && t(($) => $.game.useWorldExport.linkedImages, { count: linked })}
          </DialogDescription>
        </DialogHeader>
        {embedding ? (
          <Meta as="p">
            {t(($) => $.game.useWorldExport.downloadingImages, { done: embedding.done, total: embedding.total })}
          </Meta>
        ) : (
          <DialogFooter className="flex-col gap-2 sm:flex-col">
            <Button className="w-full" onClick={async () => { const p = pending; setPending(null); if (p) await writeWorldFile(p.world, p.filename); }}>
              {t(($) => $.game.useWorldExport.keepLinks)}
            </Button>
            <Button variant="outline" className="w-full" onClick={() => { if (pending) void exportEmbedded(pending); }}>
              {t(($) => $.game.useWorldExport.downloadAndEmbed)}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );

  return { exportWorld, dialog };
}
