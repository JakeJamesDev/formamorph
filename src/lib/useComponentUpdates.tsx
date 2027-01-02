import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { toast } from 'react-toastify';
import { i18n } from '@/i18n/instance';
import { toastError } from '@/lib/linkToast';
import { UpdateAvailableDialog, type IncomingFile } from '@/components/modals/UpdateAvailableDialog';
import { affectedCopies, type LiveWorld } from '@/lib/componentUpdateRun';
import type { UpdateRow } from '@/lib/componentUpdates';
import type { SupporterCopyTarget } from '@/lib/supporterCopy';
import { libraryItemData, libraryItems, type LibraryKind } from '@/lib/librarySources';
import { commitArrival, nextRevision, type Arrival } from '@/lib/libraryArrival';
import { useMountedRef } from '@/lib/useMountedRef';
import { offerContentUpdate } from '@/lib/needsVersion';
import { readCarriedVrm, type PortableEntity } from '@/lib/entityVrmCarry';
import { assetHash } from '@/lib/libraryVrm';
import { withVrmPick } from '@/lib/worldVrmStore';
import { ReplaceLibraryItemDialog, type ReplaceAsk } from '@/components/modals/ReplaceLibraryItemDialog';
import ModelStorageService from '@/services/ModelStorageService';
import type { LibrarySource, LinkableContent } from '@/lib/linkedContent';

/** One review in progress: the item checked, its content, and the worlds behind it. */
interface Review {
  source: LibrarySource;
  sourceData: LinkableContent | null;
  rows: UpdateRow[];
  /** Present when the content under review came from an imported file. */
  incoming?: IncomingFile;
  /** Runs when the review closes. */
  onClosed?: () => void;
}

/** What an imported file's caller hears. */
export interface ImportOutcome {
  /** After each write. */
  onStored: () => void;
  /** Once the library item holds the file's content: after a review closes, else at once. */
  onSettled?: (item: LibrarySource, content: LinkableContent) => void;
}

const reportImportFailure = (error: unknown) =>
  toastError(error, i18n.t(($) => $.game.useComponentFileImport.addToLibraryFailed));

/**
 * The incoming content as the review compares it. A carried Avatar reads as the library Avatar with the same
 * file, or under its own name; only a commit adds it.
 */
async function reviewForm(content: LinkableContent): Promise<{ content: LinkableContent; avatar?: IncomingFile['avatar'] }> {
  if ('entries' in content) return { content };
  const { vrm, ...rest } = content as PortableEntity;
  const carried = readCarriedVrm(vrm);
  if (!carried) return { content: rest };
  const hash = await assetHash(carried.file);
  const held = [...await ModelStorageService.getModelHashes()].find(([, model]) => model.hash === hash);
  const id = held?.[0] ?? `carried:${hash}`; // eslint-disable-line i18next/no-literal-string -- a stand-in id
  return {
    content: withVrmPick(rest, { kind: 'library', id }),
    ...(held ? {} : { avatar: [id, { name: carried.name, hash }] }),
  };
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
  const [ask, setAsk] = useState<ReplaceAsk | null>(null);
  const mounted = useMountedRef();

  // The editor rebuilds `live` on every keystroke, so the check reads it rather than depending on it.
  const liveRef = useRef(live);
  liveRef.current = live;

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
   * Act on an imported file whose item the library holds, or held when the file was judged.
   *
   * With worlds using the item, the update review opens and nothing is written until Apply Updates. Else the
   * file is saved, after a question where it replaces changes. A stale answer is judged again from the start.
   *
   * @param arrival - The judged file
   * @param outcome - What the caller hears
   * @param agreed - The revision of an edited copy the player agreed to replace
   */
  const reviewImportedFile = useCallback(async function settle(
    arrival: Arrival, outcome: ImportOutcome, agreed?: string,
  ): Promise<void> {
    const { kind } = arrival;
    if (arrival.verdict === 'locked') {
      offerContentUpdate(kind, arrival.format);
      return;
    }

    /** Commit, toasting on success. A stale answer goes around again. */
    const save = async (success: () => void) => {
      const result = await commitArrival(arrival);
      if (result.status === 'stale') return settle(result.arrival, outcome, agreed);
      outcome.onStored();
      success();
      outcome.onSettled?.(result.item, result.content);
    };

    if (arrival.verdict === 'new') {
      return save(() => toast.success(i18n.t(($) => $.game.useComponentFileImport.savedToLibrary, { name: arrival.content.name })));
    }
    const { held } = arrival;
    const updated = () => toast.success(i18n.t(($) => $.game.useComponentUpdates.updatedFromFile, { name: held.name }));
    if (arrival.verdict === 'same') {
      // With no new credits the commit writes nothing.
      return save(arrival.creditsDiffer ? updated : () => {
        toast.info(i18n.t(($) => $.game.useComponentUpdates.alreadyHasContent, { name: held.name }));
      });
    }

    // One marker for the whole review, so a retry writes the same revision rather than a second one.
    const revision = nextRevision(held.revision);
    const source: LibrarySource & SupporterCopyTarget = { ...held, revision };
    const rows = await affectedCopies(source, liveRef.current);
    if (!rows.length) {
      if (arrival.verdict === 'edited' && agreed !== held.revision) {
        if (!mounted.current) return;
        setAsk({ kind, name: held.name, confirm: () => {
          void settle(arrival, outcome, held.revision).catch(reportImportFailure);
        } });
        return;
      }
      return save(updated);
    }

    const preview = await reviewForm(arrival.content);
    if (!mounted.current) return;
    const differs = kind === 'dictionary'
      ? i18n.t(($) => $.game.useComponentUpdates.fileDiffersDictionary, { name: held.name })
      : i18n.t(($) => $.game.useComponentUpdates.fileDiffersEntity, { name: held.name });
    let stored: { item: LibrarySource; content: LinkableContent } | undefined;
    setReview({
      source,
      onClosed: () => { if (stored) outcome.onSettled?.(stored.item, stored.content); },
      sourceData: preview.content,
      rows,
      incoming: {
        label: i18n.t(($) => $.game.useComponentUpdates.incomingLabel),
        description: arrival.verdict === 'edited'
          ? `${differs} ${i18n.t(($) => $.game.useComponentUpdates.replacesChanges)}`
          : differs,
        avatar: preview.avatar,
        commit: async () => {
          const result = await commitArrival(arrival, { revision });
          if (result.status === 'stale') {
            if (!mounted.current) return null;
            setReview(null);
            void settle(result.arrival, outcome, agreed).catch(reportImportFailure);
            return null;
          }
          outcome.onStored();
          stored = result;
          return result.content;
        },
      },
    });
  }, [mounted]);

  // Rebuilt only for what the dialogs show, so a host's edit redraws no closed dialog.
  const liveNames = review ? live?.map((world) => `${world.id}:${world.name}`).join('|') : undefined;
  const updateDialog: ReactNode = useMemo(() => {
    void liveNames;
    return (
      <UpdateAvailableDialog
        source={review?.source ?? null}
        sourceData={review?.sourceData ?? null}
        rows={review?.rows ?? []}
        live={liveRef.current}
        incoming={review?.incoming}
        onClose={() => {
          setReview(null);
          review?.onClosed?.();
        }}
      />
    );
  }, [review, liveNames]);

  const dialogs: ReactNode = useMemo(() => (
    <>
      {updateDialog}
      <ReplaceLibraryItemDialog ask={ask} onClose={() => setAsk(null)} />
    </>
  ), [updateDialog, ask]);

  return { checkForUpdates, reviewImportedFile, updateDialog: dialogs };
}
