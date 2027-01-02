import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { toast } from 'react-toastify';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { toastError } from '@/lib/linkToast';
import { HelpTopicModal } from '@/components/HelpButton';
import ConnectReferencesModal from '@/components/modals/ConnectReferencesModal';
import DictionaryEditorModal from '@/components/modals/DictionaryEditorModal';
import EntityEditorModal from '@/components/modals/EntityEditorModal';
import ImportContentModal from '@/components/modals/ImportContentModal';
import LinkToLibraryModal from '@/components/modals/LinkToLibraryModal';
import { ReplaceLibraryItemDialog, type ReplaceAsk } from '@/components/modals/ReplaceLibraryItemDialog';
import type { LibraryPick } from '@/components/modals/AddFromLibraryModal';
import { parseDictionaryImport, readDictionaryImportRaw } from '@/lib/dictionaryFile';
import { readLibraryDetails } from '@/lib/contentAuthor';
import { contentLinkStatusLine } from '@/lib/contentLink';
import { isHelpSeen } from '@/lib/helpSeenStore';
import { withCarriedRoutine } from '@/lib/entityPresence';
import { namedPlacesOf, withMembership } from '@/lib/entityPlaces';
import { adoptCardVrm, importCharacterFile, type CardVrmFields } from '@/lib/entityFile';
import { readComponentFileLinks, type ComponentFileLinks } from '@/lib/componentFileLinks';
import { commitArrival, heldState, judgeArrival, type Arrival, type FileOrigin } from '@/lib/libraryArrival';
import { offerContentUpdate, offerNewerContentUpdate } from '@/lib/needsVersion';
import { followedLibraryId } from '@/lib/publishLinks';
import { randomUUID } from '@/lib/uuid';
import { parseJsonText } from '@/lib/jsonFileWorkerUtils';
import { importReportToast } from '@/lib/importFiles';
import { isEmptyImportReport, type ImportReport } from '@/lib/importReport';
import type { LiveWorld } from '@/lib/componentUpdateRun';
import { useComponentUpdates } from '@/lib/useComponentUpdates';
import {
  contentMatchesSource, linkToSource, routinePlacesOf, unlink,
  type LibrarySource, type LinkableContent,
} from '@/lib/linkedContent';
import {
  kindOf, libraryItemData, loadLinkedSources, saveCopyToLibrary, type LibraryKind,
} from '@/lib/librarySources';
import { describePlaceholders } from '@/lib/placeholders';
import {
  repointLinked,
} from '@/lib/placeholderHomes';
import {
  planConnections, suggestedChoices, unresolvedReferences,
  type ConnectionPlan, type ReferenceChoices, type ReferenceRow,
} from '@/lib/worldReferences';
import { traitWorldOf } from '@/lib/portableTraits';
import { blueprintChipsRemovedNotice } from '@/lib/blueprintChips';
import { useMountedRef } from '@/lib/useMountedRef';
import { NEXT_ASK_MS } from '@/lib/useLibraryDownload';
import { openWorldBlock } from '@/lib/supporterCopy';
import { loadVrmLookup } from '@/lib/libraryVrm';
import { toastReadError } from '@/lib/arrivalReadNotice';
import { applyArrivals, loadArrivals, type ArrivalReads, type ArrivalWorld } from '@/lib/worldArrival';
import { applyLibrarySync, planLibrarySync, recordBaselines, recordRepair, type SyncBaselines } from '@/lib/librarySync';
import { useAvatarRepair, useOpeningReadNotice } from '@/lib/useAvatarRepair';
import { loadMediaLookup } from '@/lib/libraryMedia';
import type {
  Daypart, Dictionary, Entity, GameLocation, Item, MediaList, Placeholder, PlaceholderGroup, Stat, StatGroup, SupporterCopyMarker, Trait, TraitGroup,
  WorldOption, WorldVrmStore, WorldWeather,
} from '@/types';

const HELP_TOPIC = 'library.linkedContent';

/** One entry in the selected item's dropdown. */
export interface LinkMenuItem {
  label: string;
  onClick: () => void;
  /** Shows the item disabled, with this reason as its tooltip. */
  disabledTip?: string | null;
}

/** What the selected item's split button shows and does, for the state the item is in. */
export interface SelectedContentControl {
  faceLabel: string;
  faceTip: string;
  onFace: () => void;
  menu: LinkMenuItem[];
}

