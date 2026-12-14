import { MB, toMegabytes } from '@/components/formaquestion/ModelDownloadBar';
import { i18n } from '@/i18n/instance';
import type { DownloadActivity, DownloadId, DownloadItem } from '@/lib/downloads/downloads';
import { formatBytes } from '@/lib/imageOptim';

/** A download's size, in whole megabytes from one up, as the progress beside it counts. */
export const downloadSize = (bytes: number): string => (bytes >= MB
  ? i18n.t(($) => $.game.downloads.megabytes, { megabytes: toMegabytes(bytes) })
  : formatBytes(bytes));

/** The words of one row. */
export interface DownloadCopy {
  name: string;
  /** What the download does for the player. */
  description: string;
  /** What Delete leaves as it is, and how the files come back. */
  afterDelete: string;
  /** The errors and reasons the app words itself, so the row can hold room for the longest. */
  messages: readonly string[];
}

/** Error status the longest known message is measured with. */
const SAMPLE_STATUS = 404;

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

/** The status line after a failure. */
export const downloadError = (error: string): string => i18n.t(($) => $.game.downloads.failed, { error });

export function downloadCopy(id: DownloadId): DownloadCopy {
  switch (id) {
    case 'characterMentions': return {
      name: i18n.t(($) => $.game.settingsCopy.copy.characterMentions.label),
      description: i18n.t(($) => $.game.settingsCopy.copy.characterMentions.description),
      afterDelete: i18n.t(($) => $.game.downloads.characterMentions.afterDelete),
      messages: [...mentionsMessages(), i18n.t(($) => $.game.settingsCopy.notes.characterMentionsEnglishOnly)],
    };
    case 'textToSpeech': return {
      name: i18n.t(($) => $.game.downloads.textToSpeech.name),
      description: i18n.t(($) => $.game.downloads.textToSpeech.description),
      afterDelete: i18n.t(($) => $.game.downloads.textToSpeech.afterDelete),
      messages: voiceMessages(),
    };
    case 'linkedImages': return {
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
export function sizeLine({ size }: Pick<DownloadItem, 'size'>): string {
  if (!size) return '';
  if (size.where === 'download') return i18n.t(($) => $.game.downloads.sizeToDownload, { size: downloadSize(size.bytes) });
  if (size.bytes === 0) return i18n.t(($) => $.game.downloads.nothingOnDevice);
  return i18n.t(($) => $.game.downloads.sizeOnDevice, { size: downloadSize(size.bytes) });
}
