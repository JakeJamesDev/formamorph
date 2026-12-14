import { MB, toMegabytes } from '@/components/formaquestion/ModelDownloadBar';
import { i18n } from '@/i18n/instance';
import type { DownloadActivity, DownloadId, DownloadItem } from '@/lib/downloads/downloads';
import { cudaErrorText, cudaPartialText, cudaProgressText, cudaStepText, cudaUnsupportedReason, cudaUpdatingText } from '@/lib/cudaEngine';
import { formatBytes } from '@/lib/imageOptim';
import { formatModelSize } from '@/lib/localModels';

/** A download's size, in whole megabytes from one up, as the progress beside it counts. */
export function downloadSize(bytes: number): string {
  return bytes >= MB ? i18n.t(($) => $.game.downloads.megabytes, { megabytes: toMegabytes(bytes) }) : formatBytes(bytes);
}

/** The words of one row. */
export interface DownloadCopy {
  name: string;
  /** What the download does for the player. */
  description: string;
  /** What Delete leaves as it is, and how the files come back. */
  afterDelete: string;
  /** The errors and reasons the app words itself, so the row can hold room for the longest. */
  messages: readonly string[];
  /** The status line after a failure, from the item's `error`: a bare cause, or a sentence that stands alone. */
  failure: (error: string) => string;
  /** A size in the units that the item's own panel shows. */
  size: (bytes: number) => string;
  /** The progress beside the bar, for an item that has its own words for it. */
  amount?: (loaded: number, total: number) => string;
  /** The size line of a stopped download, for an item that continues one. */
  arrived?: (arrived: number, total: number) => string;
  /** The longest size line, for an item whose size line can wrap on a narrow screen. */
  longestSize?: string;
}

/** The words of an item that has no panel of its own to match. */
const LIST_WORDS = { failure: downloadError, size: downloadSize } satisfies Partial<DownloadCopy>;

/** Error status the longest known message is measured with. */
const SAMPLE_STATUS = 404;
/** Bytes as long to write as a size gets. */
const SAMPLE_BYTES = 999_000_000;

function mentionsMessages(): string[] {
  const status = SAMPLE_STATUS;
  return [
    i18n.t(($) => $.game.characterMentions.modelNotAvailable),
    i18n.t(($) => $.game.characterMentions.noModelAvailable),
    i18n.t(($) => $.game.characterMentions.manifestUnreachable, { status }),
    i18n.t(($) => $.game.characterMentions.manifestUnknown),
    i18n.t(($) => $.game.characterMentions.settingsMalformed),
    i18n.t(($) => $.game.characterMentions.needsNewer),
    i18n.t(($) => $.game.characterMentions.checksumMismatch),
    i18n.t(($) => $.game.characterMentions.fileMissing),
    i18n.t(($) => $.game.characterMentions.downloadFailed, { status }),
  ].map(downloadError);
}

const voiceMessages = (): string[] => [
  downloadError(i18n.t(($) => $.game.tts.fileIncomplete)),
  downloadError(i18n.t(($) => $.game.characterMentions.downloadFailed, { status: SAMPLE_STATUS })),
  i18n.t(($) => $.game.tts.noWebGpu),
];

/* eslint-disable no-restricted-syntax, i18next/no-literal-string -- sample values the longest known messages are measured with */
const cudaMessages = (): string[] => [
  cudaUpdatingText(),
  cudaStepText('verify'),
  cudaStepText('unpack'),
  cudaErrorText({ kind: 'no-space', neededBytes: 1_400_000_000, freeBytes: 800_000_000 }),
  cudaErrorText({ kind: 'digest', asset: '' }),
  cudaErrorText({ kind: 'failed', message: `HTTP ${SAMPLE_STATUS}` }),
  cudaUnsupportedReason(null),
  cudaUnsupportedReason({ supported: false, reason: 'driver-too-old', driverFloor: 580 }),
  cudaUnsupportedReason({ supported: false, reason: 'card-too-old', cardName: 'NVIDIA GeForce GTX 1080' }),
].filter((text) => text !== null);
/* eslint-enable no-restricted-syntax, i18next/no-literal-string */

