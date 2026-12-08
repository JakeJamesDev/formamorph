import { useState, useEffect, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Hint } from '@/components/ui/typography';
import { Row, ValueSlider, CheckRow, Section } from '@/components/SettingsRows';
import { settingsButtons } from './settingsCopy';
import { rowCopy } from './settingsRowCopy';
import { targetAttribute } from '@/lib/surface/surfaceTargets';
import { useSettings } from '@/contexts/SettingsContext';
import { useLocalLlmStatus } from '@/lib/useLocalLlmStatus';
import { useVramStats, resolveOwnVram } from '@/lib/useVramStats';
import { EngineStatusLine, GpuMemoryBox } from '@/components/LocalModelStatus';
import { setLocalLlmOptions, restartLocalLlm, listLocalGpuDevices, pinnedEngineDevice, type EngineDeviceList, type EngineBackendChoice } from '@/lib/imageGen/desktop';
import { useMountedRef } from '@/lib/useMountedRef';
import {
  LOCAL_GPU_LAYERS_MAX, GPU_LAYERS_AUTO, GPU_LAYERS_MAX, LOCAL_PARALLEL_REQUESTS_MAX, DEFAULT_MAX_TOKENS,
  DEFAULT_LOCAL_CONTEXT_SIZE, DEFAULT_LOCAL_GPU_LAYERS, DEFAULT_LOCAL_FLASH_ATTENTION, DEFAULT_LOCAL_UNIFIED_KV_CACHE, DEFAULT_LOCAL_K_CACHE_TYPE, DEFAULT_LOCAL_V_CACHE_TYPE, DEFAULT_LOCAL_KV_CACHE_IN_RAM, LOCAL_CACHE_TYPES, DEFAULT_LOCAL_PARALLEL_REQUESTS,
  DEFAULT_LOCAL_CONTEXT_OVERFLOW, LOCAL_CONTEXT_OVERFLOW_POLICIES,
  LOCAL_GPU_DEVICE_AUTO, LOCAL_GPU_DEVICE_ALL, DEFAULT_LOCAL_GPU_DEVICE, DEFAULT_LOCAL_ENGINE_BACKEND,
  DEFAULT_GEN_TEMPERATURE, DEFAULT_GEN_TOP_P, DEFAULT_GEN_REPETITION_PENALTY, DEFAULT_GEN_TOP_K, DEFAULT_GEN_MIN_P,
} from '@/contexts/settingsDefaults';
import type { LocalCacheType, LocalContextOverflow, LocalEngineBackend } from '@/contexts/settingsDefaults';
import { LocalModelModal } from './LocalModelModal';
import { CudaEngineRow, useCudaStatus } from './CudaEngineRow';
import { showErrorDetails } from '@/lib/errorDetails';
import { SizedLabel } from '@/components/ui/sized-label';
import { effectiveVCacheType } from '../../../electron/cacheTypes.cjs';

const STRONG = { strong: <strong /> };

/** Why the next start runs on Vulkan, when the Backend row's own label doesn't say it. Null for none. */
function backendReasonText(t: TFunction<'settings'>, choice: EngineBackendChoice | undefined, setting: LocalEngineBackend, gpuDevice: string): ReactNode {
  if (!choice || choice.backend === 'cuda') return null;
  switch (choice.reason) {
    case 'mixed-gpus': return <Trans t={t} i18nKey={($) => $.settings.localModelPanel.backendReason.mixedGpus} components={STRONG} />;
    case 'device-pin': return <Trans t={t} i18nKey={($) => $.settings.localModelPanel.backendReason.devicePin} values={{ gpuDevice }} components={STRONG} />;
    case 'updating': return t(($) => $.settings.localModelPanel.backendReason.updating);
    case 'no-cuda-devices': return t(($) => $.settings.localModelPanel.backendReason.noCudaDevices);
    case 'failed-last-time': return t(($) => $.settings.localModelPanel.backendReason.failedLastTime);
    case 'not-installed': return setting === 'cuda' ? t(($) => $.settings.localModelPanel.backendReason.notInstalled) : null;
    default: return null;
  }
}

