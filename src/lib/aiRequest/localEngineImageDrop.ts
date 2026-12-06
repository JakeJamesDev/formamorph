import { toast } from 'react-toastify';
import { i18n } from '@/i18n/instance';

/** Header the bundled local engine sets with the count of image parts it dropped. */
export const IMAGES_DROPPED_HEADER = 'X-Formamorph-Images-Dropped';

let warned = false;

/** Warns once per session when a response says the local engine dropped images. */
export function noteImagesDropped(response: Pick<Response, 'headers'>): void {
  if (warned) return;
  const count = Number(response.headers?.get(IMAGES_DROPPED_HEADER));
  if (!(count > 0)) return;
  warned = true;
  toast.warning(i18n.t(($) => $.game.aiRequest.imagesDropped));
}

/** Clears the once-per-session flag. Tests only. */
export function resetImagesDroppedWarning(): void {
  warned = false;
}
