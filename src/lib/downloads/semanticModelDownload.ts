/**
 * The Semantic Model row: the embedding model that the semantic settings and the help window's Semantic Search
 * share. The features start their own downloads, and the row shows those too.
 */
import { DEFAULT_MEMORY_PRIORITY, DEFAULT_SEMANTIC_LORE } from '@/contexts/settingsDefaults';
import { i18n } from '@/i18n/instance';
import { EMBEDDING_MODEL_BYTES, EMBEDDING_MODEL_URLS, isEmbeddingModelCached, storedFiles } from '@/lib/embeddingModelFiles';
import { activeEmbeddingModelUses, type EmbeddingModelSettings, type EmbeddingModelUseValues } from '@/lib/embeddingModelNeeds';
import { embeddingModelState, subscribeEmbeddingModelState } from '@/lib/embeddingModelState';
import {
  deleteEmbeddingModelFiles, isEmbeddingModelLoadingFor, loadEmbeddingModel, releaseEmbeddingModel, reloadEmbeddingModel,
  type EmbeddingModelUser,
} from '@/lib/embeddingWorkerClient';
import { RETIRED_MODEL_URLS } from '@/lib/retiredEmbeddingModel';
import type { DownloadAdapter, DownloadPhase, DownloadUse } from './downloads';

/** The settings the item reads, turns off and turns on again. */
export interface SemanticModelSettings {
  get: () => EmbeddingModelSettings;
  change: (values: EmbeddingModelUseValues) => void;
  subscribe: (listener: () => void) => void;
}

/** The help window's Semantic Search. */
export interface SemanticSearchSetting {
  isOn: () => boolean;
  /** Also answers the help window's own question, so a later download does not turn it on. */
  turnOff: () => void;
  /** Takes the switch and the answer as they are now, and returns what puts them back. */
  remember: () => () => void;
  subscribe: (listener: () => void) => void;
}

/** How often a running download looks again at what is on the device. */
const STORED_INTERVAL_MS = 1000;

const ITEM_URLS = [...EMBEDDING_MODEL_URLS, ...RETIRED_MODEL_URLS];

export function semanticModelDownload({ settings, search }: { settings: SemanticModelSettings; search: SemanticSearchSetting }): DownloadAdapter {
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());
  /** What the last look found. Null until the first one ends. */
  let device: { complete: boolean; bytes: number; retired: boolean } | null = null;
  /** The client's state as the row shows it. The end of a download waits for a look at the device. */
  let shown = embeddingModelState();
  /** The model came for the list's own request, but its files did not stay. */
  let notStored = false;
  /** The list's newest start or Delete. An older request that ends late changes nothing. */
  let request = 0;
  let readAt = 0;
  let latest = 0;

  const readDevice = async () => {
    const turn = ++latest;
    readAt = Date.now();
    const [model, retired] = await Promise.all([storedFiles(EMBEDDING_MODEL_URLS), storedFiles(RETIRED_MODEL_URLS)]);
    const found = { complete: model.count === EMBEDDING_MODEL_URLS.length, bytes: model.bytes + retired.bytes, retired: retired.count > 0 };
    if (turn === latest) {
      device = found;
      shown = embeddingModelState();
      notify();
    }
    return found;
  };

  subscribeEmbeddingModelState(() => {
    const now = embeddingModelState();
    if (!now.downloading) {
      void readDevice();
      return;
    }
    const started = !shown.downloading;
    if (started) notStored = false;
    shown = now;
    if (started || Date.now() - readAt > STORED_INTERVAL_MS) void readDevice();
    notify();
  });
  settings.subscribe(notify);
  search.subscribe(notify);
  // A failure from before the list was made.
  if (shown.error !== null) void readDevice();

  /** What each user of the model turns off. The ones with nothing open a model that is there, or hold it for a moment. */
  const usesOf: Record<EmbeddingModelUser, () => DownloadUse[]> = {
    game: () => activeEmbeddingModelUses(settings.get()).map(({ name, off }) => ({ name: name(), turnOff: () => settings.change(off) })),
    // A first Turn On waits for its download before the setting goes on.
    help: () => (search.isOn() || isEmbeddingModelLoadingFor('help')
      ? [{ name: i18n.t(($) => $.game.formaquestion.semanticSearch), turnOff: () => search.turnOff() }]
      : []),
    recall: () => [],
    rewrite: () => [],
    testBench: () => [],
    downloads: () => [],
  };
  const uses = () => (Object.keys(usesOf) as EmbeddingModelUser[]).flatMap((user) => usesOf[user]());

  const download = async () => {
    const own = ++request;
    try {
      const unstored = embeddingModelState().ready && !(await isEmbeddingModelCached());
      await (unstored ? reloadEmbeddingModel('downloads') : loadEmbeddingModel('downloads'));
      if (!(await readDevice()).complete && own === request) {
        notStored = true;
        notify();
      }
    } catch {
      // The client's state holds the error. A stopped load has none.
    }
    if (own === request) await releaseEmbeddingModel('downloads');
  };

  return {
    id: 'semanticModel',
    read() {
      const complete = device?.complete ?? false;
      // Files that are all here but do not start are the problem of the one who asked, not of the download.
      const failed = device !== null && (notStored || shown.error !== null);
      const phase: DownloadPhase = shown.downloading ? 'downloading' : complete ? 'ready' : failed ? 'failed' : 'absent';
      const storedBytes = device?.bytes ?? 0;
      return {
        phase,
        // The files announce their sizes one by one, so the full size comes from the pin.
        progress: shown.downloading && shown.progress
          ? { loaded: Math.min(shown.progress.loaded, EMBEDDING_MODEL_BYTES), total: EMBEDDING_MODEL_BYTES }
          : null,
        error: phase === 'failed' ? shown.error ?? i18n.t(($) => $.game.downloads.semanticModel.notStored) : null,
        size: phase === 'ready' ? { bytes: storedBytes, where: 'device' } : { bytes: EMBEDDING_MODEL_BYTES, where: 'download' },
        updates: device?.retired ?? false,
        storedBytes,
        unsupported: null,
      };
    },
    subscribe: (listener) => { listeners.add(listener); },
    refresh: async () => { await readDevice(); },
    uses,
    // Whoever started it: a use that stays on would download the model again. A download that failed while the row
    // still showed it leaves the settings on.
    waiting: () => (embeddingModelState().downloading ? uses() : []),
    start() {
      notStored = false;
      void download();
    },
    stop() {
      // A download that ended while the row still showed it keeps its files.
      if (!embeddingModelState().downloading) return;
      search.turnOff(); // also when it was off: that answers the help window's question
      void deleteEmbeddingModelFiles(EMBEDDING_MODEL_URLS).catch(() => {});
    },
    async remove() {
      request++;
      notStored = false;
      search.turnOff(); // also when it was off: that answers the help window's question
      await deleteEmbeddingModelFiles(ITEM_URLS);
    },
    remember() {
      const now = settings.get();
      const values: EmbeddingModelUseValues = Object.fromEntries(activeEmbeddingModelUses(now)
        .flatMap(({ off }) => Object.keys(off) as (keyof EmbeddingModelUseValues)[]).map((key) => [key, now[key]]));
      const none = uses().length === 0;
      const restoreSearch = search.remember();
      return () => {
        settings.change(none ? { memoryPriority: DEFAULT_MEMORY_PRIORITY, semanticLore: DEFAULT_SEMANTIC_LORE } : values);
        restoreSearch();
      };
    },
  };
}