/** What the editor supplies so the flow can put content into the world it is editing. */
interface LibraryLinkingOptions {
  /** The world being edited, which an update review names among the worlds a source reaches. */
  worldId: string;
  worldName: string;
  /** The load the world came from, as `GameDataContext.worldLoad`. Each one is repaired once; without one, nothing is. */
  worldLoad?: object | null;
  /** Whether a load was called that is not on screen yet. */
  isLoadPending?: () => boolean;
  entities: Entity[];
  dictionaries: Dictionary[];
  /** The world's combined placeholder pool, which the copies' chips currently point at. */
  placeholders: Placeholder[];
  /** The world's shared list on its own — what an arriving copy's world-owned references resolve against. */
  worldPlaceholders: Placeholder[];
  /** The world's placeholder folders, which say which shared placeholders are blueprints. */
  placeholderGroups: PlaceholderGroup[];
  locations: GameLocation[];
  /** The world's own traits and groups, which an entity's owned trait Conditions name or bind to. */
  traits: Trait[];
  traitGroups: TraitGroup[];
  /** The world's stats and stat groups, which an entity's stat Links name or bind to. */
  stats: Stat[];
  statGroups: StatGroup[];
  /** The world's items and Options, which an entity's item and Option Conditions name or bind to. */
  items: Item[];
  worldOptions: WorldOption[];
  /** The world's Weather block and Default Time, which a library entity's weather and time Conditions read. */
  weather?: WorldWeather;
  defaultTime?: Daypart;
  updateEntity: (entity: Entity) => void;
  updateDictionary: (book: Dictionary) => void;
  setEntities: (entities: Entity[]) => void;
  setDictionaries: (dictionaries: Dictionary[]) => void;
  /** Place a copy whose references are already resolved, and select it. The editor owns where it lands. */
  addEntityToWorld: (entity: Entity) => void;
  addBookToWorld: (book: Dictionary) => void;
  addPlaceholder: (placeholder: Placeholder) => void;
  addLocation: (location: GameLocation) => void;
  /** The world's Avatar store, which copies' Avatar picks name and library Avatars are embedded in. */
  vrmStore: WorldVrmStore | undefined;
  setVrmStore: (store: WorldVrmStore | undefined) => void;
  /** The world's Media List, which arriving copies' pictures are placed in and saved copies' links resolve against. */
  mediaList: MediaList | undefined;
  setMediaList: (list: MediaList | undefined) => void;
  /** Tell the world which library items the author owns, so an edit to a copy of one stays Linked. */
  setOwnedLibraryIds: (ids: Iterable<string>) => void;
  /** Reopen the library picker on the picks the author already made, for Back out of the connection step. */
  reopenPicker: (kind: LibraryKind) => void;
  /** Export the selected item through the editor's existing file flow. */
  exportEntity: (entity: Entity) => void;
  exportDictionary: (book: Dictionary) => void;
  /** Why each kind may not be exported from this world, null when it may. */
  exportBlocks?: { entity: string | null; dictionary: string | null };
  /** The edited world's Supporter Copy marker: undefined while unread, null for a plain world. */
  supporterCopy: SupporterCopyMarker | null | undefined;
}

/** One copy waiting on the connection step, with the library item it follows where it kept a link. */
interface PendingAdd {
  kind: LibraryKind;
  item: LinkableContent;
  source?: LibrarySource;
}

/** An imported file on its way through the library, which nothing has written yet. */
interface FileImport {
  arrival: Arrival;
  /** Runs once the library holds the file and the world has its copy. */
  done: () => void;
  /** The revision of the held item the player agreed to replace. */
  agreed?: string;
  /** The connection answers already confirmed, when the library changed before they were stored. */
  answered?: ReferenceChoices;
}

/** The content the library will hold for an arrival, which the connection step reads. */
const arrivingContent = (arrival: Exclude<Arrival, { verdict: 'locked' }>): LinkableContent =>
  (arrival.verdict === 'same' ? arrival.heldContent : arrival.content);

/** `value` as the last write left it, until a render brings a new one. */
function useLiveValue<T>(value: T) {
  const live = useRef(value);
  const rendered = useRef(value);
  if (rendered.current !== value) {
    rendered.current = value;
    live.current = value;
  }
  return live;
}

/** A world's own copy of library content, under fresh ids. */
function worldCopy(content: LinkableContent, source: LibrarySource): LinkableContent {
  const link = linkToSource(source);
  if (kindOf(content) === 'entity') return { ...(content as Entity), id: randomUUID(), link };
  const book = content as Dictionary;
  return { ...book, id: randomUUID(), entries: book.entries.map((entry) => ({ ...entry, id: randomUUID() })), link };
}

/** The connection step in flight: adding new content, or repairing a copy the world already holds. */
interface ConnectFlow {
  rows: ReferenceRow[];
  /** Adding: the copies waiting to go in. */
  pending: PendingAdd[];
  /** Adding: what Load read for them. */
  reads?: ArrivalReads;
  /** Repairing: the world's copy, and the library item it follows. */
  repair?: { copy: LinkableContent; source: LinkableContent };
  /** Adding from a file, which has no picker to go back to. */
  fromFile?: boolean;
  /** The file the library stores once the step is confirmed. */
  file?: FileImport;
}

/**
 * The World Editor's local library links: saving a copy out to the library, adding copies back in with or
 * without a link, reconnecting an independent copy, unlinking, and taking the author's own library saves
 * into the world's linked copies.
 *
 * A link made here is committed by the next world save, which is what `pending` reports until then.
 */
