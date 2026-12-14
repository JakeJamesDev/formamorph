/** What the engine panel and the Downloads list both say about the CUDA engine build. */
import { i18n } from '@/i18n/instance';
import type { CudaInstallError, CudaStatus, CudaSupport, LocalLlmState } from '@/lib/imageGen/desktop';
import { formatModelSize } from '@/lib/localModels';

/** Whether the engine holds a model or loads one, so removing its files stops it. */
export const engineRuns = ({ status }: Pick<LocalLlmState, 'status'>): boolean => status === 'ready' || status === 'loading';

/** What Remove does to a running engine. */
export const cudaRemoveWarning = (): string => i18n.t(($) => $.game.cudaEngineRow.removeDescription);

/** Why CUDA can't run here, for a verdict that says so or is missing. */
export function cudaUnsupportedReason(support: CudaSupport | null): string {
  if (support && !support.supported && support.reason === 'driver-too-old') {
    return i18n.t(($) => $.game.cudaEngineRow.driverTooOld, { version: support.driverFloor });
  }
  if (support && !support.supported && support.reason === 'card-too-old') {
    return support.cardName != null
      ? i18n.t(($) => $.game.cudaEngineRow.cardTooOld, { card: support.cardName })
      : i18n.t(($) => $.game.cudaEngineRow.cardTooOldUnnamed);
  }
  return i18n.t(($) => $.game.cudaEngineRow.driverUnreadable);
}

export function cudaErrorText(error: CudaInstallError): string {
  switch (error.kind) {
    case 'no-space': return i18n.t(($) => $.game.cudaEngineRow.noSpace, { needed: formatModelSize(error.neededBytes), free: formatModelSize(error.freeBytes) });
    case 'digest': return i18n.t(($) => $.game.cudaEngineRow.damaged);
    case 'failed': return i18n.t(($) => $.game.cudaEngineRow.downloadFailed, { message: error.message });
  }
}

type CudaInstallPhase = Extract<CudaStatus, { state: 'downloading' }>['phase'];

/** The step after the transfer, or null while the files still arrive. */
export function cudaStepText(phase: CudaInstallPhase): string | null {
  switch (phase) {
    case 'download': return null;
    case 'verify': return i18n.t(($) => $.game.cudaEngineRow.verifying);
    case 'unpack': return i18n.t(($) => $.game.cudaEngineRow.installing);
  }
}

/** Shown while an older version's files can't run this version's engine. */
export const cudaUpdatingText = (): string => i18n.t(($) => $.game.cudaEngineRow.updating);

/** How much of the download arrived. */
export const cudaProgressText = (received: number, total: number): string =>
  i18n.t(($) => $.game.cudaEngineRow.downloadProgress, { received: formatModelSize(received), total: formatModelSize(total) });

/** How much of a stopped download the next one continues from. */
export const cudaPartialText = (received: number, total: number): string =>
  i18n.t(($) => $.game.cudaEngineRow.partialDownloaded, { received: formatModelSize(received), total: formatModelSize(total) });
