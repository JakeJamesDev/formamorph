import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { toast } from 'react-toastify';
import { i18n } from '@/i18n/instance';
import { toastError } from '@/lib/linkToast';
import { UpdateAvailableDialog, type IncomingFile } from '@/components/modals/UpdateAvailableDialog';
import { affectedCopies, type LiveWorld } from '@/lib/componentUpdateRun';
import type { UpdateRow } from '@/lib/componentUpdates';
import {
  libraryItemData, libraryItems, replaceLibraryItemContent, type LibraryKind,
} from '@/lib/librarySources';
import type { LibrarySource, LinkableContent } from '@/lib/linkedContent';
import type { LibraryDetails } from '@/types';
import { libraryItemDetails } from '@/lib/librarySources';
import { mergeCardIntoHeld, sameArrivingContent, type CardArrival } from '@/lib/arrivalContent';

/** One review in progress: the item checked, its content, and the worlds behind it. */
interface Review {
  source: LibrarySource;
  sourceData: LinkableContent | null;
  rows: UpdateRow[];
  /** Present when the content under review came from an imported file. */
  incoming?: IncomingFile;
}

/**
 * Check for Updates, and the review it opens.
 *
 * The check compares one library item's revision against every world copy that follows it. A check that
 * finds nothing says so and opens nothing; a check that finds something opens the review, where the
 * player answers per world.
 *
 * @param live - Worlds held in memory, whose copies the review reads and writes there
 */
export function useComponentUpdates(live?: LiveWorld[]) {
  const [review, setReview] = useState<Review | null>(null);

  // The editor rebuilds `live` on every keystroke, so the check reads it rather than depending on it.
  const liveRef = useRef(live);
  useEffect(() => { liveRef.current = live; });

  const checkForUpdates = useCallback(async (kind: LibraryKind, libraryId: string) => {
    try {
      const item = (await libraryItems(kind)).find((row) => row.id === libraryId);
      if (!item) {
        toast.error(i18n.t(($) => $.game.useComponentUpdates.copySourceDeleted));
        return;
      }
      const rows = await affectedCopies(item, liveRef.current);
      if (!rows.length) {
        toast.info(i18n.t(($) => $.game.useComponentUpdates.upToDate, { name: item.name }));
        return;
      }
      setReview({ source: item, sourceData: await libraryItemData(kind, libraryId), rows });
    } catch (error) {
      toastError(error, i18n.t(($) => $.game.useComponentUpdates.checkFailed));
    }
  }, []);

  /**
   * Review an imported file against the library item its source already has here.
   *
   * The file is the incoming revision: nothing is written until Apply Updates, which saves it to the
   * library item and then runs each world's answer. A file that matches the item changes nothing, and a
   * file no world holds a copy of is simply saved. An entity keeps the held values of the fields a card
   * cannot carry.
   *
   * @param kind - Which library the item is in
   * @param libraryId - The library item the file's source names here
   * @param content - The file's content
   * @param arrival - What the file says about where it came from
   */
  const reviewImportedFile = useCallback(async (
    kind: LibraryKind, libraryId: string, content: LinkableContent, arrival: CardArrival, libraryDetails?: LibraryDetails,
  ) => {
    const item = (await libraryItems(kind)).find((row) => row.id === libraryId);
    // Without the held content the file would replace fields it cannot carry.
    const held = item && await libraryItemData(kind, libraryId);
    if (!item || !held) throw new Error(i18n.t(($) => $.game.useComponentUpdates.fileSourceDeleted));

    const existingDetails = libraryDetails ? await libraryItemDetails(kind, libraryId) : undefined;
    const details = libraryDetails ? { ...existingDetails, ...libraryDetails } : undefined;
    if (await sameArrivingContent(content, held, { kind: 'file', ...arrival })) {
      if (details && JSON.stringify(details) !== JSON.stringify(existingDetails)) {
        await replaceLibraryItemContent(kind, libraryId, held, new Date().toISOString(), details);
        toast.success(i18n.t(($) => $.game.useComponentUpdates.updatedFromFile, { name: item.name }));
        return;
      }
      toast.info(i18n.t(($) => $.game.useComponentUpdates.alreadyHasContent, { name: item.name }));
      return;
    }

    // The worlds get this too, so their copies keep what the card cannot carry.
    const replacement = !('entries' in held) && !('entries' in content)
      ? await mergeCardIntoHeld(content, held, arrival)
      : content;
    // One marker for the whole review, so a retry writes the same revision rather than a second one.
    const revision = new Date().toISOString();
    const commit = () => replaceLibraryItemContent(kind, libraryId, replacement, revision, details);
    const source: LibrarySource = { ...item, revision };
    const rows = await affectedCopies(source, liveRef.current);
    if (!rows.length) {
      await commit();
      toast.success(i18n.t(($) => $.game.useComponentUpdates.updatedFromFile, { name: item.name }));
      return;
    }

    setReview({
      source,
      sourceData: replacement,
      rows,
      incoming: {
        label: i18n.t(($) => $.game.useComponentUpdates.incomingLabel),
        description: kind === 'dictionary'
          ? i18n.t(($) => $.game.useComponentUpdates.fileDiffersDictionary, { name: item.name })
          : i18n.t(($) => $.game.useComponentUpdates.fileDiffersEntity, { name: item.name }),
        commit,
      },
    });
  }, []);

  const updateDialog: ReactNode = (
    <UpdateAvailableDialog
      source={review?.source ?? null}
      sourceData={review?.sourceData ?? null}
      rows={review?.rows ?? []}
      live={live}
      incoming={review?.incoming}
      onClose={() => setReview(null)}
    />
  );

  return { checkForUpdates, reviewImportedFile, updateDialog };
}
