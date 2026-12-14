/**
 * DEV ONLY: a downloads module over made-up items, for the dev route and the Design System. Its download runs
 * on a timer, so every state can be reached by the row's own buttons, and nothing leaves the page.
 */
import { i18n } from '@/i18n/instance';
import { createDownloads, type DownloadAdapter, type DownloadReading, type Downloads } from './downloads';

/* eslint-disable no-restricted-syntax -- sample state ids and errors, never in a build */
export const DOWNLOAD_SAMPLES = [
  'absent', 'preparing', 'progress', 'update', 'ready', 'failed', 'longError', 'unsupported', 'unsupportedWithFiles',
] as const;
export type DownloadSample = (typeof DOWNLOAD_SAMPLES)[number];

/** The `fixture=downloads-<sample>` dev route's sample, or undefined. */
export function downloadSampleOf(fixture: string | undefined): DownloadSample | undefined {
  return DOWNLOAD_SAMPLES.find((sample) => fixture === `downloads-${sample}`);
}

const MB = 1048576;
const TOTAL = 147 * MB;
const IMAGES = 38 * MB;
const TICK_MS = 250;

const EMPTY: DownloadReading = {
  phase: 'absent', progress: null, error: null, size: { bytes: TOTAL, where: 'download' }, storedBytes: 0, unsupported: null,
};
const READY: DownloadReading = { ...EMPTY, phase: 'ready', size: { bytes: TOTAL, where: 'device' }, storedBytes: TOTAL };
const at = (loaded: number): DownloadReading => ({ ...EMPTY, phase: 'downloading', progress: { loaded, total: TOTAL }, storedBytes: loaded });

const LONG_ERROR = 'The connection to the server closed before the file could finish. The browser reports: '
  + 'net::ERR_HTTP2_PROTOCOL_ERROR while reading coref-small/model-00002-of-00005.onnx.part, '
  + 'after 3 attempts, with a partial body of 61 of 147 MB and no Retry-After header from the server.';

function sampleReading(sample: DownloadSample): DownloadReading {
  const unsupported = i18n.t(($) => $.game.settingsCopy.notes.characterMentionsEnglishOnly);
  switch (sample) {
    case 'absent': return EMPTY;
    case 'preparing': return { ...EMPTY, phase: 'downloading' };
    case 'progress': return at(61 * MB);
    case 'update': return { ...READY, phase: 'downloading', progress: { loaded: 120 * MB, total: 520 * MB }, storedBytes: TOTAL + 120 * MB };
    case 'ready': return READY;
    case 'failed': return { ...EMPTY, phase: 'failed', error: i18n.t(($) => $.game.characterMentions.checksumMismatch), storedBytes: 61 * MB };
    case 'longError': return { ...EMPTY, phase: 'failed', error: LONG_ERROR };
    case 'unsupported': return { ...EMPTY, unsupported };
    case 'unsupportedWithFiles': return { ...READY, unsupported };
  }
}

/** A module whose first item starts in `sample`. */
export function sampleDownloads(sample: DownloadSample): Downloads {
  let reading = sampleReading(sample);
  let images = IMAGES;
  let timer: ReturnType<typeof setInterval> | undefined;
  const listeners = new Set<() => void>();
  const show = (next: DownloadReading) => {
    reading = next;
    listeners.forEach((listener) => listener());
  };
  const stopTimer = () => clearInterval(timer);
  const label = () => i18n.t(($) => $.game.settingsCopy.copy.characterMentions.label);
  const mentions: DownloadAdapter = {
    id: 'characterMentions',
    read: () => reading,
    subscribe: (listener) => { listeners.add(listener); },
    refresh: async () => {},
    uses: () => (reading.storedBytes > 0 && !reading.unsupported ? [{ name: label(), turnOff: () => {} }] : []),
    start() {
      let loaded = 0;
      show({ ...EMPTY, phase: 'downloading' });
      timer = setInterval(() => {
        loaded += 7 * MB;
        if (loaded < TOTAL) { show(at(loaded)); return; }
        stopTimer();
        show(READY);
      }, TICK_MS);
    },
    stop() {
      stopTimer();
      show(reading.size?.where === 'device' ? READY : EMPTY);
    },
    async remove() {
      stopTimer();
      show({ ...EMPTY, unsupported: reading.unsupported });
    },
  };
  const linked: DownloadAdapter = {
    id: 'linkedImages',
    read: () => ({ ...EMPTY, phase: images ? 'ready' : 'absent', size: { bytes: images, where: 'device' }, storedBytes: images }),
    subscribe: (listener) => { listeners.add(listener); },
    refresh: async () => {},
    uses: () => [],
    async remove() {
      images = 0;
      show(reading);
    },
  };
  return createDownloads([mentions, linked]);
}
