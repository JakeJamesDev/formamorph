import { toast } from 'react-toastify';
import { i18n } from '@/i18n/instance';

/** Time for a dropped network to come back, such as a change from Wi-Fi to mobile data. */
export const DOWNLOAD_RETRY_DELAY_MS = 2_000;

/** Wait `ms`, or reject with the signal's reason as soon as it aborts. */
const pause = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  const timer = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => {
    clearTimeout(timer);
    reject(signal.reason);
  });
});

/**
 * Run a download the player started, and run it once more when its connection stalled or broke.
 *
 * `attempt` calls `connectionLost` before it rejects for that reason. Any other rejection, such as a server
 * refusal or unreadable content, is final. `onRetry` runs before the wait, so a caller can reset its progress.
 */
export async function withDownloadRetry<T>(
  attempt: (connectionLost: () => void) => Promise<T>,
  { signal, onRetry }: { signal?: AbortSignal; onRetry?: () => void } = {},
): Promise<T> {
  let lost = false;
  try {
    return await attempt(() => { lost = true; });
  } catch (error) {
    if (!lost || signal?.aborted) throw error;
  }
  onRetry?.();
  toast.info(i18n.t(($) => $.game.downloadRetry.tryingAgain), { toastId: 'download-retry' });
  await pause(DOWNLOAD_RETRY_DELAY_MS, signal);
  return attempt(() => {});
}
