// Small HTTP helpers shared by the image providers (A1111/Forge, ComfyUI, OpenAI-compatible).
import { i18n } from '@/i18n/instance';
import { fixedEnglish } from '@/lib/fixedEnglish';
import { redactUrl } from '@/lib/redactUrl';
import { describeResponseBody } from '@/lib/responseBody';
import { DetailedError } from '../errorDetails';
import { isDesktop } from './desktop';
import type { ImageProviderId } from './types';

/** A request method; the named ones let a call site pass one by type. */
export type HttpMethod = 'GET' | 'POST' | (string & {});

/** Strip trailing slashes so `${base}/path` never doubles up. */
export const trimUrl = (u: string): string => u.replace(/\/+$/, '');

/** Authorization header for a provider request, or `{}` when no token is configured. A1111 uses
 *  `Basic` (its `--api-auth` flag); the others are `Bearer`. */
export const authHeaders = (token: string | undefined, scheme: 'Bearer' | 'Basic'): Record<string, string> =>
  token ? { Authorization: `${scheme} ${token}` } : {};

/** Bare base64 → PNG data-URL; an already-prefixed data-URL passes through unchanged. */
export const toPngDataUrl = (image: string): string =>
  image.startsWith('data:') ? image : `data:image/png;base64,${image}`;

/** Shared cadence for best-effort progress polling. */
export const POLL_INTERVAL_MS = 700;

/** Reject as soon as `signal` aborts, for requests that can't take an AbortSignal (the desktop IPC
 *  bridge). The underlying request still runs to completion out of process; its result is discarded. */
export function abortable<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new DOMException('Aborted', 'AbortError'));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort));
  });
}

/** The body as text, or '' when it can't be read. Read once, so the raw text and any parse agree. */
export async function readBody(res: Response): Promise<string> {
  try {
    return await res.text();
  } catch {
    return '';
  }
}

/** The Error Details text for a refused request: the redacted request, the status and the body as sent. */
export function refusalDetails(method: HttpMethod, url: string, res: { status: number; statusText?: string }, body: string): string {
  return [
    fixedEnglish(`Request: ${method} ${redactUrl(url)}`),
    fixedEnglish(`Status: ${[res.status, res.statusText].filter(Boolean).join(' ')}`),
    '',
    fixedEnglish('Response:'),
    describeResponseBody(body),
  ].join('\n');
}

/** A request that got no response: the server is off, the URL is wrong, or the browser blocked it. */
export class ImageConnectionError extends DetailedError {
  readonly provider: ImageProviderId;
  override name = 'ImageConnectionError';

  constructor(provider: ImageProviderId, message: string, details: string, cause: unknown) {
    super(message, details);
    this.provider = provider;
    this.cause = cause;
  }
}

/** The player's image service refused their API Token, or needs one and has none. */
export class ImageTokenError extends DetailedError {
  readonly noReport = true;
  override name = 'ImageTokenError';
}

/** The player's image service refused the request because of a limit on their account. */
export class ImageLimitError extends DetailedError {
  readonly noReport = true;
  override name = 'ImageLimitError';
}

/** Player-facing advice for a request that got no response from the image server. */
export function imageConnectionMessage(provider: ImageProviderId, endpointUrl: string): string {
  const base = trimUrl(endpointUrl);
  // Browser only: desktop adds CORS headers (corsShim.cjs) and strips ComfyUI's Origin (originStrip.cjs).
  const browser = !isDesktop();
  switch (provider) {
    case 'novelai': return i18n.t(($) => $.game.imageGen.unreachable.novelai);
    case 'openai': return i18n.t(($) => $.game.imageGen.unreachable.openai, { base });
    case 'a1111':
      return browser
        ? i18n.t(($) => $.game.imageGen.unreachable.a1111Browser, { base })
        : i18n.t(($) => $.game.imageGen.unreachable.a1111, { base });
    case 'comfyui':
      return browser
        ? i18n.t(($) => $.game.imageGen.unreachable.comfyuiBrowser, { base })
        : i18n.t(($) => $.game.imageGen.unreachable.comfyui, { base });
    case 'invokeai':
      return browser
        ? i18n.t(($) => $.game.imageGen.unreachable.invokeaiBrowser, { base })
        : i18n.t(($) => $.game.imageGen.unreachable.invokeai, { base });
  }
}

/** The ImageConnectionError for one failed request, keeping the browser's own error in the details. */
export function imageConnectionError(
  provider: ImageProviderId, endpointUrl: string, method: HttpMethod, url: string, cause: unknown,
): ImageConnectionError {
  const reason = cause instanceof Error ? `${cause.name}: ${cause.message}` : String(cause);
  return new ImageConnectionError(
    provider,
    imageConnectionMessage(provider, endpointUrl),
    fixedEnglish(`Request: ${method} ${redactUrl(url)}
No response: ${reason}`),
    cause,
  );
}

/** `fetch` for an image server. A network failure becomes an ImageConnectionError; aborts pass through. */
export async function reachFetch(
  provider: ImageProviderId, endpointUrl: string, url: string, init: RequestInit = {},
): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (error) {
    // fetch rejects with a TypeError for every network-level failure, and a DOMException for an abort.
    if (!(error instanceof TypeError)) throw error;
    throw imageConnectionError(provider, endpointUrl, init.method ?? 'GET', url, error);
  }
}
