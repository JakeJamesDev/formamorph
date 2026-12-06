import { useCallback, useRef, useState, type ReactNode } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import type { Entity, World } from '@/types';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { formatList } from '@/i18n/formatLocale';
import { toast } from 'react-toastify';
import { dataUrlMime } from './imageBytes';
import { useClosingSnapshot } from './useClosingSnapshot';
import { withOptimizeProgress } from './optimizeProgress';
import { embeddedImageFiles } from './entityImages';
import {
  applyEntityImagesOptimize,
  applyImageOptimize,
  applyWorldOptimize,
  IMAGE_CAPS,
  countWorldImages,
  describeKeptImages,
  estimateEncodedBytes,
  formatBytes,
  isDownscaleTarget,
  worldImagesByPath,
  scanImages,
  scanWorldImages,
  type ImageCap,
  type ScannedImage,
  type OptimizeMode,
} from './imageOptim';

/** Aggregate size facts about a set of scanned images, shared by every optimize prompt's wording. */
interface OptimizeStats {
  /** How many images the scan surfaced — over budget, lossless, or losslessly convertible. */
  n: number;
  totalBytes: number;
  overCount: number;
  /** Lossless images within budget — the other half of what Downscale acts on. */
  losslessCount: number;
  /** Over budget or lossless: all Downscale acts on, so its button and sentence exist only for them. */
  downCount: number;
  /** False when no image would come back smaller — a JPEG's lossless WebP grows and an already-WebP one
   *  re-encodes to itself, so the encoder keeps both and Optimize would be an offer that does nothing. */
  canOptimize: boolean;
  /** How many of them Optimize would actually convert — what the offer can honestly promise. */
  optCount: number;
  optTotal: number;
  downTotal: number;
}

/** The words one optimize prompt shows; the choices themselves are identical everywhere. */
interface PromptCopy {
  title: string;
  description: string;
  cancelLabel: string;
}

const optimizeStats = (items: ScannedImage[]): OptimizeStats => ({
  n: items.length,
  totalBytes: items.reduce((s, i) => s + i.bytes, 0),
  overCount: items.filter((i) => i.oversized).length,
  losslessCount: items.filter((i) => i.lossless && !i.oversized).length,
  downCount: items.filter(isDownscaleTarget).length,
  canOptimize: items.some((i) => i.convertible),
  optCount: items.filter((i) => i.convertible).length,
  // An image a mode leaves exactly as it is counts at the bytes it already has.
  optTotal: items.reduce((s, i) => s + (i.convertible ? estimateEncodedBytes(i, 'reencode') : i.bytes), 0),
  downTotal: items.reduce((s, i) => s + (isDownscaleTarget(i) ? estimateEncodedBytes(i, 'downscale') : i.bytes), 0),
});

/**
 * The shared tail of every optimize prompt: what each choice costs and does. Only the lead sentence differs
 * per caller, so the size figures and the what-Optimize-does claim are worded once. `many` picks the pronouns.
 */
const optimizeTail = (s: OptimizeStats, many: boolean): string => {
  // Named as a count whenever it isn't all of them: a photo's lossless WebP is bigger, so the encoder keeps
  // it — and an offer that says "converts them" describes a run that cannot happen.
  const sentences = [
    ...(s.canOptimize ? [optimizeSentence(s, many)] : []),
    // Downscale's sentence, like its button, exists only when the set holds a Downscale target, and names its
    // own count whenever the set holds images it would leave alone.
    ...(s.downCount > 0 ? [downscaleSentence(s, many)] : []),
    i18n.t(($) => $.shared.useDownscalePrompt.gifsKeepAnimation),
  ];
  return sentences.join(' ');
};

/** The Optimize sentence: what it converts and its size. */
const optimizeSentence = (s: OptimizeStats, many: boolean): string => {
  const values = { n: s.optCount, size: formatBytes(s.optTotal) };
  const some = s.optCount < s.n;
  if (many) return some ? i18n.t(($) => $.shared.useDownscalePrompt.optimize.someOfThem, values) : i18n.t(($) => $.shared.useDownscalePrompt.optimize.them, values);
  return some ? i18n.t(($) => $.shared.useDownscalePrompt.optimize.someOfIt, values) : i18n.t(($) => $.shared.useDownscalePrompt.optimize.it, values);
};

/** Which images the Downscale sentence names. */
type DownSubject = 'someOfThem' | 'someOfIt' | 'them' | 'it' | 'theLarger' | 'itToFit';