/**
 * The desktop Endpoint tab's local-model view (shown when a custom endpoint is off). Model management sits
 * on top; the Simple/Advanced toggle reveals the extra rows. Engine settings (context / GPU / flash)
 * apply via Save & Reload; sampling applies to the next turn. Reset restores safe defaults.
 */
export function LocalModelPanel() {
  const { t } = useTranslation('settings');
  const { t: tShared } = useTranslation('shared');
  const {
    localContextSize, setLocalContextSize,
    localGpuLayers, setLocalGpuLayers,
    localFlashAttention, setLocalFlashAttention,
    localParallelRequests, setLocalParallelRequests,
    localUnifiedKvCache, setLocalUnifiedKvCache,
    localKCacheType, setLocalKCacheType,
    localVCacheType, setLocalVCacheType,
    localKvCacheInRam, setLocalKvCacheInRam,
    localContextOverflow, setLocalContextOverflow,
    localGpuDevice, setLocalGpuDevice,
    localEngineBackend, setLocalEngineBackend,
    localMaxTokens, setLocalMaxTokens,
    genTemperature, setGenTemperature,
    genTopP, setGenTopP,
    genRepetitionPenalty, setGenRepetitionPenalty,
    genTopK, setGenTopK,
    genMinP, setGenMinP,
    advancedMode, setAdvancedMode,
  } = useSettings();
  const engine = useLocalLlmStatus();
  const [showManager, setShowManager] = useState(false);
  const [reloading, setReloading] = useState(false);
  const vram = useVramStats('', { enabled: true });
  const [gpuDevices, setGpuDevices] = useState<EngineDeviceList>({ backend: null, devices: [], autoPick: null });
  const cuda = useCudaStatus();
  const cudaInstalled = cuda?.state === 'installed';
  const mounted = useMountedRef();
  const [restarting, setRestarting] = useState(false);

  // Every GPU the next start's backend could pin to, with that backend. Asked again when a setting that picks
  // the backend changes, or when CUDA's install changes; main keeps each build's listing after the first.
  useEffect(() => {
    let active = true;
    listLocalGpuDevices({ engineBackend: localEngineBackend, gpuDevice: localGpuDevice })
      .then((d) => { if (active) setGpuDevices(d); })
      .catch(() => { /* leave the row on its no-GPU state */ });
    return () => { active = false; };
  }, [localEngineBackend, localGpuDevice, cuda?.state]);

  // A chosen device the current enumeration no longer has (an eGPU unplugged, a driver removed). It stays
  // on the list, marked, so the row reads as a stale choice rather than as a blank control.
  const deviceMissing = localGpuDevice !== LOCAL_GPU_DEVICE_AUTO && localGpuDevice !== LOCAL_GPU_DEVICE_ALL
    && !gpuDevices.devices.includes(localGpuDevice);

  // GPU Layers mode (Auto / Max / a fixed Custom count), derived from the sentinel-carrying setting.
  const gpuMode: 'auto' | 'max' | 'custom' = localGpuLayers === GPU_LAYERS_AUTO ? 'auto' : localGpuLayers === GPU_LAYERS_MAX ? 'max' : 'custom';
  const setGpuMode = (mode: string) => {
    if (mode === 'auto') setLocalGpuLayers(GPU_LAYERS_AUTO);
    else if (mode === 'max') setLocalGpuLayers(GPU_LAYERS_MAX);
    else setLocalGpuLayers(localGpuLayers >= 0 ? localGpuLayers : LOCAL_GPU_LAYERS_MAX); // Custom keeps any prior count
  };
  const gpuLabel = localGpuLayers === 0
    ? t(($) => $.settings.localModelPanel.gpuOff)
    : t(($) => $.settings.localModelPanel.gpuLayers, { count: localGpuLayers });

  // A quantized V cache needs Flash Attention, so each setting blocks the other and neither changes the other.
  const vCacheQuantized = localVCacheType !== 'f16';

  // Cap Context Size at the loaded model's trained ceiling; a smaller model can make a persisted value invalid.
  const contextMax = engine.maxContextSize ?? 32768;
  useEffect(() => {
    if (engine.maxContextSize && localContextSize > engine.maxContextSize) setLocalContextSize(engine.maxContextSize);
  }, [engine.maxContextSize, localContextSize, setLocalContextSize]);

  // The engine reports the device it pinned, not the setting that asked for it — Auto and a fallback both
  // mean no manual pin is in force. A choice that no longer resolves has nothing to gain from a reload.
  const pinnedDevice = engine.gpuDeviceOrigin === 'manual' ? pinnedEngineDevice(engine) : null;
  const deviceDiffers = localGpuLayers === 0
    // GPU off hides the device row, so a device change must not arm a reload it cannot explain.
    ? false
    : localGpuDevice === LOCAL_GPU_DEVICE_AUTO
    ? pinnedDevice != null
    // All GPUs undoes any pin, whoever made it — so it differs whenever one is in force.
    : localGpuDevice === LOCAL_GPU_DEVICE_ALL
      ? engine.gpuDeviceIndex != null
      : !deviceMissing && pinnedDevice !== localGpuDevice;

  // Whether the pending engine settings differ from what the current model was loaded with.
  const optionsDiffer =
    localContextSize !== engine.contextSize ||
    localGpuLayers !== engine.gpuLayers ||
    localFlashAttention !== engine.flashAttention ||
    localParallelRequests !== engine.parallelRequests ||
    localUnifiedKvCache !== engine.unifiedKvCache ||
    localKCacheType !== engine.kCacheType ||
    // Main loads the coerced V type, so compare what it would apply, not the stored value.
    effectiveVCacheType(localVCacheType, localFlashAttention) !== engine.vCacheType ||
    localKvCacheInRam !== engine.kvCacheInRam ||
    localEngineBackend !== engine.backendSetting ||
    deviceDiffers;

  // When Save & Reload can act: a loaded model whose settings changed, OR a failed load — so a context/GPU
  // setting that overflowed VRAM can be lowered and retried (the error state otherwise trapped the user).
  const loadFailed = engine.status === 'error';
  const canReload =
    engine.status !== 'loading' &&
    !reloading &&
    ((engine.status === 'ready' && optionsDiffer) || loadFailed);

  const saveReload = async () => {
    setReloading(true);
    try {
      await setLocalLlmOptions({ contextSize: localContextSize, gpuLayers: localGpuLayers, flashAttention: localFlashAttention, parallelRequests: localParallelRequests, unifiedKvCache: localUnifiedKvCache, kCacheType: localKCacheType, vCacheType: localVCacheType, kvCacheInRam: localKvCacheInRam, gpuDevice: localGpuDevice, engineBackend: localEngineBackend });
    } finally {
      setReloading(false);
    }
  };

  // CUDA landed while the model runs on Vulkan (Q17): the engine waits for this, never reloading on its own.
  // A pending settings change has Save & Reload for that instead.
  const offerCudaRestart = engine.status === 'ready' && engine.gpuBackend === 'vulkan' && gpuDevices.choice?.backend === 'cuda' && !optionsDiffer;
  const restartOnCuda = async () => {
    setRestarting(true);
    try {
      await restartLocalLlm();
    } catch { /* the engine status shows the result */ } finally {
      if (mounted.current) setRestarting(false);
    }
  };
  const cudaFallbackText = t(($) => $.settings.localModelPanel.cudaFallback);
  const backendReason = backendReasonText(t, gpuDevices.choice, localEngineBackend, localGpuDevice);
  // A CPU load or an error after the fallback has its own status line; the notice is for a Vulkan run.
  const cudaFallbackShown = engine.cudaFallback === true && engine.status === 'ready' && engine.gpuBackend === 'vulkan';

  const resetDefaults = () => {
    setLocalContextSize(DEFAULT_LOCAL_CONTEXT_SIZE);
    setLocalGpuLayers(DEFAULT_LOCAL_GPU_LAYERS);
    setLocalFlashAttention(DEFAULT_LOCAL_FLASH_ATTENTION);
    setLocalParallelRequests(DEFAULT_LOCAL_PARALLEL_REQUESTS);
    setLocalUnifiedKvCache(DEFAULT_LOCAL_UNIFIED_KV_CACHE);
    setLocalKCacheType(DEFAULT_LOCAL_K_CACHE_TYPE);
    setLocalVCacheType(DEFAULT_LOCAL_V_CACHE_TYPE);
    setLocalKvCacheInRam(DEFAULT_LOCAL_KV_CACHE_IN_RAM);
    setLocalContextOverflow(DEFAULT_LOCAL_CONTEXT_OVERFLOW);
    setLocalGpuDevice(DEFAULT_LOCAL_GPU_DEVICE);
    setLocalEngineBackend(DEFAULT_LOCAL_ENGINE_BACKEND);
    setLocalMaxTokens(DEFAULT_MAX_TOKENS);
    setGenTemperature(DEFAULT_GEN_TEMPERATURE);
    setGenTopP(DEFAULT_GEN_TOP_P);
    setGenRepetitionPenalty(DEFAULT_GEN_REPETITION_PENALTY);
    setGenTopK(DEFAULT_GEN_TOP_K);
    setGenMinP(DEFAULT_GEN_MIN_P);
  };

  const reloadingLabel = t(($) => $.settings.localModelPanel.reloading);
  const retryLabel = settingsButtons().retryWithSettings;
  const saveReloadLabel = settingsButtons().saveReloadModel;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Settings scroll above a pinned footer — same shape as our other dialog footers. */}
      <ScrollArea className="min-h-0 flex-1">
      <div className="grid content-start gap-4 pb-4">
      {/* Detail-level toggle: Advanced reveals the extra rows below the always-visible simple ones. */}
      <div className="flex justify-center">
        <ToggleGroup
          type="single"
          value={advancedMode ? 'advanced' : 'simple'}
          // A single ToggleGroup clears its value when the active item is clicked again; one of the two
          // detail levels is always in force, so an empty result is ignored rather than applied.
          onValueChange={(v) => { if (v) setAdvancedMode(v === 'advanced'); }}
          className="h-auto"
        >
          <ToggleGroupItem value="simple" className="text-meta">{tShared(($) => $.shared.modeSelect.simple)}</ToggleGroupItem>
          <ToggleGroupItem value="advanced" className="text-meta">{tShared(($) => $.shared.modeSelect.advanced)}</ToggleGroupItem>
        </ToggleGroup>
      </div>

      {/* GPU memory + engine status, shared with the model-manager popup. */}
      <GpuMemoryBox stats={vram} engine={engine} {...resolveOwnVram(vram, engine.engineVramMB)} />

      <Row {...rowCopy('localModel')}>
        <div className="flex items-center gap-3">
          <Button type="button" variant="outline" onClick={() => setShowManager(true)}>{settingsButtons().manageModels}</Button>
          <EngineStatusLine engine={engine} />
        </div>
      </Row>

      {/* When a change takes effect is a property of the whole group, not of any one row, so it belongs
          on the section header rather than at the end of every description. */}
      <Section title={t(($) => $.settings.localModelPanel.engineTitle)} hint={t(($) => $.settings.localModelPanel.engineHint)}>
      {/* Simple rows — always visible */}
      <Row htmlFor="localContextSize" target={targetAttribute('settingsEndpoints.engine', 'context-size')} {...rowCopy('localContextSize')}>
        <ValueSlider id="localContextSize" value={Math.min(localContextSize, contextMax)} min={2048} max={contextMax} step={1024} onChange={setLocalContextSize} format={(v) => t(($) => $.settings.localModelPanel.tokens, { tokens: v })} />
      </Row>

      {/* GPU: a simple on/off checkbox (on = Auto), or (in Advanced) an Auto/Max/Custom mode with a count slider. */}
      {advancedMode ? (
        <>
          <Row htmlFor="localGpuMode" {...rowCopy('localGpuLayers')}>
            <ToggleGroup
              type="single"
              value={gpuMode}
              // A single ToggleGroup clears its value when the active item is clicked again; a GPU mode is
              // always set, so an empty result is ignored rather than stored.
              onValueChange={(v) => { if (v) setGpuMode(v); }}
            >
              <ToggleGroupItem value="auto">{t(($) => $.settings.localModelPanel.gpuModeAuto)}</ToggleGroupItem>
              <ToggleGroupItem value="max">{t(($) => $.settings.localModelPanel.gpuModeMax)}</ToggleGroupItem>
              <ToggleGroupItem value="custom">{t(($) => $.settings.localModelPanel.gpuModeCustom)}</ToggleGroupItem>
            </ToggleGroup>
          </Row>
          {gpuMode === 'custom' && (
            <Row htmlFor="localGpuLayers" {...rowCopy('localLayers')}>
              <ValueSlider id="localGpuLayers" value={localGpuLayers >= 0 ? localGpuLayers : LOCAL_GPU_LAYERS_MAX} min={0} max={LOCAL_GPU_LAYERS_MAX} step={1} onChange={setLocalGpuLayers} format={() => gpuLabel} />
            </Row>
          )}
        </>
      ) : (
        <CheckRow
          htmlFor="localGpuOn"
          checked={localGpuLayers !== 0}
          onChange={(v) => setLocalGpuLayers(v ? GPU_LAYERS_AUTO : 0)}
          {...rowCopy('localGpu')}
        />
      )}

      {/* Which GPU the engine loads onto. Visible in Simple too: on a machine with a discrete card beside
          an integrated one, this is the row that decides whether any model loads at all. Hidden while GPU
          is off (zero layers) — the whole model runs on the CPU then, so a device choice changes nothing. */}
      {localGpuLayers !== 0 && (
      <Row htmlFor="localGpuDevice" {...rowCopy('localGpuDevice')}>
        {gpuDevices.devices.length === 0 && !deviceMissing ? (
          // A 'cpu' backend answered and found nothing; a null one never answered at all. Saying "no GPU"
          // for the second would be a claim about the machine we haven't earned.
          <Hint>
            {gpuDevices.backend === null
              ? t(($) => $.settings.localModelPanel.devicesUnlisted)
              : t(($) => $.settings.localModelPanel.noGpu)}
          </Hint>
        ) : (
          <Select value={localGpuDevice} onValueChange={setLocalGpuDevice}>
            <SelectTrigger id="localGpuDevice"><SelectValue /></SelectTrigger>
            <SelectContent>
              {/* Auto names its result, so "which one?" is answered without a reload: the policy's pick,
                  the only card there is, or every card when it declines to choose between real ones. */}
              <SelectItem value={LOCAL_GPU_DEVICE_AUTO}>
                {gpuDevices.autoPick ? t(($) => $.settings.localModelPanel.autoDevice, { device: gpuDevices.autoPick })
                  : gpuDevices.devices.length === 1 ? t(($) => $.settings.localModelPanel.autoDevice, { device: gpuDevices.devices[0] })
                  : gpuDevices.devices.length > 1 ? t(($) => $.settings.localModelPanel.autoAllGpus)
                  : t(($) => $.settings.localModelPanel.auto)}
              </SelectItem>
              <SelectItem value={LOCAL_GPU_DEVICE_ALL}>{t(($) => $.settings.localModelPanel.allGpus)}</SelectItem>
              {gpuDevices.devices.map((name) => <SelectItem key={name} value={name}>{name}</SelectItem>)}
              {deviceMissing && <SelectItem value={localGpuDevice}>{t(($) => $.settings.localModelPanel.deviceNotFound, { device: localGpuDevice })}</SelectItem>}
            </SelectContent>
          </Select>
        )}
      </Row>
      )}

      {/* Which llama-server build runs, beside the device it runs on (Q11). NVIDIA machines only, and hidden
          with GPU off, where the CPU runs the model on either build. */}
      {cuda?.nvidia && localGpuLayers !== 0 && (
        <Row htmlFor="localEngineBackend" {...rowCopy('localEngineBackend')}>
          <div className="grid gap-2">
            <Select value={localEngineBackend} onValueChange={(v) => setLocalEngineBackend(v as LocalEngineBackend)}>
              {/* A stored CUDA choice without the install stays selected but grayed (the start runs Vulkan). */}
              <SelectTrigger id="localEngineBackend" className={localEngineBackend === 'cuda' && !cudaInstalled ? 'text-muted-foreground' : undefined}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">
                  {!gpuDevices.choice ? t(($) => $.settings.localModelPanel.auto)
                    : gpuDevices.choice.backend === 'cuda' ? t(($) => $.settings.localModelPanel.autoCuda)
                    : t(($) => $.settings.localModelPanel.autoVulkan)}
                </SelectItem>
                <SelectItem value="vulkan">{t(($) => $.settings.localModelPanel.vulkan)}</SelectItem>
                <SelectItem value="cuda" disabled={!cudaInstalled}>{t(($) => $.settings.localModelPanel.cuda)}</SelectItem>
              </SelectContent>
            </Select>
            {cudaFallbackShown ? (
              <Hint>
                {cudaFallbackText}{' '}
                <Button variant="link" className="h-auto p-0 text-helper" onClick={() => showErrorDetails({ message: cudaFallbackText, details: engine.cudaError ?? t(($) => $.settings.localModelPanel.noReason) })}>
                  {t(($) => $.settings.localModelPanel.viewDetails)}
                </Button>
              </Hint>
            ) : backendReason && <Hint>{backendReason}</Hint>}
            {offerCudaRestart && (
              <div className="flex items-center gap-3">
                <Button type="button" variant="outline" size="sm" disabled={restarting} onClick={() => void restartOnCuda()}>{t(($) => $.settings.localModelPanel.restartOnCuda)}</Button>
                <Hint>{t(($) => $.settings.localModelPanel.cudaInstalledOnVulkan)}</Hint>
              </div>
            )}
          </div>
        </Row>
      )}

      {/* NVIDIA machines only; the row renders nothing elsewhere. */}
      <CudaEngineRow engine={engine} status={cuda} />

      {/* Flash Attention groups with the reload settings above (all "apply on reload"). */}
      {advancedMode && (
        <CheckRow
          htmlFor="localFlashAttention"
          checked={localFlashAttention}
          onChange={setLocalFlashAttention}
          disabled={vCacheQuantized}
          below={vCacheQuantized ? <Hint><Trans t={t} i18nKey={($) => $.settings.localModelPanel.flashStaysOn} components={STRONG} /></Hint> : undefined}
          {...rowCopy('localFlashAttention')}
        />
      )}

      {/* Unified: the slots share one Context Size pool. Not unified: every slot holds a full Context Size. */}
      {advancedMode && (
        <Row htmlFor="localParallelRequests" {...rowCopy('localParallelRequests')}>
          <ValueSlider
            id="localParallelRequests"
            value={localParallelRequests}
            min={1}
            max={LOCAL_PARALLEL_REQUESTS_MAX}
            step={1}
            onChange={setLocalParallelRequests}
            format={(v) => (v === 1 ? t(($) => $.settings.localModelPanel.parallelOff)
              : localUnifiedKvCache ? t(($) => $.settings.localModelPanel.parallelShared, { slots: v, tokens: localContextSize })
              : t(($) => $.settings.localModelPanel.parallelEach, { slots: v, tokens: localContextSize }))}
          />
        </Row>
      )}

      {advancedMode && (
        <CheckRow
          htmlFor="localUnifiedKvCache"
          checked={localUnifiedKvCache}
          onChange={setLocalUnifiedKvCache}
          {...rowCopy('localUnifiedKvCache')}
        />
      )}

      {advancedMode && (
        <>
          <Row htmlFor="localKCacheType" {...rowCopy('localKCacheType')}>
            <Select value={localKCacheType} onValueChange={(v) => setLocalKCacheType(v as LocalCacheType)}>
              <SelectTrigger id="localKCacheType"><SelectValue /></SelectTrigger>
              <SelectContent>
                {LOCAL_CACHE_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </Row>

          <Row htmlFor="localVCacheType" {...rowCopy('localVCacheType')}>
            <Select value={localVCacheType} onValueChange={(v) => setLocalVCacheType(v as LocalCacheType)}>
              <SelectTrigger id="localVCacheType"><SelectValue /></SelectTrigger>
              <SelectContent>
                {LOCAL_CACHE_TYPES.map((t) => <SelectItem key={t.value} value={t.value} disabled={t.value !== 'f16' && !localFlashAttention}>{t.label}</SelectItem>)}
              </SelectContent>
            </Select>
            {!localFlashAttention && <Hint className="mt-1"><Trans t={t} i18nKey={($) => $.settings.localModelPanel.quantNeedsFlash} components={STRONG} /></Hint>}
          </Row>

          <CheckRow
            htmlFor="localKvCacheInRam"
            checked={localKvCacheInRam}
            onChange={setLocalKvCacheInRam}
            {...rowCopy('localKvCacheInRam')}
          />
        </>
      )}

      {/* Sampling settings, grouped together (all "apply to the next turn"). */}
      <Row htmlFor="genTemperature" {...rowCopy('localTemperature')}>
        <ValueSlider id="genTemperature" value={genTemperature} min={0} max={2} step={0.05} onChange={setGenTemperature} format={(v) => v.toFixed(2)} />
      </Row>

      <Row htmlFor="maxTokens" {...rowCopy('localMaxTokens')}>
        <ValueSlider id="maxTokens" value={localMaxTokens} min={128} max={8192} step={128} onChange={setLocalMaxTokens} format={(v) => t(($) => $.settings.localModelPanel.tokens, { tokens: v })} />
      </Row>

      {advancedMode && (
        <>
          {/* Applies to the next request, as sampling does, so it groups with the sampling rows. */}
          <Row htmlFor="localContextOverflow" {...rowCopy('localContextOverflow')}>
            <Select value={localContextOverflow} onValueChange={(v) => setLocalContextOverflow(v as LocalContextOverflow)}>
              <SelectTrigger id="localContextOverflow"><SelectValue /></SelectTrigger>
              <SelectContent>
                {LOCAL_CONTEXT_OVERFLOW_POLICIES.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </Row>

          <Row htmlFor="genTopP" {...rowCopy('localTopP')}>
            <ValueSlider id="genTopP" value={genTopP} min={0} max={1} step={0.05} onChange={setGenTopP} format={(v) => v.toFixed(2)} />
          </Row>

          <Row htmlFor="genTopK" {...rowCopy('localTopK')}>
            <ValueSlider id="genTopK" value={genTopK} min={0} max={100} step={1} onChange={setGenTopK} format={(v) => (v === 0 ? t(($) => $.settings.localModelPanel.off) : String(v))} />
          </Row>

          <Row htmlFor="genMinP" {...rowCopy('localMinP')}>
            <ValueSlider id="genMinP" value={genMinP} min={0} max={0.5} step={0.01} onChange={setGenMinP} format={(v) => (v === 0 ? t(($) => $.settings.localModelPanel.off) : v.toFixed(2))} />
          </Row>

          <Row htmlFor="genRepetitionPenalty" {...rowCopy('localRepetitionPenalty')}>
            <ValueSlider id="genRepetitionPenalty" value={genRepetitionPenalty} min={1} max={1.5} step={0.02} onChange={setGenRepetitionPenalty} format={(v) => v.toFixed(2)} />
          </Row>
        </>
      )}
      </Section>

      </div>
      </ScrollArea>

      {/* Pinned footer — a shrink-0 flex sibling outside the scroll area (no separator), matching the
          community browser's paginated footer pattern. */}
      <div className="flex shrink-0 flex-col gap-2 pt-3">
        {/* After a failed load, point at the settings that fix an out-of-VRAM error and enable the retry. */}
        {loadFailed && (
          <Hint>
            {advancedMode
              ? <Trans t={t} i18nKey={($) => $.settings.localModelPanel.loadFailedAdvanced} components={STRONG} />
              : <Trans t={t} i18nKey={($) => $.settings.localModelPanel.loadFailedSimple} components={STRONG} />}
          </Hint>
        )}
        {/* Wraps when both labels do not fit; the primary button stays right. */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button type="button" variant="ghost" onClick={resetDefaults}>{settingsButtons().resetToDefaults}</Button>
          <Button type="button" className="ml-auto" onClick={saveReload} disabled={!canReload}>
            {/* One width in every state, so a press never moves the button. */}
            <SizedLabel labels={[reloadingLabel, retryLabel, saveReloadLabel]}>
              {reloading || engine.status === 'loading' ? reloadingLabel : loadFailed ? retryLabel : saveReloadLabel}
            </SizedLabel>
          </Button>
        </div>
      </div>

      <LocalModelModal open={showManager} onOpenChange={setShowManager} />
    </div>
  );
}
