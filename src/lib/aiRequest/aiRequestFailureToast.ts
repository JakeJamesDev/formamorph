import { i18n } from '@/i18n/instance';
import { isLikelyConnectionError } from '@/lib/connectionError';
import { linkToast, toastError } from '@/lib/linkToast';
import { hostedStateCopy } from '@/lib/hostedAi/hostedCopy';
import { AiStreamError } from './aiStream';

/** Toasts a failed AI request: the connection guide for an unreachable server, Error Details for the rest. */
export function toastAiRequestFailure(error: unknown, openConnectionGuide: () => void): void {
  const hosted = error instanceof AiStreamError ? error.hosted : undefined;
  if (hosted) {
    // A preset state's reason, else the server's own message.
    const headline = (hosted.presetState && hostedStateCopy(hosted.presetState)?.reason) || hosted.message || i18n.t(($) => $.game.aiRequest.hostedRefused);
    toastError(error, { headline });
  } else if (isLikelyConnectionError(error)) linkToast(i18n.t(($) => $.game.aiRequest.unreachable), i18n.t(($) => $.game.aiRequest.fixConnection), openConnectionGuide);
  else toastError(error, { headline: i18n.t(($) => $.game.aiRequest.failed) });
}