const downSubject = (s: OptimizeStats, many: boolean): DownSubject => {
  if (s.losslessCount > 0) {
    if (s.downCount < s.n) return many ? 'someOfThem' : 'someOfIt';
    return many ? 'them' : 'it';
  }
  if (s.overCount < s.n) return 'theLarger';
  return many ? 'them' : 'itToFit';
};

/** The Downscale sentence: what it shrinks and its size, after Optimize's sentence or alone. */
const downscaleSentence = (s: OptimizeStats, many: boolean): string => {
  const subject = downSubject(s, many);
  const n = subject === 'theLarger' ? s.overCount : s.downCount;
  const values = { n, size: formatBytes(s.downTotal) };
  if (s.canOptimize) {
    switch (subject) {
      case 'someOfThem': return i18n.t(($) => $.shared.useDownscalePrompt.downscaleAlso.someOfThem, values);
      case 'someOfIt': return i18n.t(($) => $.shared.useDownscalePrompt.downscaleAlso.someOfIt, values);
      case 'them': return i18n.t(($) => $.shared.useDownscalePrompt.downscaleAlso.them, values);
      case 'it': return i18n.t(($) => $.shared.useDownscalePrompt.downscaleAlso.it, values);
      case 'theLarger': return i18n.t(($) => $.shared.useDownscalePrompt.downscaleAlso.theLarger, values);
      case 'itToFit': return i18n.t(($) => $.shared.useDownscalePrompt.downscaleAlso.itToFit, values);
    }
  }
  switch (subject) {
    case 'someOfThem': return i18n.t(($) => $.shared.useDownscalePrompt.downscale.someOfThem, values);
    case 'someOfIt': return i18n.t(($) => $.shared.useDownscalePrompt.downscale.someOfIt, values);
    case 'them': return i18n.t(($) => $.shared.useDownscalePrompt.downscale.them, values);
    case 'it': return i18n.t(($) => $.shared.useDownscalePrompt.downscale.it, values);
    case 'theLarger': return i18n.t(($) => $.shared.useDownscalePrompt.downscale.theLarger, values);
    case 'itToFit': return i18n.t(($) => $.shared.useDownscalePrompt.downscale.itToFit, values);
  }
};

/** The scanned set as one noun phrase — how many images, and why they're listed. */
const describeScan = (s: OptimizeStats): string => {
  const count = s.n;
  if (s.overCount === s.n) return i18n.t(($) => $.shared.useDownscalePrompt.scan.allLarger, { count });
  if (s.losslessCount === s.n) return i18n.t(($) => $.shared.useDownscalePrompt.scan.allLossless, { count });
  if (s.downCount === 0) return i18n.t(($) => $.shared.useDownscalePrompt.scan.webpWouldShrink, { count });
  const reasons = [
    ...(s.overCount > 0 ? [i18n.t(($) => $.shared.useDownscalePrompt.scan.reasonLarger, { n: s.overCount })] : []),
    ...(s.losslessCount > 0 ? [i18n.t(($) => $.shared.useDownscalePrompt.scan.reasonLossless, { n: s.losslessCount })] : []),
  ];
  return i18n.t(($) => $.shared.useDownscalePrompt.scan.worthOptimizing, { count, reasons: formatList(reasons, 'unit') });
};

/**
 * Say once when an Optimize run finished with images still in their original format. The encoder keeps
 * anything a WebP copy would grow, so a run can legitimately leave the same images the popup just offered to
 * convert — and an author told nothing reads the unchanged offer as the run having failed.
 */
const reportKeptImages = (offered: ScannedImage[], optimized: World): void => {
  const now = worldImagesByPath(optimized);
  const kept = offered.filter((item) => item.convertible
    && dataUrlMime(now.get(item.path) ?? '') !== 'image/webp').length;
  const message = describeKeptImages(kept);
  if (message) toast.info(message);
};

interface PromptAction {
  label: string;
  run: () => void;
}

interface PendingPrompt {
  title: ReactNode;
  description: ReactNode;
  actions: PromptAction[];
  cancel: () => void;
  cancelLabel?: string; // the "do nothing and continue" button; defaults to Cancel
}

/**
 * Consent gate for image optimization. Render `dialog` once in the host, then `await promptImage(...)` on upload or
 * `await promptWorld(...)` after a world lands. The popup offers up to two options — Optimize (lossless WebP, any
 * convertible image regardless of size) and Downscale (lossy WebP for what's over budget or lossless) — plus
 * Cancel. Nothing is re-encoded without the user choosing; inputs that are within budget and already efficiently
 * encoded resolve immediately with no popup.
 */