export function useLibraryLinking(options: LibraryLinkingOptions) {
  const { t } = useTranslation('game');
  // The list state and its setters are read through the ref below, so the synchronization pass can run
  // from an effect without re-running on every edit.
  const { updateEntity, updateDictionary, exportBlocks } = options;
  const { traits, traitGroups, entities, stats, statGroups, items, worldOptions, worldPlaceholders, weather, defaultTime } = options;
  const traitWorld = useMemo(
    () => ({ traits, traitGroups, entities, stats, statGroups, items, options: worldOptions, placeholders: worldPlaceholders, weather, defaultTime }),
    [traits, traitGroups, entities, stats, statGroups, items, worldOptions, worldPlaceholders, weather, defaultTime],
  );

  const [pendingIds, setPendingIds] = useState<string[]>([]);
  const [linkPickerFor, setLinkPickerFor] = useState<LinkableContent | null>(null);
  const [libraryEditor, setLibraryEditor] = useState<{ kind: LibraryKind; id: string } | null>(null);
  const [importReview, setImportReview] = useState<{
    kind: LibraryKind; item: LinkableContent;
    /** A card's Avatar, held until the review is confirmed. */
    vrm?: CardVrmFields;
    /** What the file says about where it came from, with a card's opening ids. */
    origin: FileOrigin;
    othersListing: boolean;
    fileName: string;
    report: ImportReport;
  } | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [ask, setAsk] = useState<ReplaceAsk | null>(null);
  const [connect, setConnect] = useState<ConnectFlow | null>(null);
  const [choices, setChoices] = useState<ReferenceChoices>({});
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const importKindRef = useRef<LibraryKind>('entity');

  const latest = useRef(options);
  useEffect(() => { latest.current = options; });
  const mounted = useMountedRef();
  const askTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(askTimer.current), []);

  // The world as the last write left it: a review or an add writes several times before the world re-renders.
  const liveEntities = useLiveValue(options.entities);
  const liveDictionaries = useLiveValue(options.dictionaries);
  const livePlaceholders = useLiveValue(options.worldPlaceholders);
  const liveStore = useLiveValue(options.vrmStore);
  const liveMedia = useLiveValue(options.mediaList);

  /** The edited world as an arrival reads it. */
  const arrivalWorld = useCallback(() => {
    const current = latest.current;
    return {
      entities: liveEntities.current, dictionaries: liveDictionaries.current, placeholders: livePlaceholders.current,
      placeholderGroups: current.placeholderGroups, locations: current.locations, traits: current.traits,
      traitGroups: current.traitGroups, stats: current.stats, statGroups: current.statGroups, items: current.items,
      options: current.worldOptions, worldOverview: { vrmStore: liveStore.current, mediaList: liveMedia.current },
    };
  }, [liveDictionaries, liveEntities, liveMedia, livePlaceholders, liveStore]);

  /** Write the new shared placeholders and the stores an arrival left behind. */
  const writeBeside = useCallback((next: ArrivalWorld) => {
    const current = latest.current;
    const placeholders = next.placeholders ?? [];
    placeholders.slice(livePlaceholders.current.length).forEach(current.addPlaceholder);
    livePlaceholders.current = placeholders;
    const { vrmStore, mediaList } = next.worldOverview ?? {};
    if (vrmStore !== liveStore.current) {
      liveStore.current = vrmStore;
      current.setVrmStore(vrmStore);
    }
    if (mediaList !== liveMedia.current) {
      liveMedia.current = mediaList;
      current.setMediaList(mediaList);
    }
  }, [liveMedia, livePlaceholders, liveStore]);

  /** Write what an update changed. The whole list goes back, so no copy becomes a Local Replacement. */
  const writeUpdated = useCallback((next: ArrivalWorld) => {
    const current = latest.current;
    const { entities = [], dictionaries = [] } = next;
    if (entities !== liveEntities.current) {
      liveEntities.current = entities;
      current.setEntities(entities);
    }
    if (dictionaries !== liveDictionaries.current) {
      liveDictionaries.current = dictionaries;
      current.setDictionaries(dictionaries);
    }
    writeBeside(next);
  }, [liveDictionaries, liveEntities, writeBeside]);

  // The editor's own world, so an update review reads and writes its copy in memory rather than reaching
  // for what the last world save left in storage.
  const live: LiveWorld = { id: options.worldId, name: options.worldName, read: arrivalWorld, write: writeUpdated };
  const { checkForUpdates, updateDialog } = useComponentUpdates([live]);

  // One set for each load. The repair gives a reloaded copy new Avatar ids, which an older baseline would read as an edit.
  const baselines = useRef<{ load: object | null | undefined; of: SyncBaselines }>({ load: undefined, of: new Map() });
  const baselinesFor = useCallback((load: object | null | undefined) => {
    if (baselines.current.load !== load) baselines.current = { load, of: new Map() };
    return baselines.current.of;
  }, []);
  const reportRead = useOpeningReadNotice(options.worldLoad);
  useAvatarRepair({
    worldId: options.worldId, worldLoad: options.worldLoad, isLoadPending: options.isLoadPending, read: arrivalWorld,
    onReadError: (error) => reportRead('repair', error),
    write: (repaired, before) => {
      recordRepair(baselinesFor(options.worldLoad), before, repaired);
      writeUpdated(repaired);
    },
  });

  /**
   * Bring the world's linked copies up to date with the library items their author owns, and let go of
   * the items that are gone. Each outcome is announced once per pass.
   */
  const announcedUnlinks = useRef(new Set<string>());
  const syncFromLibrary = useCallback(async () => {
    const current = latest.current;
    const before = arrivalWorld();
    const linkedIds = [...before.entities, ...before.dictionaries].flatMap((item) => followedLibraryId(item) ?? []);
    if (!linkedIds.length) return;
    // The lookup is what says an item is gone, so a lookup that failed says nothing and nothing is let go
    // of. Without this, one unreadable library would unlink every copy in the world. Ownership reaches the
    // world here too: a lookup that failed leaves nothing owned, so every edit marks a local replacement.
    let sources: LibrarySource[];
    try {
      sources = await loadLinkedSources(linkedIds);
    } catch (error) {
      console.error('Could not read your library:', (error as Error).message);
      current.setOwnedLibraryIds([]);
      return;
    }
    current.setOwnedLibraryIds(sources.filter((source) => source.owned).map((source) => source.id));
    const byId = new Map(sources.map((source) => [source.id, source]));
    const lookedUp = new Map(linkedIds.map((id) => [id, byId.get(id) ?? null]));
    const plan = planLibrarySync(before, lookedUp);
    if (!plan.updates.length && !plan.unlinked.length) return;
    const passBaselines = baselinesFor(current.worldLoad);
    recordBaselines(passBaselines, before, plan.updates);
    let reads: ArrivalReads;
    try {
      reads = await loadArrivals(plan.updates.map((update) => update.item), before.worldOverview);
    } catch (error) {
      reportRead('sync', error, i18n.t(($) => $.game.useLibraryLinking.couldNotReadUpdatedImages));
      return;
    }
    // A later load starts its own pass, and a write before it is on screen would land on top of it.
    if (!mounted.current || latest.current.worldLoad !== current.worldLoad || latest.current.isLoadPending?.()) return;
    const next = applyLibrarySync(arrivalWorld(), lookedUp, plan.updates, passBaselines, reads);
    writeUpdated(next.world);
    if (next.updated) {
      toast.info(next.updated === 1
        ? i18n.t(($) => $.game.useLibraryLinking.updatedOneCopy)
        : i18n.t(($) => $.game.useLibraryLinking.updatedCopies, { count: next.updated }));
    }
    if (next.chipsRemoved) toast.info(blueprintChipsRemovedNotice(next.chipsRemoved, 'arrival'));
    // The world now differs from its saved copy, so the author is told what changed it. Once per copy:
    // Exit Without Saving restores the link, and the pass lets go of it again on the way out.
    const fresh = next.unlinked.filter((copy) => !announcedUnlinks.current.has(copy.id));
    fresh.forEach((copy) => announcedUnlinks.current.add(copy.id));
    if (fresh.length) {
      const name = describePlaceholders(fresh[0].name, current.placeholders);
      const one = name
        ? i18n.t(($) => $.game.useLibraryLinking.nowIndependent, { name })
        : i18n.t(($) => $.game.useLibraryLinking.nowIndependentUnnamed);
      toast.info(fresh.length === 1 ? one : i18n.t(($) => $.game.useLibraryLinking.copiesIndependent, { count: fresh.length }));
    }
  }, [arrivalWorld, baselinesFor, mounted, reportRead, writeUpdated]);

  // Which library items this world follows, as a value an effect can watch. Keyed on the set rather than
  // run once on mount: the world may still be loading when the editor mounts, and a copy linked later
  // brings its own item into the pass. The pass writes the revision it applied, so a second run is a no-op.
  // Each load runs one too, because a reloaded world can follow the same items at an older revision.
  const linkedKey = [...options.entities, ...options.dictionaries]
    .map((item) => item.link?.libraryId)
    .filter(Boolean)
    .sort()
    .join(',');

  useEffect(() => { void syncFromLibrary(); }, [linkedKey, options.worldLoad, syncFromLibrary]);

  // The first link an author ever makes opens the explanation once. Every link lands as a pending id, so
  // a growing list is the one signal that covers Save to Library, Add with the link on, Import, and Link
  // to Library Item; a seen topic keeps the list silent for good.
  const pendingCount = pendingIds.length;
  const lastCount = useRef(0);
  useEffect(() => {
    const grew = pendingCount > lastCount.current;
    lastCount.current = pendingCount;
    if (grew && !isHelpSeen(HELP_TOPIC)) setHelpOpen(true);
  }, [pendingCount]);

  /** Write a new link onto the world's copy and remember that the world has not saved it yet. */
  const applyLink = useCallback((item: LinkableContent, source: LibrarySource, differs: boolean) => {
    const link = linkToSource(source, differs);
    if (kindOf(item) === 'dictionary') updateDictionary({ ...(item as Dictionary), link });
    else updateEntity({ ...(item as Entity), link });
    setPendingIds((prev) => (prev.includes(source.id) ? prev : [...prev, source.id]));
  }, [updateDictionary, updateEntity]);

  const saveToLibrary = useCallback(async (item: LinkableContent) => {
    try {
      const { traits, traitGroups, entities, stats, statGroups, items, worldOptions, worldPlaceholders, placeholderGroups, supporterCopy, worldId } = latest.current;
      // An unread marker can't be told from a plain world, so nothing is written until it is read.
      const unread = openWorldBlock(supporterCopy, 'saveToLibrary');
      if (unread) { toast.info(unread); return; }
      const source = await saveCopyToLibrary(
        item, latest.current.placeholders, latest.current.locations, undefined,
        traitWorldOf({ traits, traitGroups, entities, stats, statGroups, items, options: worldOptions, placeholders: worldPlaceholders, placeholderGroups }),
        liveStore.current,
        supporterCopy ? { ...supporterCopy, sourceWorldId: worldId } : undefined, liveMedia.current,
      );
      applyLink(item, source, false);
      toast.success(i18n.t(($) => $.game.useLibraryLinking.savedToLibrary, { name: source.name }));
    } catch (error) {
      toastError(error, i18n.t(($) => $.game.useLibraryLinking.couldNotSave));
    }
  }, [applyLink, liveMedia, liveStore]);

  /** A copy added from the picker with its link kept is pending until the world saves. */
  const notePendingLink = useCallback((libraryId: string) => {
    setPendingIds((prev) => (prev.includes(libraryId) ? prev : [...prev, libraryId]));
  }, []);

  /** Put every waiting copy into the world, each resolving its references through `plan`. */
  const commitAdds = useCallback((pending: PendingAdd[], plan: ConnectionPlan, reads: ArrivalReads) => {
    const current = latest.current;
    const before = arrivalWorld();
    const { world, chipsRemoved } = applyArrivals(before, pending.map(({ item }) => ({ kind: 'add', item, answers: plan })), reads);
    world.locations.slice(before.locations.length).forEach(current.addLocation);
    world.entities.slice(before.entities.length).forEach(current.addEntityToWorld);
    world.dictionaries.slice(before.dictionaries.length).forEach(current.addBookToWorld);
    liveEntities.current = world.entities;
    liveDictionaries.current = world.dictionaries;
    writeBeside(world);
    pending.forEach(({ source }) => { if (source) notePendingLink(source.id); });
    if (chipsRemoved) toast.info(blueprintChipsRemovedNotice(chipsRemoved, 'arrival'));
  }, [arrivalWorld, liveDictionaries, liveEntities, notePendingLink, writeBeside]);

  /** The references the world does not answer yet. Keyed by the source's own id, so two copies share a row. */
  const connectionRows = useCallback((items: LinkableContent[]): ReferenceRow[] => {
    const current = latest.current;
    const world = { placeholders: current.worldPlaceholders, locations: current.locations };
    return [...new Map(items
      .flatMap((item) => unresolvedReferences(item, world, item.link?.connections))
      .map((row) => [row.key, row])).values()];
  }, []);

  const openConnect = useCallback((flow: ConnectFlow, answered?: ReferenceChoices) => {
    // Answers given before the step last closed are still made when it opens again.
    setChoices((prev) => ({
      ...suggestedChoices(flow.rows),
      ...Object.fromEntries(flow.rows.flatMap((row) => {
        const made = prev[row.key] ?? answered?.[row.key];
        return made ? [[row.key, made]] : [];
      })),
    }));
    setConnect(flow);
  }, []);

  /**
   * Start adding copies. Content whose references this world already answers goes straight in; anything
   * else waits on the connection step, which is where the author says what each reference means here.
   */
  const beginAdd = useCallback(async (arriving: PendingAdd[], from?: { plan?: ConnectionPlan; fromFile?: boolean }): Promise<boolean> => {
    let reads: ArrivalReads;
    try {
      reads = await loadArrivals(arriving.map((entry) => entry.item), arrivalWorld().worldOverview);
    } catch (error) {
      toastReadError(error, i18n.t(($) => $.game.useLibraryLinking.couldNotReadImagesToAdd));
      return false;
    }
    if (!mounted.current) return false;
    if (from?.plan) {
      commitAdds(arriving, from.plan, reads);
      return true;
    }
    const rows = connectionRows(arriving.map((entry) => entry.item));
    if (!rows.length) {
      commitAdds(arriving, { placeholders: {}, locations: {}, newLocations: [], newPlaceholders: [] }, reads);
      return true;
    }
    openConnect({ rows, pending: arriving, reads, fromFile: from?.fromFile });
    return true;
  }, [arrivalWorld, commitAdds, connectionRows, mounted, openConnect]);

  /** Reconnect a copy the world already holds, after the Placeholder it pointed at went away. */
  const repairConnections = useCallback(async (copy: LinkableContent) => {
    const current = latest.current;
    const libraryId = copy.link?.libraryId;
    const source = libraryId ? await libraryItemData(kindOf(copy), libraryId) : null;
    if (!source) {
      toast.error(i18n.t(($) => $.game.useLibraryLinking.libraryItemDeleted));
      return;
    }
    const world = { placeholders: current.worldPlaceholders, locations: current.locations };
    const rows = unresolvedReferences(source, world, copy.link?.connections);
    if (!rows.length) {
      toast.info(i18n.t(($) => $.game.useLibraryLinking.allConnected));
      return;
    }
    setChoices(suggestedChoices(rows));
    setConnect({ rows, pending: [], repair: { copy, source } });
  }, []);

  /** Write a repair: the world gains what the author created, and the copy's chips and pins follow its new answers. */
  const commitRepair = useCallback((flow: ConnectFlow, plan: ConnectionPlan) => {
    const current = latest.current;
    const repair = flow.repair;
    if (!repair) return;
    plan.newPlaceholders.forEach(current.addPlaceholder);
    plan.newLocations.forEach(current.addLocation);
    const held = repair.copy.link?.connections ?? {};
    const connections = { ...held, ...plan.placeholders, ...plan.locations };
    // The copy's chips and pins point at what the reference used to resolve to here, so they follow it to the new one.
    const chipMap: Record<string, string> = {};
    for (const row of flow.rows) {
      const before = held[row.key];
      const after = plan.placeholders[row.key];
      if (before && after && row.kind === 'placeholder') chipMap[before] = after;
    }
    const link = { ...repair.copy.link, connections };
    const available = [...current.worldPlaceholders, ...plan.newPlaceholders];
    if (kindOf(repair.copy) === 'dictionary') {
      updateDictionary({ ...repointLinked('dictionary', repair.copy as Dictionary, chipMap, available), link });
    } else {
      const entity = repointLinked('entity', repair.copy as Entity, chipMap, available);
      if (entity.kind) {
        // The routine is the source's, carried afresh, so a repair lands where a new add would.
        const placeIds = new Set([...current.locations, ...plan.newLocations].map((l) => l.id));
        updateEntity({ ...withCarriedRoutine(entity, repair.source as Entity, connections, placeIds, entity.kind), link });
        return;
      }
      // A location membership the repair re-aimed moves with it; one it did not is left as it stands.
      const moved = namedPlacesOf(entity).map((id) => {
        const row = flow.rows.find((r) => r.kind === 'location' && held[r.key] === id);
        return row ? plan.locations[row.key] ?? id : id;
      });
      const fresh = flow.rows
        .filter((r) => r.kind === 'location' && !held[r.key] && plan.locations[r.key])
        .map((r) => plan.locations[r.key]);
      updateEntity({ ...withMembership(entity, [...moved, ...fresh]), link });
    }
  }, [updateDictionary, updateEntity]);

  const reportSaveFailure = useCallback((error: unknown) => {
    if (!offerNewerContentUpdate(error)) toastError(error, i18n.t(($) => $.game.useLibraryLinking.couldNotSave));
  }, []);

  /**
   * Take a judged file to the world: the replace question, then the connection step, then the store. The
   * library is written only at the end, and a library that changed on the way starts this over.
   */
  const importArrival = useCallback(async function proceed(flow: FileImport): Promise<void> {
    const { arrival, agreed, answered } = flow;
    if (arrival.verdict === 'locked') {
      offerContentUpdate(arrival.kind, arrival.format);
      return;
    }
    if ((arrival.verdict === 'edited' || arrival.verdict === 'replaceable') && arrival.held.revision !== agreed) {
      const { held, kind } = arrival;
      // Replace opens partly over the button just clicked, so a double click must not reach it.
      clearTimeout(askTimer.current);
      askTimer.current = setTimeout(() => {
        const copies: LinkableContent[] = kind === 'dictionary' ? latest.current.dictionaries : latest.current.entities;
        setAsk({
          kind,
          name: held.name,
          unchanged: arrival.verdict === 'replaceable',
          // Only the player's own item reaches the world's linked copies by itself.
          linkedCopy: held.owned && copies.some((copy) => followedLibraryId(copy) === held.id && !copy.link?.localReplacement),
          confirm: () => { void proceed({ ...flow, agreed: held.revision }).catch(reportSaveFailure); },
        });
      }, NEXT_ASK_MS);
      return;
    }

    const rows = connectionRows([arrivingContent(arrival)]);
    if (rows.length && !(answered && rows.every((row) => answered[row.key]))) {
      openConnect({ rows, pending: [], fromFile: true, file: flow }, answered);
      return;
    }
    const result = await commitArrival(arrival);
    if (!mounted.current) return;
    if (result.status === 'stale') return proceed({ ...flow, arrival: result.arrival });
    const added = await beginAdd(
      [{ kind: arrival.kind, item: worldCopy(result.content, result.item), source: result.item }],
      { plan: planConnections(rows, answered ?? {}) },
    );
    if (added) flow.done();
    // The library changed all the same, so the copies the world already holds still follow it.
    else await syncFromLibrary();
  }, [beginAdd, connectionRows, reportSaveFailure, mounted, openConnect, syncFromLibrary]);

  /** The author answered every row: write the connections, then finish what the step interrupted. */
  const confirmConnections = useCallback(() => {
    const flow = connect;
    setConnect(null);
    setChoices({});
    if (!flow) return;
    if (flow.repair) commitRepair(flow, planConnections(flow.rows, choices, true));
    else if (flow.file) void importArrival({ ...flow.file, answered: choices }).catch(reportSaveFailure);
    else if (flow.reads) commitAdds(flow.pending, planConnections(flow.rows, choices), flow.reads);
  }, [choices, commitAdds, commitRepair, connect, reportSaveFailure, importArrival]);

  const unlinkItem = useCallback((item: LinkableContent) => {
    const libraryId = item.link?.libraryId;
    if (kindOf(item) === 'dictionary') updateDictionary(unlink(item as Dictionary));
    else updateEntity(unlink(item as Entity));
    setPendingIds((prev) => prev.filter((id) => id !== libraryId));
  }, [updateDictionary, updateEntity]);

  /** Reconnect an independent copy. Nothing is overwritten: content that differs links as a replacement. */
  const linkToPicked = useCallback(async (pick: LibraryPick) => {
    const item = linkPickerFor;
    setLinkPickerFor(null);
    if (!item) return;
    const [vrm, media] = await Promise.all([
      loadVrmLookup(liveStore.current),
      loadMediaLookup([item, pick.data].flatMap((side) => ('entries' in side ? [] : [side as Entity])), liveMedia.current),
    ]);
    if (!mounted.current) return;
    applyLink(item, pick.source, !contentMatchesSource(item, pick.data, traitWorld, vrm, routinePlacesOf(latest.current.locations), media));
  }, [applyLink, linkPickerFor, liveMedia, liveStore, mounted, traitWorld]);

  /**
   * Everything the selected item's split button needs, for the state that item is in.
   *
   * Export is Advanced only, the way the footer's own Export button was: handing content out is an
   * Advanced move, while saving it to your own library is offered in both modes.
   */
  const controlFor = useCallback((item: LinkableContent, advanced: boolean): SelectedContentControl => {
    const kind = kindOf(item);
    const exportItem = () => (kind === 'dictionary'
      ? latest.current.exportDictionary(item as Dictionary)
      : latest.current.exportEntity(item as Entity));
    const linked = !!(item.link?.libraryId || item.link?.sourceId);
    return {
      faceLabel: linked ? i18n.t(($) => $.game.useLibraryLinking.openInLibrary) : i18n.t(($) => $.game.useLibraryLinking.saveToLibrary),
      // A linked copy's face says what it does; its tip says what the copy is and what it follows.
      faceTip: linked
        ? contentLinkStatusLine(item.link, pendingIds) ?? (kind === 'dictionary'
          ? i18n.t(($) => $.game.useLibraryLinking.openFollowed.dictionary)
          : i18n.t(($) => $.game.useLibraryLinking.openFollowed.entity))
        : i18n.t(($) => $.game.useLibraryLinking.saveTip),
      onFace: () => {
        if (!linked) { void saveToLibrary(item); return; }
        const id = item.link?.libraryId;
        if (id) setLibraryEditor({ kind, id });
        else toast.error(i18n.t(($) => $.game.useLibraryLinking.publishedSource));
      },
      menu: [
        ...(advanced ? [{ label: kind === 'dictionary' ? i18n.t(($) => $.game.useLibraryLinking.export.dictionary) : i18n.t(($) => $.game.useLibraryLinking.export.entity), onClick: exportItem, disabledTip: exportBlocks?.[kind] }] : []),
        ...(linked
          ? [
            { label: i18n.t(($) => $.game.useLibraryLinking.aboutLinkedContent), onClick: () => setHelpOpen(true) },
            ...(item.link?.libraryId
              ? [{
                label: i18n.t(($) => $.game.useLibraryLinking.checkForUpdates),
                onClick: () => { void checkForUpdates(kind, item.link!.libraryId!); },
              }]
              : []),
            { label: i18n.t(($) => $.game.useLibraryLinking.saveConnectionsMenu), onClick: () => { void repairConnections(item); } },
            { label: i18n.t(($) => $.game.useLibraryLinking.unlink), onClick: () => unlinkItem(item) },
          ]
          : [{ label: i18n.t(($) => $.game.useLibraryLinking.linkToLibraryItem), onClick: () => setLinkPickerFor(item) }]),
      ],
    };
  }, [checkForUpdates, exportBlocks, pendingIds, repairConnections, saveToLibrary, unlinkItem]);

  /** Open the file picker for a kind's Import file… action. */
  const openImportFile = useCallback((kind: LibraryKind) => {
    importKindRef.current = kind;
    importInputRef.current?.click();
  }, []);

  const readImportFile = useCallback(async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const kind = importKindRef.current;
    /** Whether `links` name a listing that is not the player's own, which the dialog explains. */
    const othersListing = async (links: ComponentFileLinks) => {
      if (!links.source?.sourceId) return false;
      // A library that cannot be read here must not stop an import with the link off.
      const state = await heldState(kind, { kind: 'file', links }).catch(() => null);
      return !state || state.verdict === 'new' || !state.held.owned;
    };
    try {
      if (kind === 'dictionary') {
        const raw = await readDictionaryImportRaw(file, parseJsonText);
        const { book: item, report } = parseDictionaryImport(raw, file.name.replace(/\.[^.]+$/, ''));
        const origin: FileOrigin = { kind: 'file', links: readComponentFileLinks(raw), libraryDetails: readLibraryDetails(raw) };
        const others = await othersListing(origin.links);
        if (!mounted.current) return;
        setImportReview({ kind, item, origin, othersListing: others, fileName: file.name, report });
      } else {
        // The card's book is not imported here, so the report names it in place of the book's own losses.
        const { entity: item, book, links, openingIds, libraryDetails, vrm, report } = await importCharacterFile(file, { deferVrm: true });
        const origin: FileOrigin = { kind: 'file', links, libraryDetails, openingIds };
        const others = await othersListing(links);
        if (!mounted.current) return;
        setImportReview({
          kind, item, origin, othersListing: others, vrm, fileName: file.name,
          report: book ? { ...report, skippedLorebook: book.name } : report,
        });
      }
    } catch (error) {
      toastError(error, i18n.t(($) => $.game.useLibraryLinking.couldNotReadFile));
    }
  }, [mounted]);

  /** Commit a reviewed file: through the library when the author kept the link, else straight in. */
  const confirmImport = useCallback(async (link: boolean) => {
    const review = importReview;
    setImportReview(null);
    if (!review) return;
    const { kind, item, origin, vrm, fileName, report } = review;
    const done = () => {
      if (!isEmptyImportReport(report)) importReportToast(1, [], kind, 0, [{ fileName, report }]);
    };
    if (link) {
      try {
        // A card's Avatar travels unadopted, so only a stored file adds it to the Avatar library.
        const arrival = await judgeArrival(kind, { ...item, ...vrm } as LinkableContent, origin);
        if (!mounted.current) return;
        await importArrival({ arrival, done });
      } catch (error) {
        reportSaveFailure(error);
      }
      return;
    }
    let copy = item;
    if (vrm) {
      try {
        copy = await adoptCardVrm(item as Entity, vrm);
      } catch (error) {
        toastError(error, i18n.t(($) => $.game.useLibraryLinking.couldNotAddAvatar));
        return;
      }
      if (!mounted.current) return;
    }
    void beginAdd([{ kind, item: copy }], { fromFile: true });
    done();
  }, [beginAdd, reportSaveFailure, importArrival, importReview, mounted]);

  /** The world was saved or rolled back, so nothing is waiting on it any more. */
  const clearPendingLinks = useCallback(() => setPendingIds([]), []);

  // The dialogs call the newest of these, so they rebuild only for what they show.
  const handlers = useRef({ readImportFile, linkToPicked, confirmImport, syncFromLibrary, confirmConnections });
  handlers.current = { readImportFile, linkToPicked, confirmImport, syncFromLibrary, confirmConnections };
  // Read only while the entity editor is open, so a world edit rebuilds no closed dialog.
  const editorTraitWorld = libraryEditor?.kind === 'entity' ? traitWorld : undefined;

  const dialogs: ReactNode = useMemo(() => (
    <>
      <input
        type="file"
        accept=".json,.png,.webp"
        ref={importInputRef}
        onChange={(event) => { void handlers.current.readImportFile(event); }}
        className="hidden"
        aria-hidden
        tabIndex={-1}
      />
      <LinkToLibraryModal
        open={!!linkPickerFor}
        onOpenChange={(next) => { if (!next) setLinkPickerFor(null); }}
        kind={linkPickerFor ? kindOf(linkPickerFor) : 'entity'}
        onLink={(pick) => handlers.current.linkToPicked(pick)}
      />
      <ImportContentModal
        kind={importReview?.kind ?? null}
        name={importReview?.item.name ?? ''}
        othersListing={importReview?.othersListing}
        onCancel={() => setImportReview(null)}
        onConfirm={(link) => { void handlers.current.confirmImport(link); }}
      />
      {updateDialog}
      <ReplaceLibraryItemDialog ask={ask} onClose={() => setAsk(null)} />
      <HelpTopicModal topicId={HELP_TOPIC} open={helpOpen} onOpenChange={setHelpOpen} />
      <EntityEditorModal
        entityId={libraryEditor?.kind === 'entity' ? libraryEditor.id : null}
        traitWorld={editorTraitWorld}
        onClose={() => { setLibraryEditor(null); void handlers.current.syncFromLibrary(); }}
      />
      <DictionaryEditorModal
        dictionaryId={libraryEditor?.kind === 'dictionary' ? libraryEditor.id : null}
        onClose={() => { setLibraryEditor(null); void handlers.current.syncFromLibrary(); }}
      />
      <ConnectReferencesModal
        rows={connect?.rows ?? null}
        choices={choices}
        confirmLabel={connect?.repair ? t(($) => $.game.useLibraryLinking.saveConnections) : t(($) => $.game.useLibraryLinking.connectAndAdd)}
        onChoose={(key, value) => setChoices((prev) => ({ ...prev, [key]: value }))}
        onBack={connect?.repair || connect?.fromFile ? undefined : () => {
          const kind = connect?.pending[0]?.kind ?? 'entity';
          setConnect(null);
          latest.current.reopenPicker(kind);
        }}
        onCancel={() => { setConnect(null); setChoices({}); }}
        onConfirm={() => handlers.current.confirmConnections()}
      />
    </>
  ), [linkPickerFor, importReview, updateDialog, ask, helpOpen, libraryEditor, editorTraitWorld, connect, choices, t]);

  return { controlFor, openImportFile, beginAdd, clearPendingLinks, pendingLinks: pendingIds, dialogs };
}
