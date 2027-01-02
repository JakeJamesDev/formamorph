import { i18n } from '@/i18n/instance';
import { toastError } from '@/lib/linkToast';
import { ArrivalReadError } from '@/lib/worldArrival';

/** Say which files Load could not read: the Avatar library, or else the files `images` names. */
export function toastReadError(error: unknown, images: string) {
  const failed = error instanceof ArrivalReadError ? error : null;
  toastError(failed ? failed.cause : error, failed?.part === 'avatar' ? i18n.t(($) => $.game.useLibraryLinking.couldNotReadAvatarLibrary) : images);
}
