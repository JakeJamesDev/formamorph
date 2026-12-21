import { useCallback, useRef, useState, type ReactNode } from 'react';
import { toast } from 'react-toastify';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { toastError } from '@/lib/linkToast';
import ConnectReferencesModal from '@/components/modals/ConnectReferencesModal';
import { ImportComponentModal } from '@/components/modals/ImportComponentModal';
import { addCopyToStoredWorld, storedWorldReferences } from '@/lib/addToStoredWorld';
import { blueprintChipsRemovedNotice } from '@/lib/blueprintChips';
import type { CardArrival } from '@/lib/arrivalContent';
import { associationRows, type AssociationRow } from '@/lib/componentImport';
import { commitArrival, judgeArrival, type Arrival } from '@/lib/libraryArrival';
import { offerNewerContentUpdate } from '@/lib/needsVersion';
import type { ComponentFileLinks } from '@/lib/componentFileLinks';
import type { LibrarySource, LinkableContent } from '@/lib/linkedContent';
import { saveCopyToLibrary, saveDownloadToLibrary, type LibraryKind } from '@/lib/librarySources';
import { carriedPlaceholders } from '@/lib/placeholderHomes';
import { useComponentUpdates } from '@/lib/useComponentUpdates';
import {
  planConnections, suggestedChoices,
  type ConnectionPlan, type ReferenceChoices, type ReferenceRow,
} from '@/lib/worldReferences';
import WorldStorageService from '@/services/WorldStorageService';
import type { LibraryDetails } from '@/types';

/** What the host supplies so the review can hand a world off to Community Creations. */
export interface ComponentFileImportOptions {
  /** Open Community Creations on one world listing, where the ordinary download flow takes over. */
  onFindWorld: (listingId: string) => void;
  /** A component landed in the library, so the host can refresh its grid. */
  onImported: (kind: LibraryKind) => void;
}

/** The file under review, with what it says about where it came from. */
interface PendingImport {
  arrival: Extract<Arrival, { verdict: 'new' }>;
  rows: AssociationRow[];
}

/** One world still waiting for its copy, once the library item exists. */
interface PendingWorld {
  worldId: string;
  worldName: string;
}

/** The connection step in flight, for the one world it is about. */
interface ConnectFlow extends PendingWorld {
  rows: ReferenceRow[];
}

/** An empty plan: every reference the world already answers, and nothing to create. */
const NOTHING_TO_CONNECT: ConnectionPlan = {
  placeholders: {}, locations: {}, newLocations: [], newPlaceholders: [],
};

/**
 * Importing one component file into the library, with the worlds it says it suits.
 *
 * The file's associations are claims, not links. A world is linked because the player ticked it here, and
 * a world this machine has not got is downloaded through Community Creations rather than from the file.
 * A file whose source already has a library item is not a new component at all: it is judged against that
 * item, and the update review or the replace question answers it.
 */
