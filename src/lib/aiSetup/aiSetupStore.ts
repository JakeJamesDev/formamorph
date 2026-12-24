import { useSyncExternalStore } from 'react';
import {
  DOWNLOAD_PAUSED, downloadLocalModel, type LocalDownloadProgress,
} from '@/lib/imageGen/desktop';
import { downloadBytes, LOCAL_MODELS, type LocalModelInfo } from '@/lib/localModels';
import { createSliceStore } from '@/lib/sliceStore';
import { getModelReturn, noteModelReturnStage, type ModelReturnStage } from './modelReturn';

/** Where the local setup flow is: picking a model, fetching it, loading it, or done. */
export type AiSetupPhase = 'choose' | 'downloading' | 'loading' | 'ready';

export interface AiSetupState {
  phase: AiSetupPhase;
  /** The model the player last asked for. It names the work and stays after the work stops. */
  picked: LocalModelInfo | null;
  /** The file whose progress events count; null accepts any, so another window's download is adopted. */
  wanted: string | null;
  /** False for a download that Settings starts with Auto-Load off: it ends without a load. */
  loads: boolean;
  /** The last byte figures. They stay after a pause or a failed download. */
  progress: LocalDownloadProgress | null;
  /** True after a pause, until the next download or the next window opening. */
  paused: boolean;
  error: string | null;
  /** What `error` stopped; null for an engine error outside this flow. */
  failed: 'download' | 'load' | null;
  /** A window closed mid-work, so the notifications report it. */
  handedOff: boolean;
}

const INITIAL: AiSetupState = {
  phase: 'choose', picked: null, wanted: null, loads: true, progress: null, paused: false, error: null, failed: null, handedOff: false,
};

/** The one AI setup download state, outside every window that shows it. */
const store = createSliceStore<AiSetupState>(INITIAL);

export const useAiSetup = (): Readonly<AiSetupState> => useSyncExternalStore(store.subscribe, store.getSnapshot);

export const downloadPercent = (progress: LocalDownloadProgress | null): number =>
  progress && progress.total ? Math.round((progress.received / progress.total) * 100) : 0;

/** The picked model's work stopped before it finished: a pause, a failed download or a failed load. */
export const isAiSetupStopped = ({ phase, picked, paused, failed }: Readonly<AiSetupState>): boolean =>
  phase === 'choose' && picked !== null && (paused || failed !== null);

export type DownloadOutcome = { status: 'done' | 'paused' } | { status: 'failed'; error: string };

/** The file is on disk: the load follows, or the flow ends. */
function finishDownload(fileName: string): void {
  const loads = store.get('loads');
  store.set('progress', null);
  store.set('phase', loads ? 'loading' : 'choose');
  if (loads) noteModelReturnStage(fileName, 'loading');
}

/**
 * Downloads `model`, or continues its partial, then loads it. A file already on disk loads at once, so this is
 * also the retry of a failed load. `autoLoad: false` ends at the download. `handOff` reports the work in the
 * notifications from the start, for a caller with no setup window.
 */
export async function startAiSetupDownload(
  model: LocalModelInfo, { autoLoad, handOff = false }: { autoLoad?: boolean; handOff?: boolean } = {},
): Promise<DownloadOutcome> {
  const { set, get } = store;
  const before = get('picked') === model ? get('progress') : null;
  set('error', null);
  set('failed', null);
  set('paused', false);
  set('picked', model);
  set('wanted', model.fileName);
  set('loads', autoLoad !== false);
  set('phase', 'downloading');
  set('progress', before ?? { fileName: model.fileName, received: 0, total: downloadBytes(model), done: false });
  if (handOff) set('handedOff', true);
  noteModelReturnStage(model.fileName, 'fetch');
  try {
    // Loads on finish unless the caller says otherwise: the success step waits on the engine reaching ready,
    // and a download that didn't load would leave it waiting forever.
    await downloadLocalModel({ url: model.url, fileName: model.fileName, projector: model.projector, autoLoad });
    // The shell loads inside this call, so the engine may have reported its outcome already.
    if (get('phase') === 'downloading') finishDownload(model.fileName);
    return { status: 'done' };
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : String(e);
    const paused = message.includes(DOWNLOAD_PAUSED);
    const loadFailed = !paused && get('phase') === 'loading';
    // A pause is a choice, not a failure. Both keep the partial on disk.
    if (paused) {
      set('paused', true);
      noteModelReturnStage(model.fileName, 'paused');
    } else {
      set('error', message);
      set('failed', loadFailed ? 'load' : 'download');
      if (loadFailed) noteModelReturnStage(model.fileName, 'loadFailed');
    }
    set('wanted', null);
    set('phase', 'choose');
    return paused ? { status: 'paused' } : { status: 'failed', error: message };
  }
}

