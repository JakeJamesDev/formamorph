import { toast } from 'react-toastify';
import { i18n } from '@/i18n/instance';
import { isChainStopped } from './scriptChainPace';
import { isSandboxFailed } from './scriptSandbox';

// One toast id: every landing that one crash fails shares one toast.
const SCRIPTS_STOPPED_TOAST = 'scripts-stopped';

/** Logs why a Script Chain did not land, under `label`, and tells the player when the sandbox failed. A stop says nothing. */
export function reportChainFailure(label: string, error: unknown): void {
  if (isChainStopped(error)) return;
  console.error(label, error);
  if (isSandboxFailed(error)) toast.error(i18n.t(($) => $.game.scripts.stopped), { toastId: SCRIPTS_STOPPED_TOAST });
}

/** A stopped chain or a failed sandbox: the landing lands nothing. */
export const landsNothingOn = (error: unknown): boolean => isChainStopped(error) || isSandboxFailed(error);

/** A catch for a run whose other errors fail its caller: a stop or a failed sandbox lands nothing instead. */
export const landsNothing = (label: string) => (error: unknown): null => {
  if (!landsNothingOn(error)) throw error;
  reportChainFailure(label, error);
  return null;
};