/** The status line after a failure, for an error that says only its cause. */
export function downloadError(error: string): string {
  return i18n.t(($) => $.game.downloads.failed, { error });
}

export function downloadCopy(id: DownloadId): DownloadCopy {
  switch (id) {
    case 'semanticModel': return {
      ...LIST_WORDS,
      name: i18n.t(($) => $.game.downloads.semanticModel.name),
      description: i18n.t(($) => $.game.downloads.semanticModel.description),
      afterDelete: i18n.t(($) => $.game.downloads.semanticModel.afterDelete),
      messages: [downloadError(i18n.t(($) => $.game.downloads.semanticModel.notStored))],
    };
    case 'characterMentions': return {
      ...LIST_WORDS,
      name: i18n.t(($) => $.game.settingsCopy.copy.characterMentions.label),
      description: i18n.t(($) => $.game.settingsCopy.copy.characterMentions.description),
      afterDelete: i18n.t(($) => $.game.downloads.characterMentions.afterDelete),
      messages: [...mentionsMessages(), i18n.t(($) => $.game.settingsCopy.notes.characterMentionsEnglishOnly)],
    };
    case 'textToSpeech': return {
      ...LIST_WORDS,
      name: i18n.t(($) => $.game.downloads.textToSpeech.name),
      description: i18n.t(($) => $.game.downloads.textToSpeech.description),
      afterDelete: i18n.t(($) => $.game.downloads.textToSpeech.afterDelete),
      messages: voiceMessages(),
    };
    case 'nvidiaEngine': return {
      name: i18n.t(($) => $.game.downloads.nvidiaEngine.name),
      description: i18n.t(($) => $.game.downloads.nvidiaEngine.description),
      afterDelete: i18n.t(($) => $.game.downloads.nvidiaEngine.afterDelete),
      messages: cudaMessages(),
      failure: (error) => error,
      size: formatModelSize,
      amount: cudaProgressText,
      arrived: cudaPartialText,
      longestSize: cudaPartialText(SAMPLE_BYTES, SAMPLE_BYTES),
    };
    case 'linkedImages': return {
      ...LIST_WORDS,
      name: i18n.t(($) => $.game.downloads.linkedImages.name),
      description: i18n.t(($) => $.game.downloads.linkedImages.description),
      afterDelete: i18n.t(($) => $.game.downloads.linkedImages.afterDelete),
      messages: [],
    };
  }
}

/** What the circle is, with the progress or the failure. Null gives its name alone. */
export function activityName(activity: DownloadActivity | null): string {
  if (!activity?.shown) return i18n.t(($) => $.game.downloads.title);
  const { downloading, failed, percent } = activity;
  if (!downloading) return i18n.t(($) => $.game.downloads.circle.failed);
  if (percent === null) {
    return failed ? i18n.t(($) => $.game.downloads.circle.preparingFailed) : i18n.t(($) => $.game.downloads.circle.preparing);
  }
  return failed
    ? i18n.t(($) => $.game.downloads.circle.progressFailed, { percent })
    : i18n.t(($) => $.game.downloads.circle.progress, { percent });
}

/** The line under the status: how large the item is, and where those bytes are. Empty while not known. */
export function sizeLine({ id, size, arrived }: Pick<DownloadItem, 'id' | 'size' | 'arrived'>): string {
  if (!size) return '';
  const words = downloadCopy(id);
  if (size.where === 'download') {
    return (arrived && words.arrived?.(arrived, size.bytes)) || i18n.t(($) => $.game.downloads.sizeToDownload, { size: words.size(size.bytes) });
  }
  if (size.bytes === 0) return i18n.t(($) => $.game.downloads.nothingOnDevice);
  return i18n.t(($) => $.game.downloads.sizeOnDevice, { size: words.size(size.bytes) });
}
