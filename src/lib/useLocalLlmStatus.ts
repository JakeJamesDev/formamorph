import { useEffect, useState } from 'react';
import {
  isLocalLlmAvailable,
  localLlmStatus,
  subscribeLocalLlm,
  type LocalLlmState,
} from '@/lib/imageGen/desktop';

// eslint-disable-next-line no-restricted-syntax -- engine status ids
const STOPPED: LocalLlmState = { status: 'stopped', modelPath: null, modelId: null, port: null, error: null, loadProgress: null, contextSize: null, gpuLayers: null, flashAttention: null, parallelRequests: null, unifiedKvCache: null, kCacheType: null, vCacheType: null, kvCacheInRam: null, maxContextSize: null, engineVramMB: null, backendSetting: null, gpuBackend: null, gpuDeviceNames: null, deviceVramTotalMB: null, deviceVramFreeMB: null, gpuDeviceIndex: null, gpuDeviceRawIndex: null, gpuDeviceOrigin: null, gpuDeviceOptions: null, serverPid: null, cudaFallback: null, cudaError: null };

/**
 * Live status of the desktop local-LLM engine. Reads the current state once on mount, then updates from
 * the main process's pushed status events (auto-start, loading, ready, error). Off desktop it stays
 * 'stopped'.
 */
export function useLocalLlmStatus(): LocalLlmState {
  const [state, setState] = useState<LocalLlmState>(STOPPED);

  useEffect(() => {
    if (!isLocalLlmAvailable()) return;
    let active = true;
    localLlmStatus().then((s) => { if (active) setState(s); }).catch(() => { /* ignore */ });
    const unsubscribe = subscribeLocalLlm((s) => { if (active) setState(s); });
    return () => { active = false; unsubscribe(); };
  }, []);

  return state;
}
