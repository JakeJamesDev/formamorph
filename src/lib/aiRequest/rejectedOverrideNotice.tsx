import { i18n } from '@/i18n/instance';
import { toastError } from '@/lib/linkToast';
import { AiStreamError } from './aiStream';
import { rejectedOverrideDisabledText, type RejectedEndpointOverride } from './rejectedOverride';
import type { RejectedOverrideFailure } from './requestTransport';

/** Disables and explains the endpoint override a structured rejection named. */
export function surfaceRejectedEndpointOverride(
  { error, override, endpointId, presetName }: RejectedOverrideFailure,
  disable: (endpointId: string, override: RejectedEndpointOverride) => void,
): void {
  disable(endpointId, override);
  const serverMessage = error instanceof AiStreamError ? error.serverError?.message : undefined;
  toastError(
    error,
    { headline: serverMessage ?? i18n.t(($) => $.game.aiRequest.serverRejected) },
    rejectedOverrideDisabledText(override, presetName),
  );
}
