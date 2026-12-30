import { i18n } from '@/i18n/instance';
import { linkToast, toastError } from '@/lib/linkToast';
import type { ToastText } from '@/lib/errorDetails';
import { requestSurfaceOutside } from '@/lib/surface/outsideSurfaceRequest';
import type { SurfaceRoute } from '@/lib/surface/surfaceRoute';
import { ImageConnectionError, ImageTokenError } from './http';
import type { ImageProviderId } from './types';

/** The image preset's API Token row in Settings. */
// eslint-disable-next-line no-restricted-syntax -- surface and target ids
const IMAGE_TOKEN_ROUTE: SurfaceRoute = { id: 'settingsEndpoints.image', target: 'api-token' };

interface SetupGuideState {
  open: boolean;
  // Kept after close so the dialog's exit animation still has its title.
  provider: ImageProviderId;
}

let state: SetupGuideState = { open: false, provider: 'comfyui' };
const listeners = new Set<() => void>();
const publish = (next: SetupGuideState) => {
  state = next;
  listeners.forEach((listener) => listener());
};

/** Opens the image setup guide for this provider, from anywhere toasts are mounted. */
export function openImageSetupGuide(provider: ImageProviderId): void {
  publish({ open: true, provider });
}

export function closeImageSetupGuide(): void {
  publish({ ...state, open: false });
}

export function subscribeImageSetupGuide(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function getImageSetupGuideState(): SetupGuideState {
  return state;
}

/** Toasts a failed image request: the setup guide for an unreachable server, the API Token row for a token
 *  problem, Error Details for the rest. */
export function toastImageFailure(error: unknown, toastText: ToastText): void {
  if (error instanceof ImageConnectionError) {
    const { provider } = error;
    linkToast(error.message, i18n.t(($) => $.game.aiRequest.fixConnection), () => openImageSetupGuide(provider));
  } else if (error instanceof ImageTokenError) {
    linkToast(error.message, i18n.t(($) => $.game.aiRequest.fixConnection), () => requestSurfaceOutside(IMAGE_TOKEN_ROUTE));
  } else {
    toastError(error, toastText);
  }
}