export function useComponentFileImport({ onFindWorld, onImported }: ComponentFileImportOptions) {
  const { t } = useTranslation('game');
  const [pending, setPending] = useState<PendingImport | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [connect, setConnect] = useState<ConnectFlow | null>(null);
  const [choices, setChoices] = useState<ReferenceChoices>({});
  const { reviewImportedFile, updateDialog } = useComponentUpdates();

  // What the remaining worlds need, held outside render because the connection step walks them one by one.
  const queue = useRef<PendingWorld[]>([]);
  const placing = useRef<{ content: LinkableContent; source: LibrarySource } | null>(null);

  /** Write one world's copy, reporting a world that could not take it without stopping the rest. */
  const place = useCallback(async (world: PendingWorld, plan: ConnectionPlan) => {
    const held = placing.current;
    if (!held) return;
    try {
      const { blueprintChipsDropped } = await addCopyToStoredWorld(world.worldId, held.content, held.source, plan);
      if (blueprintChipsDropped) toast.info(blueprintChipsRemovedNotice(blueprintChipsDropped, 'import'));
    } catch (error) {
      console.error('Could not add the imported component to a world:', error);
      toastError(error, { headline: i18n.t(($) => $.game.useComponentFileImport.addToWorldFailed, { name: held.source.name, world: world.worldName }) });
    }
  }, []);

  /** Take the next world off the queue: straight in where it answers everything, else ask. */
  const advance = useCallback(async () => {
    const held = placing.current;
    for (;;) {
      const next = queue.current.shift();
      if (!next || !held) {
        placing.current = null;
        setConnect(null);
        setChoices({});
        return;
      }
      let rows: ReferenceRow[] = [];
      try {
        rows = await storedWorldReferences(next.worldId, held.content);
      } catch (error) {
        console.error('Could not read what a world already answers:', error);
      }
      if (!rows.length) {
        await place(next, NOTHING_TO_CONNECT);
        continue;
      }
      setChoices(suggestedChoices(rows));
      setConnect({ ...next, rows });
      return;
    }
  }, [place]);

  /** Review one component file. */
  const reviewFile = useCallback(async (
    kind: LibraryKind, content: LinkableContent, links: ComponentFileLinks, libraryDetails?: LibraryDetails,
    card?: Omit<CardArrival, 'links'>,
  ) => {
    let arrival: Arrival;
    try {
      arrival = await judgeArrival(kind, content, { kind: 'file', links, libraryDetails, ...card });
      if (arrival.verdict !== 'new') {
        // Not a new component: the player already holds its source, so this is a revision of it.
        await reviewImportedFile(arrival, { onStored: () => onImported(kind) });
        return;
      }
    } catch (error) {
      if (!offerNewerContentUpdate(error)) toastError(error, i18n.t(($) => $.game.useComponentFileImport.addToLibraryFailed));
      return;
    }
    const worlds = await WorldStorageService.getWorldMetadata().catch(() => []);
    setSelected([]);
    setPending({ arrival, rows: associationRows(links.associations ?? [], worlds) });
  }, [onImported, reviewImportedFile]);

  /**
   * Put one file's content in the library.
   *
   * A file that names a listing lands as a copy of that listing, so a later check can tell it is behind
   * and a second import of the same listing refreshes the copy rather than leaving two rows of one name.
   * One with no listing behind it is simply the player's own item.
   *
   * @param kind - Which library the file belongs to
   * @param content - The file's content
   * @param links - What the file says about where it came from
   * @returns The library item, as the copies that follow it name it
   */
  const storeFile = useCallback(async (
    kind: LibraryKind, content: LinkableContent, links: ComponentFileLinks, libraryDetails?: LibraryDetails,
  ): Promise<LibrarySource> => {
    const listing = links.source?.sourceId;
    if (!listing) return saveCopyToLibrary(content, carriedPlaceholders(content), [], libraryDetails);
    const installed = await saveDownloadToLibrary(kind, content, {
      sourceId: listing,
      ...(links.source?.sourceName ? { name: links.source.sourceName } : {}),
    }, libraryDetails);
    return {
      id: installed.libraryId,
      name: installed.name,
      revision: installed.revision,
      owned: false,
      sourceId: installed.sourceId,
    };
  }, []);

  /** Give each world a copy of the stored content, linked to its library item. */
  const placeIn = useCallback(async (worlds: PendingWorld[], content: LinkableContent, source: LibrarySource) => {
    if (!worlds.length) return;
    queue.current = [...worlds];
    placing.current = { content, source };
    await advance();
  }, [advance]);

  /** Store the reviewed file, then give each ticked world its copy. */
  const confirmImport = useCallback(async () => {
    const review = pending;
    setPending(null);
    if (!review) return;
    const { arrival, rows } = review;
    const { kind } = arrival;
    const chosen = new Set(selected);
    const worlds = rows
      .filter((row) => row.worldId && chosen.has(row.listingId))
      .map((row) => ({ worldId: row.worldId!, worldName: row.worldName ?? row.name }));

    let result;
    try {
      result = await commitArrival(arrival);
      // The library gained the item while the dialog was open, so the file is a revision of it now.
      if (result.status === 'stale') {
        const held = result.arrival.verdict === 'new' ? undefined : result.arrival.held;
        // A world that links the item already is the review's to answer.
        const linked = new Set(held ? (await WorldStorageService.linkedCopies(held.id)).map((copy) => copy.worldId) : []);
        const unlinked = worlds.filter((world) => !linked.has(world.worldId));
        await reviewImportedFile(result.arrival, {
          onStored: () => onImported(kind),
          onSettled: (item, content) => { void placeIn(unlinked, content, item); },
        });
        return;
      }
    } catch (error) {
      toastError(error, i18n.t(($) => $.game.useComponentFileImport.addToLibraryFailed));
      return;
    }

    onImported(kind);
    toast.success(i18n.t(($) => $.game.useComponentFileImport.savedToLibrary, { name: result.item.name }));
    await placeIn(worlds, result.content, result.item);
  }, [onImported, pending, placeIn, reviewImportedFile, selected]);

  const dialogs: ReactNode = (
    <>
      <ImportComponentModal
        kind={pending?.arrival.kind ?? null}
        name={pending?.arrival.content.name ?? ''}
        rows={pending?.rows ?? []}
        selected={selected}
        offline={typeof navigator !== 'undefined' && navigator.onLine === false}
        onToggle={(listingId, on) => setSelected((held) => (
          on ? [...held.filter((id) => id !== listingId), listingId] : held.filter((id) => id !== listingId)
        ))}
        onFind={(listingId) => { setPending(null); onFindWorld(listingId); }}
        onCancel={() => setPending(null)}
        onConfirm={() => { void confirmImport(); }}
      />
      <ConnectReferencesModal
        rows={connect?.rows ?? null}
        choices={choices}
        confirmLabel={t(($) => $.game.useComponentFileImport.connectAndAdd)}
        onChoose={(key, value) => setChoices((held) => ({ ...held, [key]: value }))}
        onCancel={() => {
          // Backing out leaves this world without the copy; the rest of the queue still runs.
          setConnect(null);
          setChoices({});
          void advance();
        }}
        onConfirm={() => {
          const flow = connect;
          setConnect(null);
          void (async () => {
            if (flow) await place(flow, planConnections(flow.rows, choices));
            setChoices({});
            await advance();
          })();
        }}
      />
      {updateDialog}
    </>
  );

  return { reviewFile, storeFile, dialogs };
}
