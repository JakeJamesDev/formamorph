import { showAiSetupState, type AiSetupState } from '@/lib/aiSetup/aiSetupStore';
import { downloadBytes, LOCAL_MODELS } from '@/lib/localModels';

/** The canned states of `#dev?modal=aiSetup&fixture=…` and `#dev?modal=firstRun&tab=…&fixture=…`. Nothing downloads and no model loads. */
const picked = LOCAL_MODELS[0];
const total = downloadBytes(picked);
const progress = { fileName: picked.fileName, received: Math.round(total * 0.42), total, done: false };

const DEV_AI_SETUP_STATES: Readonly<Record<string, Partial<AiSetupState>>> = {
  downloading: { phase: 'downloading', wanted: picked.fileName, progress },
  paused: { paused: true, progress },
  loading: { phase: 'loading', wanted: picked.fileName },
  downloadFailed: { failed: 'download', error: 'The server closed the connection.', progress },
  loadFailed: { failed: 'load', error: 'Not enough GPU memory to load this model.' },
  ready: { phase: 'ready' },
};

export function showDevAiSetup(fixture: string): void {
  const state = DEV_AI_SETUP_STATES[fixture];
  showAiSetupState(state ? { picked, ...state } : {});
}
