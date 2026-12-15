import { i18n } from '@/i18n/instance';
import { isLikelyConnectionError } from '@/lib/connectionError';
import { linkToast, toastError } from '@/lib/linkToast';
import { hostedStateCopy } from '@/lib/hostedAi/hostedCopy';
import { showCantFitNotice } from '@/components/modals/hostedNotices';
import type { CantFitTurn } from '@/lib/hostedAi/cantFitTurn';
import { AiStreamError, isCantFit } from './aiStream';

/**
 * Toasts a failed AI request: the plain can't-fit message, the connection guide for an unreachable server
 * or a refused token, Error Details for the rest. A game pass passes its turn, so a can't-fit names it.
 */
export function toastAiRequestFailure(error: unknown, openConnectionGuide: () => void, turn?: CantFitTurn): void {
  if (isCantFit(error)) { showCantFitNotice(error.cantFit, turn); return; }
  const hosted = error instanceof AiStreamError ? error.hosted : undefined;
  if (hosted) {
    // A preset state's reason, else the server's own message.
    const headline = (hosted.presetState && hostedStateCopy(hosted.presetState)?.reason) || hosted.message || i18n.t(($) => $.game.aiRequest.hostedRefused);
    toastError(error, { headline });
  } else if (error instanceof AiStreamError && error.status === 401) {
    // 401 only: OpenRouter also answers 403 for moderation, which a token fix can't solve.
    linkToast(i18n.t(($) => $.game.aiRequest.tokenRefused), i18n.t(($) => $.game.aiRequest.fixConnection), openConnectionGuide);
  } else if (isLikelyConnectionError(error)) linkToast(i18n.t(($) => $.game.aiRequest.unreachable), i18n.t(($) => $.game.aiRequest.fixConnection), openConnectionGuide);
  else toastError(error, { headline: i18n.t(($) => $.game.aiRequest.failed) });
}
