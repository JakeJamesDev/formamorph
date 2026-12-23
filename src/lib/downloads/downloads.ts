/**
 * The downloads module: every thing the app downloads to the device, its state and its actions. A view reads
 * and calls only this. Each item is one adapter over the client that does the work, and the rules that all
 * items share live here.
 */

export type DownloadId = 'semanticModel' | 'characterMentions' | 'textToSpeech' | 'nvidiaEngine' | 'linkedImages';
export type DownloadPhase = 'absent' | 'downloading' | 'ready' | 'failed';

/** What an adapter reads from its client. */
export interface DownloadReading {
  phase: DownloadPhase;
  /** Null while the size of a running download is not known, and while none runs. */
  progress: { loaded: number; total: number } | null;
  error: string | null;
  /** Files of an earlier version are on the device, so a download is an update. */
  updates?: boolean;
  /** The size the row shows, and whether it is on the device or still to download. Null when not known. */
  size: { bytes: number; where: 'device' | 'download' } | null;
  /** Bytes of a stopped download that the next one continues from. */
  arrived?: number;
  /** Every byte of this item on the device, parts included. Delete is on while there are any. */
  storedBytes: number;
  /** Why this device can't use the item. */
  unsupported: string | null;
  /** Names the files in use, for an item that can download others beside them. A download that ends with the same files finished nothing. */
  inUse?: string | null;
  /** Nothing here concerns this device, so a list that opens leaves the item out. */
  hidden?: boolean;
  /** What the item does now that the transfer is over, in place of the progress. It can't be canceled. */
  step?: string | null;
  /** Says more than the item's own description while nothing is downloaded. */
  notice?: string | null;
  /** What else Delete does at this moment. */
  deleteWarning?: string | null;
}

/** One item as a view reads it. */
export interface DownloadItem extends DownloadReading {
  id: DownloadId;
  /** The last download got its files in, and they are still ready. False after a canceled or a failed one. */
  finished: boolean;
  /** False for an item that only fills by itself. */
  canDownload: boolean;
  /** The names of the active settings that Delete turns off. */
  usedBy: string[];
}

/** An active setting that uses a download. */
export interface DownloadUse {
  name: string;
  turnOff: () => void;
}

/** One item's client, as the module sees it. */
export interface DownloadAdapter {
  id: DownloadId;
  read: () => DownloadReading;
  subscribe: (listener: () => void) => void;
  /** Reads what is on the device again, and the download size. */
  refresh: () => Promise<void>;
  /** The active settings that use the files. */
  uses: () => DownloadUse[];
  /** Deletes the files. Rejects when they could not go. */
  remove: () => Promise<void>;
  /** Starts or retries the download. Absent when the item has none. */
  start?: () => void;
  /** The active settings that Cancel turns off with the running download. */
  waiting?: () => DownloadUse[];
  /** Stops the running download, where turning off what waits does not. */
  stop?: () => void;
  /** Takes the active uses as they are now, and returns what turns them on again. With none, that turns on the defaults. */
  remember?: () => () => void;
}

/** What the circle shows of every item together. */
export interface DownloadActivity {
  /** Something downloads, or a failure waits to be seen. */
  shown: boolean;
  downloading: boolean;
  /** A download failed and the player has not seen it. */
  failed: boolean;
  /** Whole percent of the running downloads together. Null while no size is known, and while none runs. */
  percent: number | null;
}

export interface Downloads {
  getItems: () => readonly DownloadItem[];
  /** The same object until something in it changes. */
  getActivity: () => DownloadActivity;
  /** The player saw every failure there is. The items keep their error. */
  markFailuresSeen: () => void;
  subscribe: (listener: () => void) => () => void;
  /** Reads every item's files again, for a view that opens. */
  refresh: () => void;
  /** Reads one item's files again, and returns the item as it is then. */
  look: (id: DownloadId) => Promise<DownloadItem | undefined>;
  download: (id: DownloadId) => void;
  /** Takes the active uses of an item as they are now, and returns what turns them on again. With none, that turns on the defaults. */
  remember: (id: DownloadId) => () => void;
  cancel: (id: DownloadId) => void;
  /** Deletes an item's files. Rejects when they could not go; the item then keeps its true state. */
  remove: (id: DownloadId) => Promise<void>;
}

