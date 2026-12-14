/**
 * The Character Mentions row: one item, whichever model this device uses. The controller downloads and deletes
 * on the setting, so the row sets the setting. Only a second model's download, which no setting turns off, is
 * stopped here.
 */
import { i18n } from '@/i18n/instance';
import type { CharacterMentions, CharacterMentionsSettings, CharacterMentionsState, CorefModelChoice } from '@/lib/coref/characterMentions';
import type { DownloadAdapter, DownloadPhase, DownloadReading } from './downloads';

/** The settings the item reads and sets. */
export interface CharacterMentionsDownloadSettings {
  get: () => CharacterMentionsSettings;
  setEnabled: (enabled: boolean) => void;
  setChoice: (choice: CorefModelChoice) => void;
  subscribe: (listener: () => void) => void;
}

/** Whether a model reads now, opens from the device to do so, or is on the device but does not start. */
const isPresent = (state: CharacterMentionsState) => state.status === 'ready' || state.work === 'open' || state.failed === 'start';

/** How often a running download looks again at what is on the device. */
const STORED_INTERVAL_MS = 1000;

export function characterMentionsDownload({ controller, settings }: {
  controller: CharacterMentions;
  settings: CharacterMentionsDownloadSettings;
}): DownloadAdapter {
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());
  // Null until the cache was read, and from an empty cache until a new state's files are counted.
  let stored: number | null = null;
  let storedAt = 0;
  // The download size of a choice. It stays when a later request for the same choice fails.
  let planned: { choice: CorefModelChoice; bytes: number } | null = null;
  // The size of the last file set that ran, which the load after it still shows.
  let total: number | null = null;
  // The download size needs the network, so it waits until a view asked once.
  let asked = false;
  let latest = 0;

  const readDevice = async () => {
    const turn = ++latest;
    const { choice } = settings.get();
    storedAt = Date.now();
    const [bytes, size] = await Promise.all([
      controller.storedBytes().catch(() => 0),
      asked ? controller.plannedSize(choice) : null,
    ]);
    if (turn !== latest) return;
    stored = bytes;
    if (size !== null) planned = { choice, bytes: size };
    notify();
  };

  let before = controller.getState();
  controller.subscribe(() => {
    const now = controller.getState();
    const moved = now.status !== before.status || now.work !== before.work;
    before = now;
    if (now.progress) total = now.progress.total;
    if (moved) {
      if (stored === 0) stored = null;
      if (now.work === null) total = null;
    }
    if (moved || Date.now() - storedAt > STORED_INTERVAL_MS) void readDevice();
    notify();
  });
  let choice: CorefModelChoice | null = null;
  settings.subscribe(() => {
    if (asked && choice !== settings.get().choice) void readDevice();
    choice = settings.get().choice;
    notify();
  });

  const uses = () => (settings.get().enabled
    ? [{ name: i18n.t(($) => $.game.settingsCopy.copy.characterMentions.label), turnOff: () => settings.setEnabled(false) }]
    : []);

  const phaseOf = (state: CharacterMentionsState): DownloadPhase => {
    if (state.work === 'first' || state.work === 'update' || state.work === 'switch') return 'downloading';
    if (state.failed === 'download') return 'failed';
    // The browser can clear a cache by itself, and then nothing is ready.
    if (isPresent(state) && stored !== 0) return 'ready';
    return 'absent';
  };

  const read = (): DownloadReading => {
    const state = controller.getState();
    const { blocked, choice: chosen } = settings.get();
    const plannedBytes = planned?.choice === chosen ? planned.bytes : null;
    const present = isPresent(state);
    const onDevice = stored ?? state.size ?? 0;
    const phase = phaseOf(state);
    const download = state.work === 'first' ? total ?? plannedBytes : plannedBytes;
    const size: DownloadReading['size'] = (phase !== 'absent' && present) || (blocked && onDevice > 0)
      ? { bytes: state.size ?? onDevice, where: 'device' }
      : download === null ? null : { bytes: download, where: 'download' };
    return {
      phase,
      progress: phase === 'downloading' ? state.progress : null,
      // A model that is here but does not start shows its error in Settings, not here.
      error: phase === 'failed' ? state.error : null,
      updates: state.work === 'update',
      size,
      storedBytes: onDevice,
      unsupported: blocked ? i18n.t(($) => $.game.settingsCopy.notes.characterMentionsEnglishOnly) : null,
      // A model that arrived but does not start still ended its download.
      // eslint-disable-next-line i18next/no-literal-string -- a version id
      inUse: state.failed === 'start' ? 'unstarted' : state.model && `${state.model} ${state.version}`,
    };
  };

  return {
    id: 'characterMentions',
    read,
    subscribe: (listener) => { listeners.add(listener); },
    refresh() {
      asked = true;
      return readDevice();
    },
    uses,
    start() {
      if (settings.get().enabled) controller.retry();
      else settings.setEnabled(true);
    },
    waiting: () => (controller.getState().work === 'first' ? uses() : []),
    stop() {
      const { work, returnTo } = controller.getState();
      if (work === 'update') controller.skipUpdate();
      if (work === 'switch' && returnTo) settings.setChoice(returnTo);
    },
    remove: () => controller.deleteFiles(),
  };
}
