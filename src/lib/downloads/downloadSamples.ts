/**
 * DEV ONLY: a downloads module over made-up items, for the dev route and the Design System. Its download runs
 * on a timer, so every state can be reached by the row's own buttons, and nothing leaves the page.
 */
import { i18n } from '@/i18n/instance';
import { cudaStepText, cudaUpdatingText } from '@/lib/cudaEngine';
import { EMBEDDING_MODEL_BYTES } from '@/lib/embeddingModelFiles';
import { createDownloads, type DownloadAdapter, type DownloadId, type DownloadReading, type Downloads } from './downloads';

/* eslint-disable no-restricted-syntax -- sample state ids and errors, never in a build */
export const DOWNLOAD_SAMPLES = [
  'absent', 'preparing', 'progress', 'installing', 'update', 'ready', 'failed', 'longError', 'unsupported', 'unsupportedWithFiles',
] as const;
/** Samples where two items matter, for the circle. `ending` runs both by itself, and the smaller one ends first. */
export const CIRCLE_SAMPLES = ['two', 'ending', 'failedBeside'] as const;
/** Samples of an item whose stopped download continues, and whose older files can need a replacement. */
export const ENGINE_SAMPLES = ['stopped', 'outdated'] as const;
/** The states of the Semantic Model line, for the setup window. */
export const SEMANTIC_SAMPLES = ['semanticPreparing', 'semanticProgress', 'semanticReady', 'semanticFailed', 'semanticOff'] as const;
const ALL_SAMPLES = [...DOWNLOAD_SAMPLES, ...CIRCLE_SAMPLES, ...ENGINE_SAMPLES, ...SEMANTIC_SAMPLES];
export type DownloadSample = (typeof ALL_SAMPLES)[number];

/** The sample a dev route names: `downloads=<sample>`, or `fixture=downloads-<sample>`. */
export function downloadSampleOf({ downloads, fixture }: { downloads?: string; fixture?: string }): DownloadSample | undefined {
  return ALL_SAMPLES.find((sample) => downloads === sample || fixture === `downloads-${sample}`);
}

const MB = 1048576;
const TOTAL = 147 * MB;
const IMAGES = 38 * MB;
const TICK_MS = 250;

const emptyOf = (total: number): DownloadReading => ({
  phase: 'absent', progress: null, error: null, size: { bytes: total, where: 'download' }, storedBytes: 0, unsupported: null,
});
const readyOf = (total: number): DownloadReading => ({ ...emptyOf(total), phase: 'ready', size: { bytes: total, where: 'device' }, storedBytes: total });
const runningAt = (loaded: number, total: number): DownloadReading => ({
  ...emptyOf(total), phase: 'downloading', progress: { loaded, total }, storedBytes: loaded,
});
const EMPTY = emptyOf(TOTAL);
const READY = readyOf(TOTAL);

const LONG_ERROR = 'The connection to the server closed before the file could finish. The browser reports: '
  + 'net::ERR_HTTP2_PROTOCOL_ERROR while reading coref-small/model-00002-of-00005.onnx.part, '
  + 'after 3 attempts, with a partial body of 61 of 147 MB and no Retry-After header from the server.';

function sampleReading(sample: DownloadSample): DownloadReading {
  const unsupported = i18n.t(($) => $.game.settingsCopy.notes.characterMentionsEnglishOnly);
  switch (sample) {
    case 'absent': return EMPTY;
    case 'ending': return EMPTY;
    case 'preparing': return { ...EMPTY, phase: 'downloading' };
    case 'progress': case 'two': return runningAt(61 * MB, TOTAL);
    case 'installing': return { ...runningAt(TOTAL, TOTAL), step: cudaStepText('unpack') };
    case 'stopped': return { ...EMPTY, arrived: 61 * MB, storedBytes: 61 * MB };
    case 'outdated': return { ...EMPTY, notice: cudaUpdatingText(), storedBytes: TOTAL };
    case 'update': return {
      ...READY, phase: 'downloading', progress: { loaded: 120 * MB, total: 520 * MB }, storedBytes: TOTAL + 120 * MB, updates: true,
      // eslint-disable-next-line i18next/no-literal-string -- a version id
      inUse: 'earlier',
    };
    case 'ready': return READY;
    case 'failed': case 'failedBeside': return { ...EMPTY, phase: 'failed', error: i18n.t(($) => $.game.characterMentions.checksumMismatch), storedBytes: 61 * MB };
    case 'longError': return { ...EMPTY, phase: 'failed', error: LONG_ERROR };
    case 'semanticPreparing': return { ...emptyOf(EMBEDDING_MODEL_BYTES), phase: 'downloading' };
    case 'semanticProgress': return runningAt(10 * MB, EMBEDDING_MODEL_BYTES);
    case 'semanticReady': return readyOf(EMBEDDING_MODEL_BYTES);
    case 'semanticFailed': return { ...emptyOf(EMBEDDING_MODEL_BYTES), phase: 'failed', error: i18n.t(($) => $.game.characterMentions.checksumMismatch) };
    case 'semanticOff': return emptyOf(EMBEDDING_MODEL_BYTES);
    case 'unsupported': return { ...EMPTY, unsupported };
    case 'unsupportedWithFiles': return { ...READY, unsupported };
  }
}

