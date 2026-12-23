import { useSyncExternalStore } from 'react';
import {
  DOWNLOAD_PAUSED, downloadLocalModel, type LocalDownloadProgress,
} from '@/lib/imageGen/desktop';
import { downloadBytes, type LocalModelInfo } from '@/lib/localModels';
import { createSliceStore } from '@/lib/sliceStore';

/** Where the local setup flow is: picking a model, fetching it, loading it, or done. */
export type AiSetupPhase = 'choose' | 'downloading' | 'loading' | 'ready';

export interface AiSetupState {
  phase: AiSetupPhase;
  /** The model the player last asked for. It names the work and stays after the work stops. */
  picked: LocalModelInfo | null;
  /** The file whose progress events count; null accepts any, so another window's download is adopted. */
  wanted: string | null;
  progress: LocalDownloadProgress | null;
  /** True after a pause, until the next download or the next window opening. */
  paused: boolean;
  error: string | null;
  /** A window closed mid-work, so the notifications report it. */
  handedOff: boolean;
}

const INITIAL: AiSetupState = {
  phase: 'choose', picked: null, wanted: null, progress: null, paused: false, error: null, handedOff: false,
};

/** The one AI setup download state, outside every window that shows it. */
const store = createSliceStore<AiSetupState>(INITIAL);

export const useAiSetup = (): Readonly<AiSetupState> => useSyncExternalStore(store.subscribe, store.getSnapshot);

export const downloadPercent = (progress: LocalDownloadProgress | null): number =>
  progress && progress.total ? Math.round((progress.received / progress.total) * 100) : 0;

export async function startAiSetupDownload(model: LocalModelInfo): Promise<void> {
  const { set } = store;
  set('error', null);
  set('paused', false);
  set('picked', model);
  set('wanted', model.fileName);
  set('phase', 'downloading');
  set('progress', { fileName: model.fileName, received: 0, total: downloadBytes(model), done: false });
  try {
    // Always loads on finish, whatever the auto-load setting says: the success step waits on the engine
    // reaching ready, and a download that didn't load would leave it waiting forever.
    await downloadLocalModel({ url: model.url, fileName: model.fileName, projector: model.projector });
    set('progress', null);
    set('phase', 'loading');
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : String(e);
    // A pause is a choice, not a failure: it drops back to the list with the partial kept on disk.
    if (message.includes(DOWNLOAD_PAUSED)) set('paused', true);
    else set('error', message);
    set('wanted', null);
    set('progress', null);
    set('phase', 'choose');
  }
}

/** One progress event. Events are broadcast to every listener, so only the wanted file's count. */
export function receiveAiSetupProgress(progress: LocalDownloadProgress): void {
  const wanted = store.get('wanted');
  if (wanted && progress.fileName !== wanted) return;
  if (progress.done) {
    store.set('progress', null);
    store.set('phase', 'loading');
    return;
  }
  store.set('progress', progress);
  store.set('phase', 'downloading');
}

export function reportAiEngineReady(): void {
  store.set('phase', 'ready');
}

export function reportAiEngineFailed(message: string): void {
  store.set('phase', (phase) => (phase === 'loading' ? 'choose' : phase));
  store.set('error', message);
}

/** A window opened. This clears the last outcome for every reader, so call it on the opening only. */
export function openAiSetup(): void {
  store.set('handedOff', false);
  store.set('error', null);
  store.set('paused', false);
  store.set('phase', (phase) => (phase === 'ready' ? 'choose' : phase));
}

/** A window closed: a download or load in flight goes to the notifications. */
export function closeAiSetup(): void {
  const phase = store.get('phase');
  if (phase === 'downloading' || phase === 'loading') store.set('handedOff', true);
}

export function endAiSetupHandoff(): void {
  store.set('handedOff', false);
}

export function resetAiSetup(): void {
  store.replace(INITIAL);
}