/** One progress event. Events are broadcast to every listener, so only the wanted file's count. */
export function receiveAiSetupProgress(progress: LocalDownloadProgress): void {
  const wanted = store.get('wanted');
  if (wanted && progress.fileName !== wanted) return;
  if (store.get('picked')?.fileName !== progress.fileName) {
    store.set('picked', LOCAL_MODELS.find((m) => m.fileName === progress.fileName) ?? null);
  }
  if (progress.done) {
    finishDownload(progress.fileName);
    return;
  }
  store.set('progress', progress);
  store.set('phase', 'downloading');
}

export function reportAiEngineReady(): void {
  const waiting = getModelReturn();
  // The load went well, so a launch before the switch may repeat it.
  if (waiting?.stage === 'loading') noteModelReturnStage(waiting.model.fileName, 'fetch');
  store.set('phase', 'ready');
}

export function reportAiEngineFailed(message: string): void {
  const phase = store.get('phase');
  const waiting = getModelReturn();
  store.set('error', message);
  const awaited = waiting !== null && store.get('picked')?.fileName === waiting.model.fileName;
  // A player on the Demo AI has no window that shows a loaded engine stop, so the notifications tell them.
  if (phase !== 'loading' && !(awaited && phase === 'ready')) return;
  store.set('failed', 'load');
  store.set('phase', 'choose');
  if (!awaited) return;
  noteModelReturnStage(waiting.model.fileName, 'loadFailed');
  store.set('handedOff', true);
}

/** The load belongs to an AI the player left, so nothing follows it here. */
export function dropAiLoad(): void {
  if (store.get('phase') !== 'loading') return;
  store.set('phase', 'choose');
  store.set('handedOff', false);
}

/** How far the picked model came, for a wait that starts now. */
export function currentModelReturnStage(): ModelReturnStage {
  const { phase, paused, failed } = store.getSnapshot();
  if (phase === 'loading') return 'loading';
  if (phase !== 'choose') return 'fetch';
  if (paused) return 'paused';
  return failed === 'load' ? 'loadFailed' : 'fetch';
}

/** Starts the awaited model's download or load again and reports it in the notifications. */
export function retryModelReturn(): void {
  const waiting = getModelReturn();
  if (waiting) void startAiSetupDownload(waiting.model, { handOff: true });
}

/** A launch found a load that never finished. It reports `message` as that load's failure and loads nothing. */
export function reportInterruptedLoad(message: string): void {
  const waiting = getModelReturn();
  if (!waiting) return;
  noteModelReturnStage(waiting.model.fileName, 'loadFailed');
  store.set('picked', waiting.model);
  store.set('error', message);
  store.set('failed', 'load');
  store.set('handedOff', true);
}

/** Leaves a stopped download or load for the model list. */
export function returnToModelList(): void {
  store.set('progress', null);
  store.set('error', null);
  store.set('failed', null);
  store.set('paused', false);
}

/** A window opened. This clears the last outcome for every reader, so call it on the opening only. */
export function openAiSetup(): void {
  store.set('handedOff', false);
  if (isAiSetupStopped(store.getSnapshot())) returnToModelList();
  store.set('error', null);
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

/** DEV: shows a canned state, for the dev route. */
export function showAiSetupState(state: Partial<AiSetupState>): void {
  store.replace({ ...INITIAL, ...state });
}