/** One made-up item. Its download runs on a timer. */
function sampleItem(id: DownloadId, total: number, first: DownloadReading, name?: () => string) {
  let reading = first;
  let timer: ReturnType<typeof setInterval> | undefined;
  const listeners = new Set<() => void>();
  const show = (next: DownloadReading) => {
    reading = next;
    listeners.forEach((listener) => listener());
  };
  const stopTimer = () => clearInterval(timer);
  return {
    id,
    read: () => reading,
    subscribe: (listener) => { listeners.add(listener); },
    refresh: async () => {},
    uses: () => (name && reading.storedBytes > 0 && !reading.unsupported ? [{ name: name(), turnOff: () => {} }] : []),
    start() {
      let loaded = 0;
      show({ ...emptyOf(total), phase: 'downloading' });
      timer = setInterval(() => {
        loaded += 7 * MB;
        if (loaded < total) { show(runningAt(loaded, total)); return; }
        stopTimer();
        show(readyOf(total));
      }, TICK_MS);
    },
    stop() {
      stopTimer();
      show(reading.size?.where === 'device' ? { ...readyOf(total), inUse: reading.inUse } : emptyOf(total));
    },
    async remove() {
      stopTimer();
      show({ ...emptyOf(total), unsupported: reading.unsupported });
    },
  } satisfies DownloadAdapter;
}

/** A made-up Semantic Model with one use, which the line can turn off and on again. */
function semanticSample(sample: DownloadSample) {
  let on = sample !== 'semanticOff';
  const listeners = new Set<() => void>();
  const turn = (next: boolean) => {
    on = next;
    listeners.forEach((listener) => listener());
  };
  const uses = () => (on ? [{ name: i18n.t(($) => $.game.settingsCopy.copy.semanticLore.label), turnOff: () => turn(false) }] : []);
  const item = sampleItem('semanticModel', EMBEDDING_MODEL_BYTES, sampleReading(sample));
  return {
    ...item,
    subscribe: (listener) => { listeners.add(listener); item.subscribe(listener); },
    uses,
    waiting: uses,
    remember: () => () => turn(true),
  } satisfies DownloadAdapter;
}

function firstItem(sample: DownloadSample) {
  if (SEMANTIC_SAMPLES.some((each) => each === sample)) return semanticSample(sample);
  if (ENGINE_SAMPLES.some((each) => each === sample)) return sampleItem('nvidiaEngine', TOTAL, sampleReading(sample));
  return sampleItem('characterMentions', TOTAL, sampleReading(sample), () => i18n.t(($) => $.game.settingsCopy.copy.characterMentions.label));
}

/** A module whose first item starts in `sample`. */
export function sampleDownloads(sample: DownloadSample): Downloads {
  const first = firstItem(sample);
  const twoItems = CIRCLE_SAMPLES.some((each) => each === sample);
  const images = sampleItem('linkedImages', IMAGES, twoItems ? runningAt(12 * MB, IMAGES) : readyOf(IMAGES));
  const { start, stop, ...onlyDeletes } = images;
  // Linked Images arrive by themselves, so their row has no download outside the circle's samples.
  const second: DownloadAdapter = twoItems ? { ...onlyDeletes, start, stop } : {
    ...onlyDeletes,
    read: () => {
      const reading = images.read();
      return { ...reading, size: { bytes: reading.storedBytes, where: 'device' } };
    },
  };
  const source = createDownloads([first, second]);
  if (sample === 'ending') { first.start(); images.start(); }
  return source;
}
