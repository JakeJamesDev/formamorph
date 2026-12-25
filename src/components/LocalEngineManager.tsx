import { useEffect, useRef, useState } from 'react';
import { useSettings } from '@/contexts/SettingsContext';
import {
  isDesktop,
  setLocalLlmOptions,
  setLocalLlmContextOverflow,
  setLocalEngineWanted,
  localLlmStatus,
  listLocalInstalled,
  loadLocalModel,
  stopLocalLlm,
} from '@/lib/imageGen/desktop';
import { markAutoLoadPending, markAutoLoadSettled } from '@/lib/engineAutoLoad';
import { applyInstalledOrder } from '@/lib/installedModelOrder';
import { getModelReturn, noteModelReturnStage, useModelReturn } from '@/lib/aiSetup/modelReturn';
import { reportInterruptedLoad, retryModelReturn } from '@/lib/aiSetup/aiSetupStore';
import { i18n } from '@/i18n/instance';

/** Continues a wait an earlier launch left. A paused download and a failed load stay for the player. */
function continueModelReturn(): void {
  const stage = getModelReturn()?.stage;
  if (stage === 'fetch') retryModelReturn();
  else if (stage === 'loading') reportInterruptedLoad(i18n.t(($) => $.game.aiSetupGate.closedWhileLoading));
}

/** A normal exit during the load is no failure, so the next launch loads the model again. A crash skips this. */
function noteExitWhileLoading(): void {
  const waiting = getModelReturn();
  if (waiting?.stage === 'loading') noteModelReturnStage(waiting.model.fileName, 'fetch');
}

/**
 * Drives the desktop local-LLM engine lifecycle. The engine runs whenever anything references it — it's the
 * selected endpoint, some prompt is routed to it, or the player waits for its model — and stops otherwise, to
 * free VRAM. Keying off "referenced" rather than "selected" is what lets one prompt run on the engine while the
 * rest go outward; keyed off the selection alone, such a prompt would fire at a port this manager had just stopped.
 *
 * Runs on mount and whenever that changes. Setting *changes* are applied by the panel's Save & Reload
 * button, not here — so dragging a slider doesn't reload the model. Auto-load is the exception: turning it
 * back on picks up a stopped engine right away. Context Overflow needs no reload, so every change goes
 * straight to the engine. No-op off desktop; renders nothing.
 * Mount once near the app root (inside SettingsProvider).
 *
 * While the player waits for a model on the Demo AI, Auto-Load is off: only that model's own download
 * loads the engine, so an older installed model never takes its place.
 *
 * `bootHeld` keeps the engine untouched until it first turns false: loading a model stalls the GPU, so the
 * welcome intro plays first. Later changes to it are ignored.
 */
export function LocalEngineManager({ bootHeld = false }: { bootHeld?: boolean }) {
  const { engineWanted, localContextSize, localGpuLayers, localFlashAttention, localParallelRequests, localUnifiedKvCache, localKCacheType, localVCacheType, localKvCacheInRam, localGpuDevice, localEngineBackend, localAutoLoad, localContextOverflow } = useSettings();
  const [released, setReleased] = useState(!bootHeld);
  useEffect(() => { if (!bootHeld) setReleased(true); }, [bootHeld]);
  const waiting = useModelReturn() !== null;
  // True once per launch, for a wait that was already there.
  const continueDueRef = useRef(waiting);
  const lastRunRef = useRef<{ engineWanted: boolean; localAutoLoad: boolean; waiting: boolean } | null>(null);

  useEffect(() => {
    window.addEventListener('pagehide', noteExitWhileLoading);
    return () => window.removeEventListener('pagehide', noteExitWhileLoading);
  }, []);

  useEffect(() => {
    if (!isDesktop()) return;
    setLocalLlmContextOverflow(localContextOverflow).catch(() => { /* ignore */ });
  }, [localContextOverflow]);

  useEffect(() => {
    if (!isDesktop()) return;
    setLocalEngineWanted(engineWanted).catch(() => { /* ignore */ });
  }, [engineWanted]);

  useEffect(() => {
    if (!isDesktop()) return;
    if (!waiting) continueDueRef.current = false;
    if (!engineWanted || !localAutoLoad || waiting) markAutoLoadSettled();
    else markAutoLoadPending();
    if (!released) return;
    // A wait that starts or ends under a wanted engine leaves its options alone: unsaved ones would reload the model.
    const last = lastRunRef.current;
    const onlyWaitChanged = last !== null && last.waiting !== waiting && last.engineWanted === engineWanted && last.localAutoLoad === localAutoLoad;
    lastRunRef.current = { engineWanted, localAutoLoad, waiting };
    let cancelled = false;
    // A cancelled run leaves the flag to the run that replaced it.
    const settle = () => { if (!cancelled) markAutoLoadSettled(); };
    (async () => {
      if (!engineWanted) {
        await stopLocalLlm().catch(() => { /* ignore */ });
        return;
      }
      if (!onlyWaitChanged) await setLocalLlmOptions({ contextSize: localContextSize, gpuLayers: localGpuLayers, flashAttention: localFlashAttention, parallelRequests: localParallelRequests, unifiedKvCache: localUnifiedKvCache, kCacheType: localKCacheType, vCacheType: localVCacheType, kvCacheInRam: localKvCacheInRam, gpuDevice: localGpuDevice, engineBackend: localEngineBackend }).catch(() => { /* ignore */ });
      if (cancelled) return;
      if (waiting) {
        if (!continueDueRef.current) return;
        const st = await localLlmStatus().catch(() => null);
        if (cancelled || !st) return;
        continueDueRef.current = false;
        // A reloaded window finds its engine still at work.
        if (st.status !== 'ready' && st.status !== 'loading') continueModelReturn();
        return;
      }
      if (!localAutoLoad) return;
      const st = await localLlmStatus().catch(() => null);
      if (cancelled || !st || st.status !== 'stopped') return settle();
      const models = applyInstalledOrder(await listLocalInstalled().catch(() => []));
      if (cancelled || !models.length) return settle();
      await loadLocalModel(models[0].id).catch(() => { /* ignore */ });
      settle();
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- setting changes apply via Save & Reload, not here
  }, [engineWanted, localAutoLoad, released, waiting]);

  return null;
}