export function useDownscalePrompt() {
  const { t } = useTranslation('shared');
  const [pending, setPending] = useState<PendingPrompt | null>(null);
  const confirmingRef = useRef(false);
  const close = useCallback(() => setPending(null), []);

  /**
   * The one prompt builder: given the scanned images, offer Optimize / Downscale / keep and resolve to the
   * chosen mode. Callers supply only the wording (`copy`) and apply the mode themselves — so the size math,
   * the per-choice gating, and the dialog plumbing live here once.
   */
  const promptOptimizeChoice = useCallback(
    (items: ScannedImage[], copy: (s: OptimizeStats) => PromptCopy): Promise<OptimizeMode> => {
      if (items.length === 0) return Promise.resolve('off');
      const stats = optimizeStats(items);
      const { title, description, cancelLabel } = copy(stats);
      return new Promise<OptimizeMode>((resolve) => {
        let done = false;
        const finish = (v: OptimizeMode) => { if (done) return; done = true; resolve(v); close(); };
        setPending({
          title,
          description,
          actions: [
            ...(stats.canOptimize ? [{ label: i18n.t(($) => $.shared.useDownscalePrompt.optimizeAction), run: () => finish('optimize') }] : []),
            // Downscale only exists for a set with a Downscale target — on within-budget GIFs alone it would
            // re-encode nothing, and a button that does nothing is a broken promise.
            ...(stats.downCount > 0 ? [{ label: i18n.t(($) => $.shared.useDownscalePrompt.downscaleAction), run: () => finish('downscale') }] : []),
          ],
          cancel: () => finish('off'),
          cancelLabel,
        });
      });
    },
    [close],
  );

  /** Offer to shrink one oversized image (e.g. an upload). Returns the chosen URL — the original when kept.
   *  `onEncoding` fires once the user has chosen and the re-encode actually starts, so a caller can show the
   *  work in place; passing it takes over from the shared progress toast, as `promptWorld` does. It does not
   *  fire when there is nothing to re-encode, which is what keeps a bar off the screen while the consent
   *  dialog is still up. */
  const promptImage = useCallback(
    async (url: string, cap: ImageCap, onEncoding?: () => void): Promise<string> => {
      const [item] = await scanImages([url], cap);
      if (!item) return url;
      const mode = await promptOptimizeChoice([item], (s) => ({
        title: item.oversized ? i18n.t(($) => $.shared.useDownscalePrompt.largeImageTitle) : i18n.t(($) => $.shared.useDownscalePrompt.optimizeImageTitle),
        description: [
          i18n.t(($) => $.shared.useDownscalePrompt.imageLead, { size: formatBytes(s.totalBytes), w: item.w, h: item.h }),
          optimizeTail(s, false),
        ].join(' '),
        cancelLabel: i18n.t(($) => $.shared.useDownscalePrompt.keepOriginal),
      }));
      if (mode === 'off') return url;
      if (onEncoding) {
        onEncoding();
        return (await applyImageOptimize(url, mode, cap)) ?? url;
      }
      return withOptimizeProgress(1, async () => (await applyImageOptimize(url, mode, cap)) ?? url);
    },
    [promptOptimizeChoice],
  );

  /** Offer to shrink one world's oversized images. Returns the new world, or null when nothing changed.
   *  `onProgress(done, total)` fires per image once the user picks a re-encoding mode; a caller passing it
   *  owns the progress UI, otherwise the shared progress toast shows. An aborted `signal`
   *  (e.g. the caller unmounted mid-run) resolves to null — a canceled run is just "nothing changed". */
  const promptWorld = useCallback(
    async (world: World, onProgress?: (done: number, total: number) => void, signal?: AbortSignal): Promise<World | null> => {
      const { items } = await scanWorldImages(world);
      const mode = await promptOptimizeChoice(items, (s) => ({
        title: i18n.t(($) => $.shared.useDownscalePrompt.worldTitle),
        description: [
          i18n.t(($) => $.shared.useDownscalePrompt.worldLead, { scan: describeScan(s), size: formatBytes(s.totalBytes) }),
          optimizeTail(s, s.n > 1),
        ].join(' '),
        cancelLabel: i18n.t(($) => $.shared.useDownscalePrompt.keepAsIs),
      }));
      if (mode === 'off') return null;
      // The run starts now, before the first image lands, so a caller's progress shows from the choice on.
      onProgress?.(0, countWorldImages(world));
      try {
        const optimized = onProgress
          ? await applyWorldOptimize(world, mode, onProgress, signal)
          : await withOptimizeProgress(countWorldImages(world), (tick) =>
            applyWorldOptimize(world, mode, (done) => tick(done), signal),
          );
        if (mode === 'optimize') reportKeptImages(items, optimized);
        return optimized;
      } catch (error) {
        if ((error as DOMException).name === 'AbortError') return null;
        throw error;
      }
    },
    [promptOptimizeChoice],
  );

  /** Offer to shrink one entity's whole gallery in a single prompt (e.g. before publishing or after a
   *  download). Returns the entity — the same reference when nothing was re-encoded. */
  const promptEntity = useCallback(
    async (entity: Entity): Promise<Entity> => {
      const images = embeddedImageFiles(entity);
      const mode = await promptOptimizeChoice(await scanImages(images, IMAGE_CAPS.entity), (s) => ({
        title: s.n > 1
          ? i18n.t(($) => $.shared.useDownscalePrompt.entityTitle)
          : s.overCount > 0 ? i18n.t(($) => $.shared.useDownscalePrompt.largeImageTitle) : i18n.t(($) => $.shared.useDownscalePrompt.optimizeImageTitle),
        description: [
          i18n.t(($) => $.shared.useDownscalePrompt.entityLead, { scan: describeScan(s), size: formatBytes(s.totalBytes) }),
          optimizeTail(s, s.n > 1),
        ].join(' '),
        cancelLabel: i18n.t(($) => $.shared.useDownscalePrompt.keepAsIs),
      }));
      if (mode === 'off') return entity;
      return withOptimizeProgress(images.length, (tick) => {
        let done = 0;
        return applyEntityImagesOptimize(entity, mode, () => tick(++done));
      });
    },
    [promptOptimizeChoice],
  );

  /** The wording an import batch uses — shared by the world and image batch prompts. */
  const batchCopy = (s: OptimizeStats): PromptCopy => ({
    title: i18n.t(($) => $.shared.useDownscalePrompt.importTitle),
    description: [
      i18n.t(($) => $.shared.useDownscalePrompt.importLead, { scan: describeScan(s), size: formatBytes(s.totalBytes) }),
      optimizeTail(s, s.n > 1),
    ].join(' '),
    cancelLabel: i18n.t(($) => $.shared.useDownscalePrompt.keepAsIs),
  });

  /** One optimize choice for a batch of worlds — scans every world's images and prompts once. */
  const promptWorldsBatch = useCallback(
    async (worlds: World[]): Promise<OptimizeMode> => {
      const items = (await Promise.all(worlds.map(scanWorldImages))).flatMap((r) => r.items);
      return promptOptimizeChoice(items, batchCopy);
    },
    [promptOptimizeChoice],
  );

  /** One optimize choice for a batch of images (e.g. character portraits) against a shared cap. */
  const promptImagesBatch = useCallback(
    async (urls: string[], cap: ImageCap): Promise<OptimizeMode> => promptOptimizeChoice(await scanImages(urls, cap), batchCopy),
    [promptOptimizeChoice],
  );

  // Keep the prompt's content while it fades out (pending goes null on close, which would blank the text).
  const shown = useClosingSnapshot(!!pending, pending);

  const dialog = (
    <AlertDialog
      open={!!pending}
      onOpenChange={(o) => {
        if (o) return;
        // Radix requests close on every button too; suppress the cancel path when an action just fired so an
        // in-flight re-encode isn't overridden by a dismiss-cancel.
        if (confirmingRef.current) {
          confirmingRef.current = false;
          return;
        }
        pending?.cancel();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{shown?.title}</AlertDialogTitle>
          <AlertDialogDescription>{shown?.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => pending?.cancel()}>{shown?.cancelLabel ?? t(($) => $.shared.buttons.cancel)}</AlertDialogCancel>
          {shown?.actions.map((a) => (
            <AlertDialogAction
              key={a.label}
              onClick={() => {
                confirmingRef.current = true;
                a.run();
              }}
            >
              {a.label}
            </AlertDialogAction>
          ))}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  return { promptImage, promptEntity, promptWorld, promptWorldsBatch, promptImagesBatch, dialog };
}