function itemOf(adapter: DownloadAdapter): Omit<DownloadItem, 'finished'> {
  const reading = adapter.read();
  return {
    ...reading,
    ...(reading.unsupported !== null && { phase: 'absent', progress: null, error: null }),
    id: adapter.id,
    canDownload: !!adapter.start,
    usedBy: adapter.uses().map((use) => use.name),
  };
}

/** What the module remembers of one item between two readings. */
interface Course {
  phase: DownloadPhase;
  /** The files in use when the running download started. */
  before: string | null;
  finished: boolean;
  /** Its part of the combined progress, until the last download ends. */
  share: { loaded: number; total: number } | null;
  unseenFailure: boolean;
}

const NEW_COURSE: Course = { phase: 'absent', before: null, finished: false, share: null, unseenFailure: false };

function nextCourse(course: Course, { phase, progress, inUse }: DownloadReading): Course {
  const ran = course.phase === 'downloading';
  if (phase === 'downloading') {
    return {
      ...course,
      phase,
      before: ran ? course.before : inUse ?? null,
      finished: false,
      // A complete transfer keeps its share while its files load. A cut one starts over.
      share: progress ?? (ran && course.share?.loaded === course.share?.total ? course.share : null),
      unseenFailure: false,
    };
  }
  const finished = phase === 'ready' && (ran ? inUse === undefined || inUse !== course.before : course.finished);
  const { share } = course;
  return {
    ...course,
    phase,
    finished,
    share: finished && share ? { loaded: share.total, total: share.total } : null,
    unseenFailure: phase === 'failed' && (course.unseenFailure || course.phase !== 'failed'),
  };
}

function activityOf(courses: readonly Course[]): DownloadActivity {
  const downloading = courses.some((course) => course.phase === 'downloading');
  const failed = courses.some((course) => course.unseenFailure);
  const sum = (part: 'loaded' | 'total') => courses.reduce((all, { share }) => all + (share?.[part] ?? 0), 0);
  const total = downloading ? sum('total') : 0;
  return { shown: downloading || failed, downloading, failed, percent: total > 0 ? Math.floor((sum('loaded') / total) * 100) : null };
}

export function createDownloads(adapters: readonly DownloadAdapter[]): Downloads {
  const listeners = new Set<() => void>();
  let courses = adapters.map(() => NEW_COURSE);
  let items: readonly DownloadItem[] = [];
  let activity = activityOf(courses);

  const readActivity = () => {
    const now = activityOf(courses);
    const same = now.downloading === activity.downloading && now.failed === activity.failed && now.percent === activity.percent;
    if (!same) activity = now;
  };
  const readItems = () => {
    const read = adapters.map(itemOf);
    courses = courses.map((course, i) => nextCourse(course, read[i]));
    // The next downloads count from zero.
    if (!courses.some((course) => course.phase === 'downloading')) courses = courses.map((course) => ({ ...course, share: null }));
    items = read.map((item, i) => ({ ...item, finished: courses[i].finished }));
    readActivity();
  };
  const notify = () => listeners.forEach((listener) => listener());
  readItems();
  adapters.forEach((adapter) => adapter.subscribe(() => {
    readItems();
    notify();
  }));

  const find = (id: DownloadId) => {
    const adapter = adapters.find((a) => a.id === id);
    return adapter && { adapter, item: itemOf(adapter) };
  };

  return {
    getItems: () => items,
    getActivity: () => activity,
    markFailuresSeen() {
      courses = courses.map((course) => ({ ...course, unseenFailure: false }));
      readActivity();
      notify();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    refresh() {
      adapters.forEach((adapter) => { adapter.refresh().catch(() => {}); });
    },
    async look(id) {
      await find(id)?.adapter.refresh();
      return items.find((item) => item.id === id);
    },
    download(id) {
      const found = find(id);
      if (!found || found.item.unsupported !== null) return;
      if (found.item.phase === 'absent' || found.item.phase === 'failed') found.adapter.start?.();
    },
    remember: (id) => find(id)?.adapter.remember?.() ?? (() => {}),
    cancel(id) {
      const found = find(id);
      if (found?.item.phase !== 'downloading' || found.item.step) return;
      found.adapter.waiting?.().forEach((use) => use.turnOff());
      found.adapter.stop?.();
    },
    async remove(id) {
      const adapter = find(id)?.adapter;
      if (!adapter) return;
      // The settings go off before the files, so nothing starts the download again between the two.
      adapter.uses().forEach((use) => use.turnOff());
      try {
        await adapter.remove();
      } finally {
        await adapter.refresh().catch(() => {});
      }
    },
  };
}
