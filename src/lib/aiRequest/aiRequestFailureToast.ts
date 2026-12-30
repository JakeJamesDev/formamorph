import { i18n } from '@/i18n/instance';
import { isLikelyConnectionError } from '@/lib/connectionError';
import { linkToast, toastError } from '@/lib/linkToast';
import { hostedStateCopy } from '@/lib/hostedAi/hostedCopy';
import { showCantFitNotice } from '@/components/modals/hostedNotices';
import type { CantFitTurn } from '@/lib/hostedAi/cantFitTurn';
import { AiStreamError, isCantFit } from './aiStream';

/**
 * Whether a gateway says the server is down: 502–504 or Cloudflare's 520–530, with no error of the server's
 * own. A server that names its error ("model overloaded", "Loading model") is up.
 */
const isGatewayDown = (error: AiStreamError): boolean => {
  const { status } = error;
  return status !== undefined && !error.serverError && ((status >= 502 && status <= 504) || (status >= 520 && status <= 530));
};

/**
 * Toasts a failed AI request: the plain can't-fit message, the connection guide for an unreachable server
 * or a refused token, Error Details for the rest, under an offline headline when a gateway says the server is down,
 * or the limit's own message. A game pass passes its turn, so a can't-fit names it.
 */
export function toastAiRequestFailure(error: unknown, openConnectionGuide: () => void, turn?: CantFitTurn): void {
  if (isCantFit(error)) { showCantFitNotice(error.cantFit, turn); return; }
  const hosted = error instanceof AiStreamError ? error.hosted : undefined;
  if (hosted) {
    // A preset state's reason, else the server's own message.
    const headline = (hosted.presetState && hostedStateCopy(hosted.presetState)?.reason) || hosted.message || i18n.t(($) => $.game.aiRequest.hostedRefused);
    toastError(error, { headline });
  } else if (error instanceof AiStreamError && error.noReport && error.status === 401) {
    linkToast(error.message, i18n.t(($) => $.game.aiRequest.fixConnection), openConnectionGuide);
  } else if (isLikelyConnectionError(error)) linkToast(i18n.t(($) => $.game.aiRequest.unreachable), i18n.t(($) => $.game.aiRequest.fixConnection), openConnectionGuide);
  else if (error instanceof AiStreamError && error.noReport) toastError(error, '');
  else if (error instanceof AiStreamError && isGatewayDown(error)) toastError(error, { headline: i18n.t(($) => $.game.aiRequest.serverDown) });
  else toastError(error, { headline: i18n.t(($) => $.game.aiRequest.failed) });
}
